// EP05 跑酷 · 跑酷图本身（方块坐标）和“我”怎么跑（任务脚本）。不依赖 THREE：tools/coursetest.mjs 可以直接在 node 里跑模拟、查每一跳有没有落地。
// 坐标：y 是方块所在的格子（站在 y + 1）；往北是 −z（yaw 0），往东是 +x。
// 路线：起点 → 3 格热身跳 → 一格一格的单方块（走着跳）→ 存档点 1 → 4 格（走着跳掉下去 / 疾跑跳过去）→ 3+1 →
//       梯子墙 → 三根一格大的柱子 → 存档点 2 → 往东：上一格的单方块 → 存档点 3 → headhitter → neo → 越来越远的跳 → 存档点 4 →
//       一级级往上的台阶 → 最后一跳（4 格）→ 终点（金块 + 信标光柱）。

export const CELLS = new Map();          // "x,y,z" → 方块类型
const put = (x, y, z, type) => CELLS.set(`${x},${y},${z}`, type);
const box = (x0, x1, y0, y1, z0, z1, type) => { for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) put(x, y, z, typeof type === 'function' ? type(x, y, z) : type); };
// 柱子：顶上一块彩色羊毛，下面一截石头
const pillar = (x, z, top, type, depth = 6) => { box(x, x, top - depth, top - 1, z, z, 'stone_dark'); put(x, top, z, type); };

// ---- 起点、热身
box(-1, 1, 0, 0, -3, 0, (x, y, z) => ((x + z) & 1 ? 'iron' : 'stone'));
box(-1, 1, -2, -1, -3, 0, 'stone_dark');
box(-1, 1, 0, 0, -9, -7, 'wool_green');
// ---- 不能疾跑的年代：隔两格一个的单方块（走着跳）
[-12, -15, -18].forEach((z, i) => pillar(0, z, 0, ['wool_cyan', 'wool_blue', 'wool_cyan'][i], 3));
box(-1, 1, 0, 0, -23, -21, 'wool_white'); box(-1, 1, -1, -1, -23, -21, 'stone_dark');
// ---- 四格（走着跳不过去；疾跑跳得过去），然后 3+1
box(-1, 1, 0, 0, -30, -28, 'wool_orange'); box(-1, 1, -1, -1, -30, -28, 'stone_dark');
box(-1, 1, 1, 1, -37, -34, 'wool_yellow'); box(-1, 1, -1, 0, -37, -34, 'stone_dark');
// ---- 梯子墙：墙南面挂梯子，两边挂藤蔓
box(-1, 1, 2, 5, -38, -38, 'bricks');
box(-1, 1, 5, 5, -40, -39, 'bricks'); box(-1, 1, 2, 4, -40, -39, 'stone_dark');
export const LADDER = { x: 0, z: -37, y0: 2, y1: 5, face: 'south' };            // 梯子所在的空格子（贴着 z = −38 的墙）
export const VINES = [[-1, 3, -37], [-1, 4, -37], [1, 4, -37], [1, 5, -37], [-1, 5, -37]];
// ---- 柱子（一格大）
[-43, -46, -49].forEach((z, i) => pillar(0, z, 5, ['wool_red', 'wool_purple', 'wool_red'][i], 7));
box(-1, 1, 5, 5, -54, -52, 'wool_white'); box(-1, 1, 3, 4, -54, -52, 'stone_dark');
// ---- 往东（服务器那一段）：上一格、平跳，落脚的地方至少两格长（疾跑落到一格大的方块上会冲过头）
box(4, 5, 5, 5, -54, -52, 'wool_blue'); box(4, 5, 4, 4, -54, -52, 'stone_dark');
box(8, 9, 6, 6, -54, -52, 'wool_pink'); box(8, 9, 4, 5, -54, -52, 'stone_dark');
box(13, 14, 6, 6, -54, -52, 'wool_cyan'); box(13, 14, 4, 5, -54, -52, 'stone_dark');
box(17, 19, 6, 6, -54, -52, 'wool_white'); box(17, 19, 4, 5, -54, -52, 'stone_dark');
// ---- headhitter：起跳的地方头顶 2 格高有一排方块
box(19, 20, 9, 9, -54, -52, 'glass');
box(21, 22, 6, 6, -54, -50, 'wool_green'); box(21, 22, 4, 5, -54, -50, 'stone_dark');
// ---- neo：一堵墙挡在正前方，绕过墙的北端跳过去
box(23, 23, 6, 9, -52, -48, 'bricks');
box(24, 25, 6, 6, -52, -50, 'wool_orange'); box(24, 25, 4, 5, -52, -50, 'stone_dark');
// ---- 越来越远（Parkour Paradise 那一段）：2 格 → 3 格 → 3+1 → 3 格
box(28, 29, 6, 6, -52, -50, 'emerald'); box(28, 29, 4, 5, -52, -50, 'stone_dark');
box(34, 35, 6, 6, -52, -50, 'diamond'); box(34, 35, 4, 5, -52, -50, 'stone_dark');
box(39, 40, 7, 7, -52, -50, 'gold'); box(39, 40, 5, 6, -52, -50, 'stone_dark');
box(44, 46, 7, 7, -52, -50, 'wool_white'); box(44, 46, 5, 6, -52, -50, 'stone_dark');
// ---- 一级级往上（Parkour Civilization 那一段）：往北，每一级高一格
[[8, -55], [9, -58], [10, -61], [11, -64]].forEach(([y, z], i) => { box(44, 46, y, y, z - (i === 3 ? 1 : 0), z, ['wool_yellow', 'wool_orange', 'wool_red', 'wool_purple'][i]); box(44, 46, y - 2, y - 1, z - (i === 3 ? 1 : 0), z, 'stone_dark'); });
// ---- 最后一跳：4 格，落到终点
box(43, 47, 11, 11, -74, -70, (x, y, z) => ((x + z) & 1 ? 'gold' : 'glow_gold'));
box(43, 47, 9, 10, -74, -70, 'stone_dark');
export const FINISH = [45, 12, -73];                  // 信标（光柱从这里往上）
put(45, 12, -73, 'diamond');

// 存档点（压力板所在的格子；回到存档点时站在压力板上）
export const CHECKPOINTS = [
  { cell: [0, 1, -22], yaw: 0 },
  { cell: [0, 6, -53], yaw: Math.PI / 2 },
  { cell: [18, 7, -53], yaw: Math.PI / 2 },
  { cell: [45, 8, -51], yaw: 0 },
];
export const START = [0.5, 1, -0.5];

export const solid = (x, y, z) => CELLS.has(`${x},${y},${z}`);
export const climb = (x, y, z) => x === LADDER.x && z === LADDER.z && y >= LADDER.y0 && y <= LADDER.y1 + 1;

// =================================================================== “我”怎么跑：A = { L(id) → {start,end}, w(id, 词) → 时间 }
// 每一段从旁白的某个字开始；落地、起跳都是模拟算出来的（goto 的 edgeJump：脚下马上要踩空时起跳）
export function plan(me, A) {
  const sec = (id) => A.L(id).start;
  const run = (t, pts, gait, o = {}) => me.goto(t, pts, gait, { edgeJump: true, fallY: -8, look: { path: o.pitch ?? -0.32, w: 6, vmax: 3.0 }, ...o });
  // 冷开场：一开口就疾跑起跳，过 3 格
  me.look(0, { yaw: 0, pitch: -0.25, w: 6 });
  run(0.15, [[0.5, -6], [0.5, -8.2]], 'sprint');
  // 跑酷的来历：站在热身台北边，看前面的整条路线（远处终点的光柱）、天、脚下的云
  me.look(A.w('P02', '跑酷') - 0.2, { at: [24, 9, -64], w: 1.6, vmax: 1.2 });
  me.look(sec('P03') + 1.6, { yaw: 0.25, pitch: -0.7, w: 1.4, vmax: 1.0 });
  me.look(A.w('P03', '跑、跳') - 0.4, { at: [45, 14, -73], w: 1.4, vmax: 1.0 });
  me.look(sec('P04') + 0.4, { at: [0.5, 1.2, -14.5], w: 1.8, vmax: 1.4 });
  // 不能疾跑：走着跳过一格一格的单方块，到存档点 1
  run(sec('P05') + 0.5, [[0.5, -11.5], [0.5, -17.5], [0.5, -21.6]], 'walk', { pitch: -0.42 });
  // 再远一点：走着跳四格 → 掉下去 → 回到存档点
  run(A.w('P06', '再远') - 0.6, [[0.5, -28.5]], 'walk', { pitch: -0.34 });
  me.look(A.w('P06', '过不去') + 0.1, { pitch: -1.2, w: 3, vmax: 2.2 });
  me.teleport(A.w('P07', '回到') - 0.1, [0.5, 1, -22.5], 0);
  me.look(A.w('P07', '回到'), { yaw: 0, pitch: -0.3, w: 8 });
  // 疾跑：同一个四格，疾跑跳过去；接着 3+1
  run(A.w('P08', '疾跑') + 0.2, [[0.5, -29], [1.6, -34.6]], 'sprint', { pitch: -0.3 });
  // 跑酷图：看一眼整条路线（梯子、柱子、远处的终点）
  me.look(sec('P10') + 0.3, { at: [26, 8, -58], w: 1.6, vmax: 1.2 });
  me.look(A.w('P10', '一个终点') - 0.4, { at: [45, 14, -73], w: 1.6, vmax: 1.2 });
  // 梯子 → 墙顶 → 三根柱子 → 存档点 2
  run(A.w('P11', '梯子') - 0.5, [[0.5, -36.6], [0.5, -39.6]], 'walk', { look: { yaw: 0.75, pitch: -0.3, w: 4, vmax: 2.0 } });
  me.look(A.w('P11', '藤蔓') + 0.5, { yaw: 0, pitch: -0.35, w: 5 });
  run(A.w('P11', '柱子') - 0.4, [[0.5, -42.5], [0.5, -48.5], [0.5, -53]], 'walk', { pitch: -0.45 });
  // 服务器那一段：往东，上一格的单方块 → 存档点 3
  run(sec('P12') + 0.8, [[1.5, -53.5], [4.5, -53.5], [9, -53.5], [13.5, -53.5], [18.5, -53.5]], 'sprint', { pitch: -0.3 });
  me.look(sec('P13') + 0.6, { at: [45, 14, -73], w: 1.4, vmax: 1.0 });
  me.look(sec('P14') + 0.4, { yaw: Math.PI / 2, pitch: -0.25, w: 2 });
  // headhitter（头顶的玻璃）→ neo（绕过墙）
  me.look(A.w('P16', '头顶') - 0.6, { yaw: Math.PI / 2, pitch: 0.55, w: 3, vmax: 2.0 });
  run(A.w('P16', '起跳') - 0.5, [[19.7, -53.5], [21.8, -53.5]], 'sprint', { look: { path: -0.15, w: 6 } });
  run(A.w('P16', 'neo') - 0.9, [[22.6, -53.5], [23.6, -53.4], [24.7, -51.4]], 'sprint', { pitch: -0.3 });
  // Parkour Paradise：越来越远 → 存档点 4
  run(sec('P17') + 0.6, [[28.5, -50.5], [34.5, -50.5], [39.5, -50.5], [45, -50.5]], 'sprint', { pitch: -0.3 });
  me.look(sec('P18') + 0.4, { yaw: 0, pitch: -0.1, w: 2 });
  // Parkour Civilization：一级级往上
  run(sec('P19') + 0.6, [[45.5, -54.5], [45.5, -57.5], [45.5, -60.5], [45.5, -64]], 'walk', { pitch: -0.25 });
  me.look(sec('P20') + 0.5, { at: [45, 15, -73], w: 1.6, vmax: 1.2 });
  // 最后一跳
  run(A.w('P22', '最后') - 0.9, [[45.5, -65], [45.5, -70.6]], 'sprint', { pitch: -0.25 });
  // 回头看整条路线
  me.look(sec('P23') + 0.8, { at: [8, 2, -34], w: 1.2, vmax: 0.9 });
  me.look(sec('P24') + 0.3, { at: [24, 4, -52], w: 1.0, vmax: 0.7 });
}
