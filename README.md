# Time image

> **授权声明 / License**：本项目采用[专有个人使用许可](LICENSE)——**允许自由安装和使用，用本节点创作的图像可用于商业用途；但未经作者书面许可，不得修改源码 / 前端资源 / 目录数据后重新分发，不得打包进其他节点或插件，也不得以其他名称发布衍生版本。** 唯一官方渠道为 ComfyUI Manager / Registry（`time-image`、`time-charstudio`）及作者 GitHub 仓库。

Time image 是一个包含 **十八个 ComfyUI 节点** 的小套装（当前版本 **2.8.0**）。整套节点默认使用统一的深绿色系，也可以在画布上单独调整某个节点的颜色。下面按顺序介绍提示词、图像与分辨率节点、图像和遮罩对齐节点、按比例图像缩放、空值安全图像传输、全景图查看器、缓存清理器、偏移修复及其 v2/v3、完成提示音、文字标签、图像存在布尔判断、空值安全批量图像节点，以及随机种、显示任意、图像对比、多图排版和多图对比节点。

| 顺序 | 节点 | 适合做什么 |
| --- | --- | --- |
| 1 | **Time・Prompt + Images + Resolution**（中文界面：Time・提示词 + 图像 + 分辨率） | 写提示词、放参考图、设置生成尺寸。 |
| 2 | **Time・Res Fixer (Img/Mask)** | 将已有图像和可选遮罩对齐到指定倍数的尺寸。 |
| 3 | **Time・Panorama Viewer**（中文界面：Time・全景图查看器） | 交互查看全景图，并将当前视角或选中的多视角透视图输出。 |
| 4 | **Time・Cache Cleaner**（中文界面：Time・缓存清理器） | 在工作流完成后，按开关清理模型或节点执行缓存。 |
| 5 | **Time・Offset Repair**（中文界面：Time・偏移修复） | 自动对齐效果图与原图，编辑区域保留效果图原色、背景用原图；可接「效果图保护区」强制白色区域使用效果图，其余区域自动检测。 |
| 5b | **Time・Offset Repair v2**（中文界面：Time・偏移修复 v2） | 参考 Klein Edit Composite 的通用编辑合成：两阶段配准 + 光流、局部自适应变化检测，「效果图保护区」强制白色区域使用效果图并与自动结果合并；另有背景颜色匹配与泊松融合，不限于换衣服。 |
| 5c | **偏移修复 v3**（Offset Repair v3） | 专注修复像素偏移与颜色偏移：SIFT 对齐 + 结构差异 + LAB 颜色匹配，颜色漂移区保留原图颜色、真实改动用效果图。无遮罩输入、仅三个参数、速度最快。 |
| 6 | **Time・Play Sound**（中文界面：Time・播放声音） | 工作流运行到此节点时，在浏览器播放短提示音，并可调节音量。 |
| 7 | **Time・文字标签** | 在画布直接显示说明文字；双击编辑，右键设置字号和颜色。 |
| 8 | **Time・存在布尔**（英文界面：Time・Image Exists） | 判断图像输入是否有内容，输出布尔值并透传图像。 |
| 9 | **Time・空值安全批量图像**（节点类型 `TimeCharStudioImageBatch`，原属 Time・角色工坊包；旧工作流需重新加载此节点） | 合并最多六路图像输入，自动跳过未连接或为空的通道；全部为空时输出空值。可用于合并角色工坊的六路输出。 |
| 10 | **Time・随机种** | 输出一个可复用的随机种子。用「生成控制」下拉设置固定 / 递增 / 递减 / 随机，或点 `🎲 Manual Random Seed` 按钮立即摇一个新种子。 |
| 11 | **Time・显示任意** | 把接入的任意类型数据显示为节点上的文字，方便调试连线。 |
| 12 | **Time・图像对比** | 连接两张图像即对比，可拖动分割线或并排显示；经典画布连接后无需运行工作流，Nodes 2.0 下显示简版提示。 |
| 13 | **Time・多图排版** | 图像横向排列，默认高度对齐，也可选宽度对齐或原始尺寸；接口逐个出现，每张图独立说明文字，统一字体/字号/背景色/图像间距。 |
| 14 | **Time・多图对比** | 只看结果：接收多图排版输出的 IMAGE，用 ComfyUI 原生预览显示，不堆叠输入和参数。 |

这些节点不需要下载模型或模型权重。图像合成器使用 OpenCV；当前 ComfyUI 环境已提供，无需另行安装。如果移植到没有 OpenCV 的环境，需要在该 ComfyUI 的 Python 环境安装 `opencv-python`。

## 安装

1. 在 ComfyUI Manager 中搜索 **Time image** 并安装；也可以用 **Install via Git URL** 填 `https://github.com/shiguanggougouo/Time-image`，或在命令行执行 `comfy node registry-install time-image`。
2. **重启 ComfyUI**：新节点的界面扩展和中英文翻译要重启后才会加载。

手动安装：把 `Time-image` 文件夹放入 `ComfyUI/custom_nodes/`，然后启动 ComfyUI。

## 1. Time・Prompt + Images + Resolution

![提示词、图片和分辨率节点](docs/prompt-image-resolution.png)

这个节点把提示词、参考图和目标宽高放在一起。默认只显示提示词；勾选 **图片（Images）** 或 **分辨率（Resolution）** 后，才会展开相应设置。

保存工作流时，图片、分辨率、限制图像最大边、使用图像 1 分辨率，以及每张图的启用状态都会一起保存；切换到其他工作流再切回来时，会按工作流保存的状态恢复。

### 使用步骤

1. **写提示词**：在提示词框输入内容。先导入图片，再输入 `@` 可从已导入图片中选择；选中后会插入带缩略图的 `<Picture N>` 标记。直接输入 `@图1`、`@图像1` 也会自动转成同样的标记。
2. **添加参考图（可选）**：打开 **图片**，点击 `+` 或把图片拖到节点里，最多 10 张。每张图片旁可单独启用或停用；点击 **替换图1**、**替换图2** 等按钮可更换对应图片，点击缩略图右上角 `×` 删除，点击缩略图可放大预览。英文界面会显示 **Replace Image 1** 等文字。
3. **设置尺寸（可选）**：打开 **分辨率**，选择「宽高比」「自定宽高」或「百万像素」模式。宽高比模式包含 `2:1` 和 `1:2`，并可设定边长像素；自定宽高模式可直接输入宽度和高度。尺寸对齐可选「关闭」、8、16、32 或 64。
4. **连接输入/输出**：打开 **图片** 后，节点左侧会出现 `image_1`、`image_2` … 输入口，数量与图片框总数一致（包含最后一个 `+` 空白框）。把外部图像接到某个输入口，它会控制同编号输出 `image_N`，并覆盖该编号的节点内图片；被控制的图片框边框会变黄，原来的「替换图N」按钮会变成黄色的「已输入」。将 `宽度`、`高度` 接到需要宽高的节点；将 `提示词` 接到文本编码节点（例如 CLIP Text Encode）的文本输入；将 `图像 1`、`图像 2` 等接到模型的图像输入。

### 图片设置

- 图片通过 ComfyUI 上传到 `ComfyUI/input/time_image/`，不需要手动复制文件，也不经过外部服务。
- 勾选每张图旁的复选框可决定是否输出该图；关闭某张图不会改变其它图片的编号。
- 勾选 **限制图像最大边** 后，可选择最大边像素，节点只会缩小超过该尺寸的图片，不会放大小图。
- **所有图像对齐倍数** 可将启用的输入图统一对齐到「关闭」、8、16、32 或 64 的倍数。
- 图像输入端口随图片框总数增减（包含 `+` 空白框）；若只有 1 个框，就只有 1 个输入口。
- 外部图像接到 `image_N` 后，该端口会覆盖同编号的节点内图片，输出 `image_N` 即为外部图像；对应图片框边框会变黄，「替换图N」按钮会变成黄色的「已输入」。
- 输出端口随导入图片或外部输入增减（最多 `image_10`）；停用的图片仍占一个编号，对应输出为空。

### 分辨率设置

- **边长像素**：输入边长像素，并选择它表示最小边还是最大边；另一边按宽高比计算。支持预设，也支持手动输入 64–16384。
- **百万像素**：直接输入百万像素目标，节点按宽高比计算最终宽高。
- **自定义宽高**：分别输入宽度和高度像素；所选对齐倍数仍会应用到最终尺寸。
- **对齐倍数**：选择「关闭」、8、16、32 或 64。选择「关闭」时取整到像素；选择数值时会将宽高对齐到该倍数。
- **使用图像 1 分辨率**：仅在 **图片** 和 **分辨率** 都启用时显示；使用第一张图的宽高（包括外部输入覆盖的图像 1），替代自定义分辨率。启用时需要先导入或接入图像 1。
- 底部绿色结果行实时显示最终 MP 和宽高，例如 `1.05 MP · 1024 × 1024`。关闭 **分辨率** 时，宽高输出为 `1024 × 1024`。

> `<Picture N>` 是提示词里的引用标记，不会自动把图片接进模型。使用图像编辑或多图模型时，也要把对应的 `image_N` 输出连到模型。

### 输出

| 输出 | 类型 | 内容 |
| --- | --- | --- |
| `宽度`（`width`）、`高度`（`height`） | `INT` | 最终宽高。 |
| `提示词`（`prompt`） | `STRING` | 引用图片的位置会输出为 `<Picture N>`。 |
| `图像 1` … `图像 10`（`image_1` … `image_10`） | `IMAGE` | 按导入图片动态显示；编号与缩略图顺序一致。 |

## 2. Time・Res Fixer (Img/Mask)

![Res Fixer 图像与遮罩对齐示例](docs/res-fixer-workflow.jpg)

当已有图像需要符合模型的尺寸倍数要求时使用。可选连接遮罩，节点会让图像和遮罩使用相同的缩放、裁切和补边位置。

### 使用步骤

1. 将待处理的图像接到 `image`。
2. 如果有遮罩，将它接到 `mask`；没有遮罩也可以使用。
3. 选择对齐倍数（`2、4、8、14、16、28、32、64、128、256、512`）、适配方式和图像重采样方式。
4. 将 `image` 和 `mask` 输出接到后续节点；`width` 和 `height` 可接到需要尺寸的节点。

对齐后的画布宽、高分别向上取到所选倍数。例如，`1801 × 1011` 对齐到 32 后为 `1824 × 1024`。此节点负责对齐，不用于把画布缩小到指定尺寸。

### 适配方式

| `fit` | 效果 |
| --- | --- |
| `smart_fill`（默认） | 等比适配，镜像补齐空白区域，不留黑边。 |
| `letterbox` | 等比适配，居中用黑色补齐空白区域。 |
| `crop` | 等比放大并从中心裁切，边缘内容可能被裁掉。 |
| `fill` | 直接拉伸到目标尺寸，画面比例可能改变。 |

图像可选 `lanczos`、`bicubic`、`hamming`、`bilinear`、`box` 或 `nearest` 重采样。遮罩始终使用最近邻方式处理，避免遮罩边界被模糊。未连接遮罩时，`mask` 输出为空白遮罩。

常用组合：SD / SDXL 潜空间选 `8` 或 `64`，patch-14 类模型选 `14` 或 `28`；一般情况下保持 `lanczos` + `smart_fill` 即可。

### 输出

| 输出 | 类型 | 内容 |
| --- | --- | --- |
| `image` | `IMAGE` | 对齐后的图像。 |
| `mask` | `MASK` | 与图像同步对齐的遮罩；未连接遮罩时输出空白遮罩。 |
| `width`、`height` | `INT` | 对齐后的画布宽高。 |

## 3. Time・Panorama Viewer

![全景图查看器：拖动旋转、滚轮缩放与四视角预览](docs/panorama-viewer.jpg)

将等距柱状全景图接到 `全景图`，运行后可拖动预览旋转、滚轮缩放。图像输出口会输出画布当前视角对应的透视图。

打开 **展开多视角** 后会显示前、右、后、左四个方向的预览卡片。点击卡片选择视角，再运行工作流，图像输出口就会得到该方向的透视图；关闭开关时输出画布当前视角。视角图默认宽边为 1024 像素，画面比例跟随查看器。批次输入会对每张图应用相同视角。

此节点适用于常见的 **2:1 等距柱状全景图**。其他比例也会尝试投影，但效果可能不正确。

### 输出

| 输出 | 类型 | 内容 |
| --- | --- | --- |
| `图像`（`image`） | `IMAGE` | 当前视角或所选多视角的透视图。 |

## 4. Time・Cache Cleaner

将节点放入工作流并运行，即会在本轮工作流全部结束后执行所选清理，避免在采样或模型仍被使用时中途卸载。

- **清理模型缓存**：卸载 ComfyUI 管理的已加载模型，释放它们占用的显存；下次使用时需要重新加载。默认关闭，适合需要反复使用固定模型的工作流。
- **清理执行缓存**：清空节点执行结果缓存，并回收未被引用的 Python 对象和 PyTorch 未使用的显存缓存。模型开关关闭时，已加载模型会保留；节点结果缓存清空后，下次运行可能需要重新计算节点。
- 两个开关都关闭时不执行清理。只想保留固定模型并清理执行结果时，只开启 **清理执行缓存**。

### 输出

| 输出 | 类型 | 内容 |
| --- | --- | --- |
| `状态`（`status`） | `STRING` | 本次缓存清理操作的状态。 |

## 5. Time・Offset Repair

当 AI 编辑图与原图大体保持同一构图，但生成结果顺带改变了背景色调时，使用此节点：**背景用原图原色，编辑区域保留编辑图自己的颜色**。适合已经有明确编辑区域、希望背景严格还原的场合。

### 使用步骤

> 两个图像输入现在都是可选的：只接一张时会直接透传该图并输出空白改动遮罩；两张都断开时输出 1×1 空白图像与遮罩，方便临时断开调试而不报错。

1. 把 AI 编辑后的结果（效果图）接到 **效果图**（第一个图像输入）。
2. 把未编辑的原图接到 **原图**（第二个图像输入）。
3. 若要把某些区域强制使用效果图，可接 **效果图保护区**：白色区域强制使用效果图，并与自动检测的结果**合并**；没画遮罩的其它区域继续按自动检测正常工作。黑色不表示"排除"，只是交给自动判断。
4. 用 **遮罩边缘羽化（像素）** 柔化「效果图保护区」的白色边缘：现在用**高斯边缘光晕 + 形态学实心核心**，数值约为过渡宽度，保护区内部保持满强度，不会因为数值大而整体变淡。**仅在接入保护区时起作用，不接保护区时无效**。范围 `0–256`，默认 `80`；`0` 为硬边。旧工作流里仍是 `0` 的节点需手动改成 `80`，或重新拖一个节点。
5. 将 **合成图像** 接到后续工作流。可选地查看 **改动遮罩**。

节点内部会做特征配准与尺寸对齐，背景取原图、编辑区域取对齐后编辑图的原始颜色；色彩统计不参与最终输出，避免衣服等编辑区域被背景色拉偏。自动检测改动区域后做轻微膨胀与高斯羽化，遮罩边缘自然不生硬；2.11.1 起在阈值前增加小幅低通、形态学和零散小岛过滤，抑制头发/蕾丝/水面纹理上的不均匀斑点。整体仍保持最早版本的合成算法（不做逐连通域填洞），仅保留「改名」「效果图保护区」与保护区羽化升级；需要更强的通用处理与填洞请用 v2。

### 输出

| 输出 | 类型 | 内容 |
| --- | --- | --- |
| `合成图像`（`composited_image`） | `IMAGE` | 编辑区域用编辑图、背景用原图的结果。 |
| `改动遮罩`（`change_mask`） | `MASK` | 软遮罩；显示最终实际使用编辑图的区域。 |

## 5b. Time・Offset Repair v2

v2 已按 [Klein Edit Composite](https://github.com/supermansundies/comfyui-klein-edit-composite) 的流程改成**通用编辑合成**，不再围绕换衣服设计。它把「原图 + AI 编辑图」合成为一张图：相似区域严格保留原图，真正发生变化的区域使用编辑图。换背景、删物体、加物体、换服装、局部调色等都能用。

流程：

1. **两阶段 SIFT 配准**：先全图盲对齐，再用稳定背景重新对齐，避免大块编辑把变换带偏。
2. **DIS 光流**：补偿剩余的局部形变；可选前后向一致性检测识别遮挡区域。
3. **变化检测**：LAB Delta E + Sobel 结构差异，融合直接比较和光流对齐后的比较，使用自动 MAD 阈值与局部自适应阈值，纹理区和纯色区都更稳。
4. **遮罩清理**：闭合小缝、**逐连通域填洞**（避免大腿等细窄处被全局填充切出缺口）、过滤小岛、可设百分比扩张，并对齐失效边界做遮罩外溢，避免黑边。
5. **效果图保护区**：可接一个 MASK；白色区域强制使用效果图，并与自动检测结果**合并**。没画遮罩的区域继续自动检测；保护区不受配准有效区抹除，也不会被清理步骤缩小。不接遮罩时完全自动。
6. **颜色与融合**：Reinhard 颜色匹配只从**未变化的背景**取统计，强度可调；边缘用距离变换平滑羽化（softstep）混合，也可打开泊松边缘融合改善光照衔接。

> **性能**：v2 已针对大图优化——LAB 色彩空间转换改用 OpenCV 原生实现（比手写 numpy 快一个数量级），并消除了第一遍检测中重复计算的差异图（由 4 次降到 2 次）。在 1728×2294 图上，单张差异图由约 1.6s 降到 0.6s、颜色匹配由约 2.7s 降到几乎为零，整体更接近官方速度；输出与优化前保持一致（平均像素差 <0.1%）。每个参数都带中英鼠标悬停说明。

常用设置：

- `差异阈值` 默认 -1（自动 MAD）；调低更敏感，调高更保守。
- `光流质量` 默认「中」，也可选「快 / 极快」。
- `遮罩羽化` 是按图片对角线的百分比，**默认 2.0%**（原版最佳值，边缘最柔和完整）；调低到 1.0 边缘偏硬、细节发白，`0` 关闭羽化。`遮罩扩张` 默认 0%，需要覆盖更多边缘时再调大。
- `颜色匹配强度` 默认 1.0；若不想让生成区域跟随整体色调，可调到 0。
- `泊松边缘融合` 默认关闭；跨边界光照差异明显时再打开。

> 如果只想严格保留背景、其余交给自动判断，用原版即可；如果要通用编辑合成、可控遮罩和颜色/光照衔接，用 v2。

## 5c. Time・Offset Repair v3（偏移修复 v3）

v3 把「偏移修复」本身做到最简：专注修复两类偏移，**只有一个参数、没有遮罩输入**，速度也是三个版本里最快的。

- **像素偏移**：SIFT 把效果图对齐到原图；对齐无效的区域一律保留原图，不会出现黑边或错位重影。
- **颜色偏移**：**无条件修复**。只要结构没变，就直接用原图内容；亮度或颜色差异再大也不设阈值、不做例外，不把偏色当成新内容。
- **真实编辑**：用边缘结构差异判定内容变化，**分界值自动计算**（无需手调），换装 / 改形状等改动会保留效果图的内容与颜色。

流程：分析分辨率限制在 1536px → SIFT 单应性对齐 → 结构差异自动判定（仅对非零差异做自适应分割，并限制在经验范围内，防止曝光噪声变成改动）→ 形态学清理与小岛过滤 → 高斯光晕 + 实心核心羽化 → 按遮罩在原图和效果图间合成。结构未变的区域直接保留原图，颜色修复不需要任何阈值。

参数（鼠标悬停有含义与建议）：

- `边缘羽化(%)` 默认 **2.0%**（按图片对角线计）：边缘柔和自然，`0` 为硬边。

> **速度**：不需要光流，全部是 OpenCV 原生操作。1536×2048 单张约 **1.2 秒**（v2 约 8 秒）。只有两个图像输入 + 一个参数，简洁好用。
>
> 旧工作流里如果还显示「颜色偏移阈值」或「内容变化阈值」，请重新拖一个 v3 节点：这两个参数都已移除，颜色偏移始终无条件修复，内容变化自动判定。

> 选择建议：只需背景保留 + 自动判断用原版；要通用编辑合成、可控遮罩和光照衔接用 v2；只修像素/颜色偏移、追求快与简洁用 v3。

## 6. Time・Play Sound

把最终图像（例如 **保存图像** 节点的 `images` 输出）接到 **触发图像**。工作流运行到此节点时，ComfyUI 页面会播放一声短促清脆的提示音；可用 **音量** 滑块调节音量。

## 7. Time・文字标签

![文字标签：画布说明文字与编辑面板](docs/text-label.png)

这是一个只在画布显示的说明标签，没有输入、输出或计算功能。双击文字可编辑内容（支持换行）；右键节点并选择 **文字属性…**，可以设置字号和文字颜色。文字和样式会随工作流保存。标签同时兼容 LiteGraph 画布和 Nodes 2.0 的 Vue 渲染。

## 8. Time・存在布尔

![存在布尔节点：有图输出 True，无图输出 False；整套节点共用深绿色系](docs/image-exists.png)

参考「万能是否存在」的轻量判断节点：把图像接到 **图像**，运行时 **布尔** 输出口会给出判断结果——有图像输出 `True`（是），没有图像输出 `False`（否）。图像同时原样透传到 **图像** 输出口，可以一边判断一边继续把图接给后面的节点。

- **图像** 输入是可选的：不连线、上游输出为空（例如停用的 `图像 N`）、或传入空张量，都会输出 `False`，节点本身不会报错。
- 默认只判断「图像是否存在」。勾选 **纯黑图视为无** 后，整张图全为 0（纯黑或全透明）也会输出 `False`。
- 没有图像时，图像输出口给出 1×1 空白图，避免下游节点因收到空值而中断；布尔输出始终是本次判断结果。

常见用法：把布尔输出接到需要布尔值的开关 / 条件节点，用来判断某条分支是否拿到了图像。

### 输出

| 输出 | 类型 | 内容 |
| --- | --- | --- |
| `图像`（`image`） | `IMAGE` | 原样透传输入图像；无图像时为 1×1 空白图。 |
| `布尔`（`boolean`） | `BOOLEAN` | 有内容 `True`，没有 `False`。 |

## 9. Time・随机种

一个独立的随机种子节点，把种子集中在一处管理，接到任意采样器的 seed / noise_seed 输入即可多处共用同一个值。

- **随机种子**：当前种子值，新节点默认 **1**。旁边的 **生成控制** 下拉沿用 ComfyUI 原生机制：`fixed`（固定）、`increment`（递增）、`decrement`（递减）、`randomize`（随机）；**新节点默认是 `fixed`（固定）**，不点按钮就不会变动。它显示为「生成前控制」还是「生成后控制」取决于 ComfyUI 的全局 widget 控制模式设置。
- **🎲 Manual Random Seed** 按钮：点击立即摇一个新的随机种子，无需先运行工作流。
- **输出 `随机种`**：`INT` 类型，直接接到采样器的种子输入。

## 10. Time・显示任意

把任意一根连线的值显示成节点上的文字，方便调试。

- **输入**：通配类型，可接 `INT`、`FLOAT`、`STRING`、图像等任意输出。
- 运行后节点正文会显示该值的文本：数字 / 字符串直接显示；图像显示尺寸和数据类型（小张量附带数值预览）；列表 / 字典显示摘要。
- 没有计算输出，是一个末端显示节点。

## 11. Time・图像对比

把两张图像接到节点上直接对比，**不需要运行工作流**——只要上游节点已经有图像预览（如「加载图像」节点选好图，或已经跑过的预览节点），连上后立刻就能看到对比。

- **图像 A / 图像 B**：两个 `IMAGE` 输入，都可选。
- **滑块模式**（默认）：图像 A 铺满、图像 B 从右侧揭示，在图上按住鼠标左右拖动即可移动分割线；右键节点可「切换为并排对比」或「重置分割线」。
- **并排模式**：左右各显示一张，中间有分隔线，并标注 A / B。
- 右键菜单：`切换为滑块对比 / 并排对比`、`重置分割线`。
- **画布支持**：经典画布可用滑块、并排和滑过移动分割线；Nodes 2.0 下只显示紧凑提示，建议切到经典画布使用。
- 没有计算输出，是一个显示节点。上游尚未产生图像时显示提示文字。

> 说明：如果上游是「KSampler → VAE 解码」这类需要运行才出图的链路，那么任何图像对比节点都要先运行一次才有图可对比；这是数据源决定的，与版本无关。

## 12. Time・多图排版

这是「中间节点」：所有图像连接和文字参数都放在这里。它把已连接图像**横向排成一张图**，并在每张图下方显示独立说明。默认**高度对齐**：各图等比缩放到同一高度；也可以切换为宽度对齐，或选原始尺寸保持每张图的原宽高。图像接口不会一次全部出现：节点初始只有一个图像口，连上一张后自动出现下一个。

### 输入与设置

- **图像 1 … 图像 12**：`IMAGE` 输入，按顺序横向排列；未连接的空位自动跳过。界面只显示“已用到的最后一个 + 1 个”图像口。
- **说明文字 1 … 12**：每张图各有一个说明框，与对应图像口一起显示；留空时显示 `#1`、`#2`……。过长文字会自动加省略号。
- **文字字体**：统一字体，默认 **微软雅黑**，可选 `自动`、`Arial`、`微软雅黑`、`黑体`、`宋体`、`DejaVuSans`。
- **文字大小**：统一字号，默认 28，范围 12–96。
- **背景颜色**：整张对比图统一背景，默认纯白 `#FFFFFF`；支持 `#RRGGBB`、`#RGB` 和 `white/black/gray` 等写法。文字颜色会按背景明暗自动切换，保证可读。
- **图像间距**：相邻两张图之间的空白宽度，默认 16 像素，范围 0–256。
- **对齐方式**：默认**高度对齐**，所有图等比缩放到同一高度；**宽度对齐**则等比缩放到同一宽度；**原始尺寸**保持每张图原宽高并垂直居中。

### 输出

| 输出 | 类型 | 内容 |
| --- | --- | --- |
| `横向对比图` | `IMAGE` | 拼好的横向对比图，可接到多图对比、保存图像或其他节点。 |

> 默认会为对齐而等比缩放图片；如需完全不缩放，请选择「原始尺寸」。拼图需要工作流运行一次；输出是普通 `IMAGE`，节点不会无限长高。

## 13. Time・多图对比

这是「只看结果」的末端节点。它不再提供十二路图像输入和一堆参数，只接一张来自 **Time・多图排版** 的 `IMAGE`，然后用 ComfyUI 原生图像预览显示。

- 只有一个必需输入 **对比图**（`IMAGE`）。
- 没有任何 widget、右键参数或自定义画布绘制。
- 经典画布与 Nodes 2.0 都使用 ComfyUI 原生图像预览，行为一致。
- 没有计算输出，只负责显示。

## 14. 浮动图像库按钮（T）

这是一个全局功能，**不是节点**。在设置里打开 **显示图像库按钮 / Show Image Gallery Button**（默认关闭）后，画布上会出现一个圆形 **T** 按钮；关闭后按钮消失。

- **按钮可拖动**：按住 T 按钮拖到任意位置，位置会记住，下次仍在原处；单击（不拖动）打开窗口。
- 点击按钮打开一个大窗口，按「每次生成」分组展示图像。每张缩略图可点击放大查看；放大视图和每组顶部都显示该次生成的**总时长**和**所有采样器的耗时**，以及时间、文件名、**分辨率**（记录时读取原图真实宽高，原图后来被清理也能显示）。
- **放大图可拖动和缩放**：鼠标滚轮以光标为中心缩放，按住图片拖动平移，双击复位为适应窗口，点击图片外的空白区域或按 `Esc` 关闭；底部会显示当前缩放比例。
- **不收录预览图像**：默认只收录「保存图像 / Save Image」的输出，**不收录「预览图像 / Preview Image」等临时预览**（ComfyUI 里这类输出标记为 `type=temp`），避免图像库被中间预览刷屏。需要连预览一起收录时，在设置里关闭 **不收录预览图像节点 / Exclude preview-image nodes** 即可；关闭设置也会让旧记录里已存的临时预览重新显示，开启则会把它们隐藏（不会删除磁盘文件）。
- **收藏（红心）**：左侧「♥ 收藏」是特殊颜色的一项，单独显示所有收藏的图像。点任意缩略图**右上角的红心**即可收藏/取消收藏（红色实心 ♥ 为已收藏，空心 ♡ 为未收藏），收藏状态写入磁盘、跨重启保留；「♥ 收藏」后显示收藏总数。
- **文件夹分类 / 如何移动图像**：窗口左侧列出文件夹，可一键新建/删除。先把图像归入某个文件夹：点左下角「+ 新建文件夹」输入名字 → 在目标记录右上角的「移动到」下拉框中选择该文件夹即可。新生成的图归入当前选中的文件夹（默认「默认」）。删除文件夹不会删除图像，其中的记录会移回「默认」。「全部」可查看所有记录。
- **精选图自动物理归档（重要）**：凡是被移入「默认」以外的文件夹、或被红心收藏的图像，都算你挑出来要保留的图。后端会把它们的**完整原图真实复制**到 `ComfyUI/output/TimeImageGallery/kept/<文件夹名>/`（收藏的另存一份到 `kept/__favorites__/`），按分类分好目录，可直接在本机打开查看。这些副本独立于 ComfyUI 生成的默认 output，你清理掉默认 output 的图也不会影响它们；放大查看时会自动使用保留副本，所以默认图删掉后大图照样能开。一张图可同时存在于文件夹目录和收藏目录；当图像移回「默认」、取消收藏或删除记录时，对应的保留副本会同步清理。
- **存储总路径可切换**：窗口左下角「存储路径」输入框显示当前根目录，默认是 `ComfyUI/output/TimeImageGallery/`。填入任意**绝对路径**后点「应用路径」（或回车）即可切换，之后新建的文件夹、记录、缩略图和精选归档都写到新目录下；点「恢复默认」回到默认位置。切换**不会自动搬运旧目录的文件**，请自行把原来的文件夹移动到新目录。配置保存在 ComfyUI 的 `user/time_image_gallery_root.json`，重启后仍生效。
- **记录落在磁盘**：记录与缩略图保存在当前根目录下（记录 `index.json`、缩略图 `thumbs/`、精选副本 `kept/`）。缩略图是 PIL 在后台生成的真实 JPG 小图，通过图像库自带的读取接口加载，因此根目录即使不在 ComfyUI 的 output 下也能正常显示；**重启 ComfyUI、换浏览器都还在**，原图被清理也能看预览。
- 最多保留最近 80 次生成，超出自动淘汰最旧的（同时清理其缩略图与保留副本）；窗口内可一键清空、可删除单次记录（删除时同步清理该记录的保留副本）。
- 经典画布与 Nodes 2.0 行为一致；界面文字默认中文，专业术语（如 Samplers / KSampler）保留英文。需要英文界面可在浏览器控制台执行 `localStorage.setItem("TimeImage.ImageGallery.Lang","en")` 后刷新。

> **会影响 ComfyUI 渲染时间吗？** 不会。该功能不注册任何节点、不参与图像生成：只在执行结束时发一次很小的 HTTP 请求，缩略图由后端在独立线程里用 PIL 缩小生成（不占 GPU、不在渲染主流程中）。前端仅是几个轻量事件监听，对画布与出图速度没有可感知影响。采样器耗时由前端在节点执行切换时打点（如 `KSampler`、`KSamplerAdvanced` 等含 sampler 的节点），可能与后端日志有毫秒级误差。

## License

专有个人使用许可，见 [`LICENSE`](LICENSE)。全部为原创代码，未捆绑第三方代码或模型权重；允许自由安装使用、创作图像可商用，但未经书面许可不得修改后重新分发或以其他名称发布。

---

# English

Time image is a small pack of **eighteen ComfyUI nodes** (current version **2.8.0**). All nodes share a default green palette, which can still be changed per node on the canvas. The nodes are described in order below: prompt, images and resolution; image-and-mask alignment; aspect-preserving image scale; null-safe image gate; panorama viewer; cache cleaner; AI edit compositing and its v2/v3; a completion chime; a text label; an image-exists BOOLEAN check; a null-safe batch image node; a random seed node; a display-any node; an image compare node; a multi-image layout node; and a result-only multi-image compare node.

| Order | Node | What it is for |
| --- | --- | --- |
| 1 | **Time・Prompt + Images + Resolution** (Chinese UI: Time・提示词 + 图像 + 分辨率) | Write a prompt, add reference images, and set the output size. |
| 2 | **Time・Res Fixer (Img/Mask)** | Align an existing image and an optional mask to dimensions divisible by a chosen multiple. |
| 3 | **Time・Panorama Viewer** (Chinese UI: Time・全景图查看器) | Inspect a panorama and output the current camera view or a selected multi-view perspective. |
| 4 | **Time・Cache Cleaner** (Chinese UI: Time・缓存清理器) | Clear model or node execution caches after the workflow finishes. |
| 5 | **Time・Offset Repair** (Chinese UI: Time・偏移修复) | Align the effect image with the original: edited areas keep effect-image colours, background uses the original. An "Effect protection zone" forces white areas to use the effect image; everything else stays automatic. |
| 5b | **Time・Offset Repair v2** (Chinese UI: Time・偏移修复 v2) | Generic Klein-style compositing: two-pass alignment, optical flow, local adaptive change detection. An "Effect protection zone" forces white areas to use the effect image and unions with the automatic result; plus background colour matching and Poisson blending. Not limited to clothing. |
| 5c | **Offset Repair v3** (Chinese UI: 偏移修复 v3) | Fast repair of pixel and colour shift: SIFT alignment + structure difference + LAB colour match. Tone-drift areas keep original colours; real edits use generated content. No mask input, three parameters, fastest. |
| 6 | **Time・Play Sound** (Chinese UI: Time・播放声音) | Play an adjustable-volume completion chime when the workflow reaches this node. |
| 7 | **Time・Text Label** (Chinese UI: Time・文字标签) | Show text on the canvas; double-click to edit and right-click to set its size and color. |
| 8 | **Time・Image Exists** (Chinese UI: Time・存在布尔) | Report whether an IMAGE input has content as a BOOLEAN and pass the image through. |
| 9 | **Time・空值安全批量图像** (node type `TimeCharStudioImageBatch`, moved from the Time CharStudio pack; re-add this node in old workflows) | Batch up to six image inputs, skipping disconnected or empty lanes; returns null when all are empty. Useful for merging the six workbench outputs. |
| 10 | **Time・Random Seed** | Output one reusable seed. Use the generation-control dropdown for fixed/increment/decrement/randomize, or press `🎲 Manual Random Seed` to roll a new one. |
| 11 | **Time・Display Any** | Show any connected value as text on the node, handy for debugging wires. |
| 12 | **Time・Image Compare** | Compare two connected images with a draggable slider or side by side in the classic canvas; Nodes 2.0 shows a compact notice. |
| 13 | **Time・Multi Image Layout** | Arrange images horizontally with height alignment by default; width alignment and original size are also available. Sockets appear one by one, with per-image captions and shared font/size/background/gap. |
| 14 | **Time・Multi Image Compare** | Result-only viewer: takes the IMAGE from Multi Image Layout and shows it with ComfyUI's native preview. |

These nodes do not download models or model weights. The image compositing node uses OpenCV, which is already available in this ComfyUI environment. If you move it to an installation without OpenCV, install `opencv-python` in that ComfyUI Python environment.

## Installation

1. Search **Time image** in ComfyUI Manager and install it. You can also use **Install via Git URL** with `https://github.com/shiguanggougouo/Time-image`, or run `comfy node registry-install time-image` from the command line.
2. **Restart ComfyUI**: the front-end extension and the English/Chinese translations are only loaded on startup.

Manual install: put the `Time-image` folder in `ComfyUI/custom_nodes/`, then start ComfyUI.

## 1. Time・Prompt + Images + Resolution

![The prompt, images and resolution node](docs/prompt-image-resolution.png)

This node keeps the prompt, reference images and target width/height together. By default only the prompt is visible; tick **Images** or **Resolution** to reveal the corresponding settings.

When you save a workflow, the Images and Resolution switches, the maximum-edge limit, Use Image 1 resolution, and each image's enabled state are saved with it and restored when you return to that workflow.

### Your first workflow in four steps

1. **Write the prompt:** type in the prompt box. Import images first, then type `@` to pick one; a `<Picture N>` marker with a thumbnail is inserted. Typing `@图1` or `@图像1` is converted to the same marker automatically.
2. **Add reference images (optional):** enable **Images**, press `+` or drag files onto the node — up to 10. Each image can be enabled or disabled on its own. Use the **Replace Image 1**, **Replace Image 2**, … buttons to swap an image, the `×` on a thumbnail to delete it, and click a thumbnail to enlarge it. The Chinese UI shows **替换图1** and so on.
3. **Set the size (optional):** enable **Resolution**, then select **Aspect Ratio**, **Custom Size** or **Megapixels**. Aspect Ratio includes `2:1` and `1:2`, with an edge-pixel setting; Custom Size lets you enter width and height directly. Alignment can be `OFF`, 8, 16, 32 or 64.
4. **Wire inputs and outputs:** with **Images** enabled, the left side of the node shows `image_1`, `image_2`, … inputs. The number of inputs matches the number of visible image boxes, including the final `+` empty box. Connecting an external image to a socket makes it control the matching `image_N` output and overrides the internal image at that index; the controlled box gets a yellow border and its “Replace Image N” button becomes a yellow “Connected” label. Connect `width` / `height` to any size input, `prompt` to a text encoder (for example CLIP Text Encode), and `image_1`, `image_2`, … to the image inputs of your model.

### Image options

- Files are uploaded through ComfyUI into `ComfyUI/input/time_image/` — no manual copying, no external services.
- The checkbox next to each image decides whether it is output; disabling one does not renumber the others.
- With **Limit image max edge** enabled, pick a maximum edge in pixels. Only oversized images are shrunk; small ones are never enlarged.
- **Align all images to multiple of** snaps every enabled input image to `OFF`, 8, 16, 32 or 64.
- Image input sockets follow the number of image boxes, including the `+` empty box; one box means one input socket.
- A connected external image on `image_N` overrides the internal image at that index, so output `image_N` is the external image. The box gets a yellow border and its “Replace Image N” button becomes a yellow “Connected” label.
- Output sockets appear as images or external inputs are added (up to `image_10`). A disabled image still keeps its slot, and that output is empty.

### Resolution options

- **Side pixels:** enter the edge length and choose whether it is the shortest or longest edge; the other edge follows the aspect ratio. Presets are available, or type any value from 64 to 16384.
- **Megapixels:** enter a megapixel target; the node derives width and height from the aspect ratio.
- **Custom size:** enter width and height in pixels; the selected alignment still applies to the final dimensions.
- **Align to multiple:** `OFF`, 8, 16, 32 or 64. `OFF` rounds to whole pixels; a number rounds both dimensions to that multiple.
- **Use Image 1 resolution:** shown only when both **Images** and **Resolution** are enabled. It uses the first image's size (including an external image connected to image 1) instead of a custom resolution; image 1 must be imported or connected first.
- The green result line shows the final MP and size live, e.g. `1.05 MP · 1024 × 1024`. With **Resolution** off, the output is `1024 × 1024`.

> `<Picture N>` is a text marker in the prompt; it does not attach the image to the model automatically. For image editing or multi-image models, also connect the matching `image_N` output.

### Outputs

| Output | Type | Notes |
| --- | --- | --- |
| `width`, `height` (`宽度`, `高度` in the Chinese UI) | `INT` | Final width and height. |
| `prompt` (`提示词`) | `STRING` | Image references are emitted as `<Picture N>`. |
| `image_1` … `image_10` (`图像 1` … `图像 10`) | `IMAGE` | Shown dynamically to match imported images; numbering follows the thumbnail order. |

## 2. Time・Res Fixer (Img/Mask)

![Res Fixer image and mask alignment example](docs/res-fixer-workflow.jpg)

Use it when an existing image must meet a model's dimension-multiple requirement. A mask is optional; the node applies the same scaling, cropping and padding positions to both.

### Steps

1. Connect the image to `image`.
2. Connect a mask to `mask` if you have one; the node also works without a mask.
3. Choose the alignment multiple (`2, 4, 8, 14, 16, 28, 32, 64, 128, 256, 512`), a fit mode and an image resampling method.
4. Connect the `image` and `mask` outputs to the next nodes; `width` and `height` can go to any size input.

The aligned canvas rounds width and height **up** to the chosen multiple. For example, `1801 × 1011` aligned to 32 becomes `1824 × 1024`. This node aligns; it is not meant to shrink a canvas to a target size.

### Fit modes

| `fit` | Effect |
| --- | --- |
| `smart_fill` (default) | Proportional fit; remaining space is filled with mirrored content, so there are no black bars. |
| `letterbox` | Proportional fit; centered black padding. |
| `crop` | Proportional upscale with a center crop; edge content may be lost. |
| `fill` | Direct stretch to the target size; the aspect ratio may change. |

Images can use `lanczos`, `bicubic`, `hamming`, `bilinear`, `box` or `nearest` resampling. Masks always use nearest-neighbour so their edges stay sharp. With no mask connected, the `mask` output is an empty (all-zero) mask.

Common picks: `8` or `64` for SD / SDXL latents, `14` or `28` for patch-14 style models; `lanczos` + `smart_fill` is a good general default.

### Outputs

| Output | Type | Notes |
| --- | --- | --- |
| `image` | `IMAGE` | The aligned image. |
| `mask` | `MASK` | The mask aligned with the image; empty when no mask is connected. |
| `width`, `height` | `INT` | The aligned canvas width and height. |

## 3. Time・Panorama Viewer

![Panorama viewer: drag to rotate, scroll to zoom, and four perspective previews](docs/panorama-viewer.jpg)

Connect an equirectangular panorama to `Panorama image` and run the workflow. Drag the preview to rotate and scroll to zoom. The image output returns a perspective crop of the current viewer angle.

Enable **Multi-view** to show Front, Right, Back and Left preview cards. Select a card and run the workflow to send that perspective to the image output. With the switch off, the output uses the current viewer angle. The output is 1024 pixels on its long edge and follows the viewer aspect ratio. Batches receive the same selected view.

The viewer is designed for common **2:1 equirectangular panoramas**. Other ratios are projected as well, but may look incorrect.

### Output

| Output | Type | Notes |
| --- | --- | --- |
| `Image` (`image`) | `IMAGE` | The current or selected perspective view. |

## 4. Time・Cache Cleaner

Add this node to a workflow and queue it. Cleanup is scheduled for after the whole workflow finishes, so models are not unloaded while sampling or other nodes still need them.

- **Clear model cache:** unloads ComfyUI-managed models and frees their VRAM. They must be loaded again when next used. Off by default, which suits workflows that repeatedly use the same models.
- **Clear execution cache:** clears cached node execution results, runs Python garbage collection, and empties unused PyTorch device-memory cache. With the model switch off, loaded models stay resident; cached node results are cleared, so some nodes may need to run again on the next prompt.
- If both switches are off, no cleanup is scheduled. To keep fixed models loaded while clearing execution results, enable only **Clear execution cache**.

### Output

| Output | Type | Notes |
| --- | --- | --- |
| `Status` (`status`) | `STRING` | The status of the scheduled cache cleanup. |

## 5. Time・Offset Repair

Use this node when an AI-edited image keeps roughly the same composition as the original but also changed the background color. The rule is simple: **background keeps the original colors, edited areas keep the edited image's own colors**. Best for cases where you already know the edit region and want the background restored exactly.

### Steps

> Both image inputs are optional now: with only one connected, that image is passed through with an empty change mask; with neither connected, the node returns a 1x1 blank image and mask so it can stay in a workflow while you debug.

1. Connect the AI result (effect image) to **Effect image** (the first image input).
2. Connect the untouched image to **Original image** (the second image input).
3. To force certain areas to use the effect image, connect the **Effect protection zone**: white forcibly uses the effect image and is **unioned** with the automatic result. Areas without a mask keep normal automatic detection. Black does not mean "exclude" — it simply leaves the decision to auto detection.
4. Set **Mask edge feather (px)** to soften the Effect protection zone edge. It now uses a **Gaussian halo with a morphological solid core**: the value is the approximate transition width and the protected interior stays at full strength. It **only applies when a protection zone is connected and has no effect when disconnected**. Ranges `0`–`256`, defaults to `80`; `0` is a hard edge. Existing workflows still storing `0` need the value changed manually, or add a fresh node.
5. Send **Composited image** to the next node. Optionally inspect **Change mask**.

Internally the node aligns and resizes the images, takes the original for the background and the edited image's own colors for the edit region. Color statistics never affect the final output, so edited areas such as clothing are not pulled toward the background tone. Automatic change detection applies a light dilation and Gaussian feather for naturally soft edges; since 2.11.1 a small low-pass, morphology pass and tiny-island filtering suppress uneven speckles on hair/lace/water textures. The overall compositing algorithm is still the earliest one (no per-component hole filling); only the renamed inputs, the Effect protection zone and its upgraded feather are kept. Use v2 for stronger general-purpose processing and hole filling.

### Outputs

| Output | Type | Notes |
| --- | --- | --- |
| `Composited image` (`composited_image`) | `IMAGE` | Edited areas from the edited image, background from the original. |
| `Change mask` (`change_mask`) | `MASK` | A soft mask showing where the edited image is actually used. |

## 5b. Time・Offset Repair v2

v2 follows the [Klein Edit Composite](https://github.com/supermansundies/comfyui-klein-edit-composite) pipeline and is now a **general-purpose edit compositor**, not a clothing-specific workaround. It combines an original image with an AI-edited image: similar areas keep the original, genuinely changed areas use the edit. Background swaps, object removal, object addition, outfit changes and local colour edits all fit.

Pipeline:

1. **Two-pass SIFT alignment**: blind alignment first, then re-lock onto stable background pixels so a large edit cannot distort the transform.
2. **DIS optical flow**: compensates residual local motion; optional forward/backward consistency can mark occluded areas.
3. **Change detection**: LAB Delta E plus Sobel structure difference, blending direct and flow-warped comparisons, with automatic MAD and local adaptive thresholds for both flat and textured regions.
4. **Mask cleanup**: close small gaps, fill interior holes, prune tiny islands, optional percentage grow, and bleed the mask into warped border regions to avoid black edges.
5. **Effect protection zone**: connect a MASK; white forcibly uses the effect image and is **unioned** with the automatic result. Areas without a mask keep automatic detection. The zone is never erased by SIFT validity or shrunk by cleanup. With no mask connected the node is fully automatic.
6. **Colour and blending**: Reinhard colour matching samples only unchanged background pixels, with adjustable strength. Feathered alpha blending is the default; optional Poisson edge blending improves boundary lighting.

Common settings:

- `Diff threshold` defaults to -1 (auto MAD). Lower is more sensitive; higher is more conservative.
- `Flow quality` defaults to Medium; Fast and Ultrafast are available.
- `Mask feather` defaults to 2% of the diagonal; `Mask grow` defaults to 0%, raise it only when more edge coverage is needed.
- `Colour match strength` defaults to 1.0. Set it to 0 if edited areas should keep their own colours exactly.
- `Poisson edge blend` is off by default; enable it when illumination changes across the boundary.

> Use the original node if you only want a strict background restore with the rest automatic. Use v2 for general compositing, controllable masks and colour/lighting transitions.

## 5c. Time・Offset Repair v3

v3 reduces offset repair to its essence: it fixes two kinds of shift, has **only one parameter, no mask input**, and is the fastest of the three versions.

- **Pixel shift**: SIFT registers the generated image to the original; areas the transform cannot cover always keep the original, so no black borders or ghosting.
- **Colour shift**: repaired unconditionally. Wherever the structure is unchanged, the original content is kept outright — no threshold, no exception, however large the colour or brightness difference.
- **Real edits**: edge-structure difference identifies genuine content changes, with the split **computed automatically** (no manual threshold), so outfit / shape changes keep the generated image's content and colours.

Pipeline: analysis resolution capped at 1536px → SIFT homography → automatic structure-difference split (adaptive thresholding on non-zero differences, clamped to a proven range so exposure noise cannot become an edit) → morphology and small-island cleanup → Gaussian halo with a solid core → alpha composite between original and generated. Structurally unchanged areas keep the original directly; colour repair needs no threshold.

Parameters (hover for meaning and suggestions):

- `Mask feather (%)` defaults to **2.0%** of the image diagonal: naturally soft edges; `0` means a hard edge.

> **Speed**: no optical flow, all OpenCV-native operations. About **1.2 s** for 1536×2048 (v2 is about 8 s). Just two image inputs and one parameter.
>
> Existing workflows may still show the removed `Colour threshold (DeltaE)` or `Structure threshold` slots; add a fresh v3 node. Colour shifts are always repaired automatically and the edit split is now computed for you.

> Which one to use: original for strict background restore with automatic detection; v2 for general compositing with controllable masks and lighting transitions; v3 for fast, simple pixel/colour-shift repair.

## 6. Time・Play Sound

Connect the final image, such as the `images` output of **Save Image**, to **Trigger image**. When the workflow reaches this node, the ComfyUI browser plays a short, bright chime. Adjust its loudness with the **Volume** slider.

## 7. Time・Text Label

![Text label: canvas caption with its edit dialog](docs/text-label.png)

This is a canvas-only label with no inputs, outputs, or execution logic. Double-click the text to edit it (line breaks are supported). Right-click the node and choose **Text properties…** to adjust the font size and text color. The text and style are saved with the workflow. The label works in both the LiteGraph canvas and the Nodes 2.0 Vue renderer.

## 8. Time・Image Exists

![Image Exists node: True with an image, False without one; the pack shares a green palette](docs/image-exists.png)

A lightweight "does it exist?" check: connect an image to **Image** and the **Boolean** output reports `True` (yes) when an image is present and `False` (no) when it is not. The image is also passed straight through to the **Image** output, so you can keep wiring it downstream while branching on the boolean.

- The **Image** input is optional: leaving it unconnected, receiving an empty value from an upstream node (for example a disabled `image_N` output), or receiving an empty tensor all produce `False` without an error.
- By default only presence is checked. Enable **Blank image counts as empty** to also treat an all-zero (pure black / fully transparent) frame as `False`.
- When there is no image, the image output returns a 1x1 blank frame so downstream nodes never receive `None`; the boolean output always carries the actual result.

Typical use: feed the boolean into a switch or condition node to tell whether a branch actually received an image.

### Outputs

| Output | Type | Notes |
| --- | --- | --- |
| `Image` (`image`) | `IMAGE` | The input image unchanged; a 1x1 blank frame when no image is present. |
| `Boolean` (`boolean`) | `BOOLEAN` | `True` when the image has content, `False` otherwise. |

## 9. Time・Random Seed

A standalone seed node so one value can drive every sampler in the graph.

- **Seed**: the current seed; new nodes default to **1**. The adjacent **Control** dropdown uses ComfyUI's native mechanism: `fixed`, `increment`, `decrement`, `randomize`. New nodes default to **`fixed`**, so the value stays put until you press the button. Whether it reads "control before generate" or "control after generate" follows ComfyUI's global widget-control-mode setting.
- **🎲 Manual Random Seed** button: roll a fresh seed immediately, without running the workflow.
- **Output `Seed`**: an `INT` you can wire into any sampler's seed / noise_seed input.

## 10. Time・Display Any

Show the value on any wire as text on the node, useful for debugging.

- **Input**: wildcard type — accepts `INT`, `FLOAT`, `STRING`, images, or anything else.
- After a run, the node body shows the value as text: numbers and strings as-is; images as size and dtype (small tensors include a numeric preview); lists and dictionaries as a summary.
- No computation output; it is a terminal display node.

## 11. Time・Image Compare

Compare two images directly on the node, **without running the workflow** — as soon as the upstream node has a preview (for example a loaded image, or an already-executed preview node), connecting it shows the comparison immediately.

- **Image A / Image B**: two optional `IMAGE` inputs.
- **Slider mode** (default): image A fills the box, image B is revealed from the right; drag left/right on the image to move the divider. Right-click the node to switch to side-by-side view or reset the slider.
- **Side-by-side mode**: one image on each half with a divider, labelled A / B.
- Right-click menu: `Switch to slider / side-by-side`, `Reset slider`.
- **Canvas support**: the classic canvas supports slider, side-by-side and slider-on-hover. Nodes 2.0 shows a compact notice; use the classic canvas for the full interaction.
- No computation output; it is a display node. While the upstream has no image it shows a hint.

> Note: if the upstream is a chain such as KSampler → VAE Decode that only produces an image when executed, any image compare node needs one run first. That is determined by the data source, not the ComfyUI version.

## 12. Time・Multi Image Layout

This is the "middle" node: all image connections and typography settings live here. It arranges connected images in a **single horizontal row**, with a separate caption under each image. **Align height** (default) scales every image proportionally to one height; choose **Align width** to scale to one width, or **Original size** to keep every image untouched. Image sockets are revealed one by one — the node starts with one socket, and connecting it shows the next.

### Inputs and settings

- **Image 1 … Image 12**: `IMAGE` inputs, filled left to right; gaps are skipped. Only “the last connected socket + 1” is visible.
- **Caption 1 … 12**: one caption field per image, revealed with its socket. Blank captions fall back to `#1`, `#2`… Long captions get an ellipsis.
- **Font**: one shared font, default **Microsoft YaHei**; options are `Auto`, `Arial`, `Microsoft YaHei`, `SimHei`, `SimSun` and `DejaVuSans`.
- **Font size**: one shared size, default 28, range 12–96.
- **Background colour**: one colour for the whole strip, default pure white `#FFFFFF`. Accepts `#RRGGBB`, `#RGB` and names such as `white`, `black`, `gray`. Text colour flips automatically for readability.
- **Image gap**: blank space between neighbouring images, default 16 px, range 0–256.
- **Alignment**: **Align height** (default) scales all images proportionally to one height; **Align width** scales them to one width; **Original size** keeps each image's original width and height and centres it vertically.

### Output

| Output | Type | Content |
| --- | --- | --- |
| `Comparison image` | `IMAGE` | The finished horizontal strip; connect it to Multi Image Compare, Save Image, or any other image node. |

> Images are resized only when an alignment mode requires it; select **Original size** for no scaling at all. Building the strip needs one workflow run. The result is an ordinary `IMAGE` and the node never grows endlessly.

## 13. Time・Multi Image Compare

This is the result-only terminal node. It no longer exposes twelve image inputs or a pile of widgets. Connect one `IMAGE` from **Time・Multi Image Layout** and ComfyUI's native image preview shows the result.

- One required input: **Comparison image** (`IMAGE`).
- No widgets, no right-click parameters, no custom canvas painting.
- Uses ComfyUI's native image preview in both the classic canvas and Nodes 2.0, with identical behaviour.
- No computation output; display only.

## 14. Floating image gallery button (T)

This is a global feature, **not a node**. After enabling **Show Image Gallery Button** in Settings (off by default), a round **T** button appears on the canvas; it disappears when the setting is off.

- **The button is draggable**: drag the T button anywhere and its position is remembered; a plain click (without dragging) opens the window.
- Clicking it opens a large window grouping generated images per run. Click any thumbnail to enlarge it; both the enlarged view and each group's header show that run's **total time** and **the execution time of every sampler**, plus timestamp, filename and **resolution** (the real width/height captured when the record was created, still shown after the source image is cleaned).
- **The enlarged image can be panned and zoomed**: scroll to zoom around the cursor, drag the image to pan, double-click to reset to fit, and click empty space or press `Esc` to close. The current zoom ratio is shown at the bottom.
- **Preview images are not recorded**: by default only "Save Image" outputs are collected; temporary "Preview Image" outputs (marked `type=temp` in ComfyUI) are skipped so intermediate previews don't flood the gallery. To record previews too, turn off **Exclude preview-image nodes** in Settings; turning it off also reveals temp previews already stored in old records, while turning it on hides them again (nothing is deleted from disk).
- **Favourites (red heart)**: the special-coloured "♥ Favourites" entry on the left shows all favourited images. Click the **heart at a thumbnail's top-right** to add/remove a favourite (solid red ♥ = favourited, hollow ♡ = not); favourites are stored on disk and survive restarts, and the "♥ Favourites" row shows the total count.
- **Folder classification / how to move an image**: the left side lists folders you can create/delete with one click. To file a run into a folder, click "+ New folder" at the bottom-left and enter a name, then pick that folder from the "Move to" dropdown at the top-right of the run. New generations go into the currently selected folder ("Default" by default). Deleting a folder keeps its images and moves its runs back to "Default". "All" shows every run.
- **Selected images are physically archived (important)**: any image moved into a non-default folder, or favourited with the red heart, counts as one you picked to keep. The backend copies its **full-resolution original** into `ComfyUI/output/TimeImageGallery/kept/<folder>/` (favourites also get a separate copy in `kept/__favorites__/`), sorted into directories you can open locally. These copies are independent of ComfyUI's default output, so deleting the default output images leaves them intact; the enlarged view automatically uses the kept copy, so the large image still opens after the default file is deleted. One image can live in both a folder directory and the favourites directory; moving it back to "Default", unfavouriting, or deleting the run removes the corresponding kept copies.
- **The storage root can be changed**: the "Storage path" box at the bottom-left shows the current root (default `ComfyUI/output/TimeImageGallery/`). Type any **absolute path** and click "Apply" (or press Enter) to switch; new folders, records, thumbnails and kept archives are then written under the new root. "Default" restores the original location. Switching **does not move old files** — move them yourself. The choice is saved in ComfyUI's `user/time_image_gallery_root.json` and survives restarts.
- **Records live on disk**: records and thumbnails live under the current root (records in `index.json`, thumbnails in `thumbs/`, kept copies in `kept/`). Thumbnails are real JPGs generated by PIL in a background thread and served by the gallery's own file endpoint, so they display correctly even when the root is outside ComfyUI's output directory; they **survive a ComfyUI restart and work in any browser**, load fast, and remain viewable even after the source image was cleaned.
- The most recent 80 runs are kept; older ones are pruned automatically (their thumbnails and kept copies are removed too). The window offers one-click Clear and per-run delete (which also removes that run's kept copies).
- Behaves identically in the classic canvas and Nodes 2.0; UI text defaults to Chinese while technical terms (Samplers / KSampler) stay in English. For English UI, run `localStorage.setItem("TimeImage.ImageGallery.Lang","en")` in the browser console and refresh.

> **Does it affect ComfyUI rendering time?** No. It registers no nodes and takes no part in generation: at the end of a run it sends one tiny HTTP request, and thumbnails are produced by the backend in a separate thread with PIL (no GPU, outside the render path). The front-end only has a few lightweight event listeners, with no perceptible effect on canvas or generation speed. Sampler times are measured in the front end at node-execution switches (nodes whose class contains "sampler", e.g. `KSampler`, `KSamplerAdvanced`) and may differ from backend logs by milliseconds.

## License

Proprietary personal-use license — see [`LICENSE`](LICENSE). This package contains only original code, with no third-party code or model weights bundled. Installation and use are free, and images made with it may be used commercially, but modifying and redistributing it or publishing it under another name without written permission is prohibited.
