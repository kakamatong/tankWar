/**
 * @file ITransport.ts
 * @description 帧同步传输层抽象：屏蔽微信 UDP 与浏览器 WebSocket 的差异
 * @category 游戏 20001 / 网络
 */

/** 传输层回调 */
export interface TransportHandlers {
    /** 连接建立（UDP 为 bind 成功） */
    onOpen: () => void;
    /** 连接关闭 */
    onClose: () => void;
    /** 连接错误 */
    onError: (error: unknown) => void;
    /** 收到一个完整二进制包 */
    onMessage: (data: ArrayBuffer) => void;
}

/** 传输层连接参数 */
export interface TransportConfig {
    /** WebSocket 地址，例如 wss://example.com/frame */
    url?: string;
    /** UDP 主机 */
    host?: string;
    /** UDP 端口 */
    port?: number;
}

/**
 * @interface ITransport
 * @description 帧同步传输层接口：Web 用 WebSocket，微信小游戏用 UDP
 */
export interface ITransport {
    /**
     * @method connect
     * @description 建立传输通道
     * @param {TransportConfig} config 连接参数
     * @param {TransportHandlers} handlers 回调集合
     */
    connect(config: TransportConfig, handlers: TransportHandlers): void;

    /**
     * @method send
     * @description 发送一个完整二进制包
     * @param {ArrayBuffer} data 包数据
     */
    send(data: ArrayBuffer): void;

    /**
     * @method close
     * @description 关闭传输通道
     */
    close(): void;

    /**
     * @method isConnected
     * @description 当前通道是否可用
     * @returns {boolean} 是否已连接
     */
    isConnected(): boolean;
}
