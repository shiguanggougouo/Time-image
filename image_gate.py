# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: pass IMAGE/MASK through, or substitute a safe blank value.

Place this node right after a source that may be empty (e.g. a disabled loader
feeding a scale node). When the image input has no content, the node emits a
tiny all-zero IMAGE and MASK instead of None. Downstream nodes therefore always
receive valid tensors, so the workflow keeps running to completion instead of
erroring on a null input. When content is present, IMAGE and MASK pass through
unchanged.
"""

import torch


def _has_content(value):
    """True only for a non-empty IMAGE/MASK tensor carrying at least one item."""
    if not isinstance(value, torch.Tensor):
        return False
    if value.ndim < 3 or value.numel() == 0:
        return False
    return all(dim > 0 for dim in value.shape)


def _blank_image(reference=None):
    """A minimal all-zero IMAGE (black) so downstream nodes never see None."""
    if isinstance(reference, torch.Tensor) and reference.ndim == 4:
        channels = reference.shape[-1]
        return torch.zeros((1, 1, 1, channels), device=reference.device, dtype=reference.dtype)
    return torch.zeros((1, 1, 1, 3))


def _blank_mask(reference=None):
    """A minimal all-zero MASK (no coverage) matching the image when possible."""
    if isinstance(reference, torch.Tensor) and reference.ndim == 4:
        return torch.zeros(
            (reference.shape[0], reference.shape[1], reference.shape[2]),
            device=reference.device, dtype=reference.dtype,
        )
    return torch.zeros((1, 1, 1))


class TimeImageGate:
    """Pass IMAGE/MASK through; substitute a safe blank when the image is empty."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {},
            "optional": {
                "image": ("IMAGE",),
                "mask": ("MASK",),
            },
        }

    RETURN_TYPES = ("IMAGE", "MASK")
    RETURN_NAMES = ("image", "mask")
    FUNCTION = "gate"
    CATEGORY = "Time image/工具"
    DESCRIPTION = (
        "Pass IMAGE and MASK through unchanged. When the image input is empty, "
        "output a tiny blank IMAGE/MASK so downstream nodes still receive valid "
        "tensors and the workflow keeps running without an error."
    )
    SEARCH_ALIASES = [
        "image gate", "pass through", "null guard", "empty guard", "image relay",
        "safe blank", "图像网关", "图像传输", "空值兜底", "空值保护", "透传图像", "防止空报错",
    ]

    def gate(self, image=None, mask=None):
        image_ok = _has_content(image)
        mask_ok = _has_content(mask)

        if image_ok and mask_ok:
            return (image, mask)
        if image_ok:
            # Image present, mask disconnected/empty: give downstream a valid
            # blank mask shaped like the image.
            return (image, _blank_mask(image))
        if mask_ok:
            # Mask present but no image: give downstream a valid blank image.
            return (_blank_image(), mask)
        # Both empty: minimal blank placeholders keep the workflow alive.
        return (_blank_image(), _blank_mask())
