// EP05 跑酷 · 场景：整期是同一张跑酷图的第一人称实况
// （冷开场先跳 → 跑酷这个词的来历 → 不能疾跑的年代：走着跳、掉下去回存档点 → Beta 1.8 疾跑 → 梯子、柱子 → 服务器 →
//   headhitter / neo → Parkour Paradise → Parkour Civilization → 最后一跳 → 回头看整条路线）。
// 跑酷图和“我”怎么跑写在 course.js（node 里也能跑模拟自检：tools/coursetest.mjs）；动作全部来自 motion.js 的逐 tick 模拟。
import * as THREE from 'three';
import { W, H, TL, L, wordTime, clamp, lerp, E, prog, env, rng } from './util.js';
import { Stage, mixPreset, Voxels, buildVoxelMesh, mistLayer, island } from './world.js';
import { makePlayer, Bursts, Motes, makeBeam } from './entities.js';
import { blockMesh } from './voxel.js';
import * as O from './overlay.js';
import * as HUD from './hud.js';
import { once, at } from './kit.js';
import { Sim, sample, placeCamera, swingAt, heldAt, HZ } from './motion.js';
import * as C from './course.js';

export const SCENES = {};

// =================================================================== 地图
// 梯子、藤蔓：贴在墙面上的一片（原版也是一片贴图）
function canvasTex(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d'); draw(g, rng(7));
  const tx = new THREE.CanvasTexture(c); tx.magFilter = tx.minFilter = THREE.NearestFilter; tx.colorSpace = THREE.SRGBColorSpace; return tx;
}
const ladderTex = () => canvasTex((g, r) => {
  for (const x of [2, 12]) { g.fillStyle = '#6b4a2b'; g.fillRect(x, 0, 2, 16); g.fillStyle = '#8a6438'; g.fillRect(x, 0, 1, 16); }
  for (const y of [1, 5, 9, 13]) { g.fillStyle = '#8a6438'; g.fillRect(2, y, 12, 2); g.fillStyle = '#5a3d22'; g.fillRect(2, y + 1, 12, 1); }
});
const vineTex = () => canvasTex((g, r) => {
  for (let i = 0; i < 70; i++) { const x = Math.floor(r() * 16), y = Math.floor(r() * 16); g.fillStyle = r() < 0.5 ? '#3f7d2a' : '#2f6a20'; g.fillRect(x, y, 1 + (r() < 0.3), 1); }
  g.fillStyle = '#2a5a1c'; for (let y = 0; y < 16; y++) g.fillRect(7 + Math.round(Math.sin(y * 0.8) * 2), y, 1, 1);
});
function parkWorld() {
  return once('park', () => {
    const st = new Stage({ preset: 'cine_day', focus: [10, 0, -30], shadowSpan: 40, clouds: true, cloudY: 46 });
    st.scene.add(st.camera);
    const v = new Voxels();
    for (const [k, type] of C.CELLS) { const [x, y, z] = k.split(',').map(Number); v.set(x, y, z, type); }
    // 远处的几座浮岛（给虚空一点纵深）
    const far = new Voxels();
    island(far, -26, -4, -30, 6, 3); island(far, 72, 2, -36, 7, 5); island(far, 20, -12, -100, 9, 8); island(far, -18, 6, -88, 5, 11); island(far, 58, -8, 6, 6, 13);
    st.add(buildVoxelMesh(v)); st.add(buildVoxelMesh(far));
    // 梯子、藤蔓
    const LD = C.LADDER;
    const ladderMat = new THREE.MeshLambertMaterial({ map: ladderTex(), alphaTest: 0.5, side: THREE.DoubleSide });
    for (let y = LD.y0; y <= LD.y1; y++) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ladderMat); p.position.set(LD.x + 0.5, y + 0.5, LD.z + 1 - 0.97); st.add(p); }
    const vineMat = new THREE.MeshLambertMaterial({ map: vineTex(), alphaTest: 0.5, side: THREE.DoubleSide });
    for (const [x, y, z] of C.VINES) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), vineMat); p.position.set(x + 0.5, y + 0.5, z + 1 - 0.98); st.add(p); }
    // 存档点：金色压力板（被踩下去时矮一点）
    const plateMat = new THREE.MeshLambertMaterial({ color: '#f2c63e', emissive: '#4a3a08' });
    const plates = C.CHECKPOINTS.map(cp => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.875, 0.0625, 0.875), plateMat); m.position.set(cp.cell[0] + 0.5, cp.cell[1] + 0.03, cp.cell[2] + 0.5); m.castShadow = m.receiveShadow = true; st.add(m); return m; });
    // 终点：信标光柱
    const beam = makeBeam('#bfe9ff', 90, 0.32); beam.position.set(C.FINISH[0] + 0.5, C.FINISH[1] + 1, C.FINISH[2] + 0.5); st.add(beam);
    const beamCore = makeBeam('#ffffff', 90, 0.12); beamCore.position.copy(beam.position); st.add(beamCore);
    const fx = new Bursts(900); st.add(fx.mesh);
    const motes = new Motes(220, [[-20, -4, -90], [60, 20, 10]], { color: '#fff6e0', size: 0.04, opacity: 0.28, seed: 9 }); st.add(motes);
    const mists = [mistLayer({ y: -12, color: '#ffffff', opacity: 0.25, x: 20, z: -40 }), mistLayer({ y: -22, color: '#86a8d6', opacity: 0.6, repeat: 3, speed: 0.002, x: 20, z: -40 })];
    mists.forEach(m => st.add(m.mesh || m));
    return { st, v, plates, beam, beamCore, fx, motes, mists };
  });
}

// =================================================================== 模拟
const A = { L, w: wordTime };
function match() {
  return once('match', () => {
    const sim = new Sim({ solid: C.solid, climb: C.climb }, TL.duration + 1);
    const me = sim.add({ name: 'me', pos: C.START, yaw: 0, pitch: -0.2 });
    C.plan(me, A);
    sim.run();
    // 从模拟结果里找出：每次落地、每个存档点第一次踩上去、终点
    const r = me.rec, n = r.x.length, lands = [], cps = C.CHECKPOINTS.map(() => Infinity);
    let air = 0, finish = Infinity;
    for (let i = 1; i < n; i++) {
      const t = i / HZ;
      if (!r.ground[i]) air += 1 / HZ;
      else { if (!r.ground[i - 1] && air > 0.15) lands.push({ t, x: r.x[i], y: r.y[i], z: r.z[i] }); air = 0; }
      if (r.ground[i]) {
        const cx = Math.floor(r.x[i]), cy = Math.round(r.y[i]), cz = Math.floor(r.z[i]);
        C.CHECKPOINTS.forEach((cp, k) => { if (cps[k] === Infinity && cp.cell[0] === cx && cp.cell[1] === cy && cp.cell[2] === cz) cps[k] = t; });
        if (finish === Infinity && cy === C.FINISH[1] && cz <= C.FINISH[2] + 3 && cx >= C.FINISH[0] - 2 && cx <= C.FINISH[0] + 2) finish = t;
      }
    }
    const fall = sim.events.find(e => e.kind === 'fall');
    const tele = me.tasks.find(k => k.kind === 'teleport');
    return { sim, me, lands, cps, finish, fallT: fall ? fall.t - 0.9 : Infinity, teleT: tele ? tele.t0 : Infinity, startT: 0.15 };
  });
}

// =================================================================== 第一人称的手（空手；原版 ItemInHandRenderer 的变换）
function makeHand() {
  const PX = 0.9 / 16;
  const pl = makePlayer({ skin: { shirt: '#3a7bd5', seed: 2 } });
  const arm = new THREE.Mesh(pl.armR.children[0].geometry, pl.armR.children[0].material);
  const root = new THREE.Group(), sway = new THREE.Group(), equip = new THREE.Group(), swing = new THREE.Group(), grip = new THREE.Group();
  root.add(sway); sway.add(equip); equip.add(swing); swing.add(grip);
  grip.add(arm); arm.position.set(0, -6 * PX, 0);
  return {
    group: root,
    update(s, sw, held, bv) {
      sway.rotation.set((s.pitch - s.armPitch) * 0.16, -(s.yaw - s.armYaw) * 0.16, 0);
      sway.position.set(bv.x * 0.6, bv.y * 0.6, 0);
      equip.position.set(0.5, -0.56 - 0.6 * (1 - held.equip), -0.62);
      const p = sw ?? 0, a = Math.sin(Math.sqrt(p) * Math.PI), b = Math.sin(p * p * Math.PI);
      swing.position.set(-0.22 * a, 0.11 * Math.sin(Math.sqrt(p) * Math.PI * 2), -0.11 * Math.sin(p * Math.PI));
      swing.rotation.set(-a * 0.77, -b * 0.35, -a * 0.35);
      grip.rotation.set(1.95, 0.42, 0.05);
    },
  };
}

// =================================================================== 每一帧
function skyMarks() {
  return once('skyMarks', () => [['cine_day', 0], ['cine_day', L('P17').start], ['cine_gold', L('P21').end], ['cine_gold', TL.duration + 2]]);
}
function skyAt(t) {
  const m = skyMarks();
  for (let i = 0; i < m.length - 1; i++) if (t < m[i + 1][1]) return m[i][0] === m[i + 1][0] ? m[i][0] : mixPreset(m[i][0], m[i + 1][0], E.inOutSine(prog(t, m[i][1], m[i + 1][1] - m[i][1])));
  return m[m.length - 1][0];
}
// 疾跑时视野变宽（原版：移动速度 ×1.3 → 视野 ×1.15，逐 tick 平滑），这里按水平速度算
function fovAt(s) {
  const hs = Math.hypot(s.vx, s.vz);
  return 70 * (1 + 0.15 * clamp((hs - 4.5) / (5.6 - 4.5)));
}
function matchFrame(t) {
  const S = parkWorld(), M = match(), st = S.st;
  st.setPreset(skyAt(t));
  S.motes.update(t); S.mists.forEach(m => m.update(t));
  S.fx.update(t);
  if (!S.burst) {
    // 落地时脚下扬起一点碎屑；终点放彩色的纸屑
    for (const e of M.lands) S.fx.add(e.t, [e.x, e.y + 0.05, e.z], { n: 8, speed: 0.9, gravity: 8, size: 0.05, colors: ['#d8d8d8', '#bdbdbd'], seed: Math.round(e.t * 10), life: 0.45 });
    if (isFinite(M.finish)) for (let k = 0; k < 4; k++) S.fx.add(M.finish + k * 0.25, [C.FINISH[0] + 0.5, C.FINISH[1] + 2.2, C.FINISH[2] + 0.5], { n: 46, speed: 3.2, gravity: 4, size: 0.08, colors: ['#ff5555', '#ffd36a', '#55ff55', '#55aaff', '#ff77ff'], seed: 70 + k, life: 1.8 });
    S.burst = true;
  }
  // 压力板：踩着的时候往下压
  const s = sample(M.me, t);
  S.plates.forEach((m, k) => { const cp = C.CHECKPOINTS[k].cell; const on = Math.floor(s.x) === cp[0] && Math.floor(s.z) === cp[2] && Math.abs(s.y - cp[1]) < 0.1; m.scale.y = on ? 0.5 : 1; m.position.y = cp[1] + (on ? 0.015 : 0.03); });
  S.beam.material.opacity = 0.42 + 0.08 * Math.sin(t * 2.2);
  const bv = placeCamera(st.camera, s);
  const fov = fovAt(s);
  if (Math.abs(st.camera.fov - fov) > 1e-3) { st.camera.fov = fov; st.camera.updateProjectionMatrix(); }
  st.focus.set(s.x, s.y, s.z); st.placeSun();
  if (!S.hand) { S.hand = makeHand(); st.camera.add(S.hand.group); }
  S.hand.update(s, swingAt(M.me, t), heldAt(M.me, t), bv);
  if (S.coverMe) S.coverMe.group.visible = false;
  return st;
}

// =================================================================== 2D：计时、存档点、进度、卡片
const fmtTime = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
function runClock(t) { const M = match(); return Math.max(0, Math.min(t, M.finish) - M.startT); }
function toast(g, t, t0, title, line, icon, o = {}) {
  const dur = o.dur ?? 4.2, k = E.outCubic(prog(t, t0, 0.35)) * (1 - E.inOutSine(prog(t, t0 + dur - 0.4, 0.4)));
  if (k <= 0) return;
  const w = 560, h = 104, x = W - 24 - w * k, y = 26;
  g.save();
  g.fillStyle = 'rgba(33,33,33,0.96)'; g.fillRect(x, y, w, h);
  g.fillStyle = '#555555'; g.fillRect(x, y, w, 4); g.fillRect(x, y + h - 4, w, 4); g.fillRect(x, y, 4, h); g.fillRect(x + w - 4, y, 4, h);
  O.pixelIcon(g, icon, x + 56, y + h / 2, 56);
  HUD.mcText(g, title, x + 104, y + 42, { size: 28, color: o.color || '#ffff55' });
  HUD.mcText(g, line, x + 104, y + 82, { size: 28, color: '#ffffff' });
  g.restore();
}
function card(g, t, t0, t1, kicker, text, o = {}) {
  const a = env(t, t0, t1, 0.35, 0.35);
  if (a <= 0) return;
  const x = 40, y = o.y ?? 40;
  O.setFont(g, o.size || 34, O.FONT.serif, 600);
  const w = Math.max(g.measureText(text).width, O.measure(g, kicker, 20, O.FONT.sans, 700) * 1.25) + 64;
  g.save(); g.globalAlpha = a;
  g.fillStyle = 'rgba(8,10,16,0.72)'; g.fillRect(x, y, w, 112);
  g.fillStyle = O.COL.brass; g.fillRect(x, y, 4, 112);
  O.kicker(g, kicker, x + 28, y + 38, 1, { align: 'left', size: 20, spacing: 4, color: O.COL.brass });
  O.txt(g, text, x + 28, y + 86, { size: o.size || 34, family: O.FONT.serif, weight: 600, color: O.COL.bone, shadow: false });
  g.restore();
}
// 物品栏上方的一行字（原版的 action bar）
function actionBar(g, t, t0, str, color = '#55ff55', dur = 2.2) {
  const a = env(t, t0, t0 + dur, 0.15, 0.4); if (a <= 0) return;
  g.save(); g.globalAlpha = a; HUD.mcText(g, str, W / 2, H * 0.6, { size: 36, color, align: 'center' }); g.restore();
}
// 疾跑跳的距离示意：四格空隙上标一排格子（只在“能跨过四格的空隙”那一句）
function gapRuler(g, t, st) {
  const a = env(t, wordTime('P09', '四格') - 0.3, wordTime('P09', '跑酷图') + 0.2, 0.3, 0.4); if (a <= 0) return;
  g.save(); g.globalAlpha = a;
  for (let k = 0; k < 4; k++) {
    const v = new THREE.Vector3(0.5, 1.02, -24 - k + 0.5).project(st.camera); if (v.z > 1) continue;
    const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
    HUD.mcText(g, String(k + 1), x, y, { size: 40, color: '#ffff55', align: 'center' });
  }
  g.restore();
}
function matchOverlay(g, t, s, st) {
  const M = match(), me = M.me;
  HUD.crosshair(g, 0.9);
  HUD.hotbar(g, [], 0, { xp: clamp(runClock(t) / 140) });
  gapRuler(g, t, st);
  const cpN = M.cps.filter(x => x <= t).length, falls = t >= M.fallT + 0.9 ? 1 : 0;
  HUD.scoreboard(g, '跑酷', [], [['存档点：', `${cpN}/${C.CHECKPOINTS.length}`], ['掉落：', falls], ['用时：', fmtTime(runClock(t))]], { alpha: 0.95 });
  M.cps.forEach((x, k) => actionBar(g, t, x, `✔ 存档点 ${k + 1}/${C.CHECKPOINTS.length}`));
  actionBar(g, t, M.teleT + 0.05, '回到存档点 1', '#ffaa00');
  HUD.title(g, t, M.finish, M.finish + 3.6, '完成！', `用时 ${fmtTime(runClock(M.finish))}`, { color: '#55ff55', size: 104 });
  // 进度达成
  [[wordTime('P04', 'parkour') - 0.2, '进度达成！', '跑酷 · 法国利斯', 'sprite:star:star'],
   [wordTime('P08', '疾跑') + 0.3, '进度达成！', '疾跑 · Beta 1.8', 'tile:wool_green'],
   [M.cps[1] + 0.6, '进度达成！', '爬上梯子，跳过柱子', 'tile:bricks'],
   [L('P13').start + 0.3, '进度达成！', 'Hypixel · 2013', 'sprite:sword:sword_iron'],
   [wordTime('P16', 'neo') + 0.6, '进度达成！', 'headhitter + neo', 'tile:glass'],
   [L('P17').start + 0.3, '进度达成！', 'Parkour Paradise · 2015', 'tile:emerald'],
   [L('P19').start + 0.3, '进度达成！', 'Parkour Civilization', 'tile:diamond'],
   [M.finish + 0.4, '挑战完成！', '跑完整张跑酷图', 'tile:gold', { color: '#ff77ff' }],
  ].forEach(([t0, a, b, icon, o]) => toast(g, t, t0, a, b, icon, o));
  // 卡片
  card(g, t, L('P03').start + 0.3, L('P04').start, 'PARKOUR · 法国利斯 · 上世纪八九十年代', '大卫·贝尔和朋友们：跑、跳、翻越');
  card(g, t, L('P04').start + 0.3, L('P04').end + 0.5, 'PARCOURS（法语）', '“路线”');
  card(g, t, L('P05').start + 0.2, L('P06').end, 'JAVA 版 · 2011 年 9 月以前', '还不能疾跑');
  card(g, t, L('P08').start + 0.2, L('P09').start + 0.4, 'JAVA 版 BETA 1.8 · 2011.09.14', '加入疾跑：双击 W');
  card(g, t, L('P10').start + 0.3, L('P11').start, '跑酷图 · 到 2012 年', '一条路线 · 几个存档点 · 一个终点');
  card(g, t, L('P12').start + 0.5, L('P13').start, 'MINR · 按它自己的说法 2010 年开服', '跑酷、解谜、迷宫服务器');
  card(g, t, L('P13').start + 0.3, L('P14').start, 'HYPIXEL · 2013.04', '两位创始人原来是做冒险地图的');
  card(g, t, L('P14').start + 0.3, L('P14').end + 0.4, 'HYPIXEL 大厅跑酷', '有人专门比谁跑得最快（速通）');
  card(g, t, wordTime('P16', '头顶') - 0.2, wordTime('P16', '绕过') - 0.1, 'HEADHITTER', '头顶压着方块起跳');
  card(g, t, wordTime('P16', '绕过') - 0.1, L('P16').end + 0.6, 'NEO', '绕过一堵墙跳过去');
  card(g, t, L('P17').start + 0.4, L('P18').start, 'PARKOUR PARADISE · HIELKE · 2015', '一百个小关卡，一关比一关难');
  card(g, t, L('P18').start + 0.2, L('P18').end + 0.5, 'PARKOUR PARADISE · 作者自述', '下载量超过三十万');
  card(g, t, L('P19').start + 0.4, L('P20').end, 'PARKOUR CIVILIZATION · EVBO · 2023.10', 'YouTube 系列视频：跑酷文明');
  card(g, t, L('P21').start + 0.2, L('P21').end + 0.5, '2024 年 9 月', '第一集开头的旁白成了网络梗');
  const tEnd = L('P24').end;
  card(g, t, L('P24').start + 0.2, tEnd + 1.6, '评论区见', '你在我的世界里，跳过最难的一下是什么？', { size: 38 });
  const tb = tEnd + 0.6;
  if (t >= tb) {
    g.fillStyle = `rgba(0,0,0,${prog(t, tb, 0.8)})`; g.fillRect(0, 0, W, H);
    O.kicker(g, '我的世界小游戏起源 · 第五期 · 跑酷', W / 2, H / 2 - 10, env(t, tb + 0.5, TL.duration + 1, 0.6, 0.3), { size: 30, spacing: 12, color: O.COL.brass, family: O.FONT.serif, weight: 600 });
    O.kicker(g, '下期见', W / 2, H / 2 + 50, env(t, tb + 0.9, TL.duration + 1, 0.6, 0.3), { size: 24, spacing: 14, color: O.COL.bone, family: O.FONT.serif, weight: 600 });
  }
}
function matchCues() {
  const M = match(), out = [];
  for (const e of M.lands) out.push({ t: e.t, sfx: 'step' });
  M.cps.forEach(x => out.push({ t: x, sfx: 'ding' }));
  out.push({ t: M.fallT + 0.2, sfx: 'whoosh' }, { t: M.teleT, sfx: 'click' }, { t: M.finish, sfx: 'confetti' }, { t: M.finish + 0.1, sfx: 'coin' });
  [['light', 0], ['soft', L('P02').start], ['light', L('P05').start], ['mid', L('P08').start], ['melody', L('P10').start], ['mid', L('P12').start],
   ['light', L('P15').start], ['melody', L('P17').start], ['sparkle', L('P19').start], ['soft', L('P22').start - 0.4], ['finale', M.finish]].forEach(([name, t]) => out.push({ t, sfx: 'score', name }));
  return out.filter(c => isFinite(c.t)).sort((a, b) => a.t - b.t);
}
const subLift = () => H - HUD.HUD_TOP + 8;
for (const s of TL.scenes) SCENES[s.id] = { trans: 'cut', bars: () => 0, subLift, frame: matchFrame, overlay: matchOverlay, cues: s.id === TL.scenes[0].id ? matchCues : () => [], tone: false, glow: 0.12, satGuard: false, look: () => 'contrast(1.04)' };

// 检查用
window.__camProbe = t => { const s = sample(match().me, t); return [s.x, s.y + s.eye, s.z, s.yaw, s.pitch]; };
window.__simEvents = () => match().sim.events.map(e => [e.t.toFixed(2), e.kind, e.x, e.y, e.z, e.who, e.block || '']);
window.__T = () => { const M = match(); return { lands: M.lands.length, cps: M.cps, finish: M.finish, fallT: M.fallT, teleT: M.teleT }; };

// =================================================================== 封面（16:9 和 4:3）：一个人正在两根柱子之间的半空中，远处是终点的光柱
function coverStage() {
  const st = matchFrame(1.0);
  const S = parkWorld();
  st.setPreset('cine_gold');
  if (S.hand) S.hand.group.visible = false;
  if (!S.coverMe) { S.coverMe = makePlayer({ skin: { shirt: '#3a7bd5', seed: 2 } }); st.add(S.coverMe); }
  S.coverMe.group.visible = true; at(S.coverMe, 0.5, 7.0, -44.6, Math.PI); S.coverMe.pose({ look: [0, -0.2], walk: 0.8, walkAmt: 1 });
  st.focus.set(5, 4, -50); st.placeSun();
  return st;
}
const coverLook = (st, pos, target, fov) => { const o = window.__coverCam; st.camera.rotation.order = 'XYZ'; return o && o.pos ? st.look(o.pos, o.target, o.fov) : st.look(pos, target, fov); };
const coverBase = { bars: () => 0, satGuard: false, glow: 0.18, tone: false, look: () => 'saturate(1.12) brightness(1.03)' };
SCENES.__cover = {
  ...coverBase,
  frame() { const st = coverStage(); coverLook(st, [-9, 9, -37], [6, 6, -52], 46); return st; },
  overlay(g) {
    const gr = g.createLinearGradient(0, 0, W * 0.7, 0);
    gr.addColorStop(0, 'rgba(6,12,24,0.78)'); gr.addColorStop(0.6, 'rgba(6,12,24,0.38)'); gr.addColorStop(1, 'rgba(6,12,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    O.kicker(g, '我的世界小游戏起源 · 第五期', 118, 330, 1, { align: 'left', size: 40, spacing: 8, color: O.COL.brass, family: O.FONT.serif, weight: 600 });
    O.txt(g, '跑酷', 104, 590, { size: 250, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 12, shadowBlur: 40, shadowColor: 'rgba(0,0,0,0.6)' });
    O.txt(g, '四格跳是从哪天开始的？', 116, 740, { size: 84, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 4, shadowBlur: 30, shadowColor: 'rgba(0,0,0,0.6)' });
  },
};
SCENES.__cover43 = {
  ...coverBase,
  frame() { const st = coverStage(); coverLook(st, [-8, 12, -33], [2, 10, -50], 50); return st; },
  overlay(g) {
    const gr = g.createLinearGradient(0, 0, 0, H * 0.6);
    gr.addColorStop(0, 'rgba(6,12,24,0.82)'); gr.addColorStop(0.65, 'rgba(6,12,24,0.4)'); gr.addColorStop(1, 'rgba(6,12,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.6);
    O.kicker(g, '我的世界小游戏起源 · 第五期', W / 2, 130, 1, { size: 42, spacing: 8, color: O.COL.brass, family: O.FONT.serif, weight: 600 });
    O.txt(g, '跑酷', W / 2, 372, { size: 236, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 14, align: 'center', shadowBlur: 40, shadowColor: 'rgba(0,0,0,0.65)' });
    O.txt(g, '四格跳是从哪天开始的？', W / 2, 500, { size: 80, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 4, align: 'center', shadowBlur: 30, shadowColor: 'rgba(0,0,0,0.6)' });
  },
};
