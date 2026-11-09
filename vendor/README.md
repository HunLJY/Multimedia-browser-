# vendor/ — 不随仓库提供

本目录用于放置 LumiShelf 运行所需的第三方二进制。它们体积较大，且部分组件不允许随源码仓库再分发，因此不纳入 Git。

请按以下结构放置：

```text
vendor/
├─ jadeui/                         # JadeUI / JadeView DLL 与资源
└─ imageio_ffmpeg/
   └─ binaries/
      └─ ffmpeg-win-x86_64-v9.0.2.exe
```

也可以安装 `imageio-ffmpeg` 后再把 FFmpeg 可执行文件放到对应位置。

JadeUI / JadeView 的授权、下载与再分发条件由原作者决定；本仓库不附带其二进制。
FFmpeg 的许可证取决于具体构建（LGPL/GPL），请自行确认。
