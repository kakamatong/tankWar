/**
 * @file CompGameMain.ts
 * @description 坦克大战 20001 主界面：编排战场（CompGameMap）与操作（CompCtrl）+ 帧同步
 * @category 游戏 20001 / 组件
 */

import * as fgui from "fairygui-cc";
import FGUICompGameMain from "@fgui/game20001/FGUICompGameMain";
import { ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { Logger } from "@frameworks/utils/Utils";
import { FrameSyncClient } from "@game20001/net/FrameSyncClient";
import { createTransport, isWeChatMiniGame } from "@frameworks/net/TransportFactory";
import { TransportConfig } from "@frameworks/net/ITransport";
import "./CompGameMap";
import "./CompCtrl";
import { CompGameMap } from "./CompGameMap";
import { CompCtrl } from "./CompCtrl";

/** 坦克大战游戏 ID */
const GAME_ID = 20001;
/** 逻辑步长：30Hz */
const STEP_INTERVAL_MS = 33;
/** INPUT.buttons 的 bit0：本帧在移动 */
const BTN_MOVING = 0x01;
/** INPUT.buttons 的 bit1：后退挡（车尾方向前进） */
const BTN_REVERSE = 0x02;

/**
 * @class CompGameMain
 * @description 游戏主界面
 */
@ViewClass({ curveScreenAdapt: true })
export class CompGameMain extends FGUICompGameMain {
    /** 帧同步客户端 */
    private _client: FrameSyncClient | null = null;
    /** 战场 */
    private _map: CompGameMap | null = null;
    /** 操作 */
    private _ctrl: CompCtrl | null = null;
    /** 逻辑步进定时器 */
    private _stepTimer: ReturnType<typeof setInterval> | null = null;
    /** 本地是否操作过（操作过就不再接受远端覆盖，避免自己的车被拉走） */
    private _hasLocalInput = false;

    /**
     * @method onConstruct
     * @description 拿到战场/操作组件，启动步进与帧同步
     */
    protected onConstruct(): void {
        super.onConstruct();
        this._map = (this.UI_COMP_GAME_MAP as unknown as CompGameMap) || null;
        this._ctrl = (this.UI_COMP_CTRL as unknown as CompCtrl) || null;
        if (!this._map || !this._ctrl) {
            Logger.error("CompGameMain: 战场或操作组件未注册子类");
        }
        this.startStepLoop();
        this.connectFrameSync();
    }

    /**
     * @method onDestroy
     * @description 清理
     */
    protected onDestroy(): void {
        super.onDestroy();
        this.stopStepLoop();
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
    }

    // ------------------------------------------------------------ 步进

    /**
     * @method startStepLoop
     * @description 30Hz 用操作输入推进战场
     * @private
     */
    private startStepLoop(): void {
        this.stopStepLoop();
        this._stepTimer = setInterval(() => this.tick(), STEP_INTERVAL_MS);
    }

    /** 停止步进 */
    private stopStepLoop(): void {
        if (this._stepTimer !== null) {
            clearInterval(this._stepTimer);
            this._stepTimer = null;
        }
    }

    /**
     * @method tick
     * @description 单帧推进
     * @private
     */
    private tick(): void {
        if (!this._map || !this._ctrl) {
            return;
        }
        const dt = STEP_INTERVAL_MS / 1000;
        if (this._ctrl.throttle > 0) {
            this._hasLocalInput = true;
        }
        this._map.step(this._ctrl.steerAngle, this._ctrl.throttle, this._ctrl.gear, dt);
    }

    // ------------------------------------------------------------ 帧同步

    /**
     * @method buildTransport
     * @description 按平台选择帧同步通道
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
     * @description 取房间所在游戏网关端口
     * @private
     */
    private getGatewayPort(): string {
        const gatewayUrl = DataCenter.instance.gameGatewayUrl || "";
        const matched = /:(\d+)\/?$/.exec(gatewayUrl);
        return matched ? matched[1] : "";
    }

    /**
     * @method connectFrameSync
     * @description 连接帧同步，上报操作输入
     * @private
     */
    private connectFrameSync(): void {
        const dc = DataCenter.instance;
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
                const moving = !!this._map && this._map.moving;
                const heading = this._map ? this._map.heading : 0;
                const reverse = !!this._ctrl && this._ctrl.gear < 0;
                return {
                    buttons: (moving ? BTN_MOVING : 0) | (reverse ? BTN_REVERSE : 0),
                    aim: this._ctrl ? this._ctrl.aimValue : 0,
                    x: this._map ? this._map.tankX : 0,
                    y: this._map ? this._map.tankY : 0,
                    heading: Math.round((heading + Math.PI) / (Math.PI * 2) * 255) & 0xff,
                };
            },
            onFrame: (frame: number, entries) => {
                // 本地已经开始操作后，不再用远端数据覆盖自己的坦克
                if (!this._map || this._hasLocalInput) {
                    return;
                }
                for (const entry of entries) {
                    if (entry.seat === client.seat) {
                        continue;
                    }
                    this._map.applyRemote(entry.x, entry.y, entry.heading, (entry.buttons & BTN_MOVING) !== 0);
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
}

// 覆盖 FGUI 生成类的注册，createObject 时实例化成子类
fgui.UIObjectFactory.setExtension(CompGameMain.URL, CompGameMain);
