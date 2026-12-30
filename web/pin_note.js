/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 *
 * Time・小红点注释 / Time・Pin Note
 * ---------------------------------------------------------------------------
 * A canvas annotation that lives in a top-most DOM overlay, so its red dot is
 * never hidden behind other nodes (classic canvas or Vue nodes).
 *   - Collapsed: only a small red dot is visible.
 *   - Click the dot: expand a note frame whose bottom-left corner is anchored
 *     at the dot (the dot itself never moves when expanding). The frame and its
 *     settings panel scale together with the canvas, keeping a fixed size
 *     relative to the dot and to graph nodes; clicking empty space collapses them.
 *   - Double-click the dot: toggle snap-to-node on/off.
 *   - Double-click the frame: edit the note text in place.
 *   - Settings button: color style, dot size, font size + snap-to-node.
 *     When snap is on and the dot overlaps another node, the dot attaches to
 *     that node: dragging is clamped inside the host node's rectangle, and
 *     moving the host node moves the dot with it (fixed relative offset).
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimePinNote";
const DEFAULT_DOT = 12;         // screen px at 100% zoom
const MIN_DOT = 8;
const MAX_DOT = 48;
const EDGE_MARGIN = 8;          // canvas px kept inside the host node
// Above canvas nodes, but below ComfyUI's add-node search box / context menus
// (--z-index-overlay, 1700) so those panels always cover the dot.
const LAYER_Z = 1690;
const DEFAULT_FONT = 12;
const DOUBLE_CLICK_MS = 320;    // click vs double-click discrimination
const MIN_FONT = 10;
const MAX_FONT = 48;
const FRAME_WIDTH = 280;
const FRAME_WIDTH_TABLE = 440;  // wider frame when the note contains a table
const FRAME_MAX_HEIGHT = 420;
// Reference device pixel ratio at extension load. Browser page zoom
// (Ctrl + wheel / Ctrl + +/-) changes devicePixelRatio, while ComfyUI's canvas
// zoom does not. Compensating against this keeps the note frame's physical
// screen size constant even when the whole page is zoomed.
const BASE_DPR = Math.max(0.25, Number(window.devicePixelRatio) || 1);

// Solid gradient styles for the dot. No white inner ring / eye-like outline:
// each dot is a pure radial gradient with a soft same-hue glow.
const COLOR_STYLES = [
  { id: "red",    zh: "绯红", en: "Crimson", light: "#ff9689", mid: "#e63b2e", dark: "#9e1a12", edge: "rgba(255,150,137,.45)", glow: "rgba(236,74,58,.32)", glowSoft: "rgba(236,74,58,.10)", accent: "#a8443a", text: "#ffaba0" },
  { id: "orange", zh: "暖橙", en: "Orange",  light: "#ffc07a", mid: "#f58220", dark: "#b34e08", edge: "rgba(255,192,122,.45)", glow: "rgba(245,130,32,.32)", glowSoft: "rgba(245,130,32,.10)", accent: "#b46324", text: "#ffcd96" },
  { id: "amber",  zh: "琥珀", en: "Amber",   light: "#ffe487", mid: "#e8b923", dark: "#9f7708", edge: "rgba(255,228,135,.45)", glow: "rgba(232,185,35,.30)", glowSoft: "rgba(232,185,35,.10)", accent: "#a88426", text: "#ffe79c" },
  { id: "green",  zh: "青柠", en: "Green",   light: "#9cf0a4", mid: "#39c45a", dark: "#147a36", edge: "rgba(156,240,164,.45)", glow: "rgba(57,196,90,.30)", glowSoft: "rgba(57,196,90,.10)", accent: "#3f9a59", text: "#a9f2b1" },
  { id: "teal",   zh: "薄荷", en: "Teal",    light: "#8cf0e2", mid: "#20bda9", dark: "#0b7469", edge: "rgba(140,240,226,.45)", glow: "rgba(32,189,169,.30)", glowSoft: "rgba(32,189,169,.10)", accent: "#2b9487", text: "#9af3e7" },
  { id: "blue",   zh: "晴空", en: "Blue",    light: "#93c9ff", mid: "#3b90f2", dark: "#154c9e", edge: "rgba(147,201,255,.45)", glow: "rgba(59,144,242,.30)", glowSoft: "rgba(59,144,242,.10)", accent: "#3f7ec2", text: "#a6d0ff" },
  { id: "purple", zh: "星云", en: "Purple",  light: "#d2a8ff", mid: "#9152e8", dark: "#55219c", edge: "rgba(210,168,255,.45)", glow: "rgba(145,82,232,.32)", glowSoft: "rgba(145,82,232,.10)", accent: "#8250bd", text: "#dab8ff" },
  { id: "pink",   zh: "樱粉", en: "Pink",    light: "#ffb0d5", mid: "#ef62a6", dark: "#a52a68", edge: "rgba(255,176,213,.45)", glow: "rgba(239,98,166,.30)", glowSoft: "rgba(239,98,166,.10)", accent: "#b44a80", text: "#ffbddb" },
  { id: "aurora", zh: "极光", en: "Aurora",  light: "#9ef7e0", mid: "#5aa4f0", dark: "#7b4ad6", edge: "rgba(158,247,224,.45)", glow: "rgba(90,164,240,.32)", glowSoft: "rgba(123,74,214,.12)", accent: "#5a7fc0", text: "#b4d8ff" },
];
const DEFAULT_COLOR = "red";

let drawPatched = false;
let syncStarted = false;
let activeDrag = null;
const items = new Map();        // `${graphId}::${node.id}` -> item
let lastGraphId = null;

const T = {
  zh: {
    note: "注释",
    placeholder: "双击编辑注释内容…",
    editHint: "双击编辑 · ⚙ 设置",
    settings: "设置",
    colorStyle: "颜色风格",
    dotSize: "圆点大小",
    fontSize: "字体大小",
    snap: "吸附到节点",
    snapTip: "开启后，小红点与节点重合时会被吸附：只能在节点内移动，并跟随节点一起移动。双击小红点可快速启用/解除吸附。",
    attached: "已吸附",
    notAttached: "未吸附",
    detach: "解除吸附",
    collapse: "收起为红点",
    delete: "删除注释",
    tip: "拖动小红点移动 · 点击展开 / 收起 · 双击启用/解除吸附",
  },
  en: {
    note: "Note",
    placeholder: "Double-click to edit…",
    editHint: "Double-click to edit · ⚙ Settings",
    settings: "Settings",
    colorStyle: "Color style",
    dotSize: "Dot size",
    fontSize: "Font size",
    snap: "Snap to node",
    snapTip: "When on, a dot overlapping a node attaches to it: movement stays inside the node and follows it. Double-click the dot to toggle snap.",
    attached: "Attached",
    notAttached: "Not attached",
    detach: "Detach",
    collapse: "Collapse to dot",
    delete: "Delete note",
    tip: "Drag the red dot to move · Click to expand / collapse · Double-click to toggle snap",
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

// ComfyUI 1.6x's `app.graph` getter always returns the ROOT graph, even when
// the canvas is currently displaying a Subgraph (a "组"). Using app.graph for
// pin notes makes root dots project into the subgraph's viewport and appear
// inside it (and makes dragging/deleting them affect root notes). Always scope
// pin notes to the graph actually shown on the canvas.
function activeGraph() {
  return app.canvas?.getCurrentGraph?.() || app.canvas?.graph || app.graph || null;
}

function graphIdOf(graph) {
  return graph?.id || "root";
}

function keyOf(node) {
  return `${graphIdOf(node.graph || activeGraph())}::${node.id}`;
}

function isPinNote(node) {
  return !!node && (node.comfyClass === NODE || node.type === NODE);
}

function getTextWidget(node) {
  return node.widgets?.find((w) => w.name === "text");
}

function getNoteText(node) {
  return String(getTextWidget(node)?.value ?? "");
}

function setNoteText(node, value) {
  const widget = getTextWidget(node);
  if (widget) widget.value = value;
}

function propsOf(node) {
  node.properties ||= {};
  const p = node.properties;
  if (p.pinNoteColor === undefined) p.pinNoteColor = DEFAULT_COLOR;
  if (p.pinNoteDotSize === undefined) p.pinNoteDotSize = DEFAULT_DOT;
  if (p.pinNoteFontSize === undefined) p.pinNoteFontSize = DEFAULT_FONT;
  if (p.pinNoteExpanded === undefined) p.pinNoteExpanded = false;
  if (p.pinNoteSnap === undefined) p.pinNoteSnap = false;
  if (p.pinNoteHostId === undefined) p.pinNoteHostId = null;
  if (p.pinNoteRelX === undefined) p.pinNoteRelX = 0;
  if (p.pinNoteRelY === undefined) p.pinNoteRelY = 0;
  return p;
}

function colorStyleOf(node) {
  const id = propsOf(node).pinNoteColor;
  return COLOR_STYLES.find((s) => s.id === id) || COLOR_STYLES[0];
}

function dotSizeOf(node) {
  const n = Number(propsOf(node).pinNoteDotSize);
  return Number.isFinite(n) ? Math.max(MIN_DOT, Math.min(MAX_DOT, Math.round(n))) : DEFAULT_DOT;
}

function fontSizeOf(node) {
  const n = Number(propsOf(node).pinNoteFontSize);
  return Number.isFinite(n) ? Math.max(MIN_FONT, Math.min(MAX_FONT, Math.round(n))) : DEFAULT_FONT;
}

function markDirty(node) {
  node.setDirtyCanvas?.(true, true);
  activeGraph()?.setDirtyCanvas?.(true, true);
}

function getZoom() {
  return Math.max(0.1, Number(app.canvas?.ds?.scale) || 1);
}

// Combined page-level zoom: browser full-page zoom (via devicePixelRatio)
// times any CSS zoom/transform applied to the overlay's ancestors (measured
// with a 100px probe inside the layer). 1 means a normal 100% page.
function pageZoom() {
  const dprScale = (Number(window.devicePixelRatio) || 1) / BASE_DPR;
  let ancestorScale = 1;
  try {
    const probe = document.querySelector("#time-pin-note-layer .tpn-probe");
    const w = probe?.getBoundingClientRect?.().width;
    if (Number.isFinite(w) && w > 0) ancestorScale = w / 100;
    else {
      const z = Number(getComputedStyle(document.documentElement).zoom);
      if (Number.isFinite(z) && z > 0) ancestorScale = z;
    }
  } catch (_) {}
  return Math.max(0.25, dprScale * ancestorScale);
}

// LiteGraph's ds.offset is in *canvas* units, not screen pixels:
//   screen = (canvas + ds.offset) * ds.scale + canvasRect.origin
//   canvas = (screen - canvasRect.origin) / ds.scale - ds.offset
// Use the canvas' own converters when available so pan/zoom stay exact.
function canvasToViewport(x, y) {
  const canvas = app.canvas;
  const rect = canvas?.canvas?.getBoundingClientRect?.();
  let off;
  if (typeof canvas?.convertOffsetToCanvas === "function") {
    off = canvas.convertOffsetToCanvas([x, y]);
  } else {
    const ds = canvas?.ds;
    const scale = Number(ds?.scale) || 1;
    const offset = ds?.offset || [0, 0];
    off = [(x + offset[0]) * scale, (y + offset[1]) * scale];
  }
  return [(rect?.left || 0) + off[0], (rect?.top || 0) + off[1]];
}

function clientToCanvas(clientX, clientY) {
  const canvas = app.canvas;
  if (typeof canvas?.convertEventToCanvasOffset === "function") {
    const p = canvas.convertEventToCanvasOffset({ clientX, clientY });
    if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) return [p[0], p[1]];
  }
  const rect = canvas?.canvas?.getBoundingClientRect?.();
  const ds = canvas?.ds;
  const scale = Number(ds?.scale) || 1;
  const offset = ds?.offset || [0, 0];
  return [
    (clientX - (rect?.left || 0)) / scale - offset[0],
    (clientY - (rect?.top || 0)) / scale - offset[1],
  ];
}

// Use the Vue DOM rectangle when Vue nodes are enabled; otherwise LiteGraph's
// own node position/size (including the title bar drawn above pos[1]).
function getNodeBounds(node) {
  if (!node || node.flags?.removed) return null;
  const dom = document.querySelector(`[data-node-id="${node.id}"]`);
  if (dom && dom.getBoundingClientRect && dom.getClientRects?.().length) {
    const rect = dom.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const [x1, y1] = clientToCanvas(rect.left, rect.top);
      const [x2, y2] = clientToCanvas(rect.right, rect.bottom);
      return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
    }
  }
  const titleH = node.title_mode === globalThis.LiteGraph?.NO_TITLE ? 0 : 24;
  let w = Number(node.size?.[0]) || 0;
  let h = Number(node.size?.[1]) || 0;
  if (node.flags?.collapsed) {
    w = node._collapsed_width || 150;
    h = titleH;
  }
  if (w <= 0 || h <= 0) return null;
  return { x: node.pos[0], y: node.pos[1] - titleH, w, h: h + titleH };
}

function rectCircleOverlap(bounds, cx, cy, r) {
  const nx = Math.max(bounds.x, Math.min(cx, bounds.x + bounds.w));
  const ny = Math.max(bounds.y, Math.min(cy, bounds.y + bounds.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r;
}

function clampToBounds(point, bounds, margin) {
  const m = Math.min(margin, bounds.w / 2, bounds.h / 2);
  return [
    Math.max(bounds.x + m, Math.min(point[0], bounds.x + bounds.w - m)),
    Math.max(bounds.y + m, Math.min(point[1], bounds.y + bounds.h - m)),
  ];
}

// The dot scales with the canvas zoom, so its radius in canvas units is a
// constant (dotSizeOf / 2). Keep the whole dot inside the host node at any zoom.
function hostMargin(node) {
  return Math.max(EDGE_MARGIN, dotSizeOf(node) / 2 + 2);
}

function findHost(node) {
  const id = propsOf(node).pinNoteHostId;
  if (id === null || id === undefined) return null;
  const host = activeGraph()?._nodes?.find((n) => n && n.id === id && !n.flags?.removed);
  if (!host) {
    propsOf(node).pinNoteHostId = null;
    return null;
  }
  return host;
}

function findOverlappingHost(node, canvasPoint) {
  const nodes = activeGraph()?._nodes ?? [];
  const r = dotSizeOf(node) / 2;
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    const other = nodes[i];
    if (!other || other === node || other.flags?.removed) continue;
    const bounds = getNodeBounds(other);
    if (!bounds) continue;
    if (rectCircleOverlap(bounds, canvasPoint[0], canvasPoint[1], r)) return other;
  }
  return null;
}

function attachTo(node, host, canvasPoint) {
  const p = propsOf(node);
  const bounds = getNodeBounds(host);
  const pos = bounds ? clampToBounds(canvasPoint, bounds, hostMargin(node)) : canvasPoint;
  p.pinNoteHostId = host.id;
  p.pinNoteRelX = pos[0] - host.pos[0];
  p.pinNoteRelY = pos[1] - host.pos[1];
  node.pos[0] = pos[0];
  node.pos[1] = pos[1];
  markDirty(node);
}

function detach(node) {
  const p = propsOf(node);
  p.pinNoteHostId = null;
  updateSettingsStatus(itemFor(node));
  markDirty(node);
}

// Called when snap is switched on: if the dot already overlaps a node, attach
// immediately. Otherwise the pin stays armed and will attach on the next drag.
function tryAttachCurrent(node) {
  if (!propsOf(node).pinNoteSnap) return;
  const host = findHost(node);
  if (host) return;
  const hit = findOverlappingHost(node, [node.pos[0], node.pos[1]]);
  if (hit) attachTo(node, hit, [node.pos[0], node.pos[1]]);
}

// Single place to enable/disable snap, shared by the settings checkbox and
// double-clicking the dot: keep the checkbox, status line and host attachment
// in sync.
function setSnap(node, enabled, item) {
  const p = propsOf(node);
  p.pinNoteSnap = !!enabled;
  if (p.pinNoteSnap) tryAttachCurrent(node);
  else p.pinNoteHostId = null;
  const cur = item || itemFor(node);
  if (cur?.settings) {
    const check = cur.settings.querySelector(".tpn-snap-check");
    if (check) check.checked = !!p.pinNoteSnap;
    updateSettingsStatus(cur);
  }
  markDirty(node);
  syncItems(true);
}

function constrainPosition(node, proposed) {
  if (!propsOf(node).pinNoteSnap) return proposed;
  let host = findHost(node);
  if (!host) {
    host = findOverlappingHost(node, proposed);
    if (host) attachTo(node, host, proposed);
  }
  if (!host) return proposed;
  const bounds = getNodeBounds(host);
  if (!bounds) return proposed;
  const clamped = clampToBounds(proposed, bounds, hostMargin(node));
  propsOf(node).pinNoteRelX = clamped[0] - host.pos[0];
  propsOf(node).pinNoteRelY = clamped[1] - host.pos[1];
  return clamped;
}

function applyHostFollow(node) {
  const p = propsOf(node);
  if (!p.pinNoteSnap) return;
  const host = findHost(node);
  if (!host) return;
  const bounds = getNodeBounds(host);
  if (!bounds) return;
  let target = [host.pos[0] + p.pinNoteRelX, host.pos[1] + p.pinNoteRelY];
  target = clampToBounds(target, bounds, hostMargin(node));
  p.pinNoteRelX = target[0] - host.pos[0];
  p.pinNoteRelY = target[1] - host.pos[1];
  if (Math.abs(node.pos[0] - target[0]) > 0.01 || Math.abs(node.pos[1] - target[1]) > 0.01) {
    node.pos[0] = target[0];
    node.pos[1] = target[1];
    markDirty(node);
  }
}

function el(tag, style, className) {
  const e = document.createElement(tag);
  if (style) e.style.cssText = style;
  if (className) e.className = className;
  return e;
}

let stylesInstalled = false;
function installStyles() {
  if (stylesInstalled) return;
  const style = document.createElement("style");
  style.id = "time-pin-note-style";
  style.textContent = `
    @keyframes tpn-pulse {
      0%, 100% { box-shadow: 0 2px 8px rgba(0,0,0,.5), 0 0 0 3px var(--tpn-glow, rgba(236,74,58,.32)), 0 0 14px var(--tpn-glow, rgba(236,74,58,.32)); }
      50%      { box-shadow: 0 2px 10px rgba(0,0,0,.55), 0 0 0 8px var(--tpn-glow-soft, rgba(236,74,58,.10)), 0 0 20px var(--tpn-glow, rgba(236,74,58,.32)); }
    }
    #time-pin-note-layer .tpn-dot {
      transform: scale(var(--tpn-zoom, 1));
      transform-origin: center;
      animation: tpn-pulse 2.4s ease-in-out infinite;
    }
    #time-pin-note-layer .tpn-dot:hover { filter: brightness(1.1); transform: scale(calc(var(--tpn-zoom, 1) * 1.08)); }
    #time-pin-note-layer .tpn-dot.tpn-snapped {
      animation: none;
      box-shadow: 0 2px 8px rgba(0,0,0,.5), 0 0 0 5px var(--tpn-ring, rgba(236,74,58,.32));
    }
    #time-pin-note-layer,
    #time-pin-note-layer .tpn-frame,
    #time-pin-note-layer .tpn-settings,
    #time-pin-note-layer .tpn-probe { zoom: 1 !important; }
    #time-pin-note-layer .tpn-probe { transform: none !important; }
    /* Scale the frame and settings with the canvas, cancelling page-level zoom
       so their size stays proportional to the dot and to graph nodes. The frame
       is anchored at its bottom-left corner (next to the dot), so scaling
       around bottom-left never moves that anchor. */
    #time-pin-note-layer .tpn-frame {
      transform: scale(var(--tpn-scale, 1)) !important;
      transform-origin: bottom left;
    }
    #time-pin-note-layer .tpn-settings {
      transform: scale(var(--tpn-scale, 1)) !important;
      transform-origin: top left;
    }
    #time-pin-note-layer input[type="range"],
    #time-pin-note-layer input[type="checkbox"] { accent-color: var(--tpn-accent, #ffaba0); }
    #time-pin-note-layer .tpn-gear:hover,
    #time-pin-note-layer .tpn-gear.tpn-active { background: rgba(255,255,255,.12); color: #fff; }
    #time-pin-note-layer button:hover { filter: brightness(1.15); }
    #time-pin-note-layer .tpn-table-wrap {
      overflow-x: auto;
      margin: 6px 0;
      white-space: normal;
      border: 1px solid rgba(255,255,255,.12);
      border-radius: 6px;
    }
    #time-pin-note-layer .tpn-table {
      width: 100%;
      border-collapse: collapse;
      font-size: inherit;
      line-height: 1.45;
      white-space: normal;
    }
    #time-pin-note-layer .tpn-table th,
    #time-pin-note-layer .tpn-table td {
      padding: 5px 7px;
      vertical-align: top;
      white-space: normal;
      word-break: normal;
      overflow-wrap: break-word;
      border-bottom: 1px solid rgba(255,255,255,.08);
    }
    #time-pin-note-layer .tpn-table th:first-child,
    #time-pin-note-layer .tpn-table td:first-child { white-space: nowrap; }
    #time-pin-note-layer .tpn-table th {
      font-weight: 600;
      color: var(--tpn-accent, #ffaba0);
      background: rgba(255,255,255,.06);
      border-bottom: 1px solid rgba(255,255,255,.16);
    }
    #time-pin-note-layer .tpn-table tbody tr:nth-child(even) td {
      background: rgba(255,255,255,.025);
    }
    #time-pin-note-layer .tpn-table tbody tr:last-child td { border-bottom: 0; }
  `;
  document.head.appendChild(style);
  stylesInstalled = true;
}

function getLayer() {
  installStyles();
  let layer = document.getElementById("time-pin-note-layer");
  if (!layer) {
    layer = el("div", `position:fixed;inset:0;pointer-events:none;z-index:${LAYER_Z};overflow:hidden;zoom:1;transform:none`);
    layer.id = "time-pin-note-layer";
    const probe = el("div", "position:fixed;left:-9999px;top:-9999px;width:100px;height:1px;visibility:hidden;pointer-events:none;zoom:1;transform:none", "tpn-probe");
    layer.append(probe);
    document.documentElement.appendChild(layer);
  }
  if (layer.parentNode !== document.documentElement) document.documentElement.appendChild(layer);
  let z = LAYER_Z;
  try {
    const overlay = Number(getComputedStyle(document.documentElement).getPropertyValue("--z-index-overlay"));
    if (Number.isFinite(overlay) && overlay > 100) z = overlay - 10;
  } catch (_) {}
  layer.style.zIndex = String(z);
  return layer;
}

function itemFor(node) {
  return items.get(keyOf(node));
}

function applyColorStyle(item) {
  if (!item) return;
  const s = colorStyleOf(item.node);
  const root = item.root;
  root.style.setProperty("--tpn-accent", s.text);
  root.style.setProperty("--tpn-glow", s.glow);
  root.style.setProperty("--tpn-glow-soft", s.glowSoft);
  root.style.setProperty("--tpn-ring", s.glow);
  item.dot.style.background = `radial-gradient(circle at 34% 28%, ${s.light}, ${s.mid} 58%, ${s.dark})`;
  item.dot.style.border = `1px solid ${s.edge}`;
  item.frame.style.borderColor = s.accent;
  item.title.style.color = s.text;
  updateSettingsStatus(item);
}

// Lightweight table rendering for pin-note text:
//   - Markdown pipe tables (header + --- delimiter row, optional :align:)
//   - Tab-separated tables copied from Excel / spreadsheets / web pages
// Everything else stays as plain pre-wrapped text; editing always uses the
// original raw text from the text widget.
function splitTableRow(line, sep) {
  let s = line.trim();
  if (sep === "|") {
    if (s.startsWith("|")) s = s.slice(1);
    if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
    return s.split("|").map((c) => c.trim().replace(/\\\|/g, "|"));
  }
  return s.split("\t").map((c) => c.trim());
}

function isDelimiterRow(cells) {
  return cells.length >= 2 && cells.every((c) => /^:?-{1,}:?$/.test(c.replace(/\s+/g, "")));
}

function normalizeCells(cells, width) {
  const out = cells.slice(0, width);
  while (out.length < width) out.push("");
  return out;
}

function parseNoteParts(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const parts = [];
  let buf = [];
  const flush = () => {
    if (buf.length) { parts.push({ type: "text", text: buf.join("\n") }); buf = []; }
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let table = null;
    let next = i + 1;

    // Markdown pipe table: header line followed by a --- delimiter line.
    if (line.includes("|") && i + 1 < lines.length && lines[i + 1].includes("-")) {
      const header = splitTableRow(line, "|");
      const delim = splitTableRow(lines[i + 1], "|");
      if (header.length >= 2 && header.length === delim.length && isDelimiterRow(delim)) {
        const align = delim.map((c) => {
          const s = c.replace(/\s+/g, "");
          if (s.startsWith(":") && s.endsWith(":")) return "center";
          if (s.endsWith(":")) return "right";
          if (s.startsWith(":")) return "left";
          return "";
        });
        const rows = [];
        let j = i + 2;
        while (j < lines.length && lines[j].includes("|") && lines[j].trim()) {
          const cells = splitTableRow(lines[j], "|");
          if (cells.length < 2) break;
          rows.push(normalizeCells(cells, header.length));
          j += 1;
        }
        if (rows.length) {
          table = { header, rows, align };
          next = j;
        }
      }
    }

    // TSV table pasted from Excel / sheets / web pages.
    if (!table && line.includes("\t")) {
      const first = splitTableRow(line, "\t");
      if (first.length >= 2) {
        const rows = [];
        let j = i;
        while (j < lines.length && lines[j].includes("\t")) {
          const cells = splitTableRow(lines[j], "\t");
          if (cells.length !== first.length) break;
          rows.push(cells);
          j += 1;
        }
        if (rows.length >= 2) {
          table = { header: rows[0], rows: rows.slice(1), align: [] };
          next = j;
        }
      }
    }

    if (table) {
      flush();
      parts.push({ type: "table", ...table });
      i = next;
    } else {
      buf.push(line);
      i += 1;
    }
  }
  flush();
  return parts;
}

function buildTableElement(header, rows, align) {
  const wrap = el("div", "", "tpn-table-wrap");
  const table = el("table", "", "tpn-table");
  const thead = el("thead");
  const hr = el("tr");
  header.forEach((h, idx) => {
    const th = el("th", `text-align:${align[idx] || "left"}`);
    th.textContent = h;
    hr.append(th);
  });
  thead.append(hr);
  const tbody = el("tbody");
  rows.forEach((r) => {
    const tr = el("tr");
    r.forEach((c, idx) => {
      const td = el("td", `text-align:${align[idx] || "left"}`);
      td.textContent = c;
      tr.append(td);
    });
    tbody.append(tr);
  });
  table.append(thead, tbody);
  wrap.append(table);
  return wrap;
}

function renderBody(item) {
  const { node, body, hint } = item;
  const text = getNoteText(node);
  const fontPx = `${fontSizeOf(node)}px`;
  body.style.color = text.trim() ? "#eef0f3" : "#8d949e";
  body.style.fontSize = fontPx;
  if (hint) hint.textContent = T[locale()].editHint;
  if (item.renderedText === text && item.renderedFont === fontPx) return;
  item.renderedText = text;
  item.renderedFont = fontPx;
  body.replaceChildren();
  const parts = text.trim() ? parseNoteParts(text) : [];
  item.hasTable = parts.some((p) => p.type === "table");
  if (!text.trim()) {
    body.textContent = T[locale()].placeholder;
  } else {
    if (parts.length === 1 && parts[0].type === "text") {
      body.textContent = text;
    } else {
      for (const part of parts) {
        if (part.type === "text") {
          const div = el("div", "white-space:pre-wrap;word-break:break-word");
          div.textContent = part.text;
          body.append(div);
        } else {
          body.append(buildTableElement(part.header, part.rows, part.align));
        }
      }
    }
  }
}

function closeSettings(item) {
  if (!item) return;
  item.settings?.remove();
  item.settings = null;
  if (item.gear) item.gear.classList.remove("tpn-active");
}

function updateSettingsStatus(item) {
  if (!item?.settings) return;
  const p = propsOf(item.node);
  const host = findHost(item.node);
  const txt = locale();
  if (item.snapStatus) {
    item.snapStatus.textContent = host
      ? `${T[txt].attached} #${host.id}${host.title ? " · " + host.title : ""}`
      : T[txt].notAttached;
    item.snapStatus.style.color = host ? colorStyleOf(item.node).text : "#8d949e";
  }
  if (item.detachBtn) item.detachBtn.style.display = host ? "inline-block" : "none";
}

function openSettings(item) {
  if (!item) return;
  if (item.settings) { closeSettings(item); return; }
  const txt = locale();
  const node = item.node;
  const p = propsOf(node);
  const panel = el("div", `position:fixed;width:236px;box-sizing:border-box;padding:12px;background:#23262c;border:1px solid #5c626e;border-radius:10px;box-shadow:0 12px 34px rgba(0,0,0,.55);color:#eceff3;font:12px/1.4 "Segoe UI",Arial,sans-serif;pointer-events:auto;z-index:4`, "tpn-settings");
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  panel.addEventListener("dblclick", (e) => e.stopPropagation());

  const head = el("div", "display:flex;align-items:center;justify-content:space-between;font-weight:600;font-size:13px;margin-bottom:10px");
  head.textContent = T[txt].settings;
  const headClose = el("button", "border:0;background:transparent;color:#aaa;cursor:pointer;font-size:16px;line-height:1", "tpn-close");
  headClose.textContent = "×";
  headClose.addEventListener("click", () => closeSettings(item));
  head.append(headClose);
  panel.append(head);

  const colorRow = el("div", "margin-bottom:10px");
  const colorLabel = el("div", "color:#c8ced8;font-size:11px;margin-bottom:6px");
  colorLabel.textContent = T[txt].colorStyle;
  const swatches = el("div", "display:flex;flex-wrap:wrap;gap:7px");
  for (const s of COLOR_STYLES) {
    const swatch = el("button", `width:22px;height:22px;padding:0;border:2px solid transparent;border-radius:50%;background:radial-gradient(circle at 34% 28%, ${s.light}, ${s.mid} 58%, ${s.dark});cursor:pointer`, "tpn-swatch");
    swatch.title = txt === "en" ? s.en : s.zh;
    swatch.dataset.color = s.id;
    swatch.addEventListener("click", (e) => {
      e.stopPropagation();
      p.pinNoteColor = s.id;
      applyColorStyle(item);
      syncSwatchSelection();
      markDirty(node);
    });
    swatches.append(swatch);
  }
  const syncSwatchSelection = () => {
    const id = colorStyleOf(node).id;
    for (const b of swatches.querySelectorAll(".tpn-swatch")) {
      const active = b.dataset.color === id;
      b.style.borderColor = active ? "#ffffff" : "transparent";
      b.style.boxShadow = active ? "0 0 0 2px rgba(255,255,255,.18)" : "none";
    }
  };
  colorRow.append(colorLabel, swatches);
  panel.append(colorRow);
  syncSwatchSelection();

  const dotRow = el("label", "display:flex;align-items:center;gap:8px;margin-bottom:8px");
  const dotLabel = el("span", "flex:0 0 64px");
  dotLabel.textContent = T[txt].dotSize;
  const dotRange = el("input", "flex:1;min-width:0;accent-color:var(--tpn-accent)", "tpn-dot-range");
  dotRange.type = "range";
  dotRange.min = String(MIN_DOT);
  dotRange.max = String(MAX_DOT);
  dotRange.value = String(dotSizeOf(node));
  const dotVal = el("span", "min-width:28px;text-align:right;color:var(--tpn-accent)");
  dotVal.textContent = dotRange.value;
  dotRange.addEventListener("input", () => {
    p.pinNoteDotSize = Math.round(Number(dotRange.value));
    dotVal.textContent = String(p.pinNoteDotSize);
    try { node.setSize?.([p.pinNoteDotSize, p.pinNoteDotSize]); } catch (_) {}
    const host = findHost(node);
    const bounds = host ? getNodeBounds(host) : null;
    if (bounds) {
      const clamped = clampToBounds([node.pos[0], node.pos[1]], bounds, hostMargin(node));
      node.pos[0] = clamped[0];
      node.pos[1] = clamped[1];
      p.pinNoteRelX = clamped[0] - host.pos[0];
      p.pinNoteRelY = clamped[1] - host.pos[1];
    } else if (p.pinNoteSnap) {
      tryAttachCurrent(node);
    }
    syncItems(true);
    markDirty(node);
  });
  dotRow.append(dotLabel, dotRange, dotVal);
  panel.append(dotRow);

  const sizeRow = el("label", "display:flex;align-items:center;gap:8px;margin-bottom:8px");
  const sizeLabel = el("span", "flex:0 0 64px");
  sizeLabel.textContent = T[txt].fontSize;
  const range = el("input", "flex:1;min-width:0;accent-color:var(--tpn-accent)", "tpn-range");
  range.type = "range";
  range.min = String(MIN_FONT);
  range.max = String(MAX_FONT);
  range.value = String(fontSizeOf(node));
  const sizeVal = el("span", "min-width:28px;text-align:right;color:var(--tpn-accent)");
  sizeVal.textContent = range.value;
  range.addEventListener("input", () => {
    p.pinNoteFontSize = Math.round(Number(range.value));
    sizeVal.textContent = String(p.pinNoteFontSize);
    renderBody(item);
    if (item.editor) item.editor.style.fontSize = `${fontSizeOf(node)}px`;
    markDirty(node);
  });
  sizeRow.append(sizeLabel, range, sizeVal);
  panel.append(sizeRow);

  const snapRow = el("label", "display:flex;align-items:center;gap:8px;margin-bottom:4px;cursor:pointer");
  const snapCheck = el("input", "accent-color:var(--tpn-accent);cursor:pointer", "tpn-snap-check");
  snapCheck.type = "checkbox";
  snapCheck.checked = !!p.pinNoteSnap;
  const snapLabel = el("span");
  snapLabel.textContent = T[txt].snap;
  snapRow.append(snapCheck, snapLabel);
  panel.append(snapRow);

  const snapTip = el("div", "color:#929aa6;font-size:11px;line-height:1.4;margin-bottom:6px");
  snapTip.textContent = T[txt].snapTip;
  panel.append(snapTip);

  const status = el("div", "font-size:11px;margin-bottom:6px");
  panel.append(status);

  const detachBtn = el("button", "padding:4px 9px;margin:0 6px 8px 0;border:1px solid #6a4650;border-radius:6px;background:#3a2630;color:#ffb1a5;cursor:pointer;font-size:11px", "tpn-detach");
  detachBtn.textContent = T[txt].detach;
  detachBtn.addEventListener("click", () => detach(node));
  panel.append(detachBtn);

  const foot = el("div", "display:flex;justify-content:space-between;gap:6px;border-top:1px solid #3a3f49;padding-top:9px");
  const collapseBtn = el("button", "padding:5px 9px;border:1px solid #555c69;border-radius:6px;background:#333842;color:#e6eaf0;cursor:pointer;font-size:11px");
  collapseBtn.textContent = T[txt].collapse;
  collapseBtn.addEventListener("click", () => setExpanded(node, false));
  const deleteBtn = el("button", "padding:5px 9px;border:1px solid #6a3a3a;border-radius:6px;background:#40272a;color:#ffb1a5;cursor:pointer;font-size:11px");
  deleteBtn.textContent = T[txt].delete;
  deleteBtn.addEventListener("click", () => {
    closeSettings(item);
    activeGraph()?.remove?.(node);
    markDirty(node);
  });
  foot.append(collapseBtn, deleteBtn);
  panel.append(foot);

  snapCheck.addEventListener("change", () => {
    setSnap(node, snapCheck.checked, item);
  });

  item.root.append(panel);
  item.settings = panel;
  item.snapStatus = status;
  item.detachBtn = detachBtn;
  updateSettingsStatus(item);
  return panel;
}

function positionSettings(item) {
  const panel = item.settings;
  if (!panel) return;
  const dot = item.dot.getBoundingClientRect();
  const pr = panel.getBoundingClientRect();
  const width = pr.width || 236;
  const height = pr.height || 260;
  const scale = getZoom() / pageZoom();
  const gap = 8 * scale;
  const frameHidden = item.frame.style.display === "none";
  const frameRect = frameHidden ? null : item.frame.getBoundingClientRect();
  let left = (frameHidden ? dot.right : frameRect.right) + gap;
  let top = dot.top - 60 * scale;
  if (left + width > window.innerWidth - gap) {
    left = Math.max(gap, (frameHidden ? dot.left : frameRect.left) - width - gap);
  }
  top = Math.max(gap, Math.min(top, window.innerHeight - height - gap));
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

function commitEdit(item, save) {
  if (!item?.editor) return;
  const node = item.node;
  const value = save ? item.editor.value : getNoteText(node);
  item.editor.remove();
  item.editor = null;
  if (save) setNoteText(node, value.replace(/\r\n/g, "\n").replace(/\r/g, "\n"));
  item.body.style.display = "";
  renderBody(item);
  markDirty(node);
}

function startEdit(item) {
  if (!item || item.editor) return;
  const node = item.node;
  closeSettings(item);
  const editor = el("textarea", `box-sizing:border-box;width:100%;min-height:110px;flex:1;resize:none;border:0;outline:0;background:transparent;color:#eef0f3;font:${fontSizeOf(node)}px/1.5 "Segoe UI",Arial,sans-serif;white-space:pre-wrap;pointer-events:auto;z-index:3`, "tpn-editor");
  editor.value = getNoteText(node);
  editor.placeholder = T[locale()].placeholder;
  editor.addEventListener("pointerdown", (e) => e.stopPropagation());
  editor.addEventListener("dblclick", (e) => e.stopPropagation());
  editor.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); commitEdit(item, false); }
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); commitEdit(item, true); }
  });
  editor.addEventListener("blur", () => commitEdit(item, true));
  item.body.style.display = "none";
  item.frameContent.append(editor);
  item.editor = editor;
  editor.focus();
  editor.setSelectionRange(editor.value.length, editor.value.length);
}

function setExpanded(node, expanded) {
  const p = propsOf(node);
  p.pinNoteExpanded = !!expanded;
  if (!p.pinNoteExpanded) {
    const item = itemFor(node);
    if (item) { commitEdit(item, true); closeSettings(item); }
  }
  syncItems(true);
  markDirty(node);
}

function ensureItem(node, graph) {
  const g = graph || node.graph || activeGraph();
  const gid = graphIdOf(g);
  const key = `${gid}::${node.id}`;
  let item = items.get(key);
  if (item && item.root.isConnected) return item;

  const layer = getLayer();
  const root = el("div", "position:fixed;inset:0;pointer-events:none");
  const frame = el("div", "position:fixed;box-sizing:border-box;display:none;flex-direction:column;width:280px;max-width:calc(100vw - 24px);min-height:104px;max-height:420px;background:rgba(30,33,38,.97);border:1px solid #a8443a;border-radius:10px 10px 10px 2px;box-shadow:0 10px 32px rgba(0,0,0,.55);color:#eef0f3;font:13px/1.4 'Segoe UI',Arial,sans-serif;pointer-events:auto;z-index:2", "tpn-frame");
  frame.addEventListener("pointerdown", (e) => e.stopPropagation());
  frame.addEventListener("contextmenu", (e) => e.stopPropagation());

  const head = el("div", "display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px 5px 12px;border-bottom:1px solid rgba(255,255,255,.08);cursor:default");
  const title = el("span", "font-size:12px;font-weight:600;color:#ffaba0;letter-spacing:.3px", "tpn-title");
  title.textContent = T[locale()].note;
  const gear = el("button", "width:24px;height:24px;display:grid;place-items:center;border:1px solid transparent;border-radius:6px;background:transparent;color:#c8ced8;cursor:pointer;font-size:15px;line-height:1", "tpn-gear");
  gear.textContent = "⚙";
  gear.title = "设置 / Settings";
  head.append(title, gear);

  const frameContent = el("div", "display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden");
  const body = el("div", "flex:1;min-height:72px;overflow:auto;padding:10px 12px;white-space:pre-wrap;word-break:break-word;line-height:1.5;cursor:text;user-select:text", "tpn-body");
  const hint = el("div", "padding:4px 12px 7px;font-size:10px;color:#7f8793;border-top:1px solid rgba(255,255,255,.06)", "tpn-hint");
  frameContent.append(body, hint);
  frame.append(head, frameContent);

  const dot = el("div", `position:fixed;box-sizing:border-box;width:${DEFAULT_DOT}px;height:${DEFAULT_DOT}px;border-radius:50%;background:radial-gradient(circle at 34% 28%,#ff9689,#e63b2e 58%,#9e1a12);border:1px solid rgba(255,150,137,.45);box-shadow:0 2px 8px rgba(0,0,0,.5),0 0 0 3px rgba(236,74,58,.32);cursor:grab;pointer-events:auto;z-index:3;--tpn-zoom:1`, "tpn-dot");
  dot.title = T[locale()].tip;

  item = { node, graphId: gid, root, frame, head, title, gear, frameContent, body, hint, dot, editor: null, settings: null, colorId: null };
  items.set(key, item);
  applyColorStyle(item);

  dot.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    activeDrag = {
      item,
      startClient: [e.clientX, e.clientY],
      startPos: [node.pos[0], node.pos[1]],
      moved: false,
    };
    dot.style.cursor = "grabbing";
  });
  dot.addEventListener("dblclick", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  dot.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    e.stopPropagation();
    setExpanded(node, true);
    openSettings(item);
  });
  gear.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();
    setExpanded(node, true);
    openSettings(item);
  });
  frame.addEventListener("dblclick", (e) => {
    if (e.target.closest("button") || e.target.closest("textarea")) return;
    e.stopPropagation();
    e.preventDefault();
    startEdit(item);
  });

  root.append(frame, dot);
  layer.append(root);
  renderBody(item);
  return item;
}

function removeStaleItems() {
  const graph = activeGraph();
  const gid = graphIdOf(graph);
  const graphNodes = graph?._nodes ?? [];
  const alive = new Set(graphNodes.filter(isPinNote).map((n) => `${gid}::${n.id}`));
  for (const [key, item] of items) {
    if (!alive.has(key)) {
      closeSettings(item);
      if (item.clickTimer) { clearTimeout(item.clickTimer); item.clickTimer = null; }
      item.root.remove();
      items.delete(key);
    }
  }
}

function syncItems(force = false) {
  const graph = activeGraph();
  const gid = graphIdOf(graph);
  if (lastGraphId !== gid) {
    // The canvas switched between root graph and a subgraph (or to a different
    // subgraph). Drop the previous graph's overlay items so its dots never
    // bleed into the newly opened graph.
    lastGraphId = gid;
    activeDrag = null;
    for (const item of items.values()) closeSettings(item);
    force = true;
  }
  const graphNodes = graph?._nodes ?? [];
  const zoom = getZoom();
  const invPage = 1 / pageZoom();
  // Visual scale = canvas zoom / page zoom. Both the dot and the note frame
  // use it, so their relative size (and their size vs. graph nodes) stays fixed.
  const visualScale = zoom * invPage;
  getLayer().style.setProperty("--tpn-scale", String(visualScale));
  const vueMode = !!globalThis.LiteGraph?.vueNodesMode;

  for (const node of graphNodes) {
    if (!isPinNote(node)) continue;
    applyHostFollow(node);
    const item = ensureItem(node, graph);
    if (item.renderedText !== getNoteText(node)) renderBody(item);
    const p = propsOf(node);
    const colorId = colorStyleOf(node).id;
    if (item.colorId !== colorId) {
      item.colorId = colorId;
      applyColorStyle(item);
    }
    const [sx, sy] = canvasToViewport(node.pos[0], node.pos[1]);
    const base = dotSizeOf(node);
    const effective = Math.max(4, base * zoom); // proportional to canvas zoom
    const half = base / 2;

    item.dot.style.width = `${base}px`;
    item.dot.style.height = `${base}px`;
    // The dot follows canvas zoom only; cancel page zoom so its physical size
    // stays predictable when the browser page itself is zoomed.
    item.dot.style.setProperty("--tpn-zoom", String(effective / base * invPage));
    item.dot.style.left = `${Math.round(sx - half)}px`;
    item.dot.style.top = `${Math.round(sy - half)}px`;
    item.dot.classList.toggle("tpn-snapped", !!p.pinNoteSnap && !!findHost(node));

    const expanded = !!p.pinNoteExpanded;
    item.frame.style.display = expanded ? "flex" : "none";
    if (expanded) {
      item.frame.style.width = `${item.hasTable ? FRAME_WIDTH_TABLE : FRAME_WIDTH}px`;
      item.frame.style.maxWidth = `${Math.max(FRAME_WIDTH_TABLE, (window.innerWidth - 24) / visualScale)}px`;
      const h = Math.min(FRAME_MAX_HEIGHT, item.frame.offsetHeight || 140);
      // Anchor scales with the dot so the frame keeps a fixed proportion.
      const anchor = Math.max(2, Math.round(base * 0.27 * visualScale));
      item.frame.style.left = `${Math.round(sx - anchor)}px`;
      item.frame.style.top = `${Math.round(sy - h + anchor)}px`;
      if (force) renderBody(item);
      positionSettings(item);
    } else if (item.settings) {
      positionSettings(item);
    }
  }

  if (vueMode) {
    for (const node of graphNodes) {
      if (!isPinNote(node)) continue;
      for (const dom of document.querySelectorAll(`[data-node-id="${node.id}"]`)) {
        dom.style.setProperty("display", "none", "important");
        dom.style.setProperty("visibility", "hidden", "important");
      }
    }
  }
  removeStaleItems();
}

function startSyncLoop() {
  if (syncStarted) return;
  syncStarted = true;
  const tick = () => {
    // LGraphCanvas is exposed as a global only after GraphView mounts, which
    // can be later than beforeRegisterNodeDef. Retry until patched so the
    // invisible TimePinNote node is never also drawn on the canvas.
    patchDrawNode();
    try { syncItems(); } catch (_) {}
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function installGlobalPointerHandlers() {
  window.addEventListener("pointermove", (e) => {
    if (!activeDrag) return;
    const { item, startClient, startPos } = activeDrag;
    const node = item.node;
    if (!node?.graph || node.flags?.removed) { activeDrag = null; return; }
    const dx = e.clientX - startClient[0];
    const dy = e.clientY - startClient[1];
    if (!activeDrag.moved && Math.hypot(dx, dy) < 3) return;
    activeDrag.moved = true;
    const zoom = getZoom();
    const proposed = [startPos[0] + dx / zoom, startPos[1] + dy / zoom];
    const next = constrainPosition(node, proposed);
    node.pos[0] = next[0];
    node.pos[1] = next[1];
    updateSettingsStatus(item);
    markDirty(node);
    e.preventDefault();
    e.stopPropagation();
  }, true);

  const finish = (e) => {
    if (!activeDrag) return;
    const { item, moved } = activeDrag;
    activeDrag = null;
    item.dot.style.cursor = "grab";
    if (!moved && e.type === "pointerup" && e.button === 0) {
      const now = performance.now();
      if (now - (item.lastClickAt || 0) < DOUBLE_CLICK_MS) {
        // Second click of a double-click: cancel the pending expand and
        // toggle snap instead, so double-clicking the dot only toggles snap.
        if (item.clickTimer) { clearTimeout(item.clickTimer); item.clickTimer = null; }
        item.lastClickAt = 0;
        setSnap(item.node, !propsOf(item.node).pinNoteSnap, item);
      } else {
        item.lastClickAt = now;
        item.clickTimer = setTimeout(() => {
          item.clickTimer = null;
          setExpanded(item.node, !propsOf(item.node).pinNoteExpanded);
        }, DOUBLE_CLICK_MS);
      }
    }
  };
  window.addEventListener("pointerup", finish, true);
  window.addEventListener("pointercancel", finish, true);
  window.addEventListener("blur", finish, true);
}

// Clicking outside the dot / note frame / settings panel collapses the note
// and closes its settings, just like clicking empty canvas space.
function installOutsideClickHandler() {
  window.addEventListener("pointerdown", (e) => {
    if (e.target?.closest?.(".tpn-dot, .tpn-frame, .tpn-settings")) return;
    for (const item of [...items.values()]) {
      const node = item.node;
      if (!node?.graph || node.flags?.removed) continue;
      const p = propsOf(node);
      if (p.pinNoteExpanded || item.settings) setExpanded(node, false);
    }
  }, true);
}

function hideTextWidget(widget) {
  if (!widget) return;
  widget.type = "hidden";
  widget.hidden = true;
  widget.options ||= {};
  widget.options.hidden = true;
  widget.computeSize = () => [0, 0];
  widget.draw = () => {};
  const element = widget.inputEl || widget.element;
  if (element) element.style.display = "none";
}

function prepare(node) {
  if (!isPinNote(node)) return;
  const p = propsOf(node);
  // Migrate notes that still used the previous defaults (22 / 14) to 12 / 12;
  // custom sizes chosen by the user are left untouched.
  if (p.pinNoteDotSize === 22) p.pinNoteDotSize = DEFAULT_DOT;
  if (p.pinNoteFontSize === 14) p.pinNoteFontSize = DEFAULT_FONT;
  // ComfyUI 1.61 defines title_mode as a getter-only property; assigning it
  // would abort node creation. Set it on the nodeType instead, and guard the
  // remaining cosmetic assignments defensively.
  const safeSet = (target, key, value) => {
    try { target[key] = value; } catch (_) {}
  };
  safeSet(node, "collapsable", false);
  safeSet(node, "resizable", false);
  safeSet(node, "color", "rgba(0,0,0,0)");
  safeSet(node, "bgcolor", "rgba(0,0,0,0)");
  // Keep LiteGraph's hit-test box tight around the red dot so invisible node
  // real estate never steals clicks from other nodes.
  if (!globalThis.LiteGraph?.vueNodesMode) {
    try { node.setSize?.([dotSizeOf(node), dotSizeOf(node)]); } catch (_) {}
  }
  // The graph node is only a data carrier for the DOM-overlay pin. Keep it
  // out of canvas hit-testing and marquee selection so it never shows up as a
  // selectable/movable/deletable "second copy" inside the workflow.
  node.isPointInside = () => false;
  try {
    Object.defineProperty(node, "boundingRect", {
      configurable: true,
      get: () => [-1e9, -1e9, 0, 0],
    });
  } catch (_) {}
  hideTextWidget(getTextWidget(node));
  const graph = activeGraph();
  if (node.graph === graph || graph?._nodes?.includes(node)) {
    ensureItem(node, graph);
  }
  syncItems();
  markDirty(node);
}

function patchDrawNode() {
  if (drawPatched) return true;
  // Depending on frontend version, the canvas class is exposed on window,
  // on the LiteGraph singleton, or only via the internal instance early on.
  const Canvas =
    globalThis.LGraphCanvas ||
    globalThis.LiteGraph?.LGraphCanvas ||
    globalThis.__COMFY_LITEGRAPH_INSTANCE__?.LGraphCanvas;
  if (!Canvas?.prototype?.drawNode) return false;
  const originalDrawNode = Canvas.prototype.drawNode;
  Canvas.prototype.drawNode = function (node) {
    // The dot and frame are drawn in the top-most DOM overlay; skip the
    // default node body (otherwise a grey box would appear under the dot).
    if (isPinNote(node)) return true;
    return originalDrawNode.apply(this, arguments);
  };
  // Keep host-follow and screen projection in lockstep with canvas redraws.
  if (Canvas.prototype.draw) {
    const originalDraw = Canvas.prototype.draw;
    Canvas.prototype.draw = function () {
      const result = originalDraw.apply(this, arguments);
      try { syncItems(); } catch (_) {}
      return result;
    };
  }
  // Entering/leaving a subgraph calls canvas.setGraph(); resync immediately so
  // pins from the previous graph disappear before the next paint.
  if (Canvas.prototype.setGraph) {
    const originalSetGraph = Canvas.prototype.setGraph;
    Canvas.prototype.setGraph = function () {
      const result = originalSetGraph.apply(this, arguments);
      try { syncItems(true); } catch (_) {}
      return result;
    };
  }
  drawPatched = true;
  return true;
}

app.registerExtension({
  name: "TimeImage.PinNote",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE) return;
    patchDrawNode();
    installGlobalPointerHandlers();
    installOutsideClickHandler();
    startSyncLoop();
    const LiteGraph = globalThis.LiteGraph;
    if (LiteGraph) nodeType.title_mode = LiteGraph.NO_TITLE;
    nodeType.collapsable = false;
    nodeType.resizable = false;
    const originalNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      originalNodeCreated?.apply(this, arguments);
      prepare(this);
    };
    const originalConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const result = originalConfigure?.apply(this, arguments);
      prepare(this);
      return result;
    };
  },
  nodeCreated(node) { prepare(node); },
  loadedGraphNode(node) { prepare(node); },
  afterConfigureGraph() {
    for (const node of activeGraph()?._nodes ?? []) prepare(node);
    // Initialize pin notes stored inside subgraphs too, so their properties
    // are migrated when the user opens that subgraph later.
    for (const sub of (app.rootGraph?.subgraphs?.values?.() ?? [])) {
      for (const node of sub?._nodes ?? []) {
        if (isPinNote(node)) prepare(node);
      }
    }
    // Host node ids may resolve on a later tick if serialization order differs.
    requestAnimationFrame(() => {
      for (const node of activeGraph()?._nodes ?? []) {
        if (isPinNote(node) && propsOf(node).pinNoteSnap) tryAttachCurrent(node);
      }
      syncItems(true);
    });
  },
});
