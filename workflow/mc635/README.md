# 方块校园 63.5 · Blender 写实光影版（Java 1.20.1）

本版本在**完整保留 63.4 原存档不动**的前提下，面向 Minecraft Java 1.20.1（Fabric）对校园材质、幕墙玻璃、图书馆全层光照和光影色彩做了写实重调，使实机观感贴近 Blender 渲染原图。

## 主要改动

1. **自制 labPBR 1.3 写实材质包（`quyuan-pbr-resources-63.5.zip`）**
   - 配套反照率（albedo）、法线贴图（`_n.png`）与高光粗糙度贴图（`_s.png`），匹配曲园日照校区冬季色卡（陶土红墙、浅灰花岗岩铺装、冬日草坪与树木配色、清爽预制顶棚）。
   - 为教学楼与图书馆幕墙玻璃配置 **Continuity CTM** 无缝连接纹理，消除方块接缝。
2. **图书馆五层顶棚光照重做（`quyuan-java-1.20.1-63.5.zip`）**
   - 替换旧版图书馆内稀疏的眼平点光源（原 3,224 处 `light[15]` 导致的明暗斑驳与顶棚发黑），改为覆盖 1F–5F 室内的 89,214 处连续 `1×1` 顶棚面光源（`light[13]`），并微调 C 楼门廊采光，消除棋盘格与过曝。
3. **Blender 色调对齐的 Photon v1.4 预设（`photon_v1.4.zip.txt`）**
   - 启用 `TEXTURE_FORMAT_LAB`、法线/高光贴图、ACES 色调映射（`tonemap_aces_full`）、6500K 中性白平衡、关闭自动曝光漂移、温和 `BLOCKLIGHT_I=0.58`，避免室内泛黄或过曝。
4. **PCL2 拖入即用整合包（`quyuan-pcl2-modpack-63.5.zip`）**
   - 同时提供 `mcbbs.packmeta` 与 `manifest.json`，直接拖进 PCL2 启动器窗口即可自动安装 Fabric 0.16.10 + 必要渲染模组 + 写实材质包 + Photon 光影预设 + 63.5 存档。
   - 随包附带 `THIRD_PARTY_LICENSES.txt`、`LICENSE`、`LICENSES/CC-BY-SA-4.0.txt` 与 `CREDITS.txt`，完整履行第三方模组与光影的许可声明义务。

## 整合包内第三方组件及上游许可

| 组件 | 版本 | 许可 | 上游仓库 |
| --- | --- | --- | --- |
| Fabric API | `0.92.13+1.20.1` | Apache-2.0 | https://github.com/FabricMC/fabric |
| Indium | `1.0.36+mc1.20.1` | Apache-2.0 | https://github.com/comp500/Indium |
| Continuity | `3.0.0+1.20.1` | LGPL-3.0-only | https://github.com/PepperCode1/Continuity |
| Iris Shaders | `1.7.6+mc1.20.1` | LGPL-3.0-only | https://github.com/IrisShaders/Iris |
| Sodium | `0.5.13+mc1.20.1` | PolyForm Shield 1.0.0 | https://github.com/CaffeineMC/sodium-fabric |
| Photon Shaders | `v1.4` | Photon Shaders License Agreement | 完整许可正文保留于 `photon_v1.4.zip/LICENSE` |
| Xaero's Minimap (含 xaerolib 1.7.3) | `26.6.0` | All Rights Reserved（允许免费非盈利整合包按原样附带） | https://modrinth.com/mod/xaeros-minimap · https://www.curseforge.com/minecraft/mc-mods/xaeros-minimap |
| Xaero's World Map (含 xaerolib 1.7.3) | `1.47.0` | All Rights Reserved（允许免费非盈利整合包按原样附带） | https://modrinth.com/mod/xaeros-world-map · https://www.curseforge.com/minecraft/mc-mods/xaeros-world-map |

## 常用传送命令

进入存档后在聊天栏输入（需单人允许作弊或创造/旁观模式）：

- `/function quyuan:tour` — 打开校园地标传送菜单
- `/function quyuan:study` — 图书馆自习区
- `/function quyuan:archery` — 西操射艺场地
- `/function quyuan:slope` — 西操板房下坡
