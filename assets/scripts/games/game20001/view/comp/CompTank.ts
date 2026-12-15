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
import { Logger, TruncateString } from "@frameworks/utils/Utils";
import { DEFAULT_HEADURL } from "@datacenter/InterfaceConfig";

/** 贴图默认朝上，换算成数学角度（0 = 朝右）的偏移量 */
const SKIN_ANGLE_OFFSET = 90;
/** tank 包里的皮肤数量：tank_1.png ~ tank_10.png */
const SKIN_COUNT = 10;

/**
 * @class CompTank
 * @description 坦克显示对象：只管摆位、朝向，状态仍由战场组件推
 */
export class CompTank extends FGUICompTank {
    /** 当前队伍（0~15） */
    private _team = 0;
    /** 缺皮肤时只提示一次 */
    private static _skinWarned = false;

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
        // 玩家信息（昵称/头像）等 wss 下发后再显示，避免露出组件里的占位文本
        if (this.UI_COMP_PLAYER) {
            this.UI_COMP_PLAYER.visible = false;
        }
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

    /**
     * @method setTeam
     * @description 按队伍切换坦克皮肤：team 0~9 对应 tank_1~tank_10，
     *              超过 10 队时循环复用（16 队全唯一需要补 16 张图）。
     * @param {number} team - 队伍 0~15
     */
    public setTeam(team: number): void {
        this._team = Math.max(0, Math.min(15, Math.floor(team)));
        const skinIndex = (this._team % SKIN_COUNT) + 1;
        const skinName = "tank_" + skinIndex;
        let url = fgui.UIPackage.getItemURL("tank", skinName);
        if (!url) {
            if (!CompTank._skinWarned) {
                CompTank._skinWarned = true;
                Logger.warn("CompTank: 缺少队伍皮肤 " + skinName + "，请重新发布 tank 包");
            }
            url = fgui.UIPackage.getItemURL("tank", "tank_1");
        }
        if (url && this.UI_LOADER_SKIN) {
            this.UI_LOADER_SKIN.url = url;
        }
    }

    /**
     * @method setPlayer
     * @description 设置坦克上的玩家昵称和头像；传 null 隐藏
     * @param {object|null} info - 玩家信息（seat 由调用方对应）
     */
    public setPlayer(info: { nickname?: string; headurl?: string } | null): void {
        const player = this.UI_COMP_PLAYER;
        if (!player) {
            return;
        }
        if (!info) {
            player.visible = false;
            return;
        }
        if (player.UI_TXT_NAME) {
            player.UI_TXT_NAME.text = TruncateString(info.nickname ?? "", 8);
        }
        if (player.UI_LABEL_HEAD) {
            const headurl = (info.headurl ?? "").trim();
            player.UI_LABEL_HEAD.icon = headurl || DEFAULT_HEADURL;
        }
        player.visible = true;
    }

    /** 当前队伍 */
    public get team(): number {
        return this._team;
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
