/**
 * @file CompLobbyLeft.ts
 * @description 大厅左侧组件：展示用户头像、昵称和 ID
 * @category 大厅组件
 */

import * as fgui from "fairygui-cc";
import FGUICompLobbyLeft from "@fgui/lobby/FGUICompLobbyLeft";
import FGUICompHead from "@fgui/common/FGUICompHead";
import { AddEventListener, RemoveEventListener } from "@frameworks/Framework";
import { EVENT_NAMES } from "@datacenter/CommonConfig";
import { DataCenter } from "@datacenter/Datacenter";
import { Logger, TruncateString } from "@frameworks/utils/Utils";
import { CompRank } from "./CompRank";
import { UserCenterView } from "@view/userCenter/UserCenterView";

/**
 * @class CompLobbyLeft
 * @description 大厅左侧组件（UI_COMP_LOBBY_LEFT）：用户头像、昵称、ID
 * @category 大厅组件
 */
export class CompLobbyLeft extends FGUICompLobbyLeft {
    /**
     * @method onConstruct
     * @description 组件构造时初始化监听并刷新用户信息
     */
    protected onConstruct(): void {
        super.onConstruct();
        AddEventListener(EVENT_NAMES.USER_DATA, this.onUserInfo, this);
        this.UI_COMP_HEAD.onClick(this.onBtnHead, this);
        this.updateUserInfo();
    }

    /**
     * @method onDestroy
     * @description 组件销毁时移除事件监听
     */
    protected onDestroy(): void {
        super.onDestroy();
        RemoveEventListener(EVENT_NAMES.USER_DATA, this.onUserInfo);
    }

    /**
     * @method onUserInfo
     * @description 用户数据更新事件处理
     * @param data 用户数据
     */
    onUserInfo(data: any): void {
        Logger.log("userData", data);
        this.updateUserInfo();
    }

    /**
     * 头像点击：打开用户中心
     */
    onBtnHead(): void {
        UserCenterView.showView();
    }

    /**
     * @method refreshRank
     * @description 刷新内嵌大厅周排行榜
     */
    public refreshRank(): void {
        const rank = this.UI_COMP_RANK as unknown as CompRank;
        rank?.refresh();
    }

    /**
     * @method updateUserInfo
     * @description 刷新头像、昵称和 ID 显示
     */
    updateUserInfo(): void {
        this.UI_TXT_NICKNAME.text = TruncateString(DataCenter.instance.userData?.nickname ?? "", 8);
        this.UI_TXT_ID.text = `${DataCenter.instance.userid ?? 0}`;
        (this.UI_COMP_HEAD as FGUICompHead).UI_COMP_HEAD_MASK.icon = DataCenter.instance.headurl;
    }
}

fgui.UIObjectFactory.setExtension(CompLobbyLeft.URL, CompLobbyLeft);
