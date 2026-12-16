# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: arrange images horizontally with optional size alignment.

Every connected image gets its own caption field. The front-end reveals image
sockets one by one, so the node starts with a single input instead of twelve.
"""

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFont


MAX_IMAGES = 12

ALIGN_HEIGHT = "高度对齐"
ALIGN_WIDTH = "宽度对齐"
ALIGN_ORIGINAL = "原始尺寸"
ALIGN_MODES = [ALIGN_HEIGHT, ALIGN_WIDTH, ALIGN_ORIGINAL]

try:
    _LANCZOS = Image.Resampling.LANCZOS
except AttributeError:  # Pillow < 9.1
    _LANCZOS = Image.LANCZOS

_FONT_CANDIDATES = {
    "自动": ("arial.ttf", "C:/Windows/Fonts/msyh.ttc", "DejaVuSans.ttf"),
    "Arial": ("arial.ttf", "C:/Windows/Fonts/arial.ttf"),
    "微软雅黑": ("msyh.ttc", "C:/Windows/Fonts/msyh.ttc"),
    "黑体": ("simhei.ttf", "C:/Windows/Fonts/simhei.ttf"),
    "宋体": ("simsun.ttc", "C:/Windows/Fonts/simsun.ttc"),
    "DejaVuSans": ("DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
}

_NAMED_COLORS = {
    "white": (255, 255, 255),
    "白": (255, 255, 255),
    "白色": (255, 255, 255),
    "black": (0, 0, 0),
    "黑": (0, 0, 0),
    "黑色": (0, 0, 0),
    "gray": (128, 128, 128),
    "grey": (128, 128, 128),
    "灰": (128, 128, 128),
    "灰色": (128, 128, 128),
}


def _resolve_font(name, size):
    candidates = _FONT_CANDIDATES.get(name, _FONT_CANDIDATES["微软雅黑"])
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size)
        except (OSError, ValueError):
            continue
    return ImageFont.load_default()


def _parse_hex_color(raw, fallback=(255, 255, 255)):
    value = str(raw or "").strip()
    if not value:
        return fallback
    named = _NAMED_COLORS.get(value.lower())
    if named:
        return named
    value = value.lstrip("#")
    if len(value) == 3:
        value = "".join(char * 2 for char in value)
    if len(value) == 8:
        value = value[:6]
    if len(value) != 6:
        return fallback
    try:
        return tuple(int(value[index:index + 2], 16) for index in (0, 2, 4))
    except ValueError:
        return fallback


def _contrast_color(color, light=True):
    red, green, blue = color
    luminance = 0.299 * red + 0.587 * green + 0.114 * blue
    if light:
        return (28, 28, 28) if luminance > 150 else (245, 245, 245)
    return (110, 110, 110) if luminance > 150 else (70, 70, 70)


def _fit_text(draw, text, font, max_width):
    if not text:
        return ""
    if draw.textlength(text, font=font) <= max_width:
        return text
    clipped = text
    while clipped and draw.textlength(clipped + "…", font=font) > max_width:
        clipped = clipped[:-1]
    return (clipped + "…") if clipped else "…"


def _resize_for_alignment(panel, mode, target_height=None, target_width=None):
    """Scale one panel for height/width alignment while preserving aspect ratio."""
    if mode == ALIGN_HEIGHT and target_height and panel.height:
        size = (max(1, round(panel.width * target_height / panel.height)), target_height)
    elif mode == ALIGN_WIDTH and target_width and panel.width:
        size = (target_width, max(1, round(panel.height * target_width / panel.width)))
    else:
        return panel
    return panel if size == panel.size else panel.resize(size, _LANCZOS)


def _tensor_to_pil(tensor, index):
    if not isinstance(tensor, torch.Tensor):
        return None
    if tensor.ndim != 4:
        raise ValueError(
            f"图像 {index} 维度错误，应为 [B,H,W,C]；实际为 {tuple(tensor.shape)}"
        )
    frame = tensor[0]
    channels = frame.shape[-1]
    if channels == 1:
        frame = frame.repeat(1, 1, 3)
    elif channels >= 3:
        frame = frame[..., :3]
    else:
        raise ValueError(f"图像 {index} 通道数错误，应为 1、3 或 4；实际为 {channels}")
    array = frame.detach().to(device="cpu", dtype=torch.float32).clamp(0, 1).numpy()
    array = np.round(array * 255).astype(np.uint8)
    return Image.fromarray(array, mode="RGB")


class TimeMultiImageLayout:
    """Build one horizontal comparison strip from up to twelve images."""

    @classmethod
    def INPUT_TYPES(cls):
        optional = {}
        for index in range(1, MAX_IMAGES + 1):
            optional[f"caption_{index}"] = (
                "STRING", {"default": "", "multiline": False}
            )
            optional[f"image_{index}"] = ("IMAGE",)
        return {
            "required": {
                "font": (list(_FONT_CANDIDATES), {"default": "微软雅黑"}),
                "font_size": ("INT", {"default": 28, "min": 12, "max": 96, "step": 2}),
                "background_color": ("STRING", {"default": "#FFFFFF"}),
                "image_gap": ("INT", {"default": 16, "min": 0, "max": 256, "step": 4}),
                "align_mode": (ALIGN_MODES, {"default": ALIGN_HEIGHT}),
            },
            "optional": optional,
        }

    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("image",)
    FUNCTION = "layout"
    CATEGORY = "Time image/图像"
    DESCRIPTION = (
        "Arrange connected images in one horizontal row. Each image has its own "
        "caption field; choose a shared font, font size, background colour, image "
        "gap and alignment. Height alignment (default) scales images to one height, "
        "width alignment scales them to one width, and original size keeps every "
        "image untouched. Outputs one comparison image."
    )
    SEARCH_ALIASES = [
        "time 多图排版", "多图排版", "多图设置", "横向对比", "拼图", "高度对齐", "宽度对齐",
        "multi image layout", "image row", "horizontal compare", "caption strip", "align height", "align width",
    ]

    def layout(self, font="微软雅黑", font_size=28, background_color="#FFFFFF",
               image_gap=16, align_mode=ALIGN_HEIGHT,
               caption_1="", caption_2="", caption_3="", caption_4="",
               caption_5="", caption_6="", caption_7="", caption_8="",
               caption_9="", caption_10="", caption_11="", caption_12="",
               image_1=None, image_2=None, image_3=None, image_4=None,
               image_5=None, image_6=None, image_7=None, image_8=None,
               image_9=None, image_10=None, image_11=None, image_12=None):
        images = [
            image_1, image_2, image_3, image_4, image_5, image_6,
            image_7, image_8, image_9, image_10, image_11, image_12,
        ]
        captions = [
            caption_1, caption_2, caption_3, caption_4, caption_5, caption_6,
            caption_7, caption_8, caption_9, caption_10, caption_11, caption_12,
        ]

        panels = []
        for index, tensor in enumerate(images):
            if tensor is None:
                continue
            panel = _tensor_to_pil(tensor, index + 1)
            if panel is not None:
                panels.append((index, panel))

        if not panels:
            raise ValueError("请至少连接一张图像 / Connect at least one image.")

        text_size = max(12, min(96, int(font_size)))
        spacing = max(0, min(256, int(image_gap)))
        caption_height = max(44, int(text_size * 1.8))
        background = _parse_hex_color(background_color)
        text_color = _contrast_color(background, light=True)
        border_color = _contrast_color(background, light=False)

        if align_mode not in ALIGN_MODES:
            align_mode = ALIGN_HEIGHT
        if align_mode == ALIGN_HEIGHT:
            target_height = max(panel.height for _, panel in panels)
            panels = [
                (index, _resize_for_alignment(panel, align_mode, target_height=target_height))
                for index, panel in panels
            ]
        elif align_mode == ALIGN_WIDTH:
            target_width = max(panel.width for _, panel in panels)
            panels = [
                (index, _resize_for_alignment(panel, align_mode, target_width=target_width))
                for index, panel in panels
            ]

        max_height = max(panel.height for _, panel in panels)
        width = sum(panel.width for _, panel in panels) + spacing * (len(panels) - 1)
        height = max_height + caption_height

        sheet = Image.new("RGB", (width, height), background)
        draw = ImageDraw.Draw(sheet)
        font_obj = _resolve_font(font, text_size)

        x = 0
        for index, panel in panels:
            panel_y = (max_height - panel.height) // 2
            sheet.paste(panel, (x, panel_y))

            draw.rectangle(
                (x, max_height, x + panel.width - 1, height - 1), fill=background
            )
            draw.rectangle(
                (x, 0, x + panel.width - 1, height - 1), outline=border_color, width=1
            )

            text = str(captions[index] or "").strip() or f"#{index + 1}"
            text = _fit_text(draw, text, font_obj, max(8, panel.width - 12))
            bounds = draw.textbbox((0, 0), text, font=font_obj)
            text_w = bounds[2] - bounds[0]
            text_h = bounds[3] - bounds[1]
            text_x = x + (panel.width - text_w) // 2 - bounds[0]
            text_y = max_height + (caption_height - text_h) // 2 - bounds[1]
            draw.text((text_x, text_y), text, font=font_obj, fill=text_color)

            x += panel.width + spacing

        array = np.asarray(sheet, dtype=np.float32) / 255.0
        output = torch.from_numpy(np.ascontiguousarray(array)).unsqueeze(0)
        return (output,)
