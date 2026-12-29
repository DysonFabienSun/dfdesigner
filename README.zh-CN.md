# DFDesigner

<img src="assets/icon/dfdesigner-256.svg" alt="DFDesigner 图标" width="72">

[English](README.md) · **简体中文**

**DFDesigner，简称 DFD（或 `dfd`），是一款 Windows 应用，用来查看编程智能体为你制作的设计稿。** 智能体给出选项，你点选喜欢的，它再读取你的选择。

![DFDesigner 显示两个设计问题，每个问题已选中一个选项](assets/readme/viewer.zh-CN.png)

1. 让智能体设计点什么，例如：“用 DFD 给我出三种卡片布局。”
2. 选项会在 DFD 中打开。点击即可选择，右键点击表示都不合适。
3. 在对话中回复 `picks`，智能体就会读取你的选择并继续。

**点击并不等于提交。** 选择会自动保存，但要等你在对话中回复，智能体才会行动。有三种回答方式：

- **点选后回复 `picks`。**
- **直接打字：** `Q1b Q2a`，或者用自己的话说。
- **两者结合：** `picks，不过 Q2 再深一点`。如果两者不一致，以打字的内容为准。

DFD 还能显示图片、GIF 和视频，并按项目整理每一轮设计稿，方便随时回看。

## 让智能体帮你安装

把这句话发给你电脑上的编程智能体，例如 Codex 或 Claude Code：

> 从 https://github.com/DysonFabienSun/dfdesigner 安装 DFD，然后一步步教我怎么用。

凡是提到 DFDesigner 的地方，都可以写成 DFD（或 `dfd`）。

想用 zip，或者没有安装 Git？从[最新版本](https://github.com/DysonFabienSun/dfdesigner/releases/latest)下载 zip，解压后用智能体打开这个文件夹，对它说“安装 DFD，然后一步步教我怎么用”。

智能体会先问几个问题，例如使用哪种界面语言、数据保存在哪里，然后检查电脑环境并打开应用，最后显示一份可以边看边试的入门指南。添加技能、快捷方式或全局命令之前，它都会先问过你。

**需要：** Windows 11、[Node.js 24](https://nodejs.org)、PowerShell 7、WebView2 运行时和 Microsoft Edge。Windows 11 通常自带后两项，智能体会逐一检查。

## 更新

把安装时的那句话再发给智能体一次，它会找到已有的 DFD，并询问是否更新。如果你已经自己下载了新的 zip，告诉它文件在哪里：

> 我把新版 DFD 的 zip 下载到了 `C:\path\to\zip`，用它更新我的 DFD。

设计稿、选择和设置都会保留。如果你改过 DFD 本身，智能体会尽量保留这些改动，与新版本冲突时会先问你。克隆的仓库会在原文件夹中更新。新的 zip 在自己的文件夹中运行，请把它放在长期保留的位置，旧文件夹之后可以删除。如果智能体找不到现有的 DFD，告诉它所在的文件夹即可。

## 它会在你的电脑上做什么

- 只在本机运行，也只接受来自本机的连接（`127.0.0.1`，端口 47800 和 47801）。
- 不会改动你的设计稿，只会在设计稿文件夹中写入你的选择（`selections.yaml`）和预览图（`.dfd/snapshots/`）。
- 应用自己的数据保存在 `%LOCALAPPDATA%\DFDesigner`，也可以另选文件夹。
- HTML 画板就是网页，可以运行脚本，因此请只打开你信任的画板。

## 在对话中可以说什么

| 说法 | 作用 |
|---|---|
| “用 DFD 给我出三种卡片布局” | 智能体制作画板并打开 |
| “用 DFD 显示这个文件夹” | 查看已有的设计稿、图片或视频 |
| `picks` | 智能体读取你的选择并继续 |
| `picks，不过 Q2 再深一点` | 同上，并补充修改要求，以对话中说的为准 |
| `picks D6` | 只读取画板 D6。有多个画板等你选择时，需要写明编号，例如 `picks D6 D7`，只回复 `picks` 无效 |
| `Q1b Q2a` | 不用点击，直接用字母回答 |
| `wip，卡片再宽一点` | 你还没决定。智能体会修改画板并保留你的选择，但暂时不会照着做 |
| “打开 DFD” | 重新打开窗口 |
| “打开 DFD 入门指南” | 打开简短的入门指南 |

## 命令

这些命令通常由智能体运行。请在 DFDesigner 文件夹中执行。

| 命令 | 作用 |
|---|---|
| `node bin/dfd.mjs show "C:\path\to\folder"` | 显示一个文件夹，或其中的某个文件 |
| `node bin/dfd.mjs show "C:\path\to\folder" --page` | 显示网页并保存版本 |
| `node bin/dfd.mjs open` | 打开应用；更新后运行会自动重启 |
| `node bin/dfd.mjs picks "C:\path\to\folder"` | 输出画板的最终答案 |
| `node bin/dfd.mjs stop` | 停止后台服务 |
| `node bin/dfd.mjs project` | 列出各项目的颜色和图标 |
| `node bin/dfd.mjs guide` | 打开入门指南 |
| `node bin/dfd.mjs language zh-CN` | 设置语言：`en`、`zh-CN` 或 `system`（跟随系统） |

如果想用 `dfd` 代替 `node bin/dfd.mjs`，运行一次 `npm link` 即可。

## 制作画板

一个装有设计内容的文件夹就是一份**设计稿**（英文文档中称为 pass）。放入 HTML 页面、图片、GIF 或视频，然后用上面的命令显示。需要提供选项时，从 `skills/dfdesigner/reference/` 复制一个模板：

- `board-questions.html`：问题自上而下排列。
- `board-preview.html`：提供一个大预览区，内容随当前选项变化。

每个选项是一个按钮，带有问题编号和选项字母。`data-rec` 用来标记默认选项：

```html
<button data-q="Q1" data-opt="a">堆叠</button>
<button data-q="Q1" data-opt="b" data-rec>分栏</button>
```

选择会保存在画板同目录的 `selections.yaml` 中。未改动的问题保留默认选项；如果你在对话中另有说明，以对话为准。

还可以通过 `pass.yaml` 设置标题和顺序，并让标题栏指向成品文件所在的文件夹：

```yaml
title: 布局研究
files: ../finished
items:
  - file: board.html
    title: 构图
  - file: palette.png
```

标题栏展开或收起时，都可以使用**打开文件夹**和**复制文件夹路径**。设置了 `files` 时，两个按钮都指向该文件夹，否则指向设计稿文件夹。[技能文件](skills/dfdesigner/SKILL.md)介绍如何交付成品，完整说明见 [SPEC.md](SPEC.md)。这两份文档为英文。

**复制画板**会把 HTML 画板复制到剪贴板，按 Ctrl+V 即可粘贴到聊天、邮件或文件夹中，不会上传。选择 **HTML 文件**会得到一个保留交互、可在任何浏览器中打开的文件，选择 **PNG** 会得到整个画板的图片，选择 **PDF** 会得到保留文字和链接的分页文档，适合发给 AI。三种副本都保留当前版本、主题、已保存的 picks，以及画板记住的选择（例如语言）。DFDesigner 也会保留这个文件，点击**在资源管理器中显示**即可找到。

将 HTML 文件拖入窗口，文件会作为临时网页出现在**最近**顶部。点击卡片即可打开，右键点击可找到文件或移除条目。

## 查看网页

网页更新后，继续显示同一个文件夹。文件夹需要有且只有一个 HTML 文件。第一次显示时加上 `--page`，也可以右键点击画板，选择**设为网页**。

网页上方可切换铺满、手机、平板、笔记本和 16:9。选择固定尺寸后，网页四周会显示细边框。点击**旋转**可交换宽高。用版本箭头或 `[`、`]` 切换版本，或打开**与最新版本对比**并拖动滑块。旧版本会显示当时保存的选项，只能查看。

点击齿轮，在**画板工具**中可以隐藏屏幕尺寸或版本历史控件。隐藏后，仍会保存新版本。

更新当前打开的画板或网页时，会保留滚动位置和查看设置。

## 设置

点击应用标题旁的齿轮打开设置。语言可以选择跟随系统、English 或简体中文，主题可以选择跟随系统、深色或浅色。初始主题为深色，标题栏颜色将在下次打开窗口时更新。

最近最多列出 20 份设计稿。在设置中或拖动底部手柄，可以选择同时显示 1 到 20 份。在“全部”中给画板加星标，或在“最近”中点击图钉，即可置顶画板。置顶的画板不计入这 20 份。卡片带有淡淡的项目色，项目图标下方有一枚银色图钉。当前画板的标题加粗，边框为银色，置顶时为白色。想稍后再看，可右键点击设计稿，选择**标为未读**，较早的设计稿会回到“最近”。点击**全部标为已读**可清除“新”“已更新”和“未读”标记。拖动面板分界线可调整侧边栏宽度。双击手柄恢复默认值，聚焦后也可使用方向键调整。

“全部”可以在“项目”和“动态”之间切换，“动态”按收到的先后列出设计稿，最新的在前。每个项目或日期先显示 8 份，点击展开按钮查看更多。按项目查看时，当前选中、带星标、新收到或已更新的设计稿始终显示。右键点击设计稿可标为未读、加星标、打开文件夹、重命名或隐藏。右键点击项目可重命名或选择颜色，改成已有项目的名称会合并到该项目。名称会保存在应用中，文件路径保持原样。

默认设置无需改动即可使用。如需调整，请把 `config.local.example.json` 复制为 `config.local.json`，只保留需要的项：

| 配置项 | 作用 |
|---|---|
| `dataDir` | DFDesigner 的数据保存位置 |
| `dfshell` | DFShell 程序的路径 |
| `browser` | Chromium 浏览器的路径，用于生成预览图和打开外部链接 |
| `roots` | 你的项目文件夹，用于侧边栏分组 |
| `port` | 应用使用的端口，默认为 47800，画板使用下一个端口 |

环境变量 `DFD_DATA_DIR`、`DFD_DFSHELL_PATH`、`DFD_BROWSER_PATH` 和 `DFD_PORT` 优先于该文件。修改前请先运行 `stop`，改完再运行 `open`。

如果要同时运行两份 DFDesigner，请为第二份单独设置 `port` 和 `dataDir`。

## 搭配使用

DFDesigner 可以单独使用。[DFDesign](https://github.com/DysonFabienSun/dfdesign) 是一套技能，让智能体按固定的步骤工作：先规划再动手，做完还会检查。两者搭配时，你在这里选好设计，智能体再把它写进计划。DFDesign 还有一些用于计划和检查的回复，例如 `ok`、`go` 和 `accept`。

## 写给智能体

用户要求安装或更新 DFD（或 `dfd`）时，先检查是否已经安装，方法见[安装向导](https://github.com/DysonFabienSun/dfdesigner/blob/main/release/ADAPT.md)的开头。如果已经安装，询问用户是更新还是两个都保留。克隆的仓库直接在原文件夹中更新，不需要第 1 步和第 2 步。

1. 询问安装位置。建议选择长期保留的文件夹，不要放在“下载”或临时文件夹中。
2. 运行 `git clone --depth 1 https://github.com/DysonFabienSun/dfdesigner.git "<文件夹>"`，所需文件都已包含在内。如果没有 Git，改为从[最新版本](https://github.com/DysonFabienSun/dfdesigner/releases/latest)下载 zip 并解压到该位置。
3. 阅读仓库中的 `release/ADAPT.md`（zip 中是 `ADAPT.md`），按其中的安装向导与用户一起完成设置，并使用用户的语言交流。

## 许可证

DFDesigner 采用 [MIT](LICENSE) 许可证。随附的 DFShell 采用 MIT 或 Apache-2.0 许可证，源代码和许可证文件都在 `dfshell/` 中。
