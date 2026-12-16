# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Offset Repair v3 - fast, explicit pixel-shift and colour-shift repair.

The rule is deliberately simple:

* **Pixel shift** - the generated image is geometrically registered to the
  original with SIFT. Areas the transform cannot cover are kept from the
  original image, so edge warps / black borders never leak in.
* **Colour shift** - wherever the *structure* is unchanged, the original
  image is kept outright. A brightness or colour change with identical content
  is repaired unconditionally, however large the colour difference is. No
  colour threshold is exposed or applied.
* **Real edits** - regions whose edge structure changed keep the generated
  image's own content and colours.

Only OpenCV native operations at a bounded analysis resolution are used: no
optical flow, no per-pixel Python loops. This is markedly faster than v2 while
keeping the colour-repair step that matters.
"""

import math

import numpy as np
import torch

try:
    import cv2
except Exception as exc:  # Keep the node pack loadable without OpenCV.
    cv2 = None
    _CV2_IMPORT_ERROR = exc
else:
    _CV2_IMPORT_ERROR = None


_MAX_ANALYSIS_EDGE = 1536


def _v3_resize_for_analysis(image, max_edge=_MAX_ANALYSIS_EDGE):
    height, width = image.shape[:2]
    scale = min(1.0, max_edge / max(width, height))
    if scale >= 0.9999:
        return image
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    return cv2.resize(image, size, interpolation=cv2.INTER_AREA)


def _v3_gray_for_features(rgb):
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    # CLAHE keeps feature matching stable under moderate exposure shifts.
    return cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)


def _v3_estimate_homography(reference_rgb, edited_rgb):
    """Transform from edited-image coordinates to reference coordinates."""
    reference_gray = _v3_gray_for_features(reference_rgb)
    edited_gray = _v3_gray_for_features(edited_rgb)

    if hasattr(cv2, "SIFT_create"):
        detector = cv2.SIFT_create(nfeatures=5000, contrastThreshold=0.015)
        norm = cv2.NORM_L2
        ratio = 0.76
    else:
        detector = cv2.ORB_create(nfeatures=6000, fastThreshold=8)
        norm = cv2.NORM_HAMMING
        ratio = 0.80

    ref_points, ref_desc = detector.detectAndCompute(reference_gray, None)
    edit_points, edit_desc = detector.detectAndCompute(edited_gray, None)
    if ref_desc is None or edit_desc is None or len(ref_desc) < 8 or len(edit_desc) < 8:
        return None

    matcher = cv2.BFMatcher(norm)
    pairs = matcher.knnMatch(edit_desc, ref_desc, k=2)
    good = [first for first, second in pairs if first.distance < ratio * second.distance]
    if len(good) < 8:
        return None

    source = np.float32([edit_points[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
    target = np.float32([ref_points[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    robust_method = getattr(cv2, "USAC_MAGSAC", cv2.RANSAC)
    transform, inliers = cv2.findHomography(
        source, target, robust_method, 3.0,
        maxIters=10000, confidence=0.999,
    )
    if transform is None or inliers is None:
        return None
    inlier_count = int(inliers.sum())
    if inlier_count < 8 or inlier_count / len(good) < 0.12:
        return None
    if not np.isfinite(transform).all():
        return None

    edit_h, edit_w = edited_rgb.shape[:2]
    ref_h, ref_w = reference_rgb.shape[:2]
    corners = np.float32([[[0, 0], [edit_w, 0], [edit_w, edit_h], [0, edit_h]]])
    projected = cv2.perspectiveTransform(corners, transform)[0]
    area_ratio = abs(cv2.contourArea(projected)) / max(1.0, ref_w * ref_h)
    center = projected.mean(axis=0)
    if not (0.35 <= area_ratio <= 2.8):
        return None
    if not (-0.4 * ref_w <= center[0] <= 1.4 * ref_w and -0.4 * ref_h <= center[1] <= 1.4 * ref_h):
        return None
    return transform


def _v3_full_resolution_transform(work_transform, source_size, target_size,
                                  source_work_size, target_work_size):
    source_w, source_h = source_size
    target_w, target_h = target_size
    source_work_w, source_work_h = source_work_size
    target_work_w, target_work_h = target_work_size
    source_scale = np.diag([source_work_w / source_w, source_work_h / source_h, 1.0])
    target_scale = np.diag([target_work_w / target_w, target_work_h / target_h, 1.0])
    return np.linalg.inv(target_scale) @ work_transform @ source_scale


def _v3_structural_difference(reference_rgb, edited_rgb):
    """Edge/shape change that intentionally ignores global colour drift."""
    reference_l = cv2.cvtColor(reference_rgb, cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32)
    edited_l_u8 = cv2.cvtColor(edited_rgb, cv2.COLOR_RGB2LAB)[..., 0]
    edited_l = edited_l_u8.astype(np.float32)
    ref_x = cv2.Sobel(reference_l, cv2.CV_32F, 1, 0, ksize=3)
    ref_y = cv2.Sobel(reference_l, cv2.CV_32F, 0, 1, ksize=3)
    edit_x = cv2.Sobel(edited_l, cv2.CV_32F, 1, 0, ksize=3)
    edit_y = cv2.Sobel(edited_l, cv2.CV_32F, 0, 1, ksize=3)
    ref_mag = cv2.magnitude(ref_x, ref_y)
    edit_mag = cv2.magnitude(edit_x, edit_y)
    denom = ref_mag * edit_mag + 1e-5
    cosine = np.clip((ref_x * edit_x + ref_y * edit_y) / denom, -1.0, 1.0)
    orientation_change = 1.0 - np.abs(cosine)
    relative_strength_change = np.abs(ref_mag - edit_mag) / (ref_mag + edit_mag + 24.0)
    both_flat = (ref_mag < 10.0) & (edit_mag < 10.0)
    only_one_edge = (np.maximum(ref_mag, edit_mag) > 18.0) & (np.minimum(ref_mag, edit_mag) < 6.0)
    difference = 0.55 * relative_strength_change + 0.45 * orientation_change
    difference[both_flat] = 0.0
    difference[only_one_edge] = np.maximum(difference[only_one_edge], 0.55)
    # Clipped highlights/shadows carry no structure: a large exposure change
    # that saturates pixels must not be mistaken for a content edit.
    clipped = (edited_l_u8 >= 250) | (edited_l_u8 <= 5)
    difference[clipped] = 0.0
    return np.clip(difference, 0.0, 1.0)


def _v3_auto_structure_threshold(structural):
    """Pick the edit/no-edit split from the structure map itself.

    Otsu is computed only over the non-zero differences so a large flat
    (unchanged) background cannot dominate the histogram. The result is
    clamped around the proven 0.30 level: exposure noise alone never becomes
    an edit, while any genuine edge/shape change still crosses the split.
    """
    values = structural[structural > 0.02].reshape(-1)
    if values.size < 128:
        return 0.30
    hist = np.bincount(
        np.minimum((values * 255.0).astype(np.int32), 255), minlength=256
    ).astype(np.float64)
    total = float(hist.sum())
    if total <= 0.0:
        return 0.30
    levels = np.arange(256, dtype=np.float64)
    sum_all = float(np.dot(levels, hist))
    weight_bg = 0.0
    sum_bg = 0.0
    best_score = -1.0
    best = 0.30
    for level in range(256):
        weight_bg += hist[level]
        if weight_bg <= 0.0:
            continue
        weight_fg = total - weight_bg
        if weight_fg <= 0.0:
            break
        sum_bg += level * hist[level]
        mean_bg = sum_bg / weight_bg
        mean_fg = (sum_all - sum_bg) / weight_fg
        score = weight_bg * weight_fg * (mean_bg - mean_fg) ** 2
        if score > best_score:
            best_score = score
            best = level / 255.0
    return float(np.clip(best, 0.25, 0.50))


def _v3_remove_small_components(mask):
    count, labels, stats, _centroids = cv2.connectedComponentsWithStats(
        mask.astype(np.uint8), connectivity=8
    )
    minimum_area = max(12, int(mask.size * 0.000006))
    keep = np.zeros(count, dtype=np.uint8)
    for label in range(1, count):
        if stats[label, cv2.CC_STAT_AREA] >= minimum_area:
            keep[label] = 1
    return keep[labels].astype(np.uint8)


def _v3_feather(mask, feather_pixels):
    """Independent feather: Gaussian halo plus a morphological solid core.

    The Gaussian supplies a gradual fade outside the detected boundary, while
    erosion guarantees that
    the interior of a change region stays fully opaque. The width argument is
    derived from the configured percentage of the image diagonal.
    """
    feather_pixels = float(feather_pixels or 0.0)
    mask = np.clip(np.asarray(mask, dtype=np.float32), 0.0, 1.0)
    if feather_pixels <= 0:
        return mask
    binary = (mask >= 0.5).astype(np.uint8)
    if not binary.any():
        return mask

    radius = max(1, int(round(feather_pixels)))
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (radius * 2 + 1, radius * 2 + 1))

    # Grow a support area first, then blur it. This keeps the original boundary
    # strong while giving a gradual fade beyond it.
    support = cv2.dilate(binary, kernel, iterations=1)
    sigma = max(0.8, feather_pixels)
    halo = cv2.GaussianBlur(
        support.astype(np.float32), (0, 0), sigmaX=sigma, sigmaY=sigma
    )

    # Eroded interior stays fully opaque however wide the halo becomes.
    core = cv2.erode(binary, kernel, iterations=1).astype(np.float32)
    alpha = np.maximum(halo, core)
    alpha[binary > 0] = 1.0
    return np.clip(alpha, 0.0, 1.0)


def _v3_composite_pair(reference_tensor, edited_tensor, feather_pct):
    reference_channels = reference_tensor.shape[-1]
    reference = np.clip(
        reference_tensor.detach().to(device="cpu", dtype=torch.float32).numpy(), 0.0, 1.0
    )
    edited = np.clip(
        edited_tensor.detach().to(device="cpu", dtype=torch.float32).numpy(), 0.0, 1.0
    )
    reference_rgb = np.round(reference[..., :3] * 255.0).astype(np.uint8)
    edited_rgb = np.round(edited[..., :3] * 255.0).astype(np.uint8)
    if reference.shape[-1] == 1:
        reference_rgb = np.repeat(np.round(reference * 255.0).astype(np.uint8), 3, axis=2)
    if edited.shape[-1] == 1:
        edited_rgb = np.repeat(np.round(edited * 255.0).astype(np.uint8), 3, axis=2)

    target_h, target_w = reference_rgb.shape[:2]
    source_h, source_w = edited_rgb.shape[:2]
    ref_work = _v3_resize_for_analysis(reference_rgb)
    edit_work = _v3_resize_for_analysis(edited_rgb)
    target_work_h, target_work_w = ref_work.shape[:2]
    source_work_h, source_work_w = edit_work.shape[:2]

    transform_work = _v3_estimate_homography(ref_work, edit_work)
    if transform_work is None:
        transform_work = _v3_fallback_transform(
            (source_work_w, source_work_h), (target_work_w, target_work_h)
        )
    transform_full = _v3_full_resolution_transform(
        transform_work,
        (source_w, source_h), (target_w, target_h),
        (source_work_w, source_work_h), (target_work_w, target_work_h),
    )

    # Pixel-shift repair: geometric registration, then keep original wherever
    # the transform has no valid source pixels.
    aligned = cv2.warpPerspective(
        edited_rgb, transform_full, (target_w, target_h),
        flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0),
    )
    valid = cv2.warpPerspective(
        np.full((source_h, source_w), 255, dtype=np.uint8),
        transform_full, (target_w, target_h),
        flags=cv2.INTER_NEAREST, borderMode=cv2.BORDER_CONSTANT, borderValue=0,
    ) > 0
    aligned_work = _v3_resize_for_analysis(aligned)

    # Colour-shift repair is unconditional: any pixel whose structure is
    # unchanged keeps the original image, no matter how large its colour or
    # brightness difference is. Only structural changes count as real edits.
    structural = _v3_structural_difference(ref_work, aligned_work)
    threshold = _v3_auto_structure_threshold(structural)
    changed = structural > threshold

    binary = changed.astype(np.uint8)
    binary = cv2.morphologyEx(binary, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    binary = _v3_remove_small_components(binary)

    # Grow slightly so the edit edge is not surrounded by original-colour fringe.
    grow = max(2, round(max(target_work_h, target_work_w) / 700))
    kernel = grow * 2 + 1
    binary = cv2.dilate(binary, np.ones((kernel, kernel), np.uint8), iterations=1)

    diag = math.hypot(target_work_h, target_work_w)
    feather_pixels = float(feather_pct) * diag / 100.0
    alpha_work = _v3_feather(binary.astype(np.float32), feather_pixels)

    alpha = cv2.resize(
        alpha_work, (target_w, target_h), interpolation=cv2.INTER_LINEAR
    )
    alpha = np.clip(alpha, 0.0, 1.0) * valid.astype(np.float32)

    base = reference_rgb.astype(np.float32) / 255.0
    edit = aligned.astype(np.float32) / 255.0
    # Interior of a colour-drift area keeps the ORIGINAL colours. Aligned edit
    # content is used only where the mask says the content really changed.
    composite_rgb = base * (1.0 - alpha[..., None]) + edit * alpha[..., None]
    composite_rgb = np.clip(composite_rgb, 0.0, 1.0)

    if reference_channels == 1:
        gray = cv2.cvtColor(
            np.round(composite_rgb * 255.0).astype(np.uint8), cv2.COLOR_RGB2GRAY
        )
        composite = (gray.astype(np.float32) / 255.0)[..., None]
    elif reference_channels == 4:
        composite = np.concatenate((composite_rgb, reference[..., 3:4]), axis=2)
    else:
        composite = composite_rgb
    return composite.astype(np.float32), alpha.astype(np.float32)


def _v3_fallback_transform(source_size, target_size):
    source_w, source_h = source_size
    target_w, target_h = target_size
    scale_x = target_w / max(1, source_w)
    scale_y = target_h / max(1, source_h)
    return np.array(
        [[scale_x, 0.0, 0.0], [0.0, scale_y, 0.0], [0.0, 0.0, 1.0]],
        dtype=np.float64,
    )


class EditCompositeV3:
    """Fast pixel-shift + colour-shift repair with automatic edit detection."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "feather_pct": (
                    "FLOAT", {
                        "default": 2.0, "min": 0.0, "max": 10.0, "step": 0.25,
                        "tooltip": (
                            "遮罩羽化(对角线百分比)：柔化编辑区边缘，默认 2.0 最自然完整；"
                            "0=硬边，数值越大越柔和但过渡越宽。/ Mask feather (% of diagonal): "
                            "softens edit edges. Default 2.0 is the natural sweet spot; 0 = hard edge."
                        ),
                    },
                ),
            },
            "optional": {
                "edited_image": (
                    "IMAGE", {
                        "tooltip": (
                            "效果图：AI 编辑/换装后的图，作为真实改动区的内容来源。/ Effect image: "
                            "the AI-edited image, content source for genuinely changed areas."
                        ),
                    },
                ),
                "original_image": (
                    "IMAGE", {
                        "tooltip": (
                            "原图：对齐基准与颜色基准；像素偏移、颜色偏移、未改动区都保留原图。/ "
                            "Original image: alignment and colour reference; kept wherever there is "
                            "pixel shift, colour shift, or no real edit."
                        ),
                    },
                ),
            },
        }

    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("composited_image", "change_mask")
    FUNCTION = "composite_edit"
    CATEGORY = "Time image/图像"
    DESCRIPTION = (
        "Fast offset repair: register the edit to the original, keep original "
        "pixels wherever structure is unchanged (colour/brightness shifts are "
        "always repaired), and use generated content only where the structure "
        "really changed. The edit split is decided automatically. No mask input."
    )
    SEARCH_ALIASES = [
        "offset repair v3", "colour shift", "color correction", "color match",
        "edit composite", "偏移修复", "颜色偏移", "融合", "换装",
    ]

    def composite_edit(self, feather_pct=2.0, edited_image=None, original_image=None):
        if cv2 is None:
            raise RuntimeError(f"OpenCV is required by Offset Repair v3: {_CV2_IMPORT_ERROR}")
        if original_image is None:
            return (edited_image, torch.zeros(
                (edited_image.shape[0], edited_image.shape[1], edited_image.shape[2]),
                device=edited_image.device, dtype=edited_image.dtype,
            )) if edited_image is not None else (None, None)
        if edited_image is None:
            return (original_image, torch.zeros(
                (original_image.shape[0], original_image.shape[1], original_image.shape[2]),
                device=original_image.device, dtype=original_image.dtype,
            ))

        composites = []
        masks = []
        for index in range(original_image.shape[0]):
            ref = original_image[index]
            edit = edited_image[index] if edited_image.shape[0] > 1 else edited_image[0]
            composite, alpha = _v3_composite_pair(ref, edit, feather_pct)
            composites.append(torch.from_numpy(composite))
            masks.append(torch.from_numpy(alpha))
        return (
            torch.stack(composites).to(device=original_image.device, dtype=original_image.dtype),
            torch.stack(masks).to(device=original_image.device, dtype=torch.float32),
        )
