// 크리스마스 야외마켓 광장 장면
// 장면 좌표(칸) = (서버 px - 광장 중심(1200,750)) / 50. 트리가 장면 한가운데(0,0)에 있습니다.
import { THREE, RBox, felt, S, LOW, clamp, glow, pool, std, basic, shadowed, box, canvasTex, glowTex, makeLabel, signTexture, SCRIPT } from './util.js';
import { buildTree } from './tree.js';
import { chalet, grandSegment, clockTower, dome } from './buildings.js';

export const PCX = 1200, PCY = 750;
export const px2x = (px) => (px - PCX) / S, py2z = (py) => (py - PCY) / S;
export const x2px = (x) => x * S + PCX, z2py = (z) => z * S + PCY;

export function buildPlaza(world, manifest) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070d26);
  scene.fog = new THREE.Fog(0x0e1838, 48, 130);

  /* ---------- 하늘: 별, 달 ---------- */
  {
    const n = 420, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 1.1, r = 150;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r; pos[i * 3 + 1] = Math.sin(e) * r * 0.9 + 6; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r - 20;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, map: glowTex, transparent: true, depthWrite: false, color: 0xffffff, fog: false }));
    stars.frustumCulled = false; scene.add(stars);
    const moon = new THREE.Mesh(new THREE.CircleGeometry(4, 32), new THREE.MeshBasicMaterial({ color: 0xf4f1e0, fog: false }));
    moon.position.set(34, 52, -90); moon.lookAt(0, 0, 0); scene.add(moon);
    const mg = glow(0xcfd9ff, 30, 0.35); mg.position.copy(moon.position); scene.add(mg);
  }

  /* ---------- 조명 ---------- */
  scene.add(new THREE.HemisphereLight(0xaec4ff, 0x3a4a82, 1.0));
  const moonL = new THREE.DirectionalLight(0xbcd0ff, 1.7);
  moonL.position.set(-16, 30, 18);
  moonL.target.position.set(0, 0, 2);
  scene.add(moonL.target);
  moonL.castShadow = !LOW;
  moonL.shadow.mapSize.set(2048, 2048);
  Object.assign(moonL.shadow.camera, { left: -32, right: 32, top: 24, bottom: -24, near: 1, far: 90 });
  moonL.shadow.bias = -0.0004; moonL.shadow.normalBias = 0.03;
  scene.add(moonL);

  /* ---------- 바닥 ---------- */
  const snowGround = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(320, 320), std(0xdfe8f8, { roughness: 1 })), false, true);
  snowGround.rotation.x = -Math.PI / 2; scene.add(snowGround);

  const cobbleTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#8f93a6'; g.fillRect(0, 0, w, h);
    const s = 32;
    for (let y = 0; y < h / s; y++) for (let x = 0; x < w / s; x++) {
      const ox = (y % 2) * (s / 2);
      const v = 125 + Math.floor(Math.random() * 50);
      g.fillStyle = `rgb(${v},${v + 2},${v + 18})`;
      g.beginPath(); g.roundRect(x * s + ox + 2, y * s + 2, s - 4, s - 4, 8); g.fill();
    }
  }, [1, 1]);
  const brickTex = canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#5b3a36'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const ox = (y % 2) * 32;
      const v = Math.floor(Math.random() * 30);
      g.fillStyle = `rgb(${150 + v},${88 + v / 2},${78 + v / 2})`;
      g.fillRect(x * 64 + ox + 2, y * 32 + 2, 60, 28);
    }
  }, [1, 1]);
  // 보도(돌/벽돌) 구역. 바닥 종류에 따라 발자국이 달라집니다 (눈 위 = 눈 발자국, 보도 = 검은 발자국)
  const PAVE = [
    { x0: -9.6, x1: 9.6, z0: -3.5, z1: 10.2, tex: cobbleTex, rep: 4 },
    { x0: -21, x1: 21, z0: -6.4, z1: -3.5, tex: brickTex, rep: 4 },
    { x0: 9.6, x1: 14.6, z0: -5, z1: 7, tex: cobbleTex, rep: 4 },
    { x0: -14.6, x1: -9.6, z0: -5, z1: 7, tex: cobbleTex, rep: 4 },
    { x0: -4.2, x1: 4.2, z0: 10.2, z1: 15, tex: brickTex, rep: 4 },
  ];
  PAVE.forEach((p) => {
    const w = p.x1 - p.x0, d = p.z1 - p.z0;
    const t = p.tex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / p.rep, d / p.rep);
    const m = shadowed(new THREE.Mesh(new RBox(w, 0.1, d), felt({ map: t, roughness: 0.85 })), false, true);
    m.position.set((p.x0 + p.x1) / 2, 0.05, (p.z0 + p.z1) / 2); scene.add(m);
  });
  // 눈이 덮인 자리 (트리 화단 + 군데군데)
  const PATCH = [
    { x: 0, z: 0, r: 5.4 }, { x: -7.2, z: 8.6, r: 1.9 }, { x: 7.4, z: 9, r: 1.6 }, { x: -6.5, z: 2.5, r: 1.3 },
    { x: 8.6, z: -0.4, r: 1.2 }, { x: -3.6, z: 6.4, r: 1.0 }, { x: 15, z: 3, r: 1.0 }, { x: -15, z: -1, r: 1.0 },
  ];
  const patchMat = std(0xf3f7ff, { roughness: 1 });
  PATCH.forEach((p) => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + p.x;
      const m = shadowed(new THREE.Mesh(new THREE.CircleGeometry(p.r * (i ? 0.62 : 1), 40), patchMat), false, true);
      m.rotation.x = -Math.PI / 2;
      m.position.set(p.x + (i ? Math.cos(a) * p.r * 0.55 : 0), 0.115 + i * 0.002, p.z + (i ? Math.sin(a) * p.r * 0.55 : 0));
      m.scale.y = 0.95; scene.add(m);
    }
  });
  // 트리 화단 둘레 장식 돌 + 전구
  {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.16, 8, 72), std(0x8b6a4a, { roughness: 0.9 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.16; scene.add(ring);
  }
  const surfaceAt = (pxX, pxY) => {
    const x = px2x(pxX), z = py2z(pxY);
    for (const p of PATCH) if (Math.hypot(x - p.x, z - p.z) < p.r * 0.92) return 'snow';
    for (const p of PAVE) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return 'stone';
    return 'snow';
  };

  /* ---------- 전구 (한꺼번에 하나로 그려서 가볍게) ---------- */
  const bulbReq = [];
  const bulbPal = [0xff5a5a, 0xffe066, 0x66b8ff, 0x8dff8d, 0xffa24a].map((c) => new THREE.Color(c));
  let bulbInst = null;
  const bulbCols = [];
  const ctx = {
    scene,
    bulb(p, parent, i) { bulbReq.push({ p: p.clone(), parent, c: bulbPal[(i + bulbReq.length) % bulbPal.length] }); },
    miniFir(parent, x, z, s) {
      const gr = new THREE.Group();
      [[0.8, 1.1, 0.5], [0.62, 1.0, 1.25], [0.42, 0.9, 1.9]].forEach(([r, h, y]) => {
        const c = shadowed(new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), std(0x1a5a36, { flatShading: true })));
        c.position.y = y; gr.add(c);
      });
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 8), std(0xf4f8ff)); cap.position.y = 2.45; gr.add(cap);
      const st = glow(0xffe08a, 0.9, 0.9); st.position.y = 2.7; gr.add(st);
      [[0.35, 0.8, 0.3], [-0.3, 1.2, 0.3], [0.2, 1.7, 0.2], [-0.15, 0.6, 0.5]].forEach(([bx, by, bz], i) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), basic(bulbPal[i % 5])); b.position.set(bx, by, bz); gr.add(b);
      });
      gr.scale.setScalar(s); gr.position.set(x, 0, z); parent.add(gr);
    },
  };

  /* ---------- 충돌 영역 (px 기준 사각형 / 원) ---------- */
  const colliders = [];
  const addBox = (cxPx, cyPx, wPx, dPx) => colliders.push({ x0: cxPx - wPx / 2, x1: cxPx + wPx / 2, y0: cyPx - dPx / 2, y1: cyPx + dPx / 2 });
  const addCircle = (cxPx, cyPx, r) => colliders.push({ cx: cxPx, cy: cyPx, r });

  /* ---------- 건물 ---------- */
  const BI = {};
  world.buildings.forEach((b) => {
    chalet(ctx, b);
    const horiz = b.face === 'E' || b.face === 'W';
    addBox(b.x, b.y, horiz ? b.d : b.w, horiz ? b.w : b.d);
    BI[b.id] = b;
    // 문 위에 떠 있는 안내 글씨
    const lab = makeLabel(b.enterable ? '☕ 들어가기' : '🚧 곧 오픈', { font: 'bold 30px sans-serif', color: b.enterable ? '#fff0b8' : '#dfe6ff', stroke: 'rgba(30,10,10,.9)', pad: 6 });
    lab.position.set(px2x(b.door[0]), 0.4, py2z(b.door[1])); scene.add(lab);
    if (b.enterable) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 40), new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(px2x(b.door[0]), 0.14, py2z(b.door[1])); scene.add(ring);
      ctx.doorRing = ring;
      const pl = new THREE.PointLight(0xffc47a, 30, 14, 2);
      pl.position.set(px2x(b.door[0]) + (b.face === 'W' ? -1.2 : b.face === 'E' ? 1.2 : 0), 3, py2z(b.door[1]) + (b.face === 'S' ? 1.2 : 0));
      scene.add(pl);
    }
  });

  /* ---------- 배경 큰 건물들 (북쪽, 동쪽, 서쪽) ---------- */
  {
    const kinds = ['cream', 'ochre', 'salmon', 'cream', 'white', 'ochre'];
    for (let i = 0; i < 6; i++) grandSegment(ctx, -30 + i * 12, -15.5, 0, kinds[i], 8.4 + (i % 3) * 1.2);
    for (let i = 0; i < 3; i++) {
      grandSegment(ctx, 27, -9 + i * 12, -Math.PI / 2, kinds[(i + 2) % 6], 8.8);
      grandSegment(ctx, -27, -9 + i * 12, Math.PI / 2, kinds[(i + 4) % 6], 8.8);
    }
    clockTower(ctx, -12, -15);
    dome(ctx, 13, -17);
    // 조명 번짐 (건물 아래쪽)
    for (let i = 0; i < 7; i++) { const g = glow(0xffc870, 22, 0.16); g.position.set(-30 + i * 10, 3.5, -13.5); scene.add(g); }
  }

  /* ---------- 노점 ---------- */
  const stallSpots = [
    [10.9, 0.6, -Math.PI / 2], [10.9, 9.0, -Math.PI / 2], [-10.9, 0.6, Math.PI / 2], [-10.9, 9.0, Math.PI / 2],
    [-2.3, -7.8, 0], [2.3, -7.8, 0],
  ];
  const roofCols = [0xb11f2d, 0xc12a35, 0x2f6b43, 0xb11f2d, 0xd24b2a, 0xb11f2d];
  const goodsCols = [0xd9a05b, 0xc83b3b, 0xf2e4c8, 0x7aa9d8, 0xe6b33a, 0x9b5a3a];
  function stall(x, z, ry, i) {
    const g = new THREE.Group();
    const SW = 2.7, SD = 2.2, SH = 2.5;
    const wood = std(0x6a4026), dark = std(0x3a2416);
    box(g, SW, 0.1, SD, std(0x5a4a3a), 0, 0.05, 0, false, true);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => box(g, 0.14, SH, 0.14, wood, sx * (SW / 2 - 0.1), SH / 2, sz * (SD / 2 - 0.1)));
    box(g, SW - 0.2, 0.9, 0.1, wood, 0, 0.55, -SD / 2 + 0.1); // 뒤판
    box(g, SW - 0.2, 1.6, 0.08, dark, 0, 1.7, -SD / 2 + 0.09, false, false);
    box(g, SW, 0.9, 0.6, wood, 0, 0.5, SD / 2 - 0.35); // 판매대
    box(g, SW + 0.1, 0.1, 0.7, std(0xe9d6b0), 0, 1.0, SD / 2 - 0.35, true, true);
    // 물건들
    for (let k = 0; k < 7; k++) {
      const c = goodsCols[(i + k) % goodsCols.length];
      const m = shadowed(new THREE.Mesh(k % 2 ? new THREE.SphereGeometry(0.17, 8, 6) : new RBox(0.3, 0.3, 0.3), std(c)));
      m.position.set(-SW / 2 + 0.35 + k * 0.33, 1.2, SD / 2 - 0.35); g.add(m);
    }
    // 지붕 (붉은 기와) + 눈
    const rc = roofCols[i % roofCols.length];
    const slope = 0.42, sl = (SD / 2 + 0.5) / Math.cos(slope);
    [-1, 1].forEach((sd) => {
      const r = shadowed(new THREE.Mesh(new RBox(SW + 0.5, 0.1, sl), std(rc, { roughness: 0.7 })));
      r.position.set(0, SH + 0.35, sd * (SD / 4 + 0.15)); r.rotation.x = sd * slope; g.add(r);
      const sn = shadowed(new THREE.Mesh(new RBox(SW + 0.45, 0.14, sl * 0.96), std(0xf4f8ff, { roughness: 1 })));
      sn.position.set(0, SH + 0.46, sd * (SD / 4 + 0.15)); sn.rotation.x = sd * slope; g.add(sn);
    });
    // 지붕 앞 처마 전구줄
    for (let k = 0; k <= 8; k++) ctx.bulb(new THREE.Vector3((k / 8 - 0.5) * (SW + 0.3), SH - 0.05 - Math.sin(Math.PI * k / 8) * 0.18, SD / 2 + 0.28), g, k + i);
    const gl = glow(0xffc870, 5.5, 0.45); gl.position.set(0, 1.5, SD / 2 + 0.5); g.add(gl);
    const lp = pool(0xffc070, 2.8, 0.38); lp.position.set(0, 0.13, SD / 2 + 0.9); g.add(lp);
    // 작은 간판
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.45), new THREE.MeshBasicMaterial({ map: signTexture(['Cocoa', 'Candy', 'Gifts', 'Mulled', 'Cookies', 'Wreaths', 'Toys', 'Nuts'][i % 8], '', { h: 160, fs: 100, deco: false }), toneMapped: false }));
    sg.position.set(0, 2.15, SD / 2 + 0.15); g.add(sg);
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    const horiz = Math.abs(Math.sin(ry)) > 0.5;
    addBox(x2px(x), z2py(z), (horiz ? SD : SW) * S, (horiz ? SW : SD) * S);
  }
  stallSpots.forEach(([x, z, ry], i) => stall(x, z, ry, i));

  /* ---------- 크리스마스 피라미드(회전 탑)와 회전목마 ---------- */
  const spinners = [];
  {
    const g = new THREE.Group();
    const wood = std(0x8a5a2e), gold = std(0xe3b24a, { roughness: 0.4, metalness: 0.2 });
    const base = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 1.0, 8), wood)); base.position.y = 0.5; g.add(base);
    for (let t = 0; t < 3; t++) {
      const y0 = 1.0 + t * 2.0, rr = 1.35 - t * 0.2;
      const tier = new THREE.Group(); tier.position.y = y0;
      const floor = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.12, 8), wood)); tier.add(floor);
      const roof = shadowed(new THREE.Mesh(new THREE.ConeGeometry(rr + 0.15, 0.55, 8), std(0xb11f2d))); roof.position.y = 1.7; tier.add(roof);
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), gold); post.position.set(Math.cos(a) * rr * 0.92, 0.8, Math.sin(a) * rr * 0.92); tier.add(post);
      }
      const fig = new THREE.Group(); fig.userData.spin = (t % 2 ? -1 : 1) * 0.7;
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.28, 4, 8), std([0xd62839, 0xf2e4c8, 0x2f8a54, 0xe6b33a, 0x7aa9d8][k]));
        f.position.set(Math.cos(a) * rr * 0.6, 0.55, Math.sin(a) * rr * 0.6); fig.add(f);
      }
      tier.add(fig); spinners.push(fig);
      const tg = glow(0xffc060, 3.2, 0.7); tg.position.y = 0.8; tier.add(tg);
      g.add(tier);
    }
    const top = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 8), std(0x2f6b43))); top.position.y = 7.9; g.add(top);
    const st = glow(0xffe08a, 2.2, 1); st.position.y = 8.9; g.add(st);
    const pl = pool(0xffc070, 4.2, 0.45); pl.position.y = 0.12; g.add(pl);
    g.position.set(-14.5, 0, 11.4); scene.add(g); addCircle(x2px(-14.5), z2py(11.4), 80);
    // 회전목마
    const c = new THREE.Group();
    const plat = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.3, 24), std(0x6a4026))); plat.position.y = 0.15; c.add(plat);
    const spin = new THREE.Group(); spin.userData.spin = 0.55; c.add(spin);
    const pole0 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 8), gold); pole0.position.y = 1.9; spin.add(pole0);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 6), gold); pole.position.set(Math.cos(a) * 1.7, 1.8, Math.sin(a) * 1.7); spin.add(pole);
      const horse = new THREE.Group();
      const body = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 4, 8), std([0xf2e4c8, 0xd9a05b, 0xc83b3b][k % 3]))); body.rotation.z = Math.PI / 2; horse.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), std(0xf2e4c8)); head.position.set(0.4, 0.2, 0); horse.add(head);
      horse.position.set(Math.cos(a) * 1.7, 1.0 + (k % 2) * 0.25, Math.sin(a) * 1.7); horse.rotation.y = -a; spin.add(horse);
    }
    const canopy = shadowed(new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.6, 16), felt({ map: awnStripe(), roughness: 0.8 }))); canopy.position.y = 4.4; c.add(canopy);
    const cs = glow(0xffe08a, 1.6, 1); cs.position.y = 5.5; c.add(cs);
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; ctx.bulb(new THREE.Vector3(Math.cos(a) * 2.75, 3.65, Math.sin(a) * 2.75), c, k); }
    const gl2 = glow(0xffc060, 9, 0.35); gl2.position.y = 2.3; c.add(gl2);
    const pl2 = pool(0xffc070, 5, 0.4); pl2.position.y = 0.14; c.add(pl2);
    c.position.set(14.8, 0, 11.4); scene.add(c); spinners.push(spin); addCircle(x2px(14.8), z2py(11.4), 125);
  }
  function awnStripe() { return canvasTex(256, 64, (g, w, h) => { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#fff4ea' : '#c62432'; g.fillRect((i * w) / 12, 0, w / 12, h); } }); }

  /* ---------- 가로등 ---------- */
  [[-6, -4.4], [6, -4.4], [-8.7, 2.6], [8.7, 2.2], [-8.7, 9.4], [8.7, 9.4], [-3, 12.6], [3, 12.6]].forEach(([x, z]) => {
    const g = new THREE.Group();
    const p = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 3.4, 8), std(0x232842))); p.position.y = 1.7; g.add(p);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), basic(0xffe9a6)); head.position.y = 3.5; g.add(head);
    const gl = glow(0xffd98a, 4, 0.9); gl.position.y = 3.5; g.add(gl);
    const lp = pool(0xffd08a, 4, 0.45); lp.position.y = 0.14; g.add(lp);
    g.position.set(x, 0, z); scene.add(g);
  });

  /* ---------- 전나무 (가장자리) ---------- */
  {
    const spots = [];
    [[-22.5, 5], [-22.5, 11], [22.5, 5], [22.5, 11], [-22.5, -2], [22.5, -2], [-20.5, 13.5], [20.5, 13.5], [-17.5, 13], [17.5, 13],
     [-12.5, -6.8], [12.5, -6.8], [-17.8, -7.6], [17.8, -7.6], [-24.5, 14.5], [24.5, 14.5]].forEach((s) => spots.push(s));
    spots.forEach(([x, z], i) => {
      const gr = new THREE.Group();
      const s = 1.2 + (i % 4) * 0.25;
      [[1.7, 2.6, 1.3, 0x14402b], [1.3, 2.2, 3.0, 0x185033], [0.9, 1.8, 4.5, 0x1d5e3a]].forEach(([r, h, y, col]) => {
        const c = shadowed(new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), std(col, { flatShading: true }))); c.position.y = y; gr.add(c);
      });
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 8), std(0xf4f8ff)); cap.position.y = 5.7; gr.add(cap);
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4, h = 1.2 + (k / 9) * 3.4, r = 1.55 - (k / 9) * 1.1;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), basic(bulbPal[k % 5]));
        b.position.set(Math.cos(a) * r, h, Math.sin(a) * r); gr.add(b);
      }
      const gl = glow(0xffe08a, 2.2, 0.8); gl.position.y = 6.2; gr.add(gl);
      gr.scale.setScalar(s * 0.7); gr.position.set(x, 0, z); scene.add(gr);
    });
  }

  /* ---------- 눈사람 ---------- */
  function snowman(x, z, ry) {
    const g = new THREE.Group();
    const white = std(0xffffff, { roughness: 0.9 });
    [[0.62, 0.62], [0.46, 1.6], [0.33, 2.3]].forEach(([r, y]) => { const s = shadowed(new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), white)); s.position.y = y; g.add(s); });
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), std(0xff8a1f)); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.3, 0.4); g.add(nose);
    const coal = std(0x111111);
    [-0.12, 0.12].forEach((ex) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), coal); e.position.set(ex, 2.4, 0.3); g.add(e); });
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), std(0xd62839)); scarf.rotation.x = Math.PI / 2; scarf.position.y = 2.02; g.add(scarf);
    const hat = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.34, 14), std(0x222222))); hat.position.y = 2.72; g.add(hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 16), std(0x222222)); brim.position.y = 2.56; g.add(brim);
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
    addCircle(x2px(x), z2py(z), 28);
  }
  snowman(-12.2, 13, 0.4); snowman(12.4, 13.2, -0.4);

  /* ---------- 트리 (광장 한가운데) ---------- */
  const tree = buildTree(scene, manifest, 0, 0);
  addCircle(world.tree.x, world.tree.y, 42);

  /* ---------- 방명록 대 ---------- */
  const gbx = px2x(world.guestbook.x), gbz = py2z(world.guestbook.y);
  const gbGroup = new THREE.Group();
  {
    const wood = std(0x6a4026), dark = std(0x3a2416);
    [-1, 1].forEach((sx) => box(gbGroup, 0.16, 2.5, 0.16, wood, sx * 1.15, 1.25, 0));
    box(gbGroup, 2.7, 1.5, 0.14, std(0x8a5a30), 0, 1.55, 0);
    const tex = canvasTex(512, 300, (g, w, h) => {
      g.fillStyle = '#7a4a28'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e9d6a8'; g.fillRect(16, 16, w - 32, h - 32);
      // 붙은 메모들
      const cols = ['#fff59d', '#ffc1cc', '#b9e6ff', '#c9f2c7'];
      for (let i = 0; i < 9; i++) { g.save(); g.translate(60 + (i % 5) * 92, 150 + Math.floor(i / 5) * 62); g.rotate((Math.random() - 0.5) * 0.3); g.fillStyle = cols[i % 4]; g.fillRect(-32, -24, 64, 48); g.fillStyle = '#c0392b'; g.beginPath(); g.arc(0, -22, 5, 0, 7); g.fill(); g.restore(); }
      g.font = '84px ' + SCRIPT; g.textAlign = 'center'; g.fillStyle = '#6e0f1a'; g.fillText('Guest Book', w / 2, 100);
    });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.35), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    face.position.set(0, 1.55, 0.09); gbGroup.add(face);
    const face2 = face.clone(); face2.rotation.y = Math.PI; face2.position.z = -0.09; gbGroup.add(face2);
    // 작은 지붕 + 눈 + 등불
    const rf = shadowed(new THREE.Mesh(new RBox(3.1, 0.14, 0.9), std(0xb11f2d))); rf.position.set(0, 2.5, 0); gbGroup.add(rf);
    box(gbGroup, 3.1, 0.14, 0.9, std(0xf4f8ff), 0, 2.64, 0, false, false);
    const lp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), basic(0xffe3a0)); lp.position.set(0, 2.2, 0.5); gbGroup.add(lp);
    const lg = glow(0xffd08a, 3, 0.9); lg.position.copy(lp.position); gbGroup.add(lg);
    const pl = pool(0xffc878, 3.2, 0.4); pl.position.y = 0.14; gbGroup.add(pl);
    const lab = makeLabel('📖 방명록', { font: 'bold 32px sans-serif', color: '#fff0b8', stroke: 'rgba(40,10,10,.9)', pad: 6 });
    lab.position.set(0, 3.0, 0); gbGroup.add(lab);
    gbGroup.position.set(gbx, 0, gbz);
    gbGroup.rotation.y = Math.atan2(-gbx, -gbz) * 0.35; // 대략 트리 쪽을 바라보게
    scene.add(gbGroup);
    addBox(world.guestbook.x, world.guestbook.y, 150, 50);
  }
  // 클릭 판정용 눈에 안 보이는 상자
  const gbPick = new THREE.Mesh(new RBox(3.4, 3.2, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
  gbPick.position.set(gbx, 1.6, gbz); scene.add(gbPick);

  /* ---------- 전구 모으기 ---------- */
  function finishBulbs() {
    scene.updateMatrixWorld(true);
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbReq.length);
    inst.frustumCulled = false;
    const d = new THREE.Object3D();
    bulbReq.forEach((r, i) => {
      const w = r.p.clone(); r.parent.localToWorld(w);
      d.position.copy(w); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); inst.setColorAt(i, r.c); bulbCols.push(r.c);
    });
    scene.add(inst); bulbInst = inst;
  }
  finishBulbs();

  /* ---------- 내리는 눈 ---------- */
  const SN = LOW ? 900 : 2200;
  const snowPos = new Float32Array(SN * 3), snowSpd = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { snowPos[i * 3] = -30 + Math.random() * 60; snowPos[i * 3 + 1] = Math.random() * 18; snowPos[i * 3 + 2] = -14 + Math.random() * 34; snowSpd[i] = 0.8 + Math.random() * 1.4; }
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ size: 0.17, map: glowTex, transparent: true, depthWrite: false, color: 0xffffff, opacity: 0.95, fog: false }));
  snowPts.frustumCulled = false; scene.add(snowPts);

  const tmp = new THREE.Color();
  let lastT = 0;
  function update(now, camera) {
    const t = now / 1000, dt = Math.min(0.05, t - lastT || 0.016); lastT = t;
    tree.update(now, camera);
    for (const s of spinners) s.rotation.y += (s.userData.spin || 0) * dt;
    if (bulbInst) {
      for (let i = 0; i < bulbCols.length; i++) { const b = 0.5 + 0.5 * Math.sin(t * 2 + i * 0.9); bulbInst.setColorAt(i, tmp.copy(bulbCols[i]).multiplyScalar(0.6 + 0.6 * b)); }
      bulbInst.instanceColor.needsUpdate = true;
    }
    if (ctx.doorRing) { ctx.doorRing.material.opacity = 0.45 + 0.4 * Math.sin(t * 3); ctx.doorRing.scale.setScalar(1 + 0.05 * Math.sin(t * 3)); }
    for (let i = 0; i < SN; i++) {
      snowPos[i * 3 + 1] -= snowSpd[i] * dt; snowPos[i * 3] += Math.sin(t * 0.8 + i) * 0.25 * dt;
      if (snowPos[i * 3 + 1] < 0) { snowPos[i * 3 + 1] = 18; snowPos[i * 3] = -30 + Math.random() * 60; snowPos[i * 3 + 2] = -14 + Math.random() * 34; }
    }
    snowGeo.attributes.position.needsUpdate = true;
  }
  return { scene, tree, colliders, surfaceAt, update, gbPick, gbGroup, buildings: BI, walkY: () => 0 };
}
