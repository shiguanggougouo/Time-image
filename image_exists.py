# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: report whether an IMAGE input carries any content."""

import torch


class TimeImageExists:
    """Check an (optional) IMAGE input and output a BOOLEAN plus a pass-through image."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                # A required widget keeps the node executable even with no image
                # connected, so a disconnected input can report False.
                "treat_blank_as_empty": ("BOOLEAN", {"default": False}),
            },
            "optional": {
                "image": ("IMAGE",),
            },
        }

    RETURN_TYPES = ("IMAGE", "BOOLEAN")
    RETURN_NAMES = ("image", "boolean")
    FUNCTION = "check_image_exists"
    CATEGORY = "Time image/工具"
    DESCRIPTION = "Check whether an IMAGE input has content; output a BOOLEAN and pass the image through."
    SEARCH_ALIASES = [
        "time 存在布尔", "存在布尔", "图像是否存在", "判断图像", "是否有图像",
        "image exists", "image present", "is image empty", "has image", "image boolean",
    ]

    @staticmethod
    def _blank_image(image):
        """Return a tiny blank IMAGE so downstream nodes never receive None."""
        device = image.device if isinstance(image, torch.Tensor) else None
        dtype = image.dtype if isinstance(image, torch.Tensor) else torch.float32
        return torch.zeros((1, 1, 1, 3), dtype=dtype, device=device)

    @staticmethod
    def _has_content(image, treat_blank_as_empty):
        """True when the input is a usable, non-empty image tensor."""
        if image is None:
            return False
        if isinstance(image, (list, tuple)):
            if len(image) == 0:
                return False
            try:
                image = torch.as_tensor(image)
            except (TypeError, ValueError):
                return False
        if not isinstance(image, torch.Tensor):
            return False
        if image.ndim < 3 or image.numel() == 0 or any(dim <= 0 for dim in image.shape):
            return False
        data = image.detach()
        # All-NaN tensors carry no usable pixels.
        if image.is_floating_point() and bool(torch.isnan(data).all()):
            return False
        # An all-zero (pure black / fully transparent) frame can optionally
        # be treated as "no content".
        if treat_blank_as_empty and int(torch.count_nonzero(data)) == 0:
            return False
        return True

    def check_image_exists(self, treat_blank_as_empty=False, image=None):
        exists = self._has_content(image, bool(treat_blank_as_empty))
        if isinstance(image, torch.Tensor) and image.ndim >= 3 and image.numel() > 0:
            passed_image = image
        else:
            passed_image = self._blank_image(image)
        return (passed_image, exists)
