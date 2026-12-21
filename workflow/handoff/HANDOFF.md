# 曲园十二月 · 公开工程接手

在当前目录运行 python qy.py status 或 python qy.py check，输出 UTF-8 JSON。python qy.py mcp 启动基于标准输入输出的只读接口，含 project_status、project_context、project_file、project_check。该示例清单只验证本目录内公开文件。接入自己的项目时，替换 handoff.json 的 artifacts，路径相对于 qy.py 所在目录，不允许越出项目。文件存在不等于通过 SHA-256 校验。

网页运行入口在仓库根目录，校园实景在 campus，雪球在 snow，单人游玩与安装见 play。拍摄工具在相邻的 studio，警报代码在 bell。用 python qy.py crop input.mp4 --out new.mkv --publish --guides 只会生成本地文件，依赖 FFmpeg。render 需自行录制，底片置于 workflow/实机底片。软件 MIT，分项授权见仓库 LICENSING.md。
