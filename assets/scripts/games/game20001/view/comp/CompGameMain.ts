/**
 * @file CompGameMain.ts
 * @description 坦克大战 20001 主界面组件：摇杆控制移动 + 帧同步
 * @category 游戏 20001 / 组件
 *
 * 分层参考 24 点：
 *   GameScene     —— 场景初始化与显示视图
 *   GameView      —— 包加载与视图注册
 *   CompGameMain  —— 界面业务：摇杆移动、位置同步、帧同步收发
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
/** 最大前进速度：推杆超过阈值后满杆时的速度（像素/秒） */
const MAX_SPEED = 300;
/** 转向角速度（弧度/秒），约 172°/s */
const TURN_SPEED = 3.0;
/** 推杆比例阈值：低于它只转向不前进 */
const MOVE_THRESHOLD = 0.5;
/** 移动更新间隔，与逻辑帧一致 30Hz */
const MOVE_INTERVAL_MS = 33;
/** INPUT.buttons 的 bit0：本帧在移动 */
const BTN_MOVING = 0x01;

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
    /** 本帧是否在移动 */
    private _moving = false;
    /** 车头朝向（弧度，屏幕坐标 y 向下） */
    private _heading = 0;

    private _moveTimer: ReturnType<typeof setInterval> | null = null;

    /**
     * @method onConstruct
     * @description 构造完成：初始化位置、启动移动循环、连接帧同步
     */
    protected onConstruct(): void {
        super.onConstruct();
        this.initPosition();
        this.startMoveLoop();
        this.connectFrameSync();
    }

    /**
     * @method onDestroy
     * @description 销毁：停循环、断帧同步
     */
    protected onDestroy(): void {
        super.onDestroy();
        this.stopMoveLoop();
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
    }

    /** 摇杆组件（FGUI 生成基类的字段，运行时是 CompJoystick 子类） */
    private get joystick(): CompJoystick | null {
        return (this.UI_COMP_JOYSTICK as unknown as CompJoystick) || null;
    }

    // ------------------------------------------------------------ 移动

    /**
     * @method initPosition
     * @description 记录 UI_BTN_TEST 初始位置
     * @private
     */
    private initPosition(): void {
        if (!this.UI_BTN_TEST) {
            Logger.error("CompGameMain: UI_BTN_TEST 未绑定");
            return;
        }
        this._localX = Math.round(this.UI_BTN_TEST.x);
        this._localY = Math.round(this.UI_BTN_TEST.y);
        this.updateText();
        Logger.log("CompGameMain init, pos=", this._localX, this._localY);
    }

    /**
     * @method startMoveLoop
     * @description 30Hz 根据摇杆方向与强度移动
     * @private
     */
    private startMoveLoop(): void {
        this.stopMoveLoop();
        this._moveTimer = setInterval(() => this.tickMove(), MOVE_INTERVAL_MS);
    }

    /** 停止移动循环 */
    private stopMoveLoop(): void {
        if (this._moveTimer !== null) {
            clearInterval(this._moveTimer);
            this._moveTimer = null;
        }
    }

    /**
     * @method tickMove
     * @description 每帧按摇杆推进位置，并夹在屏幕范围内
     * @private
     */
    private tickMove(): void {
        const joy = this.joystick;
        if (!joy || !this.UI_BTN_TEST) {
            return;
        }

        const ratio = joy.ratio;
        if (ratio <= 0) {
            this._moving = false;
            this.updateText();
            return;
        }

        const dt = MOVE_INTERVAL_MS / 1000;

        // 车头朝摇杆方向转，受最大角速度限制
        let diff = joy.angle - this._heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const maxTurn = TURN_SPEED * dt;
        this._heading += Math.max(-maxTurn, Math.min(maxTurn, diff));

        // 只有推杆超过阈值才有前进速度，低于阈值原地转向
        const speed = ratio > MOVE_THRESHOLD
            ? MAX_SPEED * (ratio - MOVE_THRESHOLD) / (1 - MOVE_THRESHOLD)
            : 0;
        this._moving = speed > 0;

        if (speed > 0) {
            const step = speed * dt;
            const maxX = Math.max(0, this.width - this.UI_BTN_TEST.width);
            const maxY = Math.max(0, this.height - this.UI_BTN_TEST.height);
            this._localX = Math.round(Math.min(maxX, Math.max(0, this._localX + Math.cos(this._heading) * step)));
            this._localY = Math.round(Math.min(maxY, Math.max(0, this._localY + Math.sin(this._heading) * step)));
            this.UI_BTN_TEST.setPosition(this._localX, this._localY);
        }

        // 视觉上把按钮转到车头方向
        this.UI_BTN_TEST.rotation = this._heading * 180 / Math.PI;
        this.updateText();
    }

    /**
     * @method updateText
     * @description 显示当前坐标
     * @private
     */
    private updateText(): void {
        if (this.UI_BTN_TEST && this.UI_BTN_TEST.UI_TXT_POS) {
            const deg = Math.round(this._heading * 180 / Math.PI);
            this.UI_BTN_TEST.UI_TXT_POS.text = `L(${this._localX},${this._localY}) H${deg}`;
        }
    }

    /**
     * @method appendRemote
     * @description 显示远端玩家坐标（远端在移动时同步其位置）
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
     * @description 取当前房间所在游戏网关端口，用于匹配帧同步端点
     * @private
     */
    private getGatewayPort(): string {
        const gatewayUrl = DataCenter.instance.gameGatewayUrl || "";
        const matched = /:(\d+)\/?$/.exec(gatewayUrl);
        return matched ? matched[1] : "";
    }

    /**
     * @method connectFrameSync
     * @description 建立帧同步连接，把移动状态作为输入上报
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
                const pos = this.localPos;
                const joy = this.joystick;
                return {
                    buttons: this._moving ? BTN_MOVING : 0,
                    aim: joy ? joy.aimValue : 0,
                    x: pos.x,
                    y: pos.y,
                    heading: Math.round((this._heading + Math.PI) / (Math.PI * 2) * 255) & 0xff,
                };
            },
            onFrame: (frame: number, entries) => {
                for (const entry of entries) {
                    if (entry.seat === client.seat) {
                        continue;
                    }
                    // 位置：远端在移动时同步（本地也在动时以本地为准）
                    if ((entry.buttons & BTN_MOVING) !== 0 && !this._moving && this.UI_BTN_TEST) {
                        this._localX = entry.x;
                        this._localY = entry.y;
                        this.UI_BTN_TEST.setPosition(entry.x, entry.y);
                    }
                    // 朝向：本地没在操作摇杆时，跟随远端车头角度
                    const localActive = !!this.joystick && this.joystick.ratio > 0;
                    if (!localActive && this.UI_BTN_TEST) {
                        const deg = entry.heading / 255 * 360 - 180;
                        this.UI_BTN_TEST.rotation = deg;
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
                Logger.log("CompGameMain RTT", rtt, "ms");
            },
        });

        client.connect();
        this._client = client;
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
