/**
 * @file CompStepWaitting.ts
 * @description 游戏区等待组件：按房间/模式/队伍展示等待头像列表
 * @category 游戏 20001 / 等待界面
 */

import FGUICompStepWaitting from "@fgui/game20001/FGUICompStepWaitting";
import * as fgui from "fairygui-cc";
import { ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { PlayerInfo } from "../../../../../../types/protocol/game20001/s2c";
import { CompWaittingHead, WaittingHeadClick, WaittingHeadData } from "./CompWaittingHead";
import { CompWaittingPlayer1 } from "./CompWaittingPlayer1";
import { CompWaittingPlayer2 } from "./CompWaittingPlayer2";

/** 服务端 PLAYER_STATUS 常量（只读使用，避免依赖服务端 config） */
const PLAYER_STATUS_LOADING = 1;
const PLAYER_STATUS_OFFLINE = 2;
const PLAYER_STATUS_READY = 5;

/**
 * @class CompStepWaitting
 * @description 等待阶段组件：1v1/匹配展示 UI_COMP_ALL；队伍模式展示 UI_COMP_TEAM_0~2
 * @category 游戏 20001 / 等待界面
 */
@ViewClass()
export class CompStepWaitting extends FGUICompStepWaitting {
    /** 换队回调（点击空位时触发） */
    private _changeTeamHandler: ((team: number) => void) | null = null;

    /** 设置换队回调 */
    setChangeTeamHandler(handler: ((team: number) => void) | null): void {
        this._changeTeamHandler = handler;
    }

    /** 刷新整个等待界面 */
    refresh(): void {
        const dc = DataCenter.instance;
        const roomInfo = dc.gameRoomInfo;
        const isPrivate = !!roomInfo || (dc.shortRoomid || 0) > 0;
        const rule = this.parseRule(roomInfo && roomInfo.rule);
        const teamMode = isPrivate ? String(rule.teamMode || "1v1") : "1v1";
        const modeIndex = this.resolveGameMode(teamMode);

        this.ctrl_roommode.selectedIndex = isPrivate ? 1 : 0;
        this.ctrl_gamemode.selectedIndex = modeIndex;

        const slots = this.buildSlots();
        if (modeIndex === 0) {
            const all = this.UI_COMP_ALL as unknown as CompWaittingPlayer1;
            all && all.setSlots(slots);
            return;
        }

        const teamCount = teamMode === "2v2v2" ? 3 : 2;
        const teamSize = teamMode === "3v3" ? 3 : 2;
        const panels: CompWaittingPlayer2[] = [
            this.UI_COMP_TEAM_0 as unknown as CompWaittingPlayer2,
            this.UI_COMP_TEAM_1 as unknown as CompWaittingPlayer2,
            this.UI_COMP_TEAM_2 as unknown as CompWaittingPlayer2,
        ];
        for (let team = 0; team < panels.length; team++) {
            const panel = panels[team];
            if (!panel) {
                continue;
            }
            if (team >= teamCount) {
                panel.setTeam(team, []);
                continue;
            }
            const teamSlots = slots.filter((s) => s.team === team).slice(0, teamSize);
            while (teamSlots.length < teamSize) {
                teamSlots.push(this.makeEmptySlot(team));
            }
            panel.setTeam(team, teamSlots, this.onHeadClick.bind(this));
        }
    }

    /** 解析私人房规则 JSON */
    private parseRule(ruleStr?: string): any {
        if (!ruleStr) {
            return {};
        }
        try {
            return JSON.parse(ruleStr) || {};
        } catch (error) {
            return {};
        }
    }

    /** teamMode -> CompStepWaitting.ctrl_gamemode 页面索引：0=1v1，1=2v2/3v3，2=2v2v2 */
    private resolveGameMode(teamMode: string): number {
        if (teamMode === "2v2v2") {
            return 2;
        }
        if (teamMode === "2v2" || teamMode === "3v3") {
            return 1;
        }
        return 0;
    }

    /** 组装当前玩家/座位展示数据（按 seat 升序） */
    private buildSlots(): WaittingHeadData[] {
        const dc = DataCenter.instance;
        const list: PlayerInfo[] = [];
        dc.gamePlayerInfos.forEach((info) => list.push(info));
        list.sort((a, b) => (a.seat || 0) - (b.seat || 0));

        const readySeats = new Set<number>((dc.gameReadyStatus && dc.gameReadyStatus.readySeats) || []);
        const owner = dc.gameRoomInfo ? dc.gameRoomInfo.owner : 0;
        const teamMap = new Map<number, number>();
        if (dc.gameTeamInfo && Array.isArray(dc.gameTeamInfo.seats)) {
            for (const s of dc.gameTeamInfo.seats) {
                teamMap.set(s.seat, s.team);
            }
        }

        return list.map((info) => {
            const seat = Number(info.seat) || 0;
            const userid = Number(info.userid) || 0;
            const self = userid === dc.userid && userid !== 0;
            const loaded = readySeats.has(seat) || userid === dc.userid ||
                (info.status !== PLAYER_STATUS_LOADING && info.status !== PLAYER_STATUS_OFFLINE);
            let team = teamMap.get(seat);
            if (team === undefined) {
                team = typeof info.team === "number" ? info.team : Math.max(0, seat - 1);
            }
            return {
                seat,
                userid,
                nickname: info.nickname || `座位${seat}`,
                headurl: info.headurl || (self ? (dc.userData && dc.userData.headurl) || dc.headurl : ""),
                team,
                status: loaded ? 0 : 1,
                ready: userid !== owner && (readySeats.has(seat) || info.status === PLAYER_STATUS_READY),
                self,
            };
        });
    }

    /** 队伍空位：ctrl_status=2 点击换座 */
    private makeEmptySlot(team: number): WaittingHeadData {
        return {
            seat: 0,
            userid: 0,
            nickname: "",
            headurl: "",
            team,
            status: 2,
            ready: false,
            self: false,
            empty: true,
        };
    }

    /** 点击头像：仅队伍模式的空位触发换队 */
    private onHeadClick(slot: WaittingHeadData): void {
        if (!slot || !slot.empty) {
            return;
        }
        if (this._changeTeamHandler) {
            this._changeTeamHandler(slot.team);
        }
    }
}
fgui.UIObjectFactory.setExtension(CompStepWaitting.URL, CompStepWaitting);
