/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";
import FGUICompRankHead from "./FGUICompRankHead";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompRankItem extends fgui.GComponent {

	public UI_COMP_RANK:FGUICompRankHead;
	public UI_TXT_SCORE:fgui.GTextField;
	public UI_TXT_LEVEL:fgui.GTextField;
	public UI_TXT_RANK:fgui.GTextField;
	public static URL:string = "ui://gv22rev3sz0w1e";

	public static packageName:string = "lobby";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompRankItem.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("lobby", "CompRankItem") as FGUICompRankItem;

			view.makeFullScreen();
			FGUICompRankItem.instance = view;
			fgui.GRoot.inst.addChild(view);
			view.show && view.show(params);
			callBack && callBack(true);
		};

		if (PackageManager.instance.hasPackage("fgui", this.packageName)) {
			createView();
			return;
		}

		PackageManager.instance
			.loadPackage("fgui", this.packageName)
			.then(() => {
				createView();
			})
			.catch((error) => {
				Logger.error("showView error", error);
				callBack && callBack(false);
				return;
			});
	}

	protected onDestroy():void {
		super.onDestroy();
		FGUICompRankItem.instance = null;
	}
	public static hideView():void {
		FGUICompRankItem.instance && FGUICompRankItem.instance.dispose();
	}

	show(data?:any):void{};

	enterAnimation(): void {
		fgui.GTween.to2(0, 0, 1, 1, 0.3)
		    .setTarget(this)
		    .setEase(fgui.EaseType.BackOut)
		    .onUpdate((tween) => {
		        this.setScale(tween.value.x, tween.value.y);
		    });
	}

	hideAnimation(onComplete?: () => void): void {
		fgui.GTween.to2(1, 1, 0, 0, 0.3)
		    .setTarget(this)
		    .setEase(fgui.EaseType.BackIn)
		    .onUpdate((tween) => {
		        this.setScale(tween.value.x, tween.value.y);
		    })
		    .onComplete(() => {
		        onComplete && onComplete();
		    });
	}

	public static createInstance():FGUICompRankItem {
		return <FGUICompRankItem>(fgui.UIPackage.createObject("lobby", "CompRankItem"));
	}

	protected onConstruct():void {
		this.UI_COMP_RANK = <FGUICompRankHead>(this.getChildAt(0));
		this.UI_TXT_SCORE = <fgui.GTextField>(this.getChildAt(1));
		this.UI_TXT_LEVEL = <fgui.GTextField>(this.getChildAt(2));
		this.UI_TXT_RANK = <fgui.GTextField>(this.getChildAt(3));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
}
fgui.UIObjectFactory.setExtension(FGUICompRankItem.URL, FGUICompRankItem);