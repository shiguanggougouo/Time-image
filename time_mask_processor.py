# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Mask cleanup node: expand / shrink / feather / orphan & hole cleanup.

Every numeric parameter defaults to 0 (no-op), so the node is a transparent
pass-through until the user dials in a value. The processed mask is returned
alongside an RGBA image (original RGB + processed mask as alpha), and a PNG
preview is emitted to ComfyUI's UI output so the image is visible right on the
node after execution.
"""

import os
import random

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image

import folder_paths

try:
    from scipy import ndimage
except ImportError:  # pragma: no cover - ComfyUI ships SciPy
    ndimage = None


def _morph(m, radius, expand=True):
    """Dilate (expand=True) or erode (expand=False) a [B,1,H,W] mask."""
    r = int(radius)
    if r <= 0:
        return m
    k = 2 * r + 1
    if expand:
        padded = F.pad(m, (r, r, r, r), value=0.0)
        return F.max_pool2d(padded, (k, k), stride=1)
    # Erosion: treating outside as white keeps edge pixels from sticking out.
    padded = F.pad(-m, (r, r, r, r), value=1.0)
    return -F.max_pool2d(padded, (k, k), stride=1)


def _feather(m, radius):
    """Separable Gaussian feather on a [B,1,H,W] mask."""
    r = int(radius)
    if r <= 0:
        return m
    sigma = max(r / 2.0, 0.5)
    x = torch.arange(-r, r + 1, device=m.device, dtype=m.dtype)
    kernel = torch.exp(-0.5 * (x / sigma) ** 2)
    kernel = kernel / kernel.sum()
    out = F.conv2d(m, kernel.view(1, 1, 1, -1), padding=(0, r))
    out = F.conv2d(out, kernel.view(1, 1, -1, 1), padding=(r, 0))
    return out.clamp(0.0, 1.0)


def _small_components(mask2d, min_area, foreground=True):
    """Boolean [H,W] mask of 8-connected regions with area < min_area."""
    if ndimage is None:
        raise RuntimeError("SciPy is required for orphan/hole cleanup; please reinstall ComfyUI requirements.")
    src = (mask2d > 0.5) if foreground else (mask2d <= 0.5)
    labels, count = ndimage.label(src, structure=np.ones((3, 3), dtype=np.int32))
    if count <= 0:
        return np.zeros(mask2d.shape, dtype=bool)
    areas = np.bincount(labels.ravel(), minlength=count + 1)
    small = areas < int(min_area)
    small[0] = False
    return small[labels]


def _save_preview(image_tensor):
    """Write a first-frame overlay preview (image + red mask hint) to temp dir."""
    frame = image_tensor[0]
    if frame.shape[-1] == 4:
        rgb = frame[..., :3]
        a = frame[..., 3:4].clamp(0.0, 1.0)
        tint = torch.tensor([1.0, 0.25, 0.3], dtype=rgb.dtype, device=rgb.device).view(1, 1, 3)
        vis = rgb * (1.0 - a * 0.45) + tint * (a * 0.45)
    else:
        vis = frame[..., :3]
    arr = np.clip(255.0 * vis.detach().cpu().numpy(), 0, 255).astype(np.uint8)
    output_dir = folder_paths.get_temp_directory()
    os.makedirs(output_dir, exist_ok=True)
    prefix = "TimeMaskPreview_" + "".join(random.choice("abcdefghijklmnopqrstuvwxyz") for _ in range(5))
    full_folder, filename, counter, subfolder, _ = folder_paths.get_save_image_path(
        prefix, output_dir, arr.shape[1], arr.shape[0]
    )
    name = f"{filename}_{counter:05}_.png"
    Image.fromarray(arr, "RGB").save(os.path.join(full_folder, name), format="PNG", compress_level=1)
    return {"filename": name, "subfolder": subfolder, "type": "temp"}


class TimeMaskProcessor:
    """Common mask cleanup operations with a live in-node image preview."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "mask": ("MASK",),
                "expand": ("INT", {
                    "default": 0, "min": 0, "max": 256, "step": 1,
                    "tooltip": "扩张遮罩（像素），0=不启用 / Expand the mask in pixels, 0=off",
                }),
                "shrink": ("INT", {
                    "default": 0, "min": 0, "max": 256, "step": 1,
                    "tooltip": "收缩遮罩（像素），0=不启用；在扩张之后执行 / Shrink the mask in pixels, 0=off; applied after expand",
                }),
                "feather": ("INT", {
                    "default": 0, "min": 0, "max": 256, "step": 1,
                    "tooltip": "高斯羽化半径（像素），0=不启用；在所有清理之后执行 / Gaussian feather radius in pixels, 0=off; applied after cleanup",
                }),
                "orphan_area": ("INT", {
                    "default": 0, "min": 0, "max": 1000000, "step": 1,
                    "tooltip": "清理孤儿点：清除面积小于该值的孤立亮斑（平方像素），0=不启用 / Remove isolated white blobs smaller than this area (px²), 0=off",
                }),
                "hole_area": ("INT", {
                    "default": 0, "min": 0, "max": 1000000, "step": 1,
                    "tooltip": "填充小孔：填平面积小于该值的封闭暗洞（平方像素），0=不启用 / Fill enclosed dark holes smaller than this area (px²), 0=off",
                }),
                "threshold": ("FLOAT", {
                    "default": 0.0, "min": 0.0, "max": 1.0, "step": 0.01,
                    "tooltip": "二值化阈值（0~1），0=保留原遮罩灰度 / Binarize threshold (0-1), 0=keep original soft mask",
                }),
                "invert": ("INT", {
                    "default": 0, "min": 0, "max": 1, "step": 1,
                    "tooltip": "反转遮罩：0=否，1=是；最后执行 / Invert the final mask: 0=no, 1=yes; applied last",
                }),
            },
            "optional": {
                "image": ("IMAGE",),
            },
        }

    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("图像", "遮罩")
    FUNCTION = "process"
    CATEGORY = "Time image/工具"
    OUTPUT_NODE = True
    DESCRIPTION = (
        "Common mask cleanup: expand, shrink, Gaussian feather, orphan blob removal, "
        "small hole filling, threshold and invert. All numeric parameters default to 0 "
        "(no-op). Outputs the processed mask plus an RGBA image (original RGB with the "
        "processed mask as alpha), and shows an in-node preview of the image with the "
        "mask overlaid in translucent red."
    )
    SEARCH_ALIASES = [
        "mask processor", "mask cleanup", "mask feather", "shrink mask", "grow mask",
        "remove orphan", "fill holes", "threshold mask", "遮罩处理", "遮罩清理",
        "清理孤儿点", "羽化", "收缩", "扩张", "填充孔洞", "遮罩预览",
    ]

    def process(
        self,
        mask,
        expand=0,
        shrink=0,
        feather=0,
        orphan_area=0,
        hole_area=0,
        threshold=0.0,
        invert=0,
        image=None,
    ):
        if not torch.is_tensor(mask):
            raise TypeError("TimeMaskProcessor requires a MASK tensor.")

        device = mask.device
        m = mask.detach().to(device=device, dtype=torch.float32).clone()
        if m.ndim == 2:
            m = m.unsqueeze(0)
        elif m.ndim > 3:
            m = m.reshape(-1, m.shape[-2], m.shape[-1])
        m = m.clamp(0.0, 1.0)

        in_image = image.detach().to(device) if image is not None else None
        if in_image is not None:
            B, H, W, _C = in_image.shape
            if m.shape[-2] != H or m.shape[-1] != W:
                m = F.interpolate(
                    m.unsqueeze(1), size=(H, W), mode="bilinear", align_corners=False
                ).squeeze(1)

        # 1. Threshold (0 keeps the original soft mask)
        if threshold and float(threshold) > 0.0:
            m = (m >= float(threshold)).to(m.dtype)

        # 2-3. Morphology: expand then shrink
        m4 = m.unsqueeze(1)
        m4 = _morph(m4, expand, expand=True)
        m4 = _morph(m4, shrink, expand=False)
        m = m4.squeeze(1)

        # 4-5. Connected-component cleanup (keeps soft edges elsewhere)
        if orphan_area and int(orphan_area) > 0:
            for i in range(m.shape[0]):
                bad = _small_components(m[i].cpu().numpy(), int(orphan_area), foreground=True)
                if bad.any():
                    m[i] *= torch.as_tensor(~bad, dtype=m.dtype, device=m.device)
        if hole_area and int(hole_area) > 0:
            for i in range(m.shape[0]):
                bad = _small_components(m[i].cpu().numpy(), int(hole_area), foreground=False)
                if bad.any():
                    m[i] = torch.maximum(m[i], torch.as_tensor(bad, dtype=m.dtype, device=m.device))

        # 6. Feather
        m = _feather(m.unsqueeze(1), feather).squeeze(1)

        # 7. Invert
        if int(invert) == 1:
            m = 1.0 - m
        m = m.clamp(0.0, 1.0)

        if in_image is not None:
            batch = in_image.shape[0]
            if m.shape[0] > batch:
                m = m[:batch]
            elif m.shape[0] < batch:
                m = m.repeat((batch + m.shape[0] - 1) // m.shape[0], 1, 1)[:batch]
            rgb = in_image[..., :3]
            alpha = m.unsqueeze(-1)
            if in_image.shape[-1] == 4:
                alpha = alpha * in_image[..., 3:4]
            out_image = torch.cat((rgb, alpha.clamp(0.0, 1.0)), dim=-1).to(torch.float32)
        else:
            out_image = m.unsqueeze(-1).expand(-1, -1, -1, 3).contiguous()

        preview = _save_preview(out_image)
        return {"ui": {"images": [preview]}, "result": (out_image, m.cpu())}
