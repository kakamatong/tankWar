/**
 * @file PackageConfig.ts
 * @description FGUI 包名配置：集中枚举全部 FGUI 包名，供视图、场景等引用，避免包名硬编码
 * @category 数据中心
 */

/**
 * @enum FGUI_PACKAGE
 * @description FGUI 包名枚举（枚举值即可直接作为 string 使用）
 */
export enum FGUI_PACKAGE {
    /** 奖励 */
    AWARD = "award",
    /** 背包 */
    BAG = "bag",
    /** 通用 */
    COMMON = "common",
    /** 游戏通用 */
    GAME_COMMON = "gameCommon",
    /** 坦克大战 20001 */
    GAME_20001 = "game20001",
    /** 坦克大战 20001 结算 */
    GAME_20001_RESULT = "game20001Result",
    /** GM 工具 */
    GM = "gm",
    /** 大厅 */
    LOBBY = "lobby",
    /** 大厅背景 */
    LOBBY_BG = "lobbyBg",
    /** 登录 */
    LOGIN = "login",
    /** 邮件 */
    MAIL = "mail",
    /** 匹配 */
    MATCH = "match",
    /** 隐私协议 */
    PRIVACY = "privacy",
    /** 私人房 */
    PRIVATE_ROOM = "privateRoom",
    /** 道具 */
    PROPS = "props",
    /** 排行榜 */
    RANK = "rank",
    /** 签到 */
    SIGN_IN = "signIn",
    /** 坦克（坦克大战的坦克皮肤，独立包） */
    TANK = "tank",
    /** 个人中心 */
    USER_CENTER = "userCenter",
}
