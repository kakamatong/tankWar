/**
 * @file UdpTransport.ts
 * @description 微信小游戏 UDP 传输实现
 * @category 游戏 20001 / 网络
 */

import { MiniGameUtils } from "../utils/sdk/MiniGameUtils";
import { ITransport, TransportConfig, TransportHandlers } from "./ITransport";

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
        const miniGame = MiniGameUtils.instance;
        if (!miniGame.isUDPSupported()) {
            throw new Error("当前环境不支持 UDP");
        }
        if (!config.host || !config.port) {
            throw new Error("UdpTransport 需要 host 与 port");
        }

        this._host = config.host;
        this._port = config.port;

        const udp = miniGame.createUDPSocket();
        if (!udp) {
            throw new Error("创建 UDPSocket 失败");
        }
        this._udp = udp;
        miniGame.udpBind(udp);
        miniGame.udpOnMessage(udp, (res: { message: ArrayBuffer }) => {
            handlers.onMessage(res.message);
        });
        miniGame.udpOnError(udp, (err: unknown) => {
            handlers.onError(err);
        });
        miniGame.udpOnClose(udp, () => {
            this._connected = false;
            handlers.onClose();
        });

        this._connected = true;

        // bind() 是异步的：太早 send 在真机上会直接丢包（甚至抛错）。
        // 优先等 onListening 回调，没有再兜底一个短定时器。
        let opened = false;
        const open = () => {
            if (opened) {
                return;
            }
            opened = true;
            handlers.onOpen();
        };
        if (typeof udp.onListening === "function") {
            udp.onListening(open);
        }
        setTimeout(open, 300);
    }

    send(data: ArrayBuffer): void {
        if (!this._udp || !this._connected) {
            return;
        }
        MiniGameUtils.instance.udpSend(this._udp, this._host, this._port, data);
    }

    close(): void {
        this._connected = false;
        if (this._udp) {
            MiniGameUtils.instance.udpClose(this._udp);
            this._udp = null;
        }
    }

    isConnected(): boolean {
        return this._connected;
    }
}
