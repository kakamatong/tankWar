/**
 * @file CompTank.ts
 * @description 坦克显示组件：对应 tank 包里的 CompTank（44×80，单个 skin loader）
 * @category 游戏 20001 / 组件
 *
 * ── 用法 ───────────────────────────────────────────────────────────
 *   const tank = new CompTank();   // 直接 new，构造函数会自己补全子节点
 *   parent.addChild(tank);
 *   tank.setPose(x, y, heading);   // 位置取中心点，heading 用弧度
 *
 * ── 为什么构造函数里要手动 constructFromResource ──────────────────
 *   FGUI 的组件对象只 `new` 出来是个空壳（没有 loader、没有尺寸），
 *   正常流程是 UIPackage.createObject() 内部 new 完之后再调
 *   constructFromResource() 把包里的子节点建出来。
 *   这里没有走 createObject，所以 new 完要自己补这一步，
 *   否则坦克是不可见的空节点。
 *
 * ── 坐标约定 ───────────────────────────────────────────────────────
 *   pivot 用 FGUI 里 CompTank 上配的锚点（当前 0.5, 0.56，略偏车体中心），
 *   constructFromResource 会自动应用，代码里不要再覆盖，否则旋转会偏。
 *   heading = 0 表示朝右（与 cos/sin 的数学角度一致）。
 *   贴图默认朝上，显示时加 90° 偏移，视觉朝向才对。
 */

import * as fgui from "fairygui-cc";
import FGUICompTank from "@fgui/tank/FGUICompTank";
import { Logger } from "@frameworks/utils/Utils";

/** 贴图默认朝上，换算成数学角度（0 = 朝右）的偏移量 */
const SKIN_ANGLE_OFFSET = 90;

/**
 * @class CompTank
 * @description 坦克显示对象：只管摆位、朝向，状态仍由战场组件推
 */
export class CompTank extends FGUICompTank {
    constructor() {
        super();

        // tank 包没加载时先给个明确的日志，免得只剩一个看不见的空节点
        const item = fgui.UIPackage.getItemByURL(FGUICompTank.URL);
        if (!item) {
            Logger.error("CompTank: tank 包未加载，坦克无法显示");
            return;
        }

        this.packageItem = item;
        this.constructFromResource();

        // 强制把锚点放到几何中心：
        // 发布数据里如果没带 pivot，默认是 (0,0)，贴图会整体偏右下 (半宽,半高)，
        // 表现就是「坦克停在墙前一大截、上面一片空白」，但碰撞其实是对的。
        this.setPivot(0.5, 0.5, true);
        // 坦克不吃点击，避免挡住地图/按钮
        this.touchable = false;
    }

    /**
     * @method setPose
     * @description 设置位置（中心点）与朝向
     * @param {number} x 中心 x
     * @param {number} y 中心 y
     * @param {number} heading 朝向（弧度，0 = 朝右）
     */
    public setPose(x: number, y: number, heading: number): void {
        this.setPosition(Math.round(x), Math.round(y));
        this.rotation = heading * 180 / Math.PI + SKIN_ANGLE_OFFSET;
    }

    /** 坦克半宽（碰撞/边界用） */
    public get halfWidth(): number {
        return this.width / 2;
    }

    /** 坦克半高（碰撞/边界用） */
    public get halfHeight(): number {
        return this.height / 2;
    }
}
