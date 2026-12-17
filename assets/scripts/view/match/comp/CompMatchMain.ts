/**
 * @file CompMatchMain.ts
 * @description 匹配主组件：处理匹配确认、自动加入、倒计时与取消流程
 * @category 匹配视图
 */

import FGUICompMatchMain from "@fgui/match/FGUICompMatchMain";
import * as fgui from "fairygui-cc";
import { Match } from "@modules/Match";
import { ENUM_POP_MESSAGE_TYPE, LOCAL_KEY } from "@datacenter/InterfaceConfig";
import { PopMessageView } from "../../common/PopMessageView";
import { LobbySocketManager } from "@frameworks/LobbySocketManager";
import { DataCenter } from "@datacenter/Datacenter";
import { LogColors, ViewClass } from "@frameworks/Framework";
import { TipsView } from "../../common/TipsView";
import { sys } from "cc";
import { SprotoMatchOnSure, SprotoMatchOnSureFail } from "../../../../types/protocol/lobby/s2c";
import { Logger } from "@frameworks/utils/Utils";
import { MatchView } from "../MatchView";

/**
 * @class CompMatchMain
 * @description 匹配主组件，负责匹配界面交互与匹配流程
 * @category 匹配视图
 */
@ViewClass()
export class CompMatchMain extends FGUICompMatchMain {
    /** 匹配确认ID */
    private _checkID: number = 0;
    /** 是否被匹配到 */
    private _beCheck: boolean = false;

    /**
     * @method onConstruct
     * @description 组件构造时注册匹配推送监听并恢复自动加入选项
     */
    protected onConstruct(): void {
        super.onConstruct();
        LobbySocketManager.instance.addServerListen(SprotoMatchOnSure, this.onSvrMatchOnSure.bind(this));
        LobbySocketManager.instance.addServerListen(SprotoMatchOnSureFail, this.onSvrMatchOnSureFail.bind(this));
        const bauto = sys.localStorage.getItem(LOCAL_KEY.MATCH_AUTO_JOIN);
        if (bauto == "true") {
            this.UI_BTN_AUTO_CHECK.selected = true;
        } else if (bauto == "false") {
            this.UI_BTN_AUTO_CHECK.selected = false;
        }
    }

    /**
     * @method onDestroy
     * @description 销毁组件时移除推送监听并清理定时器
     */
    protected onDestroy(): void {
        super.onDestroy();
        LobbySocketManager.instance.removeServerListen(SprotoMatchOnSure);
        LobbySocketManager.instance.removeServerListen(SprotoMatchOnSureFail);
        this.unscheduleAllCallbacks();
    }

    /**
     * @method show
     * @description 显示匹配界面
     * @param data 视图数据
     */
    show(data?: any): void {
        this.ctrl_btn_join.selectedIndex = 0;
    }

    /**
     * @method onBtnCancel
     * @description 取消匹配按钮点击事件
     */
    onBtnCancel(): void {
        if (this._beCheck) {
            const callBack = (data: any) => {
                if (data.code == 1) {
                    MatchView.hideView();
                } else {
                    TipsView.showView({ content: "错误" });
                    MatchView.hideView();
                }
            };
            LobbySocketManager.instance.sendToServer(
                SprotoMatchOnSure,
                {
                    id: this._checkID,
                    sure: false,
                },
                callBack
            );
        } else {
            void this.reqLeaveMatch();
        }
    }

    /**
     * @method reqLeaveMatch
     * @description 请求退出匹配：成功直接关闭匹配界面，失败弹提示
     * @private
     */
    private async reqLeaveMatch(): Promise<void> {
        try {
            const result = await Match.instance.reqLeave();
            if (result && result.code == 1) {
                MatchView.hideView();
            } else {
                PopMessageView.showView({ title: "温馨提示", content: "离开匹配失败！", type: ENUM_POP_MESSAGE_TYPE.NUM1SURE });
            }
        } catch (err) {
            Logger.warn("退出匹配失败:", err);
            PopMessageView.showView({ title: "温馨提示", content: "离开匹配失败！", type: ENUM_POP_MESSAGE_TYPE.NUM1SURE });
        }
    }

    /**
     * @method onSvrMatchOnSure
     * @description 处理服务器匹配确认消息
     * @param data 匹配确认数据
     */
    onSvrMatchOnSure(data: any) {
        this._beCheck = true;
        let selfReady = false;
        if (data.readys && data.readys.length > 0) {
            for (let i = 0; i < data.readys.length; i++) {
                const userid = data.readys[i];
                if (userid == DataCenter.instance.userid) {
                    Logger.log(LogColors.red("已准备"));
                    selfReady = true;
                    this.ctrl_enter.selectedIndex = 1;
                    break;
                }
            }
        }

        if (!selfReady) {
            this._checkID = data.id;
            this.ctrl_btn_join.selectedIndex = 1;
            this.ctrl_enter.selectedIndex = 2;
            this.showLeftTime(data.endTime ?? 0);
            this.schedule(() => {
                this.showLeftTime(data.endTime ?? 0);
            }, 1);

            if (this.UI_BTN_AUTO_CHECK.selected) {
                this.onBtnJoin();
            }
        }
    }

    /**
     * @method onBtnAutoCheck
     * @description 自动匹配复选框状态改变
     */
    onBtnAutoCheck(): void {
        if (this.UI_BTN_AUTO_CHECK.selected) {
            sys.localStorage.setItem(LOCAL_KEY.MATCH_AUTO_JOIN, "true");
        } else {
            sys.localStorage.setItem(LOCAL_KEY.MATCH_AUTO_JOIN, "false");
        }
    }

    /**
     * @method showLeftTime
     * @description 显示剩余倒计时
     * @param endTime 结束时间戳
     */
    showLeftTime(endTime: number) {
        const timeNow = Math.floor(Date.now() / 1000);
        const dt = endTime - timeNow;
        if (dt < 0) {
            return;
        }
        this.updateCancelBtn(dt);
    }

    /**
     * @method updateCancelBtn
     * @description 更新取消按钮文本
     * @param n 剩余秒数
     */
    updateCancelBtn(n: number) {
        this.UI_BTN_CANCEL.title = `取消(${n}s)`;
    }

    /**
     * @method onSvrMatchOnSureFail
     * @description 处理服务器匹配确认失败消息
     * @param data 失败消息数据
     */
    onSvrMatchOnSureFail(data: any) {
        TipsView.showView({ content: data.msg });
        MatchView.hideView();
    }

    /**
     * @method onBtnJoin
     * @description 确认加入匹配按钮点击事件
     */
    onBtnJoin(): void {
        const callBack = (data: any) => {
            if (data.code == 1) {
                this.ctrl_enter.selectedIndex = 1;
            }
        };
        LobbySocketManager.instance.sendToServer(
            SprotoMatchOnSure,
            {
                id: this._checkID,
                sure: true,
            },
            callBack
        );
    }

    /**
     * @method onBtnClose
     * @description 关闭按钮点击事件
     */
    onBtnClose(): void {
        if (this._beCheck) {
        } else {
            Match.instance.reqLeave().catch((err) => Logger.warn("退出匹配失败:", err));
        }
        MatchView.hideView();
    }
}
fgui.UIObjectFactory.setExtension(CompMatchMain.URL, CompMatchMain);
