# 《曲园十二月》使用许可

© 2026 芝麻冰（Zhimabing） · [项目主页](https://github.com/clpyjf813428-hash/quyuan-december) · [初版 vol0.00001](https://github.com/clpyjf813428-hash/quyuan-december/releases/tag/vol0.00001)

拿脚本做自己的校园，按 MIT 保留许可。改一栋楼再公开，给原作署名，写明改动，并让别人也能按相同条件继续改这栋楼。两种许可都允许商业使用。

本声明由芝麻冰发布，适用于本仓库及其配套下载中下列有权授权的原创部分，也明确覆盖已发布的 `vol0.00001` 对应内容和本次附许可版。若旧说明写着许可待定，下列授权自本声明发布起生效。文件里混合了多种内容时，按组成部分分别适用。

## 软件 · MIT

[MIT 许可全文](LICENSE) 适用于以下原创软件。

- `workflow/*.py` 中的建模、数据处理、Blender 脚本、导出、重建和验收代码，以及自有构建配置。
- 网站与离线版的自有 HTML、CSS、JavaScript 和着色器代码，包括各漫游入口、交互控制及打包文件中的项目自有代码。
- [「一栋红楼」单文件示例](https://clpyjf813428-hash.github.io/quyuan-december/docs/demo.html) 的原创示例代码与内联示意图、教程中的原创代码片段、Java 存档内自编的命令函数。

可以复制、修改、再发布、合入闭源产品或商用。分发软件副本或其中实质部分时保留版权与 MIT 许可声明。MIT 全文已写进单文件示例的源码注释。使用脚本生成自己的新校园，不会仅因使用工具就被要求公开模型。

- 本次更新的原创软件还包括 `workflow/snow` 中的雪球交互、`workflow/extras` 与 `campus/play-extras.js` 中的扩展交互与生成脚本、`duel/` 与 `arcade/` 中的项目自有网页与交互逻辑、`workflow/studio` 中的拍摄配置和剪辑程序、`workflow/bell` 中的警报逻辑、下载工具、通用交接 CLI 和 MCP 接口。游戏及第三方插件须单独取得。拍摄参数中的受保护场景编排、模型、教程及下文单独列出的第三方 IP / 商标仍按相应条款处理。

## 三维模型与教程 · CC BY-SA 4.0

[署名—相同方式共享 4.0 国际版](https://creativecommons.org/licenses/by-sa/4.0/deed.zh-hans) · [随包许可全文](LICENSES/CC-BY-SA-4.0.txt)

- **模型**　全校 GLB、Blender 工程、14 份单体与局部场景、重建输入和生成结果、网页与离线版场景、`campus/extras/*` 中的自制三维模型（不含下方声明排除的第三方商标元素）、方块校园及 Java 地图中的原创三维造型、场景编排和自制材质设计。相机、定位和模型参数中受保护的原创表达同样适用。实际坐标、楼层等事实本身不因此受限。
- **教程**　项目 README、`docs/guide.md`、`AGENTS.md`、配套操作说明中的原创文字、工作流图、示例提示词和教程所附原创模型检查图。代码按上节处理。

公开分享时，请合理标明芝麻冰、《曲园十二月》、原作链接、版权和许可信息，保留已有的修改记录和免责声明，说明你是否作了修改。公开分享改编作品时，对改编贡献使用 CC BY-SA 4.0、具有相同许可要素的后续版本或 [BY-SA 兼容许可](https://creativecommons.org/share-your-work/cclicenses/compatible-licenses/)。不得对这些内容另加妨碍许可行使的限制。独立程序与模型一起分发，不会仅因打包在一起就自动适用模型许可。

### 署名示例

下面以改了 D 楼为例。请换成你的实际改动，原样分享可写“未修改”。网页可把这段放在制作名单里。涉及地图或外部素材时还要保留相应来源声明。

> 《曲园十二月》© 2026 芝麻冰 · https://github.com/clpyjf813428-hash/quyuan-december<br>
> 基于 vol0.00001 调整了 D 楼窗框。原模型的原创部分及本次改编按 CC BY-SA 4.0 共享，按许可原样提供，不作担保。<br>
> https://creativecommons.org/licenses/by-sa/4.0/<br>
> 地图数据 © OpenStreetMap contributors · ODbL 1.0 · https://www.openstreetmap.org/copyright

## 单独处理的内容

| 内容 | 适用范围 |
| --- | --- |
| 35 秒宣传片《曲园十二月》、成片封面与配乐《檐下初灯》 | 保留相关权利。包括发布页的 MP4、站内 `assets/december-35.mp4`、`december-cover.webp` 和 `winter.mp3`。请分享原链接，转载、剪辑、配乐复用不在上述开放授权内。 |
| 实拍视频、照片和同学投稿 | 原始实拍及投稿不随工程公开。默认仅供建模参考。除非另获授权，不把原片、照片或可识别个人的信息加入公开包。 |
| 校名题字、校徽、标志、既有建筑与雕塑所涉第三方权利、Astra 导览员形象、头像和其他未列入开放范围的媒体 | 不随代码或造型一并授权。包括贴图和模型中嵌入的相关元素。复用时按实际权利取得许可或替换。项目是个人复原，不能代表学校或暗示校方背书。 |
| 地图和参考资料 | 地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 处理。公开使用请保留可见署名，涉及衍生数据库还应遵守 ODbL 的共享及提供数据等条款。部分轮廓参考 Esri World Imagery、校内路线图及其他影像。项目不授予原始影像、第三方底图或其中受保护数据的权利。 |
| `duel/` 与 `arcade/` 中的第三方作品角色与未署名音效 | `duel/`（含 `duel/index.html`、`duel/app/`、`duel/assets/`）与 `arcade/index.html` 中涉及《咒术回战》（© 芥见下下 / 集英社）的角色名称、外观造型、招式名称及 `arcade/index.html` 内置音效仅作个人非商业同人玩法演示，**明确排除在 MIT 与 CC BY-SA 4.0 开放授权及商业使用范围之外**。二次分发或商用前须自行替换为原创形象、文案与合法授权音效。 |
| 商业品牌标识（「大运 / DAYUN」等） | `campus/play-extras.js`、`campus/extras/dayun-truck.glb` 与 `workflow/extras/build_dayun_truck.py` 中出现的「大运 / DAYUN」文字及图形仅为校园网络梗与个人模型演示，与品牌方无任何官方合作、背书或授权关系；相关商业商标权利归原权利人所有，不在 MIT / CC BY-SA 4.0 开放授权范围内。 |
| 外部资源与软件 | [Poly Haven](https://polyhaven.com/license) 的相关天空与扫描素材为 CC0。Three.js 及其加载器和控件、fflate、meshoptimizer（Copyright (c) 2016-2026 Arseny Kapoulkine）按各自 MIT 声明使用，马善政字体按 SIL OFL 1.1 使用。其他依赖、运行环境、游戏程序与游戏资产适用各自条款。 |

仓库的 [CREDITS.txt](CREDITS.txt) 保留来源与第三方声明。网站和离线包另有 `campus/credits.txt`、`walk/LICENSE.txt`、`lite/license.txt` 和 `assets/brush-license.txt`。压缩、转换格式或嵌入二进制文件不会改变各部分的许可。

本说明只涉及许可人有权授予的权利。未约定开放的内容不因公开下载而自动获得授权。各许可证原文及适用法律中的例外与限制不受本说明影响。

### 西操校订与《闭馆铃》

战役、方块世界和雪球场景内的原创造型与自制材质沿用本页的 CC BY-SA 4.0。录制工具中的示例钟声、警报和汽笛为项目自制，供随工具使用，音频本身未按 MIT 单独授权。原游戏、游戏实录、角色皮肤、商业曲源、私人实拍和未列入开放范围的媒体均不在本次 MIT 授权内。

### 方块校园 63.5 写实光影版与《闭馆铃》1.2.2

- **方块校园 63.5**：63.5 存档内的原创建筑光照重布、校园地标路径点配置与自制 labPBR 1.3 材质设计沿用 CC BY-SA 4.0，光影调参配置（`workflow/mc635/photon_v1.4.zip.txt`）与配套脚本按 MIT 许可提供。PCL2 整合包内按原样随附的第三方模组与光影（Fabric API / Indium 按 Apache-2.0；Continuity / Iris Shaders 按 LGPL-3.0-only；Sodium 按 PolyForm Shield 1.0.0；Photon Shaders v1.4 按 Photon Shaders License Agreement 允许非商业/免费整合包再分发；Xaero's Minimap 26.6.0 与 Xaero's World Map 1.47.0 为 xaero96 保留所有权利作品，依作者主页声明允许在免费、非盈利整合包内附带并保留官方页面署名链接：[Modrinth 小地图](https://modrinth.com/mod/xaeros-minimap) / [Modrinth 大地图](https://modrinth.com/mod/xaeros-world-map)）均保留各自上游许可说明与来源链接，不改变其原始许可条款；Minecraft 游戏本体须另行正版取得。
- **《闭馆铃》v1.2.2**：正式五章战役包发布于 Steam 创意工坊，`workflow/bell/cb63_crest_kb.nut` 物理击退脚本按 MIT 许可开源。自定义武器中的校徽造型与贴图元素适用本页“单独处理的内容”，不随代码或 CC BY-SA 4.0 一并授权，仅作校园还原与玩家模组使用。
