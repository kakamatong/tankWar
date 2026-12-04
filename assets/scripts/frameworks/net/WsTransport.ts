/**
 * @file WsTransport.ts
 * @description 浏览器 WebSocket 传输实现（TCP，作为 Web 端兜底）
 * @category 游戏 20001 / 网络
 */

import { ITransport, TransportConfig, TransportHandlers } from "./ITransport";

/**
 * @class WsTransport
 * @description 使用 WebSocket 发送 ArrayBuffer；服务端需提供同协议的 WS 帧网关
 */
export class WsTransport implements ITransport {
    private _ws: WebSocket | null = null;
    private _connected = false;

    connect(config: TransportConfig, handlers: TransportHandlers): void {
        if (!config.url) {
            throw new Error("WsTransport 需要 url");
        }
        const ws = new WebSocket(config.url);
        ws.binaryType = "arraybuffer";
        this._ws = ws;

        ws.onopen = () => {
            this._connected = true;
            handlers.onOpen();
        };
        ws.onclose = () => {
            this._connected = false;
            handlers.onClose();
        };
        ws.onerror = (event) => {
            handlers.onError(event);
        };
        ws.onmessage = (event) => {
            if (event.data instanceof ArrayBuffer) {
                handlers.onMessage(event.data);
            }
        };
    }

    send(data: ArrayBuffer): void {
        if (!this._ws || this._ws.readyState !== WebSocket.OPEN) {
            return;
        }
        this._ws.send(data);
    }

    close(): void {
        this._connected = false;
        if (this._ws) {
            this._ws.close();
            this._ws = null;
        }
    }

    isConnected(): boolean {
        return this._connected;
    }
}
