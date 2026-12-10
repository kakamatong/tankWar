/**
 * @file ConnectGameSvr.ts
 * @description 游戏服务器连接模块：处理连接到游戏服务器和加入私密房间
 * @category 网络请求模块
 */

import { SprotoJoinPrivateRoom } from "../../types/protocol/lobby/c2s";
import { DataCenter } from "@datacenter/Datacenter";
import { LogColors } from "@frameworks/Framework";
import { AuthGame } from "./AuthGame";
import { BaseModule } from "@frameworks/base/BaseModule";
import { Logger } from "@frameworks/utils/Utils";

/**
 * @interface JOIN_PRIVATE_ROOM_RESULT
 * @description 加入私人房间结果：success 只有「已加入房间」且「游戏服已连上」时才为 true
 */
export interface JOIN_PRIVATE_ROOM_RESULT {
    /** 是否成功加入房间并连上游戏服 */
    success: boolean;
    /** 服务器返回的房间数据（失败时也回传，供「已在房间中」分支判定） */
    result: SprotoJoinPrivateRoom.Response | null;
}

/**
 * @class ConnectGameSvr
 * @description 游戏服务器连接管理类，负责连接游戏服务器和加入私密房间，使用单例模式
 * @category 网络请求模块
 * @singleton 单例模式
 */
export class ConnectGameSvr extends BaseModule {
    static get instance(): ConnectGameSvr {
        return this._getInstance<ConnectGameSvr>(ConnectGameSvr);
    }

    /**
     * @description 连接到游戏服务器
     * @param data 连接数据（游戏ID、房间ID、服务器地址等）
     * @param callBack 回调函数
     */
    connectGame(
        data: {
            gameid: number;
            roomid: string;
            shortRoomid?: number;
            addr: string;
            gatewayUrl: string;
            /** 房间所在节点的帧同步端点，服务端随房间就绪下发 */
            udpHost?: string;
            udpPort?: number;
            frameWsUrl?: string;
        },
        callBack?: (success: boolean, data?: any) => void
    ) {
        DataCenter.instance.gameid = data.gameid;
        DataCenter.instance.roomid = data.roomid;
        DataCenter.instance.gameAddr = data.addr;
        DataCenter.instance.gameGatewayUrl = data.gatewayUrl;
        DataCenter.instance.shortRoomid = data.shortRoomid || 0;
        DataCenter.instance.gameUdpHost = data.udpHost || "";
        DataCenter.instance.gameUdpPort = data.udpPort || 0;
        DataCenter.instance.gameFrameWsUrl = data.frameWsUrl || "";
        Logger.log(LogColors.green("游戏房间准备完成"));
        const authCallBack = (success: boolean) => {
            callBack && callBack(success);
        };
        AuthGame.instance.req(data.addr, data.gatewayUrl, data.gameid, data.roomid, authCallBack);
    }

    /**
     * @method connectLocalGame
     * @description 单机模式入口：坦克大战尚未接入，先返回失败，避免误进空场景
     * @param data 连接数据（当前未使用）
     * @param callBack 回调函数
     */
    connectLocalGame(data: { gameid: number }, callBack?: (success: boolean, data?: any) => void) {
        Logger.warn("坦克大战单机模式尚未接入");
        callBack && callBack(false);
    }

    /**
     * @method joinPrivateRoom
     * @description 加入私密房间：房间加入成功后继续连接游戏服，两步都成功才 success=true
     * @param {number} roomid - 短房间ID
     * @returns {Promise<JOIN_PRIVATE_ROOM_RESULT>} 加入与连接结果（含服务器回包）
     */
    async joinPrivateRoom(roomid: number): Promise<JOIN_PRIVATE_ROOM_RESULT> {
        const result = await this.callLobby<SprotoJoinPrivateRoom.Response>(SprotoJoinPrivateRoom, { shortRoomid: roomid });
        if (!result || result.code != 1) {
            return { success: false, result: result ?? null };
        }

        result.shortRoomid = roomid;
        // 连接游戏服仍是回调式（含 agentReady 握手），这里包一层 Promise 保持调用方 await 语义
        const success = await new Promise<boolean>((resolve) => {
            this.connectGame(result, (b: boolean) => {
                resolve(b);
            });
        });
        return { success: success, result: result };
    }
}
