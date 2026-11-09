# 架构概览

LumiShelf 是“Python 本地服务 + WebView2 前端 + 可选原生窗口宿主”的结构。

```text
desktop.py (JadeUI/JadeView)
        │
        ▼
app.py 本地 HTTP 服务（127.0.0.1 或局域网）
        │
        ├─ 扫描 / 索引 / 缩略图 / 预览 / 视频转码
        ├─ 媒体 Range 流
        ├─ 局域网会话与控制权限
        └─ 静态前端
                │
                ▼
        static/index.html + app.js + style.css
```

## 关键模块

- `app.py`
  - `MediaHandler`：HTTP API、静态文件、媒体 Range、LAN 会话
  - 扫描：按目录递归收集媒体并缓存索引
  - 缩略图：Pillow/OpenCV，磁盘缓存
  - 转码：`TranscodeManager`，后台 FFmpeg
  - 安全：Host/Origin 校验、会话 Cookie、控制 token、IP 绑定
- `desktop.py`
  - 启动本地服务
  - 创建 JadeUI 窗口
  - DWM 桌面材质、Win10 回退、原生窗口控制
- `static/app.js`
  - 单页状态管理、扫描进度、过滤/排序、缩略图队列
  - 查看器、手势、远程控制 UI
- `static/style.css`
  - 主题、透明玻璃、Android 适配、查看器样式

## 安全边界

- 默认只监听回环地址
- 局域网模式使用独立访问密码
- 控制模式使用二级密码与短期 token
- 所有文件操作校验路径是否位于已授权根目录
- 远程端只读，除非进入控制模式
