// 크리스마스 광장 서버
// 하는 일: 접속자 위치 공유(광장/카페 실내), 트리 장식 공유, 카페 테이블별 채팅, 방명록(하루마다 초기화)

const express = require('express');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');

// ===== 설정 (여기 숫자만 바꿔도 됩니다) =====
const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 200; // 동시 접속 한도
const MAX_ORNAMENTS = 400; // 트리에 달 수 있는 장식 최대 개수 (넘으면 오래된 것부터 사라짐)
const CHAT_MAX_LEN = 80; // 채팅 글자 수 제한
const CHAT_COOLDOWN_MS = 1500; // 채팅 도배 방지
const ORN_COOLDOWN_MS = 300; // 장식 도배 방지
const GB_MAX_LEN = 80; // 방명록 글자 수 제한
const GB_MAX_ENTRIES = 500; // 하루 방명록 최대 개수
const GB_COOLDOWN_MS = 8000; // 방명록 도배 방지
const GB_PER_NAME_PER_DAY = 5; // 같은 닉네임이 하루에 쓸 수 있는 개수
const GB_TZ = process.env.GB_TZ || 'Asia/Seoul'; // 방명록이 초기화되는 기준 시간대 (한국 자정)
const ADMIN_PW = process.env.ADMIN_PASSWORD || ''; // 관리자 비밀번호 (서버 설정에만 적어 두세요. 비어 있으면 관리자 기능이 꺼집니다)
const LOOKS = 8; // 캐릭터 외형 개수 (0~7)
const BAD_WORDS = ['시발', '씨발', '병신', '개새끼', '좆', '지랄', 'fuck']; // 필요하면 더 추가하세요
// ============================================

// 광장/카페 크기, 건물 문 위치 등은 public/world.json 한 곳에서 관리합니다. (서버와 화면이 같이 읽음)
const WORLD = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'world.json'), 'utf8'));
const PLAZA = WORLD.plaza;
const CAFE = WORLD.cafe;
const CAFE_DOOR = WORLD.buildings.find((b) => b.enterable).door;
const CAFE_B = WORLD.buildings.find((b) => b.enterable);
const OUT_DIR = { W: [-1, 0], E: [1, 0], N: [0, -1], S: [0, 1] }[CAFE_B.face];
// 카페에서 나왔을 때 서 있을 자리 (문 바로 앞, 문 반응 범위 밖)
const CAFE_OUT = { x: CAFE_DOOR[0] + OUT_DIR[0] * (CAFE_DOOR[2] + 60), y: CAFE_DOOR[1] + OUT_DIR[1] * (CAFE_DOOR[2] + 60) };

// 달 수 있는 장식 종류는 public/art/manifest.json 에 적힌 이름과 같아야 합니다.
let ORN_TYPES = [];
try {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'art', 'manifest.json'), 'utf8'));
  ORN_TYPES = manifest.ornaments.map((o) => o.id);
} catch (e) {
  console.error('public/art/manifest.json 을 읽지 못했어요:', e.message);
}

const SAVE_FILE = path.join(__dirname, 'tree.json');
const GB_FILE = path.join(__dirname, 'guestbook.json');
const BAN_FILE = path.join(__dirname, 'bans.json');
const crypto = require('crypto');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e4 });

app.use(express.static(path.join(__dirname, 'public')));
// 3D 라이브러리(three.js)를 내 서버에서 직접 제공합니다 (외부 CDN에 의존하지 않음)
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three')));
app.get('/healthz', (req, res) => res.send('ok'));

// ----- 트리 장식 저장/불러오기 -----
function validOrn(o) {
  return o && Number.isFinite(o.a) && Number.isFinite(o.h) && ORN_TYPES.includes(o.type);
}
let ornaments = [];
try {
  ornaments = JSON.parse(fs.readFileSync(SAVE_FILE, 'utf8'));
  if (!Array.isArray(ornaments)) ornaments = [];
  ornaments = ornaments.filter(validOrn);
} catch (e) {
  ornaments = [];
}
let dirty = false;

// ----- 방명록 (하루가 지나면 비워집니다) -----
function dayKey() {
  return new Date().toLocaleDateString('sv-SE', { timeZone: GB_TZ }); // 예: 2026-12-24
}
let gb = { day: dayKey(), seq: 0, entries: [] };
try {
  const saved = JSON.parse(fs.readFileSync(GB_FILE, 'utf8'));
  if (saved && saved.day === gb.day && Array.isArray(saved.entries)) gb = saved; // 오늘 것만 불러옴
} catch (e) {}
let gbDirty = false;
const gbIps = new Map(); // 방명록 글 번호 -> 작성자 IP (서버 메모리에만 있고 화면에는 보내지 않아요)
const gbCounts = new Map(); // 닉네임별 오늘 작성 수
for (const e of gb.entries) gbCounts.set(e.name, (gbCounts.get(e.name) || 0) + 1);

function checkGbReset() {
  const k = dayKey();
  if (k === gb.day) return;
  gb = { day: k, seq: 0, entries: [] };
  gbCounts.clear();
  gbDirty = true;
  io.emit('gb:reset', { day: k });
}
setInterval(checkGbReset, 30000);

function saveAll() {
  if (dirty) {
    dirty = false;
    try { fs.writeFileSync(SAVE_FILE, JSON.stringify(ornaments)); } catch (e) {}
  }
  if (gbDirty) {
    gbDirty = false;
    try { fs.writeFileSync(GB_FILE, JSON.stringify(gb)); } catch (e) {}
  }
}
setInterval(saveAll, 30000);
process.on('SIGTERM', () => { saveAll(); process.exit(0); });
process.on('SIGINT', () => { saveAll(); process.exit(0); });

// ----- 차단 목록 / 공지 -----
let bans = [];
try { bans = JSON.parse(fs.readFileSync(BAN_FILE, 'utf8')); if (!Array.isArray(bans)) bans = []; } catch (e) { bans = []; }
function saveBans() { try { fs.writeFileSync(BAN_FILE, JSON.stringify(bans)); } catch (e) {} }
let notice = null; // { text, ts }
function ipOf(socket) {
  const xf = socket.handshake.headers['x-forwarded-for'];
  const ip = (xf ? String(xf).split(',')[0] : socket.handshake.address) || '';
  return ip.trim();
}
const isBanned = (ip) => bans.some((b) => b.ip === ip);
const maskIp = (ip) => (ip.includes(':') ? ip.split(':').slice(0, 2).join(':') + ':…' : ip.split('.').slice(0, 2).join('.') + '.*.*');
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest();
const loginFails = new Map(); // IP별 로그인 실패 기록
function banIp(ip, name) {
  if (!ip || isBanned(ip)) return false;
  bans.push({ ip, name, ts: Date.now() });
  saveBans();
  return true;
}
function kickIp(ip) {
  for (const [id, p] of players) if (p.ip === ip) { const sk = io.sockets.sockets.get(id); if (sk) { sk.emit('banned', '관리자에 의해 차단되었어요'); sk.disconnect(true); } }
}

// ----- 유틸 -----
const players = new Map();
const lastTick = { count: -1 };

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
function hasBadWord(s) {
  const low = s.toLowerCase();
  return BAD_WORDS.some((w) => low.includes(w));
}
function maskBadWords(s) {
  let out = s;
  for (const w of BAD_WORDS) {
    const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    out = out.replace(re, '♡'.repeat(w.length));
  }
  return out;
}
function cleanName(raw) {
  let n = String(raw || '').replace(/[<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 10);
  if (!n || hasBadWord(n)) n = '손님' + Math.floor(Math.random() * 900 + 100);
  return n;
}
function cleanText(raw, max) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, max);
}
const LINK_RE = /(https?:|www\.|\.com|\.net|\.kr|\.io|t\.me|카톡|오픈채팅)/i;

function tableCount(id, exceptId) {
  let c = 0;
  for (const p of players.values()) if (p.room === 'cafe' && p.t === id && p.id !== exceptId) c++;
  return c;
}
function setTable(p, socket, found) {
  if (found === p.t) return;
  if (p.t) {
    socket.leave('table-' + p.t);
    io.to('table-' + p.t).emit('sys', p.name + '님이 일어났어요');
  }
  p.t = found;
  if (found) {
    socket.join('table-' + found);
    io.to('table-' + found).emit('sys', p.name + '님이 앉았어요');
  }
  socket.emit('table', found);
}
function updateTable(p, socket) {
  let found = 0;
  if (p.room === 'cafe') {
    for (const t of CAFE.tables) {
      if (Math.hypot(p.x - t.x, p.y - t.y) <= CAFE.seatR) {
        found = t.id;
        break;
      }
    }
    if (found && found !== p.t && tableCount(found, p.id) >= CAFE.tableMax) found = 0; // 자리 없음
  }
  setTable(p, socket, found);
}
function moveRoom(p, socket, room, x, y) {
  setTable(p, socket, 0);
  socket.leave('room:' + p.room);
  p.room = room;
  socket.join('room:' + room);
  p.x = x;
  p.y = y;
  p.moveLock = Date.now() + 1500; // 문 앞에서 왔다 갔다 하는 것 방지
  socket.emit('room', { room, x, y });
}

// ----- 접속 처리 -----
io.on('connection', (socket) => {
  const myIp = ipOf(socket);
  if (isBanned(myIp)) { socket.emit('banned', '이 주소는 차단되어 입장할 수 없어요'); socket.disconnect(true); return; }
  socket.on('join', (data) => {
    if (players.has(socket.id)) return;
    if (players.size >= MAX_PLAYERS) {
      socket.emit('full');
      return;
    }
    let look = Number(data && data.look);
    if (!Number.isInteger(look) || look < 0 || look >= LOOKS) look = Math.floor(Math.random() * LOOKS);
    const p = {
      id: socket.id,
      name: cleanName(data && data.name),
      look,
      room: 'plaza',
      x: PLAZA.spawn.x + (Math.random() - 0.5) * 160,
      y: PLAZA.spawn.y + (Math.random() - 0.5) * 40,
      t: 0,
      lastChat: 0,
      lastOrn: 0,
      lastGb: 0,
      moveLock: 0,
      ip: myIp,
    };
    players.set(socket.id, p);
    socket.join('room:plaza');
    socket.emit('welcome', {
      id: p.id,
      name: p.name,
      look: p.look,
      room: p.room,
      x: p.x,
      y: p.y,
      ornaments,
      maxOrnaments: MAX_ORNAMENTS,
      chatMax: CHAT_MAX_LEN,
      gbMax: GB_MAX_LEN,
      gbCount: gb.entries.length,
      notice,
    });
  });

  socket.on('pos', (d) => {
    const p = players.get(socket.id);
    if (!p || !d || d.r !== p.room) return; // 방을 옮기는 중에 도착한 옛 좌표는 무시
    const x = Number(d.x);
    const y = Number(d.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const R = p.room === 'plaza' ? PLAZA : CAFE;
    p.x = clamp(x, R.minX, R.maxX);
    p.y = clamp(y, R.minY, R.maxY);
    const now = Date.now();
    if (p.room === 'plaza') {
      // 카페 문 앞에 서면 안으로 들어갑니다
      if (now > p.moveLock && Math.hypot(p.x - CAFE_DOOR[0], p.y - CAFE_DOOR[1]) <= CAFE_DOOR[2]) {
        moveRoom(p, socket, 'cafe', CAFE.spawn.x, CAFE.spawn.y);
      }
    } else {
      if (now > p.moveLock && Math.hypot(p.x - CAFE.exit.x, p.y - CAFE.exit.y) <= CAFE.exit.r) {
        moveRoom(p, socket, 'plaza', CAFE_OUT.x, CAFE_OUT.y);
        return;
      }
      updateTable(p, socket);
    }
  });

  socket.on('orn', (d) => {
    const p = players.get(socket.id);
    if (!p || !d || p.room !== 'plaza') return;
    const now = Date.now();
    if (now - p.lastOrn < ORN_COOLDOWN_MS) return;
    const a = Number(d.a); // 트리를 둘러싼 각도
    const h = Number(d.h); // 트리 높이 비율 (0=아래, 1=꼭대기)
    if (!Number.isFinite(a) || !Number.isFinite(h)) return;
    if (a < -3.2 || a > 3.2 || h < 0.05 || h > 0.95) return;
    if (!ORN_TYPES.includes(d.type)) return;
    p.lastOrn = now;
    const o = { a: Math.round(a * 1000) / 1000, h: Math.round(h * 1000) / 1000, type: d.type };
    ornaments.push(o);
    if (ornaments.length > MAX_ORNAMENTS) ornaments.shift();
    dirty = true;
    io.emit('orn', o);
  });

  socket.on('chat', (text) => {
    const p = players.get(socket.id);
    if (!p) return;
    if (!p.t) {
      socket.emit('sys', '카페 테이블에 앉아야 채팅할 수 있어요');
      return;
    }
    const now = Date.now();
    if (now - p.lastChat < CHAT_COOLDOWN_MS) {
      socket.emit('sys', '조금만 천천히 보내주세요');
      return;
    }
    let t = cleanText(text, CHAT_MAX_LEN);
    if (!t) return;
    if (LINK_RE.test(t)) {
      socket.emit('sys', '링크나 연락처는 보낼 수 없어요');
      return;
    }
    p.lastChat = now;
    t = maskBadWords(t);
    io.to('table-' + p.t).emit('chat', { id: p.id, name: p.name, text: t });
  });

  // ----- 방명록 -----
  // 목록 / 닉네임 검색 (최신순, 최대 100개)
  socket.on('gb:list', (d, ack) => {
    if (typeof ack !== 'function') return;
    checkGbReset();
    const q = cleanText(d && d.q, 10).toLowerCase();
    let list = gb.entries;
    if (q) list = list.filter((e) => e.name.toLowerCase().includes(q));
    const items = list.slice(-100).reverse();
    ack({ ok: true, day: gb.day, total: gb.entries.length, items });
  });
  socket.on('gb:post', (d, ack) => {
    if (typeof ack !== 'function') ack = () => {};
    const p = players.get(socket.id);
    if (!p) return ack({ ok: false, msg: '먼저 입장해 주세요' });
    checkGbReset();
    const now = Date.now();
    if (now - p.lastGb < GB_COOLDOWN_MS) return ack({ ok: false, msg: '조금만 있다가 써 주세요' });
    let t = cleanText(d && d.text, GB_MAX_LEN);
    if (!t) return ack({ ok: false, msg: '내용을 적어 주세요' });
    if (LINK_RE.test(t)) return ack({ ok: false, msg: '링크나 연락처는 쓸 수 없어요' });
    if ((gbCounts.get(p.name) || 0) >= GB_PER_NAME_PER_DAY) {
      return ack({ ok: false, msg: '오늘은 ' + GB_PER_NAME_PER_DAY + '개까지 쓸 수 있어요' });
    }
    p.lastGb = now;
    gbCounts.set(p.name, (gbCounts.get(p.name) || 0) + 1);
    const e = { id: ++gb.seq, name: p.name, look: p.look, text: maskBadWords(t), ts: now };
    gb.entries.push(e);
    gbIps.set(e.id, p.ip);
    if (gb.entries.length > GB_MAX_ENTRIES) gb.entries.shift();
    gbDirty = true;
    io.emit('gb:new', { entry: e, total: gb.entries.length });
    ack({ ok: true });
  });

  // ===== 관리자 =====
  socket.on('admin:login', (d, ack) => {
    if (typeof ack !== 'function') return;
    if (!ADMIN_PW) return ack({ ok: false, msg: '서버에 관리자 비밀번호(ADMIN_PASSWORD)가 아직 설정되지 않았어요' });
    const f = loginFails.get(myIp) || { n: 0, until: 0 };
    if (Date.now() < f.until) return ack({ ok: false, msg: '시도가 너무 많아요. 잠시 후 다시 해 주세요' });
    const pw = String((d && d.pw) || '').slice(0, 200);
    if (crypto.timingSafeEqual(sha(pw), sha(ADMIN_PW))) {
      loginFails.delete(myIp);
      socket.data.admin = true;
      return ack({ ok: true });
    }
    f.n += 1;
    if (f.n >= 5) { f.until = Date.now() + 5 * 60 * 1000; f.n = 0; }
    loginFails.set(myIp, f);
    ack({ ok: false, msg: '비밀번호가 맞지 않아요' });
  });
  const adm = (fn) => (d, ack) => {
    if (typeof ack !== 'function') ack = () => {};
    if (!socket.data.admin) return ack({ ok: false, msg: '관리자 로그인이 필요해요' });
    try { fn(d || {}, ack); } catch (e) { ack({ ok: false, msg: '처리하지 못했어요' }); }
  };
  socket.on('admin:players', adm((d, ack) => {
    const list = [...players.values()].map((p) => ({ id: p.id, name: p.name, look: p.look, room: p.room, ip: maskIp(p.ip), me: p.id === socket.id }));
    ack({ ok: true, list });
  }));
  socket.on('admin:kick', adm((d, ack) => {
    const sk = io.sockets.sockets.get(String(d.id));
    if (!sk || sk.id === socket.id) return ack({ ok: false, msg: '대상을 찾을 수 없어요' });
    sk.emit('banned', '관리자에 의해 내보내졌어요. 다시 입장할 수는 있어요');
    sk.disconnect(true);
    ack({ ok: true });
  }));
  socket.on('admin:ban', adm((d, ack) => {
    const p = players.get(String(d.id));
    if (!p) return ack({ ok: false, msg: '대상을 찾을 수 없어요' });
    if (p.ip === myIp) return ack({ ok: false, msg: '내 주소와 같아서 차단할 수 없어요 (같은 와이파이일 수 있어요)' });
    banIp(p.ip, p.name);
    kickIp(p.ip);
    ack({ ok: true });
  }));
  socket.on('admin:gbDel', adm((d, ack) => {
    const id = Number(d.id);
    const i = gb.entries.findIndex((e) => e.id === id);
    if (i < 0) return ack({ ok: false, msg: '이미 지워진 글이에요' });
    gb.entries.splice(i, 1);
    gbDirty = true;
    io.emit('gb:del', { id, total: gb.entries.length });
    ack({ ok: true });
  }));
  socket.on('admin:gbBan', adm((d, ack) => {
    const id = Number(d.id);
    const ip = gbIps.get(id);
    const e = gb.entries.find((x) => x.id === id);
    if (!ip) return ack({ ok: false, msg: '서버가 다시 시작되어 이 글의 작성자를 알 수 없어요' });
    if (ip === myIp) return ack({ ok: false, msg: '내 주소와 같아서 차단할 수 없어요' });
    banIp(ip, e ? e.name : '?');
    kickIp(ip);
    ack({ ok: true });
  }));
  socket.on('admin:gbClear', adm((d, ack) => {
    gb.entries = [];
    gbCounts.clear();
    gbDirty = true;
    io.emit('gb:cleared');
    ack({ ok: true });
  }));
  socket.on('admin:ornDel', adm((d, ack) => {
    const a = Number(d.a), h = Number(d.h);
    if (!Number.isFinite(a) || !Number.isFinite(h) || !ornaments.length) return ack({ ok: false });
    let best = -1, bd = 1e9;
    ornaments.forEach((o, i) => {
      let da = Math.abs(o.a - a); da = Math.min(da, Math.PI * 2 - da);
      const dd = da * 3.2 + Math.abs(o.h - h) * 3.2; // 가로 각도와 높이를 비슷한 거리로 환산
      if (dd <= bd) { bd = dd; best = i; } // 같으면 나중에 단 것(위에 보이는 것)
    });
    if (best < 0 || bd > 0.9) return ack({ ok: false, msg: '가까운 장식이 없어요' });
    ornaments.splice(best, 1);
    dirty = true;
    io.emit('orn:set', ornaments);
    ack({ ok: true });
  }));
  socket.on('admin:ornUndo', adm((d, ack) => {
    if (!ornaments.length) return ack({ ok: false, msg: '장식이 없어요' });
    ornaments.pop();
    dirty = true;
    io.emit('orn:set', ornaments);
    ack({ ok: true });
  }));
  socket.on('admin:ornReset', adm((d, ack) => {
    ornaments = [];
    dirty = true;
    io.emit('orn:set', ornaments);
    ack({ ok: true });
  }));
  socket.on('admin:notice', adm((d, ack) => {
    const text = cleanText(d.text, 100);
    notice = text ? { text, ts: Date.now() } : null;
    io.emit('notice', notice);
    ack({ ok: true });
  }));
  socket.on('admin:bans', adm((d, ack) => {
    ack({ ok: true, list: bans.map((b, i) => ({ i, name: b.name, ip: maskIp(b.ip), ts: b.ts })) });
  }));
  socket.on('admin:unban', adm((d, ack) => {
    const i = Number(d.i);
    if (!Number.isInteger(i) || i < 0 || i >= bans.length) return ack({ ok: false });
    bans.splice(i, 1);
    saveBans();
    ack({ ok: true });
  }));

  socket.on('disconnect', () => {
    const p = players.get(socket.id);
    if (!p) return;
    if (p.t) io.to('table-' + p.t).emit('sys', p.name + '님이 떠났어요');
    players.delete(socket.id);
  });
});

// 2초마다 전체 접속 인원 알림
setInterval(() => io.emit('online', players.size), 2000);

// 0.1초마다 같은 방 사람들에게 위치 전달
setInterval(() => {
  if (players.size === 0 && lastTick.count === 0) return;
  lastTick.count = players.size;
  const rooms = { plaza: [], cafe: [] };
  for (const p of players.values()) {
    rooms[p.room].push([p.id, p.name, p.look, Math.round(p.x), Math.round(p.y), p.t]);
  }
  io.to('room:plaza').emit('snap', rooms.plaza);
  io.to('room:cafe').emit('snap', rooms.cafe);
}, 100);

if (!ADMIN_PW) console.log('※ 관리자 기능은 꺼져 있어요. 켜려면 ADMIN_PASSWORD 를 설정하세요. (README 참고)');
server.listen(PORT, () => {
  console.log('크리스마스 광장이 열렸어요: http://localhost:' + PORT);
});
