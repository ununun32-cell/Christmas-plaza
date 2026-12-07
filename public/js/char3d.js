// 펠트 인형 캐릭터 3D 모델 (8종)
// 부품(구, 원통, 도넛 등)을 조립해서 만들고, 종류별로 5덩어리(몸통+머리, 양팔, 양다리)로 합쳐서 모든 접속자가 공유합니다.
import { THREE, makeStarGeo, canvasTex } from './util.js';
// 밤 조명이 푸르게 덮이지 않도록, 원래 옷 색을 은은하게 더해서 환하게 보이게 합니다.
const smooth = (o) => {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0, ...o });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight += diffuseColor.rgb * vec3(0.46, 0.43, 0.40);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'charbright1';
  return m;
};
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const Q = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));

class Parts {
  constructor(keepUv = false) { this.list = []; this.stack = [new THREE.Matrix4()]; this.keepUv = keepUv; }
  push(pos = [0, 0, 0], rot = [0, 0, 0], sc = [1, 1, 1]) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(new THREE.Matrix4().compose(V(pos), Q(rot), V(sc))));
  }
  pop() { this.stack.pop(); }
  add(geo, color, pos = [0, 0, 0], sc = [1, 1, 1], rot = [0, 0, 0]) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!this.keepUv) g.deleteAttribute('uv');
    g.applyMatrix4(this.stack[this.stack.length - 1].clone().multiply(new THREE.Matrix4().compose(V(pos), Q(rot), V(sc))));
    const c = new THREE.Color(color), n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    this.list.push(g);
  }
  build() { return this.list.length ? mergeGeometries(this.list, false) : null; }
}

const SPH = new THREE.SphereGeometry(1, 9, 6);
const SPHH = new THREE.SphereGeometry(1, 22, 14);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = (rt, rb, h, seg = 12, hs = 1) => new THREE.CylinderGeometry(rt, rb, h, seg, hs);
const CONE_UP = (rt, rb, h, seg = 12) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1); g.translate(0, h / 2, 0); return g; };
const TOR = (R, r, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, 5, 16, arc);
const CAP = (r, l) => new THREE.CapsuleGeometry(r, l, 2, 7);

const SKIN = 0xfbe0cc, BLUSH = 0xf5a8a0, EYE = 0x3d3234, NOSE = 0xf0a070;
const WHITE = 0xfaf3ea, CREAM = 0xf3e8d4, BROWN = 0x8a5a3a, RED = 0xc42f33, GOLD = 0xe6b650;
const HY = 1.62, HR = 0.62; // 머리 중심 높이, 머리 반지름

// 체크무늬 천 그림
function plaidTex(base, line1, line2) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    g.fillStyle = line1; g.globalAlpha = 0.5; g.fillRect(0, 20, w, 26); g.fillRect(20, 0, 26, h);
    g.globalAlpha = 1; g.fillStyle = line2; g.fillRect(0, 78, w, 6); g.fillRect(78, 0, 6, h);
    g.globalAlpha = 0.18; g.fillStyle = '#fff'; for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1);
  });
}
const plaidRed = plaidTex('#b3262f', '#7d141c', '#f2d9a0');
const plaidScarf = plaidTex('#b3262f', '#5e0f18', '#f0d49a');
const bodyMat = smooth({ vertexColors: true, side: THREE.DoubleSide });
const mats = {
  body: bodyMat,
  plaidSkirt: smooth({ map: plaidRed, side: THREE.DoubleSide }),
  plaidScarf: smooth({ map: plaidScarf, side: THREE.DoubleSide }),
};
plaidRed.wrapS = plaidRed.wrapT = plaidScarf.wrapS = plaidScarf.wrapT = THREE.RepeatWrapping;
plaidRed.repeat.set(5, 1.2); plaidScarf.repeat.set(3, 1);

function rng(seed) { let a = seed * 9301 + 49297; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; }

/* ---------- 얼굴 ---------- */
function face(P, girl, clip) {
  P.add(SPHH, SKIN, [0, HY, 0], [HR * 1.08, HR, HR * 1.02]);
  [-1, 1].forEach((sx) => {
    P.add(SPH, SKIN, [sx * 0.66, HY - 0.03, -0.02], [0.09, 0.12, 0.09]);               // 귀
    const ex = sx * 0.22;
    P.add(SPH, EYE, [ex, HY - 0.04, 0.575], [0.085, 0.15, 0.05], [0, sx * 0.3, 0]);      // 크고 까만 타원 눈
    P.add(SPH, 0xffffff, [ex - sx * 0.02, HY + 0.02, 0.612], [0.032, 0.032, 0.02]);
    if (girl) P.add(BOX, EYE, [ex + sx * 0.07, HY + 0.12, 0.575], [0.1, 0.026, 0.03], [0, sx * 0.3, sx * -0.4]); // 속눈썹 꼬리
    P.add(SPH, BLUSH, [sx * 0.4, HY - 0.17, 0.48], [0.13, 0.085, 0.03], [0, sx * 0.75, 0]);     // 볼터치
  });
  P.add(CONE_UP(0.0, 0.05, 0.14, 8), 0xf08a2a, [0, HY - 0.16, 0.6], [1, 1, 1], [Math.PI / 2, 0, 0]); // 주황 당근 코
  P.add(TOR(0.115, 0.016, Math.PI), EYE, [0, HY - 0.22, 0.575], [1, 1, 1], [0, 0, Math.PI]);        // 미소
  // 머리핀: 별(또는 눈송이) + 구름
  P.push([-0.31, HY + 0.4, 0.42], [-0.35, -0.5, 0]);
  if (clip === 'flake') {
    for (let k = 0; k < 3; k++) P.add(BOX, 0xffffff, [0, 0, 0.02], [0.3, 0.045, 0.04], [0, 0, (k * Math.PI) / 3]);
    P.add(SPH, 0xffffff, [0, 0, 0.03], [0.05, 0.05, 0.03]);
  } else P.add(makeStarGeo(0.13, 0.062, 0.05), 0xf2d2ec, [0, 0, 0.03], [1, 1, 1]);
  P.pop();
  P.push([-0.52, HY + 0.3, 0.27], [-0.3, -0.9, 0]);
  [[-0.08, 0, 0.1], [0.05, 0.03, 0.12], [0.14, -0.02, 0.09]].forEach(([x, y, r]) => P.add(SPH, 0xb4d3f2, [x, y, 0], [r, r * 0.9, r * 0.5]));
  P.pop();
}

/* ---------- 머리카락 (매끈한 덩어리로 머리에 붙게) ---------- */
const HAIR = [0x7a4a2e, 0x4f342a, 0x9b6a42, 0x8a4a30, 0xd9d1e8, 0xf0c3b4, 0xb98a62, 0x4a3631];
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const COVERED = new Set([0, 4, 5, 6]);
const HCAP = (th) => new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, th);

function hairBoy(P, look) {
  const col = HAIR[look], lo = shade(col, 0.88), hi = shade(col, 1.12);
  const cov = COVERED.has(look), dy = cov ? -0.13 : 0;
  if (!cov) P.add(HCAP(1.7), col, [0, HY + 0.0, -0.03], [HR * 1.1, HR * 1.1, HR * 1.1], [-0.38, 0, 0]);
  else P.add(HCAP(1.3), col, [0, HY - 0.02, -0.03], [HR * 1.02, HR * 1.02, HR * 1.02], [-0.38, 0, 0]);
  // 앞머리: 이마 위를 덮는 부드러운 덩어리들
  [-0.4, -0.2, 0, 0.2, 0.4].forEach((x, i) => {
    P.add(SPH, i % 2 ? hi : col, [x, HY + 0.4 + dy - Math.abs(x) * 0.28, 0.46 - Math.abs(x) * 0.25], [0.19, 0.15, 0.13], [0.55, 0, -x * 0.9]);
  });
  [-1, 1].forEach((sx) => P.add(SPH, lo, [sx * 0.58, HY + 0.12, 0.08], [0.1, 0.24, 0.22]));   // 옆머리
  if (!cov) P.add(SPH, hi, [0.08, HY + 0.62, 0.12], [0.2, 0.14, 0.2], [0, 0, -0.5]);          // 머리 꼭대기 한 줌
  if (cov) P.add(SPH, lo, [0, HY - 0.12, -0.5], [0.42, 0.3, 0.14]);                              // 뒷머리 (모자 아래로만)
  else P.add(SPH, lo, [0, HY + 0.05, -0.55], [0.5, 0.5, 0.2]);                                   // 뒷머리
}
function hairGirl(P, look) {
  const col = HAIR[look], lo = shade(col, 0.9), hi = shade(col, 1.08);
  const cov = COVERED.has(look), dy = cov ? -0.1 : 0;
  if (!cov) P.add(HCAP(1.75), col, [0, HY, -0.03], [HR * 1.1, HR * 1.1, HR * 1.1], [-0.36, 0, 0]);
  else P.add(HCAP(1.3), col, [0, HY - 0.02, -0.03], [HR * 1.02, HR * 1.02, HR * 1.02], [-0.36, 0, 0]);
  P.add(SPH, hi, [0, HY + 0.27 + dy, 0.5], [0.56, 0.2, 0.16], [0.45, 0, 0]);                       // 일자 앞머리
  [-1, 1].forEach((sx) => P.add(SPH, hi, [sx * 0.4, HY + 0.2 + dy, 0.44], [0.2, 0.26, 0.15], [0.3, sx * 0.3, sx * -0.3]));
  if (look === 5) { // 양갈래 땋은 머리 + 핑크 방울
    [-1, 1].forEach((sx) => {
      P.add(SPH, lo, [sx * 0.62, HY - 0.15, -0.04], [0.14, 0.3, 0.2]);
      for (let k = 0; k < 3; k++) P.add(SPH, k % 2 ? hi : col, [sx * (0.68 + k * 0.015), HY - 0.5 - k * 0.24, 0.0], [0.15, 0.15, 0.14]);
      P.add(SPH, 0xe88fa3, [sx * 0.7, HY - 0.2, -0.02], [0.08, 0.08, 0.08]);
    });
    P.add(SPH, lo, [0, HY - 0.2, -0.45], [0.6, 0.5, 0.3]);
  } else if (look === 6) { // 단발 보브
    P.add(SPH, lo, [0, HY - 0.3, -0.2], [0.74, 0.62, 0.54]);
    [-1, 1].forEach((sx) => P.add(SPH, hi, [sx * 0.6, HY - 0.3, 0.05], [0.16, 0.38, 0.24]));
  } else { // 긴 머리: 등 뒤로 곱게 내려오고 옆머리는 얼굴선을 따라
    P.add(SPH, lo, [0, HY - 0.55, -0.24], [0.7, 1.0, 0.5]);
    P.add(SPH, col, [0, HY - 1.0, -0.2], [0.62, 0.55, 0.42]);
    [-1, 1].forEach((sx) => {
      P.add(SPH, hi, [sx * 0.6, HY - 0.3, 0.06], [0.16, 0.46, 0.24]);
      P.add(SPH, col, [sx * 0.6, HY - 0.78, 0.06], [0.15, 0.3, 0.2]);
    });
  }
}

/* ---------- 모자·머리 장식 ---------- */
function antlers(P, col) {
  P.add(TOR(0.68, 0.04, Math.PI), col, [0, HY - 0.02, 0], [1, 1, 1], [0, 0, 0]);                  // 머리띠
  [-1, 1].forEach((sx) => {
    P.push([sx * 0.52, HY + 0.46, 0.0], [0, 0, sx * -0.75]);
    P.add(CONE_UP(0.05, 0.2, 0.42, 8), col, [0, 0, 0], [1, 1, 0.55]);                             // 귀
    P.add(SPH, 0xf2b5b0, [0, 0.18, 0.05], [0.09, 0.15, 0.03]);
    P.pop();
    P.push([sx * 0.3, HY + 0.62, -0.02], [0, 0, sx * -0.42]);
    P.add(CONE_UP(0.045, 0.055, 0.6, 8), col);                                                    // 뿔 기둥
    P.add(CONE_UP(0.035, 0.045, 0.28, 8), col, [0, 0.28, 0], [1, 1, 1], [0, 0, sx * -0.9]);        // 가지
    P.add(CONE_UP(0.03, 0.04, 0.22, 8), col, [0, 0.46, 0], [1, 1, 1], [0, 0, sx * 0.7]);
    P.add(SPH, col, [0, 0.6, 0], [0.05, 0.05, 0.05]);
    P.pop();
  });
}
function bow(P, col, y, z, big = 1) {
  P.add(SPH, col, [-0.14 * big, y, z], [0.16 * big, 0.11 * big, 0.07], [0, 0, 0.25]);
  P.add(SPH, col, [0.14 * big, y, z], [0.16 * big, 0.11 * big, 0.07], [0, 0, -0.25]);
  P.add(SPH, col, [0, y, z + 0.02], [0.08 * big, 0.08 * big, 0.07]);
}
const HATS = {
  0(P) { // 산타 모자
    P.push([0, HY + 0.3, -0.04], [-0.22, 0, 0]);
    P.add(TOR(0.62, 0.13), WHITE, [0, 0, 0.0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    P.add(CONE_UP(0.06, 0.56, 0.95, 20), RED, [0, 0.02, 0], [1, 1, 1], [0, 0, -0.5]);
    P.add(SPH, WHITE, [0.45, 0.82, 0], [0.17, 0.17, 0.17]);
    P.pop();
  },
  1(P) { // 귀마개
    P.add(TOR(0.7, 0.04, Math.PI), 0xf6efe4, [0, HY - 0.02, 0]);
    [-1, 1].forEach((sx) => P.add(SPH, WHITE, [sx * 0.7, HY - 0.02, 0], [0.15, 0.23, 0.23]));
  },
  2() {},
  3(P) { antlers(P, 0x8a5a3a); },
  4(P) { // 베레모
    P.push([0.05, HY + 0.42, -0.02], [-0.08, 0, 0.18]);
    P.add(SPH, 0xb9323a, [0, 0, 0], [0.74, 0.34, 0.74]);
    P.add(TOR(0.58, 0.08), 0xa32a32, [0, -0.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    P.add(SPH, WHITE, [0.3, 0.28, -0.12], [0.18, 0.18, 0.18]);
    P.pop();
  },
  5(P) { // 니트 비니
    P.add(SPH, 0xf2e6d2, [0, HY + 0.26, -0.02], [0.72, 0.6, 0.72]);
    P.add(TOR(0.64, 0.11), 0xe8d8bd, [0, HY + 0.18, 0], [1, 1, 1], [Math.PI / 2 - 0.08, 0, 0]);
    for (let i = 0; i < 3; i++) P.add(TOR(0.6 - i * 0.1, 0.018), 0xe0cdb0, [0, HY + 0.3 + i * 0.14, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    P.add(SPH, WHITE, [0, HY + 0.92, -0.02], [0.23, 0.23, 0.23]);
  },
  6(P) { // 곰돌이 후드
    P.add(new THREE.SphereGeometry(1, 16, 10, Math.PI / 2 + 1.0, Math.PI * 2 - 2.0, 0, 2.15), WHITE, [0, HY - 0.02, -0.03], [HR * 1.22, HR * 1.2, HR * 1.18]);
    P.add(TOR(0.7, 0.12), WHITE, [0, HY - 0.03, 0.3]);
    [-1, 1].forEach((sx) => {
      P.add(SPH, WHITE, [sx * 0.52, HY + 0.68, -0.08], [0.22, 0.22, 0.15]);
      P.add(SPH, 0xe6cfae, [sx * 0.52, HY + 0.68, 0.03], [0.12, 0.12, 0.05]);
    });
  },
  7(P) { antlers(P, 0x8c5c3e); },
};

/* ---------- 룩(옷) 정의 ---------- */
const LOOKS = [
  { girl: false, coat: 0xc9302c, fur: WHITE, cuff: true, hem: true, pants: 0x5b463c, boot: 0x7d5238, bootCuff: WHITE, clip: 'star', labelY: 3.1 },
  { girl: false, coat: 0xf0e2cc, short: true, pants: 0x57463d, boot: 0x9a6a46, bootCuff: WHITE, clip: 'star', labelY: 2.75 },
  { girl: false, coat: 0xa4b4d0, mitten: 0xf6efe4, pants: 0xeee4d2, boot: 0x96673f, bootCuff: 0xf6efe4, clip: 'flake', labelY: 2.75 },
  { girl: false, coat: 0x8f5e3d, mitten: 0xc42f33, cuff: true, hem: true, pants: 0x6e4b36, shorts: true, sock: 0xf2e8d6, boot: 0x7d5238, bootCuff: 0xf2e8d6, clip: 'star', labelY: 3.1 },
  { girl: true, coat: 0xb52a35, cuff: true, hem: true, plaidSkirt: true, pants: 0xf6efe4, boot: 0xf4ede0, bootCuff: WHITE, clip: 'star', labelY: 3.0 },
  { girl: true, coat: 0xf2e6d2, mitten: 0xe9a5b0, bare: true, boot: 0x8a5e44, bootCuff: WHITE, clip: 'star', labelY: 3.25 },
  { girl: true, coat: 0xb4cae6, mitten: 0xfaf3ea, cuff: true, hem: true, pants: 0xe9dfc9, boot: 0xe9dfc9, bootCuff: WHITE, clip: 'flake', labelY: 3.1 },
  { girl: true, coat: 0xf4ecda, pants: 0xf6efe4, boot: 0xb08a62, bootCuff: WHITE, skirt: 0x6e4b3a, clip: 'star', labelY: 3.05 },
];

function body(P, PL, L, look) {
  const c = L.coat;
  // 윗몸통과 코트/치마
  P.add(SPH, c, [0, 1.02, 0], [0.42, 0.34, 0.35]);
  const skH = L.short ? 0.42 : 0.62, skB = L.girl ? 0.56 : 0.5;
  if (L.plaidSkirt) PL.add(new THREE.CylinderGeometry(0.34, skB, skH, 20, 2), 0xffffff, [0, 0.82 - (0.62 - skH) / 2, 0]);
  else P.add(CYL(0.34, skB, skH, 18), c, [0, 0.82 - (0.62 - skH) / 2, 0]);
  if (L.skirt) P.add(CYL(0.52, 0.56, 0.2, 16), L.skirt, [0, 0.43, 0]);
  if (L.hem) P.add(TOR(skB - 0.01, 0.075), WHITE, [0, 0.82 - (0.62 - skH) / 2 - skH / 2 + 0.02, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  else P.add(TOR(skB - 0.01, 0.04), 0xffffff === c ? WHITE : new THREE.Color(c).multiplyScalar(0.9).getHex(), [0, 0.82 - (0.62 - skH) / 2 - skH / 2 + 0.02, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  // 룩별 장식
  if (look === 0) {
    P.add(BOX, WHITE, [0, 0.78, 0.46], [0.1, 0.5, 0.06]);
    P.add(TOR(0.47, 0.045), 0x2a2124, [0, 0.9, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    P.add(BOX, GOLD, [0, 0.9, 0.5], [0.17, 0.14, 0.05]); P.add(BOX, 0x2a2124, [0, 0.9, 0.53], [0.09, 0.07, 0.04]);
    P.add(TOR(0.37, 0.09), WHITE, [0, 1.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  }
  if (look === 1) {
    for (let k = -1; k <= 1; k++) P.add(CAP(0.022, 0.38), 0xe2cfb2, [k * 0.11, 0.86, 0.44 - Math.abs(k) * 0.03]);
    P.add(TOR(0.4, 0.04), 0xe6d3b8, [0, 0.62, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    PL.add(TOR(0.36, 0.12), 0xffffff, [0, 1.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    PL.add(BOX, 0xffffff, [0.22, 0.98, 0.4], [0.17, 0.5, 0.07], [0, 0, 0.08]);
  }
  if (look === 2) {
    P.add(TOR(0.37, 0.17), WHITE, [0, 1.17, 0.02], [1, 1, 1], [Math.PI / 2, 0, 0]);
    [0.93, 0.74].forEach((y, i) => { P.add(CAP(0.035, 0.14), 0xefe3cc, [0, y, 0.45 - i * 0.02], [1, 1, 1], [0, 0, Math.PI / 2]); P.add(BOX, 0x8a6a4a, [0, y, 0.43 - i * 0.02], [0.05, 0.04, 0.03]); });
    for (let k = 0; k < 3; k++) P.add(BOX, WHITE, [0.28, 0.72, 0.4], [0.2, 0.03, 0.03], [0, 0.5, (k * Math.PI) / 3]);
  }
  if (look === 3) {
    P.add(TOR(0.37, 0.1), WHITE, [0, 1.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    bow(P, 0xc42f33, 1.15, 0.38); P.add(SPH, GOLD, [0, 1.03, 0.4], [0.075, 0.08, 0.07]);
    P.add(BOX, WHITE, [0, 0.76, 0.45], [0.09, 0.48, 0.05]);
  }
  if (look === 4) {
    P.add(TOR(0.4, 0.13), WHITE, [0, 1.19, 0.0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    bow(P, WHITE, 1.1, 0.4, 1.1);
  }
  if (look === 5) {
    for (let k = 0; k < 4; k++) P.add(TOR(0.34 + k * 0.045, 0.02), 0xe4d3b8, [0, 0.58 + k * 0.17, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    P.add(TOR(0.36, 0.15), 0xf9f5ee, [0, 1.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    P.add(BOX, 0xf9f5ee, [0.18, 0.95, 0.4], [0.2, 0.55, 0.08], [0, 0, 0.06]);
  }
  if (look === 6) {
    [1.0, 0.83, 0.66].forEach((y, i) => P.add(SPH, WHITE, [0, y, 0.43 + (i ? 0.04 : 0)], [0.08, 0.08, 0.08]));
    bow(P, WHITE, 1.15, 0.4, 1.15);
    for (let k = 0; k < 3; k++) P.add(BOX, WHITE, [-0.3, 0.78, 0.38], [0.2, 0.03, 0.03], [0, -0.55, (k * Math.PI) / 3]);
  }
  if (look === 7) {
    [0.95, 0.74].forEach((y, i) => { P.add(CAP(0.035, 0.13), 0x8a5a3a, [0, y, 0.45 - i * 0.02], [1, 1, 1], [0, 0, Math.PI / 2]); });
    P.add(BOX, WHITE, [0, 0.78, 0.46], [0.07, 0.5, 0.04]);
    PL.add(TOR(0.36, 0.12), 0xffffff, [0, 1.2, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    PL.add(BOX, 0xffffff, [-0.2, 0.98, 0.4], [0.17, 0.5, 0.07], [0, 0, -0.08]);
  }
}

function armParts(L, look, sx) {
  const A = new Parts();
  A.add(CAP(0.115, 0.2), L.coat, [0, -0.19, 0]);
  A.add(SPH, L.mitten || SKIN, [0, -0.43, 0.02], [0.115, 0.115, 0.115]);
  if (L.cuff) A.add(TOR(0.115, 0.06), WHITE, [0, -0.32, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  else A.add(TOR(0.115, 0.035), new THREE.Color(L.coat).multiplyScalar(0.88).getHex(), [0, -0.32, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  return A.build();
}
function legParts(L) {
  const A = new Parts();
  const bare = L.bare, col = bare ? SKIN : (L.sock || L.pants);
  const lh = L.shorts ? 0.22 : 0.3;
  if (L.shorts) A.add(CYL(0.125, 0.135, 0.18, 10), L.pants, [0, -0.07, 0]);
  A.add(CYL(bare ? 0.08 : 0.1, bare ? 0.075 : 0.1, lh, 10), col, [0, -0.14 - (L.shorts ? 0.04 : 0), 0]);
  A.add(SPH, L.boot, [0, -0.41, 0.05], [0.155, 0.125, 0.225]);
  A.add(CYL(0.125, 0.135, 0.17, 10), L.boot, [0, -0.3, 0]);
  A.add(TOR(0.13, 0.065), L.bootCuff, [0, -0.25, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  return A.build();
}

const cache = {};
function modelFor(look) {
  if (cache[look]) return cache[look];
  const L = LOOKS[look];
  const P = new Parts(), PL = new Parts(true);
  body(P, PL, L, look);
  face(P, L.girl, L.clip);
  (L.girl ? hairGirl : hairBoy)(P, look);
  HATS[look](P);
  const m = {
    L,
    body: P.build(),
    plaid: PL.build(),
    plaidMat: look === 4 ? mats.plaidSkirt : mats.plaidScarf,
    arm: armParts(L, look),
    leg: legParts(L),
  };
  cache[look] = m;
  return m;
}

// 캐릭터 한 명(그룹) 만들기
export function buildCharacter(look, shadows) {
  const m = modelFor(look);
  const g = new THREE.Group();       // 기울임/통통 튀기용
  const bodyMesh = new THREE.Mesh(m.body, mats.body);
  bodyMesh.castShadow = shadows;
  g.add(bodyMesh);
  if (m.plaid) g.add(new THREE.Mesh(m.plaid, m.plaidMat));
  const mk = (geo, x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); const me = new THREE.Mesh(geo, mats.body); me.castShadow = false; p.add(me); g.add(p); return p; };
  const armL = mk(m.arm, 0.45, 1.1), armR = mk(m.arm, -0.45, 1.1);
  armL.rotation.z = -0.2; armR.rotation.z = 0.2;
  const legL = mk(m.leg, 0.17, 0.55), legR = mk(m.leg, -0.17, 0.55);
  return { g, armL, armR, legL, legR, body: bodyMesh, labelY: m.L.labelY };
}
