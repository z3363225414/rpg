// EP06 RPG · 场景：整期是同一张原创 RPG 地图的第一人称实况
// （村长交任务 → 田野里打僵尸、剑术升级 → 城墙：冒险模式拆不动、命令方块开门 → 地牢：骷髅、宝箱、别的玩家 →
//   东方风格的古城：长老、桥、台阶 → 院子里的 Boss → 任务完成）。
// 地图和“我”怎么玩写在 rpg.js（node 里也能跑模拟自检：tools/rpgtest.mjs）；动作全部来自 motion.js 的逐 tick 模拟。
import * as THREE from 'three';
import { W, H, TL, L, wordTime, clamp, lerp, E, prog, env, rng } from './util.js';
import { Stage, mixPreset, Voxels, buildVoxelMesh, mistLayer, island, tree, decoMesh, scatterDeco } from './world.js';
import { makeMob } from './mobs.js';
import { setupFX } from './rpgfx.js';
import * as F from './fx.js';
import { buildTerrain } from './terrain.js';
import { makePlayer, makeVillager, makeChest, Bursts, Motes } from './entities.js';
import { blockMesh, itemMesh } from './voxel.js';
import * as O from './overlay.js';
import * as HUD from './hud.js';
import { once, at } from './kit.js';
import { Sim, sample, placeCamera, swingAt, heldAt, limbs } from './motion.js';
import * as R from './rpg.js';

export const SCENES = {};

// =================================================================== 地图
const SKIP = new Set(['chest_block', 'glow_gold']);          // 金色的灯单独做（入夜熄灭、打完 Boss 一盏盏亮起来）
function rpgWorld() {
  return once('rpg', () => {
    const st = new Stage({ preset: 'cine_morning', focus: [0, 0, -40], shadowSpan: 36, clouds: true, cloudY: 96 });
    st.scene.add(st.camera);
    const v = new Voxels(), gateKeys = new Set(R.GATE.map(g => g.join(',')));
    for (const [k, type] of R.CELLS) { if (SKIP.has(type) || gateKeys.has(k)) continue; const [x, y, z] = k.split(',').map(Number); if (!Number.isInteger(x) || !Number.isInteger(z)) continue; v.set(x, y, z, type); }
    // 塔是按 0.5 的中心坐标写的：取整再放进去
    for (const [k, type] of R.CELLS) { const [x, y, z] = k.split(',').map(Number); if (Number.isInteger(x) && Number.isInteger(z)) continue; v.set(Math.floor(x), y, Math.floor(z), type); }
    // 第四轮：一直连到地平线的地形（山、森林、湖、瀑布），不再是虚空里飘着的一块地
    const TR = buildTerrain(Voxels, tree, R.CELLS);
    st.add(buildVoxelMesh(v)); st.add(buildVoxelMesh(TR.v));
    // 草和花：路两边、田野、坡上（不放在走的路上）
    const all = new Voxels(); for (const it of TR.v) all.set(...it); for (const it of v) all.set(...it);
    const onPath = (x, z) => (x >= -1 && x <= 2) || (z <= -47 && z >= -73 && x >= -3 && x <= 4) || (z <= -73 && x >= -3 && x <= 4);
    st.add(decoMesh([...scatterDeco(all, 0, -20, 30, 5, 0.22, onPath), ...scatterDeco(all, 0, -60, 70, 6, 0.08, onPath), ...scatterDeco(all, 0, -130, 70, 7, 0.06, onPath)]));
    // 地平线：生成范围以外铺一大片地，雾把边藏起来
    const farGround = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshLambertMaterial({ color: '#4f7a3a' }));
    farGround.rotation.x = -Math.PI / 2; farGround.position.set(0, -1.6, -60); farGround.receiveShadow = true; st.add(farGround);
    // 第五轮：城门不再是铁块，是一道紫色的结界（踩压力板以后命令方块把它打碎）
    const gate = new THREE.Group();
    { const bm = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 0.25), new THREE.MeshBasicMaterial({ color: '#9a48ff', transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
      bm.position.set(1, 2.5, -46.5); gate.add(bm); gate.userData.box = bm;
      const rn = F.makeRune('#e0b0ff'); rn.rotation.set(0, 0, 0); rn.position.set(1, 2.5, -46.3); rn.scale.setScalar(2.7); rn.visible = true; gate.add(rn); gate.userData.rune = rn;
      const pl = new THREE.PointLight('#b060ff', 3, 7, 1.6); pl.position.set(1, 2.5, -45.6); gate.add(pl); st.add(gate); }
    const chest = makeChest(); at(chest, R.CHEST[0] + 0.5, 1, R.CHEST[2] + 0.5, Math.PI); st.add(chest);
    // NPC：村长（棕色袍子）、古城的长老（深蓝袍子）
    const chief = makeVillager({ robe: '#7a5236', robeD: '#5e3d26' }); at(chief, R.CHIEF[0], R.CHIEF[1], R.CHIEF[2], 0); st.add(chief);
    const elder = makeVillager({ robe: '#2f4a6e', robeD: '#22364f', skin: '#d8b49a' }); at(elder, R.ELDER[0], R.ELDER[1], R.ELDER[2], 0); st.add(elder);
    // 压力板（石头色）
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.875, 0.0625, 0.875), new THREE.MeshLambertMaterial({ color: '#8a8a8e' }));
    plate.position.set(R.PLATE[0] + 0.5, R.PLATE[1] + 0.03, R.PLATE[2] + 0.5); plate.receiveShadow = true; st.add(plate);
    // 命令方块亮一下的光
    const cmdGlow = new THREE.PointLight('#ffb070', 0, 5, 1.6); cmdGlow.position.set(R.CMD[0] + 0.5, R.CMD[1] + 0.9, R.CMD[2] + 0.9); st.add(cmdGlow);
    const lamps = [];
    for (const [k, type] of R.CELLS) { if (type !== 'glow_gold') continue; const [x, y, z] = k.split(',').map(Number); const on = blockMesh('glow_gold', 1), off = blockMesh('dark_planks', 1); for (const m of [on, off]) { m.position.set(x + 0.5, y + 0.5, z + 0.5); st.add(m); } lamps.push({ on, off, d: Math.hypot(x + 0.5 - 0.5, z + 0.5 + 116) }); }
    lamps.sort((a, b) => a.d - b.d); lamps.forEach((l, i) => { l.rank = i; });
    // 闪电：几段折线（细长的发光方块）
    const boltMat = new THREE.MeshBasicMaterial({ color: '#e8f0ff', toneMapped: false, fog: false });
    const bolts = [[-7, -112], [8, -121], [-4, -127], [6, -110]].map(([bx, bz], k) => { const g = new THREE.Group(); let x = bx, y = 40, z = bz; const r0 = rng(50 + k); while (y > 4) { const nx = x + (r0() - 0.5) * 3, ny = y - 3 - r0() * 3, nz = z + (r0() - 0.5) * 3; const len = Math.hypot(nx - x, ny - y, nz - z); const m = new THREE.Mesh(new THREE.BoxGeometry(0.18, len, 0.18), boltMat); m.position.set((x + nx) / 2, (y + ny) / 2, (z + nz) / 2); m.lookAt(nx, ny, nz); m.rotateX(Math.PI / 2); g.add(m); x = nx; y = ny; z = nz; } g.visible = false; st.add(g); return g; });
    const aura = new THREE.PointLight('#c080ff', 0, 12, 1.4); st.add(aura);
    const fx = new Bursts(1600); st.add(fx.mesh);
    const motes = new Motes(240, [[-16, 0, -130], [16, 16, 8]], { color: '#fff6e0', size: 0.04, opacity: 0.3, seed: 9 }); st.add(motes);
    const mists = [];
    return { st, v, gate, chest, chief, elder, plate, cmdGlow, fx, motes, mists, lamps, bolts, aura };
  });
}

// =================================================================== 模拟
const A = { L, w: wordTime };
function game() {
  return once('game', () => {
    const G = R.build(Sim, TL.duration + 1, A);
    // 每个人的血量：按 hits 一下下扣
    G.hpAt = (id, t) => { const m = R.MOBS.find(q => q.id === id); const max = id === 'me' ? 20 : m.hp; return Math.max(0, max - G.hits.filter(h => h[2] === id && h[0] <= t).reduce((s, h) => s + h[3], 0)); };
    G.maxHp = id => (id === 'me' ? 20 : R.MOBS.find(q => q.id === id).hp);
    G.chestT = G.me.when('openChest');
    return G;
  });
}

// =================================================================== 第一人称的手（拿剑；原版 ItemInHandRenderer 的变换）
function makeHand() {
  const PX = 0.9 / 16;
  const pl = makePlayer({ skin: { shirt: '#3a7bd5', seed: 2 } });
  const arm = new THREE.Mesh(pl.armR.children[0].geometry, pl.armR.children[0].material);
  const root = new THREE.Group(), sway = new THREE.Group(), equip = new THREE.Group(), swing = new THREE.Group(), grip = new THREE.Group();
  root.add(sway); sway.add(equip); equip.add(swing); swing.add(grip);
  grip.add(arm); arm.position.set(0, -6 * PX, 0);
  const hand = new THREE.Group(); hand.position.set(0, -11 * PX, -1 * PX); grip.add(hand);
  const items = { sword_iron: itemMesh('sword', 'sword_iron', 0.62), sword_diamond: itemMesh('sword', 'sword_diamond', 0.62), sword_jade: itemMesh('sword', 'sword_jade', 0.66) };
  // 第五轮：玉剑一直带着一层淡淡的绿光
  const jg = F.makeOrb('#7fffb0', 0.32); { const bb = new THREE.Box3().setFromObject(items.sword_jade), c = new THREE.Vector3(); bb.getCenter(c); jg.position.copy(c); jg.visible = true; items.sword_jade.add(jg); }
  let cur = null;
  return {
    group: root,
    update(s, sw, held, bv) {
      if (held.item !== cur) {
        if (cur && items[cur]) hand.remove(items[cur]);
        cur = held.item;
        const m = cur && items[cur];
        if (m) { m.position.set(0.0, -0.02, -0.12); m.rotation.set(-Math.PI / 2 - 0.35, Math.PI / 2 - 0.15, 0.25); hand.add(m); }
      }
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

// =================================================================== 怪、Boss、别的玩家
// 第五轮：动作层（模拟给出位置和朝向，这里按怪的种类加上“活”的动作：僵尸摇晃、扑咬，骷髅拉弓瞄准，小妖蹦跳，
//   挨打往后一仰，死了倒下再化成光；Boss 呼吸、举剑蓄力再砸、怒吼）
function poseAgent(P, a, t, o = {}) {
  const kind = o.kind, dead = a.deadAt, s = sample(a, Math.min(t, dead + 0.02)), l = limbs(s), sw = swingAt(a, t);
  const sp = Math.hypot(s.vx, s.vz), mv = clamp(sp / 3), seed = o.seed || 0;
  let y = s.y, lean = 0, roll = 0;
  if (o.rise !== undefined) { const k = clamp((t - o.rise) / 1.3); y -= (1 - E.outCubic(k)) * 1.9; lean += (1 - k) * 0.5; roll += Math.sin(t * 14) * 0.08 * (1 - k); }
  at(P, s.x, y, s.z, Math.PI - s.body);
  P.legR.rotation.set(l.legR, 0, 0); P.legL.rotation.set(l.legL, 0, 0);
  P.armR.rotation.set(l.armR, 0, 0.05); P.armL.rotation.set(l.armL, 0, -0.05);
  P.armR.rotation.y = 0; P.armL.rotation.y = 0;
  let d = s.yaw - s.body; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  let hx = -s.pitch, hy = -d, hz = 0;
  const idle = clamp(1 - mv * 2) * (o.aggro === undefined || t < o.aggro ? 1 : 0.3);
  hy += idle * 0.55 * Math.sin(t * 0.7 + seed * 1.7) * Math.sin(t * 0.23 + seed);       // 没进入战斗前：东张西望
  if (kind === 'zombie' || kind === 'minion') {
    const fl = kind === 'minion' ? 1.6 : 1;
    P.armR.rotation.x = -1.45 + l.armR * 0.2 + 0.12 * Math.sin(t * 2.3 * fl + seed); P.armL.rotation.x = -1.45 + l.armL * 0.2 + 0.12 * Math.sin(t * 2.1 * fl + seed + 1);
    roll += Math.sin(s.walked * 1.3 + seed) * 0.09 * (0.4 + mv) + 0.03 * Math.sin(t * 1.4 + seed);
    hz = 0.18 * Math.sin(t * 0.9 + seed); lean += 0.12;
    if (sw !== null) { const k = Math.sin(Math.sqrt(sw) * Math.PI); lean += 0.4 * k; P.armR.rotation.x = -1.45 - 0.7 * k; P.armL.rotation.x = -1.45 - 0.7 * k; }   // 往前一扑
    if (kind === 'minion') y += Math.abs(Math.sin(t * 9 + seed)) * 0.28 * mv;                 // 小妖：一蹦一蹦
  }
  if (kind === 'skeleton') {
    roll += 0.04 * Math.sin(t * 1.7 + seed);
    for (const sh of o.shots || []) {
      const u = (t - (sh.t - 1.2)) / 1.75; if (u < 0 || u > 1) continue;
      const aim = E.outCubic(clamp(u / 0.18)) * (1 - clamp((u - 0.88) / 0.12)), draw = clamp((u - 0.18) / 0.5), rel = t >= sh.t;
      P.armR.rotation.x = lerp(P.armR.rotation.x, -Math.PI / 2 - s.pitch, aim); P.armR.rotation.y = lerp(0, 0.1, aim);
      P.armL.rotation.x = lerp(P.armL.rotation.x, -Math.PI / 2 - s.pitch, aim); P.armL.rotation.y = lerp(0, rel ? 0.2 : 0.2 + 0.7 * draw, aim);
      lean += (rel ? -0.1 * (1 - clamp((t - sh.t) / 0.3)) : 0);
    }
  }
  if (kind === 'boss') {
    P.body.scale.set(1, 1 + 0.018 * Math.sin(t * 2.2), 1);                          // 呼吸
    roll += 0.05 * Math.sin(t * 1.1) + Math.sin(s.walked * 0.9) * 0.06 * mv;          // 走起来很沉，左右晃
    lean += 0.05;
    for (const th of o.slams || []) {
      const w0 = th - 0.7;
      if (t >= w0 && t < th - 0.08) { const k = E.outCubic((t - w0) / 0.62); P.armR.rotation.x = -3.0 * k; P.armL.rotation.x = -2.7 * k; lean -= 0.22 * k; hx -= 0.25 * k; }
      else if (t >= th - 0.08 && t < th + 0.5) { const k = E.outCubic(clamp((t - th + 0.08) / 0.12)), back = clamp((t - th - 0.15) / 0.35); P.armR.rotation.x = lerp(-3.0, -0.5, k) * (1 - back) + P.armR.rotation.x * back; P.armL.rotation.x = lerp(-2.7, -0.6, k) * (1 - back); lean += 0.35 * k * (1 - back); }
    }
    if (o.roar !== undefined && t >= o.roar - 0.4 && t < o.roar + 1.8) {
      const k = Math.min(E.outCubic(clamp((t - o.roar + 0.4) / 0.4)), clamp((o.roar + 1.8 - t) / 0.4));
      hx = lerp(hx, -0.7, k); lean -= 0.25 * k; P.armR.rotation.z = lerp(0.05, 1.3, k); P.armL.rotation.z = lerp(-0.05, -1.3, k); P.armR.rotation.x *= 1 - k; P.armL.rotation.x *= 1 - k;
      roll += 0.04 * Math.sin(t * 40) * k;
    } else { P.armR.rotation.z = 0.05; P.armL.rotation.z = -0.05; }
    if (o.raise) { const k = o.raise; P.armR.rotation.x = lerp(P.armR.rotation.x, -2.9, k); }
  }
  if (sw !== null && kind !== 'zombie' && kind !== 'minion' && kind !== 'boss') { const k = Math.sin(Math.sqrt(sw) * Math.PI); P.armR.rotation.x = -1.6 * k - 0.2; P.armR.rotation.y = -0.4 * k; }
  // 挨打：往后一仰
  for (const kk of a.kicks) if (t >= kk.t && t < kk.t + 0.45) { const u = (t - kk.t) / 0.45; lean -= 0.4 * (1 - u) * (1 - u); hx += 0.2 * (1 - u); }
  if (o.cheer) { const c = o.cheer, ph = t * 7 + seed * 2; P.armR.rotation.set(0, 0, 2.6 * c + 0.25 * Math.sin(ph)); P.armL.rotation.set(0, 0, -2.6 * c - 0.25 * Math.sin(ph + 1)); y += Math.abs(Math.sin(ph * 0.5)) * 0.35 * c; hx -= 0.25 * c; }
  P.group.position.y = y;
  P.head.rotation.set(hx, hy, hz);
  P.body.position.y = 0; P.body.rotation.set(lean, 0, roll);
  const hurt = a.kicks.some(k => t >= k.t && t < k.t + 0.5) || t >= dead;
  P.material.color.set(hurt ? '#ff6060' : (P.base || '#ffffff'));
  if (P.cape) P.cape.rotation.x = 0.15 + 0.12 * Math.sin(t * 3.1) + Math.min(0.5, sp * 0.12) + Math.max(0, -lean) * 0.8;
  if (t >= dead) { const k = E.inCubic(clamp((t - dead) / 0.5)); P.body.rotation.z = k * Math.PI / 2; P.body.position.y = k * 0.1; const g = clamp((t - dead - 0.5) / 0.3); P.group.scale.setScalar((P.s0 || 1) * (1 - 0.6 * g)); }
  else P.group.scale.setScalar(P.s0 || 1);
  P.group.visible = t < dead + 0.78 && (o.from === undefined || t >= o.from);
  return s;
}

// =================================================================== 过场（RPG 地图开场 / 结尾的“过场动画”：镜头沿平滑样条飞，不抖）
function TT() { const G = game(); return once('TT', () => ({ pro: R.PRO.end, introEnd: L('R01').start - 0.4, p2: G.p2, fly0: L('N07').start - 0.4, orbit1: L('N07').start + 9.6, dawn: L('R21').start })); }
function cat(p0, p1, p2, p3, u) { const u2 = u * u, u3 = u2 * u; return p1.map((_, i) => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * u + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * u2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * u3)); }
function spline(keys, k) { const n = keys.length - 1, f = clamp(k) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i; const g = j => keys[Math.max(0, Math.min(n, j))]; return cat(g(i - 1), g(i), g(i + 1), g(i + 2), u); }
const eyeOf = (a, t) => { const s = sample(a, t), cp = Math.cos(s.pitch); return { pos: [s.x, s.y + s.eye, s.z], tgt: [s.x + Math.sin(s.yaw) * cp * 6, s.y + s.eye + Math.sin(s.pitch) * 6, s.z - Math.cos(s.yaw) * cp * 6] }; };
const mixv = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
function cutCam(t) {
  const T = TT(), G = game(), PR = R.PRO;
  if (t < T.pro) {
    // 第五轮序章（夜里）：A 院子里的封印碎掉、光柱冲上天 → B 镜头抬起来看塔顶：Boss 现身、怒吼 → C 田野里僵尸从土里爬出来
    if (t < 4.3) { const k = E.inOutSine(t / 4.3), up = E.inOutSine(clamp((t - PR.shatter) / 1.1)); return { pos: mixv([0.5, 5.3, -103.2], [0.5, 6.4, -107.6], k), tgt: mixv(mixv([0.5, 4.2, -118.5], [0.5, 5.6, -119], k), [0.5, 17, -121], up) }; }
    if (t < PR.fieldCut) { const k = E.inOutSine((t - 4.3) / (PR.fieldCut - 4.3)); return { pos: mixv([8.5, 15.5, -110.5], [4.2, 21.8, -117.0], k), tgt: mixv([0.5, 17, -121], [R.ROOF[0], R.ROOF[1] + 2.4, R.ROOF[2]], E.outCubic(clamp((t - 4.3) / 1.2))) }; }
    const k = E.inOutSine((t - PR.fieldCut) / (T.pro - PR.fieldCut));
    return { pos: mixv([1.2, 1.3, -24.6], [0.8, 2.1, -22.8], k), tgt: mixv([1.4, 1.5, -30.2], [0.5, 5.0, -40], E.inOutSine(clamp((t - 10.0) / 1.2))) };
  }
  if (t < T.introEnd) {
    const e = eyeOf(G.me, T.introEnd), k = E.inOutSine((t - T.pro) / (T.introEnd - T.pro));
    // 天亮：从塔的上空起飞 → 掠过古城、湖边 → 顺着山谷一路飞过城墙、田野 → 落到正在被僵尸袭击的村口，接上第一人称
    const P = [[0.5, 44, -160], [-12, 33, -128], [-26, 24, -94], [-14, 15, -58], [0.5, 8, -16], [0.5, 4.0, 6.5], e.pos];
    const Q = [[0.5, 14, -125], [0.5, 9, -112], [0, 5, -86], [0.5, 3, -50], [0.5, 2, -8], [-0.5, 1.8, -4], e.tgt];
    return { pos: spline(P, k), tgt: spline(Q, k) };
  }
  if (t >= T.fly0) {
    // 第五轮结尾：第三人称绕着主角转（举起玉剑，队友、村长、长老在欢呼）→ 往后拉高，看整座古城、金色光柱和烟花
    const h = sample(G.me, T.fly0), H0 = [h.x, h.y, h.z];
    const orbit = tt => { const u = E.inOutSine(clamp((tt - T.fly0) / (T.orbit1 - T.fly0))), th = Math.PI * lerp(0.42, -0.4, u), r = lerp(3.6, 6.4, u), hh = lerp(0.9, 2.8, u);
      return { pos: [H0[0] + Math.sin(th) * r, H0[1] + hh, H0[2] + Math.cos(th) * r], tgt: mixv([H0[0], H0[1] + 1.7, H0[2]], [0.5, 12, -125], 0.3 * u) }; };
    if (t < T.orbit1) return orbit(t);
    const o = orbit(T.orbit1), k = E.inOutSine(clamp((t - T.orbit1) / (L('R22').end + 0.8 - T.orbit1)));
    return { pos: spline([o.pos, [0.5, 9, -103], [0.5, 20, -86], [0.5, 32, -68]], k), tgt: spline([o.tgt, [0.5, 11, -122], [0.5, 15, -127], [0.5, 19, -134]], k) };
  }
  return null;
}

// =================================================================== 每一帧
function skyAt(t) {
  const T = TT(); const m = once('sky', () => [['night', 0], ['night', T.pro - 0.45], ['cine_dawn', T.pro + 0.1], ['cine_morning', T.introEnd], ['cine_day', L('R05').start], ['cine_day', L('R14').start - 2], ['cine_morning', L('R16').start], ['cine_morning', T.p2], ['night', T.p2 + 1.6], ['night', T.fly0 + 0.3], ['cine_dawn', T.fly0 + 4.5], ['cine_morning', T.fly0 + 13], ['cine_morning', TL.duration + 2]]);
  const NIGHT = once('nightPreset', () => mixPreset('cine_moon', 'cine_dusk', 0.38));
  const P = n => (n === 'night' ? NIGHT : n);
  for (let i = 0; i < m.length - 1; i++) if (t < m[i + 1][1]) return m[i][0] === m[i + 1][0] ? P(m[i][0]) : mixPreset(P(m[i][0]), P(m[i + 1][0]), E.inOutSine(prog(t, m[i][1], m[i + 1][1] - m[i][1])));
  return P(m[m.length - 1][0]);
}
const inDungeon = s => s.z < -47.3 && s.z > -72.5;
function gameFrame(t) {
  const S = rpgWorld(), G = game(), st = S.st;
  st.setPreset(skyAt(t));
  S.motes.update(t); S.mists.forEach(m => m.update(t)); S.fx.update(t);
  if (!S.burst) {
    // 砍中：一小撮红色碎屑；怪死了冒白烟；Boss 死了放一大团金光
    for (const [tt, who, tgt] of G.hits) { if (who !== 'me') continue; const s = sample(G[tgt], tt); S.fx.add(tt, [s.x, s.y + (tgt === 'boss' ? 2.2 : 1.2), s.z], { n: 10, speed: 1.4, gravity: 6, size: 0.06, colors: ['#ff5555', '#aa2222'], seed: Math.round(tt * 31), life: 0.5 }); }
    { const a = G.boss, s = sample(a, a.deadAt); S.fx.add(a.deadAt + 0.75, [s.x, s.y + 0.6, s.z], { n: 160, speed: 3, gravity: -0.6, size: 0.16, colors: ['#ffd36a', '#fff2b0', '#ffffff'], seed: 46, life: 1.2, up: 0.6 }); }
    // 从土里爬出来：一圈土块往外溅（田野的僵尸、序章里的僵尸）
    const dirt = (tt, x, z, seed) => S.fx.add(tt, [x, 1.05, z], { n: 34, speed: 2.2, gravity: 9, size: 0.11, colors: ['#6b4a2a', '#8a6038', '#4a7a30', '#3e2a18'], seed, life: 1.0, up: 1.2 });
    for (const [id, tt] of Object.entries(G.rise)) { const s0 = sample(G[id], tt); dirt(tt, s0.x, s0.z, 60 + id.charCodeAt(1)); dirt(tt + 0.6, s0.x, s0.z, 70 + id.charCodeAt(1)); }
    R.PRO.rise.forEach((tt, k) => { const p = R.PRO_ZOMBIES[k]; dirt(tt, p[0], p[2], 80 + k); dirt(tt + 0.6, p[0], p[2], 85 + k); });
    // Boss 从塔顶跳下来落地：一圈碎石
    { const s0 = sample(G.boss, G.bossDrop + 0.6); S.fx.add(G.bossDrop + 0.6, [s0.x, s0.y + 0.1, s0.z], { n: 70, speed: 4, gravity: 9, size: 0.14, colors: ['#8a8a8a', '#c9b48a', '#5a5a5a'], seed: 91, life: 1.2, up: 1.5 }); }
    S.fx.add(G.openAt, [R.CMD[0] + 0.5, R.CMD[1] + 1.1, R.CMD[2] + 0.5], { n: 24, speed: 0.8, gravity: -1, size: 0.07, colors: ['#ffd090', '#ffffff'], seed: 7, life: 0.9 });
    for (const id of ['m1', 'm2', 'm3']) { const s0 = sample(G[id], G.spawn); S.fx.add(G.spawn, [s0.x, s0.y + 0.8, s0.z], { n: 50, speed: 1.6, gravity: -0.8, size: 0.12, colors: ['#8a4ad8', '#d0a0ff', '#2a1040'], seed: 90 + id.charCodeAt(1), life: 1.0 }); }
    S.fx.add(G.p2, [0.5, 6.5, -116.5], { n: 120, speed: 4, gravity: 1, size: 0.12, colors: ['#8a4ad8', '#ffffff'], seed: 99, life: 1.2 });
    S.burst = true;
  }
  // 金色的灯：Boss 第二阶段一入夜就灭；打完以后从院子往外一盏盏亮
  { const T = TT(); S.lamps.forEach(l => { const lit = !(t >= T.p2 + 0.4 && t < T.fly0 + 1.2 + l.rank * 0.11) && !(t >= R.PRO.roar + 0.2 && t < T.pro); l.on.visible = lit; l.off.visible = !lit; }); }
  // 闪电
  { const T = TT(), G2 = game(); const lt = [T.p2 + 0.15, T.p2 + 2.4, T.p2 + 4.6, G2.bossDie - 0.25]; S.bolts.forEach((b, k) => { b.visible = t >= lt[k] && t < lt[k] + 0.22; }); }
  { const T = TT(), G2 = game(), b = sample(G2.boss, Math.min(t, G2.bossDie)); S.aura.position.set(b.x, b.y + 3, b.z); S.aura.intensity = 6 * env(t, T.p2, G2.bossDie + 0.6, 0.8, 0.6); }
  // 大门：命令方块执行的那一刻消失；命令方块亮一下
  S.gate.visible = t < G.openAt; S.gate.userData.box.material.opacity = 0.32 + 0.12 * Math.sin(t * 5); S.gate.userData.rune.rotation.z = t * 0.7; S.gate.userData.rune.material.opacity = 0.7 + 0.3 * Math.sin(t * 3);
  S.cmdGlow.intensity = 3.5 * env(t, G.openAt - 0.15, G.openAt + 1.2, 0.1, 0.8);
  const me = sample(G.me, t);
  S.plate.scale.y = Math.abs(me.x - R.PLATE[0] - 0.5) < 0.8 && Math.abs(me.z - R.PLATE[2] - 0.5) < 0.8 && me.y < 1.1 ? 0.5 : 1;
  S.chest.setOpen(E.outCubic(prog(t, G.chestT, 0.25)) * (1 - prog(t, G.chestT + 1.5, 0.25)));
  // NPC 看着我（头转过去）
  for (const [npc, p] of [[S.chief, R.CHIEF], [S.elder, R.ELDER]]) { const yaw = Math.atan2(me.x - p[0], me.z - p[2]) - npc.group.rotation.y; npc.pose({ look: [clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -1, 1), 0.1] }); }
  // 怪、Boss、别的玩家
  if (!S.models) {
    S.models = {};
    for (const m of R.MOBS) { const P = makeMob(m.kind); st.add(P); S.models[m.id] = P; }
    S.allies = R.ALLIES.map((a, k) => { const P = makePlayer({ classic: ['alex_blue', 'steve_red'][k] }); st.add(P); P.hold(itemMesh('sword', 'sword_iron', 0.5)); return P; });
    // 序章用的：塔顶的 Boss、田野里爬出来的三只僵尸；结尾第三人称用的“我”
    S.pro = { boss: makeMob('boss'), zs: R.PRO_ZOMBIES.map(() => makeMob('zombie')) }; st.add(S.pro.boss); S.pro.zs.forEach(z => st.add(z));
    S.hero = makePlayer({ skin: { shirt: '#3a7bd5', seed: 2 } }); S.hero.hold(itemMesh('sword', 'sword_jade', 0.6)); st.add(S.hero);
    S.heroGlow = F.makeOrb('#7fffb0', 1.6); st.add(S.heroGlow); S.heroLight = new THREE.PointLight('#ffe0a0', 0, 16, 1.2); st.add(S.heroLight);
    S.mobOpt = {};
    for (const m of R.MOBS) {
      const a = G[m.id], ch = a.tasks.find(k => k.kind === 'chase');
      S.mobOpt[m.id] = { kind: m.kind, seed: m.id.charCodeAt(1) + m.id.length * 3, aggro: ch ? ch.t0 : undefined, rise: G.rise[m.id], from: m.kind === 'minion' ? G.spawn : G.rise[m.id] ?? (m.kind === 'boss' ? G.bossDrop : undefined),
        shots: (G.shots || []).filter(q => q.from === m.id), slams: m.kind === 'boss' ? G.hits.filter(h => h[1] === 'boss').map(h => h[0]) : [], roar: m.kind === 'boss' ? G.p2 + 0.2 : undefined };
    }
  }
  const T5 = TT(), endK = clamp((t - T5.fly0 - 0.4) / 0.6);
  for (const m of R.MOBS) {
    const P = S.models[m.id], s0 = poseAgent(P, G[m.id], t, S.mobOpt[m.id]);
    // Boss 从塔顶跳下来：从塔顶划一道弧线落到院子里
    if (m.kind === 'boss' && t < G.bossDrop + 0.6) { const k = clamp((t - G.bossDrop) / 0.6); P.group.position.set(lerp(R.ROOF[0], s0.x, k), lerp(R.ROOF[1], s0.y, k) + Math.sin(k * Math.PI) * 3, lerp(R.ROOF[2], s0.z, k)); }
  }
  R.ALLIES.forEach((a, k) => poseAgent(S.allies[k], G[a.id], t, { from: L('R12').start - 1.6, seed: 5 + k * 3, cheer: endK }));
  // 序章：塔顶的 Boss（一团紫光里现身 → 举剑怒吼），田野里的僵尸从土里爬出来
  { const PR = R.PRO, B = S.pro.boss, on = t >= PR.mat && t < T5.pro;
    B.group.visible = on && t < PR.fieldCut;
    if (B.group.visible) {
      at(B, R.ROOF[0], R.ROOF[1], R.ROOF[2], 0); B.group.scale.setScalar(B.s0 * (0.4 + 0.6 * E.outBack(clamp((t - PR.mat) / 0.4))));
      const rk = Math.min(E.outCubic(clamp((t - PR.roar + 0.5) / 0.5)), 1), br = Math.sin(t * 2.2);
      B.body.scale.set(1, 1 + 0.02 * br, 1); B.head.rotation.set(-0.15 - 0.55 * rk * clamp((PR.roar + 1.6 - t) / 0.5 + 0.3), 0, 0);
      B.armR.rotation.set(-2.95 * rk, 0, 0.05); B.armL.rotation.set(0, 0, -0.05 - 1.25 * rk); B.legR.rotation.set(0, 0, 0); B.legL.rotation.set(0, 0, 0);
      B.body.rotation.set(-0.22 * rk * clamp((PR.roar + 1.6 - t) / 0.5 + 0.4) + 0.02 * Math.sin(t * 40) * env(t, PR.roar, PR.roar + 1.4, 0.05, 0.4), 0, 0.04 * Math.sin(t * 1.1));
      if (B.cape) B.cape.rotation.x = 0.3 + 0.2 * Math.sin(t * 4.3) + 0.3 * rk;
    }
    S.pro.zs.forEach((Z, k) => {
      const t0 = PR.rise[k], p = R.PRO_ZOMBIES[k]; Z.group.visible = t >= t0 && t < T5.pro; if (!Z.group.visible) return;
      const u = clamp((t - t0) / 1.3), sd = k * 2.1;
      at(Z, p[0], p[1] - (1 - E.outCubic(u)) * 1.9, p[2], 0.3 * (k - 1) + Math.PI * 0 );
      Z.armR.rotation.set(-1.45 + 0.15 * Math.sin(t * 2.3 + sd), 0, 0.05); Z.armL.rotation.set(-1.45 + 0.15 * Math.sin(t * 2.1 + sd + 1), 0, -0.05);
      Z.legR.rotation.set(0, 0, 0); Z.legL.rotation.set(0, 0, 0);
      Z.head.rotation.set(-0.1, 0.5 * Math.sin(t * 0.8 + sd), 0.2 * Math.sin(t * 0.9 + sd));
      Z.body.rotation.set(0.12 + 0.5 * (1 - u), 0, 0.08 * Math.sin(t * 1.6 + sd) + 0.1 * Math.sin(t * 14) * (1 - u));
    });
  }
  // 序章的光：封印处一团紫光；Boss 现身以后跟到塔顶
  { if (!S.proLight) { S.proLight = new THREE.PointLight('#b060ff', 0, 34, 1.1); st.add(S.proLight); }
    const PR = R.PRO, onRoof = t >= PR.mat - 0.3, fld = t >= PR.fieldCut; S.proLight.position.set(...(fld ? [1.2, 3.2, -26.5] : onRoof ? [R.ROOF[0], R.ROOF[1] + 3, R.ROOF[2] + 3] : [R.SEAL[0], R.SEAL[1] + 2, R.SEAL[2]]));
    S.proLight.intensity = (fld ? 5 : 9) * env(t, 0, TT().pro, 0.8, 0.3) * (1 + 0.3 * Math.sin(t * 9)) + (t >= PR.shatter && t < PR.shatter + 1.5 ? 25 * (1 - (t - PR.shatter) / 1.5) : 0); }
  // 结尾：第三人称的“我”举起玉剑；村长和长老也来到院子里
  { const on = t >= T5.fly0; S.hero.group.visible = on; S.heroGlow.visible = on; if (!on) S.heroLight.intensity = 0;
    if (on) {
      const h = sample(G.me, T5.fly0), yaw = 0, rk = E.outBack(clamp((t - T5.fly0 - 0.5) / 0.7));
      at(S.hero, h.x, h.y, h.z, yaw); S.hero.pose({ look: [0, 0.35 * rk] });
      S.hero.armR.rotation.set(-2.95 * rk, 0, 0.1); S.hero.armL.rotation.set(0, 0, -0.05 - 0.4 * rk);
      S.hero.body.rotation.set(-0.06 * rk, 0, 0);
      const tip = new THREE.Vector3(0, -22 * 0.9 / 16, 3 * 0.9 / 16); S.hero.armR.updateWorldMatrix(true, false); tip.applyMatrix4(S.hero.armR.matrixWorld);
      S.heroGlow.position.copy(tip); S.heroLight.position.set(h.x, h.y + 3.5, h.z + 1.5); S.heroLight.intensity = 6 * rk; S.heroGlow.scale.setScalar((1.2 + 0.3 * Math.sin(t * 6)) * rk); S.heroGlow.material.opacity = 0.9;
      at(S.chief, -2.2, 4, -119.6, 0.4); at(S.elder, 3.0, 4, -119.8, -0.4);
    } else { at(S.chief, R.CHIEF[0], R.CHIEF[1], R.CHIEF[2], 0); at(S.elder, R.ELDER[0], R.ELDER[1], R.ELDER[2], 0); }
  }
  // 我：相机 = 眼睛
  // 挨打时镜头往一边歪一下（原版的 hurtCameraEffect：10 tick，sin(k⁴·π)·14°）
  let roll = 0; for (const kk of G.me.kicks) if (t >= kk.t && t < kk.t + 0.5) { const k = 1 - (t - kk.t) / 0.5; roll = -Math.sin(k * k * k * k * Math.PI) * 14 * Math.PI / 180; }
  const bv = placeCamera(st.camera, me, { roll });
  const cut = cutCam(t);
  if (cut) { st.camera.rotation.order = 'YXZ'; st.camera.position.set(...cut.pos); st.camera.lookAt(...cut.tgt); st.camera.updateMatrixWorld(); }
  if (st.camera.fov !== 70) { st.camera.fov = 70; st.camera.updateProjectionMatrix(); }
  st.focus.set(cut ? cut.tgt[0] : me.x, cut ? cut.tgt[1] - 2 : me.y, cut ? cut.tgt[2] : me.z); st.placeSun();
  if (!S.hand) { S.hand = makeHand(); st.camera.add(S.hand.group); }
  if (!S.fxr) S.fxr = setupFX(st, G, TT());
  const shake = S.fxr.update(t);
  if (shake) { st.camera.translateX(shake[0] * (cut ? 0.6 : 1)); st.camera.translateY(shake[1] * (cut ? 0.6 : 1)); }
  S.hand.group.visible = !cut;
  S.hand.update(me, swingAt(G.me, t), heldAt(G.me, t), bv);
  if (S.coverMe) S.coverMe.group.visible = false;
  return st;
}

// =================================================================== 2D：对话框、任务、血条、伤害数字、Boss 血条、进度、卡片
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
// NPC 对话框（RPG 地图里用命令做的那种：名字 + 一行行打出来的字），放在屏幕中间偏上，不挡字幕
function dialog(g, t, t0, t1, name, text) {
  const a = env(t, t0, t1, 0.2, 0.3); if (a <= 0) return;
  const n = Math.floor(clamp((t - t0 - 0.2) / 0.06, 0, text.length));
  const w = 980, h = 150, x = W / 2 - w / 2, y = 120;
  g.save(); g.globalAlpha = a;
  g.fillStyle = 'rgba(12,10,20,0.78)'; g.fillRect(x, y, w, h);
  g.fillStyle = '#c9a227'; g.fillRect(x, y, w, 4); g.fillRect(x, y + h - 4, w, 4);
  HUD.mcText(g, `[${name}]`, x + 32, y + 50, { size: 32, color: '#ffd36a' });
  HUD.mcText(g, text.slice(0, n), x + 32, y + 104, { size: 34, color: '#ffffff' });
  g.restore();
}
function actionBar(g, t, t0, str, color = '#ffaa00', dur = 2.4) {
  const a = env(t, t0, t0 + dur, 0.15, 0.4); if (a <= 0) return;
  g.save(); g.globalAlpha = a; HUD.mcText(g, str, W / 2, H * 0.6, { size: 34, color, align: 'center' }); g.restore();
}
const project = (st, x, y, z) => { const v = new THREE.Vector3(x, y, z).project(st.camera); return v.z > 1 ? null : [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
// 怪头上的名字和血条；砍中时飘起来的伤害数字
function mobLabels(g, t, st) {
  const G = game();
  for (const m of R.MOBS) {
    if (m.id === 'boss') continue;
    const a = G[m.id]; if (t >= a.deadAt + 0.6 || (m.kind === 'minion' && t < G.spawn) || (G.rise[m.id] !== undefined && t < G.rise[m.id] + 1.1)) continue;
    const s = sample(a, Math.min(t, a.deadAt));
    const zone = z => (z > -47 ? 0 : z > -72.5 ? 1 : 2);
    if (zone(s.z) !== zone(st.camera.position.z)) continue;           // 隔着墙的怪不显示名字
    const p = project(st, s.x, s.y + 2.3, s.z); if (!p) continue;
    const d = Math.hypot(s.x - st.camera.position.x, s.z - st.camera.position.z); if (d > 14) continue;
    const hp = G.hpAt(m.id, t), k = clamp(1.4 - d / 14);
    g.save(); g.globalAlpha = k;
    HUD.mcText(g, `${{ zombie: '僵尸', skeleton: '骷髅', minion: '小妖' }[m.kind]}  ${hp}/${m.hp}`, p[0], p[1], { size: 26, color: hp < m.hp / 2 ? '#ff5555' : '#ffffff', align: 'center' });
    g.restore();
  }
  for (const [tt, who, tgt, dmg] of G.hits) {
    if (who !== 'me' || t < tt || t > tt + 0.9) continue;
    const s = sample(G[tgt], tt), u = (t - tt) / 0.9, p = project(st, s.x + 0.3, s.y + (tgt === 'boss' ? 3.4 : 2.0) + u * 0.8, s.z); if (!p) continue;
    g.save(); g.globalAlpha = 1 - u * u;
    HUD.mcText(g, `-${dmg}`, p[0], p[1], { size: 40 - u * 8, color: dmg >= 15 ? '#ffaa00' : '#ffff55', align: 'center' });
    g.restore();
  }
}
function bossBar(g, t) {
  const G = game(), a = env(t, L('R20').start - 0.6, G.bossDie + 1.2, 0.3, 0.4); if (a <= 0) return;
  const hp = G.hpAt('boss', t) / G.maxHp('boss'), w = 760, x = W / 2 - w / 2, y = 64;
  g.save(); g.globalAlpha = a;
  HUD.mcText(g, '古城之主', W / 2, y - 12, { size: 30, color: '#ffffff', align: 'center' });
  g.fillStyle = '#3a1030'; g.fillRect(x, y, w, 16); g.fillStyle = '#d0308a'; g.fillRect(x, y, w * hp, 16);
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, w * hp, 4);
  g.restore();
}
function cutsceneOverlay(g, t) {
  const T = TT(), inA = t < T.introEnd + 0.3, inB = t >= T.fly0 - 0.3;
  const bar = inA ? 1 - prog(t, T.introEnd - 0.5, 0.8) : prog(t, T.fly0 - 0.3, 0.8);
  if (bar > 0) { g.fillStyle = '#000'; g.fillRect(0, 0, W, 96 * bar); g.fillRect(0, H - 96 * bar, W, 96 * bar); }
  // 序章：一开始从黑里淡进来；角落一行小字
  if (t < 1.2) { g.fillStyle = `rgba(0,0,0,${1 - prog(t, 0, 1.2)})`; g.fillRect(0, 0, W, H); }
  { const a = env(t, 0.8, 3.6, 0.6, 0.6); if (a > 0) O.kicker(g, '序章 · 封印碎裂之夜', W / 2, H - 150, a, { size: 28, spacing: 14, color: '#d8b8ff', family: O.FONT.serif, weight: 600 }); }
  // 序章 → 天亮：白光一闪
  { const k = env(t, T.pro - 0.5, T.pro + 0.7, 0.45, 0.65); if (k > 0) { g.fillStyle = `rgba(255,250,240,${k})`; g.fillRect(0, 0, W, H); } }
  const a = env(t, T.pro + 1.2, T.introEnd - 1.2, 0.6, 0.6);
  if (a > 0) {
    g.save(); g.globalAlpha = a;
    O.kicker(g, '主线任务', W / 2, H / 2 - 92, 1, { size: 30, spacing: 16, color: '#ffd36a', family: O.FONT.serif, weight: 600 });
    O.txt(g, '古城的异变', W / 2, H / 2 + 20, { size: 120, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 18, align: 'center', shadowBlur: 30, shadowColor: 'rgba(0,0,0,0.7)' });
    g.fillStyle = '#c9a227'; const wv = 520 * E.outCubic(prog(t, T.pro + 1.4, 1.2)); g.fillRect(W / 2 - wv / 2, H / 2 + 56, wv, 3);
    g.restore();
  }
  if (inB) {
    // 结尾：任务完成的横幅（RPG 地图里那种）、长老的话
    const b = env(t, T.fly0 + 1.0, T.fly0 + 5.8, 0.4, 0.6);
    if (b > 0) {
      g.save(); g.globalAlpha = b;
      const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(20,14,4,0)'); gr.addColorStop(0.5, 'rgba(20,14,4,0.72)'); gr.addColorStop(1, 'rgba(20,14,4,0)');
      const yb = 330; g.fillStyle = gr; g.fillRect(0, yb - 170, W, 190);
      O.kicker(g, '主线任务完成', W / 2, yb - 110, 1, { size: 30, spacing: 16, color: '#ffd36a', family: O.FONT.serif, weight: 600 });
      O.txt(g, '古城的异变', W / 2, yb - 20, { size: 86, family: O.FONT.serif, weight: 900, color: '#fff6dc', spacing: 14, align: 'center', shadowBlur: 24, shadowColor: 'rgba(255,190,60,0.6)' });
      const wv = 640 * E.outCubic(prog(t, T.fly0 + 1.2, 1.0)); g.fillStyle = '#c9a227'; g.fillRect(W / 2 - wv / 2, yb + 6, wv, 3);
      g.restore();
      HUD.mcText(g, '经验 +1200   ·   称号「古城守护者」', W / 2, yb + 60, { size: 30, color: '#ffff55', align: 'center' });
    }
    dialog(g, t, T.fly0 + 6.2, T.fly0 + 11.6, '长老', '封印重新合上了，古城的灯又亮了。多谢少侠！');
  }
  return inA || inB;
}
function gameOverlay(g, t, s, st) {
  const G = game(), T = TT();
  // 闪电：整个屏幕白一下
  for (const lt of [T.p2 + 0.15, T.p2 + 2.4, T.p2 + 4.6, G.bossDie - 0.25, ...R.PRO.bolts, R.PRO.shatter, G.thunder - 0.05]) { const k = 1 - (t - lt) / 0.35; if (k > 0 && k <= 1) { g.fillStyle = `rgba(235,240,255,${0.55 * k * k})`; g.fillRect(0, 0, W, H); } }
  // 升级、终结技：屏幕亮一下（金色 / 白色）
  { const k = 1 - (t - G.levelUp) / 0.6; if (k > 0 && k <= 1) { g.fillStyle = `rgba(255,214,110,${0.28 * k * k})`; g.fillRect(0, 0, W, H); } }
  { const k = 1 - (t - G.whirl) / 0.4; if (k > 0 && k <= 1) { g.fillStyle = `rgba(255,214,110,${0.22 * k * k})`; g.fillRect(0, 0, W, H); } }
  { const k = 1 - (t - R.PRO.roar) / 0.9; if (k > 0 && k <= 1) { g.fillStyle = `rgba(120,20,60,${0.35 * k})`; g.fillRect(0, 0, W, H); } }
  { const k = 1 - (t - G.bossDie) / 0.8; if (k > 0 && k <= 1) { g.fillStyle = `rgba(255,248,220,${0.6 * k * k})`; g.fillRect(0, 0, W, H); } }
  const cut = cutsceneOverlay(g, t);
  if (cut) { endCard(g, t); return; }
  HUD.crosshair(g, 0.9);
  const lvl = t >= G.levelUp ? (t >= G.bossDie + 0.5 ? 5 : 2) : 1;
  const held = heldAt(G.me, t).item;
  HUD.hotbar(g, [held ? { icon: `sprite:sword:${held}` } : null, { icon: 'sprite:apple:apple', n: 5 }], 0, { hearts: G.hpAt('me', t) / 2, xp: clamp(((t / TL.duration) * 3.3) % 1), level: lvl });
  mobLabels(g, t, st); bossBar(g, t);
  // 任务栏（右边的计分板位置）
  const steps = [[0, '保护村子'], [G.village[1] + 0.6, '和村长说话'], [L('R02').start + 1, '前往北边的古城'], [L('R05').start, '清理田野里的僵尸'], [L('R08').start, '打开城门'], [G.openAt + 1, '穿过地牢'], [L('R14').start, '找到古城的长老'], [L('R18').start + 1, '登上院子'], [L('R20').start, '击败古城之主'], [G.bossDie + 0.6, '任务完成！']];
  let cur = steps[0][1]; for (const [t0, s0] of steps) if (t >= t0) cur = s0;
  const kills = R.MOBS.filter(m => G[m.id].deadAt <= t).length;   // 一共 9 个（含 Boss 召唤的 3 只小怪）
  HUD.scoreboard(g, '任务：古城的异变', [], [['目标：', cur], ['击败：', `${kills}/${R.MOBS.length}`], ['等级：', `Lv.${lvl}`]], { alpha: 0.95 });
  // 对话框
  dialog(g, t, T.introEnd + 0.1, G.village[1] + 0.2, '村长', '救命啊！僵尸闯进村子了！');
  dialog(g, t, G.village[1] + 0.5, L('R02').start + 3.4, '村长', '多谢勇者！北边古城的封印碎了，妖物都是从那儿来的……');
  dialog(g, t, wordTime('R15', '开始') - 0.4, L('R16').start + 0.4, '长老', '少侠留步。妖物就在台阶上面的院子里。');
  // 冒险模式拆不动；命令方块开门
  actionBar(g, t, G.punchT + 0.15, '冒险模式：你不能破坏这个方块');
  actionBar(g, t, G.openAt, '[命令方块] 城门已打开', '#55ff55', 2.6);
  { const S = rpgWorld(); if (S.fxr) { S.fxr.waves.forEach(w => actionBar(g, t, w.t - 0.45, '技能：剑气', '#7fe8ff', 1.6)); } }
  actionBar(g, t, G.levelUp + 0.1, '✦ 剑术 升到 2 级 ✦', '#ffd36a', 2.2);
  actionBar(g, t, G.whirl - 0.4, '技能：旋风斩', '#ffd36a', 1.6);
  actionBar(g, t, G.thunder - 0.4, '技能：雷霆一击', '#9fdcff', 1.6);
  actionBar(g, t, G.bossDie - 1.4, '终结技：天剑斩', '#ffd36a', 2.0);
  // 进度达成
  [[L('R02').start + 1.2, '接受任务！', '古城的异变', 'sprite:scroll:scroll'],
   [G.levelUp, '技能升级！', '剑术 升到 2 级', 'sprite:sword:sword_iron'],
   [G.openAt + 0.4, '进度达成！', '命令方块 · 1.4.2', 'tile:cmd'],
   [G.chestT + 1.0, '获得装备！', '钻石剑', 'sprite:sword:sword_diamond'],
   [wordTime('N04', '专门') + 0.4, '获得装备！', '玉剑（自定义模型）', 'sprite:sword:sword_jade'],
   [G.p2 + 0.3, 'Boss 进入第二阶段！', '它召唤了三只小怪', 'tile:obsidian', { color: '#ff5555' }],
   [L('R14').start + 0.6, '进度达成！', '来到东方古城', 'tile:roof'],
   [G.bossDie + 0.6, '任务完成！', '古城之主已被击败', 'tile:gold', { color: '#ff77ff' }],
  ].forEach(([t0, a, b, icon, o]) => toast(g, t, t0, a, b, icon, o));
  // 卡片
  card(g, t, L('R04').start + 0.2, L('R04').end + 0.4, '第一张 RPG 地图 / 第一个 RPG 服务器', '查不到公认的答案');
  card(g, t, L('R05').start + 0.3, L('N01').start, 'MCMMO · NOSSR50 · 2011', '技能越用越高');
  card(g, t, L('R06').start + 0.2, L('R06').end + 0.3, 'MCMMO · 作者自述', '灵感来自《上古卷轴：晨风》');
  card(g, t, L('N01').start + 0.3, L('N01').end + 0.4, 'BUKKIT · 2010 年底开始开发', '服务器从此可以装上各种插件');
  card(g, t, L('R07').start + 0.3, L('R07').end + 0.4, 'HEROES 插件', '为一个角色扮演服务器而写：选职业、学技能');
  card(g, t, L('R08').start + 0.3, L('R09').start, 'JAVA 版 1.3.1 · 2012.08.01', '冒险模式：给玩家自制地图用');
  card(g, t, L('R09').start + 0.3, L('R10').end, 'JAVA 版 1.4.2 · 2012.10.25', '命令方块：“给冒险地图用的”');
  card(g, t, L('N02').start + 0.3, L('N02').end + 0.4, '命令方块的升级', '1.9 连锁 / 循环 · 1.12 函数 · 1.13 数据包');
  card(g, t, L('R11').start + 0.3, L('R12').start, 'HEROBRINE\'S MANSION · HYPIXEL · 2012.11', '探索、捡装备、打 Boss');
  card(g, t, L('R13').start + 0.3, L('R13').end + 0.4, '吉尼斯世界纪录 · 2017', '我的世界里最大的 MMORPG（Wynncraft，2013 年开服）');
  card(g, t, L('N04').start + 0.3, L('N04').end + 0.4, '自定义模型', '1.9 按耐久度换模型 · 1.14（2019）CustomModelData');
  card(g, t, L('R15').start + 0.3, L('R16').start, '盘灵古域 · 2012.09 开工', '水狼阳介（策划）· MayorTW（建造）· 红石口袋（命令）');
  card(g, t, L('R16').start + 0.3, L('N05').start, '盘灵古域 · 2015.04 发布', '原版 1.8 + 专属材质包 · 东方玄幻');
  card(g, t, L('N05').start + 0.3, L('N05').end + 0.4, '盘灵古域 · 按攻略和百科的介绍', '人、仙、妖等种族 · 战士、弓箭手、炼丹师');
  card(g, t, L('R17').start + 0.3, L('R17').end + 0.4, '盘灵古域 · 按介绍', '两万多个命令方块 · 七百多个 NPC · 十万字剧情');
  card(g, t, L('R18').start + 0.3, L('R18').end + 0.4, '梦回盘灵 · 2021', '扩展包：在新版本里接着玩');
  card(g, t, L('R19').start + 0.3, L('R19').end + 0.4, '亡灵战争 系列', '国内玩家团队做的 RPG 地图');
  card(g, t, L('N06').start + 0.3, L('N06').end + 0.4, 'DREHMAL: APOTHEOSIS · 2023 测试版', '十几人、三年多：一整片能自由探索的大陆');
  card(g, t, L('N03').start + 0.2, L('N03').end + 0.4, '/BOSSBAR · JAVA 版 1.13 · 2018', '地图作者自己给 Boss 做的血条', { y: 112 });
  endCard(g, t);
}
function endCard(g, t) {
  const tEnd = L('R22').end;
  card(g, t, L('R22').start + 0.2, tEnd + 1.6, '评论区见', '你还记得的第一个 RPG 任务是什么？', { size: 38 });
  const tb = tEnd + 0.6;
  if (t >= tb) {
    g.fillStyle = `rgba(0,0,0,${prog(t, tb, 0.8)})`; g.fillRect(0, 0, W, H);
    O.kicker(g, '我的世界小游戏起源 · 第六期 · RPG', W / 2, H / 2 - 10, env(t, tb + 0.5, TL.duration + 1, 0.6, 0.3), { size: 30, spacing: 12, color: O.COL.brass, family: O.FONT.serif, weight: 600 });
    O.kicker(g, '下期见', W / 2, H / 2 + 50, env(t, tb + 0.9, TL.duration + 1, 0.6, 0.3), { size: 24, spacing: 14, color: O.COL.bone, family: O.FONT.serif, weight: 600 });
  }
}
function gameCues() {
  const G = game(), out = [];
  for (const [tt, who] of G.hits) out.push({ t: tt, sfx: who === 'me' ? 'hit' : 'hit' });
  for (const m of R.MOBS) if (G[m.id].deadAt < Infinity) out.push({ t: G[m.id].deadAt + 0.9, sfx: m.id === 'boss' ? 'confetti' : 'pop' });
  { const T = TT(); [T.p2 + 0.15, T.p2 + 2.4, T.p2 + 4.6, G.bossDie - 0.25].forEach(tt => out.push({ t: tt, sfx: 'boom' })); out.push({ t: G.spawn, sfx: 'whoosh' }, { t: wordTime('N04', '专门'), sfx: 'equip' }); }
  G.hits.filter(h => h[1] === 'boss').forEach(h => out.push({ t: h[0] - 0.05, sfx: 'boom' }));
  for (const id of ['s1', 'boss']) { const h = G.hits.find(q => q[1] === 'me' && q[2] === id); if (h) out.push({ t: h[0] - 0.38, sfx: 'whoosh' }); }
  out.push({ t: G.bossDie, sfx: 'boom' }, { t: G.bossDie + 0.05, sfx: 'shatter' }, { t: G.levelUp + 0.05, sfx: 'rise' });
  out.push({ t: G.levelUp, sfx: 'ding' }, { t: G.openAt, sfx: 'click' }, { t: G.openAt + 0.05, sfx: 'place' }, { t: G.chestT, sfx: 'chest' }, { t: G.chestT + 1.2, sfx: 'equip' }, { t: G.bossDie + 0.6, sfx: 'coin' });
  // 第五轮：序章、骷髅放箭、技能、Boss 落地 / 蓄力、结尾的烟花
  { const PR = R.PRO, T = TT();
    out.push({ t: 0.3, sfx: 'riser' }, { t: PR.shatter, sfx: 'boom' }, { t: PR.shatter + 0.03, sfx: 'shatter' }, { t: PR.mat - 1.2, sfx: 'whoosh' }, { t: PR.mat + 0.1, sfx: 'braam' }, { t: PR.roar, sfx: 'braam' }, { t: PR.roar + 0.05, sfx: 'boom' });
    PR.bolts.slice(1).forEach(tt => out.push({ t: tt, sfx: 'boom' })); PR.rise.forEach(tt => out.push({ t: tt, sfx: 'break' })); out.push({ t: T.pro - 0.5, sfx: 'swell' });
    Object.values(G.rise).forEach(tt => out.push({ t: tt, sfx: 'break' }));
    for (const sh of G.shots) { out.push({ t: sh.t, sfx: 'whoosh' }); if (!sh.hit) out.push({ t: sh.t + 0.32, sfx: 'stamp' }); }
    out.push({ t: G.whirl - 0.12, sfx: 'whoosh' }, { t: G.whirl, sfx: 'boom' }, { t: G.thunder - 0.05, sfx: 'boom' }, { t: G.thunder, sfx: 'shatter' }, { t: G.openAt + 0.02, sfx: 'shatter' });
    out.push({ t: G.bossDrop, sfx: 'whoosh' }, { t: G.bossDrop + 0.6, sfx: 'boom' });
    G.hits.filter(h => h[1] === 'boss').forEach(h => out.push({ t: h[0] - 0.7, sfx: 'rise' }));
    out.push({ t: G.bossDie + 1.6, sfx: 'swell' }, { t: G.bossDie + 1.9, sfx: 'rise' });
    const S = rpgWorld(); if (!S.fxr) S.fxr = setupFX(S.st, G, T);
    S.fxr.ex.fireworks.forEach((t0, k) => { if (k % 2 === 0) out.push({ t: t0, sfx: 'whoosh' }); out.push({ t: t0 + 1.0, sfx: k % 3 === 0 ? 'confetti' : 'pop' }); });
  }
  [['mid', 0], ['soft', TT().pro], ['sparkle', TT().pro + 0.2], ['soft', TT().introEnd], ['light', L('R03').start], ['mid', L('R05').start], ['light', L('R08').start], ['mid', L('R11').start], ['melody', L('R14').start], ['sparkle', L('R17').start], ['mid', L('R20').start - 0.5], ['mid', G.p2], ['finale', G.bossDie + 0.5]].forEach(([name, t]) => out.push({ t, sfx: 'score', name }));
  return out.filter(c => isFinite(c.t)).sort((a, b) => a.t - b.t);
}
const subLift = () => H - HUD.HUD_TOP + 8;
for (const s of TL.scenes) SCENES[s.id] = { trans: 'cut', bars: () => 0, subLift, frame: gameFrame, overlay: gameOverlay, cues: s.id === TL.scenes[0].id ? gameCues : () => [], tone: false, glow: 0.12, satGuard: false, look: () => 'contrast(1.04)' };

// 检查用
window.__camProbe = t => { const s = sample(game().me, t); return [s.x, s.y + s.eye, s.z, s.yaw, s.pitch]; };
window.__simEvents = () => game().sim.events.map(e => [e.t.toFixed(2), e.kind, e.x, e.y, e.z, e.who, e.block || '']);
window.__T = () => { const G = game(); return { openAt: G.openAt, levelUp: G.levelUp, bossDie: G.bossDie, chestT: G.chestT }; };

// =================================================================== 封面（16:9 和 4:3）：古城的院子，一个拿剑的人背对镜头，前面是 Boss 和塔
function coverStage() {
  // 封面：终结技那一刻——金色法阵、Boss 的紫光，主角背影（第三人称，过肩）
  const G = game(), tc = G.bossDie - 0.55, st = gameFrame(tc), S = rpgWorld();
  st.camera.children.forEach(c => { c.visible = false; });          // 第一人称的手、剑弧都挂在相机上，封面不要
  st.setPreset(mixPreset(skyAt(tc), 'cine_gold', 0.5)); S.aura.intensity = 12;
  S.models.boss.material.color.set('#ffffff');
  const me = sample(G.me, tc), b = sample(G.boss, tc);
  if (!S.coverMe) { S.coverMe = makePlayer({ skin: { shirt: '#3a7bd5', seed: 2 } }); S.coverMe.hold(itemMesh('sword', 'sword_jade', 0.6)); st.add(S.coverMe); }
  const yaw = Math.atan2(b.x - me.x, b.z - me.z);
  S.coverMe.group.visible = true; at(S.coverMe, me.x, me.y, me.z, yaw); S.coverMe.pose({ look: [0, 0.2], swing: 0.3 });
  S.coverAim = [b.x, b.y + 3.2, b.z]; S.coverHero = [me.x, me.y, me.z];
  st.focus.set(b.x, b.y, b.z); st.placeSun();
  return st;
}
const coverLook = (st, pos, target, fov) => { const o = window.__coverCam; st.camera.rotation.order = 'XYZ'; return o && o.pos ? st.look(o.pos, o.target, o.fov) : st.look(pos, target, fov); };
const coverBase = { bars: () => 0, satGuard: false, glow: 0.18, tone: false, look: () => 'saturate(1.12) brightness(1.03)' };
SCENES.__cover = {
  ...coverBase,
  frame() { const st = coverStage(), S = rpgWorld(), h = S.coverHero, a = S.coverAim, dx = h[0] - a[0], dz = h[2] - a[2], d = Math.hypot(dx, dz) || 1; coverLook(st, [h[0] + dx / d * 3.2 + dz / d * 1.6, h[1] + 2.6, h[2] + dz / d * 3.2 - dx / d * 1.6], [a[0] - dz / d * 3.5, a[1], a[2] + dx / d * 3.5], 50); return st; },
  overlay(g) {
    const gr = g.createLinearGradient(0, 0, W * 0.7, 0);
    gr.addColorStop(0, 'rgba(6,12,24,0.78)'); gr.addColorStop(0.6, 'rgba(6,12,24,0.38)'); gr.addColorStop(1, 'rgba(6,12,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    O.kicker(g, '我的世界小游戏起源 · 第六期', 118, 330, 1, { align: 'left', size: 40, spacing: 8, color: O.COL.brass, family: O.FONT.serif, weight: 600 });
    O.txt(g, 'RPG', 104, 590, { size: 250, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 12, shadowBlur: 40, shadowColor: 'rgba(0,0,0,0.6)' });
    O.txt(g, '方块里的冒险，是谁写的？', 116, 740, { size: 84, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 4, shadowBlur: 30, shadowColor: 'rgba(0,0,0,0.6)' });
  },
};
SCENES.__cover43 = {
  ...coverBase,
  frame() { const st = coverStage(), S = rpgWorld(), h = S.coverHero, a = S.coverAim, dx = h[0] - a[0], dz = h[2] - a[2], d = Math.hypot(dx, dz) || 1; coverLook(st, [h[0] + dx / d * 2.6 + dz / d * 1.0, h[1] + 2.2, h[2] + dz / d * 2.6 - dx / d * 1.0], [a[0], a[1] + 0.6, a[2]], 50); return st; },
  overlay(g) {
    const gr = g.createLinearGradient(0, 0, 0, H * 0.6);
    gr.addColorStop(0, 'rgba(6,12,24,0.82)'); gr.addColorStop(0.65, 'rgba(6,12,24,0.4)'); gr.addColorStop(1, 'rgba(6,12,24,0)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H * 0.6);
    O.kicker(g, '我的世界小游戏起源 · 第六期', W / 2, 130, 1, { size: 42, spacing: 8, color: O.COL.brass, family: O.FONT.serif, weight: 600 });
    O.txt(g, 'RPG', W / 2, 372, { size: 236, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 14, align: 'center', shadowBlur: 40, shadowColor: 'rgba(0,0,0,0.65)' });
    O.txt(g, '方块里的冒险，是谁写的？', W / 2, 500, { size: 80, family: O.FONT.serif, weight: 900, color: O.COL.bone, spacing: 4, align: 'center', shadowBlur: 30, shadowColor: 'rgba(0,0,0,0.6)' });
  },
};
