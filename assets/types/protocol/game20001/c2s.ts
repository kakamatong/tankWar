// Auto-generated from sproto files
// Do not edit manually

/** 进游戏区后上报 ready；返回该房间节点的帧同步端点（URL 形式） - 请求参数 */
export interface ClientreadyRequest {
    ready: number;
}

/** 进游戏区后上报 ready；返回该房间节点的帧同步端点（URL 形式） - 响应参数 */
export interface ClientreadyResponse {
    code: number;
    udpUrl: string;
    frameWsUrl: string;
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
