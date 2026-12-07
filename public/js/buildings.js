// 건물 만들기: 크리스마스 마켓 스타일 상점(들어갈 수 있는 건물 포함), 배경의 큰 건물, 시계탑
import { THREE, RBox, felt, glow, pool, std, basic, shadowed, box, canvasTex, signTexture, makeLabel, SCRIPT } from './util.js';

const TIMBER = () => std(0x3a2416, { roughness: 0.9 });
const SNOW = () => std(0xf4f8ff, { roughness: 1 });

// 줄무늬 천막 그림
const awningTex = canvasTex(256, 64, (g, w, h) => {
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#fff4ea' : '#c62432'; g.fillRect((i * w) / 8, 0, w / 8, h); }
  g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, h - 8, w, 8);
}, [1, 1]);

const WALL_COL = {
  cafe: 0xe9cfa0, gift: 0xb9d6b0, bakery: 0xf0c79a, toy: 0xb3cbe8, post: 0xe3a6a0, photo: 0xcdbde0,
};
const ROOF_COL = {
  cafe: 0x9b2230, gift: 0x2f6b43, bakery: 0xa8431f, toy: 0x2f5b94, post: 0x8b1d2b, photo: 0x5b3a82,
};

/* 박공 지붕(삼각 기둥): 폭 w(가로), 깊이 d(앞뒤), 높이 rh */
function roofPrism(w, d, rh, mat) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, rh); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.14, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -w / 2);
  g.rotateY(Math.PI / 2);
  return shadowed(new THREE.Mesh(g, mat));
}

/* 한 채의 상점 건물 (앞면이 +z 방향을 보도록 만든 뒤 방향에 맞게 돌립니다) */
export function chalet(ctx, b) {
  const W = b.w / 50, D = b.d / 50, H = 4.5, RH = 2.7;
  const g = new THREE.Group();
  const wall = std(WALL_COL[b.id] || 0xe6d2b0, { roughness: 0.95 });
  const tim = TIMBER();
  const cafe = b.id === 'cafe';
  box(g, W, H, D, wall, 0, H / 2, 0);
  box(g, W + 0.12, 0.55, D + 0.12, std(0x7d7f8e, { roughness: 1 }), 0, 0.275, 0);
  // 나무 뼈대 (하프 팀버)
  const fz = D / 2 + 0.04;
  [-W / 2 + 0.1, W / 2 - 0.1, -W * 0.27, W * 0.27].forEach((x) => box(g, 0.2, H - 0.5, 0.1, tim, x, H / 2 + 0.25, fz, false, false));
  box(g, W, 0.2, 0.12, tim, 0, H * 0.62, fz, false, false);
  box(g, W, 0.2, 0.12, tim, 0, H - 0.1, fz, false, false);
  [-1, 1].forEach((sx) => box(g, 0.2, 0.9, 0.1, tim, sx * W * 0.42, H * 0.62 + 0.55, fz, false, false));

  // 지붕 + 눈
  const rmat = std(ROOF_COL[b.id] || 0x8e1f2a, { roughness: 0.8 });
  const roof = roofPrism(W + 1.3, D + 1.4, RH, rmat);
  roof.position.y = H; g.add(roof);
  const slope = Math.atan2(RH, (D + 1.4) / 2), slen = Math.hypot(RH, (D + 1.4) / 2);
  [-1, 1].forEach((sd) => {
    const sn = shadowed(new THREE.Mesh(new RBox(W + 1.45, 0.2, slen + 0.1), SNOW()));
    sn.position.set(0, H + RH / 2 + 0.12, sd * (D + 1.4) / 4);
    sn.rotation.x = sd * slope;
    g.add(sn);
  });
  // 굴뚝
  box(g, 0.9, 2.2, 0.9, std(0x7a4a3a), W * 0.28, H + RH + 0.1, -0.4);
  box(g, 1.05, 0.22, 1.05, SNOW(), W * 0.28, H + RH + 1.25, -0.4);

  // 문
  const doorW = cafe ? 1.9 : 1.5, doorH = 2.6;
  box(g, doorW + 0.4, doorH + 0.3, 0.14, tim, 0, doorH / 2 + 0.3, fz + 0.02, false, false);
  const doorMat = cafe ? basic(0xffc870) : std(0x5a3a22, { roughness: 0.7 });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH - 0.1), doorMat);
  door.position.set(0, doorH / 2 + 0.3, fz + 0.1); g.add(door);
  if (cafe) {
    box(g, 0.06, doorH - 0.1, 0.04, tim, 0, doorH / 2 + 0.3, fz + 0.12, false, false);
    const dg = glow(0xffc874, 5, 0.7); dg.position.set(0, 1.6, fz + 1.2); g.add(dg);
  }
  // 문 위 화환
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.12, 8, 18), std(0x1f6b3a));
  wreath.position.set(0, doorH + 0.05, fz + 0.2); g.add(wreath);
  const bow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), std(0xd62839));
  bow.position.set(0, doorH - 0.3, fz + 0.3); g.add(bow);
  // 문 앞 발판
  box(g, doorW + 0.8, 0.1, 0.9, std(0x6b5a4a), 0, 0.05, fz + 0.5, false, true);

  // 창문
  const winW = cafe ? 1.7 : 1.3, winH = cafe ? 1.6 : 1.4;
  [-1, 1].forEach((sx) => {
    const x = sx * W * 0.34, y = 2.05;
    box(g, winW + 0.3, winH + 0.3, 0.12, tim, x, y, fz + 0.02, false, false);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), basic(0xffc874));
    pane.position.set(x, y, fz + 0.09); g.add(pane);
    box(g, 0.06, winH, 0.05, tim, x, y, fz + 0.11, false, false);
    box(g, winW, 0.06, 0.05, tim, x, y, fz + 0.11, false, false);
    box(g, winW + 0.5, 0.12, 0.4, SNOW(), x, y - winH / 2 - 0.2, fz + 0.15, false, false);
    // 덧창
    const sh = std(ROOF_COL[b.id] || 0x2f6b43, { roughness: 0.8 });
    box(g, 0.34, winH + 0.2, 0.06, sh, x - winW / 2 - 0.5, y, fz + 0.06, false, false);
    box(g, 0.34, winH + 0.2, 0.06, sh, x + winW / 2 + 0.5, y, fz + 0.06, false, false);
    const wg = glow(0xffc874, 4.4, 0.5); wg.position.set(x, y, fz + 0.9); g.add(wg);
  });

  // 간판 (영어 필기체)
  const sw = cafe ? 6.6 : 4.6, sh2 = cafe ? 1.9 : 1.35;
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture(b.name, cafe ? '산타 카페 · 따뜻한 코코아' : b.label, { h: cafe ? 300 : 280, fs: cafe ? 170 : 130, base: cafe ? '#3a1710' : '#2e2a3a', base2: cafe ? '#6a2a1c' : '#4a4660' }), toneMapped: false });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh2), signMat);
  sign.position.set(0, doorH + 0.95 + (cafe ? 0.35 : 0), fz + 0.7);
  g.add(sign);
  box(g, sw + 0.2, sh2 + 0.2, 0.12, tim, 0, sign.position.y, fz + 0.64, true, false);
  [-1, 1].forEach((sx) => box(g, 0.06, 0.7, 0.06, std(0x222222), sx * (sw / 2 - 0.3), sign.position.y + sh2 / 2 + 0.3, fz + 0.64, false, false));
  const sg = glow(0xffe0a0, sw * 1.2, 0.35); sg.position.set(0, sign.position.y, fz + 1.4); g.add(sg);
  // 간판 위 눈 + 작은 트리
  box(g, sw + 0.3, 0.14, 0.4, SNOW(), 0, sign.position.y + sh2 / 2 + 0.2, fz + 0.66, false, false);

  // 줄무늬 천막 (카페만)
  if (cafe) {
    const aw = new THREE.Mesh(new RBox(W * 0.96, 0.08, 1.5), felt({ map: awningTex, roughness: 0.9 }));
    aw.material.map.repeat.set(2, 1);
    aw.position.set(0, 2.95, fz + 0.75); aw.rotation.x = 0.28; aw.castShadow = true; g.add(aw);
    for (let i = 0; i < 14; i++) {
      const sc = new THREE.Mesh(new THREE.CircleGeometry(0.2, 10, 0, Math.PI), std(i % 2 ? 0xfff4ea : 0xc62432));
      sc.position.set(-W * 0.48 + 0.2 + i * (W * 0.96 - 0.4) / 13, 2.63, fz + 1.48); sc.rotation.set(Math.PI + 0.28, 0, 0); g.add(sc);
    }
  }

  // 처마 전구줄
  const sag = 0.35;
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    ctx.bulb(new THREE.Vector3((t - 0.5) * (W + 1.2), H + 0.1 - Math.sin(Math.PI * t) * sag, D / 2 + 0.75), g, i);
  }
  // 문 옆 등불
  [-1, 1].forEach((sx) => {
    const lp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), basic(0xffe3a0));
    lp.position.set(sx * (doorW / 2 + 0.55), 2.6, fz + 0.35); g.add(lp);
    const lg = glow(0xffd08a, 2.2, 0.9); lg.position.copy(lp.position); g.add(lg);
  });
  // 앞마당 불빛 바닥
  const pl = pool(0xffc878, cafe ? 4.2 : 3.2, cafe ? 0.5 : 0.38); pl.position.set(0, 0.11, fz + 1.8); g.add(pl);
  // 작은 장식 전나무 두 그루
  [-1, 1].forEach((sx) => ctx.miniFir(g, sx * (W / 2 + 0.2), fz + 0.7, 0.9));

  g.position.set((b.x - 1200) / 50, 0, (b.y - 750) / 50);
  g.rotation.y = { S: 0, N: Math.PI, E: Math.PI / 2, W: -Math.PI / 2 }[b.face];
  ctx.scene.add(g);
  return g;
}

/* ----- 배경: 불이 켜진 큰 건물 외관 (그림 한 장 + 지붕) ----- */
const facadeTexCache = {};
function facadeTex(kind) {
  if (facadeTexCache[kind]) return facadeTexCache[kind];
  const pal = {
    cream: ['#f2dca8', '#e6c98a'], ochre: ['#e8b86a', '#d79a4c'], salmon: ['#efb88f', '#dd9a72'], white: ['#f4ead2', '#e2d2ae'],
  }[kind];
  const t = canvasTex(768, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, pal[1]); gr.addColorStop(1, pal[0]);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 조명을 받은 듯한 밝기
    const fl = g.createLinearGradient(0, h * 0.2, 0, h);
    fl.addColorStop(0, 'rgba(255,230,160,0)'); fl.addColorStop(1, 'rgba(255,225,150,.45)');
    g.fillStyle = fl; g.fillRect(0, 0, w, h);
    const cols = 6, rows = 4;
    const cw = w / cols, rh = (h - 90) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw + cw * 0.22, wdt = cw * 0.56, y = 30 + r * rh + rh * 0.12, hgt = rh * 0.7;
        const ground = r === rows - 1;
        g.fillStyle = 'rgba(80,50,30,.5)'; g.fillRect(x - 6, y - 6, wdt + 12, hgt + 12);
        const lit = Math.random() < 0.82;
        const wg = g.createLinearGradient(0, y, 0, y + hgt);
        wg.addColorStop(0, lit ? '#fff0b8' : '#40507a'); wg.addColorStop(1, lit ? '#ffc060' : '#2a3558');
        g.fillStyle = wg;
        if (ground) { g.beginPath(); g.moveTo(x, y + hgt); g.lineTo(x, y + 20); g.quadraticCurveTo(x + wdt / 2, y - 18, x + wdt, y + 20); g.lineTo(x + wdt, y + hgt); g.fill(); }
        else g.fillRect(x, y, wdt, hgt);
        g.fillStyle = 'rgba(70,40,20,.8)'; g.fillRect(x + wdt / 2 - 2, y, 4, hgt); g.fillRect(x, y + hgt * 0.45, wdt, 3);
        if (!ground) { g.fillStyle = 'rgba(255,245,230,.8)'; g.fillRect(x - 8, y - 12, wdt + 16, 8); }
      }
    }
    g.fillStyle = 'rgba(255,248,220,.9)'; g.fillRect(0, 12, w, 10); g.fillRect(0, h - 46, w, 8);
    for (let c = 1; c < cols; c++) { g.fillStyle = 'rgba(255,245,220,.5)'; g.fillRect(c * cw - 5, 24, 10, h - 70); }
    // 지붕 선 아래 그림자
    const sh = g.createLinearGradient(0, 0, 0, 40); sh.addColorStop(0, 'rgba(60,30,10,.45)'); sh.addColorStop(1, 'rgba(60,30,10,0)');
    g.fillStyle = sh; g.fillRect(0, 0, w, 40);
  });
  facadeTexCache[kind] = t;
  return t;
}

export function grandSegment(ctx, x, z, ry, kind, hgt = 9) {
  const g = new THREE.Group();
  const f = new THREE.Mesh(new THREE.PlaneGeometry(12, hgt), new THREE.MeshBasicMaterial({ map: facadeTex(kind) }));
  f.position.y = hgt / 2; g.add(f);
  // 앞 기둥 줄무늬는 그림에 포함. 지붕(검은 슬레이트) + 지붕창
  const roof = roofPrism(12.2, 5.2, 2.6, std(0x3a3548, { roughness: 0.8 }));
  roof.position.set(0, hgt - 0.2, -2.2); g.add(roof);
  roof.castShadow = false;
  const snow = roofPrism(12.3, 5.35, 0.2, std(0xf4f8ff));
  snow.position.set(0, hgt + 2.45, -2.2); snow.scale.set(1, 1, 0.55); g.add(snow);
  for (let i = 0; i < 3; i++) {
    const dx = -4 + i * 4;
    box(g, 1.2, 1.2, 0.8, std(0x4a4358), dx, hgt + 0.9, -0.1, false, false);
    const dw = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), basic(0xffd98a));
    dw.position.set(dx, hgt + 0.9, 0.32); g.add(dw);
  }
  g.position.set(x, 0, z); g.rotation.y = ry;
  ctx.scene.add(g);
  return g;
}

/* 시계탑: 초록색 뾰족 지붕 */
export function clockTower(ctx, x, z) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new RBox(3.4, 15, 3.4), new THREE.MeshBasicMaterial({ map: facadeTex('white') }));
  body.position.y = 7.5; g.add(body);
  const green = std(0x3f9a86, { roughness: 0.6 });
  const cone = shadowed(new THREE.Mesh(new THREE.ConeGeometry(2.6, 4.2, 4), green));
  cone.rotation.y = Math.PI / 4; cone.position.y = 17.1; g.add(cone);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), basic(0xffd25a)); ball.position.y = 19.4; g.add(ball);
  box(g, 0.08, 1.2, 0.08, std(0xd9b24a), 0, 19.9, 0, false, false);
  const clock = canvasTex(128, 128, (c, w, h) => {
    c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(64, 64, 58, 0, 7); c.fill();
    c.strokeStyle = '#6a4a2a'; c.lineWidth = 6; c.stroke();
    c.strokeStyle = '#2b1b10'; c.lineWidth = 6; c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 28); c.stroke();
    c.lineWidth = 5; c.beginPath(); c.moveTo(64, 64); c.lineTo(88, 74); c.stroke();
  });
  [[0, 0, 1.72, 0], [0, 0, -1.72, Math.PI], [1.72, 0, 0, Math.PI / 2], [-1.72, 0, 0, -Math.PI / 2]].forEach(([cx, , cz, ry]) => {
    const c = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ map: clock }));
    c.position.set(cx, 13, cz); c.rotation.y = ry; g.add(c);
  });
  const gl = glow(0xffd98a, 10, 0.3); gl.position.set(0, 12, 2.5); g.add(gl);
  g.position.set(x, 0, z);
  ctx.scene.add(g);
  return g;
}
export function dome(ctx, x, z) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 3, 20), new THREE.MeshBasicMaterial({ map: facadeTex('cream') }));
  base.position.y = 1.5; g.add(base);
  const d = shadowed(new THREE.Mesh(new THREE.SphereGeometry(2.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), std(0x3f9a86, { roughness: 0.6 })));
  d.position.y = 3; g.add(d);
  g.position.set(x, 8.8, z);
  ctx.scene.add(g);
}
