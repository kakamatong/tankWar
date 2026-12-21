// Auto-generated from sproto files
// Do not edit manually

/** 客户端进游戏区后上报 ready；返回该房间节点的帧同步端点（URL 形式） - 请求参数 */
export interface ClientreadyRequest {
    ready: number;
}

/** 客户端进游戏区后上报 ready；返回该房间节点的帧同步端点（URL 形式） - 响应参数 */
export interface ClientreadyResponse {
    code: number;
    udpUrl: string;
    frameWsUrl: string;
}

/** 对局准备：仅私人房使用，ready 1=准备 0=取消准备 - 请求参数 */
export interface GamereadyRequest {
    ready: number;
}

/** 对局准备：仅私人房使用，ready 1=准备 0=取消准备 - 响应参数 */
export interface GamereadyResponse {
    code: number;
    msg: string;
}

/** 房主开局：仅私人房使用，需要全员已准备 - 响应参数 */
export interface OwnerstartgameResponse {
    code: number;
    msg: string;
}

/** 离开房间：私人房非房主离开；房主调用等同解散 - 响应参数 */
export interface LeaveroomResponse {
    code: number;
    msg: string;
}

/** 更换队伍：仅玩家自换；team 为目标队伍编号（0 起） - 请求参数 */
export interface ChangeteamRequest {
    team: number;
}

/** 更换队伍：仅玩家自换；team 为目标队伍编号（0 起） - 响应参数 */
export interface ChangeteamResponse {
    code: number;
    msg: string;
}

/** 房主解散房间：专用解散协议，任何阶段都由房主主动调用 - 响应参数 */
export interface DissolveroomResponse {
    code: number;
    msg: string;
}

/** 发起投票解散：游戏中发起，由基类 PrivateRoom 处理 - 请求参数 */
export interface VotedisbandroomRequest {
    reason: string;
}

/** 发起投票解散：游戏中发起，由基类 PrivateRoom 处理 - 响应参数 */
export interface VotedisbandroomResponse {
    code: number;
    msg: string;
}

/** 投票解散响应：1 同意，0 拒绝 - 请求参数 */
export interface VotedisbandresponseRequest {
    voteId: number;
    agree: number;
}

/** 投票解散响应：1 同意，0 拒绝 - 响应参数 */
export interface VotedisbandresponseResponse {
    code: number;
    msg: string;
}

export namespace SprotoPing {
    export const Name = "ping";
    export type Request = undefined;  // ping 协议没有请求参数
    export type Response = undefined;  // ping 协议没有响应参数
}

export namespace SprotoClientReady {
    export const Name = "clientReady";
    export type Request = ClientreadyRequest;
    export type Response = ClientreadyResponse;
}

export namespace SprotoGameReady {
    export const Name = "gameReady";
    export type Request = GamereadyRequest;
    export type Response = GamereadyResponse;
}

export namespace SprotoOwnerStartGame {
    export const Name = "ownerStartGame";
    export type Request = undefined;  // ownerStartGame 协议没有请求参数
    export type Response = OwnerstartgameResponse;
}

export namespace SprotoLeaveRoom {
    export const Name = "leaveRoom";
    export type Request = undefined;  // leaveRoom 协议没有请求参数
    export type Response = LeaveroomResponse;
}

export namespace SprotoChangeTeam {
    export const Name = "changeTeam";
    export type Request = ChangeteamRequest;
    export type Response = ChangeteamResponse;
}

export namespace SprotoDissolveRoom {
    export const Name = "dissolveRoom";
    export type Request = undefined;  // dissolveRoom 协议没有请求参数
    export type Response = DissolveroomResponse;
}

export namespace SprotoVoteDisbandRoom {
    export const Name = "voteDisbandRoom";
    export type Request = VotedisbandroomRequest;
    export type Response = VotedisbandroomResponse;
}

export namespace SprotoVoteDisbandResponse {
    export const Name = "voteDisbandResponse";
    export type Request = VotedisbandresponseRequest;
    export type Response = VotedisbandresponseResponse;
}
