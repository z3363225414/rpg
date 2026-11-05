// EP06 第四轮：更丰满的怪物模型（都是原创的配色和造型，用玩家模型的骨架 + 额外的部件）
//   僵尸：绿皮肤、黑眼睛、青色上衣、蓝裤子；骷髅：骨白色、细胳膊细腿；小妖：紫皮肤、两只小角、发红光的眼睛；
//   Boss：两米多高的盔甲巨人——弯角、发光的眼睛、肩甲、深红披风、一把发紫光的巨剑
import * as THREE from 'three';
import { makePlayer } from './entities.js';
import { itemMesh } from './voxel.js';

const PX = 0.9 / 16;   // 和 entities.js 的玩家模型同一个比例
const glowMat = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
const lam = c => new THREE.MeshLambertMaterial({ color: c });
function box(parent, w, h, d, x, y, z, mat, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w * PX, h * PX, d * PX), mat); m.position.set(x * PX, y * PX, z * PX); m.rotation.set(rx, ry, rz); m.castShadow = true; parent.add(m); return m; }
// 头上加东西：head 是 pivot（脖子），头的方块中心在 pivot 上方 4 像素；脸朝 +z
function eyes(P, color, y = 4.6, sep = 1.6) { const g = glowMat(color); box(P.head, 1.2, 0.9, 0.3, -sep, y, 4.05, g); box(P.head, 1.2, 0.9, 0.3, sep, y, 4.05, g); }

export function makeMob(kind) {
  let P;
  if (kind === 'zombie') {
    P = makePlayer({ skin: { skin: '#5f9a4a', hair: '#3c6a2c', eye: '#101010', shirt: '#2f8f8f', pants: '#3a3896', shoes: '#3a3a3a', seed: 31 } });
  } else if (kind === 'skeleton') {
    P = makePlayer({ skin: { skin: '#d9d9cf', hair: '#c9c9bf', eye: '#141414', shirt: '#cfcfc5', pants: '#c3c3b9', shoes: '#b8b8ae', seed: 32 } });
    [P.armR, P.armL, P.legR, P.legL].forEach(p => p.scale.set(0.5, 1, 0.5));
    P.hold(itemMesh('bow', 'bow', 0.55));
  } else if (kind === 'minion') {
    P = makePlayer({ skin: { skin: '#7a4aa8', hair: '#2a1040', eye: '#ff4040', shirt: '#2a1e36', pants: '#1e1428', shoes: '#120a18', seed: 33 } });
    const horn = lam('#1a1020');
    box(P.head, 1.5, 3, 1.5, -2.6, 9, 0.5, horn, 0, 0, 0.35); box(P.head, 1.5, 3, 1.5, 2.6, 9, 0.5, horn, 0, 0, -0.35);
    eyes(P, '#ff3030');
  } else {
    // Boss
    P = makePlayer({ skin: { skin: '#4a2f5a', hair: '#140a1c', eye: '#ff3030', shirt: '#26262e', pants: '#1c1c22', shoes: '#101014', seed: 34 } });
    const armor = lam('#3a3a46'), trim = lam('#b08a2a'), horn = lam('#e8e0cc');
    // 弯角（两段）、发光的眼睛、头盔的边
    for (const s of [-1, 1]) { box(P.head, 2, 4, 2, 4.6 * s, 8.4, 0, horn, 0, 0, -0.6 * s); box(P.head, 1.6, 3.4, 1.6, 6.6 * s, 11.6, 0, horn, 0, 0, -0.15 * s); }
    box(P.head, 9, 1.4, 9, 0, 8.4, 0, armor);
    eyes(P, '#ff2a2a', 4.4, 1.7);
    // 肩甲、胸甲上的金边
    for (const [arm, s] of [[P.armR, -1], [P.armL, 1]]) { box(arm, 6, 3, 6, 0.6 * s, 1.2, 0, armor); box(arm, 6.4, 0.8, 6.4, 0.6 * s, 2.9, 0, trim); }
    box(P.body, 8.6, 1.2, 4.6, 0, 22.4, 0, trim); box(P.body, 8.6, 6, 4.6, 0, 19, 0, armor);
    // 披风（身后一片，稍微往后飘）
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(9 * PX, 16 * PX), new THREE.MeshLambertMaterial({ color: '#6a1020', side: THREE.DoubleSide }));
    cape.position.set(0, 16 * PX, -2.6 * PX); cape.rotation.x = 0.12; cape.castShadow = true; P.body.add(cape); P.cape = cape;
    P.hold(itemMesh('sword', 'sword_dark', 1.25));
    P.group.scale.setScalar(1.9);
  }
  P.base = '#ffffff'; P.s0 = P.group.scale.x;
  return P;
}
