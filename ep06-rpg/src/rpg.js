// EP06 RPG · 一张原创的 RPG 地图（方块坐标）和“我”怎么玩（任务脚本）。不依赖 THREE：tools/rpgtest.mjs 可以直接在 node 里跑模拟自检。
// 坐标：y 是方块所在的格子（站在 y + 1）；往北是 −z（yaw 0），往东是 +x。
// 路线：村子（村长交任务）→ 田野（打僵尸、剑术升级）→ 城墙（冒险模式拆不动方块；踩压力板 → 命令方块开门）→
//       地牢（打骷髅、开箱拿装备、别的玩家跑过去）→ 东方风格的古城（桥、长老、台阶）→ 院子里的 Boss。
// 画面里的地图全部是原创的，不仿制任何真实地图（facts.md 末尾的约定）。

export const CELLS = new Map();
const put = (x, y, z, type) => CELLS.set(`${x},${y},${z}`, type);
const del = (x, y, z) => CELLS.delete(`${x},${y},${z}`);
const box = (x0, x1, y0, y1, z0, z1, type) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) put(x, y, z, typeof type === 'function' ? type(x, y, z) : type); };
const clear = (x0, x1, y0, y1, z0, z1) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) del(x, y, z); };
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

// ---- 地面：村子和田野是草地，中间一条土路
box(-16, 16, -1, -1, 8, -47, 'dirt');
box(-16, 16, 0, 0, 8, -47, (x, y, z) => (x >= 0 && x <= 1 && z <= 5 ? 'dirt' : 'grass'));
// ---- 村子：三座小木屋（原木柱、木板墙、深色屋顶），一口井，几根灯柱
function house(x0, z0, w, d, door) {
  const x1 = x0 + w - 1, z1 = z0 - d + 1;
  box(x0, x1, 1, 3, z0, z1, (x, y, z) => ((x === x0 || x === x1) && (z === z0 || z === z1) ? 'log' : 'planks'));
  clear(x0 + 1, x1 - 1, 1, 3, z0 - 1, z1 + 1);
  const [dx, dz] = door; clear(dx, dx, 1, 2, dz, dz);
  box(x0 - 1, x1 + 1, 4, 4, z0 + 1, z1 - 1, 'dark_planks'); box(x0, x1, 5, 5, z0, z1, 'dark_planks'); box(x0 + 1, x1 - 1, 6, 6, z0 - 1, z1 + 1, 'dark_planks');
  put(x0, 2, z0 - 2, 'glass'); put(x1, 2, z0 - 2, 'glass');
}
house(-9, -1, 5, 5, [-5, -3]);
house(5, -9, 5, 5, [5, -11]);
house(-9, -13, 5, 5, [-5, -15]);
box(4, 6, 1, 1, 1, -1, 'cobble'); put(5, 1, 0, 'water');
for (const [x, z] of [[-2, 2], [3, -6], [-2, -12], [3, -18]]) { box(x, x, 1, 2, z, z, 'log'); put(x, 3, z, 'lantern'); }
// 田野里的树
export const TREES = [];
for (const [x, z] of [[-10, -26], [9, -24], [-7, -38], [11, -34], [-13, -31], [7, -43]]) { box(x, x, 1, 4, z, z, 'log'); TREES.push([x, z]); for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 3; dy <= 5; dy++) { if (Math.abs(dx) + Math.abs(dz) > (dy === 5 ? 1 : 3) || (dx === 0 && dz === 0 && dy < 5)) continue; if (hash(x + dx, z + dz + dy) < 0.12) continue; put(x + dx, dy, z + dz, 'leaves'); } }
// ---- 城墙和大门（门是两格宽三格高的铁块；踩压力板以后命令方块把它“删掉”）
box(-16, 16, 1, 5, -47, -47, (x, y) => (y <= 2 ? ((x * 3 + y * 5) % 7 === 0 ? 'cobble' : 'stone') : 'plaster')); box(-16, 16, 6, 6, -47, -47, (x) => (x & 1 ? 'cobble' : 'stone'));
export const GATE = [];
for (let x = 0; x <= 1; x++) for (let y = 1; y <= 3; y++) { put(x, y, -47, 'iron'); GATE.push([x, y, -47]); }
export const CMD = [-2, 1, -46];                      // 命令方块（摆在墙根下，看得见）
put(...CMD, 'cmd');
export const PLATE = [0, 1, -45];                     // 压力板（不挡路）
export const PUNCH = [3, 3, -47];                     // 冒险模式：打这块墙，拆不动
// ---- 地牢：石头走廊，顶上封死，墙上挂灯
box(-3, 4, 0, 0, -48, -72, 'stone_dark'); box(-3, -3, 1, 4, -48, -72, 'stone_dark'); box(4, 4, 1, 4, -48, -72, 'stone_dark'); box(-3, 4, 5, 5, -48, -72, 'obsidian');
for (let z = -50; z >= -70; z -= 5) { put(-3, 3, z, 'glow_white'); put(4, 3, z, 'glow_white'); }
// 地牢入口就是城墙上的大门
export const CHEST = [2, 1, -67];
put(...CHEST, 'chest_block');
// ---- 东方风格的古城：石板地、两排红柱子、深色屋顶、金边、灯笼、一池水和一座桥
box(-10, 11, -1, 0, -73, -98, (x, y, z) => (y < 0 ? 'stone_dark' : (x + z) % 3 === 0 ? 'sandstone' : 'plaster'));
for (let z = -76; z >= -94; z -= 4) for (const x of [-3, 4]) { box(x, x, 1, 4, z, z, 'wool_red'); put(x, 5, z, 'glow_gold'); }
box(-4, 5, 6, 6, -75, -95, 'roof'); box(-3, 4, 7, 7, -75, -95, 'roof'); box(-5, -5, 5, 5, -75, -95, 'roof'); box(6, 6, 5, 5, -75, -95, 'roof');
clear(-2, 3, 1, 5, -75, -95);
for (let z = -76; z >= -94; z -= 3) { put(-5, 6, z, 'glow_gold'); put(6, 6, z, 'glow_gold'); }   // 屋檐上的灯（从天上看得见）
for (let z = -78; z >= -94; z -= 4) for (const x of [-2, 3]) put(x, 4, z, 'glow_gold');
// 两边的小楼（白墙、红柱、深色屋檐）
function pavilion(x0, z0, w, d) {
  const x1 = x0 + w - 1, z1 = z0 - d + 1;
  box(x0, x1, 1, 3, z0, z1, 'plaster'); clear(x0 + 1, x1 - 1, 1, 3, z0 - 1, z1 + 1);
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(x, x, 1, 3, z, z, 'wool_red');
  box(x0 - 1, x1 + 1, 4, 4, z0 + 1, z1 - 1, 'roof'); box(x0, x1, 5, 5, z0, z1, 'roof'); box(x0 + 1, x1 - 1, 6, 6, z0 - 1, z1 + 1, 'roof');
  for (const [x, z] of [[x0 - 1, z0 + 1], [x1 + 1, z0 + 1], [x0 - 1, z1 - 1], [x1 + 1, z1 - 1]]) put(x, 5, z, 'glow_gold');
}
pavilion(-10, -77, 5, 5); pavilion(7, -80, 5, 6); pavilion(-10, -87, 5, 6);
// 水池和桥（池子在 z −96..−99，桥在 x 0..1）
box(-10, 11, 0, 0, -96, -99, 'water'); box(-10, 11, -1, -1, -96, -99, 'stone_dark');
box(-1, 2, 0, 0, -96, -99, 'dark_planks'); box(-1, -1, 1, 1, -96, -99, 'dark_planks'); box(2, 2, 1, 1, -96, -99, 'dark_planks');
// 台阶：一级一格高，上到院子（y = 3）
box(-10, 11, -1, 0, -100, -101, 'sandstone');
[[1, -102], [2, -104], [3, -106]].forEach(([y, z]) => box(-3, 4, 0, y, z, z - 1, (x, yy) => (yy === y ? 'sandstone' : 'stone_dark')));
box(-3, 4, 1, 1, -100, -101, 'sandstone');
for (const [y, z] of [[2, -102], [3, -104], [4, -106]]) { put(-4, y, z, 'wool_red'); put(5, y, z, 'wool_red'); }
// 院子（y = 3，站在 4）和后面的塔
box(-12, 13, 0, 3, -108, -132, (x, y, z) => (y < 3 ? 'stone_dark' : (x + z) & 1 ? 'sandstone' : 'plaster'));
for (const [x, z] of [[-11, -108], [12, -108], [-11, -131], [12, -131]]) { box(x, x, 4, 7, z, z, 'wool_red'); put(x, 8, z, 'glow_gold'); }
// 塔：四层，每层小一圈（整数格子，中心在 x = 0.5、z = −125.5）
for (let k = 0; k < 4; k++) { const h = 5 - k, y = 4 + k * 4, cz = -125; box(1 - h, h, y, y + 2, cz - h, cz + h - 1, (x, yy, z) => (x === 1 - h || x === h || z === cz - h || z === cz + h - 1 ? (yy === y + 2 ? 'roof' : 'wool_red') : 'plaster')); box(-h, h + 1, y + 3, y + 3, cz - h - 1, cz + h, 'roof'); }
put(0, 20, -126, 'gold'); put(1, 20, -126, 'gold');
// ---- 第四轮：更丰满的地图（都避开走的路和打架的地方）
// 村子：再盖两座房子、一片麦田（栅栏围着）、路口两根挂旗子的杆子
house(9, 4, 5, 5, [9, 2]);
house(-14, -6, 4, 5, [-11, -8]);
box(9, -11, 0, 0, -16, -21, 'farmland'); box(9, 13, 1, 1, -16, -21, (x, y, z) => ((x + z) % 2 ? 'wheat_block' : 'wheat_block'));
for (let x = 8; x <= 14; x++) for (const z of [-15, -22]) put(x, 1, z, 'fence');
for (let z = -16; z >= -21; z--) for (const x of [8, 14]) put(x, 1, z, 'fence');
for (const x of [-2, 3]) { box(x, x, 1, 4, -22, -22, 'log'); put(x, 4, -22 + 0, 'log'); put(x, 3, -21, 'wool_red'); put(x, 2, -21, 'wool_red'); }
// 田野：几块石头
for (const [x, z] of [[-11, -29], [12, -40], [-6, -44], [9, -27]]) { put(x, 1, z, 'cobble'); put(x + 1, 1, z, 'stone'); put(x, 2, z, 'cobble'); }
// 地牢：靠西墙一排木桶、几个箱子
for (const z of [-52, -56, -61, -69]) { put(-2, 1, z, 'log'); }
put(-2, 2, -56, 'log'); put(3, 1, -53, 'planks'); put(3, 1, -58, 'planks');
// 古城入口的牌坊：两根大红柱子、上面一道横梁、金色的匾
box(-5, -5, 1, 6, -73, -73, 'wool_red'); box(6, 6, 1, 6, -73, -73, 'wool_red');
box(-7, 8, 7, 7, -73, -73, 'roof'); box(-6, 7, 8, 8, -73, -73, 'roof'); box(-4, 5, 6, 6, -73, -73, 'wool_red'); box(-1, 2, 6, 6, -73, -73, 'gold');
// 古城里两棵开花的树
for (const [x, z] of [[9, -91], [-8, -95]]) { box(x, x, 1, 4, z, z, 'log'); for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 3; dy <= 6; dy++) { if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - 5) * 2 > 3 || (dx === 0 && dz === 0 && dy < 5)) continue; if (hash(x + dx, z + dz + dy) < 0.15) continue; put(x + dx, dy, z + dz, 'cherry'); } }
// 院子：四个火盆、两面旗子
for (const [x, z] of [[-8, -111], [9, -111], [-8, -121], [9, -121]]) { put(x, 4, z, 'cobble'); put(x, 5, z, 'glow_gold'); }
for (const x of [-11, 12]) { put(x, 6, -109, 'wool_red'); put(x, 5, -109, 'wool_red'); }
export const ELDER = [-1.5, 1, -86.5];               // 长老（站着，不走动）
export const CHIEF = [2.5, 1, -2.5];                 // 村长

export const START = [0.5, 1, 4.5];
const PASS = new Set(['water']);                      // 走得过去的
export function solidAt(x, y, z, now = 0, openAt = Infinity) {
  const t = CELLS.get(`${x},${y},${z}`);
  if (!t || PASS.has(t)) return false;
  if (t === 'iron' && GATE.some(g => g[0] === x && g[1] === y && g[2] === z) && now >= openAt) return false;
  return true;
}

// 建模拟：所有人、任务脚本，跑完返回 G（scenes.js 和 tools/rpgtest.mjs 共用）
export function build(Sim, duration, A) {
  const G = { openAt: Infinity };
  const world = { now: 0, solid: (x, y, z) => solidAt(x, y, z, world.now, G.openAt) };
  const sim = new Sim(world, duration);
  G.sim = sim;
  G.me = sim.add({ name: 'me', pos: START, yaw: 0, pitch: 0 });
  for (const m of MOBS) G[m.id] = sim.add({ name: m.id, pos: m.pos, yaw: Math.PI });
  for (const a of ALLIES) G[a.id] = sim.add({ name: a.id, pos: a.pos, yaw: Math.PI });
  plan(G, A);
  sim.run();
  return G;
}

// =================================================================== 战斗：怪、Boss、别的玩家
// 每一场战斗：怪从 aggro 开始朝我冲过来；我 t0 开始迎上去；hits 是我砍中的时间（相对 t0），最后一下砍死；
// 怪砍中我的时间 back（相对 t0）——我被击退一下、扣血
export const MOBS = [
  { id: 'v1', kind: 'zombie', pos: [-3.5, 1, -6.5], hp: 20 },          // 第五轮：开局就闯进村子的两只
  { id: 'v2', kind: 'zombie', pos: [6.5, 1, -4.5], hp: 20 },
  { id: 'z1', kind: 'zombie', pos: [-4.5, 1, -30.5], hp: 20 },
  { id: 'z2', kind: 'zombie', pos: [5.5, 1, -35.5], hp: 20 },
  { id: 'z3', kind: 'zombie', pos: [-1.5, 1, -41.5], hp: 20 },
  { id: 's1', kind: 'skeleton', pos: [1.5, 1, -62.5], hp: 20 },
  { id: 's2', kind: 'skeleton', pos: [-0.5, 1, -66.5], hp: 20 },
  { id: 'boss', kind: 'boss', pos: [0.5, 4, -116.5], hp: 120 },
  { id: 'm1', kind: 'minion', pos: [-3.5, 4, -115.5], hp: 12 },
  { id: 'm2', kind: 'minion', pos: [4.5, 4, -115.5], hp: 12 },
  { id: 'm3', kind: 'minion', pos: [0.5, 4, -118.5], hp: 12 },
];
export const ALLIES = [
  { id: 'a1', name: 'Kiwi', pos: [0.5, 1, -50.5] },
  { id: 'a2', name: 'Moss', pos: [1.5, 1, -49.5] },
];

// A = { L(id) → {start,end}, w(id, 词) → 时间 }；agents = { me, z1, …, boss, a1, a2 }
export function plan(G, A) {
  const { me } = G, sec = id => A.L(id).start, end = id => A.L(id).end;
  const walk = (t, pts, o = {}) => me.goto(t, pts, o.gait || 'walk', { look: { path: o.pitch ?? -0.12, w: 4, vmax: 2.2 }, ...o });
  const hits = [];                                     // [t, 打人的, 挨打的, 伤害]
  const fight = (mob, t0, dts, back = [], o = {}) => {
    const m = G[mob];
    m.chase(t0 - (o.lead ?? 1.4), me, { dist: o.dist ?? 1.6, strafe: 0.15, gait: o.mobGait || 'walk' });
    me.look(t0 - 0.6, { at: m, w: 5, vmax: 2.6 });
    me.chase(t0, m, { dist: o.myDist ?? 2.2, strafe: 0.35, gait: 'walk', hold: o.hold });
    dts.forEach((dt, i) => { const t = t0 + dt; me.swing(t - 0.05, 'attack'); m.hurtBy(t, me, { power: o.power ?? 6.5, up: o.up ?? 5.5 }); hits.push([t, 'me', mob, o.dmg ? o.dmg[i] : 7]); });
    back.forEach(dt => { const t = t0 + dt; m.swing(t - 0.05, 'attack'); me.hurtBy(t, m, { power: 3.2, up: 3.6 }); hits.push([t, mob, 'me', 2]); });
    m.die(t0 + dts[dts.length - 1] + 0.02);
    return t0 + dts[dts.length - 1];
  };
  // ---- 第五轮：天刚亮，村子正被僵尸袭击：开局就开打（村长喊救命）→ 打完村长交任务 → 往北走
  G.v1.goto(0, [[-2.5, -5.5], [-3.6, -7.2], [-2.8, -6.0]], 'walk', { look: { path: 0 } });
  G.v2.goto(0, [[5.6, -3.6], [6.8, -5.4]], 'walk', { look: { path: 0 } });
  me.look(0.2, { at: [-2.5, 1.6, -4.5], w: 3, vmax: 1.6 });
  const fv1 = fight('v1', sec('R01') + 1.0, [0, 0.55, 1.15], [0.85], { lead: 3.2 });
  const fv2 = fight('v2', fv1 + 1.1, [0, 0.6, 1.2], [], { lead: 2.4 });
  G.village = [fv1, fv2];
  me.look(fv2 + 0.6, { at: [CHIEF[0], 2.4, CHIEF[2]], w: 3, vmax: 1.6 });
  walk(sec('R02') + 1.6, [[0.5, 0.5], [0.6, -6]], { pitch: -0.05 });
  me.look(A.w('R02', '一样一样') - 0.3, { yaw: -0.9, pitch: 0.05, w: 2, vmax: 1.2 });
  me.look(sec('R03') + 0.3, { yaw: 0.8, pitch: 0.02, w: 2, vmax: 1.2 });
  walk(sec('R03') + 1.0, [[0.6, -14], [0.6, -21]]);
  me.look(sec('R04') + 1.2, { yaw: 0, pitch: -0.05, w: 2, vmax: 1.2 });
  // ---- 田野：三只僵尸（mcMMO 那一段）；第二只打完剑术升级
  walk(A.w('R04', '能查到') , [[0.5, -26.5]], { hold: 'sword_iron' });
  // 田野里的僵尸是从土里爬出来的（G.rise：开始往上爬的时间，爬 1.3 秒；爬完才开始追）
  G.rise = {};
  const t1 = sec('R05') + 0.6; G.rise.z1 = t1 - 3.0;
  const f1 = fight('z1', t1, [0, 0.62, 1.3], [0.9]);
  const t2 = Math.max(f1 + 1.4, A.w('R06', '挖矿') - 0.2); G.rise.z2 = Math.min(t2 - 2.9, f1 - 0.4);
  const f2 = fight('z2', t2, [0, 0.6, 1.25], [0.45]);
  G.levelUp = f2 + 0.15;
  const t3 = Math.max(f2 + 1.6, sec('R07') + 0.6); G.rise.z3 = t3 - 2.9;
  const f3 = fight('z3', t3, [0, 0.55, 1.1], [], { power: 9, up: 7 });
  G.whirl = f3;                                         // 最后一下是“旋风斩”
  // ---- 城墙：冒险模式拆不动 → 命令方块开门
  walk(f3 + 0.9, [[1.5, -40], [3.0, -45.4]], { pitch: -0.05 });
  me.look(sec('R07') + 0.6, { yaw: Math.PI - 0.5, pitch: -0.05, w: 1.6, vmax: 1.2 });
  me.look(sec('R07') + 4.0, { yaw: Math.PI + 0.6, pitch: 0.0, w: 1.4, vmax: 1.0 });
  me.look(A.w('R08', '冒险模式') - 0.2, { at: [PUNCH[0] + 0.5, PUNCH[1] + 0.5, PUNCH[2] + 0.5], w: 5, vmax: 2.2 });
  [0, 0.3, 0.6, 0.9].forEach(dt => me.swing(A.w('R08', '不能随便') + dt, 'attack'));
  G.punchT = A.w('R08', '不能随便');
  me.look(sec('R09') + 0.4, { at: [CMD[0] + 0.5, CMD[1] + 0.5, CMD[2] + 0.5], w: 4, vmax: 2.0 });
  walk(A.w('R09', '官方'), [[0.5, -45.5]], { look: { at: [0.5, 2.2, -47], w: 4, vmax: 2 } });
  G.openAt = A.w('R09', '给冒险') + 0.1;
  // ---- 地牢：两只骷髅 → 开箱换钻石剑 → 别的玩家从身后跑过去
  walk(sec('R10') + 0.6, [[0.5, -50], [0.5, -54.5]]);
  // 骷髅：先在走廊深处来回走、张望；看见我以后拉弓放箭（第一箭射偏钉在地上，第二箭射中我），然后我冲上去
  G.s1.goto(sec('R10'), [[2.2, -61.5], [1.2, -63.0], [1.6, -62.4]], 'walk', { look: { path: 0 } });
  G.s2.goto(sec('R10') + 1.5, [[-1.0, -65.5], [0.0, -67.0], [-0.5, -66.4]], 'walk', { look: { path: 0 } });
  G.s1.look(sec('R11') - 6.0, { at: me, w: 4 }); G.s2.look(sec('R11') - 5.2, { at: me, w: 4 });
  const tg = Math.max(sec('R10') + 3.6, sec('R11') - 0.2);
  G.shots = [{ t: tg - 3.6, from: 's1', hit: false, to: [-0.2, 1.02, -55.6] }, { t: tg - 2.0, from: 's2', hit: true }];
  for (const sh of G.shots) if (sh.hit) { const ta = sh.t + 0.32; me.hurtBy(ta, G[sh.from], { power: 2.6, up: 3.2 }); hits.push([ta, sh.from, 'me', 2]); sh.tHit = ta; }
  me.look(tg - 3.2, { at: G.s1, w: 4, vmax: 2.4 });
  walk(tg - 1.4, [[0.5, -57.6]], { look: { at: G.s1, w: 5, vmax: 2.4 } });
  const g1 = fight('s1', tg, [0, 0.55, 1.15], [0.3], { lead: 0.8 });
  const g2 = fight('s2', g1 + 1.3, [0, 0.6, 1.2], [], { lead: 1.0, power: 8, up: 6 });
  G.thunder = g2;                                       // 最后一下是“雷霆一击”
  walk(g2 + 0.6, [[1.0, -63], [2.5, -64.7]]);
  me.act(Math.max(g2 + 2.4, A.w('R11', '捡装备') - 0.3), 'openChest', { look: { at: [CHEST[0] + 0.5, 1.2, CHEST[2] + 0.5], w: 6 }, dur: 1.6 });
  me.hold(Math.max(g2 + 2.4, A.w('R11', '捡装备') - 0.3) + 1.2, 'sword_diamond');
  me.look(sec('R12') + 0.2, { yaw: Math.PI - 0.3, pitch: -0.05, w: 3, vmax: 2.2 });
  G.a1.goto(sec('R12') - 1.5, [[0.5, -60], [-0.5, -66], [0.5, -73]], 'sprint', { look: { path: 0 } });
  G.a2.goto(sec("R12") - 1.0, [[1.2, -60], [1.0, -66], [1.5, -73.5]], 'sprint', { look: { path: 0 } });
  me.look(sec('R12') + 2.0, { yaw: 0, pitch: -0.05, w: 2.4, vmax: 1.6 });
  walk(sec('R13') + 0.3, [[0.5, -70], [0.5, -76]]);
  G.a1.goto(sec('R13'), [[-1.5, -84], [-1.6, -86.2], [-4.5, -86.4], [-4.5, -90]], 'walk', { look: { path: 0 } });
  G.a2.goto(sec('R13') + 0.4, [[2.5, -84], [8, -88]], 'walk', { look: { path: 0 } });
  // ---- 古城（盘灵古域那一段）：慢慢走，看柱子、屋顶、两边的小楼 → 长老 → 过桥 → 台阶
  me.look(sec('R14') + 0.4, { yaw: 0, pitch: 0.18, w: 1.6, vmax: 1.0 });
  walk(sec('R14') + 1.5, [[0.5, -80], [0.0, -84.5]], { pitch: 0.05 });
  me.look(sec('R15') + 0.5, { yaw: -0.9, pitch: 0.12, w: 1.4, vmax: 0.9 });
  me.look(A.w('R15', '一个策划'), { at: [ELDER[0], 2.4, ELDER[2]], w: 2.4, vmax: 1.4 });
  me.look(sec('R16') + 0.6, { yaw: 0.7, pitch: 0.1, w: 1.4, vmax: 0.9 });
  walk(sec('R16') + 2.4, [[0.5, -92], [0.5, -97.5]], { pitch: -0.05 });
  me.look(sec('R17') + 0.4, { yaw: 0, pitch: 0.3, w: 1.4, vmax: 0.9 });
  walk(sec('R18') + 0.2, [[0.5, -101], [0.5, -108.5]], { pitch: 0.05 });
  me.look(sec('R19') + 0.3, { at: [0.5, 14, -125], w: 1.4, vmax: 0.9 });
  // ---- 换武器：自定义模型那一句，手里的剑换成一把“自定义模型”的玉剑
  me.hold(A.w('N04', '专门') - 0.2, 'sword_jade');
  // ---- Boss：第一阶段（打掉一半血）→ 入夜、打雷、召唤三只小怪 → 第二阶段打死
  const tB = sec('R20') + 0.9, p2 = end('N03') + 0.4;
  G.bossDrop = sec('R20') - 1.25;                      // 第五轮：Boss 从塔顶跳下来（落地在 R20 前 0.65 秒）
  G.boss.look(sec('R20') - 1.5, { at: me, w: 4 });
  G.boss.chase(tB - 0.9, me, { dist: 3.1, strafe: 0.12, gait: 'walk', until: p2 - 0.1 });
  me.look(tB - 0.6, { at: G.boss, w: 5, vmax: 2.6 });
  me.chase(tB, G.boss, { dist: 2.9, strafe: 0.35, gait: 'walk', until: p2 - 0.2 });
  const p1Hits = [0, 0.55, 1.1, 1.8], p1Dmg = [14, 15, 13, 16];
  p1Hits.forEach((dt, i) => { const t = tB + dt; me.swing(t - 0.05, 'attack'); G.boss.hurtBy(t, me, { power: 2.4, up: 3 }); hits.push([t, 'me', 'boss', p1Dmg[i]]); });
  [0.85, 2.6].forEach(dt => { const t = tB + dt; G.boss.swing(t - 0.05, 'attack'); me.hurtBy(t, G.boss, { power: 2.6, up: 3.8 }); hits.push([t, 'boss', 'me', 3]); });
  // 第二阶段：Boss 停下来吼一声（站着不动），小怪从院子两边冲过来
  G.p2 = p2; G.spawn = p2 + 0.6;
  me.look(p2 + 0.1, { at: [G.boss.x, 7.5, -117], w: 3, vmax: 1.6 });
  const k1 = fight('m1', p2 + 1.5, [0, 0.5, 1.0], [0.3], { lead: 0.8, dist: 1.5 });
  const k2 = fight('m2', k1 + 0.6, [0, 0.5, 1.0], [], { lead: 0.9, dist: 1.5 });
  const k3 = fight('m3', k2 + 0.6, [0, 0.45, 0.9], [], { lead: 1.0, dist: 1.5 });
  const fb = fight('boss', k3 + 0.7, [0, 0.55, 1.1, 1.7], [0.4], { lead: 0.9, dist: 3.1, myDist: 2.9, power: 2.4, up: 3, dmg: [15, 16, 14, 17] });
  G.bossDie = fb;
  me.look(fb + 1.0, { yaw: 0, pitch: 0.2, w: 1.6, vmax: 1.0 });
  // 结尾：两个队友跑上院子（第三人称镜头里和村长、长老一起欢呼）
  G.a1.teleport(fb + 0.6, [-2.5, 4, -110.5], Math.PI); G.a2.teleport(fb + 0.6, [3.5, 4, -110.5], Math.PI);
  G.a1.goto(fb + 0.8, [[-2.6, -114.0], [-3.0, -116.6]], 'walk', { look: { at: me } }); G.a2.goto(fb + 0.9, [[2.4, -114.2], [2.0, -117.0]], 'walk', { look: { at: me } });
  G.hits = hits;
}

// 第五轮：夜里的序章（过场动画）的时间点和位置：封印碎掉 → Boss 在塔顶现身、怒吼 → 田野里的僵尸从土里爬出来 → 天亮
export const PRO = { shatter: 3.2, mat: 5.3, roar: 6.7, fieldCut: 8.4, rise: [8.6, 8.95, 9.3], end: 11.2, bolts: [3.25, 6.8, 7.7, 10.0] };
export const SEAL = [0.5, 4, -118.5];                // 院子地上的封印
export const ROOF = [0.5, 21, -125.5];               // 塔顶（Boss 现身的地方）
export const PRO_ZOMBIES = [[-1.6, 1, -29.4], [1.9, 1, -31.2], [4.6, 1, -28.6]];
