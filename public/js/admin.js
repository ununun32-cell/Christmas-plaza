// 관리자 화면 + 공지 배너
// - 공지 배너는 모든 사람에게 보입니다.
// - 관리자 버튼은 주소 뒤에 ?admin=1 을 붙여서 열었을 때만 나타나고, 비밀번호를 맞춰야 쓸 수 있습니다.
const $ = (id) => document.getElementById(id);

export function initAdmin(socket, hooks) {
  const state = { on: false, treeDel: false };

  /* ----- 공지 배너 (모두에게) ----- */
  const nb = $('notice');
  function showNotice(n) {
    if (n && n.text) { nb.textContent = '📢 ' + n.text; nb.style.display = 'block'; }
    else { nb.style.display = 'none'; nb.textContent = ''; }
  }
  socket.on('notice', showNotice);
  state.showNotice = showNotice;

  if (!new URLSearchParams(location.search).has('admin')) return state;

  /* ----- 관리자 패널 ----- */
  const btn = $('admBtn'), panel = $('adm'), body = $('admBody'), tabs = $('admTabs'), msg = $('admMsg');
  btn.style.display = 'block';
  btn.onclick = () => { panel.style.display = panel.style.display === 'flex' ? 'none' : 'flex'; if (state.on) tab(cur); };
  $('admClose').onclick = () => { panel.style.display = 'none'; };
  const say = (t, bad) => { msg.textContent = t || ''; msg.style.color = bad ? '#ffb4b4' : '#bfffd0'; };
  const ask = (ev, data, cb) => socket.emit(ev, data, (r) => { if (r && r.ok) { say(''); cb && cb(r); } else say((r && r.msg) || '처리하지 못했어요', true); });
  const mk = (tag, text, cls, on) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; if (on) e.onclick = on; return e; };

  function login() {
    body.innerHTML = ''; tabs.style.display = 'none';
    const pw = mk('input'); pw.type = 'password'; pw.placeholder = '관리자 비밀번호'; pw.autocomplete = 'off';
    const go = mk('button', '로그인', 'primary', () => {
      socket.emit('admin:login', { pw: pw.value }, (r) => {
        if (r && r.ok) { state.on = true; say(''); tabs.style.display = 'flex'; tab('players'); hooks.onAdmin && hooks.onAdmin(true); }
        else say((r && r.msg) || '로그인하지 못했어요', true);
      });
    });
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
    body.append(mk('p', '관리자 비밀번호를 입력하세요.'), pw, go);
    setTimeout(() => pw.focus(), 50);
  }

  let cur = 'players';
  function row(...kids) { const r = mk('div', null, 'row'); kids.forEach((k) => r.append(k)); return r; }
  const TABS = {
    players() {
      body.append(mk('button', '새로고침', 'sm', () => tab('players')));
      ask('admin:players', {}, (r) => {
        if (!r.list.length) body.append(mk('p', '지금 접속한 사람이 없어요'));
        r.list.forEach((p) => {
          const info = mk('span', p.name + (p.me ? ' (나)' : '') + ' · ' + (p.room === 'cafe' ? '카페' : '광장') + ' · ' + p.ip, 'grow');
          const kids = [info];
          if (!p.me) {
            kids.push(mk('button', '내보내기', 'sm', () => ask('admin:kick', { id: p.id }, () => tab('players'))));
            kids.push(mk('button', '차단', 'sm red', () => { if (confirm(p.name + ' 님의 접속 주소를 차단할까요?\n같은 와이파이를 쓰는 다른 사람도 막힐 수 있어요.')) ask('admin:ban', { id: p.id }, () => tab('players')); }));
          }
          body.append(row(...kids));
        });
      });
    },
    gb() {
      body.append(mk('p', '방명록 창을 열면 글마다 [삭제] [차단] 버튼이 보여요. (광장의 방명록 간판을 누르세요)'));
      body.append(mk('button', '오늘 방명록 전체 삭제', 'sm red', () => { if (confirm('오늘의 방명록을 모두 지울까요?')) ask('admin:gbClear', {}, () => say('지웠어요')); }));
    },
    tree() {
      const t = mk('button', state.treeDel ? '삭제 모드 끄기' : '삭제 모드 켜기', 'sm' + (state.treeDel ? ' on' : ''), () => { state.treeDel = !state.treeDel; hooks.onTreeDel && hooks.onTreeDel(state.treeDel); tab('tree'); });
      body.append(mk('p', '삭제 모드를 켜고 광장 트리의 장식을 누르면 가장 가까운 장식 1개가 지워져요. 창은 ✕로 닫고 트리를 누르세요.'), t);
      body.append(mk('button', '마지막에 단 장식 1개 삭제', 'sm', () => ask('admin:ornUndo', {}, () => say('지웠어요'))));
      body.append(mk('button', '장식 전체 초기화', 'sm red', () => { if (confirm('트리의 장식을 모두 지울까요?')) ask('admin:ornReset', {}, () => say('모두 지웠어요')); }));
    },
    notice() {
      const inp = mk('input'); inp.maxLength = 100; inp.placeholder = '모두에게 보일 공지 (100자)';
      body.append(inp, row(mk('button', '공지 올리기', 'primary', () => ask('admin:notice', { text: inp.value }, () => say('공지를 올렸어요'))), mk('button', '공지 내리기', 'sm', () => ask('admin:notice', { text: '' }, () => say('공지를 내렸어요')))));
    },
    bans() {
      ask('admin:bans', {}, (r) => {
        if (!r.list.length) body.append(mk('p', '차단한 사람이 없어요'));
        r.list.forEach((b) => body.append(row(mk('span', b.name + ' · ' + b.ip + ' · ' + new Date(b.ts).toLocaleDateString('ko-KR'), 'grow'), mk('button', '해제', 'sm', () => ask('admin:unban', { i: b.i }, () => tab('bans'))))));
      });
    },
  };
  function tab(k) {
    cur = k; body.innerHTML = '';
    [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.k === k));
    TABS[k]();
  }
  [['players', '접속자'], ['gb', '방명록'], ['tree', '장식'], ['notice', '공지'], ['bans', '차단목록']].forEach(([k, n]) => { const b = mk('button', n, null, () => tab(k)); b.dataset.k = k; tabs.append(b); });
  login();
  socket.on('disconnect', () => { state.on = false; });
  return state;
}
