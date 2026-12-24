# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

# Combo option values are Chinese so existing localization files map them directly.
SOUND_PRESETS = [
    "水滴音",
    "清脆铃音",
    "柔和钢琴",
    "叮咚双音",
    "气泡连音",
    "空灵和弦",
]


class PlaySound:
    """Play a short completion sound in the ComfyUI browser."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                # "*" is ComfyUI's wildcard type: accepts IMAGE, STRING, VIDEO,
                # MASK, LATENT, INT and virtually any other output. The key keeps
                # its original name ("image") so saved workflows stay connected.
                "image": ("*",),
                "volume": ("FLOAT", {"default": 0.85, "min": 0.0, "max": 2.0, "step": 0.01}),
                "sound": (SOUND_PRESETS,),
            }
        }

    RETURN_TYPES = ()
    FUNCTION = "play_sound"
    CATEGORY = "Time image/工具"
    OUTPUT_NODE = True
    DESCRIPTION = "Play a selectable completion sound in the ComfyUI browser when any wire reaches this node."
    SEARCH_ALIASES = [
        "play sound", "completion sound", "notification sound", "water drop",
        "播放声音", "完成提示音", "水滴音", "提示音",
    ]

    def play_sound(self, image=None, volume=0.85, sound="水滴音"):
        volume = max(0.0, min(2.0, float(volume)))
        if sound not in SOUND_PRESETS:
            sound = "水滴音"
        return {"ui": {"sound": [sound, volume]}, "result": ()}
