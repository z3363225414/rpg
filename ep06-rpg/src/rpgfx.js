// EP06 第四轮：把技能特效挂到模拟出来的事件上（砍中、击杀、升级、Boss 砸地、召唤、终结技），再加上环境里的粒子（花瓣、火把、萤火虫、瀑布水雾）。
// 时间全部来自模拟结果（G.hits、deadAt、levelUp…），所以和动作严丝合缝。
import * as THREE from 'three';
import { clamp, E, env, L } from './util.js';
import { sample } from './motion.js';
import * as F from './fx.js';
import * as R from './rpg.js';
import { FALLS } from './terrain.js';

export function setupFX(st, G, T) {
  const glow = new F.Glow(5000); st.add(glow.points);
  const eye = t => { const s = sample(G.me, t); return [s.x, s.y + 1.3, s.z]; };
  const posOf = (id, t) => { const s = sample(G[id], Math.min(t, G[id].deadAt)); return [s.x, s.y, s.z]; };
  const myHits = G.hits.filter(h => h[1] === 'me');
  // ---- 砍中：火花；重击（伤害 ≥ 15）多一圈金星
  myHits.forEach(([t, , tgt, dmg], i) => {
    const p = posOf(tgt, t), y = tgt === 'boss' ? 2.6 : 1.3, c = [p[0], p[1] + y, p[2]];
    glow.emit(t, 0.45, 14, F.P.burst(c, 3.2, 5, 0.16), ['#ffffff', '#ffe9a0', '#ffd36a'], 100 + i);
    if (dmg >= 15) glow.emit(t, 0.7, 26, F.P.burst(c, 5.5, 3, 0.22), ['#ffd36a', '#ffb020', '#ffffff'], 300 + i);
  });
  // ---- 击杀：经验球飞向我（Boss 掉一大把）
  for (const m of R.MOBS) {
    const a = G[m.id]; if (a.deadAt === Infinity) continue;
    const p = posOf(m.id, a.deadAt), c = [p[0], p[1] + 0.6, p[2]], t0 = a.deadAt + 0.8;
    glow.emit(t0, 1.3, m.kind === 'boss' ? 60 : 9, F.P.homing(c, dt => eye(t0 + dt), 0.16), ['#b8ff50', '#f0ff70', '#80ff40'], 500 + m.id.length);
  }
  // ---- 升级：光柱 + 金色光环 + 绕着往上转的光点
  const lvPos = (() => { const s = sample(G.me, G.levelUp); return [s.x, s.y, s.z]; })();
  glow.emit(G.levelUp, 2.2, 90, F.P.spiral(lvPos, 1.3, 3.4, 0.2), ['#ffd36a', '#fff2b0', '#ffffff'], 7);
  const lvPillar = F.makePillar('#ffd36a', 16, 1.1); st.add(lvPillar);
  const lvRing = F.makeRing('#ffd36a'); st.add(lvRing);
  // ---- 剑气（技能）：地牢里打第一只骷髅、Boss 第一刀前各放一次
  const firstHit = id => myHits.find(h => h[2] === id)[0];
  const waves = [{ t: firstHit('s1'), to: 's1', col: '#7fe8ff' }, { t: firstHit('boss'), to: 'boss', col: '#7fffb0' }];
  const crescents = waves.map(w => { const m = F.makeCrescent(w.col); m.scale.set(2.2, 1.4, 1); st.add(m); return m; });
  waves.forEach((w, i) => { const p = posOf(w.to, w.t); glow.emit(w.t, 0.6, 40, F.P.burst([p[0], p[1] + (w.to === 'boss' ? 2.4 : 1.2), p[2]], 5, 2, 0.22), [w.col, '#ffffff'], 700 + i); });
  // ---- Boss：砸地（打中我的那几下）→ 紫色冲击波 + 尘土；第二阶段扔三颗能量球；召唤法阵；身边的紫色雾气
  const slams = G.hits.filter(h => h[1] === 'boss').map(h => h[0] - 0.05);
  const slamRings = slams.map(() => { const m = F.makeRing('#c070ff'); st.add(m); return m; });
  slams.forEach((t, i) => { const p = posOf('boss', t); glow.emit(t, 0.8, 40, F.P.burst([p[0], p[1] + 0.3, p[2]], 4, 6, 0.2), ['#8a6a5a', '#b09080', '#c070ff'], 800 + i); });
  const orbT = T.p2 + 0.5, orbs = [0, 1, 2].map(() => { const m = F.makeOrb('#c060ff', 1.1); st.add(m); return m; });
  const summon = ['m1', 'm2', 'm3'].map(() => { const m = F.makeRune('#b060ff'); st.add(m); return m; });
  const auraEmit = (t0, t1) => glow.emit(t0, t1 - t0, 70, (i, u, r, o, dt) => { const p = posOf('boss', t0 + dt), k = ((dt * 0.5) + r[0]) % 1, th = r[1] * 6.283 + dt * 0.8; o[0] = p[0] + Math.cos(th) * (0.9 + r[2] * 0.8); o[1] = p[1] + k * 4.5; o[2] = p[2] + Math.sin(th) * (0.9 + r[2] * 0.8); return [0.22 * (1 - k), Math.sin(k * Math.PI) * 0.8]; }, ['#a050ff', '#6020c0', '#ff60ff'], 901);
  auraEmit(L('R20').start - 0.5, G.bossDie);
  // ---- 终结技：Boss 最后一刀——脚下金色法阵、巨大的金色剑弧、光柱、金光炸开
  const tf = G.bossDie, finRune = F.makeRune('#ffd36a'); st.add(finRune);
  const finPillar = F.makePillar('#fff0b0', 40, 1.8); st.add(finPillar);
  const finRing = F.makeRing('#ffe08a'); st.add(finRing);
  { const p = posOf('boss', tf); glow.emit(tf, 1.6, 220, F.P.burst([p[0], p[1] + 2.5, p[2]], 9, 2.5, 0.3), ['#ffd36a', '#fff6d0', '#ffffff', '#ffb020'], 950); }
  // ---- 挂在相机上的剑弧（两片，轮流从右上、左上扫过去）
  const arcs = [F.makeArc('#e8f4ff'), F.makeArc('#e8f4ff')], bigArc = F.makeArc('#ffe08a');
  [...arcs, bigArc].forEach(m => st.camera.add(m));
  // ---- 环境：古城的花瓣、地牢的火把、夜里的萤火虫、瀑布的水雾
  glow.emit(L('R13').start, L('R19').end + 6 - L('R13').start, 160, F.P.drift([[-10, 1, -100], [12, 13, -72]], 1.2, 0.13), ['#ffb7d5', '#ff9ec4', '#ffd6e6'], 1001);
  for (const [k, c] of R.CELLS) if (c === 'glow_white') { const [x, y, z] = k.split(',').map(Number); const fx = x === -3 ? x + 1.15 : x - 0.15; glow.emit(L('R10').start - 2, L('R13').end - L('R10').start + 2, 12, F.P.flame([fx, y + 0.7, z + 0.5], 0.16), ['#ffb040', '#ffd060', '#ff7020'], 1100 + z); }
  glow.emit(T.p2 + 1, 260, 90, F.P.wander([[-12, 4, -132], [13, 9, -100]], 0.13), ['#d8ff70', '#fff090'], 1200);
  glow.emit(0, 300, 120, (i, u, r, o, dt) => { const k = ((dt * 0.35) + r[0]) % 1; o[0] = FALLS.x - 1 - k * 5 * r[1]; o[1] = 0.3 + k * 4 * r[2]; o[2] = FALLS.z0 - 1 + r[3] * 4; return [0.6 + k * 0.6, 0.28 * Math.sin(k * Math.PI)]; }, ['#ffffff', '#dff0ff'], 1300);
  glow.emit(0, 300, 60, (i, u, r, o, dt) => { const k = ((dt * 0.8) + r[0]) % 1; o[0] = FALLS.x - 1.1 + r[1] * 0.4; o[1] = FALLS.top - k * FALLS.top; o[2] = FALLS.z0 + r[2] * 3; return [0.35, 0.35]; }, ['#ffffff'], 1301);

  // =================================================================== 第五轮
  const ex = {};
  const PRO = R.PRO, SEAL = R.SEAL, ROOF = R.ROOF;
  // ---- 序章：封印（紫色法阵）一闪一闪、往上冒黑气 → 碎掉：碎片炸开、冲击波、一道紫色光柱冲上天
  ex.seal = F.makeRune('#b050ff'); st.add(ex.seal);
  glow.emit(0.3, PRO.shatter - 0.3, 60, F.P.rise([SEAL[0], SEAL[1] + 0.1, SEAL[2]], 3.6, 5, 0.2), ['#a050ff', '#6020c0', '#ff70ff'], 1401);
  glow.emit(PRO.shatter, 1.8, 220, F.P.burst([SEAL[0], SEAL[1] + 0.6, SEAL[2]], 11, 4, 0.34), ['#c070ff', '#ffffff', '#8030e0', '#ff80ff'], 1402);
  ex.sealRing = F.makeRing('#c070ff'); st.add(ex.sealRing);
  ex.sealPillar = F.makePillar('#b060ff', 90, 1.1); st.add(ex.sealPillar);
  // ---- Boss 在塔顶现身：黑紫色的雾从四面八方旋进来 → 一团紫光 → 怒吼（冲击波、往外散的紫雾）
  glow.emit(PRO.mat - 1.2, 1.4, 160, (i, u, r, o) => { const k = E.inCubic(clamp(u * 1.1 - r[0] * 0.1)), th = r[1] * 6.283 + k * 5, rad = (5 + r[2] * 5) * (1 - k); o[0] = ROOF[0] + Math.cos(th) * rad; o[1] = ROOF[1] + 1.6 + (r[3] - 0.3) * 6 * (1 - k); o[2] = ROOF[2] + Math.sin(th) * rad; return [0.3 * (0.4 + 0.6 * (1 - k)), k > 0.98 ? 0 : 0.9]; }, ['#6020c0', '#a050ff', '#20102a'], 1403);
  glow.emit(PRO.mat + 0.15, 1.2, 120, F.P.burst([ROOF[0], ROOF[1] + 2, ROOF[2]], 7, 1, 0.3), ['#d090ff', '#ffffff', '#8030e0'], 1404);
  ex.roarRing = F.makeRing('#c070ff'); st.add(ex.roarRing);
  glow.emit(PRO.roar, 1.4, 90, F.P.burst([ROOF[0], ROOF[1] + 3.2, ROOF[2]], 9, 0.5, 0.26), ['#ff4060', '#c070ff', '#ffffff'], 1405);
  // 紫色的雾和漂着的符文：从封印碎掉一直到 Boss 被打败
  const fogEnd = G.bossDie + 2.2;
  glow.emit(PRO.shatter + 0.5, fogEnd - PRO.shatter - 0.5, 110, (i, u, r, o, dt) => { const f = F.P.wander([[-12, 4.2, -132], [13, 11, -99]], 0.3)(i, u, r, o, dt); const fade = Math.min(1, dt / 3) * clamp((fogEnd - (PRO.shatter + 0.5 + dt)) / 1.2); return f ? [f[0], f[1] * 0.75 * fade] : null; }, ['#8a40e0', '#5a20b0', '#c070ff'], 1406);
  glow.emit(PRO.shatter + 0.5, fogEnd - PRO.shatter - 0.5, 50, (i, u, r, o, dt) => { const f = F.P.wander([[-14, 1.2, -98], [15, 6, -74]], 0.26)(i, u, r, o, dt); const fade = Math.min(1, dt / 3) * clamp((fogEnd - (PRO.shatter + 0.5 + dt)) / 1.2); return f ? [f[0], f[1] * 0.55 * fade] : null; }, ['#8a40e0', '#5a20b0'], 1407);
  ex.floatRunes = [[-8, 7, -115], [9, 7, -115], [-6, 9, -127], [7, 9, -127]].map((p, k) => { const m = F.makeRune(k & 1 ? '#c070ff' : '#9040ff'); m.rotation.x = 0; st.add(m); return { m, p }; });
  // 闪电（序章里打在塔上、田野上）
  ex.proBolts = PRO.bolts.map((tt, k) => { const tgt = k === 3 ? [-4, 1, -36] : k === 0 ? [SEAL[0], SEAL[1], SEAL[2]] : [ROOF[0] + (k - 1.5) * 5, 12, ROOF[2] + 2]; const m = F.makeBolt([tgt[0] + (k - 1.5) * 6, 70, tgt[2] - 6], tgt, 300 + k, '#efe6ff', 0.3); st.add(m); return { m, t: tt }; });
  // ---- 骷髅放箭：箭真的飞出去（射偏的那支钉在地上）
  ex.arrows = (G.shots || []).map((sh, k) => { const m = F.makeArrow(); st.add(m); const a = posOf(sh.from, sh.t); sh.a = [a[0], a[1] + 1.35, a[2]]; sh.b = sh.hit ? (() => { const e = eye(sh.tHit); return [e[0], e[1] - 0.35, e[2]]; })() : sh.to; glow.emit(sh.t, 0.42, 26, (i, u, r, o, dt) => { const k2 = clamp((dt - r[0] * 0.12) / 0.32); for (let j = 0; j < 3; j++) o[j] = sh.a[j] + (sh.b[j] - sh.a[j]) * k2; return [0.07, (1 - r[0]) * 0.6]; }, ['#ffffff', '#d0e8ff'], 1500 + k); return { m, sh }; });
  // ---- 旋风斩（田野最后一只僵尸）：身边一圈金色的剑光转一圈 + 冲击波
  if (G.whirl) {
    const tw = G.whirl - 0.12;
    glow.emit(tw, 0.55, 120, (i, u, r, o, dt) => { const c = posOf('me', tw), th = (i / 120) * 6.283 * 0.9 + u * 9, rad = 1.3 + r[0] * 1.1; o[0] = c[0] + Math.cos(th) * rad; o[1] = c[1] + 0.9 + (r[1] - 0.5) * 0.5; o[2] = c[2] + Math.sin(th) * rad; return [0.2, Math.sin(Math.min(1, u * 1.2) * Math.PI)]; }, ['#ffd36a', '#fff2b0', '#ffffff'], 1601);
    ex.whirlRing = F.makeRing('#ffd36a'); st.add(ex.whirlRing);
  }
  // ---- 雷霆一击（地牢最后一只骷髅）：一道闪电从顶上劈下来
  if (G.thunder) {
    const p = posOf('s2', G.thunder); ex.thunderBolt = F.makeBolt([p[0] + 0.3, 4.95, p[2] - 0.4], [p[0], 1.0, p[2]], 77, '#bfe6ff', 0.14); st.add(ex.thunderBolt);
    glow.emit(G.thunder, 0.8, 90, F.P.burst([p[0], 1.6, p[2]], 6, 4, 0.2), ['#9fdcff', '#ffffff', '#5fb0ff'], 1602);
    ex.thunderRing = F.makeRing('#9fdcff'); st.add(ex.thunderRing);
  }
  // ---- 城门的紫色结界碎掉
  glow.emit(G.openAt, 1.4, 150, F.P.burst([1, 2.5, -46.8], 5, 5, 0.24), ['#c070ff', '#ffffff', '#8a40e0'], 1603);
  // ---- 怪死了：化成一团光往上散（颜色跟着怪）
  const deathCol = { zombie: ['#7fd060', '#c0ff90', '#ffffff'], skeleton: ['#ffffff', '#e0e0d0', '#c0d0ff'], minion: ['#b070ff', '#ff60ff', '#ffffff'], boss: ['#ffd36a', '#ffffff'] };
  for (const m of R.MOBS) { const a = G[m.id]; if (a.deadAt === Infinity || m.kind === 'boss') continue; const p = posOf(m.id, a.deadAt); glow.emit(a.deadAt + 0.5, 1.2, 46, F.P.rise([p[0], p[1] + 0.2, p[2]], 0.7, 2.6, 0.17), deathCol[m.kind], 1700 + m.id.charCodeAt(1) * 3 + m.id.charCodeAt(0)); }
  // ---- Boss 砸地之前：脚下先出现红色的预警法阵
  ex.tele = slams.map(() => { const m = F.makeRune('#ff3030'); st.add(m); return m; });
  // ---- Boss 的能量球拖着尾巴
  const orbPos = (i, t) => { const u = clamp((t - orbT - i * 0.25) / 0.8), a = posOf('boss', orbT), b = eye(orbT + 0.8 + i * 0.25), side = (i - 1) * 1.6; return [a[0] + (b[0] + side - a[0]) * u, a[1] + 3.2 + (b[1] - a[1] - 3.2) * u + Math.sin(u * Math.PI) * 1.5, a[2] + (b[2] - a[2]) * u]; };
  [0, 1, 2].forEach(i => glow.emit(orbT + i * 0.25, 0.85, 40, (j, u, r, o, dt) => { const lag = r[0] * 0.25; if (dt - lag < 0 || dt - lag > 0.8) return null; const p = orbPos(i, orbT + i * 0.25 + dt - lag); o[0] = p[0] + (r[1] - 0.5) * 0.3; o[1] = p[1] + (r[2] - 0.5) * 0.3; o[2] = p[2] + (r[3] - 0.5) * 0.3; return [0.3 * (1 - r[0]), 1 - r[0]]; }, ['#c060ff', '#ff80ff', '#ffffff'], 1800 + i));
  // ---- 结尾：金色的封印重新合上（地上金色法阵 + 塔顶一道金色光柱 + 一圈金光扫过整座古城，紫雾散掉）→ 烟花
  ex.goldSeal = F.makeRune('#ffd36a'); st.add(ex.goldSeal);
  ex.goldPillar = F.makePillar('#ffe08a', 110, 2.6); st.add(ex.goldPillar);
  ex.purify = F.makeRing('#ffe9a0'); st.add(ex.purify);
  const tP = G.bossDie + 1.6;
  glow.emit(tP, 3, 160, F.P.rise([ROOF[0], ROOF[1] - 1, ROOF[2]], 2.4, 30, 0.3), ['#ffd36a', '#fff2b0', '#ffffff'], 1901);
  glow.emit(T.fly0 + 1, 30, 140, F.P.rise([0.5, 4, -112], 14, 9, 0.16), ['#ffd36a', '#fff2b0'], 1902);
  const FW = [[1.2, -14, -134, 24], [2.2, 12, -132, 27], [3.2, 0, -140, 31], [4.2, -20, -122, 22], [5.0, 18, -124, 25], [6.2, -7, -142, 29], [7.0, 8, -138, 33], [8.2, -16, -130, 26], [9.0, 16, -130, 28], [10.2, 2, -146, 34], [11.2, -11, -140, 30], [12.0, 12, -142, 31], [13.2, 0, -134, 27], [14.0, -18, -138, 25], [14.6, 18, -140, 28], [15.6, -4, -146, 33], [16.4, 6, -136, 29]];
  const FWC = [['#ff5a5a', '#ffd0d0', '#ffffff'], ['#ffd36a', '#fff2b0', '#ffffff'], ['#6ad0ff', '#d0f0ff', '#ffffff'], ['#90ff70', '#e0ffd0', '#ffffff'], ['#ff80e0', '#ffd0f4', '#ffffff']];
  ex.fireworks = FW.map(([dt, x, z, y], k) => { const t0 = T.fly0 + dt; glow.emit(t0, 4.2, 170, F.firework([x, 4, z + 6], [x, y, z], 1.0, 7 + (k % 3) * 2, 0.5), FWC[k % FWC.length], 2000 + k); return t0; });
  // 序章的田野：僵尸爬出来时的土 / 序章里每道闪电打下来的火花
  PRO.rise.forEach((tt, k) => { const p = R.PRO_ZOMBIES[k]; glow.emit(tt, 0.8, 16, F.P.burst([p[0], 1.1, p[2]], 2, 5, 0.12), ['#ff3030', '#ffb0b0'], 2100 + k); });
  // Boss 从塔顶跳下来落地：冲击波 + 尘土
  ex.landRing = F.makeRing('#c070ff'); st.add(ex.landRing);
  { const p = posOf('boss', G.bossDrop + 0.6); glow.emit(G.bossDrop + 0.6, 0.9, 60, F.P.burst([p[0], p[1] + 0.3, p[2]], 5, 5, 0.22), ['#c070ff', '#ffffff'], 2200); }
  ex.update = t => {
    F.runeAt(ex.seal, t, 0.2, PRO.shatter, SEAL, 4.6, 0.75 + 0.25 * Math.sin(t * 13) * Math.min(1, t / 2));
    F.ringAt(ex.sealRing, t, PRO.shatter, 1.4, SEAL, 1, 22, 1);
    F.pillarAt(ex.sealPillar, t, PRO.shatter, 2.5, [SEAL[0], SEAL[1], SEAL[2]], 0.85);
    F.ringAt(ex.roarRing, t, PRO.roar, 1.2, [ROOF[0], ROOF[1] + 0.4, ROOF[2]], 1, 12, 0.7);
    for (const f of ex.floatRunes) { F.runeAt(f.m, t, PRO.shatter + 0.6, fogEnd - 0.4, [f.p[0], f.p[1] + 0.4 * Math.sin(t * 1.3 + f.p[0]), f.p[2]], 0.9, 0.7); f.m.rotation.set(0, t * 0.6 + f.p[0], 0); }
    for (const b of ex.proBolts) { const u = t - b.t; b.m.visible = u >= 0 && u < 0.26 && !(u > 0.08 && u < 0.13); }
    for (const { m, sh } of ex.arrows) {
      const u = (t - sh.t) / 0.32, stuck = !sh.hit && u >= 1 && t < sh.t + 4;
      m.visible = (u >= 0 && u < 1) || stuck; if (!m.visible) continue;
      const k = Math.min(1, u), p = sh.a.map((v, j) => v + (sh.b[j] - v) * k); p[1] += Math.sin(k * Math.PI) * 0.15;
      m.position.set(...p); m.lookAt(sh.b[0] + (sh.b[0] - sh.a[0]), sh.b[1] + (sh.b[1] - sh.a[1]) - 0.3, sh.b[2] + (sh.b[2] - sh.a[2]));
    }
    if (ex.whirlRing) F.ringAt(ex.whirlRing, t, G.whirl - 0.05, 0.6, posOf('me', G.whirl), 0.6, 5.5, 1);
    if (ex.thunderBolt) { const u = t - (G.thunder - 0.06); ex.thunderBolt.visible = u >= 0 && u < 0.3 && !(u > 0.1 && u < 0.15); F.ringAt(ex.thunderRing, t, G.thunder, 0.6, posOf('s2', G.thunder), 0.4, 4, 1); }
    slams.forEach((s, i) => F.runeAt(ex.tele[i], t, s - 0.75, s + 0.05, posOf('me', s), 1.5 - 0.3 * clamp((t - s + 0.75) / 0.75), 0.6 + 0.4 * Math.sin(t * 30)));
    F.runeAt(ex.goldSeal, t, G.bossDie + 1.1, T.fly0 + 10, SEAL, 6, 1);
    F.pillarAt(ex.goldPillar, t, tP, 22, [ROOF[0], ROOF[1] - 2, ROOF[2]], 0.9);
    F.ringAt(ex.purify, t, tP + 0.3, 2.8, [0.5, 4.2, -116], 1, 60, 0.9);
    F.ringAt(ex.landRing, t, G.bossDrop + 0.6, 0.9, posOf('boss', G.bossDrop + 0.6), 0.8, 9, 1);
    let sh = 0.3 * env(t, G.bossDrop + 0.6, G.bossDrop + 1.3, 0.02, 0.6);
    sh = Math.max(sh, 0.3 * env(t, PRO.shatter, PRO.shatter + 0.8, 0.02, 0.7), 0.35 * env(t, PRO.roar, PRO.roar + 1.3, 0.05, 1.1), 0.1 * env(t, G.whirl - 0.1, G.whirl + 0.3, 0.02, 0.25));
    if (G.thunder) sh = Math.max(sh, 0.14 * env(t, G.thunder - 0.05, G.thunder + 0.4, 0.02, 0.35));
    return sh;
  };

  return {
    glow, waves, ex,
    // 每一帧：返回相机要加的抖动（Boss 砸地、终结技）
    update(t) {
      glow.update(t);
      F.pillarAt(lvPillar, t, G.levelUp, 2.0, lvPos, 0.7); F.ringAt(lvRing, t, G.levelUp, 1.2, lvPos, 0.4, 4.5, 0.9);
      waves.forEach((w, i) => { const m = crescents[i], u = (t - (w.t - 0.38)) / 0.38; m.visible = u >= 0 && u < 1; if (!m.visible) return; const a = eye(w.t - 0.38), b = posOf(w.to, w.t); const y = w.to === 'boss' ? 2.4 : 1.2; m.position.set(a[0] + (b[0] - a[0]) * u, a[1] - 0.2 + (b[1] + y - a[1] + 0.2) * u, a[2] + (b[2] - a[2]) * u); m.material.opacity = Math.min(1, (1 - u) * 3); m.material.rotation = -0.4; });
      slams.forEach((s, i) => F.ringAt(slamRings[i], t, s, 0.7, posOf('boss', s), 0.6, 7, 1));
      orbs.forEach((m, i) => { const u = (t - orbT - i * 0.25) / 0.8; m.visible = u >= 0 && u < 1; if (!m.visible) return; const a = posOf('boss', orbT), b = eye(orbT + 0.8 + i * 0.25); const side = (i - 1) * 1.6; m.position.set(a[0] + (b[0] + side - a[0]) * u, a[1] + 3.2 + (b[1] - a[1] - 3.2) * u + Math.sin(u * Math.PI) * 1.5, a[2] + (b[2] - a[2]) * u); m.scale.setScalar(1.1 + 0.2 * Math.sin(t * 20)); });
      ['m1', 'm2', 'm3'].forEach((id, i) => F.runeAt(summon[i], t, T.p2 + 0.1, G.spawn + 0.9, posOf(id, G.spawn), 1.5, 0.95));
      { const p = posOf('boss', tf); F.runeAt(finRune, t, tf - 1.5, tf + 1.3, p, 3.4, 1); F.pillarAt(finPillar, t, tf, 2.4, p, 0.9); F.ringAt(finRing, t, tf, 1.0, p, 1, 12, 1); }
      // 剑弧：普通的轮流两片；最后一刀用金色的大弧
      arcs.forEach(m => { m.visible = false; });
      myHits.forEach(([ht], i) => { if (t >= ht - 0.08 && t < ht + 0.16) (ht === tf ? F.arcAt(bigArc, t, ht - 0.08, 0.3, false, 1.6) : F.arcAt(arcs[i % 2], t, ht - 0.08, 0.22, i % 2 === 1, 1)); });
      if (!(t >= tf - 0.08 && t < tf + 0.22)) bigArc.visible = false;
      // 镜头抖动
      let sh = ex.update(t); for (const s of slams) sh = Math.max(sh, 0.12 * env(t, s, s + 0.35, 0.02, 0.33)); sh = Math.max(sh, 0.18 * env(t, tf, tf + 0.6, 0.02, 0.5));
      return sh > 0 ? [Math.sin(t * 91) * sh, Math.sin(t * 77 + 1) * sh * 0.7] : null;
    },
  };
}
