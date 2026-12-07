/**
 * @file GameScene.ts
 * @description 坦克大战 20001 游戏场景：显示 GameView，并把 UI_BTN_TEST 的拖拽坐标通过帧同步通道分发
 * @category 场景
 */

import { _decorator, Component } from "cc";
import * as fgui from "fairygui-cc";
import { DataCenter } from "@datacenter/Datacenter";
import { GameView } from "@game20001/view/GameView";
import { Logger } from "@frameworks/utils/Utils";
import { FrameSyncClient } from "@game20001/net/FrameSyncClient";
import { createTransport, isWeChatMiniGame } from "@frameworks/net/TransportFactory";
import { TransportConfig } from "@frameworks/net/ITransport";

const { ccclass } = _decorator;

/** 坦克大战游戏 ID */
const GAME_ID = 20001;

/**
 * @class GameScene
 * @description 游戏场景入口：创建 FGUI 视图 + 帧同步客户端
 * @category 场景
 */
@ccclass("GameScene")
export class GameScene extends Component {
    /** 游戏视图 */
    private _view: GameView | null = null;
    /** 帧同步客户端 */
    private _client: FrameSyncClient | null = null;

    async start() {
        this.initFGUI();
        const ok = await new Promise<boolean>((resolve) => {
            GameView.showView(undefined, resolve);
        });
        if (!ok) {
            Logger.error("GameScene: GameView 创建失败");
            return;
        }
        this._view = GameView.instance as GameView;
        this.connectFrameSync();
    }

    /**
     * @method initFGUI
     * @description 确保 FGUI 根节点存在（单独进游戏场景时也要能渲染）
     * @private
     */
    private initFGUI(): void {
        try {
            if (!fgui.GRoot.inst) {
                fgui.GRoot.create();
            }
        } catch (error) {
            fgui.GRoot.create();
        }
    }

    /**
     * @method buildTransport
     * @description 按平台选择帧同步通道：微信小游戏走 UDP，浏览器走 WebSocket
     * @private
     */
    private buildTransport(): TransportConfig | null {
        const appConfig: any = DataCenter.instance.appConfig || {};
        if (isWeChatMiniGame()) {
            const host = appConfig.frameUdpHost || appConfig.udpPublicHost;
            const port = Number(appConfig.frameUdpPort || appConfig.udpPublicPort || 0);
            if (!host || !port) {
                Logger.warn("GameScene: 未配置 UDP 帧同步地址");
                return null;
            }
            return { host, port };
        }
        const url = appConfig.frameWsUrl;
        if (!url) {
            Logger.warn("GameScene: 未配置 frameWsUrl");
            return null;
        }
        return { url };
    }

    /**
     * @method connectFrameSync
     * @description 建立帧同步连接，把本地拖拽坐标作为输入上报
     * @private
     */
    private connectFrameSync(): void {
        const dc = DataCenter.instance;
        const roomid = Number(dc.roomid || 0);
        const userid = dc.userid;
        if (!roomid || !userid) {
            Logger.warn("GameScene: 缺少 roomid/userid，跳过帧同步连接", roomid, userid);
            return;
        }

        const transportConfig = this.buildTransport();
        if (!transportConfig) {
            return;
        }

        const client = new FrameSyncClient(createTransport(), {
            gameid: GAME_ID,
            roomid,
            userid,
            token: dc.loginToken || "",
            transport: transportConfig,
            // 拖拽坐标作为输入的一部分上报
            getInput: () => {
                const pos = this._view ? this._view.localPos : { x: 0, y: 0 };
                return { buttons: 0, aim: 0, x: pos.x, y: pos.y };
            },
            onFrame: (frame: number, entries) => {
                if (!this._view) {
                    return;
                }
                for (const entry of entries) {
                    if (entry.seat === client.seat) {
                        continue;
                    }
                    this._view.appendRemote(entry.seat, entry.x ?? 0, entry.y ?? 0);
                }
            },
            onReady: (seat: number, frame: number) => {
                Logger.log("GameScene: 帧同步就绪 seat=", seat, "frame=", frame);
            },
            onError: (error: unknown) => {
                Logger.error("GameScene: 帧同步错误", error);
            },
        });

        client.connect();
        this._client = client;
    }

    onDestroy(): void {
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
        GameView.hideView();
        this._view = null;
    }
}
