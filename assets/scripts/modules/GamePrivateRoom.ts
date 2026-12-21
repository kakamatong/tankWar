/**
 * @file GamePrivateRoom.ts
 * @description 坦克大战私人房交互模块：准备/房主开局/换队/离开/解散/投票解散
 * @category 网络请求模块
 */

import { BaseModule } from "@frameworks/base/BaseModule";
import {
    SprotoGameReady,
    SprotoOwnerStartGame,
    SprotoLeaveRoom,
    SprotoChangeTeam,
    SprotoDissolveRoom,
    SprotoVoteDisbandRoom,
    SprotoVoteDisbandResponse,
} from "../../types/protocol/game20001/c2s";

/**
 * @class GamePrivateRoom
 * @description 私人房 c2s 请求统一封装，走游戏服 wss 控制通道
 * @category 网络请求模块
 * @singleton 单例模式
 */
export class GamePrivateRoom extends BaseModule {
    static get instance(): GamePrivateRoom {
        return this._getInstance<GamePrivateRoom>(GamePrivateRoom);
    }

    /** 玩家准备/取消准备 */
    gameReady(ready: number) {
        return this.callGame<SprotoGameReady.Response>(SprotoGameReady, { ready });
    }

    /** 房主开局 */
    ownerStartGame() {
        return this.callGame<SprotoOwnerStartGame.Response>(SprotoOwnerStartGame, {});
    }

    /** 离开房间（房主调用即解散） */
    leaveRoom() {
        return this.callGame<SprotoLeaveRoom.Response>(SprotoLeaveRoom, {});
    }

    /** 玩家自己换队 */
    changeTeam(team: number) {
        return this.callGame<SprotoChangeTeam.Response>(SprotoChangeTeam, { team });
    }

    /** 房主解散房间 */
    dissolveRoom() {
        return this.callGame<SprotoDissolveRoom.Response>(SprotoDissolveRoom, {});
    }

    /** 发起投票解散 */
    voteDisbandRoom(reason = "") {
        return this.callGame<SprotoVoteDisbandRoom.Response>(SprotoVoteDisbandRoom, { reason });
    }

    /** 响应投票解散 */
    voteDisbandResponse(voteId: number, agree: number) {
        return this.callGame<SprotoVoteDisbandResponse.Response>(SprotoVoteDisbandResponse, { voteId, agree });
    }
}
