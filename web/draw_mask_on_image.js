/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 *
 * Time・图像上绘制遮罩 / Time・Draw Mask On Image
 * ---------------------------------------------------------------------------
 * An in-node colour preview row (official addDOMWidget, so it lives inside the
 * node in both classic canvas and Nodes 2.0) plus a floating colour picker for
 * the `color` / `color_opacity` widgets. Values stay plain widgets so workflow
 * save/load and API calls all use the same serialized data.
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimeDrawMaskOnImage";
const DEFAULT_COLOR = "#e63946";
const DEFAULT_OPACITY = 0.5;
const PRESETS = [
  "#e63946", "#f97316", "#facc15", "#22c55e", "#14b8a6",
  "#3b82f6", "#8b5cf6", "#ec4899", "#ffffff", "#000000",
];
const CHECKER = "repeating-conic-gradient(#8a8f98 0% 25%, #c8ccd3 0% 50%) 50% / 10px 10px";
const LAYER_Z = 1680;

const T = {
  zh: {
    color: "颜色",
    swatchName: "颜色预览",
    opacity: "不透明度",
    presets: "常用颜色",
    title: "选择遮罩颜色",
    tip: "点击节点内的颜色条选颜色 · 也可直接在「颜色」框输入 #RRGGBB",
  },
  en: {
    color: "Color",
    swatchName: "Color preview",
    opacity: "Opacity",
    presets: "Presets",
    title: "Pick mask color",
    tip: "Click the color bar inside the node · or type #RRGGBB in the Color widget",
  },
};

function locale() {
  try {
    const v = app.ui?.settings?.getSettingValue?.("Comfy.Locale")
      || app.extensionManager?.setting?.get?.("Comfy.Locale");
    return typeof v === "string" && v.toLowerCase().startsWith("en") ? "en" : "zh";
  } catch (_) {
    return "zh";
  }
}

function el(tag, style, className) {
  const e = document.createElement(tag);
  if (style) e.style.cssText = style;
  if (className) e.className = className;
  return e;
}

function markDirty(node) {
  node.setDirtyCanvas?.(true, true);
  app.graph?.setDirtyCanvas?.(true, true);
}

function findWidget(node, name) {
  return node.widgets?.find((w) => w.name === name);
}

function normalizeHex(value) {
  const s = String(value ?? "").trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return "#" + s.slice(1).toLowerCase().split("").map((c) => c + c).join("");
  }
  const parts = s.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 3) {
    const nums = parts.slice(0, 3).map((p) => {
      const n = Number(p);
      if (!Number.isFinite(n)) return NaN;
      return Math.max(0, Math.min(255, Math.round(n > 1 ? n : n * 255)));
    });
    if (nums.every(Number.isFinite)) {
      return "#" + nums.map((n) => n.toString(16).padStart(2, "0")).join("");
    }
  }
  return DEFAULT_COLOR;
}

function getColor(node) {
  return normalizeHex(findWidget(node, "color")?.value);
}

function getOpacity(node) {
  const n = Number(findWidget(node, "color_opacity")?.value);
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : DEFAULT_OPACITY;
}

function setWidgetValue(node, name, value) {
  const w = findWidget(node, name);
  if (!w) return;
  w.value = value;
  w.callback?.(value);
  markDirty(node);
}

function getLayer() {
  let layer = document.getElementById("time-draw-mask-layer");
  if (!layer) {
    layer = el("div", "position:fixed;inset:0;pointer-events:none;z-index:" + LAYER_Z + ";overflow:hidden");
    layer.id = "time-draw-mask-layer";
    document.documentElement.appendChild(layer);
  }
  if (layer.parentNode !== document.documentElement) document.documentElement.appendChild(layer);
  try {
    const overlay = Number(getComputedStyle(document.documentElement).getPropertyValue("--z-index-overlay"));
    if (Number.isFinite(overlay) && overlay > 100) layer.style.zIndex = String(overlay - 20);
  } catch (_) {}
  return layer;
}

let stylesInstalled = false;
function installStyles() {
  if (stylesInstalled) return;
  const style = document.createElement("style");
  style.id = "time-draw-mask-style";
  style.textContent = `
    .tdm-inline-swatch:hover { filter: brightness(1.1); }
    .tdm-inline-swatch.tdm-open .tdm-bar { outline: 2px solid #9be09b; outline-offset: 1px; }
    #time-draw-mask-layer button:hover { filter: brightness(1.15); }
    #time-draw-mask-layer input[type="color"] { cursor: pointer; padding: 0; border: 0; background: transparent; }
  `;
  document.head.appendChild(style);
  stylesInstalled = true;
}

// Fallback anchor rect (classic canvas) when addDOMWidget is unavailable.
function getNodeRect(node) {
  const dom = document.querySelector(`[data-node-id="${node.id}"]`);
  if (dom && dom.getClientRects?.().length) {
    const r = dom.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
  }
  const canvas = app.canvas;
  const rect = canvas?.canvas?.getBoundingClientRect?.();
  const ds = canvas?.ds;
  const scale = Number(ds?.scale) || 1;
  const off = ds?.offset || [0, 0];
  const titleH = node.title_mode === globalThis.LiteGraph?.NO_TITLE ? 0 : 24;
  const x = (rect?.left || 0) + (node.pos[0] + off[0]) * scale;
  const y = (rect?.top || 0) + (node.pos[1] - titleH + off[1]) * scale;
  const w = (Number(node.size?.[0]) || 220) * scale;
  const h = ((Number(node.size?.[1]) || 180) + titleH) * scale;
  return { left: x, top: y, right: x + w, bottom: y + h };
}

const items = new Map();

function closePicker(item) {
  if (!item) return;
  item.picker?.remove();
  item.picker = null;
  item.row?.classList.remove("tdm-open");
  item.swatch?.classList.remove("tdm-open");
}

function syncPicker(item) {
  if (!item?.picker) return;
  const p = item.picker;
  const hex = getColor(item.node);
  const op = getOpacity(item.node);
  if (item.nativeInput && item.nativeInput.value.toLowerCase() !== hex) item.nativeInput.value = hex;
  if (item.hexInput && document.activeElement !== item.hexInput) item.hexInput.value = hex;
  if (item.opacityRange && document.activeElement !== item.opacityRange) {
    item.opacityRange.value = String(Math.round(op * 100));
  }
  if (item.opacityVal) item.opacityVal.textContent = `${Math.round(op * 100)}%`;
  if (item.previewFill) {
    item.previewFill.style.background = hex;
    item.previewFill.style.opacity = String(op);
  }
}

function applyColor(item, hex) {
  const h = normalizeHex(hex);
  setWidgetValue(item.node, "color", h);
  syncPicker(item);
}

function applyOpacity(item, opacity) {
  setWidgetValue(item.node, "color_opacity", Math.max(0, Math.min(1, opacity)));
  syncPicker(item);
}

function positionPicker(item) {
  if (!item?.picker) return;
  const panel = item.picker;
  const anchor = item.row?.isConnected ? item.row : item.swatch;
  const s = anchor ? anchor.getBoundingClientRect() : null;
  if (!s || !s.width) return;
  const w = panel.offsetWidth || 224;
  const h = panel.offsetHeight || 250;
  const gap = 8;
  let left = s.left;
  if (left + w > window.innerWidth - gap) left = Math.max(gap, s.right - w);
  let top = s.bottom + gap;
  if (top + h > window.innerHeight - gap) top = Math.max(gap, s.top - h - gap);
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

function openPicker(item) {
  if (!item) return;
  if (item.picker) { closePicker(item); return; }
  const txt = locale();
  const node = item.node;
  const panel = el("div", "position:fixed;width:224px;box-sizing:border-box;padding:12px;background:#23262c;border:1px solid #5c626e;border-radius:10px;box-shadow:0 12px 34px rgba(0,0,0,.55);color:#eceff3;font:12px/1.4 'Segoe UI',Arial,sans-serif;pointer-events:auto;z-index:5", "tdm-picker");
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  panel.addEventListener("dblclick", (e) => e.stopPropagation());

  const head = el("div", "display:flex;align-items:center;justify-content:space-between;font-weight:600;font-size:13px;margin-bottom:10px");
  head.textContent = T[txt].title;
  const closeBtn = el("button", "border:0;background:transparent;color:#aaa;cursor:pointer;font-size:16px;line-height:1");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", () => closePicker(item));
  head.append(closeBtn);
  panel.append(head);

  // Live preview over a checkerboard so opacity is immediately visible.
  const preview = el("div", `height:34px;border-radius:7px;border:1px solid #5c626e;background:${CHECKER};overflow:hidden;margin-bottom:10px`);
  const previewFill = el("div", "width:100%;height:100%");
  preview.append(previewFill);
  panel.append(preview);
  item.previewFill = previewFill;

  const pickRow = el("div", "display:flex;align-items:center;gap:8px;margin-bottom:8px");
  const native = el("input", "width:46px;height:28px;border:1px solid #5c626e;border-radius:6px;background:transparent");
  native.type = "color";
  const hexInput = el("input", "flex:1;min-width:0;box-sizing:border-box;padding:5px 7px;border:1px solid #555c69;border-radius:6px;background:#1b1e23;color:#eceff3;font:12px 'Consolas',monospace", "tdm-hex");
  hexInput.type = "text";
  hexInput.spellcheck = false;
  native.addEventListener("input", () => applyColor(item, native.value));
  hexInput.addEventListener("change", () => applyColor(item, hexInput.value));
  hexInput.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") hexInput.blur();
  });
  pickRow.append(native, hexInput);
  panel.append(pickRow);
  item.nativeInput = native;
  item.hexInput = hexInput;

  const presetLabel = el("div", "color:#c8ced8;font-size:11px;margin:6px 0 6px");
  presetLabel.textContent = T[txt].presets;
  panel.append(presetLabel);
  const swatches = el("div", "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px");
  for (const hex of PRESETS) {
    const b = el("button", `width:24px;height:24px;padding:0;border:2px solid #555c69;border-radius:6px;background:${hex};cursor:pointer`);
    b.title = hex;
    b.addEventListener("click", () => applyColor(item, hex));
    swatches.append(b);
  }
  panel.append(swatches);

  const opRow = el("div", "display:flex;align-items:center;gap:8px;margin-bottom:4px");
  const opLabel = el("span", "flex:0 0 62px;color:#c8ced8");
  opLabel.textContent = T[txt].opacity;
  const opRange = el("input", "flex:1;min-width:0;accent-color:#9be09b", "tdm-op");
  opRange.type = "range";
  opRange.min = "0";
  opRange.max = "100";
  opRange.step = "1";
  const opVal = el("span", "min-width:34px;text-align:right;color:#9be09b;font-variant-numeric:tabular-nums");
  opRange.addEventListener("input", () => applyOpacity(item, Number(opRange.value) / 100));
  opRow.append(opLabel, opRange, opVal);
  panel.append(opRow);
  item.opacityRange = opRange;
  item.opacityVal = opVal;

  const tip = el("div", "color:#929aa6;font-size:10px;line-height:1.4;margin-top:8px");
  tip.textContent = T[txt].tip;
  panel.append(tip);

  getLayer().append(panel);
  item.picker = panel;
  item.row?.classList.add("tdm-open");
  item.swatch?.classList.add("tdm-open");
  syncPicker(item);
  positionPicker(item);
}

function ensureItem(node) {
  // Keep a direct handle on the node: during node creation syncItems() can run
  // before graph.add(), so the id-based map alone is not enough to prevent a
  // second addDOMWidget call.
  const existing = node._tdmItem || items.get(node.id);
  if (existing && (existing.widget || existing.row?.isConnected || existing.swatch?.isConnected)) {
    items.set(node.id, existing);
    return existing;
  }
  installStyles();
  let item;

  // In-node colour bar (official DOM widget row, inside the node in both
  // classic canvas and Nodes 2.0).
  const row = el("div", "display:flex;align-items:center;gap:8px;width:100%;height:100%;box-sizing:border-box;padding:0 4px;cursor:pointer;pointer-events:auto", "tdm-inline-swatch");
  const bar = el("div", `flex:1;min-width:0;height:22px;border-radius:5px;border:1px solid rgba(255,255,255,.38);background:${CHECKER};overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.35)`, "tdm-bar");
  const fill = el("div", "width:100%;height:100%");
  bar.append(fill);
  const label = el("span", "flex:0 0 auto;font:11px/1 'Consolas',monospace;color:#c8ced8;font-variant-numeric:tabular-nums", "tdm-label");
  row.append(bar, label);
  row.title = T[locale()].tip;
  row.addEventListener("pointerdown", (e) => e.stopPropagation());
  row.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    try { app.canvas?.selectNode?.(node); } catch (_) {}
    openPicker(item);
  });

  item = {
    node, row, bar, fill, label, swatch: null, picker: null,
    hex: null, opacity: null, nativeInput: null, hexInput: null,
    opacityRange: null, opacityVal: null, previewFill: null,
  };
  items.set(node.id, item);
  node._tdmItem = item;

  node._tdmSwatchInstalled = true;
  if (typeof node.addDOMWidget === "function") {
    try {
      item.widget = node.addDOMWidget(T[locale()].swatchName, "tdm_swatch", row, {
        getValue: () => getColor(node),
        setValue: () => {},
        getMinHeight: () => 32,
        getHeight: () => 32,
        hideOnZoom: false,
      });
      return item;
    } catch (_) {}
  }

  // Fallback for older front-ends without addDOMWidget: put the swatch just
  // inside the node's bottom-right corner instead of outside it.
  const swatch = el("div", `position:fixed;width:34px;height:20px;box-sizing:border-box;border-radius:5px;border:1px solid rgba(255,255,255,.42);box-shadow:0 2px 8px rgba(0,0,0,.45);cursor:pointer;pointer-events:auto;background:${CHECKER};overflow:hidden`, "tdm-swatch");
  swatch.append(fill);
  swatch.title = T[locale()].tip;
  swatch.addEventListener("pointerdown", (e) => e.stopPropagation());
  swatch.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    try { app.canvas?.selectNode?.(node); } catch (_) {}
    openPicker(item);
  });
  item.swatch = swatch;
  getLayer().append(swatch);
  return item;
}

function syncItems() {
  const graphNodes = app.graph?._nodes ?? [];
  const alive = new Set(graphNodes.filter((n) => n?.comfyClass === NODE || n?.type === NODE).map((n) => n.id));
  for (const [id, item] of items) {
    if (!alive.has(id)) {
      closePicker(item);
      item.root?.remove();
      item.swatch?.remove();
      items.delete(id);
    }
  }
  for (const node of graphNodes) {
    if (node?.comfyClass !== NODE && node?.type !== NODE) continue;
    const item = ensureItem(node);
    const hex = getColor(node);
    const op = getOpacity(node);
    if (item.hex !== hex || item.opacity !== op) {
      item.hex = hex;
      item.opacity = op;
      item.fill.style.background = hex;
      item.fill.style.opacity = String(op);
      item.label.textContent = `${hex} · ${Math.round(op * 100)}%`;
      syncPicker(item);
    }
    if (item.swatch) {
      const r = getNodeRect(node);
      item.swatch.style.left = `${Math.round(r.right - 42)}px`;
      item.swatch.style.top = `${Math.round(r.bottom - 28)}px`;
    }
    positionPicker(item);
  }
}

function startSyncLoop() {
  let started = false;
  return () => {
    if (started) return;
    started = true;
    const tick = () => {
      try { syncItems(); } catch (_) {}
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
}

const start = startSyncLoop();

window.addEventListener("pointerdown", (e) => {
  if (e.target?.closest?.(".tdm-picker, .tdm-inline-swatch, .tdm-swatch")) return;
  for (const item of items.values()) closePicker(item);
}, true);

function installForNode(node) {
  if (node?.comfyClass !== NODE && node?.type !== NODE) return;
  start();
  ensureItem(node);
  syncItems();
}

app.registerExtension({
  name: "TimeImage.DrawMaskOnImage",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE) return;
    start();
    const originalNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      originalNodeCreated?.apply(this, arguments);
      installForNode(this);
    };
  },
  nodeCreated(node) { installForNode(node); },
  loadedGraphNode(node) { installForNode(node); },
  afterConfigureGraph() {
    start();
    for (const node of app.graph?._nodes ?? []) installForNode(node);
  },
});
