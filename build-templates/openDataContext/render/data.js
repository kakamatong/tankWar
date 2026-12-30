/**
 * @file data.js
 * @description 开放数据域数据层：拉取同玩好友的托管数据（好友邀请列表）
 *
 * 说明：进入开放数据域前，主域已通过 wx.getSetting + wx.getUserInteractiveStorage
 *       确认过「微信朋友信息」授权；因此这里直接调用 wx.getFriendCloudStorage 拉取同玩好友。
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
 * 把微信返回的好友数据归一化并按分数降序排列。
 * 注意：微信文档字段为 openid / nickname，旧版本实际返回 openId / nickName，两种都兼容。
 */
function normalize(list, key) {
    var result = [];
    var seen = {};
    for (var i = 0; i < list.length; i++) {
        var item = list[i] || {};
        var openId = item.openId || item.openid || "";
        if (!openId || seen[openId]) {
            continue;
        }
        seen[openId] = true;
        result.push({
            openId: openId,
            avatarUrl: item.avatarUrl || "",
            nickname: item.nickName || item.nickname || "微信好友",
            score: readScore(item, key),
        });
    }
    result.sort(function (a, b) {
        return b.score - a.score;
    });
    return result;
}

/**
 * 拉取同玩好友数据
 * @param {string[]} keyList 需要读取的托管数据 key
 * @param {(list: Array, tips: string) => void} callback 回调：好友列表与提示文案（提示文案可为多行）
 */
function fetchFriendList(keyList, callback) {
    if (!env || typeof env.getFriendCloudStorage !== "function") {
        callback([], "当前环境不支持关系链数据");
        return;
    }
    var keys = keyList && keyList.length ? keyList : ["score"];
    env.getFriendCloudStorage({
        keyList: keys,
        success: function (res) {
            callback(normalize((res && res.data) || [], keys[0]), "");
        },
        fail: function (err) {
            log("getFriendCloudStorage fail", err);
            callback([], "好友数据获取失败\n请确认已开启「微信朋友信息」授权后重试");
        },
    });
}

module.exports = {
    fetchFriendList: fetchFriendList,
};
