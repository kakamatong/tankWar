/**
 * @file UdpTransport.ts
 * @description 微信小游戏 UDP 传输实现
 * @category 游戏 20001 / 网络
 */

import { ITransport, TransportConfig, TransportHandlers } from "./ITransport";

declare const wx: any;

/**
 * @class UdpTransport
 * @description 使用 wx.createUDPSocket 发送二进制包；UDP 无连接，bind 成功即视为可用
 */
export class UdpTransport implements ITransport {
    private _udp: any = null;
    private _connected = false;
    private _host = "";
    private _port = 0;

    connect(config: TransportConfig, handlers: TransportHandlers): void {
        if (typeof wx === "undefined" || typeof wx.createUDPSocket !== "function") {
            throw new Error("当前环境不支持 wx.createUDPSocket");
        }
        if (!config.host || !config.port) {
            throw new Error("UdpTransport 需要 host 与 port");
        }

        this._host = config.host;
        this._port = config.port;

        const udp = wx.createUDPSocket();
        this._udp = udp;
        udp.bind();

        udp.onMessage((res: { message: ArrayBuffer }) => {
            handlers.onMessage(res.message);
        });
        if (typeof udp.onError === "function") {
            udp.onError((err: unknown) => {
                handlers.onError(err);
            });
        }
        if (typeof udp.onClose === "function") {
            udp.onClose(() => {
                this._connected = false;
                handlers.onClose();
            });
        }

        this._connected = true;
        handlers.onOpen();
    }

    send(data: ArrayBuffer): void {
        if (!this._udp || !this._connected) {
            return;
        }
        this._udp.send({
            address: this._host,
            port: this._port,
            message: data,
        });
    }

    close(): void {
        this._connected = false;
        if (this._udp) {
            this._udp.close();
            this._udp = null;
        }
    }

    isConnected(): boolean {
        return this._connected;
    }
}
