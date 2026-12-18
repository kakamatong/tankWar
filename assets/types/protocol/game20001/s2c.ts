// Auto-generated from sproto files
// Do not edit manually

/** 玩家信息结构（seat 为 1-based 座位号，与 SPAWN / 快照中的 seat 对应） */
export interface PlayerInfo {
    userid: number;
    nickname: string;
    headurl: string;
    sex: number;
    province: string;
    city: string;
    ip: string;
    status: number;
    cp: number;
    ext: string;
    seat: number;
}

/** 房间结束：code 见服务端 ROOM_END_FLAG（1 正常结束，2/3 超时，4 等待阶段超时） - 请求参数 */
export interface RoomendRequest {
    code: number;
}

/** 玩家信息列表（进游戏区 clientReady 后通过 wss 推送） - 请求参数 */
export interface PlayerinfosRequest {
    infos: PlayerInfo[];
}

export namespace SprotoPong {
    export const Name = "pong";
    export type Request = undefined;  // pong 协议没有请求参数
    export type Response = undefined;  // pong 协议没有响应参数
}

export namespace SprotoRoomEnd {
    export const Name = "roomEnd";
    export type Request = RoomendRequest;
    export type Response = undefined;  // roomEnd 协议没有响应参数
}

export namespace SprotoPlayerInfos {
    export const Name = "playerInfos";
    export type Request = PlayerinfosRequest;
    export type Response = undefined;  // playerInfos 协议没有响应参数
}

/** 等待阶段准备状态：readyCount 已就绪座位数，totalCount 总座位数，readySeats 已就绪座位号，remainTime 剩余等待秒数 - 请求参数 */
export interface ReadystatusRequest {
    readyCount: number;
    totalCount: number;
    readySeats: number[];
    remainTime: number;
}

export namespace SprotoReadyStatus {
    export const Name = "readyStatus";
    export type Request = ReadystatusRequest;
    export type Response = undefined;  // readyStatus 协议没有响应参数
}

/** 对局结算：单个座位战绩与名次 */
export interface SeatResult {
    seat: number;
    userid: number;
    enemyKills: number;
    friendlyHits: number;
    score: number;
    rank: number;
}

/** 对局结算：队伍分组 */
export interface TeamResult {
    team: number;
    seats: SeatResult[];
}

/** 对局结算：只剩最后一队时通过 wss 推送 - 请求参数 */
export interface BattleresultRequest {
    gameTime: number;
    winTeam: number;
    teams: TeamResult[];
}

export namespace SprotoBattleResult {
    export const Name = "battleResult";
    export type Request = BattleresultRequest;
    export type Response = undefined;  // battleResult 协议没有响应参数
}
