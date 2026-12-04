# 坦克大战客户端 20001 骨架

## 屏幕方向

- 已改为横屏：设计分辨率 1688×776，微信小游戏 `deviceOrientation: landscape`
- 大厅/登录等 24 点时期按竖屏设计的 UI，后续需要按横屏重新排版

## 当前状态

- 已清理上一款游戏的逻辑、FGUI 包、协议、音频、单机模拟器与旧文档
- 大厅/登录/匹配/私房/排行榜/邮件/背包/签到/道具/个人中心等通用模块保留
- `GameScene` 目前只显示占位文本，坦克渲染尚未接入
- `AuthGame` 已改为加载 `game20001` 协议占位
- 单机入口 `connectLocalGame` 暂时返回失败，避免误进空场景

## 传输层骨架

传输层已归到框架公共层：

- `assets/scripts/frameworks/net/ITransport.ts`：传输抽象，帧同步逻辑不感知 UDP/WebSocket
- `assets/scripts/frameworks/net/UdpTransport.ts`：微信小游戏 UDP，底层 SDK 调用统一走 `MiniGameUtils`
- `assets/scripts/frameworks/net/WsTransport.ts`：浏览器 WebSocket（二进制 ArrayBuffer）
- `assets/scripts/frameworks/net/TransportFactory.ts`：按平台自动选择
- `assets/scripts/frameworks/utils/sdk/MiniGameUtils.ts`：新增 `createUDPSocket/udpBind/udpSend/udpClose` 等 wx 接口封装

20001 业务层保留：

- `assets/scripts/games/game20001/net/FrameProtocol.ts`：16 字节头 + HELLO/ACK/INPUT/FRAME/PING，与服务端 `frameSync/wire.lua`、`games/20001/proto.lua` 对齐
- `assets/scripts/games/game20001/net/FrameSyncClient.ts`：HELLO 握手、30Hz 输入采样、帧接收、心跳

Web 端当前走 WebSocket；服务端还需要一个同协议的 WS 帧网关（待做）。微信小游戏直接走现有 `udpGate`。

## 后续接入顺序

1. `games/game20001/` 下建立客户端游戏模块
2. 用 Cocos 渲染坦克、子弹、地图（参考图：格子迷宫 + 自由角度坦克）
3. 实现 `frameSync` 客户端：
   - 60fps 采样、30Hz 合并发送
   - UDP HELLO 拿 sid、seat、起始帧
   - 2~3 帧输入缓冲
   - 按 frame 执行逻辑、渲染插值
   - 断线重连、追帧
4. 把 `GameScene` 里的占位文本替换为真实游戏视图

## 协议

- 控制面：wss + sproto（`assets/protocol/game20001` 目前是占位）
- 战斗面：UDP 固定二进制（服务端 `frameSync/wire.lua` + `games/20001/proto.lua`）
- 客户端 UDP 包头需与服务端保持一致：magic(2) + ver(1) + cmd(1) + sid(8) + seq(4)
