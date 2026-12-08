/**
 * @file CompCubeMap.ts
 * @description 坦克大战地图墙壁组件：把地图数据刷到 12×6 的格子网格上
 * @category 游戏 20001 / 组件 / 地图
 *
 * ── FGUI 结构（comp/CompCubeMap.xml）────────────────────────────────
 *   CompCubeMap        1440 × 720，格子边长 120
 *   共 12 列 × 6 行 = 72 个格子，命名 UI_COMP_CUBE_<行>_<列>（行 1~6，列 1~12，从左上开始）
 *   每行一个 group：line_1 ~ line_6（方便整行显隐/整体缩放）
 *
 * ── 单个格子（comp/CompCube.xml，120×120）───────────────────────────
 *   四边各一个 controller，控制该边是否显示以及线宽样式：
 *     ctrl_line_1 → 上边（n2）
 *     ctrl_line_2 → 右边（n6）
 *     ctrl_line_3 → 下边（n3）
 *     ctrl_line_4 → 左边（n5）
 *   每个 controller 的页面：
 *     0 = 不展示（无墙）
 *     1 = 粗线（主墙）
 *     2 = 细线（辅助线/可破坏墙，看后续玩法）
 *
 * ── 组件职责 ───────────────────────────────────────────────────────
 *   1. 提供「按行列 + 方向」设置/清除墙壁的接口
 *   2. 提供像素坐标 ↔ 格子下标的换算（后续碰撞、子弹判定要用）
 *   3. 负责把外部地图数据（服务端下发或本地关卡表）刷到网格上
 *      —— 数据格式尚未确定，generateFromData 先留空实现
 *
 * ── 注意 ───────────────────────────────────────────────────────────
 *   - 相邻格子共用一条边时，两端都要设置，否则会出现“只画了一半”的墙；
 *     后续可以在 setWall 里做对称处理（目前保持逐格设置，便于调试）
 *   - 最外圈格子（第 1 行、第 6 行、第 1 列、第 12 列）在 XML 里额外挂了
 *     ctrl_line_1 / ctrl_line_2 等，用于画地图外边框，注意别被覆盖掉
 */

import * as fgui from "fairygui-cc";
import FGUICompCubeMap from "@fgui/game20001/FGUICompCubeMap";
import FGUICompCube from "@fgui/game20001/FGUICompCube";
import { ViewClass } from "@frameworks/Framework";
import { Logger } from "@frameworks/utils/Utils";

/** 地图列数 */
export const MAP_COLS = 12;
/** 地图行数 */
export const MAP_ROWS = 6;
/** 单个格子边长（像素） */
export const CELL_SIZE = 120;

/** 墙壁样式：对应 CompCube 里 controller 的页面索引 */
export enum WallStyle {
    /** 无墙 */
    NONE = 0,
    /** 粗线（主墙） */
    THICK = 1,
    /** 细线（辅助墙） */
    THIN = 2,
}

/** 格子四条边 */
export enum WallSide {
    TOP = 0,
    RIGHT = 1,
    BOTTOM = 2,
    LEFT = 3,
}

/**
 * @class CompCubeMap
 * @description 地图墙壁网格：负责把墙壁数据画到 72 个格子上
 */
@ViewClass()
export class CompCubeMap extends FGUICompCubeMap {
    /** 按行缓存格子引用，避免每次都走 getChild("UI_COMP_CUBE_x_y") */
    private _cubes: Array<Array<FGUICompCube | null>> = [];

    /**
     * @method onConstruct
     * @description 缓存格子引用
     */
    protected onConstruct(): void {
        super.onConstruct();
        this.cacheCubes();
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
                const cube = this.getCubeObject(row, col);
                if (!cube) {
                    Logger.warn("CompCubeMap: 缺少格子", row, col);
                }
                line.push(cube);
            }
            this._cubes.push(line);
        }
    }

    /**
     * @method getCubeObject
     * @description 按行列取 FGUI 格子对象
     * @private
     */
    private getCubeObject(row: number, col: number): FGUICompCube | null {
        const name = `UI_COMP_CUBE_${row}_${col}`;
        return this.getChild(name) as FGUICompCube;
    }

    /**
     * @method getCube
     * @description 取格子（行列从 1 开始）
     */
    public getCube(row: number, col: number): FGUICompCube | null {
        const line = this._cubes[row - 1];
        return line ? line[col - 1] : null;
    }

    /**
     * @method setWall
     * @description 设置某一格某条边的墙样式
     * @param {number} row 行（1~6）
     * @param {number} col 列（1~12）
     * @param {WallSide} side 边
     * @param {WallStyle} style 墙样式
     */
    public setWall(row: number, col: number, side: WallSide, style: WallStyle): void {
        const cube = this.getCube(row, col);
        if (!cube) {
            return;
        }
        const ctrl = this.getLineController(cube, side);
        if (ctrl) {
            ctrl.selectedIndex = style;
        }
    }

    /**
     * @method getLineController
     * @description 取某条边对应的 controller
     *            （不能叫 getController：GComponent 自带同名公开方法，会被判为签名冲突）
     * @private
     */
    private getLineController(cube: FGUICompCube, side: WallSide): fgui.Controller | null {
        switch (side) {
            case WallSide.TOP:
                return cube.ctrl_line_1;
            case WallSide.RIGHT:
                return cube.ctrl_line_2;
            case WallSide.BOTTOM:
                return cube.ctrl_line_3;
            case WallSide.LEFT:
                return cube.ctrl_line_4;
            default:
                return null;
        }
    }

    /**
     * @method clearWalls
     * @description 清空所有墙壁
     */
    public clearWalls(): void {
        for (let row = 1; row <= MAP_ROWS; row++) {
            for (let col = 1; col <= MAP_COLS; col++) {
                this.setWall(row, col, WallSide.TOP, WallStyle.NONE);
                this.setWall(row, col, WallSide.RIGHT, WallStyle.NONE);
                this.setWall(row, col, WallSide.BOTTOM, WallStyle.NONE);
                this.setWall(row, col, WallSide.LEFT, WallStyle.NONE);
            }
        }
    }

    /**
     * @method generateFromData
     * @description 按外部地图数据生成墙壁
     *              数据格式未定，先空实现；确定后在这里做「数据 -> setWall」的映射
     * @param {any} data 地图数据
     */
    public generateFromData(data: any): void {
        // TODO: 地图数据格式确定后补全
        // 可能的形态：
        //   1. 每格一个 bitmask（上/右/下/左各 1 位）
        //   2. 行字符串数组，例如 "####....####"
        //   3. 墙段列表 [{ row, col, side }]
        Logger.log("CompCubeMap.generateFromData: 数据格式待定", data);
    }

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
