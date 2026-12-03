// 모여봄 0.1.0 — 운영실 '실시간 현황' · '위험 신호' · 비상 스위치 (2026-12-02 · 동접 5,000 준비 · more2.js 가 불러서 합쳐요)
// 안전: 사람이 쓴 글 · 이름표는 모두 esc() 를 거쳐 넣어요. 실명 · IP 는 여기 없어요 (회원 쪽 '실명 보기' · 'IP 보기'는 두 사람 확인 뒤에만)
/* global ic */
import { esc, api, POST, S, KPI, PILL, AVU, when, toast, render } from './app.js' // 서로 불러오는 사이라 함수 안에서만 써요

const n0 = (x) => Number(x || 0).toLocaleString()
const mb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.round((b || 0) / 1024)}KB`)
const clockOf = (ms) => new Date(ms).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' })
const ms = (x) => (x < 10 ? `${x}ms` : `${Math.round(x).toLocaleString()}ms`) // 10ms 아래만 소수 한 자리
const upOf = (s) => (s >= 86400 ? `${Math.floor(s / 86400)}일 ${Math.floor((s % 86400) / 3600)}시간` : s >= 3600 ? `${Math.floor(s / 3600)}시간 ${Math.floor((s % 3600) / 60)}분` : `${Math.max(1, Math.floor(s / 60))}분`)
// 막힌 요청 종류: 속도 제한 열쇠 앞머리 → 우리말 (모르는 것은 그대로)
const LIMIT_NAME = { read: '손님 읽기', w: '쓰기 전체 (1분 600번)', login: '로그인', login2: '로그인', signup: '가입', draw: '이름표 뽑기', post: '글쓰기', postday: '하루 글 수', cm: '댓글', chat: '채팅', chatmin: '채팅', react: '공감', report: '신고', search: '찾기', study: '공부 시작', cheer: '응원', gpost: '손님 글', gpostday: '손님 글', gcm: '손님 댓글', gcmday: '손님 댓글', gpw: '손님 글 비밀번호', recover: '비밀번호 찾기', pwtry: '비밀번호 바꾸기', mfa: '2단계 확인', tfa: '2단계 확인', mfaset: '2단계 확인', tfaset: '2단계 확인', vote: '투표', edit: '고치기', media: '사진', thumb: '사진', join: '모임 들어가기', rjoin: '공부방 들어가기', room: '공부방', export: '내 자료 내보내기', law: '수사기관 요청', staffmsg: '운영진에게만', qs: '질문 제안' }
const PAUSE_NAME = { write: '글쓰기 잠시 멈춤', signup: '가입 잠시 멈춤' }

// 최근 10분 막대: 10초 칸마다 요청 수 · 빨강 = 서버 오류 있음 · 노랑 = 막힌 요청 있음
const bars = (series) => {
  if (!series.length) return '<div class="xs">아직 모은 것이 없어요 · 요청이 오면 10초마다 한 칸씩 채워져요</div>'
  const max = Math.max(1, ...series.map((c) => c.n))
  return `<div class="lvbars" role="img" aria-label="최근 10분 요청 수 막대 · 가장 많을 때 10초에 ${n0(max)}번">${series.map((c) => `<i class="${c.e5 ? 'e5' : c.l4 ? 'l4' : ''}" style="height:${Math.max(3, Math.round((c.n / max) * 100))}%" title="${clockOf(c.t)} · ${n0(c.n)}번 · 95% ${c.p95}ms${c.e5 ? ` · 서버 오류 ${c.e5}` : ''}${c.l4 ? ` · 막힘 ${c.l4}` : ''}"></i>`).join('')}</div><div class="row xs mt4"><span>${clockOf(series[0].t)}</span><span class="sp">${clockOf(series.at(-1).t)}</span></div>`
}
const routeRows = (rows, empty) => (rows.length ? rows.map((r) => `<div class="tr lvr"><code class="f1 ell">${esc(r.key)}</code><span class="xs tn">${n0(r.n)}번</span><b class="tn">${r.p95}ms</b>${r.e5 ? PILL(`오류 ${r.e5}`, 'r') : ''}${r.l4 ? PILL(`막힘 ${r.l4}`, 'y') : ''}</div>`).join('') : `<div class="tr"><span class="xs">${empty}</span></div>`)
const tagRows = (rows, unit) => (rows.length ? rows.map((r) => `<div class="tr lvr"><code class="f1">꼬리표 ${esc(String(r.k).slice(0, 10))}</code><b class="tn">${n0(r.n)}${unit}</b></div>`).join('') : '<div class="tr"><span class="xs">없어요</span></div>')
const pauseCard = (p) => `<div class="acard mt12"><div class="ach"><b>비상 스위치</b><span class="xs">도배 · 공격 때 잠시 · 운영진은 그대로 · 기록에 남아요</span></div>
  ${['write', 'signup'].map((k) => {
    const v = p?.[k]
    return `<div class="row lvsw"><div class="f1"><b>${PAUSE_NAME[k]}</b><div class="xs">${k === 'write' ? '글 · 댓글 · 고치기 · 오늘의 질문 답 · 손님 글 · 공부방 채팅 · 강의 질문 · 모임 만들기를 멈춰요 (읽기 · 지우기 · 신고 · 공부 기록은 그대로)' : '새로 가입하는 것만 멈춰요 (로그인은 그대로)'}</div>${v ? `<div class="note pk mt4">${clockOf(v.until)}까지 멈춤${v.reason ? ` · ${esc(v.reason)}` : ''}</div>` : ''}</div>${v ? `<button class="btn sm gh" data-act="pauseOff" data-v="${k}">다시 열기</button>` : `<button class="btn sm" data-sheet="pauseSet" data-v="${k}">멈추기</button>`}</div>`
  }).join('')}</div>`
const who = (u, extra) => `<a class="tr rkr" href="#/admin/member/${u.id}">${AVU(u, 30)}<div class="f1" style="min-width:0"><b class="ell" style="display:block">${esc(u.name)}</b><span class="xs">${esc(u.ageBand || '')} · 경고 ${u.warns}${u.status === 'suspended' ? ' · 쉬는 중' : ''}${u.staff ? ' · 운영진' : ''} · 가입 ${when(u.joined)}${u.seen ? ` · 최근 ${when(u.seen)}` : ''}</span></div>${extra(u)}</a>`
const riskCard = (title, sub, list, extra, empty = '지금은 없어요') => `<div class="acard"><div class="ach"><b>${title}</b><span class="xs">${sub}</span></div><div class="tbl">${list.length ? list.map((u) => who(u, extra)).join('') : `<div class="tr"><span class="xs">${empty}</span></div>`}</div></div>`

let liveT = 0
const SCREENS = {
  'admin.live': { title: '실시간 현황', layout: 'admin', nav: '실시간 현황', load: async () => { S.data.live = await api('/api/admin/live') }, view: () => {
    const d = S.data.live
    // 5초마다 새로: 이 쪽에 있고 화면이 보이고 판이 열려 있지 않을 때만
    clearTimeout(liveT)
    liveT = setTimeout(() => {
      if (S.route.name !== 'admin.live' || document.hidden || S.sheet) return
      api('/api/admin/live').then((x) => {
        if (S.route.name !== 'admin.live') return
        S.data.live = x
        render()
      }).catch(() => {})
    }, 5000)
    const c = d.codes || {}
    const lim = d.limited.map((x) => ({ ...x, name: LIMIT_NAME[x.k] || x.k }))
    return { html: `<div class="apad"><div class="ahead"><div><h2>실시간 현황</h2><p class="s mt4">5초마다 새로 그려요 · 서버 메모리에만 있어서 다시 켜면 처음부터 · 이름 · 아이디 · IP 는 남기지 않아요 (로그인 실패 · 가입은 되돌릴 수 없는 IP 꼬리표만)</p></div><span class="xs tn">${clockOf(d.at)} 기준</span></div>
      ${d.pause?.write || d.pause?.signup ? `<div class="note pk mt8">${ic('pause')} ${['write', 'signup'].filter((k) => d.pause[k]).map((k) => `${PAUSE_NAME[k]} · ${clockOf(d.pause[k].until)}까지`).join(' / ')}</div>` : ''}
      <div class="kgrid2 lvk">${KPI('지금 들어온 사람', `${n0(d.live)}명`, `오늘 최고 ${n0(d.peak.n)}명${d.peak.at ? ` · ${clockOf(d.peak.at)}` : ''}`)}${KPI('초당 요청', `${d.rps}번`, `최근 5분 ${n0(d.n5)}번`)}${KPI('응답 95%', ms(d.p95), `50% ${ms(d.p50)} · 99% ${ms(d.p99)}`, d.p95 > 500 ? 'r' : '')}${KPI('서버 오류', `${n0(c['5xx'])}번`, '최근 5분 · 500번대', c['5xx'] ? 'r' : 'g')}${KPI('막힌 요청', `${n0(c[429])}번`, '최근 5분 · 너무 빠름', c[429] > 50 ? 'r' : '')}${KPI('CPU', `${d.sys.cpu}%`, '한 코어 = 100%', d.sys.cpu > 85 ? 'r' : '')}${KPI('메모리', `${d.sys.rss}MB`, d.sys.limit ? `힙 ${d.sys.heap}MB · 한도 ${n0(d.sys.limit)}MB` : `힙 ${d.sys.heap}MB`, d.sys.limit && d.sys.rss > d.sys.limit * 0.8 ? 'r' : '')}${KPI('멈칫', ms(d.sys.loop.p95), `가장 길 때 ${ms(d.sys.loop.max)}`, d.sys.loop.p95 > 100 ? 'r' : '')}</div>
      <div class="acard mt12"><div class="ach"><b>최근 10분 요청</b><span class="xs">10초에 한 칸 · 빨강 = 서버 오류 · 노랑 = 막힘</span></div>${bars(d.series)}</div>
      <div class="agrid lvgrid"><div class="acard"><div class="ach"><b>느린 길</b><span class="xs">최근 10분 · 5번 넘게 부른 것 · 95% 빠르기</span></div><div class="tbl">${routeRows(d.slow, '아직 느린 길이 없어요')}</div></div>
        <div class="acard"><div class="ach"><b>많이 부른 길</b><span class="xs">최근 10분</span></div><div class="tbl">${routeRows(d.busy, '아직 없어요')}</div></div></div>
      <div class="agrid lvgrid"><div class="acard"><div class="ach"><b>대답 나눔</b><span class="xs">최근 5분</span></div><div class="tbl">${[['2xx', '잘 됨'], ['3xx', '그대로 (바뀐 것 없음)'], ['4xx', '사람 쪽 문제'], ['401', '로그인 필요'], ['403', '권한 없음'], ['404', '없는 주소 · 지운 것'], ['429', '너무 빠름'], ['5xx', '서버 오류']].map(([k, t]) => `<div class="tr lvr"><span class="f1">${t} <span class="xs">${k}</span></span><b class="tn">${n0(c[k])}</b></div>`).join('')}</div></div>
        <div class="acard"><div class="ach"><b>막힌 요청 종류</b><span class="xs">지난 1시간 · 속도 제한</span></div><div class="tbl">${lim.length ? lim.map((x) => `<div class="tr lvr"><span class="f1">${esc(x.name)}</span><b class="tn">${n0(x.n)}번</b></div>`).join('') : '<div class="tr"><span class="xs">막힌 요청이 없어요</span></div>'}</div><div class="xs mt8">한 종류가 갑자기 많으면 도배 · 자동 프로그램일 수 있어요 · 아래 비상 스위치로 잠시 멈출 수 있어요</div></div></div>
      <div class="agrid lvgrid"><div class="acard"><div class="ach"><b>로그인 실패</b><span class="xs">1시간 ${n0(d.login.h1)}번 · 24시간 ${n0(d.login.h24)}번</span></div><div class="tbl">${tagRows(d.login.top, '번')}</div><div class="xs mt8">같은 꼬리표가 많으면 비밀번호 맞히기일 수 있어요 · 꼬리표는 IP 를 되돌릴 수 없게 바꾼 것이라 사람을 알 수 없어요</div></div>
        <div class="acard"><div class="ach"><b>가입 몰림</b><span class="xs">1시간 ${n0(d.signup.h1)}명 · 24시간 ${n0(d.signup.h24)}명</span></div><div class="tbl">${tagRows(d.signup.top, '명')}</div><div class="xs mt8">한 꼬리표에서 1시간에 많이 가입하면 학교 · 수련관 와이파이거나 계정 만들기 공장일 수 있어요 (한 IP 가입은 1시간에 60명까지)</div></div></div>
      ${pauseCard(d.pause)}
      <div class="acard mt12"><div class="ach"><b>서버</b><a class="xs lnk" href="#/admin/system">시스템 · 백업 ›</a></div><div class="tbl"><div class="tr lvr"><span class="f1">켜진 지</span><b>${upOf(d.up)}</b></div><div class="tr lvr"><span class="f1">지금 열린 연결</span><b>${d.sys.conns == null ? '—' : `${n0(d.sys.conns)}개`}</b></div><div class="tr lvr"><span class="f1">Node</span><b>${esc(d.node)}</b></div><div class="tr lvr"><span class="f1">DB</span><b>${mb(d.db.bytes)}${d.db.wal ? ` · 쓰는 중 ${mb(d.db.wal)}` : ''}</b></div><div class="tr lvr"><span class="f1">최근 백업</span><b>${d.backup ? `${when(d.backup.at)} · ${mb(d.backup.bytes)} · ${d.backup.n}벌` : '아직 없어요'}</b></div></div></div></div>` }
  } },
  'admin.risk': { title: '위험 신호', layout: 'admin', nav: '위험 신호', load: async () => { S.data.risk = await api('/api/admin/risk') }, view: () => {
    const r = S.data.risk
    const k = r.counts
    return { html: `<div class="apad"><div class="ahead"><div><h2>위험 신호</h2><p class="s mt4">지켜볼 회원을 이름표와 숫자로만 보여 줘요 · 판단은 회원 쪽에서 하고 이 화면에서 바로 벌주지 않아요 · 실명 · IP 는 회원 쪽 '실명 보기' · 'IP 보기'(다른 운영진 확인 · 30분 · 기록) 뒤에만</p></div><a class="btn gh" href="#/admin/reports">신고 ›</a></div>
      <div class="kgrid2">${KPI('열린 신고', `${n0(k.openReports)}건`, '같은 글은 한 건', k.openReports ? 'r' : 'g')}${KPI('7일 신고', `${n0(k.reports7)}번`, '사람이 한 것')}${KPI('7일 사전에 걸림', `${n0(k.prof7)}번`, '위 10명 합')}${KPI('하루 새 회원', `${n0(k.newMembers1)}명`)}${KPI('쉬는 중', `${n0(k.suspended)}명`)}</div>
      <div class="agrid lvgrid">${riskCard('신고를 많이 받은 회원', '지난 7일 · 사람이 한 신고', r.reported, (u) => PILL(`${u.n}번 · ${u.items}개 글`, 'r'))}${riskCard('사전에 자주 걸린 회원', '지난 7일 · 가린 낱말이 있는 글 · 댓글 · 답 · 채팅', r.prof, (u) => PILL(`${u.n}번`, 'y'))}</div>
      <div class="agrid lvgrid">${riskCard('갓 가입해 빨리 많이 쓰는 회원', '가입한 지 하루 안 · 글 + 댓글 + 채팅 5개 넘게', r.fresh, (u) => PILL(`${u.n}개`, 'y'))}${riskCard('차단을 많이 받은 회원', '두 사람 넘게 차단한 사람', r.blocked, (u) => PILL(`${u.n}명`, ''))}</div>
      <div class="mt12">${riskCard('최근 경고 · 쉬게 하기를 받은 회원', '지난 30일 · 되돌린 것 빼고', r.sanctioned, (u) => PILL(`${u.n}번 · ${when(u.last)}`, ''))}</div></div>` }
  } },
}

const SHEETS = {
  pauseSet: () => {
    const k = S.arg === 'signup' ? 'signup' : 'write'
    const min = Number(S.form.pmin || 30)
    return `<b class="h2">${PAUSE_NAME[k]}</b><div class="xs mt4">${k === 'write' ? '회원 · 손님이 새 글 · 댓글 · 채팅을 못 써요 · 운영진은 그대로 써요' : '새로 가입하는 것만 멈춰요'} · 사이트 위에 끝나는 시각과 까닭이 보여요 · 기록에 남아요</div>
      <div class="lbl2">얼마나</div><div class="chips wrap" role="radiogroup" aria-label="얼마나 멈출까요" style="margin:0">${[[15, '15분'], [30, '30분'], [60, '1시간'], [180, '3시간'], [720, '12시간']].map(([m, t]) => `<a class="chip${min === m ? ' on' : ''}" data-act="pick" data-v="form.pmin|${m}" role="radio" aria-checked="${min === m}">${t}</a>`).join('')}</div>
      <div class="lbl2">까닭 <span class="xs">사이트 위에 그대로 보여요 · 60자</span></div><input class="in" data-bind="form.preason" value="${esc(S.form.preason || '')}" maxlength="60" placeholder="예: 도배 글을 정리하고 있어요" aria-label="멈추는 까닭">
      <button class="btn wide mt16" data-act="pauseSet" data-v="${k}">${PAUSE_NAME[k]}</button>`
  },
}

const act = {
  pauseSet: async (k) => {
    const r = await POST('/api/admin/pause', { kind: k, minutes: Number(S.form.pmin || 30), reason: S.form.preason || '' })
    if (S.data.live) S.data.live.pause = r
    S.form.preason = ''
    S.sheet = null
    toast(`${PAUSE_NAME[k]} · ${clockOf(r[k].until)}까지`)
    render()
  },
  pauseOff: async (k) => {
    const r = await POST('/api/admin/pause', { kind: k, minutes: 0 })
    if (S.data.live) S.data.live.pause = r
    toast(`${PAUSE_NAME[k]}을 풀었어요`)
    render()
  },
}

// 운영 기록(#/admin/audit)에 보일 이름
const action = { 'pause-write': '글쓰기 잠시 멈춤', 'pause-write-off': '글쓰기 멈춤 풂', 'pause-signup': '가입 잠시 멈춤', 'pause-signup-off': '가입 멈춤 풂' }

export const OPS = { screens: SCREENS, sheets: SHEETS, act, action }
