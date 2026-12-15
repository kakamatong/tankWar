/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompPage extends fgui.GComponent {

	public UI_COMP_LINE_0:fgui.GComponent;
	public UI_COMP_LINE_1:fgui.GComponent;
	public UI_COMP_LINE_2:fgui.GComponent;
	public UI_COMP_LINE_3:fgui.GComponent;
	public UI_COMP_LINE_4:fgui.GComponent;
	public UI_COMP_LINE_5:fgui.GComponent;
	public UI_COMP_LINE_6:fgui.GComponent;
	public UI_COMP_LINE_7:fgui.GComponent;
	public UI_COMP_LINE_8:fgui.GComponent;
	public UI_COMP_LINE_9:fgui.GComponent;
	public UI_COMP_LINE_10:fgui.GComponent;
	public UI_COMP_LINE_11:fgui.GComponent;
	public UI_COMP_LINE_12:fgui.GComponent;
	public UI_COMP_LINE_13:fgui.GComponent;
	public UI_COMP_LINE_14:fgui.GComponent;
	public UI_COMP_LINE_15:fgui.GComponent;
	public UI_COMP_LINE_16:fgui.GComponent;
	public UI_COMP_LINE_17:fgui.GComponent;
	public UI_COMP_LINE_18:fgui.GComponent;
	public UI_COMP_LINE_19:fgui.GComponent;
	public static URL:string = "ui://m52rjp09dnm51o";

	public static packageName:string = "lobbyBg";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompPage.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("lobbyBg", "CompPage") as FGUICompPage;

			view.makeFullScreen();
			FGUICompPage.instance = view;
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
		FGUICompPage.instance = null;
	}
	public static hideView():void {
		FGUICompPage.instance && FGUICompPage.instance.dispose();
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

	public static createInstance():FGUICompPage {
		return <FGUICompPage>(fgui.UIPackage.createObject("lobbyBg", "CompPage"));
	}

	protected onConstruct():void {
		this.UI_COMP_LINE_0 = <fgui.GComponent>(this.getChildAt(0));
		this.UI_COMP_LINE_1 = <fgui.GComponent>(this.getChildAt(1));
		this.UI_COMP_LINE_2 = <fgui.GComponent>(this.getChildAt(2));
		this.UI_COMP_LINE_3 = <fgui.GComponent>(this.getChildAt(3));
		this.UI_COMP_LINE_4 = <fgui.GComponent>(this.getChildAt(4));
		this.UI_COMP_LINE_5 = <fgui.GComponent>(this.getChildAt(5));
		this.UI_COMP_LINE_6 = <fgui.GComponent>(this.getChildAt(6));
		this.UI_COMP_LINE_7 = <fgui.GComponent>(this.getChildAt(7));
		this.UI_COMP_LINE_8 = <fgui.GComponent>(this.getChildAt(8));
		this.UI_COMP_LINE_9 = <fgui.GComponent>(this.getChildAt(9));
		this.UI_COMP_LINE_10 = <fgui.GComponent>(this.getChildAt(10));
		this.UI_COMP_LINE_11 = <fgui.GComponent>(this.getChildAt(11));
		this.UI_COMP_LINE_12 = <fgui.GComponent>(this.getChildAt(12));
		this.UI_COMP_LINE_13 = <fgui.GComponent>(this.getChildAt(13));
		this.UI_COMP_LINE_14 = <fgui.GComponent>(this.getChildAt(14));
		this.UI_COMP_LINE_15 = <fgui.GComponent>(this.getChildAt(15));
		this.UI_COMP_LINE_16 = <fgui.GComponent>(this.getChildAt(16));
		this.UI_COMP_LINE_17 = <fgui.GComponent>(this.getChildAt(17));
		this.UI_COMP_LINE_18 = <fgui.GComponent>(this.getChildAt(18));
		this.UI_COMP_LINE_19 = <fgui.GComponent>(this.getChildAt(19));
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
}
fgui.UIObjectFactory.setExtension(FGUICompPage.URL, FGUICompPage);