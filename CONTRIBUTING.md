# 贡献指南

感谢关注 LumiShelf。

## 提交前

- 先搜索现有 Issue，避免重复
- 保持改动聚焦，不要在一次 PR 中混入无关格式化
- 不要提交 `vendor/`、`cache/`、`dist/`、日志或私人媒体
- 不要提交真实路径、密码、局域网地址或截图中的私人内容

## 本地验证

```powershell
python -m py_compile app.py desktop.py
node --check static/app.js
python tests/smoke_test.py
```

`tests/smoke_test.py` 需要本机可用的 Python 环境；部分功能需要 FFmpeg 和 JadeUI 才能完整测试。

## 代码风格

- Python 使用 4 空格缩进，优先标准库
- 前端保持无构建步骤，直接修改 `static/`
- 不引入不必要的第三方依赖
- 涉及文件删除、移动、远程控制的改动必须考虑路径校验和权限边界

## 许可证

提交代码即表示同意以本仓库的 PolyForm Noncommercial 1.0.0 许可证发布。禁止将本项目用于商业用途；商业授权需单独联系维护者。
