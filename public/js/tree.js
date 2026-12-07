// 크리스마스 트리 (디자인 시트의 그림 사용) + 사람들이 다는 장식
// - 트리 그림 한 장이 항상 카메라를 바라봅니다. 장식 위치는 "각도(a)"와 "높이(h)"로 저장합니다.
import { THREE, clamp, glow, pool, loadTex } from './util.js';

export function buildTree(scene, manifest, TX, TZ) {
  const ART = '/art/';
  const TREE_H = 11; // 트리 그림의 높이(칸)
  const TI = manifest.tree;
  const K = TREE_H / TI.h;
  const TREE_W = TI.w * K;
  const LEAF_Y0 = (TI.h - TI.foliageBottom) * K;
  const LEAF_H = (TI.foliageBottom - TI.foliageTop) * K;
  const prof = TI.profile.slice();
  for (let i = prof.length - 2; i >= 0; i--) prof[i] = Math.max(prof[i], prof[i + 1]);
  const treeRadius = (h) => {
    const f = clamp(h, 0, 1) * (prof.length - 1);
    const i = Math.floor(f), j = Math.min(prof.length - 1, i + 1);
    return (prof[i] + (prof[j] - prof[i]) * (f - i)) * K;
  };
  const surfacePoint = (a, h, k = 1) => {
    const r = treeRadius(h) * k;
    return new THREE.Vector3(TX + Math.cos(a) * r, LEAF_Y0 + h * LEAF_H, TZ + Math.sin(a) * r);
  };

  const tree = new THREE.Group();
  tree.position.set(TX, 0, TZ);
  scene.add(tree);

  const treeMat = new THREE.MeshBasicMaterial({ map: loadTex(ART + 'tree.png'), alphaTest: 0.5, toneMapped: false, fog: false });
  treeMat.alphaToCoverage = true;
  treeMat.color.setRGB(0.94, 0.97, 1);
  const treePlane = new THREE.Mesh(new THREE.PlaneGeometry(TREE_W, TREE_H), treeMat);
  treePlane.position.y = TREE_H / 2;
  tree.add(treePlane);

  // 그림자, 따뜻한 빛
  const sh = new THREE.Mesh(new THREE.CircleGeometry(3.6, 40), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.scale.set(1, 0.72, 1); sh.position.y = 0.16;
  tree.add(sh);
  const tl = new THREE.PointLight(0xffd9a0, 36, 20, 2); tl.position.set(0, 8, 2.6); tree.add(tl);
  const tl2 = new THREE.PointLight(0xff9a70, 14, 11, 2); tl2.position.set(0, 1.8, 1.2); tree.add(tl2);
  const tp = pool(0xffc878, 8, 0.3); tp.position.set(0, 0.17, 0); tree.add(tp);

  // 장식 그림 (spriteMaterial 하나를 여러 장식이 공유)
  const ornInfo = {};
  manifest.ornaments.forEach((o) => {
    const mat = new THREE.SpriteMaterial({ map: loadTex(ART + o.id + '.png'), transparent: true, depthWrite: false, toneMapped: false, fog: false });
    mat.color.setRGB(0.96, 0.98, 1);
    ornInfo[o.id] = Object.assign({ mat }, o);
  });
  const spriteOf = (id, h) => {
    const info = ornInfo[id];
    const sp = new THREE.Sprite(info.mat);
    sp.scale.set(h * info.aspect, h, 1);
    return sp;
  };

  const topper = spriteOf('star_gold', 1.5);
  topper.center.set(0.5, 0.2);
  topper.position.set(TX, TREE_H - 0.15, TZ);
  scene.add(topper);
  const g1 = glow(0xffe08a, 5, 0.8); g1.position.set(TX, TREE_H + 0.5, TZ); scene.add(g1);

  // 트리 아래 선물
  [[200, 5.0], [245, 5.2], [335, 5.0], [20, 5.3], [150, 5.4]].forEach(([deg, dist], i) => {
    const gb = spriteOf('gift', 1.1 - (i % 2) * 0.2);
    gb.center.set(0.5, 0.1);
    const a = (deg * Math.PI) / 180;
    gb.position.set(TX + Math.cos(a) * dist, 0.1, TZ + Math.sin(a) * dist);
    scene.add(gb);
  });

  // 눌러서 장식을 다는 자리를 찾기 위한 눈에 안 보이는 원뿔
  const pts = [];
  for (let i = 0; i <= 24; i++) { const h = i / 24; pts.push(new THREE.Vector2(treeRadius(h) * 0.96, LEAF_Y0 + h * LEAF_H)); }
  pts.push(new THREE.Vector2(0.02, LEAF_Y0 + LEAF_H));
  const collider = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  collider.position.set(TX, 0, TZ);
  collider.visible = false;
  scene.add(collider);

  let ornaments = [];
  const ornSprites = [];
  const ornGroup = new THREE.Group();
  scene.add(ornGroup);
  function rebuild() {
    ornGroup.clear();
    ornSprites.length = 0;
    ornaments.forEach((o) => {
      const info = ornInfo[o.type];
      if (!info) return;
      const sp = spriteOf(o.type, info.h * 1.2);
      sp.userData = { a: o.a, h: o.h, base: surfacePoint(o.a, o.h, 0.94), s: sp.scale.clone(), born: 0 };
      ornGroup.add(sp);
      ornSprites.push(sp);
    });
  }
  const _v = new THREE.Vector3();
  function update(now, camera) {
    const cx = camera.position.x - TX, cz = camera.position.z - TZ;
    const cl = Math.hypot(cx, cz) || 1;
    const ux = cx / cl, uz = cz / cl;
    treePlane.rotation.y = Math.atan2(cx, cz);
    for (const sp of ornSprites) {
      const u = sp.userData;
      if (Math.cos(u.a) * ux + Math.sin(u.a) * uz < 0.04) { sp.visible = false; continue; }
      sp.visible = true;
      _v.copy(u.base).sub(camera.position).normalize();
      sp.position.copy(u.base).addScaledVector(_v, -0.8);
      let k = 1;
      if (u.born) { const p = Math.min(1, (now - u.born) / 420); k = p < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - p, 3)) * (1 + 0.25 * Math.sin(p * 3.14)) : 1; if (p >= 1) u.born = 0; }
      sp.scale.set(u.s.x * k, u.s.y * k, 1);
    }
    const pulse = 1 + 0.04 * Math.sin(now / 420);
    topper.scale.set(ornInfo.star_gold.aspect * 1.5 * pulse, 1.5 * pulse, 1);
  }
  return {
    TREE_H, LEAF_Y0, LEAF_H, collider, ornInfo, surfacePoint, update,
    set(list) { ornaments = list.slice(); rebuild(); },
    add(o, max) {
      ornaments.push(o);
      if (ornaments.length > max) ornaments.shift();
      rebuild();
      const last = ornSprites[ornSprites.length - 1];
      if (last) last.userData.born = performance.now();
    },
    count: () => ornaments.length,
    hitToOrn(point) {
      return { a: Math.atan2(point.z - TZ, point.x - TX), h: clamp((point.y - LEAF_Y0) / LEAF_H, 0.06, 0.94) };
    },
  };
}
