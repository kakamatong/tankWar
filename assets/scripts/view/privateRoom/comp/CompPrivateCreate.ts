/**
 * @file CompPrivateCreate.ts
 * @description 创建私密房间组件：坦克大战私人房规则选择与创建
 * @category 私密房间视图
 */

import FGUICompPrivateCreate from "@fgui/privateRoom/FGUICompPrivateCreate";
import * as fgui from "fairygui-cc";
import { LobbySocketManager } from "@frameworks/LobbySocketManager";
import { PopMessageView } from "../../common/PopMessageView";
import { ENUM_POP_MESSAGE_TYPE, LOCAL_KEY, MAIN_GAME_ID } from "@datacenter/InterfaceConfig";
import { TipsView } from "../../common/TipsView";
import { sys } from "cc";
import { ConnectGameSvr } from "@modules/ConnectGameSvr";
import { ViewClass } from "@frameworks/Framework";
import { SprotoCreatePrivateRoom } from "../../../../types/protocol/lobby/c2s";

/** 创房面板的局数页面值：7局沿用旧控制器 page id 2（名称为 10） */
const NUMS_PAGE_7 = "10";
const PLAY_NUM_7 = 7;
const PLAY_NUM_UNLIMITED = 999;
const DEFAULT_BULLET_COUNT = 5;

type TeamMode = "1v1" | "2v2" | "2v2v2" | "3v3";

/**
 * @class CompPrivateCreate
 * @description 创建私密房间组件，读取 ctrl_nums/ctrl_playercnt/ctrl_playMode/ctrl_friendhit 生成坦克大战规则
 * @category 私密房间视图
 */
@ViewClass()
export class CompPrivateCreate extends FGUICompPrivateCreate {
    /** 视图数据 */
    private _data: any | null = null;

    /**
     * @description 显示创建私密房间界面
     * @param data 视图数据
     */
    show(data?: any) {
        this._data = data;
        const strRule = sys.localStorage.getItem(LOCAL_KEY.PRIVATE_RULE);
        let rule: any = {};
        if (strRule && strRule !== "") {
            try {
                rule = JSON.parse(strRule) || {};
            } catch (error) {
                rule = {};
            }
        }
        this.initUI(rule);
    }

    /**
     * @description 初始化UI
     * @param rule 房间规则（兼容旧的 24 点规则字段）
     */
    initUI(rule: any): void {
        const teamMode = String(rule.teamMode || "1v1") as TeamMode;
        const modePage = teamMode === "3v3" ? "3" : (teamMode === "2v2" || teamMode === "2v2v2" ? "2" : "1");
        this.ctrl_playMode.selectedPage = modePage;

        const playNum = Number(rule.playNum);
        const numsPage = playNum === 5 ? "5" : playNum === PLAY_NUM_7 ? NUMS_PAGE_7 : playNum === PLAY_NUM_UNLIMITED ? "999" : "3";
        this.ctrl_nums.selectedPage = numsPage;

        let playerCnt = Number(rule.playerCnt);
        if (!Number.isFinite(playerCnt) || playerCnt <= 0) {
            playerCnt = teamMode === "3v3" || teamMode === "2v2v2" ? 6 : teamMode === "2v2" ? 4 : 2;
        }
        const allowed = this.allowedPlayerCounts(modePage);
        if (!allowed.includes(playerCnt)) {
            playerCnt = allowed[0];
        }
        this.ctrl_playercnt.selectedPage = `${playerCnt}`;

        const ff = rule.friendlyFire === 0 || rule.friendlyFire === false || rule.friendlyFire === "0" ? "0" : "1";
        this.ctrl_friendhit.selectedPage = ff;
        this.applyModeConstraints();
    }

    /** 当前模式允许的人数选项 */
    private allowedPlayerCounts(modePage: string): number[] {
        if (modePage === "2") {
            return [4, 6];
        }
        if (modePage === "3") {
            return [6];
        }
        return [2, 3, 4, 6];
    }

    /** 模式切换后约束人数：3v3 强制 6 人；2v2 只允许 4/6 人，非法时默认 4 人 */
    private applyModeConstraints(): void {
        const modePage = this.ctrl_playMode.selectedPage;
        const allowed = this.allowedPlayerCounts(modePage);
        const cur = Number(this.ctrl_playercnt.selectedPage);
        if (!allowed.includes(cur)) {
            const def = modePage === "2" ? 4 : modePage === "3" ? 6 : 2;
            this.ctrl_playercnt.selectedPage = `${def}`;
        }
    }

    /** 局数按钮 */
    onBtnJu3(): void {
        this.ctrl_nums.selectedPage = "3";
    }

    onBtnJu5(): void {
        this.ctrl_nums.selectedPage = "5";
    }

    onBtnJu7(): void {
        this.ctrl_nums.selectedPage = NUMS_PAGE_7;
    }

    onBtnJu0(): void {
        this.ctrl_nums.selectedPage = "999";
    }

    /** 人数按钮（沿用 FGUI 里旧命名的按钮字段：DIFFICULTY0~3 对应 2/3/4/6 人） */
    onBtnDifficulty0(): void {
        this.ctrl_playercnt.selectedPage = "2";
    }

    onBtnDifficulty1(): void {
        this.ctrl_playercnt.selectedPage = "3";
    }

    onBtnDifficulty2(): void {
        this.ctrl_playercnt.selectedPage = "4";
    }

    onBtnDifficulty3(): void {
        this.ctrl_playercnt.selectedPage = "6";
    }

    /** 模式按钮：1v1 / 2v2 / 3v3 */
    onBtnMode0(): void {
        this.ctrl_playMode.selectedPage = "1";
        this.applyModeConstraints();
    }

    onBtnMode1(): void {
        this.ctrl_playMode.selectedPage = "2";
        this.applyModeConstraints();
    }

    onBtnMode2(): void {
        // FGUI 里 3V3 按钮的 page 绑定误写成 2V2，这里强制切到 3v3 并默认 6 人
        this.ctrl_playMode.selectedPage = "3";
        this.applyModeConstraints();
    }

    /** 友方伤害按钮：0=开启，1=关闭（FGUI 控制器名 1/0） */
    onBtnQuestions0(): void {
        this.ctrl_friendhit.selectedPage = "1";
    }

    onBtnQuestions1(): void {
        this.ctrl_friendhit.selectedPage = "0";
    }

    /**
     * @description 关闭按钮点击事件
     */
    onBtnClose(): void {
        CompPrivateCreate.hideView();
    }

    /**
     * @description 创建房间按钮点击事件
     */
    onBtnCreate(): void {
        const modePage = this.ctrl_playMode.selectedPage;
        let playerCnt = Number(this.ctrl_playercnt.selectedPage);
        const allowed = this.allowedPlayerCounts(modePage);
        if (!allowed.includes(playerCnt)) {
            playerCnt = modePage === "2" ? 4 : modePage === "3" ? 6 : 2;
            this.ctrl_playercnt.selectedPage = `${playerCnt}`;
        }

        let teamMode: TeamMode;
        if (modePage === "1") {
            teamMode = "1v1";
        } else if (modePage === "3") {
            teamMode = "3v3";
            playerCnt = 6;
        } else {
            // 2v2 模式选 6 人即为 2v2v2
            teamMode = playerCnt === 6 ? "2v2v2" : "2v2";
        }

        const numsPage = this.ctrl_nums.selectedPage;
        let playNum = Number(numsPage);
        if (numsPage === NUMS_PAGE_7) {
            playNum = PLAY_NUM_7;
        }
        if (playNum !== 3 && playNum !== 5 && playNum !== PLAY_NUM_7 && playNum !== PLAY_NUM_UNLIMITED) {
            playNum = 3;
        }
        const friendlyFire = Number(this.ctrl_friendhit.selectedPage) === 1 ? 1 : 0;

        const gameRule = {
            teamMode,
            playerCnt,
            playNum,
            bulletCount: DEFAULT_BULLET_COUNT,
            friendlyFire,
        };
        const func = (result: any) => {
            if (result && result.code == 1) {
                ConnectGameSvr.instance.connectGame(result, (b: boolean) => {
                    if (b) {
                        this._data && this._data.changeToGameScene && this._data.changeToGameScene();
                    }
                });
            } else if (result && result.code == 0 && result.gameid > 0) {
                PopMessageView.showView({
                    content: "您已在游戏中,是否返回",
                    type: ENUM_POP_MESSAGE_TYPE.NUM2,
                    sureBack: () => {
                        ConnectGameSvr.instance.connectGame(result, (b: boolean) => {
                            if (b) {
                                this._data && this._data.changeToGameScene && this._data.changeToGameScene();
                            }
                        });
                    },
                });
            } else {
                const msg = result && result.msg ? result.msg : "未知错误";
                TipsView.showView({ content: msg });
            }
        };

        const strRule = JSON.stringify(gameRule);
        sys.localStorage.setItem(LOCAL_KEY.PRIVATE_RULE, strRule);
        const reqData = { gameid: MAIN_GAME_ID, rule: strRule };
        LobbySocketManager.instance.sendToServer(SprotoCreatePrivateRoom, reqData, func);
    }
}
fgui.UIObjectFactory.setExtension(CompPrivateCreate.URL, CompPrivateCreate);
