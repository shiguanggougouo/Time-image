/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 */

import { app } from "../../../scripts/app.js";

// All Time-image nodes share one palette so the pack reads as a single set.
const NODE_CLASSES = new Set([
  "PromptImageResolution",
  "ImageMaskResolutionFixer",
  "PanoramaViewer",
  "CacheCleaner",
  "EditComposite",
  "EditCompositeV2",
  "EditCompositeV3",
  "EditCompositeV4",
  "PlaySound",
  "TimeTextLabel",
  "TimePinNote",
  "TimeDrawMaskOnImage",
  "TimeMaskProcessor",
  "TimeImageExists",
  "TimeCharStudioImageBatch",
  "TimeImageScale",
  "TimeImageGate",
  "TimeRandomSeed",
  "TimeDisplayAny",
  "TimeImageCompare",
  "TimeMultiImageCompare",
  "TimeVideoCompare",
  "TimeMultiImageLayout",
]);

// Title bar and body colours sampled from the pack's green theme.
const TITLE_COLOR = "#223322";
const BODY_COLOR = "#335533";

function isTimeNode(node) {
  const cls = node?.comfyClass || "";
  // These two are display/annotation nodes that look better in ComfyUI's
  // native dark theme (like rgthree's Display Any). TimeImageCompare uses the
  // pack's green node theme; only its image area stays dark for readability.
  if (cls === "TimeTextLabel" || cls === "TimePinNote" || cls === "TimeDisplayAny") return false;
  // Explicit list plus any future "Time..." node, so newly added nodes are
  // green by default and none are missed.
  return NODE_CLASSES.has(cls) || cls.startsWith("Time");
}

function applyTheme(node) {
  if (!isTimeNode(node)) return;
  node.color = TITLE_COLOR;
  node.bgcolor = BODY_COLOR;
}

app.registerExtension({
  name: "TimeImage.NodeColors",
  nodeCreated(node) {
    applyTheme(node);
  },
  // Workflows restored from disk should look the same as freshly added nodes.
  loadedGraphNode(node) {
    applyTheme(node);
  },
  afterConfigureGraph() {
    for (const node of app.graph?._nodes ?? []) applyTheme(node);
  },
});
