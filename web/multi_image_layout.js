/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 *
 * Time・多图排版
 * ---------------------------------------------------------------------------
 * Reveal image sockets one by one. The node starts with a single empty image
 * input; connecting it reveals the next one. Each visible image gets its own
 * caption widget, hidden caption widgets keep their saved values.
 * Also attaches bilingual hover tooltips to fps / save_result widgets (classic
 * canvas does not automatically receive INPUT_TYPES.tooltip on widgets).
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimeMultiImageLayout";
const MAX_IMAGES = 12;
const IMAGE_INPUTS = Array.from({ length: MAX_IMAGES }, (_, index) => `image_${index + 1}`);
const CAPTION_WIDGETS = Array.from({ length: MAX_IMAGES }, (_, index) => `caption_${index + 1}`);

const TOOLTIPS = {
  fps: "视频帧速率（fps）：按源视频帧率填写（如 24/25/30/60），决定预览与导出 MP4 的播放速度；仅对多帧视频生效\nVideo frame rate (fps): match the source video rate (e.g. 24/25/30/60); controls preview and exported MP4 playback speed; only affects multi-frame videos",
  save_result: "开启后把右侧排版结果保存到本地 output 目录：静图 PNG，视频 MP4（H.264，帧速率由 fps 决定）\nSave the composed result to the local output folder: PNG for stills, MP4 (H.264, fps from the Frame rate widget) for videos",
};

function visibleCount(node) {
  const connected = new Set(
    (node?.inputs || [])
      .filter((input) => input && input.link != null)
      .map((input) => input.name),
  );
  let lastConnected = -1;
  IMAGE_INPUTS.forEach((name, index) => {
    if (connected.has(name)) lastConnected = Math.max(lastConnected, index);
  });
  return Math.max(1, Math.min(MAX_IMAGES, lastConnected + 2));
}

function findWidget(node, name) {
  return node?.widgets?.find((widget) => widget?.name === name) || null;
}

function attachTooltips(node) {
  for (const widget of node?.widgets || []) {
    if (TOOLTIPS[widget.name]) widget.tooltip = TOOLTIPS[widget.name];
  }
}

function syncInputs(node) {
  if (!node || (node.comfyClass !== NODE && node.type !== NODE)) return;

  attachTooltips(node);

  const count = visibleCount(node);
  const existing = new Map(
    (node.inputs || []).filter(Boolean).map((input) => [input.name, input]),
  );
  const extras = (node.inputs || []).filter(
    (input) => input && !IMAGE_INPUTS.includes(input.name),
  );
  const imageInputs = IMAGE_INPUTS.slice(0, count).map((name) => (
    existing.get(name) || { name, type: "IMAGE", link: null }
  ));
  node.inputs = [...extras, ...imageInputs];

  CAPTION_WIDGETS.forEach((name, index) => {
    const widget = findWidget(node, name);
    if (widget) widget.hidden = index >= count;
  });

  node.setDirtyCanvas?.(true, true);
  app.graph?.setDirtyCanvas?.(true, true);
}

app.registerExtension({
  name: "TimeImage.MultiImageLayout",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== NODE) return;

    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const result = onNodeCreated?.apply(this, arguments);
      syncInputs(this);
      setTimeout(() => syncInputs(this), 0);
      return result;
    };

    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const result = onConfigure?.apply(this, arguments);
      syncInputs(this);
      return result;
    };

    const onConnectionsChange = nodeType.prototype.onConnectionsChange;
    nodeType.prototype.onConnectionsChange = function () {
      const result = onConnectionsChange?.apply(this, arguments);
      syncInputs(this);
      return result;
    };
  },
  nodeCreated(node) {
    if (node?.comfyClass === NODE) syncInputs(node);
  },
  loadedGraphNode(node) {
    if (node?.comfyClass === NODE) syncInputs(node);
  },
  afterConfigureGraph() {
    for (const node of app.graph?._nodes ?? []) {
      if (node?.comfyClass === NODE || node?.type === NODE) syncInputs(node);
    }
  },
});
