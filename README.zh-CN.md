<div align="center">

<img src="docs/images/banner.png" alt="CF Studio" width="880">

[![build](https://github.com/DawnMagnet/cf-studio/actions/workflows/build.yml/badge.svg)](https://github.com/DawnMagnet/cf-studio/actions/workflows/build.yml)
[![release](https://img.shields.io/github/v/release/DawnMagnet/cf-studio?color=3b82f6)](https://github.com/DawnMagnet/cf-studio/releases/latest)
![manifest](https://img.shields.io/badge/Chrome%20%2F%20Edge-MV3-18181b)
![userscript](https://img.shields.io/badge/Tampermonkey-userscript-18181b)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](LICENSE)

[English](README.md) · **简体中文**

[**安装油猴版**](https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@dist/cf-studio.user.js) · [下载扩展版](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio-extension.zip) · [反馈问题](https://github.com/DawnMagnet/cf-studio/issues)

</div>

![分屏做题与对照翻译](docs/images/workspace.png)

## ✨ 功能

| | |
| --- | --- |
| 🎨 **整站新界面** | 浅色 / 深色主题，保留 Rating 颜色 |
| 🧩 **分屏做题** | `Alt+E` 打开编辑器，`Alt+←/→` 无刷新切题，代码按题目和语言自动保存 |
| ⌨️ **编辑器** | CodeMirror + Tree-sitter 高亮，代码模板，字体 / 字号 / 行高 / 主题 / 连字开关 |
| ▶️ **运行与提交** | `Ctrl+Enter` 在 Codeforces 评测机上跑样例，`Ctrl+Shift+Enter` 提交并实时看结果 |
| 🌐 **翻译** | 原文 / 对照 / 译文，公式原样保留；微软（默认）、DeepL、自建 DeepLX、谷歌或 OpenAI 兼容接口 |
| 📋 **复制为 Markdown** | 题面或译文，公式保留为 TeX |
| 🔌 **cph-ng** | 发送题目到 VS Code，在 VS Code 里提交，连接状态一眼可见 |
| ⚡ **快** | 题目后台预加载、本地缓存、链接悬停预取 |
| 🔍 **命令面板** | `Ctrl+K` 输入 `4A`、比赛号或用户名直接跳转 |
| 🗣️ **12 种界面语言** | English · Deutsch · Español · Français · हिन्दी · Italiano · 日本語 · 한국어 · Português · Русский · 简体中文 · 繁體中文，顶栏和编辑器里都能切换 |

<table>
<tr>
<td width="50%"><img src="docs/images/problem.png" alt="题目页"><br><sub>题目页</sub></td>
<td width="50%"><img src="docs/images/contests.png" alt="比赛列表"><br><sub>比赛列表</sub></td>
</tr>
<tr>
<td><img src="docs/images/appearance.png" alt="编辑器外观"><br><sub>编辑器外观设置</sub></td>
<td><img src="docs/images/palette.png" alt="命令面板"><br><sub>命令面板</sub></td>
</tr>
</table>

## 📦 安装

**油猴版**：装好 [Tampermonkey](https://www.tampermonkey.net/) 后点 [安装链接](https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@dist/cf-studio.user.js)，之后自动更新。

**扩展版**（Chrome / Edge）：下载 [cf-studio-extension.zip](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio-extension.zip) 并解压，在 `chrome://extensions` 开启“开发者模式”，“加载已解压的扩展程序”选解压出的目录。

建议停用其他改造 Codeforces 页面的脚本（如 Codeforces Better），避免两者同时改页面。

## 🧱 代码模板

按题面自动识别**单样例**、**多样例**或**交互题**，并用对应的模板开题，支持 C++、C、Python、Java、Kotlin、Rust、Go、C#、JavaScript。

默认模板在 [`templates/`](templates)，随每次发版发布，已安装的版本会自动拉取新版。你自己为某语言某题型设置的模板（手写或链接 GitHub / Gist）优先。

## 🔌 搭配 cph-ng

可替代 Competitive Companion 和 CPH-NG Submit 两个扩展。

- 题目页和编辑器里点“发送到 cph-ng”下载题目与样例，比赛页可整场导入
- 在 CPH-NG 里点提交，会打开 Codeforces 提交页、填好代码并提交；认不出语言时只填代码
- 按钮上的小灯：已连接为绿色，未连接时按钮变灰

> [!WARNING]
> 建议把 VS Code 的 `cph-ng.companion.bindAddress` 设为 `127.0.0.1`。设为 `0.0.0.0` 时，局域网内的设备能连到路由器，从而用你的账号提交代码。

## 🛠️ 开发

```sh
npm install       # 同时下载语法高亮用的 Tree-sitter 解析器
npm run build     # dist/ 扩展版，dist-userscript/ 油猴版
npm run typecheck
npm run test:i18n # 检查每条界面文案都有全部语言
npm test          # 用本机 Edge 跑端到端测试，需要先准备 test/fixtures（见其中说明）
```

界面文案在 `src/locales/`，欢迎修正任何语言的译文。测试不会向 Codeforces 提交任何内容。

## ⚠️ 已知限制

- 提交和运行样例需要登录；目前只用模拟页面测过，**尚未在真实账号上验证**
- 译文尚未全部经过母语者校对
- 样例按文本比对（忽略行尾空格），特判题需自行判断
- PDF 题面不支持分屏；Codeforces 改版可能导致选择器失效
- 翻译时题面文字会发送给所选服务
- 不含任何 AI 解题功能；比赛中使用请以当场规则为准

## 📄 许可

[MIT](LICENSE)。功能思路参考 Codeforces Better 和 Leetify，代码独立编写。使用了 CodeMirror、KaTeX 和 Tree-sitter 及其语法解析器，各自遵循原许可证。本项目与 Codeforces 无隶属关系。
