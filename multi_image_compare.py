# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Result-only viewer for the horizontal multi-image comparison sheet.

All image inputs and settings live in Time・多图排版. This node just takes the
finished IMAGE and shows it through ComfyUI's native image preview, which works
in both the classic canvas and Nodes 2.0 without custom DOM/canvas painting.
"""

import torch

import nodes


class TimeMultiImageCompare:
    """Display the finished comparison image; no inputs beyond the image."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE",),
            }
        }

    RETURN_TYPES = ()
    OUTPUT_NODE = True
    FUNCTION = "show"
    CATEGORY = "Time image/图像"
    DESCRIPTION = (
        "Result-only viewer. Connect the IMAGE from Time・多图排版 to show the "
        "horizontal comparison. Uses ComfyUI's native preview in both canvases."
    )
    SEARCH_ALIASES = [
        "time 多图对比", "多图对比", "结果预览", "显示结果",
        "multi image compare", "image result viewer", "compare result",
    ]

    def show(self, image):
        if not isinstance(image, torch.Tensor):
            raise ValueError("请输入 IMAGE 类型 / Connect an IMAGE input.")
        if image.ndim != 4 or image.shape[-1] not in (1, 3, 4):
            raise ValueError(
                f"IMAGE 维度应为 [B,H,W,C] 且通道为 1/3/4；实际为 {tuple(image.shape)}"
            )
        preview = image.detach().to(device="cpu", dtype=torch.float32).clamp(0, 1)
        if preview.shape[-1] == 1:
            preview = preview.repeat(1, 1, 1, 3)
        elif preview.shape[-1] == 4:
            preview = preview[..., :3]
        saved = nodes.PreviewImage().save_images(preview.contiguous())
        return {"ui": {"images": saved["ui"]["images"]}, "result": ()}
