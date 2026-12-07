// 산타 카페 실내 (벽 한쪽을 뜯어낸 인형집 같은 모양: 남쪽이 열려 있어 위에서 들여다봅니다)
// 장면 좌표(칸) = (서버 px - 카페 중심(600,450)) / 50
import { THREE, RBox, felt, feltify, S, LOW, clamp, glow, pool, std, basic, shadowed, box, canvasTex, glowTex, makeLabel, signTexture, SCRIPT, loadTex } from './util.js';

export const CCX = 600, CCY = 450;
export const cx2x = (px) => (px - CCX) / S, cy2z = (py) => (py - CCY) / S;

export function buildCafe(world, manifest) {
  const C = world.cafe;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120a0c);
  scene.fog = new THREE.Fog(0x120a0c, 40, 90);

  scene.add(new THREE.HemisphereLight(0xffe2c0, 0x5a3a2c, 1.05));
  const key = new THREE.DirectionalLight(0xffe0b8, 0.9);
  key.position.set(-6, 18, 14); scene.add(key);
  [[-5.5, 5.8, 0], [5.5, 5.8, 0], [0, 5.8, 6], [-5.5, 5.8, 6], [5.5, 5.8, 6]].forEach(([x, y, z], i) => {
    if (LOW && i > 2) return;
    const l = new THREE.PointLight(0xffc88a, i < 2 ? 38 : 26, 20, 2); l.position.set(x, y, z); scene.add(l);
  });
  const fireL = new THREE.PointLight(0xff7a30, 40, 14, 2); fireL.position.set(-9.8, 1.6, -0.8); scene.add(fireL);

  const RW = 12, RZ0 = -9, RZ1 = 9, WH = 7.4; // 방 반폭, 북쪽 벽 z, 남쪽 끝 z, 벽 높이

  /* ---------- 바닥, 러그 ---------- */
  const woodTex = canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 10; i++) {
      const shade = 100 + ((i * 37) % 26);
      g.fillStyle = `rgb(${shade + 38},${shade - 6},${shade - 44})`; g.fillRect(0, (i * h) / 10, w, h / 10);
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, (i * h) / 10, w, 3);
      for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(Math.random() * w, (i * h) / 10 + 4 + Math.random() * 30, 60 + Math.random() * 120, 2); }
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(((i * 211) % 512), (i * h) / 10, 3, h / 10);
    }
  }, [6, 5]);
  const floor = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(RW * 2, RZ1 - RZ0), felt({ map: woodTex, roughness: 0.75 })), false, true);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, (RZ0 + RZ1) / 2); scene.add(floor);
  // 아래쪽 단면(마루 두께)
  box(scene, RW * 2, 0.5, 0.3, std(0x3a2214), 0, -0.25, RZ1 + 0.15, false, false);
  // 러그 (체크 무늬 빨강)
  const rugTex = canvasTex(512, 320, (g, w, h) => {
    g.fillStyle = '#9b1c2c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2e4c8'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
    g.strokeStyle = 'rgba(255,230,190,.35)'; g.lineWidth = 3;
    for (let x = 40; x < w - 30; x += 32) { g.beginPath(); g.moveTo(x, 26); g.lineTo(x, h - 26); g.stroke(); }
    for (let y = 40; y < h - 30; y += 32) { g.beginPath(); g.moveTo(26, y); g.lineTo(w - 26, y); g.stroke(); }
    g.fillStyle = 'rgba(40,110,60,.55)'; for (let x = 70; x < w - 60; x += 64) for (let y = 70; y < h - 50; y += 64) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
  });
  const rug = shadowed(new THREE.Mesh(new THREE.PlaneGeometry(19, 11.5), felt({ map: rugTex, roughness: 1 })), false, true);
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.02, 2.4); scene.add(rug);

  /* ---------- 벽 ---------- */
  const paper = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#7d1f2c'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(255,230,190,.10)'; g.fillRect(x, 0, 16, h); }
    g.fillStyle = 'rgba(255,230,190,.22)';
    for (let x = 16; x < w; x += 64) for (let y = 16; y < h; y += 64) { g.beginPath(); g.arc(x + 16, y + 16, 3, 0, 7); g.fill(); }
  }, [8, 2]);
  const wallMat = felt({ map: paper, roughness: 0.95 });
  const wainMat = std(0x4a2a18, { roughness: 0.8 });
  // 북쪽 벽
  box(scene, RW * 2 + 0.6, WH, 0.4, wallMat, 0, WH / 2, RZ0 - 0.2, false, true);
  box(scene, RW * 2 + 0.6, 2.2, 0.5, wainMat, 0, 1.1, RZ0 - 0.15, false, true);
  box(scene, RW * 2 + 0.6, 0.18, 0.6, std(0xd9b46a), 0, 2.25, RZ0 - 0.1, false, false);
  // 서쪽, 동쪽 벽
  [-1, 1].forEach((sx) => {
    const m = feltify(wallMat.clone()); m.map = paper.clone(); m.map.needsUpdate = true; m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.set(6, 2);
    box(scene, 0.4, WH, RZ1 - RZ0, m, sx * (RW + 0.2), WH / 2, (RZ0 + RZ1) / 2, false, true);
    box(scene, 0.5, 2.2, RZ1 - RZ0, wainMat, sx * (RW + 0.15), 1.1, (RZ0 + RZ1) / 2, false, true);
    box(scene, 0.6, 0.18, RZ1 - RZ0, std(0xd9b46a), sx * (RW + 0.1), 2.25, (RZ0 + RZ1) / 2, false, false);
  });

  // 창문: 바깥 야시장 풍경 그림
  const nightTex = canvasTex(256, 320, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a1234'); gr.addColorStop(1, '#2a3566');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(Math.random() * w, Math.random() * h * 0.5, 2, 2); }
    g.fillStyle = '#1b2448'; g.fillRect(0, h * 0.62, w, h * 0.4);
    for (let i = 0; i < 6; i++) { const x = 20 + i * 42, y = h * 0.55; g.fillStyle = '#26305c'; g.fillRect(x, y, 34, h * 0.45); g.fillStyle = '#b11f2d'; g.fillRect(x - 3, y - 6, 40, 10); g.fillStyle = '#ffd36a'; g.fillRect(x + 6, y + 14, 22, 14); }
    for (let i = 0; i < 28; i++) { g.fillStyle = ['#ff5a5a', '#ffe066', '#66b8ff', '#8dff8d'][i % 4]; g.beginPath(); g.arc(8 + i * 9, h * 0.52 + Math.sin(i) * 4, 2.4, 0, 7); g.fill(); }
    for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1.6, 0, 7); g.fill(); }
  });
  function windowAt(x, z, ry, w = 2.6, h = 3.4) {
    const g = new THREE.Group();
    const fr = std(0xe9d6b0);
    box(g, w + 0.5, h + 0.5, 0.2, fr, 0, 0, 0, false, false);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: nightTex, toneMapped: false })); p.position.z = 0.11; g.add(p);
    box(g, 0.1, h, 0.08, fr, 0, 0, 0.14, false, false); box(g, w, 0.1, 0.08, fr, 0, 0.3, 0.14, false, false);
    box(g, w + 0.8, 0.14, 0.5, std(0xf4f8ff), 0, -h / 2 - 0.25, 0.25, false, false);
    [-1, 1].forEach((sx) => { const cu = shadowed(new THREE.Mesh(new RBox(0.7, h + 0.4, 0.2), std(0xb11f2d, { roughness: 1 }))); cu.position.set(sx * (w / 2 + 0.05), 0.1, 0.2); g.add(cu); });
    const wg = glow(0x9bb3ff, 6, 0.18); wg.position.z = 0.8; g.add(wg);
    g.position.set(x, 4.2, z); g.rotation.y = ry; scene.add(g);
  }
  windowAt(-7.8, RZ0 + 0.05, 0); windowAt(7.8, RZ0 + 0.05, 0);
  windowAt(RW - 0.05, -2.5, -Math.PI / 2); windowAt(RW - 0.05, 3.5, -Math.PI / 2);

  /* ---------- 간판 (Santa Cafe) + 메뉴 ---------- */
  {
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.9), new THREE.MeshBasicMaterial({ map: signTexture('Santa Cafe', '', { h: 300, fs: 190, base: '#3a1710', base2: '#6a2a1c' }), toneMapped: false }));
    sg.position.set(0, 5.5, RZ0 + 0.08); scene.add(sg);
    const gl = glow(0xffe0a0, 9, 0.25); gl.position.set(0, 5.5, RZ0 + 1); scene.add(gl);
    const menu = canvasTex(512, 384, (g, w, h) => {
      g.fillStyle = '#26332c'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#a9754a'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
      g.fillStyle = '#fff3d0'; g.font = '84px ' + SCRIPT; g.textAlign = 'center'; g.fillText('Menu', w / 2, 100);
      g.font = '34px sans-serif'; g.textAlign = 'left';
      ['Hot Cocoa', 'Peppermint Latte', 'Gingerbread', 'Yule Log Cake', 'Mulled Cider'].forEach((t, i) => { g.fillText(t, 70, 170 + i * 44); g.textAlign = 'right'; g.fillText('✦', w - 70, 170 + i * 44); g.textAlign = 'left'; });
    });
    const mb = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.55), new THREE.MeshBasicMaterial({ map: menu, toneMapped: false }));
    mb.position.set(-4.0, 3.9, RZ0 + 0.08); mb.scale.setScalar(0.95); scene.add(mb);
    const mb2 = mb.clone(); mb2.position.x = 4.0; scene.add(mb2);
    // 리스(화환)
    [[-9.6, 4.4], [9.6, 4.4]].forEach(([x, y]) => {
      const w = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.2, 10, 24), std(0x1f6b3a)); w.position.set(x, y, RZ0 + 0.3); scene.add(w);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), std(0xd62839)); b.position.set(x, y - 0.62, RZ0 + 0.45); scene.add(b);
    });
  }

  /* ---------- 카운터 ---------- */
  {
    const g = new THREE.Group();
    box(g, 11, 1.1, 1.7, std(0x5a3220), 0, 0.55, 0);
    box(g, 11.3, 0.16, 2.0, std(0xf2eadc, { roughness: 0.35 }), 0, 1.18, 0.05);
    // 앞면 판자 장식
    for (let i = 0; i < 7; i++) box(g, 1.3, 0.8, 0.06, std(0x6c3d27), -4.8 + i * 1.6, 0.55, 0.88, false, false);
    // 쇼케이스 (케이크)
    box(g, 2.6, 0.9, 1.1, std(0xcfe6ee, { transparent: true, opacity: 0.35, roughness: 0.1 }), -3.6, 1.7, 0.0, false, false);
    [[-4.3, 0xf2e4c8], [-3.6, 0x8a4a2a], [-2.9, 0xd62839]].forEach(([x, c]) => { const cake = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 14), std(c))); cake.position.set(x, 1.5, 0); g.add(cake); const cc = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), std(0xb11f2d)); cc.position.set(x, 1.72, 0); g.add(cc); });
    // 커피 머신
    box(g, 1.6, 0.9, 0.8, std(0xbfc6cf, { metalness: 0.6, roughness: 0.3 }), 2.6, 1.7, -0.1);
    box(g, 1.7, 0.18, 0.9, std(0x8a1f2c), 2.6, 2.2, -0.1);
    // 컵 탑, 계산기, 작은 트리
    for (let i = 0; i < 4; i++) { const c = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.12, 0.26, 10), std(i % 2 ? 0xffffff : 0xd62839))); c.position.set(0.3, 1.38 + i * 0.26, 0.1); g.add(c); }
    box(g, 0.7, 0.4, 0.5, std(0x3a3f4a), -0.6, 1.45, 0.1);
    ctxMiniTree(g, 4.6, 1.26, 0.2, 0.6);
    // 산타 모자 쓴 쿠키 접시
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.05, 16), std(0xffffff)); plate.position.set(1.3, 1.3, 0.3); g.add(plate);
    for (let i = 0; i < 4; i++) { const ck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 10), std(0xc88a4a)); ck.position.set(1.15 + i * 0.1, 1.36 + (i % 2) * 0.04, 0.3); g.add(ck); }
    g.position.set(0, 0, -6.9); scene.add(g);
    // 뒤쪽 선반 (머그, 병)
    box(scene, 9.5, 0.14, 0.7, std(0x6a4026), 0, 2.9, RZ0 + 0.4, true, false);
    for (let i = 0; i < 12; i++) { const m = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.22, 10), std([0xffffff, 0xd62839, 0x2f8a54][i % 3]))); m.position.set(-4.4 + i * 0.8, 3.1, RZ0 + 0.4); scene.add(m); }
  }
  function ctxMiniTree(parent, x, y, z, s) {
    const gr = new THREE.Group();
    [[0.8, 1.1, 0.5], [0.62, 1.0, 1.25], [0.42, 0.9, 1.9]].forEach(([r, h, yy]) => { const c = shadowed(new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), std(0x1a5a36, { flatShading: true }))); c.position.y = yy; gr.add(c); });
    const st = glow(0xffe08a, 1.2, 0.9); st.position.y = 2.5; gr.add(st);
    gr.scale.setScalar(s); gr.position.set(x, y, z); parent.add(gr);
  }

  /* ---------- 벽난로 (서쪽 벽) ---------- */
  const flames = [];
  {
    const g = new THREE.Group();
    const stone = std(0x8d7f78, { roughness: 1 });
    box(g, 1.6, 4.2, 5.6, stone, 0, 2.1, 0);
    box(g, 1.2, 2.6, 3.2, std(0x120a08), 0.55, 1.5, 0, false, false);          // 아궁이 안쪽
    box(g, 1.9, 0.3, 6.4, std(0x6a4026), 0.2, 4.35, 0);                          // 벽난로 선반
    box(g, 1.9, 0.2, 6.2, std(0xf4f8ff), 0.2, 4.55, 0, false, false);
    // 장작 + 불꽃
    for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.0, 8), std(0x4a2a16)); l.rotation.x = Math.PI / 2; l.position.set(0.55, 0.3 + (i === 2 ? 0.28 : 0), -0.6 + i * 0.6); g.add(l); }
    for (let i = 0; i < 4; i++) { const f = glow(i % 2 ? 0xff8a2a : 0xffc04a, 1.9, 0.95); f.position.set(0.6, 0.9, -0.9 + i * 0.6); g.add(f); flames.push(f); }
    const fg = glow(0xff7a30, 7, 0.5); fg.position.set(1.0, 1.3, 0); g.add(fg);
    // 양말들
    [[-2.1, 0xd62839], [-0.7, 0x2f8a54], [0.7, 0xf2e4c8], [2.1, 0xd62839]].forEach(([z, c]) => {
      const st = new THREE.Group();
      const leg = shadowed(new THREE.Mesh(new RBox(0.34, 0.9, 0.34), std(c))); leg.position.y = -0.45; st.add(leg);
      const ft = shadowed(new THREE.Mesh(new RBox(0.34, 0.3, 0.66), std(c))); ft.position.set(0, -0.98, 0.16); st.add(ft);
      const cuf = new THREE.Mesh(new RBox(0.4, 0.22, 0.4), std(0xffffff)); st.add(cuf);
      st.position.set(1.0, 4.3, z); g.add(st);
    });
    // 가랜드
    const gar = new THREE.Mesh(new RBox(0.3, 0.32, 6.6), std(0x1f6b3a)); gar.position.set(0.3, 4.9, 0); g.add(gar);
    for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), basic([0xff5a5a, 0xffe066, 0x66b8ff][i % 3])); b.position.set(0.5, 4.95, -2.9 + i * 0.72); g.add(b); }
    // 위 액자
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshBasicMaterial({ map: canvasTex(256, 168, (c, w, h) => { c.fillStyle = '#16264f'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2e4c8'; for (let i = 0; i < 26; i++) c.fillRect(Math.random() * w, Math.random() * h, 3, 3); c.fillStyle = '#e9edf8'; c.fillRect(0, h * 0.75, w, h * 0.25); c.fillStyle = '#1d5e3a'; c.beginPath(); c.moveTo(w * 0.5, 22); c.lineTo(w * 0.7, h * 0.78); c.lineTo(w * 0.3, h * 0.78); c.fill(); c.strokeStyle = '#d9b46a'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); }), toneMapped: false }));
    frame.rotation.y = Math.PI / 2; frame.position.set(0.83, 6.0, 0); g.add(frame);
    g.position.set(-RW + 0.9, 0, -1.0); scene.add(g);
  }

  /* ---------- 트리 (북동쪽 구석, 그림) + 선물 ---------- */
  const art = manifest;
  {
    const TH = 6.2, K = TH / art.tree.h;
    const mat = new THREE.MeshBasicMaterial({ map: loadTex('/art/tree.png'), alphaTest: 0.5, toneMapped: false, fog: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(art.tree.w * K, TH), mat);
    plane.position.set(RW - 2.0, TH / 2, -5.4); scene.add(plane);
    scene.userData.treePlane = plane;
    const tg = glow(0xffd8a0, 7, 0.3); tg.position.set(RW - 2.0, 2.8, -4.6); scene.add(tg);
    [[RW - 3.6, -3.9, 0.9], [RW - 1.1, -3.7, 0.7], [RW - 2.5, -3.5, 0.55]].forEach(([x, z, s], i) => {
      const gm = new THREE.SpriteMaterial({ map: loadTex('/art/gift.png'), transparent: true, toneMapped: false, fog: false });
      const sp = new THREE.Sprite(gm); sp.center.set(0.5, 0.05); sp.scale.set(s * 1.0, s * 1.0, 1); sp.position.set(x, 0.04, z); scene.add(sp);
    });
  }

  /* ---------- 테이블 ---------- */
  const tableObjs = {};
  const colliders = [];
  C.tables.forEach((tb) => {
    const x = cx2x(tb.x), z = cy2z(tb.y);
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const ped = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.24, 0.8, 12), std(0x4a2f1c))); ped.position.y = 0.4; g.add(ped);
    const top = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.1, 28), std(0xd9a56a, { roughness: 0.5 }))); top.position.y = 0.85; g.add(top);
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.02, 24), std(0xb11f2d)); cloth.position.y = 0.915; g.add(cloth);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const ch = new THREE.Group();
      box(ch, 0.62, 0.09, 0.62, std(0x8a3b2a), 0, 0.48, 0);
      box(ch, 0.62, 0.62, 0.08, std(0x8a3b2a), 0, 0.84, -0.27);
      for (const [lx, lz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.46, 6), std(0x3b2415)); leg.position.set(lx, 0.23, lz); ch.add(leg); }
      ch.position.set(Math.cos(a) * 1.55, 0, Math.sin(a) * 1.55); ch.rotation.y = -a - Math.PI / 2; g.add(ch);
    }
    const mug = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.18, 12), std(0xffffff, { roughness: 0.4 }))); mug.position.set(0.36, 1.03, 0.12); g.add(mug);
    const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.02, 6, 10), std(0xffffff)); hdl.position.set(0.46, 1.03, 0.12); g.add(hdl);
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 8), std(0xfff3dd)); candle.position.set(-0.22, 1.05, -0.1); g.add(candle);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), basic(0xffd27a)); flame.position.set(-0.22, 1.2, -0.1); g.add(flame);
    const fg = glow(0xffc060, 1.0, 0.9); fg.position.copy(flame.position); g.add(fg);
    scene.add(g);
    const ring = new THREE.Mesh(new THREE.RingGeometry(C.seatR / S - 0.08, C.seatR / S, 56), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.06, z); scene.add(ring);
    tableObjs[tb.id] = { ring, label: null, text: '', x, z };
    colliders.push({ cx: tb.x, cy: tb.y, r: 52 });
  });
  function setTableLabel(id, count, max) {
    const o = tableObjs[id]; if (!o) return;
    const text = '테이블 ' + id + '  ' + count + '/' + max;
    if (o.text === text) return;
    o.text = text;
    if (o.label) { scene.remove(o.label); o.label.userData.dispose(); }
    o.label = makeLabel(text, { font: 'bold 30px sans-serif', stroke: 'rgba(40,20,5,.9)', pad: 6 });
    o.label.position.set(o.x, 1.6, o.z); scene.add(o.label);
  }
  C.tables.forEach((tb) => setTableLabel(tb.id, 0, C.tableMax));
  function setMyTable(id) {
    for (const k in tableObjs) {
      const r = tableObjs[k].ring.material, mine = Number(k) === id;
      r.color.set(mine ? 0xffd84d : 0xffffff); r.opacity = mine ? 0.95 : 0.26;
    }
  }

  /* ---------- 출구 매트 ---------- */
  const ex = cx2x(C.exit.x), ez = cy2z(C.exit.y);
  const matTex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#2f6b43'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#f2e4c8'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = '#fff0c8'; g.font = '54px ' + SCRIPT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Merry Xmas', w / 2, h / 2 + 4);
  });
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.1), felt({ map: matTex, roughness: 1 }));
  mat.rotation.x = -Math.PI / 2; mat.position.set(ex, 0.04, ez - 0.1); scene.add(mat);
  const exitRing = new THREE.Mesh(new THREE.RingGeometry(C.exit.r / S - 0.12, C.exit.r / S, 40), new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
  exitRing.rotation.x = -Math.PI / 2; exitRing.position.set(ex, 0.07, ez); scene.add(exitRing);
  const exitLab = makeLabel('🚪 나가기', { font: 'bold 30px sans-serif', color: '#fff0b8', stroke: 'rgba(30,10,10,.9)', pad: 6 });
  exitLab.position.set(ex, 0.5, ez - 0.2); scene.add(exitLab);

  /* ---------- 벽 전구줄 (반짝이는 점들) ---------- */
  const NB = 80, bp = new Float32Array(NB * 3), bc = new Float32Array(NB * 3);
  const pal = [0xff5a5a, 0xffe066, 0x66b8ff, 0x8dff8d].map((c) => new THREE.Color(c));
  for (let i = 0; i < NB; i++) {
    const t = i / (NB - 1);
    bp[i * 3] = -RW + 0.6 + t * (RW * 2 - 1.2); bp[i * 3 + 1] = 6.75 - Math.sin(Math.PI * ((i % 20) / 20)) * 0.4; bp[i * 3 + 2] = RZ0 + 0.35;
    const c = pal[i % 4]; bc[i * 3] = c.r; bc[i * 3 + 1] = c.g; bc[i * 3 + 2] = c.b;
  }
  const bgeo = new THREE.BufferGeometry(); bgeo.setAttribute('position', new THREE.BufferAttribute(bp, 3)); bgeo.setAttribute('color', new THREE.BufferAttribute(bc, 3));
  const bmat = new THREE.PointsMaterial({ size: 0.34, vertexColors: true, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  scene.add(new THREE.Points(bgeo, bmat));

  /* ---------- 눈 내리는 창밖 대신, 먼지 같은 따뜻한 반짝임 ---------- */
  const DN = LOW ? 40 : 90, dp = new Float32Array(DN * 3);
  for (let i = 0; i < DN; i++) { dp[i * 3] = -11 + Math.random() * 22; dp[i * 3 + 1] = Math.random() * 6; dp[i * 3 + 2] = -7 + Math.random() * 15; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ size: 0.12, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe2a8, opacity: 0.55, fog: false }));
  scene.add(dust);

  let last = 0;
  function update(now, camera) {
    const t = now / 1000, dt = Math.min(0.05, t - last || 0.016); last = t;
    flames.forEach((f, i) => { const k = 0.85 + 0.25 * Math.sin(t * 9 + i * 1.7) + 0.1 * Math.sin(t * 23 + i); f.scale.set(1.9 * k, 1.9 * k * (1 + 0.15 * Math.sin(t * 7 + i)), 1); });
    fireL.intensity = 38 + 8 * Math.sin(t * 11) + 4 * Math.sin(t * 27);
    bmat.opacity = 0.75 + 0.25 * Math.sin(t * 3);
    for (let i = 0; i < DN; i++) { dp[i * 3 + 1] += 0.12 * dt; if (dp[i * 3 + 1] > 6) dp[i * 3 + 1] = 0; }
    dgeo.attributes.position.needsUpdate = true;
    exitRing.material.opacity = 0.45 + 0.4 * Math.sin(t * 3);
    const tp = scene.userData.treePlane;
    if (tp) tp.rotation.y = Math.atan2(camera.position.x - tp.position.x, camera.position.z - tp.position.z);
  }
  return { scene, update, setTableLabel, setMyTable, tableObjs, colliders, bounds: C };
}
