import { sys } from "cc";
import { DispatchEvent } from "../../Framework";
import { REWORD_VIDEOAD_CODE } from "../../config/Config";
import { FW_EVENT_NAMES } from "../../config/Config";
import { Logger } from "../Utils";

export class MiniGameUtils {
    /**
     * @property {string} SCOPE_FRIEND_INTERACTION
     * @description 关系链（好友数据）授权 scope，开放数据域好友榜/好友列表需要
     * @static
     */
    public static readonly SCOPE_FRIEND_INTERACTION = "scope.WxFriendInteraction";

    private _userInfoBtn: any | null = null;

    private _canvas: HTMLCanvasElement | null = null;

    /**
     * 视频广告list
     */
    private _rewardedVideoAdList: Record<string, any> = {};

    /**
     * 插屏广告list
     */
    private _interstitialAdList: Record<string, any> = {};

    /**
     * 浏览器预览用的虚拟文件系统（localStorage 模拟），避免测试时走平台分支
     */
    private _browserFileSystem: any | null = null;

    /**
     * 视频广告回调函数
     */
    private _rewardedVideoAdCallBack: ((code: number) => void) | null = null;

    /**
     * @property {HTMLCanvasElement} _canvas - 画布
     * @private
     */
    private _canvasContext: CanvasRenderingContext2D | null = null;

    /**
     * @property {Function | null} _privacyHandler - 隐私授权弹窗处理器（视图侧注册）：收到平台隐私授权事件时弹出自定义弹窗
     * @private
     */
    private _privacyHandler: ((resolve: Function) => void) | null = null;

    /**
     * @property {boolean} _privacyListenerRegistered - 是否已注册全局隐私授权监听；微信为覆盖式注册，整个启动周期只注册一次
     * @private
     */
    private _privacyListenerRegistered: boolean = false;
    /**
     * @property {MiniGameUtils} _instance - 单例实例
     * @private
     * @static
     */
    private static _instance: MiniGameUtils;

    /**
     * @method instance
     * @description 获取MiniGameUtils的单例实例
     * @static
     * @returns {MiniGameUtils} MiniGameUtils单例实例
     */
    public static get instance(): MiniGameUtils {
        if (!this._instance) {
            this._instance = new MiniGameUtils();
        }
        return this._instance;
    }

    constructor() {
        this.init();
    }

    init() {
        if (this.isWeChatGame()) {
            wx &&
                wx.onShow((res: any) => {
                    Logger.log("App Show", res);
                    DispatchEvent(FW_EVENT_NAMES.ON_SHOW, res);
                });

            const key = "adunit-51ac86a12a85009b";
            this.createRewardedVideoAd(key);

            const key2 = "adunit-cfaba8598989ee54";
            this.createRewardedVideoAd(key2);
        }
    }

    isThirdPlatform(): boolean {
        return this.isWeChatGame();
    }

    isWeChatGame(): boolean {
        return sys.platform === sys.Platform.WECHAT_GAME;
    }

    /**
     * @method isUDPSupported
     * @description 当前平台是否支持 UDP（目前仅微信小游戏）
     * @returns {boolean} 是否支持
     */
    isUDPSupported(): boolean {
        return this.isWeChatGame() && typeof wx !== "undefined" && typeof wx.createUDPSocket === "function";
    }

    /**
     * @method createUDPSocket
     * @description 创建微信 UDP Socket；非微信环境返回 null
     * @returns {any | null} UDPSocket 实例
     */
    createUDPSocket(): any | null {
        if (!this.isUDPSupported()) {
            return null;
        }
        return wx.createUDPSocket();
    }

    /**
     * @method udpBind
     * @description 绑定 UDP 端口
     * @param {any} socket UDPSocket 实例
     */
    udpBind(socket: any): void {
        socket && socket.bind();
    }

    /**
     * @method udpOnMessage
     * @description 监听 UDP 消息
     * @param {any} socket UDPSocket 实例
     * @param {Function} callBack 消息回调
     */
    udpOnMessage(socket: any, callBack: (res: any) => void): void {
        socket && socket.onMessage(callBack);
    }

    /**
     * @method udpOnError
     * @description 监听 UDP 错误
     * @param {any} socket UDPSocket 实例
     * @param {Function} callBack 错误回调
     */
    udpOnError(socket: any, callBack: (err: any) => void): void {
        if (socket && typeof socket.onError === "function") {
            socket.onError(callBack);
        }
    }

    /**
     * @method udpOnClose
     * @description 监听 UDP 关闭
     * @param {any} socket UDPSocket 实例
     * @param {Function} callBack 关闭回调
     */
    udpOnClose(socket: any, callBack: () => void): void {
        if (socket && typeof socket.onClose === "function") {
            socket.onClose(callBack);
        }
    }

    /**
     * @method udpSend
     * @description 发送 UDP 数据
     * @param {any} socket UDPSocket 实例
     * @param {string} host 目标地址
     * @param {number} port 目标端口
     * @param {ArrayBuffer} data 二进制数据
     */
    udpSend(socket: any, host: string, port: number, data: ArrayBuffer): void {
        if (!socket) {
            return;
        }
        socket.send({
            address: host,
            port: port,
            message: data,
        });
    }

    /**
     * @method udpClose
     * @description 关闭 UDP Socket
     * @param {any} socket UDPSocket 实例
     */
    udpClose(socket: any): void {
        socket && socket.close();
    }

    request(url: string, method: string, headers: any, body: any): Promise<any> {
        if (this.isWeChatGame()) {
            return new Promise((resolve, reject) => {
                wx &&
                    wx.request({
                        url: url,
                        method: method,
                        header: headers,
                        data: body != null ? JSON.stringify(body) : undefined,
                        success: (res: any) => {
                            resolve(res.data);
                        },
                        fail: (res: any) => {
                            reject(res);
                        },
                    });
            });
        }

        return new Promise((resolve, reject) => {
            fetch(url, {
                method: method,
                headers: headers,
                body: body != null ? JSON.stringify(body) : undefined,
            })
                .then((response) => {
                    if (!response.ok) {
                        throw new Error(`HTTP error! status: ${response.status}`);
                    }
                    return response.json();
                })
                .then((data) => {
                    resolve(data);
                })
                .catch((error) => {
                    reject(error);
                });
        });
    }

    login(data?: any, callBack?: (success: boolean, data?: any) => void) {
        if (this.isWeChatGame()) {
            wx &&
                wx.login({
                    timeout: 5000,
                    success: (data: any) => {
                        callBack && callBack(true, data.code);
                    },

                    fail: (errMsg: string, errno: number) => {
                        callBack && callBack(false, { errMsg: errMsg, errno: errno });
                    },
                });
        }
    }

    /**
     * @method setPrivacyHandler
     * @description 注册隐私授权弹窗处理器（**全局常驻**：应用启动时注册一次，勿绑页面生命周期）。
     *              微信注册 wx.onNeedPrivacyAuthorization 后会切换为自定义隐私弹窗模式，
     *              处理器必须弹出自定义弹窗，并在用户同意/拒绝后调用 resolve，否则触发该事件的隐私接口会一直 pending。
     * @param {(resolve: Function) => void} handler 弹窗处理器：收到 resolve 后弹出自定义隐私弹窗
     */
    setPrivacyHandler(handler: (resolve: Function) => void): void {
        this._privacyHandler = handler;
        this.registerPrivacyListener();
    }

    /**
     * @method registerPrivacyListener
     * @description 注册全局隐私授权监听 wx.onNeedPrivacyAuthorization（覆盖式注册，整个启动周期只注册一次；无处理器不注册）
     */
    registerPrivacyListener(): void {
        if (!this.isWeChatGame() || this._privacyListenerRegistered || !this._privacyHandler || !wx.onNeedPrivacyAuthorization) {
            return;
        }

        this._privacyListenerRegistered = true;
        wx.onNeedPrivacyAuthorization((resolve: any, eventInfo: any) => {
            Logger.log("触发隐私授权的接口是：" + ((eventInfo && eventInfo.referrer) || ""));
            /* 由处理器弹出自定义隐私弹窗，用户选择后 resolve 原隐私接口才会继续执行 */
            this._privacyHandler && this._privacyHandler(resolve);
        });
    }

    /**
     * @method ensurePrivacyAuthorize
     * @description 调用隐私接口前的隐私协议授权前置：已同意时立即返回 true；
     *              未同意时触发 wx.requirePrivacyAuthorize —— 已注册全局监听则弹自定义隐私弹窗，否则由平台统一弹窗兜底。
     * @returns {Promise<boolean>} 是否已获得隐私协议授权
     */
    ensurePrivacyAuthorize(): Promise<boolean> {
        return new Promise((resolve) => {
            if (!this.isWeChatGame() || !wx.requirePrivacyAuthorize) {
                resolve(true);
                return;
            }

            wx.requirePrivacyAuthorize({
                success: () => {
                    resolve(true);
                },
                fail: (res: any) => {
                    Logger.warn("用户未同意隐私协议", res);
                    resolve(false);
                },
            });
        });
    }

    openPrivacyContract(data?: any) {
        if (this.isWeChatGame()) {
            wx &&
                wx.openPrivacyContract({
                    success: (res: any) => {
                        Logger.log("隐私协议成功打开");
                    },
                    fail: (res: any) => {
                        Logger.log("隐私协议打开失败");
                    },
                });
        }
    }

    getSystemInfoSync() {
        if (this.isWeChatGame()) {
            return wx && wx.getSystemInfoSync();
        } else {
            return { screenWidth: 0, screenHeight: 0 };
        }
    }

    /**
     * 获取窗口信息
     * @returns {any} 窗口信息对象
     */
    getWindowInfo(): any {
        if (this.isWeChatGame()) {
            return wx && wx.getWindowInfo();
        } else {
            // 非微信小游戏环境，返回默认值
            return {
                windowWidth: window.innerWidth || 0,
                windowHeight: window.innerHeight || 0,
                pixelRatio: 1,
                screenWidth: window.screen?.width || 0,
                screenHeight: window.screen?.height || 0,
                statusBarHeight: 0,
                safeArea: {
                    left: 0,
                    right: window.innerWidth || 0,
                    top: 0,
                    bottom: window.innerHeight || 0,
                    width: window.innerWidth || 0,
                    height: window.innerHeight || 0,
                },
            };
        }
    }

    /**
     * 获取顶部安全区域高度（状态栏高度）
     * @returns {number} 顶部安全区域高度，如果没有安全区域则返回0
     */
    getSafeAreaTopHeight(): number {
        const windowInfo = this.getWindowInfo();

        if (windowInfo.safeArea) {
            // 计算顶部安全区域高度 = safeArea.top
            return windowInfo.safeArea.top || 0;
        }

        return 0;
    }

    createUserInfoButton(data: any) {
        if (this.isWeChatGame()) {
            if (!this._userInfoBtn) {
                Logger.log("创建按钮");
                this._userInfoBtn =
                    wx &&
                    wx.createUserInfoButton({
                        type: "image",
                        image: "",
                        style: {
                            left: data.left,
                            top: data.top,
                            width: data.width,
                            height: data.height,
                            backgroundColor: "",
                            color: "",
                            textAlign: "center",
                            fontSize: 16,
                            borderRadius: 4,
                        },
                    });

                this._userInfoBtn.onTap((res: any) => {
                    Logger.log("用户点击了按钮");
                    if (res.userInfo) {
                        data.callBack && data.callBack(res.userInfo);
                    } else {
                        data.callBack && data.callBack(null);
                    }
                });
                this._userInfoBtn.show();
            }
        }
    }

    destroyUserInfoButton() {
        if (this._userInfoBtn) {
            this._userInfoBtn.destroy();
            this._userInfoBtn = null;
        }
    }

    /**
     * @method shareAppMessage
     * @description 主动拉起转发（进入选择通讯录界面）；定向分享给指定好友请走开放数据域 wx.shareMessageToFriend
     * @param {object} data 转发参数
     * @param {string} data.title 转发标题
     * @param {string} data.imageUrl 转发图片（本地图片路径；网络图片需先用 downloadFile 下载到本地）
     * @param {string} data.query 启动参数，格式 key1=val1&key2=val2
     * @param {string} [data.imageUrlId] 审核通过的转发图片编号（仅在自定义分享图被封禁时使用）
     * @param {boolean} [data.toCurrentGroup] 是否转发到当前群（仅从群工具栏打开的场景有效）
     */
    shareAppMessage(data: { title: string; imageUrl: string; query: string; imageUrlId?: string; toCurrentGroup?: boolean }): void {
        if (this.isWeChatGame()) {
            wx &&
                wx.shareAppMessage({
                    title: data.title,
                    imageUrl: data.imageUrl,
                    query: data.query,
                    imageUrlId: data.imageUrlId,
                    toCurrentGroup: data.toCurrentGroup,
                });
        }
    }

    /**
     * @method getOpenDataContext
     * @description 获取开放数据域（子域）上下文，是主域与子域通信的唯一入口
     * @returns {any | null} 开放数据域上下文；非微信小游戏环境返回 null
     */
    getOpenDataContext(): any | null {
        if (this.isWeChatGame()) {
            return wx && wx.getOpenDataContext();
        }
        return null;
    }

    /**
     * @method postMessageToOpenData
     * @description 向开放数据域（子域）发送消息
     * @param {any} message 消息体，约定包含 type 字段用于子域分发（如 type: "engine" 为引擎视口消息）
     */
    postMessageToOpenData(message: any): void {
        const openDataContext = this.getOpenDataContext();
        openDataContext && openDataContext.postMessage(message);
    }

    /**
     * @method setUserCloudStorage
     * @description 上报当前用户的托管数据（主域、子域均可调用），是好友排行榜的数据来源
     * @param {Array<{key: string; value: string}>} kvDataList 键值列表；每项 key+value 不超过 1KB，key 不超过 128 字节，单用户最多 128 项
     * @param {(success: boolean) => void} [callBack] 完成回调，true 表示上报成功
     */
    setUserCloudStorage(kvDataList: Array<{ key: string; value: string }>, callBack?: (success: boolean) => void): void {
        if (this.isWeChatGame()) {
            wx &&
                wx.setUserCloudStorage({
                    KVDataList: kvDataList,
                    success: () => {
                        callBack && callBack(true);
                    },
                    fail: (res: any) => {
                        Logger.error("托管数据上报失败", res);
                        callBack && callBack(false);
                    },
                });
        } else {
            callBack && callBack(true);
        }
    }

    /**
     * @method removeUserCloudStorage
     * @description 删除当前用户托管数据中指定字段的数据（主域、子域均可调用）
     * @param {string[]} keyList 需要删除的 key 列表
     * @param {(success: boolean) => void} [callBack] 完成回调
     */
    removeUserCloudStorage(keyList: string[], callBack?: (success: boolean) => void): void {
        if (this.isWeChatGame()) {
            wx &&
                wx.removeUserCloudStorage({
                    keyList: keyList,
                    success: () => {
                        callBack && callBack(true);
                    },
                    fail: (res: any) => {
                        Logger.error("托管数据删除失败", res);
                        callBack && callBack(false);
                    },
                });
        } else {
            callBack && callBack(true);
        }
    }

    /**
     * @method setMessageToFriendQuery
     * @description 设置子域定向分享（wx.shareMessageToFriend）卡片携带的 query，必须在游戏域调用
     * @param {number} scene 代表场景的数字，取值 0 - 50（接收方通过 shareMessageToFriendScene 读取）
     * @param {string} query 需要传递的字符串，长度不超过 128 字节；含 ? 与 & 等特殊符号需自行 encodeURIComponent
     * @returns {boolean} 是否设置成功
     */
    setMessageToFriendQuery(scene: number, query: string): boolean {
        if (this.isWeChatGame() && typeof wx !== "undefined" && typeof wx.setMessageToFriendQuery === "function") {
            return !!wx.setMessageToFriendQuery({ shareMessageToFriendScene: scene, query: query });
        }
        return false;
    }

    /**
     * @method getShareEnterQuery
     * @description 解析「定向分享卡片」进入游戏的参数（冷启动与热启动均适用）
     * @returns {{scene: number; query: string} | null} 非定向分享进入时返回 null
     */
    getShareEnterQuery(): { scene: number; query: string } | null {
        const options = this.getEnterOptionsSync();
        const query = options && options.query;
        if (query && query.shareMessageToFriendScene !== undefined && query.query !== undefined) {
            return { scene: Number(query.shareMessageToFriendScene), query: String(query.query) };
        }
        return null;
    }

    /**
     * @method getEnterOptionsSync
     * @description 获取本次启动参数（含定向分享进入时的 shareMessageToFriendScene 与 query）
     * @returns {any} 启动参数对象
     */
    getEnterOptionsSync(): any {
        if (this.isWeChatGame()) {
            return (wx && wx.getEnterOptionsSync && wx.getEnterOptionsSync()) || (wx && wx.getLaunchOptionsSync && wx.getLaunchOptionsSync()) || {};
        }
        return {};
    }

    /**
     * @method downloadFile
     * @description 下载远程文件到本地（如分享图：定向分享的 imageUrl 不支持网络图片，需先下载再传本地路径给子域）
     * @param {string} url 远程文件地址
     * @returns {Promise<string>} 本地临时文件路径
     */
    downloadFile(url: string): Promise<string> {
        return new Promise((resolve, reject) => {
            if (!this.isWeChatGame()) {
                resolve(url);
                return;
            }

            wx &&
                wx.downloadFile({
                    url: url,
                    success: (res: any) => {
                        if (res && res.statusCode === 200 && res.tempFilePath) {
                            resolve(res.tempFilePath);
                        } else {
                            reject(res);
                        }
                    },
                    fail: (res: any) => {
                        reject(res);
                    },
                });
        });
    }

    /**
     * @method getFileSystemManager
     * @description 获取文件系统管理器：微信小游戏返回原生 FileSystemManager；
     *              浏览器/编辑器预览返回 localStorage 模拟的虚拟文件系统，便于测试同一套缓存逻辑。
     * @returns {any} FileSystemManager 或虚拟文件系统
     */
    getFileSystemManager(): any {
        if (this.isWeChatGame()) {
            try {
                return wx.getFileSystemManager();
            } catch (err) {
                Logger.error("获取文件系统失败", err);
                return null;
            }
        }

        if (!this._browserFileSystem) {
            this._browserFileSystem = this.createBrowserFileSystem();
        }
        return this._browserFileSystem;
    }

    /**
     * @method createBrowserFileSystem
     * @description 创建 localStorage 模拟的虚拟文件系统，只实现当前项目用到的同步 API
     * @returns {any} 兼容 FileSystemManager 子集的虚拟文件系统
     * @private
     */
    private createBrowserFileSystem(): any {
        const PREFIX = "__oc_fs__:";
        const fileKey = (path: string): string => PREFIX + "file:" + path;
        const dirKey = (path: string): string => PREFIX + "dir:" + path;
        const missing = (path: string): any => {
            const err: any = new Error("file not found: " + path);
            err.code = "ENOENT";
            return err;
        };

        return {
            accessSync(path: string): void {
                if (sys.localStorage.getItem(fileKey(path)) === null && sys.localStorage.getItem(dirKey(path)) === null) {
                    throw missing(path);
                }
            },
            readFileSync(path: string, _encoding?: string): string {
                const text = sys.localStorage.getItem(fileKey(path));
                if (text === null) {
                    throw missing(path);
                }
                return text;
            },
            writeFileSync(path: string, data: any, _encoding?: string): void {
                sys.localStorage.setItem(fileKey(path), typeof data === "string" ? data : String(data));
            },
            unlinkSync(path: string): void {
                if (sys.localStorage.getItem(fileKey(path)) === null) {
                    throw missing(path);
                }
                sys.localStorage.removeItem(fileKey(path));
            },
            mkdirSync(path: string, _recursive?: boolean): void {
                sys.localStorage.setItem(dirKey(path), "1");
            },
        };
    }

    /**
     * @method showShareMenu
     * @description 显示转发菜单（需要群标识时需开启 shareTicket）
     * @param {boolean} [withShareTicket] 是否开启 shareTicket，默认 true
     */
    showShareMenu(withShareTicket: boolean = true): void {
        if (this.isWeChatGame()) {
            wx && wx.showShareMenu && wx.showShareMenu({ withShareTicket: withShareTicket });
        }
    }

    /**
     * @method checkSDKVersion
     * @description 判断当前基础库版本是否不低于指定版本
     * @param {string} minVersion 最低版本号，形如 "2.9.0"
     * @returns {boolean} true 表示满足
     */
    checkSDKVersion(minVersion: string): boolean {
        if (!this.isWeChatGame()) {
            return false;
        }

        const info = this.getSystemInfoSync();
        const current = (info && info.SDKVersion) || "0.0.0";
        const currentParts = String(current).split(".");
        const minParts = String(minVersion).split(".");
        const count = Math.max(currentParts.length, minParts.length);
        for (let i = 0; i < count; i++) {
            const a = Number(currentParts[i] || 0);
            const b = Number(minParts[i] || 0);
            if (a > b) {
                return true;
            }
            if (a < b) {
                return false;
            }
        }

        return true;
    }

    /**
     * @method isOpenDataSupported
     * @description 开放数据域能力（好友排行榜、定向邀请）是否可用；要求微信小游戏且基础库不低于 2.9.0
     * @returns {boolean} true 表示可用
     */
    isOpenDataSupported(): boolean {
        return this.isWeChatGame() && this.checkSDKVersion("2.9.0");
    }

    /**
     * @method authorizeScope
     * @description 请求用户授权指定 scope（如关系链 scope.WxFriendInteraction）
     * @param {string} scope 授权 scope
     * @returns {Promise<boolean>} 是否授权成功
     */
    authorizeScope(scope: string): Promise<boolean> {
        return new Promise((resolve) => {
            if (!this.isWeChatGame()) {
                resolve(false);
                return;
            }

            wx &&
                wx.authorize({
                    scope: scope,
                    success: () => {
                        resolve(true);
                    },
                    fail: (res: any) => {
                        Logger.error("授权失败", scope, res);
                        resolve(false);
                    },
                });
        });
    }

    /**
     * @method getAuthSetting
     * @description 查询用户授权状态表（authSetting：true 已授权、false 已拒绝、undefined 未决定）
     * @returns {Promise<Record<string, boolean | undefined>>} 授权状态表，失败返回空对象
     */
    getAuthSetting(): Promise<Record<string, boolean | undefined>> {
        return new Promise((resolve) => {
            if (!this.isWeChatGame()) {
                resolve({});
                return;
            }

            wx &&
                wx.getSetting({
                    success: (res: any) => {
                        resolve((res && res.authSetting) || {});
                    },
                    fail: () => {
                        resolve({});
                    },
                });
        });
    }

    /**
     * @method getSettingScopes
     * @description 查询用户已授权/拒绝的 scope 列表（保留旧接口，内部走 getAuthSetting）
     * @returns {Promise<Record<string, boolean | undefined>>} 授权状态表
     */
    getSettingScopes(): Promise<Record<string, boolean | undefined>> {
        return this.getAuthSetting();
    }

    /**
     * @method openSetting
     * @description 打开小程序/小游戏的授权设置页（需在用户点击后调用）
     * @returns {Promise<boolean>} 用户在设置页中是否已授权关系链 scope
     */
    openSetting(): Promise<boolean> {
        return new Promise((resolve) => {
            if (!this.isWeChatGame() || !wx.openSetting) {
                resolve(false);
                return;
            }

            wx.openSetting({
                success: (res: any) => {
                    const authSetting = (res && res.authSetting) || {};
                    resolve(authSetting[MiniGameUtils.SCOPE_FRIEND_INTERACTION] === true);
                },
                fail: (res: any) => {
                    Logger.warn("打开授权设置页失败", res);
                    resolve(false);
                },
            });
        });
    }

    /**
     * @method requestFriendInteractionAuth
     * @description 触发「微信朋友信息」授权（主域可用的授权接口）。
     *              关系链 scope 不能用 wx.authorize 申请；wx.getSetting 只会返回"已请求过"的权限，
     *              因此首次需要调用主域内同样属于该 scope 的 wx.getUserInteractiveStorage 来触发授权弹窗。
     * @returns {Promise<boolean>} 是否授权通过
     */
    requestFriendInteractionAuth(): Promise<boolean> {
        return new Promise((resolve) => {
            if (!this.isWeChatGame() || !wx.getUserInteractiveStorage) {
                resolve(false);
                return;
            }

            wx.getUserInteractiveStorage({
                keyList: ["1"],
                success: () => {
                    resolve(true);
                },
                fail: (res: any) => {
                    Logger.warn("微信朋友信息授权未通过", res);
                    resolve(false);
                },
            });
        });
    }

    /**
     * @method ensureFriendAuth
     * @description 进入开放数据域（好友榜/好友列表）前的授权检查（**先拿授权结果，再决定是否打开子域**）：
     *              1) wx.getSetting 查 authSetting["scope.WxFriendInteraction"]
     *                 - true  → 已授权，放行
     *                 - false → 已拒绝，wx.openSetting 引导用户手动开启
     *                 - 缺失  → 从未请求过，调用 wx.getUserInteractiveStorage 触发授权弹窗并取结果
     * @returns {Promise<boolean>} 是否已获得「微信朋友信息」授权
     */
    async ensureFriendAuth(): Promise<boolean> {
        if (!this.isWeChatGame()) {
            return false;
        }

        const authSetting = await this.getAuthSetting();
        const state = authSetting[MiniGameUtils.SCOPE_FRIEND_INTERACTION];

        if (state === true) {
            return true;
        }

        if (state === false) {
            /* 已拒绝过：authorize 不再弹窗，只能引导用户去设置页手动开启 */
            return await this.openSetting();
        }

        /* 从未请求过（getSetting 只返回请求过的权限）：主动触发一次授权 */
        return await this.requestFriendInteractionAuth();
    }

    /**
     * 开放数据域（子域）专用接口备忘（不可在主域调用，需在 build-templates/openDataContext 内使用）：
     * - wx.getUserCloudStorage：读取自己的托管数据
     * - wx.getFriendCloudStorage：读取同玩好友的托管数据
     * - wx.getGroupCloudStorage：读取同群成员数据（需 shareTicket）
     * - wx.getPotentialFriendList：读取对游戏感兴趣但未玩的好友（基础库 2.9.0）
     * - wx.shareMessageToFriend：给指定好友（openId）定向分享（基础库 2.9.0）
     * - wx.modifyFriendInteractiveStorage：修改好友互动型托管数据（基础库 2.7.7）
     */
    getOpenDataOnlyApiHint(): string {
        return "openDataContext-only";
    }

    getLaunchOptionsSync(): any {
        if (this.isWeChatGame()) {
            return wx && wx.getLaunchOptionsSync();
        } else {
            return {};
        }
    }

    getCanvas(): HTMLCanvasElement | null {
        if (this.isWeChatGame()) {
            if (!this._canvas) {
                this._canvas = wx && wx.createCanvas();
            }
        } else {
            if (!this._canvas) {
                this._canvas = document.createElement("canvas");
            }
        }

        return this._canvas;
    }

    getCanvasContext(): CanvasRenderingContext2D | null {
        if (!this._canvasContext) {
            const canvas = this.getCanvas();
            this._canvasContext = canvas && canvas.getContext("2d");
        }

        return this._canvasContext;
    }

    createImage(): HTMLImageElement {
        if (this.isWeChatGame()) {
            return wx && wx.createImage();
        } else {
            return new Image();
        }
    }

    async loadImage(url: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const image = this.createImage();
            image.crossOrigin = "anonymous";
            image.onload = () => {
                resolve(image);
            };
            image.onerror = (error) => {
                reject(error);
            };
            image.src = url;
        });
    }

    async makeCanvasImage(options: { filename: string; format?: "png" | "jpeg" | "webp"; quality?: number }): Promise<string> {
        return new Promise((resolve, reject) => {
            if (this.isWeChatGame()) {
                (this._canvas as any).toTempFilePath({
                    success: (res: any) => {
                        resolve(res.tempFilePath);
                    },
                });
            } else {
                this._canvas?.toBlob(
                    (blob) => {
                        if (!blob) {
                            reject(new Error("Canvas 转换 Blob 失败"));
                            return;
                        }

                        try {
                            // 创建对象 URL
                            const objectURL = URL.createObjectURL(blob);

                            // 创建下载链接
                            const link = document.createElement("a");
                            link.href = objectURL;
                            link.download = `${options.filename}.${options.format ?? "jpeg"}`;
                            link.style.display = "none";

                            // 添加到文档并触发下载
                            document.body.appendChild(link);
                            link.click();
                            document.body.removeChild(link);

                            // 返回对象 URL（可以当作临时本地地址使用）
                            resolve(objectURL);
                        } catch (error) {
                            reject(error);
                        }
                    },
                    `image/${options.format ?? "jpeg"}`,
                    options.quality ?? 1
                );
                /////
            }
        });
    }

    /**
     * 创建插屏广告
     * @param key
     * @returns
     */
    createInterstitialAd(key: string): any {
        if (this.isWeChatGame()) {
            return (
                wx &&
                wx.createInterstitialAd({
                    adUnitId: key,
                })
            );
        }
    }

    /**
     * 显示插屏广告
     * @param key
     */
    showInterstitialAd(key: string) {
        if (this.isWeChatGame()) {
            if (this._interstitialAdList[key]) {
                this._interstitialAdList[key].show().catch((error: any) => {
                    // 失败重试
                    Logger.error("插屏广告显示失败", error);
                });
            } else {
                this._interstitialAdList[key] = this.createInterstitialAd(key);
                this._interstitialAdList[key].show().catch((error: any) => {
                    // 失败重试
                    Logger.error("插屏广告显示失败", error);
                });
            }
        }
    }

    /**
     * 创建激励视频广告
     * @param key
     * @returns
     */
    createRewardedVideoAd(key: string): void {
        if (this.isWeChatGame()) {
            // 如果已经创建过该广告，则不再创建
            if (this._rewardedVideoAdList[key]) {
                return;
            }

            const ad =
                wx &&
                wx.createRewardedVideoAd({
                    adUnitId: key,
                });

            ad.onLoad(() => {
                Logger.log("激励视频 广告加载成功");
            });

            ad.onError((err) => {
                Logger.error("激励视频 广告加载错误", err);
                this._rewardedVideoAdCallBack && this._rewardedVideoAdCallBack(REWORD_VIDEOAD_CODE.FAIL);
                this._rewardedVideoAdCallBack = null;
            });

            ad.onClose((res) => {
                if (this._rewardedVideoAdCallBack) {
                    if ((res && res.isEnded) || res === undefined) {
                        Logger.log("激励视频 广告播放结束");
                        this._rewardedVideoAdCallBack(REWORD_VIDEOAD_CODE.SUCCESS);
                    } else {
                        Logger.log("激励视频 广告播放未结束");
                        this._rewardedVideoAdCallBack(REWORD_VIDEOAD_CODE.NOT_OVER);
                    }
                    this._rewardedVideoAdCallBack = null;
                }
            });

            this._rewardedVideoAdList[key] = ad;
        }
    }

    /**
     * 显示插屏广告
     * @param key
     */
    showRewardedVideoAd(key: string, callBack: (code: number) => void) {
        if (this.isWeChatGame()) {
            const ad = this._rewardedVideoAdList[key];
            if (!ad) {
                callBack(REWORD_VIDEOAD_CODE.NOT_KEY);
                return;
            }
            this.playRewardedVideoAd(ad, callBack);
        } else {
            setTimeout(() => {
                callBack(REWORD_VIDEOAD_CODE.SUCCESS);
            }, 3000);
        }
    }

    /**
     * 播放激励视频广告
     * @param ad
     * @param callBack
     */
    playRewardedVideoAd(ad: any, callBack: (code: number) => void) {
        this._rewardedVideoAdCallBack = callBack;
        ad.show().catch((error: any) => {
            Logger.error("激励视频 广告show错误", error);
            // this._rewardedVideoAdCallBack && this._rewardedVideoAdCallBack(REWORD_VIDEOAD_CODE.FAIL);
            // this._rewardedVideoAdCallBack = null;
        });
    }
}
