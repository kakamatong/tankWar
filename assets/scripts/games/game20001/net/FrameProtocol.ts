/**
 * @file FrameProtocol.ts
 * @description 帧同步二进制协议：与服务端 frameSync/wire.lua + games/20001/proto.lua 对齐
 * @category 游戏 20001 / 协议
 *
 * 包头 16 字节：magic(2) + ver(1) + cmd(1) + sid(8) + seq(4)
 * 所有整数大端序。
 *
 * INPUT 字段：
 *   buttons(1) 位定义（按位或）：
 *     bit0  开火（主炮）        预留
 *     bit1  后退挡             已用
 *     bit2  刹车 / 原地停       预留
 *     bit3  道具 / 技能 A       预留
 *     bit4  道具 / 技能 B       预留
 *     bit5  请求回放 / 观战     预留
 *     bit6  托管 / 挂机         预留
 *     bit7  协议扩展标记        预留
 *   aim(2)：高 8 位摇杆角度（0~255 → -180°~180°），低 8 位推杆比例（0~255 → 0~1）
 *   flags(1)：暂未使用，保留
 */

/** 协议魔数 "TG" */
export const MAGIC_0 = 0x54;
export const MAGIC_1 = 0x47;
/** 协议版本 */
export const VERSION = 1;
/** 包头长度 */
export const HEADER_LEN = 16;

/** 通用命令字 */
export const CMD = {
    HELLO: 1,
    HELLO_ACK: 2,
    INPUT: 3,
    FRAME: 4,
    PING: 5,
    PONG: 6,
    BYE: 7,
    /** 地图下发：payload 为 WallMap 网络字节（见 map/WallMap.ts） */
    MAP: 8,
    /** 出生点下发：每个座位一个格子（1-based 行列） */
    SPAWN: 9,
    /** 基础玩法参数（速度/子弹等） */
    GAME_CONFIG: 10,
    /** 服务端权威状态快照 */
    SNAPSHOT: 11,
    /** 状态哈希（一致性校验） */
    STATE_HASH: 12,
    /** 客户端请求立即补发最新快照 */
    SNAPSHOT_REQ: 13,
    /** 等待阶段结束、正式开局通知 */
    GAME_START: 14,
} as const;

export type Cmd = (typeof CMD)[keyof typeof CMD];

/** 8 字节会话 ID */
export type Sid = Uint8Array;

/** 全零 sid，用于 HELLO / FRAME 广播 */
export const ZERO_SID: Sid = new Uint8Array(8);

/** 解析后的包头 */
export interface PacketHeader {
    cmd: Cmd;
    sid: Sid;
    seq: number;
    payload: DataView;
}

/** 一帧里的单个座位输入 */
export interface FrameEntry {
    seat: number;
    buttons: number;
    /** 高 8 位摇杆角度，低 8 位推杆比例；位置/朝向由各端按输入重放算出 */
    aim: number;
}

/** HELLO_ACK 内容 */
export interface HelloAck {
    seat: number;
    frame: number;
    heartbeat: number;
}

/**
 * @function utf8Encode
 * @description 将字符串编码为 UTF-8 字节
 * @param {string} value 字符串
 * @returns {Uint8Array} 字节数组
 */
function utf8Encode(value: string): Uint8Array {
    const bytes: number[] = [];
    for (let i = 0; i < value.length; i++) {
        let code = value.charCodeAt(i);
        if (code < 0x80) {
            bytes.push(code);
        } else if (code < 0x800) {
            bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else if (code < 0xd800 || code >= 0xe000) {
            bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        } else {
            // 代理对
            i++;
            code = 0x10000 + (((code & 0x3ff) << 10) | (value.charCodeAt(i) & 0x3ff));
            bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
        }
    }
    return new Uint8Array(bytes);
}

/**
 * @function packHeader
 * @description 打包固定 16 字节头部
 * @param {Cmd} cmd 命令字
 * @param {Sid} sid 8 字节会话 ID
 * @param {number} seq 包序号
 * @returns {ArrayBuffer} 完整头部
 */
export function packHeader(cmd: Cmd, sid: Sid, seq: number): ArrayBuffer {
    const buffer = new ArrayBuffer(HEADER_LEN);
    const view = new DataView(buffer);
    view.setUint8(0, MAGIC_0);
    view.setUint8(1, MAGIC_1);
    view.setUint8(2, VERSION);
    view.setUint8(3, cmd);
    new Uint8Array(buffer, 4, 8).set(sid);
    view.setUint32(12, seq >>> 0, false);
    return buffer;
}

/**
 * @function unpackHeader
 * @description 解析固定头部
 * @param {ArrayBuffer} data 原始包
 * @returns {PacketHeader | null} 解析结果，非法包返回 null
 */
export function unpackHeader(data: ArrayBuffer): PacketHeader | null {
    if (data.byteLength < HEADER_LEN) {
        return null;
    }
    const view = new DataView(data);
    if (view.getUint8(0) !== MAGIC_0 || view.getUint8(1) !== MAGIC_1) {
        return null;
    }
    if (view.getUint8(2) !== VERSION) {
        return null;
    }
    const cmd = view.getUint8(3) as Cmd;
    const sid = new Uint8Array(data, 4, 8).slice();
    const seq = view.getUint32(12, false);
    return { cmd, sid, seq, payload: new DataView(data, HEADER_LEN) };
}

/**
 * @function unpackMapPayload
 * @description 取 MAP 包体（纯字节，解码交给 WallMap.decode）
 */
export function unpackMapPayload(payload: DataView): Uint8Array | null {
    if (payload.byteLength < 6) {
        return null;
    }
    return new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength).slice();
}

/** 基础玩法参数：全部由服务端下发，客户端不写死 */
export interface GameParams {
    /** 坦克最大速度（像素/秒） */
    moveSpeed: number;
    /** 转向角速度（弧度/秒） */
    turnSpeed: number;
    /** 子弹速度（像素/秒） */
    bulletSpeed: number;
    /** 每辆坦克同时在场上限 */
    bulletCount: number;
    /** 射击冷却（毫秒） */
    bulletCooldownMs: number;
    /** 子弹存活时间（毫秒） */
    bulletLifeMs: number;
    /** 坦克最大血量 */
    tankHp: number;
    /** 每个座位的队伍，下标 = seat-1，队伍 0~15（按最大座位号展开，空位为兜底值）；未下发时为空数组 */
    teamFlags: number[];
    /** 是否开启友方伤害；true 时自己的子弹可命中自己/友方 */
    friendlyFire: boolean;
}

/**
 * @function unpackGameConfig
 * @description ver(1) + move(2) + turnX100(2) + bulletSpeed(2) + count(1) + cooldown(2) + life(2)
 *              ver 2 追加 tankHp(1)
 *              ver 3 再追加 teamCount(1) + teamCount * team(1)，team 取低 4 位（0~15）
 *              ver 4 再追加 friendlyFire(1)
 *              ver 1 按默认 1 血、无队伍兼容
 */
export function unpackGameConfig(payload: DataView): GameParams | null {
    const ver = payload.getUint8(0);
    if (ver < 1 || ver > 4) {
        return null;
    }
    const minLen = ver >= 4 ? 15 : ver === 3 ? 14 : ver === 2 ? 13 : 12;
    if (payload.byteLength < minLen) {
        return null;
    }

    const teamCount = ver >= 3 ? payload.getUint8(13) : 0;
    const needLen = ver >= 4 ? 15 + teamCount : 14 + teamCount;
    if (ver >= 3 && payload.byteLength < needLen) {
        return null;
    }
    const teamFlags: number[] = [];
    for (let i = 0; i < teamCount; i++) {
        teamFlags.push(payload.getUint8(14 + i) & 0x0f);
    }
    const friendlyFire = ver >= 4 ? payload.getUint8(14 + teamCount) !== 0 : true;

    return {
        moveSpeed: payload.getUint16(1, false),
        turnSpeed: payload.getUint16(3, false) / 100,
        bulletSpeed: payload.getUint16(5, false),
        bulletCount: payload.getUint8(7),
        bulletCooldownMs: payload.getUint16(8, false),
        bulletLifeMs: payload.getUint16(10, false),
        tankHp: ver >= 2 ? payload.getUint8(12) : 1,
        teamFlags,
        friendlyFire,
    };
}

/** 出生点：座位 -> 格子 */
export interface SpawnCell {
    seat: number;
    /** 1-based 行 */
    row: number;
    /** 1-based 列 */
    col: number;
}

/**
 * @function unpackSpawn
 * @description 解析 SPAWN payload
 *              ver 2：ver(1)+2 + count(1) + count*(seat(1)+row(1)+col(1))，显式携带真实座位号
 *              旧格式：count(1) + count*(row(1)+col(1))，按顺序分配 seat=i+1
 */
export function unpackSpawn(payload: DataView): SpawnCell[] | null {
    if (payload.byteLength < 1) {
        return null;
    }
    // ver 2：好友房可能只坐 1、3 号位，必须用显式 seat 还原对应关系
    if (payload.getUint8(0) === 2 && payload.byteLength >= 2) {
        const count = payload.getUint8(1);
        if (payload.byteLength < 2 + count * 3) {
            return null;
        }
        const list: SpawnCell[] = [];
        let offset = 2;
        for (let i = 0; i < count; i++) {
            list.push({
                seat: payload.getUint8(offset),
                row: payload.getUint8(offset + 1),
                col: payload.getUint8(offset + 2),
            });
            offset += 3;
        }
        return list;
    }
    const count = payload.getUint8(0);
    if (payload.byteLength < 1 + count * 2) {
        return null;
    }
    const list: SpawnCell[] = [];
    let offset = 1;
    for (let i = 0; i < count; i++) {
        list.push({
            seat: i + 1,
            row: payload.getUint8(offset),
            col: payload.getUint8(offset + 1),
        });
        offset += 2;
    }
    return list;
}

/**
 * @function packHello
 * @description 打包 HELLO payload：gameid + roomId(8字节) + userid + token
 *              注意：roomId 是房间号，和包头里的 sid（8 字节会话 ID）是两回事
 */
export function packHello(gameid: number, roomId: number | string, userid: number, token: string): ArrayBuffer {
    const tokenBytes = utf8Encode(token || "");
    // 房间号是 64 位，字符串形式可能超过 Number 精度，统一用 BigInt 拆高低位
    const roomBig = typeof roomId === "string" ? BigInt(roomId || "0") : BigInt(Math.trunc(roomId));
    const hi = Number((roomBig >> 32n) & 0xffffffffn);
    const lo = Number(roomBig & 0xffffffffn);

    const buffer = new ArrayBuffer(18 + tokenBytes.length);
    const view = new DataView(buffer);
    view.setUint32(0, gameid >>> 0, false);
    view.setUint32(4, hi, false);
    view.setUint32(8, lo, false);
    view.setUint32(12, userid >>> 0, false);
    view.setUint16(16, tokenBytes.length, false);
    new Uint8Array(buffer, 18).set(tokenBytes);
    return buffer;
}

/**
 * @function unpackHelloAck
 * @description 解析 HELLO_ACK payload：seat + frame + heartbeat
 */
export function unpackHelloAck(payload: DataView): HelloAck | null {
    if (payload.byteLength < 7) {
        return null;
    }
    return {
        seat: payload.getUint8(0),
        frame: payload.getUint32(1, false),
        heartbeat: payload.getUint16(5, false),
    };
}

/**
 * @function packInput
 * @description 打包 INPUT payload：frame + buttons + aim + flags
 */
export function packInput(frame: number, buttons: number, aim: number, flags: number = 0): ArrayBuffer {
    const buffer = new ArrayBuffer(8);
    const view = new DataView(buffer);
    view.setUint32(0, frame >>> 0, false);
    view.setUint8(4, buttons & 0xff);
    view.setUint16(5, aim & 0xffff, false);
    view.setUint8(7, flags & 0xff);
    return buffer;
}

/**
 * @function packFrame
 * @description 打包 FRAME payload：frame + count + count*(seat+buttons+aim)
 * @param {number} frame 帧号
 * @param {FrameEntry[]} entries 各座位输入
 * @returns {ArrayBuffer} payload
 */
export function packFrame(frame: number, entries: FrameEntry[]): ArrayBuffer {
    const buffer = new ArrayBuffer(5 + entries.length * 4);
    const view = new DataView(buffer);
    view.setUint32(0, frame >>> 0, false);
    view.setUint8(4, entries.length & 0xff);
    let offset = 5;
    for (const entry of entries) {
        view.setUint8(offset, entry.seat & 0xff);
        view.setUint8(offset + 1, entry.buttons & 0xff);
        view.setUint16(offset + 2, entry.aim & 0xffff, false);
        offset += 4;
    }
    return buffer;
}

/**
 * @function unpackFrame
 * @description 解析 FRAME payload：frame + count + count*(seat+buttons+aim)
 */
export function unpackFrame(payload: DataView): { frame: number; entries: FrameEntry[] } | null {
    if (payload.byteLength < 5) {
        return null;
    }
    const frame = payload.getUint32(0, false);
    const count = payload.getUint8(4);
    if (payload.byteLength < 5 + count * 4) {
        return null;
    }
    const entries: FrameEntry[] = [];
    let offset = 5;
    for (let i = 0; i < count; i++) {
        entries.push({
            seat: payload.getUint8(offset),
            buttons: payload.getUint8(offset + 1),
            aim: payload.getUint16(offset + 2, false),
        });
        offset += 4;
    }
    return { frame, entries };
}

/**
 * @function packPing
 * @description 打包 PING payload：客户端时间戳
 */
export function packPing(clientTime: number): ArrayBuffer {
    const buffer = new ArrayBuffer(4);
    new DataView(buffer).setUint32(0, clientTime >>> 0, false);
    return buffer;
}

/**
 * @function concat
 * @description 拼接多个 ArrayBuffer
 */
export function concat(...buffers: ArrayBuffer[]): ArrayBuffer {
    const total = buffers.reduce((sum, item) => sum + item.byteLength, 0);
    const result = new Uint8Array(total);
    let offset = 0;
    for (const item of buffers) {
        result.set(new Uint8Array(item), offset);
        offset += item.byteLength;
    }
    return result.buffer;
}

/** 快照里的坦克 */
export interface SnapshotTank {
    seat: number;
    x: number;
    y: number;
    heading: number;
    hp: number;
    alive: boolean;
    team: number;
    fireCooldown: number;
}

/** 快照里的子弹 */
export interface SnapshotBullet {
    id: number;
    ownerSeat: number;
    ownerTeam: number;
    x: number;
    y: number;
    dx: number;
    dy: number;
    bounces: number;
    lifeMs: number;
}

/** 服务端权威状态快照 */
export interface GameSnapshot {
    frame: number;
    tanks: SnapshotTank[];
    bullets: SnapshotBullet[];
    /** 服务端状态哈希，应用快照后本地校验 */
    stateHash: number;
}

/**
 * @function unpackSnapshot
 * @description 解析 SNAPSHOT payload（字段见服务端 proto.packSnapshot）
 */
export function unpackSnapshot(payload: DataView): GameSnapshot | null {
    if (payload.byteLength < 5) {
        return null;
    }
    let offset = 0;
    const frame = payload.getUint32(offset, false);
    offset += 4;
    const tankCount = payload.getUint8(offset);
    offset += 1;

    const tanks: SnapshotTank[] = [];
    for (let i = 0; i < tankCount; i++) {
        if (payload.byteLength < offset + 16) {
            return null;
        }
        tanks.push({
            seat: payload.getUint8(offset),
            x: payload.getInt32(offset + 1, false) / 100,
            y: payload.getInt32(offset + 5, false) / 100,
            heading: payload.getInt16(offset + 9, false) / 1000,
            hp: payload.getUint8(offset + 11),
            alive: payload.getUint8(offset + 12) !== 0,
            team: payload.getUint8(offset + 13),
            fireCooldown: payload.getUint16(offset + 14, false),
        });
        offset += 16;
    }

    if (payload.byteLength < offset + 1) {
        return null;
    }
    const bulletCount = payload.getUint8(offset);
    offset += 1;
    const bullets: SnapshotBullet[] = [];
    for (let i = 0; i < bulletCount; i++) {
        if (payload.byteLength < offset + 19) {
            return null;
        }
        bullets.push({
            id: payload.getUint16(offset, false),
            ownerSeat: payload.getUint8(offset + 2),
            ownerTeam: payload.getUint8(offset + 3),
            x: payload.getInt32(offset + 4, false) / 100,
            y: payload.getInt32(offset + 8, false) / 100,
            dx: payload.getInt16(offset + 12, false) / 10000,
            dy: payload.getInt16(offset + 14, false) / 10000,
            bounces: payload.getUint8(offset + 16),
            lifeMs: payload.getUint16(offset + 17, false),
        });
        offset += 19;
    }

    if (payload.byteLength < offset + 2) {
        return null;
    }
    const stateHash = payload.getUint16(offset, false);
    return { frame, tanks, bullets, stateHash };
}

/**
 * @function unpackStateHash
 * @description 解析 STATE_HASH payload：frame(u32) + hash(u16)
 */
export function unpackStateHash(payload: DataView): { frame: number; hash: number } | null {
    if (payload.byteLength < 6) {
        return null;
    }
    return {
        frame: payload.getUint32(0, false),
        hash: payload.getUint16(4, false),
    };
}

/**
 * @function unpackGameStart
 * @description 解析 GAME_START payload：startFrame(u32)
 */
export function unpackGameStart(payload: DataView): number | null {
    if (payload.byteLength < 4) {
        return null;
    }
    return payload.getUint32(0, false);
}
