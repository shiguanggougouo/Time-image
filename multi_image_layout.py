# Copyright (c) 2026 shiguanggougouo
# Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
# Use is permitted; modifying or redistributing as another node/package
# without prior written permission is prohibited.
# https://github.com/shiguanggougouo/Time-image

"""Time image node: arrange images or video frame batches in one horizontal row.

Every connected input gets its own caption field. The front-end reveals image
sockets one by one, so the node starts with a single input instead of twelve.
An IMAGE input may be a still ([1,H,W,C]) or a video frame sequence ([T,H,W,C],
e.g. from VHS_LoadVideo / Get Video Components); frame sequences are composed
frame by frame and exported as a preview video for interactive comparison.
"""

import os

import av
import folder_paths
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


def _frame_map(count, target):
    """Map each output frame onto an input frame, stretching short clips evenly."""
    if count <= 1:
        return [0] * target
    if count == target:
        return list(range(target))
    return [
        min(count - 1, round(i * (count - 1) / max(1, target - 1)))
        for i in range(target)
    ]


def _even_pil(image):
    width = image.width + (image.width % 2)
    height = image.height + (image.height % 2)
    if width == image.width and height == image.height:
        return image
    padded = Image.new("RGB", (width, height), (0, 0, 0))
    padded.paste(image, (0, 0))
    return padded


def save_frames_video(frames, filename_prefix, fps=24):
    """Save a list of PIL frames as a playable mp4 in ComfyUI's output folder."""
    first = _even_pil(frames[0].convert("RGB"))
    folder, base, counter, subfolder, _ = folder_paths.get_save_image_path(
        filename_prefix, folder_paths.get_output_directory(), first.width, first.height
    )
    filename = f"{base}_{counter:05}.mp4"
    path = os.path.join(folder, filename)
    container = av.open(path, mode="w")
    try:
        stream = container.add_stream("libx264", rate=fps)
        stream.width = first.width
        stream.height = first.height
        stream.pix_fmt = "yuv420p"
        stream.options = {"crf": "23", "preset": "ultrafast"}
        for frame in frames:
            image = _even_pil(frame.convert("RGB"))
            if image.size != first.size:
                image = image.resize(first.size, _LANCZOS)
            av_frame = av.VideoFrame.from_ndarray(np.asarray(image), format="rgb24")
            for packet in stream.encode(av_frame):
                container.mux(packet)
        for packet in stream.encode():
            container.mux(packet)
    finally:
        container.close()
    return {
        "filename": filename,
        "subfolder": subfolder,
        "type": "output",
        "path": os.path.abspath(path),
    }


def save_still_image(image, filename_prefix):
    """Save one PIL frame as a PNG in ComfyUI's output folder."""
    folder, base, counter, subfolder, _ = folder_paths.get_save_image_path(
        filename_prefix, folder_paths.get_output_directory(), image.width, image.height
    )
    filename = f"{base}_{counter:05}.png"
    path = os.path.join(folder, filename)
    image.convert("RGB").save(path)
    return {
        "filename": filename,
        "subfolder": subfolder,
        "type": "output",
        "path": os.path.abspath(path),
    }


class TimeMultiImageLayout:
    """Build one horizontal comparison strip from up to twelve images or videos."""

    @classmethod
    def INPUT_TYPES(cls):
        optional = {}
        for index in range(1, MAX_IMAGES + 1):
            optional[f"caption_{index}"] = (
                "STRING", {"default": "", "multiline": False}
            )
            optional[f"image_{index}"] = ("IMAGE", {
                "tooltip": "输入图像或视频帧序列 IMAGE（VHS_LoadVideo 等输出的多帧 IMAGE 会自动按视频排版）。"
            })
        return {
            "required": {
                "font": (list(_FONT_CANDIDATES), {"default": "微软雅黑"}),
                "font_size": ("INT", {"default": 28, "min": 12, "max": 96, "step": 2}),
                "background_color": ("STRING", {"default": "#FFFFFF"}),
                "image_gap": ("INT", {"default": 16, "min": 0, "max": 256, "step": 4}),
                "align_mode": (ALIGN_MODES, {"default": ALIGN_HEIGHT}),
                "fps": ("INT", {
                    "default": 24, "min": 1, "max": 120, "step": 1,
                    "tooltip": "视频帧速率（fps）：按源视频帧率填写（如 24/25/30/60），决定预览与导出 MP4 的播放速度；仅对多帧视频生效。",
                }),
                "save_result": ("BOOLEAN", {
                    "default": False,
                    "tooltip": "开启后把右侧排版结果保存到本地 output 目录：静图 PNG，视频 MP4（H.264，帧速率由 fps 决定）。",
                }),
            },
            "optional": optional,
        }

    RETURN_TYPES = ("IMAGE",)
    RETURN_NAMES = ("image",)
    FUNCTION = "layout"
    CATEGORY = "Time image/图像"
    DESCRIPTION = (
        "Arrange connected images horizontally with per-image captions and shared "
        "font, gap, background and alignment. IMAGE sockets also accept video frame "
        "batches ([T,H,W,C], e.g. from VHS_LoadVideo); videos are composed frame by "
        "frame, and a playable preview plus per-source clips are exposed for "
        "Time・Video Compare (horizontal / vertical / centre-line / swap A-B). "
        "The fps widget sets the playback/export rate of composed videos. "
        "Enable save_result to write the composed result locally (PNG for stills, "
        "MP4 for videos)."
    )
    SEARCH_ALIASES = [
        "time 图像排版", "图像排版", "time 多图排版", "多图排版", "多图设置",
        "视频排版", "视频帧排版", "横向对比", "拼图", "高度对齐", "宽度对齐",
        "image layout", "video layout", "multi image layout", "image row",
        "horizontal compare", "caption strip", "align height", "align width",
    ]

    def layout(self, font="微软雅黑", font_size=28, background_color="#FFFFFF",
               image_gap=16, align_mode=ALIGN_HEIGHT, fps=24, save_result=False,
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

        entries = []
        for index, tensor in enumerate(images):
            if tensor is None:
                continue
            first = _tensor_to_pil(tensor, index + 1)
            if first is not None:
                entries.append({
                    "index": index,
                    "tensor": tensor,
                    "first": first,
                    "count": int(tensor.shape[0]),
                })

        if not entries:
            raise ValueError("请至少连接一张图像或一段视频 / Connect at least one image or video.")

        text_size = max(12, min(96, int(font_size)))
        spacing = max(0, min(256, int(image_gap)))
        fps = max(1, min(120, int(fps or 24)))
        caption_height = max(44, int(text_size * 1.8))
        background = _parse_hex_color(background_color)
        text_color = _contrast_color(background, light=True)
        border_color = _contrast_color(background, light=False)

        if align_mode not in ALIGN_MODES:
            align_mode = ALIGN_HEIGHT
        if align_mode == ALIGN_HEIGHT:
            target_height = max(entry["first"].height for entry in entries)
            for entry in entries:
                entry["panel"] = _resize_for_alignment(
                    entry["first"], align_mode, target_height=target_height
                )
        elif align_mode == ALIGN_WIDTH:
            target_width = max(entry["first"].width for entry in entries)
            for entry in entries:
                entry["panel"] = _resize_for_alignment(
                    entry["first"], align_mode, target_width=target_width
                )
        else:
            for entry in entries:
                entry["panel"] = entry["first"]

        frames = max(entry["count"] for entry in entries)
        for entry in entries:
            entry["map"] = _frame_map(entry["count"], frames)
        max_height = max(entry["panel"].height for entry in entries)
        width = sum(entry["panel"].width for entry in entries) + spacing * (len(entries) - 1)
        height = max_height + caption_height

        font_obj = _resolve_font(font, text_size)
        base = Image.new("RGB", (width, height), background)
        base_draw = ImageDraw.Draw(base)
        x = 0
        for entry in entries:
            panel = entry["panel"]
            entry["x"] = x
            entry["y"] = (max_height - panel.height) // 2
            raw_caption = str(captions[entry["index"]] or "").strip()
            entry["caption"] = raw_caption or f"#{entry['index'] + 1}"
            text = _fit_text(base_draw, entry["caption"], font_obj, max(8, panel.width - 12))
            bounds = base_draw.textbbox((0, 0), text, font=font_obj)
            text_w = bounds[2] - bounds[0]
            text_h = bounds[3] - bounds[1]
            text_x = x + (panel.width - text_w) // 2 - bounds[0]
            text_y = max_height + (caption_height - text_h) // 2 - bounds[1]
            base_draw.text((text_x, text_y), text, font=font_obj, fill=text_color)
            x += panel.width + spacing

        array = np.empty((frames, height, width, 3), dtype=np.uint8)
        for frame_index in range(frames):
            sheet = base.copy()
            draw = ImageDraw.Draw(sheet)
            for entry in entries:
                panel = entry["panel"]
                src_index = entry["map"][frame_index]
                frame_img = _tensor_to_pil(entry["tensor"][src_index:src_index + 1], entry["index"] + 1)
                if frame_img is None:
                    frame_img = entry["first"]
                if frame_img.size != panel.size:
                    frame_img = frame_img.resize(panel.size, _LANCZOS)
                sheet.paste(frame_img, (entry["x"], entry["y"]))
                draw.rectangle(
                    (entry["x"], 0, entry["x"] + panel.width - 1, height - 1),
                    outline=border_color, width=1,
                )
            array[frame_index] = np.asarray(sheet, dtype=np.uint8)

        output = torch.from_numpy(np.ascontiguousarray(array)).to(dtype=torch.float32).div(255.0)

        if frames == 1:
            if save_result:
                saved = save_still_image(base, "TimeImageLayout")
                return {"ui": {"images": [saved], "saved": saved}, "result": (output,)}
            return (output,)

        # Expose per-source clips and the composite video for Time・Video Compare.
        layout_sources = []
        for entry in entries:
            slot = entry["index"] + 1
            if entry["count"] > 1:
                clip_frames = [
                    entry["panel"] if src == 0 else
                    _tensor_to_pil(entry["tensor"][src:src + 1], slot).resize(entry["panel"].size, _LANCZOS)
                    for src in entry["map"]
                ]
                item = save_frames_video(clip_frames, f"TimeLayoutSource_{slot:02d}", fps=fps)
                layout_sources.append({"slot": slot, "caption": entry["caption"], "video": item})
            else:
                item = save_still_image(entry["panel"], f"TimeLayoutStill_{slot:02d}")
                layout_sources.append({"slot": slot, "caption": entry["caption"], "image": item})

        composite_frames = [Image.fromarray(array[i], mode="RGB") for i in range(frames)]
        composite = save_frames_video(
            composite_frames,
            "TimeImageLayout" if save_result else "TimeLayoutComposite",
            fps=fps,
        )
        ui = {"videos": [composite], "layout_sources": layout_sources}
        if save_result:
            ui["saved"] = composite
        return {"ui": ui, "result": (output,)}
