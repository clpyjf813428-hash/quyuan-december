# 《闭馆铃》警报与专属武器脚本

## 1. 警报控流（v1.1.0+）

第二章电闸等场景事件使用 `cb63_north_alarm.nut` / `cb63_south_alarm.nut`。把对应的 `.nut` 挂在现场设备上，由原地图单次 relay 发送 `CallScriptFunction CBAlarm`。脚本以设备为中心，在 Source 局部坐标中为原战役选点；换地图时需重新布点。

触发后，半径 1120 单位内已有六只普通感染者，或全图已有二十八只时，不额外生成。其他情况先减去已有数量，再检查每名存活队员与候选点的距离、视线。每次最多请求六只，原生导演仍会按游戏节奏刷怪。

## 2. 曲师大校徽「击退 100」物理脚本（v1.2.2）

`cb63_crest_kb.nut` 用于《曲园 · 闭馆铃》五章版（v1.2.2）专属近战武器 `qfnu_crest`：

- **特殊感染者 / Tank（`CTerrorPlayer`）**：先解除地面附着与安全抬升，再施加高初速击飞向量（Tank 水平 `2250 u/s`、垂直 `560 u/s`，普特水平 `2750 u/s`、垂直 `820 u/s`），并在下一 tick 复核防止引擎阻尼吞掉击退。
- **普通感染者 / Witch（NextBot）**：接管短时弹道积分与射线碰撞检测（绕过 NextBot 地面速度钳制），触墙或落地后结算撞击伤害。
- **前向扇形冲击波**：单次挥击可将近处前方尸群同步震飞，且严格跳过所有生还者队友。
- **事件自愈注册**：根表常驻 `::CBCrestKB` 与周期性 `EnsureRegistered()`，避免过图或回合重启时 `ScriptMode_Init` 清空 `GameEventCallbacks`。

## 3. 正式版本获取（Steam 创意工坊）

v1.2.2 起移除原第四章宿舍门禁，精简为五章并发布至 Steam 创意工坊（两套独立版本二选一，请勿同时启用）：

- **五合一单包整合版（推荐，967 MB）**：https://steamcommunity.com/sharedfiles/filedetails/?id=3860857579
- **原五分包版入口（Part 1/5 主包）**：https://steamcommunity.com/sharedfiles/filedetails/?id=3860439516

正式创意工坊 VPK 已完整内置上述脚本与资源，正常游玩无需开启作弊，也不要在 `addons/` 中重复放置散装脚本。本目录 Squirrel 脚本源码按仓库根目录 [MIT 许可](../../LICENSE) 开源；校徽图案与游戏本体资产不随脚本一并授权。
