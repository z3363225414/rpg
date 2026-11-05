// RPG 路线自检：按时间轴跑一遍模拟，列出每件事实际开始的时间（晚了多少）、每个人最后在哪、谁卡住了
//   node tools/rpgtest.mjs ep06-rpg [-v]
import fs from 'fs'; import path from 'path';
const ep = process.argv[2] || 'ep06-rpg';
const { Sim, sample } = await import(path.resolve(ep, 'src/motion.js'));
const R = await import(path.resolve(ep, 'src/rpg.js'));
const TL = JSON.parse(fs.readFileSync(path.join(ep, 'data/timeline.json'), 'utf8'));
const LINE = Object.fromEntries(TL.lines.map(l => [l.id, l]));
const isHan = c => c >= '一' && c <= '鿿';
const w = (id, word) => { const ln = LINE[id], idx = ln.sub.indexOf(word); if (idx < 0) throw new Error(`no ${word} in ${id}`);
  if (ln.ht && isHan(word[0])) { const k = [...ln.sub.slice(0, idx)].filter(isHan).length; if (k < ln.ht.length) return ln.start + ln.ht[k]; }
  return ln.start + (ln.end - ln.start) * ([...ln.sub.slice(0, idx)].length / [...ln.sub].length); };
const G = R.build(Sim, TL.duration + 1, { L: id => LINE[id], w });
for (const k of G.me.tasks) { const late = k.t0 - k.t; const end = k.pts ? k.pts[k.pts.length - 1].map(v => v.toFixed(1)).join(',') : k.target ? k.target.name : '';
  console.log(`${k.kind.padEnd(8)} plan ${k.t.toFixed(2).padStart(6)} start ${(k.t0 ?? NaN).toFixed(2).padStart(6)}${late > 0.05 ? `  LATE ${late.toFixed(2)}` : ''}  → ${end} ${k.done ? '' : 'NOT DONE'}`); }
for (const a of G.sim.agents) { const s = sample(a, Math.min(TL.duration, a.deadAt === Infinity ? TL.duration : a.deadAt)); console.log(a.name.padEnd(5), 'at', s.x.toFixed(1), s.y.toFixed(1), s.z.toFixed(1), a.deadAt < Infinity ? `dead ${a.deadAt.toFixed(2)}` : ''); }
console.log('openAt', G.openAt.toFixed(2), 'levelUp', G.levelUp.toFixed(2), 'bossDie', G.bossDie.toFixed(2), 'duration', TL.duration);
if (process.argv.includes('-v')) for (let t = 0; t < TL.duration; t += 1) { const q = sample(G.me, t); console.log(t.toFixed(1), q.x.toFixed(2), q.y.toFixed(2), q.z.toFixed(2), (q.yaw * 57.3).toFixed(0), (q.pitch * 57.3).toFixed(0)); }
