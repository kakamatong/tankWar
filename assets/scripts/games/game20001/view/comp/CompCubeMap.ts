/**
 * @file CompCubeMap.ts
 * @description 坦克大战地图墙壁组件：把墙线数据刷到 12×6 的格子网格上
 * @category 游戏 20001 / 组件 / 地图
 *
 * ── FGUI 结构（comp/CompCubeMap.xml）────────────────────────────────
 *   CompCubeMap        1440 × 720，格子边长 120
 *   共 12 列 × 6 行 = 72 个格子，命名 UI_COMP_CUBE_<行>_<列>（行 1~6，列 1~12）
 *   每行一个 group：line_1 ~ line_6
 *
 * ── 单个格子（comp/CompCube.xml，120×120）───────────────────────────
 *   四边各一个 controller：
 *     ctrl_line_1 → 上边   ctrl_line_2 → 右边
 *     ctrl_line_3 → 下边   ctrl_line_4 → 左边
 *   页面：0 不展示 / 1 粗线 / 2 细线
 *
 * ── 数据模型 ───────────────────────────────────────────────────────
 *   墙按"边"存（见 map/WallMap.ts），不是每格四面：
 *     竖墙 V(c, r)  c ∈ 0..12，r ∈ 0..5
 *     横墙 H(c, r)  c ∈ 0..11，r ∈ 0..6
 *   一条边只有一份数据，绘制时同时写到它两侧的格子上，
 *   所以不会出现"只画了一半"的墙。
 *
 * ── 与外部的接口 ───────────────────────────────────────────────────
 *   applyMapBytes(bytes)  收到服务端 47 字节地图后调用
 *   applyMap(map)         直接给 WallMap（本地调试/兜底）
 *   setEdge(kind, c, r, style)  改一条边
 *   redraw()              全量重绘（162 条边，调用不频繁，够用）
 */

import * as fgui from "fairygui-cc";
import FGUICompCubeMap from "@fgui/game20001/FGUICompCubeMap";
import FGUICompCube from "@fgui/game20001/FGUICompCube";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";
import { EdgeKind, MAP_COLS, MAP_ROWS, WallMap, WallStyle } from "@game20001/map/WallMap";

/** 格子边长（像素） */
export const CELL_SIZE = 120;

/**
 * @class CompCubeMap
 * @description 地图墙壁网格：墙线数据 → 格子四边 controller
 */
@ViewClass()
export class CompCubeMap extends FGUICompCubeMap {
    /** 按行缓存格子引用，避免每次都走 getChild */
    private _cubes: Array<Array<FGUICompCube | null>> = [];
    /** 当前墙线数据 */
    private _map: WallMap = new WallMap(MAP_COLS, MAP_ROWS);
    /** 已应用地图的哈希，用来忽略重复下发 */
    private _appliedHash = -1;

    /** 当前墙线数据（外部只读使用） */
    public get map(): WallMap {
        return this._map;
    }

    /**
     * @method onConstruct
     * @description 缓存格子引用，先画一圈外框（没收到服务端地图时也不至于空着）
     */
    protected onConstruct(): void {
        super.onConstruct();
        this.cacheCubes();
        this.applyMap(WallMap.createBorder(MAP_COLS, MAP_ROWS));
        Logger.log("CompCubeMap init", MAP_ROWS, "x", MAP_COLS);
    }

    /**
     * @method cacheCubes
     * @description 把 72 个格子按 (行, 列) 收进二维数组
     * @private
     */
    private cacheCubes(): void {
        this._cubes = [];
        for (let row = 1; row <= MAP_ROWS; row++) {
            const line: Array<FGUICompCube | null> = [];
            for (let col = 1; col <= MAP_COLS; col++) {
                const cube = this.getChild(`UI_COMP_CUBE_${row}_${col}`) as FGUICompCube;
                if (!cube) {
                    Logger.warn("CompCubeMap: 缺少格子", row, col);
                }
                line.push(cube);
            }
            this._cubes.push(line);
        }
    }

    /**
     * @method getCube
     * @description 取格子（行列从 1 开始）
     */
    public getCube(row: number, col: number): FGUICompCube | null {
        const line = this._cubes[row - 1];
        return line ? line[col - 1] : null;
    }

    // ---------------------------------------------------------- 数据入口

    /**
     * @method applyMapBytes
     * @description 解码并应用服务端下发的墙线数据
     * @returns {boolean} 解码失败（版本/长度/crc 不对）返回 false
     */
    public applyMapBytes(bytes: Uint8Array): boolean {
        const map = WallMap.decode(bytes);
        if (!map) {
            Logger.error("CompCubeMap: 地图数据解码失败");
            return false;
        }
        // 服务端可能重播地图（重连兜底），内容一样就不用重绘
        if (this._appliedHash === map.hash()) {
            return true;
        }
        this._appliedHash = map.hash();
        this.applyMap(map);
        Logger.log("CompCubeMap: 已应用服务端地图, hash=", this._appliedHash);
        return true;
    }

    /**
     * @method applyMap
     * @description 应用一张墙线数据并重绘
     */
    public applyMap(map: WallMap): void {
        this._map = map;
        this.redraw();
    }

    /**
     * @method setEdge
     * @description 改一条墙线并重绘；配置阶段/调试用，别每帧调
     */
    public setEdge(kind: EdgeKind, c: number, r: number, style: WallStyle): void {
        if (kind === EdgeKind.V) {
            this._map.setV(c, r, style);
        } else {
            this._map.setH(c, r, style);
        }
        this.redraw();
    }

    // ---------------------------------------------------------- 绘制

    /**
     * @method redraw
     * @description 把墙线数据全量刷到 72 个格子的 controller 上
     */
    public redraw(): void {
        const map = this._map;

        // 先全部清空，避免旧墙残留
        for (let row = 1; row <= MAP_ROWS; row++) {
            for (let col = 1; col <= MAP_COLS; col++) {
                const cube = this.getCube(row, col);
                if (!cube) {
                    continue;
                }
                cube.ctrl_line_1.selectedIndex = WallStyle.NONE;
                cube.ctrl_line_2.selectedIndex = WallStyle.NONE;
                cube.ctrl_line_3.selectedIndex = WallStyle.NONE;
                cube.ctrl_line_4.selectedIndex = WallStyle.NONE;
            }
        }

        // 竖墙：同时写到左右两个格子（c=0 / c=cols 时只有一侧）
        for (let r = 0; r < map.rows; r++) {
            for (let c = 0; c <= map.cols; c++) {
                const style = map.getV(c, r);
                if (style === WallStyle.NONE) {
                    continue;
                }
                const left = this.getCube(r + 1, c);
                if (left) {
                    left.ctrl_line_2.selectedIndex = style;
                }
                const right = this.getCube(r + 1, c + 1);
                if (right) {
                    right.ctrl_line_4.selectedIndex = style;
                }
            }
        }

        // 横墙：同时写到上下两个格子（r=0 / r=rows 时只有一侧）
        for (let r = 0; r <= map.rows; r++) {
            for (let c = 0; c < map.cols; c++) {
                const style = map.getH(c, r);
                if (style === WallStyle.NONE) {
                    continue;
                }
                const top = this.getCube(r, c + 1);
                if (top) {
                    top.ctrl_line_3.selectedIndex = style;
                }
                const bottom = this.getCube(r + 1, c + 1);
                if (bottom) {
                    bottom.ctrl_line_1.selectedIndex = style;
                }
            }
        }
    }

    // ---------------------------------------------------------- 坐标换算

    /**
     * @method cellToPixel
     * @description 格子（行,列，从 1 开始）→ 格子左上角像素坐标
     */
    public cellToPixel(row: number, col: number): { x: number; y: number } {
        return { x: (col - 1) * CELL_SIZE, y: (row - 1) * CELL_SIZE };
    }

    /**
     * @method pixelToCell
     * @description 像素坐标 → 格子（行,列，从 1 开始），越界返回 null
     */
    public pixelToCell(x: number, y: number): { row: number; col: number } | null {
        const col = Math.floor(x / CELL_SIZE) + 1;
        const row = Math.floor(y / CELL_SIZE) + 1;
        if (row < 1 || row > MAP_ROWS || col < 1 || col > MAP_COLS) {
            return null;
        }
        return { row, col };
    }
}

// 覆盖 FGUI 生成类的注册
fgui.UIObjectFactory.setExtension(CompCubeMap.URL, CompCubeMap);
