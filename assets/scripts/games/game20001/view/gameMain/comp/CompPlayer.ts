/**
 * @file CompPlayer.ts
 * @description 坦克头顶/脚下名牌：独立于 CompTank，不随坦克旋转
 * @category 游戏 20001 / 组件
 *
 * 由 CompGameMap 按 seat 单独创建并同步坐标，不进 CompTank 节点树，
 * 所以坦克转向时昵称和头像始终保持水平。
 */

import * as fgui from "fairygui-cc";
import FGUICompPlayer from "@fgui/game20001/FGUICompPlayer";
import { Logger, TruncateString } from "@frameworks/utils/Utils";
import { DEFAULT_HEADURL } from "@datacenter/InterfaceConfig";

export class CompPlayer extends FGUICompPlayer {
    constructor() {
        super();

        const item = fgui.UIPackage.getItemByURL(FGUICompPlayer.URL);
        if (!item) {
            Logger.error("CompPlayer: game20001 包未加载，名牌无法显示");
            return;
        }
        this.packageItem = item;
        this.constructFromResource();

        // 以中心点为锚，便于按坦克中心 + 固定偏移摆位
        this.setPivot(0.5, 0.5, true);
        this.touchable = false;
    }

    /**
     * @method setPlayer
     * @description 设置名牌昵称和头像；传 null 隐藏
     */
    public setPlayer(info: { nickname?: string; headurl?: string } | null): void {
        if (!info) {
            this.visible = false;
            return;
        }
        if (this.UI_TXT_NAME) {
            this.UI_TXT_NAME.text = TruncateString(info.nickname ?? "", 8);
        }
        if (this.UI_LABEL_HEAD) {
            const headurl = (info.headurl ?? "").trim();
            this.UI_LABEL_HEAD.icon = headurl || DEFAULT_HEADURL;
        }
        this.visible = true;
    }
}
