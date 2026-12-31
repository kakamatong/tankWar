/**
 * @file data.js
 * @description 开放数据域数据层：拉取可邀请的微信好友（同玩好友托管数据 + 可能感兴趣的好友）
 *
 * 说明：进入开放数据域前，主域已通过 wx.getSetting + wx.getUserInteractiveStorage
 *       确认过「微信朋友信息」授权；因此这里直接调用关系链接口，不做延迟/重试兜底。
 *       - wx.getFriendCloudStorage：同玩好友（玩过且上报过托管数据的好友，数量不固定）
 *       - wx.getPotentialFriendList：可能对游戏感兴趣的未注册好友（每次最多 5 个）
 *       两个接口独立容错，任意一个有数据就渲染，合并时按 openId 去重且同玩好友优先。
 */

var env = (typeof wx !== "undefined" && wx) || (typeof tt !== "undefined" && tt) || (typeof swan !== "undefined" && swan);

function log() {
    if (env && env.__openDataDebug) {
        console.log.apply(console, arguments);
    }
}

/**
 * 从好友数据里取出分数，兼容几种结构：
 *   1) KVDataList: [{ key: "score", value: "177" }]
 *   2) data:       { score: "177" }
 *   3) 直接挂在 item 上：{ score: "177" }
 */
function readScore(item, key) {
    if (!item) {
        return 0;
    }
    var kvList = item.KVDataList || item.data;
    if (kvList && typeof kvList.length === "number") {
        for (var i = 0; i < kvList.length; i++) {
            var kv = kvList[i];
            if (kv && kv.key === key) {
                return Number(kv.value) || 0;
            }
        }
    }
    if (item.data && item.data[key] !== undefined) {
        return Number(item.data[key]) || 0;
    }
    if (item[key] !== undefined) {
        return Number(item[key]) || 0;
    }
    return 0;
}

/**
 * 归一化单个好友。
 * 注意：微信文档字段为 openid / nickname，旧版本实际返回 openId / nickName，两种都兼容。
 * @param {object} item 微信返回的好友数据项
 * @param {string} key 分数 key（无分数时传空字符串）
 * @returns {{openId: string, avatarUrl: string, nickname: string, score: number, potential: boolean} | null}
 */
function normalizeItem(item, key) {
    item = item || {};
    var openId = item.openId || item.openid || "";
    if (!openId) {
        return null;
    }
    return {
        openId: openId,
        avatarUrl: item.avatarUrl || "",
        nickname: item.nickName || item.nickname || "微信好友",
        score: key ? readScore(item, key) : 0,
        potential: !key,
    };
}

/** 归一化同玩好友列表：按 openId 去重并按分数降序 */
function normalizeCloudList(list, key) {
    var result = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
        var item = normalizeItem(list[i], key);
        if (!item || seen[item.openId]) {
            continue;
        }
        seen[item.openId] = true;
        result.push(item);
    }
    result.sort(function (a, b) {
        return b.score - a.score;
    });
    return result;
}

/** 归一化「可能感兴趣的好友」列表：按 openId 去重，保持接口返回顺序 */
function normalizePotentialList(list) {
    var result = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
        var item = normalizeItem(list[i], "");
        if (!item || seen[item.openId]) {
            continue;
        }
        seen[item.openId] = true;
        result.push(item);
    }
    return result;
}

/** 合并两个来源的好友列表：同玩好友在前，可能感兴趣的好友在后，按 openId 去重 */
function mergeInviteList(primary, secondary) {
    var result = primary.slice();
    var seen = {};
    for (var i = 0; i < result.length; i++) {
        seen[result[i].openId] = true;
    }
    for (var j = 0; j < secondary.length; j++) {
        var item = secondary[j];
        if (item && item.openId && !seen[item.openId]) {
            seen[item.openId] = true;
            result.push(item);
        }
    }
    return result;
}

/**
 * 拉取可邀请的好友列表：同玩好友（getFriendCloudStorage）+ 可能感兴趣的好友（getPotentialFriendList）
 * 两个接口独立容错：任意一个有数据就渲染；都失败才回传错误提示。
 * @param {string[]} keyList 需要读取的托管数据 key
 * @param {(list: Array, tips: string) => void} callback 回调：好友列表与提示文案（提示文案可为多行）
 */
function fetchInviteList(keyList, callback) {
    if (!env || typeof env.getFriendCloudStorage !== "function") {
        callback([], "当前环境不支持关系链数据");
        return;
    }
    var keys = keyList && keyList.length ? keyList : ["score"];
    var cloudList = [];
    var cloudTips = "";
    var potentialList = [];
    var potentialTips = "";
    var hasPotential = typeof env.getPotentialFriendList === "function";
    var pending = hasPotential ? 2 : 1;
    var potentialDone = false;

    function finish() {
        pending--;
        if (pending > 0) {
            return;
        }
        var list = mergeInviteList(cloudList, potentialList);
        var tips = list.length ? "" : cloudTips || potentialTips || "";
        log("invite list loaded: cloud=" + cloudList.length + ", potential=" + potentialList.length);
        callback(list, tips);
    }

    function finishPotential() {
        if (potentialDone) {
            return;
        }
        potentialDone = true;
        finish();
    }

    env.getFriendCloudStorage({
        keyList: keys,
        success: function (res) {
            cloudList = normalizeCloudList((res && res.data) || [], keys[0]);
            finish();
        },
        fail: function (err) {
            log("getFriendCloudStorage fail", err);
            cloudTips = "同玩好友数据获取失败\n请确认已开启「微信朋友信息」授权后重试";
            finish();
        },
    });

    if (!hasPotential) {
        return;
    }
    try {
        env.getPotentialFriendList({
            success: function (res) {
                potentialList = normalizePotentialList((res && (res.list || res.data)) || []);
                finishPotential();
            },
            fail: function (err) {
                log("getPotentialFriendList fail", err);
                potentialTips = "可能感兴趣的好友获取失败";
                finishPotential();
            },
        });
    } catch (error) {
        log("getPotentialFriendList error", error);
        potentialTips = "可能感兴趣的好友获取失败";
        finishPotential();
    }
}

module.exports = {
    fetchInviteList: fetchInviteList,
};
