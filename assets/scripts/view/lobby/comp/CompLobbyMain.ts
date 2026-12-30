/**
 * @file CompLobbyMain.ts
 * @description 大厅主界面组件：负责登录、用户数据、匹配/私人房、邮件、分享等
 * @category 大厅组件
 */

import FGUICompLobbyMain from "@fgui/lobby/FGUICompLobbyMain";
import { ViewClass, AddEventListener, ChangeScene, LogColors, RemoveEventListener } from "@frameworks/Framework";
import * as fgui from "fairygui-cc";
import { DataCenter } from "@datacenter/Datacenter";
import { ConnectSvr } from "@modules/ConnectSvr";
import { PopMessageView } from "../../common/PopMessageView";
import { ENUM_POP_MESSAGE_TYPE, ENUM_USER_STATUS, LOBBY_SHARE_PIC_URL } from "@datacenter/InterfaceConfig";
import { EVENT_NAMES } from "@datacenter/CommonConfig";
import { FW_EVENT_NAMES } from "@frameworks/config/Config";
import { TipsView } from "../../common/TipsView";
import { LobbySocketManager } from "@frameworks/LobbySocketManager";
import { LoadingView } from "../../common/LoadingView";
import { Match } from "@modules/Match";
import { MatchView } from "../../match/MatchView";
import { MailView } from "../../mail/MailView";
import { Mail } from "@modules/Mail";
import { PrivateRoomView } from "../../privateRoom/PrivateRoomView";
import { MiniGameUtils } from "@frameworks/utils/sdk/MiniGameUtils";
import { ConnectGameSvr } from "@modules/ConnectGameSvr";
import { SprotoGameRoomReady } from "../../../../types/protocol/lobby/s2c";
import { AdReward } from "@modules/AdReward";
import { Logger } from "@frameworks/utils/Utils";
import { CompLobbyLeft } from "@view/lobby/comp/CompLobbyLeft";

/**
 * 大厅主界面组件
 * 负责大厅界面的初始化、用户登录管理、功能入口处理等
 * 左侧 UI_COMP_LOBBY_LEFT 由 CompLobbyLeft 单独处理；
 * 右侧 UI_COMP_LOBBY_RIGHT（匹配/私人房）与底部 UI_COMP_LOBBY_BOTTOM（邮件/分享）入口在组件内监听
 */
@ViewClass({ curveScreenAdapt: true })
export class CompLobbyMain extends FGUICompLobbyMain {
    onConstruct() {
        super.onConstruct();
        this.initListeners();
        this.initUI();
    }

    /**
     * 组件启用时触发，开始登录流程
     */
    onEnable() {
        this.startLogin();
    }

    /**
     * 初始化监听
     */
    initListeners() {
        AddEventListener(EVENT_NAMES.USER_STATUS, this.onUserStatus, this);
        AddEventListener(EVENT_NAMES.USER_RICHES, this.onUserRiches, this);
        AddEventListener(FW_EVENT_NAMES.SOCKET_DISCONNECT, this.onSocketDisconnect, this);
        AddEventListener(FW_EVENT_NAMES.ON_SHOW, this.onAppShow, this);
        LobbySocketManager.instance.addServerListen(SprotoGameRoomReady, this.onSvrGameRoomReady.bind(this));
        // 右侧：大厅游戏按钮
        this.UI_COMP_LOBBY_RIGHT.UI_BTN_MATCH_ROOM.onClick(this.onBtnMatchRoom, this);
        this.UI_COMP_LOBBY_RIGHT.UI_BTN_PRIVATE_ROOM.onClick(this.onBtnPrivateRoom, this);
        // 底部：菜单按钮
        this.UI_COMP_LOBBY_BOTTOM.UI_BTN_MAILS.onClick(this.onBtnMails, this);
        this.UI_COMP_LOBBY_BOTTOM.UI_BTN_SHARE.onClick(this.onBtnShare, this);
    }

    /**
     * 销毁
     */
    onDestroy() {
        super.onDestroy();
        RemoveEventListener(EVENT_NAMES.USER_STATUS, this.onUserStatus);
        RemoveEventListener(EVENT_NAMES.USER_RICHES, this.onUserRiches);
        RemoveEventListener(FW_EVENT_NAMES.SOCKET_DISCONNECT, this.onSocketDisconnect);
        RemoveEventListener(FW_EVENT_NAMES.ON_SHOW, this.onAppShow);
        LobbySocketManager.instance.removeServerListen(SprotoGameRoomReady);
    }

    /**
     * app事件，应用显示
     * @param res 热启动数据
     */
    onAppShow(res: any) {
        void this.checkPrivateRoomid(res);
    }

    /**
     * 初始化UI
     */
    initUI() {
        if (DataCenter.instance.isEnvDev()) {
            this.UI_TXT_ENV.visible = true;
        }
    }

    /**
     * 初始化财富
     */
    initRichs(): void {
        // 财富展示待左侧 CompLobbyLeft 逻辑实现后接入
    }

    /**
     * 事件: socket断开
     */
    onSocketDisconnect() {
        const func = () => {
            this.startLogin();
        };

        this.scheduleOnce(func, 0.2);
    }

    /**
     * 已经登入
     */
    allreadyLogin(): void {
        this.initRichs();
        this.refreshRank();
    }

    /**
     * 开始登入
     */
    startLogin() {
        if (LobbySocketManager.instance.isOpen()) {
            this.allreadyLogin();
            return;
        }
        LoadingView.showView({ content: "登入中...", time: 12 });
        const func = (b: boolean) => {
            LoadingView.hideView();
            if (!b) {
                const func1 = () => {
                    this.startLogin();
                };
                PopMessageView.showView({
                    title: "温馨提示",
                    content: "登入失败,是否重新登入？",
                    type: ENUM_POP_MESSAGE_TYPE.NUM1SURE,
                    sureBack: func1,
                });
            } else {
                this.onLoginSuccess();
            }
        };
        ConnectSvr.instance.checkAutoLogin(func);
    }

    /**
     * 登入成功回调
     */
    onLoginSuccess() {
        Logger.log("onLoginSuccess");
        const options = MiniGameUtils.instance.getEnterOptionsSync();
        void this.checkPrivateRoomid(options);
        void this.reqAdInfo();
        this.refreshRank();
    }

    /**
     * @method refreshRank
     * @description 登录成功后刷新大厅左侧周排行榜
     */
    private refreshRank(): void {
        const left = this.UI_COMP_LOBBY_LEFT as unknown as CompLobbyLeft;
        left?.refreshRank();
    }

    /**
     * @method reqAdInfo
     * @description 请求广告奖励信息（失败只记日志，不阻断大厅流程）
     */
    async reqAdInfo(): Promise<void> {
        try {
            const res = await AdReward.instance.reqGetAdInfo();
            if (!res) {
                Logger.log(LogColors.red("获取广告奖励信息失败"));
            }
        } catch (err) {
            Logger.warn(LogColors.red("获取广告奖励信息失败"), err);
        }
    }

    /**
     * @method checkPrivateRoomid
     * @description 检查私人房间，是否可以自动进入（冷/热启动参数带 roomid，或定向分享卡片携带的 query.query）
     * @param {any} options - 启动/热启动参数
     */
    async checkPrivateRoomid(options: any): Promise<void> {
        const roomid = this.parseLaunchRoomId(options);
        if (roomid <= 0) {
            return;
        }
        if (DataCenter.instance.launchRoomid != roomid) {
            DataCenter.instance.launchRoomid = roomid;
            try {
                const { success } = await ConnectGameSvr.instance.joinPrivateRoom(roomid);
                success && this.changeToGameScene();
            } catch (err) {
                Logger.warn("加入私人房间失败:", err);
            }
        }
    }

    /**
     * @method parseLaunchRoomId
     * @description 解析启动参数中的房间号：兼容普通分享的 options.query.roomid 与定向分享
     *              （主域 wx.setMessageToFriendQuery 设置）的 options.query.query，后者需 decodeURIComponent 后读取 roomid
     * @param {any} options - 启动/热启动参数
     * @returns {number} 短房间号；未携带返回 0
     * @private
     */
    private parseLaunchRoomId(options: any): number {
        const query = options && options.query;
        if (!query) {
            return 0;
        }
        const direct = Number(query.roomid);
        if (Number.isFinite(direct) && direct > 0) {
            return direct;
        }
        const raw = typeof query.query === "string" ? query.query : "";
        if (!raw) {
            return 0;
        }
        let decoded = raw;
        try {
            decoded = decodeURIComponent(raw);
        } catch (error) {
            decoded = raw;
        }
        for (const pair of decoded.split("&")) {
            const [key, value] = pair.split("=");
            if (key !== "roomid") {
                continue;
            }
            const parsed = Number(value);
            if (Number.isFinite(parsed) && parsed > 0) {
                return parsed;
            }
        }
        return 0;
    }

    /**
     * 事件: 用户状态
     * @param data
     */
    onUserStatus(data: any): void {
        Logger.log("userStatus", data);
        if (data.status == ENUM_USER_STATUS.GAMEING) {
            const func2 = () => {
                Logger.log(LogColors.green("返回房间"));
                ConnectGameSvr.instance.connectGame(data, (b: boolean) => {
                    b && this.changeToGameScene();
                });
            };
            PopMessageView.showView({
                title: "温馨提示",
                content: "您已经在房间中，是否返回？",
                type: ENUM_POP_MESSAGE_TYPE.NUM2,
                sureBack: func2,
            });
        }
    }

    /**
     * 更新用户财富
     */
    onUserRiches(data: any): void {
        Logger.log("userRiches", data);
        this.initRichs();
    }

    /**
     * @method onBtnMatchRoom
     * @description 点击匹配房间
     */
    onBtnMatchRoom(): void {
        void this.reqMatch();
    }

    /**
     * @method reqMatch
     * @description 请求匹配：成功进入匹配界面；返回房间数据时提示是否返回已有房间
     * @private
     */
    private async reqMatch(): Promise<void> {
        try {
            const result = await Match.instance.req(0);
            if (!result) {
                return;
            }
            if (result.code == 1) {
                // 匹配成功，显示匹配view
                MatchView.showView();
                return;
            }
            if (result.gameid && result.roomid) {
                PopMessageView.showView({
                    title: "温馨提示",
                    content: "您已经在房间中，是否返回？",
                    type: ENUM_POP_MESSAGE_TYPE.NUM2,
                    sureBack: () => {
                        // 返回房间
                        Logger.log(LogColors.green("返回房间"));
                        ConnectGameSvr.instance.connectGame(result, (b: boolean) => {
                            b && this.changeToGameScene();
                        });
                    },
                });
            }
        } catch (err) {
            Logger.warn("匹配请求失败:", err);
        }
    }

    /**
     * 点击私人房间
     */
    onBtnPrivateRoom(): void {
        PrivateRoomView.showView({ changeToGameScene: this.changeToGameScene.bind(this) });
    }

    /**
     * 点击邮件
     */
    onBtnMails(): void {
        Mail.instance.list((success: boolean, data?: any) => {
            LoadingView.hideView();
            if (success) {
                Logger.log(LogColors.green(data));
                MailView.showView(data);
            } else {
                TipsView.showView({ content: `拉取邮件数据失败` });
            }
        });
        LoadingView.showView({ content: "拉取数据中...", time: 12 });
    }

    /**
     * 切换到游戏场景
     */
    changeToGameScene(): void {
        ChangeScene("GameScene");
    }

    /**
     * 游戏服务器准备就绪
     */
    onSvrGameRoomReady(data: SprotoGameRoomReady.Request): void {
        Logger.log("gameRoomReady", data);
        ConnectGameSvr.instance.connectGame(data, (success: boolean, data?: any) => {
            if (success) {
                this.changeToGameScene();
            } else {
                TipsView.showView({ content: `游戏服务器连接失败` });
            }
        });
    }

    /**
     * 点击分享
     */
    onBtnShare(): void {
        MiniGameUtils.instance.shareAppMessage({ title: "约上好友来一局坦克大战吧", imageUrl: LOBBY_SHARE_PIC_URL, query: "" });
    }
}

fgui.UIObjectFactory.setExtension(CompLobbyMain.URL, CompLobbyMain);
