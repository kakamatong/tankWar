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

/** 对局结算：每座位战绩与名次（按队伍分组） */
export interface SeatResult {
    seat: number;
    userid: number;
    enemyKills: number;
    friendlyHits: number;
    score: number;
    rank: number;
}

/** TeamResult 结构体定义 */
export interface TeamResult {
    team: number;
    seats: SeatResult[];
}

/** 房间结束：code 见 config.ROOM_END_FLAG（1 正常结束，2/3 超时，4 等待阶段超时） - 请求参数 */
export interface RoomendRequest {
    code: number;
}

/** 玩家信息列表（进游戏区 clientReady 后通过 wss 推送） - 请求参数 */
export interface PlayerinfosRequest {
    infos: PlayerInfo[];
}

/** readyCount 已就绪座位数；totalCount 总座位数；readySeats 已就绪座位号列表；remainTime 剩余等待秒数 - 请求参数 */
export interface ReadystatusRequest {
    readyCount: number;
    totalCount: number;
    readySeats: number[];
    remainTime: number;
}

/** gameTime 对局时长（秒）；winTeam 胜利队伍 flag（0~15，无胜利队为 -1）；teams 按队伍分组 - 请求参数 */
export interface BattleresultRequest {
    gameTime: number;
    winTeam: number;
    teams: TeamResult[];
}

/** 等待阶段结束、游戏开始：通过 wss 推送，客户端收到后再连接帧同步（UDP / 帧 WebSocket） - 请求参数 */
export interface GamestartRequest {
    startFrame: number;
    startTime: number;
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

export namespace SprotoReadyStatus {
    export const Name = "readyStatus";
    export type Request = ReadystatusRequest;
    export type Response = undefined;  // readyStatus 协议没有响应参数
}

export namespace SprotoBattleResult {
    export const Name = "battleResult";
    export type Request = BattleresultRequest;
    export type Response = undefined;  // battleResult 协议没有响应参数
}

export namespace SprotoGameStart {
    export const Name = "gameStart";
    export type Request = GamestartRequest;
    export type Response = undefined;  // gameStart 协议没有响应参数
}
