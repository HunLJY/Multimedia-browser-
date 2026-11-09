# 第三方组件与许可证说明

本仓库只包含 LumiShelf 原创代码、前端资源和文档。以下第三方组件**不随仓库提供**，需要使用者自行获取并遵守其许可证。

## 不随仓库提供的二进制

### JadeUI / JadeView

- 用途：Windows 原生窗口与 WebView2 宿主
- 位置：`vendor/jadeui/`
- 许可证/再分发条件：由 JadeUI / JadeView 原作者决定
- 本仓库不附带其 DLL 或 SDK

### FFmpeg

- 用途：视频兼容播放、缩略图、转码
- 位置：`vendor/imageio_ffmpeg/binaries/` 或系统安装
- 常见构建为 LGPL-2.1-or-later 或 GPL；具体以所使用构建的 LICENSE 为准
- 本仓库不附带 FFmpeg 二进制

## Python 依赖

| 组件 | 用途 | 常见许可证 |
| --- | --- | --- |
| Pillow | 图片解码/缩略图 | HPND |
| opencv-python | 视频帧/图片处理 | Apache-2.0 |
| pillow-heif | HEIC/HEIF 支持 | BSD-3-Clause |
| segno | 局域网二维码 | BSD-3-Clause |
| Send2Trash | 回收站删除 | BSD-3-Clause |
| mutagen | 音频标签 | GPL-2.0-or-later |
| cryptography | 局域网 TLS 辅助 | Apache-2.0 / BSD |

安装依赖即表示你同意各项目自己的许可证。若将本程序打包分发，请同时保留这些依赖的许可证文本。

## 图标与截图

- `assets/icon.ico`、`static/favicon.svg`：LumiShelf 项目资源
- `docs/screenshot-*.png`：项目界面截图，仅用于项目介绍
- 截图中若包含示例媒体，仅作为界面演示，不代表授予额外版权

## 商标

LumiShelf、光屉名称与图标归项目作者所有。PolyForm Noncommercial 许可证不授予商标使用权。
