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
    team: number;
}

/** 对局结算：每座位战绩与名次（按队伍分组） */
export interface SeatResult {
    seat: number;
    userid: number;
    enemyKills: number;
    friendlyHits: number;
    score: number;
    rank: number;
    totalScore: number;
    scoreDelta: number;
}

/** TeamResult 结构体定义 */
export interface TeamResult {
    team: number;
    seats: SeatResult[];
}

/** 队伍信息：每座位所属队伍（0 起） */
export interface SeatTeamInfo {
    seat: number;
    userid: number;
    team: number;
}

/** 私人房总结算：总小局输赢次数、总击毁数、总误伤 */
export interface TotalResultInfo {
    seat: number;
    userid: number;
    win: number;
    lose: number;
    draw: number;
    enemyKills: number;
    friendlyHits: number;
    score: number;
}

/** VoteInfo 结构体定义 */
export interface VoteInfo {
    userid: number;
    vote: number;
}

/** 大结算：好友房整轮结算面板（统一玩家列表 + 每队总胜场 + 最终获胜队伍） */
export interface PlayerBigResult {
    seat: number;
    userid: number;
    team: number;
    nickname: string;
    headurl: string;
    win: number;
    lose: number;
    draw: number;
    enemyKills: number;
    friendlyHits: number;
    score: number;
    rank: number;
}

/** TeamBigResult 结构体定义 */
export interface TeamBigResult {
    team: number;
    winCnt: number;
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
    roundNum: number;
}

/** 房间信息：私人房加入/换队/重连时下发完整房间状态 - 请求参数 */
export interface RoominfoRequest {
    gameid: number;
    roomid: number;
    playerids: number[];
    gameData: string;
    shortRoomid: number;
    owner: number;
    playerNum: number;
    nowPlayerNum: number;
    roomStatus: number;
    playNum: number;
    playedCnt: number;
    rule: string;
}

/** 玩家进入私人房 - 请求参数 */
export interface PlayerenterRequest {
    userid: number;
    seat: number;
}

/** 玩家离开私人房 - 请求参数 */
export interface PlayerleaveRequest {
    userid: number;
    seat: number;
}

/** 玩家状态更新（准备/取消准备/掉线等） - 请求参数 */
export interface PlayerstatusupdateRequest {
    userid: number;
    status: number;
}

/** 私人房局数信息：nowCnt 当前第几局/已打局数，maxCnt 总局数 - 请求参数 */
export interface PrivateinfoRequest {
    nowCnt: number;
    maxCnt: number;
    ext: string;
}

/** 队伍调整通知：加入/离开/换队后全量下发，客户端据此刷新队伍界面 - 请求参数 */
export interface TeaminfoRequest {
    teamCount: number;
    seats: SeatTeamInfo[];
}

/** totalResult 协议请求参数 - 请求参数 */
export interface TotalresultRequest {
    startTime: number;
    endTime: number;
    shortRoomid: number;
    roomid: number;
    owner: number;
    rule: string;
    playCnt: number;
    maxCnt: number;
    totalResultInfo: TotalResultInfo[];
}

/** 投票解散开始 - 请求参数 */
export interface VotedisbandstartRequest {
    voteId: number;
    initiator: number;
    reason: string;
    timeLeft: number;
    playerCount: number;
    needAgreeCount: number;
}

/** 投票状态更新 - 请求参数 */
export interface VotedisbandupdateRequest {
    voteId: number;
    votes: VoteInfo[];
    agreeCount: number;
    refuseCount: number;
    timeLeft: number;
}

/** 投票解散结果 - 请求参数 */
export interface VotedisbandresultRequest {
    voteId: number;
    result: number;
    reason: string;
    agreeCount: number;
    refuseCount: number;
    votes: VoteInfo[];
}

/** bigResult 协议请求参数 - 请求参数 */
export interface BigresultRequest {
    winTeam: number;
    playCnt: number;
    maxCnt: number;
    teamResults: TeamBigResult[];
    players: PlayerBigResult[];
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

export namespace SprotoRoomInfo {
    export const Name = "roomInfo";
    export type Request = RoominfoRequest;
    export type Response = undefined;  // roomInfo 协议没有响应参数
}

export namespace SprotoPlayerEnter {
    export const Name = "playerEnter";
    export type Request = PlayerenterRequest;
    export type Response = undefined;  // playerEnter 协议没有响应参数
}

export namespace SprotoPlayerLeave {
    export const Name = "playerLeave";
    export type Request = PlayerleaveRequest;
    export type Response = undefined;  // playerLeave 协议没有响应参数
}

export namespace SprotoPlayerStatusUpdate {
    export const Name = "playerStatusUpdate";
    export type Request = PlayerstatusupdateRequest;
    export type Response = undefined;  // playerStatusUpdate 协议没有响应参数
}

export namespace SprotoPrivateInfo {
    export const Name = "privateInfo";
    export type Request = PrivateinfoRequest;
    export type Response = undefined;  // privateInfo 协议没有响应参数
}

export namespace SprotoTeamInfo {
    export const Name = "teamInfo";
    export type Request = TeaminfoRequest;
    export type Response = undefined;  // teamInfo 协议没有响应参数
}

export namespace SprotoTotalResult {
    export const Name = "totalResult";
    export type Request = TotalresultRequest;
    export type Response = undefined;  // totalResult 协议没有响应参数
}

export namespace SprotoVoteDisbandStart {
    export const Name = "voteDisbandStart";
    export type Request = VotedisbandstartRequest;
    export type Response = undefined;  // voteDisbandStart 协议没有响应参数
}

export namespace SprotoVoteDisbandUpdate {
    export const Name = "voteDisbandUpdate";
    export type Request = VotedisbandupdateRequest;
    export type Response = undefined;  // voteDisbandUpdate 协议没有响应参数
}

export namespace SprotoVoteDisbandResult {
    export const Name = "voteDisbandResult";
    export type Request = VotedisbandresultRequest;
    export type Response = undefined;  // voteDisbandResult 协议没有响应参数
}

export namespace SprotoBigResult {
    export const Name = "bigResult";
    export type Request = BigresultRequest;
    export type Response = undefined;  // bigResult 协议没有响应参数
}
