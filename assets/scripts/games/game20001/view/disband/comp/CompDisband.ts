/**
 * @file CompDisband.ts
 * @description 解散投票主组件：发起人信息、倒计时、投票列表与同意/拒绝操作
 * @category 游戏 20001 / 投票解散
 */

import FGUICompDisband from "@fgui/game20001/FGUICompDisband";
import * as fgui from "fairygui-cc";
import { Color } from "cc";
import { ViewClass } from "@frameworks/Framework";
import { DataCenter } from "@datacenter/Datacenter";
import { Logger, TruncateString } from "@frameworks/utils/Utils";
import { GamePrivateRoom } from "@modules/GamePrivateRoom";
import { TipsView } from "@view/common/TipsView";
import {
    PlayerInfo,
    VotedisbandresultRequest,
    VotedisbandstartRequest,
    VotedisbandupdateRequest,
    VoteInfo,
} from "../../../../../../types/protocol/game20001/s2c";
import { DisbandVoteView } from "../DisbandVoteView";
import { CompVoteInfo } from "./CompVoteInfo";

/**
 * @class CompDisband
 * @description 好友房解散投票界面逻辑
 * @category 游戏 20001 / 投票解散
 */
@ViewClass()
export class CompDisband extends FGUICompDisband {
    private _voteId = 0;
    private _initiator = 0;
    private _currentVotes: VoteInfo[] = [];
    private _timeLeft = 0;
    private _voting = false;
    private _onTimer: (() => void) | null = null;

    protected onConstruct(): void {
        super.onConstruct();
        this.UI_LV_VOTE_INFO.itemRenderer = this.renderVote.bind(this);
    }

    protected onDestroy(): void {
        this.stopCountdown();
        super.onDestroy();
    }

    /**
     * @method show
     * @description 处理投票解散开始
     * @param data 服务端 voteDisbandStart 数据
     */
    public show(data?: VotedisbandstartRequest): void {
        if (!data) {
            return;
        }
        this._voteId = Number(data.voteId) || 0;
        this._initiator = Number(data.initiator) || 0;
        this._currentVotes = [];
        this._voting = false;
        this.UI_LV_VOTE_INFO.numItems = 0;

        this._timeLeft = this.normalizeTimeLeft(data.timeLeft);
        this.updateCountdown();

        const info = this.findPlayerInfo(this._initiator);
        const nickname = info?.nickname || String(this._initiator);
        this.UI_TXT_DISBAN.text = `玩家${TruncateString(nickname, 8)}发起解散房间`;

        if (this._initiator === DataCenter.instance.userid) {
            this.ctrl_btn.selectedIndex = 1;
            this.UI_TXT_MSG.text = "您已发起解散";
        } else {
            this.ctrl_btn.selectedIndex = 0;
        }
        this.startCountdown();
        Logger.log("CompDisband: 投票解散开始", "voteId=", this._voteId, "initiator=", this._initiator);
    }

    /**
     * @method updateVote
     * @description 处理投票状态更新
     * @param data 服务端 voteDisbandUpdate 数据
     */
    public updateVote(data?: VotedisbandupdateRequest): void {
        if (!data) {
            return;
        }
        this._voteId = Number(data.voteId) || this._voteId;
        this._currentVotes = this.orderVotes(data.votes || []);
        this.UI_LV_VOTE_INFO.numItems = 0;
        this.UI_LV_VOTE_INFO.numItems = this._currentVotes.length;
        this._timeLeft = this.normalizeTimeLeft(data.timeLeft);
        this.updateCountdown();
        this.updateSelfState();
        Logger.log("CompDisband: 投票更新", "agree=", data.agreeCount, "refuse=", data.refuseCount, "left=", this._timeLeft);
    }

    /**
     * @method showResult
     * @description 处理投票解散结果，并延迟关闭投票界面
     * @param data 服务端 voteDisbandResult 数据
     */
    public showResult(data?: VotedisbandresultRequest): void {
        if (!data) {
            return;
        }
        const voteId = Number(data.voteId) || this._voteId;
        this.stopCountdown();
        if (Array.isArray(data.votes) && data.votes.length > 0) {
            this._currentVotes = this.orderVotes(data.votes);
            this.UI_LV_VOTE_INFO.numItems = 0;
            this.UI_LV_VOTE_INFO.numItems = this._currentVotes.length;
        }
        this.ctrl_btn.selectedIndex = 1;
        TipsView.showView({ content: data.reason || (data.result === 1 ? "投票通过，房间解散" : "投票未通过") });
        Logger.log("CompDisband: 投票结果", "result=", data.result, "reason=", data.reason);
        this.scheduleOnce(() => {
            if (this._voteId === voteId) {
                DisbandVoteView.hideView();
            }
        }, 1);
    }

    /** 点击同意 */
    onBtnAgree(): void {
        void this.sendVote(1);
    }

    /** 点击拒绝 */
    onBtnRefuse(): void {
        void this.sendVote(0);
    }

    /**
     * @method sendVote
     * @description 发送投票响应
     * @param agree 1=同意，0=拒绝
     */
    private async sendVote(agree: number): Promise<void> {
        if (this._voting || this._voteId <= 0) {
            return;
        }
        this._voting = true;
        try {
            const res = await GamePrivateRoom.instance.voteDisbandResponse(this._voteId, agree);
            Logger.log("CompDisband: 投票响应", agree, res && (res as any).code, res && (res as any).msg);
            if (!res || (res as any).code !== 1) {
                TipsView.showView({ content: (res as any)?.msg || "投票失败" });
            }
        } catch (error: any) {
            Logger.warn("CompDisband: 投票响应失败", error && error.message ? error.message : error);
        } finally {
            this._voting = false;
        }
    }

    /**
     * @method renderVote
     * @description 渲染投票列表项
     */
    private renderVote(index: number, item: fgui.GObject): void {
        const data = this._currentVotes[index];
        const row = item as unknown as CompVoteInfo;
        if (data) {
            row?.setData(data, this._initiator);
        }
    }

    /** 更新自己是否已投票及按钮可用状态 */
    private updateSelfState(): void {
        const selfVote = this._currentVotes.find((vote) => vote.userid === DataCenter.instance.userid);
        if (selfVote) {
            this.ctrl_btn.selectedIndex = 1;
            if (this._initiator === selfVote.userid) {
                this.UI_TXT_MSG.text = "您已发起解散";
            } else if (selfVote.vote === 1) {
                this.UI_TXT_MSG.text = "您已同意";
            } else if (selfVote.vote === 0) {
                this.UI_TXT_MSG.text = "您已拒绝";
            } else {
                this.UI_TXT_MSG.text = "等待确认";
            }
            return;
        }
        if (this._initiator === DataCenter.instance.userid) {
            this.ctrl_btn.selectedIndex = 1;
            this.UI_TXT_MSG.text = "您已发起解散";
        } else {
            this.ctrl_btn.selectedIndex = 0;
        }
    }

    /** 按座位顺序排列投票列表；找不到座位信息时保留服务端原顺序 */
    private orderVotes(votes: VoteInfo[]): VoteInfo[] {
        const voteByUserid = new Map<number, number>();
        for (const vote of votes) {
            voteByUserid.set(vote.userid, vote.vote);
        }
        const ordered: VoteInfo[] = [];
        const infos = Array.from(DataCenter.instance.gamePlayerInfos.values())
            .filter((info) => !!info && voteByUserid.has(info.userid))
            .sort((a, b) => (a.seat || 0) - (b.seat || 0));
        for (const info of infos) {
            ordered.push({ userid: info.userid, vote: voteByUserid.get(info.userid) ?? -1 });
            voteByUserid.delete(info.userid);
        }
        for (const vote of votes) {
            if (voteByUserid.has(vote.userid)) {
                ordered.push(vote);
                voteByUserid.delete(vote.userid);
            }
        }
        return ordered;
    }

    /** 查找房间玩家信息 */
    private findPlayerInfo(userid: number): PlayerInfo | null {
        for (const info of DataCenter.instance.gamePlayerInfos.values()) {
            if (info && info.userid === userid) {
                return info;
            }
        }
        return null;
    }

    /** start 的 timeLeft 是绝对时间戳，update 的 timeLeft 是剩余秒数；统一为剩余秒数 */
    private normalizeTimeLeft(timeLeft: number): number {
        const value = Number(timeLeft) || 0;
        if (value > 1_000_000_000) {
            return Math.max(0, value - Math.floor(Date.now() / 1000));
        }
        return Math.max(0, value);
    }

    /** 启动每秒倒计时 */
    private startCountdown(): void {
        this.stopCountdown();
        this._onTimer = () => {
            this._timeLeft = Math.max(0, this._timeLeft - 1);
            this.updateCountdown();
            if (this._timeLeft <= 0) {
                this.stopCountdown();
            }
        };
        this.schedule(this._onTimer, 1);
    }

    /** 停止倒计时 */
    private stopCountdown(): void {
        if (this._onTimer) {
            this.unschedule(this._onTimer);
            this._onTimer = null;
        }
    }

    /** 刷新倒计时文本 */
    private updateCountdown(): void {
        if (!this.UI_TXT_LEFT_TIME) {
            return;
        }
        this.UI_TXT_LEFT_TIME.text = `${this._timeLeft}`;
        this.UI_TXT_LEFT_TIME.color = this._timeLeft <= 10 ? new Color(255, 0, 0, 255) : new Color(255, 255, 255, 255);
    }
}
fgui.UIObjectFactory.setExtension(CompDisband.URL, CompDisband);
