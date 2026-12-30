/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 *
 * Time・简易对比
 * ---------------------------------------------------------------------------
 * Classic canvas: draw the comparison inside LGraphCanvas.drawNode (the only
 * reliable way to get more than the hard-coded 18px widget height).
 *
 * Nodes 2.0: the Vue node body is a DOM layer painted above the canvas, so a
 * canvas-only drawing gets covered. Here we mount a DOM widget containing a
 * <canvas> inside the node body; the comparison is drawn there instead.
 *
 * Both paths share the same image source resolution and drawing code.
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimeImageCompare";
const PAD = 10;
const HANDLE_R = 9;
const MIN_W = 480;
const MIN_H = 360;
const DEFAULT_W = 640;
const DEFAULT_H = 460;
const TITLE_H = 30;
const SLOT_H = 20;

// Same palette as web/node_colors.js. The compare content itself stays dark so
// images remain readable, but the node title/body are green by default.
const GREEN_TITLE = "#223322";
const GREEN_BODY = "#335533";

function isVue() {
  return !!globalThis.LiteGraph?.vueNodesMode;
}

// ComfyUI's search/add-menu preview is a fixed Vue component and ignores the
// node's own size/colour. Style ONLY our preview so it looks like the real
// green image node instead of a tiny grey stub.
let previewStyled = false;
function styleSearchPreview() {
  if (previewStyled || typeof document === "undefined") return;
  const style = document.createElement("style");
  style.dataset.timeImageComparePreview = "1";
  style.textContent = `
    ._sb_node_preview:has(.node_header[title*="简易对比"]),
    ._sb_node_preview:has(.node_header[title*="Simple Compare"]) {
      min-width: 560px !important;
      width: 560px !important;
    }
    ._sb_node_preview:has(.node_header[title*="简易对比"]) .node_header,
    ._sb_node_preview:has(.node_header[title*="Simple Compare"]) .node_header {
      background-color: #223322 !important;
      color: #e8f0e8 !important;
    }
    ._sb_node_preview:has(.node_header[title*="简易对比"]) ._sb_table,
    ._sb_node_preview:has(.node_header[title*="Simple Compare"]) ._sb_table {
      background-color: #335533 !important;
    }
  `;
  document.head.appendChild(style);
  previewStyled = true;
}

function isTransparentColor(value) {
  if (!value) return true;
  if (value === "transparent") return true;
  return /rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0\s*\)/i.test(value);
}

function applyGreenTheme(node) {
  if (!node || (node.comfyClass !== NODE && node.type !== NODE)) return;
  if (isTransparentColor(node.color)) node.color = GREEN_TITLE;
  if (isTransparentColor(node.bgcolor)) node.bgcolor = GREEN_BODY;
}

/* ---------- upstream image resolution ---------------------------------- */

const outputImageCache = new Map();
function imageFromUrl(url) {
  if (!url) return null;
  let img = outputImageCache.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    outputImageCache.set(url, img);
  }
  return img;
}

function viewUrlFromOutputItem(item) {
  if (!item?.filename) return item?.url || null;
  const params = new URLSearchParams({
    filename: String(item.filename),
    type: String(item.type || "input"),
  });
  if (item.subfolder) params.set("subfolder", String(item.subfolder));
  const path = `/view?${params.toString()}`;
  try {
    return typeof app.apiURL === "function" ? app.apiURL(path) : path;
  } catch (_) {
    return path;
  }
}

function imageFromNodeOutputs(source) {
  const candidates = [source, source?.__tiCompareOuterNode].filter(Boolean);
  const ids = [];
  for (const candidate of candidates) {
    if (candidate?.id == null) continue;
    ids.push(String(candidate.id));
    if (candidate.graph?.id != null) ids.push(`${candidate.graph.id}:${candidate.id}`);
  }
  for (const id of ids) {
    const outputs = app.nodeOutputs?.[id];
    const item = outputs?.images?.find((entry) => entry && entry.filename) || outputs?.images?.[0];
    const url = viewUrlFromOutputItem(item);
    if (url) return imageFromUrl(url);
  }
  return null;
}

function upstreamNode(node, slot) {
  if (!node) return null;
  let source = null;
  try {
    if (typeof node.getInputNode === "function") source = node.getInputNode(slot) || null;
  } catch (_) {}
  if (!source) {
    try {
      const link = node.getInputLink?.(slot) ?? node.inputs?.[slot]?.link;
      const id = typeof link === "object" ? link?.origin_id : link;
      const graph = node.graph ?? app.graph;
      if (id != null && graph?.getNodeById) source = graph.getNodeById(id) ?? null;
    } catch (_) {}
  }
  if (!source) return null;

  // A Subgraph node hides its real producer behind an output slot. Resolve it
  // so the same .imgs preview path used by LoadImage works here too.
  if (typeof source.resolveSubgraphOutputLink === "function") {
    try {
      const resolved = source.resolveSubgraphOutputLink(slot);
      if (resolved?.outputNode) {
        resolved.outputNode.__tiCompareOuterNode = source;
        return resolved.outputNode;
      }
    } catch (_) {}
  }
  return source;
}

function pickImage(imgs, imageIndex) {
  if (!Array.isArray(imgs) || imgs.length === 0) return null;
  const idx = Number.isInteger(imageIndex) ? imageIndex : 0;
  return imgs[Math.max(0, Math.min(idx, imgs.length - 1))] || null;
}

function collectInputImage(node, slot) {
  const source = upstreamNode(node, slot);
  if (!source) return null;
  const img = pickImage(source.imgs, source.imageIndex);
  if (img) return img;
  if (source.preview && typeof source.preview === "object") return source.preview;
  // Subgraph / executed nodes keep their image in nodeOutputs rather than imgs.
  return imageFromNodeOutputs(source);
}

/* ---------- drawing helpers --------------------------------------------- */

function isDrawable(img) {
  if (!img) return false;
  if (typeof HTMLImageElement !== "undefined" && img instanceof HTMLImageElement)
    return img.complete && img.naturalWidth > 0;
  if (typeof ImageBitmap !== "undefined" && img instanceof ImageBitmap) return img.width > 0;
  return img?.width > 0 || img?.naturalWidth > 0;
}

function drawFit(ctx, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width || 0;
  const ih = img.naturalHeight || img.height || 0;
  if (!iw || !ih) return;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  try {
    ctx.drawImage(img, dx, dy, dw, dh);
  } catch (_) {}
}

function drawTag(ctx, text, x, y, color) {
  ctx.save();
  ctx.font = "11px Arial, sans-serif";
  const tw = ctx.measureText(text).width;
  const padX = 6;
  const bw = tw + padX * 2;
  const bh = 18;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(x, y, bw, bh);
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + padX, y + bh / 2 + 0.5);
  ctx.restore();
}

/* ---------- shared comparison painter ----------------------------------- */

function drawContent(node, ctx, bx, by, bw, bh) {
  if (bw <= 10 || bh <= 10) return;

  ctx.save();

  const a = collectInputImage(node, 0);
  const b = collectInputImage(node, 1);
  const aOk = isDrawable(a);
  const bOk = isDrawable(b);

  if (!aOk && !bOk) {
    ctx.fillStyle = "#141a14";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "#3a5a3a";
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.setLineDash([]);
    ctx.fillStyle = "#9fb59f";
    ctx.font = "12px Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("连接 image_a / image_b 即可对比 · 无需运行", bx + bw / 2, by + bh / 2);
    ctx.restore();
    return;
  }

  // Dark backing so letterboxed areas look clean.
  ctx.fillStyle = "#101310";
  ctx.fillRect(bx, by, bw, bh);
  const mode = node.properties?.timeCompareMode || "slider";

  if (mode === "side" && aOk && bOk) {
    const half = bw / 2;
    if (aOk) drawFit(ctx, a, bx, by, half, bh);
    if (bOk) drawFit(ctx, b, bx + half, by, half, bh);
    ctx.strokeStyle = "#08b88a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx + half, by);
    ctx.lineTo(bx + half, by + bh);
    ctx.stroke();
    drawTag(ctx, "A", bx + 6, by + 6, "#29d6a5");
    drawTag(ctx, "B", bx + half + 6, by + 6, "#f0b429");
  } else {
    const split = Math.max(0, Math.min(1, node.properties?.timeCompareSplit ?? 0.5));
    const splitX = bx + bw * split;
    if (aOk) drawFit(ctx, a, bx, by, bw, bh);
    if (bOk) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(splitX, by, Math.max(0, bx + bw - splitX), bh);
      ctx.clip();
      drawFit(ctx, b, bx, by, bw, bh);
      ctx.restore();
    }
    if (aOk && bOk) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, by);
      ctx.lineTo(splitX, by + bh);
      ctx.stroke();
      ctx.beginPath();
      ctx.fillStyle = "#ffffff";
      ctx.arc(splitX, by + bh / 2, HANDLE_R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#08b88a";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(splitX, by + bh / 2, HANDLE_R, 0, Math.PI * 2);
      ctx.stroke();
      drawTag(ctx, "A ← 拖动 → B", bx + 6, by + 6, "#29d6a5");
    } else {
      drawTag(ctx, aOk ? "A" : "B", bx + 6, by + 6, aOk ? "#29d6a5" : "#f0b429");
    }
  }
  ctx.restore();
}

/* ---------- classic canvas path ------------------------------------------ */

let drawPatched = false;
function patchDrawNode() {
  if (drawPatched) return;
  const CanvasCtor = globalThis.LGraphCanvas;
  if (!CanvasCtor) return;
  const original = CanvasCtor.prototype.drawNode;
  CanvasCtor.prototype.drawNode = function (node, ctx) {
    if (node?.comfyClass === NODE || node?.type === NODE) {
      original.apply(this, arguments);
      if (!isVue()) {
        const w = Number(node.size?.[0]) || MIN_W;
        const h = Number(node.size?.[1]) || MIN_H + TITLE_H;
        const top = TITLE_H + SLOT_H * 2 + 6;
        drawContent(node, ctx, PAD, top, Math.max(10, w - PAD * 2), Math.max(10, h - top - PAD));
      }
      return true;
    }
    return original.apply(this, arguments);
  };
  drawPatched = true;
}

/* ---------- Nodes 2.0 DOM path ------------------------------------------ */

/* ---------- Nodes 2.0: disabled on purpose ------------------------------- */
// Vue's node body either hides the canvas draw, grows endlessly, or steals
// pointer events. Rather than ship the broken UI shown in testing, Nodes 2.0
// gets a compact "use classic canvas" notice and nothing else. The full
// comparison (including hover-to-move) remains in the classic canvas.
function ensureVueNotice(node) {
  if (node.__tiCompareNotice) return node.__tiCompareNotice;
  if (typeof document === "undefined" || typeof node.addDOMWidget !== "function") return null;

  const notice = document.createElement("div");
  notice.textContent = "Nodes 2.0 暂不支持此节点 · 请切换到经典画布使用";
  notice.style.cssText = "width:100%;min-height:46px;display:flex;align-items:center;justify-content:center;padding:8px 10px;box-sizing:border-box;border:1px solid #3a5a3a;border-radius:6px;background:#1b271b;color:#c9d6c9;font-size:11px;text-align:center;pointer-events:none";

  const widget = node.addDOMWidget("__tiCompareNotice", "TIMAGE_COMPARE_NOTICE", notice, {
    hideOnZoom: false,
    getMinHeight: () => 46,
    getMaxHeight: () => 46,
    getHeight: () => 46,
    serializeValue: () => "",
  });

  node.__tiCompareNotice = { notice, widget };
  return node.__tiCompareNotice;
}

function contentKey(node) {
  const a = collectInputImage(node, 0);
  const b = collectInputImage(node, 1);
  return [
    a?.src || a?.naturalWidth || 0,
    b?.src || b?.naturalWidth || 0,
    a?.complete,
    b?.complete,
    node.properties?.timeCompareSplit,
    node.properties?.timeCompareMode,
  ].join("|");
}

function syncMode(node) {
  if (!node || (node.comfyClass !== NODE && node.type !== NODE)) return;
  const vue = isVue();
  applyGreenTheme(node);

  if (vue) {
    const state = ensureVueNotice(node);
    if (state) {
      state.widget.hidden = false;
      state.notice.style.display = "flex";
    }
    if (node.__tiCompareVue !== true) {
      node.__tiCompareVue = true;
      if (Array.isArray(node.size)) {
        node.__tiCompareClassicSize = [...node.size];
        if (node.size[1] > 180) node.setSize?.([node.size[0], 180]);
      }
    }
  } else {
    const state = node.__tiCompareNotice;
    if (state) {
      state.widget.hidden = true;
      state.notice.style.display = "none";
    }
    if (node.__tiCompareVue !== false) {
      node.__tiCompareVue = false;
      if (node.__tiCompareClassicSize) {
        node.setSize?.([...node.__tiCompareClassicSize]);
        delete node.__tiCompareClassicSize;
      }
    }
  }
  node.setDirtyCanvas?.(true, true);
  app.graph?.setDirtyCanvas?.(true, true);
}

/* ---------- interaction (classic + Nodes 2.0) ---------------------------- */

function compareGeometry(node) {
  const w = Number(node.size?.[0]) || MIN_W;
  const h = Number(node.size?.[1]) || MIN_H + TITLE_H;
  const top = TITLE_H + SLOT_H * 2 + 6;
  const bw = Math.max(10, w - PAD * 2);
  const bh = Math.max(10, h - top - PAD);
  const split = Math.max(0, Math.min(1, node.properties?.timeCompareSplit ?? 0.5));
  return { bx: PAD, by: top, bw, bh, split, splitX: PAD + bw * split };
}

function hasTwoImages(node) {
  return isDrawable(collectInputImage(node, 0)) && isDrawable(collectInputImage(node, 1));
}

function setSplit(node, split) {
  node.properties ||= {};
  node.properties.timeCompareSplit = Math.max(0, Math.min(1, split));
  if (!isVue()) node.setDirtyCanvas?.(true, false);
}

function hitsDivider(node, pos) {
  if (isVue()) return false;
  if ((node.properties?.timeCompareMode || "slider") !== "slider") return false;
  if (!hasTwoImages(node)) return false;
  const { by, bh, splitX } = compareGeometry(node);
  const px = Number(pos?.[0]);
  const py = Number(pos?.[1]);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  const handleY = by + bh / 2;
  return (Math.abs(px - splitX) <= 24 && Math.abs(py - handleY) <= 34)
      || (Math.abs(px - splitX) <= 14 && py >= by && py <= by + bh);
}

let dragState = null;
if (typeof window !== "undefined") {
  window.addEventListener("pointermove", (event) => {
    if (dragState) {
      const { node, startClientX } = dragState;
      if (!node?.graph || node.flags?.removed) {
        dragState = null;
        return;
      }
      const startLocalX = dragState.startLocalX;
      const zoom = dragState.zoom || 1;
      const localX = startLocalX + (event.clientX - startClientX) / zoom;
      const { bx, bw } = compareGeometry(node);
      setSplit(node, (localX - bx) / bw);
      return;
    }

    // Hover-to-move. Use the canvas' own coordinate conversion instead of
    // node.onMouseMove, which this frontend does not reliably dispatch.
    if (isVue() || event?.buttons) return;
    const canvas = app.canvas;
    const canvasEl = canvas?.canvas;
    if (!canvasEl || typeof canvasEl.getBoundingClientRect !== "function") return;
    const rect = canvasEl.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right
      || event.clientY < rect.top || event.clientY > rect.bottom) return;
    if (typeof canvas.convertEventToCanvasOffset !== "function") return;
    const point = canvas.convertEventToCanvasOffset(event);
    if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) return;

    for (const node of liveNodes) {
      if (!node?.graph || node.flags?.removed) continue;
      if ((node.properties?.timeCompareMode || "slider") !== "slider") continue;
      if (!hasTwoImages(node)) continue;
      const w = Number(node.size?.[0]) || DEFAULT_W;
      const h = Number(node.size?.[1]) || DEFAULT_H;
      const localX = point[0] - (node.pos?.[0] || 0);
      const localY = point[1] - (node.pos?.[1] || 0);
      // Anywhere over the node controls the slider, and clamp to the image
      // edges so the line can actually reach 0% / 100%.
      if (localX >= 0 && localX <= w && localY >= 0 && localY <= h) {
        const bx = PAD;
        const bw = Math.max(10, w - PAD * 2);
        setSplit(node, (Math.max(bx, Math.min(bx + bw, localX)) - bx) / bw);
      }
    }
  }, true);
  const endDrag = () => { dragState = null; };
  window.addEventListener("pointerup", endDrag, true);
  window.addEventListener("pointercancel", endDrag, true);
}

function menuItems(node) {
  return [
    {
      content: node.properties?.timeCompareMode === "side"
        ? "切换为滑块对比 / Slider"
        : "切换为并排对比 / Side by side",
      callback: () => {
        node.properties ||= {};
        node.properties.timeCompareMode = node.properties.timeCompareMode === "side" ? "slider" : "side";
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
      },
    },
    {
      content: "重置分割线 / Reset slider",
      callback: () => {
        setSplit(node, 0.5);
      },
    },
  ];
}

/* ---------- live refresh loop ------------------------------------------- */

const liveNodes = new Set();
let pollTimer = null;

function trackNode(node) {
  if (!node || node.comfyClass !== NODE) return;
  liveNodes.add(node);

  if (!pollTimer) {
    pollTimer = setInterval(() => {
      if (!liveNodes.size) {
        clearInterval(pollTimer);
        pollTimer = null;
        return;
      }
      const vue = isVue();
      for (const n of liveNodes) {
        if (!n.graph || n.flags?.removed) {
          liveNodes.delete(n);
          continue;
        }
        if (n.__tiCompareVue !== vue) syncMode(n);

        if (!vue) {
          const key = contentKey(n);
          if (key !== n.__tiCompareKey) {
            n.__tiCompareKey = key;
            n.setDirtyCanvas?.(true, true);
            app.graph?.setDirtyCanvas?.(true, true);
          }
        }
      }
    }, 300);
  }
}

/* ---------- extension ---------------------------------------------------- */

app.registerExtension({
  name: "TimeImage.ImageCompare",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== NODE) return;
    patchDrawNode();
    styleSearchPreview();
    // Make the palette/search preview and freshly added nodes green by
    // default, the same way the built-in Save Image output node looks.
    nodeType.color = GREEN_TITLE;
    nodeType.bgcolor = GREEN_BODY;
    nodeType.prototype.color = GREEN_TITLE;
    nodeType.prototype.bgcolor = GREEN_BODY;

    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const r = onNodeCreated?.apply(this, arguments);
      this.properties ||= {};
      if (typeof this.properties.timeCompareSplit !== "number") this.properties.timeCompareSplit = 0.5;
      if (!this.properties.timeCompareMode) this.properties.timeCompareMode = "slider";
      // New nodes should look like an image node immediately. Restored
      // workflows overwrite this in onConfigure with their saved size.
      if (Array.isArray(this.size)) {
        this.setSize?.([DEFAULT_W, DEFAULT_H]);
      }
      syncMode(this);
      trackNode(this);
      return r;
    };

    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const r = onConfigure?.apply(this, arguments);
      this.properties ||= {};
      if (typeof this.properties.timeCompareSplit !== "number") this.properties.timeCompareSplit = 0.5;
      if (!this.properties.timeCompareMode) this.properties.timeCompareMode = "slider";
      syncMode(this);
      trackNode(this);
      return r;
    };

    const onMouseDown = nodeType.prototype.onMouseDown;
    nodeType.prototype.onMouseDown = function (event, pos, canvas) {
      if (hitsDivider(this, pos)) {
        dragState = {
          node: this,
          dom: false,
          startClientX: event?.clientX ?? 0,
          startLocalX: Number(pos?.[0]) || 0,
          zoom: canvas?.zoom || 1,
        };
        return true;
      }
      return onMouseDown?.apply(this, arguments);
    };

    const getExtraMenuOptions = nodeType.prototype.getExtraMenuOptions;
    nodeType.prototype.getExtraMenuOptions = function (_, options) {
      const r = getExtraMenuOptions?.apply(this, arguments);
      if (options) options.unshift(...menuItems(this));
      return r;
    };

    const getNodeMenuItems = nodeType.prototype.getNodeMenuItems;
    nodeType.prototype.getNodeMenuItems = function () {
      const items = getNodeMenuItems?.apply(this, arguments) || [];
      return [...menuItems(this), ...items];
    };
  },
  nodeCreated(node) {
    patchDrawNode();
    if (node?.comfyClass === NODE) {
      syncMode(node);
      trackNode(node);
    }
  },
  loadedGraphNode(node) {
    patchDrawNode();
    if (node?.comfyClass === NODE) {
      syncMode(node);
      trackNode(node);
    }
  },
  afterConfigureGraph() {
    for (const node of app.graph?._nodes ?? []) {
      if (node?.comfyClass === NODE || node?.type === NODE) syncMode(node);
    }
  },
});
