/**
 * @file CompTankDeadMark.ts
 * @description 坦克阵亡标记：坦克被击毁后显示的半透明标记，独立于坦克/名牌，不参与旋转与碰撞
 * @category 游戏 20001 / 组件
 */

import * as fgui from "fairygui-cc";
import { Logger } from "@frameworks/utils/Utils";

/** game20001 包里 CompTankDeadMark 的 URL */
const DEAD_MARK_URL = "ui://umj8nnq4muevt";

/**
 * @class CompTankDeadMark
 * @description 坦克阵亡标记显示对象：只负责摆位与显隐，不随坦克朝向旋转
 */
export class CompTankDeadMark extends fgui.GComponent {
    constructor() {
        super();

        const item = fgui.UIPackage.getItemByURL(DEAD_MARK_URL);
        if (!item) {
            Logger.error("CompTankDeadMark: game20001 包未加载，阵亡标记无法显示");
            return;
        }
        this.packageItem = item;
        this.constructFromResource();
        this.setPivot(0.5, 0.5, true);
        this.touchable = false;
    }

    /**
     * @method setPose
     * @description 设置阵亡标记位置（坦克被摧毁时的中心点）
     * @param x 中心 x
     * @param y 中心 y
     */
    public setPose(x: number, y: number): void {
        this.setPosition(Math.round(x), Math.round(y));
    }
}
