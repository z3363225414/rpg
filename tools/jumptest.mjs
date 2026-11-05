// 跑酷手感自检：平地上走着跳 / 疾跑跳，能跨过几格空隙（应和原版一致：疾跑最远 4 格，走着跳远不到 4 格）
//   node tools/jumptest.mjs ep05-parkour
import path from 'path';
const ep = process.argv[2] || 'ep05-parkour';
const { Sim, sample } = await import(path.resolve(ep, 'src/motion.js'));
function trial(gap, gait, dy = 0) {
  // 起跑台 z 0..-8（往北跑），空隙 gap 格，落脚台在后面，高 dy
  const solid = (x, y, z) => {
    if (x < -2 || x > 2) return false;
    if (y === 0 && z <= 0 && z >= -8) return true;
    if (y === dy && z <= -9 - gap && z >= -15 - gap) return true;
    return false;
  };
  const sim = new Sim({ solid }, 6);
  const a = sim.add({ pos: [0.5, 1, -0.5], yaw: 0 });
  a.goto(0, [[0.5, -8.6 - gap - 5]], gait, { edgeJump: true, fallY: -3 });
  sim.run();
  const fell = sim.events.some(e => e.kind === 'fall');
  const j = sim.events.find(e => e.kind === 'jump');
  return { fell, jz: j ? (-j.z - 9).toFixed(2) : '-' };
}
for (const gait of ['walk', 'sprint']) for (const dy of [0, 1]) {
  const r = [];
  for (let g = 1; g <= 5; g++) { const t = trial(g, gait, dy); r.push(`${g}:${t.fell ? '✗' : '✓'}`); }
  console.log(gait.padEnd(6), dy ? '上一格' : '平跳 ', r.join(' '));
}
