/**
 * @file CompGameMain.ts
 * @description 坦克大战 20001 主界面：编排战场（CompGameMap）与操作（CompCtrl）+ 帧同步
 * @category 游戏 20001 / 组件
 */

import * as fgui from "fairygui-cc";
import { Color } from "cc";
import FGUICompGameMain from "@fgui/game20001/FGUICompGameMain";
import { ChangeScene, ViewClass } from "@frameworks/Framework";
import { TipsView } from "@view/common/TipsView";
import { DataCenter } from "@datacenter/Datacenter";
import { ResultView } from "@game20001/view/gameResult/ResultView";
import { TotalResultView } from "@game20001/view/gameResult/TotalResultView";
import { DisbandVoteView } from "@game20001/view/disband/DisbandVoteView";
import { PopMessageView } from "@view/common/PopMessageView";
import { ENUM_POP_MESSAGE_TYPE } from "@datacenter/InterfaceConfig";
import { Logger } from "@frameworks/utils/Utils";
import { FrameSyncClient } from "@game20001/net/FrameSyncClient";
import { createTransport, isWeChatMiniGame } from "@frameworks/net/TransportFactory";
import { TransportConfig } from "@frameworks/net/ITransport";
import "./CompGameMap";
import "./CompCtrl";
import "./CompStepWaitting";
import { CompGameMap } from "./CompGameMap";
import { CompCtrl } from "./CompCtrl";
import { CompStepWaitting } from "./CompStepWaitting";
import { CompWxInvite } from "./CompWxInvite";
import { BTN_FIRE } from "@game20001/battle/BulletSystem";
import { GameSocketManager } from "@frameworks/GameSocketManager";
import { GamePrivateRoom } from "@modules/GamePrivateRoom";
import { SprotoClientReady } from "../../../../../../types/protocol/game20001/c2s";
import {
    SprotoPlayerInfos,
    SprotoRoomEnd,
    SprotoReadyStatus,
    SprotoBattleResult,
    SprotoGameStart,
    SprotoRoomInfo,
    SprotoPlayerEnter,
    SprotoPlayerLeave,
    SprotoPlayerStatusUpdate,
    SprotoPrivateInfo,
    SprotoTeamInfo,
    SprotoTotalResult,
    SprotoVoteDisbandStart,
    SprotoVoteDisbandUpdate,
    SprotoVoteDisbandResult,
    ReadystatusRequest,
    BattleresultRequest,
    GamestartRequest,
    PlayerInfo,
    RoominfoRequest,
    PrivateinfoRequest,
    TeaminfoRequest,
    TotalresultRequest,
    PlayerstatusupdateRequest,
    PlayerenterRequest,
    PlayerleaveRequest,
    VotedisbandstartRequest,
    VotedisbandupdateRequest,
    VotedisbandresultRequest,
} from "../../../../../../types/protocol/game20001/s2c";

/** 坦克大战游戏 ID */
const GAME_ID = 20001;
/** 逻辑步长：30Hz */
const STEP_INTERVAL_MS = 33;
/** INPUT.buttons 的 bit1：后退挡（车尾方向前进） */
const BTN_REVERSE = 0x02;

/**
 * 本地预测 + 回滚重放开关
 *   true  —— 操作零延迟：发输入时先预测，收到服务器帧后回滚重放
 *   false —— 纯服务器帧驱动：操作有 RTT+2 帧延迟，但两端绝对一致
 *
 * 默认关闭；可在 appConfig.rollbackPredict 里覆盖（布尔值），
 * 方便线上不发版切换。
 */
const ROLLBACK_PREDICTION_DEFAULT = true;

/**
 * 快照应用节流（调试用）
 *   1 —— 收到就应用（生产默认，10Hz 快照全部用上）
 *   6 —— 调试用：每 6 个才应用一次，等价于 0.5Hz
 *
 * 正常评估降频不要用这个开关，直接把服务端 SNAPSHOT_EVERY_FRAMES 调大，
 * 客户端保持 1，偏差日志里的 gapFrames 就是真实的两次快照间隔。
 */
const SNAPSHOT_APPLY_EVERY = 1;
/** 服务端 ROOM_END_FLAG.GAME_END：正常结束（结算页已展示，不额外处理） */
const ROOM_END_FLAG_GAME_END = 1;
/** 服务端 PLAYER_STATUS.READY */
const PLAYER_STATUS_READY = 5;
/** 偏差日志最小间隔（毫秒），避免刷屏 */
const DRIFT_LOG_INTERVAL_MS = 1000;
/** 偏差日志阈值：位置/子弹超过这么多像素、朝向超过这么多弧度才打印 */
const DRIFT_LOG_POS_PX = 0.5;
const DRIFT_LOG_HEADING_RAD = 0.002;

/** 安全 JSON 序列化：sproto 的 64 位整数字段（如 roomid）可能解成 BigInt，直接 JSON.stringify 会抛错 */
function stringifySafe(value: any): string {
    try {
        return JSON.stringify(value, (_key, val) => (typeof val === "bigint" ? val.toString() : val));
    } catch (error) {
        return String(value);
    }
}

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
    /** 等待阶段界面 */
    private _waiting: CompStepWaitting | null = null;
    /** 微信好友邀请面板（好友房等待页右侧滑入抽屉） */
    private _wxInvite: CompWxInvite | null = null;
    /** 已应用的最新服务器帧（防止重包/乱序重复推进） */
    private _lastFrame = -1;
    /** 本地坦克的“已确认”状态：服务器帧推进出来的权威状态 */
    private _confirmed: { x: number; y: number; heading: number; moving: boolean } | null = null;
    /** 已预测但还没被服务器帧确认的输入：frame -> 输入 */
    private _pending = new Map<number, { buttons: number; aim: number }>();
    /** 是否已拿到地图（没拿到不跑逻辑，避免用空地图推进） */
    private _mapReady = false;
    /** 最近应用的服务端快照帧 */
    private _lastSnapshotFrame = -1;
    /** 收到的快照数（配合 SNAPSHOT_APPLY_EVERY 做节流） */
    private _snapSeen = 0;
    /** 上次打印偏差日志的时间 */
    private _lastDriftLogMs = 0;
    /** 房间结束回调是否已处理（防止重复触发） */
    private _roomEnded = false;
    /** 是否已收到并展示结算数据（此时 roomEnd 不再强制切回大厅） */
    private _battleResultShown = false;
    /** 小局结算面板延迟显示回调 */
    private _battleResultSchedule: (() => void) | null = null;
    /** 大结算面板延迟显示回调 */
    private _totalResultSchedule: (() => void) | null = null;
    /** 是否已收到 wss 下发的 gameStart */
    private _gameStartReceived = false;
    /** clientReady 响应是否已返回（帧同步端点已就绪） */
    private _endpointsReceived = false;

    /**
     * @method onConstruct
     * @description 拿到战场/操作组件，启动步进与帧同步
     */
    protected onConstruct(): void {
        super.onConstruct();
        DataCenter.instance.resetGamePrivateState();
        this._map = (this.UI_COMP_GAME_MAP as unknown as CompGameMap) || null;
        this._ctrl = (this.UI_COMP_CTRL as unknown as CompCtrl) || null;
        this._waiting = (this.UI_COMP_WAITTING as unknown as CompStepWaitting) || null;
        if (!this._map || !this._ctrl) {
            Logger.error("CompGameMain: 战场或操作组件未注册子类");
        }
        if (!this._waiting) {
            Logger.error("CompGameMain: 等待组件未注册子类");
        } else {
            this._waiting.setChangeTeamHandler((team: number) => {
                void this.requestChangeTeam(team);
            });
        }
        this._wxInvite = (this.UI_COMP_WX_INVITE as unknown as CompWxInvite) || null;
        // 房间结束（只剩一队/超时）由服务端通过 wss 控制通道推送
        GameSocketManager.instance.addServerListen(SprotoRoomEnd, (data: any) => this.onRoomEnd(data));
        // 本房玩家信息（带 seat）由服务端在 clientReady 后通过 wss 推送
        GameSocketManager.instance.addServerListen(SprotoPlayerInfos, (data: any) => this.onPlayerInfos(data));
        // 等待阶段各座位 ready 状态广播
        GameSocketManager.instance.addServerListen(SprotoReadyStatus, (data: any) => this.onReadyStatus(data));
        // 对局结算（只剩一队存活时下发）
        GameSocketManager.instance.addServerListen(SprotoBattleResult, (data: any) => this.onBattleResult(data));
        // 等待阶段结束、正式开局（wss 推送；收到后才连接 UDP / 帧 WebSocket）
        GameSocketManager.instance.addServerListen(SprotoGameStart, (data: any) => this.onGameStart(data));
        // 私人房：房间信息/局数/队伍/准备/进入离开/总结算/投票解散
        GameSocketManager.instance.addServerListen(SprotoRoomInfo, (data: any) => this.onRoomInfo(data));
        GameSocketManager.instance.addServerListen(SprotoPlayerEnter, (data: any) => this.onPlayerEnter(data));
        GameSocketManager.instance.addServerListen(SprotoPlayerLeave, (data: any) => this.onPlayerLeave(data));
        GameSocketManager.instance.addServerListen(SprotoPlayerStatusUpdate, (data: any) => this.onPlayerStatusUpdate(data));
        GameSocketManager.instance.addServerListen(SprotoPrivateInfo, (data: any) => this.onPrivateInfo(data));
        GameSocketManager.instance.addServerListen(SprotoTeamInfo, (data: any) => this.onTeamInfo(data));
        GameSocketManager.instance.addServerListen(SprotoTotalResult, (data: any) => this.onTotalResult(data));
        GameSocketManager.instance.addServerListen(SprotoVoteDisbandStart, (data: any) => this.onVoteDisbandStart(data));
        GameSocketManager.instance.addServerListen(SprotoVoteDisbandUpdate, (data: any) => this.onVoteDisbandUpdate(data));
        GameSocketManager.instance.addServerListen(SprotoVoteDisbandResult, (data: any) => this.onVoteDisbandResult(data));
        this.ctrl_gamestep.selectedIndex = 0;
        this.refreshWaitingUI();
        this.updateRttDisplay(0);
        this.requestEndpoints();
    }

    /**
     * @method updateRttDisplay
     * @description 刷新左上角 RTT 文本：0~100 绿、101~200 黄、>200 红，最大显示 999ms
     * @private
     */
    private updateRttDisplay(rtt: number): void {
        const txt = this.UI_COMP_RTT && this.UI_COMP_RTT.UI_TXT_RTT;
        if (!txt) {
            return;
        }
        const raw = Number.isFinite(rtt) ? Math.round(rtt) : 0;
        const value = Math.min(999, Math.max(0, raw));
        txt.text = `${String(value).padStart(3, "0")}ms`;
        if (value <= 100) {
            txt.color = new Color(0x33, 0xcc, 0x33, 0xff);
        } else if (value <= 200) {
            txt.color = new Color(0xff, 0xcc, 0x00, 0xff);
        } else {
            txt.color = new Color(0xff, 0x33, 0x33, 0xff);
        }
    }

    /**
     * @method onPlayerInfos
     * @description 服务端下发本房玩家信息（带 seat）：按座位存入 DataCenter，供坦克名字/头像等 UI 取用
     * @private
     */
    private onPlayerInfos(data: { infos?: PlayerInfo[] }): void {
        const infos = (data && data.infos) || [];
        DataCenter.instance.gamePlayerInfos = infos;
        this._map?.applyPlayerInfos(infos);
        this.refreshWaitingUI();
        Logger.log("CompGameMain: 收到玩家信息 count=", infos.length, infos.map((i) => `seat${i.seat}:${i.nickname}`).join(" "));
    }

    /** 私人房：房间信息 */
    private onRoomInfo(data: RoominfoRequest): void {
        DataCenter.instance.gameRoomInfo = data || null;
        this.refreshWaitingUI();
        Logger.log(
            "CompGameMain: 房间信息",
            data && data.roomid,
            "status=",
            data && data.roomStatus,
            "players=",
            data && data.nowPlayerNum,
            "/",
            data && data.playerNum,
            "round=",
            data && data.playedCnt,
            "/",
            data && data.playNum
        );
    }

    /** 私人房：局数信息 */
    private onPrivateInfo(data: PrivateinfoRequest): void {
        DataCenter.instance.gamePrivateInfo = data || null;
        this.refreshWaitingUI();
        Logger.log("CompGameMain: 私人房局数", data && data.nowCnt, "/", data && data.maxCnt);
    }

    /** 私人房：队伍调整通知，同步更新本地玩家队伍缓存 */
    private onTeamInfo(data: TeaminfoRequest): void {
        DataCenter.instance.gameTeamInfo = data || null;
        const infos = DataCenter.instance.gamePlayerInfos;
        for (const seatInfo of (data && data.seats) || []) {
            const info = infos.get(seatInfo.seat);
            if (info) {
                info.team = seatInfo.team;
            }
        }
        this.refreshWaitingUI();
        Logger.log("CompGameMain: 队伍信息 teamCount=", data && data.teamCount, stringifySafe((data && data.seats) || []));
    }

    /** 私人房：玩家进入 */
    private onPlayerEnter(data: PlayerenterRequest): void {
        this.refreshWaitingUI();
        Logger.log("CompGameMain: 玩家进入", data && data.userid, "seat=", data && data.seat);
    }

    /** 私人房：玩家离开 */
    private onPlayerLeave(data: PlayerleaveRequest): void {
        this.refreshWaitingUI();
        Logger.log("CompGameMain: 玩家离开", data && data.userid, "seat=", data && data.seat);
    }

    /** 私人房：玩家准备/状态变化 */
    private onPlayerStatusUpdate(data: PlayerstatusupdateRequest): void {
        if (data) {
            for (const info of DataCenter.instance.gamePlayerInfos.values()) {
                if (info.userid === data.userid) {
                    info.status = data.status;
                }
            }
        }
        this.refreshWaitingUI();
        Logger.log("CompGameMain: 玩家状态变化", data && data.userid, "status=", data && data.status);
    }

    /** 私人房：大结算（统一玩家列表/每队总胜场/最终获胜队伍） */
    private onTotalResult(data: TotalresultRequest): void {
        DataCenter.instance.gameTotalResult = data || null;
        Logger.log("CompGameMain: 私人房大结算", stringifySafe(data || {}));
        this._battleResultShown = true;
        // 大结算：收到协议后延迟 0.5s 显示面板
        if (this._totalResultSchedule) {
            this.unschedule(this._totalResultSchedule);
        }
        this._totalResultSchedule = () => {
            this._totalResultSchedule = null;
            if (this._battleResultSchedule) {
                this.unschedule(this._battleResultSchedule);
                this._battleResultSchedule = null;
            }
            // 两个面板叠加显示：大结算盖在小结算上面，不再隐藏小结算
            TotalResultView.showView(data || {});
        };
        this.scheduleOnce(this._totalResultSchedule, 0.5);
    }

    /** 清理结算面板的延迟显示回调 */
    private clearResultTimers(): void {
        if (this._battleResultSchedule) {
            this.unschedule(this._battleResultSchedule);
            this._battleResultSchedule = null;
        }
        if (this._totalResultSchedule) {
            this.unschedule(this._totalResultSchedule);
            this._totalResultSchedule = null;
        }
    }

    /** 私人房：投票解散开始 */
    private onVoteDisbandStart(data: VotedisbandstartRequest): void {
        Logger.log("CompGameMain: 投票解散开始", stringifySafe(data || {}));
        DisbandVoteView.showView(data || {});
    }

    /** 私人房：投票解散状态更新 */
    private onVoteDisbandUpdate(data: VotedisbandupdateRequest): void {
        Logger.log("CompGameMain: 投票解散更新", stringifySafe(data || {}));
        DisbandVoteView.updateVote(data || {});
    }

    /** 私人房：投票解散结果 */
    private onVoteDisbandResult(data: VotedisbandresultRequest): void {
        Logger.log("CompGameMain: 投票解散结果", stringifySafe(data || {}));
        DisbandVoteView.showVoteResult(data || {});
    }

    /**
     * @method onReadyStatus
     * @description 服务端广播等待阶段准备状态：当前已 ready 座位数与剩余等待时间
     * @param data 准备状态数据
     * @private
     */
    private onReadyStatus(data: ReadystatusRequest): void {
        DataCenter.instance.gameReadyStatus = data || null;
        this.refreshWaitingUI();
        const seats = (data && data.readySeats) || [];
        Logger.log(
            "CompGameMain: 等待准备状态",
            data && data.readyCount,
            "/",
            data && data.totalCount,
            "seats=",
            seats.join(","),
            "remain=",
            data && data.remainTime
        );
    }

    /**
     * @method onGameStart
     * @description 服务端通过 wss 下发游戏开始：此时才允许连接帧同步（UDP / 帧 WebSocket）
     * @param data 开局数据
     * @private
     */
    private onGameStart(data: GamestartRequest): void {
        this._gameStartReceived = true;
        this.clearResultTimers();
        ResultView.hideView();
        this.ctrl_gamestep.selectedIndex = 1;
        this._wxInvite && this._wxInvite.forceClose();
        this.updateWaitingButtons();
        this.updateRoomHintText((data as any).roundNum);
        this._battleResultShown = false;
        this._lastFrame = -1;
        this._lastSnapshotFrame = -1;
        this._snapSeen = 0;
        this._mapReady = false;
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
        this.resetConfirmed();
        Logger.log(
            "CompGameMain: 收到游戏开始 round=",
            data && (data as any).roundNum,
            "startFrame=",
            data && data.startFrame,
            "startTime=",
            data && data.startTime
        );
        this.tryConnectFrameSync();
    }

    /**
     * @method onBattleResult
     * @description 服务端结算数据：对局时长、胜利队伍及按队伍分组的座位战绩/积分/名次
     * @param data 结算数据
     * @private
     */
    private onBattleResult(data: BattleresultRequest): void {
        Logger.log(
            "CompGameMain: 对局结算 winTeam=",
            data && data.winTeam,
            "gameTime=",
            data && data.gameTime,
            "teams=",
            stringifySafe((data && data.teams) || [])
        );
        // 对局已结束，停掉帧同步，展示结算页（roomEnd 紧随其后到达，不再切场景）
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
        const dc = DataCenter.instance;
        const privateInfo = dc.gamePrivateInfo;
        const hasMoreRounds = !!dc.gameRoomInfo && !!privateInfo && (privateInfo.nowCnt || 0) < (privateInfo.maxCnt || 0);
        if (hasMoreRounds) {
            // 私人房多局：本局打完回到局间等待，底层切回等待界面，结算面板仍按金币场样式展示
            this._gameStartReceived = false;
            this.ctrl_gamestep.selectedIndex = 0;
            this.refreshWaitingUI();
            Logger.log(
                "CompGameMain: 私人房本局结束，等待下一局",
                privateInfo && privateInfo.nowCnt,
                "/",
                privateInfo && privateInfo.maxCnt
            );
        }
        this._battleResultShown = true;
        // 小局结算：收到协议后延迟 0.3s 再显示面板
        if (this._battleResultSchedule) {
            this.unschedule(this._battleResultSchedule);
        }
        this._battleResultSchedule = () => {
            this._battleResultSchedule = null;
            ResultView.showView(data);
        };
        this.scheduleOnce(this._battleResultSchedule, 0.3);
    }

    /**
     * @method onRoomEnd
     * @description 服务端房间结束：停帧同步、提示并回大厅
     * @private
     */
    private onRoomEnd(data: { code?: number }): void {
        if (this._roomEnded) {
            return;
        }
        this._roomEnded = true;
        Logger.log("CompGameMain: 房间结束 code=", data && data.code);
        this._wxInvite && this._wxInvite.forceClose();
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
        if (data && data.code === ROOM_END_FLAG_GAME_END) {
            // 正常结束：保留结算页，不额外弹窗
            return;
        }
        // 异常结束（等待超时/对局超时等）：弹窗告知并确认后回大厅
        PopMessageView.showView({
            title: "温馨提示",
            content: "房间已经解散",
            type: ENUM_POP_MESSAGE_TYPE.NUM1SURE,
            sureBack: () => {
                ChangeScene("LobbyScene");
            },
        });
    }

    /**
     * @method requestEndpoints
     * @description 进游戏区后向房间请求帧同步端点（clientReady 的响应里带 udpUrl / frameWsUrl），
     *              拿到之后再连帧同步；请求失败也继续走，让 buildTransport 打出明确告警。
     * @private
     */
    private async requestEndpoints(): Promise<void> {
        try {
            Logger.log("CompGameMain: 请求帧端点 clientReady");
            const resp = await GameSocketManager.instance.callToServer<SprotoClientReady.Response>(SprotoClientReady, { ready: 1 });
            const dc = DataCenter.instance;
            dc.gameUdpUrl = resp?.udpUrl || "";
            dc.gameFrameWsUrl = resp?.frameWsUrl || "";
            Logger.log("CompGameMain: 房间下发帧端点", dc.gameUdpUrl, dc.gameFrameWsUrl);
        } catch (error: any) {
            Logger.warn("CompGameMain: clientReady 请求失败", error && error.message ? error.message : error);
        }
        this._endpointsReceived = true;
        this.tryConnectFrameSync();
    }

    /**
     * @method tryConnectFrameSync
     * @description 帧同步端点与 gameStart 都就绪后才连接；保证开局前不建立 UDP / 帧 WebSocket
     * @private
     */
    private tryConnectFrameSync(): void {
        if (this._client || !this._endpointsReceived || !this._gameStartReceived || this._roomEnded) {
            return;
        }
        this.connectFrameSync();
    }

    /**
     * @method onDestroy
     * @description 清理
     */
    protected onDestroy(): void {
        super.onDestroy();
        this.clearResultTimers();
        GameSocketManager.instance.removeServerListen(SprotoRoomEnd);
        GameSocketManager.instance.removeServerListen(SprotoPlayerInfos);
        GameSocketManager.instance.removeServerListen(SprotoReadyStatus);
        GameSocketManager.instance.removeServerListen(SprotoBattleResult);
        GameSocketManager.instance.removeServerListen(SprotoGameStart);
        GameSocketManager.instance.removeServerListen(SprotoRoomInfo);
        GameSocketManager.instance.removeServerListen(SprotoPlayerEnter);
        GameSocketManager.instance.removeServerListen(SprotoPlayerLeave);
        GameSocketManager.instance.removeServerListen(SprotoPlayerStatusUpdate);
        GameSocketManager.instance.removeServerListen(SprotoPrivateInfo);
        GameSocketManager.instance.removeServerListen(SprotoTeamInfo);
        GameSocketManager.instance.removeServerListen(SprotoTotalResult);
        GameSocketManager.instance.removeServerListen(SprotoVoteDisbandStart);
        GameSocketManager.instance.removeServerListen(SprotoVoteDisbandUpdate);
        GameSocketManager.instance.removeServerListen(SprotoVoteDisbandResult);
        if (this._client) {
            this._client.stop();
            this._client = null;
        }
    }

    // ------------------------------------------------------------ 帧同步

    /**
     * @method buildTransport
     * @description 按平台选择帧同步通道
     * @private
     */
    private buildTransport(): TransportConfig | null {
        // 端点全部由服务端随房间就绪下发（gameRoomReady / 好友房建房、加入的响应），
        // 客户端不再维护任何端口映射配置
        const dc = DataCenter.instance;
        if (isWeChatMiniGame()) {
            const endpoint = this.parseUdpUrl(dc.gameUdpUrl);
            if (!endpoint) {
                Logger.warn("CompGameMain: 房间未下发或无法解析 UDP 帧端点", dc.gameUdpUrl);
                return null;
            }
            return endpoint;
        }

        if (!dc.gameFrameWsUrl) {
            Logger.warn("CompGameMain: 房间未下发 WebSocket 帧端点");
            return null;
        }
        return { url: dc.gameFrameWsUrl };
    }

    /**
     * @method parseUdpUrl
     * @description 解析 udp://host:port 形式的端点（兼容 [IPv6]:port）
     * @private
     */
    private parseUdpUrl(url: string): { host: string; port: number } | null {
        const matched = /^udp:\/\/(\[[^\]]+\]|[^:\/]+):(\d+)\/?$/.exec(url || "");
        if (!matched) {
            return null;
        }
        const host = matched[1].replace(/^\[|\]$/g, "");
        const port = Number(matched[2]);
        if (!host || !port) {
            return null;
        }
        return { host, port };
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
                // 只上报指令：摇杆 + 挡位 + 开火
                const reverse = !!this._ctrl && this._ctrl.gear < 0;
                const fire = !!this._ctrl && this._ctrl.fireHeld;
                return {
                    buttons: (reverse ? BTN_REVERSE : 0) | (fire ? BTN_FIRE : 0),
                    aim: this._ctrl ? this._ctrl.aimValue : 0,
                };
            },
            onMap: (bytes) => {
                // 地图在开局第一帧之前下发，解码成功后解除逻辑帧门禁
                const ok = this._map ? this._map.applyMapBytes(bytes) : false;
                this._mapReady = true;
                // 确认态基线：出生点包在后面，会在 onSpawn 里再重置一次
                this.resetConfirmed();
                if (!ok) {
                    Logger.error("CompGameMain: 地图解码失败，沿用本地外框");
                }
            },
            onGameConfig: (params) => {
                if (this._map) {
                    this._map.setParams(params);
                }
            },
            onSnapshot: (snapshot) => {
                if (!this._map || !this._mapReady) {
                    return;
                }
                if (snapshot.frame < this._lastFrame) {
                    return;
                }
                const gapFrames = snapshot.frame - this._lastSnapshotFrame;

                // 偏差统计：应用前先量一下“本地自己跑了 gapFrames 帧后偏了多少”，只读不改状态。
                // 只有超出阈值才打日志（每秒最多一行），正常的 1 秒低频快照不会刷屏。
                const drift = this._map.snapshotDrift(snapshot);
                const driftBad =
                    drift.pos > DRIFT_LOG_POS_PX ||
                    drift.heading > DRIFT_LOG_HEADING_RAD ||
                    drift.bullet > DRIFT_LOG_POS_PX ||
                    drift.missing > 0 ||
                    drift.extra > 0 ||
                    drift.flags !== "";
                const now = Date.now();
                if (driftBad && now - this._lastDriftLogMs >= DRIFT_LOG_INTERVAL_MS) {
                    this._lastDriftLogMs = now;
                    Logger.warn("FrameSync 快照偏差 gapFrames=", gapFrames, this._map.diffSnapshot(snapshot));
                }

                // 调试节流：appConfig.snapshotApplyEvery > 1 时才跳过部分快照（默认 1，收到就应用）
                this._snapSeen++;
                const applyEvery = this.snapshotApplyEvery();
                if (applyEvery > 1 && this._snapSeen % applyEvery !== 0) {
                    return;
                }
                this._map.applySnapshot(snapshot);
                this._lastSnapshotFrame = snapshot.frame;
                const localHash = this._map.getStateHash(snapshot.frame);
                if (snapshot.stateHash && localHash !== snapshot.stateHash) {
                    Logger.warn("FrameSync 快照哈希不一致 frame=", snapshot.frame, "server=", snapshot.stateHash, "local=", localHash);
                }
                this._lastFrame = Math.max(this._lastFrame, snapshot.frame);
                this._confirmed = this._map.getSelfSnapshot();

                // 丢弃已被快照覆盖的预测，再从权威状态追到当前预测位置
                for (const f of Array.from(this._pending.keys())) {
                    if (f <= snapshot.frame) {
                        this._pending.delete(f);
                    }
                }
                if (this.isRollbackEnabled()) {
                    const frames = Array.from(this._pending.keys()).sort((a, b) => a - b);
                    for (const f of frames) {
                        const input = this._pending.get(f);
                        if (input) {
                            this._map.stepSelfFromAim(input.aim, input.buttons, STEP_INTERVAL_MS / 1000);
                        }
                    }
                }
            },
            onSpawn: (spawns) => {
                if (!this._map) {
                    return;
                }
                this._map.applySpawns(spawns, client.seat);
                // 出生点确定后才是真正的模拟起点
                this.resetConfirmed();
            },
            onInputSample: (frame: number, buttons: number, aim: number) => {
                // 输入发出的同时本地预测一步，操作不卡 RTT
                if (!this.isRollbackEnabled() || !this._map || !this._mapReady) {
                    return;
                }
                this._pending.set(frame, { buttons, aim });
                this._map.stepSelfFromAim(aim, buttons, STEP_INTERVAL_MS / 1000);
            },
            onFrame: (frame: number, entries) => {
                if (!this._map || !this._mapReady) {
                    return;
                }
                // 只按服务器帧推进，避免“本地预测 vs 远端重放”两套模拟各自跑偏
                if (frame <= this._lastFrame) {
                    return;
                }
                this._lastFrame = frame;

                const dt = STEP_INTERVAL_MS / 1000;

                // 按座位升序推进，与服务端 Logic:step 的顺序保持一致
                const orderedEntries = entries.slice().sort((a, b) => a.seat - b.seat);
                if (!this.isRollbackEnabled()) {
                    for (const entry of orderedEntries) {
                        if (entry.seat === client.seat) {
                            this._map.stepSelfFromAim(entry.aim, entry.buttons, dt);
                        } else {
                            this._map.stepSeat(entry.seat, entry.aim, entry.buttons, dt);
                        }
                    }
                } else if (this._confirmed) {
                    // 回到权威状态，再按座位顺序套用这一帧服务器确认的输入
                    this._map.setSelfSnapshot(this._confirmed);
                    for (const entry of orderedEntries) {
                        if (entry.seat === client.seat) {
                            this._map.stepSelfFromAim(entry.aim, entry.buttons, dt);
                            this._confirmed = this._map.getSelfSnapshot();
                        } else {
                            this._map.stepSeat(entry.seat, entry.aim, entry.buttons, dt);
                        }
                    }
                    // 丢掉已被确认的预测输入
                    for (const f of Array.from(this._pending.keys())) {
                        if (f <= frame) {
                            this._pending.delete(f);
                        }
                    }
                }

                // ── 战斗：用本帧确认后的坦克位置推进子弹 ────────────────
                this._map.stepCombat(entries, dt);

                // ── 回滚：确认帧处理完后再重放未确认输入，追到“现在” ──
                if (this.isRollbackEnabled() && this._confirmed) {
                    const frames = Array.from(this._pending.keys()).sort((a, b) => a - b);
                    for (const f of frames) {
                        const input = this._pending.get(f);
                        if (input) {
                            this._map.stepSelfFromAim(input.aim, input.buttons, dt);
                        }
                    }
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
                this.updateRttDisplay(rtt);
            },
        });

        client.connect();
        this._client = client;
    }

    /**
     * @method resetConfirmed
     * @description 重置“已确认态”基线；出生点/回滚都以它为准
     * @private
     */
    private resetConfirmed(): void {
        this._confirmed = this._map ? this._map.getSelfSnapshot() : null;
        this._pending.clear();
    }

    /**
     * @method isRollbackEnabled
     * @description 读开关：appConfig.rollbackPredict 优先，未配置时用默认值
     * @private
     */
    private isRollbackEnabled(): boolean {
        const cfg: any = DataCenter.instance.appConfig || {};
        return typeof cfg.rollbackPredict === "boolean" ? cfg.rollbackPredict : ROLLBACK_PREDICTION_DEFAULT;
    }

    /**
     * @method snapshotApplyEvery
     * @description 快照应用节流：appConfig.snapshotApplyEvery 优先，未配置时用默认值
     *              1 = 每个快照都应用（生产），6 = 等价 0.5Hz（调参用）
     * @private
     */
    private snapshotApplyEvery(): number {
        const cfg: any = DataCenter.instance.appConfig || {};
        const value = Number(cfg.snapshotApplyEvery);
        if (Number.isFinite(value) && value >= 1) {
            return Math.floor(value);
        }
        return SNAPSHOT_APPLY_EVERY;
    }

    // ------------------------------------------------------- 等待界面

    /** 当前是否私人房：有 roomInfo 或 shortRoomid>0（匹配房 shortRoomid=0） */
    private isPrivateRoom(): boolean {
        const dc = DataCenter.instance;
        return !!dc.gameRoomInfo || (dc.shortRoomid || 0) > 0;
    }

    /** 同步房间模式控制器：0 匹配房 / 1 私人房 */
    private syncRoomMode(): void {
        const roomMode = this.isPrivateRoom() ? 1 : 0;
        if (this.ctrl_roommode && this.ctrl_roommode.selectedIndex !== roomMode) {
            this.ctrl_roommode.selectedIndex = roomMode;
        }
    }

    /** 刷新等待页面与准备/开始按钮 */
    private refreshWaitingUI(): void {
        this.syncRoomMode();
        this._waiting && this._waiting.refresh();
        this.updateWaitingButtons();
        this.updateRoomHintText();
    }

    /** 私人房左上角信息：等待显示房间号，对局中显示局数 x/y；匹配房隐藏 */
    private updateRoomHintText(roundNum?: number): void {
        if (!this.UI_TXT_KEY || !this.UI_TXT_VALUE) {
            return;
        }
        const dc = DataCenter.instance;
        if (!this.isPrivateRoom()) {
            this.UI_TXT_KEY.text = "";
            this.UI_TXT_VALUE.text = "";
            return;
        }
        if (this.ctrl_gamestep.selectedIndex === 0) {
            const roomInfo = dc.gameRoomInfo;
            const shortId = (roomInfo && roomInfo.shortRoomid) || dc.shortRoomid || 0;
            this.UI_TXT_KEY.text = "房间号：";
            this.UI_TXT_VALUE.text = String(shortId).padStart(6, "0");
            return;
        }
        const privateInfo = dc.gamePrivateInfo;
        const roomInfo = dc.gameRoomInfo;
        const nowCnt = roundNum || (privateInfo && privateInfo.nowCnt) || (roomInfo && roomInfo.playedCnt) || 0;
        const maxCnt = (privateInfo && privateInfo.maxCnt) || (roomInfo && roomInfo.playNum) || 0;
        this.UI_TXT_KEY.text = "局数：";
        this.UI_TXT_VALUE.text = `${nowCnt}/${maxCnt}`;
    }

    /** 找到自己所在座位 */
    private findSelfSeat(): number | null {
        const dc = DataCenter.instance;
        for (const [seat, info] of dc.gamePlayerInfos) {
            if (info && info.userid === dc.userid) {
                return seat;
            }
        }
        return null;
    }

    /** 自己是否已准备 */
    private isSelfReady(): boolean {
        const dc = DataCenter.instance;
        const seat = this.findSelfSeat();
        if (seat == null) {
            return false;
        }
        const readySeats = (dc.gameReadyStatus && dc.gameReadyStatus.readySeats) || [];
        if (readySeats.indexOf(seat) >= 0) {
            return true;
        }
        const info = dc.gamePlayerInfos.get(seat);
        return !!info && info.status === PLAYER_STATUS_READY;
    }

    /** 等待阶段按钮：房主显示开始游戏，其他玩家显示准备/取消准备 */
    private updateWaitingButtons(): void {
        const dc = DataCenter.instance;
        const privateRoom = this.isPrivateRoom();
        const roomInfo = dc.gameRoomInfo;
        const waiting = this.ctrl_gamestep.selectedIndex === 0;
        const owner = !!roomInfo && roomInfo.owner === dc.userid;

        const showReady = privateRoom && waiting && !!roomInfo && !owner;
        const showStart = privateRoom && waiting && !!roomInfo && owner;
        this.UI_BTN_READY.visible = showReady;
        this.UI_BTN_START.visible = showStart;
        if (showReady) {
            const btn: any = this.UI_BTN_READY;
            if (btn) {
                btn.title = this.isSelfReady() ? "取消准备" : "准备";
            }
        }
    }

    /** 准备/取消准备按钮 */
    onBtnReady(): void {
        Logger.log("CompGameMain onBtnReady");
        void this.requestGameReady(this.isSelfReady() ? 0 : 1);
    }

    /** 房主开始游戏按钮 */
    onBtnStart(): void {
        Logger.log("CompGameMain onBtnStart");
        void this.requestOwnerStartGame();
    }

    /**
     * @method onBtnInvite
     * @description 邀请好友按钮：打开右侧滑入的微信好友邀请面板（仅好友房等待阶段可点）
     */
    onBtnInvite(): void {
        if (!this.isPrivateRoom() || this.ctrl_gamestep.selectedIndex !== 0) {
            return;
        }
        const dc = DataCenter.instance;
        const shortId = Number((dc.gameRoomInfo && dc.gameRoomInfo.shortRoomid) || dc.shortRoomid || 0);
        if (!Number.isFinite(shortId) || shortId <= 0) {
            TipsView.showView({ content: "房间号尚未同步，请稍后再试" });
            return;
        }
        const roomId = String(Math.floor(shortId)).padStart(6, "0");
        Logger.log("CompGameMain: 打开好友邀请面板 roomId=", roomId);
        this._wxInvite && this._wxInvite.open(roomId);
    }

    // ------------------------------------------------------ 私人房交互

    /** 玩家准备/取消准备 */
    public async requestGameReady(ready: number = 1): Promise<any> {
        try {
            const res = await GamePrivateRoom.instance.gameReady(ready);
            Logger.log("CompGameMain: gameReady", ready, res && res.code, res && res.msg);
            if (res && res.code === 0) {
                TipsView.showView({ content: res.msg || "操作失败" });
            }
            return res;
        } catch (error: any) {
            Logger.warn("CompGameMain: gameReady 请求失败", error && error.message ? error.message : error);
            return null;
        }
    }

    /** 房主开局 */
    public async requestOwnerStartGame(): Promise<any> {
        try {
            const res = await GamePrivateRoom.instance.ownerStartGame();
            Logger.log("CompGameMain: ownerStartGame", res && res.code, res && res.msg);
            if (res && res.code === 0) {
                TipsView.showView({ content: res.msg || "操作失败" });
            }
            return res;
        } catch (error: any) {
            Logger.warn("CompGameMain: ownerStartGame 请求失败", error && error.message ? error.message : error);
            return null;
        }
    }

    /** 换队：仅自己换，成功后服务端广播 teamInfo */
    public async requestChangeTeam(team: number): Promise<any> {
        try {
            const res = await GamePrivateRoom.instance.changeTeam(team);
            Logger.log("CompGameMain: changeTeam", team, res && res.code, res && res.msg);
            if (res && res.code === 0) {
                TipsView.showView({ content: res.msg || "操作失败" });
            }
            return res;
        } catch (error: any) {
            Logger.warn("CompGameMain: changeTeam 请求失败", error && error.message ? error.message : error);
            return null;
        }
    }

    /** 离开房间（房主离开会直接解散） */
    public async requestLeaveRoom(): Promise<any> {
        try {
            const res = await GamePrivateRoom.instance.leaveRoom();
            Logger.log("CompGameMain: leaveRoom", res && res.code, res && res.msg);
            return res;
        } catch (error: any) {
            Logger.warn("CompGameMain: leaveRoom 请求失败", error && error.message ? error.message : error);
            return null;
        }
    }

    /** 房主解散房间 */
    public async requestDissolveRoom(): Promise<any> {
        try {
            const res = await GamePrivateRoom.instance.dissolveRoom();
            Logger.log("CompGameMain: dissolveRoom", res && res.code, res && res.msg);
            return res;
        } catch (error: any) {
            Logger.warn("CompGameMain: dissolveRoom 请求失败", error && error.message ? error.message : error);
            return null;
        }
    }

    /** 发起投票解散 */
    public async requestVoteDisband(reason: string = ""): Promise<any> {
        try {
            const res = await GamePrivateRoom.instance.voteDisbandRoom(reason);
            Logger.log("CompGameMain: voteDisbandRoom", res && res.code, res && res.msg);
            if (res && res.code === 0) {
                TipsView.showView({ content: res.msg || "操作失败" });
            }
            return res;
        } catch (error: any) {
            Logger.warn("CompGameMain: voteDisbandRoom 请求失败", error && error.message ? error.message : error);
            return null;
        }
    }

    /** 响应投票解散 */
    public async requestVoteDisbandResponse(voteId: number, agree: number): Promise<any> {
        try {
            const res = await GamePrivateRoom.instance.voteDisbandResponse(voteId, agree);
            Logger.log("CompGameMain: voteDisbandResponse", voteId, agree, res && res.code, res && res.msg);
            return res;
        } catch (error: any) {
            Logger.warn("CompGameMain: voteDisbandResponse 请求失败", error && error.message ? error.message : error);
            return null;
        }
    }

    // ------------------------------------------------------------- 按钮

    /** 关闭/退出按钮 */
    onBtnClose(): void {
        Logger.log("CompGameMain onBtnClose");
        if (!GameSocketManager.instance.isOpen()) {
            Logger.warn("CompGameMain: 房间 socket 已断开，直接返回大厅");
            ChangeScene("LobbyScene");
            return;
        }
        if (this._roomEnded) {
            ChangeScene("LobbyScene");
            return;
        }
        const dc = DataCenter.instance;
        const isPrivateRoom = !!dc.gameRoomInfo || (dc.shortRoomid || 0) > 0;
        const inGame = this.ctrl_gamestep.selectedIndex === 1;
        if (isPrivateRoom && !inGame) {
            // gameRoomInfo.playedCnt 只在进房时下发，局间可能还是旧的 0；私有信息 nowCnt 才是当前已打局数
            const playedCnt = Math.max(Number(dc.gameRoomInfo?.playedCnt || 0), Number(dc.gamePrivateInfo?.nowCnt || 0));
            const isOwner = !!dc.gameRoomInfo && dc.gameRoomInfo.owner === dc.userid;
            if (playedCnt <= 0 && !isOwner) {
                // 还没开始过任何一局：非房主直接退出房间，不解散房间
                PopMessageView.showView({
                    title: "温馨提示",
                    content: "确定要退出房间吗？",
                    type: ENUM_POP_MESSAGE_TYPE.NUM2,
                    sureBack: () => {
                        void this.requestLeaveRoom().then((res) => {
                            if (res && res.code === 1) {
                                ChangeScene("LobbyScene");
                            } else {
                                TipsView.showView({ content: res?.msg || "退出房间失败" });
                            }
                        });
                    },
                });
                return;
            }
            // 房主开局前直接解散；开局后局间等待阶段发起投票解散
            PopMessageView.showView({
                title: "温馨提示",
                content: "确定要解散房间吗？",
                type: ENUM_POP_MESSAGE_TYPE.NUM2,
                sureBack: () => {
                    if (playedCnt <= 0 && isOwner) {
                        void this.requestDissolveRoom();
                    } else {
                        void this.requestVoteDisband("");
                    }
                },
            });
            return;
        }
        TipsView.showView({ content: "游戏中无法退出" });
    }
}

// 覆盖 FGUI 生成类的注册，createObject 时实例化成子类
fgui.UIObjectFactory.setExtension(CompGameMain.URL, CompGameMain);
