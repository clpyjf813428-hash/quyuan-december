# 曲园十二月 · 本地预览、构建与发布运维手册

本手册覆盖日常开发预览、发布前门禁校验、Blender 5.3 重建 3D 扩展资产、Cloudflare Pages 镜像部署/一键回滚，以及 GitHub Pages 备份与匿名邮箱提交规范。

> **安全红线**：任何脚本、文档、提交历史和日志中，严禁写入真实 API Token、私密密钥、个人实名邮箱或本机绝对路径。

---

## 1. 本地预览服务（MIME 安全）

Windows 系统注册表有时会将 `.mjs` 映射为 `text/plain`，直接用默认 `python -m http.server` 启动时，浏览器会拒绝加载 `duel/app/core.mjs` 等 ES Module，且 `.glb` 默认可能回退为通用二进制类型。

在仓库根目录执行以下命令，强制注册安全 MIME 类型并**仅监听回环地址 `127.0.0.1`**（不要绑定 `0.0.0.0`）：

```powershell
# Windows PowerShell（Linux/macOS 将 python 替换为 python3）
python -B -c "import http.server, socketserver; H = http.server.SimpleHTTPRequestHandler; H.extensions_map.update({'.js': 'application/javascript', '.mjs': 'application/javascript', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.webp': 'image/webp'}); socketserver.TCPServer.allow_reuse_address = True; s = socketserver.TCPServer(('127.0.0.1', 8000), H); print('Serving http://127.0.0.1:8000/'); s.serve_forever()"
```

启动后可逐页核验：

| 页面 | 本地地址 |
| --- | --- |
| 首页与入口导航 | `http://127.0.0.1:8000/` |
| 3D 校园漫游（皮肤 / 3P / 大运重卡） | `http://127.0.0.1:8000/campus/` |
| 曲园交锋 · 单人广场 3D 对决 | `http://127.0.0.1:8000/duel/` |
| 曲园交锋 · 四关街机 | `http://127.0.0.1:8000/arcade/` |
| 360° 雪球派对 | `http://127.0.0.1:8000/snow/` |
| 西操与整合包下载页 | `http://127.0.0.1:8000/play/` |

---

## 2. 发布前 8 项自动化门禁校验

所有修改在提交或发布前，必须在仓库根目录跑通零依赖 8 项门禁校验（需 Python 3.12+ 与 Node.js 22+）：

```powershell
python -B workflow/verify_site.py
```

| 门禁 | 校验内容 |
| --- | --- |
| 1. JS syntax | `node --check` 扫描全部 `.js`/`.mjs`/`.cjs` 与内联 `<script>`（含 `importmap`/JSON） |
| 2. Python AST | 解析 `workflow/**/*.py` 语法树 |
| 3. Unique HTML IDs | 检查所有 HTML 文件是否存在重复 `id` 属性 |
| 4. CSS backdrop-filter | 确认每处 `backdrop-filter` 均配对 `-webkit-backdrop-filter`（iOS/Safari 兼容） |
| 5. Safari AudioContext | 禁止裸写 `new AudioContext`，要求兼容 `webkitAudioContext` |
| 6. Snow bundle exports | 校验在线雪球包 `campus/snow-game-6afc7665b9be.js` 的 6 项核心导出符号 |
| 7. Local links & assets | 校验站内相对路径、目录索引与 `campus/snow.html` 资源映射表 |
| 8. Cloudflare readiness | 校验单文件不超过 25 MiB，并扫描文本文件中的密钥前缀与本机路径泄露 |

建议同步运行与 `.github/workflows/ci.yml` 一致的补充校验：

```powershell
# 确认 walk 桥接脚本保持幂等（应输出 [SKIP] 且不产生 diff）
python -B workflow/extras/patch_walk_bridge.py
git diff --exit-code -- campus/walk-7727ab04059a.js

# 轻量验证 duel/app/core.mjs 核心状态机
node --input-type=module -e "import { createDuel } from './duel/app/core.mjs'; const d = createDuel({ seed: 42 }); const s = d.step(0.5, { moveZ: 1, actions: ['dash', 'attack'] }); console.log('core ok:', s.phase, s.time, s.events.length);"
```

---

## 3. 使用 Blender 5.3 重建大运重卡与角色皮肤 GLB

`campus/extras/` 下的 3 个核心扩展模型均由无头脚本生成，采用 **Pillow 生成贴图 -> Blender 5.3 建模并导出 GLB + EEVEE 质检图** 两阶段流程。

### 3.1 前置依赖

- Python 3.12+（安装 `Pillow`，用于生成车牌、货箱涂装、角色面部/围巾贴图）
- Blender 5.3（确保 `blender` 命令在 `PATH` 中，或显式指定本机可执行文件路径）
- Linux/macOS 若缺少系统中文字体，可通过环境变量指定字体文件：
  ```bash
  export DAYUN_CN_FONT="/path/to/NotoSansCJK-Bold.ttc"
  ```

### 3.2 重建大运重卡 (`campus/extras/dayun-truck.glb`)

```powershell
# 1. 生成车头铭牌、货箱侧画、车牌与尾门贴图 -> build/extras/dayun_*.png
python -B workflow/extras/build_dayun_truck.py --textures-only

# 2. 使用 Blender 5.3 导出 GLB 并渲染质检图 -> build/extras/qa_dayun_truck.png
blender -b --factory-startup --python-exit-code 8 -P workflow/extras/build_dayun_truck.py
```

### 3.3 重建角色皮肤 (`skin-yellow.glb` & `skin-girl.glb`)

```powershell
# 1. 生成小黄胖与红围巾女生贴图 -> build/extras/*.png
python -B workflow/extras/build_skins.py --textures-only

# 2. 使用 Blender 5.3 导出两份皮肤 GLB 并渲染三视图质检图 -> build/extras/qa_skins_turnaround.png
blender -b --factory-startup --python-exit-code 8 -P workflow/extras/build_skins.py
```

> 跳过质检渲染可在 Blender 命令末尾追加 `-- --no-qa`。

### 3.4 验收与入库提示

1. 目视检查 `build/extras/qa_dayun_truck.png` 与 `build/extras/qa_skins_turnaround.png`（确认贴图文字、车轮着地、法线与剪裁无异常）。
2. 如变更了模型几何或贴图，适当递增 `campus/play-extras.js` 中对应 GLB 的缓存查询参数（`?v=...`）。
3. `.gitignore` 默认忽略 `*.glb`：更新**已追踪**的 GLB 可直接用 `git add -u campus/extras/`；若新增全新 `.glb` 文件，需使用 `git add -f campus/extras/<new-file>.glb`。
4. 重新运行 `python -B workflow/verify_site.py` 确认全部 8 项通过。

---

## 4. Cloudflare Pages 镜像构建、部署与一键回滚

Cloudflare Pages 静态镜像构建脚本 `build_cf_latest.py` 直接通过 `git cat-file --batch` 从指定 Git ref 读取受控文件，**不污染工作区**，自动排除 `workflow/`、`.github/`、`*.zip`、`assets/december-35.mp4` 等非站点或超大文件，自动写入加固版 `_headers` 与 `_redirects`，并校验单文件 ≤ 25 MiB 及零敏感泄露。

### 4.1 构建与审计镜像

```powershell
# 先执行干跑审计（仅在内存中完成转换与安全扫描，不写盘）
python -B <mirror-dir>/build_cf_latest.py --repo . --ref HEAD --dry-run

# 新建独立批次，控制台会列出站点目录、清单和压缩包
python -B <mirror-dir>/build_cf_latest.py --repo . --ref HEAD --project-name quyuan-december

# 如需包含本地修改，使用 --working-tree。除受跟踪文件外，仅接收入口明确引用的小地图底图和碰撞模块。
# 指定 --out-dir 时必须选择源仓库之外、从未使用的目录名。
# 默认清单和压缩包均在该目录旁。自定义 --manifest 也须为同级新文件。
# 仅发布 [PAGES] 所列目录。旧批次与未完成批次的文件不要混用。
```

### 漫游与雪球的小地图

两个入口共用 campus/surface-index.mjs。碰撞精查仍按 7 米网格进行，加载时将相邻网格归到 28 米范围，首次靠近才处理有关网格的三角面。小地图底图来自同一场景的 1792×1408 俯视渲染，玩家、方向与路线继续实时绘制。底图不可用时会加载 campus.svg，亦可加 map=live 参数检查旧版实时俯视图。更改建筑布局后重新生成底图，文件名使用 SHA-256 的前 12 位。提交时将该模块、底图和引用它们的入口一同纳入版本。

### 4.2 通过环境变量部署（严禁硬编码 Token）

部署前仅在当前终端会话中注入 `CLOUDFLARE_API_TOKEN`，**绝不写入脚本、仓库文件、`.env` 追踪记录或命令行历史脚本**：

```powershell
# PowerShell：当前会话临时设置（用完即删）
$env:CLOUDFLARE_API_TOKEN = Read-Host -Prompt "Enter Cloudflare API Token" -MaskInput

# 先发预览分支验证（可选）
npx wrangler pages deploy "<pages-out-dir>" --project-name quyuan-december --branch preview

# 确认无误后发布生产分支
npx wrangler pages deploy "<pages-out-dir>" --project-name quyuan-december --branch main

# 部署完毕立即清理会话环境变量
Remove-Item Env:CLOUDFLARE_API_TOKEN
```

```bash
# Linux / macOS bash 对应写法
read -rsp "Enter Cloudflare API Token: " CLOUDFLARE_API_TOKEN; echo
export CLOUDFLARE_API_TOKEN
npx wrangler pages deploy "<pages-out-dir>" --project-name quyuan-december --branch main
unset CLOUDFLARE_API_TOKEN
```

### 4.3 Cloudflare Dashboard 一键回滚

若线上版本出现回归，无需重新打包或等待构建，直接在控制台秒级回滚：

1. 登录 Cloudflare Dashboard -> 进入 **Workers & Pages** -> 选择项目 **`quyuan-december`**。
2. 打开 **Deployments** 列表，定位上一条状态正常的 **Production** 部署记录。
3. 点击该部署右侧 **`...`** 菜单 -> 选择 **Rollback to this deployment** 并确认。
4. 刷新主域名与关键子路径（`/campus/`、`/duel/`、`/snow/`）核验恢复正常。

---

## 5. GitHub Pages 备份分支与 Noreply 邮箱规范

### 5.1 备份分支 (`backup/pre-audit-4d5f61a`)

本仓库保留审计前基线分支 `backup/pre-audit-4d5f61a`，用于随时比对改动或紧急回退 GitHub Pages 主线：

```powershell
# 查看当前分支相对审计前基线的文件变更总览
git diff --stat backup/pre-audit-4d5f61a..HEAD

# 如需基于基线拉出回退分支（切勿直接强推覆盖历史，先确认变更再合并）
git checkout -b rollback/pre-audit backup/pre-audit-4d5f61a
```

### 5.2 Noreply 提交邮箱配置

为防止真实邮箱泄露到公开 Git 历史，务必在仓库本地配置 GitHub 提供的 `users.noreply.github.com` 匿名邮箱：

```powershell
# 在仓库根目录配置仅对当前仓库生效的匿名作者身份
git config --local user.name "<your-github-username>"
git config --local user.email "<github-user-id>+<your-github-username>@users.noreply.github.com"

# 核验当前配置
git config --local user.name
git config --local user.email
```

每次 `git push` 之前，检查待推送提交的作者与提交者邮箱，确保全部为 `noreply` 地址：

```powershell
git log origin/main..HEAD --format="%h %an <%ae> | committer: <%ce> | %s"
```
