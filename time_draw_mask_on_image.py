# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

import torch
import torch.nn.functional as F


def _parse_color(text, opacity):
    """Parse #RGB / #RGBA / #RRGGBB / #RRGGBBAA or 'R, G, B[, A]' into (rgb, alpha)."""
    raw = str(text or "").strip()
    alpha = 1.0
    if raw.startswith("#"):
        h = raw[1:].strip()
        if len(h) == 3:
            vals = [int(c * 2, 16) / 255.0 for c in h]
        elif len(h) == 4:
            vals = [int(c * 2, 16) / 255.0 for c in h]
        elif len(h) in (6, 8):
            vals = [int(h[i:i + 2], 16) / 255.0 for i in range(0, len(h), 2)]
        else:
            raise ValueError(f"Invalid hex color: {raw}")
        rgb = vals[:3]
        if len(vals) > 3:
            alpha = vals[3]
    else:
        parts = [p.strip() for p in raw.split(",") if p.strip()]
        if len(parts) < 3:
            raise ValueError(f"Color must be '#RRGGBB' or 'R, G, B[, A]', got: {raw}")
        vals = []
        for p in parts:
            v = float(p)
            vals.append(v / 255.0 if v > 1.0 else v)
        rgb = vals[:3]
        if len(vals) > 3:
            alpha = vals[3]
    rgb = [max(0.0, min(1.0, float(c))) for c in rgb]
    return rgb, max(0.0, min(1.0, float(alpha) * float(opacity)))


def _morph(mask, amount):
    """Positive amount dilates (expands), negative erodes (shrinks), in pixels."""
    r = int(abs(amount))
    if r <= 0:
        return mask
    k = 2 * r + 1
    if amount > 0:
        padded = F.pad(mask, (r, r, r, r), value=0.0)
        return F.max_pool2d(padded, (k, k), stride=1, padding=0)
    # Erosion: outside is treated as white so edges shrink cleanly.
    padded = F.pad(-mask, (r, r, r, r), value=1.0)
    return -F.max_pool2d(padded, (k, k), stride=1, padding=0)


def _feather(mask, radius):
    """Separable Gaussian blur; radius is the kernel radius in pixels."""
    r = int(radius)
    if r <= 0:
        return mask
    sigma = max(r / 2.0, 0.5)
    x = torch.arange(-r, r + 1, device=mask.device, dtype=mask.dtype)
    kernel = torch.exp(-0.5 * (x / sigma) ** 2)
    kernel = kernel / kernel.sum()
    m = F.conv2d(mask, kernel.view(1, 1, 1, -1), padding=(0, r))
    m = F.conv2d(m, kernel.view(1, 1, -1, 1), padding=(r, 0))
    return m.clamp(0.0, 1.0)


class TimeDrawMaskOnImage:
    """Overlay a pickable color on an image using a mask, with grow and feather."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
                "mask": ("MASK",),
                "color": ("STRING", {
                    "default": "#e63946",
                    "multiline": False,
                    "tooltip": "Overlay color: #RRGGBB (use the color swatch on the node) or 'R, G, B[, A]' in 0-255.",
                }),
                "color_opacity": ("FLOAT", {
                    "default": 0.5, "min": 0.0, "max": 1.0, "step": 0.01,
                    "tooltip": "Opacity of the overlay color (0 = invisible, 1 = solid).",
                }),
                "mask_expand": ("INT", {
                    "default": 0, "min": -128, "max": 256, "step": 1,
                    "tooltip": "Grow the mask in pixels (>0) or shrink it (<0) before blending.",
                }),
                "mask_feather": ("INT", {
                    "default": 0, "min": 0, "max": 256, "step": 1,
                    "tooltip": "Gaussian feather radius in pixels applied after expansion.",
                }),
            }
        }

    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("图像", "遮罩")
    FUNCTION = "apply"
    CATEGORY = "Time image/工具"
    DESCRIPTION = (
        "Blend a chosen color onto an image wherever the mask is white. "
        "Includes an intuitive on-node color picker, color opacity, mask expansion "
        "(negative to shrink) and Gaussian feather, and returns the processed mask."
    )
    SEARCH_ALIASES = [
        "draw mask on image", "mask overlay", "color mask", "mask paint",
        "在图像上绘制遮罩", "遮罩着色", "遮罩叠加", "绘制遮罩", "遮罩羽化", "遮罩扩展",
    ]

    def apply(self, image, mask, color="#e63946", color_opacity=0.5, mask_expand=0, mask_feather=0):
        rgb, alpha = _parse_color(color, color_opacity)
        device = image.device
        in_image = image.to(device).clone()
        in_mask = mask.to(device).clone().float()
        B, H, W, C = in_image.shape

        if in_mask.ndim == 2:
            in_mask = in_mask.unsqueeze(0)
        elif in_mask.ndim > 3:
            in_mask = in_mask.reshape(-1, in_mask.shape[-2], in_mask.shape[-1])

        if in_mask.shape[1] != H or in_mask.shape[2] != W:
            in_mask = F.interpolate(
                in_mask.unsqueeze(1), size=(H, W), mode="bilinear", align_corners=False
            ).squeeze(1)

        BM = in_mask.shape[0]
        if B > BM:
            in_mask = in_mask.repeat((B + BM - 1) // BM, 1, 1)[:B]
        elif BM > B:
            in_mask = in_mask[:B]

        m = in_mask.clamp(0.0, 1.0).unsqueeze(1)
        m = _morph(m, int(mask_expand))
        m = _feather(m, int(mask_feather))
        m = m.clamp(0.0, 1.0)

        fill = torch.tensor(rgb, dtype=in_image.dtype, device=device).view(1, 1, 1, 3)
        blend = (m * alpha).squeeze(1).unsqueeze(-1)  # [B, H, W, 1]

        out = in_image
        if C >= 3:
            rgb_out = in_image[..., :3] * (1.0 - blend) + fill * blend
            if C == 4:
                a_out = torch.maximum(in_image[..., 3:4], blend)
                out = torch.cat((rgb_out, a_out), dim=-1)
            else:
                out = rgb_out

        return (out, m.squeeze(1).cpu())
