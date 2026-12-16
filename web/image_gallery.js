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
    favHint: "点图像右上角的红心即可收藏，收藏的图像单独显示在这里",
    favorite: "收藏",
    unfavorite: "取消收藏",
    defaultFolder: "默认",
    moveTo: "移动到",
    deleteRun: "删除本次记录",
    delRunConfirm: "删除这次生成记录？缩略图会一并删除。",
    dropHere: "把本次生成归入当前文件夹",
    loading: "加载中…",
    loadError: "读取图像库失败，请确认已重启 ComfyUI。",
    rootPath: "存储路径",
    rootApply: "应用路径",
    rootReset: "恢复默认",
    rootHint: "切换后旧目录的图像请手动搬移，图像库不会自动复制。",
    rootOk: "已切换：{path}",
    rootFail: "切换失败，请确认路径存在且可写。",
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
    favHint: "Click the red heart on an image to favourite it; favourites appear here",
    favorite: "Favourite",
    unfavorite: "Remove favourite",
    defaultFolder: "Default",
    moveTo: "Move to",
    deleteRun: "Delete this record",
    delRunConfirm: "Delete this generation record? Its thumbnails will also be removed.",
    dropHere: "File this run under the current folder",
    loading: "Loading…",
    loadError: "Could not load the gallery. Please restart ComfyUI.",
    rootPath: "Storage path",
    rootApply: "Apply",
    rootReset: "Default",
    rootHint: "After switching, move files from the old folder manually; nothing is copied automatically.",
    rootOk: "Switched to: {path}",
    rootFail: "Failed to switch. Check that the path exists and is writable.",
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
  ms = Math.max(0, Number(ms) || 0);
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(2)} s`;
  const m = Math.floor(ms / 60000);
  const s = ((ms % 60000) / 1000).toFixed(0).padStart(2, "0");
  return `${m}:${s}`;
}

function esc(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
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
    .tig-btn{position:fixed;right:18px;bottom:18px;width:54px;height:54px;border-radius:50%;
      background:#2e6b3e;color:#fff;border:2px solid #8fd6a3;box-shadow:0 4px 16px rgba(0,0,0,.45);
      font:700 24px/1 "Segoe UI",Arial,sans-serif;letter-spacing:0;cursor:grab;z-index:2147483000;
      display:flex;align-items:center;justify-content:center;user-select:none;touch-action:none}
    .tig-btn:active{cursor:grabbing}
    .tig-btn:hover{background:#3b8450}
    .tig-overlay{position:fixed;inset:0;background:rgba(0,0,0,.62);z-index:2147483100;
      display:flex;align-items:center;justify-content:center}
    .tig-panel{width:min(1160px,95vw);height:min(880px,92vh);background:var(--comfy-menu-bg,#1e1e1e);
      color:var(--fg-color,#eee);border:1px solid var(--border-color,#555);border-radius:12px;
      display:flex;flex-direction:column;overflow:hidden;box-shadow:0 12px 48px rgba(0,0,0,.6);
      font-family:var(--font-family,sans-serif)}
    .tig-head{display:flex;align-items:center;gap:12px;padding:12px 16px;
      border-bottom:1px solid var(--border-color,#444);background:rgba(46,107,62,.18)}
    .tig-title{font-size:16px;font-weight:700;flex:1}
    .tig-meta{font-size:12px;opacity:.8}
    .tig-btn-sm{background:var(--comfy-input-bg,#333);color:var(--fg-color,#eee);
      border:1px solid var(--border-color,#555);border-radius:6px;padding:5px 12px;cursor:pointer;font-size:12px}
    .tig-btn-sm:hover{filter:brightness(1.2)}
    .tig-content{flex:1;display:flex;min-height:0}
    .tig-side{width:232px;flex-shrink:0;border-right:1px solid var(--border-color,#444);
      display:flex;flex-direction:column;background:rgba(0,0,0,.12)}
    .tig-sidehead{padding:10px 12px;font-size:12px;font-weight:700;opacity:.85;
      border-bottom:1px solid var(--border-color,#444);display:flex;align-items:center;gap:8px}
    .tig-sidehead span{flex:1}
    .tig-folders{flex:1;overflow:auto;padding:8px}
    .tig-folder{display:flex;align-items:center;gap:6px;padding:7px 9px;border-radius:6px;
      cursor:pointer;font-size:13px;margin-bottom:3px}
    .tig-folder:hover{background:rgba(255,255,255,.06)}
    .tig-folder.active{background:rgba(46,107,62,.35);border:1px solid #8fd6a3}
    .tig-folder.tig-fav{color:#ff7a90;font-weight:700}
    .tig-folder.tig-fav.active{background:rgba(255,90,120,.22);border:1px solid #ff6b81}
    .tig-folder .tig-fname{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tig-folder .tig-fcount{font-size:11px;opacity:.6}
    .tig-fdel{border:none;background:transparent;color:#e88;font-size:14px;cursor:pointer;
      padding:0 3px;line-height:1;opacity:.55}
    .tig-fdel:hover{opacity:1}
    .tig-sidefoot{padding:8px;border-top:1px solid var(--border-color,#444);display:flex;gap:6px}
    .tig-sidefoot .tig-btn-sm{flex:1;padding:6px 4px}
    .tig-root{padding:9px 8px;border-top:1px solid var(--border-color,#444);
      display:flex;flex-direction:column;gap:6px}
    .tig-root-label{font-size:11px;opacity:.75}
    .tig-root-input{width:100%;box-sizing:border-box;background:var(--comfy-input-bg,#333);
      color:var(--fg-color,#eee);border:1px solid var(--border-color,#555);border-radius:5px;
      padding:5px 6px;font-size:11px;font-family:var(--font-family,sans-serif)}
    .tig-root-btns{display:flex;gap:6px}
    .tig-root-btns .tig-btn-sm{flex:1;padding:5px 4px}
    .tig-root-status{font-size:10px;opacity:.65;line-height:1.35;word-break:break-all;min-height:14px}
    .tig-main{flex:1;display:flex;flex-direction:column;min-width:0}
    .tig-body{flex:1;overflow:auto;padding:14px 16px}
    .tig-empty{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
      gap:8px;opacity:.75;text-align:center}
    .tig-empty b{font-size:18px}
    .tig-run{border:1px solid var(--border-color,#444);border-radius:10px;margin-bottom:14px;overflow:hidden}
    .tig-runhead{display:flex;flex-wrap:wrap;align-items:center;gap:6px 18px;padding:9px 12px;font-size:12px;
      background:rgba(255,255,255,.04);border-bottom:1px solid var(--border-color,#444)}
    .tig-runhead .tig-k{opacity:.7}
    .tig-actions{margin-left:auto;display:flex;align-items:center;gap:8px}
    .tig-select{background:var(--comfy-input-bg,#333);color:var(--fg-color,#eee);
      border:1px solid var(--border-color,#555);border-radius:5px;padding:3px 6px;font-size:12px;max-width:130px}
    .tig-grid{display:flex;flex-wrap:wrap;gap:10px;padding:12px}
    .tig-thumb{width:172px;height:172px;border-radius:8px;overflow:hidden;cursor:zoom-in;
      background:#111;border:1px solid var(--border-color,#444);position:relative}
    .tig-thumb img{width:100%;height:100%;object-fit:cover;display:block}
    .tig-thumb:hover{border-color:#8fd6a3;transform:translateY(-1px)}
    .tig-heart{position:absolute;top:5px;right:5px;width:28px;height:28px;border:none;border-radius:50%;
      background:rgba(0,0,0,.45);color:#fff;font-size:17px;line-height:28px;text-align:center;
      cursor:pointer;padding:0;z-index:2;transition:transform .12s,background .12s}
    .tig-heart:hover{transform:scale(1.12);background:rgba(0,0,0,.65)}
    .tig-heart.on{color:#ff4d6d;background:rgba(255,255,255,.92)}
    .tig-fallback{width:100%;height:100%;display:flex;align-items:center;justify-content:center;
      font-size:11px;opacity:.6;text-align:center;padding:8px;box-sizing:border-box}
    .tig-lb{position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:2147483200;
      display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;
      padding:16px;box-sizing:border-box}
    .tig-lbstage{flex:1;width:100%;min-height:0;position:relative;overflow:hidden;
      cursor:grab;touch-action:none;user-select:none}
    .tig-lbstage:active{cursor:grabbing}
    .tig-lbimg{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;max-height:none;
      border-radius:4px;user-select:none;-webkit-user-drag:none;box-shadow:0 6px 30px rgba(0,0,0,.5)}
    .tig-lbinfo{color:#eee;font-size:13px;background:rgba(0,0,0,.5);padding:10px 16px;border-radius:8px;
      max-width:94vw;text-align:center;line-height:1.7;flex-shrink:0}
    .tig-lbinfo b{color:#8fd6a3}
    .tig-lbhint{color:#bbb;font-size:12px;opacity:.85;text-align:center;flex-shrink:0}
    .tig-lbhint b{color:#8fd6a3;font-variant-numeric:tabular-nums}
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

function openLightbox(image, run) {
  const t = T[lang()];
  const infoBits = [];
  infoBits.push(`${t.total}: <b>${fmtTime(run.totalMs)}</b>`);
  if (Array.isArray(run.samplers) && run.samplers.length) {
    const samplers = run.samplers.map((s) => `${esc(s.name)} ${fmtTime(s.ms)}`).join(", ");
    infoBits.push(`${t.samplers}: <b>${samplers}</b>`);
  }
  infoBits.push(`${t.time}: ${new Date(run.time).toLocaleString()}`);
  infoBits.push(`${t.image}: ${esc(image.filename)}`);
  // The backend stores the real size when the thumbnail is made, so the
  // resolution survives even if ComfyUI later cleans up a temp preview.
  const hasStoredSize = Number(image.width) > 0 && Number(image.height) > 0;
  const sizeText = hasStoredSize
    ? `${Number(image.width)} × ${Number(image.height)}`
    : "…";
  infoBits.push(`${t.resolution}: <b data-tig-res>${esc(sizeText)}</b>`);

  const info = el("div", { class: "tig-lbinfo" });
  info.innerHTML = infoBits.join(" &nbsp;·&nbsp; ");
  const resEl = info.querySelector("[data-tig-res]");

  const zoomEl = el("b", { text: "" });
  const hint = el("div", { class: "tig-lbhint" }, [
    el("span", { text: t.lbHint + " · " }), zoomEl,
  ]);

  const src = image.full || image.thumb;
  const img = el("img", { class: "tig-lbimg", src, title: image.filename });
  img.draggable = false;
  const stage = el("div", { class: "tig-lbstage" }, [img]);
  const lb = el("div", { class: "tig-lb" }, [stage, info, hint]);
  lightbox = lb;
  document.body.appendChild(lb);

  let fitScale = 1;
  let scale = 1;
  let tx = 0;
  let ty = 0;
  let resSolved = hasStoredSize;
  let pan = null;
  let lastTap = 0;

  function apply() {
    img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    zoomEl.textContent = Math.round(scale * 100) + "%";
  }
  function fit() {
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) return;
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    fitScale = Math.min(r.width * 0.96 / iw, r.height * 0.94 / ih);
    scale = fitScale;
    tx = (r.width - iw * scale) / 2;
    ty = (r.height - ih * scale) / 2;
    apply();
  }
  function onReady() {
    if (!resSolved && img.naturalWidth && img.naturalHeight) {
      resEl.textContent = `${img.naturalWidth} × ${img.naturalHeight}`;
      resSolved = true;
    }
    fit();
  }

  if (!src) {
    img.replaceWith(el("div", { class: "tig-fallback", text: t.noThumb, style: "width:100%;height:100%" }));
    zoomEl.textContent = "—";
  } else {
    img.addEventListener("error", () => {
      // Old records may point at a temp preview that ComfyUI has removed.
      // Try the on-disk thumbnail first; only then give up on the image.
      if (image.thumb && image.thumb !== src && !img.dataset.tigFallback) {
        img.dataset.tigFallback = "1";
        img.src = image.thumb;
        if (!resSolved) { resEl.textContent = "—"; resSolved = true; }
      } else {
        img.replaceWith(el("div", { class: "tig-fallback", text: t.noThumb, style: "width:100%;height:100%" }));
      }
    });
    if (img.complete && img.naturalWidth) onReady();
    else img.addEventListener("load", onReady);
  }

  // Zoom around the cursor, so the pixel under the mouse stays put.
  stage.addEventListener("wheel", (e) => {
    if (!img.isConnected) return;
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const factor = Math.exp(-e.deltaY * 0.0018);
    const lower = Math.max(0.02, fitScale * 0.2);
    const upper = Math.max(8, fitScale * 8);
    const next = Math.min(upper, Math.max(lower, scale * factor));
    if (next === scale) return;
    const ix = (px - tx) / scale;
    const iy = (py - ty) / scale;
    tx = px - ix * next;
    ty = py - iy * next;
    scale = next;
    apply();
  }, { passive: false });

  // Drag to pan. A plain click on empty stage space closes the lightbox;
  // clicking or dragging the image itself never does.
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    pan = {
      id: e.pointerId, sx: e.clientX, sy: e.clientY,
      ox: tx, oy: ty, moved: false, backdrop: e.target === stage,
    };
    // Do not preventDefault() here: it suppresses the browser's dblclick and
    // other compatibility mouse events. draggable=false + CSS user-select
    // already stop native image dragging and text selection while panning.
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
  });
  stage.addEventListener("pointermove", (e) => {
    if (!pan || pan.id !== e.pointerId) return;
    const dx = e.clientX - pan.sx;
    const dy = e.clientY - pan.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) pan.moved = true;
    tx = pan.ox + dx;
    ty = pan.oy + dy;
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
    // Two quick taps on the image reset the view. Implemented from pointer
    // events so it works even when compatibility mouse events are suppressed.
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
  function close() {
    window.removeEventListener("resize", onResize);
    lb.remove();
  }
  // Escape and any external remove() must also drop the resize listener.
  const originalRemove = lb.remove.bind(lb);
  lb.remove = () => {
    window.removeEventListener("resize", onResize);
    if (lightbox === lb) lightbox = null;
    originalRemove();
  };
}

function displayedImages(run) {
  // Hide already-recorded temp previews too, so turning the setting on clears
  // the clutter in old records without deleting anything from disk.
  const imgs = run.images || [];
  return getExcludePreview() ? imgs.filter((im) => im.type !== "temp") : imgs;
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
    const head = el("div", { class: "tig-runhead" });
    head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.time + ": " }), el("span", { text: new Date(run.time).toLocaleString() })]));
    head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.total + ": " }), el("span", { text: fmtTime(run.totalMs) })]));
    // Only show the sampler row when we actually caught a sampler. Showing a
    // misleading "None" for every non-sampler run was noisy (and the user
    // asked to drop the field entirely if it cannot be measured).
    if (Array.isArray(run.samplers) && run.samplers.length) {
      const samplerText = run.samplers.map((s) => `${s.name} ${fmtTime(s.ms)}`).join(", ");
      head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.samplers + ": " }), el("span", { text: samplerText })]));
    }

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
    const del = el("button", { class: "tig-btn-sm", text: "×", title: t.deleteRun, onClick: async () => {
      // Delete immediately without a confirmation dialog, as requested.
      const data = await jsonPost("/time-image/gallery/delete-run", { id: run.id });
      if (data?.runs) { runs = data.runs; renderGallery(); }
    } });
    actions.appendChild(el("span", { class: "tig-k", text: t.moveTo + ":" }));
    actions.appendChild(move);
    actions.appendChild(del);
    head.appendChild(actions);

    const grid = el("div", { class: "tig-grid" });
    const original = runs.find((r) => r.id === run.id) || run;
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
      const thumb = el("div", {
        class: "tig-thumb",
        title: image.filename,
        onClick: () => openLightbox(image, original),
      }, [inner, heart]);
      grid.appendChild(thumb);
    }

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
  const head = el("div", { class: "tig-head" }, [
    el("span", { class: "tig-title", text: t.gallery }),
    metaEl,
    el("button", { class: "tig-btn-sm", text: t.clear, onClick: async () => {
      if (!confirm(t.clearConfirm)) return;
      const data = await jsonPost("/time-image/gallery/clear", {});
      if (data?.runs) { runs = data.runs; renderSide(); renderGallery(); }
    } }),
    el("button", { class: "tig-btn-sm", text: t.close, onClick: () => modal?.remove() }),
  ]);

  const panel = el("div", { class: "tig-panel" }, [head, el("div", { class: "tig-content" }, [side, main])]);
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
    if (e.key !== "Escape") return;
    if (lightbox && lightbox.isConnected) lightbox.remove();
    else if (modal && modal.isConnected) modal.remove();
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
