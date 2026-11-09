<p align="center">
  <img src="docs/screenshot-desktop.png" width="920" alt="LumiShelf 光屉桌面界面">
</p>

<h1 align="center">LumiShelf · 光屉</h1>

<p align="center">
  本地优先的 Windows 多媒体浏览器 / 轻量私人媒体 NAS
</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-3.7.23-2f6f95">
  <img alt="platform" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-2f6f95">
  <img alt="license" src="https://img.shields.io/badge/license-PolyForm%20Noncommercial-8a5a2b">
  <img alt="privacy" src="https://img.shields.io/badge/local--first-no%20upload-3a7d5c">
</p>

> **不上传、不搬库、不依赖云账号。**  
> 直接把电脑原有文件夹变成一个可在局域网访问的私人媒体入口。

LumiShelf 面向一个很具体的场景：电脑里存着大量图片、视频、音频、课程资料或电影，手机装不下，也不想上传网盘；人又不想坐在电脑前。打开 LumiShelf，把电脑变成局域网里的媒体入口，手机或平板连上家里的网络就能浏览、播放和远程控制。

> **许可证重要说明**  
> 本项目使用 **PolyForm Noncommercial License 1.0.0**，属于 **source-available（源码可用）**，不是 OSI 定义的开源许可证。**禁止商业用途**，商业授权需单独联系作者。

---

## 目录

- [为什么做这个项目](#为什么做这个项目)
- [功能](#功能)
- [界面截图](#界面截图)
- [技术架构](#技术架构)
- [快速开始（源码）](#快速开始源码)
- [原生窗口依赖](#原生窗口依赖)
- [构建 Windows 发行版](#构建-windows-发行版)
- [运行数据与缓存](#运行数据与缓存)
- [局域网访问与安全](#局域网访问与安全)
- [已知限制](#已知限制)
- [贡献](#贡献)
- [许可证](#许可证)

---

## 为什么做这个项目

很多人的媒体和学习资料只存在电脑硬盘里：

- 手机装不下，也不想为了看一次就传到网盘
- NAS 要买设备、配硬盘、装系统，门槛高
- Plex / Jellyfin 偏电影海报墙，普通文件夹和学习资料不顺手
- 远程桌面看到的是整个桌面，手机操作体验差
- SMB / FTP 能连，但浏览、缩略图和播放体验割裂

LumiShelf 的位置在中间：

```text
电脑原有文件夹
      │
      ▼
LumiShelf 本地服务 ── 局域网加密访问 ── 手机 / 平板 / 其他电脑
      │
      └─ 保留原始目录结构，不导入、不搬家、不上传
```

更直白地说：

> **电脑就是你的 NAS。手机连上家里的网，就能看电脑里的东西。**

---

## 功能

### 浏览与整理

- 图片、GIF、视频、音频统一浏览
- 文件夹视图、空间占用视图、时间线
- 按类型、大小、扩展名、文件夹筛选
- 缩略图队列、分页加载、长目录扫描
- 收藏、多选、框选/拖选、批量移动、回收站删除
- 专注看图：一键隐藏缩略图上的角标、收藏、删除、播放和文字浮层

### 播放

- 自定义视频播放器
- 0.1×–32× 倍速
- 自定义进度条、音量、全屏
- HEVC / MKV / AVI / WMV 等格式兼容播放
- FFmpeg 边转码边播放
- 图片缩放、平移、旋转、幻灯片
- 查看器一键隐藏全部按钮

### 原生窗口

- JadeUI / JadeView + WebView2
- Windows 11 Mica / Acrylic / Mica Alt 原生桌面材质
- Windows 10 正常窗口回退
- 多套主题、半透明玻璃、自定义背景
- 真实 DWM 模糊，而不是 CSS 模拟透明

### 局域网与远程

- 手机/平板浏览器直接访问电脑媒体
- 远程端直接播放原始媒体，由设备浏览器自行解码
- Android 端无缝方块缩略图
- 双指调整缩略图尺寸/密度
- 查看器双指缩放
- 远程控制模式：二级密码、IP 绑定、10 分钟无操作失效
- 远程控制顶部目录栏，直接切换电脑端扫描目录

---

## 界面截图

### 桌面主界面

<p align="center">
  <img src="docs/screenshot-desktop.png" width="900" alt="桌面主界面">
</p>

### 图片浏览与缩略图墙

<p align="center">
  <img src="docs/screenshot-gallery.png" width="900" alt="缩略图墙">
</p>

### 视频播放器

<p align="center">
  <img src="docs/screenshot-video.png" width="900" alt="视频播放器">
</p>

### 半透明主题与真实桌面材质

<p align="center">
  <img src="docs/screenshot-glass.png" width="900" alt="半透明主题">
</p>

### 手机端浏览

<p align="center">
  <img src="docs/screenshot-mobile.png" width="320" alt="手机端">
  <img src="docs/screenshot-mobile-viewer.png" width="320" alt="手机端查看器">
</p>

### 远程控制模式

<p align="center">
  <img src="docs/screenshot-remote-control.png" width="900" alt="远程控制模式">
</p>

### 设置与个性化

<p align="center">
  <img src="docs/screenshot-settings.png" width="880" alt="设置">
</p>

### 无缝方格视图

<p align="center">
  <img src="docs/screenshot-seamless.png" width="880" alt="无缝方格">
</p>

---

## 技术架构

```text
┌────────────────────────────────────────────────────────────┐
│                    JadeUI / JadeView 原生窗口               │
│                    WebView2 + DWM 桌面材质                  │
└───────────────────────────┬────────────────────────────────┘
                            │ 本地 HTTP
┌───────────────────────────▼────────────────────────────────┐
│                    app.py 本地服务                          │
│                                                            │
│  扫描 / 索引 / 缩略图 / 预览 / 媒体 Range / 转码            │
│  局域网会话 / 访问密码 / 控制 token / IP 绑定               │
│  静态文件 / 安全响应头 / Host 与 Origin 校验               │
└───────────────────────────┬────────────────────────────────┘
                            │
              ┌─────────────┴─────────────┐
              ▼                           ▼
      本地 WebView2                局域网手机/电脑
      图片/视频/音频                浏览器原始媒体流
```

- `app.py`：本地服务、扫描、缩略图、转码、局域网权限
- `desktop.py`：JadeUI 原生窗口、DWM 材质、窗口控制
- `static/app.js`：单页状态、过滤器、缩略图队列、查看器、远程控制
- `static/style.css`：主题、透明玻璃、Android 适配、查看器样式

---

## 快速开始（源码）

```powershell
git clone <your-repo-url>
cd LumiShelf-3.7.23-OpenSource
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

浏览器打开 <http://127.0.0.1:8899>。

> 浏览器模式只用于开发和预览。原生透明窗口、DWM 材质和完整桌面体验需要运行 `desktop.py`。

---

## 原生窗口依赖

仓库**不包含**第三方二进制，需要自行放置：

### 1. JadeUI / JadeView

```text
vendor/jadeui/
```

保持原有 DLL 与目录结构。JadeUI / JadeView 的授权和再分发条件由原作者决定；本仓库不附带其 DLL。

### 2. FFmpeg（建议）

```text
vendor/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe
```

用于 HEVC、MKV、AVI、WMV 等格式的兼容播放。FFmpeg 许可证取决于具体构建（LGPL/GPL）。

### 3. 可选 Python 依赖

```powershell
pip install segno Send2Trash mutagen
```

未安装时，二维码、回收站删除、音频标签功能会降级，核心浏览仍可用。

### 4. 桌面端

```powershell
python desktop.py
```

---

## 构建 Windows 发行版

```powershell
pip install -r requirements-build.txt
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

输出：

```text
dist/LumiShelf/LumiShelf.exe
```

`build.ps1` 使用 `--windowed`、`assets/version_info.txt` 和 `assets/app.manifest`。程序启动时会请求管理员权限，用于受限目录中的文件操作。

构建前请确保 `vendor/` 已按上面的结构准备好。

---

## 运行数据与缓存

### 源码运行

默认写在项目目录：

```text
cache/
├─ thumbnails/      缩略图
├─ previews/        图片预览
└─ transcoded/      视频转码缓存
```

### 打包运行

默认写在：

```text
%LOCALAPPDATA%\LumiShelf\
```

包括缓存、WebView2 数据、TLS 证书、日志和设置。

### 自定义数据目录

```powershell
$env:LUMISHELF_DATA_DIR = "D:\LumiShelfData"
python app.py
```

使用发行版启动脚本时，数据会保存在程序目录的 `LumiShelfData`，方便整体移动和清理。

---

## 局域网访问与安全

1. 打开 **设置 → 局域网共享**
2. 设置访问密码并开启共享
3. 手机扫码或输入地址，访问密码登录
4. 需要删除、移动、切换目录时，再进入“远程控制模式”，输入二级控制密码

远程控制 token：

- 绑定客户端 IP
- 无操作 10 分钟自动失效
- 再次点击控制图标立即退出
- 修改控制密码会注销全部控制会话

> **不要把端口直接暴露到公网。**  
> 外网访问建议使用 Tailscale、WireGuard 或路由器 VPN。

---

## 已知限制

- 仅支持 Windows 10 / 11
- 原生透明窗口依赖 JadeUI / JadeView 和 WebView2 Runtime
- HEVC / 10-bit / 部分容器依赖 FFmpeg，首次播放需要转码时间
- 远程端能否播放取决于手机浏览器支持的编码；程序不会强制电脑端转码
- 没有内建账号体系，请只在可信局域网使用
- 软件转码在低配 CPU 上可能较慢

---

## 贡献

请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)。

安全问题请阅读 [SECURITY.md](SECURITY.md)，不要在公开 Issue 中粘贴真实路径、密码或私人媒体。

---

## 许可证

代码与原创文档采用 **PolyForm Noncommercial License 1.0.0**：

- 允许个人学习、研究、修改和非商业分发
- **禁止任何商业用途**
- 商业授权需单独联系作者

这是 **source-available** 许可，不是 OSI 开源许可。  
第三方依赖和资源的许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
