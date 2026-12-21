/**
 * @file FrameSyncClient.ts
 * @description 帧同步客户端骨架：HELLO 握手、输入采样、帧接收、心跳
 * @category 游戏 20001 / 网络
 */

import { Logger } from "@frameworks/utils/Utils";
import { ITransport, TransportConfig } from "@frameworks/net/ITransport";
import { isWeChatMiniGame } from "@frameworks/net/TransportFactory";
import { CMD, FrameEntry, GameParams, GameSnapshot, Sid, SpawnCell, ZERO_SID, concat, packHeader, packHello, packInput, packPing, unpackFrame, unpackGameConfig, unpackHeader, unpackHelloAck, unpackMapPayload, unpackSnapshot, unpackSpawn } from "./FrameProtocol";

/** 一局游戏的连接参数 */
export interface FrameSyncOptions {
    gameid: number;
    /** 房间号（64 位，用字符串传避免精度丢失）；注意与 8 字节会话 sid 区分 */
    roomId: number | string;
    userid: number;
    token: string;
    transport: TransportConfig;
    /** 每 33ms 采样一次输入；x/y 用于拖拽同步验证 */
    getInput: () => { buttons: number; aim: number };
    /** 收到一帧广播 */
    onFrame: (frame: number, entries: FrameEntry[]) => void;
    /** 收到地图（WallMap 网络字节），开局第一帧之前会到 */
    onMap?: (bytes: Uint8Array) => void;
    /** 收到出生点（每个座位一个格子） */
    onSpawn?: (spawns: SpawnCell[]) => void;
    /** 收到基础玩法参数 */
    onGameConfig?: (params: GameParams) => void;
    /** 收到服务端权威快照 */
    onSnapshot?: (snapshot: GameSnapshot) => void;
    /** 每个 INPUT 采样：给出这条输入对应的帧号，供客户端本地预测对齐 */
    onInputSample?: (frame: number, buttons: number, aim: number) => void;
    /** 握手完成 */
    onReady: (seat: number, frame: number) => void;
    /** 连接错误 */
    onError: (error: unknown) => void;
    /** RTT 更新（毫秒，已平滑） */
    onRtt?: (rtt: number) => void;
}

/** 输入采样间隔，30Hz */
const INPUT_INTERVAL_MS = 33;
/** 输入提前量：发未来 2 帧 */
const INPUT_LEAD_FRAMES = 2;
/** 心跳间隔：微信走 UDP，输入包已在保活，心跳只做 RTT 采样；浏览器是 TCP，靠它检测半开连接 */
const PING_INTERVAL_MS_UDP = 5000;
const PING_INTERVAL_MS_WS = 2000;
/** RTT 平滑系数（指数滑动平均） */
const RTT_SMOOTH = 0.2;
/** 未回包的心跳最多保留多久（毫秒），超时丢弃避免堆积 */
const PING_PENDING_TTL = 10000;
/** HELLO 重发间隔：UDP 会丢包，握手必须有重试 */
const HELLO_RETRY_INTERVAL_MS = 400;
/** HELLO 最大重试次数（约 4 秒） */
const HELLO_MAX_ATTEMPTS = 10;
/** 心跳/收包看门狗检查间隔与超时（UDP 无连接，靠无包超时检测断线） */
const WATCHDOG_INTERVAL_MS = 1000;
const RECV_TIMEOUT_MS = 5000;
/** 自动重连最大尝试次数与退避 */
const MAX_RECONNECT_ATTEMPTS = 10;
const RECONNECT_DELAY_BASE_MS = 400;

/**
 * @class FrameSyncClient
 * @description 帧同步客户端：负责传输层之上的会话、输入与帧调度
 *              逻辑层不直接依赖 WebSocket 或 UDP
 */
export class FrameSyncClient {
    private readonly _transport: ITransport;
    private readonly _options: FrameSyncOptions;

    private _sid: Sid = ZERO_SID.slice();
    private _seat = 0;
    private _serverFrame = 0;
    private _inputFrame = 0;
    private _seq = 1;
    private _ready = false;
    /** 是否已收到地图 */
    private _hasMap = false;

    private _inputTimer: ReturnType<typeof setInterval> | null = null;
    private _pingTimer: ReturnType<typeof setInterval> | null = null;
    /** HELLO 重发定时器（UDP 会丢包，握手必须重试） */
    private _helloTimer: ReturnType<typeof setInterval> | null = null;
    /** 已发送 HELLO 次数 */
    private _helloAttempts = 0;

    /** 是否手动停止（手动 stop 后不再自动重连） */
    private _stopped = false;
    /** 最近一次收到服务端包的时间 */
    private _lastRecvAt = 0;
    /** 收包看门狗定时器 */
    private _watchdogTimer: ReturnType<typeof setInterval> | null = null;
    /** 自动重连定时器 */
    private _reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    /** 是否正在重连 */
    private _reconnecting = false;
    /** 连续重连次数 */
    private _reconnectAttempts = 0;

    /** 已发出、等待 PONG 的心跳：seq -> 发出时间 */
    private _pendingPings: Map<number, number> = new Map();
    /** 平滑后的 RTT（毫秒） */
    private _rtt = 0;
    /** RTT 采样次数 */
    private _rttSamples = 0;

    /**
     * @constructor
     * @param {ITransport} transport 传输实现（UDP 或 WebSocket）
     * @param {FrameSyncOptions} options 连接参数与回调
     */
    constructor(transport: ITransport, options: FrameSyncOptions) {
        this._transport = transport;
        this._options = options;
    }

    /**
     * @method connect
     * @description 建立连接并发送 HELLO
     */
    connect(): void {
        this._stopped = false;
        this._reconnectAttempts = 0;
        this._reconnecting = false;
        this.openTransport();
        this.startWatchdog();
    }

    /**
     * @method openTransport
     * @description 打开传输并进入 HELLO 阶段（重连时复用）
     * @private
     */
    private openTransport(): void {
        this._ready = false;
        this._sid = ZERO_SID.slice();
        this._seq = 1;
        this._pendingPings.clear();
        this._lastRecvAt = Date.now();
        this._transport.connect(this._options.transport, {
            onOpen: () => this.startHello(),
            onClose: () => this.onTransportClose(),
            onError: (error) => {
                Logger.error("FrameSync transport error", error);
                this._options.onError(error);
                this.onTransportClose();
            },
            onMessage: (data) => this.onPacket(data),
        });
    }

    /** 传输层关闭/错误：非手动停止则触发自动重连 */
    private onTransportClose(): void {
        if (this._stopped || this._reconnecting) {
            return;
        }
        this.beginReconnect();
    }

    /** 启动收包看门狗：UDP 掉线不会有 onClose，只能靠长时间收不到包判断 */
    private startWatchdog(): void {
        if (this._watchdogTimer !== null) {
            clearInterval(this._watchdogTimer);
        }
        this._watchdogTimer = setInterval(() => {
            if (this._stopped) {
                return;
            }
            if (this._ready && Date.now() - this._lastRecvAt > RECV_TIMEOUT_MS) {
                Logger.warn("FrameSync 收包超时，触发重连");
                this.beginReconnect();
            }
        }, WATCHDOG_INTERVAL_MS);
    }

    /** 开始自动重连（UDP: 关闭旧 socket -> 延迟重建 -> HELLO 拿新会话/初始化包） */
    private beginReconnect(): void {
        if (this._stopped || this._reconnecting) {
            return;
        }
        this._ready = false;
        this._reconnecting = true;
        this.stopHello();
        this.stopLoops();
        this._pendingPings.clear();
        try {
            this._transport.close();
        } catch (error) {
            // ignore
        }

        this._reconnectAttempts++;
        if (this._reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
            this._reconnecting = false;
            Logger.error("FrameSync 重连次数超限");
            this._options.onError(new Error("reconnect timeout"));
            return;
        }
        const delay = Math.min(2000, RECONNECT_DELAY_BASE_MS * this._reconnectAttempts);
        Logger.warn("FrameSync 准备重连 attempt=", this._reconnectAttempts, "delay=", delay);
        this._reconnectTimer = setTimeout(() => {
            this._reconnectTimer = null;
            if (this._stopped) {
                return;
            }
            this._reconnecting = false;
            this.openTransport();
        }, delay);
    }

    /**
     * @method startHello
     * @description 发送 HELLO 并在未收到 ACK 前重试（UDP 会丢包）
     * @private
     */
    private startHello(): void {
        this.stopHello();
        this._helloAttempts = 0;
        this.sendHello();
        this._helloTimer = setInterval(() => {
            if (this._ready) {
                this.stopHello();
                return;
            }
            if (this._helloAttempts >= HELLO_MAX_ATTEMPTS) {
                this.stopHello();
                Logger.error("FrameSync HELLO 超时，未收到 HELLO_ACK");
                this._options.onError(new Error("hello timeout"));
                this.beginReconnect();
                return;
            }
            this.sendHello();
        }, HELLO_RETRY_INTERVAL_MS);
    }

    /**
     * @method stopHello
     * @description 停止 HELLO 重发
     * @private
     */
    private stopHello(): void {
        if (this._helloTimer) {
            clearInterval(this._helloTimer);
            this._helloTimer = null;
        }
    }

    /**
     * @method sendHello
     * @description 发送 HELLO，请求 sid / seat / 当前帧
     * @private
     */
    private sendHello(): void {
        this._helloAttempts++;
        const payload = packHello(this._options.gameid, this._options.roomId, this._options.userid, this._options.token);
        const packet = concat(packHeader(CMD.HELLO, ZERO_SID, 0), payload);
        this._transport.send(packet);
        Logger.log("FrameSync HELLO sent", this._helloAttempts);
    }

    /**
     * @method onPacket
     * @description 处理服务端返回的二进制包
     * @param {ArrayBuffer} data 原始包
     * @private
     */
    private onPacket(data: ArrayBuffer): void {
        this._lastRecvAt = Date.now();
        const header = unpackHeader(data);
        if (!header) {
            return;
        }

        if (header.cmd === CMD.HELLO_ACK) {
            const ack = unpackHelloAck(header.payload);
            if (!ack) {
                return;
            }
            this.stopHello();
            this._sid = header.sid;
            this._seat = ack.seat;
            this._serverFrame = ack.frame;
            this._inputFrame = ack.frame + INPUT_LEAD_FRAMES;
            this._ready = true;
            this._lastRecvAt = Date.now();
            this._reconnectAttempts = 0;
            Logger.log("FrameSync ready", ack.seat, ack.frame);
            this._options.onReady(ack.seat, ack.frame);
            this.startLoops();
            return;
        }

        if (header.cmd === CMD.MAP) {
            const bytes = unpackMapPayload(header.payload);
            if (!bytes) {
                return;
            }
            this._hasMap = true;
            Logger.log("FrameSync MAP received", bytes.length, "bytes");
            this._options.onMap && this._options.onMap(bytes);
            return;
        }

        if (header.cmd === CMD.SPAWN) {
            const spawns = unpackSpawn(header.payload);
            if (!spawns) {
                return;
            }
            Logger.log("FrameSync SPAWN received", spawns.length);
            this._options.onSpawn && this._options.onSpawn(spawns);
            return;
        }

        if (header.cmd === CMD.GAME_CONFIG) {
            const params = unpackGameConfig(header.payload);
            if (!params) {
                return;
            }
            Logger.log("FrameSync GAME_CONFIG", JSON.stringify(params));
            this._options.onGameConfig && this._options.onGameConfig(params);
            return;
        }

        if (header.cmd === CMD.SNAPSHOT) {
            const snapshot = unpackSnapshot(header.payload);
            if (!snapshot) {
                return;
            }
            if (snapshot.frame > this._serverFrame) {
                this._serverFrame = snapshot.frame;
                this._inputFrame = Math.max(this._inputFrame, snapshot.frame + INPUT_LEAD_FRAMES);
            }
            this._options.onSnapshot && this._options.onSnapshot(snapshot);
            return;
        }

        if (header.cmd === CMD.FRAME) {
            const frame = unpackFrame(header.payload);
            if (!frame) {
                return;
            }
            if (frame.frame > this._serverFrame) {
                this._serverFrame = frame.frame;
                this._inputFrame = Math.max(this._inputFrame, frame.frame + INPUT_LEAD_FRAMES);
            }
            this._options.onFrame(frame.frame, frame.entries);
            return;
        }

        if (header.cmd === CMD.PONG) {
            const sentAt = this._pendingPings.get(header.seq);
            if (sentAt === undefined) {
                return;
            }
            this._pendingPings.delete(header.seq);

            const rtt = Date.now() - sentAt;
            this._rtt = this._rtt > 0 ? this._rtt * (1 - RTT_SMOOTH) + rtt * RTT_SMOOTH : rtt;
            this._rttSamples++;
            if (this._rttSamples % 10 === 1) {
                Logger.log("FrameSync RTT", Math.round(this._rtt), "ms");
            }
            this._options.onRtt && this._options.onRtt(Math.round(this._rtt));
            return;
        }
    }

    /**
     * @method startLoops
     * @description 启动输入采样与心跳
     * @private
     */
    private startLoops(): void {
        this.stopLoops();

        this._inputTimer = setInterval(() => {
            if (!this._ready) {
                return;
            }
            const input = this._options.getInput();
            const frame = this._inputFrame++;
            const payload = packInput(frame, input.buttons, input.aim, 0);
            const packet = concat(packHeader(CMD.INPUT, this._sid, this._seq++), payload);
            this._transport.send(packet);
            this._options.onInputSample && this._options.onInputSample(frame, input.buttons, input.aim);
        }, INPUT_INTERVAL_MS);

        const pingInterval = isWeChatMiniGame() ? PING_INTERVAL_MS_UDP : PING_INTERVAL_MS_WS;
        this._pingTimer = setInterval(() => {
            if (!this._ready) {
                return;
            }
            const now = Date.now();
            this.prunePendingPings(now);

            const seq = this._seq++;
            this._pendingPings.set(seq, now);
            const packet = concat(packHeader(CMD.PING, this._sid, seq), packPing(now));
            this._transport.send(packet);
        }, pingInterval);
    }

    /**
     * @method prunePendingPings
     * @description 丢弃长时间没回包的心跳记录
     * @private
     */
    private prunePendingPings(now: number): void {
        for (const [seq, sentAt] of this._pendingPings) {
            if (now - sentAt > PING_PENDING_TTL) {
                this._pendingPings.delete(seq);
            }
        }
    }

    /**
     * @method stopLoops
     * @description 停止定时器
     * @private
     */
    private stopLoops(): void {
        if (this._inputTimer !== null) {
            clearInterval(this._inputTimer);
            this._inputTimer = null;
        }
        if (this._pingTimer !== null) {
            clearInterval(this._pingTimer);
            this._pingTimer = null;
        }
    }

    /**
     * @method stop
     * @description 停止客户端并关闭传输
     */
    stop(): void {
        this._stopped = true;
        this._ready = false;
        this._reconnecting = false;
        this.stopHello();
        this.stopLoops();
        this._pendingPings.clear();
        if (this._watchdogTimer !== null) {
            clearInterval(this._watchdogTimer);
            this._watchdogTimer = null;
        }
        if (this._reconnectTimer !== null) {
            clearTimeout(this._reconnectTimer);
            this._reconnectTimer = null;
        }
        this._transport.close();
    }

    /**
     * @method requestSnapshot
     * @description 状态哈希不一致时，请求服务端立即补发最新快照
     */
    public requestSnapshot(): void {
        if (!this._ready) {
            return;
        }
        const packet = packHeader(CMD.SNAPSHOT_REQ, this._sid, this._seq++);
        this._transport.send(packet);
        Logger.warn("FrameSync 请求最新快照");
    }

    /** 当前座位 */
    get seat(): number {
        return this._seat;
    }

    /** 当前已收到的服务端帧 */
    get serverFrame(): number {
        return this._serverFrame;
    }

    /** 是否握手完成 */
    get ready(): boolean {
        return this._ready;
    }

    /** 是否已收到地图 */
    get hasMap(): boolean {
        return this._hasMap;
    }

    /** 平滑后的 RTT（毫秒），0 表示还没有采样 */
    get rtt(): number {
        return Math.round(this._rtt);
    }

    /** 单程时延估计（RTT / 2，用于帧缓冲） */
    get oneWayDelay(): number {
        return Math.round(this._rtt / 2);
    }
}
