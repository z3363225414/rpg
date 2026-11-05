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

  return {
    glow, waves,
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
      let sh = 0; for (const s of slams) sh = Math.max(sh, 0.12 * env(t, s, s + 0.35, 0.02, 0.33)); sh = Math.max(sh, 0.18 * env(t, tf, tf + 0.6, 0.02, 0.5));
      return sh > 0 ? [Math.sin(t * 91) * sh, Math.sin(t * 77 + 1) * sh * 0.7] : null;
    },
  };
}
