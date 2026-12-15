/**
 * @file CompLobbyBg.ts
 * @description 大厅背景入口组件：负责启动坦克队列滚动动画
 * @category 大厅背景
 */

import * as fgui from "fairygui-cc";
import FGUICompLobbyBg from "@fgui/lobbyBg/FGUICompLobbyBg";
import { PackageLoad, ViewClass } from "@frameworks/Framework";
import { FGUI_PACKAGE } from "@datacenter/PackageConfig";

/** CompPage 里 UI_COMP_LINE_0 ~ UI_COMP_LINE_19 共 20 条 */
const LINE_COUNT = 20;
/** 背景滚动速度（像素/秒） */
const LINE_SCROLL_SPEED = 30;
/** 定时刷新间隔，约 60Hz */
const TICK_INTERVAL = 1 / 60;
/** 单帧最大步进，切后台回来时不至于瞬移 */
const MAX_STEP_DT = 0.05;

/**
 * @class CompLobbyBg
 * @description 大厅背景入口，控制背景线条从下往上循环滚动
 * @category 大厅背景
 */
@PackageLoad([FGUI_PACKAGE.LOBBY_BG, FGUI_PACKAGE.TANK])
@ViewClass()
export class CompLobbyBg extends FGUICompLobbyBg {
    /** 背景页里的每条坦克 line */
    private _lines: fgui.GObject[] = [];
    /** 最上面一条 line 的初始 y */
    private _lineTopY = 0;
    /** 相邻 line 的间距 */
    private _lineGap = 120;
    /** 所有 line 的总跨度（间距 × 条数），用于出界后接回底部 */
    private _lineSpan = 0;
    /** 每帧滚动回调 */
    private _tick: ((dt?: number) => void) | null = null;

    onConstruct() {
        super.onConstruct();
        this.initPageAnimation();
    }

    /**
     * @method initPageAnimation
     * @description 收集 CompPage 下的 line 并启动从下往上的循环滚动
     * @private
     */
    private initPageAnimation(): void {
        const page = this.UI_COMP_PAGE;
        if (!page) {
            return;
        }

        this._lines = [];
        for (let i = 0; i < LINE_COUNT; i++) {
            const line = (page as any)["UI_COMP_LINE_" + i] as fgui.GObject | undefined;
            if (line) {
                this._lines.push(line);
            }
        }
        if (this._lines.length === 0) {
            return;
        }

        const ys = this._lines.map((line) => line.y).sort((a, b) => a - b);
        this._lineTopY = ys[0];
        this._lineGap = ys.length > 1 ? ys[1] - ys[0] : 120;
        this._lineSpan = this._lineGap * this._lines.length;

        this._tick = (dt?: number) => {
            const step = Math.min(dt ?? TICK_INTERVAL, MAX_STEP_DT) * LINE_SCROLL_SPEED;
            const wrapY = this._lineTopY - this._lineGap;
            for (const line of this._lines) {
                line.y -= step;
                // 完全移出顶部后，从底部接回，保持队列间距不变
                while (line.y < wrapY) {
                    line.y += this._lineSpan;
                }
            }
        };
        this.schedule(this._tick, TICK_INTERVAL);
    }

    protected onDestroy(): void {
        if (this._tick) {
            this.unschedule(this._tick);
            this._tick = null;
        }
        super.onDestroy();
    }
}
fgui.UIObjectFactory.setExtension(CompLobbyBg.URL, CompLobbyBg);
