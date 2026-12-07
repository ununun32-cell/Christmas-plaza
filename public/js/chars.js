// 캐릭터(3D 펠트 인형 8종) + 걸을 때 남는 발자국
// - 캐릭터는 char3d.js 에서 만든 입체 모델입니다. 걷는 방향을 바라보고, 걸을 때 팔다리가 움직입니다.
import { THREE, makeLabel, canvasTex, clamp, LOW } from './util.js';
import { buildCharacter } from './char3d.js';

const geoBlob = new THREE.CircleGeometry(0.5, 20);
const matBlob = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false });
const geoRing = new THREE.RingGeometry(0.66, 0.82, 32);
const matMeRing = new THREE.MeshBasicMaterial({ color: 0xffd84d, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false });
const SCALE = 0.92;

export function createChars(manifest) {
  const info = manifest.chars;
  function make(name, look, isMe) {
    const L = clamp(look | 0, 0, info.length - 1);
    const root = new THREE.Group();
    const inner = new THREE.Group();
    inner.scale.setScalar(SCALE);
    const ch = buildCharacter(L, !LOW);
    inner.add(ch.g);
    root.add(inner);
    const blob = new THREE.Mesh(geoBlob, matBlob);
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.04; blob.scale.set(1.5, 1.2, 1); root.add(blob);
    if (isMe) { const ring = new THREE.Mesh(geoRing, matMeRing); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.scale.set(1.15, 1, 1); root.add(ring); }
    const label = makeLabel(name, { font: 'bold 32px sans-serif', color: isMe ? '#ffe28a' : '#ffffff', stroke: 'rgba(40,10,10,.92)', pad: 6 });
    label.position.y = ch.labelY * SCALE + 0.1;
    root.add(label);
    return { root, inner, ch, label, blob, look: L, name, x: 0, y: 0, tx: 0, ty: 0, walk: 0, heading: 0, bubble: null, t: 0, px: null, pz: null, stepAcc: 0, foot: 1, speed: 0, labelY: ch.labelY * SCALE };
  }
  function dispose(p) {
    if (p.root.parent) p.root.parent.remove(p.root);
    p.label.userData.dispose();
    if (p.bubble) p.bubble.sprite.userData.dispose();
  }
  function setBubble(p, text) {
    if (p.bubble) { p.root.remove(p.bubble.sprite); p.bubble.sprite.userData.dispose(); }
    const sp = makeLabel(text, { font: '30px sans-serif', color: '#222', bg: 'rgba(255,255,255,.96)', pad: 14, maxW: 380, k: 1 / 120 });
    sp.position.y = p.labelY + 0.75;
    p.root.add(sp);
    p.bubble = { sprite: sp, until: performance.now() + 5500 };
  }
  // 3D 위치로 옮기고 걷는 모습 갱신. 움직이는 속도(칸/초)를 돌려줍니다.
  function visual(p, nx, nz, dt, camera, wantY = 0) {
    if (p.px == null) { p.px = nx; p.pz = nz; }
    const dx = nx - p.px, dz = nz - p.pz;
    const sp = Math.hypot(dx, dz) / Math.max(dt, 0.001);
    p.px = nx; p.pz = nz; p.speed = sp;
    p.root.position.x = nx; p.root.position.z = nz;
    p.root.position.y += (wantY - p.root.position.y) * Math.min(1, dt * 10);
    const moving = sp > 0.5;
    const c = p.ch;
    if (moving) {
      const target = Math.atan2(dx, dz);
      let d = target - p.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
      p.heading += d * Math.min(1, dt * 12);
      p.walk += dt * Math.min(sp, 6) * 1.9;
    }
    p.inner.rotation.y = p.heading;
    const k = Math.min(1, dt * 14);
    const sw = Math.sin(p.walk * 2);
    const amp = moving ? 1 : 0;
    c.legL.rotation.x += (sw * 0.75 * amp - c.legL.rotation.x) * k;
    c.legR.rotation.x += (-sw * 0.75 * amp - c.legR.rotation.x) * k;
    c.armL.rotation.x += (-sw * 0.65 * amp - c.armL.rotation.x) * k;
    c.armR.rotation.x += (sw * 0.65 * amp - c.armR.rotation.x) * k;
    const t = performance.now() / 1000;
    c.g.position.y = moving ? Math.abs(sw) * 0.09 : 0;
    c.g.rotation.z = moving ? sw * 0.05 : 0;
    c.g.scale.y = 1 + (moving ? 0 : Math.sin(t * 2 + p.look) * 0.012);
    p.blob.scale.x = 1.5 - (moving ? Math.abs(sw) * 0.1 : 0);
    if (p.bubble && p.bubble.until < performance.now()) { p.root.remove(p.bubble.sprite); p.bubble.sprite.userData.dispose(); p.bubble = null; }
    return moving ? sp : 0;
  }
  return { make, dispose, setBubble, visual, info };
}

/* =====================================================================
   발자국
   - 눈 위: 눈이 눌린 푸른 회색 발자국 (오래 남음)
   - 보도블록 위: 검은 발자국 (금방 사라짐)
   ===================================================================== */
const footTex = canvasTex(64, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#fff';
  g.beginPath(); g.ellipse(w / 2, h * 0.68, w * 0.27, h * 0.2, 0, 0, Math.PI * 2); g.fill(); // 발바닥
  g.beginPath(); g.ellipse(w / 2, h * 0.36, w * 0.24, h * 0.16, 0, 0, Math.PI * 2); g.fill(); // 앞꿈치
  [[-0.2, 0.17], [-0.07, 0.12], [0.07, 0.12], [0.2, 0.17]].forEach(([ox, oy], i) => {
    g.beginPath(); g.ellipse(w / 2 + ox * w, h * oy + h * 0.06, w * (0.07 - i % 3 * 0.004), h * 0.05, 0, 0, Math.PI * 2); g.fill();
  });
});

export function createFootprints(scene, max = 1000) {
  const geo = new THREE.PlaneGeometry(0.42, 0.76);
  geo.rotateX(-Math.PI / 2);
  const born = new Float32Array(max).fill(-1000);
  const life = new Float32Array(max).fill(1);
  const aCol = new Float32Array(max * 3);
  geo.setAttribute('aBorn', new THREE.InstancedBufferAttribute(born, 1));
  geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 1));
  geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 3));
  const uniforms = { uTime: { value: 0 }, uTex: { value: footTex } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `
      attribute float aBorn; attribute float aLife; attribute vec3 aCol;
      uniform float uTime; varying vec2 vUv; varying float vA; varying vec3 vC;
      void main(){
        vUv = uv; vC = aCol;
        float age = uTime - aBorn;
        float t = clamp(age / aLife, 0.0, 1.0);
        vA = (age < 0.0 || age > aLife) ? 0.0 : (1.0 - t * t) * smoothstep(0.0, 0.06, age);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D uTex; varying vec2 vUv; varying float vA; varying vec3 vC;
      void main(){
        float a = texture2D(uTex, vUv).a * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vC, a);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.count = max;
  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < max; i++) mesh.setMatrixAt(i, hide);
  scene.add(mesh);
  let idx = 0, dirty = false;
  const d = new THREE.Object3D();
  const colSnow = new THREE.Color(0x7d8fb8), colStone = new THREE.Color(0x05060a);
  return {
    mesh,
    // snow=true: 눈 위 발자국 / false: 보도블록 위 발자국
    add(x, z, heading, snow, now) {
      d.position.set(x, snow ? 0.135 : 0.13, z);
      d.rotation.set(0, heading, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      mesh.setMatrixAt(idx, d.matrix);
      born[idx] = now;
      life[idx] = snow ? 30 : 2.2;
      const c = snow ? colSnow : colStone;
      aCol[idx * 3] = c.r; aCol[idx * 3 + 1] = c.g; aCol[idx * 3 + 2] = c.b;
      idx = (idx + 1) % max;
      dirty = true;
    },
    update(now) {
      uniforms.uTime.value = now;
      if (dirty) {
        dirty = false;
        mesh.instanceMatrix.needsUpdate = true;
        geo.attributes.aBorn.needsUpdate = true;
        geo.attributes.aLife.needsUpdate = true;
        geo.attributes.aCol.needsUpdate = true;
      }
    },
    clear() { born.fill(-1000); geo.attributes.aBorn.needsUpdate = true; },
  };
}
