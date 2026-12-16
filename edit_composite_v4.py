"""Offset Repair v4: bounded global alignment and automatic edit compositing.

Uses one rigid-like global transform, structure-aware difference detection,
and inward feathering to retain source pixels in unchanged areas.
"""

import math

import numpy as np
import torch

try:
    import cv2
except Exception as exc:
    cv2 = None
    _CV2_IMPORT_ERROR = exc
else:
    _CV2_IMPORT_ERROR = None


_ANALYSIS_EDGE = 1024
_FLOW_EDGE = 768


def _to_rgb_u8(tensor):
    arr = np.clip(tensor.detach().to(device="cpu", dtype=torch.float32).numpy(), 0.0, 1.0)
    if arr.shape[-1] == 1:
        arr = np.repeat(arr, 3, axis=-1)
    return np.round(arr[..., :3] * 255.0).astype(np.uint8)


def _scaled(image, edge):
    h, w = image.shape[:2]
    ratio = min(1.0, float(edge) / max(h, w))
    if ratio == 1.0:
        return image
    size = (max(1, round(w * ratio)), max(1, round(h * ratio)))
    return cv2.resize(image, size, interpolation=cv2.INTER_AREA)


def _register_global(reference, generated):
    """Estimate a bounded similarity transform; never fit a locally bending warp."""
    ref_small = _scaled(reference, _ANALYSIS_EDGE)
    gen_small = _scaled(generated, _ANALYSIS_EDGE)
    ref_gray = cv2.cvtColor(ref_small, cv2.COLOR_RGB2GRAY)
    gen_gray = cv2.cvtColor(gen_small, cv2.COLOR_RGB2GRAY)
    detector = cv2.ORB_create(nfeatures=3200, scaleFactor=1.2, nlevels=8, fastThreshold=8)
    kp_ref, desc_ref = detector.detectAndCompute(ref_gray, None)
    kp_gen, desc_gen = detector.detectAndCompute(gen_gray, None)
    identity = np.eye(3, dtype=np.float64)
    if desc_ref is None or desc_gen is None or len(desc_ref) < 8 or len(desc_gen) < 8:
        return identity
    pairs = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(desc_gen, desc_ref, k=2)
    good = [m for pair in pairs if len(pair) == 2 for m, n in [pair] if m.distance < 0.76 * n.distance]
    if len(good) < 8:
        return identity
    src = np.float32([kp_gen[m.queryIdx].pt for m in good]).reshape(-1, 1, 2)
    dst = np.float32([kp_ref[m.trainIdx].pt for m in good]).reshape(-1, 1, 2)
    affine, inliers = cv2.estimateAffinePartial2D(
        src, dst, method=cv2.RANSAC, ransacReprojThreshold=2.5,
        maxIters=2500, confidence=0.995, refineIters=10,
    )
    if affine is None or inliers is None or int(inliers.sum()) < 8:
        return identity
    scale = math.hypot(float(affine[0, 0]), float(affine[1, 0]))
    angle = abs(math.degrees(math.atan2(float(affine[1, 0]), float(affine[0, 0]))))
    shift = math.hypot(float(affine[0, 2]), float(affine[1, 2]))
    if not (0.92 <= scale <= 1.08 and angle <= 5.0 and shift <= 0.12 * math.hypot(*ref_small.shape[:2])):
        return identity
    # Convert analysis-space affine coordinates to full-resolution coordinates.
    sx = reference.shape[1] / ref_small.shape[1]
    sy = reference.shape[0] / ref_small.shape[0]
    to_full = np.diag([sx, sy, 1.0])
    from_full = np.diag([1.0 / sx, 1.0 / sy, 1.0])
    affine3 = np.vstack([affine, [0.0, 0.0, 1.0]])
    return to_full @ affine3 @ from_full


def _difference_layers(reference, generated):
    """Return perceptual colour distance and a grayscale structure-change map."""
    ref_lab = cv2.cvtColor(reference, cv2.COLOR_RGB2LAB).astype(np.float32)
    gen_lab = cv2.cvtColor(generated, cv2.COLOR_RGB2LAB).astype(np.float32)
    # OpenCV's L channel uses 0..255; convert it to the conventional 0..100 scale.
    dl = (ref_lab[..., 0] - gen_lab[..., 0]) * (100.0 / 255.0)
    da = ref_lab[..., 1] - gen_lab[..., 1]
    db = ref_lab[..., 2] - gen_lab[..., 2]
    colour = cv2.magnitude(cv2.magnitude(dl, da), db)

    ref_l = cv2.GaussianBlur(ref_lab[..., 0], (3, 3), 0)
    gen_l = cv2.GaussianBlur(gen_lab[..., 0], (3, 3), 0)
    rx = cv2.Sobel(ref_l, cv2.CV_32F, 1, 0, ksize=3)
    ry = cv2.Sobel(ref_l, cv2.CV_32F, 0, 1, ksize=3)
    gx = cv2.Sobel(gen_l, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(gen_l, cv2.CV_32F, 0, 1, ksize=3)
    rm = cv2.magnitude(rx, ry)
    gm = cv2.magnitude(gx, gy)
    strength = np.abs(rm - gm) / (rm + gm + 28.0)
    cosine = (rx * gx + ry * gy) / (rm * gm + 1e-4)
    orientation = 1.0 - np.clip(cosine, -1.0, 1.0)
    structure = 0.62 * strength + 0.38 * orientation
    structure[(rm < 8.0) & (gm < 8.0)] = 0.0
    one_edge = (np.maximum(rm, gm) > 20.0) & (np.minimum(rm, gm) < 5.0)
    structure[one_edge] = np.maximum(structure[one_edge], 0.55)
    return colour, np.clip(structure, 0.0, 1.0)


def _edit_region(colour, structure):
    """Detect changed content from structure; colour-only drift is never selected."""
    changed = ((structure > 0.29) & (colour > 3.5)) | (structure > 0.52)
    mask = changed.astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    keep = np.zeros(count, dtype=np.uint8)
    min_area = max(16, int(mask.size * 0.00001))
    for label in range(1, count):
        if stats[label, cv2.CC_STAT_AREA] >= min_area:
            keep[label] = 1
    mask = keep[labels].astype(np.uint8)
    # Fill small holes enclosed by a detected edit, avoiding speckled garment interiors.
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    filled = np.zeros_like(mask)
    cv2.drawContours(filled, contours, -1, 1, thickness=cv2.FILLED)
    return cv2.morphologyEx(filled, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))


def _soft_alpha(mask, feather_percent):
    """Feather toward the edit interior so unchanged surroundings stay original."""
    if feather_percent <= 0:
        return mask.astype(np.float32)
    h, w = mask.shape
    radius = max(1.0, float(feather_percent) * math.hypot(h, w) / 100.0)
    inside = cv2.distanceTransform(mask.astype(np.uint8), cv2.DIST_L2, 3)
    ramp = np.clip(inside / radius, 0.0, 1.0)
    alpha = ramp * ramp * (3.0 - 2.0 * ramp)
    alpha[mask == 0] = 0.0
    return alpha.astype(np.float32)


def _process_pair(original_tensor, edited_tensor, feather_pct):
    ref = _to_rgb_u8(original_tensor)
    edit = _to_rgb_u8(edited_tensor)
    h, w = ref.shape[:2]
    transform = _register_global(ref, edit)
    aligned = cv2.warpPerspective(edit, transform, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    ref_small = _scaled(ref, _ANALYSIS_EDGE)
    edit_small = _scaled(aligned, _ANALYSIS_EDGE)
    delta, structural = _difference_layers(ref_small, edit_small)
    mask_small = _edit_region(delta, structural)
    mask = cv2.resize(mask_small, (w, h), interpolation=cv2.INTER_NEAREST)
    alpha = _soft_alpha(mask, feather_pct)
    base = ref.astype(np.float32) / 255.0
    aligned_float = aligned.astype(np.float32) / 255.0
    result = base * (1.0 - alpha[..., None]) + aligned_float * alpha[..., None]
    channels = original_tensor.shape[-1]
    if channels == 1:
        gray = cv2.cvtColor(np.round(result * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
        result = gray.astype(np.float32)[..., None] / 255.0
    elif channels == 4:
        orig = original_tensor.detach().to(device="cpu", dtype=torch.float32).numpy()
        result = np.concatenate((result, orig[..., 3:4]), axis=-1)
    return result.astype(np.float32), alpha.astype(np.float32)


class EditCompositeV4:
    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "feather_pct": ("FLOAT", {"default": 0.75, "min": 0.0, "max": 5.0, "step": 0.25,
                    "tooltip": "编辑区域边缘柔化程度。默认 0.75，尽量保留衣物和细节边缘；0 为硬边，数值越大过渡越宽。/ Feather around detected edits. Default 0.75; 0 disables feathering."}),
            },
            "optional": {
                "edited_image": ("IMAGE", {"tooltip": "AI 编辑后的效果图。/ AI-edited result."}),
                "original_image": ("IMAGE", {"tooltip": "作为对齐和颜色基准的原图。/ Original reference image."}),
            },
        }

    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("composited_image", "change_mask")
    FUNCTION = "composite_edit"
    CATEGORY = "Time image/图像"
    DESCRIPTION = "Align edited image, detect structural changes, suppress colour-only drift, and composite with a soft edge."
    SEARCH_ALIASES = ["offset repair v4", "pixel shift", "colour shift", "偏移修复", "颜色偏移", "像素偏移"]

    def composite_edit(self, feather_pct=0.75, edited_image=None, original_image=None):
        if cv2 is None:
            raise RuntimeError(f"OpenCV is required by Offset Repair v4: {_CV2_IMPORT_ERROR}")
        source = original_image if original_image is not None else edited_image
        if source is None:
            return (None, None)
        if original_image is None or edited_image is None:
            zeros = torch.zeros((source.shape[0], source.shape[1], source.shape[2]), device=source.device, dtype=torch.float32)
            return (source, zeros)
        results, masks = [], []
        for index in range(original_image.shape[0]):
            edited = edited_image[index if edited_image.shape[0] > 1 else 0]
            image, mask = _process_pair(original_image[index], edited, feather_pct)
            results.append(torch.from_numpy(image))
            masks.append(torch.from_numpy(mask))
        return (torch.stack(results).to(device=original_image.device, dtype=original_image.dtype),
                torch.stack(masks).to(device=original_image.device, dtype=torch.float32))
