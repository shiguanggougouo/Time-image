/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimeRandomSeed";
const MAX_SEED = 1125899906842624;

function findSeedWidget(node) {
  return node.widgets?.find((widget) => widget.name === "seed");
}

app.registerExtension({
  name: "TimeImage.RandomSeed",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE) return;
    const originalNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      originalNodeCreated?.apply(this, arguments);
      // A native button widget; rendered by LiteGraph and by Nodes 2.0 alike.
      const button = this.addWidget("button", "manual_seed", "", () => {
        const seed = findSeedWidget(this);
        if (!seed) return;
        const value = Math.floor(Math.random() * MAX_SEED);
        seed.value = value;
        seed.callback?.(value);
        app.graph?.setDirtyCanvas?.(true, true);
      });
      button.label = "🎲 Manual Random Seed";
      if (button.options) {
        button.options.serialize = false;
      }
    };
  },
});
