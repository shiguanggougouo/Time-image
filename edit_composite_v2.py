# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Generic Klein-style edit compositing for Time image.

The pipeline follows the public comfyui-klein-edit-composite approach and is
not tied to clothing edits:

1. Two-pass SIFT + homography alignment. The second pass locks onto the
   stable background so a large edit cannot distort the transform.
2. DIS optical flow for residual local motion, with optional forward/backward
   occlusion detection.
3. Hybrid LAB Delta E + Sobel structure difference, blended between the direct
   and flow-warped comparison, with automatic MAD and local adaptive thresholds.
4. Mask cleanup: close, hole fill, island pruning, optional grow, border bleed.
5. Optional "effect protection zone" mask: white forcibly uses the effect
   image and is UNIONED with the automatic result mask. Areas outside the
   painted zone keep their normal automatic behaviour; the protected zone is
   never erased by the SIFT validity region.
6. Background-only Reinhard colour matching, for detection and optionally for
   the final generated pixels, so the node works for general lighting shifts.
7. Feathered alpha blending, or optional Poisson edge blending.

Similar areas keep the original image; genuinely changed areas use the
generated (AI-edited) image.
"""

import math

import numpy as np
import torch

try:
    import cv2
except Exception as exc:  # Keep the pack loadable when OpenCV is unavailable.
    cv2 = None
    _CV2_IMPORT_ERROR = exc
else:
    _CV2_IMPORT_ERROR = None


CLOSE_RADIUS_PCT = 0.5
MIN_COMPONENT_RATIO = 0.00001
FLOW_PRESET_NAMES = ("medium", "fast", "ultrafast")


def _ti_diagonal(height, width):
    return math.sqrt(height * height + width * width)


def _ti_percent_to_pixels(pct, diag):
    return max(0, int(round(abs(float(pct)) * diag / 100.0)))


def _ti_signed_percent_to_pixels(pct, diag):
    return int(round(float(pct) * diag / 100.0))


def _ti_blur_kernel(diag):
    size = max(3, int(round(diag / 724.0 * 3.0)))
    if size % 2 == 0:
        size += 1
    return (size, size)


def _ti_flow_preset(name):
    if name == "ultrafast":
        return getattr(cv2, "DISOPTICAL_FLOW_PRESET_ULTRAFAST", 0)
    if name == "fast":
        return getattr(cv2, "DISOPTICAL_FLOW_PRESET_FAST", 1)
    return getattr(cv2, "DISOPTICAL_FLOW_PRESET_MEDIUM", 2)


def _ti_rgb_to_lab(rgb):
    """sRGB [0,1] -> CIELAB in the same scale the node has always used.

    Uses OpenCV's native cvtColor (C++, vectorised) instead of a hand-written
    numpy pipeline. The hand-written version did ``**2.4`` / ``**(1/3)`` and a
    full-resolution np.dot on every pixel, which was the single biggest cost on
    large images. OpenCV returns L in [0,255] and a/b centred at 128, so we map
    back to the classic L[0,100] / a,b centred scale the rest of this module
    expects (Mean abs difference < 0.3, well below the adaptive threshold).
    """
    u8 = (np.clip(rgb, 0.0, 1.0) * 255.0).astype(np.uint8)
    lab = cv2.cvtColor(u8, cv2.COLOR_RGB2LAB).astype(np.float32)
    lab[..., 0] *= 100.0 / 255.0
    lab[..., 1] -= 128.0
    lab[..., 2] -= 128.0
    return lab


def _ti_lab_to_rgb(lab):
    """Inverse of :func:`_ti_rgb_to_lab` via OpenCV's native LAB->RGB."""
    native = np.empty_like(lab, dtype=np.float32)
    native[..., 0] = lab[..., 0] * 255.0 / 100.0
    native[..., 1] = lab[..., 1] + 128.0
    native[..., 2] = lab[..., 2] + 128.0
    u8 = np.clip(native, 0, 255).astype(np.uint8)
    return cv2.cvtColor(u8, cv2.COLOR_LAB2RGB).astype(np.float32) / 255.0


def _ti_gray8(image):
    return cv2.cvtColor(
        (np.clip(image, 0.0, 1.0) * 255.0).astype(np.uint8), cv2.COLOR_RGB2GRAY
    )


def _ti_sift_align(gray_original, gray_generated, generated, orig_mask=None):
    """Align generated image to original using SIFT + FLANN + MAGSAC."""
    height, width = gray_original.shape[:2]
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    equalized_original = clahe.apply(gray_original)
    equalized_generated = clahe.apply(gray_generated)

    sift = cv2.SIFT_create(nfeatures=10000, contrastThreshold=0.03)
    original_points, original_descriptors = sift.detectAndCompute(
        equalized_original, mask=orig_mask
    )
    generated_points, generated_descriptors = sift.detectAndCompute(
        equalized_generated, mask=None
    )
    if (
        original_descriptors is None
        or generated_descriptors is None
        or len(original_points) < 8
        or len(generated_points) < 8
    ):
        valid = np.ones((height, width), dtype=np.float32)
        return generated, None, 0, valid

    flann = cv2.FlannBasedMatcher(
        {"algorithm": 1, "trees": 5},
        {"checks": 80},
    )
    matches = flann.knnMatch(generated_descriptors, original_descriptors, k=2)
    good = []
    for pair in matches:
        if len(pair) == 2 and pair[0].distance < 0.75 * pair[1].distance:
            good.append(pair[0])
    if len(good) < 8:
        valid = np.ones((height, width), dtype=np.float32)
        return generated, None, 0, valid

    source = np.float32(
        [generated_points[match.queryIdx].pt for match in good]
    ).reshape(-1, 1, 2)
    target = np.float32(
        [original_points[match.trainIdx].pt for match in good]
    ).reshape(-1, 1, 2)
    method = getattr(cv2, "USAC_MAGSAC", cv2.RANSAC)
    transform, inliers = cv2.findHomography(source, target, method, 4.0)
    if transform is None or inliers is None:
        valid = np.ones((height, width), dtype=np.float32)
        return generated, None, 0, valid

    determinant = transform[0, 0] * transform[1, 1] - transform[0, 1] * transform[1, 0]
    if not (0.2 < determinant < 5.0):
        valid = np.ones((height, width), dtype=np.float32)
        return generated, None, 0, valid

    aligned = cv2.warpPerspective(
        generated,
        transform,
        (width, height),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT,
    )
    valid = cv2.warpPerspective(
        np.ones((height, width), dtype=np.float32),
        transform,
        (width, height),
        flags=cv2.INTER_NEAREST,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=0,
    )
    return aligned, transform, int(inliers.sum()), valid


def _ti_dis_flow(gray_a, gray_b, preset="medium"):
    """Dense residual motion; falls back to Farneback if DIS is unavailable."""
    flow = None
    if hasattr(cv2, "DISOpticalFlow_create"):
        try:
            flow = cv2.DISOpticalFlow_create(_ti_flow_preset(preset)).calc(
                gray_a, gray_b, None
            )
        except Exception:
            flow = None
    if flow is None:
        flow = cv2.calcOpticalFlowFarneback(
            gray_a, gray_b, None, 0.5, 3, 15, 3, 5, 1.2, 0
        )
    flow[..., 0] = cv2.medianBlur(flow[..., 0].astype(np.float32), 5)
    flow[..., 1] = cv2.medianBlur(flow[..., 1].astype(np.float32), 5)
    return flow


def _ti_warp_flow(image, flow):
    height, width = flow.shape[:2]
    grid_y, grid_x = np.mgrid[0:height, 0:width].astype(np.float32)
    map_x = (grid_x + flow[..., 0]).astype(np.float32)
    map_y = (grid_y + flow[..., 1]).astype(np.float32)
    return cv2.remap(
        image,
        map_x,
        map_y,
        cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_REFLECT,
    )


def _ti_flow_consistency(flow_fwd, flow_bwd):
    height, width = flow_fwd.shape[:2]
    grid_y, grid_x = np.mgrid[0:height, 0:width].astype(np.float32)
    map_x = grid_x + flow_fwd[..., 0]
    map_y = grid_y + flow_fwd[..., 1]
    bwd_x = cv2.remap(
        flow_bwd[..., 0], map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT
    )
    bwd_y = cv2.remap(
        flow_bwd[..., 1], map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT
    )
    return np.sqrt((flow_fwd[..., 0] + bwd_x) ** 2 + (flow_fwd[..., 1] + bwd_y) ** 2)


def _ti_occlusion_mask(flow_fwd, flow_bwd, threshold):
    return (_ti_flow_consistency(flow_fwd, flow_bwd) > float(threshold)).astype(np.float32)


def _ti_lab_delta(original, generated):
    """Weighted CIELAB distance: lightness halved, chroma kept."""
    o = _ti_rgb_to_lab(original)
    g = _ti_rgb_to_lab(generated)
    delta = o - g
    delta[..., 0] *= 0.5
    delta[..., 1] *= 1.2
    delta[..., 2] *= 1.2
    return np.sqrt(np.sum(delta * delta, axis=-1))


def _ti_diff_map(original, generated, blur_kernel, smooth_kernel):
    """Hybrid perceptual colour + structural edge difference."""
    original_blur = cv2.GaussianBlur(original, blur_kernel, 0)
    generated_blur = cv2.GaussianBlur(generated, blur_kernel, 0)
    color_diff = _ti_lab_delta(original_blur, generated_blur)

    original_gray = _ti_gray8(original_blur).astype(np.float32) / 255.0
    generated_gray = _ti_gray8(generated_blur).astype(np.float32) / 255.0
    original_x = cv2.Sobel(original_gray, cv2.CV_32F, 1, 0, ksize=3)
    original_y = cv2.Sobel(original_gray, cv2.CV_32F, 0, 1, ksize=3)
    generated_x = cv2.Sobel(generated_gray, cv2.CV_32F, 1, 0, ksize=3)
    generated_y = cv2.Sobel(generated_gray, cv2.CV_32F, 0, 1, ksize=3)
    original_mag = np.sqrt(original_x**2 + original_y**2)
    generated_mag = np.sqrt(generated_x**2 + generated_y**2)
    structural_diff = np.abs(original_mag - generated_mag) * 40.0

    combined = color_diff + structural_diff
    return cv2.GaussianBlur(combined, smooth_kernel, 0)


def _ti_blended_diff(original, aligned, warped, blur_kernel, smooth_kernel,
                  delta_threshold):
    """Compute the direct + warped diff maps and blend them.

    Returns (blended_map, direct_map). ``direct_map`` is the raw per-pixel
    difference used for the automatic threshold; callers can share it instead
    of recomputing the two expensive diff maps.
    """
    direct = _ti_diff_map(original, aligned, blur_kernel, smooth_kernel)
    warped_diff = _ti_diff_map(original, warped, blur_kernel, smooth_kernel)
    blended = _ti_blend_from_maps(direct, warped_diff, smooth_kernel, delta_threshold)
    return blended, direct


def _ti_blend_from_maps(direct, warped_diff, smooth_kernel, delta_threshold):
    """Blend two already-computed diff maps (no new diff-map computation)."""
    weight = np.clip(direct / (max(float(delta_threshold), 0.0) + 1e-6), 0.0, 1.0)
    raw = weight * direct + (1.0 - weight) * warped_diff
    return cv2.GaussianBlur(raw, smooth_kernel, 0)


def _ti_auto_threshold(diff_map, valid, k=6.0, min_t=3.0, max_t=60.0):
    sample = diff_map[valid > 0.5] if valid is not None else diff_map.reshape(-1)
    if sample.size == 0:
        return min_t
    if sample.size > 50000:
        stride = max(1, int(math.ceil(sample.size / 50000.0)))
        sample = sample[::stride]
    median = float(np.median(sample))
    mad = max(float(np.median(np.abs(sample - median))), 0.5)
    return float(np.clip(median + k * mad, min_t, max_t))


def _ti_local_threshold(diff_map, valid, diag, k=6.0, min_t=3.0, max_t=60.0):
    radius = max(15, int(round(diag * 0.06)))
    if radius % 2 == 0:
        radius += 1
    kernel = (radius, radius)
    mean = cv2.blur(diff_map, kernel)
    deviation = cv2.blur(np.abs(diff_map - mean), kernel)
    deviation = np.maximum(deviation, 0.5)
    threshold = np.clip(mean + k * deviation, min_t, max_t).astype(np.float32)
    if valid is not None:
        threshold = np.where(valid > 0.5, threshold, max_t)
    return threshold


def _ti_match_background(original, generated, composite_mask, valid, blend):
    """Reinhard LAB transfer from unchanged background pixels only."""
    blend = float(np.clip(blend, 0.0, 1.0))
    if blend <= 0.0:
        return generated
    background = (composite_mask < 0.05) & (valid > 0.5)
    if int(background.sum()) < 100:
        return generated
    original_lab = _ti_rgb_to_lab(original)
    generated_lab = _ti_rgb_to_lab(generated)
    original_mean = original_lab[background].mean(axis=0)
    original_std = original_lab[background].std(axis=0) + 1e-5
    generated_mean = generated_lab[background].mean(axis=0)
    generated_std = generated_lab[background].std(axis=0) + 1e-5
    matched_lab = (
        (generated_lab - generated_mean) / generated_std
    ) * original_std + original_mean
    matched = _ti_lab_to_rgb(matched_lab)
    return np.clip(
        matched * blend + generated * (1.0 - blend), 0.0, 1.0
    ).astype(np.float32)


def _ti_fill_holes(mask):
    """Fill holes per connected component (same as Klein reference).

    Flood-filling each island separately avoids the classic bug where a global
    flood fill merges the outside background with interior holes through a
    contour gap (e.g. between the thighs), carving a notch out of the subject.
    """
    binary = (mask > 0.5).astype(np.uint8)
    height, width = binary.shape
    count, labels = cv2.connectedComponents(binary, connectivity=8)
    result = binary.copy()
    for label in range(1, count):
        island = (labels == label).astype(np.uint8)
        padded = np.zeros((height + 2, width + 2), dtype=np.uint8)
        padded[1:height + 1, 1:width + 1] = island
        inverse = 1 - padded
        cv2.floodFill(inverse, None, (0, 0), 0)
        interior = inverse[1:height + 1, 1:width + 1]
        result = np.clip(result + interior, 0, 1).astype(np.uint8)
    return result.astype(np.float32)


def _ti_cleanup_mask(mask, valid, diag, fill_holes=True):
    radius = max(1, int(round(diag * CLOSE_RADIUS_PCT / 100.0)))
    kernel = cv2.getStructuringElement(
        cv2.MORPH_ELLIPSE, (radius * 2 + 1, radius * 2 + 1)
    )
    mask = cv2.morphologyEx(
        mask.astype(np.uint8), cv2.MORPH_CLOSE, kernel
    ).astype(np.float32)

    if fill_holes:
        mask = _ti_fill_holes(mask)

    count, labels, stats, _ = cv2.connectedComponentsWithStats(
        (mask > 0.5).astype(np.uint8), connectivity=8
    )
    minimum_area = max(12, int(mask.size * MIN_COMPONENT_RATIO))
    keep = np.zeros(count, dtype=np.uint8)
    for label in range(1, count):
        if stats[label, cv2.CC_STAT_AREA] >= minimum_area:
            keep[label] = 1
    mask = keep[labels].astype(np.float32)
    return np.clip(mask, 0.0, 1.0)


def _ti_grow_mask(mask, grow_px):
    grow_px = int(grow_px)
    if grow_px == 0:
        return mask
    operation = cv2.MORPH_DILATE if grow_px > 0 else cv2.MORPH_ERODE
    size = abs(grow_px) * 2 + 1
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (size, size))
    return cv2.morphologyEx(
        mask.astype(np.uint8), operation, kernel
    ).astype(np.float32)


def _ti_bleed_mask(mask, valid):
    """Carry the edit mask into warp-invalid border strips."""
    invalid = (valid < 0.5).astype(np.uint8)
    if not invalid.any():
        return mask
    distance = cv2.distanceTransform(invalid, cv2.DIST_L2, 3)
    remaining = int(math.ceil(float(distance.max())))
    bled = mask.copy()
    while remaining > 0:
        step = min(remaining, 32)
        kernel = cv2.getStructuringElement(
            cv2.MORPH_ELLIPSE, (step * 2 + 1, step * 2 + 1)
        )
        bled = cv2.dilate(bled, kernel)
        remaining -= step
    return np.where(valid > 0.5, mask, bled).astype(np.float32)


def _ti_feather_mask(mask, feather_pixels):
    """Edge-aware smoothstep feather, matching the Klein reference.

    ``inverse.min() == 0`` means the mask actually contains foreground pixels;
    only then is there an edge to feather. The old ``!= 0`` test skipped
    feathering whenever the subject touched the frame, producing hard cutouts.
    """
    feather_pixels = float(feather_pixels or 0.0)
    if feather_pixels <= 0:
        return mask
    inverse = (mask < 0.5).astype(np.uint8)
    if inverse.min() == 0:
        distance = cv2.distanceTransform(inverse, cv2.DIST_L2, 5)
        fade = max(1.0, feather_pixels * 2.5)
        ramp = np.clip(1.0 - distance / fade, 0.0, 1.0)
        smooth = ramp * ramp * (3.0 - 2.0 * ramp)
        return smooth.astype(np.float32)
    return mask


def _ti_seamless_blend(original, generated, mask):
    """Poisson edge blending; falls back to alpha blending when OpenCV fails."""
    alpha = mask[..., None]
    fallback = np.clip(original * (1.0 - alpha) + generated * alpha, 0.0, 1.0)
    binary = (mask > 0.1).astype(np.uint8) * 255
    if not binary.any():
        return fallback
    binary[0, :] = binary[-1, :] = 0
    binary[:, 0] = binary[:, -1] = 0
    x, y, width, height = cv2.boundingRect(binary)
    if width <= 0 or height <= 0:
        return fallback
    center = (x + width // 2, y + height // 2)
    original_u8 = (np.clip(original, 0.0, 1.0) * 255.0).astype(np.uint8)
    generated_u8 = (np.clip(generated, 0.0, 1.0) * 255.0).astype(np.uint8)
    try:
        cloned = cv2.seamlessClone(
            generated_u8, original_u8, binary, center, cv2.NORMAL_CLONE
        ).astype(np.float32) / 255.0
    except Exception:
        return fallback
    return np.clip(original * (1.0 - alpha) + cloned * alpha, 0.0, 1.0)


def _ti_composite_pair(
    original_tensor,
    generated_tensor,
    control_mask=None,
    mask_feather_pct=2.0,
    delta_e_threshold=-1.0,
    flow_quality="medium",
    use_occlusion=False,
    fill_holes=True,
    fill_borders=True,
    grow_mask_pct=0.0,
    color_match_blend=1.0,
    poisson_blend_edges=False,
):
    original = np.clip(
        original_tensor.detach().to(device="cpu", dtype=torch.float32).numpy(),
        0.0,
        1.0,
    )
    generated = np.clip(
        generated_tensor.detach().to(device="cpu", dtype=torch.float32).numpy(),
        0.0,
        1.0,
    )
    if isinstance(control_mask, torch.Tensor):
        control_mask = control_mask.detach().to(device="cpu", dtype=torch.float32).numpy()
    if control_mask is not None:
        control_mask = np.clip(control_mask, 0.0, 1.0)

    original_channels = original.shape[-1]
    original_rgb = original[..., :3].astype(np.float32)
    generated_rgb = generated[..., :3].astype(np.float32)
    height, width = original_rgb.shape[:2]
    diag = _ti_diagonal(height, width)

    if generated_rgb.shape[:2] != (height, width):
        generated_rgb = cv2.resize(
            generated_rgb, (width, height), interpolation=cv2.INTER_LINEAR
        )

    blur_kernel = _ti_blur_kernel(diag)
    smooth_kernel = (max(5, blur_kernel[0]), max(5, blur_kernel[0]))
    if smooth_kernel[0] % 2 == 0:
        smooth_kernel = (smooth_kernel[0] + 1, smooth_kernel[0] + 1)

    feather_px = abs(float(mask_feather_pct)) * diag / 100.0
    gray_original = _ti_gray8(original_rgb)
    gray_generated = _ti_gray8(generated_rgb)
    preset = flow_quality if flow_quality in FLOW_PRESET_NAMES else "medium"

    region_seed = None
    if control_mask is not None:
        region_seed = np.clip(control_mask, 0.0, 1.0)
        if region_seed.shape != (height, width):
            region_seed = cv2.resize(
                region_seed, (width, height), interpolation=cv2.INTER_LINEAR
            )

    # Pass 1: blind alignment and a coarse change estimate.
    aligned_first, _, _, valid_first = _ti_sift_align(
        gray_original, gray_generated, generated_rgb
    )
    flow_first = _ti_dis_flow(gray_original, _ti_gray8(aligned_first), preset)
    warped_first = _ti_warp_flow(aligned_first, flow_first)
    delta_threshold = float(delta_e_threshold)
    # Compute the direct + warped diff maps ONCE, derive the auto threshold from
    # `direct`, then blend with the real threshold — matching the Klein
    # reference. The old code called _ti_blended_diff twice (4 full-resolution
    # diff_maps instead of 2) merely to obtain `direct`, doubling pass-1 cost.
    direct_first = _ti_diff_map(original_rgb, aligned_first, blur_kernel, smooth_kernel)
    warped_first_diff = _ti_diff_map(original_rgb, warped_first, blur_kernel, smooth_kernel)
    if delta_threshold < 0.0:
        delta_threshold = _ti_auto_threshold(direct_first, valid_first)
    diff_first = _ti_blend_from_maps(
        direct_first, warped_first_diff, smooth_kernel, delta_threshold
    )
    local_first = _ti_local_threshold(diff_first, valid_first, diag)
    coarse = (diff_first > np.minimum(delta_threshold, local_first)).astype(np.float32)
    if use_occlusion:
        flow_back_first = _ti_dis_flow(_ti_gray8(aligned_first), gray_original, preset)
        coarse = np.maximum(
            coarse,
            _ti_occlusion_mask(flow_first, flow_back_first, 2.0),
        )
    coarse *= valid_first

    # Pass 2: re-lock alignment using only stable background pixels. The
    # protection mask marks edit areas, so its inverse is a reliable background
    # hint; fall back to the coarse automatic estimate when absent.
    if region_seed is not None:
        background_seed = region_seed
    else:
        background_seed = coarse
    background_u8 = (background_seed < 0.1).astype(np.uint8) * 255
    safe_kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))
    background_safe = cv2.erode(background_u8, safe_kernel)
    aligned, valid = aligned_first, valid_first
    if int((background_safe > 0).sum()) > height * width * 0.05:
        refined, transform, _, refined_valid = _ti_sift_align(
            gray_original,
            gray_generated,
            generated_rgb,
            orig_mask=background_safe,
        )
        if transform is not None:
            aligned, valid = refined, refined_valid

    # Final pass: residual motion and precision change mask.
    gray_aligned = _ti_gray8(aligned)
    flow = _ti_dis_flow(gray_original, gray_aligned, preset)
    warped = _ti_warp_flow(aligned, flow)
    diff_map, _ = _ti_blended_diff(
        original_rgb, aligned, warped,
        blur_kernel, smooth_kernel, delta_threshold,
    )
    local_threshold = _ti_local_threshold(diff_map, valid, diag)
    sharp = (diff_map > np.minimum(delta_threshold, local_threshold)).astype(np.float32)
    if use_occlusion:
        flow_back = _ti_dis_flow(gray_aligned, gray_original, preset)
        sharp = np.maximum(sharp, _ti_occlusion_mask(flow, flow_back, 2.0))
    sharp *= valid

    grow_px = _ti_signed_percent_to_pixels(grow_mask_pct, diag)
    if grow_px:
        sharp = _ti_grow_mask(sharp, grow_px)
        sharp *= valid

    # Automatic result first, then merge the protection zone on top. White in
    # the protection mask forcibly selects the effect image; every other pixel
    # keeps the automatic decision. The zone is authoritative and is never
    # multiplied away by the alignment validity map.
    change_region = sharp
    authority = valid
    protection = None
    if region_seed is not None:
        # White = protect (use effect image). No polarity flip: the user's
        # painted white is always the forced-effect region.
        protection = np.clip(region_seed, 0.0, 1.0)
        change_region = np.maximum(sharp, protection)
        authority = np.ones_like(valid)

    change_region = _ti_cleanup_mask(change_region, authority, diag, fill_holes)
    change_region = np.clip(change_region * authority, 0.0, 1.0)
    if protection is not None:
        # Re-apply after cleanup so pruning/grow can never shrink the protected
        # area; the painted zone stays exactly white.
        change_region = np.maximum(change_region, protection)
    if fill_borders:
        change_region = _ti_bleed_mask(change_region, valid)
    composite_mask = _ti_feather_mask(change_region, feather_px)
    if not fill_borders:
        composite_mask = np.clip(composite_mask * valid, 0.0, 1.0)
        if protection is not None:
            composite_mask = np.maximum(composite_mask, protection)

    # Warp-invalid pixels use the unaligned generated image; this keeps a
    # replace mask from punching black holes in the result.
    edit_source = aligned.copy()
    holes = valid < 0.5
    if holes.any():
        edit_source[holes] = generated_rgb[holes]

    # Reinhard statistics come from unchanged background only. The strength
    # parameter decides whether this colour grade reaches the final result.
    edit_source = _ti_match_background(
        original_rgb, edit_source, composite_mask, valid, color_match_blend
    )

    if poisson_blend_edges:
        composite_rgb = _ti_seamless_blend(original_rgb, edit_source, composite_mask)
    else:
        alpha = composite_mask[..., None]
        composite_rgb = np.clip(
            original_rgb * (1.0 - alpha) + edit_source * alpha, 0.0, 1.0
        )

    if original_channels == 1:
        gray = cv2.cvtColor(
            np.round(composite_rgb * 255.0).astype(np.uint8), cv2.COLOR_RGB2GRAY
        )
        composite = (gray.astype(np.float32) / 255.0)[..., None]
    elif original_channels == 4:
        composite = np.concatenate((composite_rgb, original[..., 3:4]), axis=2)
    else:
        composite = composite_rgb
    return composite.astype(np.float32), composite_mask.astype(np.float32)


class EditCompositeV2:
    """Generic Klein-style compositing: original where similar, edit where changed."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "delta_e_threshold": (
                    "FLOAT",
                    {
                        "default": -1.0, "min": -1.0, "max": 100.0, "step": 1.0,
                        "tooltip": "差异阈值：-1=自动(推荐，按背景统计MAD自适应)；值越大，只保留差异更明显的区域，遮罩更保守。/ Difference threshold: -1 = automatic (recommended, MAD-based); higher values keep only stronger differences.",
                    },
                ),
                "flow_quality": (
                    list(FLOW_PRESET_NAMES),
                    {
                        "default": "medium",
                        "tooltip": "光流质量：medium=均衡(默认)；fast/ultrafast=更快但残余偏移修正略粗。影响速度，不影响大结构。/ Optical-flow quality: medium = balanced (default); fast/ultrafast trade a little precision for speed.",
                    },
                ),
                "use_occlusion": (
                    "BOOLEAN",
                    {
                        "default": False,
                        "tooltip": "遮挡检测：用前后双向光流找出遮挡区并补进遮罩。更完整但约多一次光流计算，默认关。/ Occlusion check: use forward/backward flow to add occluded areas; more complete but costs an extra flow pass.",
                    },
                ),
                "grow_mask_pct": (
                    "FLOAT",
                    {
                        "default": 0.0, "min": -3.0, "max": 3.0, "step": 0.1,
                        "tooltip": "遮罩扩张(%)：正值向外扩大改动区，负值向内收缩；按对角线百分比计。0=不扩张。/ Mask grow (%): positive expands the change region, negative shrinks it; relative to image diagonal.",
                    },
                ),
                "mask_feather_pct": (
                    "FLOAT",
                    {
                        "default": 2.0, "min": 0.0, "max": 10.0, "step": 0.25,
                        "tooltip": "遮罩羽化(%)：改动区边缘的柔化宽度，按对角线百分比计。实测 2.0 边缘最柔和完整；0=硬边。/ Mask feather (%): softness width of the change-mask edge as a % of diagonal. 2.0 gives the softest complete edge; 0 = hard edge.",
                    },
                ),
                "fill_holes": (
                    "BOOLEAN",
                    {
                        "default": True,
                        "tooltip": "填充内部空洞：把改动区内部的小洞(如大腿之间的缝隙)补上，避免效果图出现缺口。/ Fill holes: patch small interior gaps in the change region (e.g. between thighs) to avoid cut-outs in the result.",
                    },
                ),
                "fill_borders": (
                    "BOOLEAN",
                    {
                        "default": True,
                        "tooltip": "修复对齐边界：把遮罩 extrapolate 到对齐无效的图像边缘，防止边缘出现未合成的原始残留。/ Fill borders: extrapolate the mask into warp-invalid border strips to avoid untouched edges.",
                    },
                ),
                "color_match_blend": (
                    "FLOAT",
                    {
                        "default": 1.0, "min": 0.0, "max": 1.0, "step": 0.05,
                        "tooltip": "颜色匹配强度：用未改动背景的统计把效果图色调对齐到原图。1=完全匹配，0=保留效果图原色。/ Colour-match strength: align the effect image's tone to the original using unchanged-background statistics. 1 = full match, 0 = keep original effect colours.",
                    },
                ),
                "poisson_blend_edges": (
                    "BOOLEAN",
                    {
                        "default": False,
                        "tooltip": "泊松边缘融合：用 Poisson 克隆让边界光照更连续；边缘自然但更耗时，且只在改动区贴合画布内时稳定。/ Poisson edge blend: seamlessClone for smoother boundary lighting; nicer edges but slower and less stable near frame borders.",
                    },
                ),
            },
            "optional": {
                "edited_image": (
                    "IMAGE",
                    {
                        "tooltip": "效果图：AI 编辑/换装后的图，作为改动区的内容来源。/ Effect image: the AI-edited image, used as the content source for changed areas.",
                    },
                ),
                "original_image": (
                    "IMAGE",
                    {
                        "tooltip": "原图：作为背景基准；未检测到改动的地方保留原图内容。/ Original image: the background reference; unchanged areas keep this image's content.",
                    },
                ),
                "mask": (
                    "MASK",
                    {
                        "tooltip": "效果图保护区(可选)：白色=强制使用效果图并与自动检测并集，其余区域继续自动判断；不接则全自动。/ Effect protection zone (optional): white = force the effect image (unioned with auto detection); leave disconnected for fully automatic behaviour.",
                    },
                ),
            },
        }

    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("composited_image", "change_mask")
    FUNCTION = "composite_edit"
    CATEGORY = "Time image/图像"
    DESCRIPTION = (
        "Generic Klein-style edit compositing. Two-pass SIFT alignment, DIS "
        "optical flow, LAB + structure change detection, adaptive thresholds, "
        "an effect protection mask that forces the effect image and unions with "
        "the automatic result, background-only colour matching, and feathered "
        "or Poisson blending. Original where similar, effect image where changed. "
        "Not limited to clothing edits."
    )
    SEARCH_ALIASES = [
        "offset repair v2", "edit composite v2", "klein edit composite",
        "preserve background", "change mask", "poisson blend", "colour match",
        "effect protection zone", "偏移修复 v2", "图像编辑合成", "通用编辑合成",
        "保留背景", "颜色匹配", "效果图保护区",
    ]

    def composite_edit(
        self,
        original_image=None,
        edited_image=None,
        delta_e_threshold=-1.0,
        flow_quality="medium",
        use_occlusion=False,
        grow_mask_pct=0.0,
        mask_feather_pct=2.0,
        fill_holes=True,
        fill_borders=True,
        color_match_blend=1.0,
        poisson_blend_edges=False,
        mask=None,
    ):
        available_image = edited_image if edited_image is not None else original_image
        if original_image is None or edited_image is None:
            if available_image is None:
                empty_image = torch.zeros((1, 1, 1, 3), dtype=torch.float32)
                empty_mask = torch.zeros((1, 1, 1), dtype=torch.float32)
                return (empty_image, empty_mask)
            empty_mask = torch.zeros(
                (
                    available_image.shape[0],
                    available_image.shape[1],
                    available_image.shape[2],
                ),
                device=available_image.device,
                dtype=available_image.dtype,
            )
            return (available_image, empty_mask)

        if cv2 is None:
            raise RuntimeError(
                "Time Offset Repair v2 requires OpenCV (cv2). "
                "Install it in the ComfyUI Python environment and restart ComfyUI."
            ) from _CV2_IMPORT_ERROR
        if original_image.ndim != 4 or original_image.shape[-1] not in (1, 3, 4):
            raise ValueError("original_image must be a ComfyUI IMAGE batch shaped [B,H,W,C].")
        if edited_image.ndim != 4 or edited_image.shape[-1] not in (1, 3, 4):
            raise ValueError("edited_image must be a ComfyUI IMAGE batch shaped [B,H,W,C].")
        if mask is not None and mask.ndim != 3:
            raise ValueError("mask must be a ComfyUI MASK batch shaped [B,H,W].")

        original_batch = original_image.shape[0]
        edited_batch = edited_image.shape[0]
        if edited_batch == 1 and original_batch > 1:
            edited_image = edited_image.expand(original_batch, -1, -1, -1)
        elif original_batch == 1 and edited_batch > 1:
            original_image = original_image.expand(edited_batch, -1, -1, -1)
        elif original_batch != edited_batch:
            raise ValueError(
                "Image batches must have the same length, "
                "or one input must contain a single image."
            )

        if mask is not None:
            if mask.shape[0] == 1 and original_image.shape[0] > 1:
                mask = mask.expand(original_image.shape[0], -1, -1)
            elif mask.shape[0] != original_image.shape[0]:
                raise ValueError(
                    "Mask batch must match the image batch, or contain a single mask."
                )

        composites = []
        masks = []
        mask_items = mask if mask is not None else [None] * original_image.shape[0]
        for reference, edited, control_mask in zip(original_image, edited_image, mask_items):
            composite, change_mask = _ti_composite_pair(
                reference,
                edited,
                control_mask,
                mask_feather_pct,
                delta_e_threshold,
                flow_quality,
                use_occlusion,
                fill_holes,
                fill_borders,
                grow_mask_pct,
                color_match_blend,
                poisson_blend_edges,
            )
            composites.append(torch.from_numpy(np.ascontiguousarray(composite)))
            masks.append(torch.from_numpy(np.ascontiguousarray(change_mask)))

        composite_tensor = torch.stack(composites).to(
            device=original_image.device, dtype=original_image.dtype
        )
        mask_tensor = torch.stack(masks).to(
            device=original_image.device, dtype=original_image.dtype
        )
        return (composite_tensor, mask_tensor)
