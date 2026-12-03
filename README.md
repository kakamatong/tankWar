# tankWar

坦克大战微信小游戏客户端，基于 Cocos Creator 3.8.8 + TypeScript + FairyGUI。

- 游戏 ID：20001
- 网络：控制消息走 wss，战斗输入/帧广播走 UDP（帧同步）
- 服务端：freeGame（skynet + Lua）
- 当前状态：客户端骨架，已清理 24 点残留；坦克渲染、UDP 客户端、帧同步逻辑待接入

## 目录

- `assets/scripts/frameworks/`：Socket、声音、事件、工具等通用框架
- `assets/scripts/modules/`：登录、匹配、进房等业务模块
- `assets/scripts/view/`：大厅、登录、匹配、邮件等 UI 视图
- `assets/scripts/fgui/`：FairyGUI 自动生成基类
- `assets/scripts/games/`：各游戏逻辑（当前待建 `game20001/`）
- `assets/protocol/`：sproto 协议源文件
- `assets/types/protocol/`：sproto 生成的 TypeScript 类型
- `FGUIProject/`：FairyGUI 编辑器工程

## 构建

没有 npm 构建脚本，使用 Cocos Creator IDE 打开工程后构建/预览；`npm install` 仅用于 `extensions/` 下的编辑器扩展。

## 约定

- 所有代码、注释、日志、UI 文本使用中文
- 路径别名见 `tsconfig.json` / `import-map.json`
- 日志统一用 `Logger`，禁止 `console.log`
- FGUI 基类（`assets/scripts/fgui/`）不要手改，业务逻辑写在 `view/` 或 `games/`
