# DFDesigner

<img src="assets/icon/dfdesigner-256.svg" alt="DFDesigner 图标" width="72" align="right">

[English](README.md) · **简体中文**

DFDesigner（简称 DFD）是一款 Windows 应用，方便你在本机查看编程智能体制作的设计稿。在画板上选好方案后，回到对话中回复 `picks`，智能体就会按你的选择继续。DFD 也能显示图片、GIF、视频和网页。

## 安装或更新

在 Windows 11 上，把这句话发给你的编程智能体。

> 从 https://github.com/DysonFabienSun/dfdesigner 安装 DFD，然后一步步教我怎么用。

智能体会检查 [Node.js 24](https://nodejs.org)、PowerShell 7、WebView2 运行时和 Microsoft Edge。如果已安装 DFD，智能体会询问是否更新。更新后，画板、选择和设置都会保留。

**没有 Git 也可以安装。** 下载[最新的 ZIP 安装包](https://github.com/DysonFabienSun/dfdesigner/releases/latest)，解压到长期保留的文件夹，用智能体打开该文件夹，让它安装或更新 DFD。

## 试用第一个画板

1. 对智能体说“用 DFD 给我看三种卡片布局”。
2. 从“最近”打开画板，或点击 Orca 中的画板链接。点击喜欢的布局，如果都不合适，就右键点击任一选项。
3. 选好后回复 `picks`。如果有多个画板等你选择，请写明编号，例如 `picks D6 D7`。

**点击只会在本机保存选择。** 智能体会等你回复后再行动。你也可以直接输入 `Q1B Q2A`，或补充要求，例如 `picks，不过 Q2 的颜色再深一点`。如有出入，以对话中的回复为准。

![画板上的两个设计问题，每个问题都已选中一个选项](assets/readme/viewer.zh-CN.png)

让智能体“打开 DFD 入门指南”，了解如何搜索画板、切换网页尺寸、对比版本，以及如何将画板复制为 HTML、PNG 或 PDF。

如果画板使用了通用图片预览，可用滚轮缩放，拖动图片查看细节，按住 H 对照参考图。点击 **Copy image（复制图片）** 即可复制完整原图。

## 本地文件

DFD 只接受来自本机的连接（`127.0.0.1`，默认端口为 47800 和 47801）。应用数据默认保存在 `%LOCALAPPDATA%\DFDesigner`。在设计稿文件夹中，DFD 只会写入 `selections.yaml` 和 `.dfd/snapshots/` 下的预览图。HTML 画板可以运行脚本，请只打开你信任的画板。

<details>
<summary>PowerShell 命令和配置</summary>

在 DFDesigner 文件夹中运行以下命令。如果已启用全局命令 `dfd`，可以用它代替 `node bin/dfd.mjs`。

| 操作 | 命令 |
|---|---|
| 打开查看器 | `node bin/dfd.mjs open` |
| 打开入门指南 | `node bin/dfd.mjs guide` |
| 显示画板 | `node bin/dfd.mjs show "C:\Designs\cards"` |
| 保存网页版本 | `node bin/dfd.mjs show "C:\Designs\website" --page` |
| 用 `show` 返回的 ID 获取链接 | `node bin/dfd.mjs link <id>` |
| 读取选择 | `node bin/dfd.mjs picks "C:\Designs\cards"` |

如需更改路径或端口，请先运行 `node bin/dfd.mjs stop`，参考[示例配置](config.local.example.json)编辑 `config.local.json`，只填写需要的配置项。改好后运行 `node bin/dfd.mjs open`。

</details>

## 写给智能体

1. 先按[安装向导](https://github.com/DysonFabienSun/dfdesigner/blob/main/release/ADAPT.md)检查是否已安装 DFD。如果已安装，询问用户是更新还是保留两份。更新克隆的仓库时，在原文件夹中操作。
2. 如需安装新副本，先与用户确认长期保留的文件夹。运行 `git clone --depth 1 https://github.com/DysonFabienSun/dfdesigner.git "<文件夹>"`，或将最新的 ZIP 安装包解压到该位置。
3. 按克隆仓库中的 `release/ADAPT.md` 或 ZIP 安装包中的 `ADAPT.md` 操作，全程使用用户的语言。

[智能体技能](skills/dfdesigner/SKILL.md) · [画板示例](skills/dfdesigner/reference/what-boards-can-do.md) · [功能说明](SPEC.md) · [可选的 DFDesign 技能](https://github.com/DysonFabienSun/dfdesign)

## 许可证

DFDesigner 采用 [MIT](LICENSE) 许可证。[DFShell](dfshell/) 采用 MIT 或 Apache-2.0 许可证。
