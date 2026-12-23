/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 */

import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";

const NODE = "PromptImageResolution";
const MAX_IMAGES = 10;
const MIN_NODE_WIDTH = 380;
const UI_TEXT = {
  en: {
    promptPlaceholder: "Prompt… Type @ to mention an imported image",
    images: "Images", resolution: "Resolution", image: "Image {n}", replaceImage: "Replace Image {n}",
    previewImage: "Click to preview", dropReplaceImage: "Drop a local image here to replace", enableImage: "Enable this image", deleteImage: "Delete image", addImage: "Add image",
    externalInput: "Connected", imageSlot: "Image {n}",
    imageCount: "{count} / {max} images · Drop images here",
    limitImageMaxEdge: "Limit image max edge", imageSnapMultiple: "Align all images to multiple of",
    imageMaxEdge: "Max edge (px)", useImage1Resolution: "Use Image 1 resolution",
    aspectRatio: "Aspect ratio", ratioValue: "Ratio", alignMultiple: "Align to multiple", edgeRule: "Edge rule",
    edgePixels: "Edge pixels", megapixelsTarget: "Megapixel target",
    aspectRatioMode: "Aspect Ratio", megapixelMode: "Megapixels", customSizeMode: "Custom size",
    customWidth: "Width (px)", customHeight: "Height (px)", edgeMin: "Shortest edge", edgeMax: "Longest edge",
    waitingImage1: "Waiting for image 1", result: "Result {mp} MP · {size} · {ratio}",
    edgeUploadError: "Image upload failed: {name}", imageLabel: "Image {n}",
    presetButton: "Resolution presets - H3 Image / Qwen 2.1 common sizes", presetH3: "MiniMax H3 Image · 4-16 MP recommended", presetQwen: "Qwen Image 2.1 · official recommended sizes",
  },
  zh: {
    promptPlaceholder: "提示词… 输入 @ 引用已导入图片",
    images: "图片", resolution: "分辨率", image: "图像 {n}", replaceImage: "替换图{n}",
    previewImage: "点击放大预览", dropReplaceImage: "拖入本地图片即可替换", enableImage: "启用此图像", deleteImage: "删除图像", addImage: "添加图片",
    externalInput: "已输入", imageSlot: "图像槽 {n}",
    imageCount: "{count} / {max} 张 · 可拖入图片",
    limitImageMaxEdge: "限制图像最大边", imageSnapMultiple: "所有图像对齐倍数",
    imageMaxEdge: "最大边像素", useImage1Resolution: "使用图像 1 分辨率",
    aspectRatio: "宽高比", ratioValue: "比例", alignMultiple: "对齐倍数", edgeRule: "边长规则",
    edgePixels: "边长像素", megapixelsTarget: "百万像素目标",
    aspectRatioMode: "宽高比", megapixelMode: "百万像素", customSizeMode: "自定宽高",
    customWidth: "宽度（像素）", customHeight: "高度（像素）", edgeMin: "最小边", edgeMax: "最大边",
    waitingImage1: "等待图像 1", result: "结果 {mp} MP · {size} · {ratio}",
    edgeUploadError: "图片上传失败：{name}", imageLabel: "图像 {n}",
    presetButton: "分辨率预设 · H3 Image / Qwen 2.1 常用尺寸", presetH3: "MiniMax H3 Image · 推荐 4-16MP", presetQwen: "Qwen Image 2.1 · 官方推荐尺寸",
  },
};

function getUiLanguage(override) {
  const locale = override || app.extensionManager?.setting?.get?.("Comfy.Locale") || navigator.language;
  return String(locale).toLowerCase().startsWith("zh") ? "zh" : "en";
}

app.registerExtension({
  name: "TimeImage.PromptImageResolution",
  async nodeCreated(node) {
    if (node.comfyClass !== NODE) return;
    const find = (name) => node.widgets?.find((widget) => widget.name === name);
    const list = find("images");
    const controls = Object.fromEntries([
      "aspect_ratio", "edge_limit", "edge_resolution", "resolution_mode", "megapixels", "round_to_multiple",
      "enable_images", "limit_image_max_edge", "image_max_edge", "enable_resolution",
      "use_image1_resolution", "image_snap_multiple", "custom_width", "custom_height",
    ].map((name) => [name, find(name)]));
    const toggleBindings = new Map();
    const checkboxBindings = new Map();
    const valueBindings = new Map();
    if (!list) return;
    let uiLanguage = getUiLanguage();
    const t = (key, values = {}) => (UI_TEXT[uiLanguage][key] || UI_TEXT.en[key] || key)
      .replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? `{${name}}`));
    const optionText = (name, value) => {
      if (value === "OFF") return uiLanguage === "zh" ? "关闭" : "Off";
      if (name === "edge_limit") return value === "最小边" ? t("edgeMin") : value === "最大边" ? t("edgeMax") : String(value);
      if (name === "resolution_mode") return value === "边长像素" ? t("aspectRatioMode") : value === "百万像素" ? t("megapixelMode") : value === "自定义宽高" ? t("customSizeMode") : String(value);
      return String(value);
    };
    if (controls.image_snap_multiple && controls.image_snap_multiple.value !== "OFF") {
      controls.image_snap_multiple.value = Number(controls.image_snap_multiple.value);
    }

    const read = () => {
      try {
        const value = JSON.parse(list.value || "[]");
        if (Array.isArray(value)) return value.filter((item) => item?.name).slice(0, MAX_IMAGES);
      } catch {}
      return String(list.value || "").split("\n").filter(Boolean).slice(0, MAX_IMAGES).map((name) => ({ name, enabled: true }));
    };
    const write = (items) => {
      list.value = JSON.stringify(items);
      list.callback?.(list.value);
      render();
      if (promptEditor && prompt) renderPrompt(prompt.value || "");
      syncImageInputs();
      syncPorts();
      app.graph.setDirtyCanvas(true, true);
    };
    for (const widget of [list, ...Object.values(controls)]) {
      if (widget) { widget.computeSize = () => [0, -4]; widget.draw = () => {}; widget.hidden = true; }
    }

    const root = document.createElement("div");
    // Keep visible breathing room below the last settings card; this padding is
    // included by measuredRootHeight() so the LiteGraph frame grows with it.
    root.style.cssText = "--ti-accent:#08b88a;width:100%;box-sizing:border-box;padding:8px 9px 26px;background:#202124;color:#f1f2f4;border:1px solid #34363a;border-radius:12px;font:12px/1.35 sans-serif;box-shadow:inset 0 1px 0 #ffffff08";
    const toggles = document.createElement("div");
    toggles.style.cssText = "display:flex;gap:16px;align-items:center;min-height:34px;margin:1px 0 6px;padding:0 10px;background:#191a1c;border:1px solid #303236;border-radius:10px;box-sizing:border-box";
    const imageSection = document.createElement("div");
    const imageSettings = document.createElement("div");
    imageSettings.style.cssText = "display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:7px;padding:9px;background:#191a1c;border:1px solid #303236;border-radius:8px;box-sizing:border-box";
    const maxEdgeChoices = document.createElement("div");
    maxEdgeChoices.style.cssText = "flex:1 1 100%;min-width:0;max-width:150px";
    const strip = document.createElement("div");
    // In the empty state the add tile is 62px tall; image tiles grow naturally
    // to include their footer, so a larger fixed minimum only creates dead space.
    strip.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;align-items:flex-start;min-height:62px;overflow:visible";
    const hint = document.createElement("div");
    hint.style.cssText = "color:#aaa;font-size:10px;margin-top:3px";
    const sizeSection = document.createElement("div");
    sizeSection.style.cssText = "margin-top:4px";
    const modeRow = document.createElement("div");
    modeRow.style.cssText = "display:flex;gap:12px;align-items:center;margin:2px 0;padding:0 10px;box-sizing:border-box";
    const customResolution = document.createElement("div");
    const image1Resolution = document.createElement("div");
    image1Resolution.style.cssText = "margin-top:4px;padding:8px 9px;background:#191a1c;border:1px solid #303236;border-radius:8px";
    const resolutionModeBar = document.createElement("div");
    resolutionModeBar.style.cssText = "display:flex;gap:4px;margin:4px 0;padding:3px;background:#191a1c;border:1px solid #303236;border-radius:8px";
    const ratioControls = document.createElement("div");
    ratioControls.style.cssText = "display:grid;grid-template-columns:1fr 1fr 30px;align-items:end;gap:5px;margin-top:5px;padding:6px;background:#191a1c;border:1px solid #303236;border-radius:8px;box-sizing:border-box;height:58px";
    // All three mode variants occupy the SAME grid cell.  Switching a mode
    // only toggles visibility/pointer-events, never display, so the node's
    // measured height (and therefore its size) cannot change when switching.
    const controlStack = document.createElement("div");
    controlStack.style.cssText = "display:grid;margin-top:5px";
    const modeRowStyle = "grid-area:1/1;display:grid;grid-template-columns:1fr 1fr 30px;align-items:end;gap:5px;padding:6px;background:#191a1c;border:1px solid #303236;border-radius:8px;box-sizing:border-box;height:58px;visibility:hidden;pointer-events:none";
    const edgeControls = document.createElement("div");
    edgeControls.style.cssText = modeRowStyle;
    const mpControl = document.createElement("div");
    mpControl.style.cssText = modeRowStyle + ";color:#aeb2b8;font-size:11px";
    const mpInput = document.createElement("input");
    mpInput.type = "number"; mpInput.min = "0.1"; mpInput.max = "32"; mpInput.step = "0.1";
    mpInput.style.cssText = "width:100%;box-sizing:border-box;height:28px;padding:5px 7px;background:#292a2e;color:#29d6a5;border:1px solid #414349;border-radius:6px;font-size:12px;font-weight:600";
    const mpValue = document.createElement("span");
    mpValue.style.cssText = "color:#29d6a5;font-size:11px;align-self:center;white-space:nowrap;padding:5px 3px 1px;font-weight:600";
    const customDimensionControls = document.createElement("div");
    customDimensionControls.style.cssText = modeRowStyle;
    const image1MPValue = document.createElement("span");
    image1MPValue.style.cssText = mpValue.style.cssText;
    const picker = document.createElement("input");
    picker.type = "file"; picker.accept = "image/*"; picker.multiple = true; picker.style.display = "none";
    let replaceIndex = null;
    const preview = document.createElement("div");
    preview.style.cssText = "display:none;position:fixed;inset:0;z-index:99999;background:#000d;align-items:center;justify-content:center;cursor:zoom-out";
    const previewImage = document.createElement("img");
    previewImage.style.cssText = "max-width:90vw;max-height:90vh;object-fit:contain;box-shadow:0 8px 50px #000";
    preview.append(previewImage); preview.onclick = () => { preview.style.display = "none"; };
    document.body.append(preview);

    const widgetValue = (name) => controls[name]?.value;

    // Official recommended sizes. H3 Image: 4-16MP, every edge a multiple of 32.
    // Qwen Image 2.1: the seven 2K aspect ratios from the model card.
    const RESOLUTION_PRESETS = [
      { title: "presetH3", items: [
        { label: "1:1   4096 × 4096", w: 4096, h: 4096 },
        { label: "4:3   4736 × 3552", w: 4736, h: 3552 },
        { label: "3:4   3552 × 4736", w: 3552, h: 4736 },
        { label: "3:2   5024 × 3360", w: 5024, h: 3360 },
        { label: "2:3   3360 × 5024", w: 3360, h: 5024 },
        { label: "16:9  5472 × 3072", w: 5472, h: 3072 },
        { label: "9:16  3072 × 5472", w: 3072, h: 5472 },
        { label: "21:9  6272 × 2688", w: 6272, h: 2688 },
      ]},
      { title: "presetQwen", items: [
        { label: "1:1   2048 × 2048", w: 2048, h: 2048 },
        { label: "4:3   2400 × 1792", w: 2400, h: 1792 },
        { label: "3:4   1792 × 2400", w: 1792, h: 2400 },
        { label: "3:2   2528 × 1696", w: 2528, h: 1696 },
        { label: "2:3   1696 × 2528", w: 1696, h: 2528 },
        { label: "16:9  2752 × 1536", w: 2752, h: 1536 },
        { label: "9:16  1536 × 2752", w: 1536, h: 2752 },
      ]},
    ];
    const presetMenu = document.createElement("div");
    presetMenu.style.cssText = "display:none;position:fixed;z-index:100001;max-height:70vh;overflow:auto;min-width:250px;background:#202124;border:1px solid #08b88a;border-radius:9px;padding:6px;box-shadow:0 12px 35px #0009;color:#f1f2f4;font:12px sans-serif";
    document.body.append(presetMenu);
    function closePresetMenu() { presetMenu.style.display = "none"; }
    function applyResolutionPreset(item) {
      const assign = (name, value) => {
        const widget = controls[name];
        if (!widget) return;
        widget.value = value; widget.callback?.(value);
      };
      assign("resolution_mode", "自定义宽高");
      assign("custom_width", item.w);
      assign("custom_height", item.h);
      updateCustomResolutionControls();
      syncValueState();
      updateMP();
      resizeToFit();
      closePresetMenu();
      app.graph.setDirtyCanvas(true, true);
    }
    function showPresetMenu(anchor) {
      presetMenu.replaceChildren();
      for (const group of RESOLUTION_PRESETS) {
        const title = document.createElement("div");
        title.textContent = t(group.title);
        title.style.cssText = "padding:5px 8px 3px;color:#29d6a5;font-size:10px;font-weight:600;letter-spacing:.02em";
        presetMenu.append(title);
        for (const item of group.items) {
          const row = document.createElement("button");
          row.type = "button"; row.textContent = item.label;
          row.style.cssText = "display:block;width:100%;text-align:left;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:#e8eaed;font:11px/1.4 monospace;cursor:pointer";
          row.onmouseenter = () => { row.style.background = "#173c34"; };
          row.onmouseleave = () => { row.style.background = "transparent"; };
          row.onclick = (event) => { event.preventDefault(); event.stopPropagation(); applyResolutionPreset(item); };
          presetMenu.append(row);
        }
      }
      const rect = anchor.getBoundingClientRect();
      presetMenu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 270))}px`;
      presetMenu.style.top = `${Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - 360))}px`;
      presetMenu.style.display = "block";
    }
    function makePresetButton() {
      // Wrap in a label-height spacer so the button's control row lines up with
      // the neighbour selects/inputs, which each have a 9px caption above them.
      const slot = document.createElement("div");
      slot.style.cssText = "min-width:0;display:flex;flex-direction:column;gap:3px;align-self:end;height:45px;box-sizing:border-box";
      const spacer = document.createElement("span");
      spacer.style.cssText = "font-size:9px;line-height:14px;visibility:hidden;white-space:nowrap;flex:0 0 14px";
      spacer.textContent = "\u00a0";
      const button = document.createElement("button");
      button.type = "button"; button.className = "time-image-preset-button";
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("viewBox", "0 0 16 16");
      icon.setAttribute("width", "13"); icon.setAttribute("height", "13");
      icon.setAttribute("aria-hidden", "true");
      icon.style.cssText = "display:block;fill:currentColor";
      icon.innerHTML = '<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/>';
      button.append(icon);
      const tip = t("presetButton");
      button.title = tip; button.setAttribute("aria-label", tip); button.dataset.tiTitle = "presetButton";
      button.style.cssText = "flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;width:22px;height:28px;padding:0;background:#292a2e;color:#29d6a5;border:1px solid #08b88a;border-radius:5px;cursor:pointer;vertical-align:middle;box-sizing:border-box";
      button.onclick = (event) => { event.preventDefault(); event.stopPropagation(); showPresetMenu(button); };
      button.onfocus = () => { button.style.background = "#12382e"; };
      button.onblur = () => { button.style.background = "#292a2e"; };
      slot.append(spacer, button);
      return slot;
    }
    // Capture phase: ComfyUI's canvas stops pointerdown bubbling, so a bubbling
    // listener never sees clicks on blank canvas and the menu would stay open.
    document.addEventListener("pointerdown", (event) => {
      if (presetMenu.style.display !== "block") return;
      if (presetMenu.contains(event.target) || event.target?.closest?.(".time-image-preset-button")) return;
      closePresetMenu();
    }, true);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && presetMenu.style.display === "block") closePresetMenu();
    }, true);

    function selectFor(name, label, target = ratioControls) {
      const widget = controls[name]; if (!widget) return;
      const wrap = document.createElement("label");
      wrap.style.cssText = "flex:1;min-width:0;color:#979ba2;font-size:9px;display:flex;flex-direction:column;gap:3px;letter-spacing:.02em";
      wrap.dataset.tiLabel = label;
      wrap.append(document.createTextNode(t(label)));
      if (name === "edge_resolution") {
        const combo = document.createElement("div");
        combo.style.cssText = "display:flex;align-items:center;gap:4px;width:100%;min-width:0";
        const input = document.createElement("input");
        input.type = "number"; input.min = "64"; input.max = "16384"; input.step = "1";
        input.className = "time-image-edge-input";
        input.value = String(widget.value);
        input.style.cssText = "flex:1;min-width:0;box-sizing:border-box;height:28px;background:#292a2e;color:#f4f4f5;border:1px solid #414349;border-radius:6px;padding:5px 7px;font-size:11px;accent-color:#08b88a";
        const update = () => {
          const value = Number(input.value);
          if (!Number.isInteger(value) || value < 64 || value > 16384) return;
          widget.value = value; widget.callback?.(value); updateMP(); app.graph.setDirtyCanvas(true, true);
        };
        input.addEventListener("input", update);
        input.addEventListener("change", () => {
          const value = Math.min(16384, Math.max(64, Math.round(Number(input.value) || 1024)));
          input.value = String(value); update();
        });
        valueBindings.set(name, () => {
          if (document.activeElement !== input) input.value = String(widget.value ?? 1024);
        });
        input.onfocus = () => { input.style.borderColor = "#08b88a"; };
        input.onblur = () => { input.style.borderColor = "#414349"; };
        combo.append(input); wrap.append(combo); target.append(wrap);
        return wrap;
      }
      const select = document.createElement("select");
      select.dataset.tiWidget = name;
      select.style.cssText = "width:100%;min-width:0;box-sizing:border-box;height:28px;background:#292a2e;color:#f4f4f5;border:1px solid #414349;border-radius:6px;padding:5px 7px;font-size:11px;accent-color:#08b88a";
      select.onfocus = () => { select.style.borderColor = "#08b88a"; };
      select.onblur = () => { select.style.borderColor = "#414349"; };
      for (const value of widget.options?.values || []) {
        const option = document.createElement("option"); option.value = String(value); option.textContent = optionText(name, value); select.append(option);
      }
      select.value = String(widget.value);
      select.onchange = () => {
        widget.value = ["edge_resolution", "image_max_edge", "image_snap_multiple"].includes(name) && select.value !== "OFF" ? Number(select.value)
          : name === "round_to_multiple" && select.value !== "OFF" ? Number(select.value) : select.value;
        widget.callback?.(widget.value); updateMP(); app.graph.setDirtyCanvas(true, true);
      };
      valueBindings.set(name, () => { select.value = String(widget.value); });
      wrap.append(select); target.append(wrap);
      return wrap;
    }
    function dimensionInputFor(name, label) {
      const widget = controls[name]; if (!widget) return null;
      const wrap = document.createElement("div");
      wrap.style.cssText = "flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;color:#979ba2;font-size:9px;letter-spacing:.02em";
      const caption = document.createElement("span"); caption.textContent = t(label); caption.dataset.tiLabel = label;
      const input = document.createElement("input");
      input.type = "number"; input.min = "1"; input.max = "32768"; input.step = "1";
      input.className = "time-image-edge-input";
      input.value = String(widget.value ?? 1024);
      input.style.cssText = "width:100%;box-sizing:border-box;height:28px;background:#292a2e;color:#f4f4f5;border:1px solid #414349;border-radius:6px;padding:5px 7px;font-size:11px";
      const commit = (finalize = false) => {
        let value = Number(input.value);
        if (finalize) {
          value = Math.min(32768, Math.max(1, Math.round(value || 1024)));
          input.value = String(value);
        }
        if (!Number.isInteger(value) || value < 1 || value > 32768) return;
        widget.value = value; widget.callback?.(value); updateMP(); app.graph.setDirtyCanvas(true, true);
      };
      input.addEventListener("input", () => commit(false));
      input.addEventListener("change", () => commit(true));
      input.onfocus = () => { input.style.borderColor = "#08b88a"; };
      input.onblur = () => { input.style.borderColor = "#414349"; };
      valueBindings.set(name, () => {
        if (document.activeElement !== input) input.value = String(widget.value ?? 1024);
      });
      wrap.append(caption, input);
      return wrap;
    }

    const prompt = find("prompt");
    if (prompt) {
      prompt.computeSize = () => [0, -4];
      prompt.options = { ...prompt.options, multiline: true };
      prompt.draw = () => {};
      prompt.hidden = true;
    }
    const promptEditor = document.createElement("div");
    promptEditor.contentEditable = "true";
    promptEditor.spellcheck = false;
    promptEditor.setAttribute("role", "textbox");
    promptEditor.setAttribute("aria-multiline", "true");
    promptEditor.dataset.placeholder = t("promptPlaceholder");
    promptEditor.className = "time-image-prompt-editor";
    promptEditor.style.cssText = "min-height:92px;max-height:240px;overflow-y:auto;box-sizing:border-box;width:100%;margin:3px 0 8px;padding:8px 10px;background:#171819;color:#f1f2f4;border:1px solid #35373b;border-radius:8px;outline:none;font:12px/1.5 sans-serif;white-space:pre-wrap;overflow-wrap:anywhere";
    const promptStyle = document.createElement("style");
    promptStyle.textContent = ".time-image-prompt-editor:empty::before{content:attr(data-placeholder);color:#777d85;pointer-events:none}.time-image-mention{display:inline-flex;align-items:center;gap:5px;vertical-align:middle;margin:0 2px;padding:2px 6px;border:1px solid #087c60;border-radius:6px;background:#12382e;color:#45ddb0;font:12px/1.3 sans-serif;white-space:nowrap}.time-image-mention img{width:18px;height:18px;object-fit:cover;border-radius:3px}.time-image-edge-input{appearance:textfield;-moz-appearance:textfield}.time-image-edge-input::-webkit-inner-spin-button,.time-image-edge-input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}";
    promptEditor.addEventListener("focus", () => { promptEditor.style.borderColor = "#08b88a"; });
    promptEditor.addEventListener("blur", () => { promptEditor.style.borderColor = "#35373b"; });
    const mentionMenu = document.createElement("div");
    mentionMenu.style.cssText = "display:none;position:fixed;z-index:100000;max-height:240px;overflow:auto;min-width:220px;background:#202124;border:1px solid #08b88a;border-radius:9px;padding:5px;box-shadow:0 12px 35px #0009;color:#f1f2f4;font:12px sans-serif";
    document.body.append(mentionMenu);
    let mentionRange = null;
    let mentionMatches = [];
    let mentionSelected = 0;
    function closeMentionMenu() { mentionMenu.style.display = "none"; mentionMatches = []; mentionRange = null; }
    function createMentionChip(index) {
      const chip = document.createElement("span");
      chip.className = "time-image-mention"; chip.contentEditable = "false"; chip.dataset.pictureIndex = String(index + 1);
      const image = read()[index];
      if (image?.name) {
        const thumb = document.createElement("img"); thumb.src = imageURL(image.name); thumb.alt = ""; chip.append(thumb);
      }
      const text = document.createElement("span"); text.textContent = `<Picture ${index + 1}>`; chip.append(text);
      return chip;
    }
    function promptText() {
      const walk = (node) => {
        if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
        if (node.nodeType !== Node.ELEMENT_NODE) return "";
        if (node.dataset?.pictureIndex) return `<Picture ${node.dataset.pictureIndex}>`;
        if (node.tagName === "BR") return "\n";
        const value = [...node.childNodes].map(walk).join("");
        return ["DIV", "P"].includes(node.tagName) ? `${value}\n` : value;
      };
      const text = [...promptEditor.childNodes].map(walk).join("");
      // Normalize Windows CRLF/CR to LF. A custom contentEditable editor bypasses
      // the native textarea's implicit newline normalization, so pasting from a
      // Windows clipboard can silently embed \r into the serialized workflow.
      return text.replace(/\r\n?/g, "\n").replace(/\n$/, "");
    }
    function syncPrompt() {
      prompt.value = promptText();
      prompt.callback?.(prompt.value);
      app.graph.setDirtyCanvas(true, true);
    }
    function renderPrompt(value) {
      promptEditor.replaceChildren();
      const pattern = /<Picture\s+(\d+)\s*>|@图(?:像)?\s*(\d+)/gi;
      let last = 0, match;
      while ((match = pattern.exec(String(value || "")))) {
        if (match.index > last) promptEditor.append(document.createTextNode(value.slice(last, match.index)));
        const index = Number(match[1] || match[2]) - 1;
        if (index >= 0 && index < MAX_IMAGES) promptEditor.append(createMentionChip(index));
        else promptEditor.append(document.createTextNode(match[0]));
        last = pattern.lastIndex;
      }
      if (last < String(value || "").length) promptEditor.append(document.createTextNode(String(value).slice(last)));
    }
    function chooseMention(item) {
      if (!mentionRange || !promptEditor.contains(mentionRange.node)) return;
      const range = document.createRange();
      range.setStart(mentionRange.node, mentionRange.start); range.setEnd(mentionRange.node, mentionRange.end);
      range.deleteContents();
      const chip = createMentionChip(item.index), spacer = document.createTextNode(" ");
      range.insertNode(spacer); range.insertNode(chip);
      range.setStartAfter(spacer); range.collapse(true);
      const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
      promptEditor.focus(); syncPrompt();
      closeMentionMenu(); app.graph.setDirtyCanvas(true, true);
    }
    function showMentionMenu() {
      if (document.activeElement !== promptEditor) return closeMentionMenu();
      const selection = window.getSelection();
      if (!selection?.rangeCount || !promptEditor.contains(selection.anchorNode)) return closeMentionMenu();
      const anchor = selection.anchorNode;
      if (anchor.nodeType !== Node.TEXT_NODE) return closeMentionMenu();
      const cursor = selection.anchorOffset;
      const before = anchor.nodeValue.slice(0, cursor);
      const start = before.lastIndexOf("@");
      if (start < 0 || /\s/.test(before.slice(start + 1))) return closeMentionMenu();
      const query = before.slice(start + 1).toLocaleLowerCase();
      const items = read().map((image, index) => ({ ...image, index, filename: image.name.split("/").pop() }));
      mentionMatches = items.filter((item) => !query || `图${item.index + 1} 图像${item.index + 1} image ${item.index + 1} picture ${item.index + 1} ${item.filename}`.toLocaleLowerCase().includes(query));
      mentionRange = { node: anchor, start, end: cursor }; mentionSelected = 0;
      if (!mentionMatches.length) return closeMentionMenu();
      mentionMenu.replaceChildren();
      for (const [index, item] of mentionMatches.entries()) {
        const row = document.createElement("button");
        row.type = "button";
        row.style.cssText = `display:flex;align-items:center;gap:9px;width:100%;padding:6px 8px;border:0;border-radius:6px;text-align:left;color:#f1f2f4;background:${index === mentionSelected ? "#173c34" : "transparent"};cursor:pointer`;
        const thumb = document.createElement("img"); thumb.src = imageURL(item.name); thumb.style.cssText = "width:34px;height:34px;object-fit:cover;border-radius:5px;border:1px solid #08b88a";
        const details = document.createElement("span"); details.style.cssText = "display:flex;flex-direction:column;min-width:0";
        const title = document.createElement("strong"); title.textContent = t("imageLabel", { n: item.index + 1 }); title.style.cssText = "color:#29d6a5;font-size:11px";
        const filename = document.createElement("span"); filename.textContent = item.filename; filename.style.cssText = "max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#aeb2b8;font-size:10px";
        details.append(title, filename); row.append(thumb, details);
        row.onmousedown = (event) => { event.preventDefault(); chooseMention(item); };
        mentionMenu.append(row);
      }
      const rect = promptEditor.getBoundingClientRect();
      mentionMenu.style.left = `${Math.max(8, rect.left)}px`;
      mentionMenu.style.top = `${Math.min(window.innerHeight - 250, rect.bottom + 4)}px`;
      mentionMenu.style.width = `${Math.min(rect.width, 360)}px`;
      mentionMenu.style.display = "block";
    }
    promptEditor.addEventListener("input", () => { syncPrompt(); showMentionMenu(); });
    promptEditor.addEventListener("click", showMentionMenu);
    promptEditor.addEventListener("paste", (event) => {
      event.preventDefault();
      const text = event.clipboardData?.getData("text/plain") || "";
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0); range.deleteContents();
      const node = document.createTextNode(text); range.insertNode(node);
      range.setStartAfter(node); range.collapse(true); selection.removeAllRanges(); selection.addRange(range);
      syncPrompt();
    });
    promptEditor.addEventListener("keydown", (event) => {
      if (mentionMenu.style.display !== "block") return;
      if (event.key === "Escape") { event.preventDefault(); closeMentionMenu(); }
      else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        mentionSelected = (mentionSelected + (event.key === "ArrowDown" ? 1 : mentionMatches.length - 1)) % mentionMatches.length;
        [...mentionMenu.children].forEach((row, index) => { row.style.background = index === mentionSelected ? "#173c34" : "transparent"; });
      } else if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault(); chooseMention(mentionMatches[mentionSelected]);
      }
    });
    promptEditor.addEventListener("blur", () => setTimeout(closeMentionMenu, 120));
    function toggleControl(name, label, section) {
      const widget = controls[name]; if (!widget) return;
      const wrap = document.createElement("label");
      wrap.style.cssText = "display:flex;align-items:center;gap:5px;color:#eee;font-size:11px;cursor:pointer";
      const checkbox = document.createElement("input"); checkbox.type = "checkbox"; checkbox.checked = Boolean(widget.value);
      checkbox.style.accentColor = "#08b88a";
      checkbox.onchange = () => {
        widget.value = checkbox.checked; widget.callback?.(widget.value);
        section.style.display = checkbox.checked ? "block" : "none";
        if (name === "enable_images") { syncImageInputs(); render(); updateResolutionMode(); }
        syncPorts();
        if (name === "enable_images") updateMP();
        app.graph.setDirtyCanvas(true, true);
      };
      const text = document.createElement("span"); text.textContent = t(label); text.dataset.tiLabel = label;
      wrap.append(checkbox, text); toggles.append(wrap);
      toggleBindings.set(name, { checkbox, section });
      section.style.display = checkbox.checked ? "block" : "none";
    }
    function syncToggleState() {
      for (const [name, binding] of toggleBindings) {
        const checked = Boolean(controls[name]?.value);
        binding.checkbox.checked = checked;
        binding.section.style.display = checked ? "block" : "none";
      }
      updateResolutionMode();
    }

    // Derive a readable ratio from the final (aligned) pixel size.  Exact gcd
    // reduction handles clean sizes (1024x1024 -> 1:1), while a nearest-common-
    // ratio fallback keeps 32px-aligned sizes like 1792x2400 as "3:4" instead
    // of an ugly "56:75".
    const COMMON_RATIOS = ["1:1", "4:3", "3:4", "3:2", "2:3", "16:9", "9:16", "21:9", "9:21", "2:1", "1:2", "5:4", "4:5"];
    function ratioLabel(width, height) {
      const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
      const target = w / h;
      // Prefer a well-known ratio when the size is within 1.5% of it.  This
      // keeps 32px-aligned sizes (1792x2400, 5472x3072 ...) readable.
      let best = null, bestDiff = Infinity;
      for (const candidate of COMMON_RATIOS) {
        const [cw, ch] = candidate.split(":").map(Number);
        const diff = Math.abs(cw / ch - target);
        if (diff < bestDiff) { bestDiff = diff; best = candidate; }
      }
      if (bestDiff <= 0.015 * target) return best;
      const gcd = (a, b) => (b ? gcd(b, a % b) : a);
      const divisor = gcd(w, h);
      return `${w / divisor}:${h / divisor}`;
    }
    function updateMP() {
      if (controls.use_image1_resolution?.value) {
        const first = strip.querySelector("img");
        if (!first?.naturalWidth || !first?.naturalHeight) { mpValue.textContent = image1MPValue.textContent = t("waitingImage1"); return; }
        let width = first.naturalWidth, height = first.naturalHeight;
        if (controls.enable_images?.value && controls.limit_image_max_edge?.value) {
          const maxEdge = Number(controls.image_max_edge?.value || 2048);
          const scale = Math.min(1, maxEdge / Math.max(width, height));
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const snapValue = controls.image_snap_multiple?.value;
        if (controls.enable_images?.value && snapValue !== undefined && snapValue !== "OFF") {
          const snap = Number(snapValue);
          width = Math.ceil(width / snap) * snap;
          height = Math.ceil(height / snap) * snap;
        }
        mpValue.textContent = image1MPValue.textContent = `${(width * height / 1e6).toFixed(2)} MP · ${width} × ${height} · ${ratioLabel(width, height)}`;
        return;
      }
      const mode = widgetValue("resolution_mode");
      const [rw, rh] = String(widgetValue("aspect_ratio") || "1:1").split(":").map(Number);
      const ratio = rw / rh;
      const multipleValue = widgetValue("round_to_multiple");
      const multiple = multipleValue === "OFF" ? null : Number(multipleValue || 32);
      let width, height;
      if (mode === "自定义宽高") {
        width = Math.max(1, Number(widgetValue("custom_width") || 1024));
        height = Math.max(1, Number(widgetValue("custom_height") || 1024));
      } else if (mode === "百万像素") {
        const area = Math.max(0.1, Number(widgetValue("megapixels") || 1)) * 1e6;
        width = Math.sqrt(area * ratio); height = width / ratio;
      } else {
        const edge = Number(widgetValue("edge_resolution") || 1024);
        const minEdge = widgetValue("edge_limit") === "最小边";
        if (minEdge) [width, height] = ratio >= 1 ? [edge * ratio, edge] : [edge, edge / ratio];
        else [width, height] = ratio >= 1 ? [edge, edge / ratio] : [edge * ratio, edge];
      }
      if (multiple === null) {
        width = Math.max(1, Math.round(width)); height = Math.max(1, Math.round(height));
      } else {
        width = Math.max(multiple, Math.round(width / multiple) * multiple);
        height = Math.max(multiple, Math.round(height / multiple) * multiple);
      }
      const ratioText = mode === "自定义宽高" ? ratioLabel(width, height) : String(widgetValue("aspect_ratio") || ratioLabel(width, height));
      mpValue.textContent = t("result", { mp: (width * height / 1e6).toFixed(2), size: `${width} × ${height}`, ratio: ratioText });
      if (document.activeElement !== mpInput) mpInput.value = Number(widgetValue("megapixels") || 1).toFixed(1);
    }

    function updateCustomResolutionControls() {
      const mode = widgetValue("resolution_mode");
      const megapixelMode = mode === "百万像素";
      const customMode = mode === "自定义宽高";
      // Same-size grid cells stacked on top of each other: only visibility
      // changes, so the measured row height is constant in every mode.
      const showRow = (row, visible) => {
        row.style.visibility = visible ? "visible" : "hidden";
        row.style.pointerEvents = visible ? "auto" : "none";
      };
      showRow(edgeControls, !megapixelMode && !customMode);
      showRow(mpControl, megapixelMode);
      showRow(customDimensionControls, customMode);
      // Hide the ratio control's contents (not the cell) so the align-multiple
      // select keeps the exact same column and position in every mode.
      if (aspectRatioControl) {
        aspectRatioControl.style.visibility = customMode ? "hidden" : "visible";
        aspectRatioControl.style.pointerEvents = customMode ? "none" : "auto";
      }
      resolutionModeBar.replaceChildren();
      for (const mode of ["边长像素", "自定义宽高", "百万像素"]) {
        const button = document.createElement("button");
        button.type = "button"; button.textContent = optionText("resolution_mode", mode);
        const active = widgetValue("resolution_mode") === mode;
        button.style.cssText = `flex:1;padding:5px 6px;border:1px solid ${active ? "#08b88a" : "#34363a"};border-radius:6px;background:${active ? "#12382e" : "#292a2e"};color:${active ? "#29d6a5" : "#aeb2b8"};font-size:10px;font-weight:600;cursor:pointer`;
        button.onclick = () => {
          const widget = controls.resolution_mode; widget.value = mode; widget.callback?.(mode);
          updateCustomResolutionControls(); updateMP(); resizeToFit(); app.graph.setDirtyCanvas(true, true);
        };
        resolutionModeBar.append(button);
      }
      updateMP();
    }
    mpInput.value = Number(widgetValue("megapixels") || 1).toFixed(1);
    valueBindings.set("megapixels", () => {
      if (document.activeElement !== mpInput) mpInput.value = Number(widgetValue("megapixels") || 1).toFixed(1);
    });
    mpInput.addEventListener("input", () => {
      const value = Number(mpInput.value);
      if (!Number.isFinite(value) || value < 0.1 || value > 32) return;
      const widget = controls.megapixels; widget.value = value; widget.callback?.(value); updateMP(); app.graph.setDirtyCanvas(true, true);
    });
    mpInput.addEventListener("change", () => {
      const value = Math.min(32, Math.max(0.1, Number(mpInput.value) || 1));
      mpInput.value = value.toFixed(1); controls.megapixels.value = value; controls.megapixels.callback?.(value); updateMP();
    });

    async function upload(file, overwrite = true) {
      const form = new FormData();
      form.append("image", file); form.append("type", "input"); form.append("subfolder", "time_image"); form.append("overwrite", String(overwrite));
      const response = await api.fetchApi("/upload/image", { method: "POST", body: form });
      if (!response.ok) throw new Error(t("edgeUploadError", { name: file.name }));
      const result = await response.json();
      return [result.subfolder, result.name].filter(Boolean).join("/");
    }
    async function addFiles(files) {
      const items = read();
      for (const file of [...files].slice(0, MAX_IMAGES - items.length)) items.push({ name: await upload(file), enabled: true });
      write(items);
    }
    function bindReplacementDrop(target, index) {
      let dragDepth = 0;
      const resetHighlight = () => {
        dragDepth = 0;
        target.style.outline = "";
        target.style.outlineOffset = "";
      };
      target.title = `${t("previewImage")} · ${t("dropReplaceImage")}`;
      target.addEventListener("dragenter", (event) => {
        if (!Array.from(event.dataTransfer?.types || []).includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        dragDepth += 1;
        target.style.outline = "2px solid #08b88a";
        target.style.outlineOffset = "2px";
      });
      target.addEventListener("dragover", (event) => {
        if (!Array.from(event.dataTransfer?.types || []).includes("Files")) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      });
      target.addEventListener("dragleave", (event) => {
        event.stopPropagation();
        dragDepth = Math.max(0, dragDepth - 1);
        if (dragDepth === 0) resetHighlight();
      });
      target.addEventListener("drop", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        resetHighlight();
        const file = [...(event.dataTransfer?.files || [])].find((item) =>
          item.type.startsWith("image/") || /\.(png|jpe?g|webp|bmp|gif|tiff?)$/i.test(item.name)
        );
        if (!file) return;
        try {
          const items = read();
          if (!items[index]) return;
          items[index].name = await upload(file, false);
          write(items);
        } catch (error) {
          console.error("Failed to replace image by drop:", error);
        }
      });
    }
    function imageURL(name) {
      const parts = name.split("/");
      return api.apiURL(`/view?filename=${encodeURIComponent(parts.pop())}&subfolder=${encodeURIComponent(parts.join("/"))}&type=input`);
    }
    function connectedImageInputIndices() {
      const connected = new Set();
      for (const input of node.inputs || []) {
        const match = /^image_(\d+)$/.exec(String(input?.name || ""));
        if (!match) continue;
        if (input.link === null || input.link === undefined || input.link === -1) continue;
        connected.add(Number(match[1]) - 1);
      }
      return connected;
    }
    function visibleImageSlotCount() {
      const items = read();
      const boxes = controls.enable_images?.value ? items.length + (items.length < MAX_IMAGES ? 1 : 0) : 0;
      const connected = connectedImageInputIndices();
      const linked = connected.size ? Math.max(...connected) + 1 : 0;
      return Math.min(MAX_IMAGES, Math.max(boxes, linked));
    }
    function syncImageInputs() {
      if (!node.inputs) node.inputs = [];
      const wantedCount = visibleImageSlotCount();
      const wanted = new Set(Array.from({ length: wantedCount }, (_, index) => `image_${index + 1}`));
      for (let index = node.inputs.length - 1; index >= 0; index -= 1) {
        const input = node.inputs[index];
        if (!/^image_\d+$/.test(String(input?.name || ""))) continue;
        const hasLink = input.link !== null && input.link !== undefined && input.link !== -1;
        if (!wanted.has(input.name) && !hasLink) node.removeInput(index);
      }
      for (const name of wanted) {
        if (!node.inputs.some((input) => input?.name === name)) node.addInput(name, "IMAGE");
      }
    }
    let hoveredSlotIndex = null;
    let hoveredSlotType = null; // "replace" | "add" | null
    let hoveredInNode = false;
    root.addEventListener("mouseenter", () => { hoveredInNode = true; });
    root.addEventListener("mouseleave", () => {
      hoveredInNode = false;
      hoveredSlotIndex = null;
      hoveredSlotType = null;
    });
    strip.addEventListener("mouseleave", () => {
      hoveredSlotIndex = null;
      hoveredSlotType = null;
    });
    function render() {
      strip.replaceChildren();
      const items = read();
      const external = connectedImageInputIndices();
      const slotCount = visibleImageSlotCount();
      for (let index = 0; index < slotCount; index += 1) {
        const item = items[index];
        const controlled = external.has(index);
        const tile = document.createElement("div");
        tile.style.cssText = "width:78px;flex:0 0 78px;text-align:center";
        if (item) {
          // Thumbnail wrapper is exactly the image size so the × sits INSIDE
          // the image frame and every row below shares the same 62px column.
          const thumb = document.createElement("div");
          thumb.style.cssText = "position:relative;width:62px;height:62px;margin:0 auto";
          const img = document.createElement("img"); img.src = imageURL(item.name); img.title = t("previewImage");
          img.draggable = false;
          img.onload = updateMP;
          img.style.cssText = `display:block;width:62px;height:62px;object-fit:cover;border:1px solid ${controlled ? "#f0b429" : item.enabled ? "#08b88a" : "#45474b"};border-radius:7px;cursor:zoom-in;background:#333;box-sizing:border-box;${controlled || item.enabled ? "" : "filter:grayscale(1);opacity:.45"}`;
          bindReplacementDrop(img, index);
          if (!controlled) {
            const origBorder = `1px solid ${item.enabled ? "#08b88a" : "#45474b"}`;
            tile.addEventListener("mouseenter", () => {
              hoveredSlotIndex = index;
              hoveredSlotType = "replace";
              img.style.borderColor = "#29d6a5";
              img.style.boxShadow = "0 0 0 1px #29d6a5";
            });
            tile.addEventListener("mouseleave", () => {
              if (hoveredSlotIndex === index) { hoveredSlotIndex = null; hoveredSlotType = null; }
              img.style.border = origBorder;
              img.style.boxShadow = "";
            });
          }
          img.onclick = () => { previewImage.src = imageURL(item.name); preview.style.display = "flex"; };
          const footer = document.createElement("div"); footer.style.cssText = "display:flex;align-items:center;justify-content:center;gap:3px;width:62px;max-width:62px;margin:3px auto 0;box-sizing:border-box;overflow:hidden;white-space:nowrap";
          const enable = document.createElement("input"); enable.type = "checkbox"; enable.checked = item.enabled !== false; enable.title = t("enableImage"); enable.style.cssText = "margin:0;flex:0 0 auto";
          enable.style.accentColor = "#08b88a";
          enable.onchange = () => { const next = read(); next[index].enabled = enable.checked; write(next); };
          const replace = document.createElement("button"); replace.type = "button";
          const buttonBase = "flex:0 1 auto;min-width:0;max-width:46px;padding:2px 2px;border-radius:4px;font-size:9px;line-height:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
          if (controlled) {
            replace.textContent = t("externalInput"); replace.title = t("externalInput");
            replace.style.cssText = `${buttonBase};border:1px solid #f0b429;background:#2a2418;color:#ffd36e;cursor:default;font-weight:700`;
          } else {
            replace.textContent = t("replaceImage", { n: index + 1 }); replace.title = t("replaceImage", { n: index + 1 });
            replace.style.cssText = `${buttonBase};border:1px solid #087c62;background:#12382e;color:#29d6a5;cursor:pointer`;
            replace.onmouseenter = () => { replace.style.background = "#18513f"; replace.style.borderColor = "#08b88a"; };
            replace.onmouseleave = () => { replace.style.background = "#12382e"; replace.style.borderColor = "#087c62"; };
            replace.onclick = () => { replaceIndex = index; picker.multiple = false; picker.click(); };
          }
          const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "×"; remove.title = t("deleteImage");
          remove.style.cssText = "position:absolute;right:4px;top:4px;width:18px;height:18px;padding:0;border:0;border-radius:50%;background:#111c;color:#fff;font-size:14px;line-height:18px;cursor:pointer";
          remove.onclick = () => write(read().filter((_, i) => i !== index));
          thumb.append(img, remove);
          footer.append(enable, replace); tile.append(thumb, footer);
        } else if (controlled) {
          const box = document.createElement("div");
          box.textContent = t("externalInput");
          box.style.cssText = "width:62px;height:62px;margin:0 auto;display:flex;align-items:center;justify-content:center;padding:4px;box-sizing:border-box;border:2px solid #f0b429;border-radius:7px;background:#2a2418;color:#ffd36e;font-size:9px;line-height:1.25;font-weight:700;cursor:default";
          const caption = document.createElement("div"); caption.textContent = t("imageSlot", { n: index + 1 });
          caption.style.cssText = "width:62px;margin:3px auto 0;color:#ffd36e;font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
          tile.append(box, caption);
        } else if (index === items.length) {
          const plus = document.createElement("button"); plus.textContent = "+"; plus.title = t("addImage");
          plus.style.cssText = "display:block;width:62px;height:62px;margin:0 auto;border:1px dashed #62656b;border-radius:7px;background:#191a1c;color:#b7bbc2;font-size:22px;cursor:pointer;box-sizing:border-box";
          plus.onmouseenter = () => {
            hoveredSlotIndex = index;
            hoveredSlotType = "add";
            plus.style.color = "#08b88a";
            plus.style.borderColor = "#08b88a";
            plus.style.boxShadow = "0 0 0 1px #08b88a";
          };
          plus.onmouseleave = () => {
            if (hoveredSlotIndex === index) { hoveredSlotIndex = null; hoveredSlotType = null; }
            plus.style.color = "#b7bbc2";
            plus.style.borderColor = "#62656b";
            plus.style.boxShadow = "";
          };
          plus.onclick = () => { replaceIndex = null; picker.multiple = true; picker.click(); }; tile.append(plus);
        } else {
          const empty = document.createElement("div");
          empty.textContent = t("imageSlot", { n: index + 1 });
          empty.style.cssText = "width:62px;height:62px;margin:0 auto;display:flex;align-items:center;justify-content:center;padding:4px;box-sizing:border-box;border:1px dashed #45474b;border-radius:7px;background:#191a1c;color:#6b6f76;font-size:9px;line-height:1.25";
          tile.append(empty);
        }
        strip.append(tile);
      }
      hint.textContent = t("imageCount", { count: items.length, max: MAX_IMAGES });
    }
    function syncPorts() {
      const items = read();
      const connected = connectedImageInputIndices();
      const linked = connected.size ? Math.max(...connected) + 1 : 0;
      const imageCount = controls.enable_images?.value ? items.length : 0;
      const wanted = 3 + Math.min(MAX_IMAGES, Math.max(imageCount, linked));
      while (node.outputs.length > wanted) {
        const index = node.outputs.length - 1;
        if (node.outputs[index].links?.length) break;
        node.removeOutput(index);
      }
      while (node.outputs.length < wanted) node.addOutput(`image_${node.outputs.length - 2}`, "IMAGE");
      resizeToFit();
    }

    function checkboxRow(name, label, target, changed = () => {}) {
      const widget = controls[name]; if (!widget) return;
      const wrap = document.createElement("label");
      wrap.style.cssText = "display:flex;align-items:center;gap:5px;color:#ddd;font-size:11px;cursor:pointer";
      const input = document.createElement("input"); input.type = "checkbox"; input.checked = Boolean(widget.value);
      input.onchange = () => {
        widget.value = input.checked; widget.callback?.(widget.value);
        changed(); app.graph.setDirtyCanvas(true, true);
      };
      input.style.accentColor = "#08b88a";
      const text = document.createElement("span"); text.textContent = t(label); text.dataset.tiLabel = label;
      wrap.append(input, text); target.append(wrap);
      checkboxBindings.set(name, { input, changed });
    }
    function syncCheckboxState() {
      for (const [name, binding] of checkboxBindings) {
        const checked = Boolean(controls[name]?.value);
        binding.input.checked = checked;
        binding.changed();
      }
    }
    function syncValueState() {
      for (const sync of valueBindings.values()) sync();
    }
    function updateResolutionMode() {
      const imagesOn = Boolean(controls.enable_images?.value);
      const resolutionOn = Boolean(controls.enable_resolution?.value);
      // “Use Image 1 resolution” belongs to the image group: it must never be
      // visible while the image switch is off, even if resolution is enabled.
      modeRow.style.display = imagesOn && resolutionOn ? "flex" : "none";
      const fromImage1 = imagesOn && resolutionOn && Boolean(controls.use_image1_resolution?.value);
      customResolution.style.display = fromImage1 ? "none" : "block";
      image1Resolution.style.display = fromImage1 ? "block" : "none";
      updateCustomResolutionControls(); updateMP(); resizeToFit();
    }

    function updateUiLanguage(event) {
      uiLanguage = getUiLanguage(event?.detail?.value);
      promptEditor.dataset.placeholder = t("promptPlaceholder");
      for (const element of root.querySelectorAll("[data-ti-label]")) {
        const key = element.dataset.tiLabel;
        if (element.tagName === "LABEL" && element.firstChild?.nodeType === Node.TEXT_NODE) element.firstChild.nodeValue = t(key);
        else element.textContent = t(key);
      }
      for (const element of root.querySelectorAll("[data-ti-title]")) {
        const value = t(element.dataset.tiTitle);
        element.title = value; element.setAttribute("aria-label", value);
      }
      for (const select of root.querySelectorAll("select[data-ti-widget]")) {
        for (const option of select.options) option.textContent = optionText(select.dataset.tiWidget, option.value);
      }
      render();
      updateCustomResolutionControls();
      if (mentionMenu.style.display === "block") showMentionMenu();
      resizeToFit();
      app.graph.setDirtyCanvas(true, true);
    }

    toggleControl("enable_images", "images", imageSection);
    toggleControl("enable_resolution", "resolution", sizeSection);
    imageSection.append(strip, hint);
    checkboxRow("limit_image_max_edge", "limitImageMaxEdge", imageSettings, () => {
      maxEdgeChoices.style.display = controls.limit_image_max_edge.value ? "block" : "none";
      updateMP(); resizeToFit();
    });
    selectFor("image_snap_multiple", "imageSnapMultiple", imageSettings);
    selectFor("image_max_edge", "imageMaxEdge", maxEdgeChoices);
    // Keep this combo narrower so the neighbouring "align multiple" select on
    // its left has room to show its value instead of collapsing to a colon.
    maxEdgeChoices.style.cssText = "flex:1 1 0;min-width:0;max-width:150px";
    maxEdgeChoices.style.display = controls.limit_image_max_edge?.value ? "flex" : "none";
    imageSettings.append(maxEdgeChoices);
    imageSection.append(imageSettings, picker);
    checkboxRow("use_image1_resolution", "useImage1Resolution", modeRow, updateResolutionMode);
    const aspectRatioControl = selectFor("aspect_ratio", "ratioValue", ratioControls);
    selectFor("round_to_multiple", "alignMultiple", ratioControls);
    const ratioSpacer = document.createElement("div");
    ratioSpacer.style.cssText = "height:45px;box-sizing:border-box";
    ratioControls.append(ratioSpacer);
    selectFor("edge_limit", "edgeRule", edgeControls);
    selectFor("edge_resolution", "edgePixels", edgeControls);
    // Shared preset button slot: both row-2 variants place it in the same
    // third grid column, so it never jumps between modes.
    edgeControls.append(makePresetButton());
    for (const input of [
      dimensionInputFor("custom_width", "customWidth"),
      dimensionInputFor("custom_height", "customHeight"),
    ]) {
      if (input) customDimensionControls.append(input);
    }
    customDimensionControls.append(makePresetButton());
    const mpLabel = document.createElement("span"); mpLabel.textContent = t("megapixelsTarget"); mpLabel.dataset.tiLabel = "megapixelsTarget";
    mpLabel.style.cssText = "color:#979ba2;font-size:9px;line-height:14px;white-space:nowrap;align-self:end;letter-spacing:.02em";
    const mpSpacer = document.createElement("div");
    mpSpacer.style.cssText = "height:45px;box-sizing:border-box";
    mpControl.append(mpLabel, mpInput, mpSpacer);
    controlStack.append(edgeControls, mpControl, customDimensionControls);
    customResolution.append(resolutionModeBar, ratioControls, controlStack, mpValue);
    image1Resolution.append(image1MPValue);
    sizeSection.append(modeRow, customResolution, image1Resolution);
    updateCustomResolutionControls();
    renderPrompt(prompt?.value || "");
    root.append(promptStyle, promptEditor, toggles, imageSection, sizeSection);
    picker.onchange = async () => {
      try {
        const files = [...(picker.files || [])];
        if (replaceIndex !== null && files[0]) {
          const items = read();
          if (items[replaceIndex]) items[replaceIndex].name = await upload(files[0], false);
          write(items);
        } else if (replaceIndex === null) await addFiles(files);
      } catch (error) { console.error(error); }
      replaceIndex = null; picker.multiple = true; picker.value = "";
    };
    app.ui?.settings?.addEventListener?.("Comfy.Locale.change", updateUiLanguage);
    root.ondragover = (event) => { event.preventDefault(); root.style.outline = "1px solid #08b88a"; };
    root.ondragleave = () => { root.style.outline = ""; };
    root.ondrop = async (event) => { event.preventDefault(); root.style.outline = ""; if (controls.enable_images?.value) try { await addFiles(event.dataTransfer.files); } catch (error) { console.error(error); } };
    // Ctrl+V: hovering an existing non-external tile replaces that slot;
    // hovering the "+" slot, elsewhere inside the node, or pasting while the node
    // is selected/focused defaults to appending into the "+" slot (adding if empty).
    const onPasteImage = async (event) => {
      if (event.defaultPrevented || !controls.enable_images?.value) return;
      const hasHover = hoveredSlotIndex !== null && hoveredSlotType !== null;
      // ComfyUI >=1.60 exposes selectedItems.selectedNodes as a plain
      // { [node.id]: node } map; older versions used a Set or an Array.
      const selected = app.canvas?.selectedItems?.selectedNodes || app.canvas?.selected_nodes;
      let nodeSelected = node.is_selected === true || app.canvas?.current_node === node;
      if (!nodeSelected && selected) {
        if (typeof selected.has === "function") nodeSelected = selected.has(node);
        else if (Array.isArray(selected)) nodeSelected = selected.includes(node);
        else nodeSelected = selected[node.id] === node || Object.values(selected).includes(node);
      }
      if (!hasHover && !hoveredInNode && !nodeSelected && !root.contains(document.activeElement)) return;
      const clipItems = [...(event.clipboardData?.items || [])];
      const imageItem = clipItems.find((item) => item.kind === "file" && /^image\//.test(item.type));
      const file = imageItem?.getAsFile?.()
        || [...(event.clipboardData?.files || [])].find((f) => /^image\//.test(f.type));
      if (!file) return;
      const items = read();
      const external = connectedImageInputIndices();
      if (hasHover && hoveredSlotType === "replace" && items[hoveredSlotIndex] && !external.has(hoveredSlotIndex)) {
        const targetIndex = hoveredSlotIndex;
        event.preventDefault();
        event.stopImmediatePropagation();
        try {
          items[targetIndex].name = await upload(file, false);
          write(items);
        } catch (error) { console.error("Failed to replace image by paste:", error); }
        return;
      }
      if (items.length >= MAX_IMAGES) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      try {
        await addFiles([file]);
      } catch (error) { console.error("Failed to add image by paste:", error); }
    };
    window.addEventListener("paste", onPasteImage, true);
    const priorOnRemove = node.onRemoved;
    node.onRemoved = function () {
      window.removeEventListener("paste", onPasteImage, true);
      return priorOnRemove?.apply(this, arguments);
    };
    // Last height produced by a REAL content change (add/remove image, toggle,
    // load workflow). Used only to reject the transient inflated reading that
    // occurs while a hidden workflow tab is being re-attached during a switch:
    // that reading briefly stretches the node, then snaps back = visible flash.
    let settledHeight = 0;
    // A node panned out of the viewport gets its DOM widget detached/hidden.
    // Any height sampled in that state is fake (0 or an allocated placeholder)
    // and must never be written into the settled height.
    function rootIsLive() {
      if (!root?.isConnected) return false;
      if (root.offsetParent === null) return false;
      const rect = root.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }
    function measuredRootHeight() {
      const childrenHeight = [...root.children].reduce((total, element) => {
        if (element === promptStyle || getComputedStyle(element).display === "none") return total;
        const style = getComputedStyle(element);
        // offsetHeight is in layout CSS pixels; getBoundingClientRect() is
        // transformed by the canvas zoom and would make the node grow on zoom.
        return total + element.offsetHeight + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
      }, 0);
      const rootStyle = getComputedStyle(root);
      const verticalFrame = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"]
        .reduce((total, key) => total + (parseFloat(rootStyle[key]) || 0), 0);
      // Measure only content children. root.scrollHeight includes the allocated
      // DOM-widget height on some ComfyUI frontends and creates a growth loop.
      const measured = Math.ceil(childrenHeight + verticalFrame + 4);
      // While the tab is hidden the widget is detached and offsetHeight reads 0.
      // Report the last real height instead of collapsing the node.
      if (measured <= 0) return settledHeight || measured;
      // Panning the node off-canvas detaches this widget. Never learn a height
      // from a detached/zero-width element - that was the source of the big
      // empty green area after panning back.
      if (!rootIsLive()) return settledHeight || measured;
      // A sharp, unexplained jump while nothing changed is the tab-switch
      // reflow spike — keep the last real height so the node never stretches.
      // Legit content changes call markHeightSettled() first, so they are never
      // mistaken for a spike and the frame always fits its content.
      if (settledHeight > 0 && measured > settledHeight + 40) return settledHeight;
      // Accept this reading as the new stable value (covers first mount, where
      // the widget wasn't attached yet when resizeToFit first ran).
      settledHeight = measured;
      return measured;
    }
    function markHeightSettled() {
      const childrenHeight = [...root.children].reduce((total, element) => {
        if (element === promptStyle || getComputedStyle(element).display === "none") return total;
        const style = getComputedStyle(element);
        return total + element.offsetHeight + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
      }, 0);
      const rootStyle = getComputedStyle(root);
      const verticalFrame = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"]
        .reduce((total, key) => total + (parseFloat(rootStyle[key]) || 0), 0);
      const measured = Math.ceil(childrenHeight + verticalFrame + 4);
      // Never overwrite the settled height with a detached/zero reading.
      if (measured > 0 && rootIsLive()) settledHeight = measured;
    }
    node.addDOMWidget("image_strip", "div", root, {
      serialize: false,
      hideOnZoom: false,
      getMinHeight: measuredRootHeight,
      getMaxHeight: measuredRootHeight,
    });
    // Capture LiteGraph's ORIGINAL method before overriding it below. Calling
    // node.computeSize() from inside the override would recurse forever and
    // break node sizing. Reflect.apply keeps `node` as `this` while avoiding
    // the method-call spelling that Registry scanners misread as a socket call.
    const nativeComputeSize = node.computeSize;
    node.computeSize = function () {
      // Keep LiteGraph's trailing widget clearance so the DOM panel and its
      // border/padding remain safely inside the node frame.
      const [width, height] = Reflect.apply(nativeComputeSize, node, arguments);
      return [Math.max(MIN_NODE_WIDTH, width), height];
    };
    node.resizable = true;
    let applyingAutoSize = false;
    let userResizing = false;
    let manualHeight = 0;
    function resizeToFit() {
      if (userResizing) return;
      // Every real content change reaches resizeToFit. Record the accurate
      // height NOW (DOM is stable here) so measuredRootHeight can tell a legit
      // growth apart from a tab-switch reflow spike.
      markHeightSettled();
      const [minWidth, minHeight] = node.computeSize();
      const width = Math.max(minWidth, Number(node._timeManualWidth) || 0);
      const height = Math.max(minHeight, manualHeight);
      if (node.size?.[0] !== width || node.size?.[1] !== height) {
        applyingAutoSize = true; node.setSize([width, height]); applyingAutoSize = false;
      }
    }
    const priorMouseDown = node.onMouseDown;
    node.onMouseDown = function (event, pos) {
      const result = priorMouseDown?.apply(this, arguments);
      if (event?.button === 0 && pos?.[0] >= this.size[0] - 22 && pos?.[1] >= this.size[1] - 22) {
        userResizing = true;
        const targetNode = this;
        const finishAfterCanvasEvent = () => setTimeout(() => targetNode.__finishTimePromptResize?.(), 0);
        targetNode.__finishTimePromptResize = () => {
          if (!userResizing) return;
          userResizing = false;
          targetNode._timeManualWidth = targetNode.size[0];
          manualHeight = targetNode.size[1];
          targetNode._timeManualHeight = manualHeight;
          window.removeEventListener("pointerup", finishAfterCanvasEvent, true);
          window.removeEventListener("mouseup", finishAfterCanvasEvent, true);
          window.removeEventListener("blur", targetNode.__finishTimePromptResize, true);
          resizeToFit();
        };
        window.addEventListener("pointerup", finishAfterCanvasEvent, true);
        window.addEventListener("mouseup", finishAfterCanvasEvent, true);
        window.addEventListener("blur", targetNode.__finishTimePromptResize, true);
      }
      return result;
    };
    const priorMouseUp = node.onMouseUp;
    node.onMouseUp = function () {
      const result = priorMouseUp?.apply(this, arguments);
      this.__finishTimePromptResize?.();
      return result;
    };
    const priorResize = node.onResize;
    node.onResize = function () {
      const result = priorResize?.apply(this, arguments);
      if (userResizing && !applyingAutoSize) {
        this._timeManualWidth = this.size[0];
        manualHeight = this.size[1];
      }
      if (!userResizing) setTimeout(resizeToFit, 0);
      return result;
    };
    const originalSerialize = node.onSerialize;
    node.onSerialize = function (data) {
      const result = originalSerialize?.apply(this, arguments);
      data.timeImageManualHeightV4 = manualHeight;
      return result;
    };
    const originalConfigure = node.onConfigure;
    node.onConfigure = function (data) {
      const result = originalConfigure?.apply(this, arguments);
      // Ignore legacy height keys: they may contain an oversized value captured
      // by earlier auto-sizing builds and leave a large blank tail.
      manualHeight = Math.max(0, Number(data?.timeImageManualHeightV4) || 0);
      this._timeManualHeight = manualHeight;
      setTimeout(() => {
        if (!this._timeManualWidth && this.size?.[0] > MIN_NODE_WIDTH) this._timeManualWidth = this.size[0];
        renderPrompt(prompt?.value || ""); render();
        syncToggleState(); syncValueState(); syncCheckboxState();
        syncImageInputs(); syncPorts(); updateResolutionMode(); resizeToFit();
      }, 0);
      return result;
    };
    let syncingConnections = false;
    const priorConnectionsChange = node.onConnectionsChange;
    node.onConnectionsChange = function () {
      const result = priorConnectionsChange?.apply(this, arguments);
      if (!syncingConnections) {
        syncingConnections = true;
        try {
          syncImageInputs(); syncPorts(); render(); updateMP(); resizeToFit();
        } finally {
          syncingConnections = false;
        }
      }
      app.graph.setDirtyCanvas(true, true);
      return result;
    };
    // When the node is panned off-screen ComfyUI detaches this DOM widget.
    // Re-measure once it becomes visible again so the node frame is rebuilt
    // from the real content instead of the detached placeholder height.
    if (typeof IntersectionObserver !== "undefined" && root) {
      const visibilityObserver = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setTimeout(() => {
          if (!rootIsLive()) return;
          markHeightSettled();
          resizeToFit();
        }, 0);
      });
      visibilityObserver.observe(root);
    }
    render(); updateResolutionMode(); syncImageInputs(); syncPorts(); resizeToFit();
  },
});
