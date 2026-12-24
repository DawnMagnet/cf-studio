<div align="center">

<img src="docs/images/banner.png" alt="CF Studio" width="880">

[![build](https://github.com/DawnMagnet/cf-studio/actions/workflows/build.yml/badge.svg)](https://github.com/DawnMagnet/cf-studio/actions/workflows/build.yml)
[![release](https://img.shields.io/github/v/release/DawnMagnet/cf-studio?color=3b82f6)](https://github.com/DawnMagnet/cf-studio/releases/latest)
![manifest](https://img.shields.io/badge/Chrome%20%2F%20Edge-MV3-18181b)
![userscript](https://img.shields.io/badge/Tampermonkey-userscript-18181b)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](LICENSE)

**English** · [简体中文](README.zh-CN.md)

[**Install userscript**](https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@dist/cf-studio.user.js) · [Download extension](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio-extension.zip) · [Report an issue](https://github.com/DawnMagnet/cf-studio/issues)

</div>

![Split-screen solving with side-by-side translation](docs/images/workspace.png)

## ✨ Features

| | |
| --- | --- |
| 🎨 **New interface** | Light and dark themes; rating colours are kept |
| 🧩 **Split-screen solving** | `Alt+E` opens the editor, `Alt+←/→` switches problems without reloading, code is autosaved per problem and language |
| ⌨️ **Editor** | CodeMirror with Tree-sitter highlighting, templates, fonts, themes and a ligature switch |
| ▶️ **Run and submit** | `Ctrl+Enter` runs the samples on the Codeforces judge, `Ctrl+Shift+Enter` submits and shows the live verdict |
| 🌐 **Translation** | Original / side by side / translated, formulas intact; Microsoft (default), DeepL, your own DeepLX, Google or an OpenAI-compatible API |
| 📋 **Copy as Markdown** | The statement or its translation, formulas as TeX |
| 🔌 **cph-ng** | Send problems to VS Code, submit from VS Code, see the connection status |
| ⚡ **Fast** | Background preloading, local cache, prefetch on hover |
| 🔍 **Command palette** | `Ctrl+K`, then `4A`, a contest number or a handle |
| 🗣️ **12 languages** | English · Deutsch · Español · Français · हिन्दी · Italiano · 日本語 · 한국어 · Português · Русский · 简体中文 · 繁體中文. Switch from the top bar or inside the editor |

<table>
<tr>
<td width="50%"><img src="docs/images/problem.png" alt="Problem page"><br><sub>Problem page</sub></td>
<td width="50%"><img src="docs/images/contests.png" alt="Contest list"><br><sub>Contest list</sub></td>
</tr>
<tr>
<td><img src="docs/images/appearance.png" alt="Editor appearance"><br><sub>Editor appearance</sub></td>
<td><img src="docs/images/palette.png" alt="Command palette"><br><sub>Command palette</sub></td>
</tr>
</table>

## 📦 Install

**Userscript:** install [Tampermonkey](https://www.tampermonkey.net/), then open the [install link](https://cdn.jsdelivr.net/gh/DawnMagnet/cf-studio@dist/cf-studio.user.js). It updates itself afterwards.

**Extension (Chrome / Edge):** download and unzip [cf-studio-extension.zip](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio-extension.zip), enable developer mode on `chrome://extensions`, choose "Load unpacked" and pick the unzipped folder.

Disable other scripts that restyle Codeforces (such as Codeforces Better) so two of them do not edit the same page.

## 🧱 Templates

CF Studio reads the statement, decides whether the problem is **single test**, **multi-test** or **interactive**, and starts you from the matching template for C++, C, Python, Java, Kotlin, Rust, Go, C# or JavaScript.

The defaults live in [`templates/`](templates) and ship with every release; installed copies pick up newer ones on their own. Your own template for a language and kind (typed in, or linked from GitHub / Gist) always wins.

## 🔌 With cph-ng

Replaces both the Competitive Companion and CPH-NG Submit extensions.

- "Send to cph-ng" on a problem page or in the editor downloads the problem and its samples; a contest page imports the whole contest
- Submitting in CPH-NG opens the Codeforces submit page, fills in the code and submits; if the language is not recognised, only the code is filled in
- The dot on the button is green when connected; the button is greyed out otherwise

> [!WARNING]
> Set `cph-ng.companion.bindAddress` in VS Code to `127.0.0.1`. With `0.0.0.0`, devices on your local network can reach the router and submit code with your account.

## 🛠️ Develop

```sh
npm install       # also downloads the Tree-sitter parsers
npm run build     # dist/ is the extension, dist-userscript/ the userscript
npm run typecheck
npm run test:i18n # every message must exist in every language
npm test          # end-to-end in your local Edge; needs test/fixtures, see the README there
```

Interface text lives in `src/locales/`; corrections to any language are welcome. The tests never submit anything to Codeforces.

## ⚠️ Known limitations

- Running samples and submitting need you to be signed in; they have only been tested against mock pages, **not yet with a real account**
- Not every translation has been reviewed by a native speaker
- Samples are compared as text (trailing spaces ignored); judge special-checker problems yourself
- PDF statements have no split screen; a Codeforces redesign may break selectors
- Translating sends the statement text to the service you pick
- No AI solving features; follow the rules of the contest you are in

## 📄 License

[MIT](LICENSE). Inspired by Codeforces Better and Leetify; the code is written independently. Uses CodeMirror, KaTeX, Tree-sitter and its grammars under their own licenses. Not affiliated with Codeforces.
