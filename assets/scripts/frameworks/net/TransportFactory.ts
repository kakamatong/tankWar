/**
 * @file TransportFactory.ts
 * @description 按运行平台选择传输实现
 * @category 游戏 20001 / 网络
 */

import { MiniGameUtils } from "../utils/sdk/MiniGameUtils";
import { ITransport } from "./ITransport";
import { UdpTransport } from "./UdpTransport";
import { WsTransport } from "./WsTransport";

/**
 * @function isWeChatMiniGame
 * @description 判断当前是否微信小游戏运行环境
 * @returns {boolean} 是否支持 wx.createUDPSocket
 */
export function isWeChatMiniGame(): boolean {
    return MiniGameUtils.instance.isUDPSupported();
}

/**
 * @function createTransport
 * @description 微信小游戏走 UDP，浏览器走 WebSocket
 * @returns {ITransport} 传输实现
 */
export function createTransport(): ITransport {
    return isWeChatMiniGame() ? new UdpTransport() : new WsTransport();
}
