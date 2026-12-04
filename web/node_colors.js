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
  "PlaySound",
  "TimeTextLabel",
  "TimeImageExists",
]);

// Title bar and body colours sampled from the pack's green theme.
const TITLE_COLOR = "#223322";
const BODY_COLOR = "#335533";

function applyTheme(node) {
  if (!node || !NODE_CLASSES.has(node.comfyClass)) return;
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
