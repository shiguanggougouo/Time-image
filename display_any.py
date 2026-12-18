# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: display any connected value as text on the node."""

import torch


class TimeDisplayAny:
    """Accept a value of any type and show its text on the node body."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                # "*" is ComfyUI's wildcard type: accepts any connection.
                "input": ("*",),
            }
        }

    RETURN_TYPES = ()
    FUNCTION = "display"
    OUTPUT_NODE = True
    CATEGORY = "Time image/工具"
    DESCRIPTION = "Show the connected value as text on the node. Handy for debugging any wire."
    SEARCH_ALIASES = [
        "time 显示任意", "显示任意", "显示", "查看", "调试", "打印", "display any", "show any", "debug", "print",
    ]

    @staticmethod
    def _stringify(value):
        if value is None:
            return ""
        if isinstance(value, str):
            return value
        if isinstance(value, bool):
            return "True" if value else "False"
        if isinstance(value, torch.Tensor):
            dtype = str(value.dtype).replace("torch.", "")
            shape = tuple(value.shape)
            # Avoid dumping full image tensors; show a compact summary plus
            # a short preview of small numeric tensors.
            if value.numel() <= 32:
                preview = value.detach().cpu().tolist()
                return f"Tensor({shape}, {dtype})\n{preview}"
            return f"Tensor({shape}, {dtype})"
        if isinstance(value, (list, tuple)):
            if len(value) <= 32 and all(isinstance(v, (str, int, float, bool)) for v in value):
                return ", ".join(str(v) for v in value)
            return f"{type(value).__name__}[{len(value)}]"
        if isinstance(value, dict):
            return "\n".join(f"{k}: {v}" for k, v in value.items())
        return str(value)

    def display(self, input=None):
        text = self._stringify(input)
        # Send the text to the browser extension; no graph output.
        return {"ui": {"display_text": [text]}, "result": ()}
