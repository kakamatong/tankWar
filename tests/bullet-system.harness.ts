/**
 * @file bullet-system.harness.ts
 * @description 无引擎夹具：验证子弹系统的开火上限、冷却、反射、回弹销毁、生命与命中。
 *              用 esbuild 打包后直接跑 node，不依赖 Cocos/FGUI。
 */
import * as assert from "node:assert/strict";
import { WallMap, WallStyle } from "../assets/scripts/games/game20001/map/WallMap";
import { BulletHit, BulletParams, BulletSystem, CombatTank, FrameInput } from "../assets/scripts/games/game20001/battle/BulletSystem";

const DT = 1 / 30;

function params(over: Partial<BulletParams> = {}): BulletParams {
    return {
        speed: 900,
        maxActive: 5,
        cooldownMs: 400,
        lifeMs: 2000,
        maxBounces: 3,
        friendlyFire: true,
        ...over,
    };
}

function tank(over: Partial<CombatTank> = {}): CombatTank {
    const seat = over.seat ?? 1;
    return { seat, team: Math.max(0, seat - 1), x: 720, y: 360, heading: 0, halfWidth: 22, halfHeight: 40, ...over };
}

function input(seat: number, buttons: number): FrameInput {
    return { seat, buttons, aim: 0 };
}

// 1. 同时在场最多 5 枚
{
    const sys = new BulletSystem();
    const p = params({ cooldownMs: 0, maxActive: 5, lifeMs: 10000 });
    for (let i = 0; i < 10; i++) {
        sys.step(null, [tank()], [input(1, 0x01)], p, DT);
    }
    assert.equal(sys.bullets.length, 5, "同时在场应封顶 5 枚");
}

// 2. 冷却 400ms：13 帧内只能打 2 发
{
    const sys = new BulletSystem();
    const p = params({ maxActive: 10, cooldownMs: 400, lifeMs: 10000 });
    for (let i = 0; i < 13; i++) {
        sys.step(null, [tank()], [input(1, 0x01)], p, DT);
    }
    assert.equal(sys.bullets.length, 2, "400ms 冷却下第 13 帧应只有 2 发");
}

// 3. 直线撞右墙后方向翻转
{
    const map = WallMap.createBorder();
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 10000, maxBounces: 3, friendlyFire: false });
    sys.step(map, [tank()], [input(1, 0x01)], p, DT);
    let bounced = false;
    for (let i = 0; i < 30; i++) {
        sys.step(map, [tank()], [], p, DT);
        if (sys.bullets.length > 0 && sys.bullets[0].dx < -0.9) {
            bounced = true;
        }
    }
    assert.equal(bounced, true, "撞右墙后 dx 应变成 -1");
}

// 4. 回弹次数封顶：最多看到 3 次，随后销毁
{
    const map = WallMap.createBorder();
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 20000, maxBounces: 3, friendlyFire: false });
    sys.step(map, [tank()], [input(1, 0x01)], p, DT);
    let maxSeen = 0;
    for (let i = 0; i < 260; i++) {
        sys.step(map, [tank()], [], p, DT);
        for (const b of sys.bullets) {
            maxSeen = Math.max(maxSeen, b.bounces);
        }
        if (sys.bullets.length === 0) {
            break;
        }
    }
    assert.equal(maxSeen, 3, "回弹次数最多应看到 3 次");
    assert.equal(sys.bullets.length, 0, "超过回弹上限后应销毁");
}

// 5. 2 秒生命销毁
{
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 2000 });
    sys.step(null, [tank()], [input(1, 0x01)], p, DT);
    assert.equal(sys.bullets.length, 1, "第一帧应打出一发");
    for (let i = 0; i < 58; i++) {
        sys.step(null, [tank()], [], p, DT);
    }
    assert.equal(sys.bullets.length, 1, "59 帧时还没到 2 秒");
    sys.step(null, [tank()], [], p, DT);
    assert.equal(sys.bullets.length, 0, "60 帧（2 秒）时应销毁");
}

// 6. 命中坦克后销毁并腾出名额
{
    const shooter = tank({ seat: 1, x: 400, y: 360, heading: 0 });
    const enemy = tank({ seat: 2, x: 560, y: 360, heading: 0 });
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 5000 });
    const hits: BulletHit[] = [];
    hits.push(...sys.step(null, [shooter, enemy], [input(1, 0x01)], p, DT));
    for (let i = 0; i < 6 && sys.bullets.length > 0; i++) {
        hits.push(...sys.step(null, [shooter, enemy], [], p, DT));
    }
    assert.equal(sys.bullets.length, 0, "击中坦克后子弹应销毁");
    assert.equal(hits.length, 1, "应产生一次命中事件");
    assert.equal(hits[0].targetSeat, 2, "命中事件目标应是 seat2");
    assert.equal(sys.countByOwner(1), 0, "销毁后应腾出名额");
}

// 7. 撞墙不腾名额，回弹后仍算在场
{
    const map = WallMap.createBorder();
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 10000, maxBounces: 3, friendlyFire: false });
    sys.step(map, [tank()], [input(1, 0x01)], p, DT);
    for (let i = 0; i < 30; i++) {
        sys.step(map, [tank()], [], p, DT);
    }
    assert.equal(sys.countByOwner(1), 1, "回弹不销毁时名额仍被占用");
}

// 8. 友伤关闭：同队/自己子弹穿透友方
{
    const shooter = tank({ seat: 1, team: 0, x: 400, y: 360, heading: 0 });
    const friend = tank({ seat: 2, team: 0, x: 560, y: 360, heading: 0 });
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 5000, friendlyFire: false });
    const hits: BulletHit[] = [];
    hits.push(...sys.step(null, [shooter, friend], [input(1, 0x01)], p, DT));
    for (let i = 0; i < 6; i++) {
        hits.push(...sys.step(null, [shooter, friend], [], p, DT));
    }
    assert.equal(hits.length, 0, "友伤关闭时不应命中同队");
    assert.equal(sys.bullets.length, 1, "子弹应穿过同队继续飞");
}

// 9. 友伤开启：同队也能命中
{
    const shooter = tank({ seat: 1, team: 0, x: 400, y: 360, heading: 0 });
    const friend = tank({ seat: 2, team: 0, x: 560, y: 360, heading: 0 });
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 5000, friendlyFire: true });
    const hits: BulletHit[] = [];
    hits.push(...sys.step(null, [shooter, friend], [input(1, 0x01)], p, DT));
    for (let i = 0; i < 6 && sys.bullets.length > 0; i++) {
        hits.push(...sys.step(null, [shooter, friend], [], p, DT));
    }
    assert.equal(hits.length, 1, "友伤开启时同队应被命中");
    assert.equal(hits[0].targetSeat, 2, "命中目标应是队友");
}

// 10. 友伤关闭：不同队仍然命中
{
    const shooter = tank({ seat: 1, team: 0, x: 400, y: 360, heading: 0 });
    const enemy = tank({ seat: 2, team: 1, x: 560, y: 360, heading: 0 });
    const sys = new BulletSystem();
    const p = params({ maxActive: 5, cooldownMs: 0, lifeMs: 5000, friendlyFire: false });
    const hits: BulletHit[] = [];
    hits.push(...sys.step(null, [shooter, enemy], [input(1, 0x01)], p, DT));
    for (let i = 0; i < 6 && sys.bullets.length > 0; i++) {
        hits.push(...sys.step(null, [shooter, enemy], [], p, DT));
    }
    assert.equal(hits.length, 1, "友伤关闭时不同队应被命中");
    assert.equal(hits[0].targetSeat, 2, "命中目标应是敌人");
}

console.log("BulletSystem harness: PASS");
