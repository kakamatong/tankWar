/**
 * @file CompWxInvite.ts
 * @description 好友房等待页微信好友邀请面板：右侧滑入外壳、开放域画布挂载与释放、定向分享参数设置
 * @category 游戏 20001 / 等待界面
 */

import * as fgui from "fairygui-cc";
import FGUICompWxInvite from "@fgui/game20001/FGUICompWxInvite";
import FGUICompWxInvitePanel from "@fgui/game20001/FGUICompWxInvitePanel";
import { ViewClass } from "@frameworks/Framework";
import { MiniGameUtils } from "@frameworks/utils/sdk/MiniGameUtils";
import { OpenDataView } from "@frameworks/utils/sdk/OpenDataView";
import { Logger } from "@frameworks/utils/Utils";
import { LOBBY_SHARE_PIC_URL } from "@datacenter/InterfaceConfig";

/** 定向分享场景号（0~50）：主域 setMessageToFriendQuery 与接收方 shareMessageToFriendScene 需一致 */
export const WX_INVITE_SHARE_SCENE = 1;
/** 面板滑入/滑出动画时长（秒） */
const SLIDE_DURATION = 0.25;
/** 遮罩淡入到完全不透明时的对象透明度（遮罩图形自身已带 55% 黑：#8c000000） */
const MASK_ALPHA = 1;

/**
 * @class CompWxInvite
 * @description 微信好友邀请面板外壳业务：打开时右侧滑入并挂载开放数据域好友列表，关闭时释放画布
 * @category 游戏 20001 / 等待界面
 */
@ViewClass()
export class CompWxInvite extends FGUICompWxInvite {
    /** 右侧抽屉面板（开放域画布的容器） */
    private _panel: FGUICompWxInvitePanel | null = null;
    /** 当前是否处于打开状态 */
    private _opened = false;
    /** 当前房间号（6 位短房间号，用作分享 query 与标题） */
    private _roomId = "";
    /** 分享卡片标题（含房间号） */
    private _shareTitle = "";
    /** 分享卡片图片（本地路径，空字符串表示由微信使用游戏截图） */
    private _shareImage = "";
    /** 分享图是否正在下载 */
    private _imageLoading = false;
    /** 开放数据域画布视图 */
    private _openDataView: OpenDataView | null = null;
    /** 会话号：每次打开/关闭自增，用于丢弃过期的异步授权/挂载结果 */
    private _session = 0;
    /** 面板滑入/滑出补间 */
    private _panelTween: fgui.GTweener | null = null;
    /** 遮罩淡入淡出补间 */
    private _maskTween: fgui.GTweener | null = null;
    /** 好友信息授权已失败：再次打开时直接显示授权按钮，避免重复弹窗 */
    private _authBlocked = false;

    /**
     * @method onConstruct
     * @description 绑定遮罩、关闭按钮、授权按钮的点击事件，初始隐藏面板
     * @protected
     */
    protected onConstruct(): void {
        super.onConstruct();
        this._panel = this.UI_COMP_PANEL || null;
        this.UI_MASK.onClick(this.onMaskClick, this);
        if (this._panel) {
            /* 面板本身也作为命中区：点击面板空白处由面板吞掉，避免透传到下层等待页按钮 */
            this._panel.opaque = true;
            this._panel.UI_BTN_CLOSE.onClick(this.onBtnPanelClose, this);
            this._panel.UI_BTN_AUTH.onClick(this.onBtnAuth, this);
        }
        this.UI_MASK.alpha = 0;
        this.visible = false;
    }

    /**
     * @method onDestroy
     * @description 销毁时停止补间并释放共享画布
     * @protected
     */
    protected onDestroy(): void {
        this._session++;
        this.killTweens();
        this.disposeOpenDataView();
        super.onDestroy();
    }

    /** 当前面板是否打开 */
    public get opened(): boolean {
        return this._opened;
    }

    /**
     * @method open
     * @description 打开邀请面板（右侧滑入），设置定向分享 query 并按需挂载开放域好友列表
     * @param {string} roomId - 6 位短房间号
     */
    public open(roomId: string): void {
        const panel = this._panel;
        if (!panel || !roomId) {
            return;
        }
        const roomChanged = this._roomId !== roomId;
        this._roomId = roomId;
        panel.UI_TXT_ROOM.text = `房间号：${roomId}`;
        this.applyShareQuery();
        if (this._opened) {
            if (roomChanged) {
                this.refreshShareTitle();
                this.postShareInfo();
                this._openDataView && this._openDataView.refresh();
            }
            return;
        }
        this._opened = true;
        this._session++;
        this.visible = true;
        this.refreshShareTitle();
        this.playSlideIn();
        void this.prepareAndMount(this._session);
    }

    /**
     * @method close
     * @description 关闭面板：右侧滑出，动画结束后释放开放域画布
     */
    public close(): void {
        if (!this._opened) {
            return;
        }
        this._opened = false;
        this._session++;
        const panel = this._panel;
        if (!panel) {
            this.finishClose();
            return;
        }
        this.killTweens();
        const session = this._session;
        const closeX = this.width;
        this._panelTween = fgui.GTween.to(panel.x, closeX, SLIDE_DURATION)
            .setTarget(panel)
            .setEase(fgui.EaseType.CubicIn)
            .onUpdate((tween: fgui.GTweener) => {
                panel.x = Math.round(tween.value.x);
            })
            .onComplete(() => {
                this._panelTween = null;
                if (session === this._session && !this._opened) {
                    this.finishClose();
                }
            });
        this._maskTween = fgui.GTween.to(this.UI_MASK.alpha, 0, SLIDE_DURATION)
            .setTarget(this.UI_MASK)
            .onUpdate((tween: fgui.GTweener) => {
                this.UI_MASK.alpha = tween.value.x;
            })
            .onComplete(() => {
                this._maskTween = null;
            });
    }

    /**
     * @method forceClose
     * @description 立即关闭并释放（开局、离开房间、界面销毁时调用，不播放动画）
     */
    public forceClose(): void {
        this._opened = false;
        this._session++;
        this.finishClose();
    }

    /**
     * @method finishClose
     * @description 结束关闭：复位抽屉位置与遮罩，释放开放域画布
     * @private
     */
    private finishClose(): void {
        this.killTweens();
        const panel = this._panel;
        if (panel) {
            panel.x = this.width - panel.width;
        }
        this.UI_MASK.alpha = 0;
        this.visible = false;
        this.disposeOpenDataView();
        if (panel) {
            panel.UI_BTN_AUTH.visible = false;
            panel.UI_TXT_PLACEHOLDER.visible = true;
        }
    }

    /**
     * @method playSlideIn
     * @description 从屏幕右侧滑入抽屉，同时淡入遮罩
     * @private
     */
    private playSlideIn(): void {
        const panel = this._panel;
        if (!panel) {
            return;
        }
        this.killTweens();
        const openX = this.width - panel.width;
        const closeX = this.width;
        panel.x = closeX;
        this.UI_MASK.alpha = 0;
        this._panelTween = fgui.GTween.to(closeX, openX, SLIDE_DURATION)
            .setTarget(panel)
            .setEase(fgui.EaseType.CubicOut)
            .onUpdate((tween: fgui.GTweener) => {
                panel.x = Math.round(tween.value.x);
            })
            .onComplete(() => {
                panel.x = openX;
                this._panelTween = null;
            });
        this._maskTween = fgui.GTween.to(0, MASK_ALPHA, SLIDE_DURATION)
            .setTarget(this.UI_MASK)
            .onUpdate((tween: fgui.GTweener) => {
                this.UI_MASK.alpha = tween.value.x;
            })
            .onComplete(() => {
                this._maskTween = null;
            });
    }

    /**
     * @method killTweens
     * @description 停止进行中的滑入/滑出与遮罩补间
     * @private
     */
    private killTweens(): void {
        if (this._panelTween) {
            this._panelTween.kill();
            this._panelTween = null;
        }
        if (this._maskTween) {
            this._maskTween.kill();
            this._maskTween = null;
        }
    }

    /** 点击遮罩空白区域：关闭面板 */
    private onMaskClick(): void {
        this.close();
    }

    /** 点击面板右上角关闭按钮：关闭面板 */
    private onBtnPanelClose(): void {
        this.close();
    }

    /** 点击「授权查看」按钮：在用户点击手势中重新申请好友信息授权 */
    private onBtnAuth(): void {
        void this.retryAuth();
    }

    /**
     * @method retryAuth
     * @description 用户点击授权按钮后重新申请「微信朋友信息」授权，成功后挂载好友列表
     * @private
     */
    private async retryAuth(): Promise<void> {
        if (!this._opened) {
            return;
        }
        const session = this._session;
        this.showPlaceholder("正在请求授权…");
        const authorized = await MiniGameUtils.instance.ensureFriendAuth();
        if (!this.isSessionValid(session)) {
            return;
        }
        if (!authorized) {
            this._authBlocked = true;
            this.showAuthButton("未获得「微信朋友信息」授权，无法查看好友列表");
            return;
        }
        this._authBlocked = false;
        await this.prepareAndMount(session);
    }

    /**
     * @method isSessionValid
     * @description 判断异步回调是否仍属于当前打开会话
     * @param {number} session - 会话号
     * @returns {boolean} 会话是否有效
     * @private
     */
    private isSessionValid(session: number): boolean {
        return this._opened && session === this._session;
    }

    /**
     * @method prepareAndMount
     * @description 隐私授权 → 好友信息授权检查 → 挂载开放域画布；未授权时显示「授权查看」按钮
     * @param {number} session - 会话号
     * @private
     */
    private async prepareAndMount(session: number): Promise<void> {
        if (!this.isSessionValid(session)) {
            return;
        }
        this.showPlaceholder("好友列表加载中…");
        if (!MiniGameUtils.instance.isOpenDataSupported()) {
            this.showPlaceholder("请在微信小游戏中邀请微信好友");
            return;
        }
        const privacyAllowed = await MiniGameUtils.instance.ensurePrivacyAuthorize();
        if (!this.isSessionValid(session)) {
            return;
        }
        if (!privacyAllowed) {
            this.showPlaceholder("需要先同意《用户隐私保护指引》才能邀请好友");
            return;
        }
        if (this._authBlocked) {
            this.showAuthButton("点击下方按钮开启「微信朋友信息」授权后查看好友列表");
            return;
        }
        const authSetting = await MiniGameUtils.instance.getAuthSetting();
        if (!this.isSessionValid(session)) {
            return;
        }
        const state = authSetting[MiniGameUtils.SCOPE_FRIEND_INTERACTION];
        if (state === true) {
            this.mountCanvas(session);
            return;
        }
        if (state === false) {
            this._authBlocked = true;
            this.showAuthButton("需要开启「微信朋友信息」授权才能查看好友列表");
            return;
        }
        const authorized = await MiniGameUtils.instance.ensureFriendAuth();
        if (!this.isSessionValid(session)) {
            return;
        }
        if (authorized) {
            this.mountCanvas(session);
            return;
        }
        this._authBlocked = true;
        this.showAuthButton("需要授权「微信朋友信息」才能查看好友列表");
    }

    /**
     * @method mountCanvas
     * @description 在 UI_LOADER_WX 下创建 OpenDataView 并下发 invite 模式消息
     * @param {number} session - 会话号
     * @private
     */
    private mountCanvas(session: number): void {
        const panel = this._panel;
        if (!panel || !this.isSessionValid(session)) {
            return;
        }
        this._authBlocked = false;
        if (!this._openDataView) {
            const loader = panel.UI_LOADER_WX;
            const loaderNode = loader && (loader as any).node;
            if (!loaderNode) {
                this.showPlaceholder("好友列表区域不存在，无法展示好友");
                return;
            }
            this._openDataView = OpenDataView.create(loaderNode, loader.width || 560, loader.height || 590);
        }
        if (!this._openDataView) {
            this.showPlaceholder("当前环境开放数据域不可用");
            return;
        }
        this.hidePlaceholder();
        this.refreshShareTitle();
        this._openDataView.setMode("invite", { roomId: this._roomId, title: this._shareTitle, imageUrl: this._shareImage });
        void this.prepareShareImage();
    }

    /**
     * @method disposeOpenDataView
     * @description 释放开放域画布视图，停止每帧纹理上传
     * @private
     */
    private disposeOpenDataView(): void {
        if (this._openDataView) {
            this._openDataView.dispose();
            this._openDataView = null;
        }
    }

    /**
     * @method applyShareQuery
     * @description 设置定向分享 query（roomid=6位房间号，整体 encodeURIComponent）：主域必须在子域调用 shareMessageToFriend 之前设置
     * @private
     */
    private applyShareQuery(): void {
        const query = encodeURIComponent(`roomid=${this._roomId}`);
        const ok = MiniGameUtils.instance.setMessageToFriendQuery(WX_INVITE_SHARE_SCENE, query);
        if (!ok) {
            Logger.warn("CompWxInvite: 设置定向分享 query 失败", this._roomId);
        }
    }

    /**
     * @method refreshShareTitle
     * @description 生成带房间号的定向分享标题
     * @private
     */
    private refreshShareTitle(): void {
        this._shareTitle = this._roomId ? `坦克大战好友房，房间号：${this._roomId}，快来一起开黑！` : "坦克大战好友房，快来一起开黑！";
    }

    /**
     * @method postShareInfo
     * @description 把分享标题/图片同步给子域（只更新分享信息，不重新拉取好友列表）
     * @private
     */
    private postShareInfo(): void {
        MiniGameUtils.instance.postMessageToOpenData({ type: "share", title: this._shareTitle, imageUrl: this._shareImage });
    }

    /**
     * @method prepareShareImage
     * @description 准备定向分享图片：复用大厅远程分享图并下载为本地临时路径，失败则留空由微信使用游戏截图
     * @private
     */
    private async prepareShareImage(): Promise<void> {
        if (this._shareImage) {
            this.postShareInfo();
            return;
        }
        if (this._imageLoading || !LOBBY_SHARE_PIC_URL || !/^https?:\/\//i.test(LOBBY_SHARE_PIC_URL) || !MiniGameUtils.instance.isWeChatGame()) {
            return;
        }
        this._imageLoading = true;
        try {
            const localPath = await MiniGameUtils.instance.downloadFile(LOBBY_SHARE_PIC_URL);
            if (localPath) {
                this._shareImage = localPath;
                this.postShareInfo();
            }
        } catch (error) {
            Logger.warn("CompWxInvite: 分享图下载失败，将使用游戏截图", error);
        } finally {
            this._imageLoading = false;
        }
    }

    /**
     * @method showPlaceholder
     * @description 在画布区域显示占位文案并隐藏授权按钮
     * @param {string} text - 占位文案
     * @private
     */
    private showPlaceholder(text: string): void {
        const panel = this._panel;
        if (!panel) {
            return;
        }
        panel.UI_TXT_PLACEHOLDER.text = text;
        panel.UI_TXT_PLACEHOLDER.visible = true;
        panel.UI_BTN_AUTH.visible = false;
    }

    /**
     * @method showAuthButton
     * @description 显示占位文案与「授权查看」按钮（此时无画布，按钮位于最上层可点击）
     * @param {string} text - 占位文案
     * @private
     */
    private showAuthButton(text: string): void {
        const panel = this._panel;
        if (!panel) {
            return;
        }
        this.disposeOpenDataView();
        panel.UI_TXT_PLACEHOLDER.text = text;
        panel.UI_TXT_PLACEHOLDER.visible = true;
        panel.UI_BTN_AUTH.visible = true;
    }

    /**
     * @method hidePlaceholder
     * @description 隐藏占位文案与授权按钮（画布已挂载）
     * @private
     */
    private hidePlaceholder(): void {
        const panel = this._panel;
        if (!panel) {
            return;
        }
        panel.UI_TXT_PLACEHOLDER.visible = false;
        panel.UI_BTN_AUTH.visible = false;
    }
}
fgui.UIObjectFactory.setExtension(CompWxInvite.URL, CompWxInvite);
