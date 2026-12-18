# AGENTS.md — Time-image 节点开发规范（必须遵守）

> 本文件是 Time-image 节点包的**底层开发规范**。任何 AI 或开发者在本仓库
> 新增、修改、重构节点之前，**必须先完整阅读本文件并严格遵守**。
> 这些规则来自真实踩坑与用户明确要求，违反会直接导致节点被用户退回。

---

## 0. 十条铁律（速查）

1. **中英双语**：所有节点必须随 ComfyUI 界面的中/英语言切换而切换文案。
2. **默认绿色**：新节点的默认颜色必须是 Time 系列绿色主题。
3. **双画布兼容**：尽量同时支持 Nodes 2.0 与经典（非 2.0）画布。
4. **命名规则**：显示名统一 `Time・简洁中文名`，名字要短。
5. **禁止无限延长**：节点高度绝不能出现向下无限增长。
6. **切页面尺寸不变**：切换 ComfyUI 工作流页面/标签后，节点尺寸不得改变。
7. **版本号只在发布 Git 时增加**：日常修改绝不升版本，只有用户明确要求发布到 Git 才升。
8. **代码必须过 ComfyUI Manager 审核**：按管理器规范写，避免被标记/拒绝。
9. **节点 UI 必须整齐美观**：对齐、间距、字体、配色统一，改动后必须实际看渲染结果。
10. **引用资料要择优**：用户给的资料可能不全或不是最佳，要以其为线索综合出更好的实现。

下面逐条说明**落地方法**和**反面案例**，请连同原因一起理解后再动手。

---

## 1. 中英双语（UI 语言对应切换）

- 节点显示名、输入/输出端口名、描述、右键菜单项、前端可见提示，**全部**要提供中英两套。
- 翻译文件：`locales/zh/nodeDefs.json` 与 `locales/en/nodeDefs.json`（结构以 class 名为键，
  每个节点含 `name` / `description` / `inputs` / `outputs`）。`locales/{lang}/main.json`
  放分类名等通用词条。**新增节点必须同时改这两个 `nodeDefs.json`，缺一不可。**
- 前端 `web/*.js` 里给用户看的文字（占位符、提示、右键菜单），要么走 `app` 的翻译接口，
  要么中英并列显示（例如 `"切换为滑块对比 / Slider"`），不要只写一种语言。
- **跟随系统语言**：中文 ComfyUI 就显示中文，英文 ComfyUI 就显示英文，以 ComfyUI 当前
  locale 为准，不要写死某一种语言。判定用 `app.ui.getLocale()`；若拿不到再退回浏览器
  `navigator.language`，两者都失败时才用兜底值。专业术语（如 `Samplers` / `KSampler`）
  可保留英文。
- **已确认特例**：浮动图像库面板（`web/image_gallery.js`）经用户明确要求默认中文，并带
  `localStorage["TimeImage.ImageGallery.Lang"]` 手动切换开关。这是用户当次明确决定，
  不要按上面的通用规则把它改回跟随系统语言；除非用户再次明确要求。
- 自检：切到英文界面看新节点，显示名、端口名、描述都应变成英文；切回中文应变回中文。

## 2. 节点默认颜色必须是绿色

- **所有新节点默认必须是 Time 系列绿色主题。** 实现位置：`web/node_colors.js`：
  - 把新节点的 class 名加入 `NODE_CLASSES` 集合（或依赖 `cls.startsWith("Time")` 兜底）。
  - 颜色统一用 `TITLE_COLOR` / `BODY_COLOR` 两个常量，全包一致，**不要给单个节点自定义颜色覆盖**。
- **已确认的例外（仅这三类，须在提交说明中写明理由）**：
  - `TimeTextLabel`：透明画布标注，本就不该有节点底色。
  - `TimeDisplayAny`：深色只读文本框，主体是深色"屏幕"。
  - `TimeImageCompare`：深色图像对比画布，主体是深色内容区。
  - 这三类因主体是深色/透明内容区，经用户确认使用 ComfyUI 默认深色主题。
  - **除以上三类外，任何节点不得脱离绿色主题。**

## 3. 尽量同时支持 Nodes 2.0 和非 2.0

- **首选方案**：大区域自绘走 `LGraphCanvas.prototype.drawNode` hook（见 `web/text_label.js`
  和 `web/image_compare.js` 的 `patchDrawNode()`）。这套方案在经典画布和 Nodes 2.0 都验证可用。
  - `drawNode` 调用前引擎已 `ctx.translate(node.pos)`，坐标系原点就是节点左上角，
    直接用 `node.size` 作为宽高绘制即可。
  - 经典画布：先 `original.apply()` 画节点体/标题/输入槽，再叠加自己的内容。
  - Nodes 2.0：`original.apply()` 只同步槽位/布局信息（不实际绘制），调用安全且必要。
- **禁止 `addDOMWidget`**：Nodes 2.0 的 `WidgetDOM.vue` 会在 `pointerdown` 时 `stopPropagation`，
  导致节点选不中、出现"切换/选不到节点"的 bug。普通节点不要用 DOM widget。
- **不要用 canvasOnly widget 画大区域**：经典画布 `drawWidgets` 把 widget 高度写死为
  `LiteGraph.NODE_WIDGET_HEIGHT`（约 18px）传给 `draw()`，无视 `computeSize`/`computeLayoutSize`。
  曾经因此把对比图画成顶部一条 18px 细线、下面一大片空节点。
- **全局对象**：`LGraphCanvas` / `LiteGraph` 是浏览器全局，用 `globalThis.LGraphCanvas` 懒读取，
  **不要 `import ... from "../../../scripts/litegraph.js"`（该模块不存在，会导致扩展加载失败）**。
- **原生控件例外**：只读文本框用 `ComfyWidgets["STRING"](node,"output",["STRING",{multiline:true}],app).widget`
  （从 `../../../scripts/widgets.js` 导入 `ComfyWidgets`），这是 rgthree 同款、两画布通用。
- 右键菜单同时挂 `getExtraMenuOptions`（经典）和 `getNodeMenuItems`（Nodes 2.0）。

## 4. 命名规则

- 显示名统一 `Time・简洁中文名`，例如 `Time・随机种`、`Time・图像对比`、`Time・文字标签`。
  **名字要短、直白**，不要出现冗长的英文堆叠。
  （旧节点里的 `Time・Res Fixer (Img/Mask)` 等英文长名是历史遗留，不要作为新节点的范本。)
- Python class 名用 `Time` 前缀，如 `TimeRandomSeed`；在 `NODE_DISPLAY_NAME_MAPPINGS` 里映射到 `Time・…`。
- 在 `SEARCH_ALIASES` 里补充中英文搜索别名，方便节点搜索。
- 修改显示名会破坏用户已有工作流，老节点的显示名**不要随意改**；新节点严格遵守本规则。

## 5. 节点不能向下无限延长

- **绝对禁止** `computeSize()` 或任何高度计算返回依赖自身尺寸的值，例如
  `node.size[1] - 28`。这是**正反馈死循环**：前端 `_arrangeWidgets` 在 `contentHeight > bodyHeight`
  时执行 `setSize([w, contentHeight])`，节点变高 → 下一次内容更高 → 无限增长。
  `TimeDisplayAny`、`TimeImageCompare`、`TimeTextLabel` 都曾踩过这个坑。
- 正确做法二选一：
  - **内容驱动**：高度只由"显示内容"计算（如文本行数 × 行高），用离屏 canvas 测量，**绝不读 `node.size`**，
    并设 `MIN_H` / `MAX_H` 上下限。
  - **growable**：`computeLayoutSize()` 返回 `{minWidth,minHeight,maxWidth,maxHeight}`，
    由布局系统分配剩余空间（ComfyUI 内置 KnobWidget 同款），不要回报 `node.size`。
- 自绘节点在 `onNodeCreated` / `onConfigure` / `loadedGraphNode` 里加**自愈**：若检测到
  高度超过合理上限（历史遗留的被撑爆节点），`setSize` 缩回正常尺寸。
- 自检：新建节点后观察 30 秒，节点高度必须稳定；放大/缩小窗口、反复重绘不得长高。

## 6. 切换工作流页面，节点尺寸不要改变

- **绝对禁止**在 `computeSize()` 里读取实时 DOM 尺寸（如 `panel.scrollHeight`、`getBoundingClientRect()`）。
  切换页面/标签时元素隐藏再显示会触发重排，测出的高度变大 → 前端把节点撑高 → 每切一次多一截。
  `Time-CharStudio` 的角色工坊节点曾因此每次切页面底部多出绿色一截。
- 正确做法：**measure-once 缓存**。首次需要时测量一次并缓存到闭包变量（带固定回退值），
  `computeSize` 永远返回这个缓存值；后续任何页面切换都不再重新测量。
- **动态高度的 DOM widget（如本包 `TimePromptImageResolution`）严禁改成"纯缓存高度"**：
  这类节点的面板高度由内容决定（图片数量、开关显隐、提示词换行），**必须保留实时测量**，
  否则深色面板背景无法完整覆盖内容，会出现"框只包一半、内容露在绿底上、UI 错位"的严重退化。
  曾有把 `getMinHeight`/`getMaxHeight` 改成纯缓存 + 双 rAF + 涨幅拒收的尝试，全部失败并回退。
- **只修"切页面长一截又闪回"的最小正确做法**：保留实时测量，仅过滤**无内容变化时的虚高尖峰**。
  维护一个 `settledHeight`（真实内容高度）：
  1. 每次内容变化的入口（`resizeToFit()`）先 `markHeightSettled()` 更新它——此时 DOM 稳定、测量准确；
  2. 布局回调 `measuredRootHeight()` 实时测 `measured`，仅在 `settledHeight > 0 && measured > settledHeight + 40`
     （无内容变化却突然长高，即切页面重排尖峰）时返回 `settledHeight`，否则返回实测值并同步更新 settled。
  实例：`web/prompt_image_resolution.js` 的 `measuredRootHeight` / `markHeightSettled`。
- **复制/粘贴节点**：`nodeCreated` 钩子在 `configure` **之后异步**触发。`__xxxSized` 这类
  以 `__` 开头的普通属性**不会被序列化**，粘贴节点在异步钩子里会被误判为新节点而重置尺寸。
  - 用 `node.properties.xxx`（会随工作流保存）记录"已设置尺寸"状态。
  - 在 `onConfigure` / `loadedGraphNode` / `afterConfigureGraph` 中设置 `restored` 标志，
    确保异步钩子不会再覆盖粘贴/加载节点的尺寸和字号。
- 自检：复制一个大节点，粘贴后尺寸/字号必须一致；切换工作流页面再切回，尺寸必须不变。

---

## 7. 版本号只在发布 Git 时增加

- **日常修改一律不升版本号**：修 bug、加功能、改文案、调参数，都不要动
  `pyproject.toml` 的 `version`，也不要改 README 里的「本地开发版本 x.y.z」字样。
  本地开发版本保持当前值不动，方便用户区分「已发布」与「本地改动」。
- **只有用户明确要求发布到 Git（提交/发版）时才升版本号**，且只升一次：
  `pyproject.toml`、`README.md` 中英文的版本号一起改，改完再提交。
- **禁止**每次修改都 +0.0.1——这会让本地版本号虚高、和 Git 上已发布版本对不上。
- 判断标准：用户在当前这条消息里说了「发布 / 提交 git / 发版」才升；否则不升。

## 8. 代码必须过 ComfyUI Manager 审核

- 本包要上传到 ComfyUI Manager，**任何被判定为风险的代码都会导致拒绝或下架**。
- **禁止**在运行时出现：`pip install`、`subprocess`、`os.system`、`urlopen`、
  `requests.get`、`raw.githubusercontent.com`、`eval`、`exec`、`__import__` /
  `importlib.import_module` 动态导入。模型/依赖不要随包捆绑或运行时偷偷安装。
- 网络下载只允许在用户主动触发的、明确的安装流程里，且走 ComfyUI 自带机制；
  不要在节点 import 或扩展加载时发起网络请求。
- 提交前对全包做一次扫描；`gallery_routes.py`、各 `edit_composite*.py` 等均须通过。

## 9. 节点 UI 必须整齐美观

- 排版要对齐、留白一致：同类控件左边缘对齐、行高统一、间距均匀，不出现错位、重叠、
  内容溢出框外、文字截断。
- 中英文案长度不同时都要好看：英文较长，按钮/标签预留足够宽度，不要因切英文撑破布局。
- 配色遵循绿色主题（见第 2 条）；深色展示类例外也要内部协调，不要深浅混杂。
- 改完 UI 必须**实际渲染检查**（截图或打开画布看一遍），确认在经典画布和 Nodes 2.0
  下都美观，不能只看代码就想当然。
- 涉及多个状态（输入前/输入后、开关切换、空值/有值）时，每种状态的 UI 都要检查。

## 10. 引用资料要择优，不要照搬

- 用户给的资料（文档、链接、截图、别人代码）**可能不完整、过时或不是最佳方案**。
- 要把它当线索，结合 ComfyUI 官方最新规范与本包已验证的做法，取其中最优解来实现或修改；
  发现资料里的写法有坑或不是最好，应主动指出并采用更稳妥的方案，而不是机械照抄。
- 若按资料做完后效果不理想，要回到用户目标本身重新评估，必要时换方案，不要死守资料。

---

## 提交前自检清单

- [ ] 中英 `nodeDefs.json` 都更新，切换界面语言文案正确对应。
- [ ] 节点默认绿色（除三类已确认例外的展示节点）。
- [ ] 经典画布和 Nodes 2.0 都能显示、能选中、右键菜单都在。
- [ ] 没有 `computeSize` 依赖 `node.size`；高度有上下限与自愈。
- [ ] 没有 `computeSize` 读实时 DOM；切换页面尺寸稳定。
- [ ] 显示名是简洁的 `Time・中文名`；有搜索别名。
- [ ] **版本号未因本次修改而变**；只有用户明确要求发布 Git 才升，且各处同步。
- [ ] Manager 合规扫描通过（无 pip/subprocess/urlopen/eval/exec/动态导入/外链下载）。
- [ ] UI 已实际渲染检查：对齐、间距、字体、配色整齐美观，中英两种语言都不破版。
- [ ] 引用资料已择优（结合官方规范与本包验证做法），未机械照搬不完整的资料。
- [ ] `node --check web/*.js` 与 Python AST 检查通过；节点注册正常。
- [ ] 修改 **不自动提交 Git / 不自动发布管理器**，等用户明确指示。

## 相关文件索引

- 节点注册/显示名：`__init__.py`
- 绿色主题：`web/node_colors.js`
- 双画布绘制范例：`web/text_label.js`、`web/image_compare.js`
- 只读显示范例：`web/display_any.js`
- 翻译：`locales/zh/nodeDefs.json`、`locales/en/nodeDefs.json`
