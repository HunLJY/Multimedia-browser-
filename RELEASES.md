# 发布说明

## 3.7.23

### 发布附件

- `LumiShelf-Windows-v3.7.23-Portable.zip` — Windows 64 位便携版
- `LumiShelf-3.7.23-OpenSource.zip` — 源码包

### 校验

源码包与便携版分别提供 SHA-256，请从发布页或 `SOURCE_HASHES.txt` 核对。

### 注意

- 便携版不包含运行数据；首次运行会在 `%LOCALAPPDATA%\LumiShelf` 生成配置、缓存和 WebView2 数据
- 程序启动会请求管理员权限
- 源码仓库不提交第三方二进制，构建前需按 README 放置 `vendor/`
- 本版本许可证为 PolyForm Noncommercial 1.0.0，禁止商业用途
