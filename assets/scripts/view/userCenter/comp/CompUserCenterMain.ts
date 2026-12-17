/**
 * @file CompUserCenterMain.ts
 * @description 用户中心主组件：展示用户信息、战绩、战力与声音设置，支持同步微信信息和注销账号
 * @category 用户中心视图
 */

import FGUICompUserCenterMain from "@fgui/userCenter/FGUICompUserCenterMain";
import * as fgui from "fairygui-cc";
import { UserGameRecord } from "@modules/UserGameRecord";
import FGUICompHead from "@fgui/common/FGUICompHead";
import { DataCenter } from "@datacenter/Datacenter";
import { MiniGameUtils } from "@frameworks/utils/sdk/MiniGameUtils";
import { TipsView } from "../../common/TipsView";
import { UserData } from "@modules/UserData";
import { AddEventListener, DispatchEvent, RemoveEventListener, ViewClass } from "@frameworks/Framework";
import { ENUM_POP_MESSAGE_TYPE, RICH_TYPE } from "@datacenter/InterfaceConfig";
import { EVENT_NAMES } from "@datacenter/CommonConfig";
import { PopMessageView } from "../../common/PopMessageView";
import { RevokeAccount } from "@modules/RevokeAccount";
import { LobbySocketManager } from "@frameworks/LobbySocketManager";
import { SoundManager } from "@frameworks/SoundManager";
import { Logger, TruncateString } from "@frameworks/utils/Utils";
import { UserRiches } from "@modules/UserRiches";
import { UserCenterView } from "../UserCenterView";

/**
 * @class CompUserCenterMain
 * @description 用户中心主组件，负责用户中心界面业务
 * @category 用户中心视图
 */
@ViewClass()
export class CompUserCenterMain extends FGUICompUserCenterMain {
    /**
     * @method show
     * @description 显示用户中心界面时的初始化操作
     * @param {any} data - 传递给界面的数据
     */
    show(data?: any): void {
        // 请求用户游戏记录数据（异步刷新战绩显示）
        void this.reqGameRecord();

        // 更新用户信息和声音设置
        this.updateUserInfo();
        this.createUserInfoBtn();
        this.updateSound();

        // 请求用户财富数据
        UserRiches.instance.req().catch((err) => Logger.warn("拉取用户财富失败:", err));

        AddEventListener(EVENT_NAMES.USER_RICHES, this.onUserRiches, this);
    }

    /**
     * @method reqGameRecord
     * @description 请求本人游戏战绩并刷新胜/负/平与胜率显示
     * @private
     */
    private async reqGameRecord(): Promise<void> {
        try {
            const data = await UserGameRecord.instance.req(DataCenter.instance.userid);
            this.UI_TXT_WIN.text = `${data.win}`;
            this.UI_TXT_LOSE.text = `${data.lose}`;
            this.UI_TXT_DRAW.text = `${data.draw}`;
            const total = data.win + data.lose + data.draw;
            if (total) {
                const rate = (data.win / total) * 100;
                this.UI_TXT_RATE.text = `${rate.toFixed(1)}%`;
            } else {
                this.UI_TXT_RATE.text = `--`;
            }
        } catch (err) {
            Logger.warn("拉取用户战绩失败:", err);
        }
    }

    /**
     * @method onUserRiches
     * @description 用户财富事件处理，刷新战力值
     * @param data 财富数据
     */
    onUserRiches(data: any): void {
        // 更新用户财富显示
        // 显示战力值
        const cp = DataCenter.instance.getRichByType(RICH_TYPE.COMBAT_POWER) ?? { richType: RICH_TYPE.COMBAT_POWER, richNums: 0 };
        this.UI_TXT_CP.text = `${cp.richNums}`;
    }

    /**
     * @method updateSound
     * @description 更新声音设置显示状态
     */
    updateSound(): void {
        // 获取背景音乐和音效的开关状态
        const bOpenMusic = SoundManager.instance.getSoundMusicOpen();
        const bOpenEffect = SoundManager.instance.getSoundEffectOpen();
        // 更新界面显示
        this.updateBgSound(bOpenMusic);
        this.updateEffectSound(bOpenEffect);
    }

    /**
     * @method updateBgSound
     * @description 更新背景音乐按钮的显示状态
     * @param {number} open - 背景音乐开关状态（0-关闭，1-开启）
     */
    updateBgSound(open: number): void {
        this.UI_BTN_BGMUSIC.ctrl_status.selectedIndex = open;
    }

    /**
     * @method updateEffectSound
     * @description 更新音效按钮的显示状态
     * @param {number} open - 音效开关状态（0-关闭，1-开启）
     */
    updateEffectSound(open: number): void {
        this.UI_BTN_EFFECT.ctrl_status.selectedIndex = open;
    }

    /**
     * @method updateUserInfo
     * @description 更新用户信息显示
     */
    updateUserInfo(): void {
        // 显示用户昵称和ID
        this.UI_TXT_NICKNAME.text = TruncateString(DataCenter.instance.userData?.nickname ?? "", 8);
        this.UI_TXT_USERID.text = `${DataCenter.instance.userid ?? 0}`;
        // 显示用户头像
        (this.UI_COMP_HEAD as FGUICompHead).UI_COMP_HEAD_MASK.icon = DataCenter.instance.headurl;
        // 显示战力值
        const cp = DataCenter.instance.getRichByType(RICH_TYPE.COMBAT_POWER) ?? { richType: RICH_TYPE.COMBAT_POWER, richNums: 0 };
        this.UI_TXT_CP.text = `${cp.richNums}`;
    }

    /**
     * @method onBtnClose
     * @description 关闭按钮点击事件处理
     */
    onBtnClose(): void {
        UserCenterView.hideView();
    }

    /**
     * @method createUserInfoBtn
     * @description 创建微信用户信息按钮，用于获取用户头像和昵称
     */
    createUserInfoBtn() {
        // 获取屏幕尺寸信息
        const screenWidth = MiniGameUtils.instance.getSystemInfoSync().screenWidth;
        const screenHeight = MiniGameUtils.instance.getSystemInfoSync().screenHeight;
        // 获取按钮在FGUI中的位置和尺寸
        const x = this.UI_BTN_WECHAT.x;
        const y = this.UI_BTN_WECHAT.y;
        const width = this.UI_BTN_WECHAT.width;
        const height = this.UI_BTN_WECHAT.height;
        // 计算按钮在实际屏幕中的位置和尺寸
        const left = (x / fgui.GRoot.inst.width) * screenWidth;
        const top = (y / fgui.GRoot.inst.height) * screenHeight;
        const width2 = (width / fgui.GRoot.inst.width) * screenWidth;
        const height2 = (height / fgui.GRoot.inst.height) * screenHeight;
        // 创建微信用户信息按钮
        MiniGameUtils.instance.createUserInfoButton({
            left: left,
            top: top,
            width: width2,
            height: height2,
            callBack: (userInfo: any) => {
                if (userInfo) {
                    // 用户授权成功，更新用户信息
                    TipsView.showView({ content: "已更新" });
                    if (DataCenter.instance.userData) {
                        // 构造头像URL并添加随机参数防止缓存
                        const rou = `?type=${DataCenter.instance.userid}.jpg`;
                        const headUrl = userInfo.avatarUrl + rou;
                        // 更新数据中心中的用户信息
                        DataCenter.instance.userData.nickname = userInfo.nickName;
                        DataCenter.instance.headurl = headUrl;
                        // 更新界面显示
                        this.updateUserInfo();
                        // 向服务器更新用户信息（失败只告警，本地显示已先行更新）
                        UserData.instance
                            .updateUserNameAndHeadurl(userInfo.nickName, headUrl)
                            .catch((err) => Logger.warn("更新用户昵称头像失败:", err));
                        // 派发用户数据更新事件
                        DispatchEvent(EVENT_NAMES.USER_DATA, DataCenter.instance.userData);
                    }
                } else {
                    // 用户拒绝授权或获取失败
                    TipsView.showView({ content: "用户信息获取失败" });
                    Logger.log("用户信息获取失败/拒绝授权");
                }
            },
        });
    }

    /**
     * @method onBtnWechat
     * @description 微信按钮点击事件处理（暂未实现功能）
     */
    onBtnWechat(): void {}

    /**
     * @method onBtnDelAcc
     * @description 注销账号按钮点击事件处理
     */
    onBtnDelAcc(): void {
        // 确认注销操作的回调函数
        const func2 = () => {
            void this.reqRevokeAccount();
        };
        // 显示确认注销的弹窗
        PopMessageView.showView({
            title: "温馨提示",
            content: "注销账号将会清除所有游戏数据，且有15天冷静期，15天后点击此按钮可立马注销，确实注销账号？",
            type: ENUM_POP_MESSAGE_TYPE.NUM2,
            sureBack: func2,
        });
    }

    /**
     * @method reqRevokeAccount
     * @description 申请注销账号并按服务端返回码分支处理
     * @private
     */
    private async reqRevokeAccount(): Promise<void> {
        try {
            const data = await RevokeAccount.instance.reqRevokeAccount();
            if (data.code === 1) {
                // 注销申请成功
                TipsView.showView({ content: "申请注销成功" });
            } else if (data.code === 2) {
                // 已在注销流程中，询问是否取消
                PopMessageView.showView({
                    title: "温馨提示",
                    content: "已经在注销流程中，是否申请取消",
                    type: ENUM_POP_MESSAGE_TYPE.NUM2,
                    sureBack: () => {
                        void this.reqCancelRevokeAccount();
                    },
                });
            } else if (data.code === 3) {
                // 注销成功，提示重新打开游戏
                TipsView.showView({ content: "注销成功, 请重新打开" });
                LobbySocketManager.instance.close();
            } else {
                // 注销申请失败
                TipsView.showView({ content: "申请注销失败" });
            }
        } catch (err) {
            Logger.warn("申请注销失败:", err);
            TipsView.showView({ content: "申请注销失败" });
        }
    }

    /**
     * @method reqCancelRevokeAccount
     * @description 申请取消账号注销
     * @private
     */
    private async reqCancelRevokeAccount(): Promise<void> {
        try {
            const data = await RevokeAccount.instance.reqCancelRevokeAccount();
            TipsView.showView({ content: data.code === 1 ? "申请取消成功" : "申请取消失败" });
        } catch (err) {
            Logger.warn("取消注销失败:", err);
            TipsView.showView({ content: "申请取消失败" });
        }
    }

    /**
     * @method onBtnBgmusic
     * @description 背景音乐开关按钮点击事件处理
     */
    onBtnBgmusic(): void {
        // 切换背景音乐开关状态
        const bOpen = SoundManager.instance.changeSoundMusic();
        // 更新界面显示
        this.updateBgSound(bOpen);
    }

    /**
     * @method onBtnEffect
     * @description 音效开关按钮点击事件处理
     */
    onBtnEffect(): void {
        // 切换音效开关状态
        const bOpen = SoundManager.instance.changeSoundEffect();
        // 更新界面显示
        this.updateEffectSound(bOpen);
    }

    /**
     * @method onDestroy
     * @description 组件销毁时的清理操作
     * @protected
     */
    protected onDestroy(): void {
        super.onDestroy();
        // 销毁微信用户信息按钮
        MiniGameUtils.instance.destroyUserInfoButton();
        RemoveEventListener(EVENT_NAMES.USER_RICHES, this.onUserRiches);
    }
}
fgui.UIObjectFactory.setExtension(CompUserCenterMain.URL, CompUserCenterMain);
