/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 *
 * Time・视频对比
 * ---------------------------------------------------------------------------
 * Result-only interactive A/B comparison driven by the upstream
 * Time・图像排版 node (its IMAGE sockets accept stills or video frame batches).
 * Rendered inside the node as an official addDOMWidget so it works in both the
 * classic canvas and Nodes 2.0.
 *
 * Modes: horizontal (side by side), vertical (top / bottom), centre-line
 * (draggable split overlaid videos), plus swap A/B and synced playback.
 * Sources come from the layout node's executed per-input clips; before the
 * first run, upstream VHS_LoadVideo / LoadVideo widgets are used as a preview.
 */

import { app } from "../../../scripts/app.js";

const NODE = "TimeVideoCompare";
const DEFAULT_W = 720;
const DEFAULT_H = 560;
const MIN_W = 440;
const MIN_H = 340;
const MODES = ["horizontal", "vertical", "center"];
const VIDEO_LOADERS = new Set([
  "VHS_LoadVideo", "VHS_LoadVideoPath", "VHS_LoadVideoFFmpeg",
  "VHS_LoadVideoFFmpegPath", "LoadVideo",
]);

const T = {
  zh: {
    horizontal: "横向",
    vertical: "竖向",
    center: "中线",
    swap: "交换 A/B",
    loop: "循环",
    mute: "静音",
    sound: "声音",
    soundTip: "开启后播放左侧/上侧画面的原视频音轨；交换 A/B 时声音会一起切换",
    play: "播放",
    pause: "暂停",
    emptyA: "连接 Time・图像排版 的输出即可对比",
    a: "A",
    b: "B",
    tip: "拖动中线可调整分割位置 · 播放同步 · 由图像排版驱动",
    resizeTip: "拖动底部或右下角可调整节点高度 / 尺寸",
  },
  en: {
    horizontal: "Horizontal",
    vertical: "Vertical",
    center: "Center line",
    swap: "Swap A/B",
    loop: "Loop",
    mute: "Mute",
    sound: "Sound",
    soundTip: "When unmuted, plays the audio of the video shown on the left/top; swapping A/B switches the audio too",
    play: "Play",
    pause: "Pause",
    emptyA: "Connect Time・Image Layout to compare",
    a: "A",
    b: "B",
    tip: "Drag the divider · synced playback · driven by Image Layout",
    resizeTip: "Drag the bottom edge or bottom-right corner to resize height / size",
  },
};

function locale() {
  const lang = String(
    app.ui?.getLocale?.() || app.ui?.language || navigator?.language || "zh"
  ).toLowerCase();
  return lang.startsWith("zh") ? "zh" : "en";
}

function el(tag, style, className) {
  const node = document.createElement(tag);
  if (style) node.style.cssText = style;
  if (className) node.className = className;
  return node;
}

function props(node) {
  node.properties ||= {};
  return node.properties;
}

function getMode(node) {
  const mode = props(node).tvcMode;
  return MODES.includes(mode) ? mode : "horizontal";
}

function getSplit(node) {
  const raw = Number(props(node).tvcSplit);
  return Number.isFinite(raw) ? Math.max(0.02, Math.min(0.98, raw)) : 0.5;
}

function apiUrl(path) {
  try {
    return typeof app.apiURL === "function" ? app.apiURL(path) : path;
  } catch (_) {
    return path;
  }
}

function urlFromItem(item) {
  if (!item || typeof item !== "object" || !item.filename) return null;
  const params = new URLSearchParams({
    filename: String(item.filename),
    type: String(item.type || "output"),
  });
  if (item.subfolder) params.set("subfolder", String(item.subfolder));
  return apiUrl(`/view?${params.toString()}`);
}

function pathToUrl(value, fallbackType = "input") {
  if (/^https?:\/\//i.test(value) || value.startsWith("/view?")) return value;
  let clean = String(value).replace(/\\/g, "/").trim();
  let type = fallbackType;
  if (/^output\//i.test(clean)) { type = "output"; clean = clean.slice(7); }
  else if (/^input\//i.test(clean)) { type = "input"; clean = clean.slice(6); }
  const idx = clean.lastIndexOf("/");
  const subfolder = idx >= 0 ? clean.slice(0, idx) : "";
  const filename = idx >= 0 ? clean.slice(idx + 1) : clean;
  const params = new URLSearchParams({ filename, type });
  if (subfolder) params.set("subfolder", subfolder);
  return apiUrl(`/view?${params.toString()}`);
}

/* ---------- upstream layout / loader resolution --------------------------- */

function activeGraph(node) {
  return node?.graph || app.canvas?.getCurrentGraph?.() || app.canvas?.graph || app.graph;
}

function upstreamNode(node, slot) {
  if (!node) return null;
  let source = null;
  try {
    source = node.getInputNode?.(slot) || null;
  } catch (_) {}
  if (!source) {
    try {
      const link = node.getInputLink?.(slot) ?? node.inputs?.[slot]?.link;
      const originId = typeof link === "object" ? link?.origin_id : link;
      const graph = activeGraph(node);
      if (originId != null && graph?.getNodeById) {
        source = graph.getNodeById(originId) || null;
      }
    } catch (_) {}
  }
  if (!source) return null;

  if (typeof source.resolveSubgraphOutputLink === "function") {
    try {
      const link = node.getInputLink?.(slot) ?? node.inputs?.[slot]?.link;
      const resolved = source.resolveSubgraphOutputLink(
        typeof link === "object" ? link?.origin_slot : 0
      );
      if (resolved?.outputNode) return { node: resolved.outputNode, outer: source };
    } catch (_) {}
  }
  return { node: source, outer: null };
}

function locatorIds(ref) {
  const ids = [];
  for (const candidate of [ref?.node, ref?.outer]) {
    if (candidate?.id == null) continue;
    ids.push(String(candidate.id));
    if (candidate.graph?.id != null) ids.push(`${candidate.graph.id}:${candidate.id}`);
  }
  return ids;
}

function outputsFor(ref) {
  for (const id of locatorIds(ref)) {
    const outputs = app.nodeOutputs?.[id];
    if (outputs) return outputs;
  }
  return null;
}

function nodeFromLinkId(graph, link) {
  if (link == null) return null;
  let originId = typeof link === "object" ? link.origin_id : null;
  if (originId == null && (typeof link === "number" || typeof link === "string")) {
    const stored = (typeof graph?.links?.get === "function")
      ? graph.links.get(link)
      : graph?.links?.[link];
    originId = stored?.origin_id;
  }
  if (originId == null) return null;
  return graph?.getNodeById?.(originId) || null;
}

function previewUrlFromLoader(producer) {
  if (!producer) return null;
  const cls = producer.comfyClass || producer.type || "";
  if (!VIDEO_LOADERS.has(cls)) return null;
  const widget = (producer.widgets || []).find(
    (w) => w && ["video", "video_path", "file"].includes(w.name)
  );
  let raw = widget?.value;
  if (Array.isArray(raw)) raw = raw[0];
  if (raw && typeof raw === "object") return urlFromItem(raw);
  if (typeof raw !== "string" || !raw.trim()) return null;
  return pathToUrl(raw.trim(), "input");
}

function captionFromLayoutWidget(layout, slot) {
  const widget = (layout?.widgets || []).find((w) => w?.name === `caption_${slot}`);
  const value = Array.isArray(widget?.value) ? widget.value[0] : widget?.value;
  const text = String(value ?? "").trim();
  return text || `#${slot}`;
}

function resolveSources(node) {
  const layoutRef = upstreamNode(node, 0);
  if (!layoutRef) return [null, null];
  const layout = layoutRef.node;
  const outputs = outputsFor(layoutRef);
  const list = Array.isArray(outputs?.layout_sources)
    ? [...outputs.layout_sources].sort((a, b) => Number(a.slot) - Number(b.slot))
    : [];

  const sources = [null, null];
  for (const entry of list) {
    if (sources[0] && sources[1]) break;
    const url = entry?.video ? urlFromItem(entry.video)
      : entry?.image ? urlFromItem(entry.image)
      : null;
    if (!url) continue;
    const slot = Number(entry?.slot) || (sources[0] ? 2 : 1);
    const src = {
      url,
      isStatic: !!entry.image && !entry.video,
      caption: String(entry?.caption ?? "").trim() || captionFromLayoutWidget(layout, slot),
    };
    if (!sources[0]) sources[0] = src;
    else if (!sources[1]) sources[1] = src;
  }

  // Pre-run preview: resolve video files directly from upstream loader widgets.
  const graph = activeGraph(layout);
  for (let i = 0; i < 2; i++) {
    if (sources[i]) continue;
    const slot = i + 1;
    const input = (layout?.inputs || []).find((x) => x?.name === `image_${slot}`);
    const producer = nodeFromLinkId(graph, input?.link);
    const url = previewUrlFromLoader(producer);
    if (url) sources[i] = { url, isStatic: false, caption: captionFromLayoutWidget(layout, slot) };
  }
  return sources;
}

/* ---------- panel -------------------------------------------------------- */

const liveNodes = new Set();
let pollTimer = null;

function fmtTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const s = Math.floor(seconds);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function enforceSize(node) {
  if (!Array.isArray(node.size)) return;
  const w = Math.max(MIN_W, Number(node.size[0]) || 0);
  const h = Math.max(MIN_H, Number(node.size[1]) || 0);
  if (node.size[0] !== w || node.size[1] !== h) node.setSize?.([w, h]);
}

function ensurePanel(node) {
  if (node._tvcPanel) return node._tvcPanel;
  const L = T[locale()];

  const root = el("div", "position:relative;display:flex;flex-direction:column;width:100%;height:100%;min-height:220px;box-sizing:border-box;background:#192019;color:#dce6dc;font:12px 'Microsoft YaHei',Arial,sans-serif;overflow:hidden;user-select:none;", "tvc-root");

  const bar = el("div", "display:flex;align-items:center;gap:6px;padding:6px 8px;background:#223022;border-bottom:1px solid #354635;flex-wrap:wrap;flex:0 0 auto;");
  const modeButtons = {};
  const makeBtn = (label, title, onClick, active = false) => {
    const btn = el("button", `border:1px solid ${active ? "#3d9e78" : "#455a45"};background:${active ? "#2b5a43" : "#2a382a"};color:${active ? "#eafff4" : "#c4d2c4"};border-radius:5px;padding:3px 9px;font:11px 'Microsoft YaHei',Arial,sans-serif;cursor:pointer;`, "tvc-btn");
    btn.textContent = label;
    if (title) btn.title = title;
    btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onClick(btn); });
    return btn;
  };
  for (const mode of MODES) {
    modeButtons[mode] = makeBtn(L[mode], L.tip, () => {
      props(node).tvcMode = mode;
      applyLayout(panel);
      node.setDirtyCanvas?.(true, true);
    });
    bar.append(modeButtons[mode]);
  }
  bar.append(el("span", "flex:1 1 auto;"));

  const swapBtn = makeBtn(L.swap, L.swap, () => {
    props(node).tvcSwapped = !props(node).tvcSwapped;
    applyLayout(panel);
    node.setDirtyCanvas?.(true, true);
  });
  const loopBtn = makeBtn(L.loop, L.loop, () => {
    props(node).tvcLoop = !(props(node).tvcLoop ?? true);
    applyLayout(panel);
    node.setDirtyCanvas?.(true, true);
  });
  const soundBtn = makeBtn(L.mute, L.soundTip, () => {
    props(node).tvcMuted = !(props(node).tvcMuted ?? true);
    applyLayout(panel);
    node.setDirtyCanvas?.(true, true);
  });
  bar.append(swapBtn, loopBtn, soundBtn);

  const stage = el("div", "position:relative;flex:1 1 auto;min-height:160px;display:flex;flex-direction:row;background:#0d110d;overflow:hidden;", "tvc-stage");
  const videoStyle = "flex:0 0 auto;width:100%;height:100%;object-fit:contain;background:#0d110d;display:block;";
  const imgStyle = "position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#0d110d;display:none;";
  const va = el("video", videoStyle, "tvc-video-a");
  const vb = el("video", videoStyle, "tvc-video-b");
  const imgA = el("img", imgStyle, "tvc-img-a");
  const imgB = el("img", imgStyle, "tvc-img-b");
  for (const v of [va, vb]) {
    v.playsInline = true;
    v.preload = "auto";
    v.muted = true;
    v.loop = true;
    v.controls = false;
    v.addEventListener("pointerdown", (e) => e.stopPropagation());
  }
  const tagA = el("div", "position:absolute;top:6px;left:6px;z-index:4;padding:1px 7px;border-radius:4px;background:rgba(0,0,0,.68);color:#29d6a5;font:bold 11px Arial,sans-serif;pointer-events:none;", "tvc-tag-a");
  const tagB = el("div", "position:absolute;top:6px;left:6px;z-index:4;padding:1px 7px;border-radius:4px;background:rgba(0,0,0,.68);color:#f0b429;font:bold 11px Arial,sans-serif;pointer-events:none;", "tvc-tag-b");
  const divider = el("div", "position:absolute;top:0;bottom:0;z-index:5;width:2px;background:#ffffff;box-shadow:0 0 6px rgba(0,0,0,.8);cursor:ew-resize;display:none;", "tvc-divider");
  const handle = el("div", "position:absolute;top:50%;left:50%;width:20px;height:20px;transform:translate(-50%,-50%);border-radius:50%;background:#ffffff;border:2px solid #08b88a;box-shadow:0 1px 6px rgba(0,0,0,.7);pointer-events:none;");
  divider.append(handle);
  const empty = el("div", "position:absolute;inset:0;z-index:3;display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;color:#9fb59f;font:12px 'Microsoft YaHei',Arial,sans-serif;pointer-events:none;", "tvc-empty");
  empty.textContent = L.emptyA;
  const capStyle = "position:absolute;bottom:0;z-index:6;height:24px;line-height:24px;padding:0 10px;box-sizing:border-box;background:rgba(0,0,0,.74);color:#e9f2e9;font:12px 'Microsoft YaHei',Arial,sans-serif;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;display:none;";
  const capA = el("div", capStyle, "tvc-cap-a");
  const capB = el("div", capStyle, "tvc-cap-b");
  stage.append(va, vb, imgA, imgB, tagA, tagB, capA, capB, divider, empty);

  const transport = el("div", "display:flex;align-items:center;gap:8px;padding:5px 8px;background:#223022;border-top:1px solid #354635;flex:0 0 auto;");
  const playBtn = makeBtn(L.play, L.play, () => togglePlay(panel));
  const range = el("input", "flex:1 1 auto;min-width:60px;accent-color:#29d6a5;cursor:pointer;");
  range.type = "range";
  range.min = "0";
  range.max = "1000";
  range.value = "0";
  range.addEventListener("pointerdown", (e) => e.stopPropagation());
  range.addEventListener("input", (e) => {
    e.stopPropagation();
    const frac = Number(range.value) / 1000;
    for (const v of [va, vb]) {
      if (Number.isFinite(v.duration) && v.duration > 0) {
        try { v.currentTime = frac * v.duration; } catch (_) {}
      }
    }
  });
  const timeLabel = el("span", "font:11px Consolas,monospace;color:#b8c9b8;white-space:nowrap;min-width:84px;text-align:right;", "tvc-time");
  timeLabel.textContent = "00:00 / 00:00";
  transport.append(playBtn, range, timeLabel);
  root.append(bar, stage, transport);

  // The DOM widget overlay can cover LiteGraph's resize grip; provide explicit
  // bottom / bottom-right handles so both height and width stay adjustable.
  const resizeBottom = el("div", "position:absolute;left:0;right:16px;bottom:0;height:8px;cursor:ns-resize;z-index:20;", "tvc-resize-bottom");
  resizeBottom.title = L.resizeTip;
  const resizeCorner = el("div", "position:absolute;right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;z-index:21;", "tvc-resize-corner");
  resizeCorner.title = L.resizeTip;
  resizeCorner.append(el("div", "position:absolute;right:3px;bottom:3px;width:9px;height:9px;border-right:2px solid #79b89d;border-bottom:2px solid #79b89d;opacity:.7;pointer-events:none;"));
  root.append(resizeBottom, resizeCorner);

  let resizing = null;
  const startResize = (e, both) => {
    e.preventDefault();
    e.stopPropagation();
    resizing = {
      both,
      x: e.clientX,
      y: e.clientY,
      w: Number(node.size?.[0]) || DEFAULT_W,
      h: Number(node.size?.[1]) || DEFAULT_H,
      scale: Math.max(0.1, Number(app.canvas?.ds?.scale) || 1),
    };
  };
  const onResizeMove = (e) => {
    if (!resizing || !panel.root.isConnected) return;
    e.preventDefault();
    e.stopPropagation();
    const w = resizing.both
      ? Math.max(MIN_W, Math.round(resizing.w + (e.clientX - resizing.x) / resizing.scale))
      : resizing.w;
    const h = Math.max(MIN_H, Math.round(resizing.h + (e.clientY - resizing.y) / resizing.scale));
    node.setSize?.([w, h]);
    node.setDirtyCanvas?.(true, true);
  };
  const onResizeEnd = (e) => {
    if (!resizing) return;
    resizing = null;
    e.stopPropagation();
  };
  for (const grip of [resizeBottom, resizeCorner]) {
    grip.addEventListener("pointerdown", (e) => startResize(e, grip === resizeCorner));
  }
  window.addEventListener("pointermove", onResizeMove);
  window.addEventListener("pointerup", onResizeEnd);
  window.addEventListener("pointercancel", onResizeEnd);

  const panel = {
    node, root, bar, modeButtons, swapBtn, loopBtn, soundBtn, stage,
    va, vb, imgA, imgB, tagA, tagB, capA, capB, divider, empty,
    resizeBottom, resizeCorner,
    playBtn, range, timeLabel, transport,
    srcA: null, srcB: null, dragging: false, syncing: 0,
  };
  node._tvcPanel = panel;
  enforceSize(node);
  setTimeout(() => enforceSize(node), 0);

  const SYNC_TOLERANCE = 0.2;
  const lockSync = (p) => { p.syncing = performance.now() + 40; };
  va.addEventListener("play", () => { if (vb.paused) { lockSync(panel); vb.play().catch(() => {}); } updatePlayLabel(panel); });
  vb.addEventListener("play", () => { if (va.paused) { lockSync(panel); va.play().catch(() => {}); } updatePlayLabel(panel); });
  va.addEventListener("pause", () => { if (!vb.paused) { lockSync(panel); vb.pause(); } updatePlayLabel(panel); });
  vb.addEventListener("pause", () => { if (!va.paused) { lockSync(panel); va.pause(); } updatePlayLabel(panel); });
  const follow = (leader, follower) => {
    if (performance.now() < panel.syncing) return;
    if (leader.paused && follower.paused) return;
    if (!Number.isFinite(leader.currentTime) || !Number.isFinite(follower.duration)) return;
    const target = Math.min(leader.currentTime, Math.max(0, follower.duration - 0.02));
    if (Math.abs(follower.currentTime - target) > SYNC_TOLERANCE) {
      lockSync(panel);
      try { follower.currentTime = target; } catch (_) {}
    }
  };
  va.addEventListener("timeupdate", () => follow(va, vb));
  vb.addEventListener("timeupdate", () => follow(vb, va));
  va.addEventListener("loadedmetadata", () => updateTransport(panel));
  vb.addEventListener("loadedmetadata", () => updateTransport(panel));
  const tick = () => {
    if (!panel.root.isConnected) return;
    const clock = panel.srcA?.isStatic ? vb : va;
    if (!panel.dragging && Number.isFinite(clock.duration) && clock.duration > 0) {
      panel.range.value = String(Math.round(1000 * Math.min(1, clock.currentTime / clock.duration)));
    }
    panel.timeLabel.textContent = `${fmtTime(clock.currentTime)} / ${fmtTime(clock.duration)}`;
  };
  panel.timer = setInterval(tick, 250);

  const updateSplitFromEvent = (e) => {
    const rect = stage.getBoundingClientRect();
    if (!rect.width) return;
    const frac = (e.clientX - rect.left) / rect.width;
    props(node).tvcSplit = Math.max(0.02, Math.min(0.98, frac));
    applyLayout(panel);
  };
  divider.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    panel.dragging = true;
    updateSplitFromEvent(e);
  });
  stage.addEventListener("pointerdown", (e) => {
    if (getMode(node) !== "center") return;
    if ([va, vb, imgA, imgB, divider].includes(e.target) || divider.contains(e.target)) return;
    panel.dragging = true;
    updateSplitFromEvent(e);
  });
  window.addEventListener("pointermove", (e) => {
    if (!panel.dragging) return;
    updateSplitFromEvent(e);
  });
  window.addEventListener("pointerup", () => { panel.dragging = false; });

  if (typeof node.addDOMWidget === "function") {
    try {
      const widget = node.addDOMWidget("video_compare", "tvc_panel", root, {
        getValue: () => "",
        setValue: () => {},
        getMinHeight: () => 220,
        getHeight: () => Math.max(220, (Number(node.size?.[1]) || DEFAULT_H) - 105),
        hideOnZoom: false,
      });
      widget.serialize = false;
      if (widget.options) widget.options.serialize = false;
      panel.widget = widget;
    } catch (_) {}
  }

  applyLayout(panel);
  return panel;
}

function updatePlayLabel(panel) {
  const L = T[locale()];
  panel.playBtn.textContent = panel.va.paused ? L.play : L.pause;
}

function updateTransport(panel) {
  updatePlayLabel(panel);
  const clock = panel.srcA?.isStatic ? panel.vb : panel.va;
  const d = clock.duration;
  panel.range.disabled = !Number.isFinite(d) || d <= 0;
  panel.timeLabel.textContent = `${fmtTime(clock.currentTime)} / ${fmtTime(d)}`;
}

function togglePlay(panel) {
  const videos = [panel.va, panel.vb].filter((v) => v && v.readyState >= 1);
  if (!videos.length) return;
  const shouldPlay = panel.va.paused;
  for (const v of videos) {
    try {
      if (shouldPlay) v.play().catch(() => {});
      else v.pause();
    } catch (_) {}
  }
  updatePlayLabel(panel);
}

function applyLayout(panel) {
  const {
    node, bar, modeButtons, swapBtn, loopBtn, soundBtn, stage,
    va, vb, imgA, imgB, tagA, tagB, capA, capB, divider, empty, transport,
  } = panel;
  const L = T[locale()];
  const mode = getMode(node);
  const swapped = !!props(node).tvcSwapped;
  const split = getSplit(node);
  const loop = props(node).tvcLoop ?? true;
  const muted = props(node).tvcMuted ?? true;
  const pct = `${(split * 100).toFixed(2)}%`;
  const invPct = `${((1 - split) * 100).toFixed(2)}%`;
  const pairA = [va, imgA];
  const pairB = [vb, imgB];
  const setPairStyle = (pair, fn) => { for (const item of pair) fn(item.style); };
  const clearPairStyle = (pair) => setPairStyle(pair, (s) => {
    s.position = ""; s.inset = ""; s.clipPath = ""; s.order = "";
    s.flex = ""; s.width = ""; s.height = "";
  });

  for (const [key, btn] of Object.entries(modeButtons)) {
    const active = key === mode;
    btn.style.background = active ? "#2b5a43" : "#2a382a";
    btn.style.borderColor = active ? "#3d9e78" : "#455a45";
    btn.style.color = active ? "#eafff4" : "#c4d2c4";
  }
  swapBtn.style.background = swapped ? "#5a3d2b" : "#2a382a";
  swapBtn.style.borderColor = swapped ? "#b87a3d" : "#455a45";
  loopBtn.style.background = loop ? "#2b5a43" : "#2a382a";
  loopBtn.style.borderColor = loop ? "#3d9e78" : "#455a45";
  soundBtn.textContent = muted ? L.mute : L.sound;
  soundBtn.style.background = muted ? "#2a382a" : "#2b5a43";
  soundBtn.style.borderColor = muted ? "#455a45" : "#3d9e78";

  for (const v of [va, vb]) {
    v.loop = loop;
    v.muted = muted;
  }
  if (!muted) {
    // 声音跟随当前位于左侧/上侧（视觉 A 位）的画面；交换 A/B 后切到 B 音轨
    const audible = swapped ? vb : va;
    const silent = swapped ? va : vb;
    audible.muted = false;
    silent.muted = true;
  }

  const hasA = !!panel.srcA;
  const hasB = !!panel.srcB;
  empty.style.display = hasA || hasB ? "none" : "flex";
  empty.textContent = hasA || hasB
    ? (hasA && !hasB ? "image_2" : "image_1")
    : L.emptyA;
  transport.style.display = panel.srcA?.isStatic && panel.srcB?.isStatic ? "none" : "flex";
  va.style.display = panel.srcA?.isStatic ? "none" : "block";
  imgA.style.display = panel.srcA?.isStatic ? "block" : "none";
  vb.style.display = panel.srcB?.isStatic ? "none" : "block";
  imgB.style.display = panel.srcB?.isStatic ? "block" : "none";

  clearPairStyle(pairA);
  clearPairStyle(pairB);
  stage.style.flexDirection = "row";
  divider.style.display = "none";
  tagA.style.top = "6px";
  tagB.style.top = "6px";
  tagA.textContent = L.a;
  tagB.textContent = L.b;
  capA.textContent = panel.srcA?.caption || "";
  capB.textContent = panel.srcB?.caption || "";
  capA.style.display = hasA && capA.textContent ? "block" : "none";
  capB.style.display = hasB && capB.textContent ? "block" : "none";
  capA.style.top = capB.style.top = "auto";
  capA.style.bottom = capB.style.bottom = "0";
  capA.style.left = capB.style.left = "0";
  capA.style.right = capB.style.right = "auto";
  capA.style.width = capB.style.width = "auto";

  if (mode === "horizontal") {
    stage.style.flexDirection = "row";
    setPairStyle(pairA, (s) => { s.flex = "0 0 50%"; s.width = "50%"; s.height = "100%"; s.order = swapped ? "2" : "1"; });
    setPairStyle(pairB, (s) => { s.flex = "0 0 50%"; s.width = "50%"; s.height = "100%"; s.order = swapped ? "1" : "2"; });
    tagA.style.left = swapped ? "auto" : "6px";
    tagA.style.right = swapped ? "6px" : "auto";
    tagB.style.left = swapped ? "6px" : "auto";
    tagB.style.right = swapped ? "auto" : "6px";
    tagA.style.bottom = tagB.style.bottom = "auto";
    capA.style.width = capB.style.width = "50%";
    capA.style.left = swapped ? "50%" : "0";
    capB.style.left = swapped ? "0" : "50%";
  } else if (mode === "vertical") {
    stage.style.flexDirection = "column";
    setPairStyle(pairA, (s) => { s.flex = "0 0 50%"; s.width = "100%"; s.height = "50%"; s.order = swapped ? "2" : "1"; });
    setPairStyle(pairB, (s) => { s.flex = "0 0 50%"; s.width = "100%"; s.height = "50%"; s.order = swapped ? "1" : "2"; });
    tagA.style.left = tagB.style.left = "6px";
    tagA.style.right = tagB.style.right = "auto";
    tagA.style.top = swapped ? "auto" : "6px";
    tagA.style.bottom = swapped ? "6px" : "auto";
    tagB.style.top = swapped ? "6px" : "auto";
    tagB.style.bottom = swapped ? "auto" : "6px";
    capA.style.left = capB.style.left = "0";
    capA.style.right = capB.style.right = "0";
    capA.style.bottom = swapped ? "0" : "50%";
    capB.style.bottom = swapped ? "50%" : "0";
  } else {
    stage.style.flexDirection = "row";
    setPairStyle([...pairA, ...pairB], (s) => {
      s.position = "absolute"; s.inset = "0"; s.flex = "none";
      s.width = "100%"; s.height = "100%";
    });
    if (swapped) {
      setPairStyle(pairA, (s) => { s.clipPath = `inset(0 0 0 ${pct})`; });
      setPairStyle(pairB, (s) => { s.clipPath = `inset(0 ${invPct} 0 0)`; });
      tagA.style.left = "auto"; tagA.style.right = "6px";
      tagB.style.left = "6px"; tagB.style.right = "auto";
      capA.style.left = pct; capA.style.width = invPct;
      capB.style.left = "0"; capB.style.width = pct;
    } else {
      setPairStyle(pairA, (s) => { s.clipPath = `inset(0 ${invPct} 0 0)`; });
      setPairStyle(pairB, (s) => { s.clipPath = `inset(0 0 0 ${pct})`; });
      tagA.style.left = "6px"; tagA.style.right = "auto";
      tagB.style.left = "auto"; tagB.style.right = "6px";
      capA.style.left = "0"; capA.style.width = pct;
      capB.style.left = pct; capB.style.width = invPct;
    }
    tagA.style.top = tagB.style.top = "6px";
    tagA.style.bottom = tagB.style.bottom = "auto";
    divider.style.display = "block";
    divider.style.left = pct;
    divider.title = L.tip;
  }
  bar.title = L.tip;
}

function setVideoUrl(video, url) {
  if (video.getAttribute("data-src") === url) return;
  const t = video.currentTime || 0;
  const wasPaused = video.paused;
  video.setAttribute("data-src", url || "");
  if (!url) {
    video.removeAttribute("src");
    video.load();
    return;
  }
  video.src = url;
  video.load();
  const restore = () => {
    if (t > 0) { try { video.currentTime = Math.min(t, video.duration || t); } catch (_) {} }
    if (!wasPaused) video.play().catch(() => {});
  };
  video.addEventListener("loadedmetadata", restore, { once: true });
}

function setImageUrl(img, url) {
  if (img.getAttribute("data-src") === url) return;
  img.setAttribute("data-src", url || "");
  if (url) img.src = url;
  else img.removeAttribute("src");
}

function applySource(panel, which, source) {
  const prev = which === "A" ? panel.srcA : panel.srcB;
  if (prev?.url === source?.url && prev?.isStatic === source?.isStatic) return;
  if (which === "A") {
    panel.srcA = source;
    setVideoUrl(panel.va, source && !source.isStatic ? source.url : null);
    setImageUrl(panel.imgA, source && source.isStatic ? source.url : null);
  } else {
    panel.srcB = source;
    setVideoUrl(panel.vb, source && !source.isStatic ? source.url : null);
    setImageUrl(panel.imgB, source && source.isStatic ? source.url : null);
  }
}

function syncPanel(panel) {
  const [srcA, srcB] = resolveSources(panel.node);
  applySource(panel, "A", srcA);
  applySource(panel, "B", srcB);
  applyLayout(panel);
  updateTransport(panel);
}

function trackNode(node) {
  if (!node || node.comfyClass !== NODE) return;
  liveNodes.add(node);
  ensurePanel(node);

  if (!pollTimer) {
    pollTimer = setInterval(() => {
      if (!liveNodes.size) {
        clearInterval(pollTimer);
        pollTimer = null;
        return;
      }
      for (const n of liveNodes) {
        if (!n.graph || n.flags?.removed) {
          const p = n._tvcPanel;
          if (p?.timer) clearInterval(p.timer);
          liveNodes.delete(n);
          continue;
        }
        const panel = ensurePanel(n);
        if (panel) syncPanel(panel);
      }
    }, 400);
  }
}

function initProps(node) {
  if (!node._tvcSizePatched && typeof node.computeSize === "function" && typeof node.setSize === "function") {
    node._tvcSizePatched = true;
    const originalComputeSize = node.computeSize;
    const originalSetSize = node.setSize;
    node.computeSize = function () {
      const size = originalComputeSize.apply(this, arguments) || [MIN_W, MIN_H];
      return [Math.max(MIN_W, size[0] || 0), Math.max(MIN_H, size[1] || 0)];
    };
    node.setSize = function (size) {
      return originalSetSize.call(this, [
        Math.max(MIN_W, Number(size?.[0]) || 0),
        Math.max(MIN_H, Number(size?.[1]) || 0),
      ]);
    };
  }
  const p = props(node);
  if (!MODES.includes(p.tvcMode)) p.tvcMode = "horizontal";
  if (typeof p.tvcSplit !== "number") p.tvcSplit = 0.5;
  if (typeof p.tvcSwapped !== "boolean") p.tvcSwapped = false;
  if (typeof p.tvcLoop !== "boolean") p.tvcLoop = true;
  if (typeof p.tvcMuted !== "boolean") p.tvcMuted = true;
}

app.registerExtension({
  name: "TimeImage.VideoCompare",
  async beforeRegisterNodeDef(nodeType, nodeData) {
    if (nodeData?.name !== NODE) return;
    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
      const r = onNodeCreated?.apply(this, arguments);
      initProps(this);
      if (Array.isArray(this.size)) this.setSize?.([DEFAULT_W, DEFAULT_H]);
      trackNode(this);
      return r;
    };
    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function () {
      const r = onConfigure?.apply(this, arguments);
      initProps(this);
      trackNode(this);
      return r;
    };
  },
  nodeCreated(node) {
    if (node?.comfyClass === NODE) { initProps(node); trackNode(node); }
  },
  loadedGraphNode(node) {
    if (node?.comfyClass === NODE) { initProps(node); trackNode(node); }
  },
  afterConfigureGraph() {
    for (const node of (app.canvas?.getCurrentGraph?.() || app.graph)?._nodes ?? []) {
      if (node?.comfyClass === NODE || node?.type === NODE) { initProps(node); trackNode(node); }
    }
  },
});
