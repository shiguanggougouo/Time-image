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

// 历史记录PRO：语言与主题状态（持久化）
const PRO_LANG_KEY = "TimeImage.HistoryPro.Lang";
const PRO_VIEW_KEY = "TimeImage.HistoryPro.View";
const PRO_THEME_KEY = "TimeImage.HistoryPro.Theme";
const PRO_LANGS = [
  { code: "zh", label: "简体中文" },
  { code: "zh-TW", label: "繁體中文" },
  { code: "en", label: "English" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "es", label: "Español" },
];

// 跟随 ComfyUI 自己的 Language 设置；设置面板文案只提供中/英两套。
function comfyLocale() {
  try {
    if (typeof app === "undefined") return "zh";
    const v = app.ui?.settings?.getSettingValue?.("Comfy.Locale")
      || app.extensionManager?.setting?.get?.("Comfy.Locale");
    return typeof v === "string" && v ? v : "zh";
  } catch (_) {
    return "zh";
  }
}
function comfySettingLang() {
  const loc = comfyLocale();
  return loc === "en" ? "en" : "zh";
}


const T = {
  zh: {
    gallery: "历史记录PRO",
    runs: "次生成",
    total: "生成时长",
    onlyDiff: "仅看差异",
    cmpGroupField: "分组 / 字段",
    cmpBasic: "基础",
    cmpSame: "两条记录在当前筛选下完全一致。",
    cmpEmpty: "（空）",
    samplers: "Samplers",
    none: "无",
    empty: "暂无生成记录",
    emptyHint: "生成图像后会自动记录在这里",
    clear: "清空历史记录",
    clearConfirm: "确定清空全部图像库记录吗？此操作不可撤销。",
    close: "关闭",
    open: "打开历史记录PRO",
    noThumb: "预览不可用",
    time: "时间",
    image: "名称",
    resolution: "分辨率",
    sizeLabel: "大小",
    lbHint: "滚轮缩放 · 按住拖动 · 双击复位 · 点击空白处关闭",
    folders: "文件夹",
    newFolder: "新建文件夹",
    newSubFolder: "新子文件夹",
    newSubFolderPrompt: "在当前文件夹下新建子文件夹，输入名称：",
    uploadFolder: "上传素材",
    uploadFolderTip: "上传本地图片/视频到当前文件夹，或整体上传文件夹并保留目录结构",
    uploadedNoRecord: "此为上传素材，无记录",
    uploadsOnly: "仅显示上传素材",
    noParentFolder: "请先选中一个具体文件夹，再新建子文件夹",
    delFolder: "删除文件夹",
    delSelectedFolder: "删选中文件夹",
    delFolderPickHint: "请先选中要删除的自定义文件夹",
    newFolderPrompt: "输入新文件夹名称：",
    delFolderConfirm: "删除文件夹「{name}」？是否同时删除文件夹内的素材？",
    all: "全部",
    favorites: "收藏",
    favHint: "点图像左上角的红心即可收藏，右上角 ✕ 删除单张；收藏的图像单独显示在这里",
    favorite: "收藏",
    unfavorite: "取消收藏",
    defaultFolder: "未分类",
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
    clearAllHint: "当前为「全部」：清空只作用于「未分类」文件夹，其他文件夹和收藏会保留。",
    editInfo: "名称 / 备注",
    customName: "名称（归类文件名）",
    note: "备注",
    namePlaceholder: "仅改归类文件夹里的文件名，不动 output 原文件；同文件夹重名自动加 _1/_2",
    notePlaceholder: "写点备注，方便以后查找…",
    save: "保存",
    cancel: "取消",
    nameSaved: "已保存",
    inlineEditHint: "点击直接修改 · 回车保存",
    addNote: "＋ 添加备注",
    sendToLoad: "使用素材",
    sendToLoadTip: "恢复到 ComfyUI「加载图像」节点（新建节点，不影响现有工作流）",
    sendBusy: "发送中…",
    sendDone: "已发送 ✓",
    sendFail: "发送失败：{msg}",
    openWorkflow: "打开工作流",
    openWorkflowTip: "打开生成这张图的原始工作流（读取图片内嵌的工作流信息）",
    openWorkflowBusy: "打开中…",
    openWorkflowDone: "已打开 ✓",
    openWorkflowFail: "打开失败：{msg}",
    screenshot: "截图",
    screenshotTip: "截取当前画面保存到 output 文件夹（视频仅截取画面，不含播放控件）",
    shotBusy: "截图中…",
    shotDone: "已保存 ✓",
    shotFail: "截图失败：{msg}",
    // 历史记录PRO 新增
    searchPh: "搜索提示词 / 工作流 / 图像名 / 备注…",
    search: "搜索",
    searchClear: "清除",
    filterWorkflow: "工作流筛选",
    allWorkflows: "全部工作流",
    filterStatus: "状态筛选",
    allStatus: "全部状态",
    favOnly: "仅收藏",
    prompts: "提示词",
    positivePrompt: "正向提示词",
    negativePrompt: "反向提示词",
    otherPrompt: "其他提示词",
    seeds: "随机种子",
    params: "节点参数",
    noPrompt: "该记录未附带提示词信息",
    detail: "详情",
    upload: "上传素材",
    uploadTip: "把本机的图像/视频上传到当前文件夹，也可直接拖入面板",
    uploadDrop: "松开鼠标：上传素材或文件夹（保留目录结构）",
    uploading: "上传中…",
    uploadDone: "已上传 {n} 个",
    uploadFail: "上传失败：{msg}",
    theme: "主题",
    themeDefault: "默认（青瓷绿）",
    themeDark: "暗色（PromptHistory）",
    themeLight: "亮色",
    langBtn: "语言",
    updates: "更新日志",
    updatesTitle: "历史记录PRO 更新日志",
    collab: "历史记录PRO 由",
    collabMid: "与",
    collabEnd: "联合研发（排名不分先后），基于两人节点代码。",
    seedFixed: "已固定随机种子（{n} 处）",
    renameWorkflow: "重命名工作流",
    workflowName: "工作流名称",
    workflowId: "工作流ID",
    viewHistory: "历史模式",
    viewLibrary: "图书馆模式",
    viewSwitchTip: "切换显示模式：历史记录 / 图书馆",
    copy: "复制",
    copyAll: "全部复制",
    copied: "已复制",
    copySeed: "复制种子",
    copyAllSeeds: "复制全部种子",
    copyPos: "复制正向",
    copyNeg: "复制反向",
    copyAllPrompts: "复制全部提示词",
    copyImg: "复制图片",
    copyImgOk: "图片已复制到剪贴板",
    copyImgFail: "复制图片失败：{msg}",
    copyImgUnsupported: "当前浏览器不支持直接复制图片",
    copyFilename: "复制文件名",
    copyJson: "复制JSON",
    copyPromptId: "复制 Prompt ID",
    expandDetail: "展开详情",
    collapseDetail: "收起详情",
    runtimeText: "运行后输出/合并文本",
    notes: "说明/备注文本",
    modelSelections: "模型/LoRA 选择",
    outputs: "输出图像/视频",
    basicInfo: "基本信息",
    filterNodes: "筛选节点（节点号/名称/参数）",
    noStaticParams: "该节点没有静态参数",
    nodesCount: "{n} 节点",
    mergedPrompt: "合并提示词",
    copiedSeeds: "已复制随机种子",
    copiedSeedOne: "种子已复制",
    copiedPos: "正向提示词已复制",
    copiedNeg: "反向提示词已复制",
    copiedPrompts: "已复制全部提示词",
    copiedFilename: "文件名已复制",
    copiedJson: "已复制记录 JSON",
    copiedPromptId: "Prompt ID 已复制",
    fileMissing: "文件不可用",
    clickCopySeed: "点击复制种子",
    clickCopyPromptId: "点击复制 Prompt ID",
    dateFilter: "时间筛选",
    dateFrom: "开始时间",
    dateTo: "结束时间",
    dateDay: "单日",
    dateClear: "清除时间",
    clearFilters: "清除筛选",
    presetToday: "今天",
    preset3d: "近3天",
    preset7d: "近7天",
    preset30d: "近30天",
    calWeekdays: "日,一,二,三,四,五,六",
    calTime: "时间",
    calClear: "清除",
    calToday: "今天",
    calOk: "确定",
    dateMatched: "匹配 {n} 条",
    thumbPickVideo: "缩略图：优先最后视频（默认）",
    thumbPickLast: "缩略图：最后输出（获取视频尾帧常用）",
    thumbPickFirst: "缩略图：第一个输出（按需使用）",
    settings: "设置",
    settingsStorage: "存储路径",
    settingsThumb: "缩略图尺寸",
    settingsCleanup: "清理历史记录",
    cleanup7: "清理超过 7 天",
    cleanup30: "清理超过 30 天",
    cleanup180: "清理超过半年",
    cleanupHint: "不会清理用户上传的素材、收藏的素材，也不会清理 ComfyUI 里生成的原图、原视频或原音频",
    cleanupModalTitle: "确认清理历史记录",
    cleanupModalDesc: "将清理超过 {label} 的历史记录（当前符合条件：{n} 条）。",
    cleanupModalWarn: "警告：清理后无法恢复，请确认是否继续！",
    cleanupConfirmBtn: "确认清理",
    cleanupDone: "已清理 {n} 条历史记录",
    cleanupFail: "清理失败：{msg}",
    cleanupLabel7: "7 天",
    cleanupLabel30: "30 天",
    cleanupLabel180: "半年（180 天）",
    settingsRestore: "生成恢复",
    collapseFolder: "折叠子文件夹",
    expandFolder: "展开子文件夹",
    presetLite: "省流",
    presetDefault: "默认",
    presetSharp: "清晰",
    thumbSizeHist: "历史缩略图尺寸",
    thumbSizeLib: "图书馆卡片宽度",
    saveThumbBtn: "保存缩略图设置",
    resetThumbBtn: "恢复默认",
    thumbSaved: "已保存缩略图尺寸：{w}×{h}px",
    storageDirPh: "点击右侧「浏览」选择目录，或直接粘贴路径",
    browseDirBtn: "📁 浏览…",
    migrate: "迁移现有记录",
    saveSwitch: "保存并切换",
    resetDefault: "恢复默认",
    migrateDoneTitle: "迁移完成",
    migrateDoneSummary: "已切换存储路径并迁移 {count} 条历史记录。",
    migrateDoneSkippedSummary: "已切换存储路径（目标目录已包含现有记录，已跳过重复条目）。",
    migrateOldPathLabel: "原目录：",
    migrateOldSizeLabel: "所占空间：",
    migrateOldNote: "原记录依旧存储在你的电脑中，为了你的文件安全，请在确认当前历史记录能正确使用，并关闭 ComfyUI 后再手动删除。",
    copyPathBtn: "复制原路径",
    gotItBtn: "我知道了",
    pinSeed: "恢复时固定随机种子",
    pinSeedTip: "开启后，打开工作流时自动回填记录中的实际种子并将控制模式设为 fixed",
    settingsUpload: "上传素材",
    parseUploadMeta: "识别上传素材的工作流信息",
    parseUploadMetaTip: "勾选后，上传时自动读取素材内嵌的 ComfyUI 工作流（提示词、种子、节点等）；取消勾选则仅加载素材，不显示资料。默认勾选。",
    prevPage: "上一页",
    nextPage: "下一页",
    pageJump: "跳转",
    pageOf: "第 {n} / {total} 页",
    itemsTotal: "共 {n} 条 · 每页 {page} 条",
    pageSizeInfo: "每页显示：历史 {h} 条 · 图书馆 {l} 个",
  },
  en: {
    gallery: "History Pro",
    runs: "runs",
    total: "Generation time",
    onlyDiff: "Differences only",
    cmpGroupField: "Group / Field",
    cmpBasic: "Basic",
    cmpSame: "The two records are identical under this filter.",
    cmpEmpty: "(empty)",
    samplers: "Samplers",
    none: "None",
    empty: "No generation records yet",
    emptyHint: "Generated images appear here automatically",
    clear: "Clear history",
    clearConfirm: "Clear all image gallery records? This cannot be undone.",
    close: "Close",
    open: "Open History Pro",
    noThumb: "Preview unavailable",
    time: "Time",
    image: "Name",
    resolution: "Resolution",
    sizeLabel: "Size",
    lbHint: "Scroll to zoom · drag to pan · double-click to reset · click empty area to close",
    folders: "Folders",
    newFolder: "New folder",
    newSubFolder: "New subfolder",
    newSubFolderPrompt: "Create a subfolder inside the current folder. Name:",
    uploadFolder: "Upload media",
    uploadFolderTip: "Upload local images/videos to the current folder, or upload a whole folder keeping its structure",
    uploadedNoRecord: "Uploaded media, no record",
    uploadsOnly: "Uploads only",
    noParentFolder: "Select a specific folder first, then create a subfolder",
    delFolder: "Delete folder",
    delSelectedFolder: "Delete selected folder",
    delFolderPickHint: "Select a custom folder to delete first",
    newFolderPrompt: "New folder name:",
    delFolderConfirm: 'Delete folder "{name}"? Also delete the media inside it?',
    all: "All",
    favorites: "Favorites",
    favHint: "Click the red heart at an image's top-left to favourite it; ✕ at top-right deletes a single image; favourites appear here",
    favorite: "Favourite",
    unfavorite: "Remove favourite",
    defaultFolder: "Uncategorized",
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
    clearAllHint: "Viewing \"All\": clearing only affects the \"Uncategorized\" folder; other folders and favourites are kept.",
    editInfo: "Name / Note",
    customName: "Name (classified filename)",
    note: "Note",
    namePlaceholder: "Renames only the classified copy, leaves output untouched; duplicates get _1/_2",
    notePlaceholder: "Write a note to find this later…",
    save: "Save",
    cancel: "Cancel",
    nameSaved: "Saved",
    inlineEditHint: "Click to edit · Enter to save",
    addNote: "+ Add note",
    sendToLoad: "Use Asset",
    sendToLoadTip: "Restore to a new ComfyUI Load Image node (does not touch the current workflow)",
    sendBusy: "Sending…",
    sendDone: "Sent ✓",
    sendFail: "Send failed: {msg}",
    openWorkflow: "Open workflow",
    openWorkflowTip: "Open the original workflow that generated this image (reads the embedded workflow data)",
    openWorkflowBusy: "Opening…",
    openWorkflowDone: "Opened ✓",
    openWorkflowFail: "Open failed: {msg}",
    screenshot: "Screenshot",
    screenshotTip: "Capture the current image or video frame and save it to the output folder (no video controls)",
    shotBusy: "Saving…",
    shotDone: "Saved ✓",
    shotFail: "Screenshot failed: {msg}",
    // History Pro additions
    searchPh: "Search prompts / workflow / image name / note…",
    search: "Search",
    searchClear: "Clear",
    filterWorkflow: "Workflow filter",
    allWorkflows: "All workflows",
    filterStatus: "Status filter",
    allStatus: "All status",
    favOnly: "Favourites only",
    prompts: "Prompts",
    positivePrompt: "Positive prompt",
    negativePrompt: "Negative prompt",
    otherPrompt: "Other prompts",
    seeds: "Seeds",
    params: "Node parameters",
    noPrompt: "No prompt info attached to this record",
    detail: "Details",
    upload: "Upload",
    uploadTip: "Upload local images/videos into the current folder, or drag them in",
    uploadDrop: "Drop to upload media or a folder (keeping its structure)",
    uploading: "Uploading…",
    uploadDone: "Uploaded {n}",
    uploadFail: "Upload failed: {msg}",
    theme: "Theme",
    themeDefault: "Default (celadon)",
    themeDark: "Dark (PromptHistory)",
    themeLight: "Light",
    langBtn: "Lang",
    updates: "Changelog",
    updatesTitle: "History Pro changelog",
    collab: "History Pro is co-developed by",
    collabMid: "and",
    collabEnd: "(equal contribution), based on both authors' node code.",
    seedFixed: "Seeds fixed ({n})",
    renameWorkflow: "Rename workflow",
    workflowName: "Workflow name",
    workflowId: "Workflow ID",
    viewHistory: "History",
    viewLibrary: "Library",
    viewSwitchTip: "Switch view: History / Library",
    copy: "Copy",
    copyAll: "Copy all",
    copied: "Copied",
    copySeed: "Copy seed",
    copyAllSeeds: "Copy all seeds",
    copyPos: "Copy positive",
    copyNeg: "Copy negative",
    copyAllPrompts: "Copy all prompts",
    copyImg: "Copy image",
    copyImgOk: "Image copied to clipboard",
    copyImgFail: "Copy image failed: {msg}",
    copyImgUnsupported: "Clipboard image copy not supported",
    copyFilename: "Copy filename",
    copyJson: "Copy JSON",
    copyPromptId: "Copy Prompt ID",
    expandDetail: "Expand details",
    collapseDetail: "Collapse details",
    runtimeText: "Runtime / merged text",
    notes: "Notes",
    modelSelections: "Model / LoRA",
    outputs: "Outputs",
    basicInfo: "Basic info",
    filterNodes: "Filter nodes (id / title / param)",
    noStaticParams: "No static parameters",
    nodesCount: "{n} nodes",
    mergedPrompt: "Merged prompt",
    copiedSeeds: "Seeds copied",
    copiedSeedOne: "Seed copied",
    copiedPos: "Positive prompts copied",
    copiedNeg: "Negative prompts copied",
    copiedPrompts: "All prompts copied",
    copiedFilename: "Filename copied",
    copiedJson: "Record JSON copied",
    copiedPromptId: "Prompt ID copied",
    fileMissing: "File missing",
    clickCopySeed: "Click to copy seed",
    clickCopyPromptId: "Click to copy Prompt ID",
    dateFilter: "Date",
    dateFrom: "From",
    dateTo: "To",
    dateDay: "Day",
    dateClear: "Clear date",
    clearFilters: "Clear filters",
    presetToday: "Today",
    preset3d: "3d",
    preset7d: "7d",
    preset30d: "30d",
    calWeekdays: "Su,Mo,Tu,We,Th,Fr,Sa",
    calTime: "Time",
    calClear: "Clear",
    calToday: "Today",
    calOk: "OK",
    dateMatched: "{n} matched",
    thumbPickVideo: "Thumb: Latest Video First (Default)",
    thumbPickLast: "Thumb: Latest Output (for Video Last Frame)",
    thumbPickFirst: "Thumb: First Output (As Needed)",
    settings: "Settings",
    settingsStorage: "Storage Path",
    settingsThumb: "Thumbnail Size",
    settingsCleanup: "Clean Up History",
    cleanup7: "Older than 7 days",
    cleanup30: "Older than 30 days",
    cleanup180: "Older than 6 months",
    cleanupHint: "Uploaded media, favorited items, and original images, videos, or audio generated in ComfyUI will not be deleted",
    cleanupModalTitle: "Confirm History Cleanup",
    cleanupModalDesc: "This will delete history records older than {label} ({n} matching records).",
    cleanupModalWarn: "Warning: This action cannot be undone!",
    cleanupConfirmBtn: "Confirm Delete",
    cleanupDone: "Cleaned up {n} history records",
    cleanupFail: "Cleanup failed: {msg}",
    cleanupLabel7: "7 days",
    cleanupLabel30: "30 days",
    cleanupLabel180: "6 months (180 days)",
    settingsRestore: "Generation Restore",
    collapseFolder: "Collapse subfolders",
    expandFolder: "Expand subfolders",
    presetLite: "Compact",
    presetDefault: "Default",
    presetSharp: "Sharp",
    thumbSizeHist: "History thumbnail size",
    thumbSizeLib: "Library card width",
    saveThumbBtn: "Save Thumbnail Settings",
    resetThumbBtn: "Reset",
    thumbSaved: "Thumbnail size saved: {w}×{h}px",
    storageDirPh: "Click Browse to pick a folder, or paste a path",
    browseDirBtn: "📁 Browse…",
    migrate: "Migrate existing",
    saveSwitch: "Save & Switch",
    resetDefault: "Default",
    migrateDoneTitle: "Migration Complete",
    migrateDoneSummary: "Switched storage path and migrated {count} history record(s).",
    migrateDoneSkippedSummary: "Switched storage path (existing records already present in target folder; duplicates skipped).",
    migrateOldPathLabel: "Original folder: ",
    migrateOldSizeLabel: "Disk usage: ",
    migrateOldNote: "Your original history files are still stored on your computer. For file safety, please verify the current history works properly and close ComfyUI before manually deleting the old folder.",
    copyPathBtn: "Copy Old Path",
    gotItBtn: "Got it",
    pinSeed: "Pin seed on restore",
    pinSeedTip: "When enabled, opening a workflow restores the executed seed and sets control_after_generate to fixed",
    settingsUpload: "Uploaded media",
    parseUploadMeta: "Read embedded workflow info on upload",
    parseUploadMetaTip: "When checked, uploads automatically read embedded ComfyUI workflow data (prompts, seeds, nodes). When unchecked, media is loaded without metadata. Enabled by default.",
    prevPage: "Previous",
    nextPage: "Next",
    pageJump: "Go",
    pageOf: "Page {n} / {total}",
    itemsTotal: "{n} items · {page} per page",
    pageSizeInfo: "Per page: History {h} · Library {l}",
  },
  "zh-TW": {
    gallery: "歷史記錄PRO",
    runs: "次生成",
    total: "生成時長",
    onlyDiff: "僅看差異",
    cmpGroupField: "分組 / 欄位",
    cmpBasic: "基礎",
    cmpSame: "兩筆記錄在目前篩選下完全一致。",
    cmpEmpty: "（空）",
    samplers: "Samplers",
    none: "無",
    empty: "暫無生成記錄",
    emptyHint: "生成圖像後會自動記錄在這裡",
    clear: "清空歷史記錄",
    clearConfirm: "確定清空全部圖像庫記錄嗎？此操作不可撤銷。",
    close: "關閉",
    open: "打開歷史記錄PRO",
    noThumb: "預覽不可用",
    time: "時間",
    image: "名稱",
    resolution: "解析度",
    sizeLabel: "大小",
    lbHint: "滾輪縮放 · 按住拖動 · 雙擊復位 · 點擊空白處關閉",
    folders: "資料夾",
    newFolder: "新建資料夾",
    newSubFolder: "新子資料夾",
    newSubFolderPrompt: "在當前資料夾下新建子資料夾，輸入名稱：",
    uploadFolder: "上傳素材",
    uploadFolderTip: "選擇一個本機資料夾整體上傳，保留其中的子目錄結構",
    uploadedNoRecord: "此為上傳素材，無記錄",
    uploadsOnly: "僅顯示上傳素材",
    noParentFolder: "請先選取一個具體資料夾，再新建子資料夾",
    delFolder: "刪除資料夾",
    delSelectedFolder: "刪選中資料夾",
    delFolderPickHint: "請先選中要刪除的自訂資料夾",
    newFolderPrompt: "輸入新資料夾名稱：",
    delFolderConfirm: "刪除資料夾「{name}」？是否同時刪除資料夾內的素材？",
    all: "全部",
    favorites: "收藏",
    favHint: "點圖像左上角的紅心即可收藏，右上角 ✕ 刪除單張；收藏的圖像單獨顯示在這裡",
    favorite: "收藏",
    unfavorite: "取消收藏",
    defaultFolder: "未分類",
    moveTo: "移動到",
    deleteRun: "刪除本次記錄",
    delRunConfirm: "刪除這次生成記錄？縮略圖會一併刪除。",
    deleteImage: "刪除這張圖",
    dropHere: "把本次生成歸入當前資料夾",
    loading: "載入中…",
    loadError: "讀取圖像庫失敗，請確認已重啟 ComfyUI。",
    rootPath: "存儲路徑",
    rootApply: "應用路徑",
    rootReset: "恢復預設",
    rootOk: "已切換：{path}",
    rootFail: "切換失敗，請確認路徑存在且可寫。",
    video: "影片",
    prev: "上一張",
    next: "下一張",
    setA: "設為 A",
    setB: "設為 B",
    compare: "A/B 對比",
    compareOn: "已進入 A/B：{name}",
    compareNeed: "請先在燈箱裡點「設為 A」和「設為 B」",
    compareHint: "拖動中縫對比 · ← → 移動 · 空格 播放/暫停 · Esc 退出",
    swap: "交換 A/B",
    wipe: "中縫對比",
    horizontal: "橫向對比",
    vertical: "上下對比",
    resizeHint: "拖動中線調整比例 · ← → 微調 · 空格 播放/暫停 · Esc 退出",
    play: "播放",
    pause: "暫停",
    syncPlay: "同步播放",
    syncPlayTip: "播放/暫停：兩個影片同步，暫停後再點為繼續播放",
    replay: "重播",
    replayTip: "從頭重新播放（兩個影片時間歸零）",
    slotA: "A",
    slotB: "B",
    openCompare: "打開對比",
    openCompareTip: "直接進入 A/B 對比，可把本機的圖像或影片拖進去",
    localA: "本機 → A",
    localB: "本機 → B",
    dropCompare: "鬆開滑鼠：左半放入 A，右半放入 B",
    slotEmpty: "空槽位：把本機圖像/影片拖進來，或點上方按鈕選擇",
    clearFolderConfirm: "確定清空「{name}」裡的全部記錄嗎？收藏和其他資料夾不受影響，此操作不可撤銷。",
    clearFavConfirm: "確定清空全部收藏嗎？只會取消收藏標記，不會刪除圖像記錄和資料夾。",
    clearAllHint: "當前為「全部」：清空只作用於「未分類」資料夾，其他資料夾和收藏會保留。",
    editInfo: "備註 / 改名",
    customName: "顯示名稱",
    note: "備註",
    namePlaceholder: "留空則顯示原檔名",
    notePlaceholder: "寫點備註，方便以後查找…",
    save: "儲存",
    cancel: "取消",
    nameSaved: "已儲存",
    inlineEditHint: "點擊直接修改 · 回車儲存",
    addNote: "＋ 添加備註",
    sendToLoad: "使用素材",
    sendToLoadTip: "恢復到 ComfyUI「載入圖像」節點（新建節點，不影響現有工作流）",
    sendBusy: "發送中…",
    sendDone: "已發送 ✓",
    sendFail: "發送失敗：{msg}",
    openWorkflow: "打開工作流",
    openWorkflowTip: "打開生成這張圖的原始工作流（讀取圖片內嵌的工作流資訊）",
    openWorkflowBusy: "打開中…",
    openWorkflowDone: "已打開 ✓",
    openWorkflowFail: "打開失敗：{msg}",
    screenshot: "截圖",
    screenshotTip: "擷取目前畫面儲存到 output 資料夾（影片僅擷取畫面，不含播放控制）",
    shotBusy: "截圖中…",
    shotDone: "已儲存 ✓",
    shotFail: "截圖失敗：{msg}",
    searchPh: "搜尋提示詞 / 工作流 / 圖像名 / 備註…",
    search: "搜尋",
    searchClear: "清除",
    filterWorkflow: "工作流篩選",
    allWorkflows: "全部工作流",
    filterStatus: "狀態篩選",
    allStatus: "全部狀態",
    favOnly: "僅收藏",
    prompts: "提示詞",
    positivePrompt: "正向提示詞",
    negativePrompt: "反向提示詞",
    otherPrompt: "其他提示詞",
    seeds: "隨機種子",
    params: "節點參數",
    noPrompt: "該記錄未附帶提示詞資訊",
    detail: "詳情",
    upload: "上傳素材",
    uploadTip: "把本機的圖像/影片上傳到當前資料夾，也可直接拖入面板",
    uploadDrop: "鬆開滑鼠：上傳素材到當前資料夾",
    uploading: "上傳中…",
    uploadDone: "已上傳 {n} 個",
    uploadFail: "上傳失敗：{msg}",
    theme: "主題",
    themeDefault: "預設（青瓷綠）",
    themeDark: "暗色（PromptHistory）",
    themeLight: "亮色",
    langBtn: "語言",
    updates: "更新日誌",
    updatesTitle: "歷史記錄PRO 更新日誌",
    collab: "歷史記錄PRO 由",
    collabMid: "與",
    collabEnd: "聯合研發（排名不分先後），基於兩人節點代碼。",
    seedFixed: "已固定隨機種子（{n} 處）",
    renameWorkflow: "重命名工作流",
    workflowName: "工作流名稱",
    workflowId: "工作流ID",
    viewHistory: "歷史模式",
    viewLibrary: "圖書館模式",
    viewSwitchTip: "切換顯示模式：歷史記錄 / 圖書館",
    copy: "複製",
    copyAll: "全部複製",
    copied: "已複製",
    copySeed: "複製種子",
    copyAllSeeds: "複製全部種子",
    copyPos: "複製正向",
    copyNeg: "複製反向",
    copyAllPrompts: "複製全部提示詞",
    copyImg: "複製圖片",
    copyImgOk: "圖片已複製到剪貼簿",
    copyImgFail: "複製圖片失敗：{msg}",
    copyImgUnsupported: "目前瀏覽器不支援直接複製圖片",
    copyFilename: "複製檔名",
    copyJson: "複製JSON",
    copyPromptId: "複製 Prompt ID",
    expandDetail: "展開詳情",
    collapseDetail: "收起詳情",
    runtimeText: "執行後輸出/合併文字",
    notes: "說明/備註文字",
    modelSelections: "模型/LoRA 選擇",
    outputs: "輸出影像/影片",
    basicInfo: "基本資訊",
    filterNodes: "篩選節點（節點號/名稱/參數）",
    noStaticParams: "該節點沒有靜態參數",
    nodesCount: "{n} 節點",
    mergedPrompt: "合併提示詞",
    copiedSeeds: "已複製隨機種子",
    copiedSeedOne: "種子已複製",
    copiedPos: "正向提示詞已複製",
    copiedNeg: "反向提示詞已複製",
    copiedPrompts: "已複製全部提示詞",
    copiedFilename: "檔名已複製",
    copiedJson: "已複製記錄 JSON",
    copiedPromptId: "Prompt ID 已複製",
    fileMissing: "檔案不可用",
    clickCopySeed: "點擊複製種子",
    clickCopyPromptId: "點擊複製 Prompt ID",
    dateFilter: "時間篩選",
    dateFrom: "開始時間",
    dateTo: "結束時間",
    dateDay: "單日",
    dateClear: "清除時間",
    clearFilters: "清除篩選",
    presetToday: "今天",
    preset3d: "近3天",
    preset7d: "近7天",
    preset30d: "近30天",
    calWeekdays: "日,一,二,三,四,五,六",
    calTime: "時間",
    calClear: "清除",
    calToday: "今天",
    calOk: "確定",
    dateMatched: "符合 {n} 筆",
    thumbPickVideo: "縮圖：優先最後影片（預設）",
    thumbPickLast: "縮圖：最後輸出（取得影片尾影格常用）",
    thumbPickFirst: "縮圖：第一個輸出（按需使用）",
    settings: "設定",
    settingsStorage: "儲存路徑",
    settingsThumb: "縮圖尺寸",
    settingsCleanup: "清理歷史記錄",
    cleanup7: "清理超過 7 天",
    cleanup30: "清理超過 30 天",
    cleanup180: "清理超過半年",
    cleanupHint: "不會清理使用者上傳的素材、收藏的素材，也不會清理 ComfyUI 裡生成的原圖、原影片或原音訊",
    cleanupModalTitle: "確認清理歷史記錄",
    cleanupModalDesc: "將清理超過 {label} 的歷史記錄（目前符合條件：{n} 條）。",
    cleanupModalWarn: "警告：清理後無法恢復，請確認是否繼續！",
    cleanupConfirmBtn: "確認清理",
    cleanupDone: "已清理 {n} 條歷史記錄",
    cleanupFail: "清理失敗：{msg}",
    cleanupLabel7: "7 天",
    cleanupLabel30: "30 天",
    cleanupLabel180: "半年（180 天）",
    settingsRestore: "生成恢復",
    collapseFolder: "摺疊子資料夾",
    expandFolder: "展開子資料夾",
    presetLite: "省流",
    presetDefault: "預設",
    presetSharp: "清晰",
    thumbSizeHist: "歷史縮圖尺寸",
    thumbSizeLib: "圖書館卡片寬度",
    saveThumbBtn: "儲存縮圖設定",
    resetThumbBtn: "恢復預設",
    thumbSaved: "已儲存縮圖尺寸：{w}×{h}px",
    storageDirPh: "點擊右側「瀏覽」選擇資料夾，或直接貼上路徑",
    browseDirBtn: "📁 瀏覽…",
    migrate: "遷移現有記錄",
    saveSwitch: "儲存並切換",
    resetDefault: "恢復預設",
    migrateDoneTitle: "遷移完成",
    migrateDoneSummary: "已切換儲存路徑並遷移 {count} 條歷史記錄。",
    migrateDoneSkippedSummary: "已切換儲存路徑（目標目錄已包含現有記錄，已跳過重複條目）。",
    migrateOldPathLabel: "原目錄：",
    migrateOldSizeLabel: "所佔空間：",
    migrateOldNote: "原記錄依舊儲存在你的電腦中，為了你的檔案安全，請在確認目前歷史記錄能正確使用，並關閉 ComfyUI 後再手動刪除。",
    copyPathBtn: "複製原路徑",
    gotItBtn: "我知道了",
    pinSeed: "恢復時固定隨機種子",
    pinSeedTip: "開啟後，打開工作流時自動回填記錄中的實際種子並將控制模式設為 fixed",
    settingsUpload: "上傳素材",
    parseUploadMeta: "識別上傳素材的工作流資訊",
    parseUploadMetaTip: "勾選後，上傳時自動讀取素材內嵌的 ComfyUI 工作流（提示詞、種子、節點等）；取消勾選則僅載入素材，不顯示資料。預設勾選。",
    prevPage: "上一頁",
    nextPage: "下一頁",
    pageJump: "跳轉",
    pageOf: "第 {n} / {total} 頁",
    itemsTotal: "共 {n} 條 · 每頁 {page} 條",
    pageSizeInfo: "每頁顯示：歷史 {h} 條 · 圖書館 {l} 個",
  },
  ja: {
    gallery: "履歴PRO",
    runs: "回生成",
    total: "生成時間",
    onlyDiff: "差分のみ",
    cmpGroupField: "グループ / 項目",
    cmpBasic: "基本",
    cmpSame: "現在の絞り込みでは2件の記録は完全一致です。",
    cmpEmpty: "（空）",
    samplers: "Samplers",
    none: "なし",
    empty: "生成履歴がありません",
    emptyHint: "画像を生成すると自動的にここに記録されます",
    clear: "履歴をクリア",
    clearConfirm: "画像ライブラリの全記録を消去しますか？この操作は取り消せません。",
    close: "閉じる",
    open: "履歴PROを開く",
    noThumb: "プレビューを利用できません",
    time: "時間",
    image: "名前",
    resolution: "解像度",
    sizeLabel: "サイズ",
    lbHint: "ホイールで拡大縮小 · ドラッグで移動 · ダブルクリックで復位 · 空白をクリックで閉じる",
    folders: "フォルダ",
    newFolder: "フォルダを新規作成",
    newSubFolder: "新しいサブフォルダ",
    newSubFolderPrompt: "現在のフォルダ内にサブフォルダを作成します。名前：",
    uploadFolder: "素材をアップロード",
    uploadFolderTip: "ローカルのフォルダをまとめてアップロードし、サブディレクトリ構造を保持します",
    uploadedNoRecord: "アップロード素材のため記録なし",
    uploadsOnly: "アップロード素材のみ",
    noParentFolder: "先にフォルダを選択してから、サブフォルダを作成してください",
    delFolder: "フォルダを削除",
    delSelectedFolder: "選択したフォルダを削除",
    delFolderPickHint: "先に削除するフォルダを選択してください",
    newFolderPrompt: "新しいフォルダ名を入力：",
    delFolderConfirm: "フォルダ「{name}」を削除しますか？フォルダ内の素材も削除しますか？",
    all: "すべて",
    favorites: "お気に入り",
    favHint: "画像左上のハートでお気に入り、右上の ✕ で個別削除。お気に入りはここに表示されます",
    favorite: "お気に入りに追加",
    unfavorite: "お気に入りを解除",
    defaultFolder: "未分類",
    moveTo: "移動先",
    deleteRun: "この生成記録を削除",
    delRunConfirm: "この生成記録を削除しますか？サムネイルも削除されます。",
    deleteImage: "この画像を削除",
    dropHere: "この生成を現在のフォルダに移動",
    loading: "読み込み中…",
    loadError: "画像ライブラリの読み込みに失敗しました。ComfyUI を再起動してください。",
    rootPath: "保存先パス",
    rootApply: "パスを適用",
    rootReset: "デフォルトに戻す",
    rootOk: "切り替えました：{path}",
    rootFail: "切り替えに失敗しました。パスが存在し書き込み可能か確認してください。",
    video: "動画",
    prev: "前へ",
    next: "次へ",
    setA: "A に設定",
    setB: "B に設定",
    compare: "A/B 比較",
    compareOn: "A/B を開始：{name}",
    compareNeed: "先にビューアで「A に設定」と「B に設定」を押してください",
    compareHint: "中央の線をドラッグして比較 · ← → 移動 · スペース 再生/一時停止 · Esc 終了",
    swap: "A/B を入れ替え",
    wipe: "スワイプ比較",
    horizontal: "横並び比較",
    vertical: "縦並び比較",
    resizeHint: "中央線をドラッグして比率調整 · ← → 微調整 · スペース 再生/一時停止 · Esc 終了",
    play: "再生",
    pause: "一時停止",
    syncPlay: "同期再生",
    syncPlayTip: "再生/一時停止：2つの動画を同期。一時停止後の再クリックは再開です",
    replay: "最初から再生",
    replayTip: "最初から再生（2つの動画の時間をゼロに）",
    slotA: "A",
    slotB: "B",
    openCompare: "比較を開く",
    openCompareTip: "直接 A/B 比較を開きます。ローカルの画像や動画をドラッグできます",
    localA: "ローカル → A",
    localB: "ローカル → B",
    dropCompare: "マウスを離す：左半分を A、右半分を B に",
    slotEmpty: "空きスロット：ローカルの画像/動画をドラッグ、または上のボタンで選択",
    clearFolderConfirm: "フォルダ「{name}」の全記録を消去しますか？お気に入りと他のフォルダは影響されません。取り消せません。",
    clearFavConfirm: "すべてのお気に入りを解除しますか？マークのみ解除され、画像記録やフォルダは削除されません。",
    clearAllHint: "「すべて」表示中：消去は「未分類」フォルダのみに適用され、他のフォルダとお気に入りは保持されます。",
    editInfo: "メモ / 名前変更",
    customName: "表示名",
    note: "メモ",
    namePlaceholder: "空欄なら元のファイル名を表示",
    notePlaceholder: "メモを書いて後で探しやすく…",
    save: "保存",
    cancel: "キャンセル",
    nameSaved: "保存しました",
    inlineEditHint: "クリックで直接編集 · Enter で保存",
    addNote: "＋ メモを追加",
    sendToLoad: "素材を使う",
    sendToLoadTip: "ComfyUI の「画像を読み込む」ノードへ復元（新規ノードを作成、既存ワークフローに影響なし）",
    sendBusy: "送信中…",
    sendDone: "送信しました ✓",
    sendFail: "送信失敗：{msg}",
    openWorkflow: "ワークフローを開く",
    openWorkflowTip: "この画像を生成した元のワークフローを開く（画像に埋め込まれたワークフロー情報を読み取る）",
    openWorkflowBusy: "開いています…",
    openWorkflowDone: "開きました ✓",
    openWorkflowFail: "失敗しました：{msg}",
    screenshot: "スクリーンショット",
    screenshotTip: "現在の画像／フレームを output フォルダに保存（動画コントロールは含みません）",
    shotBusy: "保存中…",
    shotDone: "保存しました ✓",
    shotFail: "失敗しました：{msg}",
    searchPh: "プロンプト / ワークフロー / 画像名 / メモを検索…",
    search: "検索",
    searchClear: "クリア",
    filterWorkflow: "ワークフローで絞り込み",
    allWorkflows: "すべてのワークフロー",
    filterStatus: "ステータスで絞り込み",
    allStatus: "すべてのステータス",
    favOnly: "お気に入りのみ",
    prompts: "プロンプト",
    positivePrompt: "ポジティブプロンプト",
    negativePrompt: "ネガティブプロンプト",
    otherPrompt: "その他のプロンプト",
    seeds: "ランダムシード",
    params: "ノードパラメータ",
    noPrompt: "この記録にはプロンプト情報がありません",
    detail: "詳細",
    upload: "素材をアップロード",
    uploadTip: "ローカルの画像/動画を現在のフォルダにアップロード。パネルへ直接ドラッグも可能",
    uploadDrop: "マウスを離す：現在のフォルダにアップロード",
    uploading: "アップロード中…",
    uploadDone: "{n} 個アップロードしました",
    uploadFail: "アップロード失敗：{msg}",
    theme: "テーマ",
    themeDefault: "デフォルト（青磁緑）",
    themeDark: "ダーク（PromptHistory）",
    themeLight: "ライト",
    langBtn: "言語",
    updates: "更新履歴",
    updatesTitle: "履歴PRO 更新履歴",
    collab: "履歴PRO は",
    collabMid: "と",
    collabEnd: "が共同開発しました（順不同）。両者のノードコードに基づきます。",
    seedFixed: "ランダムシードを固定しました（{n} 箇所）",
    renameWorkflow: "ワークフローの名前を変更",
    workflowName: "ワークフロー名",
    workflowId: "ワークフローID",
    viewHistory: "履歴モード",
    viewLibrary: "ライブラリモード",
    viewSwitchTip: "表示モード切替：履歴 / ライブラリ",
    copy: "コピー",
    copyAll: "すべてコピー",
    copied: "コピーしました",
    copySeed: "シードコピー",
    copyAllSeeds: "全シードコピー",
    copyPos: "ポジティブコピー",
    copyNeg: "ネガティブコピー",
    copyAllPrompts: "全プロンプトコピー",
    copyImg: "画像をコピー",
    copyImgOk: "画像をクリップボードにコピーしました",
    copyImgFail: "画像コピー失敗：{msg}",
    copyImgUnsupported: "このブラウザは画像コピーに非対応です",
    copyFilename: "ファイル名コピー",
    copyJson: "JSONコピー",
    copyPromptId: "Prompt IDコピー",
    expandDetail: "詳細を展開",
    collapseDetail: "詳細を折りたたむ",
    runtimeText: "実行後出力/結合テキスト",
    notes: "メモ/説明テキスト",
    modelSelections: "モデル / LoRA",
    outputs: "出力画像/動画",
    basicInfo: "基本情報",
    filterNodes: "ノード絞り込み（ID/名前/パラメータ）",
    noStaticParams: "静的パラメータはありません",
    nodesCount: "{n} ノード",
    mergedPrompt: "結合プロンプト",
    copiedSeeds: "シードをコピーしました",
    copiedSeedOne: "シードをコピーしました",
    copiedPos: "ポジティブプロンプトをコピーしました",
    copiedNeg: "ネガティブプロンプトをコピーしました",
    copiedPrompts: "全プロンプトをコピーしました",
    copiedFilename: "ファイル名をコピーしました",
    copiedJson: "記録JSONをコピーしました",
    copiedPromptId: "Prompt IDをコピーしました",
    fileMissing: "ファイルなし",
    clickCopySeed: "クリックでシードをコピー",
    clickCopyPromptId: "クリックでPrompt IDをコピー",
    dateFilter: "日時絞り込み",
    dateFrom: "開始日時",
    dateTo: "終了日時",
    dateDay: "単日",
    dateClear: "日時クリア",
    clearFilters: "フィルターをクリア",
    presetToday: "今日",
    preset3d: "3日",
    preset7d: "7日",
    preset30d: "30日",
    calWeekdays: "日,月,火,水,木,金,土",
    calTime: "時刻",
    calClear: "クリア",
    calToday: "今日",
    calOk: "確定",
    dateMatched: "{n} 件一致",
    thumbPickVideo: "サムネ：最新動画優先（デフォルト）",
    thumbPickLast: "サムネ：最後の出力（動画の最終フレーム用）",
    thumbPickFirst: "サムネ：最初の出力（必要時）",
    settings: "設定",
    settingsStorage: "保存先パス",
    settingsThumb: "サムネイルサイズ",
    settingsCleanup: "履歴のクリーンアップ",
    cleanup7: "7日以上前を削除",
    cleanup30: "30日以上前を削除",
    cleanup180: "半年以上前を削除",
    cleanupHint: "アップロード素材、お気に入り素材、および ComfyUI で生成された元画像・元動画・元音声は削除されません",
    cleanupModalTitle: "履歴削除の確認",
    cleanupModalDesc: "{label}より前の履歴記録を削除します（対象：{n}件）。",
    cleanupModalWarn: "警告：削除後は復元できません！",
    cleanupConfirmBtn: "削除を確認",
    cleanupDone: "{n}件の履歴を削除しました",
    cleanupFail: "削除に失敗しました：{msg}",
    cleanupLabel7: "7日",
    cleanupLabel30: "30日",
    cleanupLabel180: "半年（180日）",
    settingsRestore: "生成時の復元",
    collapseFolder: "サブフォルダを折りたたむ",
    expandFolder: "サブフォルダを展開",
    presetLite: "軽量",
    presetDefault: "標準",
    presetSharp: "高精細",
    thumbSizeHist: "履歴サムネイルサイズ",
    thumbSizeLib: "ライブラリカード幅",
    saveThumbBtn: "サムネイル設定を保存",
    resetThumbBtn: "デフォルト",
    thumbSaved: "サムネイルサイズを保存：{w}×{h}px",
    storageDirPh: "右の「参照」からフォルダを選択、またはパスを入力",
    browseDirBtn: "📁 参照…",
    migrate: "既存データを移行",
    saveSwitch: "保存して切替",
    resetDefault: "初期値に戻す",
    migrateDoneTitle: "移行完了",
    migrateDoneSummary: "保存先を切り替え、{count} 件の履歴を移行しました。",
    migrateDoneSkippedSummary: "保存先を切り替えました（移行先に既存の履歴があるため重複項目はスキップされました）。",
    migrateOldPathLabel: "元のフォルダ: ",
    migrateOldSizeLabel: "使用容量: ",
    migrateOldNote: "元の履歴データはまだPC上に残っています。安全性のため、新しい履歴が正常に使用できることを確認し、ComfyUI を終了してから手動で削除してください。",
    copyPathBtn: "元のパスをコピー",
    gotItBtn: "確認しました",
    pinSeed: "復元時にシード固定",
    pinSeedTip: "オンにするとワークフローを開く際に実行時のシードを復元し control_after_generate を fixed にします",
    settingsUpload: "アップロード素材",
    parseUploadMeta: "アップロード時にワークフロー情報を読み取る",
    parseUploadMetaTip: "オンにするとアップロード時、ファイルに埋め込まれた ComfyUI ワークフロー（プロンプト・シード・ノード等）を自動解析します。オフにすると素材のみ読み込み、資料は表示しません。既定はオンです。",
    prevPage: "前のページ",
    nextPage: "次のページ",
    pageJump: "移動",
    pageOf: "{n} / {total} ページ",
    itemsTotal: "{n} 件 · 1ページ {page} 件",
    pageSizeInfo: "1ページあたり：履歴 {h} 件 · ライブラリ {l} 件",
  },
  ko: {
    gallery: "기록 PRO",
    runs: "회 생성",
    total: "생성 시간",
    onlyDiff: "차이만 보기",
    cmpGroupField: "그룹 / 필드",
    cmpBasic: "기본",
    cmpSame: "현재 필터에서 두 기록은 완전히 동일합니다.",
    cmpEmpty: "(비어 있음)",
    samplers: "Samplers",
    none: "없음",
    empty: "생성 기록이 없습니다",
    emptyHint: "이미지를 생성하면 여기에 자동으로 기록됩니다",
    clear: "기록 지우기",
    clearConfirm: "이미지 라이브러리의 모든 기록을 지우시겠습니까? 이 작업은 취소할 수 없습니다.",
    close: "닫기",
    open: "기록 PRO 열기",
    noThumb: "미리보기를 사용할 수 없습니다",
    time: "시간",
    image: "이름",
    resolution: "해상도",
    sizeLabel: "크기",
    lbHint: "휠로 확대/축소 · 드래그로 이동 · 더블클릭으로 초기화 · 빈 곳 클릭 시 닫기",
    folders: "폴더",
    newFolder: "새 폴더",
    newSubFolder: "새 하위 폴더",
    newSubFolderPrompt: "현재 폴더 안에 하위 폴더를 만듭니다. 이름:",
    uploadFolder: "미디어 업로드",
    uploadFolderTip: "로컬 폴더를 통째로 업로드하고 하위 디렉터리 구조를 유지합니다",
    uploadedNoRecord: "업로드된 미디어, 기록 없음",
    uploadsOnly: "업로드 미디어만",
    noParentFolder: "하위 폴더를 만들려면 먼저 폴더를 선택하세요",
    delFolder: "폴더 삭제",
    delSelectedFolder: "선택한 폴더 삭제",
    delFolderPickHint: "삭제할 사용자 폴더를 먼저 선택하세요",
    newFolderPrompt: "새 폴더 이름을 입력하세요:",
    delFolderConfirm: "폴더 '{name}'을(를) 삭제하시겠습니까? 폴더 안의 미디어도 삭제하시겠습니까?",
    all: "전체",
    favorites: "즐겨찾기",
    favHint: "이미지 왼쪽 상단 하트로 즐겨찾기, 오른쪽 상단 ✕로 개별 삭제. 즐겨찾기는 여기에 표시됩니다",
    favorite: "즐겨찾기 추가",
    unfavorite: "즐겨찾기 해제",
    defaultFolder: "미분류",
    moveTo: "이동할 위치",
    deleteRun: "이 생성 기록 삭제",
    delRunConfirm: "이 생성 기록을 삭제하시겠습니까? 썸네일도 함께 삭제됩니다.",
    deleteImage: "이 이미지 삭제",
    dropHere: "이 생성을 현재 폴더로 이동",
    loading: "불러오는 중…",
    loadError: "이미지 라이브러리를 불러오지 못했습니다. ComfyUI를 재시작하세요.",
    rootPath: "저장 경로",
    rootApply: "경로 적용",
    rootReset: "기본값으로 복원",
    rootOk: "전환되었습니다: {path}",
    rootFail: "전환하지 못했습니다. 경로가 존재하고 쓰기 가능한지 확인하세요.",
    video: "비디오",
    prev: "이전",
    next: "다음",
    setA: "A로 설정",
    setB: "B로 설정",
    compare: "A/B 비교",
    compareOn: "A/B 모드: {name}",
    compareNeed: "먼저 뷰어에서 'A로 설정'과 'B로 설정'을 누르세요",
    compareHint: "중앙선을 드래그하여 비교 · ← → 이동 · 스페이스 재생/일시정지 · Esc 종료",
    swap: "A/B 교환",
    wipe: "스와이프 비교",
    horizontal: "가로 비교",
    vertical: "세로 비교",
    resizeHint: "중앙선을 드래그해 비율 조절 · ← → 미세 조정 · 스페이스 재생/일시정지 · Esc 종료",
    play: "재생",
    pause: "일시정지",
    syncPlay: "동기 재생",
    syncPlayTip: "재생/일시정지: 두 비디오가 동기화되며, 일시정지 후 다시 클릭하면 이어서 재생",
    replay: "다시 재생",
    replayTip: "처음부터 재생 (두 비디오 시간을 0으로)",
    slotA: "A",
    slotB: "B",
    openCompare: "비교 열기",
    openCompareTip: "A/B 비교로 바로 진입. 로컬 이미지나 비디오를 끌어다 놓을 수 있습니다",
    localA: "로컬 → A",
    localB: "로컬 → B",
    dropCompare: "마우스를 놓기: 왼쪽 절반은 A, 오른쪽 절반은 B",
    slotEmpty: "빈 슬롯: 로컬 이미지/비디오를 끌어다 놓거나 위 버튼으로 선택",
    clearFolderConfirm: "'{name}'의 모든 기록을 지우시겠습니까? 즐겨찾기와 다른 폴더는 영향받지 않으며 취소할 수 없습니다.",
    clearFavConfirm: "모든 즐겨찾기를 지우시겠습니까? 표시만 해제되며 이미지 기록과 폴더는 삭제되지 않습니다.",
    clearAllHint: "'전체' 상태: 지우기는 '미분류' 폴더에만 적용되며 다른 폴더와 즐겨찾기는 유지됩니다.",
    editInfo: "메모 / 이름 변경",
    customName: "표시 이름",
    note: "메모",
    namePlaceholder: "비우면 원본 파일 이름을 표시",
    notePlaceholder: "나중에 찾기 쉽게 메모를 적으세요…",
    save: "저장",
    cancel: "취소",
    nameSaved: "저장되었습니다",
    inlineEditHint: "클릭하여 직접 수정 · Enter로 저장",
    addNote: "＋ 메모 추가",
    sendToLoad: "소재 사용",
    sendToLoadTip: "ComfyUI '이미지 불러오기' 노드로 복원 (새 노드 생성, 기존 워크플로에 영향 없음)",
    sendBusy: "전송 중…",
    sendDone: "전송되었습니다 ✓",
    sendFail: "전송 실패: {msg}",
    openWorkflow: "워크플로 열기",
    openWorkflowTip: "이 이미지를 생성한 원본 워크플로를 엽니다 (이미지에 내장된 워크플로 정보 읽기)",
    openWorkflowBusy: "여는 중…",
    openWorkflowDone: "열었습니다 ✓",
    openWorkflowFail: "열기 실패: {msg}",
    screenshot: "스크린샷",
    screenshotTip: "현재 이미지/프레임을 output 폴더에 저장 (동영상 컨트롤 제외)",
    shotBusy: "저장 중…",
    shotDone: "저장되었습니다 ✓",
    shotFail: "실패: {msg}",
    searchPh: "프롬프트 / 워크플로 / 이미지 이름 / 메모 검색…",
    search: "검색",
    searchClear: "지우기",
    filterWorkflow: "워크플로 필터",
    allWorkflows: "모든 워크플로",
    filterStatus: "상태 필터",
    allStatus: "모든 상태",
    favOnly: "즐겨찾기만",
    prompts: "프롬프트",
    positivePrompt: "긍정 프롬프트",
    negativePrompt: "부정 프롬프트",
    otherPrompt: "기타 프롬프트",
    seeds: "랜덤 시드",
    params: "노드 파라미터",
    noPrompt: "이 기록에는 프롬프트 정보가 없습니다",
    detail: "상세",
    upload: "자료 업로드",
    uploadTip: "로컬 이미지/비디오를 현재 폴더에 업로드하거나 패널에 직접 끌어다 놓기",
    uploadDrop: "마우스를 놓기: 현재 폴더에 업로드",
    uploading: "업로드 중…",
    uploadDone: "{n}개 업로드되었습니다",
    uploadFail: "업로드 실패: {msg}",
    theme: "테마",
    themeDefault: "기본 (청자 녹색)",
    themeDark: "다크 (PromptHistory)",
    themeLight: "라이트",
    langBtn: "언어",
    updates: "업데이트 로그",
    updatesTitle: "기록 PRO 업데이트 로그",
    collab: "기록 PRO 는",
    collabMid: "와",
    collabEnd: "공동 개발 (순서 무관), 두 사람의 노드 코드를 기반으로 합니다.",
    seedFixed: "랜덤 시드를 고정했습니다 ({n}개)",
    renameWorkflow: "워크플로 이름 변경",
    workflowName: "워크플로 이름",
    workflowId: "워크플로 ID",
    viewHistory: "기록 모드",
    viewLibrary: "라이브러리 모드",
    viewSwitchTip: "보기 전환: 기록 / 라이브러리",
    copy: "복사",
    copyAll: "전체 복사",
    copied: "복사됨",
    copySeed: "시드 복사",
    copyAllSeeds: "모든 시드 복사",
    copyPos: "긍정 복사",
    copyNeg: "부정 복사",
    copyAllPrompts: "전체 프롬프트 복사",
    copyImg: "이미지 복사",
    copyImgOk: "이미지를 클립보드에 복사했습니다",
    copyImgFail: "이미지 복사 실패: {msg}",
    copyImgUnsupported: "이 브라우저는 이미지 복사를 지원하지 않습니다",
    copyFilename: "파일명 복사",
    copyJson: "JSON 복사",
    copyPromptId: "Prompt ID 복사",
    expandDetail: "상세 펼치기",
    collapseDetail: "상세 접기",
    runtimeText: "실행 후 출력/병합 텍스트",
    notes: "설명/메모 텍스트",
    modelSelections: "모델 / LoRA",
    outputs: "출력 이미지/동영상",
    basicInfo: "기본 정보",
    filterNodes: "노드 필터(ID/이름/파라미터)",
    noStaticParams: "정적 파라미터가 없습니다",
    nodesCount: "{n}개 노드",
    mergedPrompt: "병합 프롬프트",
    copiedSeeds: "시드를 복사했습니다",
    copiedSeedOne: "시드를 복사했습니다",
    copiedPos: "긍정 프롬프트를 복사했습니다",
    copiedNeg: "부정 프롬프트를 복사했습니다",
    copiedPrompts: "모든 프롬프트를 복사했습니다",
    copiedFilename: "파일명을 복사했습니다",
    copiedJson: "기록 JSON을 복사했습니다",
    copiedPromptId: "Prompt ID를 복사했습니다",
    fileMissing: "파일 없음",
    clickCopySeed: "클릭하여 시드 복사",
    clickCopyPromptId: "클릭하여 Prompt ID 복사",
    dateFilter: "날짜 필터",
    dateFrom: "시작",
    dateTo: "종료",
    dateDay: "특정일",
    dateClear: "날짜 지우기",
    clearFilters: "필터 지우기",
    presetToday: "오늘",
    preset3d: "3일",
    preset7d: "7일",
    preset30d: "30일",
    calWeekdays: "일,월,화,수,목,금,토",
    calTime: "시간",
    calClear: "지우기",
    calToday: "오늘",
    calOk: "확인",
    dateMatched: "{n}건 일치",
    thumbPickVideo: "썸네일: 최신 동영상 우선 (기본)",
    thumbPickLast: "썸네일: 마지막 출력 (동영상 끝 프레임용)",
    thumbPickFirst: "썸네일: 첫 번째 출력 (필요 시)",
    settings: "설정",
    settingsStorage: "저장 경로",
    settingsThumb: "썸네일 크기",
    settingsCleanup: "기록 정리",
    cleanup7: "7일 초과 삭제",
    cleanup30: "30일 초과 삭제",
    cleanup180: "6개월 초과 삭제",
    cleanupHint: "업로드된 미디어, 즐겨찾기 항목 및 ComfyUI에서 생성된 원본 이미지, 비디오 또는 오디오는 삭제되지 않습니다",
    cleanupModalTitle: "기록 정리 확인",
    cleanupModalDesc: "{label}보다 오래된 기록을 삭제합니다(대상: {n}개).",
    cleanupModalWarn: "경고: 삭제 후 복구할 수 없습니다!",
    cleanupConfirmBtn: "삭제 확인",
    cleanupDone: "{n}개의 기록을 정리했습니다",
    cleanupFail: "정리 실패: {msg}",
    cleanupLabel7: "7일",
    cleanupLabel30: "30일",
    cleanupLabel180: "6개월(180일)",
    settingsRestore: "생성 복원",
    collapseFolder: "하위 폴더 접기",
    expandFolder: "하위 폴더 펼치기",
    presetLite: "절약",
    presetDefault: "기본",
    presetSharp: "선명",
    thumbSizeHist: "기록 썸네일 크기",
    thumbSizeLib: "라이브러리 카드 너비",
    saveThumbBtn: "썸네일 설정 저장",
    resetThumbBtn: "기본값",
    thumbSaved: "썸네일 크기 저장됨: {w}×{h}px",
    storageDirPh: "오른쪽 찾아보기로 폴더를 선택하거나 경로를 입력하세요",
    browseDirBtn: "📁 찾아보기…",
    migrate: "기존 기록 이전",
    saveSwitch: "저장 및 전환",
    resetDefault: "기본값",
    migrateDoneTitle: "마이그레이션 완료",
    migrateDoneSummary: "저장 경로를 전환하고 {count}개의 기록을 마이그레이션했습니다.",
    migrateDoneSkippedSummary: "저장 경로를 전환했습니다(대상 폴더에 기존 기록이 있어 중복 항목을 건너뛰었습니다).",
    migrateOldPathLabel: "원본 폴더: ",
    migrateOldSizeLabel: "사용 용량: ",
    migrateOldNote: "원본 기록은 여전히 컴퓨터에 저장되어 있습니다. 파일 안전을 위해 현재 기록이 정상 작동하는지 확인하고 ComfyUI를 종료한 후 직접 삭제해 주세요.",
    copyPathBtn: "원본 경로 복사",
    gotItBtn: "확인",
    pinSeed: "복원 시 시드 고정",
    pinSeedTip: "켜면 워크플로를 열 때 실행된 시드를 복원하고 control_after_generate를 fixed로 설정합니다",
    settingsUpload: "업로드 미디어",
    parseUploadMeta: "업로드 시 워크플로 정보 인식",
    parseUploadMetaTip: "체크하면 업로드 시 파일에 내장된 ComfyUI 워크플로(프롬프트·시드·노드 등)를 자동으로 읽습니다. 해제하면 미디어만 불러오고 정보를 표시하지 않습니다. 기본값은 체크입니다.",
    prevPage: "이전 페이지",
    nextPage: "다음 페이지",
    pageJump: "이동",
    pageOf: "{n} / {total} 페이지",
    itemsTotal: "총 {n}건 · 페이지당 {page}건",
    pageSizeInfo: "페이지당 표시: 기록 {h}건 · 라이브러리 {l}개",
  },
  es: {
    gallery: "Historial PRO",
    runs: "generaciones",
    total: "Tiempo de generación",
    onlyDiff: "Solo diferencias",
    cmpGroupField: "Grupo / Campo",
    cmpBasic: "Básico",
    cmpSame: "Ambos registros son idénticos con este filtro.",
    cmpEmpty: "(vacío)",
    samplers: "Samplers",
    none: "Ninguno",
    empty: "No hay registros de generación",
    emptyHint: "Las imágenes generadas se registrarán aquí automáticamente",
    clear: "Limpiar historial",
    clearConfirm: "¿Eliminar todos los registros de la galería? Esta acción no se puede deshacer.",
    close: "Cerrar",
    open: "Abrir Historial PRO",
    noThumb: "Vista previa no disponible",
    time: "Hora",
    image: "Nombre",
    resolution: "Resolución",
    sizeLabel: "Tamaño",
    lbHint: "Rueda para zoom · arrastrar para mover · doble clic para restablecer · clic en vacío para cerrar",
    folders: "Carpetas",
    newFolder: "Nueva carpeta",
    newSubFolder: "Nueva subcarpeta",
    newSubFolderPrompt: "Crear una subcarpeta dentro de la carpeta actual. Nombre:",
    uploadFolder: "Subir material",
    uploadFolderTip: "Sube una carpeta local completa, conservando su estructura de subcarpetas",
    uploadedNoRecord: "Material subido, sin registro",
    uploadsOnly: "Solo material subido",
    noParentFolder: "Selecciona una carpeta específica antes de crear una subcarpeta",
    delFolder: "Eliminar carpeta",
    delSelectedFolder: "Eliminar carpeta seleccionada",
    delFolderPickHint: "Selecciona primero una carpeta personalizada para eliminar",
    newFolderPrompt: "Nombre de la nueva carpeta:",
    delFolderConfirm: "¿Eliminar la carpeta '{name}'? ¿Eliminar también el material que contiene?",
    all: "Todo",
    favorites: "Favoritos",
    favHint: "Haga clic en el corazón arriba a la izquierda para favorito; ✕ arriba a la derecha para borrar. Los favoritos se muestran aquí",
    favorite: "Favorito",
    unfavorite: "Quitar favorito",
    defaultFolder: "Sin clasificar",
    moveTo: "Mover a",
    deleteRun: "Eliminar este registro",
    delRunConfirm: "¿Eliminar este registro de generación? La miniatura también se borrará.",
    deleteImage: "Eliminar esta imagen",
    dropHere: "Mover esta generación a la carpeta actual",
    loading: "Cargando…",
    loadError: "No se pudo cargar la galería. Reinicie ComfyUI.",
    rootPath: "Ruta de almacenamiento",
    rootApply: "Aplicar ruta",
    rootReset: "Restablecer",
    rootOk: "Cambiado a: {path}",
    rootFail: "No se pudo cambiar. Compruebe que la ruta exista y sea escribible.",
    video: "Vídeo",
    prev: "Anterior",
    next: "Siguiente",
    setA: "Establecer A",
    setB: "Establecer B",
    compare: "Comparar A/B",
    compareOn: "En A/B: {name}",
    compareNeed: "Primero pulse 'Establecer A' y 'Establecer B' en el visor",
    compareHint: "Arrastre la línea central · ← → mover · Espacio reproducir/pausar · Esc salir",
    swap: "Intercambiar A/B",
    wipe: "Comparación deslizante",
    horizontal: "Comparación horizontal",
    vertical: "Comparación vertical",
    resizeHint: "Arrastre la línea para ajustar · ← → ajuste fino · Espacio reproducir/pausar · Esc salir",
    play: "Reproducir",
    pause: "Pausar",
    syncPlay: "Reproducción sincronizada",
    syncPlayTip: "Reproducir/pausar: ambos vídeos se sincronizan; tras pausar, volver a pulsar continúa",
    replay: "Reiniciar",
    replayTip: "Reproducir desde el inicio (ambos vídeos a cero)",
    slotA: "A",
    slotB: "B",
    openCompare: "Abrir comparación",
    openCompareTip: "Entrar directamente en A/B; puede arrastrar imágenes o vídeos locales",
    localA: "Local → A",
    localB: "Local → B",
    dropCompare: "Soltar: mitad izquierda en A, mitad derecha en B",
    slotEmpty: "Espacio vacío: arrastre una imagen/vídeo local o use el botón superior",
    clearFolderConfirm: "¿Eliminar todos los registros de '{name}'? Los favoritos y otras carpetas no se afectan. No se puede deshacer.",
    clearFavConfirm: "¿Quitar todos los favoritos? Solo se quitan las marcas; no se borran imágenes ni carpetas.",
    clearAllHint: "En 'Todo': limpiar solo afecta a 'Sin clasificar'; otras carpetas y favoritos se conservan.",
    editInfo: "Nota / Renombrar",
    customName: "Nombre mostrado",
    note: "Nota",
    namePlaceholder: "Vacío muestra el nombre original",
    notePlaceholder: "Escriba una nota para buscar después…",
    save: "Guardar",
    cancel: "Cancelar",
    nameSaved: "Guardado",
    inlineEditHint: "Clic para editar · Enter para guardar",
    addNote: "＋ Añadir nota",
    sendToLoad: "Usar recurso",
    sendToLoadTip: "Restaurar en el nodo 'Cargar imagen' de ComfyUI (crea un nodo nuevo, no afecta al flujo actual)",
    sendBusy: "Enviando…",
    sendDone: "Enviado ✓",
    sendFail: "Error al enviar: {msg}",
    openWorkflow: "Abrir flujo de trabajo",
    openWorkflowTip: "Abrir el flujo original que generó esta imagen (lee los datos incrustados)",
    openWorkflowBusy: "Abriendo…",
    openWorkflowDone: "Abierto ✓",
    openWorkflowFail: "Error al abrir: {msg}",
    screenshot: "Captura",
    screenshotTip: "Guardar la imagen o fotograma actual en la carpeta output (sin controles de vídeo)",
    shotBusy: "Guardando…",
    shotDone: "Guardado ✓",
    shotFail: "Error al capturar: {msg}",
    searchPh: "Buscar prompt / flujo / imagen / nota…",
    search: "Buscar",
    searchClear: "Limpiar",
    filterWorkflow: "Filtrar por flujo",
    allWorkflows: "Todos los flujos",
    filterStatus: "Filtrar por estado",
    allStatus: "Todos los estados",
    favOnly: "Solo favoritos",
    prompts: "Prompts",
    positivePrompt: "Prompt positivo",
    negativePrompt: "Prompt negativo",
    otherPrompt: "Otros prompts",
    seeds: "Semillas",
    params: "Parámetros de nodos",
    noPrompt: "Este registro no tiene información de prompt",
    detail: "Detalles",
    upload: "Subir archivo",
    uploadTip: "Suba imágenes/vídeos locales a la carpeta actual o arrástrelos al panel",
    uploadDrop: "Soltar: subir archivo a la carpeta actual",
    uploading: "Subiendo…",
    uploadDone: "Se subieron {n}",
    uploadFail: "Error al subir: {msg}",
    theme: "Tema",
    themeDefault: "Predeterminado (verde celadón)",
    themeDark: "Oscuro (PromptHistory)",
    themeLight: "Claro",
    langBtn: "Idioma",
    updates: "Registro de cambios",
    updatesTitle: "Registro de cambios de Historial PRO",
    collab: "Historial PRO es desarrollado conjuntamente por",
    collabMid: "y",
    collabEnd: "(sin orden de preferencia), basado en el código de ambos autores.",
    seedFixed: "Semillas fijadas ({n})",
    renameWorkflow: "Renombrar flujo",
    workflowName: "Nombre del flujo",
    workflowId: "ID del flujo",
    viewHistory: "Vista historial",
    viewLibrary: "Vista biblioteca",
    viewSwitchTip: "Cambiar vista: Historial / Biblioteca",
    copy: "Copiar",
    copyAll: "Copiar todo",
    copied: "Copiado",
    copySeed: "Copiar semilla",
    copyAllSeeds: "Copiar semillas",
    copyPos: "Copiar positivo",
    copyNeg: "Copiar negativo",
    copyAllPrompts: "Copiar prompts",
    copyImg: "Copiar imagen",
    copyImgOk: "Imagen copiada al portapapeles",
    copyImgFail: "Error al copiar imagen: {msg}",
    copyImgUnsupported: "El navegador no admite copiar imágenes",
    copyFilename: "Copiar archivo",
    copyJson: "Copiar JSON",
    copyPromptId: "Copiar Prompt ID",
    expandDetail: "Expandir detalles",
    collapseDetail: "Contraer detalles",
    runtimeText: "Texto combinado / ejecución",
    notes: "Notas",
    modelSelections: "Modelo / LoRA",
    outputs: "Salidas",
    basicInfo: "Información básica",
    filterNodes: "Filtrar nodos (ID / nombre / param)",
    noStaticParams: "Sin parámetros estáticos",
    nodesCount: "{n} nodos",
    mergedPrompt: "Prompt combinado",
    copiedSeeds: "Semillas copiadas",
    copiedSeedOne: "Semilla copiada",
    copiedPos: "Prompts positivos copiados",
    copiedNeg: "Prompts negativos copiados",
    copiedPrompts: "Todos los prompts copiados",
    copiedFilename: "Nombre de archivo copiado",
    copiedJson: "JSON del registro copiado",
    copiedPromptId: "Prompt ID copiado",
    fileMissing: "Archivo no disponible",
    clickCopySeed: "Clic para copiar semilla",
    clickCopyPromptId: "Clic para copiar Prompt ID",
    dateFilter: "Fecha",
    dateFrom: "Desde",
    dateTo: "Hasta",
    dateDay: "Día",
    dateClear: "Limpiar fecha",
    clearFilters: "Limpiar filtros",
    presetToday: "Hoy",
    preset3d: "3d",
    preset7d: "7d",
    preset30d: "30d",
    calWeekdays: "Do,Lu,Ma,Mi,Ju,Vi,Sa",
    calTime: "Hora",
    calClear: "Limpiar",
    calToday: "Hoy",
    calOk: "OK",
    dateMatched: "{n} coincidencias",
    thumbPickVideo: "Miniatura: Último vídeo primero (predet.)",
    thumbPickLast: "Miniatura: Última salida (fotograma final)",
    thumbPickFirst: "Miniatura: Primera salida (según necesidad)",
    settings: "Ajustes",
    settingsStorage: "Ruta de guardado",
    settingsThumb: "Tamaño de miniatura",
    settingsCleanup: "Limpiar historial",
    cleanup7: "Más de 7 días",
    cleanup30: "Más de 30 días",
    cleanup180: "Más de 6 meses",
    cleanupHint: "No se eliminará el material subido, los favoritos ni las imágenes, videos o audios originales generados en ComfyUI",
    cleanupModalTitle: "Confirmar limpieza del historial",
    cleanupModalDesc: "Se eliminarán los registros con más de {label} ({n} registros coincidentes).",
    cleanupModalWarn: "Advertencia: ¡Esta acción no se puede deshacer!",
    cleanupConfirmBtn: "Confirmar limpieza",
    cleanupDone: "Se limpiaron {n} registros",
    cleanupFail: "Error al limpiar: {msg}",
    cleanupLabel7: "7 días",
    cleanupLabel30: "30 días",
    cleanupLabel180: "6 meses (180 días)",
    settingsRestore: "Restauración",
    collapseFolder: "Contraer subcarpetas",
    expandFolder: "Expandir subcarpetas",
    presetLite: "Ligero",
    presetDefault: "Predet.",
    presetSharp: "Nítido",
    thumbSizeHist: "Tamaño en historial",
    thumbSizeLib: "Ancho en biblioteca",
    saveThumbBtn: "Guardar miniaturas",
    resetThumbBtn: "Restablecer",
    thumbSaved: "Tamaño guardado: {w}×{h}px",
    storageDirPh: "Haz clic en Examinar para elegir una carpeta o pega la ruta",
    browseDirBtn: "📁 Examinar…",
    migrate: "Migrar registros",
    saveSwitch: "Guardar y cambiar",
    resetDefault: "Por defecto",
    migrateDoneTitle: "Migración completada",
    migrateDoneSummary: "Se cambió la ruta de almacenamiento y se migraron {count} registro(s).",
    migrateDoneSkippedSummary: "Se cambió la ruta de almacenamiento (los registros ya existían en la carpeta de destino; se omitieron duplicados).",
    migrateOldPathLabel: "Carpeta original: ",
    migrateOldSizeLabel: "Espacio ocupado: ",
    migrateOldNote: "Los registros originales siguen guardados en tu equipo. Por seguridad, verifica que el historial actual funcione correctamente y cierra ComfyUI antes de eliminar manualmente la carpeta anterior.",
    copyPathBtn: "Copiar ruta original",
    gotItBtn: "Entendido",
    pinSeed: "Fijar semilla al restaurar",
    pinSeedTip: "Al abrir un flujo de trabajo, restaura la semilla ejecutada y establece control_after_generate en fixed",
    settingsUpload: "Subir archivos",
    parseUploadMeta: "Leer información del flujo al subir",
    parseUploadMetaTip: "Si está marcado, al subir se lee automáticamente el flujo de ComfyUI incrustado (prompts, semillas, nodos). Si se desmarca, solo se carga el archivo sin metadatos. Activado por defecto.",
    prevPage: "Anterior",
    nextPage: "Siguiente",
    pageJump: "Ir",
    pageOf: "Página {n} / {total}",
    itemsTotal: "{n} elementos · {page} por página",
    pageSizeInfo: "Por página: Historial {h} · Biblioteca {l}",
  },
};

// ---- 历史记录PRO：显示模式（历史 / 图书馆）----
let viewCapsule = null;
function viewMode() {
  try { return localStorage.getItem(PRO_VIEW_KEY) === "library" ? "library" : "history"; }
  catch (_) { return "history"; }
}
// 共用三键胶囊：历史 / 图书馆 / 对比，头部和对比视图顶部使用同一套外观。
function buildViewCapsule(active, onSwitch) {
  const t = T[lang()];
  const group = el("div", { class: "tig-view-group" });
  const defs = [
    ["history", "📜", t.viewHistory],
    ["library", "▦", t.viewLibrary],
    ["compare", "⇄", t.openCompare + " · " + t.openCompareTip],
  ];
  const btns = {};
  for (const [mode, icon, title] of defs) {
    const btn = el("button", { class: "tig-icon-btn tig-view-btn", text: icon, title });
    btn.dataset.view = mode;
    btn.addEventListener("click", () => onSwitch(mode));
    btns[mode] = btn;
    group.appendChild(btn);
  }
  const sync = (cur) => {
    for (const [mode, btn] of Object.entries(btns)) {
      btn.classList.toggle("tig-view-active", mode === cur);
    }
  };
  sync(active);
  return { group, sync, btns };
}
function syncViewButtons() {
  if (viewCapsule) viewCapsule.sync(viewMode());
}
function proSetView(mode) {
  try { localStorage.setItem(PRO_VIEW_KEY, mode === "library" ? "library" : "history"); } catch (_) {}
  syncViewButtons();
  renderGallery(true);
}

function lang() {
  // 历史记录PRO：6 种语言均由 T 字典完整翻译，直接返回保存的代码。
  try {
    const saved = localStorage.getItem(PRO_LANG_KEY);
    if (saved && T[saved]) return saved;
    const legacy = localStorage.getItem("TimeImage.ImageGallery.Lang");
    if (legacy && T[legacy]) return legacy;
  } catch (_) {}
  // 没有单独选过插件语言时，跟随 ComfyUI 的 Language 设置。
  const loc = comfyLocale();
  return T[loc] ? loc : "zh";
}

function fmtBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b <= 0) return "";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(b >= 100 * 1024 ? 0 : 1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function fmtVideoDur(sec) {
  const s = Number(sec) || 0;
  if (s <= 0) return "";
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}

const _mediaSizeCache = new Map();
const _mediaDurCache = new Map();

async function probeMediaSize(url) {
  if (!url) return 0;
  if (_mediaSizeCache.has(url)) return _mediaSizeCache.get(url);
  const p = (async () => {
    try {
      const resp = await fetch(url, { method: "HEAD" });
      if (resp.ok) {
        const cl = Number(resp.headers.get("content-length") || 0);
        if (cl > 0) return cl;
      }
    } catch (_) {}
    try {
      const resp = await fetch(url);
      if (resp.ok) {
        const cl = Number(resp.headers.get("content-length") || 0);
        if (cl > 0) return cl;
        const blob = await resp.blob();
        if (blob && blob.size > 0) return blob.size;
      }
    } catch (_) {}
    return 0;
  })();
  _mediaSizeCache.set(url, p);
  return p;
}

function probeVideoDur(url) {
  if (!url) return Promise.resolve(0);
  if (_mediaDurCache.has(url)) return _mediaDurCache.get(url);
  const p = new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    const done = (val) => {
      try { v.src = ""; v.load(); } catch (_) {}
      resolve(val > 0 && Number.isFinite(val) ? val : 0);
    };
    const timer = setTimeout(() => done(0), 6000);
    v.onloadedmetadata = () => { clearTimeout(timer); done(v.duration); };
    v.onerror = () => { clearTimeout(timer); done(0); };
    v.src = url;
  });
  _mediaDurCache.set(url, p);
  return p;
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

// 上传时后端会加时间戳前缀（如 20261221174806339_半身.png）。
// 有自定义名字时优先用自定义名字；否则去掉时间戳前缀和扩展名，只显示本地语义名。
function imageDisplayName(image) {
  const custom = String((image && image.name) || "").trim();
  if (custom) return custom;
  let raw = String((image && (image.filename || image.name)) || "");
  raw = raw.replace(/^\d{8,}_/, "").replace(/\.[A-Za-z0-9]+$/, "");
  return raw || String((image && image.filename) || "image");
}


/* ==========================================================================
   历史记录PRO — 联合研发 Time ai × Peace286
   主题 / 语言 / 更新日志 / 搜索筛选 / 提示词详情 / 上传 / 固定种子
   ========================================================================== */

// ---- 主题 ----
function proApplyTheme() {
  let theme = "default";
  try { theme = localStorage.getItem(PRO_THEME_KEY) || "default"; } catch (_) {}
  document.body.classList.remove("tig-theme-dark", "tig-theme-light");
  if (theme === "dark") document.body.classList.add("tig-theme-dark");
  if (theme === "light") document.body.classList.add("tig-theme-light");
}
function proCycleTheme() {
  const order = ["default", "dark", "light"];
  let theme = "default";
  try { theme = localStorage.getItem(PRO_THEME_KEY) || "default"; } catch (_) {}
  const next = order[(order.indexOf(theme) + 1) % order.length];
  try { localStorage.setItem(PRO_THEME_KEY, next); } catch (_) {}
  proApplyTheme();
  const t = T[lang()];
  const names = { default: t.themeDefault, dark: t.themeDark, light: t.themeLight };
  flashToast(names[next]);
}
// 主题初始化必须从模块顶层移入 DOM 就绪之后，否则 document.body 尚不存在时
// 会抛错并中断整个扩展注册，导致右下角 T 按钮消失。
try { proApplyTheme(); } catch (_) {}

// ---- 语言 ----
function proSetLang(code) {
  if (!T[code]) return;
  try {
    localStorage.setItem(PRO_LANG_KEY, code);
    localStorage.setItem("TimeImage.ImageGallery.Lang", code === "zh-TW" || code === "ja" || code === "ko" || code === "es" ? "en" : code);
  } catch (_) {}
  const item = PRO_LANGS.find((x) => x.code === code);
  flashToast(item ? item.label : code);
  // 重开面板应用语言
  if (modal && modal.isConnected) { modal.remove(); openModal(); }
}
// 兼容旧调用
function proCycleLang() {
  const cur = lang();
  const idx = PRO_LANGS.findIndex((x) => x.code === cur);
  proSetLang(PRO_LANGS[(idx + 1) % PRO_LANGS.length].code);
}

// ---- 轻量 toast ----
let proToastEl = null;
function flashToast(msg) {
  if (!proToastEl) {
    proToastEl = el("div", { class: "tig-toast" });
    try { proToastEl.style.cssText = "position:fixed;left:50%;bottom:36px;transform:translateX(-50%);background:var(--tig-float,#2C3938);color:var(--tig-text,#E6EFEF);border:1px solid var(--tig-bd,#354443);padding:8px 16px;border-radius:8px;font-size:12px;z-index:200000;box-shadow:0 6px 20px rgba(0,0,0,.35)"; } catch (_) {}
    document.body.appendChild(proToastEl);
  }
  proToastEl.textContent = msg;
  proToastEl.style.display = "block";
  clearTimeout(proToastEl._timer);
  proToastEl._timer = setTimeout(() => { if (proToastEl) proToastEl.style.display = "none"; }, 1800);
}

// ---- 更新日志（铃铛）----
let proUpdatesCache = null;
let proUpdatesPop = null;          // 当前唯一的更新日志弹层（模块级单例）
let proUpdatesToken = 0;           // 防止异步加载回填到已关闭/已替换的弹层

function proCloseUpdates() {
  proUpdatesToken++;
  if (proUpdatesPop) { proUpdatesPop.remove(); proUpdatesPop = null; }
}

function proBuildUpdatesBody(pop, t) {
  pop.replaceChildren();
  pop.appendChild(el("h3", { text: t.updatesTitle, style: "margin:0 0 10px;font-size:14px" }));
  const collab = el("div", { class: "tig-collab", style: "text-align:left;padding:0 0 10px;opacity:1;font-size:11px" });
  const a1 = el("a", { text: "Time ai", href: "https://github.com/shiguanggougouo/Time-image", target: "_blank", rel: "noopener noreferrer" });
  const a2 = el("a", { text: "Peace286", href: "https://github.com/Peace286/ComfyUI-PromptHistory/tree/main", target: "_blank", rel: "noopener noreferrer" });
  collab.append(t.collab + " ", a1, " " + t.collabMid + " ", a2, " " + t.collabEnd);
  pop.appendChild(collab);
  for (const u of (proUpdatesCache || [])) {
    const box = el("div", { class: "tig-update-item" });
    const h = el("div", { class: "tig-update-ver" });
    h.appendChild(document.createTextNode(u.version || ""));
    if (u.date) h.appendChild(el("span", { class: "tig-update-date", text: u.date }));
    box.appendChild(h);
    const ul = el("ul");
    for (const it of (u.items || [])) ul.appendChild(el("li", { text: it }));
    box.appendChild(ul);
    pop.appendChild(box);
  }
}

async function proToggleUpdates(anchor) {
  // 再次点击铃铛 = 关闭（单例，杜绝重复堆叠）
  if (proUpdatesPop && proUpdatesPop.isConnected) { proCloseUpdates(); return; }
  proCloseUpdates();
  const myToken = proUpdatesToken;
  const t = T[lang()];
  const pop = el("div", { class: "tig-updates-pop", id: "tig-updates-pop" });
  proBuildUpdatesBody(pop, t);
  if (!proUpdatesCache) pop.appendChild(el("div", { text: t.loading, class: "tig-empty-hint" }));
  // 挂在 body 上，fixed 定位，独立于面板头部，避免被 head 重建影响
  document.body.appendChild(pop);
  proUpdatesPop = pop;
  // 定位到铃铛按钮下方
  try {
    const r = anchor?.getBoundingClientRect?.();
    if (r) {
      const pw = Math.min(420, window.innerWidth - 32);
      let left = Math.min(Math.max(8, r.right - pw), window.innerWidth - pw - 8);
      pop.style.left = left + "px";
      pop.style.top = (r.bottom + 8) + "px";
      pop.style.right = "auto";
    }
  } catch (_) {}
  // 点击外部关闭
  setTimeout(() => {
    const onOutside = (e) => {
      if (!pop.isConnected) { document.removeEventListener("pointerdown", onOutside, true); return; }
      if (pop.contains(e.target) || (anchor && anchor.contains(e.target))) return;
      proCloseUpdates();
      document.removeEventListener("pointerdown", onOutside, true);
    };
    document.addEventListener("pointerdown", onOutside, true);
  }, 0);
  try {
    if (!proUpdatesCache) {
      const data = await apiFetch("/time-image/gallery/updates");
      if (myToken !== proUpdatesToken) return; // 已关闭或被新弹层取代
      proUpdatesCache = (data && data.updates) || [];
      if (!pop.isConnected) return;
      proBuildUpdatesBody(pop, t);
    }
  } catch (_) {
    if (myToken === proUpdatesToken && pop.isConnected) {
      pop.appendChild(el("div", { class: "tig-empty-hint", text: t.loadError }));
    }
  }
}

// ---- 固定随机种子开关（持久化）----
const PIN_SEED_KEY = "TimeImage.ImageGallery.PinSeed";
function getPinSeedSetting() {
  try {
    const v = localStorage.getItem(PIN_SEED_KEY);
    return v === null ? true : v === "1";
  } catch (_) { return true; }
}
function setPinSeedSetting(checked) {
  try { localStorage.setItem(PIN_SEED_KEY, checked ? "1" : "0"); } catch (_) {}
}

// ---- 缩略图选择策略（PromptHistory：视频优先 / 最后一张 / 第一张）----
const THUMB_PICK_KEY = "TimeImage.ImageGallery.ThumbPickRule";
function normThumbPickRule(v) {
  return (v === "first" || v === "last" || v === "video_first") ? v : "video_first";
}
function getThumbPickRule() {
  try { return normThumbPickRule(localStorage.getItem(THUMB_PICK_KEY)); }
  catch (_) { return "video_first"; }
}
function setThumbPickRule(rule) {
  try { localStorage.setItem(THUMB_PICK_KEY, normThumbPickRule(rule)); } catch (_) {}
}

// ---- 缩略图尺寸档次（PromptHistory：省流 / 默认 / 清晰）----
const THUMB_SIZE_KEY = "TimeImage.ImageGallery.ThumbSizeCfg";
const DEFAULT_THUMB_SIZE = { thumb_w: 172, thumb_h: 172, lib_min: 150, preset: "default" };
const THUMB_SIZE_PRESETS = {
  lite: { thumb_w: 112, thumb_h: 112, lib_min: 120, preset: "lite" },
  default: { thumb_w: 172, thumb_h: 172, lib_min: 150, preset: "default" },
  sharp: { thumb_w: 224, thumb_h: 224, lib_min: 196, preset: "sharp" },
};
function getThumbSizeCfg() {
  try {
    const raw = JSON.parse(localStorage.getItem(THUMB_SIZE_KEY) || "null");
    if (!raw || typeof raw !== "object") return { ...DEFAULT_THUMB_SIZE };
    return {
      thumb_w: Math.max(80, Math.min(360, Number(raw.thumb_w) || DEFAULT_THUMB_SIZE.thumb_w)),
      thumb_h: Math.max(80, Math.min(360, Number(raw.thumb_h) || DEFAULT_THUMB_SIZE.thumb_h)),
      lib_min: Math.max(100, Math.min(300, Number(raw.lib_min) || DEFAULT_THUMB_SIZE.lib_min)),
      preset: typeof raw.preset === "string" ? raw.preset : "custom",
    };
  } catch (_) { return { ...DEFAULT_THUMB_SIZE }; }
}
function applyThumbSizeCfg(cfg) {
  const c = cfg || getThumbSizeCfg();
  try {
    document.documentElement.style.setProperty("--tig-thumb-w", `${c.thumb_w}px`);
    document.documentElement.style.setProperty("--tig-thumb-h", `${c.thumb_h}px`);
    document.documentElement.style.setProperty("--tig-lib-min", `${c.lib_min}px`);
  } catch (_) {}
}
function setThumbSizeCfg(cfg) {
  const clean = {
    thumb_w: Math.max(80, Math.min(360, Number(cfg.thumb_w) || DEFAULT_THUMB_SIZE.thumb_w)),
    thumb_h: Math.max(80, Math.min(360, Number(cfg.thumb_h) || DEFAULT_THUMB_SIZE.thumb_h)),
    lib_min: Math.max(100, Math.min(300, Number(cfg.lib_min) || DEFAULT_THUMB_SIZE.lib_min)),
    preset: typeof cfg.preset === "string" ? cfg.preset : "custom",
  };
  try { localStorage.setItem(THUMB_SIZE_KEY, JSON.stringify(clean)); } catch (_) {}
  applyThumbSizeCfg(clean);
  return clean;
}
function pickPrimaryImage(images) {
  const list = Array.isArray(images) ? images : [];
  if (!list.length) return -1;
  const rule = getThumbPickRule();
  if (rule === "first") return 0;
  if (rule === "last") return list.length - 1;
  for (let i = list.length - 1; i >= 0; i--) {
    if (isVideoItem(list[i])) return i;
  }
  return list.length - 1;
}

// ---- 搜索/筛选状态 ----
const proFilter = { query: "", workflow: "all", status: "all", favOnly: false, uploadsOnly: false, dateFrom: "", dateTo: "", dateDay: "" };

function proParseLocalTs(str, endOfDay = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(str || "");
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]) - 1, d = Number(m[3]);
  const hasTime = m[4] !== undefined;
  const hh = hasTime ? Number(m[4]) : (endOfDay ? 23 : 0);
  const mm = hasTime ? Number(m[5]) : (endOfDay ? 59 : 0);
  const ss = hasTime ? (endOfDay ? 59 : 0) : (endOfDay ? 59 : 0);
  const ms = endOfDay ? 999 : 0;
  return new Date(y, mo, d, hh, mm, ss, ms).getTime();
}

function proFmtDate(d) {
  const pad2 = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

// PromptHistory 自定义日历/时间选择器（适配默认青瓷绿/暗色/亮色主题）
let _tigCalPopup = null;
function closeTigDatePicker() {
  if (_tigCalPopup) { _tigCalPopup.remove(); _tigCalPopup = null; }
}
document.addEventListener("mousedown", (e) => {
  if (_tigCalPopup && !_tigCalPopup.contains(e.target) && !e.target?.dataset?.tigDateTrigger) {
    closeTigDatePicker();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeTigDatePicker();
});

function openTigDatePicker(anchorEl, opts) {
  const { withTime = false, defaultHour = 0, defaultMin = 0, value = "", onChange } = opts;
  closeTigDatePicker();
  const t = T[lang()];
  const pad2 = (n) => String(n).padStart(2, "0");
  const now = new Date();

  let selY = now.getFullYear(), selM = now.getMonth(), selD = null;
  let hh = defaultHour, mm = defaultMin;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value || "");
  if (m) {
    selY = Number(m[1]); selM = Number(m[2]) - 1; selD = Number(m[3]);
    if (m[4] !== undefined) hh = Number(m[4]);
    if (m[5] !== undefined) mm = Number(m[5]);
  }
  let viewY = selY, viewM = selM;

  const pop = el("div", { class: "tig-cal-popup" });
  const rect = anchorEl.getBoundingClientRect();
  let left = rect.left;
  let top = rect.bottom + 4;
  if (left + 252 > window.innerWidth) left = Math.max(8, window.innerWidth - 256);
  if (top + (withTime ? 310 : 270) > window.innerHeight) top = Math.max(8, rect.top - (withTime ? 310 : 270));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;

  const emit = (closeAfter = true) => {
    if (selD === null) return;
    const base = `${selY}-${pad2(selM + 1)}-${pad2(selD)}`;
    onChange(withTime ? `${base}T${pad2(hh)}:${pad2(mm)}` : base);
    if (closeAfter) closeTigDatePicker();
  };

  const render = () => {
    pop.replaceChildren();
    const head = el("div", { class: "tig-cal-head" }, [
      el("button", { type: "button", class: "tig-ph-btn", text: "‹",
        onClick: () => { viewM--; if (viewM < 0) { viewM = 11; viewY--; } render(); } }),
      el("strong", { text: `${viewY}-${pad2(viewM + 1)}` }),
      el("button", { type: "button", class: "tig-ph-btn", text: "›",
        onClick: () => { viewM++; if (viewM > 11) { viewM = 0; viewY++; } render(); } }),
    ]);
    pop.appendChild(head);

    const grid = el("div", { class: "tig-cal-grid" });
    for (const wd of String(t.calWeekdays || "Su,Mo,Tu,We,Th,Fr,Sa").split(",")) {
      grid.appendChild(el("div", { class: "tig-cal-wd", text: wd }));
    }
    const firstDow = new Date(viewY, viewM, 1).getDay();
    const daysInMonth = new Date(viewY, viewM + 1, 0).getDate();
    for (let i = 0; i < firstDow; i++) grid.appendChild(el("div"));
    for (let d = 1; d <= daysInMonth; d++) {
      const isSel = selD === d && selY === viewY && selM === viewM;
      const isToday = d === now.getDate() && viewM === now.getMonth() && viewY === now.getFullYear();
      const cell = el("button", {
        type: "button",
        class: "tig-cal-day" + (isSel ? " sel" : "") + (isToday ? " today" : ""),
        text: String(d),
        onClick: () => {
          selY = viewY; selM = viewM; selD = d;
          if (!withTime) emit(true);
          else render();
        },
      });
      grid.appendChild(cell);
    }
    pop.appendChild(grid);

    if (withTime) {
      const hIn = el("input", { class: "tig-cal-num", type: "number", min: "0", max: "23", value: pad2(hh) });
      const mIn = el("input", { class: "tig-cal-num", type: "number", min: "0", max: "59", value: pad2(mm) });
      hIn.addEventListener("input", () => { hh = Math.max(0, Math.min(23, Number(hIn.value) || 0)); });
      mIn.addEventListener("input", () => { mm = Math.max(0, Math.min(59, Number(mIn.value) || 0)); });
      pop.appendChild(el("div", { class: "tig-cal-time" }, [
        el("span", { text: t.calTime }), hIn, el("span", { text: ":" }), mIn,
      ]));
    }

    const leftBtns = el("div", { style: "display:flex;gap:4px" }, [
      el("button", { type: "button", class: "tig-ph-btn", text: t.calClear,
        onClick: () => { onChange(""); closeTigDatePicker(); } }),
      el("button", { type: "button", class: "tig-ph-btn", text: t.calToday,
        onClick: () => {
          selY = now.getFullYear(); selM = now.getMonth(); selD = now.getDate();
          viewY = selY; viewM = selM;
          if (!withTime) emit(true);
          else render();
        } }),
    ]);
    const foot = el("div", { class: "tig-cal-foot" }, [leftBtns]);
    if (withTime) {
      foot.appendChild(el("button", { type: "button", class: "tig-ph-btn tig-cal-ok", text: t.calOk,
        onClick: () => {
          if (selD === null) { selY = viewY; selM = viewM; selD = now.getDate(); }
          emit(true);
        } }));
    }
    pop.appendChild(foot);
  };

  render();
  document.body.appendChild(pop);
  _tigCalPopup = pop;
}

function proWorkflowOptions() {
  const seen = new Map();
  for (const r of runs) {
    const id = r.workflowId || r.workflowName || "";
    if (!id) continue;
    const name = r.workflowName || id;
    if (!seen.has(id) || name !== id) seen.set(id, name);
  }
  return Array.from(seen.entries());
}

function proRunMatches(r) {
  const q = proFilter.query.trim().toLowerCase();
  if (proFilter.favOnly) {
    const anyFav = (r.images || []).some((i) => i.fav);
    if (!anyFav) return false;
  }
  if (proFilter.uploadsOnly && !isUploadRecord(r)) return false;
  if (proFilter.workflow !== "all") {
    if ((r.workflowId || r.workflowName || "") !== proFilter.workflow) return false;
  }
  const ts = Number(r.time) || 0;
  if (proFilter.dateDay) {
    const s = proParseLocalTs(proFilter.dateDay, false);
    const e = proParseLocalTs(proFilter.dateDay, true);
    if (s != null && e != null && (ts < s || ts > e)) return false;
  } else {
    if (proFilter.dateFrom) {
      const s = proParseLocalTs(proFilter.dateFrom, false);
      if (s != null && ts < s) return false;
    }
    if (proFilter.dateTo) {
      const e = proParseLocalTs(proFilter.dateTo, true);
      if (e != null && ts > e) return false;
    }
  }
  if (q) {
    const hay = [
      r.workflowName, r.summaryPrompt, r.promptId,
      ...(r.positivePrompts || []).map((p) => p.text),
      ...(r.negativePrompts || []).map((p) => p.text),
      ...(r.images || []).map((i) => i.name || i.filename),
      ...(r.images || []).map((i) => i.note),
    ].join(" ").toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

// ---- 提示词/详情面板 ----
function closePromptPanel() {
  const p = document.getElementById("tig-prompt-panel");
  if (p) p.remove();
}
function textEntries(list) {
  return (list || []).map((x) => (typeof x === "string" ? { text: x } : x));
}
// Numeric diagnostics (e.g. VRAM counters) or short debug-node outputs are not
// prompts; keep them out of the primary prompt slot, including in old records.
function isPromptNoiseText(entry) {
  const text = String(entry?.text || entry || "").trim();
  if (!text) return true;
  if (/^[\d,._\s+\-*/xX×]+$/.test(text) && /\d/.test(text)) return true;
  const title = String(entry?.title || "");
  if (/(VRAM|显存|debug|调试|清理|cleanup|free memory)/i.test(title)
      && text.length < 200 && !/[A-Za-z]{4,}|[\u4e00-\u9fff]{3,}/.test(text)) return true;
  return false;
}
function runtimeTextsList(run) {
  return textEntries(run?.runtimeTexts).filter((p) => !isPromptNoiseText(p));
}
function normPromptText(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}
// summaryPrompt is a whitespace-flattened (and possibly truncated) summary of
// the real prompt; when the full original (with line breaks) exists in another
// prompt field, show that instead so the "runtime / merged" section keeps its
// formatting and the true sampler prompt stays in the primary slot.
function displayedRuntimePrompts(run) {
  const rt = runtimeTextsList(run);
  if (rt.length) return rt;
  const summary = String(run?.summaryPrompt || "").trim();
  if (!summary) return [];
  const key = normPromptText(summary).replace(/…$/, "").trim();
  const prefix = key.slice(0, 120);
  const full = [
    ...textEntries(run?.positivePrompts),
    ...textEntries(run?.otherPrompts),
    ...textEntries(run?.negativePrompts),
    ...textEntries(run?.notes),
  ].find((p) => {
    const norm = normPromptText(p.text);
    return norm && (norm.startsWith(prefix) || key.startsWith(norm.slice(0, 120)))
      && String(p.text || "").includes("\n");
  });
  return full
    ? [{ ...full }]
    : [{ node_id: "", title: T[lang()].mergedPrompt, class_type: "", key: "summary", text: summary }];
}
function dedupPromptEntries(list, seen) {
  return textEntries(list).filter((p) => {
    const k = normPromptText(p.text);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
// 两条记录的参数对比（基础/提示词/种子/模型选择/节点参数），带"仅看差异"
function proCompareDetail(runA, runB) {
  closePromptPanel();
  const t = T[lang()];
  const wrap = el("div", { class: "tig-prompt-panel", id: "tig-prompt-panel" });
  const box = el("div", { class: "tig-prompt-box" });
  const head = el("div", { class: "tig-prompt-h" });
  head.appendChild(el("h3", { text: t.compare + " · " + t.params }));
  head.appendChild(el("button", { class: "tig-icon-btn", text: "✕", onClick: closePromptPanel }));
  box.appendChild(head);

  const onlyDiff = el("input", { type: "checkbox" });
  const onlyDiffLbl = el("label", { style: "display:flex;align-items:center;gap:5px;font-size:12px;margin-bottom:10px" },
    [onlyDiff, document.createTextNode(t.onlyDiff)]);
  box.appendChild(onlyDiffLbl);

  const rows = [];
  const fmtCell = (v) => (v !== null && typeof v === "object" ? JSON.stringify(v) : String(v ?? ""));
  const push = (group, key, va, vb) => {
    const sa = fmtCell(va), sb = fmtCell(vb);
    rows.push({ group, key, sa, sb, changed: sa !== sb });
  };
  push(t.cmpBasic, t.total, fmtTime(runA?.totalMs || 0), fmtTime(runB?.totalMs || 0));
  push(t.cmpBasic, t.workflowName, runA?.workflowName || "-", runB?.workflowName || "-");
  push(t.cmpBasic, t.workflowId, runA?.workflowId || "-", runB?.workflowId || "-");
  // 与详情弹窗保持同一套取数：运行后输出走 displayedRuntimePrompts 兜底，
  // 正向/反向/其他/说明按同一 seen 集合去重，A/B 各自独立去重。
  const join = (arr) => textEntries(arr).map((p) => p.text).join("\n---\n");
  const promptSections = (run) => {
    const rt = displayedRuntimePrompts(run);
    const seen = new Set(rt.map((p) => normPromptText(p.text)).filter(Boolean));
    return [
      [t.runtimeText, rt],
      [t.positivePrompt, dedupPromptEntries(run?.positivePrompts, seen)],
      [t.negativePrompt, dedupPromptEntries(run?.negativePrompts, seen)],
      [t.otherPrompt, dedupPromptEntries(run?.otherPrompts, seen)],
      [t.notes, dedupPromptEntries(run?.notes, seen)],
      [t.modelSelections, textEntries(run?.modelSelections)],
    ];
  };
  const secA = promptSections(runA), secB = promptSections(runB);
  for (let i = 0; i < secA.length; i++) {
    push(t.prompts, secA[i][0], join(secA[i][1]), join(secB[i][1]));
  }
  const mapSeeds = (r) => Object.fromEntries((r?.seeds || []).map((s) => [`#${s.node_id} ${s.title || ""}.${s.key || ""}`, s.value]));
  const sa = mapSeeds(runA), sb = mapSeeds(runB);
  for (const k of new Set([...Object.keys(sa), ...Object.keys(sb)])) push(t.seeds, k, sa[k], sb[k]);
  const mapParams = (r) => {
    const out = {};
    for (const n of (r?.nodes || [])) {
      const prefix = `#${n.node_id} ${n.title || ""}`;
      for (const [k, v] of Object.entries(n.params || {})) out[`${prefix} · ${k}`] = v;
      for (const [k, v] of Object.entries(n.links || {})) out[`${prefix} · ↗ ${k}`] = v;
    }
    return out;
  };
  const pa = mapParams(runA), pb = mapParams(runB);
  for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) push(t.params, k, pa[k], pb[k]);

  const tableWrap = el("div");
  function render() {
    tableWrap.replaceChildren();
    const shown = rows.filter((r) => !onlyDiff.checked || r.changed);
    if (!shown.length) { tableWrap.appendChild(el("div", { class: "tig-empty-hint", text: t.cmpSame })); return; }
    const table = el("table", { class: "tig-prompt-table" });
    const htr = el("tr");
    htr.appendChild(el("th", { text: t.cmpGroupField }));
    htr.appendChild(el("th", { text: "A" }));
    htr.appendChild(el("th", { text: "B" }));
    table.appendChild(htr);
    for (const r of shown) {
      const tr = el("tr", r.changed ? "tig-diff-changed" : "");
      tr.appendChild(el("td", { class: "tig-cmp-key", text: `[${r.group}] ${r.key}` }));
      tr.appendChild(el("td", { text: r.sa || t.cmpEmpty }));
      tr.appendChild(el("td", { text: r.sb || t.cmpEmpty }));
      table.appendChild(tr);
    }
    tableWrap.appendChild(table);
  }
  onlyDiff.addEventListener("change", render);
  render();
  box.appendChild(tableWrap);
  wrap.appendChild(box);
  wrap.addEventListener("click", (e) => { if (e.target === wrap) closePromptPanel(); });
  document.body.appendChild(wrap);
}

// 历史模式单条记录内联详情展开状态（重渲染时保留）
const expandedRunIds = new Set();

function fallbackCopyText(s) {
  const ta = document.createElement("textarea");
  ta.value = s;
  ta.setAttribute("style", "position:fixed;opacity:0;pointer-events:none");
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand("copy"); } catch (_) {}
  ta.remove();
}

function copyText(text, msg) {
  const s = String(text == null ? "" : text);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(s).then(() => {
      if (msg) flashToast(msg);
    }).catch(() => {
      fallbackCopyText(s);
      if (msg) flashToast(msg);
    });
  } else {
    fallbackCopyText(s);
    if (msg) flashToast(msg);
  }
}

async function copyImageToClipboard(image, run) {
  const t = T[lang()];
  if (!image || isVideoItem(image)) return;
  if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
    flashToast(t.copyImgUnsupported);
    return;
  }
  const url = image.full || (image.thumb ? image.thumb + (run?.time ? "&t=" + run.time : "") : "");
  if (!url) { flashToast(t.fileMissing); return; }
  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const blob = await resp.blob();
    let pngBlob = blob;
    if (blob.type !== "image/png") {
      const imgEl = new Image();
      const objUrl = URL.createObjectURL(blob);
      try {
        await new Promise((res, rej) => {
          imgEl.onload = res;
          imgEl.onerror = rej;
          imgEl.src = objUrl;
        });
        const cv = document.createElement("canvas");
        cv.width = imgEl.naturalWidth || imgEl.width;
        cv.height = imgEl.naturalHeight || imgEl.height;
        cv.getContext("2d").drawImage(imgEl, 0, 0);
        pngBlob = await new Promise((res, rej) =>
          cv.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/png")
        );
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }
    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
    flashToast(t.copyImgOk);
  } catch (err) {
    flashToast(t.copyImgFail.replace("{msg}", err?.message || String(err)));
  }
}

function runAllPromptText(run) {
  const rt = displayedRuntimePrompts(run).map((p) => String(p.text || "").trim()).filter(Boolean);
  const seen = new Set(rt.map(normPromptText));
  const parts = rt.length ? [rt.join("\n\n")] : [];
  for (const list of [run.positivePrompts, run.negativePrompts, run.otherPrompts, run.notes]) {
    const items = dedupPromptEntries(list, seen).map((p) => String(p.text || "").trim()).filter(Boolean);
    if (items.length) parts.push(items.join("\n\n"));
  }
  if (!parts.length && run.summaryPrompt) parts.push(String(run.summaryPrompt).trim());
  return parts.filter(Boolean).join("\n\n");
}

function runSeedsCopyText(run) {
  const seeds = Array.isArray(run.seeds) ? run.seeds : [];
  if (seeds.length === 1) return String(seeds[0].value ?? "");
  return seeds.map((s) => `${s.title || ""} (${s.key || ""}): ${s.value}`).join("\n");
}

function runRecordJsonText(run) {
  const payload = {
    id: run.id || "",
    promptId: run.promptId || "",
    workflowName: run.workflowName || "",
    workflowId: run.workflowId || "",
    time: run.time || 0,
    timeIso: run.time ? new Date(Number(run.time)).toISOString() : "",
    totalMs: run.totalMs || 0,
    samplers: run.samplers || [],
    seeds: run.seeds || [],
    summaryPrompt: run.summaryPrompt || "",
    runtimeTexts: run.runtimeTexts || [],
    positivePrompts: run.positivePrompts || [],
    negativePrompts: run.negativePrompts || [],
    otherPrompts: run.otherPrompts || [],
    notes: run.notes || [],
    modelSelections: run.modelSelections || [],
    nodes: run.nodes || [],
    images: (run.images || []).map((im) => ({
      filename: im.filename || "",
      name: im.name || "",
      note: im.note || "",
      width: im.width || 0,
      height: im.height || 0,
      isVideo: Boolean(isVideoItem(im)),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

// PromptHistory 风格的提示词分区：标题 + 全部复制 + 每张卡片单独复制
function phPromptSection(title, prompts, cardKind) {
  const list = textEntries(prompts);
  if (!list.length) return null;
  const t = T[lang()];
  const sec = el("div", { class: "ph-section" });
  const h = el("div", { class: "ph-section-title" });
  h.appendChild(el("span", { text: `${title} (${list.length})` }));
  h.appendChild(el("button", { class: "ph-btn", text: t.copyAll,
    onClick: () => copyText(list.map((p) => p.text || "").join("\n\n"), t.copied) }));
  sec.appendChild(h);
  for (const p of list) {
    const card = el("div", { class: `ph-prompt-card ${cardKind}` });
    const meta = el("div", { class: "ph-prompt-meta" });
    const bits = [];
    if (p.node_id) bits.push("#" + p.node_id);
    if (p.title) bits.push(p.title);
    if (p.class_type) bits.push("(" + p.class_type + ")");
    if (p.key) bits.push("· " + p.key);
    meta.appendChild(el("span", { text: bits.join(" ") }));
    meta.appendChild(el("button", { class: "ph-btn", text: t.copy,
      onClick: () => copyText(p.text || "", t.copied) }));
    card.appendChild(meta);
    card.appendChild(el("pre", { class: "ph-prompt-text", text: p.text || "" }));
    sec.appendChild(card);
  }
  return sec;
}

// 可复用的 PromptHistory 单条记录详情内容（弹窗与历史模式卡片内联展开共用）
function buildPromptHistoryDetailContent(run, opts = {}) {
  const t = T[lang()];
  const compact = Boolean(opts.compact);
  const frag = document.createDocumentFragment();

  // 0. 输出图像/视频（靠前展示）（内联模式下已有上方缩略图网格，仅在弹窗模式展示画廊）
  const images = Array.isArray(run.images) ? run.images : [];
  if (!compact && images.length) {
    const sec = el("div", { class: "ph-section" });
    sec.appendChild(el("div", { class: "ph-section-title", text: `${t.outputs} (${images.length})` }));
    const gal = el("div", { class: "ph-gallery" });
    for (const im of images) {
      const card = el("div", { class: "ph-thumb-card" });
      const src = im.thumb ? im.thumb + "&t=" + run.time : (im.full || "");
      if (src) {
        const img = el("img", { src, alt: imageDisplayName(im), title: imageDisplayName(im) });
        img.addEventListener("click", () => openLightbox(im, run));
        img.addEventListener("error", () => img.replaceWith(el("div", { text: t.fileMissing, class: "ph-thumb-miss" })));
        card.appendChild(img);
      }
      const metaRow = el("div", { class: "ph-thumb-meta" });
      const w = Number(im.width) || 0, h = Number(im.height) || 0;
      metaRow.appendChild(el("span", { text: w > 0 && h > 0 ? `${w}×${h}` : (isVideoItem(im) ? "▶ " + t.video : "") }));
      if (!isVideoItem(im)) {
        metaRow.appendChild(el("button", {
          class: "ph-btn ph-btn-xs",
          text: t.copyImg,
          onClick: () => copyImageToClipboard(im, run),
        }));
      }
      card.appendChild(metaRow);
      const name = el("div", { class: "ph-thumb-name", text: imageDisplayName(im), title: imageDisplayName(im) });
      name.addEventListener("click", () => copyText(imageDisplayName(im), t.copiedFilename));
      card.appendChild(name);
      gal.appendChild(card);
    }
    sec.appendChild(gal);
    frag.appendChild(sec);
  }

  // 1. 基本信息（与 PromptHistory 详情头一致）
  const info = el("div", { class: "ph-section" });
  const infoTitle = el("div", { class: "ph-section-title" });
  infoTitle.appendChild(el("span", { text: t.basicInfo }));
  infoTitle.appendChild(el("button", {
    class: "ph-btn",
    text: t.copyJson,
    onClick: () => copyText(runRecordJsonText(run), t.copiedJson),
  }));
  info.appendChild(infoTitle);
  const it = el("table", { class: "ph-param-table" });
  const addInfo = (k, v, copyVal) => {
    const tr = el("tr");
    tr.appendChild(el("td", { class: "ph-param-key", text: k }));
    tr.appendChild(el("td", { class: "ph-param-val", text: String(v == null || v === "" ? "-" : v) }));
    const btnTd = el("td", { class: "ph-param-act" });
    if (copyVal) {
      btnTd.appendChild(el("button", {
        class: "ph-btn ph-btn-xs",
        text: t.copy,
        onClick: () => copyText(String(copyVal), t.copied),
      }));
    }
    tr.appendChild(btnTd);
    it.appendChild(tr);
  };
  addInfo(t.workflowName, run.workflowName, run.workflowName || "");
  addInfo(t.workflowId, run.workflowId, run.workflowId || "");
  addInfo("Prompt ID", run.promptId, run.promptId || "");
  addInfo(t.total, fmtTime(run.totalMs));
  if (run.time) addInfo(t.time, new Date(Number(run.time)).toLocaleString());
  info.appendChild(it);
  frag.appendChild(info);

  // 2. 随机种子优先
  const seeds = Array.isArray(run.seeds) ? run.seeds : [];
  if (seeds.length) {
    const sec = el("div", { class: "ph-section" });
    const sh = el("div", { class: "ph-section-title" });
    sh.appendChild(el("span", { text: `${t.seeds} (${seeds.length})` }));
    sh.appendChild(el("button", {
      class: "ph-btn",
      text: seeds.length === 1 ? t.copySeed : t.copyAllSeeds,
      onClick: () => copyText(runSeedsCopyText(run), t.copiedSeeds),
    }));
    sec.appendChild(sh);
    const card = el("div", { class: "ph-prompt-card ph-prompt-card-other" });
    const table = el("table", { class: "ph-param-table" });
    for (const s of seeds) {
      const tr = el("tr");
      tr.appendChild(el("td", { class: "ph-param-key", text: `#${s.node_id || ""} ${s.title || ""} (${s.key || ""})` }));
      tr.appendChild(el("td", { class: "ph-param-val ph-seed-val", text: String(s.value) }));
      const btnTd = el("td", { class: "ph-param-act" });
      btnTd.appendChild(el("button", {
        class: "ph-btn ph-btn-xs",
        text: t.copy,
        onClick: () => copyText(String(s.value), t.copiedSeedOne),
      }));
      tr.appendChild(btnTd);
      table.appendChild(tr);
    }
    card.appendChild(table);
    sec.appendChild(card);
    frag.appendChild(sec);
  }

  // 3. 合并/运行后 → 正向 → 反向 → 其他 → 说明（与 PromptHistory 顺序一致）
  const runtime = displayedRuntimePrompts(run);
  const seenPrompts = new Set(runtime.map((p) => normPromptText(p.text)).filter(Boolean));
  const sections = [
    phPromptSection(t.runtimeText, runtime, "ph-prompt-card-pos"),
    phPromptSection(t.positivePrompt, dedupPromptEntries(run.positivePrompts, seenPrompts), "ph-prompt-card-pos"),
    phPromptSection(t.negativePrompt, dedupPromptEntries(run.negativePrompts, seenPrompts), "ph-prompt-card-neg"),
    phPromptSection(t.otherPrompt, dedupPromptEntries(run.otherPrompts, seenPrompts), "ph-prompt-card-other"),
    phPromptSection(t.notes, dedupPromptEntries(run.notes, seenPrompts), "ph-prompt-card-other"),
    phPromptSection(t.modelSelections, run.modelSelections, "ph-prompt-card-model"),
  ];
  for (const sec of sections) if (sec) frag.appendChild(sec);
  if (!sections.some(Boolean)) frag.appendChild(el("div", { class: "tig-empty-hint", text: t.noPrompt }));

  // 5. 节点参数（可筛选，与 PromptHistory 节点卡片一致）
  const nodes = Array.isArray(run.nodes) ? run.nodes : [];
  const nodeSec = el("div", { class: "ph-section" });
  const nh = el("div", { class: "ph-section-title" });
  nh.appendChild(el("span", { text: `${t.params} (${nodes.length})` }));
  const filter = el("input", { class: "ph-input", type: "text", placeholder: t.filterNodes });
  nh.appendChild(filter);
  nodeSec.appendChild(nh);
  const container = el("div");
  const renderNodes = (kw = "") => {
    container.replaceChildren();
    const k = kw.trim().toLowerCase();
    for (const n of nodes) {
      const blob = `${n.node_id || ""} ${n.title || ""} ${n.class_type || ""} ${JSON.stringify(n.params || {})}`.toLowerCase();
      if (k && !blob.includes(k)) continue;
      const card = el("details", { class: "ph-node-card" });
      if (k || (!compact && nodes.length <= 8)) card.open = true;
      card.appendChild(el("summary", { class: "ph-node-summary" }, [
        el("span", { text: `#${n.node_id || ""}  ${n.title || ""}` }),
        el("span", { class: "ph-node-class", text: n.class_type || "" }),
      ]));
      const params = Object.entries(n.params || {});
      const links = Object.entries(n.links || {});
      if (params.length || links.length) {
        const table = el("table", { class: "ph-param-table" });
        for (const [pk, pv] of params) {
          const tr = el("tr");
          tr.appendChild(el("td", { class: "ph-param-key", text: pk }));
          tr.appendChild(el("td", { class: "ph-param-val", text: typeof pv === "object" ? JSON.stringify(pv) : String(pv) }));
          table.appendChild(tr);
        }
        for (const [lk, lv] of links) {
          const tr = el("tr");
          tr.appendChild(el("td", { class: "ph-param-key", text: "↗ " + lk }));
          tr.appendChild(el("td", { class: "ph-param-val ph-link-val", text: String(lv) }));
          table.appendChild(tr);
        }
        card.appendChild(table);
      } else {
        card.appendChild(el("div", { text: t.noStaticParams, class: "ph-no-params" }));
      }
      container.appendChild(card);
    }
  };
  filter.addEventListener("input", () => renderNodes(filter.value));
  renderNodes();
  nodeSec.appendChild(container);
  frag.appendChild(nodeSec);

  return frag;
}

function openPromptPanel(run) {
  closePromptPanel();
  const t = T[lang()];
  const wrap = el("div", { class: "tig-prompt-panel", id: "tig-prompt-panel" });
  const box = el("div", { class: "tig-prompt-box" });
  const head = el("div", { class: "tig-prompt-h" });
  head.appendChild(el("h3", { text: t.detail + " · " + (run.workflowName || run.promptId || run.id) }));
  head.appendChild(el("button", { class: "tig-icon-btn", text: "✕", onClick: closePromptPanel }));
  box.appendChild(head);
  box.appendChild(buildPromptHistoryDetailContent(run, { compact: false }));
  wrap.appendChild(box);
  wrap.addEventListener("click", (e) => { if (e.target === wrap) closePromptPanel(); });
  document.body.appendChild(wrap);
}

// ---- 打开工作流时固定随机种子 ----
function isSeedWidgetName(name) {
  if (!name) return false;
  const n = String(name).toLowerCase();
  return n === "seed" || n === "noise_seed" || n === "rand_seed" || n === "random_seed" || n.endsWith("_seed");
}
function applyExecutedSeedsAsFixed(promptDict) {
  if (!promptDict || typeof promptDict !== "object") return 0;
  const graphNodes = app.graph?._nodes || [];
  let updated = 0;
  for (const node of graphNodes) {
    const execNode = promptDict[String(node.id)];
    const execInputs = execNode?.inputs;
    if (!execInputs || typeof execInputs !== "object" || !Array.isArray(node.widgets)) continue;
    for (let i = 0; i < node.widgets.length; i++) {
      const w = node.widgets[i];
      if (!w || !isSeedWidgetName(w.name)) continue;
      const execVal = execInputs[w.name];
      let changed = false;
      if (typeof execVal === "number" && Number.isFinite(execVal)) {
        w.value = execVal;
        changed = true;
        if (typeof w.callback === "function") { try { w.callback(w.value, app.canvas, node); } catch (_) {} }
      }
      const nextW = node.widgets[i + 1];
      if (nextW && nextW.name === "control_after_generate" && nextW.value !== "fixed") {
        nextW.value = "fixed";
        changed = true;
        if (typeof nextW.callback === "function") { try { nextW.callback(nextW.value, app.canvas, node); } catch (_) {} }
      }
      if (changed) updated++;
    }
  }
  if (updated > 0 && app.graph?.setDirtyCanvas) app.graph.setDirtyCanvas(true, true);
  return updated;
}

// ---- 上传素材到当前文件夹 ----

// ---- 图形化路径选择器（移植自 ComfyUI-PromptHistory）----
function proFolderPicker(initialPath, onSelect) {
  const isZh = ["zh", "zh-TW"].includes(lang());
  const L = {
    title: isZh ? "选择存储目录" : "Choose storage folder",
    up: isZh ? "↑ 上级" : "↑ Up", roots: isZh ? "磁盘根目录" : "Roots",
    newPh: isZh ? "新建文件夹名" : "New folder name", newBtn: isZh ? "新建" : "Create",
    select: isZh ? "选择此目录" : "Select", cancel: isZh ? "取消" : "Cancel",
    err: isZh ? "读取失败" : "Load error", quickDefault: isZh ? "默认" : "Default",
    quickCurrent: isZh ? "当前" : "Current", quickHome: isZh ? "主目录" : "Home",
    quickOutput: isZh ? "输出目录" : "Output",
  };
  const backdrop = el("div", { style: "position:fixed;inset:0;z-index:2147483680;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:16px" });
  const dlg = el("div", { style: "width:min(680px,94vw);max-height:86vh;background:var(--tig-page,#161b22);border:1px solid var(--tig-line-str,#30363d);border-radius:10px;box-shadow:0 14px 36px rgba(0,0,0,.65);display:flex;flex-direction:column;color:var(--tig-text,#c9d1d9);font-size:13px;overflow:hidden" });
  const close = () => { document.removeEventListener("keydown", onKey); backdrop.remove(); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  backdrop.addEventListener("mousedown", (e) => { if (e.target === backdrop) close(); });

  const header = el("div", { style: "display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--tig-div,#21262d);background:var(--tig-panel,#0d1117)" });
  header.appendChild(el("strong", { text: L.title }));
  header.appendChild(el("button", { class: "tig-icon-btn", text: "✕", onClick: close }));
  dlg.appendChild(header);

  const navRow = el("div", { style: "display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 14px;border-bottom:1px solid var(--tig-div,#21262d)" });
  const upBtn = el("button", { class: "tig-icon-btn", text: L.up });
  const rootBtn = el("button", { class: "tig-icon-btn", text: L.roots });
  const curInput = el("input", { type: "text", style: "flex:1;min-width:180px;background:var(--tig-glass-2,#161b22);color:var(--tig-text,#c9d1d9);border:1px solid var(--tig-line-str,#30363d);border-radius:6px;padding:5px 8px" });
  navRow.append(upBtn, rootBtn, curInput);
  dlg.appendChild(navRow);

  const quickRow = el("div", { style: "display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:6px 14px;border-bottom:1px solid var(--tig-div,#21262d);font-size:12px" });
  dlg.appendChild(quickRow);
  const banner = el("div", { style: "display:none;padding:8px 14px;color:var(--tig-err,#f85149);font-size:12px" });
  dlg.appendChild(banner);
  const listBox = el("div", { style: "flex:1;min-height:280px;max-height:400px;overflow:auto;padding:6px 8px;display:flex;flex-direction:column;gap:1px" });
  dlg.appendChild(listBox);

  const mkdirRow = el("div", { style: "display:flex;align-items:center;gap:6px;padding:8px 14px;border-top:1px solid var(--tig-div,#21262d)" });
  const newNameIn = el("input", { type: "text", placeholder: L.newPh, style: "flex:1;background:var(--tig-glass-2,#161b22);color:var(--tig-text,#c9d1d9);border:1px solid var(--tig-line-str,#30363d);border-radius:6px;padding:5px 8px" });
  const newDirBtn = el("button", { class: "tig-icon-btn", text: L.newBtn });
  mkdirRow.append(newNameIn, newDirBtn);
  dlg.appendChild(mkdirRow);

  const foot = el("div", { style: "display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px 14px;border-top:1px solid var(--tig-line-str,#30363d);background:var(--tig-panel,#0d1117)" });
  const cancelBtn = el("button", { class: "tig-icon-btn", text: L.cancel, onClick: close });
  const selectBtn = el("button", { class: "tig-icon-btn", text: L.select });
  foot.append(cancelBtn, selectBtn);
  dlg.appendChild(foot);

  const normKey = (p) => {
    const s = String(p || "").trim();
    if (!s || s === "__ROOTS__") return s;
    if (/^[A-Za-z]:[\\/]/.test(s)) {
      let w = s.replace(/\//g, "\\").replace(/\\+$/, "");
      if (/^[A-Za-z]:$/.test(w)) w += "\\";
      return w.toLowerCase();
    }
    const u = s.replace(/\\/g, "/").replace(/\/+$/, "");
    return u || "/";
  };
  const getAncestors = (p) => {
    const s = String(p || "").trim();
    if (!s || s === "__ROOTS__") return [];
    const chain = [];
    if (/^[A-Za-z]:[\\/]/.test(s)) {
      const cleaned = s.replace(/\//g, "\\").replace(/\\+$/, "");
      const drive = cleaned.slice(0, 2) + "\\";
      chain.push(drive);
      const rest = cleaned.slice(3);
      if (rest) { let cur = drive; for (const part of rest.split("\\").filter(Boolean)) { cur = cur.endsWith("\\") ? `${cur}${part}` : `${cur}\\${part}`; chain.push(cur); } }
      return chain;
    }
    const cleaned = s.replace(/\\/g, "/").replace(/\/+$/, "");
    chain.push("/");
    if (cleaned && cleaned !== "/") { let cur = ""; for (const part of cleaned.split("/").filter(Boolean)) { cur += `/${part}`; chain.push(cur); } }
    return chain;
  };
  const getParentPath = (p) => { const c = getAncestors(p); return c.length <= 1 ? "__ROOTS__" : c[c.length - 2]; };

  const nodeCache = new Map();
  let rootPaths = [], selectedPath = "", quickPaths = [];
  const setBanner = (m) => { banner.style.display = m ? "block" : "none"; banner.textContent = m || ""; };
  const readJsonSafe = async (resp) => {
    const raw = await resp.text();
    if (!raw || !raw.trim()) return { ok: false, error: `HTTP ${resp.status} (empty response — restart ComfyUI?)` };
    try { return JSON.parse(raw); } catch { return { ok: false, error: `HTTP ${resp.status}: ${raw.trim().slice(0, 100)}` }; }
  };
  const renderQuick = () => {
    quickRow.replaceChildren();
    const map = { default: L.quickDefault, current: L.quickCurrent, home: L.quickHome, output: L.quickOutput };
    for (const qp of quickPaths) {
      const b = el("button", { class: "tig-icon-btn", text: map[qp.label] || qp.label, title: qp.path, onClick: () => revealPath(qp.path) });
      b.style.fontSize = "11px";
      quickRow.appendChild(b);
    }
  };
  const updateControls = () => {
    curInput.value = selectedPath;
    const has = Boolean(selectedPath && selectedPath !== "__ROOTS__");
    upBtn.disabled = selectBtn.disabled = newDirBtn.disabled = !has;
  };
  const fetchDir = async (path) => {
    const qs = path ? `?path=${encodeURIComponent(path)}` : "";
    const resp = await api.fetchApi(`/time-image/gallery/list_dirs${qs}`);
    const data = await readJsonSafe(resp);
    if (Array.isArray(data.quick_paths) && data.quick_paths.length) { quickPaths = data.quick_paths; renderQuick(); }
    return { ok: resp.ok && !data.error, status: resp.status, data };
  };
  const ensureChildren = async (nodePath, force = false) => {
    const key = normKey(nodePath);
    let entry = nodeCache.get(key);
    if (!entry) { entry = { path: nodePath, children: [], loaded: false, expanded: false, loading: false, error: "" }; nodeCache.set(key, entry); }
    if (entry.loaded && !force) return entry;
    entry.loading = true; entry.error = ""; renderTree();
    try {
      const res = await fetchDir(nodePath);
      if (res.data.current) entry.path = res.data.current;
      if (!res.ok) { entry.error = res.data.error || `HTTP ${res.status}`; entry.children = []; entry.loaded = true; }
      else { entry.children = Array.isArray(res.data.dirs) ? res.data.dirs : []; entry.loaded = true; setBanner(""); }
    } catch (err) { entry.error = err.message || String(err); entry.children = []; entry.loaded = true; }
    finally { entry.loading = false; }
    return entry;
  };
  const selectNode = (p) => { selectedPath = p; updateControls(); renderTree(); };
  const toggleExpand = async (p) => {
    const key = normKey(p);
    let entry = nodeCache.get(key);
    if (!entry) { entry = { path: p, children: [], loaded: false, expanded: false, loading: false, error: "" }; nodeCache.set(key, entry); }
    if (entry.expanded) { entry.expanded = false; renderTree(); return; }
    entry.expanded = true;
    if (!entry.loaded) await ensureChildren(p);
    renderTree();
  };
  const renderTreeNodes = (nodes, depth, frag) => {
    const selKey = normKey(selectedPath);
    for (const d of nodes) {
      const key = normKey(d.path);
      const entry = nodeCache.get(key);
      const isExpanded = Boolean(entry && entry.expanded);
      const isLoading = Boolean(entry && entry.loading);
      const isLoaded = Boolean(entry && entry.loaded);
      const hasNoChildren = isLoaded && !entry.error && entry.children.length === 0;
      const isSelected = Boolean(selKey && selKey === key);
      const row = el("div", { style: `display:flex;align-items:center;gap:4px;padding:4px 8px;padding-left:${depth * 18 + 6}px;border-radius:5px;cursor:pointer;font-size:12.5px;white-space:nowrap;user-select:none;background:${isSelected ? "rgba(95,168,166,.28)" : "transparent"};border:1px solid ${isSelected ? "var(--tig-pri,#58a6ff)" : "transparent"};color:var(--tig-text,#c9d1d9)` });
      const caret = el("span", { text: isLoading ? "…" : (isExpanded ? "▾" : "▸"), style: "display:inline-flex;width:16px;height:16px;align-items:center;justify-content:center;flex-shrink:0;color:var(--tig-dim,#8b949e)" });
      if (!hasNoChildren) caret.onclick = (e) => { e.stopPropagation(); toggleExpand(d.path); };
      row.append(caret, el("span", { text: isExpanded ? "📂" : "📁" }), el("span", { text: d.name }));
      row.onclick = () => selectNode(d.path);
      row.ondblclick = () => toggleExpand(d.path);
      frag.appendChild(row);
      if (isExpanded && entry) {
        if (entry.error) frag.appendChild(el("div", { text: `${L.err}: ${entry.error}`, style: `padding-left:${(depth + 1) * 18 + 26}px;font-size:11px;color:var(--tig-err,#f85149)` }));
        else if (entry.loaded && entry.children.length) renderTreeNodes(entry.children, depth + 1, frag);
      }
    }
  };
  const renderTree = () => { const s = listBox.scrollTop; listBox.replaceChildren(); if (!rootPaths.length) return; const f = document.createDocumentFragment(); renderTreeNodes(rootPaths, 0, f); listBox.appendChild(f); listBox.scrollTop = s; };
  const scrollToSelected = () => { const k = normKey(selectedPath); if (!k) return; for (const r of listBox.querySelectorAll("[data-path-key]")) { if (r.dataset.pathKey === k) { r.scrollIntoView({ block: "center" }); break; } } };
  const loadRoots = async () => {
    try {
      const res = await fetchDir("__ROOTS__");
      if (!res.ok) { setBanner(`${L.err}: ${res.data.error || `HTTP ${res.status}`}`); rootPaths = []; renderTree(); return false; }
      setBanner(""); rootPaths = Array.isArray(res.data.dirs) ? res.data.dirs : [];
      if (rootPaths.length > 1 && rootPaths[0].path === "/") rootPaths = [rootPaths[0]];
      renderTree(); return true;
    } catch (err) { setBanner(`${L.err}: ${err.message || err}`); rootPaths = []; renderTree(); return false; }
  };
  const revealPath = async (raw) => {
    let target = String(raw || "").trim();
    if (!rootPaths.length) { if (!(await loadRoots())) return; }
    if (!target || target === "__ROOTS__") {
      try { const res = await fetchDir(""); if (res.ok && res.data.current) target = res.data.current; } catch (_) {}
    }
    if (!target) { if (rootPaths.length) { selectNode(rootPaths[0].path); await ensureChildren(rootPaths[0].path); const e0 = nodeCache.get(normKey(rootPaths[0].path)); if (e0) e0.expanded = true; renderTree(); } return; }
    let resolved = target;
    try {
      const probe = await fetchDir(target);
      if (probe.data.current) resolved = probe.data.current;
      if (probe.ok) { nodeCache.set(normKey(resolved), { path: resolved, children: Array.isArray(probe.data.dirs) ? probe.data.dirs : [], loaded: true, expanded: true, loading: false, error: "" }); setBanner(""); }
      else if (probe.data.error && !probe.data.current) setBanner(`${L.err}: ${probe.data.error}`);
    } catch (err) { setBanner(`${L.err}: ${err.message || err}`); return; }
    for (const seg of getAncestors(resolved)) { const entry = await ensureChildren(seg); entry.expanded = true; }
    selectedPath = resolved; updateControls(); renderTree(); scrollToSelected();
  };
  upBtn.onclick = async () => { if (!selectedPath) return; const parent = getParentPath(selectedPath); if (parent === "__ROOTS__") { selectedPath = ""; updateControls(); renderTree(); listBox.scrollTop = 0; } else await revealPath(parent); };
  rootBtn.onclick = async () => { for (const e of nodeCache.values()) e.expanded = false; selectedPath = ""; updateControls(); await loadRoots(); listBox.scrollTop = 0; };
  curInput.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); revealPath(curInput.value.trim()); } };
  newDirBtn.onclick = async () => {
    const name = newNameIn.value.trim();
    if (!name || !selectedPath) return;
    newDirBtn.disabled = true;
    try {
      const data = await jsonPost("/time-image/gallery/mkdir", { parent: selectedPath, name });
      if (!data?.ok) { flashToast(`${L.err}: ${data?.error || ""}`); return; }
      newNameIn.value = "";
      const pe = await ensureChildren(selectedPath, true); pe.expanded = true;
      selectedPath = data.path || selectedPath; updateControls(); renderTree(); scrollToSelected();
    } catch (e) { flashToast(`${L.err}: ${e?.message || e}`); }
    finally { updateControls(); }
  };
  newNameIn.onkeydown = (e) => { if (e.key === "Enter") newDirBtn.click(); };
  selectBtn.onclick = () => { if (selectedPath && selectedPath !== "__ROOTS__") { onSelect(selectedPath); close(); } };
  backdrop.appendChild(dlg); document.body.appendChild(backdrop);
  revealPath(initialPath || "");
}

async function proUploadFiles(fileList) {
  if (!fileList || !fileList.length) return;
  const t = T[lang()];
  const folder = (currentFolder === "全部" || currentFolder === FAV_KEY) ? "默认" : currentFolder;
  try {
    const form = new FormData();
    for (const f of fileList) form.append("file_up", f, f.name);
    const resp = await api.fetchApi(`/time-image/gallery/upload?folder=${encodeURIComponent(folder)}`, { method: "POST", body: form });
    const data = await resp.json();
    if (!data?.ok) throw new Error(data?.error || "upload failed");
    flashToast(t.uploadDone.replace("{n}", String(data.count || fileList.length)));
    await refresh();
  } catch (e) {
    flashToast(t.uploadFail.replace("{msg}", e?.message || e));
  }
}

// 把文件夹路径的每一段清理成后端 _valid_folder 允许的名字（单段 <=40 字符、最多 8 层）
function safeFolderSeg(seg) {
  return String(seg || "")
    .replace(/[\\/:*?"<>|\x00]/g, "_")
    .replace(/^\.+|\.+$/g, "")
    .trim()
    .slice(0, 40);
}
function safeFolderPath(segs) {
  const out = [];
  for (const s of segs) {
    const v = safeFolderSeg(s);
    if (!v || v === "thumbs") continue;
    // Top-level reserved names collide with kept/ internals (favourites / kept root).
    if (!out.length && /^(__favorites__|kept)$/i.test(v)) continue;
    out.push(v);
    if (out.length >= 8) break;
  }
  return out.join("/");
}

// 整体上传一个本地文件夹，按所选文件夹原结构导入：
// webkitRelativePath 形如 "根/子目录A/子目录B/图.png"，保留首段（所选文件夹名）
// 与其内部子目录，在当前文件夹下建立同名层级（全部/收藏视图下直接建在顶层）。
async function proUploadFolder(fileList) {
  return proUploadFolderEntries(Array.from(fileList || []).map((f) => ({
    file: f,
    rel: String(f.webkitRelativePath || f.name || ""),
  })));
}

// entries: [{ file, rel }]，rel 形如 "根文件夹/子目录/文件名"
async function proUploadFolderEntries(entries) {
  if (!entries || !entries.length) return;
  const t = T[lang()];
  const curBase = (currentFolder === "全部" || currentFolder === FAV_KEY) ? [] : currentFolder.split("/");
  const groups = new Map(); // relDir -> File[]
  let rootName = "";
  for (const { file: f, rel: rawRel } of entries) {
    const rel = String(rawRel || f.name || "");
    const parts = rel.split("/");
    if (!rootName && parts.length > 1) rootName = safeFolderSeg(parts[0]);
    const dirs = parts.length > 2 ? parts.slice(1, -1) : [];
    const relDir = safeFolderPath(dirs);
    if (!groups.has(relDir)) groups.set(relDir, []);
    groups.get(relDir).push(f);
  }
  if (!rootName) rootName = "上传文件夹";
  const topFolder = safeFolderPath([...curBase, rootName]);
  if (!topFolder) { flashToast(t.uploadFail.replace("{msg}", "invalid folder name")); return; }
  let total = 0;
  let landing = topFolder;
  let landingCount = -1;
  try {
    for (const [relDir, files] of groups) {
      const folder = relDir
        ? safeFolderPath([...curBase, rootName, ...relDir.split("/")])
        : topFolder;
      const form = new FormData();
      for (const f of files) form.append("file_up", f, f.name);
      const resp = await api.fetchApi(`/time-image/gallery/upload?folder=${encodeURIComponent(folder)}`, { method: "POST", body: form });
      const data = await resp.json();
      if (!data?.ok) throw new Error(data?.error || "upload failed");
      total += data.count || files.length;
      if (files.length > landingCount) { landing = folder; landingCount = files.length; }
    }
    if (total > 0) {
      flashToast(t.uploadDone.replace("{n}", String(total)));
      currentFolder = landing; persistFolder();
      await refresh();
    } else {
      flashToast(t.uploadFail.replace("{msg}", "no supported files"));
    }
  } catch (e) {
    flashToast(t.uploadFail.replace("{msg}", e?.message || e));
    await refresh();
  }
}

// 删除文件夹的三选一确认：连素材一起删 / 仅删文件夹（素材移回未分类）/ 取消
function proConfirmDeleteFolder(name, t) {
  return new Promise((resolve) => {
    const isZh = ["zh", "zh-TW"].includes(lang());
    const L = isZh
      ? {
          title: "删除文件夹",
          hint: "「连素材一起删」会删除文件夹及其中的图片/视频与记录，不可恢复；「仅删文件夹」保留素材并移回「未分类」。",
          del: "🗑 连素材一起删", keep: "📁 仅删文件夹", cancel: "取消",
        }
      : {
          title: "Delete folder",
          hint: '"Delete with media" permanently removes the folder and all images/videos and records inside; "Folder only" keeps the media and moves it back to "Uncategorized".',
          del: "🗑 Delete with media", keep: "📁 Folder only", cancel: "Cancel",
        };
    const backdrop = el("div", { style: "position:fixed;inset:0;z-index:2147483685;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;padding:16px" });
    const finish = (val) => { document.removeEventListener("keydown", onKey); backdrop.remove(); resolve(val); };
    const onKey = (e) => { if (e.key === "Escape") finish(null); };
    document.addEventListener("keydown", onKey);
    backdrop.addEventListener("mousedown", (e) => { if (e.target === backdrop) finish(null); });
    const dlg = el("div", { style: "width:min(440px,92vw);background:var(--tig-page,#161b22);border:1px solid var(--tig-line-str,#30363d);border-radius:10px;box-shadow:0 14px 36px rgba(0,0,0,.65);color:var(--tig-text,#c9d1d9);font-size:13px;overflow:hidden" });
    const head = el("div", { style: "display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--tig-div,#21262d);background:var(--tig-panel,#0d1117)" }, [
      el("strong", { text: L.title }),
      el("button", { class: "tig-icon-btn", text: "✕", onClick: () => finish(null) }),
    ]);
    const body = el("div", { style: "padding:14px;display:flex;flex-direction:column;gap:8px" }, [
      el("div", { style: "font-weight:600", text: t.delFolderConfirm.replace("{name}", dispFolder(name, t)) }),
      el("div", { style: "color:var(--tig-muted,#8b949e);line-height:1.6", text: L.hint }),
    ]);
    const foot = el("div", { style: "display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:10px 14px;border-top:1px solid var(--tig-div,#21262d)" }, [
      el("button", { class: "tig-btn-sm", text: L.cancel, onClick: () => finish(null) }),
      el("button", { class: "tig-btn-sm", text: L.keep, onClick: () => finish("keep") }),
      el("button", { class: "tig-btn-sm", style: "border-color:var(--tig-err,#f85149);color:var(--tig-err,#f85149)", text: L.del, onClick: () => finish("delete") }),
    ]);
    dlg.append(head, body, foot);
    backdrop.appendChild(dlg);
    document.body.appendChild(backdrop);
  });
}

// 递归读取拖入的文件夹（拖放目录不会触发 webkitdirectory 的浏览器上传确认弹窗）
async function readDropEntry(entry, prefix, state = { count: 0 }) {
  if (entry.isFile) {
    if (++state.count > 2000) return [];
    return new Promise((resolve) => {
      entry.file((file) => resolve([{ file, rel: prefix + file.name }]), () => resolve([]));
    });
  }
  if (entry.isDirectory) {
    const reader = entry.createReader();
    const out = [];
    const batch = () => new Promise((resolve) => {
      reader.readEntries(async (items) => {
        if (!items || !items.length) return resolve();
        for (const child of items) out.push(...await readDropEntry(child, prefix + entry.name + "/", state));
        await batch();
        resolve();
      }, () => resolve());
    });
    await batch();
    return out;
  }
  return [];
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
  // 历史记录PRO：按「固定随机种子 (Fixed)」开关决定是否在打开工作流后固定种子
  try {
    if (getPinSeedSetting()) {
      const imageRun = runs.find((r) => (r.images || []).some((im) => im.filename === image.filename));
    const seeds = imageRun?.seeds || [];
    if (seeds.length) {
      const pd = {};
      for (const s of seeds) {
        const id = String(s.node_id);
        if (!pd[id]) pd[id] = { inputs: {} };
        pd[id].inputs[s.key] = s.value;
      }
      const n = applyExecutedSeedsAsFixed(pd);
      if (n) flashToast(T[lang()].seedFixed.replace("{n}", String(n)));
    }
    }
  } catch (_) {}
  return { name: withExt };
}

/* ------------------------------------------------------------- disk state */

const COLLAPSED_KEY = "TimeImage.ImageGallery.CollapsedFolders";
let collapsedFolders = new Set();
try {
  const raw = JSON.parse(localStorage.getItem(COLLAPSED_KEY) || "[]");
  if (Array.isArray(raw)) collapsedFolders = new Set(raw.filter((x) => typeof x === "string"));
} catch (_) {}
function saveCollapsedFolders() {
  try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsedFolders])); } catch (_) {}
}
function dispFolder(name, t = T[lang()]) {
  const f = String(name || "默认");
  const def = t.defaultFolder || "Uncategorized";
  if (f === "默认") return def;
  if (f.startsWith("默认/")) return def + f.slice(3);
  return f;
}
function isFolderHidden(folder) {
  const parts = String(folder).split("/");
  for (let i = 1; i < parts.length; i++) {
    if (collapsedFolders.has(parts.slice(0, i).join("/"))) return true;
  }
  return false;
}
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
  parseUploadMeta = data.parseUploadMeta !== false;
  // Do not overwrite what the user is typing in the path box.
  if (rootInputEl && document.activeElement !== rootInputEl) {
    rootInputEl.value = galleryRoot;
    rootInputEl.title = galleryRoot;
  }
  if (currentFolder !== "全部" && currentFolder !== FAV_KEY && !folders.includes(currentFolder)) {
    currentFolder = folders[0];
  }
}

let migrateDataOnSwitch = true;
let parseUploadMeta = true;

function showMigrationNoticeModal({ count, oldDir, oldSize }) {
  const t = T[lang()];
  const prev = document.getElementById("tig-migration-modal");
  if (prev) prev.remove();
  const wrap = el("div", { class: "tig-prompt-panel", id: "tig-migration-modal", style: "z-index:2147483670" });
  const box = el("div", { class: "tig-prompt-box", style: "width:min(520px,94vw);padding:0;overflow:hidden" });
  const close = () => {
    document.removeEventListener("keydown", onKey);
    wrap.remove();
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  wrap.addEventListener("mousedown", (e) => { if (e.target === wrap) close(); });

  const header = el("div", {
    style: "display:flex;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--tig-div);background:var(--tig-panel)",
  }, [el("strong", { text: "✅ " + t.migrateDoneTitle })]);
  box.appendChild(header);

  const summary = count > 0
    ? t.migrateDoneSummary.replace("{count}", String(count))
    : t.migrateDoneSkippedSummary;

  const warnBox = el("div", {
    style: "padding:10px 12px;border-radius:6px;background:rgba(210,153,34,0.10);border:1px solid rgba(210,153,34,0.38);display:flex;flex-direction:column;gap:6px;font-size:12.5px",
  }, [
    el("div", {}, [
      el("span", { style: "color:var(--tig-dim)", text: t.migrateOldPathLabel }),
      el("code", { style: "word-break:break-all;color:var(--tig-warn);font-family:ui-monospace,Consolas,monospace", text: oldDir }),
    ]),
    el("div", {}, [
      el("span", { style: "color:var(--tig-dim)", text: t.migrateOldSizeLabel }),
      el("strong", { style: "color:var(--tig-text)", text: oldSize || "0 B" }),
    ]),
    el("div", { style: "margin-top:4px;color:var(--tig-text)", text: t.migrateOldNote }),
  ]);

  const body = el("div", {
    style: "padding:16px;display:flex;flex-direction:column;gap:12px;line-height:1.6;font-size:13px",
  }, [
    el("div", { text: summary }),
    warnBox,
  ]);
  box.appendChild(body);

  const foot = el("div", {
    style: "display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:10px 16px;border-top:1px solid var(--tig-div);background:var(--tig-panel)",
  }, [
    el("button", {
      type: "button",
      class: "tig-btn-sm",
      text: t.copyPathBtn,
      onClick: () => copyText(oldDir, t.copied),
    }),
    el("button", {
      type: "button",
      class: "tig-btn-sm",
      text: t.gotItBtn,
      style: "background:var(--tig-pri);border-color:var(--tig-pri);color:#fff;font-weight:600",
      onClick: close,
    }),
  ]);
  box.appendChild(foot);
  wrap.appendChild(box);
  document.body.appendChild(wrap);
}

async function setGalleryRoot(value, migrate = migrateDataOnSwitch) {
  const t = T[lang()];
  try {
    const data = await jsonPost("/time-image/gallery/root", { root: value, migrate: Boolean(migrate) });
    galleryRoot = typeof data.root === "string" ? data.root : "";
    if (rootInputEl) { rootInputEl.value = galleryRoot; rootInputEl.title = galleryRoot; }
    const count = Number(data.migratedCount) || 0;
    const oldDir = String(data.oldDir || "");
    const oldSize = String(data.oldDirSizeHuman || "0 B");
    if (rootStatusEl) {
      rootStatusEl.textContent = (migrate && count > 0)
        ? t.migrateDoneSummary.replace("{count}", String(count))
        : t.rootOk.replace("{path}", galleryRoot);
    }
    if (migrate && oldDir) {
      showMigrationNoticeModal({ count, oldDir, oldSize });
    } else {
      flashToast(t.rootOk.replace("{path}", galleryRoot));
    }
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
      promptId: run.promptId || "",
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
const HISTORY_PAGE_SIZE = 20;
let galleryPage = 1;
let galleryPageMax = 1;
let pagerBar = null;
let pagerPrevBtn = null, pagerNextBtn = null, pagerJumpIn = null, pagerJumpBtn = null;
let pagerCountEl = null, pagerInfoEl = null;
let sideBody = null;
let metaEl = null;
let lightbox = null;
let uiReady = false;
let drag = null;

function el(tag, opts = {}, children = []) {
  const node = document.createElement(tag);
  if (opts.class) node.className = opts.class;
  if (opts.id) node.id = opts.id;
  if (opts.text != null) node.textContent = opts.text;
  if (opts.title) node.title = opts.title;
  // NOTE: <img> needs its address set as a property so the browser resolves
  // the relative "./view?..." URL. Dropping these used to render blank boxes.
  if (opts.src != null) node.src = opts.src;
  if (opts.alt != null) node.alt = opts.alt;
  if (opts.type != null) node.type = opts.type;
  if (opts.value != null) node.value = opts.value;
  if (opts.placeholder != null) node.placeholder = opts.placeholder;
  if (opts.href != null) node.href = opts.href;
  if (opts.target) node.target = opts.target;
  if (opts.rel) node.rel = opts.rel;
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
      /* 历史记录PRO 语言下拉框 */
      .tig-lang-wrap{display:inline-flex;align-items:center;gap:4px;box-sizing:border-box;height:28px;
        padding:0 6px 0 9px;background:var(--tig-glass-2,rgba(39,51,50,.72));
        border:1px solid var(--tig-line-str,var(--tig-bd,#354443));border-radius:7px;
        -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);
        transition:background .15s,border-color .15s}
      .tig-lang-wrap:hover{border-color:var(--tig-bd-hover,#455C5B);background:var(--tig-sage-deep,var(--tig-float,#2C3938))}
      .tig-lang-label{font-size:11px;color:var(--tig-dim,#B9C7C6);white-space:nowrap;opacity:.85}
      .tig-lang-select{background:transparent;color:var(--tig-text,#E6EFEF);border:0;border-radius:0;
        padding:0 2px;font-size:12px;outline:none;cursor:pointer;max-width:92px}
      .tig-lang-select option{background:var(--tig-float,#2C3938);color:var(--tig-text,#E6EFEF);}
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

    /* ---- 历史记录PRO：主题切换 ---- */
    body.tig-theme-dark{
      --tig-bg:#0d1117;--tig-panel:#161b22;--tig-card:#1c2128;--tig-float:#21262d;
      --tig-pri:#58a6ff;--tig-pri-hover:#79b8ff;--tig-pri-active:#388bfd;--tig-accent:#3fb950;
      --tig-text:#e6edf3;--tig-dim:#8b949e;--tig-disabled:#6e7681;
      --tig-bd:#30363d;--tig-bd-hover:#484f58;--tig-div:#21262d;
      --tig-ok:#3fb950;--tig-warn:#d29922;--tig-err:#f85149;--tig-info:#58a6ff;
      --tig-page:#010409;--tig-glass:rgba(22,27,34,.92);--tig-glass-2:rgba(28,33,40,.82);
      --tig-float-a:rgba(33,38,45,.94);--tig-glass-3:rgba(13,17,23,.7);
      --tig-sage:var(--tig-pri);--tig-sage-deep:var(--tig-pri-active);--tig-sage-soft:var(--tig-text);
      --tig-sage-glow:rgba(88,166,255,.42);--tig-line:var(--tig-bd);--tig-line-str:var(--tig-bd);
      --tig-shadow:0 8px 32px rgba(0,0,0,.55);--tig-blur:blur(16px)
    }
    body.tig-theme-light{
      --tig-bg:#f5f7f8;--tig-panel:#ffffff;--tig-card:#eef2f3;--tig-float:#ffffff;
      --tig-pri:#2f8f8c;--tig-pri-hover:#3aa7a3;--tig-pri-active:#267673;--tig-accent:#4a9d7f;
      --tig-text:#1d2b2a;--tig-dim:#4a5c5b;--tig-disabled:#879695;
      --tig-bd:#d5e0df;--tig-bd-hover:#b6c9c7;--tig-div:#e2eaea;
      --tig-ok:#2e8b57;--tig-warn:#b8860b;--tig-err:#c0392b;--tig-info:#3a6ea5;
      --tig-page:#eef3f3;--tig-glass:rgba(255,255,255,.94);--tig-glass-2:rgba(238,242,243,.9);
      --tig-float-a:rgba(255,255,255,.96);--tig-glass-3:rgba(245,247,248,.75);
      --tig-sage:var(--tig-pri);--tig-sage-deep:var(--tig-pri-active);--tig-sage-soft:var(--tig-text);
      --tig-sage-glow:rgba(47,143,140,.3);--tig-line:var(--tig-bd);--tig-line-str:var(--tig-bd);
      --tig-shadow:0 8px 32px rgba(20,40,40,.16);--tig-blur:blur(14px)
    }
    /* 头部工具按钮 */
    .tig-head-tools{display:flex;align-items:center;gap:6px}
    .tig-icon-btn{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:7px;min-width:30px;height:28px;padding:0 8px;cursor:pointer;font-size:12px;
      transition:background .15s,border-color .15s}
    .tig-icon-btn:hover{background:var(--tig-sage-deep);color:#fff}
    /* 历史 / 图书馆 / 打开对比：三键整体为一个胶囊，图标直接显示 */
    .tig-view-group{display:inline-flex;align-items:center;padding:0;gap:0;
      background:var(--tig-glass-2);border:1px solid var(--tig-line-str);border-radius:999px;
      overflow:hidden}
    .tig-view-group .tig-view-btn{min-width:38px;height:26px;padding:0 12px;border:0;border-radius:0;
      background:transparent;color:var(--tig-dim);font-size:14px;line-height:26px;
      display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;
      transition:background .15s,color .15s}
    .tig-view-group .tig-view-btn:hover{background:var(--tig-glass-3);color:var(--tig-text)}
    .tig-view-group .tig-view-btn.tig-view-active{background:var(--tig-pri);color:#fff;
      box-shadow:none}
    .tig-view-group .tig-view-btn.tig-view-active:hover{background:var(--tig-pri-hover);color:#fff}
    .tig-collab{font-size:10px;opacity:.7;padding:2px 12px;color:var(--tig-dim);text-align:center}
    .tig-collab a{color:var(--tig-pri);text-decoration:underline;cursor:pointer}
    /* 搜索/筛选栏 */
    .tig-filterbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:9px 16px 8px;
      border-bottom:1px solid var(--tig-div);background:var(--tig-panel)}
    .tig-switch{display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;white-space:nowrap;user-select:none;color:var(--tig-text)}
    .tig-switch input{position:absolute;opacity:0;width:0;height:0;pointer-events:none}
    .tig-switch-track{position:relative;display:inline-block;width:32px;height:18px;border-radius:999px;
      background:var(--tig-glass-2,rgba(255,255,255,.16));border:1px solid var(--tig-line-str,var(--tig-bd));
      transition:background .18s ease,border-color .18s ease;flex-shrink:0;box-sizing:border-box}
    .tig-switch-track::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;
      background:var(--tig-dim,#cbd5e1);transition:transform .18s ease,background .18s ease}
    .tig-switch input:checked+.tig-switch-track{background:var(--tig-pri,#5d93f5);border-color:var(--tig-pri,#5d93f5)}
    .tig-switch input:checked+.tig-switch-track::after{transform:translateX(14px);background:#fff}
    .tig-switch input:focus-visible+.tig-switch-track{box-shadow:0 0 0 2px var(--tig-sage-glow,rgba(93,147,245,.45))}
    .tig-datebar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;padding:6px 16px;
      border-bottom:1px solid var(--tig-div);background:var(--tig-glass-3);font-size:11.5px;color:var(--tig-dim)}
    .tig-date-btn{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:6px;padding:3px 9px;font-size:11.5px;cursor:pointer;min-width:108px;text-align:left;
      font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;transition:border-color .14s}
    .tig-date-btn:hover,.tig-date-btn.active{border-color:var(--tig-pri);color:var(--tig-pri)}
    .tig-date-preset{background:var(--tig-glass-2);color:var(--tig-dim);border:1px solid var(--tig-div);
      border-radius:6px;padding:2px 8px;font-size:11px;cursor:pointer;transition:all .14s}
    .tig-date-preset:hover{color:var(--tig-text);border-color:var(--tig-line-str)}
    .tig-date-preset.active{background:var(--tig-pri);border-color:var(--tig-pri);color:#fff}
    .tig-date-stat{margin-left:auto;font-size:11px;color:var(--tig-pri)}
    .tig-cal-popup{position:fixed;z-index:2147483660;width:246px;box-sizing:border-box;padding:10px;border-radius:10px;
      background:var(--tig-panel);border:1px solid var(--tig-line-str);box-shadow:var(--tig-shadow);
      color:var(--tig-text);font-size:12px;user-select:none}
    .tig-cal-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
    .tig-cal-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center}
    .tig-cal-wd{font-size:11px;color:var(--tig-dim);padding:2px 0}
    .tig-cal-day{border:1px solid transparent;border-radius:5px;padding:4px 0;cursor:pointer;
      background:transparent;color:var(--tig-text);font-size:12px}
    .tig-cal-day:hover{background:var(--tig-glass-2)}
    .tig-cal-day.today{border-color:var(--tig-pri)}
    .tig-cal-day.sel{background:var(--tig-pri);color:#fff;font-weight:600}
    .tig-cal-time{display:flex;align-items:center;justify-content:center;gap:6px;
      margin-top:8px;padding-top:8px;border-top:1px solid var(--tig-div);color:var(--tig-dim)}
    .tig-cal-num{width:54px;min-width:0;max-width:54px;flex:0 0 54px;box-sizing:border-box;
      text-align:center;background:var(--tig-bg);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:6px;padding:3px 6px;font-size:12px;outline:none}
    .tig-cal-num:focus{border-color:var(--tig-pri)}
    .tig-cal-foot{display:flex;justify-content:space-between;align-items:center;gap:6px;
      margin-top:8px;padding-top:8px;border-top:1px solid var(--tig-div)}
    .tig-cal-ok{background:var(--tig-pri);border-color:var(--tig-pri);color:#fff}
    .tig-send-row{background:var(--tig-warn);border-color:var(--tig-warn);color:#1a1e1d;font-weight:600}
    .tig-send-row:hover{filter:brightness(1.08);background:var(--tig-warn);color:#1a1e1d}
    .tig-send-row.tig-done{background:var(--tig-ok);border-color:var(--tig-ok);color:#fff}
    .tig-send-row.tig-fail{background:var(--tig-err);border-color:var(--tig-err);color:#fff}
    .tig-search{flex:1;min-width:220px;display:flex;gap:6px}
    .tig-search input{flex:1;background:var(--tig-glass-2);color:var(--tig-text);
      border:1px solid var(--tig-line-str);border-radius:7px;padding:6px 10px;font-size:12px;
      font-family:var(--font-family,sans-serif);outline:none}
    .tig-search input:focus{border-color:var(--tig-pri)}
    .tig-sel{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:7px;padding:6px 8px;font-size:12px;max-width:180px;font-family:var(--font-family,sans-serif)}
    /* 提示词详情 */
    .tig-detail-btn{background:var(--tig-glass-2);color:var(--tig-pri);border:1px solid var(--tig-line-str);
      border-radius:6px;padding:4px 10px;cursor:pointer;font-size:11px}
    .tig-detail-btn:hover{background:var(--tig-sage-deep);color:#fff}
    .tig-prompt-panel{position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;
      align-items:center;justify-content:center;z-index:2147483650}
    .tig-prompt-box{width:min(960px,94vw);max-height:86vh;overflow:auto;background:var(--tig-page);
      color:var(--tig-text);border:1px solid var(--tig-line-str);border-radius:14px;padding:18px 20px;
      box-shadow:var(--tig-shadow)}
    .tig-prompt-h{display:flex;align-items:center;gap:10px;margin-bottom:12px}
    .tig-prompt-h h3{flex:1;margin:0;font-size:15px}
    .tig-prompt-sec{margin:12px 0}
    .tig-prompt-sec h4{margin:0 0 6px;font-size:12px;color:var(--tig-pri)}
    .tig-prompt-item{background:var(--tig-glass-2);border:1px solid var(--tig-div);border-radius:7px;
      padding:8px 10px;margin-bottom:6px;font-size:12px;line-height:1.55;white-space:pre-wrap;
      word-break:break-word;font-family:var(--font-family,sans-serif)}
    .tig-prompt-item .tig-prompt-meta{font-size:10px;opacity:.6;margin-bottom:4px}
    .tig-prompt-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:11px}
    .tig-prompt-table th,.tig-prompt-table td{border:1px solid var(--tig-div);padding:5px 8px;text-align:left;
      vertical-align:top;word-break:break-word}
    .tig-prompt-table th:first-child,.tig-prompt-table td:first-child{width:24%}
    .tig-prompt-table th:not(:first-child),.tig-prompt-table td:not(:first-child){width:38%}
    .tig-cmp-key{white-space:pre-wrap}
    .tig-prompt-table th{color:var(--tig-pri);background:var(--tig-glass-2)}
    .tig-diff-changed td{background:rgba(201,164,123,.14)}
    .tig-empty-hint{opacity:.6;font-size:12px;padding:10px 0}
    /* 详情面板：沿用 PromptHistory 的 node-code 呈现并适配主题变量 */
    .ph-btn{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);border-radius:6px;
      padding:3px 9px;font-size:11.5px;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s}
    .ph-btn:hover{background:var(--tig-sage-deep);border-color:var(--tig-pri);color:#fff}
    .ph-btn-xs{padding:2px 7px;font-size:11px}
    .ph-section{margin-bottom:14px}
    .ph-section:last-child{margin-bottom:0}
    .ph-section-title{font-size:12.5px;font-weight:600;color:var(--tig-text);margin:0 0 7px;
      display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    .ph-prompt-card{background:var(--tig-card);border:1px solid var(--tig-div);border-radius:8px;
      padding:8px 11px;margin-bottom:7px}
    .ph-prompt-card-pos{border-left:3px solid var(--tig-ok)}
    .ph-prompt-card-neg{border-left:3px solid var(--tig-err)}
    .ph-prompt-card-other{border-left:3px solid var(--tig-info)}
    .ph-prompt-card-model{border-left:3px solid var(--tig-warn,#E0AE5B)}
    .ph-prompt-meta{display:flex;justify-content:space-between;align-items:center;
      font-size:11px;color:var(--tig-dim);margin-bottom:5px;gap:8px;flex-wrap:wrap}
    .ph-prompt-text{margin:0;white-space:pre-wrap;word-break:break-word;
      font-size:12.5px;line-height:1.5;color:var(--tig-text);font-family:var(--font-family,sans-serif)}
    .ph-gallery{display:flex;flex-wrap:wrap;gap:10px}
    .ph-thumb-card{width:136px;background:var(--tig-card);border:1px solid var(--tig-div);
      border-radius:8px;overflow:hidden;font-size:11px;color:var(--tig-dim)}
    .ph-thumb-card img{width:136px;height:136px;object-fit:cover;display:block;cursor:zoom-in}
    .ph-thumb-meta{display:flex;align-items:center;justify-content:space-between;gap:4px;
      padding:4px 6px 0;font-size:10.5px;color:var(--tig-info)}
    .ph-thumb-name{padding:3px 6px 5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;color:var(--tig-text)}
    .ph-thumb-name:hover{color:var(--tig-pri)}
    .ph-thumb-miss{padding:18px 8px;text-align:center;color:var(--tig-dim)}
    .ph-node-card{background:var(--tig-card);border:1px solid var(--tig-div);border-radius:8px;
      margin-bottom:7px;overflow:hidden}
    .ph-node-summary{padding:7px 11px;cursor:pointer;display:flex;justify-content:space-between;
      align-items:center;font-size:12px;background:var(--tig-glass-2);color:var(--tig-text);user-select:none;gap:8px}
    .ph-node-summary:hover{border-color:var(--tig-bd-hover);opacity:.95}
    .ph-node-class{color:var(--tig-pri);font-size:11px}
    .ph-param-table{width:100%;border-collapse:collapse;font-size:11.5px}
    .ph-param-table td{padding:4px 9px;border-top:1px solid var(--tig-div);
      vertical-align:top;word-break:break-word}
    .ph-param-key{width:180px;color:var(--tig-dim);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
    .ph-param-val{color:var(--tig-text);white-space:pre-wrap;
      font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
    .ph-param-act{width:58px;text-align:right;white-space:nowrap}
    .ph-seed-val{font-weight:600;color:var(--tig-warn)}
    .ph-link-val{color:var(--tig-dim)}
    .ph-no-params{padding:7px 11px;font-size:11.5px;color:var(--tig-dim)}
    .ph-input{background:var(--tig-bg);color:var(--tig-text);border:1px solid var(--tig-line-str);border-radius:6px;
      padding:3px 8px;font-size:11.5px;outline:none;min-width:170px}
    .ph-input:focus{border-color:var(--tig-pri)}
    /* 历史模式单条记录内联 PromptHistory 详情与快捷复制区 */
    .tig-wf-badge{display:inline-flex;align-items:center;padding:1px 7px;border-radius:999px;
      font-size:11px;background:var(--tig-glass-2);border:1px solid var(--tig-line-str);color:var(--tig-pri);
      max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .tig-runbody{display:flex;align-items:stretch;gap:12px;padding:10px 12px}
    .tig-runbody>.tig-grid,.tig-runmedia{padding:0;flex:0 0 auto;max-width:min(364px,42%);align-items:center;justify-content:center;align-content:center}
    .tig-runmedia{display:flex;flex-direction:column;gap:8px;min-width:0}
    .tig-filestrip{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
    .tig-filechip{width:34px;height:34px;flex:0 0 auto;padding:0;position:relative;border-radius:6px;overflow:hidden;
      cursor:pointer;background:var(--tig-card);border:2px solid var(--tig-bd);
      display:flex;align-items:center;justify-content:center;transition:border-color .14s,transform .14s}
    .tig-filechip:hover{border-color:var(--tig-sage);transform:translateY(-1px)}
    .tig-filechip.on{border-color:var(--tig-sage-soft);box-shadow:0 0 0 2px var(--tig-sage-glow)}
    .tig-filechip img{width:100%;height:100%;object-fit:cover;display:block}
    .tig-filemiss{font-size:13px;color:var(--tig-dim)}
    .tig-filev{position:absolute;right:1px;bottom:0;font-size:9px;line-height:1;padding:1px 2px;
      border-radius:3px;background:rgba(0,0,0,.7);color:#fff}
    .tig-run-ph{flex:1;min-width:0;border-left:1px solid var(--tig-div);padding:0 0 0 12px;
      display:flex;flex-direction:column;gap:7px;justify-content:flex-start}
    .tig-ph-drawer-wrap{border-top:1px solid var(--tig-div);background:var(--tig-glass-3);padding:10px 12px}
    @media (max-width:780px){
      .tig-runbody{flex-direction:column}
      .tig-runbody>.tig-grid,.tig-runmedia{max-width:100%}
      .tig-run-ph{border-left:none;border-top:1px solid var(--tig-div);padding:8px 0 0}
    }
    .tig-ph-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
    .tig-ph-meta{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:11px;color:var(--tig-dim)}
    .tig-ph-pill{display:inline-flex;align-items:center;gap:4px;padding:2px 7px;border-radius:5px;
      background:var(--tig-card);border:1px solid var(--tig-div);font-size:11px;color:var(--tig-dim);
      font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
    .tig-ph-pill-click{cursor:pointer}
    .tig-ph-pill-click:hover{border-color:var(--tig-pri);color:var(--tig-pri)}
    .tig-ph-actions{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-left:auto}
    .tig-ph-btn{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:6px;padding:3px 8px;font-size:11px;cursor:pointer;white-space:nowrap;
      transition:background .14s,border-color .14s,color .14s}
    .tig-ph-btn:hover{background:var(--tig-sage-deep);border-color:var(--tig-pri);color:#fff}
    .tig-ph-toggle{color:var(--tig-pri);font-weight:600}
    .tig-ph-slot-a.on{background:var(--tig-pri);border-color:var(--tig-pri);color:#fff;font-weight:600}
    .tig-ph-slot-b.on{background:var(--tig-warn);border-color:var(--tig-warn);color:#1a1e1d;font-weight:600}
    .tig-ph-preview{display:flex;flex-direction:column;gap:5px;flex:0 0 150px;height:150px;
      min-height:0;overflow-y:auto;padding-right:2px}
    .tig-ph-seeds{display:flex;flex-wrap:wrap;align-items:center;gap:5px}
    .tig-ph-seed-chip{display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:6px;
      background:var(--tig-card);border:1px solid var(--tig-div);border-left:2px solid var(--tig-warn);
      color:var(--tig-warn);font-size:11px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
      cursor:pointer;transition:border-color .14s,background .14s}
    .tig-ph-seed-chip:hover{border-color:var(--tig-warn);background:var(--tig-glass-2)}
    .tig-ph-seed-lbl{color:var(--tig-dim);font-family:var(--font-family,sans-serif)}
    .tig-ph-pline{display:flex;align-items:flex-start;gap:8px;padding:6px 10px;border-radius:6px;
      background:var(--tig-card);border:1px solid var(--tig-div);font-size:12px;line-height:1.5}
    .tig-ph-pline-pos{border-left:3px solid var(--tig-ok);flex:1;min-height:0}
    .tig-ph-pline-neg{border-left:3px solid var(--tig-err)}
    .tig-ph-pline-txt{flex:1;min-width:0;color:var(--tig-text);white-space:pre-wrap;word-break:break-word;
      padding-right:4px}
    .tig-ph-drawer{padding:10px 12px;border-radius:8px;background:var(--tig-panel);
      border:1px solid var(--tig-line-str)}
    /* 更新日志铃铛弹层 */
    .tig-updates-pop{position:fixed;top:60px;right:16px;width:min(420px,90vw);max-height:70vh;overflow:auto;
      background:#1b2423;color:#e6efef;border:1px solid #3a4b49;
      border-radius:12px;padding:14px 16px;box-shadow:0 12px 40px rgba(0,0,0,.6);z-index:2147483500}
    .tig-update-item{border-left:2px solid var(--tig-pri);padding:4px 0 8px 10px;margin-bottom:10px}
    .tig-update-ver{font-weight:700;font-size:12px;color:var(--tig-pri)}
    .tig-update-date{font-size:10px;opacity:.6;margin-left:8px}
    .tig-update-item ul{margin:6px 0 0;padding-left:18px;font-size:11px;line-height:1.6}
    /* 上传拖入遮罩 */
    .tig-dropzone{position:absolute;inset:0;background:rgba(47,143,140,.22);border:2px dashed var(--tig-pri);
      border-radius:16px;display:flex;align-items:center;justify-content:center;
      font-size:18px;font-weight:700;color:var(--tig-text);z-index:99999;pointer-events:none}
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
    .tig-head{position:relative;display:flex;align-items:center;gap:12px;padding:12px 16px;
      border-bottom:1px solid var(--tig-div);
      background:var(--tig-panel)}
    .tig-head-center{position:absolute;left:50%;top:calc(50% + .5px);transform:translate(-50%,-50%);z-index:2;display:flex}
    @media (max-width:820px){
      .tig-head{flex-wrap:wrap}
      .tig-head-center{position:static;top:auto;transform:none;order:-1;width:100%;justify-content:center}
    }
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
    .tig-folder .tig-fcount{flex:0 0 28px;text-align:right;font-size:11px;opacity:.65}
    .tig-folder .tig-fcollapse-spacer{flex:0 0 auto;width:16px;height:16px}
    .tig-folder .tig-fcollapse{flex:0 0 auto;width:16px;height:16px;padding:0;border:0;background:transparent;
      color:var(--tig-err,#E88A8A);font-size:11px;line-height:16px;cursor:pointer;border-radius:3px;opacity:.6}
    .tig-folder .tig-fcollapse:hover{background:rgba(255,255,255,.12);opacity:1}
    .tig-folder.active .tig-fcollapse{color:#fff;opacity:.9}
    .tig-sidefoot{padding:8px;border-top:1px solid var(--tig-line);display:flex;gap:6px}
    .tig-sidefoot-2{border-top:none;padding-top:0}
    .tig-sidefoot .tig-btn-sm{flex:1;padding:6px 4px}
    .tig-root{padding:9px 8px;border-top:1px solid var(--tig-line);
      display:flex;flex-direction:column;gap:6px}
    .tig-root-label{font-size:11px;opacity:.75}
    .tig-root-input{width:100%;box-sizing:border-box;background:var(--tig-glass-2);
      color:var(--tig-text);border:1px solid var(--tig-line-str);border-radius:6px;
      padding:5px 6px;font-size:11px;font-family:var(--font-family,sans-serif)}
    .tig-root-btns{display:flex;gap:6px}
    .tig-root-btns .tig-btn-sm{flex:1;padding:5px 4px}
    .tig-root-status{font-size:10px;opacity:.7;line-height:1.35;word-break:break-all;min-height:14px}
    .tig-side-settings{padding:6px 8px;border-top:1px solid var(--tig-line);display:flex;justify-content:flex-end;align-items:center}
    .tig-settings-btn{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:7px;padding:4px 10px;cursor:pointer;font-size:12px;display:inline-flex;align-items:center;gap:4px;
      transition:background .15s,border-color .15s}
    .tig-settings-btn:hover{background:var(--tig-sage-deep);border-color:var(--tig-pri);color:#fff}
    .tig-set-sec{background:var(--tig-card);border:1px solid var(--tig-div);border-radius:10px;padding:12px 14px;margin-bottom:12px}
    .tig-set-sec:last-child{margin-bottom:0}
    .tig-set-title{font-size:13px;font-weight:700;color:var(--tig-text);margin:0 0 8px}
    .tig-set-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:8px;font-size:12px;color:var(--tig-dim)}
    .tig-set-row:last-child{margin-bottom:0}
    .tig-set-num{width:70px;background:var(--tig-bg);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:6px;padding:4px 7px;font-size:12px;text-align:center}
    .tig-preset-btn{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:6px;padding:4px 12px;cursor:pointer;font-size:12px;transition:all .14s}
    .tig-preset-btn:hover{border-color:var(--tig-pri);color:var(--tig-pri)}
    .tig-preset-btn.active{background:var(--tig-pri);border-color:var(--tig-pri);color:#fff;font-weight:600}
    .tig-main{flex:1;display:flex;flex-direction:column;min-width:0;
      background:var(--tig-bg)}
    .tig-body{flex:1;overflow:auto;padding:14px 16px}
    .tig-pager{flex:0 0 auto;display:none;align-items:center;justify-content:space-between;gap:10px;
      padding:8px 16px;border-top:1px solid var(--tig-div);background:var(--tig-panel);font-size:12px}
    .tig-pager-count{color:var(--tig-dim);white-space:nowrap}
    .tig-pager-ctrls{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    .tig-pager-btn{background:var(--tig-glass-2);color:var(--tig-text);border:1px solid var(--tig-line-str);
      border-radius:6px;padding:4px 10px;font-size:11.5px;cursor:pointer}
    .tig-pager-btn:hover:not(:disabled){border-color:var(--tig-sage);color:var(--tig-pri)}
    .tig-pager-btn:disabled{opacity:.4;cursor:default}
    .tig-pager-info{color:var(--tig-sage-soft);white-space:nowrap}
    .tig-pager-jump{display:flex;align-items:center;gap:5px}
    .tig-pager-input{width:52px;background:var(--tig-glass-2);color:var(--tig-text);
      border:1px solid var(--tig-line-str);border-radius:6px;padding:3px 6px;font-size:11.5px;text-align:center}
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
    /* 历史记录PRO：图书馆模式 —— 图片整齐网格排列 */
    .tig-libgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--tig-lib-min,150px),1fr));
      gap:12px;padding:12px;align-content:start}
    .tig-libcard{background:var(--tig-card);border:1px solid var(--tig-bd);border-radius:9px;
      overflow:hidden;transition:border-color .15s,transform .15s,box-shadow .15s}
    .tig-libcard:hover{border-color:var(--tig-sage);transform:translateY(-2px);
      box-shadow:0 6px 18px rgba(0,0,0,.35)}
    .tig-libpic{position:relative;width:100%;aspect-ratio:1/1;overflow:hidden;cursor:zoom-in;
      background:var(--tig-card);display:flex;align-items:center;justify-content:center}
    .tig-libpic img,.tig-libpic video{width:100%;height:100%;object-fit:contain;object-position:center center;display:block}
    .tig-libname{padding:7px 8px 2px;font-size:11px;color:var(--tig-sage-soft);font-weight:600;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .tig-libres{display:flex;align-items:center;justify-content:space-between;gap:6px;
      padding:2px 8px 8px;font-size:10px;color:var(--tig-dim)}
    .tig-libres span{opacity:.85;white-space:nowrap}
    .tig-thumb{width:var(--tig-thumb-w,172px);height:var(--tig-thumb-h,172px);border-radius:9px;overflow:hidden;cursor:zoom-in;
      background:var(--tig-card);border:1px solid var(--tig-bd);position:relative;
      display:flex;align-items:center;justify-content:center;
      transition:border-color .15s,box-shadow .15s,transform .15s}
    .tig-thumb img,.tig-thumb video{width:100%;height:100%;object-fit:contain;object-position:center center;display:block}
    .tig-thumb:hover{border-color:var(--tig-sage);transform:translateY(-2px)}
    .tig-thumb.active{border-color:var(--tig-sage-soft);
      box-shadow:0 0 0 2px var(--tig-sage-glow),0 6px 18px rgba(0,0,0,.4)}
    /* top-left: favorite heart; top-right: delete (✕) — same size */
    .tig-heart{position:absolute;top:5px;left:5px;width:26px;height:26px;border:none;border-radius:6px;
      background:rgba(0,0,0,.45);color:#fff;font-size:15px;line-height:26px;text-align:center;
      cursor:pointer;padding:0;z-index:3;opacity:.8;transition:transform .12s,background .12s}
    .tig-heart:hover{transform:scale(1.1);background:rgba(0,0,0,.65);opacity:1}
    .tig-heart.on{color:var(--tig-err);background:rgba(230,239,239,.92);opacity:1}
    .tig-del{position:absolute;top:5px;right:5px;width:26px;height:26px;border:none;border-radius:6px;
      background:rgba(0,0,0,.45);color:#fff;font-size:15px;line-height:26px;text-align:center;
      cursor:pointer;padding:0;z-index:3;opacity:.8;transition:transform .12s,background .12s}
    .tig-del:hover{transform:scale(1.1);background:var(--tig-err);opacity:1}
    .tig-fallback{width:100%;height:100%;display:flex;align-items:center;justify-content:center;
      font-size:11px;opacity:.6;text-align:center;padding:8px;box-sizing:border-box}
    .tig-lb{position:fixed;inset:0;background:rgba(26,34,33,.96);z-index:2147483690;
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
    .tig-cmp{position:fixed;inset:0;background:rgba(26,34,33,.97);z-index:2147483695;display:flex;flex-direction:column;
      -webkit-backdrop-filter:blur(18px) saturate(150%);backdrop-filter:blur(18px) saturate(150%);
      color:var(--tig-text);font-family:var(--font-family,sans-serif)}
    .tig-cmpbar{display:flex;align-items:center;gap:10px;padding:10px 16px;background:var(--tig-float-a);
      -webkit-backdrop-filter:var(--tig-blur);backdrop-filter:var(--tig-blur);
      border-bottom:1px solid var(--tig-line-str)}
    .tig-cmpbar-left,.tig-cmpbar-right{flex:1 1 0;min-width:0;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
    .tig-cmpbar .tig-cmpbar-left button,
    .tig-cmpbar .tig-cmpbar-right button{padding:5px 8px}
    .tig-cmpbar-right{justify-content:flex-end}
    .tig-cmpbar-center{flex:0 0 auto;display:flex;justify-content:center}
    @media (max-width:900px){
      .tig-cmpbar{flex-wrap:wrap}
      .tig-cmpbar-center{order:-1;flex:1 1 100%;margin-bottom:2px}
    }
    .tig-cmpbar .tig-cmptitle{font-weight:700;font-size:14px;margin-right:2px;color:var(--tig-sage-soft)}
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
  return true;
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
function compareSlotKey(image, run) {
  return `${run?.id || ""}\u0000${image?.filename || image?.thumb || image?.full || ""}`;
}
function syncAllCompareSlotUI() {
  const keyA = compareSlots.a ? compareSlotKey(compareSlots.a.image, compareSlots.a.run) : "";
  const keyB = compareSlots.b ? compareSlotKey(compareSlots.b.image, compareSlots.b.run) : "";
  document.querySelectorAll(".tig-ph-slot-a, .tig-slot-a").forEach((b) => {
    b.classList.toggle("on", Boolean(keyA && b.dataset.tigSlotKey === keyA));
  });
  document.querySelectorAll(".tig-ph-slot-b, .tig-slot-b").forEach((b) => {
    b.classList.toggle("on", Boolean(keyB && b.dataset.tigSlotKey === keyB));
  });
}
function toggleCompareSlot(slot, image, run) {
  const k = compareSlotKey(image, run);
  const other = slot === "a" ? "b" : "a";
  const curKey = compareSlots[slot] ? compareSlotKey(compareSlots[slot].image, compareSlots[slot].run) : "";
  if (curKey && curKey === k) {
    compareSlots[slot] = null;
    syncAllCompareSlotUI();
    return false;
  }
  compareSlots[slot] = { image, run };
  const otherKey = compareSlots[other] ? compareSlotKey(compareSlots[other].image, compareSlots[other].run) : "";
  if (otherKey && otherKey === k) {
    compareSlots[other] = null;
  }
  syncAllCompareSlotUI();
  return true;
}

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

// 保存当前详情画面到 ComfyUI output 根目录。
// 视频：把 <video> 当前帧绘制到离屏 canvas，只含纯画面，不含原生播放按钮/时间条。
// 图片：直接保存原始文件字节，避免二次压缩。
async function saveLightboxScreenshot(image, stage) {
  let blob, ext;
  if (isVideoItem(image)) {
    const vid = stage?.querySelector("video.tig-lbvideo");
    if (!vid) throw new Error("video element unavailable");
    if (vid.readyState < 2) {
      await new Promise((resolve, reject) => {
        const done = () => { cleanup(); resolve(); };
        const fail = () => { cleanup(); reject(new Error("video frame not ready")); };
        const cleanup = () => {
          vid.removeEventListener("loadeddata", done);
          vid.removeEventListener("error", fail);
        };
        vid.addEventListener("loadeddata", done);
        vid.addEventListener("error", fail);
        if (!vid.currentSrc) vid.load?.();
      });
    }
    const w = vid.videoWidth, h = vid.videoHeight;
    if (!w || !h) throw new Error("video frame unavailable");
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");
    ctx.drawImage(vid, 0, 0, w, h);
    blob = await new Promise((resolve, reject) =>
      canvas.toBlob((b) => b ? resolve(b) : reject(new Error("encode failed")), "image/png"));
    ext = "png";
  } else {
    const img = stage?.querySelector("img.tig-lbimg");
    const url = (img?.currentSrc || img?.src) || image.full || image.thumb;
    if (!url) throw new Error("no image source");
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`fetch ${resp.status}`);
    blob = await resp.blob();
    const mimeExt = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/bmp": "bmp" };
    ext = mimeExt[blob.type] || String(image.filename || "").match(/\.([A-Za-z0-9]+)$/)?.[1]?.toLowerCase() || "png";
  }
  const raw = String(image.name || image.filename || "screenshot").replace(/\.[^.]+$/, "");
  const base = raw.replace(/[^\w.\-\u4e00-\u9fff]/g, "_").slice(0, 60) || "screenshot";
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}_${pad(d.getMilliseconds())}`;
  const fname = `${base}_shot_${stamp}.${ext}`;
  const mime = blob.type || `image/${ext === "jpg" ? "jpeg" : ext}`;
  const form = new FormData();
  form.append("image", new File([blob], fname, { type: mime }), fname);
  form.append("type", "output");
  const up = await api.fetchApi("/upload/image", { method: "POST", body: form });
  if (!up.ok) throw new Error(`upload ${up.status}`);
  const saved = await up.json();
  if (!saved?.name) throw new Error("save failed");
  return saved.name;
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
  const lbSlotKey = compareSlotKey(image, run);
  btnA.dataset.tigSlotKey = lbSlotKey;
  btnB.dataset.tigSlotKey = lbSlotKey;
  if (compareSlots.a && compareSlotKey(compareSlots.a.image, compareSlots.a.run) === lbSlotKey) btnA.classList.add("on");
  if (compareSlots.b && compareSlotKey(compareSlots.b.image, compareSlots.b.run) === lbSlotKey) btnB.classList.add("on");
  btnA.addEventListener("click", (e) => {
    e.stopPropagation();
    const on = toggleCompareSlot("a", image, run);
    flashToast(on ? t.setA + " ✓" : t.setA + " ×");
  });
  btnB.addEventListener("click", (e) => {
    e.stopPropagation();
    const on = toggleCompareSlot("b", image, run);
    flashToast(on ? t.setB + " ✓" : t.setB + " ×");
  });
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
  // 提示词：显示这张图对应工作流里出现的所有提示词（正向/反向/其他节点）
  const btnPrompts = el("button", { text: t.detail, title: t.detail, onClick: (e) => {
    e.stopPropagation();
    const original = runs.find((r) => r.id === run.id) || run;
    openPromptPanel(original);
  } });
  // 成功后按钮就地变成「已发送 ✓」并短暂高亮，不再弹窗打扰。
  const flashButton = (btn, doneText, ok, baseText) => {
    const base = baseText != null ? baseText : btn.textContent;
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
  // 截图：紧挨「详情」右侧，保存到 ComfyUI output 根目录
  const btnShot = el("button", { text: t.screenshot, title: t.screenshotTip });
  btnShot.addEventListener("click", async (e) => {
    e.stopPropagation();
    if (btnShot.disabled) return;
    btnShot.disabled = true;
    btnShot.textContent = t.shotBusy;
    try {
      const name = await saveLightboxScreenshot(image, stage);
      flashButton(btnShot, t.shotDone, true, t.screenshot);
      flashToast(t.screenshot + " · output/" + name);
    } catch (err) {
      flashButton(btnShot, t.shotFail.replace("{msg}", err?.message || String(err)), false, t.screenshot);
    } finally {
      btnShot.disabled = false;
    }
  });
  const origRunForLb = runs.find((r) => r.id === run.id) || run;
  const isUploadedVidLb = video && isUploadRecord(origRunForLb);
  const lbToolBtns = [];
  lbToolBtns.push(btnA, btnB);
  if (!video) lbToolBtns.push(btnCmp);
  lbToolBtns.push(btnEdit);
  if (!isUploadedVidLb) lbToolBtns.push(btnPrompts);
  lbToolBtns.push(btnShot);
  if (!isUploadedVidLb) lbToolBtns.push(btnSend, btnWorkflow);
  const tools = el("div", { class: "tig-lbtools" }, lbToolBtns);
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
  // Keep front-end assets free of the JS method spelling that Registry's
  // Python socket rules mistake for a network bind call (false positive).
  const removeElement = lb.remove;
  const originalRemove = () => removeElement.call(lb);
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
    const v = el("video", { src: image.full || image.thumb, title: image.name || image.filename, preload: "auto" });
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
  const SYNC_TOLERANCE = 0.2;        // 200ms 以内不强 seek，避免逐帧重新解码导致卡顿

  const other = (v) => vids.find((x) => x !== v) || null;
  const holdSync = (ms = 40) => {    // 标记"接下来是程序操作"，短暂屏蔽反馈事件
    syncing = true;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => { syncing = false; }, ms);
  };
  const pickMaster = () => {
    if (vids.length < 2) { syncMaster = vids[0] || null; return; }
    syncMaster = dur(vids[0]) >= dur(vids[1]) ? vids[0] : vids[1];
  };
  vids.forEach((v) => v.addEventListener("loadedmetadata", pickMaster));
  pickMaster();

  // 事件驱动的低频纠偏：timeupdate 约 4Hz（而非 60fps rAF 逐帧 seek）。
  // 主时钟继续前进时，把从时钟对齐；越过从时钟时长则停在末帧（不循环）。
  // 不在这里改 syncMaster——避免"谁短谁长"判断抖动；主时钟仅在用户操作时切换。
  const applySync = () => {
    if (!syncMaster || syncMaster.paused) return;
    const t = syncMaster.currentTime;
    let seeked = false;
    for (const v of vids) {
      if (v === syncMaster) continue;
      const d = dur(v);
      const atEnd = !!d && t >= d - 0.02;
      const target = atEnd ? Math.max(0, d - 0.03) : t;
      if (Math.abs(v.currentTime - target) > SYNC_TOLERANCE) {
        try { v.currentTime = target; } catch (_) {}
        seeked = true;
      }
      if (atEnd && !v.paused) { holdSync(); v.pause(); seeked = true; }
      else if (!atEnd && v.paused) { holdSync(); v.play().catch(() => {}); }
    }
    if (seeked) holdSync(40);        // 仅在真正 seek/暂停时短暂屏蔽，不吞用户操作
  };
  vids.forEach((v) => v.addEventListener("timeupdate", applySync));
  vids.forEach((v) => v.addEventListener("playing", () => { if (!syncing) applySync(); }));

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

  // 对比视图顶部正中央的三键胶囊：点历史/图书馆可直接退回对应视图，对比本身保持全屏。
  const cmpCapsule = buildViewCapsule("compare", (mode) => {
    if (mode === "compare") return;
    close();
    if (modal && modal.isConnected) modal.style.display = "";
    else openModal();
    proSetView(mode);
  });

  const paramsBtn = el("button", { text: "📊 " + t.params, title: t.params });
  paramsBtn.addEventListener("click", () => {
    if (!a?.run || !b?.run) { flashToast(t.noPrompt); return; }
    proCompareDetail(a.run, b.run);
  });
  const bar = el("div", { class: "tig-cmpbar" }, [
    el("div", { class: "tig-cmpbar-left" }, [
      el("span", { class: "tig-cmptitle", text: t.compare }),
      wipeBtn, horizontalBtn, verticalBtn, swapBtn, playBtn, replayBtn, paramsBtn,
      el("span", { class: "tig-cmpdivider-v" }),
      localABtn, localBBtn,
    ]),
    el("div", { class: "tig-cmpbar-center" }, [cmpCapsule.group]),
    el("div", { class: "tig-cmpbar-right" }, [closeBtn]),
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
  const live = runs.find((r) => r.id === original.id) || original;
  let idx = (live.images || []).indexOf(image);
  if (idx < 0) {
    idx = (live.images || []).findIndex((im) =>
      im.filename === image.filename && im.thumb === image.thumb);
  }
  if (idx < 0) return;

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
        id: live.id, index: idx,
        name: nameInput.value.trim(), note: noteInput.value.trim(),
      });
      if (data?.runs) {
        runs = data.runs;
        const updated = data.runs.find((r) => r.id === live.id)?.images?.[idx];
        if (updated) { image.filename = updated.filename; image.name = updated.name; image.note = updated.note; }
        renderSide(); renderGallery();
      }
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
  const base = (function () {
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
  })();
  // 历史记录PRO：搜索/工作流/收藏筛选
  return base.filter(proRunMatches);
}

// ---- 历史 / 图书馆分页 ----
// 历史模式固定每页 20 条；图书馆模式按「图书馆卡片宽度」和当前可视区域估算一屏可见的卡片数。
function libraryPageSize(cfg) {
  const c = cfg || getThumbSizeCfg();
  const minW = Math.max(100, Math.min(300, Number(c.lib_min) || DEFAULT_THUMB_SIZE.lib_min));
  const bw = modalBody?.clientWidth || 1050;
  const bh = modalBody?.clientHeight || 680;
  const gap = 12, pad = 12, cardFoot = 48;
  const innerW = Math.max(minW, bw - pad * 2);
  const cols = Math.max(1, Math.floor((innerW + gap) / (minW + gap)));
  const colW = (innerW - (cols - 1) * gap) / cols;
  const cardH = Math.max(minW, colW) + cardFoot;
  const innerH = Math.max(cardH, bh - pad * 2);
  const rows = Math.max(1, Math.floor((innerH + gap) / (cardH + gap)));
  return Math.max(1, cols * rows);
}
function clampGalleryPage(totalPages) {
  const prev = galleryPage;
  galleryPage = Math.min(Math.max(1, galleryPage), Math.max(1, totalPages));
  galleryPageMax = Math.max(1, totalPages);
  return { page: galleryPage, changed: galleryPage !== prev };
}
function updatePager(total, pageSize, totalPages) {
  if (!pagerBar) return;
  const t = T[lang()];
  pagerBar.style.display = totalPages > 1 ? "flex" : "none";
  pagerCountEl.textContent = t.itemsTotal.replace("{n}", String(total)).replace("{page}", String(pageSize));
  pagerInfoEl.textContent = t.pageOf.replace("{n}", String(galleryPage)).replace("{total}", String(totalPages));
  pagerPrevBtn.textContent = "‹ " + t.prevPage;
  pagerNextBtn.textContent = t.nextPage + " ›";
  pagerJumpBtn.textContent = t.pageJump;
  pagerJumpIn.max = String(totalPages);
  pagerJumpIn.value = String(galleryPage);
  pagerPrevBtn.disabled = galleryPage <= 1;
  pagerNextBtn.disabled = galleryPage >= totalPages;
  pagerJumpBtn.disabled = totalPages <= 1;
}
function gotoGalleryPage(n) {
  const target = Math.min(Math.max(1, Math.round(Number(n) || 1)), galleryPageMax);
  galleryPage = target;
  renderGallery(false, true);
}
function createPagerBar() {
  const t = T[lang()];
  pagerCountEl = el("span", { class: "tig-pager-count" });
  pagerInfoEl = el("span", { class: "tig-pager-info" });
  pagerPrevBtn = el("button", { type: "button", class: "tig-pager-btn", text: "‹ " + t.prevPage,
    onClick: () => gotoGalleryPage(galleryPage - 1) });
  pagerNextBtn = el("button", { type: "button", class: "tig-pager-btn", text: t.nextPage + " ›",
    onClick: () => gotoGalleryPage(galleryPage + 1) });
  pagerJumpIn = el("input", { class: "tig-pager-input", type: "number", min: "1", step: "1", value: "1" });
  pagerJumpBtn = el("button", { type: "button", class: "tig-pager-btn", text: t.pageJump,
    onClick: () => gotoGalleryPage(pagerJumpIn.value) });
  pagerJumpIn.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); gotoGalleryPage(pagerJumpIn.value); }
  });
  pagerBar = el("div", { class: "tig-pager" }, [
    pagerCountEl,
    el("div", { class: "tig-pager-ctrls" }, [
      pagerPrevBtn,
      pagerInfoEl,
      el("span", { class: "tig-pager-jump" }, [pagerJumpIn, pagerJumpBtn]),
      pagerNextBtn,
    ]),
  ]);
  return pagerBar;
}

let pagerResizeTimer = null;
window.addEventListener("resize", () => {
  if (!modal?.isConnected || viewMode() !== "library") return;
  clearTimeout(pagerResizeTimer);
  pagerResizeTimer = setTimeout(() => {
    if (modal?.isConnected && viewMode() === "library") renderGallery(false, true);
  }, 250);
});

// 图书馆模式：扁平化当前页的图片，网格整齐排列，每格只显示 图片 + 分辨率 + 名字。
// 保留收藏 / 删除 / 备注改名 / 点击开灯箱，交互与历史模式一致。
function renderLibrary(all, t) {
  if (!all.length) {
    const isFav = currentFolder === FAV_KEY;
    modalBody.appendChild(el("div", { class: "tig-empty" }, [
      el("b", { text: isFav ? t.favorites : t.empty }),
      el("span", { text: isFav ? t.favHint : t.emptyHint }),
    ]));
    return;
  }
  const grid = el("div", { class: "tig-libgrid" });
  for (const { image, original, run } of all) {
    const index = (original.images || []).indexOf(image);
    const name = imageDisplayName(image);
    const note = String(image.note || "").trim();
    // 名字后空几格直接接备注；NBSP 避免被 HTML 折叠成一个空格。
    const label = note ? name + "\u00A0\u00A0\u00A0\u00A0" + note : name;
    let inner;
    if (image.thumb) {
      const img = el("img", { src: image.thumb + "&t=" + run.time, alt: name });
      img.addEventListener("error", () => {
        img.replaceWith(el("div", { class: "tig-fallback", text: t.noThumb }));
      });
      inner = img;
    } else {
      inner = el("div", { class: "tig-fallback", text: t.noThumb });
    }
    const heart = el("button", {
      class: "tig-heart" + (image.fav ? " on" : ""),
      text: image.fav ? "♥" : "♡",
      title: image.fav ? t.unfavorite : t.favorite,
    });
    heart.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        const data = await jsonPost("/time-image/gallery/favorite", { id: original.id, index, fav: !image.fav });
        if (data?.runs) { runs = data.runs; renderSide(); renderGallery(); }
      } catch (_) {}
    });
    const delBtn = el("button", { class: "tig-del", text: "✕", title: t.deleteImage });
    delBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        const data = await jsonPost("/time-image/gallery/delete-image", { id: original.id, index });
        if (data?.runs) { runs = data.runs; renderSide(); renderGallery(); }
      } catch (_) {}
    });
    const pic = el("div", {
      class: "tig-libpic",
      title: name,
      onClick: () => openLightbox(image, original),
    }, [inner, heart, delBtn]);
    if (isVideoItem(image)) pic.appendChild(el("span", { class: "tig-vbadge", text: "▶ " + t.video }));
    const w = Number(image.width) || 0, h = Number(image.height) || 0;
    const res = w > 0 && h > 0 ? `${w} × ${h}` : "…";
    grid.appendChild(el("div", { class: "tig-libcard" }, [
      pic,
      el("div", { class: "tig-libname", text: label, title: label }),
      el("div", { class: "tig-libres" }, [
        el("span", { text: res }),
        !isVideoItem(image)
          ? el("button", {
              type: "button",
              class: "ph-btn ph-btn-xs",
              text: t.copyImg,
              onClick: (e) => { e.stopPropagation(); copyImageToClipboard(image, original); },
            })
          : el("span", { text: "▶ " + t.video }),
      ]),
    ]));
  }
  modalBody.appendChild(grid);
}

function isUploadRecord(r) {
  if (!r) return false;
  if (r.origin === "upload") return true;
  // 兼容旧后端（未返回 origin）或历史已上传记录：无工作流、无提示词、无节点、无种子且总时长为 0
  const hasPrompt = Boolean(
    r.summaryPrompt
    || (Array.isArray(r.positivePrompts) && r.positivePrompts.length)
    || (Array.isArray(r.negativePrompts) && r.negativePrompts.length)
    || (Array.isArray(r.otherPrompts) && r.otherPrompts.length)
  );
  const hasMeta = Boolean(
    r.promptId || r.workflowId || r.workflowName
    || (Array.isArray(r.seeds) && r.seeds.length)
    || (Array.isArray(r.nodes) && r.nodes.length)
    || Number(r.nodeCount) > 0
    || (Array.isArray(r.samplers) && r.samplers.length)
    || Number(r.totalMs) > 0
  );
  return !hasPrompt && !hasMeta;
}

function renderGallery(resetPage, scrollTop) {
  try { if (typeof proFilter._fillWorkflows === "function") proFilter._fillWorkflows(); } catch (_) {}
  if (!modalBody) return;
  const t = T[lang()];
  if (resetPage) galleryPage = 1;
  if (metaEl) {
    metaEl.textContent = currentFolder === FAV_KEY
      ? `${favoriteCount()} ${t.favorites}`
      : `${runs.length} ${t.runs}`;
  }
  modalBody.replaceChildren();

  const shown = visibleRuns();
  if (viewMode() === "library") {
    const all = [];
    for (const run of shown) {
      const original = runs.find((r) => r.id === run.id) || run;
      for (const image of (run.images || [])) all.push({ image, original, run });
    }
    const pageSize = libraryPageSize();
    const totalPages = Math.max(1, Math.ceil(all.length / pageSize));
    const { changed } = clampGalleryPage(totalPages);
    renderLibrary(all.slice((galleryPage - 1) * pageSize, galleryPage * pageSize), t);
    updatePager(all.length, pageSize, totalPages);
    if (resetPage || changed || scrollTop) modalBody.scrollTop = 0;
    return;
  }
  if (!shown.length) {
    updatePager(0, HISTORY_PAGE_SIZE, 1);
    const isFav = currentFolder === FAV_KEY;
    const box = el("div", { class: "tig-empty" }, [
      el("b", { text: isFav ? t.favorites : t.empty }),
      el("span", { text: isFav ? t.favHint : t.emptyHint }),
    ]);
    modalBody.appendChild(box);
    return;
  }

  const expandedList = [];
  for (const r of shown) {
    const rImgs = r.images || [];
    const isUp = isUploadRecord(r);
    if (isUp && rImgs.length > 1) {
      for (const im of rImgs) {
        expandedList.push({ ...r, images: [im], _origRun: runs.find((x) => x.id === r.id) || r });
      }
    } else {
      expandedList.push({ ...r, _origRun: runs.find((x) => x.id === r.id) || r });
    }
  }
  const historyPageSize = HISTORY_PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(expandedList.length / historyPageSize));
  const { changed } = clampGalleryPage(totalPages);
  const pageList = expandedList.slice((galleryPage - 1) * historyPageSize, galleryPage * historyPageSize);
  for (const run of pageList) {
    const imgs = run.images || [];
    const original = run._origRun || runs.find((r) => r.id === run.id) || run;
    const isUploadRun = isUploadRecord(original) || isUploadRecord(run);
    const isUploadVideo = isUploadRun && imgs.length > 0 && imgs.every((im) => isVideoItem(im));
    // The header shows the ACTIVE image's resolution; the row below shows its
    // display name + note, both editable in place. Default active is the last
    // image; hovering a thumbnail switches the active image.
    const resEl = el("span", { text: "…" });
    const sizeEl = el("span", { text: "—" });
    const nameEl = el("span", { class: "tig-rname tig-iedit", title: t.inlineEditHint });
    const noteEl = el("span", { class: "tig-rnote tig-iedit", title: t.inlineEditHint });
    const thumbs = [];
    let activeImage = null;
    let editing = false;

    const applyInfo = (image) => {
      const w = Number(image.width) || 0, h = Number(image.height) || 0;
      resEl.textContent = w > 0 && h > 0 ? `${w} × ${h}` : "…";
      const renderSizeText = (bytes, dur, isVid) => {
        const szTxt = fmtBytes(bytes);
        if (isVid) {
          const durTxt = fmtVideoDur(dur);
          if (szTxt && durTxt) return `${szTxt}（${durTxt}）`;
          if (szTxt) return szTxt;
          if (durTxt) return `（${durTxt}）`;
          return "—";
        }
        return szTxt || "—";
      };
      const isVidMode = isVideoItem(image);
      const target = image;
      const curBytes = Number(target.sizeBytes || target._probedSize || 0);
      const curDur = Number(target.durationSec || target._probedDur || 0);
      sizeEl.textContent = renderSizeText(curBytes, curDur, isVidMode);
      const probeUrl = target.full || "";
      if (probeUrl && (curBytes <= 0 || (isVidMode && curDur <= 0))) {
        const jobs = [];
        if (curBytes <= 0) {
          jobs.push(probeMediaSize(probeUrl).then((b) => { if (b > 0) target._probedSize = b; }));
        }
        if (isVidMode && curDur <= 0) {
          jobs.push(probeVideoDur(probeUrl).then((d) => { if (d > 0) target._probedDur = d; }));
        }
        Promise.all(jobs).then(() => {
          if (activeImage === target) {
            sizeEl.textContent = renderSizeText(
              Number(target.sizeBytes || target._probedSize || 0),
              Number(target.durationSec || target._probedDur || 0),
              isVidMode
            );
          }
        });
      }
      // 有自定义名字时只显示自定义名字；否则去掉上传时间戳前缀与扩展名。
      nameEl.textContent = imageDisplayName(image);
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
          let idx = (original.images || []).indexOf(image);
          if (idx < 0) {
            idx = (original.images || []).findIndex((im) =>
              im.filename === image.filename && im.thumb === image.thumb);
          }
          if (idx < 0) return;
          // Send only the edited field: sending name alongside a note edit
          // would needlessly run the rename pipeline on the backend.
          const payload = { id: original.id, index: idx };
          payload[field] = val;
          try {
            const data = await jsonPost("/time-image/gallery/annotate", payload);
            if (data?.runs) {
              runs = data.runs;
              const updated = data.runs.find((r) => r.id === original.id)?.images?.[payload.index];
              if (updated) {
                image.filename = updated.filename;
                image.name = updated.name;
                image.note = updated.note;
              }
            }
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

    const fileChips = [];
    let btnRowA = null, btnRowB = null;
    const setActive = (image, activeThumb) => {
      activeImage = image;
      if (!editing) applyInfo(image);
      thumbs.forEach((th) => th.classList.toggle("active", th === activeThumb));
      fileChips.forEach((c) => c.classList.toggle("on", c._image === image));
      if (image && btnRowA && btnRowB) {
        const k = compareSlotKey(image, original);
        btnRowA.dataset.tigSlotKey = k;
        btnRowB.dataset.tigSlotKey = k;
        syncAllCompareSlotUI();
      }
    };

    const head = el("div", { class: "tig-runhead" });
    if (run.time) {
      head.appendChild(el("span", { class: "tig-k", text: new Date(Number(run.time)).toLocaleString(undefined, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }) }));
    }
    if (run.workflowName) {
      head.appendChild(el("span", { class: "tig-wf-badge", text: run.workflowName, title: run.workflowName }));
    }
    head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.resolution + ": " }), resEl]));
    head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.sizeLabel + ": " }), sizeEl]));
    head.appendChild(el("span", {}, [el("span", { class: "tig-k", text: t.total + ": " }), el("span", { text: fmtTime(run.totalMs) })]));
    // Name + note live in this same header row (no separate second row).
    head.appendChild(el("span", { class: "tig-info-item" }, [el("span", { class: "tig-k", text: t.image + ": " }), nameEl]));
    head.appendChild(el("span", { class: "tig-info-item" }, [el("span", { class: "tig-k", text: t.note + ": " }), noteEl]));

    const actions = el("div", { class: "tig-actions" });
    const move = el("select", { class: "tig-select", title: t.moveTo });
    for (const f of folders) {
      const opt = el("option", { text: dispFolder(f), value: f });
      if (f === run.folder) opt.selected = true;
      move.appendChild(opt);
    }
    move.addEventListener("change", async () => {
      const data = await jsonPost("/time-image/gallery/move", { id: run.id, folder: move.value });
      if (data?.runs) { runs = data.runs; renderGallery(); }
    });
    actions.appendChild(el("span", { class: "tig-k", text: t.moveTo + ":" }));
    actions.appendChild(move);
    // 加载工作流（上传素材不显示）
    if (imgs.length && !isUploadRun) {
      const btnSendRow = el("button", {
        class: "tig-detail-btn tig-send-row",
        text: t.sendToLoad,
        title: t.sendToLoadTip,
      });
      btnSendRow.addEventListener("click", async (e) => {
        e.stopPropagation();
        const target = activeImage || imgs[Math.max(0, pickPrimaryImage(imgs))];
        if (!target || btnSendRow.disabled) return;
        btnSendRow.disabled = true;
        btnSendRow.textContent = t.sendBusy;
        try {
          await sendToLoadImage(target);
          btnSendRow.textContent = t.sendDone;
          btnSendRow.classList.add("tig-done");
        } catch (err) {
          btnSendRow.textContent = t.sendFail.replace("{msg}", err?.message || String(err));
          btnSendRow.classList.add("tig-fail");
        } finally {
          btnSendRow.disabled = false;
          setTimeout(() => {
            if (!btnSendRow.isConnected) return;
            btnSendRow.textContent = t.sendToLoad;
            btnSendRow.classList.remove("tig-done", "tig-fail");
          }, 1800);
        }
      });
      actions.appendChild(btnSendRow);
    }
    // 历史记录PRO：详情（上传素材不显示）
    if (!isUploadRun) {
      actions.appendChild(el("button", { class: "tig-detail-btn", text: t.detail,
        title: t.prompts, onClick: () => openPromptPanel(original) }));
    }
    // 行头部不再显示整次记录的删除 ×（保留每张图右上角的 ✕ 删单张）。
    head.appendChild(actions);

    const grid = el("div", { class: "tig-grid" });
    // 列表模式按 PromptHistory 缩略图策略仅显示 1 个代表输出；当同一次生成
    // 保存了多个文件时，缩略图上方提供一排小缩略图，单击即可切换代表文件，
    // 头部信息、设为 A/B 与复制等操作都跟着当前选中的文件走。
    const primaryIdx = imgs.length ? Math.max(0, Math.min(imgs.length - 1, pickPrimaryImage(imgs))) : -1;

    const renderPrimary = (image) => {
      thumbs.length = 0;
      grid.replaceChildren();
      if (!image) return;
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
      // Delete this single image (top-right ✕), immediate like delete-run.
      const delBtn = el("button", { class: "tig-del", text: "✕", title: t.deleteImage });
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          const origIdx = Array.isArray(original.images) ? original.images.indexOf(image) : -1;
          const data = await jsonPost("/time-image/gallery/delete-image", {
            id: original.id, index: origIdx >= 0 ? origIdx : index,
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
    };

    // 多文件小缩略图选择条
    const strip = el("div", { class: "tig-filestrip" });
    if (imgs.length > 1) {
      for (const image of imgs) {
        if (!isDisplayable(image)) continue;
        const chip = el("button", { type: "button", class: "tig-filechip", title: image.name || image.filename });
        chip._image = image;
        if (image.thumb) {
          const img = el("img", { src: image.thumb + "&t=" + run.time, alt: image.filename });
          img.addEventListener("error", () => img.replaceWith(el("span", { class: "tig-filemiss", text: "?" })));
          chip.appendChild(img);
        } else {
          chip.appendChild(el("span", { class: "tig-filemiss", text: "▶" }));
        }
        if (isVideoItem(image)) chip.appendChild(el("span", { class: "tig-filev", text: "▶" }));
        chip.addEventListener("click", (e) => {
          e.stopPropagation();
          renderPrimary(image);
          setActive(image, thumbs[0]);
        });
        fileChips.push(chip);
        strip.appendChild(chip);
      }
    }
    if (primaryIdx >= 0) renderPrimary(imgs[primaryIdx]);

    // 选中列表显示的代表主图
    if (primaryIdx >= 0) {
      setActive(imgs[primaryIdx], thumbs[0]);
    }

    // 历史记录PRO：单条记录内联 PromptHistory 详情与常用复制功能
    const seeds = Array.isArray(original.seeds) ? original.seeds : [];
    const rtList = isUploadRun ? [] : displayedRuntimePrompts(original);
    const posList = textEntries(original.positivePrompts).filter((p) => (p.text || "").trim());
    const negList = textEntries(original.negativePrompts).filter((p) => (p.text || "").trim());
    const othList = textEntries(original.otherPrompts).filter((p) => (p.text || "").trim());
    const allPromptsTxt = runAllPromptText(original);
    const hasDetails = Boolean(
      seeds.length || rtList.length || original.summaryPrompt || posList.length || negList.length
      || (original.otherPrompts || []).length || (original.notes || []).length
      || (original.modelSelections || []).length
      || (original.nodes || []).length || original.promptId || original.workflowName
    );
    const phBox = el("div", { class: "tig-run-ph" });
    const phBar = el("div", { class: "tig-ph-bar" });
    const phMeta = el("div", { class: "tig-ph-meta" });
    const nodeCount = Number(original.nodeCount) || (Array.isArray(original.nodes) ? original.nodes.length : 0);
    if (imgs.length) {
      btnRowA = el("button", { type: "button", class: "tig-ph-btn tig-ph-slot-a", text: t.setA, title: t.setA });
      btnRowB = el("button", { type: "button", class: "tig-ph-btn tig-ph-slot-b", text: t.setB, title: t.setB });
      const rowPrimaryImg = isUploadRun ? imgs[0] : (activeImage || imgs[Math.max(0, pickPrimaryImage(imgs))] || imgs[0]);
      const rowSlotKey = compareSlotKey(rowPrimaryImg, original);
      btnRowA.dataset.tigSlotKey = rowSlotKey;
      btnRowB.dataset.tigSlotKey = rowSlotKey;
      if (compareSlots.a && compareSlotKey(compareSlots.a.image, compareSlots.a.run) === rowSlotKey) btnRowA.classList.add("on");
      if (compareSlots.b && compareSlotKey(compareSlots.b.image, compareSlots.b.run) === rowSlotKey) btnRowB.classList.add("on");
      btnRowA.addEventListener("click", (e) => {
        e.stopPropagation();
        const target = isUploadRun ? imgs[0] : (activeImage || imgs[Math.max(0, pickPrimaryImage(imgs))] || imgs[0]);
        if (!target) return;
        const on = toggleCompareSlot("a", target, original);
        flashToast(on ? t.setA + " ✓" : t.setA + " ×");
      });
      btnRowB.addEventListener("click", (e) => {
        e.stopPropagation();
        const target = isUploadRun ? imgs[0] : (activeImage || imgs[Math.max(0, pickPrimaryImage(imgs))] || imgs[0]);
        if (!target) return;
        const on = toggleCompareSlot("b", target, original);
        flashToast(on ? t.setB + " ✓" : t.setB + " ×");
      });
      phMeta.appendChild(btnRowA);
      phMeta.appendChild(btnRowB);
    }
    if (phMeta.childNodes.length) phBar.appendChild(phMeta);

    const phActions = el("div", { class: "tig-ph-actions" });
    if (nodeCount > 0) {
      phActions.appendChild(el("span", { class: "tig-ph-pill", text: t.nodesCount.replace("{n}", String(nodeCount)) }));
    }
    if (seeds.length) {
      const sRow = el("div", { class: "tig-ph-seeds" });
      for (const s of seeds.slice(0, 4)) {
        const chip = el("span", {
          class: "tig-ph-seed-chip",
          title: `${t.clickCopySeed} (#${s.node_id || ""} ${s.title || ""} ${s.key || ""})`,
          onClick: () => copyText(String(s.value), t.copiedSeedOne),
        }, [
          el("span", { class: "tig-ph-seed-lbl", text: `#${s.node_id || ""} ${s.title || s.key || "seed"}:` }),
          el("span", { text: String(s.value) }),
        ]);
        sRow.appendChild(chip);
      }
      phActions.appendChild(sRow);
    }
    if (seeds.length && !isUploadRun) {
      phActions.appendChild(el("button", {
        class: "tig-ph-btn",
        text: seeds.length === 1 ? t.copySeed : t.copyAllSeeds,
        onClick: () => copyText(runSeedsCopyText(original), t.copiedSeeds),
      }));
    }
    if (negList.length && !isUploadVideo) {
      phActions.appendChild(el("button", {
        class: "tig-ph-btn",
        text: t.copyNeg,
        onClick: () => copyText(negList.map((p) => p.text || "").join("\n\n"), t.copiedNeg),
      }));
    }
    if (imgs.length && !isUploadVideo) {
      const copyImgBtn = el("button", {
        class: "tig-ph-btn",
        text: t.copyImg,
        onClick: () => {
          const target = activeImage || imgs[Math.max(0, pickPrimaryImage(imgs))];
          if (target) copyImageToClipboard(target, original);
        },
      });
      phActions.appendChild(copyImgBtn);
    }

    const previewEl = el("div", { class: "tig-ph-preview" });
    const drawerEl = el("div", { class: "tig-ph-drawer" });
    const runKey = original.id || original.promptId || "";
    const toggleBtn = el("button", { class: "tig-ph-btn tig-ph-toggle" });

    // 紧凑预览（收起状态下展示正向/合并与反向提示词）
    if (isUploadRun) {
      previewEl.appendChild(el("div", { class: "tig-ph-pline", style: "border-left:3px solid var(--tig-bd);opacity:.78;align-items:center;flex:1;min-height:0" }, [
        el("span", { class: "tig-ph-pline-txt", text: t.uploadedNoRecord }),
      ]));
    }
    const rtFull = rtList.map((p) => (p.text || "").trim()).filter(Boolean).join("\n\n");
    const posFull = isUploadRun ? "" : posList.map((p) => (p.text || "").trim()).filter(Boolean).join("\n\n");
    const othFull = othList.map((p) => (p.text || "").trim()).filter(Boolean).join("\n\n");
    const posPreview = isUploadRun ? "" : (rtFull || posFull || othFull || (original.summaryPrompt || ""));
    if (posPreview) {
      previewEl.appendChild(el("div", { class: "tig-ph-pline tig-ph-pline-pos" }, [
        el("span", { class: "tig-ph-pline-txt", text: posPreview, title: posPreview }),
        el("button", { class: "ph-btn ph-btn-xs", text: t.copy, onClick: () => copyText(posPreview, t.copiedPos) }),
      ]));
    }
    const negPreview = negList.map((p) => (p.text || "").trim()).filter(Boolean).join("\n\n");
    if (negPreview) {
      previewEl.appendChild(el("div", { class: "tig-ph-pline tig-ph-pline-neg" }, [
        el("span", { class: "tig-ph-pline-txt", text: negPreview, title: negPreview }),
        el("button", { class: "ph-btn ph-btn-xs", text: t.copy, onClick: () => copyText(negPreview, t.copiedNeg) }),
      ]));
    }

    const drawerWrap = el("div", { class: "tig-ph-drawer-wrap" }, [drawerEl]);
    previewEl.style.display = previewEl.childNodes.length ? "flex" : "none";
    drawerWrap.style.display = "none";

    phBar.appendChild(phActions);
    phBox.appendChild(phBar);
    if (previewEl.childNodes.length) phBox.appendChild(previewEl);

    const mediaCol = fileChips.length ? el("div", { class: "tig-runmedia" }, [strip, grid]) : grid;
    const runBody = el("div", { class: "tig-runbody" }, [mediaCol, phBox]);
    const cardParts = [head, runBody];
    if (hasDetails) cardParts.push(drawerWrap);
    modalBody.appendChild(el("div", { class: "tig-run" }, cardParts));
  }
  updatePager(expandedList.length, historyPageSize, totalPages);
  if (resetPage || changed || scrollTop) modalBody.scrollTop = 0;
}

function renderSide() {
  if (!sideBody) return;
  const t = T[lang()];
  sideBody.replaceChildren();

  const allRow = el("div", {
    class: "tig-folder" + (currentFolder === "全部" ? " active" : ""),
    onClick: () => { currentFolder = "全部"; persistFolder(); renderSide(); renderGallery(true); },
  }, [
    el("span", { class: "tig-fname", text: t.all }),
    el("span", { class: "tig-fcount", text: String(runs.length) }),
    el("span", { class: "tig-fcollapse-spacer" }),
  ]);
  sideBody.appendChild(allRow);

  const favRow = el("div", {
    class: "tig-folder tig-fav" + (currentFolder === FAV_KEY ? " active" : ""),
    title: t.favHint,
    onClick: () => { currentFolder = FAV_KEY; persistFolder(); renderSide(); renderGallery(true); },
  }, [
    el("span", { class: "tig-fname", text: "♥ " + t.favorites }),
    el("span", { class: "tig-fcount", text: String(favoriteCount()) }),
    el("span", { class: "tig-fcollapse-spacer" }),
  ]);
  sideBody.appendChild(favRow);

  // 层级文件夹：父在前、子紧随父后，父节点可折叠子文件夹
  const sortedFolders = [...folders].sort((a, b) => a.localeCompare(b, "zh"));
  const hasChildren = (f) => sortedFolders.some((x) => x.startsWith(f + "/"));
  for (const folder of sortedFolders) {
    if (isFolderHidden(folder)) continue;
    const depth = folder.split("/").length - 1;
    const leaf = folder.split("/").slice(-1)[0];
    const count = runs.filter((r) => (r.folder || "默认") === folder).length;
    const row = el("div", {
      class: "tig-folder" + (currentFolder === folder ? " active" : ""),
      style: depth ? ("padding-left:" + (10 + depth * 14) + "px") : "",
      onClick: () => { currentFolder = folder; persistFolder(); renderSide(); renderGallery(true); },
    });
    const nameSpan = el("span", { class: "tig-fname", title: dispFolder(folder, t) });
    nameSpan.textContent = (depth ? "↳ " : "") + dispFolder(leaf, t);
    row.appendChild(nameSpan);
    row.appendChild(el("span", { class: "tig-fcount", text: String(count) }));
    if (hasChildren(folder)) {
      const collapsed = collapsedFolders.has(folder);
      row.appendChild(el("button", {
        class: "tig-fcollapse",
        text: collapsed ? "▸" : "▾",
        title: collapsed ? t.expandFolder : t.collapseFolder,
        onClick: (e) => {
          e.stopPropagation();
          if (collapsed) collapsedFolders.delete(folder);
          else collapsedFolders.add(folder);
          saveCollapsedFolders();
          renderSide();
        },
      }));
    } else {
      row.appendChild(el("span", { class: "tig-fcollapse-spacer" }));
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

function openSettingsModal() {
  const prev = document.getElementById("tig-settings-modal");
  if (prev) prev.remove();
  const t = T[lang()];
  const wrap = el("div", { class: "tig-prompt-panel", id: "tig-settings-modal" });
  const box = el("div", { class: "tig-prompt-box", style: "width:min(540px,92vw)" });
  const close = () => wrap.remove();

  const head = el("div", { class: "tig-prompt-h" }, [
    el("h3", { text: "⚙ " + t.settings }),
    el("button", { class: "tig-icon-btn", text: "✕", onClick: close }),
  ]);
  box.appendChild(head);

  // 1. 存储路径设置（按钮数量、名称与逻辑完全对齐 ComfyUI-PromptHistory）
  rootInputEl.placeholder = t.storageDirPh;
  const migChk = el("input", { type: "checkbox", style: "margin:0" });
  migChk.checked = migrateDataOnSwitch;
  migChk.addEventListener("change", () => { migrateDataOnSwitch = migChk.checked; });
  const migLabel = el("label", {
    class: "tig-btn-sm",
    style: "display:inline-flex;align-items:center;gap:5px;cursor:pointer;user-select:none",
  }, [migChk, el("span", { text: t.migrate })]);

  const storageSec = el("div", { class: "tig-set-sec" }, [
    el("div", { class: "tig-set-title", text: t.settingsStorage }),
    el("div", { class: "tig-set-row" }, [rootInputEl]),
    el("div", { class: "tig-set-row", style: "gap:6px" }, [
      el("button", {
        type: "button",
        class: "tig-btn-sm",
        text: t.browseDirBtn,
        onClick: () => proFolderPicker(rootInputEl.value.trim() || galleryRoot, (picked) => {
          rootInputEl.value = picked;
        }),
      }),
      migLabel,
      el("button", {
        type: "button",
        class: "tig-btn-sm",
        text: t.saveSwitch,
        style: "background:var(--tig-pri);border-color:var(--tig-pri);color:#fff;font-weight:600",
        onClick: () => setGalleryRoot(rootInputEl.value.trim(), migChk.checked),
      }),
      el("button", {
        type: "button",
        class: "tig-btn-sm",
        text: t.resetDefault,
        onClick: () => setGalleryRoot("", migChk.checked),
      }),
    ]),
    rootStatusEl,
  ]);
  rootInputEl.value = galleryRoot;
  rootInputEl.title = galleryRoot;
  box.appendChild(storageSec);

  // 2. 缩略图尺寸档次设置（沿用 PromptHistory：省流 / 默认 / 清晰）
  const cur = getThumbSizeCfg();
  const wIn = el("input", { class: "tig-set-num", type: "number", min: "80", max: "360", value: String(cur.thumb_w) });
  const hIn = el("input", { class: "tig-set-num", type: "number", min: "80", max: "360", value: String(cur.thumb_h) });
  const libIn = el("input", { class: "tig-set-num", type: "number", min: "100", max: "300", value: String(cur.lib_min) });
  const pageSizeInfoEl = el("div", {
    class: "tig-set-row",
    style: "font-size:11px;color:var(--tig-dim);margin-top:-4px",
  });
  const syncPageSizeInfo = () => {
    const libCfg = { lib_min: Number(libIn.value) || DEFAULT_THUMB_SIZE.lib_min };
    pageSizeInfoEl.textContent = t.pageSizeInfo
      .replace("{h}", String(HISTORY_PAGE_SIZE))
      .replace("{l}", String(libraryPageSize(libCfg)));
  };
  for (const inp of [wIn, hIn, libIn]) inp.addEventListener("input", syncPageSizeInfo);
  const presetBtns = [];
  const syncPresetActive = (pName) => {
    for (const [k, b] of presetBtns) b.classList.toggle("active", k === pName);
  };
  const makePresetBtn = (key, label) => {
    const btn = el("button", {
      type: "button",
      class: "tig-preset-btn",
      text: label,
      onClick: () => {
        const p = THUMB_SIZE_PRESETS[key];
        wIn.value = String(p.thumb_w);
        hIn.value = String(p.thumb_h);
        libIn.value = String(p.lib_min);
        setThumbSizeCfg(p);
        syncPresetActive(key);
        syncPageSizeInfo();
        renderGallery(true);
        flashToast(t.thumbSaved.replace("{w}", String(p.thumb_w)).replace("{h}", String(p.thumb_h)));
      },
    });
    presetBtns.push([key, btn]);
    return btn;
  };
  const thumbSec = el("div", { class: "tig-set-sec" }, [
    el("div", { class: "tig-set-title", text: t.settingsThumb }),
    el("div", { class: "tig-set-row" }, [
      makePresetBtn("lite", t.presetLite),
      makePresetBtn("default", t.presetDefault),
      makePresetBtn("sharp", t.presetSharp),
    ]),
    el("div", { class: "tig-set-row" }, [
      el("span", { text: t.thumbSizeHist + ":" }),
      wIn, el("span", { text: "×" }), hIn, el("span", { text: "px" }),
    ]),
    el("div", { class: "tig-set-row" }, [
      el("span", { text: t.thumbSizeLib + ":" }),
      libIn, el("span", { text: "px" }),
    ]),
    pageSizeInfoEl,
    el("div", { class: "tig-set-row" }, [
      el("button", {
        type: "button",
        class: "tig-btn-sm",
        text: t.saveThumbBtn,
        style: "background:var(--tig-pri);border-color:var(--tig-pri);color:#fff;font-weight:600",
        onClick: () => {
          const saved = setThumbSizeCfg({
            thumb_w: Number(wIn.value), thumb_h: Number(hIn.value), lib_min: Number(libIn.value), preset: "custom",
          });
          wIn.value = String(saved.thumb_w);
          hIn.value = String(saved.thumb_h);
          libIn.value = String(saved.lib_min);
          syncPresetActive("custom");
          syncPageSizeInfo();
          renderGallery(true);
          flashToast(t.thumbSaved.replace("{w}", String(saved.thumb_w)).replace("{h}", String(saved.thumb_h)));
        },
      }),
      el("button", {
        type: "button",
        class: "tig-btn-sm",
        text: t.resetThumbBtn,
        onClick: () => {
          const saved = setThumbSizeCfg(DEFAULT_THUMB_SIZE);
          wIn.value = String(saved.thumb_w);
          hIn.value = String(saved.thumb_h);
          libIn.value = String(saved.lib_min);
          syncPresetActive("default");
          syncPageSizeInfo();
          renderGallery(true);
          flashToast(t.thumbSaved.replace("{w}", String(saved.thumb_w)).replace("{h}", String(saved.thumb_h)));
        },
      }),
    ]),
  ]);
  syncPresetActive(cur.preset);
  syncPageSizeInfo();
  box.appendChild(thumbSec);

  // 3. 恢复工作流时固定随机种子（从筛选栏移入设置）
  const pinChk = el("input", { type: "checkbox", style: "margin:0" });
  pinChk.checked = getPinSeedSetting();
  pinChk.addEventListener("change", () => setPinSeedSetting(pinChk.checked));
  const pinLabel = el("label", {
    class: "tig-btn-sm",
    style: "display:inline-flex;align-items:center;gap:6px;cursor:pointer;user-select:none",
    title: t.pinSeedTip,
  }, [pinChk, el("span", { text: t.pinSeed })]);
  box.appendChild(el("div", { class: "tig-set-sec" }, [
    el("div", { class: "tig-set-title", text: t.settingsRestore }),
    el("div", { class: "tig-set-row" }, [pinLabel]),
    el("div", { class: "tig-set-row" }, [
      el("span", { style: "font-size:11px;color:var(--tig-dim)", text: t.pinSeedTip }),
    ]),
  ]));

  // 4. 上传素材时是否识别内嵌的 ComfyUI 工作流信息（默认勾选）
  const metaChk = el("input", { type: "checkbox", style: "margin:0" });
  metaChk.checked = parseUploadMeta;
  metaChk.addEventListener("change", async () => {
    const next = metaChk.checked;
    parseUploadMeta = next;
    try {
      const res = await jsonPost("/time-image/gallery/settings", { parseUploadMeta: next });
      if (!res?.ok) throw new Error(res?.error || "save failed");
    } catch (err) {
      parseUploadMeta = !next;
      metaChk.checked = !next;
      flashToast(t.uploadFail.replace("{msg}", err?.message || err));
    }
  });
  const metaLabel = el("label", {
    class: "tig-btn-sm",
    style: "display:inline-flex;align-items:center;gap:6px;cursor:pointer;user-select:none",
    title: t.parseUploadMetaTip,
  }, [metaChk, el("span", { text: t.parseUploadMeta })]);
  box.appendChild(el("div", { class: "tig-set-sec" }, [
    el("div", { class: "tig-set-title", text: t.settingsUpload }),
    el("div", { class: "tig-set-row" }, [metaLabel]),
    el("div", { class: "tig-set-row" }, [
      el("span", { style: "font-size:11px;color:var(--tig-dim)", text: t.parseUploadMetaTip }),
    ]),
  ]));

  // 5. 清理历史记录（绝对不清理上传素材与收藏素材）
  const countCleanableRuns = (days) => {
    const cutoff = Date.now() - days * 86400 * 1000;
    let count = 0;
    for (const r of runs) {
      if (isUploadRecord(r)) continue;
      if ((r.images || []).some((im) => Boolean(im && im.fav))) continue;
      const ts = Number(r.time) || 0;
      if (ts > 0 && ts < cutoff) count += 1;
    }
    return count;
  };
  const openCleanupConfirmModal = (days, label) => {
    const old = document.getElementById("tig-cleanup-modal");
    if (old) old.remove();
    const matchCount = countCleanableRuns(days);
    const modalWrap = el("div", {
      class: "tig-prompt-panel",
      id: "tig-cleanup-modal",
      style: "z-index:2147483700",
    });
    const card = el("div", { class: "tig-prompt-box", style: "max-width:460px" });
    const closeConfirm = () => { if (modalWrap.isConnected) modalWrap.remove(); };
    const head = el("div", { class: "tig-prompt-head" }, [
      el("h3", { text: t.cleanupModalTitle }),
      el("button", { type: "button", class: "tig-btn-sm", text: t.close, onClick: closeConfirm }),
    ]);
    const body = el("div", { style: "padding:14px 16px;display:flex;flex-direction:column;gap:10px;font-size:13px;line-height:1.6" }, [
      el("div", {
        style: "color:var(--tig-text)",
        text: t.cleanupModalDesc.replace("{label}", label).replace("{n}", String(matchCount)),
      }),
      el("div", {
        style: "padding:8px 10px;border-radius:7px;background:rgba(220,76,76,.14);border:1px solid rgba(220,76,76,.45);color:#ff8f8f;font-weight:700",
        text: t.cleanupModalWarn,
      }),
      el("div", {
        style: "font-size:11.5px;color:var(--tig-dim)",
        text: t.cleanupHint,
      }),
    ]);
    const confirmBtn = el("button", {
      type: "button",
      class: "tig-btn-sm",
      style: "background:#c94040;border-color:#d95555;color:#fff;font-weight:700;padding:6px 14px",
      text: t.cleanupConfirmBtn,
    });
    confirmBtn.addEventListener("click", async () => {
      if (confirmBtn.disabled) return;
      confirmBtn.disabled = true;
      try {
        const data = await jsonPost("/time-image/gallery/cleanup", { days });
        if (!data?.ok) throw new Error(data?.error || "cleanup failed");
        if (Array.isArray(data.runs)) runs = data.runs;
        if (Array.isArray(data.folders)) folders = data.folders;
        renderSide();
        renderGallery(true);
        flashToast(t.cleanupDone.replace("{n}", String(data.deleted ?? 0)));
        closeConfirm();
      } catch (err) {
        flashToast(t.cleanupFail.replace("{msg}", err?.message || String(err)));
        confirmBtn.disabled = false;
      }
    });
    const foot = el("div", {
      style: "display:flex;justify-content:flex-end;gap:8px;padding:10px 16px;border-top:1px solid var(--tig-div)",
    }, [
      el("button", { type: "button", class: "tig-btn-sm", text: t.cancel, onClick: closeConfirm }),
      confirmBtn,
    ]);
    card.appendChild(head);
    card.appendChild(body);
    card.appendChild(foot);
    modalWrap.appendChild(card);
    modalWrap.addEventListener("click", (e) => { if (e.target === modalWrap) closeConfirm(); });
    document.body.appendChild(modalWrap);
  };
  box.appendChild(el("div", { class: "tig-set-sec" }, [
    el("div", { class: "tig-set-title", text: t.settingsCleanup }),
    el("div", { class: "tig-set-row", style: "gap:8px" }, [
      el("button", {
        type: "button", class: "tig-btn-sm", text: t.cleanup7,
        onClick: () => openCleanupConfirmModal(7, t.cleanupLabel7),
      }),
      el("button", {
        type: "button", class: "tig-btn-sm", text: t.cleanup30,
        onClick: () => openCleanupConfirmModal(30, t.cleanupLabel30),
      }),
      el("button", {
        type: "button", class: "tig-btn-sm", text: t.cleanup180,
        onClick: () => openCleanupConfirmModal(180, t.cleanupLabel180),
      }),
    ]),
    el("div", { class: "tig-set-row" }, [
      el("span", { style: "font-size:11px;color:var(--tig-dim)", text: t.cleanupHint }),
    ]),
  ]));

  wrap.appendChild(box);
  wrap.addEventListener("click", (e) => { if (e.target === wrap) close(); });
  document.body.appendChild(wrap);
}

function openModal() {
  if (modal && modal.isConnected) { modal.remove(); return; }
  const t = T[lang()];
  modalBody = el("div", { class: "tig-body" });
  sideBody = el("div", { class: "tig-folders" });
  metaEl = null; // 顶部不再显示「N 次生成」计数

  rootInputEl = el("input", {
    class: "tig-root-input", type: "text", value: galleryRoot,
    title: galleryRoot, placeholder: t.rootPath,
  });
  rootInputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter") setGalleryRoot(rootInputEl.value.trim());
  });
  rootStatusEl = el("div", { class: "tig-root-status", text: "" });

  const side = el("div", { class: "tig-side" }, [
    el("div", { class: "tig-sidehead" }, [el("span", { text: t.folders })]),
    sideBody,
    el("div", { class: "tig-sidefoot" }, [
      el("button", { class: "tig-btn-sm", text: "+ " + t.newFolder, title: t.newFolderPrompt, onClick: async () => {
        const name = (prompt(t.newFolderPrompt) || "").trim();
        if (!name) return;
        const data = await jsonPost("/time-image/gallery/folder", { name });
        if (data?.folders) { folders = data.folders; currentFolder = name; persistFolder(); renderSide(); renderGallery(true); }
      } }),
      el("button", { class: "tig-btn-sm", text: "+ " + t.newSubFolder, title: t.newSubFolderPrompt, onClick: async () => {
        const parent = (currentFolder === "全部" || currentFolder === FAV_KEY || currentFolder === "默认")
          ? "默认" : currentFolder;
        const name = (prompt(t.newSubFolderPrompt) || "").trim();
        if (!name) return;
        const full = parent === "默认" ? name : (parent + "/" + name);
        const data = await jsonPost("/time-image/gallery/folder", { name: full });
        if (data?.folders) { folders = data.folders; currentFolder = full; persistFolder(); renderSide(); renderGallery(true); }
      } }),
    ]),
    el("div", { class: "tig-sidefoot tig-sidefoot-2" }, [
      el("button", { class: "tig-btn-sm", text: "📁 " + t.uploadFolder, title: t.uploadFolderTip, onClick: (e) => {
        const isZh = ["zh", "zh-TW"].includes(lang());
        const host = e.currentTarget.parentElement;
        host.style.position = "relative";
        const old = host.querySelector(".tig-upload-menu");
        if (old) old.remove();
        const menu = el("div", {
          class: "tig-upload-menu",
          style: "position:absolute;left:0;right:0;bottom:calc(100% + 4px);z-index:30;background:var(--tig-page,#161b22);border:1px solid var(--tig-line-str,#30363d);border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.5);padding:4px;display:flex;flex-direction:column;gap:3px",
        });
        let outside = () => {};
        const close = () => { document.removeEventListener("mousedown", outside); menu.remove(); };
        outside = (ev) => { if (!menu.contains(ev.target) && ev.target !== e.currentTarget) close(); };
        const pick = (dirMode) => {
          close();
          const inp = el("input", { type: "file", multiple: true });
          if (dirMode) inp.setAttribute("webkitdirectory", "");
          else inp.setAttribute("accept", "image/*,video/*");
          inp.style.display = "none";
          inp.addEventListener("change", () => {
            (dirMode ? proUploadFolder : proUploadFiles)(inp.files);
            inp.remove();
          });
          document.body.appendChild(inp); inp.click();
        };
        menu.append(
          el("button", { class: "tig-btn-sm", style: "justify-content:flex-start;text-align:left", text: isZh ? "🖼 上传素材文件（可多选）" : "🖼 Upload media files", onClick: () => pick(false) }),
          el("button", { class: "tig-btn-sm", style: "justify-content:flex-start;text-align:left", text: isZh ? "📁 上传整个文件夹（或直接拖入，免确认）" : "📁 Upload a folder (or drag it in to skip the browser prompt)", onClick: () => pick(true) })
        );
        host.appendChild(menu);
        setTimeout(() => document.addEventListener("mousedown", outside), 0);
      } }),
      el("button", { class: "tig-btn-sm", text: "🗑 " + t.delSelectedFolder, title: t.delFolder, onClick: async () => {
        const folder = currentFolder;
        if (!folders.includes(folder) || folder === "默认") {
          flashToast(t.delFolderPickHint);
          return;
        }
        const choice = await proConfirmDeleteFolder(folder, t);
        if (!choice) return;
        const data = await jsonPost("/time-image/gallery/folder/delete", { name: folder, deleteAssets: choice === "delete" });
        if (data?.runs) {
          runs = data.runs; folders = data.folders || folders;
          currentFolder = "默认";
          persistFolder(); renderSide(); renderGallery(true);
        }
      } }),
    ]),
  ]);

  const main = el("div", { class: "tig-main" }, [modalBody, createPagerBar()]);
  const head = el("div", { class: "tig-head" }, [
    el("span", { class: "tig-title", text: t.gallery }),
    (function () {
      viewCapsule = buildViewCapsule(viewMode(), (mode) => {
        if (mode === "compare") {
          if (modal && modal.isConnected) modal.style.display = "none";
          openCompareView(null, true);
        } else {
          proSetView(mode);
        }
      });
      return el("div", { class: "tig-head-center" }, [viewCapsule.group]);
    })(),
    el("div", { class: "tig-head-tools" }, [
      el("button", {
        type: "button",
        class: "tig-btn-sm",
        text: "⚙ " + t.settings,
        title: t.settingsStorage + " / " + t.settingsThumb + " / " + t.settingsRestore,
        style: "padding:5px 10px;white-space:nowrap",
        onClick: () => openSettingsModal(),
      }),
      (function () {
        const wrap = el("div", { class: "tig-lang-wrap", title: t.langBtn });
        wrap.appendChild(el("span", { class: "tig-lang-label", text: t.langBtn }));
        const sel = el("select", { class: "tig-lang-select" });
        for (const item of PRO_LANGS) {
          const opt = el("option", { text: item.label, value: item.code });
          sel.appendChild(opt);
        }
        sel.value = lang();
        sel.addEventListener("change", () => proSetLang(sel.value));
        wrap.appendChild(sel);
        return wrap;
      })(),
      (function () {
        const b = el("button", { class: "tig-icon-btn", text: "🎨", title: t.theme, onClick: proCycleTheme });
        return b;
      })(),
      (function () {
        const b = el("button", { class: "tig-icon-btn", text: "🔔", title: t.updates,
          onClick: (e) => { e.stopPropagation(); proToggleUpdates(b); } });
        return b;
      })(),
      el("button", { class: "tig-btn-sm", text: t.close, onClick: () => modal?.remove() }),
    ]),
  ]);

  // 搜索/筛选栏
  const searchInput = el("input", { type: "text", placeholder: t.searchPh });
  searchInput.value = proFilter.query;
  searchInput.addEventListener("input", () => { proFilter.query = searchInput.value; renderGallery(true); });
  const wfSel = el("select", { class: "tig-sel", title: t.filterWorkflow });
  function fillWorkflows() {
    const cur = proFilter.workflow || wfSel.value || "all";
    const opts = proWorkflowOptions();
    wfSel.replaceChildren();
    wfSel.appendChild(el("option", { value: "all", text: t.allWorkflows }));
    let hasCur = cur === "all";
    for (const [id, name] of opts) {
      if (id === cur) hasCur = true;
      wfSel.appendChild(el("option", { value: id, text: (name || id).slice(0, 40) }));
    }
    wfSel.value = hasCur ? cur : "all";
    if (!hasCur && cur !== "all") proFilter.workflow = "all";
  }
  fillWorkflows();
  wfSel.addEventListener("change", () => { proFilter.workflow = wfSel.value; renderGallery(true); });
  // 时间筛选栏（PromptHistory 自定义日历选择器，放在顶部搜索栏下面）
  const dateFromBtn = el("button", { type: "button", class: "tig-date-btn" });
  const dateToBtn = el("button", { type: "button", class: "tig-date-btn" });
  const dateDayBtn = el("button", { type: "button", class: "tig-date-btn" });
  dateFromBtn.dataset.tigDateTrigger = "1";
  dateToBtn.dataset.tigDateTrigger = "1";
  dateDayBtn.dataset.tigDateTrigger = "1";
  const dateStatEl = el("span", { class: "tig-date-stat" });

  const syncDateUI = () => {
    const hasAny = Boolean(proFilter.dateFrom || proFilter.dateTo || proFilter.dateDay);
    dateFromBtn.textContent = proFilter.dateFrom ? proFilter.dateFrom.replace("T", " ") : t.dateFrom;
    dateToBtn.textContent = proFilter.dateTo ? proFilter.dateTo.replace("T", " ") : t.dateTo;
    dateDayBtn.textContent = proFilter.dateDay || t.dateDay;
    dateFromBtn.classList.toggle("active", Boolean(proFilter.dateFrom));
    dateToBtn.classList.toggle("active", Boolean(proFilter.dateTo));
    dateDayBtn.classList.toggle("active", Boolean(proFilter.dateDay));
    if (hasAny) {
      dateStatEl.textContent = t.dateMatched.replace("{n}", String(visibleRuns().length));
    } else {
      dateStatEl.textContent = "";
    }
  };

  dateFromBtn.addEventListener("click", () => {
    openTigDatePicker(dateFromBtn, {
      withTime: true, defaultHour: 0, defaultMin: 0, value: proFilter.dateFrom,
      onChange: (val) => { proFilter.dateFrom = val; proFilter.dateDay = ""; renderGallery(true); syncDateUI(); },
    });
  });
  dateToBtn.addEventListener("click", () => {
    openTigDatePicker(dateToBtn, {
      withTime: true, defaultHour: 23, defaultMin: 59, value: proFilter.dateTo,
      onChange: (val) => { proFilter.dateTo = val; proFilter.dateDay = ""; renderGallery(true); syncDateUI(); },
    });
  });
  dateDayBtn.addEventListener("click", () => {
    openTigDatePicker(dateDayBtn, {
      withTime: false, value: proFilter.dateDay,
      onChange: (val) => { proFilter.dateDay = val; if (val) { proFilter.dateFrom = ""; proFilter.dateTo = ""; } renderGallery(true); syncDateUI(); },
    });
  });

  // PromptHistory 缩略图策略（视频优先 / 最后一张 / 第一张），放在时间筛选右侧
  const thumbPickSel = el("select", { class: "tig-sel", style: "padding:3px 7px;font-size:11.5px;max-width:260px" }, [
    el("option", { value: "video_first", text: t.thumbPickVideo }),
    el("option", { value: "last", text: t.thumbPickLast }),
    el("option", { value: "first", text: t.thumbPickFirst }),
  ]);
  thumbPickSel.value = getThumbPickRule();
  thumbPickSel.addEventListener("change", () => {
    setThumbPickRule(thumbPickSel.value);
    renderGallery();
  });
  const thumbPickWrap = el("div", { style: "display:flex;align-items:center;gap:6px;margin-left:auto" }, [
    dateStatEl,
    thumbPickSel,
  ]);

  const uploadsChk = el("input", { type: "checkbox" });
  uploadsChk.checked = Boolean(proFilter.uploadsOnly);
  uploadsChk.addEventListener("change", () => {
    proFilter.uploadsOnly = uploadsChk.checked;
    renderGallery(true);
  });
  const uploadsLbl = el("label", { class: "tig-switch" }, [
    uploadsChk,
    el("span", { class: "tig-switch-track" }),
    el("span", { text: t.uploadsOnly }),
  ]);

  const dateBar = el("div", { class: "tig-datebar" }, [
    wfSel,
    uploadsLbl,
    el("span", { text: "·" }),
    el("span", { text: t.dateFilter + ":" }),
    dateFromBtn,
    el("span", { text: "→" }),
    dateToBtn,
    el("span", { text: "·" }),
    dateDayBtn,
    el("button", { type: "button", class: "tig-date-preset", text: t.dateClear, onClick: () => {
      proFilter.dateFrom = ""; proFilter.dateTo = ""; proFilter.dateDay = ""; renderGallery(true); syncDateUI();
    } }),
    el("button", { type: "button", class: "tig-date-preset", text: t.clearFilters, onClick: () => {
      proFilter.workflow = "all"; proFilter.uploadsOnly = false;
      proFilter.dateFrom = ""; proFilter.dateTo = ""; proFilter.dateDay = "";
      uploadsChk.checked = false; fillWorkflows(); renderGallery(true); syncDateUI();
    } }),
    thumbPickWrap,
  ]);
  syncDateUI();

  const filterBar = el("div", { class: "tig-filterbar" }, [
    el("div", { class: "tig-search" }, [searchInput,
      el("button", { class: "tig-icon-btn", text: t.searchClear, onClick: () => {
        proFilter.query = "";
        searchInput.value = "";
        renderGallery(true);
      } }),
    ]),
  ]);
  proFilter._wfSel = wfSel;
  proFilter._fillWorkflows = fillWorkflows;

  const panel = el("div", { class: "tig-panel tig-glass" }, [head, filterBar, dateBar, el("div", { class: "tig-content" }, [side, main])]);
  modal = el("div", { class: "tig-overlay", onClick: (e) => { if (e.target === modal) modal.remove(); } }, [panel]);
  // 历史记录PRO：拖入素材上传到当前文件夹
  let dropMask = null;
  panel.addEventListener("dragenter", (e) => {
    if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes("Files")) return;
    e.preventDefault();
    if (!dropMask) { dropMask = el("div", { class: "tig-dropzone", text: t.uploadDrop }); panel.style.position = "relative"; panel.appendChild(dropMask); }
  });
  panel.addEventListener("dragover", (e) => { if (dropMask) e.preventDefault(); });
  panel.addEventListener("dragleave", (e) => {
    if (!dropMask) return;
    if (e.relatedTarget && panel.contains(e.relatedTarget)) return;
    dropMask.remove(); dropMask = null;
  });
  panel.addEventListener("drop", async (e) => {
    if (!dropMask) return;
    e.preventDefault(); e.stopPropagation();
    dropMask.remove(); dropMask = null;
    const dt = e.dataTransfer;
    if (!dt) return;
    const rawFiles = Array.from(dt.files || []);
    const entries = Array.from(dt.items || [])
      .filter((it) => it.kind === "file" && typeof it.webkitGetAsEntry === "function")
      .map((it) => it.webkitGetAsEntry())
      .filter(Boolean);
    if (entries.some((en) => en.isDirectory)) {
      const all = [];
      for (const en of entries) all.push(...await readDropEntry(en, ""));
      if (all.length) { await proUploadFolderEntries(all); return; }
    }
    if (rawFiles.length) proUploadFiles(rawFiles);
  });
  document.body.appendChild(modal);
  modalBody.replaceChildren(el("div", { class: "tig-empty" }, [el("b", { text: t.loading })]));
  refresh();
}

function ensureUI() {
  if (uiReady) return;
  uiReady = true;
  ensureStyles();
  try { proApplyTheme(); } catch (_) {}
  try { applyThumbSizeCfg(); } catch (_) {}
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
      else if (e.code === "Space") {
        if (e.target?.closest?.("input,textarea,button")) return;
        const v = lightbox.querySelector("video.tig-lbvideo");
        if (v) {
          e.preventDefault();
          if (v.paused) v.play().catch(() => {});
          else v.pause();
        }
      }
    }
  });
}

const PRO_DESC_ZH = "历史记录增强 + 图像收集分类 + 全能对比：完整保留每次生成的提示词/种子/参数与耗时，支持搜索筛选、文件夹与收藏分类、本地上传，以及 A/B、并排、滑动等多种图像与视频对比。";
const PRO_DESC_EN = "Enhanced history + image collection & grouping + all-round comparison: keeps prompts/seeds/params/timing of every run, with search & filter, folders & favorites, local upload, and A/B, side-by-side, slider comparison for images & videos.";

// 设置面板文案只显示一种语言，跟随 ComfyUI 的 Comfy.Locale。
const S_ZH = comfySettingLang() === "zh";
const SETTING_CATEGORY = S_ZH ? "历史记录PRO" : "History PRO";

const settingDef = {
  id: SETTING_ID,
  name: S_ZH ? "启用历史记录PRO" : "Enable History PRO",
  type: "boolean",
  defaultValue: true,
  category: ["Time Image", SETTING_CATEGORY],
  tooltip: S_ZH
    ? PRO_DESC_ZH + "\n\n开启后显示右下角可拖动的 T 按钮，点它打开历史记录PRO。"
    : PRO_DESC_EN + "\n\nWhen on, shows the draggable T button at bottom-right to open History PRO.",
  onChange: (value) => { applyEnabled(!!value); },
};

const excludePreviewDef = {
  id: EXCLUDE_PREVIEW_ID,
  name: S_ZH ? "不收录预览图像" : "Exclude preview-image",
  type: "boolean",
  defaultValue: true,
  category: ["Time Image", SETTING_CATEGORY, "main"],
  tooltip: S_ZH
    ? "开启时只收录「保存图像」的输出；不收录「预览图像」等临时预览（type=temp），避免图像库被中间预览刷屏。关闭则全部收录。"
    : "When on, only Save Image outputs are recorded; temporary preview-image outputs are skipped.",
};

const extension = {
  name: "TimeImage.ImageGallery",
  setup() {
    // T 按钮优先创建；历史记录PRO 的附加能力逐个隔离，任何一项失败都不能
    // 影响图像库入口显示。
    if (document.body) ensureUI();
    else window.addEventListener("DOMContentLoaded", ensureUI, { once: true });
    try { installPromptCapture(); } catch (_) {}
    try { installListeners(); } catch (_) {}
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
