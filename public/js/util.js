// 공용 도우미: 그림(캔버스) 텍스처, 빛 번짐, 글자 이름표 등
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { THREE };

export const S = 50; // 서버 좌표 50px = 3D 공간 1칸
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const params = new URLSearchParams(location.search);
export const coarse = window.matchMedia('(pointer: coarse)').matches;
export const LOW = params.get('lq') === '1' || (coarse && params.get('hq') !== '1'); // 휴대폰은 가벼운 화질

// 영어 필기체 글꼴 (내 서버에서 직접 제공) - 간판 그림을 그리기 전에 먼저 불러옵니다
export const SCRIPT = '"Great Vibes", "Brush Script MT", cursive';
export async function loadFonts() {
  try {
    const f = new FontFace('Great Vibes', 'url(/fonts/GreatVibes.woff2)');
    await f.load();
    document.fonts.add(f);
  } catch (e) {
    console.warn('필기체 글꼴을 불러오지 못했어요 (기본 글꼴로 대신 표시)', e);
  }
}

export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
export const glowTex = canvasTex(128, 128, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
export function glow(color, size, opacity = 1) {
  const m = new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity, fog: false });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  return s;
}
export function pool(color, radius, opacity = 0.5) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 32),
    new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}
/* =====================================================================
   펠트(양모 펠트) 재질
   - 모든 면에 섬유 같은 잔 요철(법선 흔들림)과 미세한 색 얼룩을 넣고,
   - 가장자리에 보송한 빛 테두리(보풀)를 더해서 포근한 천 느낌을 냅니다.
   - 멀리 있으면 요철이 자연스럽게 사라져서 깜빡임이 없습니다.
   ===================================================================== */
const FELT_HEAD = `
varying vec3 vFW;
`;
const FELT_FRAG_HEAD = `
varying vec3 vFW;
uniform float uFuzz;
vec3 fh33(vec3 p){
  p = vec3(dot(p,vec3(127.1,311.7,74.7)), dot(p,vec3(269.5,183.3,246.1)), dot(p,vec3(113.5,271.9,124.6)));
  return fract(sin(p)*43758.5453123);
}
`;
export function feltify(mat, fuzz = 0.55) {
  mat.userData.fuzz = fuzz;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFuzz = { value: mat.userData.fuzz };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + FELT_HEAD)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vFW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FELT_FRAG_HEAD)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float feltFade = 1.0 - smoothstep(16.0, 44.0, length(vViewPosition));
        diffuseColor.rgb *= 1.0 + (fh33(floor(vFW * 13.0)).x - 0.5) * 0.12 * feltFade + (fh33(floor(vFW * 3.0)).y - 0.5) * 0.05;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 fa = fh33(floor(vFW * 30.0)) - 0.5;
          vec3 fb = fh33(floor(vFW * 11.0)) - 0.5;
          normal = normalize(normal + feltFade * 0.34 * (mat3(viewMatrix) * (fa + fb * 0.7)));
        }`)
      .replace('#include <opaque_fragment>', `
        {
          float rimF = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.4);
          outgoingLight += diffuseColor.rgb * rimF * uFuzz * 0.6 + vec3(rimF) * uFuzz * 0.07;
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'felt1';
  return mat;
}
// 펠트 재질 만들기 (MeshStandardMaterial 대신 쓰는 이름)
export function felt(opts = {}) {
  const { fuzz, ...rest } = opts;
  return feltify(new THREE.MeshStandardMaterial(Object.assign({ roughness: 1, metalness: 0 }, rest)), fuzz == null ? 0.55 : fuzz);
}
export function std(color, opts = {}) {
  return felt(Object.assign({ color }, opts));
}
// 모서리가 둥근 상자 (펠트로 만든 쿠션처럼 포근한 모양)
const rbCache = {};
export function RBox(w, h, d) {
  const m = Math.min(w, h, d);
  const r = Math.min(0.11, m * 0.42);
  const seg = LOW || m < 0.3 ? 1 : 2;
  const key = [w, h, d].map((v) => v.toFixed(3)).join('_') + seg;
  if (!rbCache[key]) rbCache[key] = new RoundedBoxGeometry(w, h, d, seg, r);
  return rbCache[key];
}
export function basic(color, opts = {}) {
  return new THREE.MeshBasicMaterial(Object.assign({ color }, opts));
}
export function shadowed(mesh, cast = true, receive = true) {
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  return mesh;
}
// 상자 하나를 간단히 만들어 그룹에 넣기
export function box(parent, w, h, d, mat, x, y, z, cast = true, receive = true) {
  const m = shadowed(new THREE.Mesh(RBox(w, h, d), mat), cast, receive);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function makeStarGeo(outer, inner, depth) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.3, bevelSize: outer * 0.06, bevelSegments: 1 });
  g.center();
  return g;
}

/* 글자를 그림으로 만들어 3D 공간에 띄우는 도우미 (이름표, 말풍선, 테이블 번호) */
export function makeLabel(text, o = {}) {
  const font = o.font || 'bold 34px sans-serif';
  const size = parseInt(font.match(/(\d+)px/)[1], 10);
  const pad = o.pad == null ? 10 : o.pad;
  const m = document.createElement('canvas').getContext('2d');
  m.font = font;
  const maxW = o.maxW || 1000;
  const lines = [];
  let cur = '';
  for (const ch of text) {
    if (m.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch;
    if (lines.length >= 3) break;
  }
  if (cur && lines.length < 3) lines.push(cur);
  const lh = Math.round(size * 1.3);
  const tw = Math.max(...lines.map((l) => m.measureText(l).width));
  const cw = Math.ceil(tw + pad * 2 + 6), ch2 = lines.length * lh + pad * 2;
  const tex = canvasTex(cw, ch2, (g) => {
    if (o.bg) {
      g.fillStyle = o.bg;
      const r = 14;
      g.beginPath();
      g.moveTo(r, 0); g.arcTo(cw, 0, cw, ch2, r); g.arcTo(cw, ch2, 0, ch2, r); g.arcTo(0, ch2, 0, 0, r); g.arcTo(0, 0, cw, 0, r);
      g.closePath(); g.fill();
    }
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const y = pad + lh * i + lh / 2;
      if (o.stroke) { g.lineWidth = 6; g.strokeStyle = o.stroke; g.lineJoin = 'round'; g.strokeText(l, cw / 2, y); }
      g.fillStyle = o.color || '#fff';
      g.fillText(l, cw / 2, y);
    });
  });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false });
  const sp = new THREE.Sprite(mat);
  sp.center.set(0.5, 0);
  const k = o.k || 1 / 105;
  sp.scale.set(cw * k, ch2 * k, 1);
  sp.renderOrder = 20;
  sp.userData.dispose = () => { tex.dispose(); mat.dispose(); };
  return sp;
}

const texLoader = new THREE.TextureLoader();
export function loadTex(url) {
  const t = texLoader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 필기체 간판 그림 만들기 (영어 필기체 + 작은 한글 설명)
export function signTexture(title, sub, o = {}) {
  const w = 1024, h = o.h || 300;
  return canvasTex(w, h, (g) => {
    const base = o.base || '#3a1f12';
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, o.base2 || '#5a2f1c'); grd.addColorStop(1, base);
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    // 가운데 줄무늬 나뭇결
    g.globalAlpha = 0.07;
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(0, (i * h) / 26, w, h / 52); }
    g.globalAlpha = 1;
    g.strokeStyle = '#e8c26a'; g.lineWidth = 9; g.strokeRect(16, 16, w - 32, h - 32);
    g.strokeStyle = 'rgba(255,230,160,.5)'; g.lineWidth = 3; g.strokeRect(30, 30, w - 60, h - 60);
    // 영어 필기체: 금색 그라데이션 + 짙은 빨강 테두리
    const fs = o.fs || 150;
    g.font = fs + 'px ' + SCRIPT;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const ty = sub ? h * 0.46 : h * 0.52;
    g.lineJoin = 'round';
    g.lineWidth = 14; g.strokeStyle = '#6e0f1a'; g.strokeText(title, w / 2, ty);
    const gg = g.createLinearGradient(0, ty - fs / 2, 0, ty + fs / 2);
    gg.addColorStop(0, '#fff6c8'); gg.addColorStop(0.5, '#ffd86a'); gg.addColorStop(1, '#e0a030');
    g.fillStyle = gg; g.fillText(title, w / 2, ty);
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.55)'; g.strokeText(title, w / 2, ty - 1);
    if (sub) {
      g.font = 'bold 40px sans-serif'; g.fillStyle = '#ffe9c4';
      g.fillText(sub, w / 2, h * 0.86);
    }
    // 장식: 호랑가시 + 별
    if (o.deco !== false) {
      g.fillStyle = '#ffd86a'; g.font = '40px sans-serif';
      g.fillText('✦', 70, h * 0.5); g.fillText('✦', w - 70, h * 0.5);
    }
  });
}
