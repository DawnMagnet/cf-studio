<div align="center">

<img src="docs/images/banner.png" alt="CF Studio" width="880">

[![build](https://github.com/DawnMagnet/cf-studio/actions/workflows/build.yml/badge.svg)](https://github.com/DawnMagnet/cf-studio/actions/workflows/build.yml)
[![release](https://img.shields.io/github/v/release/DawnMagnet/cf-studio?color=3b82f6)](https://github.com/DawnMagnet/cf-studio/releases/latest)
![manifest](https://img.shields.io/badge/Chrome%20%2F%20Edge-MV3-18181b)
![userscript](https://img.shields.io/badge/Tampermonkey-userscript-18181b)
[![license](https://img.shields.io/badge/license-MIT-22c55e)](LICENSE)

[简体中文](README.md) · **English**

[**Install userscript**](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio.user.js) · [Download extension](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio-extension.zip) · [Report an issue](https://github.com/DawnMagnet/cf-studio/issues)

</div>

CF Studio makes Codeforces feel like a modern IDE.

- **New interface** with light and dark themes; rating colours are kept
- **Split-screen solving** (`Alt+E`): tabs between problems, autosaved drafts, templates
- **Editor** with Tree-sitter highlighting, fonts, themes and a ligature switch
- **Run and submit**: samples on the Codeforces judge (`Ctrl+Enter`), live verdicts (`Ctrl+Shift+Enter`)
- **Translation** side by side with formulas intact: DeepL, Microsoft, Google or an OpenAI-compatible API
- **cph-ng** (VS Code): send problems, submit from the editor, see the connection status
- **Command palette** (`Ctrl+K`)
- **12 interface languages**: 简体中文 · 繁體中文 · English · 日本語 · 한국어 · Русский · Deutsch · Español · Français · Português · Italiano · हिन्दी

## Install

**Userscript:** install [Tampermonkey](https://www.tampermonkey.net/), then open [this link](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio.user.js).

**Extension (Chrome / Edge):** unzip [cf-studio-extension.zip](https://github.com/DawnMagnet/cf-studio/releases/latest/download/cf-studio-extension.zip), enable developer mode on `chrome://extensions` and "Load unpacked".

## Develop

```sh
npm install
npm run build
npm run typecheck && npm run test:i18n
npm test   # needs test/fixtures, see the README there
```

## Caveats

Submitting has only been tested against mock pages, not a real account. Translations other than
Chinese and English have not been reviewed by native speakers. No AI solving features; follow the
contest rules. Not affiliated with Codeforces.

## License

[MIT](LICENSE)
