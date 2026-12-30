# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image


class TimePinNote:
    """Canvas annotation node drawn by web/pin_note.js as a red pin + expandable note."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "text": ("STRING", {"default": "在这里输入注释…", "multiline": True}),
            }
        }

    RETURN_TYPES = ()
    FUNCTION = "keep_note"
    CATEGORY = "Time image/工具"
    DESCRIPTION = (
        "A red-pin canvas note. Click the red dot to expand the note box; "
        "double-click the dot to toggle snap-to-node; double-click the box "
        "to edit; the settings button changes color, dot size and font size."
    )
    SEARCH_ALIASES = ["pin note", "red dot note", "annotation", "注释", "小红点", "便签"]

    def keep_note(self, text):
        return ()
