/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimeTextLabel";
const DEFAULT_SIZE = 24;
const DEFAULT_COLOR = "#3CB371";
const FONT_STACK = "Arial, sans-serif";
const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 512;
const LINE_HEIGHT = 1.08;
const PADDING_X = 4;
const PADDING_Y = 3;

let drawPatched = false;
let pointerHandlersInstalled = false;
let dragState = null;

function getTextWidget(node) {
  return node.widgets?.find((widget) => widget.name === "text");
}

function getLines(node) {
  return String(getTextWidget(node)?.value ?? "双击编辑文字")
    .replace(/\\n/g, "\n")
    .split("\n");
}

function markDirty(node) {
  node.setDirtyCanvas?.(true, true);
  app.graph?.setDirtyCanvas?.(true, true);
}

function parseFontSize(value, fallback = DEFAULT_SIZE) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return fallback;
  return Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(number)));
}

function getFontSize(node) {
  return parseFontSize(node?.properties?.fontSize, DEFAULT_SIZE);
}

function hasFontSize(node) {
  const value = node?.properties?.fontSize;
  return value !== undefined && value !== null && value !== "";
}

function horizontalPadding(fontSize) {
  return Math.max(PADDING_X, Math.round(fontSize * 0.06));
}

function verticalPadding(fontSize) {
  return Math.max(PADDING_Y, Math.round(fontSize * 0.05));
}

// Migrate old height-derived labels to a persistent explicit font size.
// Existing labels that already carry `properties.fontSize` keep their value.
function migrateFontSize(node) {
  node.properties ||= {};
  if (hasFontSize(node)) {
    node.properties.fontSize = parseFontSize(node.properties.fontSize);
    return;
  }
  const size = node.size;
  const extreme = !Array.isArray(size) || !size[0] || !size[1] || size[1] > 1600 || size[1] < 16;
  if (extreme) {
    node.properties.fontSize = DEFAULT_SIZE;
    return;
  }
  const lines = Math.max(1, getLines(node).length);
  node.properties.fontSize = parseFontSize(
    Math.floor((size[1] - verticalPadding(DEFAULT_SIZE) * 2) / (lines * LINE_HEIGHT)),
    DEFAULT_SIZE,
  );
}

// Frame size is always computed FROM the font size, never the other way round.
// This is the key fix: dragging changes `fontSize`, and the frame only follows it.
function sizeForLabel(node) {
  const fontSize = getFontSize(node);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  ctx.font = `${fontSize}px ${FONT_STACK}`;
  const padX = horizontalPadding(fontSize);
  const padY = verticalPadding(fontSize);
  let widest = 40;
  for (const line of getLines(node)) {
    widest = Math.max(widest, ctx.measureText(line || " ").width);
  }
  const width = Math.ceil(widest + padX * 2);
  const height = Math.ceil(getLines(node).length * fontSize * LINE_HEIGHT + padY * 2);
  return [Math.min(8192, Math.max(48, width)), Math.min(8192, Math.max(24, height))];
}

function fitLabel(node) {
  if (!node) return;
  node.__timeLabelFitting = true;
  try {
    node.setSize?.(sizeForLabel(node));
  } finally {
    node.__timeLabelFitting = false;
  }
  markDirty(node);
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

function drawLabel(node, ctx) {
  const lines = getLines(node);
  const fontSize = getFontSize(node);
  const padX = horizontalPadding(fontSize);
  const width = Number(node.size?.[0]) || 80;
  const height = Number(node.size?.[1]) || 40;
  const radius = Math.min(14, height / 2);

  ctx.save();
  if (node.is_selected) {
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, radius);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(245,245,245,.88)";
    ctx.stroke();
  }
  ctx.font = `${fontSize}px ${FONT_STACK}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = node.properties?.fontColor || DEFAULT_COLOR;
  const lineH = fontSize * LINE_HEIGHT;
  const startY = (height - lines.length * lineH) / 2 + lineH / 2;
  lines.forEach((line, index) => {
    ctx.fillText(line || " ", padX, startY + index * lineH);
  });
  // Always show a small bottom-right grip. In Nodes 2.0 the selection outline
  // is drawn by Vue, so the old selected-only handle was effectively invisible.
  const active = node.is_selected || dragState?.node === node;
  ctx.beginPath();
  ctx.moveTo(width - 16, height - 3);
  ctx.lineTo(width - 3, height - 16);
  ctx.moveTo(width - 10, height - 3);
  ctx.lineTo(width - 3, height - 10);
  ctx.moveTo(width - 4, height - 3);
  ctx.lineTo(width - 3, height - 4);
  ctx.strokeStyle = active ? "rgba(245,245,245,.95)" : "rgba(245,245,245,.45)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function editLabel(node, properties = false) {
  const overlay = document.createElement("div");
  overlay.style.cssText = "position:fixed;inset:0;z-index:100000;display:grid;place-items:center;background:rgba(0,0,0,.55);font:14px sans-serif";
  const panel = document.createElement("div");
  panel.style.cssText = "box-sizing:border-box;width:min(460px,calc(100vw - 32px));padding:18px;border:1px solid #555;border-radius:10px;background:#292929;color:#eee;box-shadow:0 12px 42px #0008";
  const heading = document.createElement("div");
  heading.textContent = properties ? "文字属性 / Text properties" : "编辑文字 / Edit text";
  heading.style.cssText = "margin-bottom:12px;font-size:17px;font-weight:600";
  panel.append(heading);

  const textArea = document.createElement("textarea");
  textArea.value = getLines(node).join("\n");
  textArea.rows = 3;
  textArea.placeholder = "输入标签文字 / Enter label text";
  textArea.style.cssText = "box-sizing:border-box;width:100%;resize:vertical;padding:9px;border:1px solid #555;border-radius:6px;background:#1d1d1d;color:#fff;font:14px sans-serif";
  panel.append(textArea);

  let sizeInput;
  let colorInput;
  if (properties) {
    const controls = document.createElement("div");
    controls.style.cssText = "display:flex;align-items:center;gap:16px;margin-top:14px";
    const sizeLabel = document.createElement("label");
    sizeLabel.textContent = "字号 / Font size";
    sizeLabel.style.cssText = "display:flex;align-items:center;gap:8px;flex:1";
    sizeInput = document.createElement("input");
    sizeInput.type = "range";
    sizeInput.min = String(MIN_FONT_SIZE);
    sizeInput.max = String(MAX_FONT_SIZE);
    sizeInput.value = String(getFontSize(node));
    const sizeValue = document.createElement("span");
    sizeValue.textContent = sizeInput.value;
    sizeValue.style.cssText = "min-width:38px;text-align:right;color:#cfc";
    sizeInput.addEventListener("input", () => { sizeValue.textContent = sizeInput.value; });
    sizeLabel.append(sizeInput, sizeValue);

    const colorLabel = document.createElement("label");
    colorLabel.textContent = "文字颜色 / Text colour";
    colorLabel.style.cssText = "display:flex;align-items:center;gap:7px";
    colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.value = /^#[0-9a-f]{6}$/i.test(node.properties?.fontColor || "") ? node.properties.fontColor : DEFAULT_COLOR;
    colorLabel.append(colorInput);

    controls.append(sizeLabel, colorLabel);
    panel.append(controls);

    const tip = document.createElement("div");
    tip.textContent = "拖拽节点右下角可调整字号 / Drag the bottom-right handle to resize text";
    tip.style.cssText = "margin-top:8px;color:#9aa;font-size:11px";
    panel.append(tip);
  }

  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;justify-content:flex-end;gap:8px;margin-top:18px";
  const close = () => overlay.remove();
  const createButton = (label, primary, callback) => {
    const button = document.createElement("button");
    button.textContent = label;
    button.style.cssText = `padding:7px 14px;border:1px solid ${primary ? "#1689e8" : "#555"};border-radius:6px;color:#fff;background:${primary ? "#1689e8" : "#3a3a3a"};cursor:pointer`;
    button.addEventListener("click", callback);
    return button;
  };
  actions.append(
    createButton("取消 / Cancel", false, close),
    createButton("保存 / Save", true, () => {
      const widget = getTextWidget(node);
      if (widget) widget.value = textArea.value || " ";
      if (properties && sizeInput) node.properties.fontSize = parseFontSize(sizeInput.value);
      if (properties && colorInput) node.properties.fontColor = colorInput.value;
      node.properties.timeLabelSized = true;
      node.properties.timeLabelExplicitFontSize = true;
      fitLabel(node);
      close();
    }),
  );
  panel.append(actions);
  overlay.append(panel);
  overlay.addEventListener("mousedown", (event) => { if (event.target === overlay) close(); });
  overlay.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  document.body.append(overlay);
  textArea.focus();
  textArea.setSelectionRange(textArea.value.length, textArea.value.length);
}

function prepare(node) {
  if (!node || (node.comfyClass !== NODE && node.type !== NODE)) return;
  const wasMissingFontSize = !hasFontSize(node);
  node.properties ||= {};
  migrateFontSize(node);
  node.properties.fontColor ||= DEFAULT_COLOR;
  node.color = "rgba(0,0,0,0)";
  node.bgcolor = "rgba(0,0,0,0)";
  const LiteGraph = globalThis.LiteGraph;
  if (LiteGraph) node.shape = LiteGraph.ROUND_SHAPE;
  node.resizable = true;
  hideTextWidget(getTextWidget(node));

  const size = node.size;
  const extreme = !Array.isArray(size) || !size[0] || !size[1] || size[1] > 1600 || size[1] < 16;
  const needsExplicitMigration = !node.properties.timeLabelExplicitFontSize;
  const needsTightFit = !node.properties.timeLabelTightFit;
  // Only fit once. After that the saved size is authoritative, so switching
  // workflow tabs can never resize the label. `needsTightFit` re-fits legacy
  // oversized frames a single time with the new snug padding.
  if (wasMissingFontSize || extreme || !node.properties.timeLabelSized || needsExplicitMigration || needsTightFit) {
    fitLabel(node);
  }
  node.__timeLabelSized = true;
  node.properties.timeLabelSized = true;
  node.properties.timeLabelExplicitFontSize = true;
  node.properties.timeLabelTightFit = true;
  markDirty(node);
}

function patchDrawNode() {
  if (drawPatched) return;
  const Canvas = globalThis.LGraphCanvas;
  if (!Canvas?.prototype?.drawNode) return;
  const original = Canvas.prototype.drawNode;
  Canvas.prototype.drawNode = function (node, ctx) {
    if (node?.comfyClass === NODE || node?.type === NODE) {
      // Nodes 2.0: keep the original call so slot/layout metrics stay in sync.
      // Classic canvas: skip it because it would paint the default node body.
      if (globalThis.LiteGraph?.vueNodesMode) original.apply(this, arguments);
      drawLabel(node, ctx);
      return true;
    }
    return original.apply(this, arguments);
  };
  drawPatched = true;
}

function canvasPoint(event) {
  const canvas = app.canvas;
  const element = canvas?.canvas;
  if (!element || typeof element.getBoundingClientRect !== "function") return null;
  const rect = element.getBoundingClientRect();
  if (
    event.clientX < rect.left || event.clientX > rect.right ||
    event.clientY < rect.top || event.clientY > rect.bottom
  ) return null;
  if (typeof canvas.convertEventToCanvasOffset !== "function") return null;
  const point = canvas.convertEventToCanvasOffset(event);
  if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return null;
  return point;
}

function findHandleNode(point) {
  const nodes = app.graph?._nodes ?? [];
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    if (!node || (node.comfyClass !== NODE && node.type !== NODE)) continue;
    if (node.flags?.removed || node.resizable === false) continue;
    const width = Number(node.size?.[0]) || 0;
    const height = Number(node.size?.[1]) || 0;
    if (width < 40 || height < 32) continue;
    const localX = point[0] - (node.pos?.[0] || 0);
    const localY = point[1] - (node.pos?.[1] || 0);
    if (
      localX >= width - 30 && localX <= width + 6 &&
      localY >= height - 30 && localY <= height + 6
    ) return node;
  }
  return null;
}

function installPointerHandlers() {
  if (pointerHandlersInstalled || typeof window === "undefined") return;

  // Use the same global-pointer approach already validated by Image Compare.
  // LiteGraph's own resize hook is not reliable in Nodes 2.0, where the Vue
  // layer can own pointer events. We intercept the bottom-right grip directly.
  window.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || dragState) return;
    const point = canvasPoint(event);
    if (!point) return;
    const node = findHandleNode(point);
    if (!node) return;

    dragState = {
      node,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startFontSize: getFontSize(node),
      zoom: Math.max(0.1, Number(app.canvas?.zoom) || 1),
    };
    app.canvas?.selectNode?.(node);
    app.canvas?.setDirty?.(true, true);
    event.preventDefault();
    event.stopPropagation();
  }, true);

  window.addEventListener("pointermove", (event) => {
    if (!dragState) return;
    const { node, startClientX, startClientY, startFontSize, zoom } = dragState;
    if (!node?.graph || node.flags?.removed) {
      dragState = null;
      return;
    }
    const dx = (event.clientX - startClientX) / zoom;
    const dy = (event.clientY - startClientY) / zoom;
    const next = parseFontSize(Math.round(startFontSize + (dx + dy) * 0.3));
    if (next !== getFontSize(node)) {
      node.properties ||= {};
      node.properties.fontSize = next;
      node.properties.timeLabelSized = true;
      node.properties.timeLabelExplicitFontSize = true;
      fitLabel(node);
    }
    event.preventDefault();
    event.stopPropagation();
  }, true);

  const finish = () => {
    if (!dragState) return;
    const node = dragState.node;
    dragState = null;
    markDirty(node);
  };
  window.addEventListener("pointerup", finish, true);
  window.addEventListener("pointercancel", finish, true);
  window.addEventListener("blur", finish, true);
  pointerHandlersInstalled = true;
}

app.registerExtension({
  name: "TimeImage.TextLabel",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE) return;
    patchDrawNode();
    installPointerHandlers();
    const LiteGraph = globalThis.LiteGraph;
    if (LiteGraph) nodeType.title_mode = LiteGraph.NO_TITLE;
    nodeType.collapsable = false;
    nodeType["@fontSize"] = { type: "number", min: MIN_FONT_SIZE, max: MAX_FONT_SIZE };
    nodeType["@fontColor"] = { type: "string" };

    const originalNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      originalNodeCreated?.apply(this, arguments);
      prepare(this);
      const originalDblClick = this.onDblClick;
      this.onDblClick = function () {
        editLabel(this, false);
        return originalDblClick?.apply(this, arguments);
      };
    };

    const originalConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      this.__timeLabelConfigured = true;
      const result = originalConfigure?.apply(this, arguments);
      prepare(this);
      return result;
    };

    const originalPropertyChanged = nodeType.prototype.onPropertyChanged;
    nodeType.prototype.onPropertyChanged = function (name, value) {
      const result = originalPropertyChanged?.apply(this, arguments);
      if (name === "fontSize") {
        this.properties ||= {};
        this.properties.fontSize = parseFontSize(value);
        this.properties.timeLabelSized = true;
        this.properties.timeLabelExplicitFontSize = true;
        fitLabel(this);
      } else if (name === "fontColor") {
        markDirty(this);
      }
      return result;
    };

    const menuLabel = "文字属性… / Text properties…";
    const originalMenuOptions = nodeType.prototype.getExtraMenuOptions;
    nodeType.prototype.getExtraMenuOptions = function (_canvas, options) {
      originalMenuOptions?.apply(this, arguments);
      options.push({ content: menuLabel, callback: () => editLabel(this, true) });
    };
  },
  nodeCreated(node) {
    prepare(node);
  },
  loadedGraphNode(node) {
    if (node) node.__timeLabelConfigured = true;
    prepare(node);
  },
  afterConfigureGraph() {
    for (const node of app.graph?._nodes ?? []) {
      if (node) node.__timeLabelConfigured = true;
      prepare(node);
    }
  },
  getNodeMenuItems(node) {
    if (node?.comfyClass !== NODE && node?.type !== NODE) return [];
    return [{
      content: "文字属性… / Text properties…",
      callback: () => editLabel(node, true),
    }];
  },
});
