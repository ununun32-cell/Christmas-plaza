// 크리스마스 광장 - 메인
// 접속 화면, 방 전환(광장 ↔ 카페 실내), 걷기/충돌, 발자국, 방명록, 채팅, 장식 달기를 하나로 엮습니다.
import { THREE, S, LOW, params, clamp, loadFonts } from './util.js';
import { buildPlaza, px2x, py2z, x2px, z2py } from './plaza.js';
import { buildCafe, cx2x, cy2z } from './cafe.js';
import { createChars, createFootprints } from './chars.js';
import { initAdmin } from './admin.js';

const joinMsg = document.getElementById('joinMsg');
const $ = (id) => document.getElementById(id);

/* ===== 렌더러 ===== */
const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  joinMsg.textContent = '이 기기/브라우저에서는 3D 화면을 쓸 수 없어요. 최신 크롬이나 사파리로 열어주세요.';
  $('go').disabled = true;
  throw e;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, LOW ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = !LOW;
renderer.shadowMap.type = THREE.PCFShadowMap;

/* ===== 자료 불러오기 ===== */
let manifest, world;
try {
  await loadFonts();
  manifest = await (await fetch('/art/manifest.json')).json();
  world = await (await fetch('/world.json')).json();
} catch (e) {
  joinMsg.textContent = '파일을 불러오지 못했어요. 새로고침해 주세요.';
  throw e;
}
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
const plaza = buildPlaza(world, manifest);
const cafe = buildCafe(world, manifest);
const chars = createChars(manifest);
const prints = createFootprints(plaza.scene);
const ROOMS = {
  plaza: {
    scene: plaza.scene, update: plaza.update, colliders: plaza.colliders, b: world.plaza,
    tx: px2x, tz: py2z, fx: x2px, fz: z2py, off: [17, 13.4], look: 2.7, clampT: [-15, 15, -2, 10], ymax: 0,
  },
  cafe: {
    scene: cafe.scene, update: cafe.update, colliders: cafe.colliders, b: world.cafe,
    tx: cx2x, tz: cy2z, fx: (x) => x * S + 600, fz: (z) => z * S + 450, off: [12.5, 10.2], look: 1.6, clampT: [-4, 4, -1.5, 5.5],
  },
};

/* ===== 화면 크기, 카메라 ===== */
let aspectK = 1;
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  aspectK = clamp(1.25 / camera.aspect, 1, 2.2);
}
window.addEventListener('resize', resize);
resize();

let room = 'plaza', switching = false;
const camTarget = new THREE.Vector3(0, 0, 3);
let yaw = 0, yawT = 0, zoom = 1, zoomT = 1;
function updateCamera(dt, t) {
  const R = ROOMS[room];
  let tx, tz;
  if (me) { tx = R.tx(me.x); tz = R.tz(me.y); }
  else { tx = 0; tz = 3.5; yawT = Math.sin(t / 7000) * 0.5; zoomT = 1.1; }
  tx = clamp(tx, R.clampT[0], R.clampT[1]); tz = clamp(tz, R.clampT[2], R.clampT[3]);
  const k = Math.min(1, dt * 4);
  camTarget.x += (tx - camTarget.x) * k; camTarget.z += (tz - camTarget.z) * k;
  yaw += (yawT - yaw) * Math.min(1, dt * 6);
  zoom += (zoomT - zoom) * Math.min(1, dt * 6);
  const z = zoom * aspectK;
  camera.position.set(camTarget.x + Math.sin(yaw) * R.off[0] * z, R.off[1] * z, camTarget.z + Math.cos(yaw) * R.off[0] * z);
  camera.lookAt(camTarget.x, R.look, camTarget.z);
  camera.userData.yaw = yaw;
}
const rotate = (d) => { yawT = clamp(yawT + d, -1.0, 1.0); };
const dozoom = (f) => { zoomT = clamp(zoomT * f, 0.55, 1.6); };
$('rl').onclick = () => rotate(-0.3);
$('rr').onclick = () => rotate(0.3);
$('zin').onclick = () => dozoom(0.85);
$('zout').onclick = () => dozoom(1.18);
canvas.addEventListener('wheel', (e) => { dozoom(e.deltaY > 0 ? 1.08 : 0.92); }, { passive: true });

/* ===== 작은 도우미: 알림말, 화면 전환 ===== */
const toastEl = $('toast');
let toastTimer = 0;
function toast(msg, ms = 2400) {
  toastEl.textContent = msg; toastEl.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
}

/* ===== 서버 연결, 접속 화면 ===== */
const socket = io();
let cfg = null, myId = null, me = null;
const others = {};
let myTable = 0;
let sel = null, curType = null;
const admin = initAdmin(socket, { onAdmin() { if (gbOpen) gbLoad(); } });

let myLook = 0;
try { const v = Number(localStorage.getItem('look')); if (v >= 0 && v < 8) myLook = v; } catch (e) {}
const picker = $('picker');
manifest.chars.forEach((c, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'opt'; b.title = c.label;
  const im = new Image(); im.src = '/art/chars/' + c.id + '.png'; im.alt = c.label;
  const sp = document.createElement('span'); sp.textContent = c.label;
  b.append(im, sp);
  b.onclick = () => { myLook = i; try { localStorage.setItem('look', String(i)); } catch (e) {} mark(); };
  picker.appendChild(b);
});
function mark() { [...picker.children].forEach((el, i) => el.classList.toggle('on', i === myLook)); }
mark();

const nick = $('nick');
try { nick.value = localStorage.getItem('nick') || ''; } catch (e) {}
function doJoin() {
  const n = nick.value.trim();
  try { localStorage.setItem('nick', n); } catch (e) {}
  joinMsg.textContent = '입장 중...';
  socket.emit('join', { name: n, look: myLook });
}
$('go').onclick = doJoin;
nick.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });

/* ===== 사람 만들기/지우기 (지금 있는 방의 장면에 붙입니다) ===== */
function spawn(name, look, isMe, x, y) {
  const p = chars.make(name, look, isMe);
  p.x = p.tx = x; p.y = p.ty = y;
  const R = ROOMS[room];
  p.root.position.set(R.tx(x), 0, R.tz(y));
  R.scene.add(p.root);
  return p;
}
function removeOthers() { for (const k in others) { chars.dispose(others[k]); delete others[k]; } }

socket.on('full', () => { joinMsg.textContent = '지금 사람이 너무 많아요. 잠시 후 다시 시도해 주세요 🎅'; });
socket.on('welcome', (d) => {
  cfg = d; myId = d.id; room = d.room;
  me = spawn(d.name, d.look, true, d.x, d.y);
  plaza.tree.set(d.ornaments);
  admin.showNotice(d.notice);
  $('join').style.display = 'none';
  applyRoomUI();
});
socket.on('disconnect', () => {
  $('join').style.display = 'flex';
  joinMsg.textContent = '연결이 끊겼어요. 새로고침해 주세요.';
  $('go').style.display = 'none';
});
socket.on('online', (n) => { $('online').textContent = '접속 중 ' + n + '명'; });
socket.on('snap', (arr) => {
  if (switching) return;
  const seen = {};
  for (const a of arr) {
    const id = a[0];
    seen[id] = true;
    if (id === myId) continue;
    let o = others[id];
    if (!o) o = others[id] = spawn(a[1], a[2], false, a[3], a[4]);
    o.tx = a[3]; o.ty = a[4]; o.t = a[5];
  }
  for (const k in others) if (!seen[k]) { chars.dispose(others[k]); delete others[k]; }
  if (room === 'cafe') {
    const cnt = {};
    for (const a of arr) if (a[5]) cnt[a[5]] = (cnt[a[5]] || 0) + 1;
    for (const tb of world.cafe.tables) cafe.setTableLabel(tb.id, cnt[tb.id] || 0, world.cafe.tableMax);
  }
});
socket.on('orn', (o) => { plaza.tree.add(o, cfg ? cfg.maxOrnaments : 400); });

/* ===== 방 옮기기 (카페 문 ↔ 광장) ===== */
const fade = $('fade');
function applyRoomUI() {
  $('bar').style.display = room === 'plaza' ? 'flex' : 'none';
  $('hint').textContent = room === 'plaza'
    ? '화면을 눌러 걸어요 · 트리를 눌러 장식 달기 · 산타 카페 문 앞에 서면 들어가요'
    : '테이블 둘레의 원 안에 서면 같은 테이블 사람들과 채팅해요 · 아래쪽 매트에서 나가기';
  if (room !== 'plaza') chooseOrn(null);
  panel.style.display = 'none';
}
socket.on('room', (d) => {
  switching = true; fade.classList.add('on');
  setTimeout(() => {
    removeOthers();
    if (me.root.parent) me.root.parent.remove(me.root);
    room = d.room;
    ROOMS[room].scene.add(me.root);
    me.x = me.tx = d.x; me.y = me.ty = d.y;
    me.px = null; me.lx = null; me.stepAcc = 0; // 걸음 계산 초기화
    me.root.position.set(ROOMS[room].tx(d.x), 0, ROOMS[room].tz(d.y));
    camTarget.set(ROOMS[room].tx(d.x), 0, ROOMS[room].tz(d.y));
    yaw = yawT = 0; zoom = zoomT = 1;
    markerT = 0; marker.material.opacity = 0;
    applyRoomUI();
    fade.classList.remove('on');
    setTimeout(() => { switching = false; }, 250);
  }, 300);
});

/* ===== 채팅 (카페 테이블) ===== */
const chatBox = $('chat'), log = $('log'), chatIn = $('chatIn');
function addLog(msg, cls) {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  if (typeof msg === 'object') { const b = document.createElement('b'); b.textContent = msg.name; d.appendChild(b); d.appendChild(document.createTextNode(' ' + msg.text)); }
  else d.textContent = msg;
  log.appendChild(d);
  while (log.children.length > 60) log.removeChild(log.firstChild);
  log.scrollTop = log.scrollHeight;
}
socket.on('table', (id) => {
  myTable = id;
  cafe.setMyTable(id);
  if (id) {
    chatBox.style.display = 'block'; log.innerHTML = '';
    $('chatHead').textContent = '☕ 테이블 ' + id + ' 채팅';
    addLog('테이블 ' + id + '에 앉았어요. 여기서 쓴 말은 같은 테이블 사람에게만 보여요.', 'sys');
  } else chatBox.style.display = 'none';
});
socket.on('sys', (t) => addLog(t, 'sys'));
socket.on('chat', (m) => {
  addLog({ name: m.name, text: m.text });
  const p = m.id === myId ? me : others[m.id];
  if (p) chars.setBubble(p, m.text);
});
$('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const t = chatIn.value.trim();
  if (!t) return;
  socket.emit('chat', t); chatIn.value = '';
});

/* ===== 방명록 ===== */
const gbEl = $('gb'), gbList = $('gbList'), gbQ = $('gbQ'), gbIn = $('gbIn'), gbMsg = $('gbMsg');
let gbOpen = false, gbTimer = 0;
const timeStr = (ts) => new Date(ts).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
function gbRow(e) {
  const d = document.createElement('div');
  d.className = 'it' + (cfg && e.name === cfg.name ? ' mine' : '');
  const t = document.createElement('time'); t.textContent = timeStr(e.ts);
  const b = document.createElement('b'); b.textContent = e.name;
  d.dataset.id = e.id;
  d.append(t, b, document.createTextNode('  ' + e.text));
  if (admin.on) {
    const w = document.createElement('span'); w.className = 'adm';
    const del = document.createElement('button'); del.textContent = '삭제';
    del.onclick = () => socket.emit('admin:gbDel', { id: e.id }, (r) => { if (!r || !r.ok) toast((r && r.msg) || '못 지웠어요'); });
    const ban = document.createElement('button'); ban.textContent = '차단';
    ban.onclick = () => { if (confirm(e.name + ' 님을 차단할까요?\n같은 와이파이를 쓰는 다른 사람도 막힐 수 있어요.')) socket.emit('admin:gbBan', { id: e.id }, (r) => toast(r && r.ok ? '차단했어요' : (r && r.msg) || '못 막았어요')); };
    w.append(del, ban); d.append(w);
  }
  return d;
}
function gbRender(items, q) {
  gbList.innerHTML = '';
  if (!items.length) {
    const d = document.createElement('div'); d.className = 'empty';
    d.textContent = q ? '"' + q + '" 닉네임의 방명록이 없어요' : '아직 아무도 남기지 않았어요. 첫 번째로 남겨 보세요 ✨';
    gbList.appendChild(d); return;
  }
  items.forEach((e) => gbList.appendChild(gbRow(e)));
}
let gbSeq = 0;
function gbLoad() {
  const q = gbQ.value.trim();
  const my = ++gbSeq;
  socket.emit('gb:list', { q }, (r) => {
    if (!r || !r.ok || my !== gbSeq) return; // 더 새로운 검색이 있으면 옛 결과는 버림
    gbRender(r.items, q);
    $('gbSub').textContent = '오늘 ' + r.total + '개 · 자정이 지나면 모두 지워지고 새로 시작해요';
  });
}
function openGb() {
  if (gbOpen) return;
  gbOpen = true; gbEl.style.display = 'flex'; gbMsg.textContent = ''; gbLoad();
  keys = {};
}
function closeGb() { gbOpen = false; gbEl.style.display = 'none'; if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
$('gbClose').onclick = closeGb;
$('gbSearch').addEventListener('submit', (e) => { e.preventDefault(); gbLoad(); });
gbQ.addEventListener('input', () => { clearTimeout(gbTimer); gbTimer = setTimeout(gbLoad, 250); });
$('gbForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = gbIn.value.trim();
  if (!text) return;
  socket.emit('gb:post', { text }, (r) => {
    if (r && r.ok) { gbIn.value = ''; gbMsg.textContent = ''; gbQ.value = ''; gbLoad(); gbList.scrollTop = 0; }
    else gbMsg.textContent = (r && r.msg) || '남기지 못했어요';
  });
});
socket.on('gb:new', (m) => {
  if (!gbOpen) return;
  const q = gbQ.value.trim().toLowerCase();
  if (q && !m.entry.name.toLowerCase().includes(q)) return;
  const empty = gbList.querySelector('.empty'); if (empty) gbList.innerHTML = '';
  gbList.prepend(gbRow(m.entry));
  $('gbSub').textContent = '오늘 ' + m.total + '개 · 자정이 지나면 모두 지워지고 새로 시작해요';
});
socket.on('gb:del', (m) => {
  const el = gbList.querySelector('.it[data-id="' + m.id + '"]'); if (el) el.remove();
  if (gbOpen) $('gbSub').textContent = '오늘 ' + m.total + '개 · 자정이 지나면 모두 지워지고 새로 시작해요';
  if (gbOpen && !gbList.querySelector('.it')) gbLoad();
});
socket.on('gb:cleared', () => { if (gbOpen) gbLoad(); });
socket.on('orn:set', (list) => plaza.tree.set(list));
socket.on('banned', (t) => {
  $('join').style.display = 'flex'; joinMsg.textContent = t || '입장할 수 없어요'; $('go').style.display = 'none';
});
socket.on('gb:reset', () => { toast('새로운 하루! 방명록이 비워졌어요 📖'); if (gbOpen) gbLoad(); });
const gbNear = () => me && room === 'plaza' && Math.hypot(me.x - world.guestbook.x, me.y - world.guestbook.y) < world.guestbook.r;
let pendingGb = false;

/* ===== 장식 고르기 ===== */
const bar = $('bar');
const panel = document.createElement('div');
panel.id = 'decoPanel'; document.body.appendChild(panel);
const openBtn = document.createElement('button'); openBtn.textContent = '🎄 장식 고르기';
const curBox = document.createElement('div'); curBox.id = 'decoCur';
bar.appendChild(openBtn); bar.appendChild(curBox);
const thumbs = {};
function chooseOrn(id) {
  curType = id; sel = id ? { type: id } : null;
  for (const k in thumbs) thumbs[k].classList.toggle('on', k === id);
  curBox.innerHTML = '';
  if (id) {
    const im = new Image(); im.src = '/art/' + id + '.png'; im.alt = '';
    const sp = document.createElement('span'); sp.textContent = plaza.tree.ornInfo[id].label + ' · 트리를 눌러 달기';
    const x = document.createElement('button'); x.textContent = '✕'; x.title = '걷기 모드로'; x.onclick = () => chooseOrn(null);
    curBox.append(im, sp, x);
  } else { const sp = document.createElement('span'); sp.textContent = '걷기 모드'; curBox.appendChild(sp); }
}
manifest.ornaments.forEach((o) => {
  const b = document.createElement('button'); b.className = 'thumb'; b.title = o.label;
  const im = new Image(); im.src = '/art/' + o.id + '.png'; im.alt = o.label; b.appendChild(im);
  b.onclick = () => { chooseOrn(o.id); panel.style.display = 'none'; };
  panel.appendChild(b); thumbs[o.id] = b;
});
openBtn.onclick = () => { panel.style.display = panel.style.display === 'grid' ? 'none' : 'grid'; };
chooseOrn(null);

/* ===== 터치/클릭: 걷기, 장식 달기, 방명록 열기 ===== */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitV = new THREE.Vector3();
const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.36, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
marker.rotation.x = -Math.PI / 2;
plaza.scene.add(marker); cafe.scene.add(marker.clone());
const markers = { plaza: marker, cafe: cafe.scene.children[cafe.scene.children.length - 1] };
let markerT = 0, lastOrn = 0;
canvas.addEventListener('pointerdown', (e) => {
  if (!cfg || !me || switching || gbOpen) return;
  const R = ROOMS[room];
  const rect = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const now = performance.now();
  if (room === 'plaza') {
    if (admin.on && admin.treeDel) {
      const hit = raycaster.intersectObject(plaza.tree.collider, false)[0];
      if (hit) { const o = plaza.tree.hitToOrn(hit.point); socket.emit('admin:ornDel', { a: o.a, h: o.h }, (r) => toast(r && r.ok ? '장식을 지웠어요' : (r && r.msg) || '못 지웠어요', 1200)); return; }
    }
    if (sel) {
      const hit = raycaster.intersectObject(plaza.tree.collider, false)[0];
      if (hit) {
        if (now - lastOrn > 320) { lastOrn = now; const o = plaza.tree.hitToOrn(hit.point); socket.emit('orn', { a: o.a, h: o.h, type: sel.type }); }
        return;
      }
    }
    if (raycaster.intersectObject(plaza.gbPick, false)[0]) {
      if (gbNear()) openGb();
      else { pendingGb = true; me.tx = world.guestbook.x - 20; me.ty = world.guestbook.y + 85; toast('방명록 앞으로 걸어가요 📖', 1500); }
      return;
    }
  }
  pendingGb = false;
  if (raycaster.ray.intersectPlane(groundPlane, hitV)) {
    me.tx = clamp(R.fx(hitV.x), R.b.minX, R.b.maxX);
    me.ty = clamp(R.fz(hitV.z), R.b.minY, R.b.maxY);
    const mk = markers[room]; mk.position.set(hitV.x, 0.3, hitV.z); mk.material = marker.material; markerT = 1;
  }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
});

let keys = {};
window.addEventListener('keydown', (e) => {
  if (document.activeElement && document.activeElement.tagName === 'INPUT') { if (e.key === 'Escape' && gbOpen) closeGb(); return; }
  const k = e.key.toLowerCase();
  if (e.key === 'Escape' && gbOpen) { closeGb(); return; }
  if (gbOpen) return;
  keys[k] = true;
  if (k === 'q') rotate(-0.3);
  if (k === 'e') rotate(0.3);
  if (k === '+' || k === '=') dozoom(0.85);
  if (k === '-') dozoom(1.18);
  if (k === 'g' && gbNear()) openGb();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

/* ===== 충돌 (건물, 노점, 트리 밑동, 테이블 등) ===== */
const PR = 16; // 캐릭터 몸 반지름(px)
function collide(p, list) {
  for (let it = 0; it < 2; it++) {
    for (const c of list) {
      if (c.r != null) {
        const dx = p.x - c.cx, dy = p.y - c.cy, d = Math.hypot(dx, dy), m = c.r + PR;
        if (d < m) { const k = d > 0.001 ? m / d : 0; if (k) { p.x = c.cx + dx * k; p.y = c.cy + dy * k; } else p.x += m; }
      } else {
        const x0 = c.x0 - PR, x1 = c.x1 + PR, y0 = c.y0 - PR, y1 = c.y1 + PR;
        if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) {
          const l = p.x - x0, r = x1 - p.x, t = p.y - y0, b = y1 - p.y, m = Math.min(l, r, t, b);
          if (m === l) p.x = x0; else if (m === r) p.x = x1; else if (m === t) p.y = y0; else p.y = y1;
        }
      }
    }
  }
}

/* ===== 발자국 ===== */
const STRIDE = 0.9; // 이만큼 걸을 때마다 한 걸음
function footsteps(p, nx, nz, moved, now) {
  if (room !== 'plaza') { p.stepAcc = 0; return; }
  if (!moved) { return; }
  const dx = nx - (p.lx == null ? nx : p.lx), dz = nz - (p.lz == null ? nz : p.lz);
  p.lx = nx; p.lz = nz;
  const len = Math.hypot(dx, dz);
  if (len < 1e-5) return;
  p.stepAcc += len;
  if (p.stepAcc < STRIDE) return;
  p.stepAcc = 0;
  const hx = dx / len, hz = dz / len;
  p.foot = -p.foot;
  const ox = -hz * 0.15 * p.foot, oz = hx * 0.15 * p.foot; // 왼발/오른발 번갈아
  const surf = plaza.surfaceAt(x2px(nx), z2py(nz));
  prints.add(nx + ox - hx * 0.1, nz + oz - hz * 0.1, Math.atan2(-hx, -hz), surf === 'snow', now);
}

/* ===== 메인 루프 ===== */
const SPEED = 240; // px/초
let last = performance.now(), sendAcc = 0, lastToast = 0, stuck = 0;
const lastSent = { x: -1, y: -1 };
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  const R = ROOMS[room];

  if (cfg && me && !switching) {
    let fwd = 0, side = 0;
    if (!gbOpen && document.activeElement && document.activeElement.tagName !== 'INPUT') {
      if (keys['arrowup'] || keys['w']) fwd += 1;
      if (keys['arrowdown'] || keys['s']) fwd -= 1;
      if (keys['arrowright'] || keys['d']) side += 1;
      if (keys['arrowleft'] || keys['a']) side -= 1;
    }
    const ox = me.x, oy = me.y;
    if (fwd || side) {
      pendingGb = false;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const vx = fx * fwd + rx * side, vz = fz * fwd + rz * side, l = Math.hypot(vx, vz);
      me.x += (vx / l) * SPEED * dt; me.y += (vz / l) * SPEED * dt;
      me.tx = me.x; me.ty = me.y;
    } else {
      const ex = me.tx - me.x, ey = me.ty - me.y, d = Math.hypot(ex, ey);
      if (d > 3) { const st = Math.min(d, SPEED * dt); me.x += (ex / d) * st; me.y += (ey / d) * st; }
    }
    me.x = clamp(me.x, R.b.minX, R.b.maxX); me.y = clamp(me.y, R.b.minY, R.b.maxY);
    const wantX = me.x, wantY = me.y;
    collide(me, R.colliders);
    me.x = clamp(me.x, R.b.minX, R.b.maxX); me.y = clamp(me.y, R.b.minY, R.b.maxY);
    // 걷다가 벽에 막혀 더 못 가면 멈춤
    const got = Math.hypot(me.x - ox, me.y - oy), asked = Math.hypot(wantX - ox, wantY - oy);
    if (asked > 0.5 && got < asked * 0.3 && !(fwd || side)) { if (++stuck > 6) { me.tx = me.x; me.ty = me.y; stuck = 0; } } else stuck = 0;

    for (const k in others) {
      const o = others[k];
      o.x += (o.tx - o.x) * Math.min(1, dt * 10);
      o.y += (o.ty - o.y) * Math.min(1, dt * 10);
    }
    sendAcc += dt;
    if (sendAcc > 0.1) {
      sendAcc = 0;
      if (Math.abs(me.x - lastSent.x) > 0.5 || Math.abs(me.y - lastSent.y) > 0.5) {
        lastSent.x = me.x; lastSent.y = me.y;
        socket.emit('pos', { r: room, x: me.x, y: me.y });
      }
    }
    const all = [me, ...Object.values(others)];
    for (const p of all) {
      const nx = R.tx(p.x), nz = R.tz(p.y);
      const sp = chars.visual(p, nx, nz, dt, camera, 0);
      footsteps(p, nx, nz, sp > 0.5, t);
    }
    // 방명록 앞에 도착하면 열기
    if (pendingGb && Math.hypot(me.x - me.tx, me.y - me.ty) < 4) { pendingGb = false; if (gbNear()) openGb(); }
    // 아직 열리지 않은 건물 문 앞 안내
    if (room === 'plaza' && now - lastToast > 3500) {
      for (const b of world.buildings) {
        if (b.enterable) continue;
        if (Math.hypot(me.x - b.door[0], me.y - b.door[1]) < b.door[2] + 18) { toast('🎁 ' + b.label + '은(는) 곧 오픈해요!'); lastToast = now; break; }
      }
    }
    // 방명록 근처 안내
    const gbBtn = $('gbBtn');
    void gbBtn;
  }

  R.update(now, camera);
  prints.update(t);
  if (markerT > 0) {
    markerT = Math.max(0, markerT - dt * 1.6);
    const mk = markers[room]; mk.material.opacity = markerT; mk.scale.setScalar(1 + (1 - markerT) * 1.2);
  }
  updateCamera(dt, now);
  renderer.render(R.scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 점검용 (주소 뒤에 ?debug=1 을 붙였을 때만)
if (params.get('debug')) {
  window.__plaza = {
    THREE, camera, plaza, cafe, world, renderer, chars,
    room: () => room,
    screenOf: (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; },
    setMe: (x, y) => { me.x = x; me.y = y; me.tx = x; me.ty = y; },
    walkTo: (x, y) => { me.tx = x; me.ty = y; },
    getMe: () => ({ x: me.x, y: me.y }),
    choose: chooseOrn, openGb, closeGb, toast,
    setCam: (y, z) => { yaw = yawT = y; zoom = zoomT = z; },
    ornCount: () => plaza.tree.count(),
    others: () => Object.keys(others).length,
  };
}
