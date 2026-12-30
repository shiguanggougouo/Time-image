/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 *
 * Time・遮罩处理
 * ---------------------------------------------------------------------------
 * Classic canvas does not receive INPUT_TYPES.tooltip on widget objects, so we
 * attach bilingual explanations to each numeric widget here. ComfyUI's own
 * hover tooltip then works on both classic canvas and Nodes 2.0. No DOM widget
 * is added, so node selection stays intact in both canvases.
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimeMaskProcessor";

// zh line / en line — ComfyUI's native widget tooltip displays both.
const TOOLTIPS = {
  expand: "扩张遮罩（像素），正值扩大白区，0 = 不启用\nDilate the mask in pixels; 0 = off",
  shrink: "收缩遮罩（像素），正值缩小白区，0 = 不启用；在扩张之后执行\nErode the mask in pixels; 0 = off; applied after expand",
  feather: "高斯羽化半径（像素），越大边缘越柔和，0 = 不启用；在所有清理之后执行\nGaussian feather radius in pixels; 0 = off; applied after cleanup",
  orphan_area: "清理孤儿点：清除面积小于该值的孤立亮斑（平方像素），0 = 不启用\nRemove isolated white blobs smaller than this area (px²); 0 = off",
  hole_area: "填充小孔：填平面积小于该值的封闭暗洞（平方像素），0 = 不启用\nFill enclosed dark holes smaller than this area (px²); 0 = off",
  threshold: "二值化阈值（0~1），高于阈值的置白、其余置黑；0 = 保留原遮罩灰度\nBinarize threshold (0-1); 0 = keep original soft mask",
  invert: "反转遮罩：0 = 不反转，1 = 反转黑白；最后执行\nInvert the final mask: 0 = no, 1 = yes; applied last",
};

function isMaskNode(node) {
  return !!node && (node.comfyClass === NODE || node.type === NODE);
}

function attachTooltips(node) {
  for (const w of node.widgets || []) {
    if (TOOLTIPS[w.name]) w.tooltip = TOOLTIPS[w.name];
  }
}

app.registerExtension({
  name: "TimeImage.MaskProcessor",
  nodeCreated(node) {
    if (!isMaskNode(node)) return;
    attachTooltips(node);
    node.properties = node.properties || {};
    if (!node.properties.__timeMaskSized) {
      node.setSize?.([300, 440]);
      node.properties.__timeMaskSized = true;
    }
  },
  loadedGraphNode(node) {
    if (isMaskNode(node)) attachTooltips(node);
  },
  afterConfigureGraph() {
    for (const node of app.graph?._nodes ?? []) {
      if (isMaskNode(node)) attachTooltips(node);
    }
  },
});
