# 来曲园走一趟，也可以自己做一座校园

[进校园](https://clpyjf813428-hash.github.io/quyuan-december/) · [下载初版 vol0.00001](https://github.com/clpyjf813428-hash/quyuan-december/releases/tag/vol0.00001-license.1) · [给 AI 的指南](../AGENTS.md) · [许可和署名示例](../LICENSING.md)

**只想逛，读第一节就够。** 想让 AI 和你一起做，先试第二节。会用 Blender 或写代码的朋友，可以直接看第三、四节。

这是芝麻冰制作的曲阜师范大学日照校区个人三维复原。公开版号是 **vol0.00001**。工程文件名里的 3.1 沿用了制作时的编号。画面里有些地方能找到实拍依据，有些地方仅根据现有轮廓补齐。它还在校对中。

## 一、从哪个入口进

| 想看什么 | 入口 | 怎么操作 |
| --- | --- | --- |
| 在校园里找一条熟悉的路 | [全校简版](https://clpyjf813428-hash.github.io/quyuan-december/campus/?v=352) | 点「换地点」。电脑用 WASD，拖动转向，按住 Shift 快跑。手机用左侧摇杆，拖动画面转向。 |
| 看楼的细节 | [单栋漫游](https://clpyjf813428-hash.github.io/quyuan-december/winter/?v=352#central) | 按地点切换。这里单独加载几栋楼，不能从这里一路走遍全校。 |
| 网络慢，想先看一处 | [省流入口](https://clpyjf813428-hash.github.io/quyuan-december/lite/) | 先看一组，想换地点再加载下一组。 |
| 不想开三维 | [35 秒短片](https://clpyjf813428-hash.github.io/quyuan-december/assets/december-35.mp4) | 直接播放。短片制作早于本次修订，个别画面可能和当前场景不同。 |

先试试[从 D 楼下看向阳光会场](https://clpyjf813428-hash.github.io/quyuan-december/campus/?v=352&spot=sun&at=-169.968,-168.683,0.035,-3.025,0.01)。往前是弧形看台，回头是北侧出口。也可以去[看同一侧的「我爱曲园」](https://clpyjf813428-hash.github.io/quyuan-december/campus/?v=352&spot=words)。

手机发热或卡顿时，先切均衡、关闭其他重型网页，再试省流入口。我们做过桌面浏览器的手机视口模拟，没法由此保证每款手机的帧率。需要离线使用时，到发布页拿 `quyuan-3.1-offline.zip`，完整解压，用电脑上的 Edge 或 Chrome 打开「双击打开.html」。不要只拷走入口文件。

## 二、你知道现场长什么样，就能帮 AI 改对

### 一次改错的过程

旧版在 D 楼下建了 26 级台阶。看静态图，这个设计能解释两端的高差。但走过现场的人说，楼底能平着穿过去。

我们回到第 3 段补拍的 **03:19–03:31**，沿着门框、墙脚和连续的地面看镜头怎么走。结合现场反馈，能确认需要保留弧形看台，也能确认穿廊里那两跑楼梯应当删掉。第一次修订把高差挪到了室外，又被现场的人指出入口也没有坡。最后把北侧入口、楼底与看台脚下放回同一标高，让座席从平地向上排。这个相对关系来自现场反馈，绝对标高没有实测。

![模型检查图。左上两张是同一段穿廊的两个朝向，右上为广场看台](gallery.jpg)

**你可以这样描述问题。** 把「地点、走法、你看到了什么、现场应该怎样」说清楚，通常比单说“不像”更有用。

> 全校简版，从阳光会场底下往北走。模型里进楼后要爬楼梯，现场这段能平走。请保留看台，只核对楼底通道。改完给我进、出两个方向的链接和一张同机位对照。

点「分享」能带上视角时，把链接和手机截图一并保存。如果问题只在某台设备上出现，顺手记下浏览器、画质、是否开快跑。公开页面请避开可识别的人脸、车牌、聊天通知和私人位置信息。本项目没有开设照片投稿入口。

### 用豆包做个小项目，先花几分钟试一栋楼

[直接玩「一栋红楼」](https://clpyjf813428-hash.github.io/quyuan-december/docs/demo.html) · [看单文件源码](demo.html)

试着把楼层从 4 改成 5，再点「已封闭 · 点此打开」。一楼正中的窗会变成通道。这个练习只用一个 HTML 文件，断网也能在浏览器打开。图是二维示意，真实三维的通行还要单独测试。

如果你想自己做，把下面这段发给豆包、ChatGPT 或其他能写代码的助手。

> 请给我做一个单文件 HTML 小项目。一栋红色教学楼，初始四层，每层七个开间，能用加减按钮改变层数，点按钮把一楼中间那扇窗改成通道，能看到远处的树。有恢复按钮，手机上不横向滚动。用原生 HTML、CSS 和 SVG，断网也能打开。先给完整文件，再告诉我怎么打开、改哪一行能换墙色。你如果不能运行，就告诉我怎么自己检查。

能直接预览就先玩一下。若只拿到代码，把从 `<!doctype html>` 到 `</html>` 的内容复制进纯文本编辑器，保存成 UTF-8 编码的 `school.html`。注意文件名末尾别再带 `.txt`。用浏览器打开，按加号、打开通道、恢复初始值。三个操作都有变化，这一轮就做完了。

下一轮可以只提一句“保留现在的布局，给窗户加白色上亮窗”。把效果截图交回去，说清楚哪一处想保留，哪一处想变。做这样的小练习，无需先学部署和建模。

### 换成你自己的学校

1. **先选一段能走完的路线。** 例如校门、第一处路口、一栋楼的入口。给 AI 一张你能使用的底图，标出起终点、北向和一段已知长度。没有实测尺寸时，请它标注估值。
2. **先拍走法，再拍好看的角度。** 一段从路口走到门口，保持地面与门框同框。再从对面拍整面楼，侧面补一张转角。遇到坡、桥、架空层，向前走一次再反向走一次。只在允许拍摄的位置取景。
3. **先让 AI 交一张核对表。** 哪一段视频、哪个时间点、看到什么、哪些还不确定。楼牌只能证明画面中的位置，不能自动给整个组团改名。
4. **一轮只改一个明确的问题。** 固定相机再改结构。先看窗有几排、入口在哪里、地面连不连，再看窗框、涂料和反光。最后在网页里亲自走一遍。
5. **留下一份能接着改的成果。** 保存源脚本、米制模型、同机位检查图、测试结果和未确认项。给下一轮单独建目录，旧文件保留到新版本验收以后。

可以把下面这段直接交给 AI，替换方括号内容。

> 我想复原 [地点]，先做 [从哪里走到哪里]。底图和我有权使用的实拍放在 [私有目录]。先列出画面证据和未知项。选影响辨识或通行最大的一处，保留改前版本，做出能独立打开的 GLB。交付相同视角的远景、近景、反向视角，以及双向通行结果。没有依据的尺寸请标成估算。先给我本地成果，别自动公开原片或发布网站。

## 三、只想拿模型，下载哪个文件

在初版发布页按用途选一个分包，完整解压即可。三个分包相互独立。

- **Blender** 下载 `quyuan-3.1-blender.zip`，打开 `QFNU-Rizhao-v3.1.blend`。用 5.3.1 保存。到时间轴第 23 帧，按小键盘 0 进入相机视角。第 24 帧看反方向，第 27、28 帧看艺术馆门口和采光格栅。31 帧对应 31 个静态机位。编辑前另存副本。
- **全校场景** 下载 `quyuan-3.1-campus.zip`，选 `QFNU-Rizhao-v3.1.glb`。它包含贴图和 154 个根分组。先用一个能导入 glTF 的编辑器打开，检查单位和朝向。
- **单体或局部场景** 下载 `quyuan-3.1-models.zip`，打开「实拍修订.html」看 13 个机位。从 `models/` 的 14 份文件里选。单体已带旋转，只加 `placements.json` 中对应软件的平移量。D 楼和阳光会场分成 `d.glb` 与 `sun-court.glb`。不要把单体和总图里同一栋楼叠在一起。
- **游戏用途** 建议先导入一栋测试材质和碰撞。网页能走通不代表导入其他引擎后自动带有角色控制器。Minecraft 现提供 [MC 63.5 PCL2 写实光影整合包（55.07 MiB）](https://github.com/clpyjf813428-hash/quyuan-december/releases/download/campus-20261222.1/quyuan-pcl2-modpack-63.5.zip) 与 [仅 63.5 存档（27.15 MiB）](https://github.com/clpyjf813428-hash/quyuan-december/releases/download/campus-20261222.1/quyuan-java-1.20.1-63.5.zip)（解压后把 `Quyuan-Rizhao-635B` 放入 `saves` 目录）；《求生之路 2》合作战役《曲园 · 闭馆铃》已上线 [Steam 创意工坊 v1.2.2](https://steamcommunity.com/sharedfiles/filedetails/?id=3860857579)，亦可从 [GitHub Releases 1.1.0 离线分卷](https://github.com/clpyjf813428-hash/quyuan-december/releases/tag/campus-20261221.1) 或[网站下载页](../play/)获取。

## 四、把本次修订在自己的电脑上重跑一遍

下载 `quyuan-3.1-rebuild.zip`。想校验下载，在同一发布页取 `SHA256SUMS.txt`，用 PowerShell 运行 `Get-FileHash .\quyuan-3.1-rebuild.zip -Algorithm SHA256`，逐位对照同名文件。解压后应能同时看到 `workflow` 和 `inputs`。只下载 GitHub 的 Source code 时，把重建包里的 `inputs` 放在仓库根目录。

这里复现的是**已完成的 V3 底图到这次修订**。从视频自动推算整座校园、生成所有早期地标和构建全部前端不在这个脚本的范围内。公开包没有私人实拍，也不要求登录任何账号。

以下为 Windows PowerShell 示例。在解压目录内操作，建议使用 Python 3.12，先跑模型即可。

```powershell
python.exe -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r workflow\requirements.txt
.\.venv\Scripts\python.exe -B workflow\run.py build --output build-first
```

看到 `154 roots`、`570 samples`、`9 clear rays` 和 `6 SHA-256 matches`，说明本机重建通过了本版的结构、通廊和文件比对。结果在 `build-first`。若已有同名目录，换个新名字。先查版本和输入文件，不要为消除失败直接改校验值。

需要网页用的三份数据，再装 Node.js。制作者复核时用 Node.js 24。

```powershell
npm.cmd ci --prefix workflow --ignore-scripts --no-audit --no-fund
.\.venv\Scripts\python.exe -B workflow\run.py build --web --output build-web
```

结果在 `build-web\web`。要看完整网页，另取同一版本的仓库副本，在副本里将三份同名文件替换到 `campus` 下。从静态站根目录运行 `python.exe -m http.server 8000 --bind 127.0.0.1`，打开 [本机校园](http://127.0.0.1:8000/campus/?v=352&spot=sun)。按 Ctrl+C 结束。不要把包含私人文件的工作目录当作站点根目录。

### 选做：让 AI 改完后交两张图

装好 Blender 并确保 `blender.exe` 可从终端运行。以下示例用 CPU 做小图，较慢时先渲染一个机位即可。

```powershell
blender.exe -b --factory-startup -t 4 --python-exit-code 8 -P build-first\create_blend.py
blender.exe -b build-first\QFNU-Rizhao-v3.1.blend --disable-autoexec -t 4 --python-exit-code 8 -P build-first\render.py -- --device cpu --width 960 --samples 8 --out build-first\review --stills underD northD
```

这两张图都要能看见连续地面。接着在网页场景里走一次，确认脚下没被卡住。想继续协作，把测试结果和 [AI 指南](../AGENTS.md) 一起交给它。

---

本作是个人估绘，未逐栋测量，不能作为现实路线或安全判断的依据。地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，其他素材见 [来源说明](../CREDITS.txt)。


## 我可以把它用在自己的作品里吗？

可以。用「一栋红楼」或建模脚本做新作品时，保留代码的 MIT 声明。直接改曲园的原创模型并分享，或改写这篇教程再发布，请写明来源和改动，按 CC BY-SA 4.0 或相应兼容条款分享。两者都允许商用。

视频、音乐、导览员形象、校徽、地图和第三方素材各有边界。请先看[分项许可与可复制的署名示例](../LICENSING.md)。给项目发照片只用于建模参考，公开投稿原图需另获授权。
