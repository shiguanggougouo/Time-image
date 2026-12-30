# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Result-only viewer for the horizontal comparison sheet.

All image and video inputs and settings live in Time・图像排版. This node just
takes the finished IMAGE (still or video frame batch) and shows it through
ComfyUI's native preview, which works in both the classic canvas and Nodes 2.0.
"""

import numpy as np
import torch

import nodes

from .multi_image_layout import save_frames_video


class TimeMultiImageCompare:
    """Display the finished comparison image or video; no inputs beyond the result."""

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
        "Result-only viewer. Connect the IMAGE from Time・图像排版 to show the "
        "horizontal comparison (stills or composed video frame batches). Uses "
        "ComfyUI's native preview in both canvases."
    )
    SEARCH_ALIASES = [
        "time 图像对比", "图像对比", "多图对比", "结果预览", "显示结果",
        "image compare", "image result viewer", "compare result",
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

        if preview.shape[0] > 1:
            from PIL import Image

            frames = [
                Image.fromarray(np.round(frame.numpy() * 255).astype(np.uint8), mode="RGB")
                for frame in preview
            ]
            video = save_frames_video(frames, "TimeImageCompare")
            return {"ui": {"videos": [video]}, "result": ()}

        saved = nodes.PreviewImage().save_images(preview.contiguous())
        return {"ui": {"images": saved["ui"]["images"]}, "result": ()}
