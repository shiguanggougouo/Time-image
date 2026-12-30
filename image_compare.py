# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: side-by-side / slider image comparison.

This is an output node with no compute result of its own. The browser
extension (web/image_compare.js) reads the connected upstream nodes' preview
images and draws the comparison directly on the node canvas, so it works in
both the classic LiteGraph canvas and Nodes 2.0. Images therefore appear as
soon as the upstream node has a preview (for example a loaded image), without
having to queue the workflow.
"""


class TimeImageCompare:
    """Compare two images on the node itself (no execution required)."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {},
            "optional": {
                "image_a": ("IMAGE",),
                "image_b": ("IMAGE",),
            },
        }

    RETURN_TYPES = ()
    OUTPUT_NODE = True
    FUNCTION = "compare"
    CATEGORY = "Time image/图像"
    DESCRIPTION = "Compare two connected images on the node with a draggable slider or side-by-side view. Works in classic canvas and Nodes 2.0; no need to run the workflow."
    SEARCH_ALIASES = [
        "time 简易对比", "简易对比", "双图对比", "对比", "simple compare", "compare", "image compare", "compare images",
    ]

    def compare(self, image_a=None, image_b=None):
        # The actual comparison is rendered by the front-end extension.
        return ()
