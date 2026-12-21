/** This is an automatically generated class by FairyGUI. Please do not modify it. **/

import { assetManager, AssetManager } from "cc";
import * as fgui from "fairygui-cc";

import { PackageManager } from "@frameworks/PackageManager";
import { Logger } from "@frameworks/utils/Utils";

export default class FGUICompPrivateCreate extends fgui.GComponent {

	public ctrl_nums:fgui.Controller;
	public ctrl_playercnt:fgui.Controller;
	public ctrl_playMode:fgui.Controller;
	public ctrl_friendhit:fgui.Controller;
	public UI_BTN_CREATE:fgui.GButton;
	public UI_BTN_JU3:fgui.GButton;
	public UI_BTN_JU5:fgui.GButton;
	public UI_BTN_JU7:fgui.GButton;
	public UI_BTN_JU0:fgui.GButton;
	public UI_BTN_DIFFICULTY0:fgui.GButton;
	public UI_BTN_DIFFICULTY1:fgui.GButton;
	public UI_BTN_DIFFICULTY2:fgui.GButton;
	public UI_BTN_DIFFICULTY3:fgui.GButton;
	public UI_BTN_MODE0:fgui.GButton;
	public UI_BTN_MODE1:fgui.GButton;
	public UI_BTN_MODE2:fgui.GButton;
	public UI_BTN_QUESTIONS0:fgui.GButton;
	public UI_BTN_QUESTIONS1:fgui.GButton;
	public static URL:string = "ui://s0qy2rl1nomu1";

	public static packageName:string = "privateRoom";

	public static instance:any | null = null;

	public enableAnimation: boolean = false;

	public static showView(params?: any, callBack?: (b: boolean) => void): void {
		if (FGUICompPrivateCreate.instance) {
			console.log("allready show");
			callBack && callBack(false);
			return;
		}
		const createView = () => {
			const view = fgui.UIPackage.createObject("privateRoom", "CompPrivateCreate") as FGUICompPrivateCreate;

			view.makeFullScreen();
			FGUICompPrivateCreate.instance = view;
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
		FGUICompPrivateCreate.instance = null;
	}
	public static hideView():void {
		FGUICompPrivateCreate.instance && FGUICompPrivateCreate.instance.dispose();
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

	public static createInstance():FGUICompPrivateCreate {
		return <FGUICompPrivateCreate>(fgui.UIPackage.createObject("privateRoom", "CompPrivateCreate"));
	}

	protected onConstruct():void {
		this.ctrl_nums = this.getControllerAt(0);
		this.ctrl_playercnt = this.getControllerAt(1);
		this.ctrl_playMode = this.getControllerAt(2);
		this.ctrl_friendhit = this.getControllerAt(3);
		this.UI_BTN_CREATE = <fgui.GButton>(this.getChildAt(1));
		this.UI_BTN_CREATE.onClick(this.onBtnCreate, this);
		this.UI_BTN_JU3 = <fgui.GButton>(this.getChildAt(4));
		this.UI_BTN_JU3.onClick(this.onBtnJu3, this);
		this.UI_BTN_JU5 = <fgui.GButton>(this.getChildAt(5));
		this.UI_BTN_JU5.onClick(this.onBtnJu5, this);
		this.UI_BTN_JU7 = <fgui.GButton>(this.getChildAt(6));
		this.UI_BTN_JU7.onClick(this.onBtnJu7, this);
		this.UI_BTN_JU0 = <fgui.GButton>(this.getChildAt(7));
		this.UI_BTN_JU0.onClick(this.onBtnJu0, this);
		this.UI_BTN_DIFFICULTY0 = <fgui.GButton>(this.getChildAt(10));
		this.UI_BTN_DIFFICULTY0.onClick(this.onBtnDifficulty0, this);
		this.UI_BTN_DIFFICULTY1 = <fgui.GButton>(this.getChildAt(11));
		this.UI_BTN_DIFFICULTY1.onClick(this.onBtnDifficulty1, this);
		this.UI_BTN_DIFFICULTY2 = <fgui.GButton>(this.getChildAt(12));
		this.UI_BTN_DIFFICULTY2.onClick(this.onBtnDifficulty2, this);
		this.UI_BTN_DIFFICULTY3 = <fgui.GButton>(this.getChildAt(13));
		this.UI_BTN_DIFFICULTY3.onClick(this.onBtnDifficulty3, this);
		this.UI_BTN_MODE0 = <fgui.GButton>(this.getChildAt(16));
		this.UI_BTN_MODE0.onClick(this.onBtnMode0, this);
		this.UI_BTN_MODE1 = <fgui.GButton>(this.getChildAt(17));
		this.UI_BTN_MODE1.onClick(this.onBtnMode1, this);
		this.UI_BTN_MODE2 = <fgui.GButton>(this.getChildAt(18));
		this.UI_BTN_MODE2.onClick(this.onBtnMode2, this);
		this.UI_BTN_QUESTIONS0 = <fgui.GButton>(this.getChildAt(20));
		this.UI_BTN_QUESTIONS0.onClick(this.onBtnQuestions0, this);
		this.UI_BTN_QUESTIONS1 = <fgui.GButton>(this.getChildAt(21));
		this.UI_BTN_QUESTIONS1.onClick(this.onBtnQuestions1, this);
		if (this.enableAnimation) this.enterAnimation();
	}
	scheduleOnce(callback: () => void, delay: number):void{};
	unscheduleAllCallbacks():void{};
	unschedule(callback: () => void):void{};
	schedule(callback: () => void, interval: number):void{};
	onBtnCreate():void{};
	onBtnJu3():void{};
	onBtnJu5():void{};
	onBtnJu7():void{};
	onBtnJu0():void{};
	onBtnDifficulty0():void{};
	onBtnDifficulty1():void{};
	onBtnDifficulty2():void{};
	onBtnDifficulty3():void{};
	onBtnMode0():void{};
	onBtnMode1():void{};
	onBtnMode2():void{};
	onBtnQuestions0():void{};
	onBtnQuestions1():void{};
}
fgui.UIObjectFactory.setExtension(FGUICompPrivateCreate.URL, FGUICompPrivateCreate);