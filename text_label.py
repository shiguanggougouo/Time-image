# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

class TimeTextLabel:
    """Canvas annotation node; the browser extension renders and edits its label."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "text": ("STRING", {"default": "双击编辑文字", "multiline": True}),
            }
        }

    RETURN_TYPES = ()
    FUNCTION = "keep_label"
    CATEGORY = "Time image/工具"
    DESCRIPTION = "A canvas label. Double-click the text to edit it; right-click for font properties."

    def keep_label(self, text):
        return ()
