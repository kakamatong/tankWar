/**
 * @file WallMap.ts
 * @description 坦克大战地图墙壁数据：按"墙线"存储，而不是每格四面
 * @category 游戏 20001 / 地图
 *
 * ── 为什么用边而不是格子 ────────────────────────────────────────────
 *   一面墙属于两个相邻格子，如果存在格子里就会有两份数据，
 *   出现"左格说右边有墙、右格说左边没墙"的矛盾，画出来就是半截墙。
 *   这里直接存墙线：每条边只有一份，天然不会自相矛盾。
 *
 * ── 网格定义（12 列 × 6 行，格子 120px）────────────────────────────
 *   竖墙 V(c, r)：c ∈ 0..cols（共 cols+1 条纵向网格线），r ∈ 0..rows-1
 *   横墙 H(c, r)：c ∈ 0..cols-1，r ∈ 0..rows（共 rows+1 条横向网格线）
 *   12×6 时：V 13×6 = 78 条，H 12×7 = 84 条，合计 162 条
 *
 * ── 打包格式（与服务端 games/20001/map.lua 完全对齐）────────────────
 *   ver(1) | cols(1) | rows(1) | flags(1) | Vbits | Hbits | crc16(2)
 *   每条边 2 bit（0 无 / 1 粗 / 2 细 / 3 预留）
 *   位序：index = c + r * (cols+1)，字节内低位在前
 *   12×6 → 4 + 20 + 21 + 2 = 47 字节
 */

/** 地图协议版本 */
export const MAP_VER = 1;
/** 默认列数 */
export const MAP_COLS = 12;
/** 默认行数 */
export const MAP_ROWS = 6;
/** flags bit0：外圈是整条边框 */
export const MAP_FLAG_BORDER = 0x01;

/** 墙样式（与 FGUI 里 CompLine 的 controller 页面一一对应） */
export enum WallStyle {
    /** 无墙 */
    NONE = 0,
    /** 粗线（主墙） */
    THICK = 1,
    /** 细线（辅助墙） */
    THIN = 2,
}

/** 墙线种类 */
export enum EdgeKind {
    /** 竖墙 V(c, r) */
    V = 0,
    /** 横墙 H(c, r) */
    H = 1,
}

/**
 * @class WallMap
 * @description 墙线数据：每条边 2 bit 打包，可编解码成网络字节
 */
export class WallMap {
    /** 列数 */
    public readonly cols: number;
    /** 行数 */
    public readonly rows: number;
    /** flags：bit0 表示外圈边框 */
    public flags: number;

    /** 竖墙：2 bit / 条 */
    private _v: Uint8Array;
    /** 横墙：2 bit / 条 */
    private _h: Uint8Array;

    constructor(cols: number = MAP_COLS, rows: number = MAP_ROWS, flags: number = 0) {
        this.cols = cols;
        this.rows = rows;
        this.flags = flags;
        this._v = new Uint8Array(Math.ceil(((cols + 1) * rows * 2) / 8));
        this._h = new Uint8Array(Math.ceil((cols * (rows + 1) * 2) / 8));
    }

    // ---------------------------------------------------------- 位读写

    /**
     * @method getV
     * @description 取竖墙样式
     */
    public getV(c: number, r: number): WallStyle {
        return this.readBits(this._v, c + r * (this.cols + 1));
    }

    public setV(c: number, r: number, style: WallStyle): void {
        this.writeBits(this._v, c + r * (this.cols + 1), style);
    }

    public getH(c: number, r: number): WallStyle {
        return this.readBits(this._h, c + r * this.cols);
    }

    public setH(c: number, r: number, style: WallStyle): void {
        this.writeBits(this._h, c + r * this.cols, style);
    }

    private readBits(bits: Uint8Array, index: number): WallStyle {
        const byte = bits[index >> 2] || 0;
        return ((byte >> ((index & 3) * 2)) & 0x03) as WallStyle;
    }

    private writeBits(bits: Uint8Array, index: number, style: WallStyle): void {
        const byteIndex = index >> 2;
        const shift = (index & 3) * 2;
        bits[byteIndex] = (bits[byteIndex] & ~(0x03 << shift)) | ((style & 0x03) << shift);
    }

    // ---------------------------------------------------------- 常用操作

    /**
     * @method clear
     * @description 清空所有墙
     */
    public clear(): void {
        this._v.fill(0);
        this._h.fill(0);
        this.flags = 0;
    }

    /**
     * @method setBorder
     * @description 画外圈：四条边整条设成同一样式
     */
    public setBorder(style: WallStyle = WallStyle.THICK): void {
        for (let r = 0; r < this.rows; r++) {
            this.setV(0, r, style);
            this.setV(this.cols, r, style);
        }
        for (let c = 0; c < this.cols; c++) {
            this.setH(c, 0, style);
            this.setH(c, this.rows, style);
        }
        this.flags |= MAP_FLAG_BORDER;
    }

    /**
     * @method createBorder
     * @description 造一张只有外框的地图（本地兜底/调试用）
     */
    public static createBorder(cols: number = MAP_COLS, rows: number = MAP_ROWS): WallMap {
        const map = new WallMap(cols, rows);
        map.setBorder(WallStyle.THICK);
        return map;
    }

    /**
     * @method clone
     * @description 深拷贝
     */
    public clone(): WallMap {
        const map = new WallMap(this.cols, this.rows, this.flags);
        map._v.set(this._v);
        map._h.set(this._h);
        return map;
    }

    // ---------------------------------------------------------- 编解码

    /**
     * @method encode
     * @description 编码成网络字节（含 crc16）
     */
    public encode(): Uint8Array {
        const out = new Uint8Array(4 + this._v.length + this._h.length + 2);
        out[0] = MAP_VER;
        out[1] = this.cols;
        out[2] = this.rows;
        out[3] = this.flags;
        out.set(this._v, 4);
        out.set(this._h, 4 + this._v.length);
        const crc = crc16(out, 0, out.length - 2);
        out[out.length - 2] = (crc >> 8) & 0xff;
        out[out.length - 1] = crc & 0xff;
        return out;
    }

    /**
     * @method decode
     * @description 从网络字节解码，版本/长度/crc 不对返回 null
     */
    public static decode(bytes: Uint8Array): WallMap | null {
        if (!bytes || bytes.length < 6) {
            return null;
        }
        if (bytes[0] !== MAP_VER) {
            return null;
        }
        const cols = bytes[1];
        const rows = bytes[2];
        if (cols <= 0 || rows <= 0 || cols > 64 || rows > 64) {
            return null;
        }
        const vLen = Math.ceil(((cols + 1) * rows * 2) / 8);
        const hLen = Math.ceil((cols * (rows + 1) * 2) / 8);
        if (bytes.length !== 4 + vLen + hLen + 2) {
            return null;
        }
        const expected = (bytes[bytes.length - 2] << 8) | bytes[bytes.length - 1];
        if (crc16(bytes, 0, bytes.length - 2) !== expected) {
            return null;
        }

        const map = new WallMap(cols, rows, bytes[3]);
        map._v.set(bytes.subarray(4, 4 + vLen));
        map._h.set(bytes.subarray(4 + vLen, 4 + vLen + hLen));
        return map;
    }

    /**
     * @method hash
     * @description 数据指纹（crc16），用于两端一致性校验
     */
    public hash(): number {
        return crc16(this.encode(), 0, this.encode().length - 2);
    }

    /**
     * @method diff
     * @description 对比两张图，返回第一处不同的描述（调试用）
     */
    public diff(other: WallMap): string | null {
        if (this.cols !== other.cols || this.rows !== other.rows) {
            return `size ${this.cols}x${this.rows} != ${other.cols}x${other.rows}`;
        }
        for (let r = 0; r < this.rows; r++) {
            for (let c = 0; c <= this.cols; c++) {
                if (this.getV(c, r) !== other.getV(c, r)) {
                    return `V(${c},${r}) ${this.getV(c, r)} != ${other.getV(c, r)}`;
                }
            }
        }
        for (let r = 0; r <= this.rows; r++) {
            for (let c = 0; c < this.cols; c++) {
                if (this.getH(c, r) !== other.getH(c, r)) {
                    return `H(${c},${r}) ${this.getH(c, r)} != ${other.getH(c, r)}`;
                }
            }
        }
        return null;
    }
}

/**
 * @function crc16
 * @description CRC-16/CCITT-FALSE（与 Lua 端实现一致）
 */
export function crc16(data: Uint8Array, start: number, end: number): number {
    let crc = 0xffff;
    for (let i = start; i < end; i++) {
        crc ^= (data[i] & 0xff) << 8;
        for (let bit = 0; bit < 8; bit++) {
            crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
        }
    }
    return crc & 0xffff;
}
