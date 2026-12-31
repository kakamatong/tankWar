/**
 * @file index.js
 * @description 坦克大战开放数据域（子域）入口：微信好友邀请列表
 *
 * 好友数据来源：同玩好友 wx.getFriendCloudStorage + 可能感兴趣的好友 wx.getPotentialFriendList（最多 5 个）。
 *
 * 主域通过 wx.getOpenDataContext().postMessage 下发消息：
 *  - { type: "mode", mode: "invite", roomId: "123456", title: "...", imageUrl: "..." }  设置邀请模式/房间号/分享信息并拉取好友列表
 *  - { type: "share", title: "...", imageUrl: "..." }                                  仅更新分享标题/图片（不重拉好友）
 *  - { type: "viewport", x: 0, y: 0, width: 560, height: 590 }                          设置可视区尺寸（主域 UI_LOADER_WX 尺寸）
 *  - { type: "touch", event: "start" | "move" | "end" | "cancel", x: 0, y: 0 }         触摸事件（画布左上角为原点）
 *  - { type: "refresh" }                                                              强制重新拉取好友列表
 *
 * 定向邀请（wx.shareMessageToFriend）只允许在开放数据域内调用，且不能直接设置 query；
 * 房间号放在分享标题里，同时主域提前调用 wx.setMessageToFriendQuery 让卡片携带 roomid=房间号。
 */

var env = (typeof wx !== "undefined" && wx) || (typeof tt !== "undefined" && tt) || (typeof swan !== "undefined" && swan);
var sharedCanvas = env.getSharedCanvas();
var ctx = sharedCanvas.getContext("2d");
var dataApi = require("./render/data");

/* 列表布局（逻辑像素） */
var ITEM_H = 100;          /* 单行高度 */
var AVATAR_SIZE = 64;      /* 头像边长（圆角正方形） */
var AVATAR_RADIUS = 14;    /* 头像圆角半径 */
var PADDING_X = 20;        /* 左右内边距 */
var NAME_GAP = 16;         /* 头像与昵称间距 */
var BUTTON_W = 116;        /* 「邀请」按钮宽 */
var BUTTON_H = 56;         /* 「邀请」按钮高 */
var CLICK_MOVE_LIMIT = 10; /* 视为点击的最大位移 */
var CLICK_TIME_LIMIT = 450;/* 视为点击的最长按压时间（毫秒） */
var TOAST_DURATION = 1800; /* 提示停留时间（毫秒） */

var state = {
    width: 560,
    height: 590,
    items: [],
    loading: true,
    tips: "",
    roomId: "",
    shareTitle: "",
    shareImage: "",
    scrollTop: 0,
    maxScroll: 0,
    touchStartY: 0,
    touchStartTime: 0,
    scrollStartTop: 0,
    moved: false,
    pressedIndex: -1,
    toastText: "",
    toastTimer: null,
};

/* 头像缓存：url -> { image, loaded, failed } */
var avatarCache = {};

/* ---------------- 工具 ---------------- */

function log() {
    if (env && env.__openDataDebug) {
        console.log.apply(console, arguments);
    }
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

/** 构造圆角矩形路径 */
function roundRectPath(x, y, width, height, radius) {
    var r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
}

/** 默认分享标题：主域未传标题时兜底，始终带房间号 */
function buildDefaultTitle(roomId) {
    return roomId ? "坦克大战好友房，房间号：" + roomId + "，快来一起开黑！" : "坦克大战好友房，快来一起开黑！";
}

/** 规则约定：好友列表行右侧按钮的区域（top 为行在画布中的顶部 y） */
function getButtonRect(top) {
    return {
        x: state.width - PADDING_X - BUTTON_W,
        y: top + (ITEM_H - BUTTON_H) / 2,
        w: BUTTON_W,
        h: BUTTON_H,
    };
}

/** 按需设置画布尺寸（设置 width/height 会清空画布及上下文状态） */
function resizeCanvas() {
    if (sharedCanvas.width !== state.width) {
        sharedCanvas.width = state.width;
    }
    if (sharedCanvas.height !== state.height) {
        sharedCanvas.height = state.height;
    }
}

/* ---------------- 数据 ---------------- */

function updateMaxScroll() {
    var contentHeight = state.items.length * ITEM_H;
    state.maxScroll = Math.max(0, contentHeight - state.height);
}

function loadData() {
    state.loading = true;
    state.tips = "";
    state.items = [];
    state.scrollTop = 0;
    state.maxScroll = 0;
    state.pressedIndex = -1;
    draw();
    dataApi.fetchInviteList(["score"], function (list, tips) {
        state.loading = false;
        state.items = list || [];
        state.tips = tips || "";
        state.scrollTop = 0;
        updateMaxScroll();
        draw();
        log("friend list loaded count=" + state.items.length, state.tips);
    });
}

/* ---------------- 头像 ---------------- */

function getAvatar(url) {
    if (!url) {
        return null;
    }
    var cached = avatarCache[url];
    if (cached) {
        return cached.loaded ? cached.image : null;
    }
    var image = env.createImage();
    var record = { image: image, loaded: false, failed: false };
    avatarCache[url] = record;
    image.onload = function () {
        record.loaded = true;
        if (!state.loading) {
            draw();
        }
    };
    image.onerror = function () {
        record.failed = true;
        if (!state.loading) {
            draw();
        }
    };
    image.src = url;
    return null;
}

/** 绘制圆角头像（居中裁剪）；头像未就绪时显示昵称首字占位 */
function drawAvatar(item, x, y, size) {
    var image = getAvatar(item.avatarUrl);
    if (image && image.width > 0 && image.height > 0) {
        var side = Math.min(image.width, image.height);
        var sx = (image.width - side) / 2;
        var sy = (image.height - side) / 2;
        ctx.save();
        roundRectPath(x, y, size, size, AVATAR_RADIUS);
        ctx.clip();
        ctx.drawImage(image, sx, sy, side, side, x, y, size, size);
        ctx.restore();
        return;
    }
    ctx.fillStyle = "#4b5a45";
    roundRectPath(x, y, size, size, AVATAR_RADIUS);
    ctx.fill();
    var nickname = item.nickname || "友";
    ctx.fillStyle = "#f1ecd9";
    ctx.font = "bold 30px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(nickname.charAt(0), x + size / 2, y + size / 2 + 1);
}

/* ---------------- 绘制 ---------------- */

function ellipsis(text, maxWidth) {
    if (!text) {
        return "";
    }
    if (ctx.measureText(text).width <= maxWidth) {
        return text;
    }
    var result = text;
    while (result.length > 1 && ctx.measureText(result + "…").width > maxWidth) {
        result = result.substring(0, result.length - 1);
    }
    return result + "…";
}

/** 居中绘制多行提示文案（每项一行） */
function drawCenterLines(lines) {
    var lineHeight = 40;
    var startY = state.height / 2 - ((lines.length - 1) * lineHeight) / 2;
    ctx.fillStyle = "#d8d2bf";
    ctx.font = "26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (var i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], state.width / 2, startY + i * lineHeight, state.width - 40);
    }
}

function drawInviteButton(index, top) {
    var rect = getButtonRect(top);
    var pressed = state.pressedIndex === index;
    ctx.fillStyle = pressed ? "#06ad56" : "#07c160";
    roundRectPath(rect.x, rect.y, rect.w, rect.h, rect.h / 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("邀请", rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

function drawItems() {
    var startIndex = Math.max(0, Math.floor(state.scrollTop / ITEM_H));
    var endIndex = Math.min(state.items.length, Math.ceil((state.scrollTop + state.height) / ITEM_H));
    var nameX = PADDING_X + AVATAR_SIZE + NAME_GAP;
    var buttonX = state.width - PADDING_X - BUTTON_W;
    var nameMaxWidth = Math.max(40, buttonX - NAME_GAP - nameX);
    for (var i = startIndex; i < endIndex; i++) {
        var item = state.items[i];
        var top = i * ITEM_H - state.scrollTop;
        /* 交替行底纹：半透明白，透出主域面板底色 */
        if (i % 2 === 0) {
            ctx.fillStyle = "rgba(255,255,255,0.05)";
            roundRectPath(PADDING_X, top + 6, state.width - PADDING_X * 2, ITEM_H - 12, 12);
            ctx.fill();
        }
        /* 左：头像 */
        drawAvatar(item, PADDING_X, top + (ITEM_H - AVATAR_SIZE) / 2, AVATAR_SIZE);
        /* 中：昵称 */
        ctx.fillStyle = "#f1ecd9";
        ctx.font = "28px sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(ellipsis(item.nickname || "微信好友", nameMaxWidth), nameX, top + ITEM_H / 2);
        /* 右：邀请按钮 */
        drawInviteButton(i, top);
    }
}

/** 滚动条：内容超出视口时显示在右侧 */
function drawScrollBar() {
    if (state.maxScroll <= 0 || state.items.length === 0) {
        return;
    }
    var trackX = state.width - 8;
    var trackW = 4;
    var contentHeight = state.items.length * ITEM_H;
    var thumbHeight = Math.max(40, Math.floor((state.height / contentHeight) * state.height));
    var maxThumbTop = state.height - thumbHeight;
    var thumbTop = state.maxScroll > 0 ? Math.round((state.scrollTop / state.maxScroll) * maxThumbTop) : 0;
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    roundRectPath(trackX, 0, trackW, state.height, trackW / 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    roundRectPath(trackX, thumbTop, trackW, thumbHeight, trackW / 2);
    ctx.fill();
}

function drawToast() {
    if (!state.toastText) {
        return;
    }
    ctx.font = "24px sans-serif";
    var textWidth = ctx.measureText(state.toastText).width;
    var w = Math.min(state.width - 40, textWidth + 56);
    var h = 52;
    var x = (state.width - w) / 2;
    var y = state.height - h - 20;
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    roundRectPath(x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.toastText, state.width / 2, y + h / 2 + 1, w - 28);
}

function showToast(text) {
    state.toastText = text || "";
    if (state.toastTimer) {
        clearTimeout(state.toastTimer);
        state.toastTimer = null;
    }
    draw();
    if (!state.toastText) {
        return;
    }
    state.toastTimer = setTimeout(function () {
        state.toastTimer = null;
        state.toastText = "";
        draw();
    }, TOAST_DURATION);
}

function draw() {
    resizeCanvas();
    ctx.clearRect(0, 0, state.width, state.height);
    if (state.loading) {
        drawCenterLines(["正在加载好友列表…"]);
        drawToast();
        return;
    }
    if (!state.items.length) {
        var lines = state.tips ? String(state.tips).split("\n") : ["暂无可邀请的微信好友", "快分享给微信好友，一起组队开黑吧"];
        drawCenterLines(lines);
        drawToast();
        return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, state.width, state.height);
    ctx.clip();
    drawItems();
    ctx.restore();
    drawScrollBar();
    drawToast();
}

/* ---------------- 触摸与点击 ---------------- */

/** 命中某行右侧「邀请」按钮，返回行下标；未命中返回 -1 */
function locateInviteButton(x, y) {
    if (x < 0 || x > state.width || y < 0 || y > state.height) {
        return -1;
    }
    var contentY = y + state.scrollTop;
    var index = Math.floor(contentY / ITEM_H);
    if (index < 0 || index >= state.items.length) {
        return -1;
    }
    var rect = getButtonRect(index * ITEM_H - state.scrollTop);
    if (x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h) {
        return index;
    }
    return -1;
}

function onTouchStart(x, y) {
    state.touchStartY = y;
    state.scrollStartTop = state.scrollTop;
    state.touchStartTime = Date.now();
    state.moved = false;
    var hit = locateInviteButton(x, y);
    if (hit >= 0) {
        state.pressedIndex = hit;
        draw();
    }
}

function onTouchMove(x, y) {
    if (Math.abs(y - state.touchStartY) <= CLICK_MOVE_LIMIT) {
        return;
    }
    if (!state.moved) {
        state.moved = true;
        state.pressedIndex = -1;
    }
    state.scrollTop = clamp(state.scrollStartTop - (y - state.touchStartY), 0, state.maxScroll);
    draw();
}

function onTouchEnd(x, y) {
    var pressed = state.pressedIndex;
    var isClick = !state.moved && Date.now() - state.touchStartTime <= CLICK_TIME_LIMIT;
    var hit = locateInviteButton(x, y);
    state.pressedIndex = -1;
    draw();
    if (isClick && pressed >= 0 && hit === pressed) {
        inviteFriend(state.items[pressed]);
    }
}

function onTouchCancel() {
    state.pressedIndex = -1;
    state.moved = true;
    draw();
}

/* ---------------- 定向邀请 ---------------- */

/**
 * 向指定好友发起定向分享（仅开放数据域可用）
 * 标题带房间号；卡片 query 由主域 wx.setMessageToFriendQuery 预设，接收方点击卡片可自动进房
 */
function inviteFriend(item) {
    if (!env || typeof env.shareMessageToFriend !== "function") {
        showToast("当前微信版本不支持定向邀请");
        return;
    }
    if (!item || !item.openId) {
        showToast("好友信息缺失，请刷新后重试");
        return;
    }
    var options = {
        openId: item.openId,
        title: state.shareTitle || buildDefaultTitle(state.roomId),
        success: function () {
            log("shareMessageToFriend success", item.openId);
            showToast("已发送邀请");
        },
        fail: function (err) {
            log("shareMessageToFriend fail", err);
            showToast("邀请失败，请重试");
        },
    };
    /* imageUrl 仅支持本地图片路径；为空时不传，由微信使用游戏画面截图 */
    if (state.shareImage) {
        options.imageUrl = state.shareImage;
    }
    try {
        env.shareMessageToFriend(options);
    } catch (error) {
        log("shareMessageToFriend error", error);
        showToast("邀请失败，请重试");
    }
}

/* ---------------- 消息入口 ---------------- */

env.onMessage(function (data) {
    if (!data) {
        return;
    }
    if (data.type === "viewport") {
        state.width = Math.max(1, Math.floor(data.width || state.width));
        state.height = Math.max(1, Math.floor(data.height || state.height));
        updateMaxScroll();
        draw();
        return;
    }
    if (data.type === "mode") {
        state.roomId = data.roomId || "";
        state.shareTitle = data.title || buildDefaultTitle(state.roomId);
        state.shareImage = data.imageUrl || "";
        loadData();
        return;
    }
    if (data.type === "share") {
        if (data.title) {
            state.shareTitle = data.title;
        }
        if (data.imageUrl) {
            state.shareImage = data.imageUrl;
        }
        return;
    }
    if (data.type === "touch") {
        if (data.event === "start") {
            onTouchStart(Number(data.x) || 0, Number(data.y) || 0);
        } else if (data.event === "move") {
            onTouchMove(Number(data.x) || 0, Number(data.y) || 0);
        } else if (data.event === "end") {
            onTouchEnd(Number(data.x) || 0, Number(data.y) || 0);
        } else if (data.event === "cancel") {
            onTouchCancel();
        }
        return;
    }
    if (data.type === "refresh") {
        loadData();
    }
});

draw();
