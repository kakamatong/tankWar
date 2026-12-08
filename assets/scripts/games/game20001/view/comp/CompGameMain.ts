/**
 * @file CompGameMain.ts
 * @description 坦克大战 20001 主界面组件：拖拽交互 + 帧同步连接全部收在这里
 * @category 游戏 20001 / 组件
 *
 * 分层参考 24 点：
 *   GameScene     —— 只负责场景初始化与显示视图
 *   GameView      —— 只负责包加载与视图注册
 *   CompGameMain  —— 界面业务：拖拽、坐标显示、帧同步收发
 */

import * as fgui from "fairygui-cc";
import FGUICompGameMain from "@fgui/game20001/FGUICompGameMain";
import { ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { Logger } from "@frameworks/utils/Utils";
import { FrameSyncClient } from "@game20001/net/FrameSyncClient";
import { createTransport, isWeChatMiniGame } from "@frameworks/net/TransportFactory";
import { TransportConfig } from "@frameworks/net/ITransport";
import "./CompJoystick";
import { CompJoystick } from "./CompJoystick";

/** 坦克大战游戏 ID */
const GAME_ID = 20001;

/**
 * @class CompGameMain
 * @description 游戏主界面组件
 */
@ViewClass({ curveScreenAdapt: true })
export class CompGameMain extends FGUICompGameMain {
    /** 帧同步客户端 */
    private _client: FrameSyncClient | null = null;

    /** 本地坐标（FGUI 坐标系：左上原点、y 向下） */
    private _localX = 0;
    private _localY = 0;

    private _dragging = false;
    /** 本地是否真的拖动过；没拖过时不上报坐标，避免覆盖远端 */
    private _hasLocalDrag = false;
    /** 按下时手指相对按钮左上角的偏移（FGUI 单位） */
    private _grabDX = 0;
    private _grabDY = 0;

    /**
     * @method onConstruct
     * @description 构造完成：初始化拖拽、显示坐标、建立帧同步
     */
    protected onConstruct(): void {
        super.onConstruct();
        this.initDrag();
        this.connectFrameSync();
    }

    /**
     * @method onDestroy
     * @description 销毁：断帧同步
     */
    protected onDestroy(): void {
        super.onDestroy();
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
    }

    // ---------------------------------------------------------------- 拖拽

    /**
     * @method initDrag
     * @description 绑定 UI_BTN_TEST 的触摸事件
     * @private
     */
    private initDrag(): void {
        if (!this.UI_BTN_TEST) {
            Logger.error("CompGameMain: UI_BTN_TEST 未绑定");
            return;
        }
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_BEGIN, this.onTouchBegin, this);
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_MOVE, this.onTouchMove, this);
        this.UI_BTN_TEST.on(fgui.Event.TOUCH_END, this.onTouchEnd, this);

        this._localX = Math.round(this.UI_BTN_TEST.x);
        this._localY = Math.round(this.UI_BTN_TEST.y);
        this.updateText();
        Logger.log("CompGameMain init, btn pos=", this._localX, this._localY);
    }

    /**
     * @method getTouchUIPos
     * @description 从 FGUI 事件里取触摸点（UI 坐标）
     * @private
     */
    private getTouchUIPos(evt: any): { x: number; y: number } | null {
        // fairygui-cc 派发的是自己的 Event：位置在 evt.pos（UI 坐标）
        if (evt && evt.pos && typeof evt.pos.x === "number") {
            return { x: evt.pos.x, y: evt.pos.y };
        }
        // 兜底：部分版本会把原生事件挂在 inputEvent / touch 上
        const input = evt && (evt.inputEvent || evt.touch);
        if (input && input.getUILocation) {
            const p = input.getUILocation();
            return { x: p.x, y: p.y };
        }
        return null;
    }

    /** 开始拖拽 */
    private onTouchBegin(evt: any): void {
        const p = this.getTouchUIPos(evt);
        if (!p) {
            return;
        }
        this._dragging = true;
        this._hasLocalDrag = true;
        // 记录手指相对按钮左上角的偏移，拖动时保持这个偏移
        const local = this.toParentLocal(p.x, p.y);
        if (local) {
            this._grabDX = local.x - this.UI_BTN_TEST.x;
            this._grabDY = local.y - this.UI_BTN_TEST.y;
        } else {
            this._grabDX = 0;
            this._grabDY = 0;
        }
        // 手指移出按钮后仍能收到 TOUCH_MOVE
        evt && evt.captureTouch && evt.captureTouch();
    }

    /**
     * @method toParentLocal
     * @description 把 UI 全局坐标换算成父容器（FGUI）坐标
     * @private
     */
    private toParentLocal(x: number, y: number): { x: number; y: number } | null {
        const parent: any = this.UI_BTN_TEST.parent;
        if (parent && typeof parent.globalToLocal === "function") {
            const p = parent.globalToLocal(x, y);
            return { x: p.x, y: p.y };
        }
        return null;
    }

    /**
     * @method onTouchMove
     * @description 跟随手指移动；UI 的 y 向上，FGUI 的 y 向下，所以 y 取反
     */
    private onTouchMove(evt: any): void {
        if (!this._dragging) {
            return;
        }
        const p = this.getTouchUIPos(evt);
        if (!p) {
            return;
        }
        const local = this.toParentLocal(p.x, p.y);
        if (!local) {
            return;
        }
        const x = local.x - this._grabDX;
        const y = local.y - this._grabDY;
        this.UI_BTN_TEST.setPosition(Math.round(x), Math.round(y));

        this._localX = Math.round(x);
        this._localY = Math.round(y);
        this.updateText();
    }

    /** 结束拖拽 */
    private onTouchEnd(): void {
        this._dragging = false;
        Logger.log("CompGameMain drag end", this._localX, this._localY);
    }

    /**
     * @method updateText
     * @description 刷新坐标文本
     * @private
     */
    private updateText(): void {
        if (this.UI_BTN_TEST && this.UI_BTN_TEST.UI_TXT_POS) {
            this.UI_BTN_TEST.UI_TXT_POS.text = `L(${this._localX},${this._localY})`;
        }
    }

    /**
     * @method appendRemote
     * @description 显示远端玩家坐标
     */
    public appendRemote(seat: number, x: number, y: number): void {
        if (this.UI_BTN_TEST && this.UI_BTN_TEST.UI_TXT_POS) {
            this.UI_BTN_TEST.UI_TXT_POS.text = `L(${this._localX},${this._localY}) R${seat}(${x},${y})`;
        }
    }

    /** 当前本地坐标（用于帧同步上报） */
    public get localPos(): { x: number; y: number } {
        return { x: Math.max(0, this._localX), y: Math.max(0, this._localY) };
    }

    // ------------------------------------------------------------ 帧同步

    /**
     * @method buildTransport
     * @description 按平台选择帧同步通道：微信小游戏走 UDP，浏览器走 WebSocket
     * @private
     */
    private buildTransport(): TransportConfig | null {
        const appConfig: any = DataCenter.instance.appConfig || {};
        // 按房间所在游戏节点的 wss 端口，选对应的帧同步端点
        const gatewayPort = this.getGatewayPort();

        if (isWeChatMiniGame()) {
            const host = appConfig.frameUdpHost || appConfig.udpPublicHost;
            const portMap = appConfig.frameUdpPortMap || {};
            const port = Number(portMap[gatewayPort] || appConfig.frameUdpPort || appConfig.udpPublicPort || 0);
            if (!host || !port) {
                Logger.warn("CompGameMain: 未配置 UDP 帧同步地址", gatewayPort);
                return null;
            }
            return { host, port };
        }

        const urlMap = appConfig.frameWsUrlMap || {};
        const url = urlMap[gatewayPort] || appConfig.frameWsUrl;
        if (!url) {
            Logger.warn("CompGameMain: 未配置 frameWsUrl", gatewayPort);
            return null;
        }
        return { url };
    }

    /**
     * @method getGatewayPort
     * @description 取当前房间所在的游戏网关端口（如 9003 / 9006），用于匹配帧同步端点
     * @private
     */
    private getGatewayPort(): string {
        const gatewayUrl = DataCenter.instance.gameGatewayUrl || "";
        const matched = /:(\d+)\/?$/.exec(gatewayUrl);
        return matched ? matched[1] : "";
    }

    /**
     * @method connectFrameSync
     * @description 建立帧同步连接，把本地拖拽坐标作为输入上报
     * @private
     */
    private connectFrameSync(): void {
        const dc = DataCenter.instance;
        // 房间号是 64 位，必须按字符串保留；与帧会话 sid 无关
        const roomId = dc.roomid || "";
        const userid = dc.userid;
        if (!roomId || roomId === "0" || !userid) {
            Logger.warn("CompGameMain: 缺少 roomId/userid，跳过帧同步连接", roomId, userid);
            return;
        }

        const transportConfig = this.buildTransport();
        if (!transportConfig) {
            return;
        }

        const client = new FrameSyncClient(createTransport(), {
            gameid: GAME_ID,
            roomId,
            userid,
            token: dc.loginToken || "",
            transport: transportConfig,
            getInput: () => {
                // 0xFFFF 表示"本帧没有坐标"，避免没拖过的一方把对面拉回初始位置
                const aim = this.joystick ? this.joystick.aimValue : 0;
                if (!this._hasLocalDrag) {
                    return { buttons: 0, aim, x: 0xffff, y: 0xffff };
                }
                const pos = this.localPos;
                return { buttons: 0, aim, x: pos.x, y: pos.y };
            },
            onFrame: (frame: number, entries) => {
                for (const entry of entries) {
                    if (entry.seat === client.seat) {
                        continue;
                    }
                    if (entry.x === 0xffff) {
                        continue;
                    }
                    // 远端拖到哪里，本地按钮就跟到哪里（自己正在拖时以自己为准）
                    if (!this._dragging) {
                        this.UI_BTN_TEST.setPosition(entry.x, entry.y);
                    }
                    this.appendRemote(entry.seat, entry.x, entry.y);
                }
            },
            onReady: (seat: number, frame: number) => {
                Logger.log("CompGameMain: 帧同步就绪 seat=", seat, "frame=", frame);
            },
            onError: (error: unknown) => {
                Logger.error("CompGameMain: 帧同步错误", error);
            },
            onRtt: (rtt: number) => {
                // RTT 用于后续动态帧缓冲，这里先打日志观察
                Logger.log("CompGameMain RTT", rtt, "ms");
            },
        });

        client.connect();
        this._client = client;
    }

    /** 摇杆组件（FGUI 生成基类的字段，运行时是 CompJoystick 子类） */
    private get joystick(): CompJoystick | null {
        return (this.UI_COMP_JOYSTICK as unknown as CompJoystick) || null;
    }

    // ------------------------------------------------------------- 按钮

    /** 关闭按钮 */
    onBtnClose(): void {
        Logger.log("CompGameMain onBtnClose");
    }

    /** 测试按钮点击 */
    onBtnTest(): void {
        Logger.log("CompGameMain onBtnTest");
    }
}

// 覆盖 FGUI 生成类的注册，createObject 时实例化成子类
fgui.UIObjectFactory.setExtension(CompGameMain.URL, CompGameMain);
