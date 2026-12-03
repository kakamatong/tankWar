import { _decorator, Component, Node, Label, UITransform, Color, HorizontalTextAlignment, VerticalTextAlignment } from "cc";

const { ccclass } = _decorator;

/**
 * @class GameScene
 * @description 游戏场景入口（坦克大战 20001 骨架）
 *              当前只显示占位文本，后续在这里挂载坦克大战的渲染与帧同步客户端
 * @category 场景
 */
@ccclass("GameScene")
export class GameScene extends Component {
    start() {
        this.initView();
    }

    /**
     * @method initView
     * @description 创建占位文本，确认场景与脚本挂载正常
     * @private
     */
    initView() {
        const node = new Node("TankGamePlaceholder");
        node.setPosition(0, 0, 0);
        this.node.addChild(node);

        const transform = node.addComponent(UITransform);
        transform.setContentSize(900, 240);

        const label = node.addComponent(Label);
        label.string = "坦克大战 20001\n客户端骨架待接入";
        label.fontSize = 48;
        label.lineHeight = 64;
        label.color = Color.WHITE;
        label.horizontalAlign = HorizontalTextAlignment.CENTER;
        label.verticalAlign = VerticalTextAlignment.CENTER;
    }
}
