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
    /** 是否已拿到地图（没拿到不跑逻辑，避免用空地图推进） */
    private _mapReady = false;
    /** 地图兜底计时器：服务端迟迟不发时允许用本地外框图继续 */
    private _mapFallbackTimer: ReturnType<typeof setTimeout> | null = null;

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
        this.startMapFallback();
    }

    /**
     * @method onDestroy
     * @description 清理
     */
    protected onDestroy(): void {
        super.onDestroy();
        this.stopStepLoop();
        if (this._mapFallbackTimer !== null) {
            clearTimeout(this._mapFallbackTimer);
            this._mapFallbackTimer = null;
        }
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
        if (!this._map || !this._ctrl || !this._mapReady) {
            return;
        }
        const dt = STEP_INTERVAL_MS / 1000;
        // 本地预测：用当前摇杆立刻推进，不等服务器回帧
        this._map.stepSelf(this._ctrl.steerAngle, this._ctrl.throttle, this._ctrl.gear, dt);
    }

    /**
     * @method startMapFallback
     * @description 2 秒内没收到地图就放行（服务端未升级时也能跑），只兜底不覆盖
     * @private
     */
    private startMapFallback(): void {
        if (this._mapFallbackTimer !== null) {
            clearTimeout(this._mapFallbackTimer);
        }
        this._mapFallbackTimer = setTimeout(() => {
            this._mapFallbackTimer = null;
            if (!this._mapReady) {
                Logger.warn("CompGameMain: 2s 内未收到地图，使用本地外框图继续");
                this._mapReady = true;
            }
        }, 2000);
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
                // 只上报指令：摇杆 + 挡位
                const reverse = !!this._ctrl && this._ctrl.gear < 0;
                return {
                    buttons: reverse ? BTN_REVERSE : 0,
                    aim: this._ctrl ? this._ctrl.aimValue : 0,
                };
            },
            onMap: (bytes) => {
                // 地图在开局第一帧之前下发，解码成功后解除逻辑帧门禁
                const ok = this._map ? this._map.applyMapBytes(bytes) : false;
                this._mapReady = true;
                if (!ok) {
                    Logger.error("CompGameMain: 地图解码失败，沿用本地外框");
                }
            },
            onFrame: (frame: number, entries) => {
                if (!this._map) {
                    return;
                }
                // 远端不传坐标，只传输入；这里用对方的输入重放一步
                const dt = STEP_INTERVAL_MS / 1000;
                for (const entry of entries) {
                    if (entry.seat === client.seat) {
                        continue;
                    }
                    this._map.stepOther(entry.aim, entry.buttons, dt);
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
