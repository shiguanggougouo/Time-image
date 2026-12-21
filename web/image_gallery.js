/*
 * Copyright (c) 2026 shiguanggougouo
 * Licensed under the Time image / Time CharStudio Personal Use License (see LICENSE).
 * Use is permitted; modifying or redistributing as another node/package
 * without prior written permission is prohibited.
 * https://github.com/shiguanggougouo/Time-image
 *
 * Time・图像库 / Image Gallery
 * ---------------------------------------------------------------------------
 * A floating round "T" button (draggable) opens a large gallery. Records live
 * on disk under ComfyUI/output/TimeImageGallery, with PIL-generated JPG
 * thumbnails served through ComfyUI's own /view endpoint. Each run shows its
 * total wall time and per-sampler execution times. Folders can be created,
 * deleted and used to classify runs. The button is hidden unless the setting
 * "Time.ImageGallery.Enabled" is switched on (default: off).
 *
 * No node is registered here. This file is loaded automatically from WEB_DIRECTORY.
 */

import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";

const SETTING_ID = "Time.ImageGallery.Enabled";
const EXCLUDE_PREVIEW_ID = "Time.ImageGallery.ExcludePreview";
const POS_KEY = "TimeImage.ImageGallery.ButtonPos.v1";
const FOLDER_KEY = "TimeImage.ImageGallery.CurrentFolder.v1";
// Virtual folder shown in a distinct colour; never written to disk as a real
// folder. Favourites are per-image flags stored in index.json.
const FAV_KEY = "__favorites__";

const T = {
  zh: {
    gallery: "图像库",
    runs: "次生成",
    total: "总时长",
    samplers: "Samplers",
    none: "无",
    empty: "暂无生成记录",
    emptyHint: "生成图像后会自动记录在这里",
    clear: "清空",
    clearConfirm: "确定清空全部图像库记录吗？此操作不可撤销。",
    close: "关闭",
    open: "打开图像库",
    noThumb: "预览不可用",
    time: "时间",
    image: "图像",
    resolution: "分辨率",
    lbHint: "滚轮缩放 · 按住拖动 · 双击复位 · 点击空白处关闭",
    folders: "文件夹",
    newFolder: "新建文件夹",
    delFolder: "删除文件夹",
    newFolderPrompt: "输入新文件夹名称：",
    delFolderConfirm: "删除文件夹「{name}」？其中的记录会移到「默认」，图像不会删除。",
    all: "全部",
    favorites: "收藏",
    favHint: "点图像左上角的红心即可收藏，右上角 ✕ 删除单张；收藏的图像单独显示在这里",
    favorite: "收藏",
    unfavorite: "取消收藏",
    defaultFolder: "默认",
    moveTo: "移动到",
    deleteRun: "删除本次记录",
    delRunConfirm: "删除这次生成记录？缩略图会一并删除。",
    deleteImage: "删除这张图",
    dropHere: "把本次生成归入当前文件夹",
    loading: "加载中…",
    loadError: "读取图像库失败，请确认已重启 ComfyUI。",
    rootPath: "存储路径",
    rootApply: "应用路径",
    rootReset: "恢复默认",
    rootHint: "切换后旧目录的图像请手动搬移，图像库不会自动复制。",
    rootOk: "已切换：{path}",
    rootFail: "切换失败，请确认路径存在且可写。",
    video: "视频",
    prev: "上一张",
    next: "下一张",
    setA: "设为 A",
    setB: "设为 B",
    compare: "A/B 对比",
    compareOn: "已进入 A/B：{name}",
    compareNeed: "请先在灯箱里点「设为 A」和「设为 B」",
    compareHint: "拖动中缝对比 · ← → 移动 · 空格 播放/暂停 · Esc 退出",
    swap: "交换 A/B",
    wipe: "中缝对比",
    horizontal: "横向对比",
    vertical: "上下对比",
    resizeHint: "拖动中线调整比例 · ← → 微调 · 空格 播放/暂停 · Esc 退出",
    play: "播放",
    pause: "暂停",
    syncPlay: "同步播放",
    syncPlayTip: "播放/暂停：两个视频同步，暂停后再点为继续播放",
    replay: "重播",
    replayTip: "从头重新播放（两个视频时间归零）",
    slotA: "A",
    slotB: "B",
    openCompare: "打开对比",
    openCompareTip: "直接进入 A/B 对比，可把本机的图像或视频拖进去",
    localA: "本地 → A",
    localB: "本地 → B",
    dropCompare: "松开鼠标：左半放入 A，右半放入 B",
    slotEmpty: "空槽位：把本地图像/视频拖进来，或点上方按钮选择",
    clearFolderConfirm: "确定清空「{name}」里的全部记录吗？收藏和其他文件夹不受影响，此操作不可撤销。",
    clearFavConfirm: "确定清空全部收藏吗？只会取消收藏标记，不会删除图像记录和文件夹。",
    clearAllHint: "当前为「全部」：清空只作用于「默认」文件夹，其他文件夹和收藏会保留。",
    editInfo: "备注 / 改名",
    customName: "显示名称",
    note: "备注",
    namePlaceholder: "留空则显示原文件名",
    notePlaceholder: "写点备注，方便以后查找…",
    save: "保存",
    cancel: "取消",
    nameSaved: "已保存",
    inlineEditHint: "点击直接修改 · 回车保存",
    addNote: "＋ 添加备注",
    sendToLoad: "发送到画布",
    sendToLoadTip: "发送到 ComfyUI「加载图像」节点（新建节点，不影响现有工作流）",
    sendBusy: "发送中…",
    sendDone: "已发送 ✓",
    sendFail: "发送失败：{msg}",
    openWorkflow: "打开工作流",
    openWorkflowTip: "打开生成这张图的原始工作流（读取图片内嵌的工作流信息）",
    openWorkflowBusy: "打开中…",
    openWorkflowDone: "已打开 ✓",
    openWorkflowFail: "打开失败：{msg}",
  },
  en: {
    gallery: "Image Gallery",
    runs: "runs",
    total: "Total time",
    samplers: "Samplers",
    none: "None",
    empty: "No generation records yet",
    emptyHint: "Generated images appear here automatically",
    clear: "Clear",
    clearConfirm: "Clear all image gallery records? This cannot be undone.",
    close: "Close",
    open: "Open image gallery",
    noThumb: "Preview unavailable",
    time: "Time",
    image: "Image",
    resolution: "Resolution",
    lbHint: "Scroll to zoom · drag to pan · double-click to reset · click empty area to close",
    folders: "Folders",
    newFolder: "New folder",
    delFolder: "Delete folder",
    newFolderPrompt: "New folder name:",
    delFolderConfirm: "Delete folder \"{name}\"? Its runs move to \"Default\"; images are kept.",
    all: "All",
    favorites: "Favorites",
    favHint: "Click the red heart at an image's top-left to favourite it; ✕ at top-right deletes a single image; favourites appear here",
    favorite: "Favourite",
    unfavorite: "Remove favourite",
    defaultFolder: "Default",
    moveTo: "Move to",
    deleteRun: "Delete this record",
    delRunConfirm: "Delete this generation record? Its thumbnails will also be removed.",
    deleteImage: "Delete this image",
    dropHere: "File this run under the current folder",
    loading: "Loading…",
    loadError: "Could not load the gallery. Please restart ComfyUI.",
    rootPath: "Storage path",
    rootApply: "Apply",
    rootReset: "Default",
    rootHint: "After switching, move files from the old folder manually; nothing is copied automatically.",
    rootOk: "Switched to: {path}",
    rootFail: "Failed to switch. Check that the path exists and is writable.",
    video: "Video",
    prev: "Previous",
    next: "Next",
    setA: "Set as A",
    setB: "Set as B",
    compare: "A/B Compare",
    compareOn: "A/B set: {name}",
    compareNeed: "Open a lightbox and click \"Set as A\" and \"Set as B\" first",
    compareHint: "Drag the divider · ← → move · Space play/pause · Esc exit",
    swap: "Swap A/B",
    wipe: "Split wipe",
    horizontal: "Horizontal",
    vertical: "Vertical",
    resizeHint: "Drag divider to resize · ← → nudge · Space play/pause · Esc exit",
    play: "Play",
    pause: "Pause",
    syncPlay: "Sync Play",
    syncPlayTip: "Play/Pause both in sync; pressing again after pause resumes from the same position",
    replay: "Replay",
    replayTip: "Restart both videos from the beginning",
    slotA: "A",
    slotB: "B",
    openCompare: "Open compare",
    openCompareTip: "Open A/B compare directly; drop local images or videos in",
    localA: "Local → A",
    localB: "Local → B",
    dropCompare: "Release: left half → A, right half → B",
    slotEmpty: "Empty slot: drop a local image/video here, or use the buttons above",
    clearFolderConfirm: "Clear all records in \"{name}\"? Favourites and other folders are kept. This cannot be undone.",
    clearFavConfirm: "Clear all favourites? Only the favourite flags are removed; image records and folders are kept.",
    clearAllHint: "Viewing \"All\": clearing only affects the \"Default\" folder; other folders and favourites are kept.",
    editInfo: "Note / Rename",
    customName: "Display name",
    note: "Note",
    namePlaceholder: "Leave empty to show the original file name",
    notePlaceholder: "Write a note to find this later…",
    save: "Save",
    cancel: "Cancel",
    nameSaved: "Saved",
    inlineEditHint: "Click to edit · Enter to save",
    addNote: "+ Add note",
    sendToLoad: "Send to canvas",
    sendToLoadTip: "Send to a new ComfyUI Load Image node (does not touch the current workflow)",
    sendBusy: "Sending…",
    sendDone: "Sent ✓",
    sendFail: "Send failed: {msg}",
    openWorkflow: "Open workflow",
    openWorkflowTip: "Open the original workflow that generated this image (reads the embedded workflow data)",
    openWorkflowBusy: "Opening…",
    openWorkflowDone: "Opened ✓",
    openWorkflowFail: "Open failed: {msg}",
  },
};

function lang() {
  // The gallery UI is authored for Chinese users: default to Chinese. Technical
  // terms (Samplers / KSampler / ...) intentionally stay in English. To force
  // English, set localStorage["TimeImage.ImageGallery.Lang"] = "en".
  try {
    const forced = localStorage.getItem("TimeImage.ImageGallery.Lang");
    if (forced === "zh" || forced === "en") return forced;
  } catch (_) {}
  return "zh";
}

function fmtTime(ms) {
  // Uniform format for every duration: M:SS s (e.g. 15s -> "0:15 s").
  ms = Math.max(0, Number(ms) || 0);
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s} s`;
}

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* ------------------------------------------- send image to LoadImage node */
// 把当前这张图（图片或视频的缩略帧）上传到 ComfyUI 的 input 目录，
// 然后在画布上新建一个系统自带的「加载图像 / LoadImage」节点并选中它。
// 只新增节点，绝不改动/连接已有工作流。
// 只负责把当前图（图片或视频缩略帧）上传到 ComfyUI 的 input/time_image 目录，
// 返回 { storedName, savedPath }。sendToLoadImage 与 openAsWorkflow 共用这一步。
async function uploadGalleryImage(image) {
  const isVid = isVideoItem(image);
  const url = isVid ? (image.thumb || image.full) : (image.full || image.thumb);
  if (!url) throw new Error("no image source");
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`fetch ${resp.status}`);
  let blob = await resp.blob();
  if (!blob.type || !blob.type.startsWith("image/")) blob = new Blob([blob], { type: "image/png" });
  const base = String(image.name || image.filename || "image").replace(/[^\w.\-\u4e00-\u9fff]/g, "_") || "image";
  const ext = isVid ? "jpg" : (base.match(/\.([A-Za-z0-9]+)$/)?.[1] || "png");
  const fname = base.replace(/\.[A-Za-z0-9]+$/, "") + "_" + Date.now() + "." + ext;
  const form = new FormData();
  form.append("image", new File([blob], fname, { type: blob.type }), fname);
  form.append("type", "input");
  form.append("subfolder", "time_image");
  form.append("overwrite", "false");
  const up = await api.fetchApi("/upload/image", { method: "POST", body: form });
  if (!up.ok) throw new Error(`upload ${up.status}`);
  const saved = await up.json();
  const storedName = [saved.subfolder, saved.name].filter(Boolean).join("/");
  const savedPath = [saved.type, saved.subfolder, saved.name].filter(Boolean).join("/");
  return { storedName, savedPath };
}

// 在当前画布新建一个 LoadImage 节点并指向这张图。只新增节点，不动已有工作流。
async function sendToLoadImage(image) {
  const { storedName, savedPath } = await uploadGalleryImage(image);

  const LG = window.LiteGraph;
  if (!LG || !LG.createNode) throw new Error("LiteGraph unavailable");
  const node = LG.createNode("LoadImage");
  if (!node) throw new Error("LoadImage node unavailable");
  const w = (node.widgets || []).find((x) => x.name === "image");
  if (w) { w.value = storedName; w.callback?.(storedName); }

  // 放到当前视口中央附近，尽量避开已有节点。
  try {
    const canvas = app.canvas;
    const rect = canvas.canvas?.getBoundingClientRect?.() || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
    const p = canvas.convertCanvasToOffset?.([rect.left + rect.width / 2, rect.top + rect.height / 2]) || [100, 100];
    let x = Math.round(p[0] + 40), y = Math.round(p[1] - 40);
    const overlap = (nx, ny) => (app.graph._nodes || []).some((n) => Math.abs(n.pos[0] - nx) < 220 && Math.abs(n.pos[1] - ny) < 120);
    let guard = 0;
    while (overlap(x, y) && guard++ < 20) { x += 40; y += 40; }
    node.pos = [x, y];
  } catch (_) { node.pos = [120, 120]; }
  app.graph.add(node);
  app.graph.setDirtyCanvas?.(true, true);
  try { app.canvas?.selectNode?.(node); } catch (_) {}
  return savedPath;
}

// 用这张图打开它「自己的」工作流。ComfyUI 生成的 PNG/WebP 里内嵌了完整的
// workflow 元数据（就是生成这张图时的那张工作流），所以走官方的 app.handleFile
// ——它正是「把生成的图拖进画布自动恢复工作流」用的入口：读取内嵌 workflow →
// loadGraphData 原样打开。没有 workflow 元数据的媒体（视频/普通图）由同一个入口
// 回退为新建工作流 + 对应的 LoadImage / LoadVideo 节点。全程走 ComfyUI 原生路径。
async function openAsWorkflow(image) {
  const isVid = isVideoItem(image);
  // 取原始文件（带内嵌元数据），不是缩略图。
  const url = image.full || image.thumb;
  if (!url) throw new Error("no image source");
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`fetch ${resp.status}`);
  const blob = await resp.blob();

  // 用原始文件名/扩展名构造 File，handleFile 据此判定类型与命名工作流。
  const raw = String(image.filename || image.name || "image");
  const base = raw.replace(/[^A-Za-z0-9._\-\u4e00-\u9fff]/g, "_") || "image";
  const ext = (base.match(/\.([A-Za-z0-9]+)$/)?.[1] || (isVid ? "mp4" : "png")).toLowerCase();
  const withExt = base.match(/\.[A-Za-z0-9]+$/) ? base : (base + "." + ext);
  const MIME = {
    png: "image/png", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg",
    mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska",
  };
  let mime = blob.type;
  if (!mime || (!mime.startsWith("image/") && !mime.startsWith("video/"))) {
    mime = MIME[ext] || (isVid ? "video/mp4" : "image/png");
  }
  const file = new File([blob], withExt, { type: mime });

  if (typeof app.handleFile !== "function") throw new Error("handleFile unavailable");
  // file_button = 用户主动选择文件。图片→恢复内嵌原工作流；视频→官方建 LoadVideo 节点。
  await app.handleFile(file, "file_button");
  return { name: withExt };
}

/* ------------------------------------------------------------- disk state */

let folders = ["默认"];
let runs = [];
let currentFolder = "默认";
let galleryRoot = "";
let rootInputEl = null;
let rootStatusEl = null;

try {
  const saved = localStorage.getItem(FOLDER_KEY);
  if (saved) currentFolder = saved;
} catch (_) {}

async function apiFetch(path, options) {
  const res = await api.fetchApi(path, options);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

function jsonPost(path, body) {
  return apiFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
}

async function loadState() {
  const data = await apiFetch("/time-image/gallery/state");
  folders = Array.isArray(data.folders) && data.folders.length ? data.folders : ["默认"];
  runs = Array.isArray(data.runs) ? data.runs : [];
  galleryRoot = typeof data.root === "string" ? data.root : "";
  // Do not overwrite what the user is typing in the path box.
  if (rootInputEl && document.activeElement !== rootInputEl) {
    rootInputEl.value = galleryRoot;
    rootInputEl.title = galleryRoot;
  }
  if (currentFolder !== "全部" && currentFolder !== FAV_KEY && !folders.includes(currentFolder)) {
    currentFolder = folders[0];
  }
}

async function setGalleryRoot(value) {
  const t = T[lang()];
  try {
    const data = await jsonPost("/time-image/gallery/root", { root: value });
    galleryRoot = typeof data.root === "string" ? data.root : "";
    if (rootInputEl) { rootInputEl.value = galleryRoot; rootInputEl.title = galleryRoot; }
    if (rootStatusEl) rootStatusEl.textContent = t.rootOk.replace("{path}", galleryRoot);
    await refresh();
    return true;
  } catch (_) {
    if (rootStatusEl) rootStatusEl.textContent = t.rootFail;
    return false;
  }
}

/* --------------------------------------------------------------- node type */

function findNodeById(id) {
  if (id == null) return null;
  try {
    const g = app.graph;
    if (g?.getNodeById) {
      const n = g.getNodeById(id);
      if (n) return n;
    }
  } catch (_) {}
  try {
    for (const n of app.graph?._nodes ?? []) {
      if (String(n.id) === String(id)) return n;
    }
  } catch (_) {}
  return null;
}

function samplerLabelOf(node, depth = 0) {
  if (!node || depth > 4) return null;
  const cls = node.comfyClass || node.type || "";
  if (/sampler/i.test(String(cls))) return cls;
  const containers = [node.subgraph, node.graph, node._subgraph, node.subgraphInstance];
  for (const c of containers) {
    const kids = c?.nodes || c?._nodes || c?.graph?.nodes || [];
    for (const kid of kids) {
      const hit = samplerLabelOf(kid, depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

function normalizeNodeId(detail) {
  if (detail == null) return null;
  if (typeof detail === "string" || typeof detail === "number") return String(detail);
  if (typeof detail === "object") {
    if (detail.node != null) return String(detail.node);
    if (detail.display_node != null) return String(detail.display_node);
  }
  return null;
}

/* ------------------------------------------------------------ run tracking */

// The API-format prompt submitted to the backend is the most reliable source
// of "node id -> class_type": it already has subgraphs flattened into their
// real execution ids, unlike the canvas graph lookup which fails for nodes
// inside subgraphs / under the Vue (Nodes 2.0) frontend.
let submittedNodeTypes = {};

function capturePrompt(promptObj) {
  if (!promptObj || typeof promptObj !== "object") return;
  const map = {};
  for (const id of Object.keys(promptObj)) {
    const def = promptObj[id];
    if (def && typeof def === "object" && typeof def.class_type === "string") {
      map[String(id)] = def.class_type;
    }
  }
  submittedNodeTypes = map;
}

function installPromptCapture() {
  const original = api.queuePrompt;
  if (typeof original !== "function") return;
  api.queuePrompt = function (...args) {
    // New frontend: queuePrompt(number, { output, workflow }, options?)
    // Old frontend: queuePrompt(number, batchCount, prompt)
    const a1 = args[1];
    const a2 = args[2];
    if (a1 && typeof a1 === "object" && (a1.output || a1.prompt)) {
      capturePrompt(a1.output || a1.prompt);
    } else if (a2 && typeof a2 === "object") {
      capturePrompt(a2);
    }
    return original.apply(this, args);
  };
}

let currentRun = null;

function newRun(promptId) {
  return {
    promptId: promptId || "",
    startPerf: performance.now(),
    images: [],
    samplers: [],
    nodeTypes: { ...submittedNodeTypes },
    progressNodes: new Set(),
    lastNode: null,
    lastNodeStart: performance.now(),
    closed: false,
  };
}

function samplerNameFor(run, id) {
  if (id == null) return null;
  const key = String(id);
  const fromPrompt = (run?.nodeTypes && run.nodeTypes[key]) || submittedNodeTypes[key];
  if (fromPrompt) return /sampler/i.test(fromPrompt) ? fromPrompt : null;
  // ComfyUI only emits "progress" while a sampler is actually running.
  if (run?.progressNodes?.has(id)) return "Sampler";
  // Last resort for classic graphs: search the canvas (incl. subgraphs).
  return samplerLabelOf(findNodeById(id));
}

function settleNode(run, now) {
  if (!run || run.lastNode == null) return;
  const label = samplerNameFor(run, run.lastNode);
  if (label) {
    run.samplers.push({ name: label, ms: Math.round(now - run.lastNodeStart) });
  }
  run.lastNode = null;
}

async function finishRun() {
  if (!currentRun || currentRun.closed) return;
  const run = currentRun;
  currentRun = null;
  settleNode(run, performance.now());
  run.closed = true;
  if (!run.images.length) return;

  const totalMs = Math.round(performance.now() - run.startPerf);
  const folder = (currentFolder === "全部" || currentFolder === FAV_KEY) ? "默认" : currentFolder;
  try {
    const data = await jsonPost("/time-image/gallery/record", {
      folder,
      time: Date.now(),
      totalMs,
      samplers: run.samplers,
      images: run.images,
    });
    if (data?.run) {
      runs.unshift(data.run);
      if (currentFolder === "全部" || currentFolder === folder) renderGallery();
    }
  } catch (_) {
    // Keep the run locally for this session if the backend is unavailable.
    runs.unshift({
      id: "local_" + Date.now(),
      folder, time: Date.now(), totalMs,
      samplers: run.samplers,
      images: run.images.map((img) => ({ ...img, thumb: "", full: "", filename: img.filename })),
    });
    renderGallery();
  }
}

function installListeners() {
  api.addEventListener("execution_start", ({ detail }) => {
    currentRun = newRun(detail?.prompt_id);
  });

  api.addEventListener("executing", ({ detail }) => {
    const id = normalizeNodeId(detail);
    if (!currentRun) currentRun = newRun();
    const now = performance.now();
    settleNode(currentRun, now);
    if (id == null) {
      finishRun();
    } else {
      currentRun.lastNode = id;
      currentRun.lastNodeStart = now;
    }
  });

  // KSamplers emit "progress" events; use that as a positive signal that a
  // node is a sampler even when its class_type is unavailable from the graph.
  api.addEventListener("progress", ({ detail }) => {
    if (!currentRun) return;
    const raw = detail && typeof detail === "object"
      ? (detail.display_node ?? detail.node)
      : detail;
    const id = normalizeNodeId(raw);
    if (id != null) currentRun.progressNodes.add(id);
  });

  api.addEventListener("executed", ({ detail }) => {
    if (!currentRun) currentRun = newRun(detail?.prompt_id);
    const output = detail?.output || {};
    const excludePreview = getExcludePreview();
    for (const key of Object.keys(output)) {
      const value = output[key];
      if (!Array.isArray(value)) continue;
      for (const item of value) {
        if (item && item.filename) {
          const kind = String(item.type || "output");
          // ComfyUI's "Preview Image" (预览图像) node saves to the temp folder
          // with type="temp". Those are throwaway previews — a workflow with
          // several of them floods the gallery. Only collect real saved
          // images (type="output") by default; the setting can re-enable them.
          if (excludePreview && kind === "temp") continue;
          currentRun.images.push({
            filename: String(item.filename),
            subfolder: String(item.subfolder || ""),
            type: kind,
          });
        }
      }
    }
  });

  for (const event of ["execution_success", "execution_error", "execution_interrupted"]) {
    api.addEventListener(event, () => { if (currentRun) finishRun(); });
  }
}

/* ---------------------------------------------------------------------- UI */

let button = null;
let modal = null;
let modalBody = null;
let sideBody = null;
let metaEl = null;
let lightbox = null;
let uiReady = false;
let drag = null;

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.class) node.className = opts.class;
  if (opts.text != null) node.textContent = opts.text;
  if (opts.title) node.title = opts.title;
  // NOTE: <img> needs its address set as a property so the browser resolves
  // the relative "./view?..." URL. Dropping these used to render blank boxes.
  if (opts.src != null) node.src = opts.src;
  if (opts.alt != null) node.alt = opts.alt;
  if (opts.type != null) node.type = opts.type;
  if (opts.value != null) node.value = opts.value;
  if (opts.placeholder != null) node.placeholder = opts.placeholder;
  if (opts.style) node.setAttribute("style", opts.style);
  if (opts.onClick) node.addEventListener("click", opts.onClick);
  if (opts.onError) node.addEventListener("error", opts.onError);
  for (const child of children) node.appendChild(child);
  return node;
}

function ensureStyles() {
  if (document.getElementById("time-image-gallery-style")) return;
  const style = document.createElement("style");
  style.id = "time-image-gallery-style";
  style.textContent = `
    /* ---- palette: cool deep-teal + acrylic / mica frosted glass ---- */
    :root{
      /* 背景四级 */
      --tig-bg:#1A2221;          /* 主背景 深灰青豆沙 */
      --tig-panel:#212B2A;       /* 一级面板/侧边栏/顶栏 深青灰 */
      --tig-card:#273332;        /* 二级面板/卡片 青豆沙灰 */
      --tig-float:#2C3938;       /* 悬浮面板 浅一层青灰 */
      /* 主色 */
      --tig-pri:#5FA8A6;         /* 主色 雾湖蓝 */
      --tig-pri-hover:#6DBABA;   /* 主色 hover 清亮青蓝 */
      --tig-pri-active:#4F9593;  /* 主色 active 深蓝青 */
      --tig-accent:#7FA99B;      /* 强调色 灰青绿 */
      /* 文字 */
      --tig-text:#E6EFEF;        /* 文字主色 浅青白 */
      --tig-dim:#B9C7C6;         /* 文字次要 灰青白 */
      --tig-disabled:#7F8F8E;    /* 文字禁用 深灰青 */
      /* 描边 */
      --tig-bd:#354443;          /* 边框 淡青灰 */
      --tig-bd-hover:#455C5B;    /* 边框 hover 雾青蓝 */
      --tig-div:#2F3C3B;         /* 分割线 极深青灰 */
      /* 语义色 */
      --tig-ok:#8BBFA6;          /* 成功 低饱和青绿 */
      --tig-warn:#C9A47B;        /* 警告 低饱和暖橙 */
      --tig-err:#C08484;         /* 错误 低饱和豆沙红 */
      --tig-info:#8FA6B8;        /* 信息 低饱和蓝灰 */
      /* 兼容旧变量（磨砂半透明版本） */
      --tig-sage:var(--tig-pri);
      --tig-sage-deep:var(--tig-pri-active);
      --tig-sage-soft:var(--tig-text);
      --tig-sage-glow:rgba(95,168,166,.42);
      --tig-glass:rgba(33,43,42,.86);      /* 一级面板 */
      --tig-glass-2:rgba(39,51,50,.72);    /* 卡片 */
      --tig-float-a:rgba(44,57,56,.90);    /* 悬浮面板 半透明 */
      --tig-glass-3:rgba(26,34,33,.60);    /* 主背景半透明 */
      --tig-page:rgba(26,34,33,.58);       /* 主背景 over acrylic */
      --tig-line:var(--tig-div);
      --tig-line-str:var(--tig-bd);
      --tig-shadow:0 18px 60px rgba(0,0,0,.5),0 2px 10px rgba(0,0,0,.3);
      --tig-blur:blur(30px) saturate(140%);
    }
    .tig-glass{background:var(--tig-glass);border:1px solid var(--tig-line-str);
      -webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      box-shadow:var(--tig-shadow),inset 0 1px 0 rgba(255,255,255,.10)}
    .tig-btn{position:fixed;right:18px;bottom:18px;width:54px;height:54px;border-radius:50%;
      background:linear-gradient(145deg,var(--tig-sage),var(--tig-sage-deep));color:#fff;
      border:2px solid rgba(230,239,239,.82);box-shadow:0 6px 22px var(--tig-sage-glow),0 4px 16px rgba(0,0,0,.45);
      font:700 24px/1 "Segoe UI",Arial,sans-serif;letter-spacing:0;cursor:grab;z-index:2147483000;
      display:flex;align-items:center;justify-content:center;user-select:none;touch-action:none}
    .tig-btn:active{cursor:grabbing}
    .tig-btn:hover{background:linear-gradient(145deg,var(--tig-sage-deep),var(--tig-sage));transform:scale(1.05)}
    .tig-overlay{position:fixed;inset:0;background:rgba(26,34,33,.62);z-index:2147483100;
      -webkit-backdrop-filter:blur(14px) saturate(145%);backdrop-filter:blur(14px) saturate(145%);
      display:flex;align-items:center;justify-content:center}
    .tig-panel{width:min(1540px,97vw);height:min(1080px,96vh);
      color:var(--tig-text);border-radius:16px;
      background:var(--tig-page);
      border:1px solid var(--tig-line-str);
      -webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      box-shadow:var(--tig-shadow),inset 0 1px 0 rgba(255,255,255,.10);
      display:flex;flex-direction:column;overflow:hidden;
      font-family:var(--font-family,sans-serif)}
    .tig-head{display:flex;align-items:center;gap:12px;padding:12px 16px;
      border-bottom:1px solid var(--tig-div);
      background:var(--tig-panel)}
    .tig-title{font-size:16px;font-weight:700;flex:1;color:var(--tig-sage-soft);letter-spacing:.5px}
    .tig-meta{font-size:12px;opacity:.82;color:var(--tig-sage-soft)}
    .tig-btn-sm{background:var(--tig-glass-2);color:var(--tig-text);
      border:1px solid var(--tig-line-str);border-radius:7px;padding:5px 12px;cursor:pointer;font-size:12px;
      -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);transition:background .15s,border-color .15s}
    .tig-btn-sm:hover{background:var(--tig-sage-deep);border-color:var(--tig-sage-soft);color:#fff}
    .tig-content{flex:1;display:flex;min-height:0}
    .tig-side{width:232px;flex-shrink:0;border-right:1px solid var(--tig-div);
      display:flex;flex-direction:column;background:var(--tig-panel);
      -webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
    .tig-sidehead{padding:10px 12px;font-size:12px;font-weight:700;color:var(--tig-sage-soft);
      border-bottom:1px solid var(--tig-line);display:flex;align-items:center;gap:8px}
    .tig-sidehead span{flex:1}
    .tig-folders{flex:1;overflow:auto;padding:8px}
    .tig-folder{display:flex;align-items:center;gap:6px;padding:7px 9px;border-radius:7px;
      cursor:pointer;font-size:13px;margin-bottom:3px;border:1px solid transparent;transition:background .15s}
    .tig-folder:hover{background:rgba(95,168,166,.14)}
    .tig-folder.active{background:var(--tig-pri);
      border:1px solid var(--tig-pri-hover);color:#fff;box-shadow:0 2px 10px rgba(95,168,166,.35)}
    .tig-folder.tig-fav{color:var(--tig-err);font-weight:700}
    .tig-folder.tig-fav.active{background:var(--tig-err);border:1px solid var(--tig-err);color:#fff}
    .tig-folder .tig-fname{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tig-folder .tig-fcount{font-size:11px;opacity:.65}
    .tig-fdel{border:none;background:transparent;color:var(--tig-err);font-size:14px;cursor:pointer;
      padding:0 3px;line-height:1;opacity:.55}
    .tig-fdel:hover{opacity:1}
    .tig-sidefoot{padding:8px;border-top:1px solid var(--tig-line);display:flex;gap:6px}
    .tig-sidefoot .tig-btn-sm{flex:1;padding:6px 4px}
    .tig-root{padding:9px 8px;border-top:1px solid var(--tig-line);
      display:flex;flex-direction:column;gap:6px}
    .tig-root-label{font-size:11px;opacity:.75}
    .tig-root-input{width:100%;box-sizing:border-box;background:var(--tig-glass-2);
      color:var(--tig-text);border:1px solid var(--tig-line-str);border-radius:6px;
      padding:5px 6px;font-size:11px;font-family:var(--font-family,sans-serif)}
    .tig-root-btns{display:flex;gap:6px}
    .tig-root-btns .tig-btn-sm{flex:1;padding:5px 4px}
    .tig-root-status{font-size:10px;opacity:.65;line-height:1.35;word-break:break-all;min-height:14px}
    .tig-main{flex:1;display:flex;flex-direction:column;min-width:0;
      background:var(--tig-bg)}
    .tig-body{flex:1;overflow:auto;padding:14px 16px}
    .tig-empty{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
      gap:8px;opacity:.75;text-align:center}
    .tig-empty b{font-size:18px;color:var(--tig-sage-soft)}
    .tig-run{border:1px solid var(--tig-bd);border-radius:12px;margin-bottom:14px;overflow:hidden;
      background:var(--tig-card);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}
    .tig-runhead{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;padding:9px 12px;font-size:12px;
      background:linear-gradient(90deg,rgba(95,168,166,.26),rgba(127,169,155,.08) 65%,rgba(95,168,166,.14));border-bottom:1px solid var(--tig-div)}
    .tig-runhead .tig-k{opacity:.72}
    .tig-actions{margin-left:auto;display:flex;align-items:center;gap:8px}
    .tig-select{background:var(--tig-glass-2);color:var(--tig-text);
      border:1px solid var(--tig-line-str);border-radius:6px;padding:3px 6px;font-size:12px;max-width:130px}
    .tig-runinfo{display:flex;flex-wrap:wrap;align-items:center;gap:5px 16px;padding:7px 12px;
      font-size:12px;border-bottom:1px solid var(--tig-div);background:rgba(127,169,155,.07);min-height:19px}
    .tig-info-item{display:flex;align-items:baseline;gap:6px;min-width:0}
    .tig-rname{color:var(--tig-sage-soft);font-weight:600;max-width:420px;overflow:hidden;
      text-overflow:ellipsis;white-space:nowrap}
    .tig-rnote{color:var(--tig-dim);max-width:520px;overflow:hidden;text-overflow:ellipsis;
      white-space:nowrap;font-style:italic}
    .tig-iedit{cursor:text;border-bottom:1px dashed transparent;border-radius:3px;padding:1px 3px;
      transition:background .15s,border-color .15s}
    .tig-iedit:hover{background:rgba(95,168,166,.20);border-bottom-color:var(--tig-pri)}
    .tig-note-empty{opacity:.55;font-style:normal}
    .tig-inline-input{font:inherit;color:var(--tig-text);background:var(--tig-glass-2);
      border:1px solid var(--tig-sage);border-radius:4px;padding:1px 6px;outline:none;
      min-width:140px;max-width:min(420px,60vw)}
    .tig-grid{display:flex;flex-wrap:wrap;gap:10px;padding:12px}
    .tig-thumb{width:172px;height:172px;border-radius:9px;overflow:hidden;cursor:zoom-in;
      background:var(--tig-card);border:1px solid var(--tig-bd);position:relative;
      transition:border-color .15s,box-shadow .15s,transform .15s}
    .tig-thumb img{width:100%;height:100%;object-fit:cover;display:block}
    .tig-thumb:hover{border-color:var(--tig-sage);transform:translateY(-2px)}
    .tig-thumb.active{border-color:var(--tig-sage-soft);
      box-shadow:0 0 0 2px var(--tig-sage-glow),0 6px 18px rgba(0,0,0,.4)}
    /* top-left: edit (✎) + heart; top-right: delete (✕) */
    .tig-heart{position:absolute;top:5px;left:34px;width:28px;height:28px;border:none;border-radius:50%;
      background:rgba(0,0,0,.45);color:#fff;font-size:17px;line-height:28px;text-align:center;
      cursor:pointer;padding:0;z-index:3;transition:transform .12s,background .12s}
    .tig-heart:hover{transform:scale(1.12);background:rgba(0,0,0,.65)}
    .tig-heart.on{color:var(--tig-err);background:rgba(230,239,239,.92)}
    .tig-del{position:absolute;top:5px;right:5px;width:26px;height:26px;border:none;border-radius:6px;
      background:rgba(0,0,0,.45);color:#fff;font-size:15px;line-height:26px;text-align:center;
      cursor:pointer;padding:0;z-index:3;opacity:.8;transition:transform .12s,background .12s}
    .tig-del:hover{transform:scale(1.1);background:var(--tig-err);opacity:1}
    .tig-fallback{width:100%;height:100%;display:flex;align-items:center;justify-content:center;
      font-size:11px;opacity:.6;text-align:center;padding:8px;box-sizing:border-box}
    .tig-lb{position:fixed;inset:0;background:rgba(26,34,33,.96);z-index:2147483200;
      -webkit-backdrop-filter:blur(14px) saturate(150%);backdrop-filter:blur(14px) saturate(150%);
      display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;
      padding:16px;box-sizing:border-box}
    .tig-lbstage{flex:1;width:100%;min-height:0;position:relative;overflow:hidden;
      cursor:grab;touch-action:none;user-select:none}
    .tig-lbstage:active{cursor:grabbing}
    .tig-lbimg{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;max-height:none;
      border-radius:6px;user-select:none;-webkit-user-drag:none;box-shadow:0 8px 36px rgba(0,0,0,.55)}
    .tig-lbinfo{color:var(--tig-text);font-size:13px;background:var(--tig-float-a);padding:10px 16px;border-radius:10px;
      border:1px solid var(--tig-line-str);-webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      max-width:94vw;text-align:center;line-height:1.7;flex-shrink:0}
    .tig-lbinfo b{color:var(--tig-sage-soft)}
    .tig-lbhint{color:var(--tig-text);font-size:12px;opacity:.9;text-align:center;flex-shrink:0}
    .tig-lbhint b{color:var(--tig-sage-soft);font-variant-numeric:tabular-nums}
    /* video badge on thumbnails */
    .tig-vbadge{position:absolute;left:6px;bottom:6px;z-index:2;background:rgba(0,0,0,.6);
      color:#fff;border-radius:5px;padding:2px 6px;font-size:11px;line-height:1.3;pointer-events:none}
    /* video element in lightbox — centred inside the stage, same visual area
       as a fitted image. max-w/h keep it fully visible with its controls. */
    .tig-lbvideo{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
      max-width:96%;max-height:96%;border-radius:4px;background:#000;
      box-shadow:0 6px 30px rgba(0,0,0,.5)}
    /* lightbox nav arrows + A/B toolbar */
    .tig-lbnav{position:absolute;top:50%;transform:translateY(-50%);z-index:5;width:46px;height:70px;
      border:1px solid var(--tig-bd);border-radius:11px;background:var(--tig-float-a);
      -webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      color:var(--tig-sage-soft);font-size:26px;line-height:70px;text-align:center;cursor:pointer;user-select:none}
    .tig-lbnav:hover{background:var(--tig-sage-deep);color:#fff}
    .tig-lbnav.prev{left:14px}
    .tig-lbnav.next{right:14px}
    .tig-lbtools{display:flex;gap:8px;flex-shrink:0;flex-wrap:wrap;justify-content:center}
    .tig-lbtools button{background:var(--tig-float-a);color:var(--tig-text);border:1px solid var(--tig-bd);
      border-radius:8px;padding:6px 14px;font-size:12px;cursor:pointer;
      -webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
    .tig-lbtools button:hover{background:var(--tig-sage-deep);border-color:var(--tig-sage-soft);color:#fff}
    .tig-lbtools button.on{border-color:var(--tig-sage);color:var(--tig-sage-soft);background:var(--tig-glass-2)}
    /* A/B 已选中的激活态：实心色块 + 加粗 + 发光 + 勾选，一眼可辨。A 蓝 / B 橙，与对比视图标签配色一致 */
    .tig-lbtools button.tig-slot-a.on{background:var(--tig-info);color:#101a22;border-color:#bcd0e2;
      font-weight:800;box-shadow:0 0 0 2px rgba(143,166,184,.45),0 4px 16px rgba(143,166,184,.45);transform:translateY(-1px)}
    .tig-lbtools button.tig-slot-b.on{background:var(--tig-warn);color:#1A2221;border-color:#e2c49d;
      font-weight:800;box-shadow:0 0 0 2px rgba(201,164,123,.45),0 4px 16px rgba(201,164,123,.45);transform:translateY(-1px)}
    .tig-lbtools button.tig-slot-a.on::before,.tig-lbtools button.tig-slot-b.on::before{content:"✓ ";font-weight:900;margin-right:2px}
    .tig-lbtools button.tig-slot-a.on:hover,.tig-lbtools button.tig-slot-b.on:hover{filter:brightness(1.08);color:#101a22}
    /* 发送到加载图像节点：醒目的橙色，区别于其它工具按钮 */
    .tig-lbtools button.tig-send{background:var(--tig-warn);color:#1A2221;
      border-color:var(--tig-warn);font-weight:700;box-shadow:0 4px 14px rgba(201,164,123,.30)}
    .tig-lbtools button.tig-send:hover{background:#d9b48f;border-color:#d9b48f;color:#1A2221}
    /* 打开为工作流：主色青蓝，和橙色发送按钮区分 */
    .tig-lbtools button.tig-workflow{background:var(--tig-pri);color:#0f2320;
      border-color:var(--tig-pri-hover);font-weight:700;box-shadow:0 4px 14px rgba(95,168,166,.30)}
    .tig-lbtools button.tig-workflow:hover{background:var(--tig-pri-hover);border-color:var(--tig-pri-hover);color:#0f2320}
    /* 发送/打开成功后的短暂状态反馈：就地变色，不弹窗 */
    .tig-lbtools button.tig-done{background:var(--tig-ok)!important;color:#0f2320!important;
      border-color:var(--tig-ok)!important;box-shadow:0 4px 14px rgba(139,191,166,.35)!important;opacity:1!important}
    .tig-lbtools button.tig-fail{background:var(--tig-err)!important;color:#fff!important;
      border-color:var(--tig-err)!important}
    /* A/B compare overlay */
    .tig-cmp{position:fixed;inset:0;background:rgba(26,34,33,.97);z-index:2147483300;display:flex;flex-direction:column;
      -webkit-backdrop-filter:blur(18px) saturate(150%);backdrop-filter:blur(18px) saturate(150%);
      color:var(--tig-text);font-family:var(--font-family,sans-serif)}
    .tig-cmpbar{display:flex;align-items:center;gap:10px;padding:10px 16px;background:var(--tig-float-a);
      -webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      border-bottom:1px solid var(--tig-line-str);flex-wrap:wrap}
    .tig-cmpbar .tig-cmptitle{font-weight:700;font-size:14px;margin-right:6px;color:var(--tig-sage-soft)}
    .tig-cmpbar button{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:7px;padding:6px 12px;font-size:12px;cursor:pointer}
    .tig-cmpbar button:hover{background:var(--tig-sage);border-color:var(--tig-sage-deep);color:#fff}
    .tig-cmpbar button.on{color:#fff;background:var(--tig-sage);border-color:var(--tig-sage-deep)}
    .tig-cmpbar .tig-cmpspacer{flex:1}
    .tig-cmpstage{flex:1;position:relative;overflow:hidden;min-height:0;touch-action:none}
    .tig-cmppane{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden}
    .tig-cmppane img,.tig-cmppane video{max-width:100%;max-height:100%;object-fit:contain}
    .tig-cmppane.top{pointer-events:none}
    .tig-cmpdivider{position:absolute;top:0;bottom:0;width:2px;background:var(--tig-sage);
      box-shadow:0 0 10px var(--tig-sage-glow);cursor:ew-resize;z-index:4}
    .tig-cmpdivider:before{content:"↔";position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);
      width:34px;height:34px;border-radius:50%;background:var(--tig-pri);color:#1A2221;font-size:18px;
      font-weight:700;line-height:34px;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.6)}
    .tig-cmptag{position:absolute;top:14px;z-index:5;background:var(--tig-float-a);color:var(--tig-text);
      border:1px solid var(--tig-line-str);-webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      border-radius:7px;padding:4px 12px;font-size:13px;font-weight:700;pointer-events:none}
    .tig-cmptag.a{left:14px;border:1px solid var(--tig-info)}
    .tig-cmptag.b{right:14px;border:1px solid var(--tig-warn)}
    .tig-cmphint{text-align:center;font-size:12px;color:var(--tig-dim);padding:8px;background:var(--tig-float-a);border-top:1px solid var(--tig-bd)}
    /* horizontal / vertical: both media fully visible, divider resizable (default 50/50) */
    .tig-cmpstage.horizontal{display:flex;flex-direction:row}
    .tig-cmpstage.vertical{display:flex;flex-direction:column}
    .tig-cmpstage.horizontal .tig-cmppane,
    .tig-cmpstage.vertical .tig-cmppane{position:relative;flex:0 0 auto;clip-path:none!important;pointer-events:auto}
    .tig-cmpstage.horizontal .tig-cmppane{height:100%!important}
    .tig-cmpstage.vertical .tig-cmppane{width:100%!important}
    .tig-cmpstage.horizontal .tig-cmpdivider{width:3px;cursor:ew-resize}
    .tig-cmpstage.vertical .tig-cmpdivider{left:0;right:0;top:auto;bottom:auto;width:auto;height:3px;cursor:ns-resize}
    .tig-cmpstage.vertical .tig-cmpdivider:before{content:"↕"}
    /* empty slot placeholder + local-file drop overlay */
    .tig-cmpempty{width:100%;height:100%;display:flex;align-items:center;justify-content:center;
      text-align:center;padding:24px;box-sizing:border-box;color:var(--tig-dim);font-size:14px;line-height:1.8}
    .tig-cmpempty:before{content:"＋";display:block;font-size:46px;line-height:1;color:var(--tig-sage);margin-bottom:14px}
    .tig-cmpdivider-v{width:1px;height:22px;background:var(--tig-line-str);margin:0 2px}
    .tig-cmpdrop{position:fixed;inset:0;z-index:2;display:none;align-items:center;justify-content:center;
      background:rgba(95,168,166,.34);border:3px dashed var(--tig-pri-hover);color:#fff;font-size:18px;font-weight:700;
      -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);
      pointer-events:none;text-align:center}
    /* per-image name / note tags + annotate editor */
    .tig-nametag{position:absolute;top:5px;left:5px;z-index:2;max-width:130px;overflow:hidden;
      text-overflow:ellipsis;white-space:nowrap;background:rgba(44,57,56,.80);color:var(--tig-text);
      border:1px solid var(--tig-line);border-radius:6px;padding:2px 6px;font-size:11px;line-height:1.4;pointer-events:none}
    .tig-notetag{position:absolute;left:5px;right:5px;bottom:5px;z-index:2;overflow:hidden;
      display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;
      background:rgba(44,57,56,.76);color:var(--tig-text);border-radius:6px;padding:2px 6px;
      font-size:10px;line-height:1.35;pointer-events:none;word-break:break-all}
    .tig-editbtn{position:absolute;top:5px;left:5px;z-index:3;width:26px;height:26px;border:none;
      border-radius:6px;background:rgba(44,57,56,.78);color:#fff;font-size:14px;line-height:26px;
      text-align:center;cursor:pointer;padding:0;opacity:.85}
    .tig-editbtn:hover{opacity:1;background:var(--tig-sage-deep)}
    .tig-ann-overlay{position:fixed;inset:0;background:rgba(26,34,33,.70);z-index:2147483400;
      -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
      display:flex;align-items:center;justify-content:center;padding:16px}
    .tig-ann-box{width:min(420px,94vw);background:var(--tig-float);color:var(--tig-text);
      border:1px solid var(--tig-line-str);border-radius:14px;padding:18px 20px;
      -webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      box-shadow:var(--tig-shadow),inset 0 1px 0 rgba(255,255,255,.08);font-family:var(--font-family,sans-serif)}
    .tig-ann-title{font-size:15px;font-weight:700;margin-bottom:4px;color:var(--tig-sage-soft)}
    .tig-ann-file{font-size:11px;opacity:.6;margin-bottom:14px;word-break:break-all}
    .tig-ann-label{display:block;font-size:12px;opacity:.85;margin:10px 0 5px}
    .tig-ann-input{width:100%;box-sizing:border-box;background:var(--tig-glass-2);
      color:var(--tig-text);border:1px solid var(--tig-line-str);border-radius:7px;
      padding:8px 10px;font-size:13px;font-family:var(--font-family,sans-serif)}
    textarea.tig-ann-input{min-height:82px;resize:vertical;line-height:1.5}
    .tig-ann-btns{display:flex;justify-content:flex-end;gap:8px;margin-top:18px}
    .tig-ann-btns button{background:var(--tig-glass-2);color:var(--tig-text);
      border:1px solid var(--tig-line-str);border-radius:7px;padding:7px 16px;
      font-size:12px;cursor:pointer}
    .tig-ann-btns .tig-ann-save{background:linear-gradient(145deg,var(--tig-sage),var(--tig-sage-deep));border-color:var(--tig-sage-soft);color:#fff}
    .tig-lbmeta{color:var(--tig-sage-soft)}
  `;
  document.head.appendChild(style);
}

function getEnabled() {
  try {
    const v = app.extensionManager?.setting?.get?.(SETTING_ID);
    if (v !== undefined) return !!v;
  } catch (_) {}
  try {
    const v = app.ui?.settings?.getSettingValue?.(SETTING_ID);
    if (v !== undefined) return !!v;
  } catch (_) {}
  return false;
}

function getExcludePreview() {
  try {
    const v = app.extensionManager?.setting?.get?.(EXCLUDE_PREVIEW_ID);
    if (v !== undefined) return v !== false;
  } catch (_) {}
  try {
    const v = app.ui?.settings?.getSettingValue?.(EXCLUDE_PREVIEW_ID);
    if (v !== undefined) return v !== false;
  } catch (_) {}
  return true; // default: skip PreviewImage ("预览图像") outputs
}

function applyEnabled(on) {
  if (button) button.style.display = on ? "flex" : "none";
  if (!on && modal && modal.isConnected) modal.remove();
}

/* ----------------------------------------------------------- button drag */

function loadButtonPos() {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) return p;
    }
  } catch (_) {}
  return null;
}

function applyButtonPos() {
  if (!button) return;
  const p = loadButtonPos();
  if (p) {
    button.style.left = `${p.x}px`;
    button.style.top = `${p.y}px`;
    button.style.right = "auto";
    button.style.bottom = "auto";
  }
}

function installDrag() {
  if (!button || drag) return;
  button.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    const rect = button.getBoundingClientRect();
    drag = {
      id: e.pointerId,
      startX: e.clientX, startY: e.clientY,
      originX: rect.left, originY: rect.top,
      x: rect.left, y: rect.top, moved: false,
    };
    try { button.setPointerCapture(e.pointerId); } catch (_) {}
    e.preventDefault();
  });
  button.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    drag.moved = true;
    const maxX = Math.max(0, window.innerWidth - 54);
    const maxY = Math.max(0, window.innerHeight - 54);
    drag.x = Math.min(maxX, Math.max(0, drag.originX + dx));
    drag.y = Math.min(maxY, Math.max(0, drag.originY + dy));
    button.style.left = `${drag.x}px`;
    button.style.top = `${drag.y}px`;
    button.style.right = "auto";
    button.style.bottom = "auto";
  });
  const end = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const moved = drag.moved;
    const x = drag.x, y = drag.y;
    drag = null;
    try { button.releasePointerCapture(e.pointerId); } catch (_) {}
    if (moved) {
      try { localStorage.setItem(POS_KEY, JSON.stringify({ x, y })); } catch (_) {}
    } else {
      openModal();
    }
  };
  button.addEventListener("pointerup", end);
  button.addEventListener("pointercancel", end);
}

/* ------------------------------------------------------------ gallery UI */

/* ---- lightbox sequence, video detection and A/B compare state ---- */
let lightboxSeq = [];       // [{ image, run }] of the currently visible set
let lightboxAt = 0;
const compareSlots = { a: null, b: null };  // each { image, run }

function isVideoItem(image) {
  if (!image) return false;
  if (image.isVideo === true) return true;
  if (image.isVideo === false) return false;
  return /\.(mp4|webm|mov|mkv|avi|m4v|gif|ogv|ts|flv|wmv|mpg|mpeg)$/i
    .test(String(image.filename || ""));
}

// 可显示的条目：必须有缩略图，或者是视频。像 clip_00001.safetensors 这种
// 被误记进图像库的模型文件既没有缩略图也不是视频，直接隐藏，不占一个空格子。
function isDisplayable(image) {
  if (!image) return false;
  if (isVideoItem(image)) return true;
  return Boolean(image.thumb);
}

function flattenVisible() {
  const out = [];
  for (const run of visibleRuns()) {
    for (const image of (run.images || [])) out.push({ image, run });
  }
  return out;
}

function openLightbox(image, run) {
  lightboxSeq = flattenVisible();
  let found = -1;
  // 先按对象引用精确定位；引用对不上时（数据重载 / hover 切换活动图等）
  // 退而按 run id + filename 匹配，避免误判为「序列只有一张」而隐藏左右箭头。
  for (let i = 0; i < lightboxSeq.length; i++) {
    if (lightboxSeq[i].image === image) { found = i; break; }
  }
  if (found < 0) {
    const key = (im) => `${im?.run?.id || ""}\u0000${im?.image?.filename || im?.image?.name || ""}`;
    const want = key({ image, run });
    for (let i = 0; i < lightboxSeq.length; i++) {
      if (key(lightboxSeq[i]) === want) { found = i; break; }
    }
  }
  // 仍找不到（例如从收藏/搜索视图打开的图）：并入完整序列而非退化成单项，
  // 保证「上一个/下一个」始终可用。
  if (found < 0) { lightboxSeq.push({ image, run }); found = lightboxSeq.length - 1; }
  renderLightbox(found);
}

function navigateLightbox(delta) {
  if (!lightbox || !lightbox.isConnected || lightboxSeq.length < 1) return;
  const next = lightboxAt + delta;
  if (next < 0 || next >= lightboxSeq.length) return;
  renderLightbox(next);
}

function renderLightbox(index) {
  const t = T[lang()];
  if (lightbox && lightbox.isConnected) lightbox.remove();
  lightboxAt = index;
  const { image, run } = lightboxSeq[index];
  const video = isVideoItem(image);

  const infoBits = [];
  infoBits.push(`${t.total}: <b>${fmtTime(run.totalMs)}</b>`);
  if (Array.isArray(run.samplers) && run.samplers.length) {
    const samplers = run.samplers.map((s) => `${esc(s.name)} ${fmtTime(s.ms)}`).join(", ");
    infoBits.push(`${t.samplers}: <b>${samplers}</b>`);
  }
  infoBits.push(`${t.time}: ${new Date(run.time).toLocaleString()}`);
  // Show the custom display name instead of the raw filename once renamed.
  infoBits.push(`${t.image}: <b class="tig-lbmeta">${esc(image.name || image.filename)}</b>${video ? ` [${t.video}]` : ""}`);
  if (image.note) infoBits.push(`${t.note}: <b class="tig-lbmeta">${esc(image.note)}</b>`);
  const hasStoredSize = Number(image.width) > 0 && Number(image.height) > 0;
  const sizeText = hasStoredSize ? `${image.width} × ${image.height}` : "…";
  infoBits.push(`${t.resolution}: <b data-tig-res>${esc(sizeText)}</b>`);
  const info = el("div", { class: "tig-lbinfo" });
  info.innerHTML = infoBits.join(" &nbsp;·&nbsp; ");
  const resEl = info.querySelector("[data-tig-res]");

  const zoomEl = el("b", { text: "" });
  const hint = el("div", { class: "tig-lbhint" }, [
    el("span", { text: (video ? `${t.video} · ` : t.lbHint + " · ") }), zoomEl,
  ]);

  const src = image.full || image.thumb;
  const stage = el("div", { class: "tig-lbstage" });
  const prev = el("div", { class: "tig-lbnav prev", text: "‹", title: t.prev,
    onClick: (e) => { e.stopPropagation(); navigateLightbox(-1); } });
  const next = el("div", { class: "tig-lbnav next", text: "›", title: t.next,
    onClick: (e) => { e.stopPropagation(); navigateLightbox(1); } });
  if (lightboxSeq.length < 2) { prev.style.display = "none"; next.style.display = "none"; }

  const btnA = el("button", { class: "tig-slot-a", text: t.setA, title: t.setA });
  const btnB = el("button", { class: "tig-slot-b", text: t.setB, title: t.setB });
  const btnCmp = el("button", { text: t.compare, title: t.compare });
  if (compareSlots.a && compareSlots.a.image === image && compareSlots.a.run === run) btnA.classList.add("on");
  if (compareSlots.b && compareSlots.b.image === image && compareSlots.b.run === run) btnB.classList.add("on");
  const markA = () => { compareSlots.a = { image, run }; btnA.classList.add("on"); };
  const markB = () => { compareSlots.b = { image, run }; btnB.classList.add("on"); };
  btnA.addEventListener("click", (e) => { e.stopPropagation(); markA(); });
  btnB.addEventListener("click", (e) => { e.stopPropagation(); markB(); });
  btnCmp.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!compareSlots.a || !compareSlots.b) { alert(t.compareNeed); return; }
    openCompareView();
  });
  const btnEdit = el("button", { text: t.editInfo, title: t.editInfo });
  btnEdit.addEventListener("click", (e) => {
    e.stopPropagation();
    const original = runs.find((r) => r.id === run.id) || run;
    openAnnotate(image, original);
  });
  // 成功后按钮就地变成「已发送 ✓」并短暂高亮，不再弹窗打扰。
  const flashButton = (btn, doneText, ok) => {
    const base = btn.textContent;
    btn.textContent = doneText;
    btn.classList.toggle("tig-done", !!ok);
    btn.classList.toggle("tig-fail", !ok);
    setTimeout(() => {
      if (!btn.isConnected) return;
      btn.textContent = base;
      btn.classList.remove("tig-done", "tig-fail");
    }, 1800);
  };
  const btnSend = el("button", { class: "tig-send", text: t.sendToLoad, title: t.sendToLoadTip });
  btnSend.addEventListener("click", async (e) => {
    e.stopPropagation();
    if (btnSend.disabled) return;
    btnSend.disabled = true; btnSend.textContent = t.sendBusy;
    try {
      await sendToLoadImage(image);
      flashButton(btnSend, t.sendDone, true);
    } catch (err) {
      flashButton(btnSend, t.sendFail.replace("{msg}", err?.message || String(err)), false);
    } finally {
      btnSend.disabled = false;
    }
  });
  const btnWorkflow = el("button", { class: "tig-workflow", text: t.openWorkflow, title: t.openWorkflowTip });
  btnWorkflow.addEventListener("click", async (e) => {
    e.stopPropagation();
    if (btnWorkflow.disabled) return;
    btnWorkflow.disabled = true; btnWorkflow.textContent = t.openWorkflowBusy;
    try {
      await openAsWorkflow(image);
      // 新工作流会在新标签页打开，直接关掉灯箱让用户看到它。
      try { if (lightbox && lightbox.isConnected) lightbox.remove(); } catch (_) {}
    } catch (err) {
      flashButton(btnWorkflow, t.openWorkflowFail.replace("{msg}", err?.message || String(err)), false);
    } finally {
      btnWorkflow.disabled = false;
    }
  });
  const tools = el("div", { class: "tig-lbtools" }, [btnA, btnB, btnCmp, btnEdit, btnSend, btnWorkflow]);
  stage.appendChild(prev);
  stage.appendChild(next);

  const lb = el("div", { class: "tig-lb" }, [stage, info, tools, hint]);
  lightbox = lb;
  document.body.appendChild(lb);

  let closeFns = [];

  if (src) {
    if (video) {
      // Video: native controls + loop, centred; no canvas zoom/pan so the
      // control bar keeps working. Clicking the backdrop still closes.
      const vid = el("video", { class: "tig-lbvideo", src, title: image.name || image.filename });
      vid.controls = true;
      vid.loop = true;
      vid.playsInline = true;
      vid.addEventListener("loadedmetadata", () => {
        if (!hasStoredSize && vid.videoWidth && vid.videoHeight) {
          resEl.textContent = `${vid.videoWidth} × ${vid.videoHeight}`;
        }
      });
      vid.addEventListener("error", () => {
        vid.replaceWith(el("div", { class: "tig-fallback", text: t.noThumb,
          style: "width:100%;height:100%" }));
      });
      stage.appendChild(vid);
      stage.addEventListener("pointerdown", (e) => {
        if (e.target === stage) close();
      });
    } else {
      const img = el("img", { class: "tig-lbimg", src, title: image.name || image.filename });
      img.draggable = false;
      stage.appendChild(img);

      let fitScale = 1, scale = 1, tx = 0, ty = 0;
      let resSolved = hasStoredSize, pan = null, lastTap = 0;

      const apply = () => {
        img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
        zoomEl.textContent = Math.round(scale * 100) + "%";
      };
      const fit = () => {
        const iw = img.naturalWidth, ih = img.naturalHeight;
        if (!iw || !ih) return;
        const r = stage.getBoundingClientRect();
        if (!r.width || !r.height) return;
        fitScale = Math.min(r.width * 0.96 / iw, r.height * 0.94 / ih);
        scale = fitScale;
        tx = (r.width - iw * scale) / 2;
        ty = (r.height - ih * scale) / 2;
        apply();
      };
      const onReady = () => {
        if (!resSolved && img.naturalWidth && img.naturalHeight) {
          resEl.textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
          resSolved = true;
        }
        fit();
      };
      img.addEventListener("error", () => {
        if (image.thumb && image.thumb !== src && !img.dataset.tigFallback) {
          img.dataset.tigFallback = "1";
          img.src = image.thumb;
          if (!resSolved) { resEl.textContent = "—"; resSolved = true; }
        } else {
          img.replaceWith(el("div", { class: "tig-fallback", text: t.noThumb,
            style: "width:100%;height:100%" }));
          zoomEl.textContent = "—";
        }
      });
      if (img.complete && img.naturalWidth) onReady();
      else img.addEventListener("load", onReady);

      stage.addEventListener("wheel", (e) => {
        if (!img.isConnected) return;
        e.preventDefault();
        const r = stage.getBoundingClientRect();
        const px = e.clientX - r.left, py = e.clientY - r.top;
        const factor = Math.exp(-e.deltaY * 0.0018);
        const lower = Math.max(0.02, fitScale * 0.2);
        const upper = Math.max(8, fitScale * 8);
        const next = Math.min(upper, Math.max(lower, scale * factor));
        if (next === scale) return;
        const ix = (px - tx) / scale, iy = (py - ty) / scale;
        tx = px - ix * next; ty = py - iy * next;
        scale = next;
        apply();
      }, { passive: false });

      stage.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || e.target.closest(".tig-lbnav")) return;
        pan = { id: e.pointerId, sx: e.clientX, sy: e.clientY,
          ox: tx, oy: ty, moved: false, backdrop: e.target === stage };
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      });
      stage.addEventListener("pointermove", (e) => {
        if (!pan || pan.id !== e.pointerId) return;
        const dx = e.clientX - pan.sx, dy = e.clientY - pan.sy;
        if (Math.abs(dx) + Math.abs(dy) > 3) pan.moved = true;
        tx = pan.ox + dx; ty = pan.oy + dy;
        apply();
      });
      const endPan = (e) => {
        if (!pan || pan.id !== e.pointerId) return;
        const wasClick = !pan.moved;
        const shouldClose = wasClick && pan.backdrop;
        const onImage = wasClick && !pan.backdrop;
        pan = null;
        try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
        if (shouldClose) { close(); return; }
        if (onImage && img.isConnected) {
          const now = performance.now();
          if (now - lastTap < 350) { fit(); lastTap = 0; }
          else lastTap = now;
        }
      };
      stage.addEventListener("pointerup", endPan);
      stage.addEventListener("pointercancel", endPan);

      const onResize = () => { if (img.isConnected) fit(); };
      window.addEventListener("resize", onResize);
      closeFns.push(() => window.removeEventListener("resize", onResize));
    }
  } else {
    stage.appendChild(el("div", { class: "tig-fallback", text: t.noThumb,
      style: "width:100%;height:100%" }));
    zoomEl.textContent = "—";
  }

  function close() { lb.remove(); }
  const originalRemove = lb.remove.bind(lb);
  lb.remove = () => {
    for (const fn of closeFns) fn();
    if (lightbox === lb) lightbox = null;
    originalRemove();
  };
}

/* ---- A/B compare: image vs image, video vs video, or mixed ---- */
let cmpCtl = null;
const localUrls = new Set();   // blob URLs created from local files

function makeMedia(image, muted, emptyText) {
  if (!image) {
    return el("div", { class: "tig-cmpempty", text: emptyText || "" });
  }
  if (isVideoItem(image)) {
    const v = el("video", { src: image.full || image.thumb, title: image.name || image.filename });
    // loop=false：短视频播完停在最后一帧等待长视频，不循环回开头。
    v.controls = true; v.loop = false; v.playsInline = true; v.muted = !!muted;
    return v;
  }
  return el("img", { src: image.full || image.thumb, title: image.name || image.filename });
}

function isLocalMediaFile(file) {
  if (!file) return false;
  return file.type.startsWith("image/") || file.type.startsWith("video/") ||
    /\.(mp4|webm|mov|mkv|avi|m4v|gif|ogv|ts|flv|wmv|mpg|mpeg|png|jpe?g|webp|bmp|gif|svg|avif)$/i
      .test(String(file.name || ""));
}

function revokeLocalSlot(slot) {
  const s = compareSlots[slot];
  const url = s && s.image && s.image._localUrl;
  if (url && localUrls.has(url)) {
    try { URL.revokeObjectURL(url); } catch (_) {}
    localUrls.delete(url);
  }
}

// Fill A/B slots from local files. First file goes to targetSlot, second to
// the other slot (so dropping two files sets up a comparison in one gesture).
function loadLocalFiles(fileList, targetSlot) {
  const files = Array.from(fileList || []).filter(isLocalMediaFile);
  if (!files.length) return;
  const other = targetSlot === "a" ? "b" : "a";
  files.slice(0, 2).forEach((file, i) => {
    const slot = i === 0 ? targetSlot : other;
    revokeLocalSlot(slot);
    const url = URL.createObjectURL(file);
    localUrls.add(url);
    const isVid = file.type.startsWith("video/") ||
      /\.(mp4|webm|mov|mkv|avi|m4v|gif|ogv|ts|flv|wmv|mpg|mpeg)$/i.test(String(file.name || ""));
    compareSlots[slot] = {
      image: { filename: file.name || "local", full: url, thumb: "", isVideo: isVid, _localUrl: url },
    };
  });
  const kept = cmpCtl ? { pos: cmpCtl.pos, mode: cmpCtl.mode } : null;
  if (cmpCtl) cmpCtl.close();
  openCompareView(kept, true);
}

function openCompareView(state, allowEmpty) {
  const t = T[lang()];
  const a = compareSlots.a, b = compareSlots.b;
  if (!allowEmpty && (!a || !b)) { alert(t.compareNeed); return; }
  if (lightbox && lightbox.isConnected) lightbox.remove();
  const hiddenModal = modal && modal.isConnected ? modal : null;
  if (hiddenModal) hiddenModal.style.display = "none";

  // Restore mode/position when re-opened (e.g. after swapping A/B).
  let pos = state && typeof state.pos === "number" ? state.pos : 50;
  let mode = state && state.mode ? state.mode : "wipe";
  if (mode !== "wipe" && mode !== "horizontal" && mode !== "vertical") mode = "wipe";
  const aEl = makeMedia(a && a.image, true, `${t.slotA} · ${t.slotEmpty}`);
  const bEl = makeMedia(b && b.image, true, `${t.slotB} · ${t.slotEmpty}`);
  const dropHint = el("div", { class: "tig-cmpdrop", text: t.dropCompare });
  const paneA = el("div", { class: "tig-cmppane" }, [aEl]);
  const paneB = el("div", { class: "tig-cmppane top" }, [bEl]);
  const divider = el("div", { class: "tig-cmpdivider" });
  const stage = el("div", { class: "tig-cmpstage" }, [paneA, paneB, divider,
    el("div", { class: "tig-cmptag a", text: `${t.slotA} · ${a ? (a.image.name || a.image.filename) : t.slotEmpty}` }),
    el("div", { class: "tig-cmptag b", text: `${t.slotB} · ${b ? (b.image.name || b.image.filename) : t.slotEmpty}` })]);
  if (!a || !b) divider.style.display = "none";

  // wipe: overlapping + moving clip reveals B; horizontal: A|B split;
  // vertical: A over B split. All three share one movable divider.
  const applyPos = () => {
    pos = Math.max(0, Math.min(100, pos));
    if (mode === "wipe") {
      paneA.style.flex = ""; paneA.style.width = ""; paneA.style.height = "";
      paneB.style.flex = ""; paneB.style.width = ""; paneB.style.height = "";
      paneB.style.clipPath = `inset(0 0 0 ${pos}%)`;
    } else if (mode === "horizontal") {
      paneA.style.flex = `0 0 ${pos}%`; paneA.style.width = ""; paneA.style.height = "";
      paneB.style.flex = `0 0 ${100 - pos}%`; paneB.style.width = ""; paneB.style.height = "";
      paneB.style.clipPath = "none";
    } else {
      // vertical: flex-basis drives height; width comes from CSS (100%).
      paneA.style.flex = `0 0 ${pos}%`; paneA.style.width = ""; paneA.style.height = "";
      paneB.style.flex = `0 0 ${100 - pos}%`; paneB.style.width = ""; paneB.style.height = "";
      paneB.style.clipPath = "none";
    }
    // Divider: vertical line positioned by left (wipe/horizontal),
    // horizontal line positioned by top (vertical).
    if (mode === "vertical") {
      divider.style.left = ""; divider.style.top = `${pos}%`;
    } else {
      divider.style.top = ""; divider.style.left = `${pos}%`;
    }
  };

  // ---- 视频同步播放 ----
  // 两个视频共用一条时间轴：以"正在播且时长较长"的为主时钟，另一个跟随；
  // 短片播完停在末帧等待长片（loop 已关闭）。点任一视频控件或从工具栏都能整体播放/暂停。
  const vids = [aEl, bEl].filter((x) => x.tagName === "VIDEO");
  const dur = (v) => (v && Number.isFinite(v.duration) ? v.duration : 0);
  let syncMaster = vids[0] || null;   // 主时钟
  let syncing = false;               // 程序镜像操作期间为 true，忽略由此触发的事件
  let syncTimer = 0;                 // 延迟复位 syncing，覆盖异步派发的媒体事件
  let syncRaf = 0;

  const other = (v) => vids.find((x) => x !== v) || null;
  const holdSync = () => {           // 标记"接下来是程序操作"，稍后复位
    syncing = true;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncing = false; }, 120);
  };
  const pickMaster = () => {
    if (vids.length < 2) { syncMaster = vids[0] || null; return; }
    syncMaster = dur(vids[0]) >= dur(vids[1]) ? vids[0] : vids[1];
  };
  vids.forEach((v) => v.addEventListener("loadedmetadata", pickMaster));
  pickMaster();

  // 主时钟继续前进时，把从时钟对齐；越过从时钟时长则停在末帧（不循环）。
  // 不在这里改 syncMaster——避免"谁短谁长"判断抖动；主时钟仅在用户操作时切换。
  const applySync = () => {
    if (!syncMaster || syncMaster.paused) return;
    const t = syncMaster.currentTime;
    for (const v of vids) {
      if (v === syncMaster) continue;
      const d = dur(v);
      const atEnd = !!d && t >= d - 0.02;
      const target = atEnd ? Math.max(0, d - 0.03) : t;
      if (Math.abs(v.currentTime - target) > 0.06) {
        holdSync(); try { v.currentTime = target; } catch (_) {}
      }
      if (atEnd && !v.paused) { holdSync(); v.pause(); }
      else if (!atEnd && v.paused) { holdSync(); v.play().catch(() => {}); }
    }
  };
  const tick = () => {
    if (!cmp.isConnected) return;   // 对比窗口关闭即停止循环
    applySync();
    syncRaf = requestAnimationFrame(tick);
  };
  if (vids.length >= 2) syncRaf = requestAnimationFrame(tick);

  // 用户点任一视频的原生控件：以被点者为主时钟，镜像播放/暂停/进度到另一个。
  vids.forEach((v) => {
    v.addEventListener("play", () => {
      if (syncing) return;          // 程序镜像触发的，忽略
      syncMaster = v;
      const o = other(v);
      if (o) {
        holdSync();
        try { o.currentTime = Math.min(v.currentTime, dur(o) || Infinity); } catch (_) {}
        if (o.paused) o.play().catch(() => {});
      }
      updatePlayBtn();
    });
    v.addEventListener("pause", () => {
      if (syncing) return;
      if (v.ended) { updatePlayBtn(); return; }  // 短片自然播完停在末帧，不动长片
      const o = other(v);
      if (o && !o.paused) { holdSync(); o.pause(); }
      updatePlayBtn();
    });
    v.addEventListener("seeking", () => {
      if (syncing) return;
      syncMaster = v;               // 谁被拖动，谁成为主时钟
      const o = other(v);
      if (o) { holdSync(); try { o.currentTime = Math.min(v.currentTime, dur(o) || Infinity); } catch (_) {} }
    });
    v.addEventListener("ended", () => {
      // 短片播完停在末帧；若它是主时钟，切换给仍在播的另一个，让长片继续。
      const o = other(v);
      if (o && syncMaster === v && !o.paused) syncMaster = o;
      updatePlayBtn();
    });
  });

  let dragging = false;
  const setFromEvent = (e) => {
    const r = stage.getBoundingClientRect();
    if (mode === "vertical") pos = ((e.clientY - r.top) / Math.max(1, r.height)) * 100;
    else pos = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
    applyPos();
  };
  divider.addEventListener("pointerdown", (e) => {
    e.preventDefault(); dragging = true;
    try { divider.setPointerCapture(e.pointerId); } catch (_) {}
  });
  divider.addEventListener("pointermove", (e) => { if (dragging) setFromEvent(e); });
  divider.addEventListener("pointerup", () => { dragging = false; });
  divider.addEventListener("pointercancel", () => { dragging = false; });
  stage.addEventListener("pointerdown", (e) => {
    if (e.target === divider || e.target.closest(".tig-cmpdivider")) return;
    if (e.target.closest("video")) return;  // let the video controls work
    setFromEvent(e);
  });

  function updatePlayBtn() {
    if (!playBtn) return;
    // 只要还有视频在播，按钮就显示"暂停"；全部停了显示"播放"。
    const anyPlaying = vids.some((v) => !v.paused && !v.ended);
    playBtn.textContent = anyPlaying ? t.pause : t.play;
  }

  const playBtn = el("button", { text: t.play, title: t.syncPlayTip });
  const togglePlay = () => {
    if (!vids.length) return;
    holdSync();
    // 纯播放/暂停切换：暂停后再点是"继续播放"，不改动 currentTime。
    const anyPlaying = vids.some((v) => !v.paused && !v.ended);
    if (anyPlaying) {
      vids.forEach((v) => v.pause());
    } else {
      // 若两个视频都已播到末帧，则从 0 开始（否则保持当前位置继续）。
      const allEnded = vids.every((v) => { const d = dur(v); return !!d && v.currentTime >= d - 0.06; });
      if (allEnded) {
        vids.forEach((v) => { try { v.currentTime = 0; } catch (_) {} });
        pickMaster();
      }
      vids.forEach((v) => v.play().catch(() => {}));
    }
    updatePlayBtn();
  };
  playBtn.addEventListener("click", togglePlay);

  // 重播按钮：无论当前状态如何，都从 0 重新同步播放。
  const replayBtn = el("button", { text: t.replay, title: t.replayTip });
  const replay = () => {
    if (!vids.length) return;
    holdSync();
    vids.forEach((v) => { try { v.currentTime = 0; } catch (_) {} });
    pickMaster();
    vids.forEach((v) => v.play().catch(() => {}));
    updatePlayBtn();
  };
  replayBtn.addEventListener("click", replay);

  if (!vids.length) { playBtn.style.display = "none"; replayBtn.style.display = "none"; }

  const wipeBtn = el("button", { text: t.wipe });
  const horizontalBtn = el("button", { text: t.horizontal });
  const verticalBtn = el("button", { text: t.vertical });
  // resetPos defaults true when the user switches mode (start from full 50/50);
  // pass false when re-opening after a swap so the current ratio is preserved.
  const setMode = (m, resetPos = true) => {
    mode = m;
    if (resetPos) pos = 50;
    stage.classList.toggle("horizontal", m === "horizontal");
    stage.classList.toggle("vertical", m === "vertical");
    wipeBtn.classList.toggle("on", m === "wipe");
    horizontalBtn.classList.toggle("on", m === "horizontal");
    verticalBtn.classList.toggle("on", m === "vertical");
    if (hint) hint.textContent = m === "wipe" ? t.compareHint : t.resizeHint;
    applyPos();
  };
  wipeBtn.addEventListener("click", () => setMode("wipe"));
  horizontalBtn.addEventListener("click", () => setMode("horizontal"));
  verticalBtn.addEventListener("click", () => setMode("vertical"));
  const swapBtn = el("button", { text: t.swap });
  swapBtn.addEventListener("click", () => {
    // 交换 A/B 时不重建视图：暂停视频、原位交换媒体节点与角标，保留当前进度。
    const times = vids.map((v) => v.currentTime);
    vids.forEach((v) => { try { v.pause(); } catch (_) {} });
    const aa = compareSlots.a; compareSlots.a = compareSlots.b; compareSlots.b = aa;
    const aMedia = paneA.firstChild, bMedia = paneB.firstChild;
    if (aMedia && bMedia) {
      paneB.appendChild(aMedia);
      paneA.appendChild(bMedia);
    }
    // 角标文字随媒体交换（A/B 前缀保持在各自一侧）。
    const tagAEl = stage.querySelector(".tig-cmptag.a");
    const tagBEl = stage.querySelector(".tig-cmptag.b");
    const nameA = compareSlots.a && compareSlots.a.image ? (compareSlots.a.image.name || compareSlots.a.image.filename) : t.slotEmpty;
    const nameB = compareSlots.b && compareSlots.b.image ? (compareSlots.b.image.name || compareSlots.b.image.filename) : t.slotEmpty;
    if (tagAEl) tagAEl.textContent = `${t.slotA} · ${nameA}`;
    if (tagBEl) tagBEl.textContent = `${t.slotB} · ${nameB}`;
    // vids 的顺序随 DOM 交换而对应到新的 A/B，恢复各自时间（保持暂停）。
    holdSync();
    vids.forEach((v, i) => { try { v.currentTime = times[i]; } catch (_) {} });
    updatePlayBtn();
  });
  // Local-file pickers: choose a file for A or B directly from disk.
  const fileInput = el("input", { type: "file", accept: "image/*,video/*", multiple: true });
  fileInput.style.display = "none";
  let pickSlot = "a";
  fileInput.addEventListener("change", () => {
    if (fileInput.files && fileInput.files.length) {
      const target = pickSlot;
      // Only take the first file when picking via a slot button.
      loadLocalFiles([fileInput.files[0]], target);
    }
    fileInput.value = "";
  });
  const localABtn = el("button", { text: t.localA });
  localABtn.addEventListener("click", () => { pickSlot = "a"; fileInput.click(); });
  const localBBtn = el("button", { text: t.localB });
  localBBtn.addEventListener("click", () => { pickSlot = "b"; fileInput.click(); });

  const closeBtn = el("button", { text: t.close });
  closeBtn.addEventListener("click", () => close());

  const bar = el("div", { class: "tig-cmpbar" }, [
    el("span", { class: "tig-cmptitle", text: t.compare }),
    wipeBtn, horizontalBtn, verticalBtn, swapBtn, playBtn, replayBtn,
    el("span", { class: "tig-cmpdivider-v" }),
    localABtn, localBBtn,
    el("span", { class: "tig-cmpspacer" }),
    closeBtn,
  ]);
  const hint = el("div", { class: "tig-cmphint", text: t.compareHint });
  const cmp = el("div", { class: "tig-cmp" }, [bar, stage, hint, dropHint, fileInput]);
  document.body.appendChild(cmp);
  setMode(mode, false);  // restore mode/ratio if re-opened via swap

  // Drag & drop local media: left half -> A, right half -> B. The whole
  // compare overlay is a drop target so users can drop anywhere convenient.
  let dragDepth = 0;
  const showDrop = (on) => { dropHint.style.display = on ? "flex" : "none"; };
  cmp.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    showDrop(true);
  });
  cmp.addEventListener("dragover", (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; });
  cmp.addEventListener("dragleave", (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) showDrop(false);
  });
  cmp.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    showDrop(false);
    if (!e.dataTransfer || !e.dataTransfer.files || !e.dataTransfer.files.length) return;
    const r = stage.getBoundingClientRect();
    const slot = e.clientX < r.left + r.width / 2 ? "a" : "b";
    loadLocalFiles(e.dataTransfer.files, slot);
  });

  const move = (d) => { pos += d; applyPos(); };
  function close() {
    if (syncRaf) cancelAnimationFrame(syncRaf);   // 停止视频同步循环
    if (syncTimer) clearTimeout(syncTimer);
    vids.forEach((v) => { try { v.pause(); } catch (_) {} });
    if (cmpCtl && cmpCtl.cmp === cmp) cmpCtl = null;
    cmp.remove();
    if (hiddenModal) hiddenModal.style.display = "";
  }
  cmpCtl = { cmp, move, togglePlay, close, get pos() { return pos; }, get mode() { return mode; } };
}

/* ---- per-image annotation: custom name + note ---- */
let annOverlay = null;

function openAnnotate(image, original) {
  const t = T[lang()];
  if (annOverlay && annOverlay.isConnected) annOverlay.remove();
  const idx = (original.images || []).indexOf(image);

  const nameInput = el("input", {
    class: "tig-ann-input", type: "text", value: image.name || "",
    placeholder: t.namePlaceholder,
  });
  const noteInput = el("textarea", { class: "tig-ann-input", placeholder: t.notePlaceholder });
  noteInput.value = image.note || "";
  const statusEl = el("span", { class: "tig-meta" });

  const closeAnn = () => {
    if (annOverlay && annOverlay.isConnected) annOverlay.remove();
    if (annOverlay === ov) annOverlay = null;
  };
  const saveBtn = el("button", { class: "tig-ann-save", text: t.save, onClick: async () => {
    saveBtn.disabled = true;
    try {
      const data = await jsonPost("/time-image/gallery/annotate", {
        id: original.id, index: idx,
        name: nameInput.value.trim(), note: noteInput.value.trim(),
      });
      if (data?.runs) { runs = data.runs; renderSide(); renderGallery(); }
      statusEl.textContent = t.nameSaved;
      setTimeout(closeAnn, 350);
    } catch (_) {
      statusEl.textContent = t.rootFail;
      saveBtn.disabled = false;
    }
  } });
  const cancelBtn = el("button", { text: t.cancel, onClick: closeAnn });

  const box = el("div", { class: "tig-ann-box" }, [
    el("div", { class: "tig-ann-title", text: t.editInfo }),
    el("div", { class: "tig-ann-file", text: image.name || image.filename }),
    el("label", { class: "tig-ann-label", text: t.customName }), nameInput,
    el("label", { class: "tig-ann-label", text: t.note }), noteInput,
    el("div", { class: "tig-ann-btns" }, [statusEl, cancelBtn, saveBtn]),
  ]);
  const ov = el("div", { class: "tig-ann-overlay", onClick: (e) => { if (e.target === ov) closeAnn(); } }, [box]);
  annOverlay = ov;
  document.body.appendChild(ov);
  nameInput.focus();
}

function displayedImages(run) {
  // Hide already-recorded temp previews too, so turning the setting on clears
  // the clutter in old records without deleting anything from disk.
  const imgs = run.images || [];
  const visible = imgs.filter(isDisplayable);
  return getExcludePreview() ? visible.filter((im) => im.type !== "temp") : visible;
}

function favoriteCount() {
  let n = 0;
  for (const r of runs) for (const im of displayedImages(r)) if (im.fav) n++;
  return n;
}

function visibleRuns() {
  if (currentFolder === FAV_KEY) {
    return runs
      .map((r) => ({ ...r, images: displayedImages(r).filter((im) => im.fav) }))
      .filter((r) => r.images.length);
  }
  if (currentFolder === "全部") {
    return runs
      .map((r) => ({ ...r, images: displayedImages(r) }))
      .filter((r) => r.images.length);
  }
  return runs
    .map((r) => ({ ...r, images: displayedImages(r) }))
    .filter((r) => (r.folder || "默认") === currentFolder && r.images.length);
}

function renderGallery() {
  if (!modalBody) return;
  const t = T[lang()];
  if (metaEl) {
    metaEl.textContent = currentFolder === FAV_KEY
      ? `${favoriteCount()} ${t.favorites}`
      : `${runs.length} ${t.runs}`;
  }
  modalBody.replaceChildren();

  const shown = visibleRuns();
  if (!shown.length) {
    const isFav = currentFolder === FAV_KEY;
    const box = el("div", { class: "tig-empty" }, [
      el("b", { text: isFav ? t.favorites : t.empty }),
      el("span", { text: isFav ? t.favHint : t.emptyHint }),
    ]);
    modalBody.appendChild(box);
    return;
  }

  for (const run of shown) {
    const imgs = run.images || [];
    const original = runs.find((r) => r.id === run.id) || run;
    // The header shows the ACTIVE image's resolution; the row below shows its
    // display name + note, both editable in place. Default active is the last
    // image; hovering a thumbnail switches the active image.
    const resEl = el("span", { text: "…" });
    const nameEl = el("span", { class: "tig-rname tig-iedit", title: t.inlineEditHint });
    const noteEl = el("span", { class: "tig-rnote tig-iedit", title: t.inlineEditHint });
    const thumbs = [];
    let activeImage = null;
    let editing = false;

    const applyInfo = (image) => {
      const w = Number(image.width) || 0, h = Number(image.height) || 0;
      resEl.textContent = w > 0 && h > 0 ? `${w} × ${h}` : "…";
      // Once a custom name is set, show ONLY that name — never the raw filename.
      nameEl.textContent = image.name || image.filename;
      if (image.note) {
        noteEl.textContent = image.note;
        noteEl.classList.remove("tig-note-empty");
      } else {
        noteEl.textContent = t.addNote;
        noteEl.classList.add("tig-note-empty");
      }
    };

    // Inline edit: click the name or note to turn it into an input. Enter or
    // blur saves; Esc cancels. No dialog, no full re-render (keeps UI smooth).
    const inlineEdit = (host, field, placeholder) => {
      if (!activeImage || editing) return;
      editing = true;
      const image = activeImage;
      const old = image[field] || "";
      const input = el("input", {
        class: "tig-inline-input", type: "text", value: old, placeholder,
      });
      host.replaceChildren(input);
      input.focus();
      input.select();
      let done = false;
      const finish = async (save) => {
        if (done) return;
        done = true;
        editing = false;
        const val = input.value.trim();
        if (save && val !== old) {
          const payload = {
            id: original.id,
            index: (original.images || []).indexOf(image),
            name: image.name || "", note: image.note || "",
          };
          payload[field] = val;
          try {
            const data = await jsonPost("/time-image/gallery/annotate", payload);
            if (data?.runs) runs = data.runs;
            image[field] = val;
          } catch (_) {}
        }
        applyInfo(image);
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") { e.preventDefault(); finish(true); }
        else if (e.key === "Escape") { e.preventDefault(); finish(false); }
      });
      input.addEventListener("blur", () => finish(true));
    };
    nameEl.addEventListener("click", () => inlineEdit(nameEl, "name", t.namePlaceholder));
    noteEl.addEventListener("click", () => inlineEdit(noteEl, "note", t.notePlaceholder));

    const setActive = (image, activeThumb) => {
      activeImage = image;
      if (!editing) applyInfo(image);
      thumbs.forEach((th) => th.classList.toggle("active", th === activeThumb));
    };

    const head = el("div", { class: "tig-runhead" });
    head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.resolution + ": " }), resEl]));
    head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.total + ": " }), el("span", { text: fmtTime(run.totalMs) })]));
    // Keep the header compact: show only the slowest sampler here. Full
    // per-sampler detail is still available by clicking the image to enlarge.
    if (Array.isArray(run.samplers) && run.samplers.length) {
      const slowest = run.samplers.reduce((a, b) => (Number(b.ms) > Number(a.ms) ? b : a));
      // 名字精简：不再显示 "Samplers:" 前缀，只留 "采样器名: 时间"。
      head.appendChild(el("span", {}, [el("span", { text: `${slowest.name}: ${fmtTime(slowest.ms)}` })]));
    }
    // Name + note live in this same header row (no separate second row).
    head.appendChild(el("span", { class: "tig-info-item" }, [el("span", { class: "tig-k", text: t.image + ": " }), nameEl]));
    head.appendChild(el("span", { class: "tig-info-item" }, [el("span", { class: "tig-k", text: t.note + ": " }), noteEl]));

    const actions = el("div", { class: "tig-actions" });
    const move = el("select", { class: "tig-select", title: t.moveTo });
    for (const f of folders) {
      const opt = el("option", { text: f });
      if (f === run.folder) opt.selected = true;
      move.appendChild(opt);
    }
    move.addEventListener("change", async () => {
      const data = await jsonPost("/time-image/gallery/move", { id: run.id, folder: move.value });
      if (data?.runs) { runs = data.runs; renderGallery(); }
    });
    actions.appendChild(el("span", { class: "tig-k", text: t.moveTo + ":" }));
    actions.appendChild(move);
    // 行头部不再显示整次记录的删除 ×（保留每张图右上角的 ✕ 删单张）。
    head.appendChild(actions);

    const grid = el("div", { class: "tig-grid" });
    for (const image of run.images || []) {
      let inner;
      if (image.thumb) {
        const img = el("img", { src: image.thumb + "&t=" + run.time, alt: image.filename });
        // If a thumbnail ever fails to load, show a readable fallback instead
        // of an empty dark box.
        img.addEventListener("error", () => {
          img.replaceWith(el("div", { class: "tig-fallback", text: t.noThumb }));
        });
        inner = img;
      } else {
        inner = el("div", { class: "tig-fallback", text: t.noThumb });
      }
      const index = (original.images || []).indexOf(image);
      const heart = el("button", {
        class: "tig-heart" + (image.fav ? " on" : ""),
        text: image.fav ? "♥" : "♡",
        title: image.fav ? t.unfavorite : t.favorite,
      });
      heart.addEventListener("click", async (e) => {
        e.stopPropagation();
        const next = !image.fav;
        try {
          const data = await jsonPost("/time-image/gallery/favorite", {
            id: original.id, index, fav: next,
          });
          if (data?.runs) { runs = data.runs; renderSide(); renderGallery(); }
        } catch (_) {}
      });
      const kids = [inner, heart];
      if (isVideoItem(image)) kids.push(el("span", { class: "tig-vbadge", text: "▶ " + t.video }));
      if (image.name) kids.push(el("span", { class: "tig-nametag", text: image.name }));
      if (image.note) kids.push(el("span", { class: "tig-notetag", text: image.note }));
      const editBtn = el("button", { class: "tig-editbtn", text: "✎", title: t.editInfo });
      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openAnnotate(image, original);
      });
      kids.push(editBtn);
      // Delete this single image (top-right ✕), immediate like delete-run.
      const delBtn = el("button", { class: "tig-del", text: "✕", title: t.deleteImage });
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          const data = await jsonPost("/time-image/gallery/delete-image", {
            id: original.id, index,
          });
          if (data?.runs) { runs = data.runs; renderSide(); renderGallery(); }
        } catch (_) {}
      });
      kids.push(delBtn);
      const thumb = el("div", {
        class: "tig-thumb",
        title: image.name || image.filename,
        onClick: () => openLightbox(image, original),
      }, kids);
      thumb.addEventListener("mouseenter", () => setActive(image, thumb));
      thumbs.push(thumb);
      grid.appendChild(thumb);
    }

    // Default to the last image in this group (matches "最后一张" request).
    if (thumbs.length) setActive(imgs[imgs.length - 1], thumbs[thumbs.length - 1]);

    modalBody.appendChild(el("div", { class: "tig-run" }, [head, grid]));
  }
}

function renderSide() {
  if (!sideBody) return;
  const t = T[lang()];
  sideBody.replaceChildren();

  const allRow = el("div", {
    class: "tig-folder" + (currentFolder === "全部" ? " active" : ""),
    onClick: () => { currentFolder = "全部"; persistFolder(); renderSide(); renderGallery(); },
  }, [
    el("span", { class: "tig-fname", text: t.all }),
    el("span", { class: "tig-fcount", text: String(runs.length) }),
  ]);
  sideBody.appendChild(allRow);

  const favRow = el("div", {
    class: "tig-folder tig-fav" + (currentFolder === FAV_KEY ? " active" : ""),
    title: t.favHint,
    onClick: () => { currentFolder = FAV_KEY; persistFolder(); renderSide(); renderGallery(); },
  }, [
    el("span", { class: "tig-fname", text: "♥ " + t.favorites }),
    el("span", { class: "tig-fcount", text: String(favoriteCount()) }),
  ]);
  sideBody.appendChild(favRow);

  for (const folder of folders) {
    const count = runs.filter((r) => (r.folder || "默认") === folder).length;
    const row = el("div", {
      class: "tig-folder" + (currentFolder === folder ? " active" : ""),
      onClick: () => { currentFolder = folder; persistFolder(); renderSide(); renderGallery(); },
    });
    row.appendChild(el("span", { class: "tig-fname", text: folder, title: folder }));
    row.appendChild(el("span", { class: "tig-fcount", text: String(count) }));
    if (folder !== "默认") {
      row.appendChild(el("button", {
        class: "tig-fdel", text: "×", title: t.delFolder,
        onClick: async (e) => {
          e.stopPropagation();
          if (!confirm(t.delFolderConfirm.replace("{name}", folder))) return;
          const data = await jsonPost("/time-image/gallery/folder/delete", { name: folder });
          if (data?.runs) {
            runs = data.runs; folders = data.folders || folders;
            if (currentFolder === folder) currentFolder = "默认";
            persistFolder(); renderSide(); renderGallery();
          }
        },
      }));
    }
    sideBody.appendChild(row);
  }
}

function persistFolder() {
  try { localStorage.setItem(FOLDER_KEY, currentFolder); } catch (_) {}
}

async function refresh() {
  try {
    await loadState();
    renderSide();
    renderGallery();
  } catch (_) {
    if (modalBody) {
      modalBody.replaceChildren(el("div", { class: "tig-empty" }, [el("b", { text: T[lang()].loadError })]));
    }
  }
}

function openModal() {
  if (modal && modal.isConnected) { modal.remove(); return; }
  const t = T[lang()];
  modalBody = el("div", { class: "tig-body" });
  sideBody = el("div", { class: "tig-folders" });
  metaEl = el("span", { class: "tig-meta", text: `${runs.length} ${t.runs}` });

  rootInputEl = el("input", {
    class: "tig-root-input", type: "text", value: galleryRoot,
    title: galleryRoot, placeholder: t.rootPath,
  });
  rootInputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") setGalleryRoot(rootInputEl.value.trim());
  });
  rootStatusEl = el("div", { class: "tig-root-status", text: t.rootHint });

  const side = el("div", { class: "tig-side" }, [
    el("div", { class: "tig-sidehead" }, [el("span", { text: t.folders })]),
    sideBody,
    el("div", { class: "tig-sidefoot" }, [
      el("button", { class: "tig-btn-sm", text: "+ " + t.newFolder, onClick: async () => {
        const name = (prompt(t.newFolderPrompt) || "").trim();
        if (!name) return;
        const data = await jsonPost("/time-image/gallery/folder", { name });
        if (data?.folders) { folders = data.folders; currentFolder = name; persistFolder(); renderSide(); renderGallery(); }
      } }),
    ]),
    el("div", { class: "tig-root" }, [
      el("span", { class: "tig-root-label", text: t.rootPath }),
      rootInputEl,
      el("div", { class: "tig-root-btns" }, [
        el("button", { class: "tig-btn-sm", text: t.rootApply,
          onClick: () => setGalleryRoot(rootInputEl.value.trim()) }),
        el("button", { class: "tig-btn-sm", text: t.rootReset,
          onClick: () => setGalleryRoot("") }),
      ]),
      rootStatusEl,
    ]),
  ]);

  const main = el("div", { class: "tig-main" }, [modalBody]);
  const clearBtn = el("button", { class: "tig-btn-sm", text: t.clear, onClick: async () => {
    // Clear is scoped to the current folder now. "全部" maps to the default
    // folder, a concrete folder clears only itself, and the favourites view
    // only removes fav flags. Favourites/folders are never wiped by accident.
    let folder = currentFolder;
    if (folder === "全部") folder = "默认";
    const msg = folder === FAV_KEY
      ? t.clearFavConfirm
      : t.clearFolderConfirm.replace("{name}", folder);
    if (!confirm(msg)) return;
    const data = await jsonPost("/time-image/gallery/clear", { folder });
    if (data?.runs) {
      runs = data.runs;
      folders = data.folders || folders;
      renderSide(); renderGallery();
    }
  } });

  const head = el("div", { class: "tig-head" }, [
    el("span", { class: "tig-title", text: t.gallery }),
    metaEl,
    el("button", { class: "tig-btn-sm", text: t.openCompare, title: t.openCompareTip,
      onClick: () => { if (modal && modal.isConnected) modal.style.display = "none"; openCompareView(null, true); } }),
    clearBtn,
    el("button", { class: "tig-btn-sm", text: t.close, onClick: () => modal?.remove() }),
  ]);

  const panel = el("div", { class: "tig-panel tig-glass" }, [head, el("div", { class: "tig-content" }, [side, main])]);
  modal = el("div", { class: "tig-overlay", onClick: (e) => { if (e.target === modal) modal.remove(); } }, [panel]);
  document.body.appendChild(modal);
  modalBody.replaceChildren(el("div", { class: "tig-empty" }, [el("b", { text: t.loading })]));
  refresh();
}

function ensureUI() {
  if (uiReady) return;
  uiReady = true;
  ensureStyles();
  button = el("div", { class: "tig-btn", text: "T", title: T[lang()].open });
  document.body.appendChild(button);
  applyButtonPos();
  installDrag();
  applyEnabled(getEnabled());

  setTimeout(() => applyEnabled(getEnabled()), 600);

  document.addEventListener("keydown", (e) => {
    // A/B compare view owns the keyboard while it is open.
    if (cmpCtl && cmpCtl.cmp.isConnected) {
      if (e.key === "Escape") { cmpCtl.close(); return; }
      if (e.key === "ArrowLeft") { e.preventDefault(); cmpCtl.move(-2); return; }
      if (e.key === "ArrowRight") { e.preventDefault(); cmpCtl.move(2); return; }
      if (e.code === "Space") { e.preventDefault(); cmpCtl.togglePlay(); return; }
      return;
    }
    if (e.key === "Escape") {
      if (lightbox && lightbox.isConnected) lightbox.remove();
      else if (modal && modal.isConnected) modal.remove();
      return;
    }
    if (lightbox && lightbox.isConnected) {
      if (e.key === "ArrowLeft") { e.preventDefault(); navigateLightbox(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); navigateLightbox(1); }
    }
  });
}

const settingDef = {
  id: SETTING_ID,
  name: "显示图像库按钮 / Show Image Gallery Button",
  type: "boolean",
  defaultValue: false,
  category: ["Time Image", "Gallery"],
  tooltip: "显示右下角 T 浮动按钮（可拖动），打开已生成图像库（含总时长与各采样器耗时、文件夹分类、收藏、分辨率）。/ Show the draggable floating T button that opens the generated-image gallery.",
  onChange: (value) => { applyEnabled(!!value); },
};

const excludePreviewDef = {
  id: EXCLUDE_PREVIEW_ID,
  name: "不收录预览图像节点 / Exclude preview-image nodes",
  type: "boolean",
  defaultValue: true,
  category: ["Time Image", "Gallery"],
  tooltip: "开启时只收录「保存图像 / Save Image」的输出；不收录「预览图像 / Preview Image」等临时预览（type=temp），避免图像库被中间预览刷屏。关闭则全部收录。/ When on, only saved images are recorded; temporary preview-image outputs are skipped.",
};

const extension = {
  name: "TimeImage.ImageGallery",
  setup() {
    installPromptCapture();
    installListeners();
    if (document.body) ensureUI();
    else window.addEventListener("DOMContentLoaded", ensureUI, { once: true });
  },
};

let registeredViaUi = false;
try {
  if (typeof app.ui?.settings?.addSetting === "function") {
    app.ui.settings.addSetting(settingDef);
    app.ui.settings.addSetting(excludePreviewDef);
    registeredViaUi = true;
  }
} catch (_) {}
if (!registeredViaUi) extension.settings = [settingDef, excludePreviewDef];

app.registerExtension(extension);
