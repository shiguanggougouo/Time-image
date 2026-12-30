# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: interactive A/B video comparison driven by Time・Image Layout.

Connect the IMAGE output of Time・Image Layout (which accepts either still images
or video frame batches on its IMAGE sockets). This output node performs no layout
of its own: the browser extension (web/video_compare.js) reads the layout's
per-source clips and renders horizontal, vertical, draggable centre-line, and
swap A/B comparison with synchronised playback inside the node.
"""


class TimeVideoCompare:
    """Compare the first two sources arranged by Time・Image Layout."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "image": ("IMAGE", {
                    "tooltip": "连接 Time・图像排版 的 IMAGE 输出；排版节点的图像接口可接静图或视频帧序列。"
                }),
            }
        }

    RETURN_TYPES = ()
    OUTPUT_NODE = True
    FUNCTION = "compare"
    CATEGORY = "Time image/图像"
    DESCRIPTION = (
        "Result-only video comparison: connect the IMAGE output of Time・Image "
        "Layout (whose IMAGE sockets accept stills or video frame batches). "
        "Interactive horizontal, vertical, draggable centre-line split and "
        "swap A/B with synchronised playback; no layout parameters here."
    )
    SEARCH_ALIASES = [
        "time 视频对比", "视频对比", "视频AB对比", "视频并排", "视频中线对比",
        "排版视频对比", "video compare", "compare videos", "video a/b", "video split",
    ]

    def compare(self, image):
        # The interactive comparison is rendered by web/video_compare.js.
        return ()
