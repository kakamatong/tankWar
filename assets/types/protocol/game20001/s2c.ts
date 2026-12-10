// Auto-generated from sproto files
// Do not edit manually

/** 房间结束：code 见服务端 ROOM_END_FLAG（1 正常结束，2/3 超时） - 请求参数 */
export interface RoomendRequest {
    code: number;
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
