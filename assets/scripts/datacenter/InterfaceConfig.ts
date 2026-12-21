/**
 * @file InterfaceConfig.ts
 * @description 接口配置：定义数据类型、接口和枚举
 * @category 数据中心
 */

/**
 * @interface LOGIN_INFO
 * @description 用户登录信息
 */
export interface LOGIN_INFO {
    username: string;
    userid: number;
    password: string;
    server: string;
    loginType: string;
    token: string;
    subid: number;
}

// nickname 0 : string
// headurl 1 : string
// sex 2 : integer
// province 3 : string
// city 4 : string
// ip 5 : string
// ext 6 : string

/**
 * @interface USER_DATA
 * @description 用户数据
 */
export interface USER_DATA {
    userid: number;
    nickname: string;
    headurl: string;
    sex: number;
    province: string;
    city: string;
    ip: string;
    ext: string;
}

// 0 离线
// 1 在线
// 2 匹配中
// 3 准备中
// 4 游戏中
// 5 观战中
// 6 组队中
// 7 断线

/**
 * @enum ENUM_USER_STATUS
 * @description 用户状态枚举
 */
export enum ENUM_USER_STATUS {
    OFFLINE = 0,
    ONLINE = 1,
    MATCHING = 2,
    READY = 3,
    GAMEING = 4,
    WATCH = 5,
    TEAMING = 6,
    DISCONNECT = 7,
}

/**
 * @interface USER_STATUS
 * @description 用户状态
 */
export interface USER_STATUS {
    roomid?: number;
    gameid?: number;
    status: ENUM_USER_STATUS;
}

/**
 * @enum LOCAL_KEY
 * @description 本地存储键值枚举
 */
export enum LOCAL_KEY {
    LOGIN_INFO = "loginInfo",
    MATCH_AUTO_JOIN = "matchAutoJoin",
    AGREE_PRIVACY = "agreePrivacy",
    PRIVATE_RULE = "privateRule",
    AUTO_SHOW_SIGNIN = "autoShowSignIn",
    AD_NOTICE_DATE = "adNoticeDate",
}

/**
 * @enum ENUM_POP_MESSAGE_TYPE
 * @description 弹窗消息类型枚举
 */
export enum ENUM_POP_MESSAGE_TYPE {
    NUM2 = 0, // 2个按钮
    NUM1SURE = 1, // 1个按钮 确定
    NUM1CANCEL = 2, // 1个按钮 取消
    NUM0 = 3, // 无按钮
}

/**
 * @enum ENUM_CHANNEL_ID
 * @description 渠道 ID 枚举
 */
export enum ENUM_CHANNEL_ID {
    MINIGAME_WECHAT = "wechatMiniGame",
    ACCOUNT = "account",
}

export const LOGIN_TYPE = {
    [ENUM_CHANNEL_ID.MINIGAME_WECHAT]: "wechatMiniGame",
    [ENUM_CHANNEL_ID.ACCOUNT]: "account",
};

/**
 * @enum ENUM_GAME_TEAM
 * @description 坦克大战队伍枚举：0 绿队 / 1 蓝队 / 2 黄队 / 3 红队 / 4 灰队 / 5 紫队
 */
export enum ENUM_GAME_TEAM {
    GREEN = 0,
    BLUE = 1,
    YELLOW = 2,
    RED = 3,
    GRAY = 4,
    PURPLE = 5,
}

/**
 * @interface GAME_RANK_LEVEL
 * @description 坦克大战军衔等级项
 */
export interface GAME_RANK_LEVEL {
    /** 等级序号（1 起） */
    level: number;
    /** 军衔名称 */
    name: string;
    /** 达到该等级所需最低积分 */
    minScore: number;
}

/**
 * 坦克大战军衔等级表（按当前积分取满足条件的最高档）
 */
export const GAME_RANK_LEVELS: GAME_RANK_LEVEL[] = [
    { level: 1, name: "列兵", minScore: 0 },
    { level: 2, name: "上等兵", minScore: 80 },
    { level: 3, name: "下士", minScore: 200 },
    { level: 4, name: "中士", minScore: 350 },
    { level: 5, name: "上士", minScore: 500 },
    { level: 6, name: "少尉", minScore: 700 },
    { level: 7, name: "中尉", minScore: 900 },
    { level: 8, name: "上尉", minScore: 1100 },
    { level: 9, name: "少校", minScore: 1300 },
    { level: 10, name: "中校", minScore: 1500 },
    { level: 11, name: "上校", minScore: 1700 },
    { level: 12, name: "大校", minScore: 1900 },
    { level: 13, name: "少将", minScore: 2200 },
    { level: 14, name: "中将", minScore: 2600 },
    { level: 15, name: "上将", minScore: 3000 },
];

/**
 * @method GetGameRankByScore
 * @description 按积分查当前军衔等级，低于 0 按列兵处理
 */
export function GetGameRankByScore(score: number): GAME_RANK_LEVEL {
    const value = Number(score) || 0;
    let current = GAME_RANK_LEVELS[0];
    for (const item of GAME_RANK_LEVELS) {
        if (value >= item.minScore) {
            current = item;
        } else {
            break;
        }
    }
    return current;
}

/**
 * @interface GAME_RECORD
 * @description 游戏战绩
 */
export interface GAME_RECORD {
    gameid: number;
    win: number;
    lose: number;
    draw?: number;
}

/**
 * @enum ENUM_ENV
 * @description 环境类型枚举
 */
export enum ENUM_ENV {
    DEV = "dev",
    TEST = "test",
    PROD = "prod",
}

/**
 * @enum RICH_TYPE
 * @description 财富类型枚举
 */
export enum RICH_TYPE {
    NONE = 0,
    GOLD_COIN = 1, // 金币（一级货币）
    SILVER_COIN = 2, // 银子（二级货币）
    COMBAT_POWER = 100, // 战力
    UPSET = 10001, // 打乱
    AUTO_REMOVE = 10002, // 自动移除
}

/**
 * 广告奖励数据结构
 */
export interface AD_REWARD {
    richTypes: number[];
    richNums: number[];
}

/**
 * 广告奖励信息结构
 */
export interface AD_REWARD_INFO {
    cfgId: number;
    maxDailyRewardCount: number;
    currentRewardCount: number;
    rewards: AD_REWARD[];
    canReward: boolean;
}

/**
 * 领取广告奖励返回结果结构
 */
export interface AD_RECEIVE_REWARD_RESULT {
    cfgId: number;
    noticeid: number;
    reward: AD_REWARD;
    currentRewardCount: number;
    maxDailyRewardCount: number;
}

export const CREATE_ROOM_PLAYER_CNT = [2, 3, 4];

export const DEFAULT_HEADURL = "https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/head/headTank.jpg";
// TODO 替换为坦克大战分享图，当前先占位
export const LOBBY_SHARE_PIC_URL = "https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/share/20001/share.jpg";
export const MAIN_GAME_ID = 20001;
