/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 */

import { app } from "../../../scripts/app.js";
import { ComfyWidgets } from "../../../scripts/widgets.js";

const NODE = "TimeDisplayAny";

/*
 * Style note: use ComfyUI's NATIVE multiline STRING widget, exactly like
 * rgthree's "Display Any". That gives a standard dark, rounded text area that
 * blends with the rest of the UI and works in both the classic canvas and
 * Nodes 2.0. The previous custom canvas widget rendered a tiny dark strip on
 * a green body followed by a large empty green block (ugly), and its
 * computeSize returned node.size - 28 which fed a runaway growth loop.
 */
app.registerExtension({
  name: "TimeImage.DisplayAny",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData.name !== NODE) return;

    const originalNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      originalNodeCreated?.apply(this, arguments);

      const built = ComfyWidgets["STRING"](
        this,
        "output",
        ["STRING", { multiline: true }],
        app
      );
      const widget = built?.widget;
      if (!widget) return;

      // Read-only display; never serialized into the workflow.
      if (widget.inputEl) widget.inputEl.readOnly = true;
      widget.serializeValue = async () => "";
      // Placeholder shown before the first run, matching rgthree's look.
      if (!widget.value) widget.value = "output";

      // Give it a comfortable, rgthree-like footprint. The native multiline
      // widget then manages its own height, so no manual computeSize is used.
      if (Array.isArray(this.size) && this.size[1] < 180) {
        this.setSize?.([Math.max(260, this.size[0] || 260), 260]);
      }

      this.__timeDisplayWidget = widget;
    };

    const originalExecuted = nodeType.prototype.onExecuted;
    nodeType.prototype.onExecuted = function (message) {
      const result = originalExecuted?.apply(this, arguments);
      const value = message?.display_text?.[0] ?? message?.text?.[0];
      if (value !== undefined && this.__timeDisplayWidget) {
        this.__timeDisplayWidget.value = String(value);
      }
      return result;
    };
  },
});
