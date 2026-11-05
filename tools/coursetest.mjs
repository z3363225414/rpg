// 跑酷路线自检：按时间轴跑一遍模拟，列出每次起跳、掉落、每件事实际开始的时间（晚了多少）、最后停在哪
//   node tools/coursetest.mjs ep05-parkour
import fs from 'fs'; import path from 'path';
const ep = process.argv[2] || 'ep05-parkour';
const { Sim, sample } = await import(path.resolve(ep, 'src/motion.js'));
const C = await import(path.resolve(ep, 'src/course.js'));
const TL = JSON.parse(fs.readFileSync(path.join(ep, 'data/timeline.json'), 'utf8'));
const LINE = Object.fromEntries(TL.lines.map(l => [l.id, l]));
const isHan = c => c >= '一' && c <= '鿿';
const w = (id, word) => { const ln = LINE[id], idx = ln.sub.indexOf(word); if (idx < 0) throw new Error(`no ${word} in ${id}`);
  if (ln.ht && isHan(word[0])) { const k = [...ln.sub.slice(0, idx)].filter(isHan).length; if (k < ln.ht.length) return ln.start + ln.ht[k]; }
  return ln.start + (ln.end - ln.start) * ([...ln.sub.slice(0, idx)].length / [...ln.sub].length); };
const sim = new Sim({ solid: C.solid, climb: C.climb }, TL.duration + 1);
const me = sim.add({ name: 'me', pos: C.START, yaw: 0, pitch: -0.2 });
C.plan(me, { L: id => LINE[id], w });
sim.run();
for (const k of me.tasks) { const late = k.t0 - k.t; if (k.kind !== 'goto' && k.kind !== 'teleport') continue;
  const end = k.pts ? k.pts[k.pts.length - 1].map(v => v.toFixed(1)).join(',') : ''; 
  console.log(`${k.kind.padEnd(8)} plan ${k.t.toFixed(2).padStart(6)} start ${(k.t0 ?? NaN).toFixed(2).padStart(6)}${late > 0.05 ? `  LATE ${late.toFixed(2)}` : ''}  → ${end} ${k.done ? '' : 'NOT DONE'}`); }
for (const e of sim.events) if (e.kind === 'jump' || e.kind === 'fall') console.log(`  ${e.t.toFixed(2)} ${e.kind} ${e.x !== undefined ? [e.x, e.y, e.z].map(v => v.toFixed(2)).join(',') : ''}`);
const s = sample(me, TL.duration); console.log('end at', s.x.toFixed(2), s.y.toFixed(2), s.z.toFixed(2));
// 每秒的位置（查有没有在空中停住、卡墙）
if (process.argv.includes('-v')) for (let t = 0; t < TL.duration; t += 0.5) { const q = sample(me, t); console.log(t.toFixed(1), q.x.toFixed(2), q.y.toFixed(2), q.z.toFixed(2), (q.yaw * 57.3).toFixed(0), (q.pitch * 57.3).toFixed(0)); }
