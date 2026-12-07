# FGUI 视图分层技术规范

> 适用：Cocos Creator + fairygui-cc 的各类游戏界面（大厅、游戏内、弹窗）。
> 参考实现：`games/game10003`（24 点）、`games/game20001`（坦克大战）。

## 1. 设计目标

- 一个界面只做一件事：**场景负责搭台、View 负责加载、Comp 负责业务**
- 业务逻辑不散落在场景脚本里，避免"换个入口进游戏就少一半功能"
- FGUI 生成代码只补不删，业务通过继承 + 注册替换的方式挂上去

## 2. 目录与命名

```text
assets/scripts/
├── scene/
│   └── GameScene.ts                       场景入口，只搭台
├── fgui/<pkg>/                             FGUI 自动生成，禁止手改
│   ├── FGUIGameView.ts                     视图基类（含 UI_COMP_MAIN）
│   ├── FGUICompGameMain.ts                 主组件基类（含 UI_BTN_xxx）
│   └── FGUICompXxx.ts                      子组件基类
└── games/gameXXXXX/
    ├── net/                                协议、帧同步客户端
    ├── data/                               数据模型
    └── view/
        ├── GameView.ts                     视图子类，只做包加载与注册
        └── comp/
            └── CompGameMain.ts             主界面业务
```

命名约定：

| 层 | 命名 | 示例 |
|---|---|---|
| FGUI 生成 | `FGUI<组件名>` | `FGUIGameView`、`FGUICompGameMain` |
| 业务子类 | 去掉 FGUI 前缀 | `GameView`、`CompGameMain` |
| FGUI 控件字段 | `UI_<类型>_<用途>` | `UI_BTN_TEST`、`UI_TXT_POS` |
| 业务子组件 | `Comp<用途>` | `CompPlayers`、`CompCtrl` |

## 3. 三层职责

### 3.1 Scene（`scene/GameScene.ts`）

只做三件事：

1. `fgui.GRoot.create()`
2. `GameView.showView()`
3. 环境相关的东西（背景音乐、GM 按钮）

```ts
@ccclass("GameScene")
export class GameScene extends Component {
    start() {
        this.initView();
    }
    private initView(): void {
        fgui.GRoot.create();
        GameView.showView();
    }
}
```

**禁止**：连网络、拿 DataCenter 的 roomid、处理 UI 事件、写业务状态。

### 3.2 View（`games/gameXXXXX/view/GameView.ts`）

只负责"包加载 + 视图注册"，不写业务：

```ts
import "@game20001/view/comp/CompGameMain";
import FGUIGameView from "@fgui/game20001/FGUIGameView";
import { PackageLoad, ViewClass } from "@frameworks/Framework";
import * as fgui from "fairygui-cc";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";

@ViewClass()
@PackageLoad([FGUI_PACKAGE.GAME_20001, FGUI_PACKAGE.COMMON])
export class GameView extends FGUIGameView {}

fgui.UIObjectFactory.setExtension(GameView.URL, GameView);
```

要点：

- 第一行必须是 `import "<本游戏>/view/comp/CompGameMain";`，让子类注册先于 `createObject`
- `@PackageLoad` 列出本视图和子组件用到的所有 FGUI 包（含 common 里的通用按钮）
- 末尾 `setExtension(GameView.URL, GameView)` 覆盖生成类的注册
- 需要对外接口时，用 getter 转发给 `CompGameMain`，不要在这里做逻辑

### 3.3 Comp（`games/gameXXXXX/view/comp/CompGameMain.ts`）

全部界面业务都在这里：

```ts
@ViewClass({ curveScreenAdapt: true })
export class CompGameMain extends FGUICompGameMain {
    protected onConstruct(): void {
        super.onConstruct();   // 基类已绑定 UI_BTN_xxx
        this.initDrag();
        this.connectFrameSync();
    }

    protected onDestroy(): void {
        super.onDestroy();
        this._client?.stop();
    }
}

fgui.UIObjectFactory.setExtension(CompGameMain.URL, CompGameMain);
```

职责边界：

- 控件事件（FGUI `onClick` / `TOUCH_*`）在这里绑定
- 网络（`GameSocketManager` / `FrameSyncClient`）在这里建立与销毁
- 数据状态（DataCenter / GameData）在这里读写
- 子组件通过 `UI_COMP_XXX` 字段访问，不要用 `getChild("名字")`

## 4. 创建时序

```text
GameScene.start()
  └─ fgui.GRoot.create()
  └─ GameView.showView()            ← 基类静态方法
       ├─ @PackageLoad 先 loadPackages
       ├─ UIPackage.createObject("pkg", "GameView")
       │    └─ 子节点按 URL 实例化：UI_COMP_MAIN -> CompGameMain
       │         └─ onConstruct(): super 绑控件 -> 业务初始化 -> 连网络
       └─ makeFullScreen() + GRoot.addChild
```

## 5. 依赖清单

### 5.1 必需依赖（缺一不可）

| 依赖 | 来源 | 缺失后果 |
|---|---|---|
| FGUI 包 `<pkg>.bin` + 图集 | FGUI 编辑器导出到 `assets/fgui/` | 创建对象失败，界面白屏 |
| FGUI 生成类 `FGUIGameView` / `FGUIComp...` | 编辑器"生成代码" | 没有 `UI_xxx` 字段和 `onConstruct` 绑定，只能退化手写 |
| `ViewClass` / `PackageLoad` / `PackageManager` | `frameworks` | 无法注册子类、无法按需加载包 |
| `PackageConfig` 包名枚举 | `datacenter` | `@PackageLoad` 无法引用 |
| `fgui.GRoot` | fairygui-cc | 界面无渲染根节点 |
| 场景脚本挂载 | Cocos 编辑器 | 场景不进逻辑 |

### 5.2 可选依赖

| 依赖 | 用途 | 当前 20001 状态 |
|---|---|---|
| `SoundManager` + 音频资源 | 背景音乐/音效 | **缺**：只有 `sound/lobby/bg.mp3`，没有 20001 的 BGM |
| `appConfig.frameWsUrlMap` / `frameUdpPortMap` | 按房间所在节点选帧同步端点（9003→9030、9006→9031） | 已配 |
| GM 包（`gm`）+ `GmView` | 开发环境调试按钮 | 具备（`assets/fgui/gm.bin`） |

## 6. 自查清单

新增一个界面时逐条确认：

- [ ] FGUI 包已导出到 `assets/fgui/`，`PackageConfig` 有对应枚举
- [ ] 编辑器已生成 `FGUIGameView` / `FGUICompGameMain`（有 `UI_xxx` 字段）
- [ ] `GameView` 是空壳 + `@PackageLoad` + `setExtension`
- [ ] `GameView` 首行 import 了 `CompGameMain`
- [ ] 所有业务在 `CompGameMain`：事件、网络、数据
- [ ] `Scene` 里没有 `DataCenter` / `Socket` / 业务判断
- [ ] `onConstruct` 里先 `super.onConstruct()`
- [ ] `onDestroy` 里释放定时器、Socket、事件监听
- [ ] 子组件用 `UI_COMP_XXX` 字段访问，不用 `getChild("name")`

## 7. 常见错误

| 错误写法 | 问题 | 正确做法 |
|---|---|---|
| `view.getChild("n0") as CompGameMain` | 类型断言不会实例化，运行时仍是基类 | 先 `setExtension`，再 `createObject` |
| 业务写在 `GameScene` | 换个入口/场景就失效 | 全部下沉到 `CompGameMain` |
| 手写 `getChild("UI_BTN_TEST")` | 控件改名就崩，且丢类型 | 用生成基类的 `UI_BTN_TEST` 字段 |
| `GameView` 里连 Socket | 视图复用（弹窗/复用场景）时重复连接 | 交给 `CompGameMain` |
| 忘记 `setExtension` | 拿到的是生成基类，业务方法不存在 | 类底部注册子类 |
