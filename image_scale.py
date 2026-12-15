# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: aspect-preserving image scale with optional mask.

The target size is derived from the *input image's own* aspect ratio, so the
result keeps the original proportions. Two sizing modes are available:

* "边长像素" (edge pixels): pin either the shortest or the longest edge to a
  given pixel count, the other edge follows the ratio.
* "百万像素" (megapixels): pick a total pixel count, both edges follow the ratio.

Both modes can snap the final width/height to a multiple (e.g. 32 or 64) for
latent-friendly dimensions. MASK inputs are scaled with nearest-neighbour so
their values and boundaries stay intact, and a single mask is broadcast across
an image batch. Empty / disconnected inputs return empty outputs instead of
raising, so the node is safe anywhere in a workflow.
"""

import math

import numpy as np
import torch
from PIL import Image

_RESAMPLING = {
    "lanczos": Image.Resampling.LANCZOS,
    "bicubic": Image.Resampling.BICUBIC,
    "hamming": Image.Resampling.HAMMING,
    "bilinear": Image.Resampling.BILINEAR,
    "box": Image.Resampling.BOX,
    "nearest": Image.Resampling.NEAREST,
}


def resolve_scale_size(orig_width, orig_height, resolution_mode, edge_limit,
                       edge_resolution, megapixels, round_to_multiple):
    """Compute target (width, height) from the source size.

    Aspect ratio always comes from the source image. Returns integers of at
    least 1, optionally snapped to ``round_to_multiple`` (``"OFF"`` disables).
    """
    width = max(1, int(orig_width))
    height = max(1, int(orig_height))
    ratio = width / height

    if resolution_mode == "百万像素":
        area = max(0.01, float(megapixels)) * 1_000_000
        target_w = math.sqrt(area * ratio)
        target_h = target_w / ratio
    else:  # 边长像素
        edge = max(1, int(edge_resolution))
        if edge_limit == "最短边":
            target_w, target_h = (edge * ratio, edge) if ratio >= 1 else (edge, edge / ratio)
        else:  # 最长边
            target_w, target_h = (edge, edge / ratio) if ratio >= 1 else (edge * ratio, edge)

    if round_to_multiple == "OFF" or round_to_multiple is None:
        final_w = max(1, int(math.floor(target_w + 0.5)))
        final_h = max(1, int(math.floor(target_h + 0.5)))
    else:
        multiple = max(1, int(round_to_multiple))
        final_w = max(multiple, int(math.floor(target_w / multiple + 0.5)) * multiple)
        final_h = max(multiple, int(math.floor(target_h / multiple + 0.5)) * multiple)
    return final_w, final_h


def _resize_image(image, target_w, target_h, pil_filter):
    """High quality per-frame resize using PIL (same path as Res Fixer)."""
    batch, _orig_h, _orig_w, channels = image.shape
    out = []
    for frame in image:
        arr = frame.detach().to(device="cpu", dtype=torch.float32).clamp(0, 1).numpy()
        arr = np.round(arr * 255).astype(np.uint8)
        pil_image = Image.fromarray(arr[:, :, 0], mode="L") if channels == 1 else Image.fromarray(arr)
        if pil_image.size != (target_w, target_h):
            pil_image = pil_image.resize((target_w, target_h), pil_filter)
        resized = np.asarray(pil_image).astype(np.float32) / 255.0
        if channels == 1:
            resized = resized[:, :, None]
        out.append(torch.from_numpy(np.ascontiguousarray(resized)))
    return torch.stack(out).to(device=image.device, dtype=image.dtype)


def _resize_mask(mask, target_w, target_h, target_batch):
    """Nearest-neighbour mask resize; align the mask batch with the image batch.

    A single mask is broadcast to every image frame; when there are more masks
    than needed they are trimmed. This keeps MASK output shape in sync with the
    scaled IMAGE so downstream nodes can rely on a 1:1 pairing.
    """
    if mask.ndim == 2:
        mask = mask.unsqueeze(0)
    mask_batch = mask.shape[0]
    idx = torch.arange(target_batch, device=mask.device) % mask_batch
    mask = mask[idx]
    result = torch.nn.functional.interpolate(
        mask.unsqueeze(1).float(), size=(target_h, target_w), mode="nearest"
    ).squeeze(1)
    return result


class TimeImageScale:
    """Scale an IMAGE (and optional MASK) while preserving its aspect ratio."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "resolution_mode": (["边长像素", "百万像素"], {"default": "边长像素"}),
                "edge_limit": (["最短边", "最长边"], {"default": "最长边"}),
                "edge_resolution": ("INT", {"default": 1024, "min": 16, "max": 16384, "step": 1}),
                "megapixels": ("FLOAT", {"default": 1.0, "min": 0.01, "max": 64.0, "step": 0.1}),
                "round_to_multiple": (["OFF", 2, 4, 8, 16, 32, 64, 128], {"default": 32}),
                "method": (list(_RESAMPLING), {"default": "lanczos"}),
            },
            "optional": {
                "image": ("IMAGE",),
                "mask": ("MASK",),
            },
        }

    RETURN_TYPES = ("IMAGE", "MASK", "INT", "INT")
    RETURN_NAMES = ("image", "mask", "width", "height")
    FUNCTION = "scale"
    CATEGORY = "Time image/图像"
    DESCRIPTION = (
        "Scale an image by its own aspect ratio. Pin the shortest/longest edge "
        "to a pixel count or pick a megapixel target; optionally snap to a "
        "multiple. MASK scales with nearest-neighbour. Empty input stays empty."
    )
    SEARCH_ALIASES = [
        "image scale", "resize image", "scale image", "aspect resize",
        "megapixels resize", "edge resize", "图像缩放", "按比例缩放", "缩放图像", "分辨率缩放",
    ]

    def scale(self, resolution_mode="边长像素", edge_limit="最长边",
              edge_resolution=1024, megapixels=1.0, round_to_multiple=32,
              method="lanczos", image=None, mask=None):
        # Null-safe: an empty / disconnected image simply passes through.
        if (not isinstance(image, torch.Tensor) or image.ndim != 4
                or image.shape[0] == 0 or image.shape[1] <= 0 or image.shape[2] <= 0):
            return (None, None, 0, 0)

        if resolution_mode not in ("边长像素", "百万像素"):
            resolution_mode = "边长像素"
        if method not in _RESAMPLING:
            method = "lanczos"

        orig_h, orig_w = image.shape[1], image.shape[2]
        target_w, target_h = resolve_scale_size(
            orig_w, orig_h, resolution_mode, edge_limit,
            edge_resolution, megapixels, round_to_multiple,
        )

        image_out = _resize_image(image, target_w, target_h, _RESAMPLING[method])

        mask_out = None
        if isinstance(mask, torch.Tensor) and mask.numel() > 0:
            mask_out = _resize_mask(mask, target_w, target_h, image.shape[0]).to(
                device=mask.device, dtype=mask.dtype
            )

        return (image_out, mask_out, target_w, target_h)
