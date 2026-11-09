# 构建与开发

## 环境

- Windows 10/11 64 位
- Python 3.10–3.13
- Microsoft Edge WebView2 Runtime
- 可选：FFmpeg、JadeUI/JadeView

## 开发模式

浏览器模式：

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

打开 <http://127.0.0.1:8899>。

原生窗口模式：

```powershell
python desktop.py
```

`desktop.py` 需要 `vendor/jadeui/` 中存在 JadeUI / JadeView DLL。

## 放置第三方组件

```text
vendor/
├─ jadeui/
└─ imageio_ffmpeg/
   └─ binaries/
      └─ ffmpeg-win-x86_64-v9.0.2.exe
```

## 构建 Windows 包

```powershell
pip install -r requirements-build.txt
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

输出：`dist/LumiShelf/LumiShelf.exe`。

程序 manifest 使用 `assets/app.manifest`，会请求管理员权限；这是为了删除、移动受保护目录文件以及写入受限文件夹。

## 测试

```powershell
python -m py_compile app.py desktop.py
node --check static/app.js
python tests/smoke_test.py
```

## 常见问题

### 窗口空白/透明异常

确认 WebView2 Runtime 已安装，且 `vendor/jadeui` 中的 DLL 与程序版本匹配。

### 视频无法播放

确认 FFmpeg 可执行文件位于 `vendor/imageio_ffmpeg/binaries/`，或在系统中可用。

### 手机无法访问

检查 Windows 防火墙是否允许程序监听局域网端口；只应在可信网络开启共享。
