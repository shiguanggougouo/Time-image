# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Null-safe six-input image batch node.

Moved here from the Time CharStudio (Time-CharStudio) custom node package so the
workbench and its helper node live in separate packs. Existing workflows need
to be reloaded with this node after the move; the node type key is now
``TimeCharStudioImageBatch``.
"""

import torch


class TimeCharStudioImageBatch:
    """Batch any connected images while safely skipping empty Time CharStudio lanes."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {},
            "optional": {f"image{i}": ("IMAGE",) for i in range(6)},
        }

    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("图像",)
    FUNCTION = "batch"
    CATEGORY = "Time image/工具"
    DESCRIPTION = (
        "Batch up to six image inputs, skipping disconnected or empty lanes. "
        "Returns a null value when every input is empty."
    )
    SEARCH_ALIASES = ["null safe batch", "batch image", "空值安全批量图像", "批量图像"]

    def batch(self, **kwargs):
        images = [
            image for i in range(6)
            if (image := kwargs.get(f"image{i}")) is not None and image.shape[0] > 0
        ]
        if not images:
            return (None,)

        import comfy.utils

        target = images[0]
        target_height, target_width = target.shape[1:3]
        target_channels = max(image.shape[-1] for image in images)
        compatible = []
        for image in images:
            channels = image.shape[-1]
            if channels < target_channels:
                image = torch.nn.functional.pad(image, (0, target_channels - channels), value=1.0)
            if image.shape[1:3] != (target_height, target_width):
                image = comfy.utils.common_upscale(
                    image.movedim(-1, 1), target_width, target_height, "bilinear", "center"
                ).movedim(1, -1)
            compatible.append(image)
        return (torch.cat(compatible, dim=0),)
