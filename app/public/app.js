// 모여봄 0.1.0 화면 — 빌드 없는 모듈 하나 (화면 틀과 스타일은 '이어진 시안' 그대로)
// 안전: 사람이 쓴 글은 모두 esc() 를 거쳐 넣어요. 보안 정책(CSP)이 인라인 스크립트를 막아서, 혹시 놓쳐도 스크립트는 돌지 않아요.
/* global ic, icons, TAG, STK, SBUB, STKI, RC, rcard, avatar, office, DOCS, qrSvg */
import { MORE, afterLoad, afterRender, boardClosed, boardColor, buzz, buzzRow, leaveGuard, mb, meMenuMore, meetFilter, meetFilterBar, noticeNew, noticeTools, pastBoards, popCheck, roomTools, searchFilters, spBadge, spStrip, startCard, studyChip, studyLinks, unpost } from './more.js'
const $ = (s) => document.querySelector(s)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const nl = (s) => esc(s).replace(/\n/g, '<br>')
// 이 기기에만 남기는 것 (JSON)
//   저장소를 못 쓰는 브라우저(쿠키를 막았거나 꽉 찼을 때)에서도 화면은 그대로 떠요 · 그때는 이 기기에 남기는 것만 안 남아요
const lsGet = (k) => {
  try { return localStorage.getItem(k) } catch { return null }
}
const lsSet = (k, v) => {
  try { localStorage.setItem(k, v) } catch {}
}
const lsDel = (k) => {
  try { localStorage.removeItem(k) } catch {}
}
const LS = {
  get: (k, d) => {
    try { return JSON.parse(lsGet(k)) ?? d } catch { return d }
  },
  set: (k, v) => lsSet(k, JSON.stringify(v)),
}
// 조사 고르기: 끝 글자에 받침이 있으면 앞 것, 없으면 뒤 것 ('수달이' · '토끼가' · '수달이에요' · '토끼예요')
const josa = (w, withB, noB) => {
  const t = String(w ?? '').replace(/[\s'"’”)\]]+$/, '')
  const c = t.charCodeAt(t.length - 1)
  const b = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 > 0 : /[013678lmnLMN]$/.test(t)
  return `${w}${b ? withB : noB}`
}
const setPath = (o, p, v) => {
  const ks = p.split('.')
  const last = ks.pop()
  ks.reduce((x, k) => (x[k] ??= {}), o)[last] = v
}

// ── 서버와 이야기 ──
// 쓰기마다 고유 표: 서버가 같은 표를 두 번 받으면 처음 대답을 그대로 돌려줘서, 끊겼을 때 다시 보내도 두 번 올라가지 않아요 (2026-12-02)
const idemKey = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`
async function api(path, { method = 'GET', body } = {}, tries = 2, idem = method === 'GET' ? '' : idemKey()) {
  // 오류 문구는 네 가지로: 끊김 · 대답 없음 · 서버 문제 · 그 밖(서버가 알려 준 말)
  // 20초 안에 대답이 없으면 그만 기다려요: 멈춘 요청 하나 때문에 다른 단추까지 안 눌리는 일이 없게 (오래된 브라우저는 시간 제한 없이 예전처럼)
  // 연결이 잠깐 끊기거나 프록시가 502 · 503 · 504 를 주면 두 번까지 다시 해요: 0.3~1초 뒤, 그래도 안 되면 1~2.5초 뒤
  //   (2026-12-02 부하 시험: 수천 명이 같은 순간에 열면 새 연결 몇 개가 끊겨요 · 사람마다 기다리는 시간을 흩어서 한꺼번에 다시 몰리지 않게)
  //   쓰기도 같은 표(x-idem)로 다시 보내서 두 번 올라가지 않아요 · 서버가 '아직 하는 중'(409 busy)이라고 하면 조금 뒤에 다시 물어요
  const retry = () => new Promise((ok) => setTimeout(ok, tries > 1 ? 300 + Math.random() * 700 : 1000 + Math.random() * 1500)).then(() => api(path, { method, body }, tries - 1, idem))
  const r = await fetch(path, { method, credentials: 'same-origin', headers: method === 'GET' ? { accept: 'application/json' } : { 'content-type': 'application/json', 'x-moyeobom': '1', 'x-idem': idem }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout?.(20_000) }).catch((e) => {
    const slow = e?.name === 'TimeoutError'
    if (tries > 0 && !slow && navigator.onLine !== false) return null
    throw Object.assign(new Error(slow ? '서버가 대답이 없어요. 조금 뒤에 다시 해 주세요' : '인터넷 연결이 끊겼어요. 이어지면 다시 해 주세요'), { code: slow ? 'timeout' : 'offline', status: 0 })
  })
  if (!r || (tries > 0 && r.status >= 502 && r.status <= 504)) return retry()
  let data = null
  try { data = await r.json() } catch {}
  if (tries > 0 && r.status === 409 && data?.error === 'busy') return retry() // 같은 표의 처음 요청을 서버가 아직 하는 중
  if (!r.ok) throw Object.assign(new Error(data?.message || (r.status >= 500 ? '서버에 잠깐 문제가 생겼어요. 조금 뒤에 다시 해 주세요' : '잠깐 문제가 생겼어요. 다시 해 주세요')), { code: data?.error, status: r.status, data })
  // 대답은 왔는데 내용을 못 읽은 것(받는 도중에 끊김): 같은 표로 다시 물어요(쓰기도 처음 대답을 돌려받아요) · 그래도 안 되면 끊김으로 알려요
  if (data === null && tries > 0) return retry()
  if (data === null) throw Object.assign(new Error('인터넷 연결이 끊겼어요. 이어지면 다시 해 주세요'), { code: 'offline', status: 0 })
  return data
}
// 화면에 보여 줄 오류 글귀: 서버가 알려 준 말 · 우리가 쓴 우리말만 그대로 보여 주고, 예상 못 한 오류(브라우저의 영어 글귀)는 우리말 한 줄로 바꿔요
const sayErr = (e) => (e && (e.status !== undefined || /[가-힣]/.test(e.message || '')) && e.message) || '잠깐 문제가 생겼어요. 다시 해 주세요'
const POST = (path, body = {}) => api(path, { method: 'POST', body })
const DEL = (path) => api(path, { method: 'DELETE' })
const PUT = (path, body = {}) => api(path, { method: 'PUT', body })

// ── 상태 ──
const S = {
  me: null, config: null, live: 0, unread: 0, notice: null,
  route: { name: '', args: [] }, data: {}, sheet: null, arg: null, toast: '', busy: false, loading: false, err: null,
  draft: { topic: '#공부', tag: '잡담', title: '', body: '' }, view: lsGet('mb-view') || '', ftag: '', reply: null, stab: '전체',
  signup: { step: 1, name: '', login: '', password: '', password2: '', by: '', bm: '', kind: '동물', tag: null, agree: false, recovery: '', saved: false },
  apply: { topic: '', level: '처음 해 보는 사람', sample: '', source: false, safe: false }, cform: null, ed: null, quiz: {}, focus: false,
  login: { login: '', password: '' }, rec: { login: '', code: '', password: '', done: '' },
  form: {}, subject: '수학', repStatus: 'open', memberFilter: '', counts: {},
  theme: lsGet('mb-theme') || 'light', season: null,
  // 넷째 묶음: 글자 크기 · 조용한 시간 · 오늘 띠 접기 · 에듀 집중 모드 · 강의 장 · 공지 돌리기 (이 기기에만)
  mmAll: lsGet('mb-mm') === '1', fs: lsGet('mb-fs') || '', quiet: lsGet('mb-quiet') === '1', stripOff: lsGet('mb-strip') === '0',
  efocus: lsGet('mb-efocus') === '1', step: 0, eduSubj: '전체', notices: [], ni: 0, cmSort: 'old', cmOp: false, nkind: '', offline: !navigator.onLine, undo: null,
}
const isStaff = () => ['staff', 'owner'].includes(S.me?.role) && S.me.status === 'ok' // 쉬는 중인 운영진은 운영실을 못 써요 (서버도 막아요)
const DAYMS = 86_400_000
const W = ['일', '월', '화', '수', '목', '금', '토']
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const dayLabel = (iso) => {
  const d = new Date(`${iso}T12:00:00+09:00`)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${W[d.getUTCDay()]}`
}
const when = (t) => {
  const d = Date.now() - t
  if (d < 60_000) return '방금'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}분`
  if (d < DAYMS) return `${Math.floor(d / 3_600_000)}시간`
  if (d < 2 * DAYMS) return '어제'
  return new Date(t).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' })
}
const until = (t) => new Date(t).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const hm = (m) => {
  m = Math.round(m || 0)
  const h = Math.floor(m / 60)
  const r = m % 60
  return h ? `${h}시간${r ? ` ${r}분` : ''}` : `${r}분`
}
const hm2 = (m) => `${Math.floor((m || 0) / 60)}:${String(Math.round(m || 0) % 60).padStart(2, '0')}`
const clock = (sec) => {
  sec = Math.max(0, Math.floor(sec))
  return `${Math.floor(sec / 3600)}:${String(Math.floor(sec / 60) % 60).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
}
const tagName = (t) => (t ? `${t.mod} ${t.animal}${t.rank ? ` ${t.rank}` : ''}` : '')
// 이름표 그림: 회사원은 office(), 동물 · 빵은 avatar() (모여봄 이름표.js)
const AVS = (px) => (px <= 27 ? 24 : px <= 40 ? 32 : px <= 56 ? 48 : 64) // 이름표 그림은 네 가지 크기로만: 24 · 32 · 48 · 64
const AVU = (a, p0 = 32, px = AVS(p0)) => (a && !a.left && a.animal ? `<span class="av${a.guest ? ' guest' : ''}" style="width:${px}px;height:${px}px">${a.kind === '회사원' ? office(a.animal, a.mod, a.rank) : avatar(a.animal, a.mod)}</span>` : `<span class="av gone" style="width:${px}px;height:${px}px"></span>`)
// 이름표 종류: 만 20세 미만은 동물 · 빵, 만 20세 이상은 회사원까지 세 가지 (서버 tagRule 과 같은 기준) · 칸마다 예시 그림
const TAG_KINDS = (age) => (age >= 20 ? ['동물', '빵', '회사원'] : ['동물', '빵'])
const TAG_EX = { 동물: { kind: '동물', animal: '수달', mod: '책 읽는' }, 빵: { kind: '빵', animal: '소금빵', mod: '음악 듣는' }, 회사원: { kind: '회사원', animal: '고양이', mod: '커피 수혈하는', rank: '대리' } }
const kindSeg = (age, cur, act) => `<div class="seg kinds" role="radiogroup" aria-label="이름표 종류">${TAG_KINDS(age).map((k) => `<span class="${cur === k ? 'on' : ''}" data-act="${act}" data-v="${k}" role="radio" aria-checked="${cur === k}">${AVU(TAG_EX[k], 22)}${k}</span>`).join('')}</div>`
const MEAV = (px) => AVU(S.me?.tag, px)
const ENAME = (a) => (a?.real ? `${esc(a.real)} · ${NAME(a)}` : NAME(a)) // 에듀: 강의자가 켰으면 실명 · 이름표
const NAME = (a) => esc(a?.left ? '떠난 회원' : a?.name || tagName(a))
const PILL = (t, tone = '') => `<span class="kind ${tone}">${esc(t)}</span>`
const KPI = (l, v, s = '', t = '') => `<div class="kpi ${t}"><span>${esc(l)}</span><b>${esc(v)}</b><em>${esc(s)}</em></div>`
const SW = (on, act, v = '') => `<a class="tg${on ? '' : ' off'}" data-act="${act}" data-v="${esc(v)}" role="switch" aria-checked="${on}"></a>`
// 머리줄의 링크 나누기 단추 (# 없는 주소라 메신저 미리보기에 이 쪽 그림이 떠요)
const SHARE = (path) => `<a data-act="share" data-v="${esc(path)}" aria-label="링크 나누기" title="링크 나누기">${ic('share-2')}</a>`
const SUBJ = { 국어: '#9B7BEA', 영어: '#F6C344', 수학: '#4F86F0', 과학: '#2FB5A8', 사회: '#F08A5D', 코딩: '#3FAF6E', 기타: '#9A9CA6' }
const KO = { post: '글', comment: '댓글', answer: '답', lesson: '강의', lq: '강의 질문', chat: '채팅' }
const PRI = ['위험', '성적 · 만남', '개인정보', '괴롭힘', '광고 · 그 밖에', '저작권', '손님 글 확인']
const STATUS = { ok: '쓸 수 있음', suspended: '쉬는 중', banned: '영구히 막힘', left: '떠남' }
const ROLE = { member: '회원', staff: '운영진', owner: '운영 책임자' }
const steps = (n) => `<div class="steps">${['내 정보', '이름표', '복구 코드'].map((t, i) => `<div class="sx ${i + 1 < n ? 'd' : i + 1 === n ? 'c' : ''}"><i>${i + 1 < n ? ic('check') : i + 1}</i>${t}</div>${i < 2 ? '<div class="ln"></div>' : ''}`).join('')}</div>`
const ageFromBirth = (by, bm) => {
  if (!by || !bm) return -1
  const [y, m] = today().split('-').map(Number)
  return y - Number(by) - (m <= Number(bm) ? 1 : 0)
}
// 주소가 둘이에요: '/' = PC 화면 · '/m' = 휴대폰 · 태블릿 화면 (늘 손가락용 틀)
//   기기에 맞는 쪽으로 저절로 넘겨요. 글 주소(#/post/1)는 그대로 따라가서 공유한 링크가 어느 기기에서나 열려요.
//   아이패드는 스스로를 맥이라고 알려서, 이름이 아니라 손가락 입력이 되는지로 알아봐요. 설정에서 직접 고르면(mb-site) 그쪽이 먼저예요.
//   나눔 주소(/post/12 처럼 # 없는 주소)로 들어오면 먼저 같은 화면의 # 주소로 바꿔요 — 서버는 그 주소를 보고 링크 미리보기 그림 · 제목을 골라 줘요
if (!['/', '/m', '/index.html'].includes(location.pathname)) history.replaceState(null, '', `/${location.search}#${location.pathname}`)
const M_ROUTE = location.pathname === '/m'
const touchDev = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)
{
  const want = lsGet('mb-site')
  if (!M_ROUTE && location.pathname === '/' && (want === 'm' || (!want && touchDev()))) location.replace(`/m${location.search}${location.hash}`)
  else if (M_ROUTE && (want === 'pc' || (!want && !touchDev() && matchMedia('(min-width: 900px)').matches))) location.replace(`/${location.search}${location.hash}`)
}
let MODE = M_ROUTE ? 'phone' : matchMedia('(min-width: 900px)').matches ? 'desk' : 'phone'
const night = () => S.theme === 'night' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches)
const suspendedBox = () => (S.me?.status === 'suspended' ? `<div class="note pk mb8">${ic('circle-pause')} ${esc(until(S.me.until))}까지 글 · 댓글을 쓸 수 없어요 · 이유: ${esc(S.me.reason || '이용 규칙')}. 읽기와 공감 스티커는 그대로예요 · <a class="lnk" data-act="appealOpen" data-v="account">다시 봐 달라고 요청</a></div>` : '')
const toneOf = (m) => (/(안 돼요|못 |없어요|문제가|잘못|넣어 주세요|써 주세요|골라 주세요|까지예요|빨라요|필요해요|맞지 않|멈췄어요)/.test(m) ? 'warn' : /(했어요|됐어요|올렸어요|남겼어요|바꿨어요|지웠어요|보냈어요|걸었어요|들어왔어요|저장|복사|붙였어요|이어졌어요|정했어요|넣었어요|뺐어요|옮겼어요|되돌렸어요|열었어요|닫았어요)/.test(m) ? 'ok' : '')
function toast(m, tone = '') {
  S.toast = m
  S.tone = tone
  S.undo = null
  paintToast()
  clearTimeout(toast.t)
  toast.t = setTimeout(() => {
    S.toast = ''
    paintToast()
  }, 2800)
}
// 5초 되돌리기: 지운 것(할 일 · D‑day · 저장 · 구독 · 차단 풀기 · 키워드)을 알림 판의 '되돌리기'로 바로 되살려요
function undoToast(m, fn) {
  S.toast = m
  S.tone = 'ok'
  S.undo = fn
  paintToast()
  clearTimeout(toast.t)
  toast.t = setTimeout(() => {
    S.toast = ''
    S.undo = null
    paintToast()
  }, 5000)
}
function paintToast() {
  const el = $('#toast')
  el.classList.toggle('un', !!(S.undo && S.toast))
  if (S.undo && S.toast) el.innerHTML = `<span>${esc(S.toast)}</span><a data-act="undo" role="button" tabindex="0">되돌리기</a>` // 화면을 다시 그리지 않고 띄울 때도 Tab 으로 닿게 직접 적어요
  else el.textContent = S.toast
  el.dataset.tone = S.toast ? S.tone || toneOf(S.toast) : ''
}
const quietNow = () => S.quiet && (kst().h >= 23 || kst().h < 7) // 알림 조용한 시간: 밤 11시 ~ 아침 7시

// ── 화면 ──
// 휴대폰 아래 탭: PC 위 메뉴와 같은 다섯 개 (회원은 tabsFor 가 '나'를 더해 여섯) · 글쓰기는 떠 있는 단추
const TABS = [['홈', 'house', '#/feed'], ['주제', 'hash', '#/topics'], ['모임', 'users-round', '#/meets'], ['공부방', 'timer', '#/study'], ['에듀', 'book-open', '#/edu']]
const ATABS = [['대시보드', 'layout-dashboard', '#/admin'], ['신고', 'siren', '#/admin/reports'], ['회원', 'users', '#/admin/members'], ['메뉴', 'menu', ''], ['사이트', 'house', '#/feed']] // 메뉴: 운영실 모든 메뉴를 판으로 (휴대폰)
const tabsFor = () => (S.me ? [...TABS, ['나', 'circle-user-round', '#/me']] : TABS) // 휴대폰 아래 탭: 회원은 '나'까지 여섯
const ANAV = () => [
  ['한눈에', [['대시보드', 'layout-dashboard', '#/admin'], ['실시간 현황', 'activity', '#/admin/live'], ['위험 신호', 'radar', '#/admin/risk'], ['통계', 'chart-column', '#/admin/stats'], ['신고 통계', 'chart-pie', '#/admin/reportstats'], ['주간 보고', 'file-chart-column', '#/admin/weekly']]],
  ['처리', [['신고', 'siren', '#/admin/reports', S.counts.reports], ['운영진에게만', 'heart-handshake', '#/admin/messages', S.counts.messages], ['확인 기다림', 'shield-check', '#/admin/pending', S.counts.pending], ['다시 봐 달라는 요청', 'rotate-ccw', '#/admin/appeals', S.counts.appeals], ['에듀 · 강의자', 'graduation-cap', '#/admin/edu', S.counts.edu], ['모임', 'users-round', '#/admin/meets', S.counts.meets], ['사전이 가려 둔 것', 'eye-off', '#/admin/prof'], ['회원이 연 공부방', 'door-open', '#/admin/rooms']]],
  ['관리', [['회원', 'users', '#/admin/members'], ['오늘의 질문 · 공지', 'calendar-days', '#/admin/questions', S.counts.qs], ['소속', 'id-card', '#/admin/orgs'], ['새 사진', 'image', '#/admin/media'], ['특별 게시판', 'sparkles', '#/admin/boards'], ['공지 달력', 'calendar-range', '#/admin/ncal'], ['질문 묶음', 'package', '#/admin/qpack'], ['자주 묻는 것', 'circle-help', '#/admin/faq'], ['낱말 규칙', 'spell-check', '#/admin/words']]],
  ['운영', [['기록', 'history', '#/admin/audit'], ['수사기관 요청', 'scale', '#/admin/law', S.counts.law], ['시스템', 'server', '#/admin/system'], ['운영 안내서', 'book-marked', '#/admin/guide']]],
]
const ATOP = () => `<div class="atop"><span class="logo">운영실</span><span class="sp"></span><span class="xs">${NAME(S.me)} · ${S.me.role === 'owner' ? '운영 책임자' : S.me.guardian ? '청소년 보호 담당' : '운영진'}</span><a class="btn sm gh" href="#/feed">사이트로</a></div>`
// 운영실 시즌 카드: 오늘 띠에 시즌 이름 · D‑day · 모두 합친 공부 시간이 보여요 (사람마다 숫자는 없어요)
const seasonCard = () => {
  const s = S.season
  return `<div class="acard"><div class="ach"><b>시즌 · 모두의 목표</b></div><div class="xs">오늘 띠에 시즌 이름 · D‑day · 모두 합친 공부 시간이 보여요 · 사람마다 숫자는 보여 주지 않아요</div>${s ? `<div class="note bl mt8">${esc(s.name)} · ${esc(s.until)}까지 (${s.left ? `D-${s.left}` : 'D‑day'}) · ${Math.floor(s.mins / 60).toLocaleString()} / ${s.goal.toLocaleString()}시간</div>` : ''}<div class="lbl2">이름</div><input class="in" data-bind="form.sname" value="${esc(S.form.sname ?? s?.name ?? '')}" maxlength="12" placeholder="예: 시험 시즌 · 방학 시즌"><div class="row mt8" style="gap:8px;align-items:flex-end"><div class="f1"><div class="lbl2" style="margin-top:0">끝나는 날</div><input class="in" type="date" data-bind="form.suntil" value="${esc(S.form.suntil ?? s?.until ?? '')}" aria-label="끝나는 날"></div><div class="f1"><div class="lbl2" style="margin-top:0">목표 (시간)</div><input class="in" type="number" inputmode="numeric" min="1" max="100000" data-bind="form.sgoal" value="${esc(S.form.sgoal ?? s?.goal ?? '')}" placeholder="1000" aria-label="목표 시간"></div></div><div class="row mt8"><button class="btn" data-act="aSeason">${s ? '시즌 고치기' : '시즌 열기'}</button>${s ? '<button class="btn gh" data-act="aSeasonOff">시즌 끝내기</button>' : ''}</div><div class="xs mt8">고쳐도 시작한 날은 그대로예요 · 새로 세려면 끝낸 뒤 다시 열어요</div></div>`
}
// ── 커뮤니티 조각: 말머리 색 · 새 글(1시간) N · 목록 한 줄 · 카드 · 공지 줄 · 이번 주 모여봄 · 불러오는 동안 뼈대 ──
const TAGC = { 잡담: '#6B7280', 질문: '#3A6FD8', 정보: '#2F9A5E', 후기: '#B07D00', 인증: '#E2487B', 투표: '#7B5BD6', 공지: '#1F1D24' }
const isNew = (t) => Date.now() - t < 3_600_000
const stickerSum = (r) => Object.values(r || {}).reduce((x, y) => x + y, 0)
const TG = (t) => `<span class="mh" style="--tg:${TAGC[t || '잡담'] || TAGC.잡담}">${esc(t || '잡담')}</span>`
const postRow = (p, board, hl) => `<a class="row2${p.hidden ? ' hid' : ''}${readCls(p)}" href="#/post/${p.id}"><div class="l1">${TG(p.tag)}${p.answered ? '<span class="slv">해결</span>' : ''}<b class="ttl">${hl ? hlq(p.title, hl) : esc(p.title)}</b>${p.images?.length ? `<span class="rimg" aria-label="사진 있음">${ic('image')}</span>` : ''}${p.comments ? `<em class="cc">[${p.comments}]</em>` : ''}${newCm(p)}${isNew(p.createdAt) ? '<i class="nw">N</i>' : ''}</div>${hl && snipOf(p.body, hl) ? `<div class="l3">${snipOf(p.body, hl)}</div>` : ''}<div class="l2">${board ? '' : `<span class="bt" style="--tc:${TCOLOR(p.topic)}">${esc(p.topic)}</span>`}<span class="c-au">${AVU(p.author, 18)}<span class="ell">${NAME(p.author)}</span>${WHO(p.author)}</span><span class="c-tm">${when(p.createdAt)}${p.editedAt ? ' · 고침' : ''}</span><span class="c-vw">조회 ${p.views || 0}</span>${stickerSum(p.reactions) ? `<span class="c-lk">공감 ${stickerSum(p.reactions)}</span>` : ''}</div>${p.hidden ? `<div class="xs" style="color:#C2306A">숨겨졌어요 · ${esc(p.hiddenReason || '')} (나에게만 보여요)</div>` : ''}</a>`
const pinRow = (p) => `<a class="row2 pinned" href="#/post/${p.id}"><div class="l1"><span class="mh" style="--tg:${TAGC.공지}">${ic('pin')} 공지</span><b class="ttl">${esc(p.title)}</b>${p.comments ? `<em class="cc">[${p.comments}]</em>` : ''}</div></a>`
const postCard = (p) => `<a class="post card${p.hidden ? ' hid' : ''}${readCls(p)}" href="#/post/${p.id}"><div class="row">${AVU(p.author, 30)}<b class="t">${NAME(p.author)}</b>${WHO(p.author)}<span class="xs">${when(p.createdAt)}${p.editedAt ? ' · 고침' : ''}</span><span class="sp">${TAG(p.topic)}</span></div><b class="pt">${TG(p.tag)} ${esc(p.title)}${isNew(p.createdAt) ? ' <i class="nw">N</i>' : ''}</b>${p.images?.length ? `<img class="cthumb" src="/media/${p.images[0]}_s.jpg" alt="" loading="lazy">` : ''}<div class="pv">${esc(plain(p.body))}</div>${p.hidden ? `<div class="xs" style="color:#C2306A">숨겨졌어요 · ${esc(p.hiddenReason || '')} (나에게만 보여요)</div>` : ''}<div class="meta">${Object.entries(p.reactions || {}).map(([k, n]) => `<span>${STKI(k)} ${n}</span>`).join('')}<span class="sp">${ic('eye')} ${p.views || 0}</span><span>${ic('message-circle')} ${p.comments}${newCm(p)}</span></div></a>`
// 찾은 말 형광펜: 사람이 쓴 글은 조각마다 esc() 를 거쳐요
const hlq = (raw, q) => {
  const s = String(raw ?? '')
  if (!q) return esc(s)
  let out = ''
  let last = 0
  for (const m of s.matchAll(new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'))) {
    out += `${esc(s.slice(last, m.index))}<mark class="qhl">${esc(m[0])}</mark>`
    last = m.index + m[0].length
  }
  return out + esc(s.slice(last))
}
const snipOf = (body, q) => {
  const s = plain(body).replace(/\s+/g, ' ')
  const i = s.toLowerCase().indexOf(String(q).toLowerCase())
  if (i < 0) return ''
  const a = Math.max(0, i - 24)
  const z = i + q.length + 40
  return `${a ? '…' : ''}${hlq(s.slice(a, z), q)}${z < s.length ? '…' : ''}`
}
const weekCard = (w) => `<div class="week2"><div class="row"><b>이번 주 모여봄</b><span class="xs sp">지난 7일 · 모두 합친 수</span></div><div class="wk2">${[['이야기', w.posts, 'messages-square'], ['질문 답', w.answers, 'message-circle'], ['같이 공부', hm(w.studyMins), 'timer'], ['새 친구', `${w.newMembers}명`, 'user-plus']].map(([l, v, i]) => `<div>${ic(i)}<b>${esc(v)}</b><span>${l}</span></div>`).join('')}</div></div>`
const SKEL = `<div class="pad"><div class="sk" style="height:30px;width:38%"></div><div class="sk mt12" style="height:40px"></div><div class="sk mt12" style="height:118px"></div>${'<div class="sk mt8" style="height:58px"></div>'.repeat(5)}</div>`
// 화면별 뼈대: 불러오는 동안 그 화면 모양대로
const SKB = (h, cls = '') => `<div class="sk${cls ? ` ${cls}` : ''}" style="height:${h}px"></div>`
const SKN = (n, h, cls) => Array.from({ length: n }, () => SKB(h, cls)).join('')
const SKT = '<div class="sk" style="height:30px;width:28%"></div>'
const SKELS = {
  feed: `<div class="pad">${SKB(120, 'r16')}${SKB(40, 'mt12')}${SKN(6, 58, 'mt8')}</div>`,
  post: `<div class="pad"><div class="sk" style="height:20px;width:24%"></div><div class="sk mt12" style="height:32px;width:78%"></div>${SKB(36, 'mt12')}${SKB(180, 'mt12')}${SKN(3, 54, 'mt8')}</div>`,
  edu: `<div class="pad">${SKT}${SKB(160, 'mt12 r20')}<div class="skg mt16">${SKN(4, 210, 'r16')}</div></div>`,
  course: `<div class="pad">${SKB(150, 'r20')}${SKN(5, 56, 'mt8')}</div>`,
  lesson: `<div class="pad"><div class="sk" style="height:30px;width:52%"></div>${SKB(440, 'mt12 r20')}</div>`,
  study: `<div class="pad">${SKT}${SKB(230, 'mt12 r16')}${SKB(46, 'mt12')}${SKB(150, 'mt12 r16')}</div>`,
  meets: `<div class="pad">${SKT}<div class="skg mt16">${SKN(4, 150, 'r16')}</div></div>`,
  me: `<div class="pad">${SKB(230, 'r16')}${SKB(150, 'mt12 r16')}${SKN(4, 46, 'mt8')}</div>`,
  noti: `<div class="pad">${SKT}${SKN(7, 56, 'mt8')}</div>`,
}
// ── 소속 · 손님 표시 ──
const WHO = (a) => `${a?.guest ? '<span class="gstb">손님</span>' : ''}${a?.org ? `<span class="orgb">${esc(a.org)}</span>` : ''}`
// ── 글 꾸미기: 사람이 쓴 글은 esc() 를 먼저 거치고, 정해진 태그만 넣어요 (링크 · 그림 태그는 만들지 않아요) ──
const inl = (s) => s.replace(/`([^`\n]+)`/g, '<code class="ic2">$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/~~([^~\n]+)~~/g, '<s>$1</s>').replace(/==([^=\n]+)==/g, '<span class="hl-y">$1</span>')
function rich(src) {
  const out = []
  let list = ''
  let code = null
  const close = () => {
    if (list) out.push(`</${list}>`)
    list = ''
  }
  for (const line of esc(src).split('\n')) {
    if (code) {
      if (line.trim() === '```') {
        out.push(`<pre class="mdpre">${code.join('\n')}</pre>`)
        code = null
      } else code.push(line)
      continue
    }
    if (line.trim().startsWith('```')) {
      close()
      code = []
      continue
    }
    const li = /^(?:[-•] |(\d{1,2})\. )(.*)$/.exec(line)
    if (li) {
      const k = li[1] ? 'ol' : 'ul'
      if (list !== k) {
        close()
        out.push(`<${k}>`)
        list = k
      }
      out.push(`<li>${inl(li[2])}</li>`)
      continue
    }
    close()
    if (line.startsWith('## ')) out.push(`<h2>${inl(line.slice(3))}</h2>`) // 글 제목(h1) 바로 아래 단계 — h3 이면 제목 순서가 한 단계 건너뛰어요 (12-04)
    else if (line.startsWith('&gt; ') || line === '&gt;') out.push(`<blockquote>${inl(line.slice(5))}</blockquote>`)
    else if (/^-{3,}$/.test(line.trim())) out.push('<hr>')
    else out.push(line.trim() ? `<p>${inl(line)}</p>` : '<p class="gap"></p>')
  }
  close()
  if (code) out.push(`<pre class="mdpre">${code.join('\n')}</pre>`)
  return out.join('')
}
const plain = (s) => String(s || '').replace(/^(?:## |> |[-•] |\d{1,2}\. |```.*$)/gm, '').replace(/\*\*|~~|==|`/g, '')
const FMT = [
  { k: 'bold', l: '굵게', a: '**', b: '**' }, { k: 'strikethrough', l: '취소선', a: '~~', b: '~~' }, { k: 'highlighter', l: '형광펜', a: '==', b: '==' }, { k: 'code', l: '코드', a: '`', b: '`' },
  { k: 'heading', l: '제목', a: '## ', line: true }, { k: 'list', l: '목록', a: '- ', line: true }, { k: 'list-ordered', l: '번호 목록', a: '1. ', line: true }, { k: 'quote', l: '인용', a: '> ', line: true },
]
const slashList = () => {
  const extra = S.me && !S.draft.id && !S.draft.gid
  return [
    ...FMT.filter((f) => f.line), { k: 'square-code', l: '코드 묶음', a: '```\n', b: '\n```' }, { k: 'minus', l: '구분선', a: '---\n', b: '' }, ...FMT.filter((f) => !f.line),
    ...(extra && !S.draft.poll ? [{ k: 'vote', l: '투표 넣기', go: 'pollOn' }] : []),
    ...(extra && S.config.uploads && (S.draft.images || []).length < 4 ? [{ k: 'image', l: '사진 넣기', go: 'img' }] : []),
  ]
}
const bodyTa = () => document.querySelector('textarea[data-bind="draft.body"]')
function fmtApply(ta, f) {
  const { selectionStart: a, selectionEnd: z, value: v } = ta
  let next
  let s0
  let s1
  if (f.line) {
    const ls = a ? v.lastIndexOf('\n', a - 1) + 1 : 0
    const block = v.slice(ls, z).split('\n').map((l, i) => (f.a === '1. ' ? `${i + 1}. ` : f.a) + l).join('\n')
    next = v.slice(0, ls) + block + v.slice(z)
    ;[s0, s1] = a === z ? [a + f.a.length, a + f.a.length] : [ls, ls + block.length]
  } else {
    const sel = v.slice(a, z)
    next = v.slice(0, a) + f.a + sel + (f.b || '') + v.slice(z)
    s0 = a + f.a.length
    s1 = s0 + sel.length
  }
  if (next.length > 2000) return toast('글은 2000자까지예요')
  ta.value = next
  S.draft.body = next
  ta.focus()
  ta.setSelectionRange(s0, s1)
}
// 줄 맨 앞에서 '/' 를 누르면 꾸미기 메뉴 (다시 그리지 않고 그 자리에만 붙여요 · 쓰던 커서가 그대로예요)
function slashCheck(ta) {
  const m = /(?:^|\n)\/([^\s/]{0,8})$/.exec(ta.value.slice(0, ta.selectionStart))
  let box = ta.parentElement.querySelector('.slash')
  const items = m ? slashList().filter((f) => !m[1] || f.l.includes(m[1]) || f.k.includes(m[1])) : []
  if (!items.length) {
    box?.remove()
    S.slash = null
    return
  }
  if (!box) {
    ta.insertAdjacentHTML('afterend', '<div class="slash" role="listbox" aria-label="꾸미기"></div>')
    box = ta.nextElementSibling
  }
  const i = Math.min(S.slash?.i || 0, items.length - 1)
  S.slash = { at: ta.selectionStart - m[1].length - 1, q: m[1], items, i }
  box.innerHTML = `<div class="xs">꾸미기 · ↑↓ 로 고르고 Enter</div>${items.map((f, k) => `<a class="${k === i ? 'on' : ''}" data-act="slashPick" data-v="${k}" role="option" aria-selected="${k === i}">${ic(f.k)}<span>${f.l}</span>${f.a ? `<kbd>${esc(f.a.replace('\n', ''))}</kbd>` : ''}</a>`).join('')}`
  icons()
}
// ── 투표 ──
const after = (t) => {
  const d = t - Date.now()
  return d < 3_600_000 ? '곧' : d < DAYMS ? `${Math.floor(d / 3_600_000)}시간 뒤` : `${Math.round(d / DAYMS)}일 뒤`
}
function pollView(pl, pid) {
  const show = pl.counts !== null
  const can = !!S.me && !pl.closed && S.me.status !== 'suspended'
  return `<div class="poll"><div class="row"><b>${ic('vote')} 투표</b><span class="xs sp">${show ? `${pl.total}명 참여 · ` : ''}${pl.closed ? '끝났어요' : `${after(pl.closesAt)} 끝나요`}</span></div>${pl.options.map((o, i) => {
    const n = show ? pl.counts[i] : 0
    const pct = show && pl.total ? Math.round((n / pl.total) * 100) : 0
    return `<${can ? `a data-act="vote" data-v="${pid}|${i}"` : 'div'} class="popt${pl.mine === i ? ' on' : ''}${show ? ' res' : ''}" style="--w:${pct}%"><span class="f1">${pl.mine === i ? `${ic('check')} ` : ''}${esc(o)}</span>${show ? `<b>${pct}%</b><span class="xs">${n}명</span>` : ''}</${can ? 'a' : 'div'}>`
  }).join('')}<div class="xs mt8">${!S.me ? '가입하면 투표할 수 있어요' : pl.closed ? '투표가 끝났어요' : show ? '다른 보기를 누르면 바꿀 수 있어요' : '고르면 결과가 보여요'} · 누가 무엇을 골랐는지는 보여 주지 않아요</div></div>`
}
// ── 사진: 기기에서 1600px 아래로 줄여 JPG 로 다시 만든 뒤 올려요 (위치 같은 숨은 정보는 서버에서도 한 번 더 지워요) ──
async function shrink(file, max = 1600, q = 0.86) {
  const bm = await createImageBitmap(file)
  const k = Math.min(1, max / Math.max(bm.width, bm.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(bm.width * k))
  c.height = Math.max(1, Math.round(bm.height * k))
  c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height)
  bm.close?.()
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('사진을 바꾸지 못했어요'))), 'image/jpeg', q))
}
async function uploadImages(input) {
  const d = S.draft
  d.images ||= []
  const files = [...input.files].slice(0, 4 - d.images.length)
  input.value = ''
  if (!files.length) return toast('사진은 글 하나에 4장까지예요')
  S.upl = true
  render()
  try {
    for (const [fi, f] of files.entries()) {
      if (!f.type.startsWith('image/')) throw new Error('사진 파일만 올릴 수 있어요')
      if (files.length > 1) toast(`사진 ${fi + 1} / ${files.length} 올리는 중…`) // 여러 장이면 몇 번째인지
      const r = await fetch('/api/media', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg', 'x-moyeobom': '1' }, body: await shrink(f), signal: AbortSignal.timeout?.(60_000) }).catch((e) => { throw new Error(e?.name === 'TimeoutError' ? '사진 올리기가 너무 오래 걸려요. 다시 해 주세요' : '인터넷 연결이 끊겼어요. 이어지면 다시 올려 주세요') })
      const data = await r.json().catch(() => null)
      if (!r.ok) throw new Error(data?.message || '사진을 올리지 못했어요')
      d.images.push(data.id)
      // 목록용 작은 판(480px): 못 올려도 원본으로 보여요
      const small = await shrink(f, 480, 0.8).catch(() => null)
      if (small) await fetch(`/api/media/${data.id}/thumb`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg', 'x-moyeobom': '1' }, body: small }).catch(() => {})
    }
    toast('사진을 붙였어요 · 위치 같은 숨은 정보는 지웠어요')
  } catch (e) {
    toast(e instanceof DOMException ? '이 사진은 열 수 없어요 · JPG · PNG 로 다시 골라 주세요' : e.message || '사진을 올리지 못했어요')
  } finally {
    S.upl = false
    render()
  }
}
// ── 공부방 이름 · 모임 ──
const roomHead = (r) => {
  const [i, c, t] = r.id === 'all' ? ['users', '#E2487B', '누구나 · 늘 열려 있어요'] : r.id === 'exam' ? ['calendar-days', '#4F86F0', '시험 기간에 같이 · 누구나'] : r.user ? [r.private ? 'lock' : 'door-open', r.private ? '#6B7280' : '#7B5BD6', `${r.private ? '비공개 · 초대 코드로 들어온 사람만' : r.mine ? '누구나 · 내가 연 방' : '누구나 · 회원이 연 방'}${r.intro ? ` · ${esc(r.intro)}` : ''}`] : ['users-round', '#2F9A5E', '모임 사람만']
  return `<span class="rc" style="background:${c}">${ic(i)}</span><div class="f1"><b class="h3">${esc(r.name)}</b><div class="xs">${t}</div></div>`
}
const ROLEM = { leader: '대표', sub: '부대표', member: '모임 사람' }
const MICO = (m, big) => `<span class="mico${m.locked ? ' lk' : ''}${big ? ' big' : ''}">${ic(m.locked ? 'lock' : 'users-round')}</span>`
const MEET_PAGE = 30
const meetCard = (m) =>`<a class="mcard" href="#/meet/${m.id}"><div class="mct">${MICO(m, true)}<div class="f1 mcw"><div class="mcn"><b>${esc(m.name)}</b>${m.locked ? `<span class="mh" style="--tg:#6A4BC4">${ic('lock')} 잠김</span>` : ''}${m.adult ? '<span class="mh" style="--tg:#C2306A">19+</span>' : ''}${m.myRole ? `<span class="mh" style="--tg:#2F9A5E">${ROLEM[m.myRole]}</span>` : m.myStatus === 'wait' ? '<span class="mh" style="--tg:#B07D00">신청 중</span>' : ''}${m.status === 'wait' ? '<span class="mh" style="--tg:#B07D00">운영진 확인 중</span>' : m.status === 'no' ? '<span class="mh" style="--tg:#C2306A">열지 않기로 했어요</span>' : ''}</div><p class="mci">${esc(m.intro || (m.locked ? '들어간 사람끼리 이야기해요' : '누구나 읽을 수 있어요'))}</p>${m.status === 'no' && m.reason ? `<p class="mci" style="color:#C2306A">이유: ${esc(m.reason)}</p>` : ''}${m.lastTitle ? `<p class="mclast">${ic('message-square')}<span class="ell">${esc(m.lastTitle)}</span></p>` : ''}</div></div><div class="mcs"><span>${ic('users')} ${m.members}명</span><span>${ic('messages-square')} 이야기 ${m.posts}</span>${m.study ? `<span>${ic('timer')} 공부방</span>` : ''}<span class="sp">${m.last ? when(m.last) : '아직 조용해요'}</span></div></a>`
const meetLine = (m) => `<a class="row2 mline" href="#/meet/${m.id}"><div class="l1">${MICO(m)}<b class="ttl">${esc(m.name)}</b>${m.adult ? '<span class="mh" style="--tg:#C2306A">19+</span>' : ''}${m.myRole ? `<span class="mh" style="--tg:#2F9A5E">${ROLEM[m.myRole]}</span>` : m.myStatus === 'wait' ? '<span class="mh" style="--tg:#B07D00">신청 중</span>' : ''}${m.status === 'wait' ? '<span class="mh" style="--tg:#B07D00">운영진 확인 중</span>' : m.status === 'no' ? '<span class="mh" style="--tg:#C2306A">열지 않기로 했어요</span>' : ''}</div><div class="l2"><span class="ell">${esc(m.intro || (m.locked ? '들어간 사람끼리 이야기해요' : '누구나 읽을 수 있어요'))}</span></div><div class="l2"><span>${ic('users')} ${m.members}명</span><span>이야기 ${m.posts}</span>${m.study ? `<span>${ic('timer')} 공부방</span>` : ''}<span class="sp">${when(m.last)}</span></div>${m.status === 'no' && m.reason ? `<div class="xs" style="color:#C2306A">이유: ${esc(m.reason)}</div>` : ''}</a>`
const stickerRow = (type, id, counts, mine) => `<div class="stks">${STK.map((s) => `<a class="stk${mine === s.k ? ' on' : ''}" data-act="react" data-v="${type}|${id}|${s.k}">${SBUB(s, mine === s.k)} ${s.k}${counts[s.k] ? ` ${counts[s.k]}` : ''}</a>`).join('')}</div>`
const GUEST_RAIL = `<h3>모여봄은</h3><div class="t" style="line-height:1.9">${ic('check')} 실명은 잠가 두고 동물 이름표로<br>${ic('check')} 매일 오늘의 질문에 한 줄<br>${ic('check')} 1:1 쪽지 없음 · 신고는 24시간 안에<br>${ic('check')} 이메일 · 전화번호를 받지 않아요</div><a class="btn wide mt12" data-sheet="join">가입하고 함께하기</a><a class="btn wide gh mt8" href="#/login">로그인</a><h4 class="mt24">안전 도움</h4><div class="note pk">힘들 땐 1388 청소년 상담 · 109 자살 예방 상담 · 24시간</div>`
// ── 에듀: 읽은 곳 · 필기는 이 기기에만 저장해요 (처리방침 8번) ──
const CC = { 국어: '#8A63D2', 영어: '#3A6FD8', 수학: '#3D6FE0', 과학: '#1F9C90', 사회: '#D9733F', 코딩: '#2F9A5E', 그림: '#7B5BD6', 음악: '#D63B6E', 운동: '#2E8B57', 기타: '#6B6D78' }
const eduRead = () => {
  try { return JSON.parse(lsGet('mb-edu')) || {} } catch { return {} }
}
function markRead(courseId, lessonId, all = [], title = '') {
  const r = eduRead()
  const c = (r[courseId] ||= { read: [], last: 0 })
  if (!c.read.includes(lessonId)) c.read.push(lessonId)
  c.last = lessonId
  c.at = Date.now()
  lsSet('mb-edu', JSON.stringify(r))
  // 완주 기록: 올라온 강을 모두 열어 봤으면 한 번 남겨요 (이 기기에만)
  const done = LS.get('mb-edu-done', {})
  if (!all.length || done[courseId] || !all.every((id) => c.read.includes(id))) return false
  done[courseId] = { title, n: all.length, at: Date.now() }
  LS.set('mb-edu-done', done)
  return true
}
const memoOf = (courseId) => lsGet(`mb-memo-${courseId}`) || ''
// 강의 진도: 들은 강 · 다음 강 · 몇 % · 모두 몇 분 (이 기기 기록)
const eduProg = (c) => {
  const rd = eduRead()[c.id]?.read || []
  const read = c.lessons.filter((l) => rd.includes(l.id)).length
  const next = c.lessons.find((l) => !rd.includes(l.id)) || c.lessons[0]
  return { read, next, idx: Math.max(0, c.lessons.indexOf(next)), pct: Math.round((read / Math.max(1, c.lessons.length)) * 100), mins: c.lessons.reduce((m, l) => m + (l.minutes || 0), 0) }
}
// 1안 강의실 카드: 과목 색 표지 · 강 수와 시간 · 누구를 위한 강의 · 강의자 · 진도
const courseCard = (c) => {
  const g = eduProg(c)
  const done = !!LS.get('mb-edu-done', {})[c.id]
  return `<a class="ecard" style="--cc:${CC[c.subject] || CC.기타}" href="#/course/${c.id}"><div class="eth"><span class="s">${esc(c.subject)}</span><b>${esc(c.title)}</b><span class="tm">${c.lessons.length}강${g.mins ? ` · ${g.mins}분` : ''}</span></div><div class="ecb"><div class="row" style="gap:8px;flex-wrap:wrap"><span class="lvp">${esc(c.level)}</span>${done ? `<span class="lvp ok">${ic('trophy')} 다 들음</span>` : ''}</div><div class="by">${AVU(c.author, 18)}<span class="ell">${NAME(c.author)}</span></div><div class="pr"><span class="mini"><i style="width:${g.pct}%"></i></span><span class="tn">${g.read} / ${c.lessons.length}강</span></div></div></a>`
}
// 강의 한 장씩: 글 바로 뒤의 코드는 같은 장에 붙여요 (글 · 코드 / 핵심 / 확인 문제가 한 장씩)
function stepsOf(blocks) {
  const out = []
  blocks.forEach((b, i) => {
    const last = out.at(-1)
    if (b.t === 'code' && last?.length === 1 && blocks[last[0]].t === 'text') last.push(i)
    else out.push([i])
  })
  return out.length ? out : [[]]
}
const STEPK = { text: '설명', code: '코드', key: '핵심', quiz: '확인 문제' }
// 집중 모드 타이머: 25분 · 이 화면에서만 (서버에 남기지 않아요)
const EF_MS = 25 * 60_000
function efTime() {
  const e = S.eft || { at: 0, acc: 0 }
  const el = Math.min(EF_MS, e.acc + (e.at ? Date.now() - e.at : 0))
  const left = Math.ceil((EF_MS - el) / 1000)
  return { el, left, pct: Math.round((el / EF_MS) * 100), text: `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`, label: e.at ? '집중하는 중' : el >= EF_MS ? '25분 끝 · 쉬어요' : el ? '잠깐 멈춤' : '집중 · 25분' }
}
const seatsLight = (people) => `<div class="seats">${Array.from({ length: Math.max(6, Math.ceil(people.length / 6) * 6) }, (_, i) => {
  const p = people[i]
  const no = `${'ABCDEFGH'[Math.floor(i / 6)]}${(i % 6) + 1}`
  return p ? `<div class="seat on${p.me ? ' me' : ''}">${AVU(p, 30)}<span>${p.me ? '나' : no}</span></div>` : `<div class="seat free"><span>${no} 빈자리</span></div>`
}).join('')}</div>`
// 강의 글: `코드` · ==형광펜== · 빈 줄로 문단
const md = (s) => esc(s).replace(/`([^`\n]+)`/g, '<code class="ic2">$1</code>').replace(/==([^=\n]+)==/g, '<span class="hl-y">$1</span>')
function blockView(b, i, lid) {
  if (b.t === 'text') return String(b.text || '').split(/\n{2,}/).map((x) => `<p>${md(x).replace(/\n/g, '<br>')}</p>`).join('')
  if (b.t === 'key') return `<div class="key"><b>핵심</b>${md(b.text)}</div>`
  if (b.t === 'code') return `<div class="ed"><div class="edh">${ic('file-code')} ${esc(b.name || '코드')}<a class="sp" data-act="copyCode" data-v="${esc(b.code)}">${ic('copy')} 복사</a></div><pre>${String(b.code || '').split('\n').map((ln, k) => `<i>${k + 1}</i>${esc(ln)}`).join('\n')}</pre></div>`
  if (b.t === 'quiz') {
    const key = `${lid}:${i}`
    const got = S.quiz[key]
    return `<div class="quiz2"><div class="row"><b>확인 문제</b><span class="xs sp">${got === undefined ? '골라 봐요' : got === b.answer ? '정답!' : '아쉬워요'}</span></div><div class="mt4">${md(b.q)}</div>${(b.options || []).map((o, k) => `<a class="opt${got !== undefined && k === b.answer ? ' ok' : ''}${got === k && k !== b.answer ? ' no' : ''}" data-act="quiz" data-v="${key}|${k}">${esc(o)}${got !== undefined && k === b.answer ? `<span class="sp row" style="gap:4px">${ic('check')} 정답</span>` : ''}</a>`).join('')}${got !== undefined && b.why ? `<div class="xs mt8">해설 · ${esc(b.why)}</div>` : ''}</div>`
  }
  return ''
}
function blockEdit(b, i) {
  const p = `ed.blocks.${i}`
  if (b.t === 'text') return `<textarea class="in" rows="4" data-bind="${p}.text" maxlength="1500" placeholder="설명을 써요 · 빈 줄로 문단을 나눠요">${esc(b.text)}</textarea>`
  if (b.t === 'key') return `<input class="in" data-bind="${p}.text" value="${esc(b.text)}" maxlength="300" placeholder="한 줄로 핵심 (예: 끝 숫자는 빼고 세요)">`
  if (b.t === 'code') return `<input class="in" data-bind="${p}.name" value="${esc(b.name)}" maxlength="40" placeholder="파일 이름 (예: loop.py)" autocapitalize="off" spellcheck="false"><textarea class="in mono mt4" rows="5" data-bind="${p}.code" maxlength="3000" spellcheck="false" autocapitalize="off" placeholder="코드">${esc(b.code)}</textarea>`
  return `<input class="in" data-bind="${p}.q" value="${esc(b.q)}" maxlength="200" placeholder="질문 (예: range(1, 6) 은 몇까지?)">${b.options.map((o, k) => `<div class="row mt4"><a class="chip${b.answer === k ? ' on' : ''}" data-act="edAns" data-v="${i}|${k}" style="margin:0;min-width:72px;justify-content:center">${b.answer === k ? `${ic('check')} 정답` : '정답?'}</a><input class="in f1" data-bind="${p}.options.${k}" value="${esc(o)}" maxlength="80" placeholder="보기 ${k + 1}"><a data-act="edOptDel" data-v="${i}|${k}" aria-label="보기 빼기">${ic('x')}</a></div>`).join('')}${b.options.length < 5 ? `<a class="xs lnk mt4" style="display:inline-block" data-act="edOptAdd" data-v="${i}">+ 보기 더하기</a>` : ''}<input class="in mt4" data-bind="${p}.why" value="${esc(b.why || '')}" maxlength="300" placeholder="해설 (답을 고르면 보여요)">`
}
const courseForm = (f) => `<input class="in" data-bind="cform.title" value="${esc(f.title)}" maxlength="40" placeholder="강의 이름 (예: 처음 하는 파이썬)">
  <div class="lbl2">과목</div><div class="chips wrap" style="margin:0">${S.config.eduSubjects.map((s) => `<a class="chip${f.subject === s ? ' on' : ''}" data-act="pick" data-v="cform.subject|${esc(s)}">${esc(s)}</a>`).join('')}</div>
  <div class="lbl2">누구를 위한 강의인가요?</div><div class="chips wrap" style="margin:0">${S.config.levels.map((s) => `<a class="chip${f.level === s ? ' on' : ''}" data-act="pick" data-v="cform.level|${esc(s)}">${esc(s)}</a>`).join('')}</div>
  <div class="lbl2">한 줄 소개</div><input class="in" data-bind="cform.intro" value="${esc(f.intro)}" maxlength="200" placeholder="예: 설치부터 작은 게임까지">
  <div class="lbl2">먼저 들으면 좋은 강의 <span class="xs">고르지 않아도 돼요 · 강의 첫 화면에 보여요</span></div>${prevSel(f)}
  <button class="btn wide mt16" data-act="courseSave">${f.id ? '강의 정보 저장' : '강의 만들기'}</button>`
const prevSel = (f) => `<select class="in" data-bind="cform.prevId" aria-label="먼저 들으면 좋은 강의"><option value="">없음</option>${(S.data.edu?.courses || []).filter((c) => c.id !== f.id).map((c) => `<option value="${c.id}"${String(f.prevId || '') === String(c.id) ? ' selected' : ''}>${esc(c.title)} · ${esc(c.subject)}</option>`).join('')}</select>`

// ── 강의 쓰기 작업대 (1안 · 12-04 '강의자 화면은 1번 안으로 통일') ──
// PC · 태블릿(700px~)은 차례 | 쓰기 | 읽는 사람 화면, 휴대폰(700px 아래)은 예전 한 칸 그대로예요.
// 칸 수는 CSS 가 폭으로 정해요: PC 1200px~ 세 칸 · 그 아래 PC 와 태블릿 가로는 두 칸(차례는 서랍) · 1000px 아래는 한 칸(쓰기 ↔ 미리 보기)
const lwWide = () => MODE === 'desk' || innerWidth >= 700
const SJI = { 국어: 'book-text', 영어: 'languages', 수학: 'sigma', 과학: 'flask-conical', 사회: 'landmark', 코딩: 'code-xml', 그림: 'palette', 음악: 'music', 운동: 'dumbbell', 기타: 'lightbulb' }
const BTY = { text: ['글', 'text', '#4B5160'], code: ['코드', 'file-code', '#2E62C9'], key: ['핵심', 'star', '#8A6200'], quiz: ['확인 문제', 'circle-help', '#7B5BD6'] }
const kday = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(t)
const mmdd = (t) => kday(t).slice(5).replace('-', '/')
const lwAt = (t) => `${kday(t) === today() ? '' : `${mmdd(t)} `}${new Date(t).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`
const lwEdited = (t) => (!t ? '' : kday(t) === today() ? '오늘 고침' : kday(t) === kday(Date.now() - 86_400_000) ? '어제 고침' : `${mmdd(t)} 고침`)
const lwSj = (s) => `<span class="sj">${ic(SJI[s] || 'book-open')}${esc(s)}</span>`
const lwChips = (f, k, list, label) => `<div class="chips wrap" role="radiogroup" aria-label="${label}">${list.map((s) => `<a class="chip${f[k] === s ? ' on' : ''}" data-act="pick" data-v="cform.${k}|${esc(s)}" role="radio" aria-checked="${f[k] === s}">${esc(s)}</a>`).join('')}</div>`
const lwHead = (o) => `<header class="lwh"><a class="ib" href="${o.back}" aria-label="${o.backLabel}">${ic('arrow-left')}</a>${o.toc ? `<a class="ib lwtocb" data-sheet="ltoc" aria-label="차례 열기">${ic('list')}</a>` : ''}<div class="lwtt"><small>${o.small}</small><h1>${o.title}</h1></div><span class="sp"></span>${o.right || ''}</header>` // .tt 는 시간표 격자 이름이라 .lwtt · 쪽 제목은 머리 줄 h1 하나
const lwGrip = (l, k) => `<a class="gr" data-lgrip role="button" tabindex="0" aria-label="${k + 1}강 ${esc(l.title)} 차례 옮기기 · 끌거나 위 아래 화살표" title="끌어서 차례 바꾸기">${ic('grip-vertical')}</a>`
const lwN = () => (S.ed.id ? S.data.ce.lessons.findIndex((x) => x.id === S.ed.id) + 1 : S.data.ce.lessons.length + 1)
// 차례 칸 (PC 왼쪽 · 태블릿은 서랍): sel = 고르는 강 id · 'new'(새 강) · 0(강의 정보)
function lwToc(sel) {
  const { course: c, lessons: ls } = S.data.ce
  const okN = ls.filter((l) => l.open && !l.hidden).length
  const wait = ls.reduce((n, l) => n + (l.wait || 0), 0)
  const row = (l, k) => {
    const now = sel === l.id
    const ok = l.open && !l.hidden
    return `<div class="lrow${now ? ' now' : ok ? ' done' : ''}" data-lid="${l.id}"><a href="#/lecture/${c.id}/${l.id}"${now ? ' aria-current="page"' : ''}><span class="no">${ok && !now ? ic('check') : k + 1}</span><span class="t">${esc(l.title)}</span>${l.hidden ? '<span class="st hid">숨겨짐</span>' : ok ? '' : '<span class="st">쓰는 중</span>'}</a>${ls.length > 1 ? lwGrip(l, k) : ''}</div>`
  }
  return `<div class="cinfo" style="--cc:${CC[c.subject] || CC.기타}">${lwSj(c.subject)}<b class="h3">${esc(c.title)}</b><div class="xs mt4">${esc(c.level)}${c.hidden ? ' · 운영진이 숨김' : ''}</div><div class="pg2"><span>올린 강 ${okN} / ${ls.length}</span><span class="bar2"><i style="width:${Math.round((okN / Math.max(1, ls.length)) * 100)}%"></i></span></div></div>
    <div class="lbl2">차례 · ${ls.length}강</div><div class="lcur" data-lorder="${c.id}">${ls.map(row).join('')}${sel === 'new' ? `<div class="lrow now"><a aria-current="page"><span class="no">${ls.length + 1}</span><span class="t">새 강</span><span class="st">쓰는 중</span></a></div>` : ''}</div>
    ${sel === 'new' ? '' : `<a class="btn wide gh mt8" href="#/lecture/${c.id}/new">${ic('plus')} 새 강</a>`}
    <div class="toolk"><a href="#/lecture/${c.id}"${sel === 0 ? ' class="on" aria-current="page"' : ''}>${ic('settings-2')} 강의 정보</a><a href="#/course/${c.id}">${ic('eye')} 에듀에서 보기</a><a href="#/teach">${ic('message-circle')} 질문${wait ? ` · 답 기다림 ${wait}` : ''}</a></div>
    <a class="dellnk" data-sheet="courseDel">이 강의 지우기</a>`
}
const lwSaved = () => (S.edDirty ? '<i class="lwdot"></i>저장 안 한 것 있음' : S.ed?.savedAt ? `${ic('check')}${S.ed.open ? '올린 강 · 저장됨' : '임시 저장됨'} · ${lwAt(S.ed.savedAt)}` : '아직 저장 전')
// 읽는 사람 화면: 지금 고치는 블록이 있는 장을 읽는 쪽과 같은 꼴(blockView)로 — 쓰는 대로 바로 바뀌어요
function lwPv() {
  const e = S.ed
  const c = S.data.ce.course
  const n = lwN()
  const steps = stepsOf(e.blocks)
  const fk = e.focus == null ? -1 : steps.findIndex((s) => s.includes(e.focus))
  const k = Math.max(0, Math.min(e.pvk ?? Math.max(0, fk), steps.length - 1))
  e.pvShown = k
  const first = steps[k][0] !== undefined ? e.blocks[steps[k][0]] : null
  const mins = Math.max(1, Math.round(e.blocks.map((b) => [b.text, b.code, b.q, ...(b.options || []), b.why].filter(Boolean).join(' ')).join(' ').length / 250) + e.blocks.filter((b) => b.t === 'quiz').length)
  const stage = `<div class="lpad"><div class="stagec" style="--cc:${CC[c.subject] || CC.기타}"><div class="stop"><b class="ell">${esc(c.title)}</b><span class="ell f1">· ${n}강 ${esc(e.title || '제목 없음')}</span><span class="tn">${k + 1} / ${steps.length}</span></div>
    <div class="slide">${k === 0 ? `<div class="st0"><span class="xs">${esc(c.subject)} · ${n}강 · 약 ${mins}분 · ${NAME(S.me)}</span><b class="pvt">${esc(e.title || '제목 없음')}</b></div>` : ''}${first ? `<span class="kind">${STEPK[first.t]}</span>` : ''}${steps[k].map((i) => blockView(e.blocks[i], i, 'pv')).join('') || '<p class="s">아직 내용이 없어요</p>'}</div>
    <div class="ctrl"><a class="nb" data-act="pvStep" data-v="-1"${k === 0 ? ' aria-disabled="true"' : ''} aria-label="앞 장">${ic('chevron-left')}<span>이전</span></a><span class="sdots" role="tablist" aria-label="장 고르기">${steps.map((_, i) => `<a class="${i === k ? 'on' : i < k ? 'done' : ''}" data-act="pvTo" data-v="${i}" role="tab" aria-selected="${i === k}" aria-label="${i + 1}장"></a>`).join('')}</span><a class="nb pri" data-act="pvStep" data-v="1"${k === steps.length - 1 ? ' aria-disabled="true"' : ''}>다음${ic('chevron-right')}</a></div></div></div>`
  const pc = S.lwpv === 'pc'
  return `<div class="pvh"><b>읽는 사람 화면</b><span class="sp"></span><div class="seg sm" role="radiogroup" aria-label="미리 보기 기기"><a class="${pc ? '' : 'on'}" data-act="lwPvDev" data-v="" role="radio" aria-checked="${!pc}">휴대폰</a><a class="${pc ? 'on' : ''}" data-act="lwPvDev" data-v="pc" role="radio" aria-checked="${pc}">PC</a></div></div>
    ${pc ? `<div class="pvpc">${stage}</div>` : `<div class="pvph"><div class="scr"><div class="sbar"></div>${stage}</div></div>`}
    <div class="pvhint">${fk >= 0 ? `지금 고치는 블록이 있는 <b>${fk + 1}장</b>이에요 · ` : ''}쓰는 대로 바로 바뀌어요</div>`
}
// 에듀에서 보이는 모습: 에듀 강의실 카드(courseCard) 그대로, 고치는 이름 · 과목 · 누구를 위한 강의를 넣어서
function lwEduCard() {
  const c = S.data.ce.course
  const f = S.cform || c
  const pub = S.data.edu?.courses?.find((x) => x.id === c.id)
  // 아직 올린 강이 없는 강의는 에듀 목록에 없어서, 내 다른 강의의 강의자 표시를 빌리고 그것도 없으면 내 이름표(S.me.tag — S.me 에는 동물 그림 정보가 없어 빈 동그라미였어요)
  const me = pub?.author || S.data.edu?.courses?.find((x) => x.author?.id === S.me?.id)?.author || S.me?.tag
  return courseCard({ id: c.id, title: f.title || '강의 이름', subject: f.subject, level: f.level, lessons: pub?.lessons || [], author: me })
}
function lwLesson() {
  const { course: c } = S.data.ce
  const e = S.ed
  const n = lwN()
  const last = e.blocks.length - 1
  let ed = `<div class="etitle"><label for="lwt">${n}강 제목</label></div><input class="tin" id="lwt" data-bind="ed.title" value="${esc(e.title)}" maxlength="40" placeholder="예: 반복문">`
  if (e.blocks.length) stepsOf(e.blocks).forEach((s, k) => {
    ed += `<div class="sdiv">${k + 1}장 <em>· ${STEPK[e.blocks[s[0]].t]}${s.length > 1 ? ' + 코드' : ''}</em></div>`
    for (const i of s) {
      const [t, icn, col] = BTY[e.blocks[i].t]
      ed += `<div class="lblk${e.focus === i ? ' on' : ''}" data-i="${i}"><div class="lbh"><span class="bt" style="--bc:${col}">${ic(icn)}${t}</span><span class="sp"></span><a class="ib" data-act="edMove" data-v="${i}|-1" aria-label="${i + 1}번째 블록 위로"${i === 0 ? ' aria-disabled="true"' : ''}>${ic('arrow-up')}</a><a class="ib" data-act="edMove" data-v="${i}|1" aria-label="${i + 1}번째 블록 아래로"${i === last ? ' aria-disabled="true"' : ''}>${ic('arrow-down')}</a><a class="ib" data-act="edDel" data-v="${i}" aria-label="${i + 1}번째 블록 빼기">${ic('x')}</a></div>${blockEdit(e.blocks[i], i)}</div>`
    }
  })
  ed += `<div class="addb"><span class="xs">블록 더하기</span>${[['text', '글'], ['code', '코드'], ['key', '핵심'], ['quiz', '확인 문제']].map(([k, x]) => `<a class="chip" data-act="edAdd" data-v="${k}">${ic('plus')} ${x}</a>`).join('')}</div>
    <div class="zno">\`코드\` · ==형광펜== 을 쓸 수 있어요 · 글 바로 뒤의 코드는 같은 장에 보여요 · 강의 맨 아래에는 '저작권 신고' 단추가 저절로 붙어요 · 연락처 · 학교 이름은 올릴 수 없어요</div>
    ${e.id ? '<a class="dellnk" data-sheet="lessonDel">이 강 지우기</a>' : ''}`
  const pv = !!e.preview
  const right = `<span class="saved" data-lwsaved>${lwSaved()}</span><div class="seg sm lwseg" role="radiogroup" aria-label="쓰기 · 미리 보기"><a class="${pv ? '' : 'on'}" data-act="lwMode" data-v="" role="radio" aria-checked="${!pv}">쓰기</a><a class="${pv ? 'on' : ''}" data-act="lwMode" data-v="1" role="radio" aria-checked="${pv}">미리 보기</a></div><a class="btn sm gh" data-act="edSave" data-v="0">임시 저장</a><a class="btn sm" data-act="edSave" data-v="1">${ic('upload')} 올리기</a>`
  return `<div class="lw p-lesson${pv ? ' pv' : ''}">${lwHead({ back: `#/lecture/${c.id}`, backLabel: '강의 정보로', toc: true, small: esc(c.title), title: `${n}강 쓰기`, right })}<div class="lwb"><nav class="ztoc" aria-label="차례">${lwToc(e.id || 'new')}</nav><div class="zed"><div class="wrap">${c.hidden ? '<div class="note pk mb8">운영진이 숨긴 강의예요</div>' : ''}${e.hidden ? `<div class="note pk mb8">숨겨진 강이에요 · ${esc(e.hiddenReason || '')}</div>` : ''}${ed}</div></div><aside class="pprev" data-lwpv aria-label="읽는 사람 화면 미리 보기">${lwPv()}</aside></div></div>`
}
function lwCourse() {
  const { course: c, lessons: ls } = S.data.ce
  const f = S.cform
  const st = (l) => (l.hidden ? '<span class="st hid">숨겨짐</span>' : l.open ? '<span class="st ok">올림</span>' : '<span class="st">쓰는 중</span>')
  const form = `<div class="cform2"><div class="grid2"><div><div class="lbl2"><label for="lwct">강의 이름</label></div><input class="in" id="lwct" data-bind="cform.title" value="${esc(f.title)}" maxlength="40" placeholder="예: 처음 하는 파이썬"><div class="lbl2"><label for="lwci">한 줄 소개</label></div><input class="in" id="lwci" data-bind="cform.intro" value="${esc(f.intro)}" maxlength="200" placeholder="예: 설치부터 작은 게임까지"><div class="lbl2">먼저 들으면 좋은 강의 <span class="xs">고르지 않아도 돼요</span></div>${prevSel(f)}</div>
    <div><div class="lbl2">과목</div>${lwChips(f, 'subject', S.config.eduSubjects, '과목')}<div class="lbl2">누구를 위한 강의인가요?</div>${lwChips(f, 'level', S.config.levels, '누구를 위한 강의')}</div></div><div class="row mt16"><span class="sp"></span><button class="btn" data-act="courseSave">강의 정보 저장</button></div></div>`
  const table = ls.length ? `<div class="ctable" data-lorder="${c.id}"><div class="hd" aria-hidden="true"><span></span><span>제목</span><span>상태</span><span>본 사람</span><span>질문</span><span class="hid">답 기다림</span><span></span></div>${ls.map((l, k) => {
    const ok = l.open && !l.hidden
    return `<div class="rw${ok ? ' done' : ''}" data-lid="${l.id}"><span class="no">${ok ? ic('check') : k + 1}</span><a class="t" href="#/lecture/${c.id}/${l.id}">${k + 1}강 ${esc(l.title)}</a><span>${st(l)}</span><span class="tn" title="본 사람">${l.views ?? 0}</span><span class="tn" title="질문">${l.qs ?? 0}</span><span class="hid">${l.wait ? `<span class="wait">답 기다림 ${l.wait}</span>` : '<span class="xs">—</span>'}</span>${ls.length > 1 ? lwGrip(l, k) : '<span></span>'}</div>`
  }).join('')}</div>` : `<div class="lwempty"><span class="s">아직 강이 없어요 · 첫 강을 써 봐요</span><a class="btn sm" href="#/lecture/${c.id}/new">${ic('plus')} 새 강 쓰기</a></div>`
  return `<div class="lw p-course">${lwHead({ back: '#/lecture', backLabel: '강의 쓰기로', toc: true, small: '강의 쓰기', title: esc(c.title), right: `<a class="btn sm gh" href="#/course/${c.id}">${ic('eye')} 에듀에서 보기</a>` })}<div class="lwb"><nav class="ztoc" aria-label="차례">${lwToc(0)}</nav><div class="zed"><div class="wrap">${c.hidden ? '<div class="note pk mb8">운영진이 숨긴 강의예요</div>' : ''}<div class="secth"><b class="h3">강의 정보</b></div><div class="mt12">${form}</div><div class="secth"><b class="h3">차례 한눈에</b><span class="xs">줄을 누르면 그 강을 써요${ls.length > 1 ? ' · 끌어서 차례를 바꿔요' : ''}</span></div>${table}</div></div><aside class="pprev" aria-label="에듀에서 보이는 모습"><div class="pvh"><b>에듀에서 보이는 모습</b></div><div class="lwcard" data-lwcard inert>${lwEduCard()}</div><div class="pvhint">강의 이름 · 과목 · 누구를 위한 강의를 바꾸면 바로 바뀌어요</div></aside></div></div>`
}
function lwList() {
  const mine = S.data.edu.me.mine
  const f = S.cform
  const card = (c) => `<a class="zcard" style="--cc:${CC[c.subject] || CC.기타}" href="#/lecture/${c.id}"><div class="cv">${lwSj(c.subject)}${ic(SJI[c.subject] || 'book-open')}</div><div class="cb"><b>${esc(c.title)}</b><div class="xs">${esc(c.level || '')}${c.edited ? ` · ${lwEdited(c.edited)}` : ''}${c.hidden ? ' · 운영진이 숨김' : ''}</div>${c.wait ? `<div class="mt8"><span class="wait">답 기다림 ${c.wait}</span></div>` : ''}<div class="pg2"><span>올린 강 ${c.open} / ${c.lessons}</span><span class="bar2"><i style="width:${Math.round((c.open / Math.max(1, c.lessons)) * 100)}%"></i></span></div></div></a>`
  const form = `<div class="formcard" id="lwnew"><b class="h3">새 강의 만들기</b><div class="lbl2"><label for="lwnt">강의 이름</label></div><input class="in" id="lwnt" data-bind="cform.title" value="${esc(f.title)}" maxlength="40" placeholder="예: 처음 하는 파이썬"><div class="lbl2">과목</div>${lwChips(f, 'subject', S.config.eduSubjects, '과목')}<div class="lbl2">누구를 위한 강의인가요?</div>${lwChips(f, 'level', S.config.levels, '누구를 위한 강의')}<div class="lbl2"><label for="lwni">한 줄 소개</label></div><input class="in" id="lwni" data-bind="cform.intro" value="${esc(f.intro)}" maxlength="200" placeholder="예: 설치부터 작은 게임까지"><button class="btn wide mt16" data-act="courseSave">강의 만들기</button></div>`
  return `<div class="lw p-list">${lwHead({ back: '#/edu', backLabel: '에듀로', small: `강의자 · ${NAME(S.me)}`, title: '강의 쓰기', right: `<a class="btn sm gh" href="#/teach">${ic('chart-column')} 강의자 화면</a>` })}<div class="lwb"><div class="listpad"><div class="wrap"><div class="lgrid2"><div><div class="zhd"><b class="h2">내 강의 ${mine.length}</b><span class="xs">누르면 차례 · 강 쓰기로 가요</span></div><div class="lgrid">${mine.map(card).join('')}<a class="zcard new on" data-act="lwNew">${ic('circle-plus')}새 강의 만들기</a></div></div>${form}</div></div></div></div></div>`
}
// 쓰는 대로: 미리 보기 · 에듀 카드 · 저장 표시만 다시 그려요 (입력 칸은 그대로라 글쇠 자리가 흔들리지 않아요)
let lwT = 0
function lwLive(now) {
  clearTimeout(lwT)
  const paint = () => {
    const pv = document.querySelector('[data-lwpv]')
    // 미리 보기 안 단추(다음 · 점 · 휴대폰/PC)를 키보드로 누르던 중이면, 다시 그린 뒤에도 그 단추에 초점을 돌려줘요 — 안 그러면 Enter 가 한 번만 먹어요
    const fkey = pv?.contains(document.activeElement) ? keyOf(document.activeElement) : ''
    if (pv && S.ed && S.data.ce) pv.innerHTML = lwPv()
    const cd = document.querySelector('[data-lwcard]')
    if (cd && S.data.ce) cd.innerHTML = lwEduCard()
    const sv = document.querySelector('[data-lwsaved]')
    if (sv && S.ed) sv.innerHTML = lwSaved()
    icons() // 화면 전체를 그릴 때와 같은 아이콘으로 (직접 그린 것 먼저 · 나머지는 lucide)
    tabbable() // 새로 그린 단추도 Tab 으로 오고 단추로 읽히게
    if (pv) dotsFit(pv)
    if (fkey) pv.querySelector(fkey)?.focus({ preventScroll: true })
  }
  now ? paint() : (lwT = setTimeout(paint, 150))
}
// 강 차례 저장: 끌거나 화살표로 옮긴 차례대로 — 바뀐 게 없으면 그대로.
// 저장되면 가진 차례만 바로 맞춰 다시 그려요(다시 불러오면 뼈대 화면이 번쩍이고 표 스크롤 자리를 잃어요) · 안 되면 서버 차례로 되돌리고 까닭을 알려요
async function lwOrder(list, lid) {
  const ls = S.data.ce.lessons
  const ids = [...list.querySelectorAll(':scope > [data-lid]')].map((x) => Number(x.dataset.lid))
  if (ids.join() === ls.map((l) => l.id).join()) return
  const where = list.classList.contains('ctable') ? '.ctable' : '.lcur'
  try {
    await POST(`/api/courses/${S.data.ce.course.id}/order`, { ids })
  } catch (err) {
    toast(sayErr(err), 'err')
    return reload()
  }
  ls.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
  toast('차례를 바꿨어요')
  render()
  if (lid) document.querySelector(`${where} [data-lid="${lid}"] [data-lgrip]`)?.focus()
}
const EDU_RAIL = () => `<h3>에듀는</h3><div class="t" style="line-height:1.9">${ic('check')} 누구나 로그인 없이 읽어요<br>${ic('check')} 읽은 곳 · 필기는 이 기기에만 남아요<br>${ic('check')} 읽기만 하면 IP 를 저장하지 않아요<br>${ic('check')} 강의는 운영진이 인정한 강의자가 써요</div><div class="note bl mt12">질문 남기기 · 공부 타이머는 만 14세 이상 회원만 써요</div><a class="btn wide mt8" data-sheet="join">가입하기</a>`
const errView = (e) => MORE.x.errView(e) // 까닭마다 다른 안내 (more2.js)

// ── PC (섞은 안 정리판): 흰 머리 한 줄 + 오늘 띠 · 모든 쪽이 넓은 본문 + 오른쪽 칸 · 휴대폰은 위 머리 + 아래 탭 다섯 ──
const curView = () => S.view || 'list'
// 위 메뉴 다섯 개 (휴대폰 아래 탭과 같아요) · 오늘의 질문은 첫 화면 맨 위에
const HTABS = [['홈', '#/feed'], ['주제', '#/topics'], ['모임', '#/meets'], ['공부방', '#/study'], ['에듀', '#/edu'], ['공지', '#/notices']]
const EDU_ROUTES = ['edu', 'lesson', 'course', 'wrongs', 'teach', 'lecture', 'lecture.apply']
const STUDY_ROUTES = ['study', 'rooms', 'studylog']
const htabOn = () => {
  const r = S.route.name
  if (r === 'feed') return S.route.args[0] && S.route.args[0] !== 'mine' ? '주제' : S.route.args[0] ? '' : '홈'
  if (r === 'answers') return '홈'
  if (r === 'topics') return '주제'
  if (r === 'notices') return '공지'
  if (r === 'meets' || r === 'meet') return '모임'
  if (STUDY_ROUTES.includes(r)) return '공부방'
  if (EDU_ROUTES.includes(r)) return '에듀'
  if (r === 'post') return S.data.post?.meet ? '모임' : '주제'
  return ''
}
// 어둡게 · 밝게를 한 번에 (설정의 '기기 따라'도 그대로 있어요)
const themeBtn = () => `<a class="ibtn" data-act="themeFlip" aria-label="${night() ? '밝게 보기' : '어둡게 보기'}" title="${night() ? '밝게 보기' : '어둡게 보기'}">${ic(night() ? 'sun' : 'moon')}</a>`
// 오늘 띠: 시즌(운영진이 열면 D‑day) · 오늘 하루 지금 어디쯤 · 모두의 목표 (시즌이 없으면 지금 모여 있는 사람 수)
const kst = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit', weekday: 'short', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]))
  return { h: Number(p.hour) % 24, m: Number(p.minute), we: p.weekday === 'Sat' || p.weekday === 'Sun' }
}
const PHASES = (we) => (we ? [['아침', 6], ['낮', 11], ['오후', 15], ['저녁', 19], ['밤', 22]] : [['아침', 6], ['학교', 8], ['방과 후', 16], ['저녁', 19], ['밤', 22]])
const kclock = (k) => `${k.h}:${String(k.m).padStart(2, '0')}`
function todayStrip(pc) {
  const k = kst()
  const ph = PHASES(k.we)
  const cur = k.h < 6 ? ph.length - 1 : ph.reduce((c, [, h], i) => (k.h >= h ? i : c), 0)
  const steps = ph.map(([n], i) => `<li class="${i === cur ? 'now' : i < cur && k.h >= 6 ? 'done' : ''}">${i === cur ? '<i></i>' : ''}${n}${i === cur && pc ? `<span class="tn" data-tick="clock">${kclock(k)}</span>` : ''}</li>`).join('')
  const s = S.season
  const sea = s ? `<span class="sea" title="${esc(s.name)} · ${esc(s.until)}까지">${ic('calendar-days')}<span class="sn">${esc(s.name)}</span><b>${s.left ? `D-${s.left}` : 'D‑day'}</b></span>` : ''
  const right = s ? (pc ? `<span class="goal2">모두의 목표<span class="gb"><i style="width:${Math.min(100, (s.mins / 60 / s.goal) * 100).toFixed(1)}%"></i></span><span><b class="tn">${Math.floor(s.mins / 60).toLocaleString()}</b> / ${s.goal.toLocaleString()}시간</span></span>` : '') : `<span class="goal2">지금 <b class="tn">${S.live}명</b>${pc ? ' 모여 있어요' : ''}</span>`
  const tired = k.h >= 6 && S.me && todaySec() > 6 * 3600
  const rest = k.h < 6 ? `<span class="rest">${ic('moon')}늦었어요 · 이제 쉬어요</span>` : tired ? `<span class="rest">${ic('coffee')}${pc ? '오늘 6시간 넘게 했어요 · ' : ''}쉬어 가요</span>` : ''
  return `<div class="dayw"><div class="dayin">${sea}<ol class="steps2" aria-label="오늘 하루">${steps}</ol>${rest || right}</div></div>`
}
const headHtml = () => `<div class="hdin"><a class="logo" href="#/feed">모여봄</a><div class="htabs">${HTABS.map(([n, to]) => `<a class="${htabOn() === n ? 'on' : ''}" href="${to}"${htabOn() === n ? ' aria-current="page"' : ''}>${n}${n === '공지' && noticeNew() ? '<i class="ndot" title="새 공지"></i>' : ''}</a>`).join('')}</div><div class="hact"><a class="hsrch" href="#/search">${ic('search')}<span>이야기 · 강의 찾기</span></a>${themeBtn()}${S.me ? `<a class="ibtn bellb" href="#/noti" aria-label="알림" title="${quietNow() ? '조용한 시간 · 알림 수를 숨겼어요' : '알림'}">${ic(quietNow() ? 'bell-off' : 'bell')}${S.unread && !quietNow() ? `<b>${S.unread}</b>` : ''}</a>${isStaff() ? `<a class="ibtn" href="#/admin" aria-label="운영실" title="운영실">${ic('shield-check')}</a>` : ''}${studyChip()}${S.me.status === 'suspended' ? '' : `<a class="btn sm" href="#/write">${ic('pencil')} 글쓰기</a>`}<a class="hme" href="#/me" aria-label="나" title="${NAME(S.me)}">${MEAV(34)}</a>` : '<a class="btn sm gh" href="#/login">로그인</a><a class="btn sm" data-sheet="join">가입하기</a>'}</div></div>${todayStrip(true)}`
// 휴대폰 위 머리: 로고 · 찾기 · 어둡게 · 알림 · 나 + 오늘 띠 (아래 탭이 있는 화면에서만)
const phoneHead = () => `<div class="ptop"><div class="phd"><a class="logo" href="#/feed" aria-label="모여봄">모여봄</a><span class="sp"></span>${studyChip(true)}<a class="ibtn" href="#/search" aria-label="찾기">${ic('search')}</a><a class="ibtn bellb" href="#/notices" aria-label="공지${noticeNew() ? ' · 새 공지 있음' : ''}">${ic('megaphone')}${noticeNew() ? '<i class="ndot"></i>' : ''}</a>${S.me ? `<a class="ibtn" data-act="stripToggle" aria-label="${S.stripOff ? '오늘 띠 펴기' : '오늘 띠 접기'}" aria-expanded="${!S.stripOff}">${ic(S.stripOff ? 'chevrons-down' : 'chevrons-up')}</a>` : ''}${themeBtn()}${S.me ? `<a class="ibtn bellb" href="#/noti" aria-label="알림">${ic(quietNow() ? 'bell-off' : 'bell')}${S.unread && !quietNow() ? `<b>${S.unread}</b>` : ''}</a>` : '<a class="btn sm gh" href="#/login">로그인</a><a class="btn sm" data-sheet="join">가입</a>'}</div>${S.me && S.stripOff ? '' : todayStrip(false)}</div>`
// 오른쪽 칸에 쓰는 것: 오늘의 질문 · 에듀 강의 (45초 동안 다시 받지 않아요)
async function loadSide() {
  if (S.side && Date.now() - S.side.at < 45_000 && S.side.me === (S.me?.id || 0)) return false
  const [q, edu] = await Promise.all([api('/api/question').catch(() => null), api('/api/edu').catch(() => null)])
  S.side = { at: Date.now(), me: S.me?.id || 0, q, edu }
  return true
}
const qCard = () => {
  const q = S.side?.q
  if (!q) return ''
  return `<a class="qdark qmini" href="#/answers"><div class="lb"><b>오늘의 질문</b><span class="sp">${q.count}명 답함</span></div><b class="qt">${esc(q.question)}</b><div class="row"><span class="stack">${q.answers.slice(0, 3).map((x) => AVU(x.author, 22)).join('')}</span><span class="xs f1 ell">${esc(q.answers.slice(0, 2).map((x) => x.body).join(' · ') || '첫 답을 남겨 봐요')}</span><span class="btn sm">${q.mine || !S.me ? '답 보기' : '답하기'}</span></div></a>`
}
const eduCard = () => {
  const cs = S.side?.edu?.courses || []
  if (!cs.length) return ''
  return `<div class="wg"><h3>${ic('book-open')} 에듀 강의<span class="sp">누구나 읽어요</span></h3>${cs.slice(0, 3).map((c) => `<a class="li" href="#/course/${c.id}"><span class="esq" style="background:${CC[c.subject] || CC.기타}">${esc(String(c.subject || '').slice(0, 2))}</span><span class="f1 t ell">${esc(c.title)}<div class="xs">${esc(c.subject)} · ${c.lessons.length}강</div></span></a>`).join('')}<a class="xs lnk" href="#/edu" style="display:inline-block;margin-top:8px">에듀 열기</a></div>`
}
const moreCard = (list, title, href) => (list.length ? `<div class="wg"><h3>${esc(title)}</h3>${list.map((m) => `<a class="mrow" href="#/post/${m.id}">${TG(m.tag)}<span class="ell f1">${esc(m.title)}</span>${m.comments ? `<em class="cc">[${m.comments}]</em>` : ''}<span class="xs">${when(m.createdAt)}</span></a>`).join('')}<a class="xs lnk" href="${href}" style="display:inline-block;margin-top:8px">목록으로</a></div>` : '')
const heroQ = (q) => {
  const peek = `<span class="stack">${q.answers.slice(0, 3).map((x) => AVU(x.author, 24)).join('')}</span><span class="xs ell f1">${esc(q.answers.slice(0, 3).map((x) => x.body).join(' · ') || '아직 아무도 안 답했어요. 첫 답을 남겨요')}</span>`
  if (S.me && !q.mine && S.me.status !== 'suspended') return `<div class="qdark feedq"><div class="lb"><b>오늘의 질문</b><span>${esc(dayLabel(q.day))}</span><a class="qall" href="#/answers">${q.count}명 답함 ›</a></div><b class="qt">${esc(q.question)}</b><div class="qin2"><input class="in" data-bind="form.answer" data-enter="answer" maxlength="100" value="${esc(S.form.answer || '')}" placeholder="한 줄로 답하기 · 100자" aria-label="오늘의 질문에 한 줄로 답하기"><button class="btn sm" data-act="answer">답하기</button></div><div class="row">${peek}</div></div>`
  return `<a class="qdark feedq" href="#/answers" style="display:block"><div class="lb"><b>오늘의 질문</b><span>${esc(dayLabel(q.day))}</span><span class="sp">${q.count}명 답함</span></div><b class="qt">${esc(q.question)}</b><div class="row">${peek}${q.mine ? '<span class="chip ac">답 모아 보기 ›</span>' : '<span class="chip ac">답 구경하기 ›</span>'}</div></a>`
}
// 구독한 #주제: 새 글이 있으면 수를 보여 줘요 (내 책상 아래)
const subsRow = () => {
  const ss = S.subs || []
  if (!ss.length) return ''
  return `<div class="subs2"><span class="xs">구독한 주제</span>${ss.map((s) => `<a class="chip" href="#/feed/${encodeURIComponent(s.topic)}">${esc(s.topic)}${s.n ? ` <b>새 글 ${s.n}</b>` : ''}</a>`).join('')}</div>`
}
// 내 책상: 오늘 공부(공부 중이면 흘러가요) · 오늘 할 일 · 새 알림 · 가까운 D‑day — 나만 봐요
const deskCard = () => {
  const st = S.data.study
  if (!S.me || !st) return ''
  const done = st.todos.filter((x) => x.done).length
  const dd = st.ddays[0]
  return `<div class="wg desk2"><h3>${ic('lamp-desk')} 내 책상<a class="sp lk2" href="#/study">공부방으로${ic('chevron-right')}</a></h3><div class="kv2"><a href="#/study" class="${st.active ? 'ing' : ''}"><b class="tn" data-tick="today">${clock(todaySec())}</b><span class="ell">${st.active ? `${esc(st.active.subject)} 공부 중` : '오늘 공부'}</span></a><a href="#/study"><b class="tn">${done} / ${st.todos.length}</b><span>오늘 할 일</span></a><a href="#/noti"><b class="tn">${S.unread}</b><span>새 알림</span></a><a href="#/study"><b class="tn">${dd ? (dd.left ? `D-${dd.left}` : 'D‑day') : '—'}</b><span class="ell">${dd ? esc(dd.title) : 'D‑day 없음'}</span></a></div>${st.active ? `<a class="btn sm gh wide mt8" href="#/room/${encodeURIComponent(st.active.room)}">${ic('door-open')} 공부방으로 돌아가기</a>` : `<button class="btn sm wide mt8" data-act="startStudy" data-v="all">${ic('play')} ${esc(S.subject)} 공부 시작</button>`}${subsRow()}</div>`
}
// 광장: 지금 일어나는 일 (누가 · 무엇을 · 언제) — 공부 중이면 초록 점 · 공부 시작은 회원에게만 와요
const PLAZA = { post: (e) => `${e.topic}에 새 글`, comment: () => '댓글', answer: () => '오늘의 질문에 답', study: (e) => `${e.subject} 공부 시작` }
const plazaCard = (f) => {
  const list = S.data.plaza?.list || []
  return `<div class="wg plz"><h3><i class="ldot"></i>광장<span class="sp">지금 ${S.live}명${f?.studying ? ` · 공부 중 ${f.studying}` : ''}</span></h3>${list.map((e) => `<a class="evr" href="${e.post ? `#/post/${e.post}` : e.type === 'answer' ? '#/answers' : '#/study'}">${AVU(e.author, 32)}<div class="f1"><div class="l1"><b class="ell">${NAME(e.author)}</b>${e.type === 'study' ? '<i class="gdot"></i>' : ''}<span class="at">${when(e.at)}</span></div><div class="l2 ell"><em>${esc(PLAZA[e.type](e))}</em>${esc(e.text)}</div></div></a>`).join('') || '<div class="xs" style="padding:4px 0 2px">아직 조용해요 · 첫 이야기를 남겨 봐요</div>'}</div>`
}
const mondayKst = () => new Date(`${today()}T12:00:00+09:00`).getUTCDay() === 1
// 지난 7일 나: 월요일 첫 화면에 한 장 (나만 봐요)
const weekMeCard = () => {
  const w = S.data.weekme
  if (!S.me || !w || !mondayKst()) return ''
  return `<a class="wg wkmini" href="#/me"><h3>${ic('calendar-check')} 지난 7일 나<span class="sp">나만 봐요</span></h3><div class="kv2">${[[hm(w.studyMins), '공부'], [`${w.studyDays}일`, '공부한 날'], [w.posts + w.comments, '글 · 댓글'], [w.answers, '질문 답']].map(([v, t]) => `<div><b class="tn">${esc(v)}</b><span>${t}</span></div>`).join('')}</div></a>`
}
// 하루 끝 한 줄: 밤 9시부터 아직 안 남겼으면 첫 화면에서 한 번 물어봐요
const reflPrompt = () => {
  const r = S.data.refl
  if (!S.me || !r || kst().h < 21 || r.list.some((x) => x.day === r.today)) return ''
  return `<a class="wg reflp" href="#/me">${ic('moon-star')}<div class="f1"><b class="t">오늘 하루 어땠어요?</b><div class="xs">하루 끝 한 줄 남기기 · 나만 봐요</div></div>${ic('chevron-right')}</a>`
}
const safeCard = () => '' // 안전 도움은 아래 문서 링크의 한 줄(1388 · 109)로 · 글쓰기 화면 오른쪽에는 그대로
const deskFeedCards = (f, topic) => (topic ? `${qCard()}${eduCard()}${safeCard()}` : `${deskCard()}${startCard()}${reflPrompt()}${weekMeCard()}${plazaCard(f)}${f.week ? weekCard(f.week) : ''}${safeCard()}`)
const deskPostCards = (more, meetP, p) => `${qCard()}${moreCard(more, meetP ? `${meetP.name} 다른 이야기` : `${p.topic} 다른 이야기`, meetP ? `#/meet/${meetP.id}` : `#/feed/${encodeURIComponent(p.topic)}`)}${eduCard()}${safeCard()}`
// ── 모임 한 곳 · 대표의 작은 운영실 ──
function meetView() {
  const d = S.data.meet
  const m = d.meet
  const boss = d.role === 'leader' || d.role === 'sub'
  let act
  if (!S.me) act = `<a class="btn sm" data-sheet="join">${ic('log-in')} 가입하고 들어가기</a>`
  else if (m.status === 'wait') act = '<div class="note f1">운영진이 확인하고 있어요 · 열리면 알림으로 알려 줘요</div>'
  else if (m.status === 'no') act = `<div class="note pk f1">이번에는 열지 않기로 했어요${m.reason ? ` · 이유: ${esc(m.reason)}` : ''}</div>`
  else if (d.role) act = `${S.me.status === 'suspended' ? '' : `<a class="btn sm" data-act="meetWrite">${ic('pencil')} 글쓰기</a>`}${m.study ? `<a class="btn sm gh" href="#/room/m${m.id}">${ic('timer')} 모임 공부방</a>` : ''}<a class="btn sm gh" data-sheet="meetLeave">나가기</a>`
  else if (d.myStatus === 'wait') act = '<span class="xs f1">들어가기 신청을 보냈어요 · 대표가 확인하면 알려 줘요</span><a class="btn sm gh" data-sheet="meetLeave">신청 취소</a>'
  else if (m.adult && S.me.age < 19) act = '<span class="xs">만 19세 이상만 들어갈 수 있어요</span>'
  else if (!m.locked) act = `<a class="btn sm" data-act="meetJoin">${ic('plus')} 들어가기</a>`
  else act = `<div class="row f1" style="gap:8px;min-width:240px"><input class="in f1" data-bind="form.mcode" value="${esc(S.form.mcode || '')}" placeholder="초대 코드" aria-label="초대 코드" autocapitalize="characters" spellcheck="false" data-enter="meetCode"><button class="btn sm" data-act="meetCode">코드로 들어가기</button></div><a class="btn sm gh" data-sheet="meetAsk">들어가고 싶다고 신청</a>`
  const posts = d.posts.filter((p) => p.id !== d.notice?.id)
  const evCard = d.canRead && (d.events?.length || boss) ? `<div class="card mevs"><div class="row"><b class="t f1">${ic('calendar-days')} 다가오는 일정</b>${boss ? '<a class="xs lnk" data-sheet="meetEvent">+ 일정</a>' : ''}</div>${(d.events || []).map((e) => `<div class="mev"><span class="dt"><b class="tn">${Number(e.day.slice(8))}</b>${Number(e.day.slice(5, 7))}월</span><div class="f1" style="min-width:0"><b class="t ell" style="display:block">${esc(e.title)}</b><div class="xs">${esc(dayLabel(e.day))}${e.time ? ` · ${esc(e.time)}` : ''}${e.day === today() ? ' · 오늘' : ''}</div></div>${boss ? `<a class="ibtn sm" data-act="meetEvDel" data-v="${e.id}" aria-label="'${esc(e.title)}' 일정 지우기">${ic('x')}</a>` : ''}</div>`).join('') || '<div class="xs mt4">아직 일정이 없어요 · 모임 날을 올리면 모두에게 알려요</div>'}</div>` : ''
  const goalCard = d.goal ? `<div class="card mgoal"><div class="row"><b class="t f1">${ic('target')} 이번 주 모두의 목표</b><span class="xs">월요일부터 · 모임 공부방</span></div><div class="gb2" role="progressbar" aria-valuemin="0" aria-valuemax="${d.goal.mins}" aria-valuenow="${d.goal.done}" aria-label="이번 주 모두의 목표"><i style="width:${Math.min(100, (d.goal.done / d.goal.mins) * 100).toFixed(1)}%"></i></div><div class="row xs mt4"><span>${hm(d.goal.done)} 함께 했어요</span><span class="sp">목표 ${hm(d.goal.mins)}</span></div></div>` : ''
  const body = !d.canRead
    ? `<div class="mlock mt12">${ic('lock')}<div class="h3 mt8">잠긴 모임이에요</div><p class="s mt4">들어간 사람만 글을 볼 수 있어요<br>초대 코드가 있으면 바로, 없으면 신청하고 대표가 들여보내 주면 들어가요</p></div>`
    : `${d.notice ? `<div class="rows mt12"><a class="row2 pinned" href="#/post/${d.notice.id}"><div class="l1"><span class="mh" style="--tg:${TAGC.공지}">${ic('pin')} 모임 공지</span><b class="ttl">${esc(d.notice.title)}</b>${d.notice.comments ? `<em class="cc">[${d.notice.comments}]</em>` : ''}</div></a></div>${d.role === 'leader' ? `<a class="xs lnk" data-act="meetNotice" data-v="${m.id}|" style="display:inline-block;margin-top:8px">공지 내리기</a>` : ''}` : ''}
      ${evCard || goalCard ? `<div class="mside2">${evCard}${goalCard}</div>` : ''}
      <div class="mlh"><h2>모임 이야기</h2></div>${posts.length ? `<div class="rows">${posts.map((p) => postRow(p, true)).join('')}</div>` : d.notice ? `<div class="xs">공지 말고 다른 이야기는 아직 없어요${d.role && S.me?.status !== 'suspended' ? ' · <a class="lnk" data-act="meetWrite">첫 이야기 쓰기</a>' : ''}</div>` : `<div class="empty"><div class="h2">아직 이야기가 없어요</div><p class="s mt4">${d.role ? '첫 이야기를 남겨 볼까요?' : '들어가면 이야기를 쓸 수 있어요'}</p>${d.role && S.me?.status !== 'suspended' ? `<a class="btn mt16" data-act="meetWrite">${ic('plus')} 첫 이야기 쓰기</a>` : ''}</div>`}
      ${d.next ? '<button class="btn wide gh mt8" data-act="meetMore">더 보기</button>' : ''}`
  return { title: m.name, html: `<div class="pad wpad">
    <div class="top"><a href="#/meets" aria-label="모임 목록">${ic('arrow-left')}</a><b class="h3">모임</b><span class="sp"></span>${SHARE(`/meet/${m.id}`)}${boss ? `<a class="btn sm gh" href="#/meet/${m.id}/manage">${ic('settings-2')} 관리${d.waiting.length ? ` <b class="cnt2">${d.waiting.length}</b>` : ''}</a>` : ''}</div>
    <div class="mhead"><div class="mhr">${MICO(m, true)}<div class="f1 mhn"><h1 class="h2">${esc(m.name)}</h1><div class="mchips"><span class="chip">${ic(m.locked ? 'lock' : 'globe')}${m.locked ? '잠긴 모임 · 들어간 사람만' : '열린 모임 · 누구나 읽어요'}</span><span class="chip">${ic('users')}${m.members}명</span>${m.study ? `<span class="chip">${ic('timer')}모임 공부방</span>` : ''}${m.adult ? '<span class="chip">19+ · 만 19세 이상</span>' : ''}</div></div></div>${m.intro ? `<p class="mint">${nl(m.intro)}</p>` : ''}<div class="mact">${act}</div></div>
    ${body}</div>`,
    rail: `<h3>대표 · 부대표</h3>${d.leaders.map((x) => `<div class="li">${AVU(x, 28)}<span class="f1 t">${NAME(x)}${WHO(x)}</span><span class="mh" style="--tg:#2F9A5E">${ROLEM[x.role]}</span></div>`).join('')}<h4 class="mt24">모임에서도</h4><div class="t" style="line-height:1.9">${ic('check')} 이용 규칙은 똑같아요<br>${ic('check')} 대표는 들여보내기 · 공지 · 글 숨기기<br>${ic('check')} 내보내기 · 막기는 운영진만 해요<br>${ic('check')} 1:1 쪽지 · 연락처 주고받기는 없어요</div>` }
}
function meetManage() {
  const d = S.data.meet
  const m = d.meet
  const lead = d.role === 'leader'
  if (!lead && d.role !== 'sub') return { title: '모임 관리', html: `<div class="pad"><div class="top"><a href="#/meet/${m.id}" aria-label="모임으로">${ic('arrow-left')}</a><b class="h3">모임 관리</b></div><div class="empty"><div class="h2">대표 · 부대표만 볼 수 있어요</div><a class="btn gh mt16" href="#/meet/${m.id}">모임으로</a></div></div>` }
  return { title: '모임 관리', html: `<div class="pad">
    <div class="top"><a href="#/meet/${m.id}" aria-label="모임으로">${ic('arrow-left')}</a><b class="h3 ell">${esc(m.name)} · 관리</b></div>
    <div class="lbl2" style="margin-top:2px">들어가기 신청 ${d.waiting.length}</div>
    <div class="card" style="padding:0 12px">${d.waiting.map((w) => `<div class="li mem">${AVU(w, 30)}<div class="f1"><b class="t">${NAME(w)}</b>${WHO(w)}<div class="xs">${when(w.since)}${w.note ? ` · "${esc(w.note)}"` : ''}</div></div><span class="lact"><a class="btn sm" data-act="meetDo" data-v="approve|${w.id}">들여보내기</a><a class="btn sm gh" data-act="meetDo" data-v="reject|${w.id}">거절</a></span></div>`).join('') || '<div class="li xs">기다리는 신청이 없어요</div>'}</div>
    ${m.locked ? `<div class="lbl2">초대 코드</div><div class="card" style="padding:12px 12px"><div class="row"><b class="code2">${esc(m.code || '')}</b><span class="sp"></span><button class="btn sm gh" data-act="copyCode" data-v="${esc(m.code || '')}">${ic('copy')} 복사</button>${lead ? '<button class="btn sm gh" data-act="meetNewCode">새 코드</button>' : ''}</div><div class="xs mt8">코드를 아는 사람은 신청 없이 바로 들어와요 · 퍼졌으면 새 코드를 만들어요 (예전 코드는 못 써요)</div></div>` : ''}
    ${lead ? `<div class="lbl2">소개 · 공부방</div><div class="card" style="padding:12px 12px"><textarea class="in" rows="3" data-bind="form.mintro" maxlength="200" placeholder="어떤 모임인지 한두 줄로">${esc(S.form.mintro ?? m.intro ?? '')}</textarea><label class="chk"><input type="checkbox" data-bind="form.mstudy" ${(S.form.mstudy ?? m.study) ? 'checked' : ''}><span>모임 공부방 열기 · 모임 사람끼리 같이 공부해요</span></label><div class="lbl2">주간 목표 <span class="xs">모임 공부방에서 모두 합친 시간 · 비우면 없음</span></div><div class="row" style="gap:8px"><input class="in" type="number" inputmode="numeric" min="0" max="100" step="1" style="width:110px" data-bind="form.mgoal" value="${esc(S.form.mgoal ?? (m.goalMins ? m.goalMins / 60 : ''))}" aria-label="주간 목표 시간"><span class="xs">시간 · 월요일마다 새로 세요</span></div><button class="btn sm mt12" data-act="meetSave">저장</button></div>
    <div class="lbl2">모임 사람 ${d.members.length}</div><div class="card" style="padding:0 12px">${d.members.map((x) => `<div class="li mem">${AVU(x, 28)}<span class="f1 t">${NAME(x)}${x.role !== 'member' ? ` <span class="mh" style="--tg:#2F9A5E">${ROLEM[x.role]}</span>` : ''}</span><span class="lact">${x.id === S.me.id ? '<span class="xs">나</span>' : x.role === 'member' ? `<a class="btn sm gh" data-act="meetDo" data-v="sub|${x.id}">부대표로</a>` : `<a class="btn sm gh" data-act="meetDo" data-v="unsub|${x.id}">부대표 빼기</a><a class="btn sm gh" data-sheet="meetHand" data-v="${x.id}">대표 넘기기</a>`}</span></div>`).join('')}</div>` : ''}
    <div class="note bl mt12">대표 · 부대표는 들여보내기 · 공지 · 글 숨기기를 해요. 내보내기 · 막기는 운영진만 해요 · 숨긴 글에 바깥 링크가 있으면 운영진에게 저절로 넘어가요</div></div>` }
}
// ── 글쓰기 임시 저장: 새 글만 · 회원만 · 이 기기에만 7일 (글 비밀번호 · 사진 · 모임 글은 빼요) ──
const draftKey = () => `mb-draft:${S.me?.id || 0}` // 예전 한 개짜리 (초안함으로 옮겨요)
const draftsKey = () => `mb-drafts:${S.me?.id || 0}`
// 초안함: 쓰다 만 새 글 10개까지 · 이 기기에만 7일 (글 비밀번호 · 사진 · 모임 글은 빼요)
function drafts() {
  let L = LS.get(draftsKey(), [])
  const old = LS.get(draftKey(), null)
  if (old) {
    L = [{ ...old, did: `d${old.at}` }, ...L]
    lsDel(draftKey())
    LS.set(draftsKey(), L)
  }
  return L.filter((d) => Date.now() - d.at < 7 * DAYMS)
}
function saveDraft() {
  const d = S.draft
  if (!S.me || d.id || d.gid || d.meet) return
  const L = drafts()
  if (!(d.title || '').trim() && !(d.body || '').trim()) {
    if (d.did && L.some((x) => x.did === d.did)) LS.set(draftsKey(), L.filter((x) => x.did !== d.did))
    return
  }
  d.did ||= `d${Date.now()}`
  LS.set(draftsKey(), [{ did: d.did, topic: d.topic, tag: d.tag, title: d.title || '', body: d.body || '', poll: d.poll || undefined, at: Date.now() }, ...L.filter((x) => x.did !== d.did)].slice(0, 10))
}
const loadDraft = () => drafts()[0] || null
const blankDraft = () => ({ topic: S.draft.topic || '#공부', tag: '잡담', title: '', body: '', fresh: true })
// ── 읽은 글: 이 기기에만 (글 번호 → 읽을 때 댓글 수 · 최근 300개) · 읽은 글은 흐리게, 그 뒤에 달린 댓글은 +N ──
const READ = (() => {
  try { return JSON.parse(lsGet('mb-read')) || {} } catch { return {} }
})()
function markSeen(id, n) {
  if (READ[id] === n) return
  READ[id] = n
  const ks = Object.keys(READ)
  for (const k of ks.slice(0, Math.max(0, ks.length - 300))) delete READ[k]
  lsSet('mb-read', JSON.stringify(READ))
}
const readCls = (p) => (READ[p.id] !== undefined ? ' rd' : '')
const newCm = (p) => (READ[p.id] !== undefined && p.comments > READ[p.id] ? `<em class="ncm" title="읽은 뒤에 달린 댓글">+${p.comments - READ[p.id]}</em>` : '')
// 그루밍 신호: 서버가 한 번 되물으면 안내를 띄우고, '그래도 올리기'를 누르면 groomOk 를 붙여 다시 보내요
function groomSheet(r, again, verb = '올리기') {
  S.form.gword = r.word || ''
  S.form.gverb = verb
  S.groomAgain = again
  S.sheet = 'groom'
  render()
}
// ── 사이트 문서 (docs.js): 소개 · 이용약관 · 개인정보 처리방침 · 청소년 보호정책 · AI 사용 안내 ──
//   이용약관 · 처리방침은 운영하는 곳이 주소를 넣었으면(운영실 '시스템' · .env) 그리로 바로 가고, 없으면 사이트 안 예시본에 '예시본' 안내를 붙여요
const DOC_LINKS = [['about', '모여봄 소개'], ['terms', '이용약관'], ['privacy', '개인정보 처리방침'], ['youth', '청소년 보호정책'], ['ai', 'AI 사용 안내'], ['rules', '이용 규칙']]
const docOut = (k) => {
  const u = k === 'terms' ? S.config?.termsUrl : k === 'privacy' ? S.config?.privacyUrl : ''
  return u && /^https?:\/\//i.test(u) && !u.startsWith(location.origin) ? u : ''
}
const docA = (k, t, cls = '') => {
  const u = docOut(k)
  return `<a${cls ? ` class="${cls}"` : ''} href="${u ? esc(u) : `#/${k}`}"${u ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`
}
// 아래 문서 링크: 개인정보 처리방침은 다른 링크와 구별되게 굵게 (처리방침 공개 방법)
const docsFoot = () => `<footer class="sfoot"><div class="sfh"><b>모여봄</b><span class="tn">${esc(S.config.version)}</span>${S.config.club ? `<span class="sfclub">${esc(S.config.club)} 동아리 운영</span>` : ''}</div><nav class="sfn" aria-label="모여봄 문서">${DOC_LINKS.map(([k, t]) => docA(k, t, k === 'privacy' ? 'pv' : '')).join('')}</nav><nav class="sfn sfn2" aria-label="도움">${[['#/notices', '공지'], ['#/help', '도움말'], ['#/news', '바뀐 점'], ['#/hello', '처음 왔어요'], ['#/safety', '안전 센터'], ['#/staff', '운영진 소개'], ['#/status', '점검 안내']].map(([h, t]) => `<a href="${h}">${t}</a>`).join('')}</nav><div class="sfb"><a class="hlp" href="#/youth/help">${ic('heart-handshake')}힘들 때 도움받을 곳</a><span class="smeta">만든 곳 Team HATILITY · ${S.config.sourceUrl ? `<a class="slic" href="${esc(S.config.sourceUrl)}" target="_blank" rel="noopener" title="소스 코드 · AGPL-3.0">소스 · AGPL-3.0</a>` : 'AGPL-3.0'}</span></div></footer>`
const SAMPLE_NOTE = '<p class="dsample" role="note"><b>이 문서는 예시본이에요.</b> 모여봄에 함께 들어 있는 틀이며, 이 사이트를 운영하는 곳은 자기 서비스에 맞는 이용약관 · 개인정보 처리방침을 따로 마련해야 해요. 예시본을 그대로 써서 생긴 문제의 책임은 이 사이트를 운영하는 곳에 있고, 모여봄을 만든 Team HATILITY · 개발자 · 하남시청소년수련관은 책임지지 않아요.</p>'
const DOC_ICON = { about: 'info', terms: 'scroll-text', privacy: 'lock', youth: 'shield-check', ai: 'sparkles', rules: 'list-checks' }
const docBadge = (k, h) => {
  const m = h.match(/^제(\d+)조/) || h.match(/^(\d+)\./)
  return m ? (k === 'terms' ? `제${m[1]}조` : m[1]) : ic(h === '부칙' ? 'calendar-days' : 'eye')
}
const docHead = (h) => h.replace(/^제\d+조\s*/, '').replace(/^\d+\.\s*/, '')
const nbDot = (t) => String(t).replace(/ · /g, ' · ') // 줄 맨 앞에 · 가 오지 않게
const docMins = (secs) => Math.max(1, Math.round(secs.map(([, b]) => b.replace(/<[^>]+>/g, '')).join('').length / 500))
// 문서 사이 옮겨 다니기: PC 는 오른쪽 칸 목록, 휴대폰은 위 칩 (지금 문서는 진하게)
const docNav = (k) => `<div class="wg dnav"><h3>${ic('file-text')} 모여봄 문서</h3><nav class="dlist" aria-label="모여봄 문서">${DOC_LINKS.map(([x, t]) => docA(x, `${ic(DOC_ICON[x])}<span>${t}</span>`, x === k ? 'on' : x === 'privacy' ? 'pv' : '')).join('')}</nav></div>`
const docSwitch = (k) => `<nav class="dswitch phone-only" aria-label="모여봄 문서">${DOC_LINKS.map(([x, t]) => docA(x, t, x === k ? 'on' : '')).join('')}</nav>`
const docTop = (k, title) => `<div class="top"><a data-act="back" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">${title}</b></div>${docSwitch(k)}`
const docHero = (k, d, meta = true) => `<section class="dhero"><div class="hrow"><span class="dico">${ic(DOC_ICON[k])}</span><h1 class="dh1">${d.title}</h1></div>
  <p class="dlead">${d.lead}</p>${meta ? `<div class="dchips">${d.date ? `<span class="chip">${ic('calendar-days')}시행일 ${d.date}</span>` : ''}<span class="chip">${ic('book-open')}${docMins(d.sections)}분이면 읽어요</span><span class="chip">${ic('list')}${d.sections.length}개</span></div>` : ''}
  ${d.sample ? SAMPLE_NOTE : ''}</section>`
function docView(k) {
  const out = docOut(k)
  if (out) return { title: k === 'terms' ? '이용약관' : '개인정보 처리방침', html: `<div class="pad"><div class="empty"><div class="spin"></div><div class="h2">운영하는 곳의 문서로 옮겨 가요</div><a class="btn gh mt16" href="${esc(out)}" rel="noopener">바로 열기</a></div></div>` }
  const d = DOCS(S.config)[k]
  // 이용약관 · 처리방침: 한눈에 먼저(핵심 다섯) → 눌러서 펼치는 전문
  if (d.keys) {
    if (S.docOpen?.k !== k) S.docOpen = { k, s: new Set([0]) }
    const open = S.docOpen.s
    const all = open.size === d.sections.length
    return { title: d.title, cards: docNav(k), html: `<div class="pad doc doc1">${docTop(k, d.title)}${docHero(k, d)}
      <div class="dkeys">${d.keys.map(([i, c, b, s]) => `<div class="dkey" style="--c:${c}"><span class="ki">${ic(i)}</span><b>${nbDot(b)}</b><span class="ks">${nbDot(s)}</span></div>`).join('')}</div>
      <div class="dlh"><h2>전문</h2><span class="xs">눌러서 펼쳐 봐요</span><button class="dtg" data-act="docAll" aria-pressed="${all}">${ic(all ? 'chevrons-down-up' : 'chevrons-up-down')}${all ? '모두 접기' : '모두 펼치기'}</button></div>
      <div class="dacc">${d.sections.map(([h, b], i) => `<div class="dit${open.has(i) ? ' on' : ''}" id="dsec${i}"><button class="dih" data-act="docT" data-v="${i}" aria-expanded="${open.has(i)}" aria-controls="dsec${i}b"><span class="dno">${docBadge(k, h)}</span><span class="f"><b>${docHead(h)}</b><span>${d.ones?.[i] || ''}</span></span>${ic('chevron-down')}</button><div class="dib dsec" id="dsec${i}b">${b}</div></div>`).join('')}</div>
      <div class="phone-only mt24">${docsFoot()}</div></div>` }
  }
  // 소개 · 청소년 보호정책 · AI 사용 안내: 머리 카드 → 조각마다 카드 (PC 는 오른쪽에 차례, 휴대폰은 위에 차례 칩)
  const toc = `<div class="wg"><h3>${ic('list')} 이 문서 차례</h3><nav class="dtoc2" aria-label="차례">${d.sections.map(([h], i) => `<a data-act="docJump" data-v="${i}">${h}</a>`).join('')}</nav></div>`
  return { title: d.title, cards: `${docNav(k)}${toc}`, html: `<div class="pad doc doc1 doc2">${docTop(k, d.title)}${docHero(k, d)}
    <nav class="dtoc phone-only" aria-label="차례">${d.sections.map(([h], i) => `<a data-act="docJump" data-v="${i}">${h}</a>`).join('')}</nav>
    ${d.sections.map(([h, b], i) => `<section class="dcard dsec" id="dsec${i}"><h2>${h}</h2>${b}</section>`).join('')}
    <div class="phone-only mt24">${docsFoot()}</div></div>` }
}
// 이용 규칙: 여덟 가지를 카드로 (같은 문서 가족)
function rulesView() {
  const d = { title: '이용 규칙', lead: '모여봄에서 함께 지킬 여덟 가지예요. 1분이면 읽어요. 자세한 약속은 이용약관과 청소년 보호정책에 있어요.', sections: [] }
  return { title: d.title, cards: docNav('rules'), html: `<div class="pad doc doc1">${docTop('rules', d.title)}${docHero('rules', d, false)}
    <div class="rgrid">${RC.map((r, i) => `<article class="rule" style="--c:${r.c}"><div class="rh"><span class="ri">${ic(r.i)}</span><span class="rn">${i + 1} / ${RC.length}</span></div><h2>${r.t}</h2><p>${nbDot(r.p)}</p><div class="rex">${ic('corner-down-right')}<span>${nbDot(r.ex)}</span></div></article>`).join('')}</div>
    ${MORE.x.rulesEx()}
    <div class="phone-only mt24">${docsFoot()}</div></div>` }
}
const SCREENS = {
  // ── 처음 · 가입 ──
  under14: { title: '만 14세 미만', layout: 'split', view: () => ({ html: `<div class="pad">
    <div class="top"><a href="#/feed" aria-label="첫 화면으로">${ic('arrow-left')}</a></div>
    <div class="c" style="padding-top:40px"><div class="circ" style="background:var(--bls);color:#2D5FC4">${ic('book-open')}</div><div class="h1 mt16">만 14세가 되면 만나요</div><p class="s mt8">가입과 글쓰기는 만 14세부터예요.<br>글 읽기와 에듀 강의는 가입하지 않아도 마음껏 할 수 있어요</p></div>
    <a class="btn wide mt24" href="#/edu">에듀로 가기</a><a class="btn wide gh mt8" href="#/signup">태어난 해를 잘못 골랐어요</a>
    <div class="note pk mt16">힘든 일이 있으면 언제든 1388(청소년 상담 · 24시간)에 연락해요 · 아무것도 저장하지 않았어요</div></div>` }) },
  signup: { title: '가입하기', layout: 'focus', view: () => {
    const f = S.signup
    const age = ageFromBirth(f.by, f.bm)
    if (f.step === 3) return { html: `<div class="pad">${steps(3)}<div class="h2 mt8">복구 코드를 꼭 저장해요</div><p class="s mt4">비밀번호를 잊었을 때 이 코드로만 바꿀 수 있어요. 운영진도 대신 찾아 줄 수 없어서, 지금 한 번만 보여 줘요.</p>
      <div class="codebox mt12">${f.recovery.split('-').map((x) => `<i>${esc(x)}</i>`).join('')}</div>
      <div class="row mt8"><button class="btn sm gh" data-act="copyCode" data-v="${esc(f.recovery)}">${ic('copy')} 복사</button><span class="xs">사진을 찍거나 종이에 적어 두세요</span></div>
      <label class="chk mt16"><input type="checkbox" data-bind="signup.saved" ${f.saved ? 'checked' : ''}><span>복구 코드를 저장했어요</span></label>
      <button class="btn wide mt16" data-act="signupDone">모여봄 시작하기</button></div>` }
    if (f.step === 2) return { html: `<div class="pad"><div class="top"><a data-act="signupBack">${ic('arrow-left')}</a><b class="h3">이름 뽑기</b></div>${steps(2)}
      ${kindSeg(age, f.kind, 'signupKind')}<div class="xs mt4 c">${age >= 20 ? '동물 · 빵 · 회사원 중에서 골라요' : '동물 · 빵 중에서 골라요 · 만 20세가 되면 회사원 이름표도 고를 수 있어요'}</div>
      <div class="pick">${f.tag ? AVU(f.tag, 120) : '<div class="spin"></div>'}<div class="nm">${esc(tagName(f.tag))}</div><div class="xs">다른 사람에게는 이 이름표만 보여요 · 30일에 한 번 바꿀 수 있어요</div><button class="btn gh" data-act="signupDraw">${ic('refresh-cw')} 다시 뽑기</button></div>
      <label class="chk"><input type="checkbox" data-bind="signup.agree" ${f.agree ? 'checked' : ''}><span>${docA('terms', '이용약관', 'lnk')} · <a class="lnk" data-sheet="rules">이용 규칙</a>을 지키고, <a class="lnk" data-sheet="privacy">개인정보 안내</a>(실명 · 아이디 · 태어난 해와 달)에 동의해요</span></label>
      <button class="btn wide mt16" data-act="signupDo">가입하기</button></div>` }
    const year = Number(today().slice(0, 4))
    return { html: `<div class="pad"><div class="top"><a href="#/feed" aria-label="첫 화면으로">${ic('arrow-left')}</a><b class="h3">가입하기</b></div>${steps(1)}
      <div class="lbl2">실명</div><input class="in" data-bind="signup.name" value="${esc(f.name)}" autocomplete="name" maxlength="20" placeholder="예: 홍길동">
      <div class="xs mt4">다른 사람에게는 보이지 않아요 · 문제가 생겼을 때 운영진 두 사람이 확인해야 볼 수 있어요</div>
      <div class="lbl2">아이디</div><input class="in" data-bind="signup.login" value="${esc(f.login)}" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="영어 소문자 · 숫자 · _ 4~20자">
      <div class="lbl2">비밀번호</div><input class="in" type="password" data-bind="signup.password" value="${esc(f.password)}" autocomplete="new-password" maxlength="64" placeholder="8자 이상">
      <div class="lbl2">비밀번호 한 번 더</div><input class="in" type="password" data-bind="signup.password2" value="${esc(f.password2)}" autocomplete="new-password" maxlength="64">
      <div class="lbl2">태어난 해와 달</div><div class="row"><select class="in" data-bind="signup.by" aria-label="태어난 해"><option value="">해</option>${Array.from({ length: 70 }, (_, i) => year - 13 - i).map((y) => `<option${String(y) === f.by ? ' selected' : ''}>${y}</option>`).join('')}</select><select class="in" data-bind="signup.bm" aria-label="태어난 달"><option value="">달</option>${Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map((m) => `<option value="${m}"${m === f.bm ? ' selected' : ''}>${Number(m)}월</option>`).join('')}</select></div>
      <div class="xs mt4">만 14세 확인 · 미성년자 제한 모임 · 회사원 이름표에만 써요. 다른 사람에게 보이지 않아요</div>
      <div class="note mt12">이메일 · 전화번호는 받지 않아요. 비밀번호를 잊으면 마지막에 받는 복구 코드로 바꿔요</div>
      <button class="btn wide mt16" data-act="signupNext">다음</button></div>` }
  } },
  login: { title: '로그인', layout: 'focus', view: () => ({ html: `<div class="pad"><div class="top"><a href="#/feed" aria-label="첫 화면으로">${ic('arrow-left')}</a><b class="h3">로그인</b></div>
    <div class="h1 mt8">다시 왔군요!</div>
    <div class="lbl2">아이디</div><input class="in" data-bind="login.login" value="${esc(S.login.login)}" autocomplete="username" autocapitalize="off" spellcheck="false">
    <div class="lbl2">비밀번호</div><input class="in" type="password" data-bind="login.password" autocomplete="current-password" data-enter="login">
    <button class="btn wide mt16" data-act="login">로그인</button>
    <div class="row mt12" style="justify-content:space-between"><a class="xs lnk" href="#/recover">비밀번호를 잊었어요</a><a class="xs lnk" href="#/signup">처음이에요 · 가입하기</a></div>
    <div class="xs mt16">로그인은 로그아웃할 때까지 유지돼요 · 90일 동안 안 쓰면 다시 로그인해요</div></div>` }) },
  recover: { title: '비밀번호 바꾸기', layout: 'focus', view: () => ({ html: S.rec.done ? `<div class="pad"><div class="h2 mt16">비밀번호를 바꿨어요</div><p class="s mt4">새 복구 코드예요. 예전 코드는 이제 못 써요.</p><div class="codebox mt12">${S.rec.done.split('-').map((x) => `<i>${esc(x)}</i>`).join('')}</div><button class="btn sm gh mt8" data-act="copyCode" data-v="${esc(S.rec.done)}">${ic('copy')} 복사</button><button class="btn wide mt16" data-act="recoverDone">저장했어요 · 시작하기</button></div>` : `<div class="pad"><div class="top"><a href="#/login">${ic('arrow-left')}</a><b class="h3">복구 코드로 비밀번호 바꾸기</b></div>
    <div class="lbl2">아이디</div><input class="in" data-bind="rec.login" value="${esc(S.rec.login)}" autocapitalize="off" spellcheck="false">
    <div class="lbl2">복구 코드</div><input class="in" data-bind="rec.code" value="${esc(S.rec.code)}" placeholder="ABCD-EFGH-JKLM" autocapitalize="characters" spellcheck="false">
    <div class="lbl2">새 비밀번호</div><input class="in" type="password" data-bind="rec.password" autocomplete="new-password" placeholder="8자 이상" data-enter="recover">
    <button class="btn wide mt16" data-act="recover">비밀번호 바꾸기</button>
    <div class="note mt12">복구 코드도 잃어버렸다면 운영진도 찾아 줄 수 없어요. 이메일을 받지 않아서 본인인지 확인할 방법이 없기 때문이에요</div></div>` }) },
  rules: { title: '이용 규칙', view: () => rulesView() },
  // ── 사이트 문서 (누구나 로그인 없이) ──
  about: { title: '모여봄 소개', view: () => docView('about') },
  terms: { title: '이용약관', load: async () => { const u = docOut('terms'); if (u) location.replace(u) }, view: () => docView('terms') },
  privacy: { title: '개인정보 처리방침', load: async () => { const u = docOut('privacy'); if (u) location.replace(u) }, view: () => docView('privacy') },
  youth: { title: '청소년 보호정책', view: () => docView('youth') },
  ai: { title: 'AI 사용 안내', view: () => docView('ai') },

  // ── 첫 화면 · 이야기 (진짜 커뮤니티처럼: #주제 탭 · 말머리 · 목록/카드 · 공지 · 조회수 · 답글) ──
  feed: { title: '첫 화면', tab: '홈', nav: '홈', load: async (topic) => {
    const ps = new URLSearchParams(topic === 'mine' ? { mine: 1 } : topic === 'saved' ? { saved: 1 } : topic ? { topic } : {})
    if (S.ftag) ps.set('tag', S.ftag)
    const home = !topic
    const [f, q, pz] = await Promise.all([api(`/api/feed?${ps}`), api('/api/question'), home ? api('/api/plaza').catch(() => null) : null, refreshMe(), home && S.me ? loadStudy().catch(() => null) : null,
      home && S.me && mondayKst() ? api('/api/me/week').then((w) => (S.data.weekme = w)).catch(() => null) : null, home && S.me && kst().h >= 21 ? api('/api/me/reflections').then((r) => (S.data.refl = r)).catch(() => null) : null])
    Object.assign(S.data, { feed: f, q, plaza: pz, topic: topic || null })
  }, view: (topic) => {
    const f = S.data.feed
    const q = S.data.q
    const mine = topic === 'mine' || topic === 'saved' // 내 이야기 · 저장한 글 (#주제가 아니에요)
    const board = topic && !mine ? topic : null
    const home = !topic // 첫 화면: 휴대폰은 한 줄, 태블릿 세로는 두 칸(왼쪽 질문 · 새 이야기 / 오른쪽 내 책상 · 광장)
    const desc = board ? (S.config.topics.find((x) => x[0] === board) || [])[1] || f.board?.desc || '' : ''
    const pins = !topic && !S.ftag ? (f.pinned || []).map(pinRow).join('') : ''
    const posts = pins ? f.posts.filter((p) => !p.pinned) : f.posts // 공지 줄에 있는 글은 목록에서 빼요
    const empty = `<div class="empty"><span class="stack">${[TAG_EX.동물, { kind: '빵', animal: '크루아상', mod: '코딩하는' }, TAG_EX.회사원].map((t) => AVU(t, 44)).join('')}</span><div class="h2">${S.ftag ? `'${esc(S.ftag)}' 말머리 이야기가 아직 없어요` : board ? '이 주제엔 아직 이야기가 없어요' : topic === 'mine' ? '아직 쓴 이야기가 없어요' : topic === 'saved' ? '저장한 글이 없어요' : '아직 조용해요'}</div><p class="s mt4">${topic === 'saved' ? '글을 열고 위의 책갈피를 누르면 여기에 모여요' : board || S.ftag || topic === 'mine' ? '첫 이야기를 남겨 볼까요?' : '모여봄이 막 문을 열었어요.<br>첫 이야기를 남기면 모두가 볼 수 있어요'}</p><a class="btn mt16" data-act="writeIn" data-v="${esc(board || '')}">${ic('plus')} ${S.me ? '첫 이야기 쓰기' : '가입하고 첫 이야기 쓰기'}</a><a class="lnk mt12" href="#/edu">에듀 강의 먼저 보기</a></div>`
    const list = curView() === 'card' ? `${pins ? `<div class="rows mb8">${pins}</div>` : ''}${posts.length ? posts.map(postCard).join('') : empty}` : posts.length || pins ? `<div class="rows">${pins}${posts.map((p) => postRow(p, board)).join('')}</div>${posts.length ? '' : empty}` : empty
    return { html: `<div class="pad wpad${home ? ' hpad' : ''}">
      ${home ? '<div class="htop">' : ''}${S.notices.length ? `<a class="note bl mb8 fnote" href="#/notices" title="공지 모아 보기">${ic('megaphone')}<span class="f1" data-ntext>${esc((S.notices[S.ni] || S.notices[0]).text)}</span>${S.notices.length > 1 ? `<span class="nidx tn" data-nidx>${S.ni + 1} / ${S.notices.length}</span>` : ''}${ic('chevron-right')}</a>` : ''}${home ? spStrip() : ''}
      ${S.me ? suspendedBox() : `<div class="hello2 mb8 fhello"><div class="f1"><b class="t">오늘 모여서 같이 보는 곳</b><div class="xs">만 14세 이상 청소년이 동물 이름표로 이야기해요 · 누구나 로그인 없이 읽고, 가입하면 공감 · 댓글 · 글쓰기 · 오늘의 질문 답 · 공부 타이머를 써요</div></div><a class="btn sm" data-sheet="join">가입하기</a></div>`}${home ? '</div>' : ''}
      ${board ? `<div class="bhead" style="--tc:${TCOLOR(board)}"><div class="f1"><b>${esc(board)}</b>${spBadge(board)}<div class="xs">${esc(desc)}</div></div>${S.me ? `<a class="btn sm gh" data-act="subToggle" data-v="${esc(board)}" aria-pressed="${!!f.sub}">${ic(f.sub ? 'bell-ring' : 'bell-plus')} ${f.sub ? '구독 중' : '구독'}</a>` : ''}${boardClosed(board) ? '<span class="kind y">끝남 · 읽기만</span>' : `<a class="btn sm" data-act="writeIn" data-v="${esc(board)}">${ic('pencil')} 글쓰기</a>`}</div>` : mine ? '' : heroQ(q)}
      <section class="nst${curView() === 'card' ? ' cardv' : ''}"><a class="newpill" data-act="feedNew" data-newpill hidden></a>${!topic ? `<div class="nsh"><b>새 이야기</b><span class="xs sp">오늘 새 글 ${f.postsToday ?? 0}</span></div>` : ''}
      <div class="btabs">${['전체', ...S.config.topics.map((x) => x[0])].map((x) => `<a class="${!mine && (board || '전체') === x ? 'on' : ''}" href="${x === '전체' ? '#/feed' : `#/feed/${encodeURIComponent(x)}`}" style="--tc:${x === '전체' ? 'var(--ink)' : TCOLOR(x)}">${esc(x)}</a>`).join('')}${topic === 'mine' ? '<a class="on">내 이야기</a>' : topic === 'saved' ? '<a class="on">저장한 글</a>' : ''}</div>
      <div class="lhead"><div class="tagf">${['', ...S.config.tags].map((x) => `<a class="${(S.ftag || '') === x ? 'on' : ''}" data-act="ftag" data-v="${esc(x)}">${x || '전체'}</a>`).join('')}</div><a class="vbtn${curView() === 'card' ? '' : ' on'}" data-act="view" data-v="list" aria-label="목록으로 보기">${ic('list')}</a><a class="vbtn${curView() === 'card' ? ' on' : ''}" data-act="view" data-v="card" aria-label="카드로 보기">${ic('layout-grid')}</a><a class="vbtn" href="#/swipe/feed${board ? `/${encodeURIComponent(board)}` : ''}" aria-label="한 장씩 넘겨 보기" title="한 장씩 넘겨 보기">${ic('gallery-horizontal')}</a></div>
      ${list}
      ${f.next ? '<button class="btn wide gh mt8" data-act="more">더 보기</button>' : ''}
      ${f.blockedCount ? `<div class="xs c mt8">안 보기로 한 사람 ${f.blockedCount}명의 글은 숨겼어요</div>` : ''}</section>${home ? `<div class="hside"><h2 class="sr1">한눈에 보기</h2>${S.me ? `<div class="phone-only hs1">${deskCard()}${startCard()}${reflPrompt()}${weekMeCard()}</div>` : ''}<div class="phone-only hs2">${plazaCard(f)}${f.week ? weekCard(f.week) : ''}</div></div><div class="phone-only hs3">${docsFoot()}</div>` : ''}</div>`,
      cards: deskFeedCards(f, topic),
      rail: `<h3>지금 모여 있는 사람</h3><div class="row"><span class="stack">${(f.recent || []).map((a) => AVU(a, 32)).join('')}</span><em class="live sp">${S.live}명</em></div><h4>공부방</h4><a class="stmini" href="#/study"><em class="live dk">같이 공부하기</em><b class="tm">공부방</b><div class="row"><span class="xs f1">공부 타이머 · 할 일 · D‑day</span><span class="btn sm">열기</span></div></a><h4 class="mt24">말머리</h4><div class="row" style="flex-wrap:wrap;gap:8px">${S.config.tags.map((x) => TG(x)).join('')}</div><div class="xs mt8">글 앞 색 이름표예요 · 위에서 골라 볼 수 있어요</div><div class="note pk mt16">힘들 땐 혼자 견디지 않아도 돼요 · 1388 · 109</div>` }
  } },
  post: { title: '이야기', nav: '홈', load: async (id) => {
    S.data.post = await api(`/api/posts/${encodeURIComponent(id)}`)
    S.reply = null
    S.cmOp = false
    if (S.cmPost !== id) S.cmMore = 0 // 다른 글을 열면 댓글은 다시 100개부터
    S.cmPost = id
  }, view: () => {
    const { post: p, comments: cs, more = [] } = S.data.post
    markSeen(p.id, p.comments)
    const ids = new Set(cs.map((c) => c.id))
    let tops = cs.filter((c) => !c.parentId || !ids.has(c.parentId))
    const kids = (id) => cs.filter((c) => c.parentId === id)
    // 도움 된 답: '질문' 글쓴이가 고른 댓글은 맨 위에 · 등록순 / 최신순
    const ansId = S.data.post.answerId
    const canAcc = !!S.me && p.mine && p.tag === '질문'
    if (S.cmSort === 'new') tops = [...tops].reverse()
    const ai = ansId ? tops.findIndex((c) => c.id === ansId || kids(c.id).some((k) => k.id === ansId)) : -1
    if (ai > 0) tops = [tops[ai], ...tops.slice(0, ai), ...tops.slice(ai + 1)]
    // 댓글이 아주 많으면 줄기 100개씩만 그려요 (2026-12-02 · 300개 글이 요소 1만 2천 개): 등록순은 최근 100개 + 위에 '이전 댓글 더 보기',
    //   최신순은 앞 100개 + 아래 '더 보기' — 새로 단 댓글은 늘 보이고, 도움 된 답은 늘 맨 위 · 글쓴이만 보기는 모두
    const pinA = ai >= 0 ? tops[0] : null
    const rest = pinA ? tops.slice(1) : tops
    const cmCut = Math.max(0, rest.length - 100 - (S.cmMore || 0))
    const vis = cmCut ? [...(pinA ? [pinA] : []), ...(S.cmSort === 'new' ? rest.slice(0, rest.length - cmCut) : rest.slice(cmCut))] : tops
    const cmMoreBtn = cmCut ? `<a class="btn wide gh mt8 mb8" data-act="cmMore">${ic(S.cmSort === 'new' ? 'chevron-down' : 'chevron-up')} ${S.cmSort === 'new' ? '댓글' : '이전 댓글'} 더 보기 · ${cmCut.toLocaleString()}개 남음</a>` : ''
    const meetP = S.data.post.meet
    const gOK = !S.me && S.config.guestWrite && !meetP // 손님 댓글 (모임 글은 빼고)
    const inMeet = !meetP || !!meetP.role || isStaff() // 모임 글 댓글은 모임 사람(과 운영진)만
    const canCm = (S.me && S.me.status !== 'suspended' && inMeet) || gOK
    const cmv = (c, re) => (c.gone ? `<div class="cm${re ? ' re' : ''}"><span class="av gone" style="width:32px;height:32px"></span><div class="f1 xs" style="padding-top:8px">지워진 댓글이에요</div></div>` : `<div class="cm${re ? ' re' : ''}${c.id === ansId ? ' ans' : ''}">${AVU(c.author, re ? 26 : 30)}<div class="f1"><div class="row"><b class="t">${NAME(c.author)}</b>${WHO(c.author)}${c.op ? '<span class="opb">글쓴이</span>' : ''}${c.id === ansId ? `<span class="ansb">${ic('badge-check')}도움 된 답</span>` : ''}<span class="xs">${when(c.createdAt)}${c.editedAt ? ' · 고침' : ''}</span>${S.me || c.guest ? `<a class="sp xs" data-sheet="cmMenu" data-v="${c.id}" aria-label="댓글 메뉴">${ic('ellipsis')}</a>` : ''}</div><div class="tx">${c.hidden ? '<span class="xs" style="color:#C2306A">숨겨진 댓글이에요 · 나에게만 보여요</span><br>' : ''}${nl(c.body)}</div>${canCm || (canAcc && !c.mine && !c.hidden) ? `<div class="cmas">${canCm ? `<a class="cma" data-act="replyTo" data-v="${c.id}">${ic('corner-down-right')} 답글</a>` : ''}${canAcc && !c.mine && !c.hidden ? `<a class="cma acc${c.id === ansId ? ' on' : ''}" data-act="acceptAns" data-v="${c.id}">${ic('badge-check')} ${c.id === ansId ? '도움 된 답 풀기' : '도움 된 답으로'}</a>` : ''}</div>` : ''}</div></div>`)
    const target = S.reply ? cs.find((c) => c.id === S.reply && !c.gone) : null
    const gForm = `<div class="bottomin gform">${target ? `<div class="rbar">${ic('corner-down-right')} <b>${NAME(target.author)}</b>에게 답글 다는 중<a class="sp lnk" data-act="replyCancel">취소</a></div>` : ''}<textarea class="in f1" rows="1" data-bind="form.comment" maxlength="500" placeholder="손님으로 ${target ? '답글' : '댓글'} 달기">${esc(S.form.comment || '')}</textarea><div class="row gpw"><input class="in" type="password" data-bind="form.gpw" value="${esc(S.form.gpw || '')}" maxlength="20" autocomplete="new-password" placeholder="글 비밀번호 4~20자" aria-label="글 비밀번호"><label class="chk"><input type="checkbox" data-bind="form.gage" ${S.form.gage ? 'checked' : ''}><span class="xs">만 14세 이상</span></label><button class="btn sm" data-act="gComment">보내기</button></div><div class="xs">'지나가던 ○○'로 보여요 · 연락처는 올릴 수 없어요 · 글 비밀번호로 고치거나 지워 달라고 할 수 있어요 · <a class="lnk" data-sheet="join">가입하기</a></div></div>`
    const bottom = !S.me ? (gOK ? gForm : `<div class="bottomin"><span class="xs f1">${meetP ? '가입하고 모임에 들어가면 댓글을 달 수 있어요' : '가입하면 댓글 · 답글을 달고 공감 스티커를 붙일 수 있어요'}</span><a class="btn sm" data-sheet="join">가입하기</a></div>`) : S.me.status === 'suspended' ? '<div class="bottomin"><span class="xs">쉬는 동안은 댓글을 쓸 수 없어요</span></div>' : !inMeet ? `<div class="bottomin"><span class="xs f1">모임에 들어가면 댓글을 달 수 있어요</span><a class="btn sm" href="#/meet/${meetP.id}">모임으로</a></div>` : `<div class="bottomin">${target ? `<div class="rbar">${ic('corner-down-right')} <b>${NAME(target.author)}</b>에게 답글 다는 중<a class="sp lnk" data-act="replyCancel">취소</a></div>` : ''}${MEAV(30)}<textarea class="in f1" rows="1" data-bind="form.comment" maxlength="500" placeholder="${target ? '답글 달기' : '댓글 달기'} · 연락처는 올릴 수 없어요">${esc(S.form.comment || '')}</textarea><button class="btn sm" data-act="comment">보내기</button></div>`
    return { html: `<div class="pad" style="padding-bottom:24px">
      <div class="top"><a data-act="back" aria-label="뒤로">${ic('arrow-left')}</a>${meetP ? `<a class="bname" href="#/meet/${meetP.id}" style="--tc:#2F9A5E">${ic(meetP.locked ? 'lock' : 'users-round')} ${esc(meetP.name)}</a>` : `<a class="bname" href="#/feed/${encodeURIComponent(p.topic)}" style="--tc:${TCOLOR(p.topic)}">${esc(p.topic)}</a>`}<span class="sp"></span>${p.hidden ? '' : SHARE(`/post/${p.id}`)}${S.me && !meetP ? `<a class="savb${S.data.post.saved ? ' on' : ''}" data-act="savePost" aria-pressed="${!!S.data.post.saved}" aria-label="${S.data.post.saved ? '저장 빼기' : '저장하기'}" title="${S.data.post.saved ? '저장 빼기' : '저장하기'}">${ic(S.data.post.saved ? 'bookmark-check' : 'bookmark')}</a>` : ''}${S.me || p.guest ? `<a data-sheet="postMenu" aria-label="더 보기">${ic('ellipsis')}</a>` : ''}</div>
      <div class="rdbar sticky" aria-hidden="true"><i data-rd style="width:0%"></i></div>
      ${p.hidden ? `<div class="note pk mb8">운영진이 숨긴 글이에요 · 이유: ${esc(p.hiddenReason || '')} · 나에게만 보여요${p.mine ? ` · <a class="lnk" data-act="appealOpen" data-v="post|${p.id}">다시 봐 달라고 요청하기</a>` : ''}</div>` : ''}
      ${p.pinned ? `<div class="note mb8">${ic('pin')} 운영진이 공지로 고정한 글이에요</div>` : ''}
      <div class="phead">${TG(p.tag)}${p.answered ? '<span class="slv">해결</span>' : ''}<h1 class="h2 mt8">${esc(p.title)}</h1><div class="row mt12">${AVU(p.author, 36)}<div class="f1"><b class="t">${NAME(p.author)}</b>${WHO(p.author)}<div class="xs">${when(p.createdAt)}${p.editedAt ? ' · 고침' : ''} · 조회 ${p.views} · 댓글 ${p.comments}</div></div></div></div>
      <div class="pbody mdx">${rich(p.body)}</div>
      ${p.images?.length ? `<div class="pimgs n${Math.min(p.images.length, 4)}">${p.images.map((id, i) => `<a href="/media/${id}.jpg" data-act="lbOpen" data-v="${i}" aria-label="사진 ${i + 1} 크게 보기"><img loading="lazy" decoding="async" src="/media/${id}${p.images.length > 1 ? '_s' : ''}.jpg" alt="${esc(S.data.post.imageAlts?.[i] || `글에 붙은 사진 ${i + 1}`)}" loading="lazy"></a>`).join('')}</div>` : ''}
      ${S.data.post.poll ? pollView(S.data.post.poll, p.id) : ''}
      <div class="mt16">${stickerRow('post', p.id, p.reactions, p.myReaction)}</div>
      <div class="hr"></div>
      <div class="cmhd"><div class="lbl2">댓글 ${p.comments}</div>${cs.filter((c) => !c.gone).length > 1 ? `<div class="cmbar"><div class="seg sm" role="radiogroup" aria-label="댓글 순서">${[['old', '등록순'], ['new', '최신순']].map(([k, t]) => `<span class="${(S.cmSort || 'old') === k ? 'on' : ''}" data-act="cmSort" data-v="${k}" role="radio" aria-checked="${(S.cmSort || 'old') === k}">${t}</span>`).join('')}</div><a class="chip${S.cmOp ? ' on' : ''}" data-act="cmOp" aria-pressed="${!!S.cmOp}">${ic('user-round')} 글쓴이만</a></div>` : ''}</div>
      ${(S.cmOp ? cs.filter((c) => c.op && !c.gone).map((c) => cmv(c)).join('') || '<div class="xs">글쓴이가 단 댓글이 없어요</div>' : `${S.cmSort === 'new' ? '' : cmMoreBtn}${vis.map((c) => cmv(c) + kids(c.id).map((k) => cmv(k, true)).join('')).join('')}${S.cmSort === 'new' ? cmMoreBtn : ''}`) || '<div class="xs">첫 댓글을 남겨 봐요</div>'}
      <div class="phone-only">${more.length && meetP ? `<div class="lbl2 mt16">${esc(meetP.name)} 다른 이야기</div><div class="rows">${more.map((m) => postRow(m, true)).join('')}</div><a class="btn wide gh mt8" href="#/meet/${meetP.id}">모임으로</a>` : more.length ? `<div class="lbl2 mt16">${esc(p.topic)} 다른 이야기</div><div class="rows">${more.map((m) => postRow(m, true)).join('')}</div><a class="btn wide gh mt8" href="#/feed/${encodeURIComponent(p.topic)}">${esc(p.topic)} 목록으로</a>` : ''}</div>
      </div>${bottom}`,
      cards: deskPostCards(more, meetP, p),
      rail: '' }
  } },
  write: { title: '새 이야기', nav: '홈', view: () => {
    const d = S.draft
    const guest = !S.me
    const gEdit = !!d.gid
    const editing = !!(d.id || gEdit)
    const extra = !guest && !editing
    const imgs = d.images || []
    const tagLock = !!(d.poll || d.hasPoll)
    const where = d.meet
      ? `<div class="lbl2" style="margin-top:2px">모임</div><div class="row" style="gap:8px"><span class="chip on" style="margin:0">${ic(d.meet.locked ? 'lock' : 'users-round')} ${esc(d.meet.name)}</span>${editing ? '' : '<a class="xs lnk" data-act="draftUnmeet">모임 말고 #주제에 쓰기</a>'}</div>`
      : `<div class="lbl2" style="margin-top:2px">#주제</div><div class="chips wrap" style="margin:0">${S.config.topics.map(([x]) => `<a class="chip${d.topic === x ? ' on' : ''}" data-act="draftTopic" data-v="${esc(x)}">${esc(x)}</a>`).join('')}</div>`
    const tags = tagLock
      ? `<div class="lbl2">말머리</div><div class="row" style="gap:8px;margin:0 0 12px">${TG('투표')}<span class="xs">투표가 있는 글은 말머리가 저절로 '투표'예요</span></div>`
      : `<div class="lbl2">말머리</div><div class="chips wrap" style="margin:0 0 12px">${S.config.tags.map((x) => `<a class="chip${(d.tag || '잡담') === x ? ' on' : ''}" data-act="pick" data-v="draft.tag|${esc(x)}">${esc(x)}</a>`).join('')}</div>`
    const tools = `<div class="mdtool" role="toolbar" aria-label="글 꾸미기">${d.preview ? '' : FMT.map((f, i) => `<a class="mtool" data-act="fmt" data-v="${i}" aria-label="${f.l}" title="${f.l}">${ic(f.k)}</a>`).join('')}<a class="mtool wide${d.preview ? ' on' : ''}" data-act="mdPreview" aria-label="${d.preview ? '이어 쓰기' : '미리 보기'}" title="${d.preview ? '이어 쓰기' : '미리 보기'}">${ic(d.preview ? 'pencil' : 'eye')}<span>${d.preview ? '이어 쓰기' : '미리 보기'}</span></a></div>`
    const body = d.preview
      ? `<div class="pbody mdx pvbox">${d.body.trim() ? rich(d.body) : '<span class="xs">아직 쓴 내용이 없어요</span>'}</div>`
      : `<div class="wbox"><textarea class="in" data-bind="draft.body" maxlength="2000" rows="10" placeholder="무슨 이야기를 할까요? · 줄 맨 앞에서 / 를 누르면 꾸미기 메뉴가 나와요">${esc(d.body)}</textarea></div>`
    const adds = extra ? `<div class="row mt8" style="gap:8px;flex-wrap:wrap;align-items:stretch">${d.poll ? '' : `<a class="chip" data-act="pollOn" style="margin:0">${ic('vote')} 투표 넣기</a>`}${S.config.uploads ? '' : `<span class="chip" style="margin:0;opacity:.5">${ic('image')} 사진 · 아직 꺼져 있어요</span>`}</div>` : ''
    const photos = extra && S.config.uploads ? `<div class="thumbs">${imgs.map((id, i) => `<span class="thumb"><img src="/media/${id}_s.jpg" alt="올린 사진 ${i + 1}"><a data-act="imgDel" data-v="${i}" aria-label="사진 ${i + 1} 빼기">${ic('x')}</a></span>`).join('')}${S.upl ? '<span class="thumb add off" aria-label="올리는 중"><span class="spin" style="width:22px;height:22px;margin:0;border-width:2.5px"></span></span>' : imgs.length < 4 ? `<label class="thumb add">${ic('image-plus')}<span>사진 ${imgs.length}/4</span><input type="file" accept="image/*" multiple data-upload hidden></label>` : ''}</div>${imgs.length ? `<div class="alts">${imgs.map((id, i) => `<input class="in" data-bind="draft.alts.${id}" maxlength="100" value="${esc(d.alts?.[id] || '')}" placeholder="사진 ${i + 1} 한 줄 설명 · 화면 읽기 도구가 읽어 줘요 (적지 않아도 돼요)" aria-label="사진 ${i + 1} 설명">`).join('')}</div>` : ''}<div class="xs mt4">얼굴 · 교복 · 학교 · 집 주소가 보이지 않게 · 위치 같은 숨은 정보는 지우고 올려요</div>` : ''
    const poll = extra && d.poll ? `<div class="pedit"><div class="row"><b class="t f1">${ic('vote')} 투표</b><a class="xs lnk" data-act="pollOff">투표 빼기</a></div>${d.poll.options.map((o, i) => `<div class="row mt8"><input class="in f1" data-bind="draft.poll.options.${i}" value="${esc(o)}" maxlength="40" placeholder="보기 ${i + 1}" aria-label="보기 ${i + 1}">${d.poll.options.length > 2 ? `<a class="ibtn" data-act="pollDel" data-v="${i}" aria-label="보기 ${i + 1} 빼기">${ic('x')}</a>` : ''}</div>`).join('')}${d.poll.options.length < 4 ? `<a class="chip" data-act="pollAdd" style="display:inline-block;margin:8px 0 0">${ic('plus')} 보기 더하기</a>` : ''}<div class="lbl2">언제까지</div><div class="seg">${['1', '3', '7'].map((x) => `<span class="${String(d.poll.days) === x ? 'on' : ''}" data-act="pick" data-v="draft.poll.days|${x}">${x}일</span>`).join('')}</div><div class="xs mt8">결과는 고른 뒤에 보여요 · 누가 무엇을 골랐는지는 보여 주지 않아요</div></div>` : ''
    const pw = guest || gEdit ? `<div class="lbl2">글 비밀번호</div><input class="in" type="password" data-bind="draft.password" value="${esc(d.password || '')}" maxlength="20" autocomplete="${gEdit ? 'off' : 'new-password'}" placeholder="${gEdit ? '처음에 정한 글 비밀번호' : '4~20자 · 고치거나 지워 달라고 할 때 써요'}">${guest && !gEdit ? `<label class="chk mt12"><input type="checkbox" data-bind="draft.age" ${d.age ? 'checked' : ''}><span>만 14세 이상이에요 <span class="xs">· 한 기기에서 한 번만 확인해요</span></span></label><div class="note bl mt12">손님 글은 '지나가던 ○○'로 보여요 · 글 비밀번호는 되돌릴 수 없게 바꿔 저장해요 · IP 꼬리표는 90일 동안 남아요 · 투표 · 사진 · 모임 글은 가입한 뒤에 써요${S.config.guestReview ? ' · 지금은 손님 첫 글을 운영진이 보고 나서 보여 줘요' : ''}</div>` : ''}` : ''
    const title = gEdit ? '손님 글 고치기' : d.id ? '이야기 고치기' : guest ? '손님으로 쓰기' : d.meet ? '모임에 쓰기' : '새 이야기'
    const fold = MODE === 'phone' && !S.wopen && !d.meet // 휴대폰: #주제 · 말머리를 한 줄로 접어 두고 누르면 펴요
    const nDraft = S.me && !editing ? drafts().length : 0
    // 운영진에게만 보내기: 회원 · 새 글이면 늘 — 도움말 · 이용약관 · 처리방침이 말하는 길이에요 (전에는 힘든 낱말 판에만 있었어요 · 12-04) · 쉬는 중에도 열려 있어요
    const toStaff = S.me && !editing ? `<a class="li mt8 wstaff" data-act="postStaff">${ic('lock')}<span class="f1 t">운영진에게만 보내기<div class="xs">글은 올라가지 않고 운영진만 봐요 · 답은 알림으로 와요${d.poll || imgs.length ? ' · 사진 · 투표는 빠져요' : ''}</div></span>${ic('chevron-right')}</a>` : ''
    return { title, html: `<div class="pad">
      <div class="top"><a data-act="back" aria-label="닫기">${ic('x')}</a><b class="h3">${title}</b><span class="sp"></span>${nDraft ? `<a class="btn sm gh wdr" data-sheet="drafts" aria-label="초안함 ${nDraft}개" title="초안함">${ic('archive')} ${nDraft}</a>` : ''}<button class="btn sm" data-act="post"${S.me?.status === 'suspended' || S.upl ? ' disabled' : ''}>${editing ? '고치기' : '올리기'}</button></div>
      ${suspendedBox()}
      ${d.restored && !editing ? `<div class="note bl mb8 dnote">${ic('history')}<span class="f1">쓰다 만 글을 불러왔어요 · 이 기기에만 7일 동안 남아요</span><a class="lnk" data-act="draftNew">새 글로 쓰기</a></div>` : ''}
      ${fold ? `<a class="wsum" data-act="wopen" aria-expanded="false">${ic('hash')}<b>${esc(d.topic)}</b>${TG(tagLock ? '투표' : d.tag || '잡담')}<span class="sp xs">#주제 · 말머리 바꾸기</span>${ic('chevron-down')}</a>` : `${where}
      ${tags}`}
      <input class="in" data-bind="draft.title" maxlength="60" placeholder="제목" value="${esc(d.title)}">
      ${tools}${body}
      ${adds}${photos}${poll}${pw}
      <div class="note mt12">${editing ? "고치면 글에 '고침'이 붙어요 · " : ''}${d.hasPoll ? '투표 보기는 고칠 수 없어요 · ' : ''}${d.hasImages ? '사진은 고칠 수 없어요 · ' : ''}연락처 · 학교와 반 · 사는 곳 · 단톡방 링크는 올릴 수 없어요. 올리기 전에 모여봄이 한 번 더 살펴봐요</div>${toStaff}</div>`,
      rail: `<h3>올리기 전에</h3><div class="t" style="line-height:1.9">${ic('check')} 나와 친구 정보는 빼요<br>${ic('check')} 글은 비판해도 사람은 공격하지 않기<br>${ic('check')} 남의 글 · 사진은 출처를</div><h4 class="mt24">글 꾸미기</h4><div class="mdhelp">${[['/', '줄 맨 앞에서 메뉴'], ['**굵게**', '<b>굵게</b>'], ['==형광펜==', '<span class="hl-y">형광펜</span>'], ['~~취소선~~', '<s>취소선</s>'], ['## 제목', '<b>제목</b>'], ['- 목록', '• 목록'], ['> 인용', '인용 상자']].map(([a, b]) => `<div><span class="ic2">${esc(a)}</span><span>${b}</span></div>`).join('')}</div><h4 class="mt24">말머리</h4><div class="t" style="line-height:1.9">${S.config.tags.map((x) => TG(x)).join(' ')}<br><span class="xs">질문은 답을 받고 싶을 때 · 인증은 공부 · 운동 기록</span></div>` }
  } },
  topics: { title: '주제', tab: '주제', nav: '주제', load: async () => { S.data.topics = await api('/api/topics') }, view: () => ({ html: `<div class="pad wpad tpad">
    <div class="top"><span class="big">주제</span><span class="xs sp">#주제마다 최근 이야기</span></div>
    ${S.data.topics.topics.map((x) => `<div class="board" style="--tc:${TCOLOR(x.tag)}"><a class="bh" href="#/feed/${encodeURIComponent(x.tag)}"><b>${esc(x.tag)}</b>${x.special ? spBadge(x.tag, x) : ''}<span class="xs f1 ell">${esc(x.desc)}</span>${x.today ? `<em class="nwc">오늘 ${x.today}</em>` : ''}${ic('chevron-right')}</a>${x.posts.length ? x.posts.map((p) => `<a class="brow" href="#/post/${p.id}">${TG(p.tag)}<span class="ell f1">${esc(p.title)}</span>${p.comments ? `<em class="cc">[${p.comments}]</em>` : ''}${isNew(p.createdAt) ? '<i class="nw">N</i>' : ''}<span class="xs">${when(p.createdAt)}</span></a>`).join('') : `<a class="brow xs" data-act="writeIn" data-v="${esc(x.tag)}">아직 이야기가 없어요 · 첫 글 쓰기</a>`}<div class="bf xs">이야기 ${x.count}${x.people ? ` · 오늘 쓴 사람 ${x.people}명` : ''}</div></div>`).join('')}
    ${pastBoards()}<a class="li mt8" href="#/meets">${MICO({})}<span class="f1 t">작은 모임<div class="xs">취미 · 공부 · 동아리끼리 · 잠긴 모임도 있어요</div></span>${ic('chevron-right')}</a></div>`, cards: `${qCard()}${eduCard()}${safeCard()}` }) },
  answers: { title: '오늘의 질문', tab: '홈', nav: '홈', load: async (day) => { S.data.q = await api(`/api/question${day ? `?${new URLSearchParams({ day })}` : ''}`) }, view: () => {
    const q = S.data.q
    const past = q.day !== today()
    const pastList = q.past.map((x) => `<a class="li" href="#/answers/${x.day}" style="align-items:flex-start"><div class="f1"><div class="xs">${esc(dayLabel(x.day))} · ${x.count}명 답함</div><b class="t">${esc(x.question)}</b></div>${ic('chevron-right')}</a>`).join('')
    const mineRow = q.mine ? `<div class="myans2">${MEAV(24)}<span class="f1">${esc(q.mine.body)}</span>${past ? '' : `<a class="xs" data-act="delAnswer" data-v="${q.mine.id}">지우기</a>`}</div>` : ''
    return { title: past ? '지난 질문' : '오늘의 질문', html: `<div class="pad">
      <div class="top"><a href="${past ? '#/answers' : '#/feed'}" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">${past ? '지난 질문' : '오늘의 질문'}</b><span class="xs sp">${esc(dayLabel(q.day))}</span></div>
      <div class="qdark"><div class="lb"><b>${past ? '지난 질문' : '오늘의 질문'}</b><span class="sp">${q.count}명 답함</span></div><b class="qt">${esc(q.question)}</b>
      ${past ? mineRow || '<div class="xs">지난 질문은 답을 구경만 할 수 있어요</div>' : !S.me ? '<div class="row"><span class="xs f1">가입하면 한 줄로 답할 수 있어요</span><a class="btn sm" data-sheet="join">가입하기</a></div>' : q.mine ? mineRow : S.me.status === 'suspended' ? '<div class="xs">쉬는 동안은 답할 수 없어요</div>' : `<div class="row"><input class="in f1" data-bind="form.answer" value="${esc(S.form.answer || '')}" maxlength="100" placeholder="한 줄이면 충분해요" data-enter="answer"><button class="btn sm" data-act="answer">보내기</button></div><div class="xs mt4">답은 이름표와 함께 보여요 · 말하기 어려우면 '패스'도 좋아요</div>`}</div>
      <div class="row mt8" style="gap:8px;flex-wrap:wrap">${q.answers.length ? `<a class="btn sm gh" href="#/swipe/answers${past ? `/${q.day}` : ''}">${ic('gallery-horizontal')} 한 장씩 넘겨 보기</a>` : ''}${S.me && S.me.status !== 'suspended' ? `<a class="btn sm gh" data-sheet="qSuggest">${ic('lightbulb')} 질문 제안하기</a>` : ''}</div>
      <div class="ansgrid">${q.answers.map((a) => `<div class="acd"><div class="row">${AVU(a.author, 24)}<span class="xs ell f1">${NAME(a.author)} · ${when(a.createdAt)}</span>${a.mine || !S.me ? '' : `<a class="xs" data-sheet="ansMenu" data-v="${a.id}" aria-label="답 메뉴">${ic('ellipsis')}</a>`}</div><div class="at">${esc(a.body)}</div><div class="meta">${STK.slice(0, 3).map((s) => `<a data-act="react" data-v="answer|${a.id}|${s.k}" style="${a.myReaction === s.k ? 'font-weight:700;color:var(--ac)' : ''}">${STKI(s.k)} ${a.reactions[s.k] || ''}</a>`).join('')}</div></div>`).join('') || `<div class="xs">${past ? '이날은 답이 없었어요' : '아직 답이 없어요. 첫 답을 남겨요'}</div>`}</div>
      <div class="xs c mt12">새로 온 답부터 보여요 · 인기 순은 없어요</div>
      <div class="pastq"><div class="lbl2 mt16">지난 질문</div>${pastList}</div></div>`,
      rail: `<h3>지난 질문</h3>${pastList}` }
  } },
  meets: { title: '모임', tab: '모임', nav: '모임', load: async () => { S.data.meets = await api('/api/meets'); S.mshow = 0 }, view: () => {
    const L = S.data.meets.list
    const mine = L.filter((m) => m.myRole || m.myStatus === 'wait' || m.status !== 'ok')
    const restAll = L.filter((m) => !mine.includes(m))
    const rest = meetFilter(restAll)
    const shown = rest.slice(0, S.mshow || MEET_PAGE) // 모임이 많으면 30개씩 (휴대폰에서 200장을 한 번에 그리면 무거워요)
    return { html: `<div class="pad wpad">
      <div class="top"><span class="big">모임</span><span class="sp"></span>${!S.me ? '<a class="btn sm" data-sheet="join">가입하고 모임 만들기</a>' : S.me.status === 'suspended' ? '' : `<a class="btn sm" data-sheet="meetNew">${ic('plus')} 모임 만들기</a>`}</div>
      <p class="s mdesc">취미 · 공부 · 동아리끼리 모여요. 열린 모임은 누구나 읽고, 잠긴 모임은 들어간 사람만 봐요.</p>
      ${mine.length ? `<div class="mlh"><h2>내 모임</h2><span class="xs">${mine.length}</span></div><div class="mgrid2">${mine.map(meetCard).join('')}</div>` : ''}
      <div class="mlh"><h2>모임 둘러보기</h2><span class="xs" data-res>${rest.length}개${rest.length > 1 ? ' · 최근 이야기 순' : ''}</span></div>${meetFilterBar(restAll)}
      <div data-res>${rest.length ? `<div class="mgrid2" data-mrest>${shown.map(meetCard).join('')}</div>${rest.length > shown.length ? `<a class="btn wide gh mt12" data-act="meetMore">${ic('chevron-down')} 모임 더 보기 · ${shown.length} / ${rest.length}</a>` : ''}` : `<div class="empty"><div class="circ" style="background:#E3F3EA;color:#2F9A5E">${ic('users-round')}</div><div class="h2">${restAll.length ? '고른 조건에 맞는 모임이 없어요' : mine.length ? '다른 모임은 아직 없어요' : '아직 모임이 없어요'}</div><p class="s mt4">같은 취미 · 같은 동아리끼리 첫 모임을 열어 봐요</p>${S.me && S.me.status !== 'suspended' ? `<a class="btn mt16" data-sheet="meetNew">${ic('plus')} 모임 만들기</a>` : ''}</div>`}</div>
      </div>`,
      rail: `<h3>모임은</h3><div class="t" style="line-height:1.9">${ic('check')} 회원 누구나 열어요 (대표는 3개까지)<br>${ic('check')} 잠긴 모임 · 미성년자 제한은 운영진이 확인한 뒤 열려요<br>${ic('check')} 모임 공부방을 열 수 있어요<br>${ic('check')} 운영진은 안전을 위해 잠긴 모임 안도 볼 수 있어요</div>` }
  } },
  meet: { title: '모임', tab: '모임', nav: '모임', load: async (id) => {
    S.data.meet = await api(`/api/meets/${encodeURIComponent(id)}`)
    S.form.mintro = undefined
    S.form.mstudy = undefined
    S.form.mgoal = undefined
  }, view: (id, sub) => (sub === 'manage' ? meetManage() : meetView()) },
  swipe: { title: '한 장씩 넘겨 보기', layout: 'focus', load: async (kind, x) => {
    S.swI = 0
    if (kind === 'answers') S.data.q = await api(`/api/question${x ? `?${new URLSearchParams({ day: x })}` : ''}`)
    else S.data.feed = await api(`/api/feed${x ? `?${new URLSearchParams({ topic: x })}` : ''}`)
  }, view: (kind, x) => {
    const ans = kind === 'answers'
    const items = ans ? S.data.q.answers : S.data.feed.posts.filter((p) => !p.hidden)
    const back = ans ? (x ? `#/answers/${x}` : '#/answers') : x ? `#/feed/${encodeURIComponent(x)}` : '#/feed'
    const card = ans
      ? (a) => `<div class="swc"><div class="swcard"><div class="swq">${esc(S.data.q.question)}</div><div class="swt">${esc(a.body)}</div><div class="row">${AVU(a.author, 28)}<b class="t">${NAME(a.author)}</b>${WHO(a.author)}<span class="xs sp">${when(a.createdAt)}</span></div><div class="meta">${STK.slice(0, 3).map((s) => `<a data-act="react" data-v="answer|${a.id}|${s.k}" style="${a.myReaction === s.k ? 'font-weight:700;color:var(--ac)' : ''}">${STKI(s.k)} ${a.reactions[s.k] || ''}</a>`).join('')}</div></div></div>`
      : (p) => `<div class="swc"><a class="swcard" href="#/post/${p.id}">${p.images?.length ? `<img class="swimg" src="/media/${p.images[0]}.jpg" alt="" loading="lazy">` : ''}<div class="row">${TG(p.tag)}<span class="xs" style="color:${TCOLOR(p.topic)};font-weight:700">${esc(p.topic)}</span><span class="xs sp">${when(p.createdAt)}</span></div><b class="swh">${esc(p.title)}</b><div class="swb">${esc(plain(p.body))}</div><div class="row who">${AVU(p.author, 26)}<span class="t">${NAME(p.author)}</span>${WHO(p.author)}<span class="xs sp">조회 ${p.views} · 댓글 ${p.comments}${stickerSum(p.reactions) ? ` · 공감 ${stickerSum(p.reactions)}` : ''}</span></div><span class="btn sm go">글 열기</span></a></div>`
    return { html: `<div class="pad swpad">
      <div class="top"><a href="${back}" aria-label="닫기">${ic('x')}</a><b class="h3 ell">${ans ? (x ? '지난 질문 답' : '오늘의 질문 답') : x ? esc(x) : '첫 화면 이야기'} · 한 장씩</b><span class="xs sp" data-swn>${items.length ? `1 / ${items.length}` : ''}</span></div>
      ${items.length ? `<div class="swp" data-swipe>${items.map(card).join('')}</div><div class="swnav"><a class="ibtn" data-act="swGo" data-v="-1" aria-label="앞 장">${ic('chevron-left')}</a><span class="xs">${MODE === 'desk' ? '단추나 ← → 키로 넘겨요' : '옆으로 밀어서 넘겨요'}</span><a class="ibtn" data-act="swGo" data-v="1" aria-label="다음 장">${ic('chevron-right')}</a></div>` : `<div class="empty"><div class="h2">아직 넘겨 볼 게 없어요</div><a class="btn gh mt16" href="${back}">돌아가기</a></div>`}
    </div>` }
  } },
  search: { title: '찾기', nav: '홈', load: async (qq) => {
    S.form.sq = qq || ''
    S.data.search = qq ? await api(`/api/search?${new URLSearchParams({ q: qq, ...(S.stopic ? { topic: S.stopic } : {}), ...(S.stag ? { tag: S.stag } : {}) })}`) : null
  }, view: () => {
    const r = S.data.search
    let recent = []
    try {
      recent = JSON.parse(lsGet('mb-sq')) || []
    } catch {}
    const tab = S.stab || '전체'
    const posts = r ? r.posts : []
    const lessons = r ? r.lessons : []
    const chip = (x) => `<span class="chip sqc"><a href="#/search/${encodeURIComponent(x)}">${esc(x)}</a><a data-act="sqDel" data-v="${esc(x)}" aria-label="'${esc(x)}' 지우기">${ic('x')}</a></span>`
    const recentRow = r && recent.length ? `<div class="chips wrap sqrow"><span class="xs">최근</span>${recent.slice(0, 6).map(chip).join('')}</div>` : ''
    const body = !r ? `${recent.length ? `<div class="lbl2">최근 찾은 말</div><div class="chips wrap" style="margin:0">${recent.map(chip).join('')}<a class="chip" data-act="clearSearches">${ic('trash-2')} 모두 지우기</a></div>` : ''}<div class="lbl2">#주제로 둘러보기</div><div class="chips wrap" style="margin:0">${S.config.topics.map(([x]) => `<a class="chip" href="#/feed/${encodeURIComponent(x)}">${esc(x)}</a>`).join('')}</div><div class="note bl mt16">이야기 제목 · 내용과 에듀 강의를 찾아요 · 두 글자 이상</div>`
      : !posts.length && !lessons.length ? `${S.stopic || S.stag ? searchFilters() : ''}<div class="empty"><div class="circ" style="background:var(--g)">${ic('search-x')}</div><div class="h2">'${esc(r.q)}'에 맞는 글이 없어요</div><p class="s mt4">다른 말로 찾아보거나 #주제를 둘러봐요</p><a class="btn mt16" href="#/topics">${ic('hash')} #주제 둘러보기</a>${S.me ? `<a class="btn gh mt8" data-act="writeIn" data-v="">${ic('pencil')} 궁금한 걸 글로 묻기</a>` : ''}</div>${recentRow}`
      : `${recentRow}${searchFilters()}<div class="seg mt8">${[['전체', posts.length + lessons.length], ['이야기', posts.length], ['강의', lessons.length]].map(([k, n]) => `<span class="${tab === k ? 'on' : ''}" data-act="stab" data-v="${k}">${k} ${n}</span>`).join('')}</div>${tab !== '강의' && posts.length ? `<div class="lbl2">이야기</div><div class="rows">${posts.map((p) => postRow(p, false, r.q)).join('')}</div>` : ''}${tab !== '이야기' && lessons.length ? `<div class="lbl2">에듀 강의</div>${lessons.map((l) => `<a class="toc2" href="#/lesson/${l.id}"><span class="n">${ic('book-open')}</span><span class="f1 ell">${hlq(l.course, r.q)} · ${hlq(l.title, r.q)}</span><span class="xs">${esc(l.subject)}</span></a>`).join('')}` : ''}`
    return { html: `<div class="pad">
      <div class="top"><a data-act="back" aria-label="뒤로">${ic('arrow-left')}</a><input class="in f1" data-bind="form.sq" value="${esc(S.form.sq || '')}" maxlength="40" placeholder="이야기 · 강의 찾기" data-enter="search" autocapitalize="off" enterkeyhint="search"><button class="btn sm" data-act="search">찾기</button></div>
      ${body}</div>` }
  } },

  // ── 공부방: 공부 타이머 · D‑day · 오늘 할 일 · 타임테이블 · 자리 · 같이 공부하기 방 (기록은 나만 봐요) ──
  study: { title: '공부방', tab: '공부방', nav: '공부방', load: async () => {
    if (S.me) await Promise.all([loadStudy(), api('/api/study/room/all').then((r) => (S.data.seats = r))])
  }, view: () => {
    if (!S.me) return { html: `<div class="pad">
      <div class="top"><span class="big">공부방</span><span class="xs sp">같이 켜 두고 각자 공부해요</span></div>
      <div class="card" style="padding:16px"><b class="h3">공부 타이머 · 같이 공부하기는 회원만 써요</b><div class="t mt8" style="line-height:1.9">${ic('check')} 공부 타이머 · 오늘 할 일 · D‑day · 타임테이블<br>${ic('check')} 같이 공부하기 방에서는 이름표 · 과목 · 오늘 공부 시간만 보여요<br>${ic('check')} 채팅은 켠 사람끼리만 · 1:1 쪽지는 없어요<br>${ic('check')} 공부 기록은 나만 봐요 · 운영진도 못 봐요</div><a class="btn wide mt16" data-sheet="join">가입하고 공부 시작하기</a></div>
      <a class="li mt8" href="#/edu">${ic('book-open')}<span class="f1 t">에듀 강의는 가입하지 않아도 읽어요</span>${ic('chevron-right')}</a></div>`, rail: GUEST_RAIL }
    const st = S.data.study
    const total = st.goal
    const subj = Object.entries(st.today.bySubject)
    const done = st.todos.filter((x) => x.done).length
    const pct = Math.min(100, Math.round((st.today.total / Math.max(1, total)) * 100))
    const sorted = [...subj].sort((x, y) => y[1] - x[1])
    const top = sorted[0]
    // 타임테이블: 기록이 있는 시간만 (없으면 안내 한 줄)
    const hrs = Array.from({ length: st.table.to - st.table.from + 1 }, (_, i) => st.table.from + i)
    const used = hrs.filter((h) => [0, 1, 2, 3, 4, 5].some((k) => st.table.cells[h * 6 + k]))
    const ttRows = used.length ? hrs.filter((h) => h >= used[0] && h <= used.at(-1)) : []
    // 같이 공부 중: 빈자리 칸 대신 지금 있는 사람만 작게
    const ppl = S.data.seats?.people || []
    const pplN = S.data.seats?.count ?? ppl.length // 방에 있는 사람 모두 (보이는 것은 12명까지)
    const mates = ppl.length ? `<div class="mates">${ppl.slice(0, 12).map((p) => `<div class="mate${p.me ? ' me' : ''}">${AVU(p, 30)}<div class="f1" style="min-width:0"><b class="ell">${p.me ? '나' : NAME(p)}</b><span><i style="background:${SUBJ[p.subject] || SUBJ.기타}"></i>${esc(p.subject)} · ${hm(p.today)}</span></div></div>`).join('')}${pplN > 12 ? `<a class="mate more" href="#/room/all"><b class="tn">+${pplN - 12}</b><span class="xs">명 더 · 방에서 모두 보기</span></a>` : ''}</div>` : '<div class="mates none"><span class="xs">지금 같이 공부하는 사람이 없어요 · 먼저 시작하면 여기 보여요</span></div>'
    return { html: `<div class="pad wpad">
      <div class="top"><span class="big">공부방</span><span class="sp"></span><span class="lockc">${ic('lock')}기록은 나만 봐요</span></div>
      <div class="edug"><div class="timer"><div class="row"><span class="lb">오늘 공부한 시간</span><em class="live dk sp">${st.rooms.reduce((m, r) => m + r.count, 0)}명 공부 중</em></div>
        <b class="tm" data-tick="today">${clock(todaySec())}</b>
        <div class="n3"><div class="${pct >= 100 ? 'ok' : ''}"><b class="tn">${pct}%</b><a class="gset" data-sheet="goal" aria-label="공부 목표 바꾸기 · 지금 ${hm(total)}">목표 ${hm(total)}${ic('pencil')}</a><i class="tgb"><i style="width:${pct}%"></i></i></div><div><b class="tn">${subj.length}과목</b><span>오늘 한 과목</span></div><div><b class="ell">${top ? esc(top[0]) : '—'}</b><span class="wr">${top ? `가장 오래 · ${hm(top[1])}` : '아직 기록이 없어요'}</span></div></div>
        ${subj.length ? `<a class="tfold" data-act="lgMore" aria-expanded="${!!S.lgAll}"><span class="tsb">${sorted.map(([x, m]) => `<i style="flex:${m};background:${SUBJ[x] || SUBJ.기타}"></i>`).join('')}</span><span>${S.lgAll ? '과목별 접기' : '과목별 보기'}</span>${ic(S.lgAll ? 'chevron-up' : 'chevron-down')}</a>${S.lgAll ? `<div class="topen">${sorted.map(([x, m]) => `<span style="--c:${SUBJ[x] || SUBJ.기타}">${esc(x)}<em class="tn">${hm(m)}</em></span>`).join('')}</div>` : ''}` : ''}
        ${st.active
          ? `<div class="tnow"><i class="gdot"></i><b>${esc(st.active.subject)}</b> 공부 중 · ${esc(st.rooms.find((r) => r.id === st.active.room)?.name || '모임 공부방')}</div><div class="tbtn"><a class="btn f1" href="#/room/${encodeURIComponent(st.active.room)}">${ic('door-open')} 공부방으로 돌아가기</a><a class="btn gh" href="#/studylog">${ic('history')} 기록</a></div>`
          : `<div class="tsub" role="radiogroup" aria-label="과목">${Object.keys(SUBJ).map((s) => `<a class="${S.subject === s ? 'on' : ''}" data-act="pick" data-v="subject|${s}" role="radio" aria-checked="${S.subject === s}" style="--c:${SUBJ[s]}">${s}</a>`).join('')}</div><div class="tbtn"><button class="btn f1" data-act="startStudy" data-v="all">${ic('play')} ${esc(S.subject)} 공부 시작</button><a class="btn gh" href="#/rooms">${ic('users')} 방 고르기</a><a class="btn gh ibt" href="#/studylog" aria-label="공부 기록" title="공부 기록">${ic('history')}</a></div>`}</div>
      ${studyLinks()}<div class="dday">${st.ddays.map((d) => `<span class="dd" title="${esc(d.title)} · ${esc(d.day)}"><b>${d.left ? `D-${d.left}` : 'D‑day'}</b><span class="dt">${esc(d.title)}</span><a data-act="delDday" data-v="${d.id}" aria-label="지우기">${ic('x')}</a></span>`).join('')}<a class="dd add" data-sheet="ddayAdd">${ic('plus')} D‑day</a></div>
      <div class="card etodo"><div class="row"><b class="h3">오늘 할 일</b><span class="xs sp">${done} / ${st.todos.length}</span><a class="xs lnk" data-sheet="todoAdd">+ 더하기</a></div>${st.todos.map((t) => `<div class="td${t.done ? ' on' : ''}" data-act="toggleTodo" data-v="${t.id}"><span class="ck">${t.done ? ic('check') : ''}</span>${t.done ? `<s>${esc(t.text)}</s>` : esc(t.text)}${t.subject ? `<em style="--c:${SUBJ[t.subject]}">${esc(t.subject)}</em>` : ''}<a class="xs" data-act="delTodo" data-v="${t.id}" aria-label="지우기" style="margin-left:${t.subject ? '4px' : 'auto'}">${ic('x')}</a></div>`).join('') || '<div class="xs mt8">오늘 할 일을 더해 봐요</div>'}</div>
        <div class="card ett"><div class="row"><b class="h3">타임테이블</b><span class="xs sp">한 칸 = 10분</span></div>${ttRows.length ? `<div class="tt">${ttRows.map((h) => `<span>${h}</span>${Array.from({ length: 6 }, (_, k) => { const s = st.table.cells[h * 6 + k]; return `<i${s ? ` style="background:${SUBJ[s]}"` : ''}></i>` }).join('')}`).join('')}</div><div class="ttlg">${subj.map(([s, m]) => `<span><i style="background:${SUBJ[s]}"></i>${esc(s)} ${hm(m)}</span>`).join('')}</div>` : '<div class="ttnone">공부를 시작하면 10분마다 칸이 과목 색으로 채워져요</div>'}</div></div>
      <div class="lbl2">같이 공부 중 <span class="xs">모여봄 공부방 · 이름표 · 과목 · 오늘 공부 시간만 보여요</span></div>${mates}
      <div class="lbl2">같이 공부하기 방 <a class="xs lnk" href="#/rooms">모두 보기 · 방 만들기</a></div><div class="rooms2">${st.rooms.slice(0, 6).map((r) => `<a class="room" href="#/rooms">${roomHead(r)}<em class="live">${r.count}명</em></a>`).join('')}</div>
      </div>`,
      rail: `<h3>지난 7일</h3><div class="wk">${st.week.map((d, i) => `<div${i === 6 ? ' class="on"' : ''}><i style="height:${Math.max(3, (d.mins / Math.max(60, ...st.week.map((x) => x.mins))) * 72)}px"></i>${W[new Date(`${d.day}T12:00:00+09:00`).getUTCDay()]}</div>`).join('')}</div><div class="xs mt8">${hm(st.week.reduce((m, d) => m + d.mins, 0))} · 하루 평균 ${hm(st.week.reduce((m, d) => m + d.mins, 0) / 7)}</div><a class="xs lnk" href="#/studylog">기록 자세히 ›</a><h4 class="mt24">기록은 나만 봐요</h4><div class="s">운영진도 못 봐요. 같이 공부하기 방에 있는 동안만 같은 방 사람에게 과목과 오늘 공부 시간이 보여요</div>` }
  } },
  // ── 에듀: 강의 · 누구나 로그인 없이 읽어요 (읽은 곳 · 필기는 이 기기에만 · 공부 타이머는 공부방에서) ──
  edu: { title: '에듀', tab: '에듀', nav: '에듀', load: async () => { S.data.edu = await api('/api/edu') }, view: () => {
    const e = S.data.edu
    const mine = S.me && e.me
    const R = eduRead()
    const done = LS.get('mb-edu-done', {})
    const subjects = ['전체', ...new Set(e.courses.map((c) => c.subject))]
    const subj = subjects.includes(S.eduSubj) ? S.eduSubj : '전체'
    const list = e.courses.filter((c) => subj === '전체' || c.subject === subj)
    // 이어서 듣기: 가장 최근에 연 강의 (다 들은 건 빼요) · 처음이면 맨 앞 강의
    const going = e.courses.filter((c) => { const g = eduProg(c); return g.read && g.read < c.lessons.length }).sort((a, b) => (R[b.id]?.at || 0) - (R[a.id]?.at || 0))
    const cur = going[0] || e.courses[0]
    const wrongs = Object.keys(LS.get('mb-wrong', {})).length
    let hero = ''
    if (cur) {
      const g = eduProg(cur)
      const l = g.next
      const left = cur.lessons.slice(g.idx).reduce((m, x) => m + (x.minutes || 0), 0)
      hero = `<section class="econt" style="--cc:${CC[cur.subject] || CC.기타}"><div class="ecl"><span class="lb">${going[0] ? '이어서 듣기' : '처음 들어 볼 강의'}</span><h2>${esc(cur.title)}</h2><div class="sub">${esc(l.title)} · ${g.idx + 1} / ${cur.lessons.length}강 · ${NAME(cur.author)}</div><div class="prog"><i style="width:${g.pct}%"></i></div><div class="meta"><span>${g.pct}% 들었어요</span><span>남은 시간 약 ${left}분</span></div></div><div class="ecr"><div class="now">${ic('circle-play')}<div class="f1"><b>${g.idx + 1}강 · ${esc(l.title)}</b><span>약 ${l.minutes || 1}분${l.quiz ? ` · 확인 문제 ${l.quiz}개` : ''}</span></div></div><a class="btn ebtn" href="#/lesson/${l.id}">${ic('play')} ${going[0] ? '이어서 듣기' : '1강부터 듣기'}</a><a class="ecl2" href="#/course/${cur.id}">커리큘럼 보기${ic('chevron-right')}</a></div></section>`
    }
    const mystuff = `<div class="emy"><div class="emi">${ic('bookmark')}<b class="tn">${going.length}</b><span>듣는 중</span></div><div class="emi">${ic('trophy')}<b class="tn">${Object.keys(done).length}</b><span>다 들은 강의</span></div><a class="emi" href="#/wrongs">${ic('notebook-pen')}<b class="tn">${wrongs}</b><span>오답 노트</span></a></div>`
    const lect = !mine ? '' : e.me.lecturer
      ? `<div class="wg"><h3>${ic('presentation')} 강의자</h3><a class="li" href="#/teach">${ic('chart-column')}<span class="f1 t">강의자 화면<div class="xs">강마다 본 사람 수 · 답 기다리는 질문</div></span>${ic('chevron-right')}</a><a class="li" href="#/lecture" style="border-bottom:0">${ic('pencil')}<span class="f1 t">강의 쓰기<div class="xs">내 강의 ${e.me.mine.length}개</div></span>${ic('chevron-right')}</a></div>`
      : `<div class="wg"><h3>${ic('graduation-cap')} 강의자 되기</h3><div class="s">${e.me.app?.status === 'wait' ? '운영진이 신청을 확인하고 있어요' : '운영진이 인정한 강의자만 강의를 써요'}</div><a class="btn sm gh mt8" href="#/lecture/apply">강의자 신청</a></div>`
    return { html: `<div class="pad epad">
      <div class="top"><span class="big">에듀</span><span class="xs sp">강의실 · 누구나 읽어요</span>${mine ? `<a class="btn sm gh desk-only" href="${e.me.lecturer ? '#/teach' : '#/lecture/apply'}">${ic('graduation-cap')} ${e.me.lecturer ? '강의자 화면' : '강의자 신청'}</a>` : ''}</div>
      ${S.me ? '' : '<div class="note bl mb8">가입하지 않아도 강의를 들을 수 있어요 · 들은 곳 · 필기 · 오답 노트는 이 기기에만 남아요</div>'}
      ${hero || `<div class="card c" style="padding:24px"><div class="h3">아직 올라온 강의가 없어요</div><div class="xs mt4">운영진이 인정한 강의자가 첫 강의를 준비하고 있어요</div></div>`}
      ${e.courses.length ? `<div class="etabs" role="tablist" aria-label="과목">${subjects.map((s) => `<a class="${s === subj ? 'on' : ''}" data-act="eduSubj" data-v="${esc(s)}" role="tab" aria-selected="${s === subj}">${esc(s)}</a>`).join('')}</div>` : ''}
      ${list.length ? `<div class="egrid">${list.map(courseCard).join('')}</div>` : e.courses.length ? `<div class="empty"><div class="h2">${esc(subj)} 강의는 아직 없어요</div><a class="btn gh mt16" data-act="eduSubj" data-v="전체">모든 강의 보기</a></div>` : ''}
      <div class="phone-only mt16">${S.me ? `<div class="wg">${mystuff}</div>` : ''}${lect ? `<div class="mt12">${lect}</div>` : ''}</div>
      </div>`,
      cards: `${S.me ? `<div class="wg"><h3>${ic('graduation-cap')} 내 공부</h3>${mystuff}<div class="xs mt8">들은 곳 · 필기 · 오답 노트는 이 기기에만 남아요</div></div>` : `<div class="wg rl">${EDU_RAIL()}</div>`}${lect}` }
  } },
  course: { title: '강의', nav: '에듀', load: async (id) => { S.data.course = await api(`/api/courses/${encodeURIComponent(id)}`) }, view: () => {
    const d = S.data.course
    const c = d.course
    const L = d.lessons
    const R = eduRead()[c.id]?.read || []
    const next = L.find((l) => !R.includes(l.id)) || L[0]
    const total = L.reduce((m, l) => m + l.minutes, 0)
    const doneN = L.filter((l) => R.includes(l.id)).length
    const allDone = L.length > 0 && doneN === L.length
    const cur = `<div class="card ecur"><div class="row"><h2 class="f1">커리큘럼</h2><span class="xs tn">${doneN} / ${L.length}강 들음</span></div>${L.map((l, i) => {
      const st = R.includes(l.id) ? 'done' : next && l.id === next.id ? 'now' : ''
      return `<a class="${st}" href="#/lesson/${l.id}"><span class="no">${st === 'done' ? ic('check') : i + 1}</span><div class="f1"><div class="t">${esc(l.title)}</div><div class="m">약 ${l.minutes}분</div></div>${st === 'now' && doneN ? '<span class="lvp dk">이어서</span>' : ic('chevron-right')}</a>`
    }).join('') || '<div class="xs">아직 올린 강이 없어요</div>'}</div>`
    const intro = `<div class="card eint"><h3>이 강의는</h3><p>${esc(c.intro || '강의자가 아직 소개를 쓰지 않았어요')}</p>${next ? `<a class="btn wide mt12" href="#/lesson/${next.id}">${ic('play')} ${allDone ? '처음부터 다시 듣기' : doneN ? `${L.indexOf(next) + 1}강부터 이어서` : '1강부터 듣기'}</a>` : ''}</div>`
    const links = `${c.prev ? `<a class="card elink" href="#/course/${c.prev.id}">${ic('corner-up-left')}<span class="f1" style="min-width:0"><span class="xs">먼저 들으면 좋은 강의</span><b class="t ell" style="display:block">${esc(c.prev.title)}</b></span>${ic('chevron-right')}</a>` : ''}${(c.next || []).map((x) => `<a class="card elink" href="#/course/${x.id}">${ic('corner-down-right')}<span class="f1" style="min-width:0"><span class="xs">이어서 들으면 좋은 강의</span><b class="t ell" style="display:block">${esc(x.title)}</b></span>${ic('chevron-right')}</a>`).join('')}`
    const who = () => `<div class="card eint"><h3>강의자</h3><div class="row">${AVU(c.author, 32)}<div class="f1"><b class="t">${ENAME(c.author)}</b><div class="xs row" style="gap:4px">${ic('badge-check')} 운영진이 인정한 강의자</div></div></div></div>`
    return { title: c.title, html: `<div class="pad epad">
      <div class="top"><a href="#/edu" aria-label="에듀로">${ic('arrow-left')}</a><b class="h3">강의</b><span class="sp"></span>${SHARE(`/course/${c.id}`)}${c.mine ?`<a class="btn sm gh" href="#/lecture/${c.id}">${ic('pencil')} 고치기</a>` : ''}</div>
      <section class="echd" style="--cc:${CC[c.subject] || CC.기타}"><span class="pl">${esc(c.subject)} · ${esc(c.level)}</span><h1>${esc(c.title)}</h1><div class="er">${AVU(c.author, 20)}<span>${ENAME(c.author)}</span><span>${ic('list-video')} ${L.length}강</span><span>${ic('clock')} 약 ${total}분</span><span>${ic('message-circle')} 질문 ${d.qCount}</span></div>${allDone ? `<span class="pl ok">${ic('trophy')} 다 들었어요 · 완주 기록에 남았어요</span>` : ''}</section>
      ${cur}<div class="phone-only"><h2 class="sr1">강의 소개 · 강의자</h2>${intro}${links}${who()}</div></div>`,
      cards: `${intro}${links}${who()}` }
  } },
  // 오답 노트: 강의 확인 문제를 틀리면 이 기기에 모여요 · 다시 풀어 맞히면 빠져요
  wrongs: { title: '오답 노트', nav: '에듀', view: () => {
    const items = Object.entries(LS.get('mb-wrong', {})).sort((a, b) => b[1].at - a[1].at)
    const card = ([key, w]) => {
      const got = S.wtry?.[key]
      return `<div class="card wrong" style="--cc:${CC[w.subject] || CC.기타}"><div class="row"><span class="xs f1 ell">${esc(w.course)} · ${esc(w.lesson)}</span><a class="ibtn sm" data-act="wrongDel" data-v="${esc(key)}" aria-label="오답 노트에서 빼기" title="빼기">${ic('x')}</a></div><div class="t mt4">${md(w.q)}</div>${w.options.map((o, k) => `<a class="opt${got !== undefined && k === w.answer ? ' ok' : ''}${got === k && k !== w.answer ? ' no' : ''}${got === undefined && k === w.pick ? ' was' : ''}" data-act="wrongTry" data-v="${esc(key)}|${k}">${esc(o)}${got === undefined && k === w.pick ? '<span class="sp xs">지난번에 고른 것</span>' : got !== undefined && k === w.answer ? `<span class="sp row" style="gap:4px">${ic('check')} 정답</span>` : ''}</a>`).join('')}${got !== undefined && w.why ? `<div class="xs mt8">해설 · ${esc(w.why)}</div>` : ''}<a class="xs lnk mt8" style="display:inline-block" href="#/lesson/${w.lid}">강의 다시 보기</a></div>`
    }
    return { html: `<div class="pad">
      <div class="top"><a href="#/edu" aria-label="에듀로">${ic('arrow-left')}</a><b class="h3">오답 노트</b><span class="xs sp">${items.length}문제 · 이 기기에만 남아요</span></div>
      ${items.length ? `<div class="note bl mb8">다시 풀어서 맞히면 노트에서 빠져요</div>${items.map(card).join('')}` : `<div class="empty"><div class="circ" style="background:var(--grs);color:#1E7A48">${ic('notebook-pen')}</div><div class="h2">틀린 문제가 없어요</div><p class="s mt4">강의 확인 문제를 틀리면 여기에 모여요</p><a class="btn mt16" href="#/edu">${ic('book-open')} 강의 들으러 가기</a></div>`}</div>`,
      cards: `<div class="wg"><h3>${ic('notebook-pen')} 오답 노트는</h3><div class="t" style="line-height:1.9">${ic('check')} 강의 확인 문제를 틀리면 모여요<br>${ic('check')} 다시 맞히면 빠져요<br>${ic('check')} 이 기기에만 남고 서버로 가지 않아요</div></div>` }
  } },
  // 강의자 화면: 강마다 본 사람 수 · 질문 수 · 답 기다리는 질문 (누가 봤는지는 남기지 않아요)
  teach: { title: '강의자 화면', nav: '에듀', load: async () => { S.data.teach = await api('/api/edu/dash') }, view: () => {
    const d = S.data.teach
    const sum = (f) => d.courses.reduce((m, c) => m + c.lessons.reduce((x, l) => x + f(l), 0), 0)
    return { html: `<div class="pad">
      <div class="top"><a href="#/edu" aria-label="에듀로">${ic('arrow-left')}</a><b class="h3">강의자 화면</b><span class="sp"></span><a class="btn sm gh" href="#/lecture">${ic('pencil')} 강의 쓰기</a></div>
      <div class="kv3">${[['본 사람', sum((l) => l.views), 'eye'], ['받은 질문', sum((l) => l.qs), 'message-circle'], ['답 기다림', d.waiting.length, 'hourglass']].map(([t, n, i]) => `<div>${ic(i)}<b class="tn">${n}</b><span>${t}</span></div>`).join('')}</div>${S.me.age >= 19 ? `<div class="card ename"><div class="li">${ic('id-card')}<span class="f1 t">에듀에서 실명 보이기<div class="xs">켜면 내 강의에 이름표와 함께 실명이 보여요 · 에듀에서만 보이고, 로그인하지 않은 사람도 볼 수 있어요 · 만 19세 이상만 · 언제든 끌 수 있어요</div></span>${SW(!!S.me.eduName, 'eduName')}</div></div>` : ''}
      ${d.waiting.length ? `<div class="lbl2">답을 기다리는 질문 ${d.waiting.length}</div><div class="card" style="padding:0 12px">${d.waiting.map((q) => `<a class="li" href="#/lesson/${q.lessonId}" style="align-items:flex-start">${AVU(q.author, 28)}<div class="f1"><div class="xs">${esc(q.lesson)} · ${when(q.createdAt)}</div><div class="t">${esc(q.body)}</div></div>${ic('chevron-right')}</a>`).join('')}</div>` : '<div class="note bl mt12">답을 기다리는 질문이 없어요</div>'}
      ${d.courses.map((c) => `<div class="lbl2">${esc(c.title)} ${c.hidden ? PILL('운영진이 숨김', 'y') : ''}</div><div class="tbl">${c.lessons.map((l) => `<a class="tr" href="#/lesson/${l.id}" style="--cols:1fr 90px 70px 110px;--colsm:1fr auto"><span class="ell">${l.no}강 ${esc(l.title)} ${l.hidden ? PILL('숨김', 'y') : !l.open ? PILL('쓰는 중', '') : ''}</span><span class="xs hm tn">본 사람 ${l.views}</span><span class="xs hm tn">질문 ${l.qs}</span><span class="xs">${l.wait ? PILL(`답 기다림 ${l.wait}`, 'r') : '—'}</span></a>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">아직 강이 없어요</span></div>'}</div>`).join('') || `<div class="empty"><div class="h2">아직 만든 강의가 없어요</div><a class="btn mt16" href="#/lecture">${ic('plus')} 강의 만들기</a></div>`}
      <div class="xs mt12">본 사람은 같은 사람이 6시간 안에 다시 봐도 한 번으로 세요 · 쓴 사람은 세지 않아요 · 누가 봤는지는 남기지 않아요</div></div>` }
  } },
  rooms: { title: '같이 공부하기 방', tab: '공부방', nav: '공부방', load: loadStudy, view: () => ({ html: `<div class="pad">
    <div class="top"><a href="#/study" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">같이 공부하기 방</b></div>
    <div class="lbl2" style="margin-top:2px">무엇을 공부할까요?</div><div class="chips wrap" style="margin:0 0 4px">${S.config.subjects.map((s) => `<a class="chip${S.subject === s ? ' on' : ''}" data-act="subject" data-v="${esc(s)}">${esc(s)}</a>`).join('')}</div>
    <div class="lbl2">어느 방에서 할까요?</div>
    ${S.data.study.rooms.map((r) => `<a class="room" data-act="startStudy" data-v="${r.id}">${roomHead(r)}<em class="live">${r.count}명</em></a>`).join('')}
    ${roomTools()}
    <div class="note bl mt8">방에서는 이름표 · 과목 · 오늘 공부 시간이 보여요 · 채팅은 켠 사람끼리만 · 1:1 쪽지는 없어요 · 2시간마다 '아직 공부 중?'을 물어봐요 · 화면을 10분 넘게 떠나면 타이머가 멈춰요 (공부하는 동안은 화면이 저절로 꺼지지 않게 해요)</div></div>` }) },
  room: { title: '같이 공부하기', layout: 'focus', dark: true, load: async (room) => {
    if (S.roomId !== room) { // 다른 방에 들어오면 거르기 · 찾기 · 쪽 · 탭을 처음으로
      S.roomId = room
      S.roomFrom = 0
      S.roomF = ''
      S.form.rq = ''
      S.roomTab = 'people'
      S.chatNew = false
    }
    S.roomView ??= lsGet('mb-roomview') === 'list' ? 'list' : 'seat'
    const [st, r] = await Promise.all([api('/api/study'), api(roomUrl(room))])
    S.data.study = st
    S.data.studyAt = Date.now()
    S.data.room = r
    S.cheerSeen = r.cheers?.[0]?.id || 0
    S.data.chat = []
    S.chatAfter = 0
    if (r.chatOn) await chatLoad().catch(() => {})
  }, view: () => {
    const st = S.data.study
    const r = S.data.room
    const here = st.active && st.active.room === r.room.id
    const breakLeft = S.breakUntil ? S.breakUntil - Date.now() : 0
    const subj = Object.entries(st.today.bySubject)
    const done = st.todos.filter((x) => x.done).length
    const dd = st.ddays[0]
    const chatN = r.chatCount ?? r.people.filter((p) => p.chat).length
    const nAll = r.count ?? r.people.length // 방에 있는 사람 모두 (자리는 60자리씩 넘겨 봐요 · 서버가 정해요)
    const two = MODE === 'desk' || innerWidth >= 1000 // 두 칸(PC · 태블릿 가로): 할 일 · 지난 7일은 왼쪽에 · 위아래로 쌓을 때(태블릿 세로 · 휴대폰)는 탭으로
    const tab = two && ['todo', 'week'].includes(S.roomTab) ? 'people' : S.roomTab || 'people'
    const chips = (act, cur) => `<div class="chips rsub">${S.config.subjects.map((s) => `<a class="chip${cur === s ? ' on' : ''}" data-act="${act}" data-v="${esc(s)}">${esc(s)}</a>`).join('')}</div>`
    // 타이머 · 목표는 한 덩어리(.rclk): 넓은 화면은 가운데로 쌓고, 태블릿 세로는 링 옆에 오늘 · 단추 · 목표 (goal 이 아래에서 정해져서 부를 때 만들어요)
    const timer = () => here
      ? `${chips('switchSubject', st.active.subject)}
        <div class="rclk"><div class="bigring" data-ring style="--p:${pomo().pct}"><div><b data-tick="pomo">${pomo().text}</b><span data-tick="cycle">${pomo().label}</span></div></div>
        <div class="rinfo"><div class="mt12 rtoday"><span>오늘 공부</span><b data-tick="today">${clock(todaySec())}</b><em style="--c:${SUBJ[st.active.subject] || SUBJ.기타}">${esc(st.active.subject)}</em></div>
        <div class="row mt16 rbtns" style="justify-content:center;gap:8px;flex-wrap:wrap"><a class="btn gh" data-act="pause">${ic('coffee')} 5분 쉬기</a><a class="btn gh" data-act="bigClock">${ic('expand')} 크게 보기</a><a class="btn" data-act="stopStudy">${ic('square')} 그만하기</a></div>${goal}</div></div>`
      : breakLeft > 0
        ? `<div class="rclk"><div class="bigring" style="--p:${Math.round((1 - breakLeft / 300000) * 100)}"><div><b data-tick="break">${clock(breakLeft / 1000).slice(2)}</b><span>쉬는 중 · 5분</span></div></div><div class="rinfo"><div class="row mt16 rbtns" style="justify-content:center"><a class="btn" data-act="startStudy" data-v="${r.room.id}">${ic('play')} 다시 공부하기</a></div>${goal}</div></div>`
        : `<div class="c rstart"><div class="h2" style="color:#fff">여기서 같이 공부할까요?</div><p class="s mt4" style="color:#A9AAB4">무엇을 공부할지 골라요</p>${chips('subject', S.subject)}<a class="btn mt16" data-act="startStudy" data-v="${r.room.id}">${ic('play')} ${esc(S.subject)} 공부 시작</a></div>${goal}`
    const goal = `<div class="rgoal"><div class="row"><span>오늘 목표 ${hm(st.goal)}</span><b class="sp" data-tick="goal">${Math.min(100, Math.round((todaySec() / 60 / st.goal) * 100))}%</b></div><div class="subj">${subj.map(([s, m]) => `<i style="flex:${m};background:${SUBJ[s]}"></i>`).join('')}<i class="rest" style="flex:${Math.max(1, st.goal - st.today.total)}"></i></div>${lgView(subj, '오늘 첫 공부예요', dd ? `<span class="sp">${dd.left ? `D-${dd.left}` : 'D‑day'} ${esc(dd.title)}</span>` : '')}</div>`
    const todos = `<div class="rtodo"><div class="row"><b class="t">오늘 할 일</b><span class="xs sp">${done} / ${st.todos.length}</span><a class="xs lnk" data-sheet="todoAdd">+ 더하기</a></div>${st.todos.map((t) => `<div class="td${t.done ? ' on' : ''}" data-act="toggleTodo" data-v="${t.id}"><span class="ck">${t.done ? ic('check') : ''}</span><span class="f1">${t.done ? `<s>${esc(t.text)}</s>` : esc(t.text)}</span>${t.subject ? `<em style="--c:${SUBJ[t.subject]}">${esc(t.subject)}</em>` : ''}</div>`).join('') || '<div class="xs mt8">할 일을 더하면 공부하면서 하나씩 지워요</div>'}</div>`
    const wmax = Math.max(60, ...st.week.map((x) => x.mins))
    const wtot = st.week.reduce((m, d) => m + d.mins, 0)
    const week = `<div class="rtodo rweek"><div class="row"><b class="t">지난 7일</b><span class="xs sp">${hm(wtot)} · 나만 봐요</span><a class="xs lnk" href="#/studylog">기록 ›</a></div><div class="wk mt8">${st.week.map((d, i) => `<div${i === 6 ? ' class="on"' : ''}><i style="height:${Math.max(3, (d.mins / wmax) * 72)}px"></i>${W[new Date(`${d.day}T12:00:00+09:00`).getUTCDay()]}</div>`).join('')}</div></div>`
    // 같이 공부 (1안 스카 좌석표 + 3안 목록): 과목 나눔 막대 · 거르기(과목 · 채팅 켬) · 이름표 찾기 · 60자리씩 쪽 · 자리 ↔ 목록
    const bs = r.bySubject || {}
    const subs = S.config.subjects.filter((s) => bs[s] || S.roomF === s)
    const total = r.total ?? nAll
    const from = r.from || 0
    const q = S.form.rq || ''
    const view = S.roomView === 'list' ? 'list' : 'seat'
    const no = (p) => String(p.seat || 0).padStart(3, '0')
    const fchip = (f, label, n, mark = '') => `<a class="rfc${(S.roomF || '') === f ? ' on' : ''}" data-act="roomF" data-v="${f}" role="radio" aria-checked="${(S.roomF || '') === f}">${mark}${label} <b class="tn">${n}</b></a>`
    const seat = (p) => `<div class="seat on${p.me ? ' me' : ''}" style="--c:${SUBJ[p.subject] || SUBJ.기타}">${p.me || !here ? '' : `<a class="chr" data-sheet="cheer" data-v="${p.id}" aria-label="${NAME(p)}에게 응원 보내기 · ${esc(p.subject || '')} · 오늘 ${hm(p.today)}" title="응원 보내기">${ic('hand-heart')}</a>`}<span class="sno tn">${no(p)}</span>${p.chat ? '<i class="schat" title="채팅 켬" aria-label="채팅 켬"></i>' : ''}${AVU(p, 30)}<span class="ssub">${esc(p.subject || '')}</span><span class="stm tn">${p.me ? '나' : hm2(p.today)}</span></div>`
    const row = (p) => `<div class="prow${p.me ? ' me' : ''}">${AVU(p, 34)}<div class="f1"><b class="ell">${p.me ? '나' : NAME(p)}</b><span class="m"><i style="background:${SUBJ[p.subject] || SUBJ.기타}"></i>${esc(p.subject || '')} · 오늘 ${hm(p.today)} · ${no(p)}번${p.chat ? ic('message-circle') : ''}</span></div>${p.me || !here ? '' : `<a class="pcb" data-sheet="cheer" data-v="${p.id}" aria-label="${NAME(p)}에게 응원 보내기" title="응원 보내기">${ic('hand-heart')}</a>`}</div>`
    const people = `<div class="rtool"><label class="rfind">${ic('search')}<input data-bind="form.rq" value="${esc(q)}" maxlength="20" placeholder="이름표로 찾기" aria-label="이름표로 찾기" autocomplete="off" enterkeyhint="search"><a data-act="roomQClear" aria-label="찾기 지우기" title="지우기">${ic('x')}</a></label><div class="rvt" role="radiogroup" aria-label="보기">${[['seat', 'layout-grid', '자리'], ['list', 'list', '목록']].map(([k, i, t]) => `<a class="${view === k ? 'on' : ''}" data-act="roomView" data-v="${k}" role="radio" aria-checked="${view === k}" title="${t}로 보기">${ic(i)}<span>${t}</span></a>`).join('')}</div></div><div data-res>
      <div class="rsbar" aria-hidden="true">${subs.map((s) => `<i style="flex:${bs[s] || 0};background:${SUBJ[s]}"></i>`).join('')}</div>
      <div class="rfchips" role="radiogroup" aria-label="거르기">${fchip('', '전체', nAll)}${subs.map((s) => fchip(s, esc(s), bs[s] || 0, `<i style="background:${SUBJ[s]}"></i>`)).join('')}${chatN || S.roomF === 'chat' ? fchip('chat', '채팅 켬', chatN, ic('message-circle')) : ''}</div>
      ${total > ROOM_PAGE ? `<div class="rpages" aria-label="자리 쪽">${Array.from({ length: Math.ceil(total / ROOM_PAGE) }, (_, i) => i * ROOM_PAGE).map((f) => `<a class="tn${f === from ? ' on' : ''}" data-act="roomPage" data-v="${f}"${f === from ? ' aria-current="page"' : ''}>${f + 1}–${Math.min(total, f + ROOM_PAGE)}</a>`).join('')}</div>` : ''}
      ${!r.people.length ? `<div class="rnone">${q ? `'${esc(q)}' 이름표가 지금 이 방에 없어요` : '여기에 맞는 사람이 지금은 없어요'}</div>` : view === 'list' ? `<div class="rlist">${r.people.map(row).join('')}</div>` : `<div class="seats dark rseats">${r.people.map(seat).join('')}</div><div class="rhint xs"><span><b class="hb"></b>아래 줄 색 = 과목</span><span><i class="hd"></i>채팅 켬</span><span>숫자 = 오늘 공부한 시간${here && nAll > 1 ? ' · 자리를 누르면 응원' : ''}</span></div>`}</div>`
    const tabs = [['people', 'users', '같이 공부', nAll], ['chat', 'message-circle', '채팅', chatN], ...(two ? [] : [['todo', 'list-checks', '할 일', `${done}/${st.todos.length}`], ['week', 'bar-chart-3', '지난 7일', '']])]
    const cheer = r.cheers?.length ? `<div class="rcheer">${ic('hand-heart')}<span class="f1 ell">${esc(r.cheers[0].from)} · '${esc(r.cheers[0].kind)}'</span><span class="xs">${when(r.cheers[0].at)}</span></div>` : ''
    return { html: `<div class="sroom r2${two ? ' two' : ''}">
      <div class="rtop"><a href="#/study" aria-label="나가기">${ic('x')}</a><b class="h3 ell">${esc(r.room.name)}</b><span class="rlive"><i class="gdot"></i><b class="tn">${nAll}명</b> 공부 중</span><span class="xs rhx">${[chatN ? `채팅 켠 사람 ${chatN}` : '', r.cheers?.length ? `받은 응원 ${r.cheers.length}` : ''].filter(Boolean).join(' · ')}</span></div>
      <div class="rgrid"><div class="rmain">${timer()}${cheer}${two ? todos + week : ''}</div>
      <div class="rside"><div class="rtabs" role="tablist" aria-label="방 안">${tabs.map(([k, i, t, n]) => `<a class="${tab === k ? 'on' : ''}${k === 'chat' && S.chatNew && tab !== 'chat' ? ' new' : ''}" data-act="roomTab" data-v="${k}" role="tab" aria-selected="${tab === k}">${ic(i)}<span>${t}</span>${n !== '' ? `<b class="tn">${n}</b>` : ''}</a>`).join('')}</div>
      <div class="rbody">${tab === 'chat' ? chatBox(r, chatN) : tab === 'todo' ? todos : tab === 'week' ? week : people}</div></div></div>
      ${S.big && here ? `<div class="bigclock" role="dialog" aria-label="공부 시계 크게 보기"><a class="bcx" data-act="bigClock">${ic('shrink')} 닫기</a><div class="bigring xl" data-ring style="--p:${pomo().pct}"><div><b data-tick="pomo">${pomo().text}</b><span data-tick="cycle">${pomo().label}</span></div></div><div class="bct"><span>오늘 공부</span><b data-tick="today">${clock(todaySec())}</b><em style="--c:${SUBJ[st.active.subject] || SUBJ.기타}">${esc(st.active.subject)}</em></div><div class="bck tn" data-tick="clock">${kclock(kst())}</div></div>` : ''}</div>` }
  } },
  studylog: { title: '공부 기록', tab: '공부방', nav: '공부방', load: loadStudy, view: () => {
    const st = S.data.study
    const tot = st.week.reduce((m, d) => m + d.mins, 0)
    const by = {}
    for (const d of st.week) for (const [s, m] of Object.entries(d.by)) by[s] = (by[s] || 0) + m
    const max = Math.max(60, ...st.week.map((d) => d.mins))
    const shade = (m) => (m < 60 ? '#F9C9D8' : m < 120 ? '#F08DB0' : m < 180 ? '#E2487B' : '#A92B58')
    const month = st.month.days
    const monthTot = month.reduce((m, x) => m + (x || 0), 0)
    return { html: `<div class="pad">
      <div class="top"><a href="#/study" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">공부 기록</b></div>
      <div class="seg"><span class="${S.logView === 'month' ? '' : 'on'}" data-act="logView" data-v="week">주간</span><span class="${S.logView === 'month' ? 'on' : ''}" data-act="logView" data-v="month">월간</span></div>
      ${S.logView === 'month' ? `<div class="card mt12"><div class="row"><b class="h3">${Number(st.month.ym.slice(5))}월</b><span class="xs sp">공부한 날 ${month.filter((x) => x > 0).length}일</span></div><div class="sum"><b>${hm(monthTot)}</b><span class="xs">이번 달</span></div>
        <div class="cal">${['일', '월', '화', '수', '목', '금', '토'].map((d) => `<span>${d}</span>`).join('')}${'<i class="e"></i>'.repeat(st.month.first)}${month.map((m, i) => `<i${i === month.filter((x) => x !== null).length - 1 ? ' class="t"' : ''}${m ? ` style="background:${shade(m)};color:${m >= 120 ? '#fff' : 'rgba(31,29,36,.55)'}"` : ''}>${i + 1}</i>`).join('')}</div>
        <div class="heat"><span>적게</span>${['var(--g)', '#F9C9D8', '#F08DB0', '#E2487B', '#A92B58'].map((c) => `<i style="background:${c}"></i>`).join('')}<span>많이</span><span class="sp">3시간이 넘으면 가장 진해요</span></div></div>`
        : `<div class="card mt12"><div class="row"><b class="h3">지난 7일</b></div><div class="sum"><b>${hm(tot)}</b><span class="xs">하루 평균 ${hm(tot / 7)}</span></div>
        <div class="stk7">${st.week.map((d, i) => `<div class="${i === 6 ? 'on' : ''}"><div class="col">${Object.entries(d.by).map(([s, m]) => `<i style="height:${(m / max) * 110}px;background:${SUBJ[s]}"></i>`).join('')}</div>${W[new Date(`${d.day}T12:00:00+09:00`).getUTCDay()]}</div>`).join('')}</div></div>
        <div class="card mt8"><b class="h3">과목별</b>${tot ? `<div class="sbar2">${Object.entries(by).map(([s, m]) => `<i style="flex:${m};background:${SUBJ[s]}"></i>`).join('')}</div>${Object.entries(by).sort((x, y) => y[1] - x[1]).map(([s, m]) => `<div class="srow"><i style="--c:${SUBJ[s]}"></i><span class="f1">${esc(s)}</span><b>${hm(m)}</b><span class="xs" style="width:38px;text-align:right">${Math.round((m / tot) * 100)}%</span></div>`).join('')}` : '<div class="xs mt8">지난 7일 기록이 없어요</div>'}</div>`}
      <div class="row mt12" style="justify-content:center;gap:12px"><span class="xs">${ic('lock')} 기록은 나만 봐요 · 1년이 지나면 저절로 지워져요</span><a class="xs lnk" data-sheet="clearStudy">기록 지우기</a></div></div>` }
  } },

  lesson: { title: '강의 읽기', nav: '에듀', load: async (id) => {
    S.data.lesson = await api(`/api/lessons/${encodeURIComponent(id)}`)
    const L = S.data.lesson
    S.step = 0
    if (L.lesson.open && !L.lesson.hidden && markRead(L.course.id, L.lesson.id, L.toc.map((x) => x.id), L.course.title)) S.toast = '강의를 다 들었어요 · 완주 기록에 남겼어요'
    S.form.memo = memoOf(L.course.id)
  }, view: () => {
    const L = S.data.lesson
    const l = L.lesson
    const c = L.course
    const cc = CC[c.subject] || CC.기타
    const read = eduRead()[c.id]?.read || []
    if (S.efocus) {
      // 집중 모드: 다른 메뉴 · 알림 수를 숨기고 강 하나를 쭉 읽어요 · 25분 타이머는 이 화면에서만
      const n = L.toc.filter((x) => read.includes(x.id)).length
      const t = efTime()
      return { layout: 'focus', dark: true, title: `${l.title} · 집중 모드`, html: `<div class="efoc" style="--cc:${cc}">
        <div class="eftop"><a class="btn sm gh" data-act="efocus">${ic('minimize-2')} 집중 모드 끄기</a><span class="sp xs ell">${esc(c.title)} · ${l.no} / ${L.toc.length}강</span></div>
        <div class="efgrid"><article class="efread"><div class="crumb">${esc(c.subject)} · ${l.no}강 · 약 ${l.minutes}분</div><h1>${esc(l.title)}</h1><div class="rdbar"><i data-rd style="width:0%"></i></div>${l.blocks.map((b, i) => blockView(b, i, l.id)).join('')}
          <div class="efnav">${L.prev ? `<a class="btn gh" href="#/lesson/${L.prev.id}">${ic('chevron-left')} 이전 강</a>` : ''}${L.next ? `<a class="btn" href="#/lesson/${L.next.id}">다음 강 · ${esc(L.next.title)}</a>` : `<a class="btn" href="#/course/${c.id}">${ic('check')} 다 읽었어요</a>`}</div></article>
        <aside class="effloat" aria-label="집중 타이머"><div class="ring" data-efring style="--p:${t.pct}"><div><b class="tn" data-tick="ef">${t.text}</b><span data-tick="efl">${t.label}</span></div></div><div class="row" style="gap:8px;justify-content:center"><a class="btn sm" data-act="efTimer">${ic(S.eft?.at ? 'pause' : 'play')} ${S.eft?.at ? '멈춤' : t.el && t.el < EF_MS ? '이어서' : '25분 시작'}</a><a class="btn sm gh" data-act="efReset" aria-label="타이머 처음으로" title="처음으로">${ic('rotate-ccw')}</a></div><div class="pg">이 강의 ${n} / ${L.toc.length}강</div><div class="pgb"><i style="width:${Math.round((n / Math.max(1, L.toc.length)) * 100)}%"></i></div><div class="xs efhint">알림 수 · 다른 메뉴는 잠시 숨겨요 · Esc 로 나가요</div></aside></div></div>` }
    }
    const steps = stepsOf(l.blocks)
    const k = Math.min(S.step || 0, steps.length - 1)
    const last = k === steps.length - 1
    const first = steps[k][0] !== undefined ? l.blocks[steps[k][0]] : null
    const qs = !S.me ? `<div class="xs mt12 c">질문은 만 14세 이상 회원만 남길 수 있어요${L.qCount ? ` · 이 강의 질문 ${L.qCount}개` : ''}</div>`
      : `<div class="lbl2">이 강의 질문 ${L.questions.length}</div>${L.questions.map((q) => `<div class="cm">${AVU(q.author, 28)}<div class="f1"><div class="row"><b class="t">${NAME(q.author)}</b><span class="xs">${when(q.createdAt)}</span><a class="sp xs" data-sheet="lqMenu" data-v="${q.id}" aria-label="질문 메뉴">${ic('ellipsis')}</a></div><div class="tx">${q.hidden ? '<span class="xs" style="color:#C2306A">숨겨진 질문이에요 · 나에게만 보여요</span><br>' : ''}${nl(q.body)}</div>${q.reply ? `<div class="key"><b>${ic('graduation-cap')} 강의자</b>${nl(q.reply)}</div>` : L.mine ? `<a class="btn sm gh mt8" data-sheet="lqReply" data-v="${q.id}">답하기</a>` : '<div class="xs mt4">강의자가 답하면 알려 줘요</div>'}</div></div>`).join('')}
        ${!L.askOn ? '<div class="xs mt8">지금은 강의 질문을 받지 않아요</div>' : L.mine ? '' : S.me.status === 'suspended' ? '<div class="xs mt8">쉬는 동안은 질문할 수 없어요</div>' : `<a class="btn wide gh mt8" data-sheet="lq">${ic('message-circle')} 이 강의에 질문하기</a>`}`
    const toc = `<div class="card etoc"><div class="row"><h3 class="f1">이 강의</h3><a class="xs lnk" href="#/course/${c.id}">커리큘럼</a></div><div class="ecur sm">${L.toc.map((x, i) => { const st = x.id === l.id ? 'now' : read.includes(x.id) ? 'done' : ''; return `<a class="${st}" href="#/lesson/${x.id}"${x.id === l.id ? ' aria-current="page"' : ''}><span class="no">${st === 'done' ? ic('check') : i + 1}</span><div class="f1 t">${esc(x.title)}</div></a>` }).join('')}</div></div>`
    const memo = `<div class="card etoc"><h3>내 필기 <span class="xs">이 기기에만 남아요</span></h3><textarea class="in memo" rows="5" data-bind="form.memo" maxlength="2000" placeholder="나만 보는 필기 · 이 강의 어느 강에서든 이어서 써요">${esc(S.form.memo || '')}</textarea></div>`
    const stage = `<div class="stagec" style="--cc:${cc}"><div class="stop"><b class="ell">${esc(c.title)}</b><span class="ell f1">· ${l.no}강 ${esc(l.title)}</span><span class="tn" aria-live="polite">${k + 1} / ${steps.length}</span></div>
      <div class="slide" data-slide>${k === 0 ? `<div class="st0"><span class="xs">${esc(c.subject)} · ${l.no}강 · 약 ${l.minutes}분 · ${ENAME(c.author)}</span><h1>${esc(l.title)}</h1></div>` : ''}${first ? `<span class="kind">${STEPK[first.t] || '설명'}</span>` : ''}${steps[k].map((i) => blockView(l.blocks[i], i, l.id)).join('') || '<p class="s">아직 내용이 없어요</p>'}</div>
      <div class="ctrl"><a class="nb" data-act="lstep" data-v="-1"${k === 0 ? ' aria-disabled="true"' : ''} aria-label="앞 장">${ic('chevron-left')}<span class="desk-only">이전</span></a><span class="sdots" role="tablist" aria-label="장 고르기">${steps.map((_, i) => `<a class="${i === k ? 'on' : i < k ? 'done' : ''}" data-act="lstepTo" data-v="${i}" role="tab" aria-selected="${i === k}" aria-label="${i + 1}장"></a>`).join('')}</span>${last ? (L.next ? `<a class="nb pri" href="#/lesson/${L.next.id}">다음 강${ic('chevron-right')}</a>` : `<a class="nb pri" href="#/course/${c.id}">다 들었어요 ${ic('check')}</a>`) : `<a class="nb pri" data-act="lstep" data-v="1">다음${ic('chevron-right')}</a>`}</div></div>`
    return { html: `<div class="pad lpad">
      <div class="top"><a href="#/course/${c.id}" aria-label="강의로">${ic('arrow-left')}</a><b class="h3 ell">${esc(c.title)}</b><span class="sp"></span>${SHARE(`/lesson/${l.id}`)}<a class="btn sm gh" data-act="efocus">${ic('maximize-2')} 집중 모드</a></div>
      ${l.hidden ? `<div class="note pk mb8">숨겨진 강의예요 · ${esc(l.hiddenReason || '')} · 나에게만 보여요</div>` : !l.open ? '<div class="note bl mb8">아직 올리지 않은 강이에요 · 나에게만 보여요</div>' : ''}
      ${l.no === 1 && c.prev ? `<a class="note bl mb8 eprevn" href="#/course/${c.prev.id}">${ic('corner-up-left')}<span class="f1">먼저 들으면 좋은 강의 · <b>${esc(c.prev.title)}</b></span>${ic('chevron-right')}</a>` : ''}
      ${stage}
      <div class="xs c mt8 desk-only">← → 키로 넘겨요 · 집중 모드는 한 번에 쭉 읽어요</div>
      <div class="phone-only"><h2 class="sr1">이 강의 차례 · 내 필기</h2>${toc}${memo}</div>
      ${qs}
      <div class="row mt16" style="justify-content:center;gap:12px"><a class="xs lnk" data-sheet="copyright">${ic('copyright')} 저작권 신고</a>${L.mine ? `<a class="xs lnk" href="#/lecture/${c.id}/${l.id}">${ic('pencil')} 이 강 고치기</a>` : ''}</div></div>`,
      cards: `${toc}${memo}` }
  } },
  'lecture.apply': { title: '강의자 신청', nav: '에듀', load: async () => { S.data.edu = await api('/api/edu') }, view: () => {
    const me = S.data.edu.me
    const f = S.apply
    const app = me.app
    const top = `<div class="top"><a href="#/edu" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">강의자 신청</b></div>`
    const rail = `<h3>강의자가 되면</h3><div class="t" style="line-height:1.9">이름표에 ${ic('graduation-cap')} 강의자 표시가 붙어요<br>에듀에 강의를 쓸 수 있어요<br>강의 질문에 답할 수 있어요</div><h4>인정을 거둘 때</h4><div class="s">규칙을 어기거나 남의 자료를 옮기면 운영진이 인정을 거둘 수 있어요</div>`
    if (me.lecturer) return { html: `<div class="pad">${top}<div class="empty"><div class="circ" style="background:var(--grs);color:#1E7A48">${ic('graduation-cap')}</div><div class="h2">이미 강의자예요</div><a class="btn mt16" href="#/lecture">강의 쓰기</a></div></div>`, rail }
    if (app?.status === 'wait') return { html: `<div class="pad">${top}<div class="empty"><div class="circ" style="background:var(--yl);color:#8A6500">${ic('hourglass')}</div><div class="h2">운영진이 확인하고 있어요</div><p class="s mt4">'${esc(app.topic)}' · ${when(app.createdAt)} 신청 · 보통 3일 안에 알림으로 답해요</p></div></div>`, rail }
    return { html: `<div class="pad">${top}
      ${app?.status === 'no' ? `<div class="note pk mb8">지난 신청은 인정되지 않았어요 · 이유: ${esc(app.note || '')} · 고쳐서 다시 신청할 수 있어요</div>` : app?.status === 'off' ? '<div class="note pk mb8">강의자 인정이 거둬졌어요 · 운영진과 이야기한 뒤 다시 신청할 수 있어요</div>' : ''}
      <div class="h2">어떤 강의를 하고 싶어요?</div><p class="s mt4">운영진이 확인하고 인정하면 이름표에 ${ic('graduation-cap')} 강의자가 붙어요. 보통 3일 안에 답해요</p>
      <div class="lbl2">무엇을 가르칠까요?</div><input class="in" data-bind="apply.topic" value="${esc(f.topic)}" maxlength="40" placeholder="예: 처음 하는 파이썬">
      <div class="lbl2">누구를 위한 강의인가요?</div><div class="chips wrap" style="margin:0">${S.config.levels.map((s) => `<a class="chip${f.level === s ? ' on' : ''}" data-act="pick" data-v="apply.level|${esc(s)}">${esc(s)}</a>`).join('')}</div>
      <div class="lbl2">예시 글 하나</div><textarea class="in" rows="4" data-bind="apply.sample" maxlength="600" placeholder="강의에 들어갈 설명을 짧게 써 봐요 (20자 이상) · 예: 변수는 이름표가 붙은 상자예요">${esc(f.sample)}</textarea>
      <label class="chk"><input type="checkbox" data-bind="apply.source" ${f.source ? 'checked' : ''}><span>남의 자료는 출처를 밝히고 통째로 옮기지 않아요</span></label>
      <label class="chk"><input type="checkbox" data-bind="apply.safe" ${f.safe ? 'checked' : ''}><span>강의에 연락처 · 학교 이름을 쓰지 않아요</span></label>
      <button class="btn wide mt16" data-act="applyLecture">신청 보내기</button></div>`, rail }
  } },
  lecture: { title: '강의 쓰기', layout: 'focus', load: async (cid, lid) => {
    if (!cid) {
      S.data.edu = await api('/api/edu')
      if (!S.cform || S.cform.id) S.cform = { title: '', subject: '코딩', level: S.config.levels[0], intro: '' }
      return
    }
    const [ce, edu] = await Promise.all([api(`/api/courses/${encodeURIComponent(cid)}/edit`), api('/api/edu').catch(() => null)])
    S.data.ce = ce
    if (edu) S.data.edu = edu
    const c = S.data.ce.course
    if (S.cform?.id !== c.id) S.cform = { id: c.id, title: c.title, subject: c.subject, level: c.level, intro: c.intro, prevId: c.prevId || '' }
    if (!lid) return
    const key = `${c.id}/${lid}`
    if (S.ed?.key === key) return
    const l = lid === 'new' ? null : S.data.ce.lessons.find((x) => String(x.id) === String(lid))
    if (lid !== 'new' && !l) throw Object.assign(new Error('없는 강이에요'), { status: 404 })
    S.ed = { key, courseId: c.id, id: l?.id || 0, title: l?.title || '', blocks: l ? structuredClone(l.blocks) : [{ t: 'text', text: '' }], preview: false, open: !!l?.open, hidden: !!l?.hidden, hiddenReason: l?.hiddenReason || '', savedAt: l?.updatedAt || 0 }
  }, view: (cid, lid) => {
    if (!cid) {
      const e = S.data.edu
      if (!e.me?.lecturer) return { html: `<div class="pad"><div class="top"><a href="#/edu" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">강의 쓰기</b></div><div class="empty"><div class="circ" style="background:var(--bls);color:#2D5FC4">${ic('graduation-cap')}</div><div class="h2">강의는 강의자만 써요</div><p class="s mt4">운영진이 인정한 강의자만 에듀에 강의를 써요</p><a class="btn mt16" href="#/lecture/apply">강의자 신청</a></div></div>` }
      if (lwWide()) return { html: lwList() } // PC · 태블릿: 작업대 (1안)
      return { html: `<div class="pad"><div class="top"><a href="#/edu" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">강의 쓰기</b></div>
        <div class="row"><span class="chip ac" style="margin:0">${ic('graduation-cap')} 강의자</span><b class="h2">${NAME(S.me)}</b></div>
        <div class="lbl2">내 강의 ${e.me.mine.length}</div>
        ${e.me.mine.map((c) => `<a class="li" href="#/lecture/${c.id}">${ic('book-open')}<span class="f1 t">${esc(c.title)}<div class="xs">${esc(c.subject)} · 올린 강 ${c.open} / ${c.lessons}${c.hidden ? ' · 운영진이 숨김' : ''}</div></span>${ic('chevron-right')}</a>`).join('') || '<div class="xs">아직 만든 강의가 없어요</div>'}
        <div class="lbl2">새 강의 만들기</div>${courseForm(S.cform)}</div>` }
    }
    if (lwWide()) return { html: lid ? lwLesson() : lwCourse(), title: lid ? `${lwN()}강 쓰기 · ${S.data.ce.course.title}` : `${S.data.ce.course.title} · 강의 쓰기` } // PC · 태블릿: 작업대 (1안) · 탭 제목은 쪽마다 달라요
    const ce = S.data.ce
    const c = ce.course
    if (!lid) return { html: `<div class="pad">
      <div class="top"><a href="#/lecture" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">강의 쓰기</b><span class="sp"></span><a class="btn sm gh" href="#/edu">에듀로</a></div>
      <div class="row"><span class="chip ac" style="margin:0">${ic('graduation-cap')} 강의자</span><b class="h2 ell">${esc(c.title)}</b></div>
      ${c.hidden ? '<div class="note pk mt8">운영진이 숨긴 강의예요</div>' : ''}
      <div class="lbl2">차례 · ${ce.lessons.length}강</div>
      ${ce.lessons.map((l, k) => `<a class="toc2${l.open && !l.hidden ? ' d' : ''}" href="#/lecture/${c.id}/${l.id}"><span class="n">${l.open && !l.hidden ? ic('check') : k + 1}</span>${k + 1}강 ${esc(l.title)}<span class="xs sp">${l.hidden ? '숨겨짐' : l.open ? '올림' : '쓰는 중'}</span></a>`).join('') || '<div class="xs">아직 강이 없어요. 첫 강을 써 봐요</div>'}
      <a class="btn wide gh mt8" href="#/lecture/${c.id}/new">${ic('plus')} 새 강 쓰기</a>
      <div class="lbl2">강의 정보</div>${courseForm(S.cform)}
      <a class="xs lnk mt16" style="display:block;text-align:center;color:#C2306A" data-sheet="courseDel">이 강의 지우기</a></div>`, title: `${c.title} · 강의 쓰기` }
    const e = S.ed
    const n = e.id ? ce.lessons.findIndex((x) => x.id === e.id) + 1 : ce.lessons.length + 1
    const LB = { text: '글', code: '코드', key: '핵심', quiz: '확인 문제' }
    return { html: `<div class="pad">
      <div class="top"><a href="#/lecture/${c.id}" aria-label="닫기">${ic('x')}</a><b class="h3">강의 쓰기</b><span class="sp"></span><a class="btn sm gh" data-act="edPreview">${e.preview ? '고치기' : '미리 보기'}</a><a class="btn sm gh" data-act="edSave" data-v="0">임시 저장</a><a class="btn sm" data-act="edSave" data-v="1">올리기</a></div>
      <div class="row"><span class="chip ac" style="margin:0">${ic('graduation-cap')} 강의자</span><b class="h2 ell">${esc(c.title)}</b></div>
      ${e.preview ? `<div class="lpage mt12"><div class="xs">${esc(c.subject)} · ${n}강</div><div class="h1 mt4">${esc(e.title || '제목 없음')}</div>${e.blocks.map((b, i) => blockView(b, i, 'pv')).join('')}</div>` : `
      <div class="lbl2">${n}강 제목</div><input class="in" data-bind="ed.title" value="${esc(e.title)}" maxlength="40" placeholder="예: 반복문">
      <div class="lbl2">${n}강 · 블록으로 쌓아요 <span class="xs">\`코드\` · ==형광펜== 을 쓸 수 있어요</span></div>
      ${e.blocks.map((b, i) => `<div class="blk"><div class="row" style="margin-bottom:8px"><span class="xs f1">${LB[b.t]}</span><a data-act="edMove" data-v="${i}|-1" aria-label="위로">${ic('arrow-up')}</a><a data-act="edMove" data-v="${i}|1" aria-label="아래로">${ic('arrow-down')}</a><a data-act="edDel" data-v="${i}" aria-label="빼기">${ic('x')}</a></div>${blockEdit(b, i)}</div>`).join('')}
      <div class="row mt8" style="flex-wrap:wrap;gap:8px">${[['text', '글'], ['code', '코드'], ['key', '핵심'], ['quiz', '확인 문제']].map(([k, x]) => `<a class="chip" data-act="edAdd" data-v="${k}" style="margin:0">${ic('plus')} ${x}</a>`).join('')}</div>`}
      <div class="xs mt12">강의 맨 아래에는 '저작권 신고' 단추가 저절로 붙어요 · 연락처 · 학교 이름은 올릴 수 없어요</div>
      ${e.id ? '<a class="xs lnk mt12" style="display:block;color:#C2306A" data-sheet="lessonDel">이 강 지우기</a>' : ''}</div>`, title: `${n}강 쓰기 · ${c.title}` }
  } },

  // ── 나 · 알림 · 설정 ──
  me: { title: '나', tab: '나', nav: '나', load: async () => {
    const [s, w, r] = await Promise.all([api('/api/me/stats'), api('/api/me/week'), api('/api/me/reflections'), loadStudy()])
    Object.assign(S.data, { stats: s, weekme: w, refl: r })
  }, view: () => {
    const s = S.data.stats
    const w = S.data.weekme
    const rf = S.data.refl
    const st = S.data.study
    const todayR = rf.list.find((x) => x.day === rf.today)
    const mood = S.form.rmood ?? todayR?.mood
    const doneN = Object.keys(LS.get('mb-edu-done', {})).length
    const wrongN = Object.keys(LS.get('mb-wrong', {})).length
    const pct = Math.min(100, Math.round((st.today.total / Math.max(1, st.goal)) * 100))
    const renameLeft = Math.max(0, Math.ceil((S.me.renamedAt + 30 * DAYMS - Date.now()) / DAYMS))
    const md = (x) => esc(x.slice(5).replace('-', '/'))
    // 요약 세 장: 오늘 공부(공부 중이면 흘러가요) · 오늘의 질문 · 이번 주 — 휴대폰에서는 옆으로 넘겨요
    const sum = `<div class="msum" data-msum><a class="k" href="${st.active ? `#/room/${encodeURIComponent(st.active.room)}` : '#/study'}"><span class="l">오늘 공부${st.active ? ` · ${esc(st.active.subject)} 공부 중` : ''}</span><b class="tn" data-tick="today">${clock(todaySec())}</b><span class="s">목표 ${hm(st.goal)} · ${pct}%</span></a><a class="q" href="#/answers"><span class="l">오늘의 질문</span><b class="tn">연속 ${s.streak}일</b><span class="s">${s.todayAnswer ? `"${esc(s.todayAnswer)}"` : '아직 안 했어요 · 답하러 가기'}</span></a><a class="w" href="#/studylog"><span class="l">이번 주 · ${md(w.from)} ~ ${md(w.to)}</span><b class="tn">${hm(w.studyMins)}</b><span class="s">${w.studyDays}일 공부 · 글 · 댓글 ${w.posts + w.comments} · 질문 답 ${w.answers}</span></a></div><div class="mdots phone-only" aria-hidden="true"><i class="on"></i><i></i><i></i></div>`
    const menu = [['file-text', '내 이야기', '#/feed/mine', '#4B5160'], ['bookmark', '저장한 글', '#/feed/saved', '#C2306A'], ['archive', '초안함', null, '#8A6200', drafts().length], ['users-round', '내 모임', '#/meets', '#2F9A5E'], ['history', '공부 기록', '#/studylog', '#2E62C9'], ['notebook-pen', '오답 노트', '#/wrongs', '#7B5BD6', wrongN], ['bell', '알림', '#/noti', '#C2306A', S.unread], ['settings', '설정', '#/settings', '#4B5160'], ...(S.mmAll ? meMenuMore() : [])]
    const reflCard = `<div class="card refl2" id="refl"><div class="row"><b class="h3 f1">하루 끝 한 줄</b><span class="lockc">${ic('lock')}나만 봐요</span></div><div class="moods" role="radiogroup" aria-label="오늘 기분">${rf.moods.map((m) => `<a class="${mood === m ? 'on' : ''}" data-act="pick" data-v="form.rmood|${m}" role="radio" aria-checked="${mood === m}">${m}</a>`).join('')}</div><div class="row rin"><input class="in f1" data-bind="form.rtext" value="${esc(S.form.rtext ?? todayR?.text ?? '')}" maxlength="200" placeholder="오늘 한 줄 · 잘한 것 하나, 아쉬운 것 하나" aria-label="오늘 한 줄" data-enter="reflSave"><button class="btn" data-act="reflSave">${todayR ? '고치기' : '남기기'}</button></div>${rf.list.length ? `<div class="rlist">${rf.list.slice(0, 7).map((x) => `<div class="rli"><span class="d">${esc(x.day.slice(5).replace('-', '/'))}</span>${x.mood ? `<span class="mh2">${esc(x.mood)}</span>` : ''}<span class="f1 ell">${esc(x.text)}</span><a class="ibtn sm" data-act="reflDel" data-v="${x.day}" aria-label="${esc(dayLabel(x.day))} 한 줄 지우기">${ic('x')}</a></div>`).join('')}</div>` : ''}<div class="xs mt8">운영진도 못 봐요 · 하루에 한 줄 · 1년이 지나면 저절로 지워져요</div></div>`
    const got = s.badges.filter((b) => b.got).length
    return { wide: true, html: `<div class="pad me4">
      <div class="mtop">${MEAV(60)}<div class="f1"><div class="row" style="gap:8px;flex-wrap:wrap"><b class="h2">${NAME(S.me)}</b>${S.me.role !== 'member' ? `<span class="chip ac" style="margin:0">${ROLE[S.me.role]}${S.me.guardian ? ' · 보호 담당' : ''}</span>` : ''}${S.me.lecturer ? `<span class="chip" style="margin:0">${ic('graduation-cap')} 강의자</span>` : ''}</div><div class="xs">${S.me.org?.name ? `${esc(S.me.org.name)} · ` : ''}모여봄 ${s.memberDays + 1}일째 · 공부 모두 ${hm(s.studyAll)}${doneN ? ` · 에듀 완주 ${doneN}` : ''}</div></div>${renameLeft ? `<a class="btn gh sm" data-act="bdgHint" data-v="이름표는 ${renameLeft}일 뒤에 바꿀 수 있어요">${ic('pencil')} 이름표</a>` : `<a class="btn gh sm" data-act="renameOpen">${ic('pencil')} 이름표</a>`}</div>
      ${sum}
      <nav class="mmenu" aria-label="내 메뉴">${menu.map(([i, t, href, c, n]) => `<a ${href ? `href="${href}"` : 'data-sheet="drafts"'} style="--c:${c}"><i>${ic(i)}</i><span>${t}</span>${n ? `<em class="tn">${n > 99 ? '99+' : n}</em>` : ''}</a>`).join('')}</nav><a class="mmore" data-act="mmToggle" aria-expanded="${!!S.mmAll}">${S.mmAll ? '접기' : '더 보기'}${ic(S.mmAll ? 'chevron-up' : 'chevron-down')}</a>
      <div class="mtwo">${reflCard}<div class="card mbdg"><div class="row"><b class="h3 f1">배지 · 스티커 <span class="xs tn">${got} / ${s.badges.length}</span></b><span class="lockc">${ic('lock')}나만 봐요</span></div><div class="b4s">${s.badges.map((b) => `<a class="b4${b.got ? ' on' : ''}" data-act="bdgHint" data-v="${esc(`${b.label} · ${b.hint}`)}" title="${esc(b.hint)}" aria-label="${esc(`${b.label}${b.got ? ' 받음' : ' 아직'} · ${b.hint}`)}"><i>${ic(b.icon)}</i>${esc(b.label)}</a>`).join('')}</div><div class="xs mt12">받은 공감 스티커</div><div class="mystk">${STK.map((x) => `<div>${SBUB(x)}${s.stickers[x.k] || 0}</div>`).join('')}</div></div></div>
      <div class="card macct">
      ${S.me.lecturer ? `<a class="li" href="#/teach">${ic('presentation')}<span class="f1 t">강의자 화면</span>${ic('chevron-right')}</a>` : ''}
      <a class="li" href="${S.me.lecturer ? '#/lecture' : '#/lecture/apply'}">${ic('graduation-cap')}<span class="f1 t">${S.me.lecturer ? '내 강의 쓰기' : '강의자 신청<div class="xs">운영진이 인정하면 강의를 올릴 수 있어요</div>'}</span>${ic('chevron-right')}</a>
      ${isStaff() ? `<a class="li" href="#/admin">${ic('shield-check')}<span class="f1 t">운영실 <span class="xs">운영진만 보여요</span></span>${ic('chevron-right')}</a>` : ''}
      <a class="li" href="/api/me/export" download>${ic('download')}<span class="f1 t">내 정보 내려받기</span>${ic('chevron-right')}</a>
      <a class="li" data-act="logout">${ic('log-out')}<span class="f1 t">로그아웃</span></a></div>
      <div class="phone-only mt16">${docsFoot()}</div></div>` }
  } },
  noti: { title: '알림', nav: '알림', tab: '나', load: async () => {
    S.data.notes = await api('/api/notes')
  }, view: () => {
    const L = S.data.notes.list
    const G = { '댓글 · 답': ['comment', 'answer'], 키워드: ['keyword'], 모임: ['meet'], 에듀: ['edu'], 운영진: ['report', 'mod', 'staff', 'risk', 'reply'] }
    const groups = ['전체', ...Object.keys(G).filter((g) => L.some((n) => G[g].includes(n.kind)))]
    const cur = groups.includes(S.nkind) ? S.nkind : '전체'
    const list = cur === '전체' ? L : L.filter((n) => G[cur].includes(n.kind))
    const unread = L.filter((n) => !n.read).length
    const IC = { comment: 'message-circle', answer: 'badge-check', keyword: 'tag', report: 'shield-check', mod: 'shield', help: 'heart-handshake', risk: 'siren', staff: 'key-round', reply: 'message-square-reply', hello: 'hand', edu: 'graduation-cap', meet: 'users-round', study: 'alarm-clock', safe: 'lock-keyhole' }
    return { html: `<div class="pad">
    <div class="top"><a data-act="back" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">알림</b>${unread ? `<span class="xs">안 읽음 ${unread}</span>` : ''}<span class="sp"></span>${unread ? `<a class="btn sm gh" data-act="notesRead">${ic('check-check')} 모두 읽음</a>` : ''}</div>
    ${groups.length > 2 ? `<div class="chips nkinds" role="radiogroup" aria-label="알림 종류">${groups.map((g) => `<a class="chip${cur === g ? ' on' : ''}" data-act="nkind" data-v="${g}" role="radio" aria-checked="${cur === g}">${g}</a>`).join('')}</div>` : ''}
    ${quietNow() ? `<div class="note mb8">${ic('bell-off')} 조용한 시간이에요 · 아침 7시까지 알림 수를 숨겨요 (설정에서 바꿔요)</div>` : ''}
    ${list.map((n) => `<a class="li nli${n.read ? '' : ' un'}" data-nk="${n.kind}" data-act="noteOpen" data-v="${n.id}"${n.link ? ` href="${esc(n.link)}"` : ''} style="align-items:flex-start">${ic(IC[n.kind] || 'bell')}<div class="f1"><div class="t">${esc(n.text)}</div><div class="xs mt4">${when(n.createdAt)}${n.read ? '' : ' · 안 읽음'}</div></div></a>`).join('') || `<div class="empty"><div class="circ" style="background:var(--g)">${ic('bell')}</div><div class="h2">${cur === '전체' ? '새 알림이 없어요' : `${esc(cur)} 알림이 없어요`}</div><p class="s mt4">댓글 · 모임 소식 · 키워드 알림이 여기에 모여요</p><a class="btn gh mt16" href="#/feed">이야기 둘러보기</a>${S.me ? '<a class="btn gh mt8" href="#/settings">키워드 알림 정하기</a>' : ''}</div>`}</div>` }
  } },
  settings: { title: '설정', nav: '나', tab: '나', load: async () => {
    const [b, k, s] = await Promise.all([api('/api/blocks'), api('/api/me/keywords'), api('/api/me/sessions')])
    Object.assign(S.data, { blocks: b, kw: k.list, sess: s.list })
  }, view: () => {
    const kw = S.data.kw || []
    const ss = S.data.sess || []
    const left = Math.max(0, Math.ceil((S.me.renamedAt + 30 * DAYMS - Date.now()) / DAYMS))
    return { html: `<div class="pad">
      <div class="top"><a href="#/me" aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">설정</b></div>
      <input class="in setq" type="search" data-setq placeholder="설정 찾기 · 예: 비밀번호, 알림, 글자" aria-label="설정 찾기" autocapitalize="off" spellcheck="false"><div class="xs setnone" hidden>맞는 설정이 없어요 · 다른 말로 찾아봐요</div>
      <div class="lbl2" style="margin-top:2px">화면</div>
      <div class="card" style="padding:8px 12px"><div class="row"><span class="f1 t">테마</span><div class="seg" style="width:220px">${[['light', '밝게'], ['night', '어둡게'], ['auto', '기기 따라']].map(([k, t]) => `<span class="${S.theme === k ? 'on' : ''}" data-act="theme" data-v="${k}">${t}</span>`).join('')}</div></div>
        <div class="row mt8"><span class="f1 t">글자 크기</span><div class="seg" style="width:220px" role="radiogroup" aria-label="글자 크기">${[['s', '작게'], ['', '보통'], ['l', '크게']].map(([k, t]) => `<span class="${S.fs === k ? 'on' : ''}" data-act="fontSize" data-v="${k}" role="radio" aria-checked="${S.fs === k}">${t}</span>`).join('')}</div></div>
        <div class="li" style="border-top:1px solid var(--line);margin-top:8px">${ic('bell-off')}<span class="f1 t">알림 조용한 시간<div class="xs">밤 11시 ~ 아침 7시에는 알림 수를 숨겨요 · 알림은 그대로 쌓여요</div></span>${SW(S.quiet, 'quietToggle')}</div>
        ${buzzRow()}
        ${MODE === 'desk' ? `<a class="li" data-sheet="keys" style="border-bottom:0">${ic('keyboard')}<span class="f1 t">단축키<div class="xs">/ 찾기 · j k 목록 · ? 모두 보기</div></span>${ic('chevron-right')}</a>` : ''}
        <a class="li" data-sheet="install" style="border-top:1px solid var(--line);margin-top:8px;padding-bottom:2px">${ic('smartphone')}<span class="f1 t">앱처럼 깔기<div class="xs">홈 화면에 모여봄 아이콘 만들기</div></span>${ic('chevron-right')}</a></div>
      <div class="lbl2">계정</div>
      <div class="card" style="padding:0 12px">
        <a class="li"${left ? '' : ' data-sheet="rename" data-act="renameOpen"'}>${ic('refresh-cw')}<span class="f1 t">이름표 바꾸기<div class="xs">${left ? `${left}일 뒤에 바꿀 수 있어요` : '지금 바꿀 수 있어요'} · ${TAG_KINDS(S.me.age).join(' · ')}</div></span>${left ? '' : ic('chevron-right')}</a>
        <a class="li" data-sheet="password">${ic('key-round')}<span class="f1 t">비밀번호 바꾸기</span>${ic('chevron-right')}</a>
        <a class="li" data-sheet="newCode">${ic('shield')}<span class="f1 t">새 복구 코드 만들기<div class="xs">잃어버렸을 때 · 예전 코드는 못 쓰게 돼요</div></span>${ic('chevron-right')}</a></div>
      <div class="lbl2">로그인한 기기 <span class="xs">기기 · 브라우저 이름만 남겨요</span></div>
      <div class="card" style="padding:0 12px">${ss.map((x) => `<div class="li">${ic(/아이폰|안드로이드|아이패드/.test(x.device) ? 'smartphone' : 'monitor')}<span class="f1 t">${esc(x.label || x.device)}${x.label ? ` <span class="xs">${esc(x.device)}</span>` : ''}${x.current ? ' <span class="kind g">이 기기</span>' : ''}<div class="xs">처음 ${when(x.createdAt)} · 마지막 ${when(x.seenAt)}</div></span><a class="btn sm gh" data-sheet="devName" data-v="${x.id}">이름</a>${x.current ? '' : `<a class="btn sm gh" data-act="sessOut" data-v="${x.id}">로그아웃</a>`}</div>`).join('')}${ss.length > 1 ? `<a class="li" data-act="sessOutAll" style="color:#C2306A;border-bottom:0">${ic('log-out')}<span class="f1 t">이 기기 빼고 모두 로그아웃</span></a>` : ''}</div>
      <div class="xs mt4">모르는 기기가 있으면 로그아웃하고 비밀번호를 바꿔요</div>
      <div class="lbl2">키워드 알림 <span class="xs">${kw.length} / 5</span></div>
      <div class="card" style="padding:12px 12px"><div class="xs">새 글 제목 · 내용에 이 낱말이 있으면 알려 줘요 · 모임 글은 빼요 · 하루 20개까지</div>${kw.length ? `<div class="chips wrap mt8" style="margin-bottom:0">${kw.map((x) => `<span class="chip on kwc">${esc(x)}<a data-act="kwDel" data-v="${esc(x)}" aria-label="'${esc(x)}' 빼기">${ic('x')}</a></span>`).join('')}</div>` : ''}${kw.length < 5 ? `<div class="row mt8"><input class="in f1" data-bind="form.kw" value="${esc(S.form.kw || '')}" maxlength="12" placeholder="예: 수행평가 · 코딩 대회" aria-label="키워드" data-enter="kwAdd"><button class="btn sm" data-act="kwAdd">더하기</button></div>` : ''}</div>
      <div class="lbl2">소속</div>
      <div class="card" style="padding:0 12px">${S.me.org ? `<div class="li">${ic('id-card')}<span class="f1 t">${esc(S.me.org.name)}<div class="xs">이름표 옆에 작게 보여요 · 실명은 보이지 않아요</div></span></div><div class="li"><span class="f1 t">이름표 옆에 보이기</span>${SW(!!S.me.org.shown, 'orgShow')}</div><a class="li" data-act="orgLeave" style="color:#C2306A">${ic('log-out')}<span class="f1 t">소속 빼기</span></a>` : `<div class="li">${ic('id-card')}<span class="f1 t">동아리 · 프로그램 소속 붙이기<div class="xs">운영진에게 받은 초대 코드를 넣어요 · 이름표 옆에 작게 보여요</div></span></div><div class="row" style="padding:0 0 12px"><input class="in f1" data-bind="form.ocode" value="${esc(S.form.ocode || '')}" placeholder="ABCD-EFGH-JKLM" aria-label="소속 초대 코드" autocapitalize="characters" spellcheck="false" data-enter="orgJoin"><button class="btn sm" data-act="orgJoin">붙이기</button></div>`}</div>
      <div class="lbl2">안전</div>
      <div class="card" style="padding:0 12px">
        ${S.me.warns || S.me.status === 'suspended' ? `<div class="li">${ic('triangle-alert')}<span class="f1 t">${S.me.status === 'suspended' ? '쉬는 중' : `받은 경고 ${S.me.warns}번`}<div class="xs">억울하면 운영진에게 다시 봐 달라고 요청할 수 있어요</div></span><a class="btn sm gh" data-act="appealOpen" data-v="account">요청</a></div>` : ''}
        <div class="li">${ic('ban')}<span class="f1 t">안 보기로 한 사람 ${S.data.blocks.list.length}</span></div>
        ${S.data.blocks.list.map((b) => `<div class="li">${AVU(b, 28)}<span class="f1 t">${NAME(b)}</span><a class="btn sm gh" data-act="unblock" data-v="${b.id}">다시 보기</a></div>`).join('')}
        <div class="li">${ic('shield-check')}<span class="f1 t">연락처를 쓰면 올리기 전에 알려 주기<div class="xs">청소년 보호를 위해 늘 켜져 있어요</div></span><span class="lock">${ic('lock')} 늘 켜짐</span></div></div>
      <div class="lbl2">내 정보</div>
      <div class="card" style="padding:0 12px">
        <a class="li" href="/api/me/export" download>${ic('download')}<span class="f1 t">내 정보 내려받기<div class="xs">실명 · 아이디 · 태어난 해와 달 · 내 글 · 댓글 · 답 · 공부 기록 · 강의 · 키워드 · 하루 끝 한 줄 · 로그인한 기기</div></span>${ic('chevron-right')}</a>
        <a class="li" href="#/help">${ic('circle-help')}<span class="f1 t">도움말 · 자주 묻는 것</span>${ic('chevron-right')}</a>
        <a class="li" href="#/news">${ic('newspaper')}<span class="f1 t">바뀐 점<div class="xs">새로 생긴 기능을 한 장으로</div></span>${ic('chevron-right')}</a>
        <a class="li" href="#/rules">${ic('scroll-text')}<span class="f1 t">이용 규칙 카드</span>${ic('chevron-right')}</a>
        <a class="li" data-sheet="leave" style="color:#C2306A">${ic('log-out')}<span class="f1 t">모여봄 떠나기</span>${ic('chevron-right')}</a></div>
      <div class="phone-only mt16">${docsFoot()}</div></div>` }
  } },
  notFound: { title: '없는 쪽', layout: 'focus', view: () => ({ html: `<div class="pad c" style="padding-top:56px"><div class="circ" style="background:var(--g)">${ic('map')}</div><div class="h1 mt12">길을 잃었어요</div><p class="s mt8">찾는 쪽이 없어요</p><a class="btn mt16" href="#/feed">첫 화면으로</a></div>` }) },

  // ── 운영실 ──
  admin: { title: '대시보드', layout: 'admin', nav: '대시보드', load: loadSummary, view: () => {
    const s = S.data.sum
    const k = s.kpi
    const todo = [
      ...s.messages.map((m) => `<a class="li" href="#/admin/messages">${PILL('운영진에게만', 'r')}<span class="f1 t ell">${esc(m.title)}</span><span class="xs">${when(m.createdAt)}</span></a>`),
      ...s.flagged.map((p) => `<div class="li">${PILL('힘든 낱말', 'r')}<a class="f1 t ell" href="#/admin/target/post/${p.id}">${esc(p.title)}</a><a class="btn sm gh" data-act="aFlagOk" data-v="${p.id}">살펴봤어요</a></div>`),
      k.appeals ? `<a class="li" href="#/admin/appeals">${PILL(`요청 ${k.appeals}`, 'y')}<span class="f1 t">다시 봐 달라는 요청</span>${ic('chevron-right')}</a>` : '',
      k.eduWait ? `<a class="li" href="#/admin/edu">${PILL(`강의자 신청 ${k.eduWait}`, 'y')}<span class="f1 t">확인할 강의자 신청</span>${ic('chevron-right')}</a>` : '',
      k.meetsWait ? `<a class="li" href="#/admin/meets">${PILL(`모임 ${k.meetsWait}`, 'y')}<span class="f1 t">잠긴 모임 · 미성년자 제한 모임 만들기 신청</span>${ic('chevron-right')}</a>` : '',
      k.qsuggest ? `<a class="li" href="#/admin/questions">${PILL(`질문 제안 ${k.qsuggest}`, '')}<span class="f1 t">회원이 보낸 오늘의 질문</span>${ic('chevron-right')}</a>` : '',
      k.law ? `<a class="li" href="#/admin/law">${PILL(`수사기관 ${k.law}`, 'r')}<span class="f1 t">확인하거나 마무리할 수사기관 요청</span>${ic('chevron-right')}</a>` : '',
      k.reports ? `<a class="li" href="#/admin/reports">${PILL(`신고 ${k.reports}`, k.old ? 'r' : 'y')}<span class="f1 t">처리할 신고${k.old ? ` · 48시간 넘은 것 ${k.old}` : ''}</span>${ic('chevron-right')}</a>` : '',
    ].filter(Boolean)
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>대시보드</h2><p class="s mt4">${esc(dayLabel(today()))} · 지금 ${k.live}명</p></div><a class="btn sm gh" href="/api/admin/stats.csv" download>${ic('download')} 통계 CSV · 30일</a></div>
      <div class="kpis">${KPI('처리할 신고', k.reports, k.old ? `48시간 넘음 ${k.old}` : '24시간 안에', k.old ? 'r' : '')}${KPI('먼저 볼 것', k.risk, '위험 신고 · 운영진에게만 · 힘든 글', k.risk ? 'r' : '')}${KPI('회원', k.members, `오늘 새로 ${k.newMembers}`)}${KPI('오늘 글', k.postsToday)}${KPI('오늘의 질문 답', k.answersToday)}${KPI('쉬는 중', k.suspended)}${KPI('신고 처리 · 30일', k.handledMid === null ? '—' : `${k.handledMid}시간`, k.handled ? `가운데 값 · 48시간 안 ${k.handled48}% · ${k.handled}건` : '닫은 신고가 아직 없어요', k.handled48 !== null && k.handled48 < 80 ? 'r' : '')}</div>
      <div class="agrid">
        <div class="acard"><div class="ach"><b>먼저 할 일</b></div>${todo.join('') || '<div class="xs">지금 급한 일은 없어요</div>'}</div>
        <div class="acard"><div class="ach"><b>확인 기다림</b><a class="xs lnk" href="#/admin/pending">모두</a></div>${pendingList(s.pending) || '<div class="xs">기다리는 확인이 없어요</div>'}</div>
      </div>
      <div class="note bl mt12">쉬게 하기 · 영구히 막기 · 진짜 IP 보기 · 실명 보기는 다른 운영진 한 명이 확인해야 적용돼요. 모든 처리는 기록에 남아요</div></div>` }
  } },
  'admin.reports': { title: '신고', layout: 'admin', nav: '신고', load: async () => {
    S.data.reps = await api(`/api/admin/reports${S.repStatus === 'done' ? '?status=done' : ''}`)
    S.pick = {}
    loadSummary().catch(() => {})
  }, view: () => {
    const L = S.data.reps.list
    const open = S.repStatus !== 'done'
    const pick = S.pick || {}
    const key = (r) => `${r.type}:${r.target}`
    const n = Object.keys(pick).length
    const pris = [...new Set(L.map((r) => r.priority))].filter((p) => p > 0).sort()
    const cols = open ? '30px 110px 1fr 70px 110px' : '110px 1fr 70px 110px'
    const colsm = open ? '30px auto minmax(0,1fr)' : 'auto minmax(0,1fr)'
    const ck = (r) => `<a class="ck2${pick[key(r)] ? ' on' : ''}" data-act="repPick" data-v="${key(r)}" role="checkbox" aria-checked="${!!pick[key(r)]}" aria-label="고르기">${pick[key(r)] ? ic('check') : ''}</a>`
    const bar = open && L.length ? `<div class="bulkbar"><span class="xs">고르기</span><a class="chip" data-act="repPickAll">위험 빼고 모두</a>${pris.map((p) => `<a class="chip" data-act="repPickWhy" data-v="${p}">${PRI[p]}</a>`).join('')}${n ? `<a class="chip" data-act="repPickNone">${ic('x')} 풀기</a>` : ''}<span class="sp"></span>${n ? `<b class="xs">${n}개 고름</b><button class="btn sm" data-sheet="bulkHide">숨기기</button><button class="btn sm gh" data-act="repBulk" data-v="dismiss">문제 없음</button>` : '<span class="xs">줄 앞 칸을 눌러 여러 개를 고르면 한 번에 처리해요</span>'}</div>` : ''
    return { html: `<div class="apad">
    <div class="ahead"><div><h2>신고</h2><p class="s mt4">먼저 볼 것 순서 · 같은 글의 신고는 하나로 묶어요</p></div><div class="seg" style="width:200px"><span class="${S.repStatus === 'open' ? 'on' : ''}" data-act="repStatus" data-v="open">처리할 것</span><span class="${S.repStatus === 'done' ? 'on' : ''}" data-act="repStatus" data-v="done">끝난 것</span></div></div>
    ${bar}
    <div class="tbl"><div class="tr th" style="--cols:${cols};--colsm:${colsm}">${open ? '<span></span>' : ''}<span>먼저</span><span>내용</span><span class="hm">신고</span><span class="hm">처음 신고</span></div>
    ${L.map((r) => `<div class="tr${r.priority === 0 ? ' hot' : ''}${pick[key(r)] ? ' picked' : ''}" style="--cols:${cols};--colsm:${colsm}">${open ? ck(r) : ''}<span>${PILL(PRI[r.priority], r.priority <= 1 ? 'r' : r.priority === 2 ? 'y' : '')}</span><a class="f1" href="#/admin/target/${r.type}/${r.target}" style="min-width:0"><span class="ell" style="display:block">${esc(r.snippet)}</span><span class="xs">${KO[r.type]} · ${r.reasons.map(esc).join(' · ')}${r.auto ? ' · 먼저 숨김' : r.hidden ? ' · 숨김' : ''}</span></a><span class="hm">${r.count}건</span><span class="xs hm">${when(r.first)}</span></div>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">신고가 없어요</span></div>'}</div>
    ${n && L.some((r) => r.priority === 0 && pick[key(r)]) ? '<div class="note pk mt8">위험 신고(자해 · 자살)가 섞여 있어요 · 하나씩 열어 살펴보는 게 좋아요</div>' : ''}</div>` }
  } },
  'admin.target': { title: '살펴보기', layout: 'admin', nav: '신고', load: async (type, id) => { S.data.tg = await api(`/api/admin/target/${encodeURIComponent(type)}/${encodeURIComponent(id)}`) }, view: () => {
    const t = S.data.tg
    const c = t.content
    const a = t.author
    const v = `${t.type}|${t.id}`
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>${KO[t.type]} 살펴보기</h2><p class="s mt4">신고 ${t.reports.length}건</p></div><a class="btn sm gh" href="#/admin/reports">목록</a></div>
      <div class="agrid"><div>
        <div class="acard">${c.flagged === 1 ? PILL('힘든 낱말', 'r') : ''} ${c.hidden ? PILL(c.auto ? '먼저 숨김 (신고 3개)' : `숨김 · ${c.hiddenReason || ''}`, 'y') : ''} ${c.deleted ? PILL('쓴 사람이 지움') : ''}
          ${c.title ? `<div class="h3 mt8">${esc(c.title)}</div>` : ''}<div class="t mt4" style="white-space:pre-wrap;word-break:break-word">${esc(c.body) || '<span class="xs">(내용 없음)</span>'}</div><div class="xs mt8">${when(c.createdAt)}${c.post ? ` · 글: <a class="lnk" href="#/post/${c.post.id}">${esc(c.post.title)}</a>` : t.link ? ` · <a class="lnk" href="${t.link}">사이트에서 보기</a>` : ''}</div></div>
        <div class="ttl2">신고</div><div class="tbl">${t.reports.map((r) => `<div class="tr" style="--cols:1fr 110px"><span><b class="t">${esc(r.reason)}</b>${r.memo ? `<div class="xs">"${esc(r.memo)}"</div>` : ''}<div class="xs">${esc(r.by)} · ${r.status === 'open' ? '처리 전' : r.result === 'hidden' ? '숨김' : '문제 없음'}</div></span><span class="xs">${when(r.createdAt)}</span></div>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">신고 없이 들어온 글이에요</span></div>'}</div>
        ${t.chat ? `<div class="ttl2">앞뒤 채팅 <span class="xs">${esc(t.chat.room)} · 앞뒤 10분</span></div><div class="tbl">${t.chat.context.map((x) => `<div class="tr${x.me ? ' hot' : ''}" style="--cols:130px 1fr 80px"><span class="ell">${esc(x.who)}</span><span style="word-break:break-word">${esc(x.body)}</span><span class="xs">${when(x.at)}</span></div>`).join('')}</div>` : ''}
        ${t.edits?.length ? `<div class="ttl2">고치기 전 내용 <span class="xs">운영진만 봐요</span></div><div class="tbl">${t.edits.map((x) => `<div class="tr" style="--cols:1fr 110px"><span>${x.title ? `<b class="t">${esc(x.title)}</b><br>` : ''}<span style="white-space:pre-wrap;word-break:break-word">${esc(x.body) || '<span class="xs">(내용 없음)</span>'}</span></span><span class="xs">${when(x.editedAt)}에 고침</span></div>`).join('')}</div>` : ''}
      </div><div>
        <div class="acard">${a.guest ? `<div class="row">${AVU({ kind: '동물', animal: String(a.name).split(' ')[1], mod: '지나가던', guest: true }, 40)}<div class="f1"><b>${esc(a.name)}</b><span class="gstb">손님</span><div class="xs">가입하지 않고 쓴 글 · IP 꼬리표로만 구별해요</div></div></div>` : `<div class="row">${AVU(a, 40)}<div class="f1"><b>${esc(a.name)}</b><div class="xs">${esc(a.ageBand)} · 경고 ${a.warns} · ${STATUS[a.status]}${a.status === 'suspended' ? ` (${esc(until(a.until))}까지)` : ''}</div></div><a class="xs lnk" href="#/admin/member/${a.id}">회원 보기</a></div>`}
          ${a.hasName ? `<div class="rowv mt8"><span class="f1">실명<div class="xs">문제가 생겼을 때만 · 다른 운영진이 확인해야 30분 열려요</div></span><a class="btn sm gh" data-sheet="ipreq" data-v="name|${a.id}">실명 보기 요청</a></div>` : ''}
          ${t.ip ? `<div class="rowv mt8"><span class="f1">IP 꼬리표 <b>${esc(t.ip.mark)}</b> · 같은 꼬리표 ${t.ip.same}개${t.ip.banned ? ` ${PILL('막는 중', 'r')}` : ''}<div class="xs">진짜 IP 는 다른 운영진이 확인해야 30분 열려요</div></span>${t.ip.kept ? `<a class="btn sm gh" data-sheet="ipreq" data-v="${v}">IP 보기 요청</a>` : ''}</div>` : (t.type === 'chat' ? '<div class="xs mt8">채팅은 IP 를 남기지 않아요 · 회원만 써요</div>' : '<div class="xs mt8">IP 보관 기간(90일)이 지났어요</div>')}</div>
        <div class="ttl2">처리</div>
        <div class="ctl">
          ${c.hidden ? `<a data-act="aRestore" data-v="${v}">${ic('eye')}<div><b>되돌리기</b><span>다시 보이게</span></div></a>` : `<a data-sheet="hide" data-v="${v}">${ic('eye-off')}<div><b>숨기기</b><span>쓴 사람 · 신고한 사람에게 알려요</span></div></a>`}
          <a data-act="aDismiss" data-v="${v}">${ic('check')}<div><b>문제 없음</b><span>신고를 닫아요</span></div></a>
          ${a.guest ? `<a class="dang" data-sheet="ipban" data-v="${v}">${ic('ban')}<div><b>손님 IP 막기</b><span>1 · 7 · 30일 · 영구는 책임자</span></div></a>` : `<a data-sheet="warn" data-v="${a.id}">${ic('triangle-alert')}<div><b>경고</b><span>1단계</span></div></a>
          <a data-sheet="suspend" data-v="${a.id}">${ic('circle-pause')}<div><b>쉬게 하기</b><span>다른 운영진 확인</span></div></a>
          <a class="dang" data-sheet="ban" data-v="${a.id}">${ic('ban')}<div><b>영구히 막기</b><span>책임자가 요청 · 확인</span></div></a>
          <a data-act="aHelp" data-v="${a.id}">${ic('heart-handshake')}<div><b>1388 안내 보내기</b><span>상담 번호를 알려요</span></div></a>`}
          ${c.flagged === 1 && t.type === 'post' ? `<a data-act="aFlagOk" data-v="${t.id}">${ic('shield-check')}<div><b>살펴봤어요</b><span>힘든 글 표시 끄기</span></div></a>` : ''}
        </div>
        <div class="note mt12">위험해 보이면(오늘 · 지금 · 장소) 112 · 119 에 신고하고 운영 책임자에게 바로 알려요. 우리 역할은 연결이에요</div>
      </div></div></div>` }
  } },
  'admin.messages': { title: '운영진에게만', layout: 'admin', nav: '운영진에게만', load: async () => { S.data.msgs = await api('/api/admin/messages') }, view: () => ({ html: `<div class="apad">
    <div class="ahead"><div><h2>운영진에게만 보낸 글</h2><p class="s mt4">글쓰기에서 다른 사람에게는 안 보이게 운영진에게만 보낸 것이에요. 답은 보낸 사람의 알림으로 한 번 가요(대화는 이어지지 않아요) · 힘든 글은 1388 안내로 이어 줘요</p></div></div>
    ${S.data.msgs.list.map((m) => `<div class="acard mt8"><div class="row">${AVU(m.author, 30)}<b class="t">${esc(m.author.name)}</b><span class="xs">${when(m.createdAt)}</span><span class="sp">${m.crisis ? PILL('힘든 글', 'r') : ''}${PILL(m.status === 'open' ? '처리 전' : '끝', m.status === 'open' ? 'y' : 'g')}</span></div><div class="h3 mt8">${esc(m.title)}</div><div class="t mt4" style="white-space:pre-wrap">${esc(m.body)}</div>${m.reply ? `<div class="note mt12 mreply"><div class="xs">${ic('message-square-reply')} 보낸 답 · ${esc(m.replyBy || '')} · ${when(m.replyAt)}</div><div class="t mt4" style="white-space:pre-wrap">${esc(m.reply)}</div></div>` : ''}${(!m.reply && m.userId) || m.status === 'open' ? `<div class="row mt12" style="gap:8px;flex-wrap:wrap">${!m.reply && m.userId ? `<a class="btn sm" data-sheet="msgReply" data-v="${m.id}">${ic('message-square-reply')} 답 보내기</a>` : ''}${m.crisis && m.userId && m.status === 'open' ? `<a class="btn sm gh" data-act="aHelp" data-v="${m.userId}">${ic('heart-handshake')} 1388 안내 보내기</a>` : ''}${m.status === 'open' ? `<a class="btn sm gh" data-act="aMsgDone" data-v="${m.id}">처리 끝</a>` : ''}</div>` : ''}</div>`).join('') || '<div class="xs">보낸 글이 없어요</div>'}</div>` }) },
  'admin.pending': { title: '확인 기다림', layout: 'admin', nav: '확인 기다림', load: async () => { S.data.pend = await api('/api/admin/pending'); loadSummary().catch(() => {}) }, view: () => ({ html: `<div class="apad"><div class="ahead"><div><h2>확인 기다림</h2><p class="s mt4">요청한 사람이 아닌 다른 운영진이 확인해야 적용돼요. 영구히 막기는 운영 책임자가 요청하거나 확인해요</p></div></div><div class="acard">${pendingList(S.data.pend) || '<div class="xs">기다리는 확인이 없어요</div>'}</div></div>` }) },
  'admin.members': { title: '회원', layout: 'admin', nav: '회원', load: async () => { S.data.mem = await api(`/api/admin/members?${new URLSearchParams({ q: S.form.q || '', filter: S.memberFilter })}`) }, view: () => ({ html: `<div class="apad">
    <div class="ahead"><div><h2>회원 <span class="xs tn">${(S.data.mem.total ?? S.data.mem.list.length).toLocaleString()}명</span></h2><p class="s mt4">이름표로만 찾아요 · 아이디와 태어난 해와 달은 보이지 않아요</p></div></div>
    <div class="row"><input class="in f1" data-bind="form.q" value="${esc(S.form.q || '')}" placeholder="이름표로 찾기 (예: 수달)" data-enter="aSearch"><button class="btn" data-act="aSearch">찾기</button></div>
    <div class="chips">${[['', '모두'], ['staff', '운영진'], ['suspended', '쉬는 중'], ['banned', '막힘']].map(([k, t]) => `<a class="chip${S.memberFilter === k ? ' on' : ''}" data-act="memberFilter" data-v="${k}">${t}</a>`).join('')}</div>
    <div class="tbl"><div class="tr th" style="--cols:1fr 120px 90px 60px 90px"><span>이름표</span><span>상태</span><span class="hm">나이</span><span class="hm">글</span><span class="hm">가입</span></div>
    ${S.data.mem.list.map((m) => `<a class="tr" href="#/admin/member/${m.id}" style="--cols:1fr 120px 90px 60px 90px"><span class="row">${AVU(m, 26)}<b class="t">${esc(m.name)}</b>${m.role !== 'member' ? PILL(ROLE[m.role], 'b') : ''}${m.guardian ? PILL('보호 담당', 'g') : ''}</span><span>${PILL(STATUS[m.status], m.status === 'ok' ? '' : 'r')}${m.warns ? ` <span class="xs">경고 ${m.warns}</span>` : ''}</span><span class="xs hm">${esc(m.ageBand)}</span><span class="hm">${m.posts}</span><span class="xs hm">${when(m.createdAt)}</span></a>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">없어요</span></div>'}</div>${S.data.mem.next ? `<div class="c mt12"><button class="btn gh" data-act="memMore">${ic('chevron-down')} 더 보기 · ${S.data.mem.list.length.toLocaleString()} / ${S.data.mem.total.toLocaleString()}명</button></div>` : ''}</div>` }) },
  'admin.member': { title: '회원 제어판', layout: 'admin', nav: '회원', load: async (id) => {
    // 숫자 한 줄(글 · 신고 · 차단 · 사전 …)은 따로 받아요 · 못 받아도 제어판은 그대로 열려요
    const [mm, facts] = await Promise.all([api(`/api/admin/members/${encodeURIComponent(id)}`), api(`/api/admin/members/${encodeURIComponent(id)}/facts`).catch(() => null)])
    S.data.mm = { ...mm, facts }
  }, view: () => {
    const { member: m, posts, reports, actions, notes = [], facts: f } = S.data.mm
    const owner = S.me.role === 'owner'
    return { html: `<div class="apad">
      <div class="ahead"><div class="row">${AVU(m, 48)}<div><h2>${esc(m.name)}</h2><p class="s mt4">${ROLE[m.role]}${m.guardian ? ' · 청소년 보호 담당' : ''}${m.lecturer ? ' · 강의자' : ''} · ${esc(m.ageBand)} · 가입 ${when(m.createdAt)} · 경고 ${m.warns}</p></div></div><a class="btn sm gh" href="#/admin/members">목록</a></div>
      ${m.status !== 'ok' ? `<div class="note pk mb8">${STATUS[m.status]}${m.until ? ` · ${esc(until(m.until))}까지` : ''} · 이유: ${esc(m.reason || '')}</div>` : ''}
      ${f ? `<div class="kgrid2 lvk mfacts">${KPI('글 · 댓글', `${f.posts} · ${f.comments}`, `오늘의 답 ${f.answers} · 채팅 ${f.chats}`)}${KPI('숨겨진 것', `${f.hidden}개`, '글 · 댓글', f.hidden ? 'r' : '')}${KPI('받은 신고', `7일 ${f.reported7}번`, `모두 ${f.reportedAll}번 · 사람이 한 것`, f.reported7 ? 'r' : '')}${KPI('사전에 걸림', `7일 ${f.prof7}번`, '가린 낱말이 있는 것', f.prof7 > 2 ? 'r' : '')}${KPI('차단당함', `${f.blockedBy}명`, `이 회원이 차단 ${f.blocks}명`, f.blockedBy > 2 ? 'r' : '')}${KPI('한 신고', `${f.madeReports}번`, '이 회원이 다른 글을')}${KPI('마지막 접속', f.seen ? when(f.seen) : '—', `로그인한 기기 ${f.sessions}개`)}${KPI('모임 · 채팅', `${f.meets}곳`, f.chatOn ? '공부방 채팅 켬' : '공부방 채팅 끔')}</div><div class="xs mt4 mb8">판단에 쓰는 숫자만 보여요 · 공부 기록은 본인만 봐요(운영진도 못 봐요)</div>` : ''}
      <div class="agrid"><div>
        <div class="ttl2" style="margin-top:0">제어</div>
        <div class="ctl">
          <a data-sheet="warn" data-v="${m.id}">${ic('triangle-alert')}<div><b>경고</b><span>1단계 · 바로</span></div></a>
          <a data-sheet="suspend" data-v="${m.id}">${ic('circle-pause')}<div><b>쉬게 하기</b><span>1일 · 7일 · 30일 · 다른 운영진 확인</span></div></a>
          <a class="dang" data-sheet="ban" data-v="${m.id}">${ic('ban')}<div><b>영구히 막기</b><span>책임자가 요청 · 확인</span></div></a>
          ${m.status !== 'ok' && m.id !== S.me.id && (m.status !== 'banned' || owner) ? `<a data-act="aLift" data-v="${m.id}">${ic('circle-play')}<div><b>막기 풀기</b><span>${m.status === 'banned' ? '영구히 막기는 운영 책임자만 풀어요' : '바로 다시 쓸 수 있어요'}</span></div></a>` : ''}
          <a data-act="aRename" data-v="${m.id}">${ic('refresh-cw')}<div><b>이름표 다시 뽑기</b><span>이름표가 문제일 때</span></div></a>
          ${m.hasName ? `<a data-sheet="ipreq" data-v="name|${m.id}">${ic('id-card')}<div><b>실명 보기 요청</b><span>이유 · 다른 운영진 확인 · 30분</span></div></a>` : ''}
          <a data-act="aHelp" data-v="${m.id}">${ic('heart-handshake')}<div><b>1388 안내 보내기</b><span>상담 번호를 알려요</span></div></a>
          ${owner && m.role !== 'owner' && m.status === 'ok' ? `<a data-act="aRole" data-v="${m.id}|${m.role === 'staff' ? 'member' : 'staff'}|0">${ic('key-round')}<div><b>${m.role === 'staff' ? '운영진 권한 거두기' : '운영진으로 정하기'}</b><span>운영 책임자만</span></div></a>${m.role === 'staff' ? `<a data-act="aRole" data-v="${m.id}|staff|${m.guardian ? 0 : 1}">${ic('shield')}<div><b>${m.guardian ? '보호 담당 빼기' : '청소년 보호 담당으로'}</b><span>위험 알림을 받아요</span></div></a>` : ''}` : ''}
        </div>
        <div class="ttl2">최근 글</div><div class="tbl">${posts.map((p) => `<a class="tr" href="#/admin/target/post/${p.id}" style="--cols:1fr 90px"><span class="ell">${esc(p.title)} ${p.hidden ? PILL('숨김', 'y') : ''}</span><span class="xs">${when(p.created_at)}</span></a>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">글이 없어요</span></div>'}</div>
      </div><div>
        <div class="ttl2" style="margin-top:0">받은 신고</div><div class="tbl">${reports.map((r) => `<a class="tr" href="#/admin/target/${r.type}/${r.target}" style="--cols:1fr 90px"><span class="ell">${esc(r.reason)} · ${KO[r.type]}</span><span class="xs">${when(r.created_at)}</span></a>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">신고가 없어요</span></div>'}</div>
        <div class="ttl2">막기 기록</div><div class="tbl">${actions.map((x) => `<div class="tr" style="--cols:1fr 90px"><span>${x.kind === 'ban' ? '영구히 막기' : `쉬게 하기 ${x.days}일`} · ${esc(x.reason)} <span class="xs">${x.canceled ? '취소' : x.confirmed_at ? '적용' : '확인 기다림'}</span></span><span class="xs">${when(x.created_at)}</span></div>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">기록이 없어요</span></div>'}</div>
        <div class="ttl2">운영진 메모 <span class="xs">운영진끼리만 · 1년 뒤 · 떠나면 지워져요</span></div><div class="acard">${notes.map((n) => `<div class="rowv"><span class="f1">${esc(n.text)}<div class="xs">${esc(n.by || '떠난 운영진')} · ${when(n.createdAt)}</div></span>${n.mine || owner ? `<a class="btn sm gh" data-act="aNoteDel" data-v="${n.id}">지우기</a>` : ''}</div>`).join('') || '<div class="xs">아직 메모가 없어요</div>'}<textarea class="in mt8" data-bind="form.snote" maxlength="300" rows="2" placeholder="판단에 필요한 것만 짧게 · 예: 11/30 도배 경고 뒤 지켜보는 중" aria-label="운영진 메모">${esc(S.form.snote || '')}</textarea><button class="btn sm mt8" data-act="aNoteAdd" data-v="${m.id}">메모 남기기</button></div>
      </div></div></div>` }
  } },
  'admin.edu': { title: '에듀 · 강의자', layout: 'admin', nav: '에듀 · 강의자', load: async () => { S.data.aedu = await api('/api/admin/edu'); loadSummary().catch(() => {}) }, view: () => {
    const e = S.data.aedu
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>에듀 · 강의자</h2><p class="s mt4">강의는 운영진이 인정한 강의자만 써요 · 내 신청은 다른 운영진이 확인해요</p></div><div class="row"><span class="xs">강의 질문 받기</span>${SW(e.askOn, 'aEduQ')}</div></div>
      <div class="ttl2" style="margin-top:0">강의자 신청 ${e.apps.length}</div>
      ${e.apps.map((a) => `<div class="acard mt8"><div class="row" style="align-items:flex-start;flex-wrap:wrap">${AVU(a.author, 34)}<div class="f1" style="min-width:200px"><div class="row">${PILL('강의자 신청', 'y')}<b class="t ell">${NAME(a.author)} · '${esc(a.topic)}'</b></div><div class="xs mt4">${esc(a.level)} · 회원 ${a.days}일 · 경고 ${a.warns} · ${when(a.createdAt)}</div><div class="memo mt8">${nl(a.sample)}</div></div><div class="row" style="gap:8px"><a class="btn sm" data-act="aEduOk" data-v="${a.id}">인정</a><a class="btn sm gh" data-sheet="eduNo" data-v="${a.id}">거절</a></div></div></div>`).join('') || '<div class="acard"><div class="xs">기다리는 신청이 없어요</div></div>'}
      <div class="ttl2">강의자 ${e.lecturers.length}</div>
      <div class="tbl"><div class="tr th" style="--cols:1fr 1fr 60px 120px"><span>이름표</span><span>가르치는 것</span><span class="hm">강의</span><span></span></div>${e.lecturers.map((x) => `<div class="tr" style="--cols:1fr 1fr 60px 120px"><span class="row">${AVU(x.author, 26)}<b class="t ell">${NAME(x.author)}</b></span><span class="ell">${esc(x.topic)}</span><span class="hm">${x.courses}</span><span><a class="btn sm gh" data-sheet="eduOff" data-v="${x.userId}">인정 거두기</a></span></div>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">아직 없어요</span></div>'}</div>
      <div class="note bl mt12">강의자를 인정할 때 '남의 자료는 출처를 밝히고 통째로 옮기지 않는다'에 동의를 받아요. 저작권 신고가 들어온 강의는 바로 숨겨지고 신고 목록에 올라와요</div></div>` }
  } },
  'admin.appeals': { title: '다시 봐 달라는 요청', layout: 'admin', nav: '다시 봐 달라는 요청', load: async () => { S.data.appeals = await api('/api/admin/appeals'); loadSummary().catch(() => {}) }, view: () => ({ html: `<div class="apad">
    <div class="ahead"><div><h2>다시 봐 달라는 요청</h2><p class="s mt4">숨겨진 글 · 경고 · 쉬게 하기를 다시 봐 달라는 요청이에요. 받아들이면 글을 되돌리거나 막기를 풀고(경고는 하나 줄여요), 아니면 이유를 알려요 · 내 요청은 다른 운영진이 봐요 · 손님이 글 비밀번호로 지워 달라고 한 요청도 여기로 와요</p></div></div>
    ${S.data.appeals.list.map((a) => `<div class="acard mt8"><div class="row" style="align-items:flex-start;flex-wrap:wrap">${AVU(a.author, 32)}<div class="f1" style="min-width:220px"><div class="row">${PILL(a.kind === 'delete' ? `지워 달라는 요청 · 손님 ${KO[a.type]}` : a.type === 'account' ? '경고 · 쉬게 하기' : KO[a.type], a.status === 'open' ? 'y' : '')}<b class="t">${NAME(a.author)}</b><span class="xs">${when(a.createdAt)}</span></div>${a.snippet ? `<div class="s mt4"><a class="lnk" href="${a.link}">${esc(a.snippet)}</a>${a.hiddenReason ? ` · 숨긴 이유: ${esc(a.hiddenReason)}` : ''}</div>` : a.account ? `<div class="s mt4"><a class="lnk" href="${a.link}">${STATUS[a.account.status] || ''} · 경고 ${a.account.warns}</a>${a.account.reason ? ` · 이유: ${esc(a.account.reason)}` : ''}</div>` : ''}<div class="memo mt8">${nl(a.body)}</div>${a.status === 'done' ? `<div class="xs mt4">${a.result === 'ok' ? (a.kind === 'delete' ? '지웠어요' : '받아들였어요') : `그대로 두기로 했어요 · ${esc(a.result || '')}`}</div>` : ''}</div>${a.status === 'open' ? `<div class="row" style="gap:8px"><a class="btn sm" data-act="aAppealOk" data-v="${a.id}">${a.kind === 'delete' ? '지우기' : '받아들이기'}</a><a class="btn sm gh" data-sheet="appealNo" data-v="${a.id}">그대로 두기</a></div>` : ''}</div></div>`).join('') || '<div class="acard"><div class="xs">요청이 없어요</div></div>'}</div>` }) },
  'admin.questions': { title: '오늘의 질문 · 공지', layout: 'admin', nav: '오늘의 질문 · 공지', load: async () => { const [qs, ns] = await Promise.all([api('/api/admin/questions'), api('/api/admin/notices'), refreshMe()]); S.data.qs = qs; S.data.anotices = ns.list; loadSummary().catch(() => {}) }, view: () => ({ html: `<div class="apad">
    <div class="ahead"><div><h2>오늘의 질문 · 공지</h2><p class="s mt4">질문은 매일 0시에 바뀌어요. 예약하지 않은 날은 질문 목록에서 차례대로 나와요</p></div></div>
    <div class="acard" style="margin-bottom:12px"><div class="ach"><b>질문 제안 ${S.data.qs.suggestions.length}</b><span class="xs">회원이 보낸 질문 · 고르면 제안한 사람에게 알려요</span></div>${S.data.qs.suggestions.map((s) => `<div class="rowv" style="flex-wrap:wrap">${AVU(s.author, 24)}<span class="f1" style="min-width:180px">${esc(s.text)}<div class="xs">${NAME(s.author)} · ${when(s.createdAt)}</div></span><a class="btn sm" data-sheet="qsDay" data-v="${s.id}">날짜에 넣기</a><a class="btn sm gh" data-act="aQs" data-v="pool|${s.id}">목록에 넣기</a><a class="btn sm gh" data-act="aQs" data-v="no|${s.id}">고르지 않기</a></div>`).join('') || '<div class="xs">아직 제안이 없어요 · 회원은 오늘의 질문 화면에서 제안해요</div>'}</div>
    <div class="agrid"><div class="acard"><div class="ach"><b>앞으로 2주</b></div>${S.data.qs.days.map((d) => `<div class="rowv"><span class="num">${esc(d.day.slice(5).replace('-', '/'))}</span><span class="f1">${esc(d.text)} ${d.fixed ? PILL('예약', 'b') : ''}</span><a class="btn sm gh" data-sheet="question" data-v="${d.day}">바꾸기</a></div>`).join('')}</div>
    <div class="acol"><div class="acard"><div class="ach"><b>공지 ${(S.data.anotices || []).length} / 5</b></div><div class="xs">위 메뉴 '공지'와 첫 화면 맨 위 한 줄에 보여요 · 팝업을 켜면 들어온 사람에게 한 번 떠요 · 올리는 때 · 내리는 때는 한국 시각</div>${(S.data.anotices || []).map((n) => `<div class="rowv">${PILL(n.startsAt && n.startsAt > Date.now() ? '예약' : '보이는 중', n.startsAt && n.startsAt > Date.now() ? 'y' : 'g')}${n.popup ? PILL('팝업', 'b') : ''}${n.images?.length ? PILL(`사진 ${n.images.length}`, '') : ''}<span class="f1">${n.title ? `<b>${esc(n.title)}</b> · ` : ''}${esc(n.text)}<div class="xs">${n.startsAt ? `${esc(until(n.startsAt))}부터` : '걸 때부터'} · ${n.endsAt ? `${esc(until(n.endsAt))}까지` : '내릴 때까지'}</div></span><a class="btn sm gh" data-act="aNoticeDel" data-v="${n.id}">내리기</a></div>`).join('')}<input class="in mt8" data-bind="form.ntitle" value="${esc(S.form.ntitle || '')}" maxlength="30" placeholder="제목 · 비우면 '공지'" aria-label="공지 제목"><textarea class="in mt8" data-bind="form.notice" maxlength="120" rows="2" placeholder="한 줄 공지 · 예: 12월 10일 밤 10시부터 30분 동안 점검해요" aria-label="공지 내용">${esc(S.form.notice || '')}</textarea><div class="row mt8" style="gap:8px;flex-wrap:wrap"><label class="f1" style="min-width:150px"><span class="xs">올리는 때 · 비우면 바로</span><input class="in" type="datetime-local" data-bind="form.nfrom" value="${esc(S.form.nfrom || '')}"></label><label class="f1" style="min-width:150px"><span class="xs">내리는 때 · 비우면 계속</span><input class="in" type="datetime-local" data-bind="form.nuntil" value="${esc(S.form.nuntil || '')}"></label></div><textarea class="in mt8" data-bind="form.nbody" maxlength="2000" rows="5" placeholder="자세한 내용 · 안 써도 돼요 (공지 쪽과 팝업에서 보여요) · 마크다운을 쓸 수 있어요" aria-label="자세한 내용">${esc(S.form.nbody || '')}</textarea>${noticeTools()}<div class="rowv" style="border-top:0;padding-bottom:0"><span class="f1">팝업으로 띄우기<div class="xs">들어온 사람에게 한 번 떠요 · '오늘 하루 안 보기'를 고를 수 있어요</div></span>${SW(!!S.form.npop, 'pick', `form.npop|${S.form.npop ? '' : '1'}`)}</div><div class="row mt8"><button class="btn" data-act="aNotice"${(S.data.anotices || []).length >= 5 ? ' disabled' : ''}>공지 걸기</button></div></div>${seasonCard()}</div></div></div>` }) },
  'admin.meets': { title: '모임', layout: 'admin', nav: '모임', load: async () => { S.data.ameets = await api('/api/admin/meets'); loadSummary().catch(() => {}) }, view: () => {
    const ST = { wait: ['확인 기다림', 'y'], ok: ['열림', 'g'], no: ['열지 않음', ''], closed: ['닫음', ''] }
    const cols = '--cols:1fr 130px 60px 60px 210px'
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>모임</h2><p class="s mt4">잠긴 모임 · 미성년자 제한 모임은 운영진이 확인해야 열려요 · 운영진은 안전을 위해 잠긴 모임 안도 볼 수 있어요 · 대표가 30일 넘게 안 오면 부대표에게 넘길 수 있어요</p></div></div>
      <div class="tbl"><div class="tr th" style="${cols}"><span>모임</span><span>상태</span><span class="hm">사람</span><span class="hm">글</span><span></span></div>
      ${S.data.ameets.list.map((m) => `<div class="tr" style="${cols}"><span style="min-width:0"><a class="t ell" style="display:block" href="#/meet/${m.id}">${m.locked ? `${ic('lock')} ` : ''}${esc(m.name)}${m.adult ? ' · 19+' : ''}</a><span class="xs">${esc(m.intro || '소개 없음')} · 만든 사람 ${NAME(m.author)} · ${when(m.createdAt)}${m.reason ? ` · 이유: ${esc(m.reason)}` : ''}</span></span><span>${PILL(ST[m.status]?.[0] || m.status, ST[m.status]?.[1] || '')}${m.idle ? ` ${PILL('대표 30일 안 옴', 'y')}` : ''}</span><span class="hm">${m.members}</span><span class="hm">${m.posts}</span><span class="row" style="gap:4px;justify-content:flex-end;flex-wrap:wrap">${m.status === 'wait' ? `<a class="btn sm" data-act="aMeet" data-v="ok|${m.id}">열기</a><a class="btn sm gh" data-sheet="aMeetWhy" data-v="no|${m.id}">안 열기</a>` : m.status === 'ok' ? `${m.idle ? `<a class="btn sm gh" data-act="aMeet" data-v="handover|${m.id}">부대표에게 넘기기</a>` : ''}<a class="btn sm gh" data-sheet="aMeetWhy" data-v="close|${m.id}">닫기</a>` : ''}</span></div>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">아직 모임이 없어요</span></div>'}</div></div>` }
  } },
  'admin.orgs': { title: '소속', layout: 'admin', nav: '소속', load: async () => { S.data.orgs = await api('/api/admin/orgs') }, view: () => {
    const cols = '--cols:1fr 190px 60px 70px'
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>소속</h2><p class="s mt4">동아리 · 프로그램마다 초대 코드를 만들어 나눠 줘요 · 회원이 코드를 넣으면 이름표 옆에 소속이 작게 보여요 (본인이 숨길 수 있어요)</p></div></div>
      <div class="acard"><div class="row"><input class="in f1" data-bind="form.oname" value="${esc(S.form.oname || '')}" maxlength="24" placeholder="소속 이름 (예: 3기 코딩 동아리)" aria-label="소속 이름" data-enter="aOrgNew"><button class="btn" data-act="aOrgNew">초대 코드 만들기</button></div></div>
      <div class="tbl mt12"><div class="tr th" style="${cols}"><span>소속</span><span>초대 코드</span><span class="hm">사람</span><span>쓰기</span></div>
      ${S.data.orgs.list.map((o) => `<div class="tr" style="${cols}"><span><b class="t">${esc(o.name)}</b><div class="xs">${when(o.createdAt)}에 만듦</div></span><span class="row" style="gap:8px"><b class="code2">${esc(o.code)}</b><a class="xs lnk" data-act="copyCode" data-v="${esc(o.code)}">복사</a></span><span class="hm">${o.members}</span><span>${SW(o.active, 'aOrgToggle', `${o.id}|${o.active ? 0 : 1}`)}</span></div>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">아직 소속이 없어요</span></div>'}</div>
      <div class="note bl mt12">끄면 그 소속은 이름표 옆에서 사라지고 새로 붙일 수 없어요 · 코드가 퍼졌으면 끄고 새로 만들어요</div></div>` }
  } },
  'admin.media': { title: '새 사진', layout: 'admin', nav: '새 사진', load: async () => { S.data.amedia = await api('/api/admin/media') }, view: () => ({ html: `<div class="apad">
    <div class="ahead"><div><h2>새 사진</h2><p class="s mt4">글에 붙은 사진을 새로 올라온 순서로 봐요 · 사진이 있는 글은 신고 하나로도 먼저 숨겨져요</p></div></div>
    <div class="agal">${S.data.amedia.list.map((m) => `<div class="agi">${m.locked ? `<div class="agl">${ic('lock')}<span>원본 잠금</span></div>` : `<a href="/media/${m.id}.jpg" target="_blank" rel="noopener" aria-label="크게 보기"><img src="/media/${m.id}.jpg" alt="" loading="lazy"></a>`}<div class="xs ell">${NAME(m.author)} · ${when(m.createdAt)}</div><div class="row" style="gap:4px"><a class="btn sm gh" href="#/admin/target/post/${m.postId}">글 보기</a>${m.locked ? '' : `<a class="btn sm dk" data-sheet="mediaLock" data-v="${m.id}">불법 촬영물</a>`}</div></div>`).join('') || '<div class="xs">아직 올라온 사진이 없어요 · 사진 올리기는 시스템에서 운영 책임자가 켜요</div>'}</div>
    <div class="note pk mt12">몰래 찍은 사진 · 성적인 사진으로 보이면 '불법 촬영물'을 눌러요. 원본을 잠가 누구도 볼 수 없게 하고 글을 숨겨요 · 피해가 의심되면 112 에 신고해요</div></div>` }) },
  'admin.audit': { title: '기록', layout: 'admin', nav: '기록', load: async () => { S.data.audit = await api('/api/admin/audit') }, view: () => ({ html: `<div class="apad">
    <div class="ahead"><div><h2>운영 기록</h2><p class="s mt4">운영진이 한 일은 모두 남고 운영진끼리 서로 볼 수 있어요 · 1년 뒤 저절로 지워져요</p></div></div>
    <div class="tbl"><div class="tr th" style="--cols:100px 150px 1fr"><span>언제</span><span>누가</span><span>무엇을</span></div>${S.data.audit.list.map((x) => `<div class="tr" style="--cols:100px 150px 1fr"><span class="xs">${when(x.createdAt)}</span><span class="ell">${esc(x.by)}</span><span>${esc(ACTION[x.action] || x.action)} <span class="xs">${auditWhat(x.target, x.reason)}</span></span></div>`).join('') || '<div class="tr" style="--cols:1fr"><span class="xs">기록이 없어요</span></div>'}</div></div>` }) },
  'admin.words': { title: '낱말 규칙', layout: 'admin', nav: '낱말 규칙', load: async () => {
    S.data.words = await api('/api/admin/groom')
    S.form.woff = S.data.words.rules.filter((r) => !r.on).map((r) => r.id)
    S.form.wextra = S.data.words.extra.slice()
    S.data.wtest = undefined
  }, view: () => {
    const W = S.data.words
    const off = S.form.woff || []
    const extra = S.form.wextra || []
    const ed = W.canEdit
    const t = S.data.wtest
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>낱말 규칙</h2><p class="s mt4">따로 만나자 · 사진 보내 같은 말(그루밍 신호)이 보이면 올리기 전에 한 번 묻고, 그래도 올리면 운영진에게 알려요</p></div>${ed ? '<button class="btn" data-act="wSave">저장</button>' : ''}</div>
      ${ed ? '' : '<div class="note mb8">운영 책임자 · 청소년 보호 담당만 바꿔요 · 운영진은 보고 시험해 볼 수 있어요</div>'}
      <div class="agrid"><div class="acard"><div class="ach"><b>정해 둔 규칙</b><span class="xs">${W.rules.length - off.length} / ${W.rules.length} 켜짐</span></div>
        ${W.rules.map((r) => `<div class="rowv"><span class="f1">${esc(r.label)}<div class="xs">예: "${esc(r.example)}"</div></span>${ed ? SW(!off.includes(r.id), 'wRule', r.id) : `<span class="xs">${off.includes(r.id) ? '꺼짐' : '켜짐'}</span>`}</div>`).join('')}</div>
      <div class="acard"><div class="ach"><b>더한 낱말</b><span class="xs">${extra.length} / 50 · 띄어쓰기가 달라도 걸려요</span></div>
        <div class="wchips">${extra.map((w, i) => `<span class="wchip">${esc(w)}${ed ? `<a data-act="wDel" data-v="${i}" aria-label="${esc(w)} 빼기">${ic('x')}</a>` : ''}</span>`).join('') || '<span class="xs">아직 더한 낱말이 없어요</span>'}</div>
        ${ed ? `<div class="row mt12" style="gap:8px"><input class="in f1" data-bind="form.wnew" data-enter="wAdd" maxlength="20" placeholder="예: 번호 줘 (2~20자)" value="${esc(S.form.wnew || '')}" aria-label="더할 낱말"><button class="btn sm" data-act="wAdd">더하기</button></div>` : ''}
        <div class="lbl2">시험해 보기</div><div class="row" style="gap:8px"><input class="in f1" data-bind="form.wtest" data-enter="wTest" maxlength="200" placeholder="문장을 넣으면 어느 규칙에 걸리는지 보여 줘요" value="${esc(S.form.wtest || '')}" aria-label="시험할 문장"><button class="btn sm gh" data-act="wTest">시험</button></div>
        ${t !== undefined ? `<div class="note ${t ? 'pk' : 'gr'} mt8">${t ? `걸려요 · ${esc(t.label)} · "${esc(t.word)}"` : '걸리지 않아요'}</div>` : ''}
        <div class="xs mt8">저장한 규칙으로 시험해요</div></div></div>
      <div class="note bl mt12">규칙은 막는 게 아니라 한 번 되묻는 거예요 · 너무 자주 걸리는 규칙은 끄고, 자주 보이는 위험한 말은 더해 주세요 · 바꾼 것은 기록에 남아요</div></div>` }
  } },
  'admin.mfa': { title: '2단계 확인', layout: 'admin', nav: '', load: async () => { S.data.mfa = await api('/api/admin/2fa') }, view: () => {
    const m = S.data.mfa
    const nw = S.data.mfaNew
    const setup = !m.on
    const code = `<div class="lbl2">${setup ? '3. 앱에 보이는 6자리' : 'OTP 앱에 보이는 6자리'}</div><div class="row" style="gap:8px"><input class="in otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" data-bind="form.otp" data-enter="mfaVerify" value="${esc(S.form.otp || '')}" placeholder="000000" aria-label="6자리 숫자"><button class="btn" data-act="mfaVerify">확인</button></div>`
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>운영실 2단계 확인</h2><p class="s mt4">${setup ? '운영실을 처음 열 때 휴대폰 OTP 앱을 연결해요 · 그 뒤로는 6자리만 넣으면 돼요' : '맞게 넣으면 이 기기에서 12시간 동안 운영실이 열려요'}</p></div></div>
      <div class="acard mfa">${setup ? `<div class="lbl2" style="margin-top:0">1. 휴대폰에 OTP 앱을 깔아요</div><div class="xs">Google Authenticator · Microsoft Authenticator 같은 OTP 앱이면 돼요</div>
        <div class="lbl2">2. 앱에서 QR 코드를 찍어요 · 찍기 어려우면 열쇠를 직접 넣어요</div>${nw ? `<div class="mqr">${qrSvg(nw.uri, 'OTP 앱으로 찍는 QR 코드')}<div class="f1" style="min-width:0"><div class="xs">OTP 앱 → '+' → 'QR 코드 스캔'</div><div class="mkey"><code>${esc(nw.secret.match(/.{4}/g).join(' '))}</code><button class="btn sm gh" data-act="copyCode" data-v="${esc(nw.secret)}">${ic('copy')} 복사</button></div><div class="xs mt4">이 휴대폰으로 보고 있으면 <a class="lnk" href="${esc(nw.uri)}">OTP 앱으로 바로 열기</a></div><div class="xs mt4">QR 코드와 열쇠는 다른 사람에게 보여 주지 마세요</div></div></div>${code}` : `<div class="xs mt8">내 운영실이 맞는지 비밀번호를 한 번 더 넣어요</div><div class="row mt8" style="gap:8px"><input class="in" type="password" data-bind="form.mpw" data-enter="mfaSetup" autocomplete="current-password" placeholder="내 비밀번호" aria-label="내 비밀번호" style="max-width:240px"><button class="btn" data-act="mfaSetup">${ic('key-round')} 열쇠 만들기</button></div>`}` : code}
        <div class="note mt16">휴대폰을 잃었거나 바꿨으면 운영 책임자가 운영실 '시스템'에서 연결을 지워 줘요${S.me.role === 'owner' ? ' · 운영 책임자 본인은 서버의 .env 에 STAFF_2FA_RESET=아이디 를 넣고 한 번 다시 띄워요' : ''}</div></div></div>` }
  } },
  'admin.law': { title: '수사기관 요청', layout: 'admin', nav: '수사기관 요청', load: async () => { S.data.law = await api('/api/admin/law') }, view: () => {
    const L = S.data.law
    const f = S.form
    const ST = { wait: ['확인 기다림', 'y'], ok: ['확인됨 · 내보내기 전', 'b'], sent: ['내보냄', 'g'], no: ['거절', ''] }
    const kv = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`
    const row = (x) => `<div class="acard lw"><div class="row" style="gap:8px;flex-wrap:wrap">${PILL(ST[x.status][0], ST[x.status][1])}<b class="t">${esc(x.agency)}</b><span class="xs">${esc(x.kind)} · ${esc(x.docNo)} · 받은 날 ${esc(x.receivedOn)}</span></div>
      <div class="kvl mt8">${kv('요청한 내용', esc(x.scope))}${kv('대상', esc(x.target))}${x.note ? kv('메모', esc(x.note)) : ''}${kv('적은 사람', `${esc(x.by)} · ${when(x.createdAt)}`)}${x.approvedBy ? kv('확인한 사람', `${esc(x.approvedBy)} · ${when(x.approvedAt)}`) : ''}${x.closedBy ? kv(x.status === 'sent' ? '내보낸 것' : '거절한 이유', `${esc(x.result)} · ${esc(x.closedBy)} · ${when(x.closedAt)}`) : ''}</div>
      ${x.status === 'wait' ? `<div class="row mt12" style="gap:8px">${x.mine ? '<span class="xs f1">적은 사람이 아닌 운영진 한 사람이 확인해요</span>' : `<button class="btn sm" data-sheet="lawDo" data-v="${x.id}|ok">확인하기</button><span class="f1"></span>`}<button class="btn sm gh" data-sheet="lawDo" data-v="${x.id}|no">거절</button></div>` : x.status === 'ok' ? `<div class="row mt12" style="gap:8px"><button class="btn sm" data-sheet="lawDo" data-v="${x.id}|sent">내보낸 것 적기</button><span class="f1"></span><button class="btn sm gh" data-sheet="lawDo" data-v="${x.id}|no">거절</button></div>` : ''}</div>`
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>수사기관 요청</h2><p class="s mt4">공문 · 영장을 받으면 여기에 적어요 · 적은 사람이 아닌 운영진 한 사람이 확인해야 내보내요</p></div></div>
      <div class="note bl">영장 없이 전화나 공문으로만 온 요청은 원칙적으로 내보내지 않아요 · 내보낼 때는 요청서에 적힌 것만, 가장 적게 · 모든 단계가 기록에 남아요</div>
      <div class="agrid mt12"><div class="acard"><div class="ach"><b>받은 요청 적기</b></div>
        <div class="lbl2" style="margin-top:0">요청한 곳</div><input class="in" data-bind="form.lagency" value="${esc(f.lagency || '')}" maxlength="40" placeholder="예: ○○경찰서 · ○○공소청 · ○○지방법원">
        <div class="row mt8" style="gap:8px;align-items:flex-end"><div class="f1"><div class="lbl2" style="margin-top:0">문서 번호</div><input class="in" data-bind="form.ldoc" value="${esc(f.ldoc || '')}" maxlength="60" placeholder="예: 제2026-123호"></div><div class="f1"><div class="lbl2" style="margin-top:0">받은 날</div><input class="in" type="date" data-bind="form.lday" value="${esc(f.lday || today())}" aria-label="받은 날"></div></div>
        <div class="lbl2">종류</div><div class="chips wrap" style="margin:0">${L.kinds.map((k) => `<a class="chip${f.lkind === k ? ' on' : ''}" data-act="pick" data-v="form.lkind|${esc(k)}">${esc(k)}</a>`).join('')}</div>
        <div class="lbl2">요청한 내용</div><textarea class="in" rows="2" data-bind="form.lscope" maxlength="300" placeholder="예: 글 한 개의 쓴 시각 · IP">${esc(f.lscope || '')}</textarea>
        <div class="lbl2">대상</div><input class="in" data-bind="form.ltarget" value="${esc(f.ltarget || '')}" maxlength="100" placeholder="예: 글 #123 · 이름표 하나">
        <div class="lbl2">메모</div><input class="in" data-bind="form.lnote" value="${esc(f.lnote || '')}" maxlength="300" placeholder="적지 않아도 돼요 (예: 회신 기한)">
        <div class="row mt12"><button class="btn" data-act="lawAdd">적기</button></div></div>
      <div class="lws">${L.list.map(row).join('') || '<div class="acard"><div class="xs">아직 받은 요청이 없어요</div></div>'}</div></div></div>` }
  } },
  'admin.system': { title: '시스템', layout: 'admin', nav: '시스템', load: async () => { S.data.sys = await api('/api/admin/system') }, view: () => {
    const y = S.data.sys
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>시스템</h2><p class="s mt4">모여봄 ${esc(y.version)} · Node ${esc(y.node)} · ${until(y.upSince)}부터 켜져 있어요</p></div>${S.me.role === 'owner' ? '<button class="btn" data-act="aBackup">지금 백업</button>' : ''}</div>
      <div class="agrid"><div class="acard"><div class="ach"><b>점검</b><span class="xs">가입 ${y.signupOpen ? '열림' : '닫힘 (시험 운영 중)'}</span></div>${y.checks.map(([t, ok]) => `<div class="rowv"><span class="dot${ok ? ' ok' : ''}"></span><span class="f1">${esc(t)}</span><span class="xs">${ok ? '됨' : '안 됨'}</span></div>`).join('')}<div class="xs mt8">값은 서버의 .env 에서 바꿔요</div></div>
      <div class="acard"><div class="ach"><b>백업</b><span class="xs">DB ${mb(y.dbBytes)}</span></div>${y.backups.map((b) => `<div class="rowv bkr">${ic(b.locked ? 'lock' : 'lock-open')}<span class="f1 ell">${esc(b.name)}</span><span class="xs">${mb(b.bytes)}</span>${S.me.role === 'owner' ? `<a class="ibtn" href="/api/admin/backups/${encodeURIComponent(b.name)}" download aria-label="${esc(b.name)} 내려받기" title="내려받기">${ic('download')}</a>` : ''}</div>`).join('') || '<div class="xs">아직 없어요</div>'}<div class="xs mt8">하루에 한 번 저절로 떠 두고 ${S.config.backupDays || 14}개까지 남겨요 · ${y.backups.some((b) => b.locked) ? '잠가 둬요(.enc) · 풀 때는 scripts/restore.mjs' : '.env 에 BACKUP_KEY 나 IP_KEY 를 두면 잠가서 남겨요'} · 다른 장비에도 한 벌 (BACKUP_COPY_DIR)</div></div></div>
      ${y.tags ? `<div class="ttl2">이름표</div><div class="acard">${y.tags.map((g) => { const r = g.used / g.total; return `<div class="rowv"><span class="f1">${esc(g.kind)}<div class="xs">${g.used.toLocaleString()} / ${g.total.toLocaleString()} 썼어요${g.kind === '회사원' ? ' · 만 20세 이상만' : ''}</div></span>${PILL(`${Math.round(r * 100)}%`, r >= 0.9 ? 'r' : r >= 0.75 ? 'y' : 'g')}</div>` }).join('')}<div class="xs mt8">한 종류가 다 쓰이면 그 종류로는 가입할 수 없어요. 만 20세 미만은 동물 · 빵만 골라요 · 90% 를 넘으면 알림이 와요</div></div>` : ''}
      <div class="ttl2">켜고 끄기</div><div class="acard"><div class="rowv" style="border-top:0"><span class="f1">손님 글쓰기<div class="xs">가입하지 않고 '지나가던 ○○'로 글 · 댓글 쓰기 · 글 비밀번호로 고치고, 지우기는 요청으로</div></span>${SW(y.toggles.guestWrite, 'aToggle', `guest_write|${y.toggles.guestWrite ? 0 : 1}`)}</div><div class="rowv"><span class="f1">사진 올리기<div class="xs">회원만 · 글 하나에 4장 · 위치 같은 숨은 정보는 지우고 저장 · 운영 책임자만 켜고 꺼요</div></span>${S.me.role === 'owner' ? SW(y.toggles.uploads, 'aToggle', `uploads|${y.toggles.uploads ? 0 : 1}`) : `<span class="xs">${y.toggles.uploads ? '켜짐' : '꺼짐'}</span>`}</div><div class="rowv"><span class="f1">손님 첫 글 확인<div class="xs">켜면 손님 첫 글은 운영진이 신고 목록에서 '문제 없음'으로 닫아야 보여요 · 같은 곳에서 보여 준 손님 글이 있으면 그다음부터는 바로 보여요</div></span>${SW(y.toggles.guestReview, 'aToggle', `guest_review|${y.toggles.guestReview ? 0 : 1}`)}</div><div class="rowv"><span class="f1">유튜브 플리 (같이 공부하기 방)<div class="xs">운영진이 고른 공식 채널 라이브 · 회원이 직접 누를 때만 플레이어를 불러와요 · 그때 그 기기의 접속 정보가 YouTube(Google)로 가요 · 운영 책임자만 켜고 꺼요</div></span>${S.me.role === 'owner' ? SW(y.toggles.youtube, 'aToggle', `youtube|${y.toggles.youtube ? 0 : 1}`) : `<span class="xs">${y.toggles.youtube ? '켜짐' : '꺼짐'}</span>`}</div>${S.me.role === 'owner' && y.toggles.youtube ? `<div class="rowv" style="display:block"><b class="t">유튜브 플리 목록</b><div class="xs mt4">한 줄에 하나 · <b>주소 | 제목 | 채널</b> · 12개까지 · 비우고 저장하면 기본값 · 저작권자가 직접 올린 공식 채널 라이브만 넣어요 · 라이브 주소는 방송을 새로 열면 바뀌어요 ('재생할 수 없음'이 뜨면 채널의 라이브 탭에서 새 주소로)</div><textarea class="in mt8" rows="6" data-bind="form.ytl" spellcheck="false" autocapitalize="off" aria-label="유튜브 플리 목록">${esc(S.form.ytl ?? y.ytText ?? '')}</textarea><a class="btn sm mt8" data-act="ytListSave">${ic('save')} 저장</a></div>` : ''}</div>
      <div class="ttl2">이용약관 · 개인정보 처리방침</div><div class="acard"><div class="xs">운영하는 곳 홈페이지에 둔 문서 주소를 넣으면 사이트의 문서 링크가 그리로 바로 가요. 비워 두면 ${y.docs.envTerms || y.docs.envPrivacy ? '.env 의 TERMS_URL · PRIVACY_URL 을 쓰고, 그것도 없으면 ' : ''}사이트 안 예시본을 '예시본' 안내와 함께 보여 줘요.</div>${[['dterms', '이용약관', 'terms', 'envTerms'], ['dprivacy', '개인정보 처리방침', 'privacy', 'envPrivacy']].map(([f, t, k, e]) => `<div class="lbl2">${t} 주소</div><input class="in" type="url" inputmode="url" autocapitalize="off" spellcheck="false" maxlength="200" data-bind="form.${f}" value="${esc(S.form[f] ?? y.docs[k])}" placeholder="${esc(y.docs[e] || `https://example.kr/${k}`)}" aria-label="${t} 주소"${S.me.role === 'owner' ? '' : ' disabled'}><div class="xs mt4">지금: ${docOut(k) ? `<a class="lnk" href="${esc(docOut(k))}" target="_blank" rel="noopener">${esc(docOut(k))}</a>` : `<a class="lnk" href="#/${k}">사이트 안 예시본</a>`}</div>`).join('')}${S.me.role === 'owner' ? '<div class="row mt12"><button class="btn" data-act="aDocs">저장</button></div>' : '<div class="xs mt8">운영 책임자만 바꿔요</div>'}</div>
      <div class="ttl2">운영진</div><div class="tbl">${y.staff.map((s) => `<div class="tr" style="--cols:1fr 250px 110px;--colsm:1fr auto"><a class="row" href="#/admin/member/${s.id}">${AVU(s, 26)}<b class="t ell">${esc(s.name)}</b></a><span class="hm">${PILL(ROLE[s.role], 'b')}${s.guardian ? ` ${PILL('보호 담당', 'g')}` : ''} ${PILL(s.mfa ? 'OTP 연결' : 'OTP 아직', s.mfa ? 'g' : 'y')}</span><span>${S.me.role === 'owner' && s.mfa ? `<a class="btn sm gh" data-sheet="mfaReset" data-v="${s.id}">OTP 지우기</a>` : ''}</span></div>`).join('')}</div><div class="xs mt8">90일 동안 들어오지 않은 운영진은 저절로 회원으로 돌아가요 (운영 책임자 빼고) · 운영실은 기기마다 12시간에 한 번 OTP 6자리를 넣어요</div></div>` }
  } },
}
// 운영 기록의 대상 · 까닭 한 줄: 켜고 끄기 대상(영어 열쇠)은 우리말 이름으로, 빈 것은 빼고 ' · ' 로 이어요
const TOGGLE_KO = { uploads: '사진 올리기', guest_write: '손님 글쓰기', guest_review: '손님 첫 글 확인' }
const auditWhat = (...xs) => xs.map((x) => TOGGLE_KO[x] || x).filter(Boolean).map(esc).join(' · ')
const ACTION = { 'message-reply': '운영진에게만 답 보냄', groom: '낱말 규칙 바꿈', 'staff-note': '회원 메모 남김', 'staff-note-off': '회원 메모 지움', 'stats-csv': '운영 통계 CSV 내려받기', '2fa': 'OTP 앱 연결', '2fa-reset': 'OTP 연결 지우기', 'backup-get': '백업 내려받기', law: '수사기관 요청 적기', 'law-ok': '수사기관 요청 확인', 'law-sent': '수사기관 요청 내보냄', 'law-no': '수사기관 요청 거절', docs: '약관 · 처리방침 주소', season: '시즌 열기 · 고치기', 'season-off': '시즌 끝내기', 'appeal-ok': '다시 봐 달라는 요청 받아들임', 'appeal-no': '다시 봐 달라는 요청 그대로 둠', pin: '공지 고정', unpin: '공지 고정 풀기', 'name-request': '실명 보기 요청', 'name-approve': '실명 보기 확인', 'name-view': '실명 봄', 'edu-ok': '강의자 인정', 'edu-no': '강의자 신청 거절', 'edu-off': '강의자 인정 거둠', eduq: '강의 질문 받기', hide: '숨김', restore: '되돌림', dismiss: '문제 없음', 'flag-ok': '힘든 글 살펴봄', 'message-done': '운영진에게만 처리 끝', help: '1388 안내', warn: '경고', 'suspend-request': '쉬게 하기 요청', 'suspend-confirm': '쉬게 하기 확인', 'ban-request': '영구히 막기 요청', 'ban-confirm': '영구히 막기 확인', 'action-cancel': '요청 취소', lift: '막기 풀기', rename: '이름표 다시 뽑기', role: '권한 바꿈', 'ip-request': 'IP 보기 요청', 'ip-approve': 'IP 보기 확인', 'ip-view': 'IP 봄', question: '질문 예약', notice: '공지 걸기', 'notice-off': '공지 내리기', backup: '백업', 'meet-ok': '모임 열기', 'meet-no': '모임 안 열기', 'meet-close': '모임 닫기', 'meet-handover': '모임 대표 넘기기', 'org-new': '소속 만들기', 'org-on': '소속 켜기', 'org-off': '소속 끄기', 'qsuggest-day': '제안 질문 예약', 'qsuggest-pool': '제안 질문을 목록에', 'qsuggest-no': '제안 질문 고르지 않음', toggle: '켜고 끄기', ytlist: '유튜브 플리 바꿈', ipban: '손님 IP 막기', 'media-lock': '불법 촬영물 잠금' }
const TCOLOR = (t) => ({ '#공부': '#4F86F0', '#게임': '#E0A800', '#그림': '#9B7BEA', '#음악': '#E2487B', '#운동': '#3FAF6E', '#고민': '#F08A5D' })[t] || boardColor(t) || '#9A9CA6'
function pendingList(p) {
  return [
    ...p.actions.map((a) => `<div class="li" style="align-items:flex-start">${AVU(a.target, 30)}<div class="f1"><b class="t">${a.kind === 'ban' ? '영구히 막기' : `쉬게 하기 ${a.days}일`} · ${esc(a.target.name)}</b><div class="xs">이유: ${esc(a.reason)} · 요청 ${esc(a.by)} · ${when(a.createdAt)}</div></div>${a.mine ? `<a class="btn sm gh" data-act="aCancel" data-v="${a.id}">취소</a>` : `<a class="btn sm" data-act="aConfirm" data-v="${a.id}">확인</a>`}</div>`),
    ...p.ip.map((i) => `<div class="li" style="align-items:flex-start">${ic('fingerprint')}<div class="f1"><b class="t">${esc(i.label)}</b><div class="xs">이유: ${esc(i.reason)} · 요청 ${esc(i.by)} · ${when(i.createdAt)}</div>${S.form.ip?.[i.id] ? `<div class="t mt4"><b>${esc(S.form.ip[i.id])}</b> <span class="xs">30분 동안만</span></div>` : ''}</div>${i.mine ? (i.approved ? `<a class="btn sm" data-act="aIpView" data-v="${i.id}">보기</a>` : '<span class="xs">확인 기다림</span>') : `<a class="btn sm" data-act="aIpApprove" data-v="${i.id}">확인</a>`}</div>`),
  ].join('')
}
async function loadSummary() {
  const s = await api('/api/admin/summary')
  S.data.sum = s
  S.counts = { reports: s.kpi.reports || null, messages: s.messages.length || null, pending: s.pending.actions.filter((a) => !a.mine).length + s.pending.ip.filter((i) => !i.mine).length || null, edu: s.kpi.eduWait || null, appeals: s.kpi.appeals || null, meets: s.kpi.meetsWait || null, qs: s.kpi.qsuggest || null, law: s.kpi.law || null }
}
// 공부 상태를 새로 받으면 기준 시각도 같이 맞춰요 (안 맞추면 공부 중에 시계가 지금까지 한 만큼 앞으로 튀어요)
//   서버는 분까지만 주니, 공부 중이면 방금 보이던 초에 이어 붙여서 시계가 뒤로 튀지도 않게 해요
function setStudy(st) {
  const before = S.data.study?.active && st?.active ? todaySec() : null
  S.data.study = st
  S.data.studyAt = Date.now()
  if (before !== null) {
    const d = before - st.today.total * 60
    if (d > 0 && d < 90) S.data.studyAt -= d * 1000
  }
  return st
}
async function loadStudy() {
  setStudy(await api('/api/study'))
}
// 공부 신호: 1분마다 · 화면이 다시 보일 때. 10분 넘게 떠나 있었으면 서버가 기록을 닫으니 화면도 바로 맞춰요
async function studyPing() {
  if (!S.me || !S.data.study?.active) return
  const r = await POST('/api/study/ping').catch(() => null)
  if (!r || r.active !== false) return
  const was = S.data.study.active
  await loadStudy().catch(() => {})
  S.focusAt = 0
  if (S.sheet === 'still') S.sheet = null
  if (S.sheet) return toast('화면을 10분 넘게 떠나 있어서 타이머를 멈췄어요 · 떠난 뒤 10분까지만 셌어요')
  S.resume = { subject: was.subject, room: was.room }
  S.sheet = 'resume'
  render()
}
// 같이 공부하기 방에서 공부하는 동안은 화면이 저절로 꺼지지 않게 해요 (되는 브라우저만 · 방을 나가거나 그만하면 풀어요)
let wake = null
let waking = false
async function keepAwake() {
  const want = S.route.name === 'room' && !!S.data.study?.active && !document.hidden
  if (want && !wake && !waking && navigator.wakeLock) {
    waking = true
    wake = await navigator.wakeLock.request('screen').catch(() => null)
    waking = false
    if (wake) wake.addEventListener('release', () => { wake = null })
  } else if (!want && wake) {
    wake.release().catch(() => {})
    wake = null
  }
}
const todaySec = () => {
  const st = S.data.study
  if (!st) return 0
  return st.today.total * 60 + (st.active ? (Date.now() - S.data.studyAt) / 1000 : 0)
}
// 과목 범례: 많이 한 과목 셋만 보이고 나머지는 '+N과목' (누르면 모두 · 다시 누르면 접기)
const lgView = (subj, none, extra = '') => {
  const top = [...subj].sort((a, b) => b[1] - a[1])
  const shown = S.lgAll ? top : top.slice(0, 3)
  const more = top.length - shown.length
  return `<div class="lg">${shown.map(([s, m]) => `<span style="--c:${SUBJ[s] || SUBJ.기타}">${esc(s)} ${hm(m)}</span>`).join('') || `<span style="--c:#3A3943">${none}</span>`}${more ? `<a class="lgmore" data-act="lgMore" aria-expanded="false">+${more}과목</a>` : top.length > 3 ? '<a class="lgmore" data-act="lgMore" aria-expanded="true">접기</a>' : ''}${extra}</div>`
}
const pomo = () => {
  const a = S.data.study?.active
  if (!a) return { text: '25:00', pct: 0, label: '집중 · 25분씩' }
  const el = Math.max(0, Date.now() - (S.focusAt || a.startedAt))
  const pos = el % 1_500_000
  const left = Math.ceil((1_500_000 - pos) / 1000)
  return { text: `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`, pct: Math.round((pos / 1_500_000) * 100), label: `집중 ${Math.floor(el / 1_500_000) + 1}회차 · 25분씩` }
}
// ── 공부방 채팅: 켠 사람끼리만 (화면은 3초마다 새 채팅을 물어요) ──
async function chatLoad() {
  const r = await api(`/api/study/room/${encodeURIComponent(S.data.room.room.id)}/chat`)
  S.data.chat = r.list
  S.chatAfter = r.list.length ? r.list.at(-1).id : 0
}
const chatLine = (c) => `<div class="chatl${c.mine ? ' me' : ''}" data-cid="${c.id}">${AVU(c.author, 24)}<div class="f1"><div class="row"><b>${NAME(c.author)}</b><span class="xs">${when(c.createdAt)}</span><a class="sp cmenu" data-sheet="chatMenu" data-v="${c.id}" aria-label="채팅 메뉴">${ic('ellipsis')}</a></div><div class="ctx">${c.gone ? '<span class="xs">지운 채팅이에요</span>' : c.hidden ? `<span class="xs">숨겨진 채팅이에요 · 나에게만 보여요</span><br>${esc(c.body)}` : esc(c.body)}</div></div></div>`
async function chatPoll() {
  if (S.route.name !== 'room' || !S.data.room?.chatOn) return
  const room = S.data.room.room.id
  const r = await api(`/api/study/room/${encodeURIComponent(room)}/chat?${new URLSearchParams({ after: S.chatAfter || 0 })}`).catch(() => null)
  if (!r || !r.list.length || S.route.name !== 'room' || S.data.room?.room.id !== room) return
  S.data.chat = [...(S.data.chat || []), ...r.list].slice(-120)
  S.chatAfter = r.list.at(-1).id
  // 채팅 탭을 보고 있지 않을 때 남이 쓴 채팅이 오면 탭에 점만 찍어요 (화면은 다시 그리지 않아요)
  if (S.roomTab !== 'chat' && !S.chatNew && r.list.some((c) => !c.mine)) {
    S.chatNew = true
    document.querySelector('.rtabs [data-v="chat"]')?.classList.add('new')
  }
  const box = document.querySelector('[data-chat]')
  if (!box) return
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 48
  box.querySelector('.chatempty')?.remove()
  box.insertAdjacentHTML('beforeend', r.list.map(chatLine).join(''))
  icons()
  tabbable() // 새로 온 줄의 '채팅 메뉴'도 Tab 으로 닿게
  if (atBottom || r.list.some((c) => c.mine)) box.scrollTop = box.scrollHeight
}
// 같은 방 사람 다시 받기 (채팅 칸에 쓰는 중이면 화면은 다시 그리지 않아요)
// 새 응원: 처음 들어올 때 받은 것은 조용히 · 그 뒤에 온 것만 알려요
function cheerCheck(r) {
  const top = r?.cheers?.[0]
  if (!top || top.id <= (S.cheerSeen || 0)) return
  S.cheerSeen = top.id
  toast(`${josa(top.from, '이', '가')} '${top.kind}' 응원을 보냈어요`)
}
// 방 사람: 60자리씩 (from) · 과목 하나나 채팅 켠 사람만 (f) · 이름표 찾기 (q)
const ROOM_PAGE = 60
const roomUrl = (id) => {
  const qs = String(new URLSearchParams(Object.entries({ from: S.roomFrom || '', f: S.roomF || '', q: (S.form.rq || '').trim() }).filter(([, v]) => v)))
  return `/api/study/room/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`
}
const typingRoom = () => ['form.chat', 'form.rq'].includes(document.activeElement?.dataset?.bind) // 채팅 · 찾기 칸에 쓰는 중이면 저절로 다시 그리지 않아요
const refreshRoom = () => S.route.name === 'room' && api(roomUrl(S.route.args[0])).then((r) => {
  S.data.room = r
  cheerCheck(r)
  if (!typingRoom() && !S.sheet) render()
}).catch(() => {})
// 거르기 · 쪽 · 찾기를 바꾸면 방 사람만 다시 받아요 (찾는 칸에 쓰는 중이면 초점 · 커서 그대로 · 늦게 온 옛 답은 버려요)
let roomSeq = 0
let roomFindT = 0
async function roomFind(keep = document.activeElement?.dataset?.bind === 'form.rq') {
  if (S.route.name !== 'room') return
  const seq = ++roomSeq
  const r = await api(roomUrl(S.route.args[0]))
  if (seq !== roomSeq || S.route.name !== 'room') return
  S.data.room = r
  if (keep && document.activeElement?.dataset?.bind === 'form.rq') return paintRes() // 치는 중: 칸은 두고 사람만
  render()
  const inp = keep && document.querySelector('[data-bind="form.rq"]')
  if (inp) {
    inp.focus()
    inp.setSelectionRange(inp.value.length, inp.value.length)
  }
}
const chatBox = (r, n) => (r.noChat ? `<div class="chatoff"><div class="f1"><b class="t">채팅은 세 사람부터 열려요</b><div class="xs">비공개 방은 ${r.chatMin || 3}명 이상이 함께 공부할 때 채팅이 열려요 · 지금 ${r.count ?? (r.people || []).length}명 · 둘이서만 하는 채팅은 1:1 쪽지와 같아서예요</div></div>${ic('lock')}</div>` : !r.chatOn
  ? `<div class="chatoff"><div class="f1"><b class="t">공부방 채팅</b><div class="xs">꺼져 있어요 · 켜면 이 방에서 채팅을 켠 사람끼리만 이야기해요${n ? ` · 지금 켠 사람 ${n}명` : ''}</div></div>${SW(false, 'chatToggle', '1')}</div>`
  : `<div class="chatbox"><div class="row"><b class="t">공부방 채팅</b><span class="xs">켠 사람 ${n}명 · 1:1 은 없어요</span><span class="sp"></span>${SW(true, 'chatToggle', '0')}</div><div class="chatlist" data-chat>${(S.data.chat || []).map(chatLine).join('') || '<div class="xs chatempty">아직 조용해요 · 짧게 인사해 볼까요?</div>'}</div>${S.me.status === 'suspended' ? '<div class="xs">쉬는 동안은 채팅을 보낼 수 없어요</div>' : `<div class="row chatin"><input class="in f1" data-bind="form.chat" value="${esc(S.form.chat || '')}" maxlength="200" placeholder="채팅 보내기" aria-label="채팅" data-enter="chatSend" autocomplete="off"><button class="btn sm" data-act="chatSend">보내기</button></div>`}<div class="xs chatnote">채팅을 켠 사람에게만 보이고 7일 뒤 지워져요 · 연락처 · 단톡방 링크 · 만나자는 말은 안 돼요 · 이상하면 ··· 을 눌러 신고해요</div></div>`)

// ── 아래에서 올라오는 판 ──
const reasonRadios = () => S.config.reasons.map((r) => `<a class="rad${S.form.reason === r ? ' on' : ''}" data-act="pick" data-v="form.reason|${esc(r)}"><span class="t">${esc(r)}</span><span class="o"></span></a>`).join('')
const SHEETS = {
  drafts: () => `<b class="h2">초안함</b><div class="xs mt4">쓰다 만 새 글이 이 기기에만 7일 동안 남아요 · 10개까지</div>${drafts().map((x) => `<div class="li"><a class="f1 t" data-act="draftOpen" data-v="${esc(x.did)}" style="min-width:0"><b class="ell" style="display:block">${esc(x.title || '제목 없음')}</b><span class="xs ell" style="display:block">${esc(x.topic)} · ${when(x.at)}${x.body ? ` · ${esc(plain(x.body).slice(0, 40))}` : ''}</span></a><a class="btn sm gh" data-act="draftDel" data-v="${esc(x.did)}">지우기</a></div>`).join('') || '<div class="xs mt12">초안함이 비어 있어요</div>'}<a class="btn wide gh mt12" data-act="draftNew">${ic('plus')} 새 글로 쓰기</a>`,
  keys: () => `<b class="h2">단축키</b><div class="kbd2">${[['/', '찾기'], ['j · k', '목록에서 다음 · 앞'], ['Enter', '고른 글 열기'], ['← →', '강의 장 넘기기 · 한 장씩 보기'], ['Esc', '판 닫기 · 집중 모드 · 크게 보기 나가기'], ['n', '새 글 쓰기'], ['Ctrl · ⌘ + Enter', '쓰던 글 · 댓글 올리기'], ['?', '이 안내']].map(([k, t]) => `<div><kbd>${k}</kbd><span>${t}</span></div>`).join('')}</div><div class="xs mt12">글 쓰는 칸에 있을 때는 단축키가 꺼져요</div>`,
  amenu: () => `<b class="h2">운영실 메뉴</b>${ANAV().map(([g, items]) => `<div class="lbl2">${g}</div><div class="amg">${items.map(([n, i, to, c]) => `<a class="amb" href="${to}">${ic(i)}<span class="f1">${n}</span>${c ? `<b class="cnt">${c}</b>` : ''}</a>`).join('')}</div>`).join('')}<a class="btn wide gh mt16" href="#/feed">${ic('arrow-left')} 사이트로 돌아가기</a>`,
  cheer: () => {
    const p = S.data.room?.people.find((x) => String(x.id) === String(S.arg))
    return `<b class="h2">응원 보내기</b>${p ? `<div class="row mt12 chwho">${AVU(p, 40)}<div class="f1" style="min-width:0"><b class="ell" style="display:block">${NAME(p)}</b><span class="xs">${esc(p.subject || '')} · 오늘 ${hm(p.today)}${p.seat ? ` · ${String(p.seat).padStart(3, '0')}번 자리` : ''}</span></div></div>` : ''}<div class="xs mt8">정해진 말 하나를 보내요 · 같은 사람에게는 10분에 한 번 · 하루가 지나면 지워져요</div><div class="cheers">${(S.data.room?.cheerKinds || []).map((k) => `<a class="btn gh" data-act="cheerSend" data-v="${esc(k)}">${ic('hand-heart')} ${esc(k)}</a>`).join('')}</div>`
  },
  meetEvent: () => `<b class="h2">모임 일정 올리기</b><div class="xs mt4">모임 사람 모두에게 알림이 가요 · 다가오는 일정은 20개까지</div><div class="lbl2">무엇을 해요?</div><input class="in" data-bind="form.etitle" value="${esc(S.form.etitle || '')}" maxlength="30" placeholder="예: 기말 범위 같이 정리"><div class="row" style="gap:8px"><div class="f1"><div class="lbl2">날짜</div><input class="in" type="date" data-bind="form.eday" value="${esc(S.form.eday || '')}" min="${today()}" aria-label="날짜"></div><div class="f1"><div class="lbl2">시각 <span class="xs">비워도 돼요</span></div><input class="in" type="time" data-bind="form.etime" value="${esc(S.form.etime || '')}" aria-label="시각"></div></div><button class="btn wide mt16" data-act="meetEvAdd">올리기</button>`,
  reflHelp: () => `<b class="h2">많이 힘들었구나</b><div class="s mt8">혼자 견디지 않아도 돼요. 1388 청소년 상담(전화 · 문자 · 카톡, 24시간) · 109 자살 예방 상담(24시간)에서 바로 이야기를 들어 줘요. 한 줄은 나만 보고, 운영진에게는 가지 않았어요.</div><a class="btn wide mt16" href="#/youth/help">${ic('heart-handshake')} 도움받을 곳 보기</a><button class="btn wide gh mt8" data-act="close">괜찮아요</button>`,
  join: () => `<div class="c"><span class="appic" style="margin:0 auto"><i></i></span><b class="h2 mt12" style="display:block">가입하고 함께해요</b><div class="s mt4">가입하면 공감 스티커 · 댓글 · 글쓰기 · 오늘의 질문 답 · 공부 타이머 · 강의 질문을 쓸 수 있어요</div></div>
    <div class="ist mt8"><b class="n">1</b><span class="f1">실명 · 아이디 · 비밀번호 · 태어난 해와 달을 받아요 · 이메일 · 전화번호는 안 받아요</span></div><div class="ist"><b class="n">2</b><span class="f1">동물 이름표를 뽑아요 · 다른 사람에게는 이름표만 보여요</span></div><div class="ist"><b class="n">3</b><span class="f1">복구 코드를 저장하면 끝</span></div><div class="xs mt8">만 14세 이상만 가입할 수 있어요 · 읽기와 에듀 강의는 누구나 해요</div>
    ${S.config.signupOpen ? '<a class="btn wide mt16" href="#/signup">가입하기</a>' : '<div class="note mt12">지금은 시험 운영 중이라 가입이 닫혀 있어요</div>'}<a class="btn wide gh mt8" href="#/login">이미 이름표가 있어요 · 로그인</a>${S.config.guestWrite ? '<a class="lnk xs mt12" style="display:block;text-align:center" href="#/write">가입 없이 손님으로 글쓰기</a>' : ''}`,
  privacy: () => `<b class="h2">개인정보 안내</b><div class="xs mt4">가입할 때 동의를 받는 내용이에요 · 자세한 건 개인정보 처리방침에 있어요</div>${[['모으는 것', '실명 · 아이디 · 비밀번호(되돌릴 수 없게 바꿔 저장) · 태어난 해와 달'], ['쓰는 곳', '로그인 · 만 14세 확인 · 이름표 고르기 · 큰 문제가 생겼을 때 누구인지 확인 (실명은 운영진 두 사람이 확인해야 30분 열리고, 본 기록이 남아요)'], ['지우는 때', `떠나면 바로 · 백업에는 최대 ${S.config.backupDays || 14}일 남았다가 저절로`], ['동의하지 않으면', '가입할 수 없어요 · 에듀 강의는 가입 없이 읽을 수 있어요']].map(([k, v]) => `<div class="gbox mt8"><div class="xs">${k}</div><div class="t mt4">${v}</div></div>`).join('')}<div class="xs mt8">이메일 · 전화번호는 받지 않아요 · 실명은 다른 회원에게 보이지 않아요</div><div class="xs mt8">${docA('privacy', '개인정보 처리방침 전문', 'lnk pv')} · ${docA('terms', '이용약관', 'lnk')}</div><button class="btn wide mt16" data-act="close">알겠어요</button>`,
  rules: () => `<b class="h2">1분 이용 규칙</b><div class="rcards2 mt12">${RC.map(rcard).join('')}</div><button class="btn wide mt16" data-act="close">다 읽었어요</button>`,
  postMenu: () => {
    const p = S.data.post.post
    const mt = S.data.post.meet
    const boss = mt && ['leader', 'sub'].includes(mt.role)
    const g = p.guest ? `<a class="li" data-act="gEditPost">${ic('key-round')}<span class="f1 t">글 비밀번호로 고치기<div class="xs">손님 글 · 쓸 때 정한 비밀번호</div></span></a><a class="li" data-act="gDelOpen" data-v="post|${p.id}">${ic('trash-2')}<span class="f1 t">지워 달라고 요청하기<div class="xs">글 비밀번호가 맞으면 운영진이 하루 안에 지워요</div></span></a>` : ''
    return `<b class="h2">이 글</b>${g}${p.mine ? `<a class="li" data-act="editPost">${ic('pencil')}<span class="f1 t">고치기</span></a><a class="li" data-act="delPost" data-v="${p.id}" style="color:#C2306A">${ic('trash-2')}<span class="f1 t">지우기</span></a>` : `<a class="li" data-act="openReport" data-v="post|${p.id}">${ic('siren')}<span class="f1 t">신고하기</span></a>${p.author.id ? `<a class="li" data-act="block" data-v="${p.author.id}">${ic('ban')}<span class="f1 t">이 사람 글 · 댓글 안 보기 (차단)</span></a>` : ''}`}${boss && !p.mine && !p.hidden ? `<a class="li" data-sheet="meetHide" data-v="${p.id}">${ic('eye-off')}<span class="f1 t">모임에서 숨기기<div class="xs">쓴 사람에게 이유를 알려요 · 운영진에게 넘길 수도 있어요</div></span></a>` : ''}${mt?.role === 'leader' && !p.hidden ? `<a class="li" data-act="meetNotice" data-v="${mt.id}|${p.id}">${ic('pin')}<span class="f1 t">모임 공지로 걸기<div class="xs">모임 맨 위에 하나만 보여요</div></span></a>` : ''}${isStaff() && !p.hidden && !mt ? `<a class="li" data-act="pin" data-v="${p.id}|${p.pinned ? 0 : 1}">${ic('pin')}<span class="f1 t">${p.pinned ? '공지 고정 풀기' : '공지로 고정'}<div class="xs">운영진만 · 첫 화면 맨 위에 3개까지</div></span></a>` : ''}<a class="btn wide gh mt12" data-act="close">닫기</a>`
  },
  cmMenu: () => {
    const c = S.data.post.comments.find((x) => String(x.id) === String(S.arg))
    if (!c || c.gone) return ''
    const g = c.guest ? `<a class="li" data-act="gCmOpen" data-v="${c.id}">${ic('key-round')}<span class="f1 t">글 비밀번호로 고치기</span></a><a class="li" data-act="gDelOpen" data-v="comment|${c.id}">${ic('trash-2')}<span class="f1 t">지워 달라고 요청하기</span></a>` : ''
    return `<b class="h2">이 댓글</b>${g}${c.mine ? `<a class="li" data-act="cmEditOpen" data-v="${c.id}">${ic('pencil')}<span class="f1 t">고치기</span></a><a class="li" data-act="delComment" data-v="${c.id}" style="color:#C2306A">${ic('trash-2')}<span class="f1 t">지우기</span></a>` : `<a class="li" data-act="replyTo" data-v="${c.id}">${ic('corner-down-right')}<span class="f1 t">답글 달기</span></a><a class="li" data-act="openReport" data-v="comment|${c.id}">${ic('siren')}<span class="f1 t">신고하기</span></a>${c.author.id ? `<a class="li" data-act="block" data-v="${c.author.id}">${ic('ban')}<span class="f1 t">이 사람 안 보기 (차단)</span></a>` : ''}`}<a class="btn wide gh mt12" data-act="close">닫기</a>`
  },
  cmEdit: () => `<b class="h2">댓글 고치기</b><div class="xs mt4">고치면 댓글에 '고침'이 붙어요</div><textarea class="in mt12" rows="4" data-bind="form.cme" maxlength="500">${esc(S.form.cme || '')}</textarea><button class="btn wide mt16" data-act="cmEditDo">고치기</button>`,
  appeal: () => `<b class="h2">다시 봐 달라고 요청하기</b><div class="s mt4">${String(S.arg).startsWith('account') ? '받은 경고나 쉬게 하기가 억울하면' : '숨겨진 글이 이용 규칙에 어긋나지 않는다고 생각하면'} 이유를 적어 주세요. 운영진이 다시 살펴보고 알림으로 알려 줘요</div><textarea class="in mt12" rows="4" data-bind="form.appeal" maxlength="500" placeholder="왜 다시 봐야 하는지 써 주세요 (5자 이상)">${esc(S.form.appeal || '')}</textarea><button class="btn wide mt16" data-act="appealDo">요청 보내기</button>`,
  appealNo: () => `<b class="h2">그대로 두기</b><div class="xs mt4">요청한 사람에게 이유를 알려요</div><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="100" placeholder="예: 반 이름이 보여서 숨긴 그대로 둬요"><button class="btn wide mt16" data-act="aAppealNo">그대로 두기</button>`,
  ansMenu: () => `<b class="h2">이 답</b><a class="li" data-act="openReport" data-v="answer|${esc(S.arg)}">${ic('siren')}<span class="f1 t">신고하기</span></a><a class="btn wide gh mt12" data-act="close">닫기</a>`,
  report: () => `<b class="h2">무엇이 문제인가요?</b><div class="xs mt4">누가 신고했는지는 쓴 사람에게 알리지 않아요</div>${reasonRadios()}
    <label class="chk"><input type="checkbox" data-bind="form.block" ${S.form.block ? 'checked' : ''}><span>이 사람 글 · 댓글 안 보기 (차단)</span></label>
    ${S.form.reason === S.config.reasons[0] ? '<div class="note pk mt8">지금 위험해 보이면 112 · 119 에 바로 알려 주세요. 운영진과 담당 어른에게도 바로 알림이 가요</div>' : ''}
    <button class="btn wide mt12" data-act="report">신고 보내기</button>`,
  groom: () => {
    const send = S.form.gverb === '보내기'
    return `<b class="h2">${send ? '보내기' : '올리기'} 전에 한 번 더</b><div class="s mt4">${S.form.gword ? `<b>"${esc(S.form.gword)}"</b> 같은 말이 보여요. ` : ''}처음 만난 사람에게 나이 · 사는 곳 · 학교를 묻거나, 사진을 달라고 하거나, 따로 만나자 · 다른 앱으로 옮기자는 말은 위험한 일로 이어질 수 있어요.</div><div class="note bl mt12">그래도 ${send ? '보내면' : '올리면'} 그대로 올라가고, 운영진이 한 번 살펴봐요 · 이런 말을 들었다면 ··· 에서 신고해 주세요</div><button class="btn wide mt16" data-act="close">고쳐 쓸게요</button><button class="btn wide gh mt8" data-act="groomGo">그래도 ${send ? '보내기' : '올리기'}</button>`
  },
  welcome: () => {
    const W3 = [
      ['badge-check', '#4F86F0', '이름표로 이야기해요', '실명은 잠가 두고, 다른 사람에게는 이름표만 보여요. 연락처 · 학교와 반 · 단톡방 링크는 올리기 전에 막아요.'],
      ['timer', '#2F9A5E', '오늘의 질문 · 공부방', '하루에 한 줄 답하고, 공부 타이머를 켜 두고 같이 공부해요. 공부 기록은 나만 봐요.'],
      ['siren', '#C2306A', '불편하면 바로 신고 · 차단', '신고는 누가 했는지 숨겨지고, 차단은 상대가 몰라요. 힘들 땐 1388 · 109 (24시간).'],
    ]
    const w = S.wi || 0
    const [i, c, t, s] = W3[w]
    return `<div class="wel"><span class="wico" style="--c:${c}">${ic(i)}</span><span class="xs">${w + 1} / 3</span><b class="h2 mt8">${t}</b><p class="s mt8">${s}</p><div class="wdots" aria-hidden="true">${W3.map((_, k) => `<i class="${k === w ? 'on' : ''}"></i>`).join('')}</div><button class="btn wide mt16" data-act="welNext">${w < 2 ? '다음' : '시작하기'}</button>${w < 2 ? '<button class="btn wide gh mt8" data-act="close">건너뛰기</button>' : ''}</div>`
  },
  lightbox: () => {
    const imgs = S.data.post?.post?.images || []
    const i = Math.min(S.lb || 0, Math.max(0, imgs.length - 1))
    if (!imgs.length) return ''
    const alt = S.data.post?.imageAlts?.[i] || ''
    return `<div class="lbx" data-lb><img src="/media/${imgs[i]}.jpg" alt="${esc(alt || `글에 붙은 사진 ${i + 1} / ${imgs.length}`)}">${alt ? `<p class="lbc">${esc(alt)}</p>` : ''}${imgs.length > 1 ? `<button class="lbn p" data-act="lbGo" data-v="-1" aria-label="앞 사진">${ic('chevron-left')}</button><button class="lbn n" data-act="lbGo" data-v="1" aria-label="다음 사진">${ic('chevron-right')}</button>` : ''}<div class="lbf"><span class="tn">${i + 1} / ${imgs.length}</span><a href="/media/${imgs[i]}.jpg" target="_blank" rel="noopener">원본 열기</a><button data-act="close">${ic('x')} 닫기</button></div></div>`
  },
  mfaReset: () => `<b class="h2">OTP 연결 지우기</b><div class="s mt4">휴대폰을 잃었거나 바꿨을 때 지워요. 지우면 그 운영진은 다음에 운영실에 들어갈 때 OTP 앱을 다시 연결해요.</div><button class="btn wide mt16" data-act="aMfaReset" data-v="${esc(S.arg)}">연결 지우기</button><button class="btn wide gh mt8" data-act="close">그만두기</button>`,
  lawDo: () => {
    const d = String(S.arg).split('|')[1]
    const t = { ok: ['확인하기', '요청서 원본 · 요청한 곳 · 요청한 범위를 확인했나요? 메모는 적지 않아도 돼요', '확인했어요'], sent: ['내보낸 것 적기', '무엇을 · 어떻게 내보냈는지 적어요 (예: 글 1개의 쓴 시각과 IP · 공문으로 회신)', '적기'], no: ['거절로 닫기', '왜 내보내지 않는지 적어요 (예: 영장 없는 요청)', '거절로 닫기'] }[d]
    return `<b class="h2">${t[0]}</b><div class="xs mt4">${t[1]}</div><textarea class="in mt12" rows="3" maxlength="300" data-bind="form.lmemo" placeholder="${d === 'ok' ? '메모 (적지 않아도 돼요)' : '적어 주세요'}">${esc(S.form.lmemo || '')}</textarea><button class="btn wide mt16" data-act="lawDo">${t[2]}</button><button class="btn wide gh mt8" data-act="close">그만두기</button>`
  },
  // 운영진에게만 보낸 글에 답: 보낸 사람의 알림으로 한 번 (12-04)
  msgReply: () => {
    const m = S.data.msgs?.list.find((x) => String(x.id) === String(S.arg))
    return `<b class="h2">답 보내기</b>${m ? `<div class="xs mt4 ell">'${esc(m.title)}' · ${esc(m.author.name)}</div>` : ''}<div class="note mt12">보낸 사람의 알림으로 한 번 가요 · 대화는 이어지지 않아요 · 답은 한 번만 보낼 수 있어요</div><textarea class="in mt12" rows="5" maxlength="500" data-bind="form.mreply" aria-label="답" placeholder="답을 적어 주세요 · 500자까지">${esc(S.form.mreply || '')}</textarea><button class="btn wide mt12" data-act="aMsgReply">${ic('send')} 보내기</button>`
  },
  bulkHide: () => `<b class="h2">고른 ${Object.keys(S.pick || {}).length}개 숨기기</b><div class="xs mt4">쓴 사람과 신고한 사람에게 이유를 알려요 · 하나하나 기록에 남아요</div><div class="chips wrap mt12" style="margin-bottom:0">${['도배', '광고', '욕설 · 괴롭힘', '개인정보'].map((x) => `<a class="chip${S.form.why === x ? ' on' : ''}" data-act="pick" data-v="form.why|${x}">${x}</a>`).join('')}</div><input class="in mt8" data-bind="form.why" maxlength="60" placeholder="이유 (60자)" value="${esc(S.form.why || '')}" aria-label="숨기는 이유"><button class="btn wide mt16" data-act="repBulk" data-v="hide">숨기기</button><button class="btn wide gh mt8" data-act="close">그만두기</button>`,
  check: () => `<b class="h2">올리기 전에 확인해요</b><div class="xs mt4">모여봄이 한 번 더 살펴봐요 · 사람이 아니라 자동이에요</div>${(S.form.found || []).map((f) => `<div class="li" style="color:#B45309">${ic('triangle-alert')}<span class="f1 t">${josa(esc(f.label), '이', '가')} 보여요<div class="xs">"${esc(f.sample)}" · 밖에서 따로 연락하는 일로 이어질 수 있어요</div></span></div>`).join('')}<button class="btn wide mt16" data-act="close">빼고 다시 쓸게요</button>`,
  hard: () => `<b class="h2">많이 힘들었구나</b><div class="s mt4">올리기 전에 잠깐만요. 지금 바로 이야기를 들어 줄 사람이 있어요</div>
    <a class="li mt8" href="tel:1388">${ic('phone')}<span class="f1 t">1388 청소년 상담<div class="xs">전화 · 문자 · 카톡 · 24시간</div></span><span class="btn sm">연결</span></a>
    <a class="li" href="tel:109">${ic('phone')}<span class="f1 t">109 자살 예방 상담<div class="xs">24시간</div></span><span class="btn sm gh">연결</span></a>
    ${S.me ? `<a class="li" data-act="postStaff">${ic('message-circle')}<span class="f1 t">운영진에게만 보내기<div class="xs">글은 안 올라가고 당번이 먼저 살펴봐요</div></span>${ic('chevron-right')}</a>` : ''}
    <button class="btn wide gh mt12" data-act="postAnyway">그래도 올리기</button><div class="xs mt8 c">올려도 괜찮아요 · 운영진이 먼저 살펴봐요</div>`,
  ddayAdd: () => `<b class="h2">D‑day 만들기</b><div class="lbl2">이름</div><input class="in" data-bind="form.dtitle" value="${esc(S.form.dtitle || '')}" maxlength="20" placeholder="예: 기말고사"><div class="lbl2">날짜</div><input class="in" type="date" data-bind="form.dday" value="${esc(S.form.dday || '')}" min="${today()}"><button class="btn wide mt16" data-act="addDday">만들기</button>`,
  todoAdd: () => `<b class="h2">할 일 더하기</b><input class="in mt12" data-bind="form.todo" value="${esc(S.form.todo || '')}" maxlength="40" placeholder="예: 영어 단어 30개" data-enter="addTodo"><div class="lbl2">과목</div><div class="chips wrap" style="margin:0">${S.config.subjects.map((s) => `<a class="chip${S.form.tsubj === s ? ' on' : ''}" data-act="pick" data-v="form.tsubj|${esc(s)}">${esc(s)}</a>`).join('')}</div><div class="lbl2">얼마나 걸릴까요?</div><div class="seg">${[10, 30, 60, 90].map((m) => `<span class="${Number(S.form.tmin) === m ? 'on' : ''}" data-act="pick" data-v="form.tmin|${m}">${hm(m)}</span>`).join('')}</div><button class="btn wide mt16" data-act="addTodo">더하기</button>`,
  still: () => `<div class="c"><div class="circ" style="background:var(--yl);color:#8A6500">${ic('timer')}</div><b class="h2 mt8" style="display:block">아직 공부 중이에요?</b><div class="s mt4">2시간째 타이머가 켜져 있어요<br>5분 안에 답이 없으면 저절로 멈추고, 물어본 때까지만 기록해요</div></div><div class="row mt16"><button class="btn gh f1" data-act="stillNo">여기까지</button><button class="btn f1" data-act="stillYes">계속할게요</button></div>`,
  clearStudy: () => `<b class="h2">공부 기록 지우기</b><div class="s mt4">끝난 공부 기록을 모두 지워요. 되돌릴 수 없어요</div><div class="row mt16"><button class="btn gh f1" data-act="close">그만두기</button><button class="btn dk f1" data-act="clearStudy">모두 지우기</button></div>`,
  rename: () => `<b class="h2">이름표 바꾸기</b><div class="xs mt4">바꾸면 30일 뒤에 다시 바꿀 수 있어요</div><div class="mt12">${kindSeg(S.me.age, S.form.rkind, 'renameKind')}</div><div class="pick">${S.form.rtag ? AVU(S.form.rtag, 96) : '<div class="spin"></div>'}<div class="nm">${esc(tagName(S.form.rtag))}</div><button class="btn gh" data-act="renameDraw">${ic('refresh-cw')} 다시 뽑기</button></div><button class="btn wide" data-act="renameDo">이 이름표로 바꾸기</button>`,
  password: () => `<b class="h2">비밀번호 바꾸기</b><div class="lbl2">지금 비밀번호</div><input class="in" type="password" data-bind="form.pw0" autocomplete="current-password"><div class="lbl2">새 비밀번호</div><input class="in" type="password" data-bind="form.pw1" autocomplete="new-password" placeholder="8자 이상"><div class="xs mt4">바꾸면 다른 기기의 로그인은 풀려요</div><button class="btn wide mt16" data-act="changePw">바꾸기</button>`,
  newCode: () => (S.form.newCode ? `<b class="h2">새 복구 코드</b><div class="s mt4">예전 코드는 이제 못 써요. 지금 한 번만 보여 줘요</div><div class="codebox mt12">${S.form.newCode.split('-').map((x) => `<i>${esc(x)}</i>`).join('')}</div><button class="btn sm gh mt8" data-act="copyCode" data-v="${esc(S.form.newCode)}">${ic('copy')} 복사</button><button class="btn wide mt16" data-act="close">저장했어요</button>` : `<b class="h2">새 복구 코드 만들기</b><div class="s mt4">비밀번호를 넣으면 새 코드를 만들어요</div><input class="in mt12" type="password" data-bind="form.pw0" autocomplete="current-password" placeholder="비밀번호"><button class="btn wide mt16" data-act="newCode">만들기</button>`),
  leave: () => `<b class="h2">정말 떠날까요?</b><div class="s mt4">떠나면 실명 · 아이디 · 비밀번호 · 태어난 해와 달 · 공부 기록은 바로 지워요</div><div class="lbl2">내 글 · 댓글은</div>
    <a class="rad${S.form.keep !== false ? ' on' : ''}" data-act="pick" data-v="form.keep|1"><span class="t">'떠난 회원'으로 남기기<div class="xs">이름표 그림 없이 글만 남아요</div></span><span class="o"></span></a>
    <a class="rad${S.form.keep === false ? ' on' : ''}" data-act="pick" data-v="form.keep|0"><span class="t">모두 지우기<div class="xs">내 글에 단 다른 사람의 댓글도 함께 사라져요</div></span><span class="o"></span></a>
    <input class="in mt12" type="password" data-bind="form.pw0" placeholder="비밀번호" autocomplete="current-password"><div class="note mt12">백업에는 최대 ${S.config.backupDays || 14}일 더 남았다가 저절로 사라져요</div><div class="row mt16"><button class="btn gh f1" data-act="close">더 있을래요</button><button class="btn dk f1" data-act="leave">떠나기</button></div>`,
  install: () => `<div class="row" style="gap:12px"><span class="appic"><i></i></span><div class="f1"><b class="h2">모여봄을 앱처럼 깔기</b><div class="s mt4">앱 가게 없이 홈 화면에 아이콘이 생겨요</div></div></div>
    <div class="ttl2">아이폰 (사파리)</div>${['아래쪽 공유 단추 누르기', '\'홈 화면에 추가\' 고르기', '오른쪽 위 \'추가\' 누르기'].map((t, i) => `<div class="ist"><b class="n">${i + 1}</b><span class="f1">${t}</span></div>`).join('')}
    <div class="ttl2">안드로이드 (크롬) · PC</div><div class="ist"><b class="n">1</b><span class="f1">주소창의 메뉴나 설치 단추에서 '앱 설치' 고르기</span></div>
    <div class="note bl mt8">깔아도 더 받는 정보는 없어요</div><button class="btn wide mt16" data-act="close">알겠어요</button>`,
  hide: () => `<b class="h2">숨기기</b><div class="xs mt4">쓴 사람과 신고한 사람에게 이유를 알려요</div><div class="chips wrap mt8" style="margin:0">${['괴롭힘 · 욕설', '개인정보', '연락처 · 바깥 링크', '광고 · 도배', '성적인 내용', '저작권', '빼낸 시험 문제'].map((r) => `<a class="chip${S.form.why === r ? ' on' : ''}" data-act="pick" data-v="form.why|${r}">${r}</a>`).join('')}</div><input class="in mt8" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="60" placeholder="이유 (직접 써도 돼요)"><button class="btn wide mt16" data-act="aHide">숨기기</button>`,
  warn: () => `<b class="h2">경고 남기기 (1단계)</b><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="60" placeholder="이유 (예: 놀리는 말)"><div class="gbox mt12"><div class="xs">받는 사람에게 이렇게 보여요</div><div class="t mt4">운영진이 경고를 남겼어요 · 이유: ${esc(S.form.why || '…')}</div></div><button class="btn wide mt16" data-act="aWarn">경고 남기기</button>`,
  suspend: () => `<b class="h2">쉬게 하기</b><div class="s mt4">정해진 기간 동안 글 · 댓글을 쓸 수 없어요. 다른 운영진이 확인하면 적용돼요</div><div class="lbl2">기간</div><div class="seg">${[1, 7, 30].map((d) => `<span class="${Number(S.form.days || 7) === d ? 'on' : ''}" data-act="pick" data-v="form.days|${d}">${d}일</span>`).join('')}</div><div class="lbl2">이유</div><input class="in" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="60" placeholder="예: 도배"><button class="btn wide mt16" data-act="aSuspend">확인 요청 보내기</button>`,
  ban: () => `<b class="h2">영구히 막기 (5단계)</b><div class="s mt4">성적인 글 · 만나자는 말 · 자해 방법 · 술 · 담배 · 도박 거래 · 신상 털기는 바로 5단계예요. 운영 책임자가 요청하거나 확인해야 적용돼요</div><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="60" placeholder="이유"><button class="btn wide dk mt16" data-act="aBan">확인 요청 보내기</button>`,
  ipreq: () => `<b class="h2">${String(S.arg).startsWith('name|') ? '실명 보기 요청' : '진짜 IP 보기 요청'}</b><div class="s mt4">${String(S.arg).startsWith('name|') ? '실명은 문제가 생겼을 때만 봐요. ' : ''}혼자서는 열 수 없어요. 다른 운영진이 확인하면 30분 동안 나에게만 열려요. 본 사람 · 시각 · 이유가 남아요</div><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="100" placeholder="이유 (5자 이상)"><button class="btn wide mt16" data-act="aIpReq">확인 요청 보내기</button>`,
  lq: () => `<b class="h2">이 강의에 질문하기</b><div class="xs mt4">강의자가 답하면 알려 줘요 · 질문은 이름표와 함께 보여요</div><textarea class="in mt12" rows="4" data-bind="form.lq" maxlength="300" placeholder="어디가 헷갈렸어요?">${esc(S.form.lq || '')}</textarea><div class="xs mt4">연락처 · 학교 이름은 올릴 수 없어요</div><button class="btn wide mt16" data-act="lqAsk">질문 남기기</button>`,
  lqReply: () => `<b class="h2">질문에 답하기</b><div class="gbox mt8"><div class="t" style="white-space:pre-wrap">${esc(S.data.lesson?.questions?.find((q) => String(q.id) === String(S.arg))?.body || '')}</div></div><textarea class="in mt12" rows="4" data-bind="form.lqr" maxlength="500" placeholder="차근차근 알려 줘요">${esc(S.form.lqr || '')}</textarea><button class="btn wide mt16" data-act="lqReply">답 남기기</button>`,
  lqMenu: () => {
    const q = S.data.lesson?.questions?.find((x) => String(x.id) === String(S.arg))
    if (!q) return ''
    return `<b class="h2">이 질문</b>${q.mine ? `<a class="li" data-act="lqDel" data-v="${q.id}" style="color:#C2306A">${ic('trash-2')}<span class="f1 t">지우기</span></a>` : `<a class="li" data-act="openReport" data-v="lq|${q.id}">${ic('siren')}<span class="f1 t">신고하기</span></a>${q.author.id ? `<a class="li" data-act="block" data-v="${q.author.id}">${ic('ban')}<span class="f1 t">이 사람 안 보기 (차단)</span></a>` : ''}`}<a class="btn wide gh mt12" data-act="close">닫기</a>`
  },
  copyright: () => `<b class="h2">저작권 신고</b><div class="s mt4">남의 책 · 문제집 · 유료 강의 · 웹툰을 통째로 옮긴 부분이 있나요? 신고하면 강의를 바로 숨기고 운영진이 확인해요. 강의자에게도 알려요</div>${S.me ? '<button class="btn wide mt16" data-act="copyReport">저작권 신고 보내기</button>' : '<div class="note mt12">회원이 아니어도 아래로 알려 주면 운영진이 확인해요</div>'}<div class="xs mt12">권리자 연락 · ${S.config.copyright ? esc(S.config.copyright) : '운영진이 정하면 여기에 보여요'}</div><a class="btn wide gh mt8" data-act="close">닫기</a>`,
  courseDel: () => `<b class="h2">이 강의를 지울까요?</b><div class="s mt4">모든 강과 질문이 함께 사라지고 되돌릴 수 없어요</div><div class="row mt16"><button class="btn gh f1" data-act="close">그만두기</button><button class="btn dk f1" data-act="courseDel">지우기</button></div>`,
  lessonDel: () => `<b class="h2">이 강을 지울까요?</b><div class="s mt4">이 강의 질문도 함께 사라지고 되돌릴 수 없어요</div><div class="row mt16"><button class="btn gh f1" data-act="close">그만두기</button><button class="btn dk f1" data-act="lessonDel">지우기</button></div>`,
  // 작업대 차례 서랍 (PC 1200px 아래 · 태블릿): PC 왼쪽 차례 칸과 같은 내용
  ltoc: () => (S.data.ce ? `<nav class="ztoc" aria-label="차례">${lwToc(S.route.args[1] ? S.ed?.id || 'new' : 0)}</nav>` : ''),
  eduNo: () => `<b class="h2">강의자 신청 거절</b><div class="xs mt4">신청한 사람에게 이유를 알려요 · 고쳐서 다시 신청할 수 있어요</div><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="100" placeholder="예: 예시 글을 조금 더 자세히 써 주세요"><button class="btn wide mt16" data-act="aEduNo">거절 보내기</button>`,
  eduOff: () => `<b class="h2">강의자 인정 거두기</b><div class="s mt4">새 강의를 쓸 수 없게 돼요. 이미 올린 강의는 신고 · 살펴보기에서 따로 숨겨요</div><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="100" placeholder="이유"><button class="btn wide dk mt16" data-act="aEduOff">인정 거두기</button>`,
  question: () => `<b class="h2">${esc(dayLabel(S.arg))} 질문</b><div class="lbl2">목록에서 고르기</div><select class="in" data-bind="form.qid"><option value="">고르기</option>${S.data.qs.pool.map((q) => `<option value="${q.id}"${String(S.form.qid) === String(q.id) ? ' selected' : ''}>${esc(q.text)}</option>`).join('')}</select><div class="lbl2">아니면 새로 쓰기</div><input class="in" data-bind="form.qtext" value="${esc(S.form.qtext || '')}" maxlength="60" placeholder="누구나 한 줄로 답할 수 있게"><div class="xs mt4">학교 · 연락처 · 외모 · 성적 순위를 묻지 않아요</div><button class="btn wide mt16" data-act="aQuestion">예약하기</button>`,
  chatMenu: () => {
    const c = (S.data.chat || []).find((x) => String(x.id) === String(S.arg))
    if (!c) return ''
    return `<b class="h2">이 채팅</b><div class="gbox mt8"><div class="xs">${NAME(c.author)} · ${when(c.createdAt)}</div><div class="t mt4" style="white-space:pre-wrap;word-break:break-word">${c.gone ? '지운 채팅이에요' : esc(c.body)}</div></div>${c.mine ? (c.gone ? '' : `<a class="li" data-act="chatDel" data-v="${c.id}" style="color:#C2306A">${ic('trash-2')}<span class="f1 t">지우기</span></a>`) : `<a class="li" data-act="openReport" data-v="chat|${c.id}">${ic('siren')}<span class="f1 t">신고하기<div class="xs">운영진이 앞뒤 대화를 함께 보고 판단해요</div></span></a>${c.author.id ? `<a class="li" data-act="chatBlock" data-v="${c.author.id}">${ic('ban')}<span class="f1 t">이 사람 안 보기 (차단)</span></a>` : ''}`}<a class="btn wide gh mt12" data-act="close">닫기</a>`
  },
  chatHard: () => `<b class="h2">많이 힘들었구나</b><div class="s mt4">보내기 전에 잠깐만요. 지금 바로 이야기를 들어 줄 사람이 있어요</div>
    <a class="li mt8" href="tel:1388">${ic('phone')}<span class="f1 t">1388 청소년 상담<div class="xs">전화 · 문자 · 카톡 · 24시간</div></span><span class="btn sm">연결</span></a>
    <a class="li" href="tel:109">${ic('phone')}<span class="f1 t">109 자살 예방 상담<div class="xs">24시간</div></span><span class="btn sm gh">연결</span></a>
    <button class="btn wide gh mt12" data-act="chatAnyway">그래도 보내기</button><div class="xs mt8 c">보내도 괜찮아요 · 운영진이 먼저 살펴봐요</div>`,
  // 모임 · 손님 글 · 질문 제안 · 운영실
  meetNew: () => `<b class="h2">모임 만들기</b><div class="xs mt4">취미 · 공부 · 동아리끼리 · 대표는 모임 3개까지 맡을 수 있어요</div>
    <div class="lbl2">모임 이름</div><input class="in" data-bind="form.mname" value="${esc(S.form.mname || '')}" maxlength="20" placeholder="예: 리듬게임 모임 · 3기 코딩 동아리">
    <div class="lbl2">소개</div><textarea class="in" rows="3" data-bind="form.mintro2" maxlength="200" placeholder="어떤 이야기를 하는 모임인지 한두 줄로">${esc(S.form.mintro2 || '')}</textarea>
    <label class="chk mt12"><input type="checkbox" data-bind="form.mlocked" ${S.form.mlocked ? 'checked' : ''}><span><b>잠긴 모임</b><div class="xs">들어간 사람만 글을 봐요 · 초대 코드나 대표 허락으로 들어와요 · 운영진이 확인한 뒤 열려요</div></span></label>
    <label class="chk"><input type="checkbox" data-bind="form.mstudy2" ${S.form.mstudy2 ? 'checked' : ''}><span><b>모임 공부방</b><div class="xs">모임 사람끼리 같이 공부하기 방을 열어요</div></span></label>
    ${S.me?.age >= 19 ? `<label class="chk"><input type="checkbox" data-bind="form.madult" ${S.form.madult ? 'checked' : ''}><span><b>미성년자 제한</b><div class="xs">만 19세 이상만 들어와요 · 운영진이 확인한 뒤 열려요</div></span></label>` : ''}
    <div class="note mt12">모임 안에서도 이용 규칙은 같아요 · 연락처 · 단톡방 링크는 올릴 수 없어요 · 운영진은 안전을 위해 잠긴 모임 안도 볼 수 있어요</div>
    <button class="btn wide mt16" data-act="meetCreate">만들기</button>`,
  meetAsk: () => `<b class="h2">들어가고 싶다고 신청하기</b><div class="xs mt4">대표 · 부대표가 확인하면 알림으로 알려 줘요</div><textarea class="in mt12" rows="3" data-bind="form.mnote" maxlength="100" placeholder="한 줄 소개 (예: 3기 동아리원이에요) · 연락처는 쓰지 않아요">${esc(S.form.mnote || '')}</textarea><button class="btn wide mt16" data-act="meetAskDo">신청 보내기</button>`,
  meetLeave: () => {
    const d = S.data.meet
    const wait = d.myStatus === 'wait' && !d.role
    return `<b class="h2">${wait ? '신청을 취소할까요?' : '모임에서 나갈까요?'}</b><div class="s mt4">${wait ? '대표에게 간 신청을 거둬요' : d.role === 'leader' ? '대표가 나가면 부대표가 대표를 이어받아요. 부대표가 없으면 먼저 대표를 넘겨 주세요' : `내가 쓴 모임 글은 그대로 남아요 · ${d.meet.locked ? '잠긴 모임은 다시 들어올 때 초대 코드나 허락이 필요해요' : '언제든 다시 들어올 수 있어요'}`}</div><div class="row mt16"><button class="btn gh f1" data-act="close">그만두기</button><button class="btn dk f1" data-act="meetLeaveDo">${wait ? '취소하기' : '나가기'}</button></div>`
  },
  meetHand: () => {
    const x = S.data.meet?.members?.find((y) => String(y.id) === String(S.arg))
    return `<b class="h2">대표를 넘길까요?</b><div class="s mt4">${josa(x ? NAME(x) : '이 사람', '이', '가')} 대표가 되고, 나는 모임 사람이 돼요</div><div class="row mt16"><button class="btn gh f1" data-act="close">그만두기</button><button class="btn dk f1" data-act="meetDo" data-v="leader|${esc(S.arg)}">넘기기</button></div>`
  },
  meetHide: () => `<b class="h2">모임에서 숨기기</b><div class="xs mt4">쓴 사람에게 이유를 알려요 · 쓴 사람은 다시 봐 달라고 요청할 수 있어요</div><div class="chips wrap mt8" style="margin:0">${['도배', '모임 주제와 달라요', '놀리는 말', '광고', '개인정보'].map((r) => `<a class="chip${S.form.why === r ? ' on' : ''}" data-act="pick" data-v="form.why|${r}">${r}</a>`).join('')}</div><input class="in mt8" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="60" placeholder="이유 (직접 써도 돼요)"><label class="chk mt12"><input type="checkbox" data-bind="form.mpass" ${S.form.mpass ? 'checked' : ''}><span>운영진에게도 넘기기<div class="xs">위험하거나 규칙을 크게 어긴 글이면 넘겨 주세요 · 바깥 링크가 있으면 저절로 넘어가요</div></span></label><button class="btn wide mt16" data-act="meetHideDo">숨기기</button>`,
  qSuggest: () => `<b class="h2">오늘의 질문 제안하기</b><div class="xs mt4">운영진이 고르면 그날 오늘의 질문이 되고 알림으로 알려 줘요 · 하루에 세 개까지</div><input class="in mt12" data-bind="form.qs" value="${esc(S.form.qs || '')}" maxlength="60" placeholder="예: 가장 좋아하는 급식 반찬은?" data-enter="qSuggest"><div class="xs mt4">누구나 한 줄로 답할 수 있게 · 학교 · 연락처 · 외모 · 성적 순위는 묻지 않아요</div><button class="btn wide mt16" data-act="qSuggest">제안 보내기</button>`,
  gCmEdit: () => `<b class="h2">손님 댓글 고치기</b><div class="xs mt4">댓글을 달 때 정한 글 비밀번호를 넣어요 · 고치면 '고침'이 붙어요</div><textarea class="in mt12" rows="4" data-bind="form.cme" maxlength="500">${esc(S.form.cme || '')}</textarea><input class="in mt8" type="password" data-bind="form.gpw2" maxlength="20" autocomplete="off" placeholder="글 비밀번호" aria-label="글 비밀번호"><button class="btn wide mt16" data-act="gCmDo">고치기</button>`,
  gDel: () => `<b class="h2">지워 달라고 요청하기</b><div class="s mt4">손님 글은 바로 지울 수 없어요. 글 비밀번호가 맞으면 운영진이 하루 안에 지워요</div><input class="in mt12" type="password" data-bind="form.gpw2" maxlength="20" autocomplete="off" placeholder="글 비밀번호" aria-label="글 비밀번호"><input class="in mt8" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="200" placeholder="이유 (쓰지 않아도 돼요)"><button class="btn wide mt16" data-act="gDelDo">요청 보내기</button>`,
  ipban: () => `<b class="h2">손님 IP 막기</b><div class="s mt4">이 IP 꼬리표의 손님은 글 · 댓글을 쓸 수 없어요. 읽기는 그대로예요 · 영구히 막기는 운영 책임자만 해요</div><div class="lbl2">기간</div><div class="seg">${[['1', '1일'], ['7', '7일'], ['30', '30일'], ...(S.me.role === 'owner' ? [['0', '영구']] : [])].map(([d, t]) => `<span class="${String(S.form.bdays || '7') === d ? 'on' : ''}" data-act="pick" data-v="form.bdays|${d}">${t}</span>`).join('')}</div><div class="lbl2">이유</div><input class="in" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="60" placeholder="예: 도배"><button class="btn wide dk mt16" data-act="aIpBan">막기</button>`,
  aMeetWhy: () => {
    const no = String(S.arg).startsWith('no|')
    return `<b class="h2">${no ? '모임을 열지 않기' : '모임 닫기'}</b><div class="xs mt4">${no ? '만든 사람에게 이유를 알려요' : '닫으면 아무도 모임을 볼 수 없어요 · 대표 · 부대표에게 이유를 알려요'}</div><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="100" placeholder="${no ? '예: 모임 이름에 학교 이름이 들어 있어요' : '예: 모임에서 규칙을 계속 어겼어요'}"><button class="btn wide ${no ? '' : 'dk '}mt16" data-act="aMeetWhyDo">${no ? '열지 않기' : '닫기'}</button>`
  },
  qsDay: () => `<b class="h2">제안한 질문 예약하기</b><div class="gbox mt8"><div class="t">${esc(S.data.qs?.suggestions?.find((s) => String(s.id) === String(S.arg))?.text || '')}</div></div><div class="lbl2">날짜</div><input class="in" type="date" data-bind="form.qsd" value="${esc(S.form.qsd || '')}" min="${today()}"><div class="xs mt4">그날 예약한 질문이 있으면 이 질문으로 바뀌어요 · 제안한 사람에게 알려요</div><button class="btn wide mt16" data-act="aQsDay">이날로 예약</button>`,
  mediaLock: () => `<b class="h2">불법 촬영물로 처리할까요?</b><div class="s mt4">원본을 잠가 누구도 볼 수 없게 하고, 붙은 글을 숨겨요. 청소년 보호 담당에게 바로 알림이 가요</div><div class="note pk mt12">피해가 의심되면 112 에 신고해요 · 사진을 내려받거나 다른 곳에 옮기지 않아요</div><div class="row mt16"><button class="btn gh f1" data-act="close">그만두기</button><button class="btn dk f1" data-act="aMediaLock">잠그기</button></div>`,
}

// ── 그리기 ──
function renderNav(sc, adm) {
  const nav = $('#nav')
  const tb = $('#tb')
  const r = S.route.name
  const reading = READER.includes(r) || ['edu', 'lesson', 'course', 'wrongs', 'write', 'study', 'about', 'terms', 'privacy', 'youth', 'ai', 'rules', ...MORE.pub].includes(r) || !SCREENS[r] // 없는 쪽도 머리 줄 · 탭 줄은 그대로
  nav.className = adm ? 'nav' : 'nav hd2'
  if (adm && S.me) nav.innerHTML = `<a class="logo" href="#/admin">모여봄<small>운영실</small></a>${ANAV().map(([g, items]) => `<span class="grp">${g}</span>${items.map(([n, i, to, c]) => `<a class="${sc.nav === n ? 'on' : ''}" href="${to}"${sc.nav === n ? ' aria-current="page"' : ''}>${ic(i)} ${n}${c ? `<span class="cnt">${c}</span>` : ''}</a>`).join('')}`).join('')}<span class="foot"><a class="lnk" href="#/feed">${ic('arrow-left')} 사이트로 돌아가기</a></span>`
  else nav.innerHTML = S.me || reading ? headHtml() : ''
  const tabs = adm ? (S.me ? ATABS : null) : sc.tab && (S.me || reading) ? tabsFor() : null
  tb.style.display = tabs ? '' : 'none'
  // 휴대폰 글쓰기: 홈 · 주제 · 모임 목록에서 오른쪽 아래 (손님은 손님 글이 열려 있을 때만 쓰고, 아니면 로그인으로)
  const fab = !adm && tabs && ['feed', 'topics', 'meets'].includes(r) && !['mine', 'saved'].includes(S.route.args[0]) && S.me?.status !== 'suspended' && !(r === 'feed' && boardClosed(S.route.args[0])) ? `<a class="fab" data-act="writeIn" data-v="${esc(r === 'feed' ? S.route.args[0] || '' : '')}" aria-label="글쓰기">${ic('pencil')}</a>` : ''
  tb.innerHTML = tabs ? tabs.map(([n, i, to]) => `<a class="${(adm ? sc.nav : sc.tab) === n ? 'on' : ''}" ${to ? `href="${to}"` : 'data-sheet="amenu"'}${(adm ? sc.nav : sc.tab) === n ? ' aria-current="page"' : ''}>${ic(i)}${n}</a>`).join('') + fab : ''
}
// 키보드 초점: 다시 그려도 누르던 단추로 돌아오고, 시트가 열리면 시트로 · 닫히면 연 단추로
// 주소 없이 누르는 것(data-act · data-sheet)도 Tab 으로 오고 Enter · Space 로 눌러요
const tabbable = () => {
  for (const el of document.querySelectorAll('.app :is(a, span, div, li)[data-act]:not([href]):not(.dim), .app :is(a, span, div, li)[data-sheet]:not([href])')) {
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button')
  }
}
// 찾는 칸에 치는 중: 칸은 그대로 두고 결과([data-res])만 바꿔요 — 통째로 다시 그리면 칸이 새로 생겨 한글 조합(ㅅ → 수 → 숙)이 끊겨요
function paintRes() {
  const olds = document.querySelectorAll('#main [data-res]')
  const sc = SCREENS[S.route.name]
  if (!olds.length || !sc || S.loading || S.err) return render()
  const t = document.createElement('template')
  t.innerHTML = sc.view(...S.route.args).html
  const news = t.content.querySelectorAll('[data-res]')
  if (news.length !== olds.length) return render()
  olds.forEach((o, i) => { o.innerHTML = news[i].innerHTML })
  icons()
  tabbable()
}
const keyOf = (el) => {
  const a = el?.dataset?.act ? 'act' : el?.dataset?.sheet !== undefined ? 'sheet' : ''
  return a ? `[data-${a}="${CSS.escape(el.dataset[a])}"]${el.dataset.v !== undefined ? `[data-v="${CSS.escape(el.dataset.v)}"]` : ''}` : ''
}
// 장 고르기 점(.sdots): 장이 많아 한 줄에 다 안 들어가면 옆으로 미는 줄이에요 — 지금 장을 가운데에 두고, 더 있는 쪽 끝만 흐리게 (data-more = l · r · lr)
// scrollIntoView 는 쪽까지 움직여서 줄 안에서만 직접 옮겨요
const dotsMore = (d) => { d.dataset.more = (d.scrollLeft > 1 ? 'l' : '') + (d.scrollLeft + d.clientWidth < d.scrollWidth - 1 ? 'r' : '') }
function dotsFit(root) {
  for (const d of root.querySelectorAll('.sdots')) {
    const on = d.querySelector('.on')
    if (on) d.scrollLeft += on.getBoundingClientRect().left - d.getBoundingClientRect().left - (d.clientWidth - on.offsetWidth) / 2
    dotsMore(d)
  }
}
function render() {
  const fkey = keyOf(document.activeElement)
  const sc = SCREENS[S.route.name] || SCREENS.notFound
  let v
  if (S.loading) v = { html: SKELS[S.route.name] || SKEL }
  else if (S.err) v = errView(S.err)
  else {
    try {
      v = sc.view(...S.route.args) || {}
    } catch (e) {
      console.error(e)
      v = errView(e)
    }
  }
  const L = v.layout || sc.layout || 'std'
  const adm = L === 'admin'
  document.body.className = `${MODE}${S.fs ? ` fs-${S.fs}` : ''}${S.offline ? ' offline' : ''}`
  $('.app').className = `app ${adm ? 'adm2 adm' : L}${sc.dark || v.dark ? ' dark' : ''}${night() ? ' night' : ''}`
  const rt = S.route.name
  const named = S.loading || S.err ? '' : rt === 'post' ? S.data.post?.post?.title : rt === 'lesson' ? S.data.lesson?.lesson?.title : rt === 'feed' && S.route.args[0] && !['mine', 'saved'].includes(S.route.args[0]) ? S.route.args[0] : rt === 'search' && S.route.args[0] ? `찾기: ${S.route.args[0]}` : ''
  document.title = `모여봄 · ${adm ? '운영실 · ' : ''}${v.title || named || sc.title || ''}` // 운영실 쪽은 탭 제목에 '운영실'을 붙여 회원 쪽과 구분해요
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', night() && !adm ? '#1A1920' : '#FFFFFF')
  renderNav(sc, adm)
  const main = $('#main')
  const key = location.hash
  const keep = S.lastKey === key ? main.scrollTop : 0
  const desk3 = MODE === 'desk' && L === 'std' && !adm
  const rn = S.route.name
  const rcls = rn.replace(/[^a-zA-Z0-9_-]/g, '-') // 주소에서 온 이름이라 class 에 넣기 전에 글자를 걸러요 (태그 끼워 넣기 막기)
  if (desk3) {
    const home = rn === 'feed' && !S.route.args[0]
    // PC 오른쪽 칸: 푸터(문서 링크 묶음)는 첫 화면과 문서 · 안내 쪽에만 둬요. 나머지 쪽은 그 자리에 그 쪽에 맞는 바로 가기를 넣고, 문서로 가는 길은 맨 아래 한 줄로 남겨요
    const footOn = rn === 'feed' || FOOT_ROUTES.includes(rn)
    const foot = footOn ? docsFoot() : MORE.x.miniFoot()
    const own = v.cards || (v.rail ? `<div class="wg rl">${v.rail}</div>` : '')
    const right = `${!S.me && READER.includes(rn) ? `<div class="wg rl gright">${GUEST_RAIL}</div>` : ''}${own || (footOn ? '' : MORE.x.deskRail(rn))}`
    main.innerHTML = v.wide ? `<div class="dsk one r-${rcls}"><div class="ccol">${v.html || ''}</div><aside class="rcol">${foot}</aside></div>` : `<div class="dsk two${home ? ' home' : ''} r-${rcls}"><div class="ccol">${v.html || ''}</div><aside class="rcol"><h2 class="sr1">옆 칸 한눈에 보기</h2>${right}${foot}</aside></div>`
  } else main.innerHTML = (adm && S.me ? ATOP() : '') + (MODE === 'phone' && !adm && sc.tab ? phoneHead() : '') + (v.html || '')
  // 태블릿 가로(/m · 1000px~): 가운데 한 칸뿐인 쪽은 오른쪽에 그 쪽에 맞는 칸을 붙여 넓은 화면을 써요 (내용은 PC 오른쪽 칸과 같아요 · 넓게 쓰는 쪽은 그대로)
  const pad1 = !desk3 && MODE === 'phone' && L === 'std' && !adm && !S.loading && !S.err && matchMedia('(min-width: 1000px)').matches ? main.querySelector(':scope > .pad:not(.wpad):not(.me4):not(.epad):not(.swpad)') : null
  const side1 = pad1 ? `${!S.me && READER.includes(rn) ? `<div class="wg rl gright">${GUEST_RAIL}</div>` : ''}${v.cards || (v.rail ? `<div class="wg rl">${v.rail}</div>` : '') || MORE.x.deskRail(rn)}` : ''
  main.classList.toggle('tl2', !!side1)
  if (side1) pad1.insertAdjacentHTML('afterend', `<aside class="tlr" aria-label="바로 가기"><h2 class="sr1">옆 칸 한눈에 보기</h2>${side1}</aside>`) // PC 옆 칸처럼 안 보이는 h2 를 먼저 — 없으면 h1 다음에 바로 h3 예요 (12-04)
  // 비상 스위치(글쓰기 · 가입 잠시 멈춤)가 켜져 있으면 본문 맨 위에 한 줄 — 끝나는 시각 · 까닭 (운영실 쪽은 실시간 현황에서 봐요)
  const pz = S.config?.pause
  const pzOn = !adm && pz ? ['write', 'signup'].filter((k) => pz[k]?.until > Date.now()) : []
  if (pzOn.length) main.insertAdjacentHTML('afterbegin', `<div class="pausebar" role="status">${ic('pause')}<span>${pzOn.map((k) => `운영진이 ${k === 'write' ? '글쓰기' : '가입'}를 잠시 멈췄어요 · ${new Date(pz[k].until).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' })}까지${pz[k].reason ? ` · ${esc(pz[k].reason)}` : ''}`).join(' / ')}</span></div>`)
  main.scrollTop = keep
  $('.totop')?.toggleAttribute('hidden', keep < 700)
  S.lastKey = key
  if (rn === 'youth' && S.route.args[0] === 'help' && !keep) main.querySelector('section.dcard:last-of-type')?.scrollIntoView({ block: 'start' }) // '도움받을 곳'으로 바로
  const cb = main.querySelector('[data-chat]')
  if (cb) cb.scrollTop = cb.scrollHeight
  const sw = main.querySelector('[data-swipe]')
  if (sw && S.swI) sw.scrollLeft = S.swI * sw.clientWidth
  $('#rail').innerHTML = desk3 ? '' : !S.me && READER.includes(S.route.name) ? GUEST_RAIL : v.rail || ''
  $('#layer').innerHTML = S.sheet && SHEETS[S.sheet] ? `<div class="dim" data-act="close"></div><div class="sheet s-${S.sheet}" role="dialog" aria-modal="true" tabindex="-1"><div class="grab"></div>${['lightbox', 'welcome'].includes(S.sheet) ? '' : `<a class="shx" data-act="close" aria-label="닫기" title="닫기">${ic('x')}</a>`}${SHEETS[S.sheet]()}</div>` : ''
  paintToast()
  icons()
  dotsFit(main) // 아이콘이 그려져 단추 폭이 정해진 뒤에
  tabbable()
  // 큰 제목은 제목으로 읽혀요
  for (const el of main.querySelectorAll('.top .big')) el.setAttribute('role', 'heading'), el.setAttribute('aria-level', '1')
  // 큰 제목이 없는 쪽: 위 줄 제목을 큰 제목으로 알려 주고, 그것도 없으면(첫 화면 · 나) 화면에 안 보이는 제목을 넣어요 — 화면 읽기 프로그램이 지금 어느 쪽인지 알게
  if (!main.querySelector('h1, [aria-level="1"]')) {
    const tt = main.querySelector('.top > b, .top > .h3, .ahead h2')
    if (tt) tt.setAttribute('role', 'heading'), tt.setAttribute('aria-level', '1')
    else main.insertAdjacentHTML('afterbegin', `<h1 class="sr1">${esc(v.title || named || sc.title || '모여봄')}</h1>`)
  }
  if (S.sheet && S.sheet !== S.lastSheet) $('#layer .sheet')?.focus({ preventScroll: true })
  else if (!S.sheet && S.lastSheet && S.sheetFrom) document.querySelector(S.sheetFrom)?.focus({ preventScroll: true })
  else if (fkey && !S.sheet) document.querySelector(fkey)?.focus({ preventScroll: true })
  else if (fkey && S.sheet) ($('#layer .sheet')?.querySelector(fkey) || $('#layer .sheet'))?.focus({ preventScroll: true }) // 열린 판 안에서 칩 · 단추를 키보드로 누른 뒤에도 그 자리에 (없어졌으면 판에) — 안 그러면 누를 때마다 Tab 이 처음으로 돌아가요
  S.lastSheet = S.sheet
  if (S.route.name === 'write') saveDraft()
  keepAwake()
  afterRender()
  MORE.x.afterRender()
  // 그린 뒤 덧붙인 단추(설정 스위치 · 운영실 카드 접기 · 플래너 '반복' …)도 Tab 으로 오게 한 번 더 — 덧붙이기 전에만 돌려서 키보드로 못 닿았어요 (12-04)
  tabbable()
  if (fkey && !S.sheet && document.activeElement === document.body) document.querySelector(fkey)?.focus({ preventScroll: true }) // 누르던 것이 덧붙인 단추였으면 이제 그 단추로
}

// ── 길찾기 ──
const PUBLIC = ['under14', 'signup', 'login', 'recover', 'rules', 'edu', 'lesson', 'course', 'wrongs', 'study', 'about', 'terms', 'privacy', 'youth', 'ai'] // 로그인 없이 여는 화면 (에듀도 누구나)
const FOOT_ROUTES = ['about', 'terms', 'privacy', 'youth', 'ai', 'rules', 'help', 'news', 'hello', 'welcome'] // PC 에서 푸터를 보여 주는 쪽 (첫 화면은 늘)
const READER = ['feed', 'post', 'topics', 'answers', 'search', 'meets', 'meet', 'swipe'] // 누구나 로그인 없이 읽는 화면
const MEMBER_ACTS = ['react', 'openReport', 'comment', 'answer', 'block', 'post', 'postStaff', 'postAnyway', 'delAnswer', 'more', 'writeIn', 'replyTo', 'vote', 'meetJoin', 'meetWrite', 'meetCode']
function parse() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((x) => {
    try { return decodeURIComponent(x) } catch { return x }
  })
  let name = parts.shift() || 'feed'
  if (name === 'start') name = 'feed' // 예전 주소
  if (name === 'admin') name = parts.length ? `admin.${parts.shift()}` : 'admin'
  if (name === 'lecture' && parts[0] === 'apply') name = `lecture.${parts.shift()}`
  return { name, args: parts }
}
let goSeq = 0 // 빨리 옮겨 다닐 때: 마지막 이동의 불러오기만 화면에 반영해요
async function go() {
  const seq = ++goSeq
  const r = parse()
  if (!S.me && SCREENS[r.name] && !PUBLIC.includes(r.name) && !READER.includes(r.name) && !(r.name === 'write' && S.config.guestWrite)) {
    S.toast = '가입하거나 로그인하면 쓸 수 있어요'
    return location.replace('#/login')
  }
  if (S.me && ['under14', 'login', 'recover'].includes(r.name) && !S.rec.done) return location.replace('#/feed')
  if (S.me && r.name === 'signup' && S.signup.step !== 3) return location.replace('#/feed')
  if (r.name.startsWith('admin') && !isStaff()) return location.replace('#/feed')
  if (r.name !== 'write' && (S.draft.id || S.draft.gid)) S.draft = { topic: S.draft.topic, tag: '잡담', title: '', body: '' } // 고치다가 나가면 버려요
  if (r.name === 'write' && S.me && !S.draft.id && !S.draft.gid && !S.draft.meet && !S.draft.fresh && !(S.draft.title || S.draft.body)) {
    const dr = loadDraft()
    if (dr) S.draft = { ...S.draft, ...dr, restored: true }
  }
  S.route = r
  S.sheet = null
  S.slash = null
  S.err = null
  const sc = SCREENS[r.name] || SCREENS.notFound
  const side = MODE === 'desk' && !r.name.startsWith('admin') && (S.me || READER.includes(r.name) || ['edu', 'lesson', 'write', 'course', 'wrongs'].includes(r.name)) ? loadSide().catch(() => false) : null
  if (sc.load) {
    S.loading = true
    render()
    try {
      await Promise.all([sc.load(...r.args), side])
    } catch (e) {
      if (seq !== goSeq) return
      if (e.status === 401) {
        S.me = null
        S.loading = false
        S.toast = '다시 로그인해 주세요'
        return location.replace('#/login')
      }
      if (e.code === 'mfa') {
        S.loading = false
        S.mfaBack = location.hash
        return location.replace('#/admin/mfa')
      }
      S.err = e
    }
    if (seq !== goSeq) return
    S.loading = false
  } else if (side) side.then((changed) => changed && seq === goSeq && render())
  afterLoad(r)
  MORE.x.afterLoad(r)
  if (S.welcome && r.name === 'feed' && !S.err) {
    S.welcome = false
    S.wi = 0
    S.sheet = 'welcome'
  }
  popCheck(r)
  render()
}
async function refreshMe() {
  const r = await api('/api/me')
  Object.assign(S, { me: r.me, config: r.config, live: r.live, unread: r.unread, notices: r.notices || [], notice: r.notices?.[0]?.text || null, season: r.season || null, subs: r.subs || [] })
  lsSet('mb-config', JSON.stringify(r.config)) // 인터넷이 끊겨도 읽던 강의는 열 수 있게 (개인 정보는 들어 있지 않아요)
  if (S.ni >= S.notices.length) S.ni = 0
  return r
}

// ── 누르면 하는 일 ──
const reload = () => go()
const pickDefault = (v, d) => (v === undefined || v === '' ? d : v)
const ACT = {
  back: () => (history.length > 1 ? history.back() : (location.hash = '#/feed')),
  // 링크 나누기: # 없는 주소(/post/12)로 보내야 카카오톡 · 디스코드 미리보기에 그 쪽의 그림 · 제목이 떠요
  share: async (v) => {
    const url = `${location.origin}${v}`
    if (navigator.share && touchDev()) return navigator.share({ url }).catch(() => {})
    try {
      await navigator.clipboard.writeText(url)
      toast('링크를 복사했어요 · 메신저에 붙이면 미리보기가 떠요', 'ok')
    } catch {
      prompt('이 링크를 복사해 주세요', url)
    }
  },
  close: () => {
    S.sheet = null
    S.form.newCode = ''
    render()
  },
  retry: reload,
  pick: (v) => {
    const [path, ...rest] = v.split('|')
    let val = rest.join('|')
    if (path === 'form.keep') val = val === '1'
    setPath(S, path, val)
    render()
  },
  // 가입
  signupNext: async () => {
    const f = S.signup
    f.name = f.name.replace(/\s+/g, ' ').trim()
    if (!/^[가-힣a-zA-Z][가-힣a-zA-Z ]{0,18}[가-힣a-zA-Z]$/.test(f.name)) return toast('실명을 한글이나 영어로 2~20자 써 주세요')
    if (!/^[a-z0-9_]{4,20}$/.test(f.login.trim().toLowerCase())) return toast('아이디는 영어 소문자 · 숫자 · _ 로 4~20자예요')
    if (f.password.length < 8) return toast('비밀번호는 8자 이상이에요')
    if (f.password !== f.password2) return toast('비밀번호가 서로 달라요')
    if (!f.by || !f.bm) return toast('태어난 해와 달을 골라 주세요')
    if (ageFromBirth(f.by, f.bm) < 14) return (location.hash = '#/under14')
    f.login = f.login.trim().toLowerCase()
    f.step = 2
    const birth = `${f.by}-${f.bm}`
    if (f.tag && f.tagBirth === birth) return render() // 뒤로 갔다 와도 뽑아 둔 이름표 그대로
    f.tagBirth = birth
    f.kind = '동물'
    f.tag = null
    render()
    await ACT.signupDraw()
  },
  signupBack: () => {
    S.signup.step = 1
    render()
  },
  signupKind: async (k) => {
    if (k === '회사원' && ageFromBirth(S.signup.by, S.signup.bm) < 20) return toast('회사원 이름표는 만 20세 이상만 고를 수 있어요')
    S.signup.kind = k
    await ACT.signupDraw()
  },
  signupDraw: async () => {
    const f = S.signup
    const r = await api(`/api/names/draw?${new URLSearchParams({ kind: f.kind, birth: `${f.by}-${f.bm}` })}`)
    f.tag = r.tag
    render()
  },
  signupDo: async () => {
    const f = S.signup
    if (!f.agree) return toast('이용 규칙에 동의해 주세요')
    try {
      const r = await POST('/api/signup', { name: f.name, login: f.login, password: f.password, birth: `${f.by}-${f.bm}`, ...f.tag, agree: true })
      S.me = r.me
      Object.assign(f, { step: 3, recovery: r.recovery, name: '', password: '', password2: '' })
      render()
    } catch (e) {
      if (e.code === 'tagtaken') await ACT.signupDraw()
      if (e.code === 'taken' || e.code === 'name') f.step = 1
      render()
      toast(sayErr(e))
    }
  },
  copyCode: async (v) => {
    try {
      await navigator.clipboard.writeText(v)
      toast('복사했어요')
    } catch {
      toast('복사가 안 돼요. 직접 적어 두세요')
    }
  },
  signupDone: async () => {
    if (!S.signup.saved) return toast('복구 코드를 저장했는지 확인해 주세요')
    S.signup = { step: 1, name: '', login: '', password: '', password2: '', by: '', bm: '', kind: '동물', tag: null, agree: false, recovery: '', saved: false }
    await refreshMe()
    S.welcome = true // 처음 가입한 사람에게 세 장짜리 안내를 한 번
    location.hash = '#/feed'
  },
  login: async () => {
    const r = await POST('/api/login', S.login)
    S.me = r.me
    S.login.password = ''
    await refreshMe()
    location.hash = '#/feed'
  },
  logout: async () => {
    await POST('/api/logout')
    S.me = null
    S.data = {}
    await refreshMe().catch(() => {})
    location.hash = '#/feed'
  },
  recover: async () => {
    const r = await POST('/api/recover', S.rec)
    S.me = r.me
    S.rec = { login: '', code: '', password: '', done: r.recovery }
    render()
  },
  recoverDone: async () => {
    S.rec.done = ''
    await refreshMe()
    location.hash = '#/feed'
  },
  // 글
  more: async () => {
    const f = S.data.feed
    const t = S.data.topic
    const r = await api(`/api/feed?${new URLSearchParams({ before: f.next, ...(t === 'mine' ? { mine: 1 } : t === 'saved' ? { saved: 1 } : t ? { topic: t } : {}), ...(S.ftag ? { tag: S.ftag } : {}) })}`)
    f.posts.push(...r.posts)
    f.next = r.next
    render()
  },
  draftTopic: (t) => {
    S.draft.topic = t
    render()
  },
  post: async (mode, gok) => {
    const d = S.draft
    const m = typeof mode === 'string' ? mode : undefined
    const ok = gok === true || undefined
    const again = () => ACT.post(m, true)
    const fresh = () => {
      if (!d.id && !d.gid) LS.set(draftsKey(), drafts().filter((x) => x.did !== d.did))
      S.side = null
      S.draft = { topic: d.topic || '#공부', tag: '잡담', title: '', body: '' }
    }
    try {
      if (d.gid) {
        const g = await PUT(`/api/guest/posts/${d.gid}`, { topic: d.topic, tag: d.tag, title: d.title, body: d.body, password: d.password || '', groomOk: ok })
        if (g?.groom) return groomSheet(g, again)
        const id = d.gid
        fresh()
        toast('손님 글을 고쳤어요')
        return (location.hash = `#/post/${id}`)
      }
      if (d.id) {
        const g = await PUT(`/api/posts/${d.id}`, { topic: d.topic, tag: d.tag, title: d.title, body: d.body, groomOk: ok })
        if (g?.groom) return groomSheet(g, again)
        const id = d.id
        fresh()
        toast('이야기를 고쳤어요')
        return (location.hash = `#/post/${id}`)
      }
      const r = !S.me
        ? await POST('/api/guest/posts', { topic: d.topic, tag: d.tag, title: d.title, body: d.body, password: d.password || '', age: !!d.age, mode: m, groomOk: ok })
        : await POST('/api/posts', { topic: d.topic, tag: d.tag, title: d.title, body: d.body, meetId: d.meet?.id, poll: d.poll && m !== 'staff' ? { options: d.poll.options.map((x) => String(x || '').trim()).filter(Boolean), days: Number(d.poll.days) || 3 } : undefined, images: d.images?.length && m !== 'staff' ? d.images : undefined, imageAlts: d.images?.length && m !== 'staff' ? d.alts : undefined, mode: m, groomOk: ok })
      if (r.crisis) {
        S.sheet = 'hard'
        return render()
      }
      if (r.groom) return groomSheet(r, again)
      fresh()
      S.sheet = null
      if (r.sent === 'staff') {
        toast('운영진에게만 보냈어요 · 답은 알림으로 와요')
        return (location.hash = '#/feed')
      }
      if (r.held) {
        toast('손님 첫 글은 운영진이 보고 나서 보여요 · 조금만 기다려 주세요')
        return (location.hash = `#/feed/${encodeURIComponent(d.topic || '#공부')}`)
      }
      if (S.me && !d.id && !(d.images || []).length) undoToast('이야기를 올렸어요', unpost(r.id, { ...d })) // 사진이 붙은 글은 되돌리면 사진을 다시 붙일 수 없어서 빼요
      else toast(S.me ? '이야기를 올렸어요' : "손님 글을 올렸어요 · '지나가던 ○○'로 보여요")
      location.hash = `#/post/${r.id}`
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
  },
  postStaff: () => ACT.post('staff'),
  postAnyway: () => ACT.post('anyway'),
  comment: async (_, gok) => {
    const body = (S.form.comment || '').trim()
    if (!body) return toast('댓글을 써 주세요')
    let r
    try {
      r = await POST(`/api/posts/${S.data.post.post.id}/comments`, { body, parentId: S.reply || undefined, groomOk: gok === true || undefined })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    if (r?.groom) return groomSheet(r, () => ACT.comment(undefined, true))
    S.form.comment = ''
    const wasReply = !!S.reply
    S.reply = null
    S.data.post = await api(`/api/posts/${S.data.post.post.id}`)
    render()
    if (!wasReply) $('#main').scrollTop = $('#main').scrollHeight
    toast(wasReply ? '답글을 달았어요' : '댓글을 달았어요')
  },
  react: async (v) => {
    const [type, id, kind] = v.split('|')
    const r = await POST('/api/react', { type, id: Number(id), kind })
    if (type === 'post' && S.data.post?.post?.id === Number(id)) Object.assign(S.data.post.post, { reactions: r.counts, myReaction: r.mine })
    if (type === 'comment') Object.assign(S.data.post.comments.find((c) => c.id === Number(id)) || {}, { reactions: r.counts, myReaction: r.mine })
    if (type === 'answer') Object.assign(S.data.q.answers.find((a) => a.id === Number(id)) || {}, { reactions: r.counts, myReaction: r.mine })
    render()
  },
  // 커뮤니티: 말머리 거르기 · 목록/카드 · 이 주제에 글쓰기 · 고치기 · 답글 · 찾기 · 다시 봐 달라는 요청 · 공지 고정
  ftag: (v) => {
    S.ftag = v || ''
    reload()
  },
  view: (v) => {
    S.view = v === 'card' ? 'card' : 'list'
    lsSet('mb-view', S.view)
    render()
  },
  writeIn: (x) => {
    if (x) S.draft.topic = x
    S.draft.meet = null
    location.hash = '#/write'
  },
  editPost: () => {
    const p = S.data.post.post
    const mt = S.data.post.meet
    S.draft = { id: p.id, topic: p.topic, tag: p.tag || '잡담', title: p.title, body: p.body, meet: mt ? { id: mt.id, name: mt.name, locked: mt.locked } : null, hasPoll: !!S.data.post.poll, hasImages: !!p.images?.length }
    S.sheet = null
    location.hash = '#/write'
  },
  cmEditOpen: (id) => {
    S.form.cme = S.data.post.comments.find((x) => String(x.id) === String(id))?.body || ''
    S.arg = id
    S.sheet = 'cmEdit'
    render()
  },
  cmEditDo: async (_, gok) => {
    let r
    try {
      r = await PUT(`/api/comments/${S.arg}`, { body: S.form.cme || '', groomOk: gok === true || undefined })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    if (r?.groom) return groomSheet(r, () => ACT.cmEditDo(undefined, true))
    S.sheet = null
    S.data.post = await api(`/api/posts/${S.data.post.post.id}`)
    toast('댓글을 고쳤어요')
    render()
  },
  replyTo: (id) => {
    S.reply = Number(id)
    S.sheet = null
    render()
    $('#main').parentElement.querySelector('textarea[data-bind="form.comment"]')?.focus()
  },
  replyCancel: () => {
    S.reply = null
    render()
  },
  search: () => {
    const qq = (S.form.sq || '').replace(/\s+/g, ' ').trim()
    if (qq.length < 2) return toast('두 글자 이상 써 주세요')
    let recent = []
    try {
      recent = JSON.parse(lsGet('mb-sq')) || []
    } catch {}
    lsSet('mb-sq', JSON.stringify([qq, ...recent.filter((x) => x !== qq)].slice(0, 8)))
    S.stab = '전체'
    const to = `#/search/${encodeURIComponent(qq)}`
    location.hash === to ? reload() : (location.hash = to)
  },
  clearSearches: () => {
    lsDel('mb-sq')
    render()
  },
  stab: (v) => {
    S.stab = v
    render()
  },
  appealOpen: (v) => {
    S.arg = v
    S.form.appeal = ''
    S.sheet = 'appeal'
    render()
  },
  appealDo: async () => {
    const [type, id] = String(S.arg).split('|')
    await POST('/api/appeals', { type, id: id ? Number(id) : undefined, body: S.form.appeal || '' })
    S.sheet = null
    toast('요청을 보냈어요 · 운영진이 살펴보고 알림으로 알려 줘요')
    render()
  },
  pin: async (v) => {
    const [id, on] = v.split('|')
    await POST('/api/admin/pin', { id: Number(id), on: on === '1' })
    S.sheet = null
    toast(on === '1' ? '공지로 고정했어요 · 첫 화면 맨 위에 보여요' : '공지 고정을 풀었어요')
    reload()
  },
  openReport: (v) => {
    S.arg = v
    S.form.reason = null
    S.form.block = false
    S.sheet = 'report'
    render()
  },
  report: async () => {
    if (!S.form.reason) return toast('무엇이 문제인지 골라 주세요')
    const [type, id] = S.arg.split('|')
    const r = await POST('/api/report', { type, id: Number(id), reason: S.form.reason, block: !!S.form.block })
    S.sheet = null
    toast(r.blocked ? '신고를 보냈어요 · 이 사람은 이제 안 보여요' : S.form.block ? '신고를 보냈어요 · 손님 글은 차단 대신 운영진이 24시간 안에 봐요' : '신고를 보냈어요 · 운영진이 24시간 안에 봐요')
    if (r.blocked && S.route.name === 'room') {
      await chatLoad().catch(() => {})
      render()
    } else if (r.blocked) location.hash = '#/feed'
    else render()
  },
  block: async (id) => {
    await POST('/api/block', { userId: Number(id) })
    S.sheet = null
    toast('이제 이 사람 글 · 댓글이 안 보여요 · 상대는 몰라요')
    location.hash = '#/feed'
  },
  unblock: async (id) => {
    await DEL(`/api/block/${id}`)
    await reload()
    undoToast('다시 보이게 했어요', async () => {
      await POST('/api/block', { userId: Number(id) })
      reload()
    })
  },
  delPost: async (id) => {
    await DEL(`/api/posts/${id}`)
    S.sheet = null
    toast('글을 지웠어요')
    location.hash = '#/feed'
  },
  delComment: async (id) => {
    await DEL(`/api/comments/${id}`)
    S.sheet = null
    S.data.post = await api(`/api/posts/${S.data.post.post.id}`)
    render()
  },
  answer: async () => {
    const body = (S.form.answer || '').trim()
    if (!body) return toast('답을 한 줄 써 주세요')
    try {
      await POST('/api/answers', { body })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    S.form.answer = ''
    S.side = null
    toast('답을 남겼어요')
    reload()
  },
  delAnswer: async (id) => {
    await DEL(`/api/answers/${id}`)
    toast('답을 지웠어요 · 오늘 다시 답할 수 있어요')
    reload()
  },
  // 공부방
  subject: (s) => {
    S.subject = s
    render()
  },
  startStudy: async (room) => {
    S.breakUntil = 0
    S.stillOk = Date.now()
    const was = S.data.study?.active
    S.data.study = await POST('/api/study/start', { subject: S.subject, room })
    S.data.studyAt = Date.now()
    if (!was) S.focusAt = Date.now()
    if (location.hash === `#/room/${room}`) {
      render()
      refreshRoom()
    } else location.hash = `#/room/${room}`
  },
  switchSubject: async (s) => {
    const st = S.data.study
    if (!st?.active || st.active.subject === s) return
    const before = todaySec()
    S.subject = s
    S.data.study = await POST('/api/study/start', { subject: s, room: st.active.room })
    S.data.studyAt = Date.now() - (before - S.data.study.today.total * 60) * 1000 // 오늘 시간이 튀지 않게 이어 붙여요
    render()
    refreshRoom()
  },
  stopStudy: async (at) => {
    S.focusAt = 0
    S.data.study = await POST('/api/study/stop', typeof at === 'number' ? { at } : {})
    S.data.studyAt = Date.now()
    S.sheet = null
    toast(`오늘 ${hm(S.data.study.today.total)} 공부했어요`)
    location.hash = '#/study'
  },
  pause: async () => {
    S.data.study = await POST('/api/study/stop')
    S.data.studyAt = Date.now()
    S.breakUntil = Date.now() + 300_000
    S.focusAt = 0
    render()
  },
  stillYes: () => {
    S.stillOk = Date.now()
    S.sheet = null
    render()
  },
  stillNo: () => ACT.stopStudy(S.stillAt),
  logView: (v) => {
    S.logView = v
    render()
  },
  addDday: async () => {
    setStudy(await POST('/api/ddays', { title: S.form.dtitle || '', day: S.form.dday || '' }))
    S.form.dtitle = ''
    S.form.dday = ''
    S.sheet = null
    render()
  },
  delDday: async (id) => {
    const d = S.data.study.ddays.find((x) => x.id === Number(id))
    setStudy(await DEL(`/api/ddays/${id}`))
    render()
    if (d) undoToast(`'${d.title}' D‑day 를 지웠어요`, async () => {
      setStudy(await POST('/api/ddays', { title: d.title, day: d.day }))
      render()
    })
  },
  addTodo: async () => {
    setStudy(await POST('/api/todos', { text: S.form.todo || '', subject: S.form.tsubj || undefined, minutes: S.form.tmin ? Number(S.form.tmin) : undefined }))
    S.form.todo = ''
    S.sheet = null
    render()
  },
  toggleTodo: async (id) => {
    setStudy(await POST(`/api/todos/${id}/toggle`))
    render()
  },
  delTodo: async (id) => {
    const t = S.data.study.todos.find((x) => x.id === Number(id))
    setStudy(await DEL(`/api/todos/${id}`))
    render()
    if (t) undoToast('할 일을 지웠어요', async () => {
      setStudy(await POST('/api/todos', { text: t.text, subject: t.subject || undefined, minutes: t.minutes || undefined }))
      const back = S.data.study.todos.at(-1)
      if (t.done && back) setStudy(await POST(`/api/todos/${back.id}/toggle`))
      render()
    })
  },
  clearStudy: async () => {
    setStudy(await POST('/api/study/clear'))
    S.sheet = null
    toast('공부 기록을 지웠어요')
    render()
  },
  // 에듀
  focus: () => ACT.efocus(),
  quiz: (v) => {
    const i = v.lastIndexOf('|')
    const key = v.slice(0, i)
    if (S.quiz[key] !== undefined) return
    const pick = Number(v.slice(i + 1))
    S.quiz[key] = pick
    // 오답 노트: 틀린 문제는 이 기기에 모아 두고, 맞히면 빼요
    const L = S.data.lesson
    const [lid, bi] = key.split(':')
    const b = L && S.route.name === 'lesson' && String(L.lesson.id) === lid ? L.lesson.blocks[Number(bi)] : null
    if (b?.t === 'quiz') {
      const W = LS.get('mb-wrong', {})
      if (pick !== b.answer) W[key] = { q: b.q, options: b.options, answer: b.answer, why: b.why || '', pick, lid: L.lesson.id, lesson: L.lesson.title, course: L.course.title, subject: L.course.subject, at: Date.now() }
      else delete W[key]
      LS.set('mb-wrong', W)
      if (pick !== b.answer) toast('틀린 문제는 오답 노트에 모아 둬요')
    }
    render()
  },
  lqAsk: async () => {
    const body = (S.form.lq || '').trim()
    if (!body) return toast('질문을 써 주세요')
    try {
      await POST(`/api/lessons/${S.data.lesson.lesson.id}/questions`, { body })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    S.form.lq = ''
    toast('질문을 남겼어요 · 강의자에게 알렸어요')
    reload()
  },
  lqReply: async () => {
    const body = (S.form.lqr || '').trim()
    if (!body) return toast('답을 써 주세요')
    await POST(`/api/lqs/${S.arg}/reply`, { body })
    S.form.lqr = ''
    toast('답을 남겼어요 · 질문한 사람에게 알렸어요')
    reload()
  },
  lqDel: async (id) => {
    await DEL(`/api/lqs/${id}`)
    toast('질문을 지웠어요')
    reload()
  },
  copyReport: async () => {
    await POST('/api/report', { type: 'lesson', id: S.data.lesson.lesson.id, reason: S.config.reasons[5] })
    S.sheet = null
    toast('저작권 신고를 받았어요 · 강의를 잠시 숨기고 운영진이 확인해요')
    location.hash = '#/edu'
  },
  applyLecture: async () => {
    await POST('/api/lecturer/apply', S.apply)
    S.apply = { topic: '', level: S.config.levels[0], sample: '', source: false, safe: false }
    toast('신청을 보냈어요 · 운영진이 확인하면 알림으로 알려 줘요')
    reload()
  },
  courseSave: async () => {
    const r = await POST('/api/courses', S.cform)
    toast(S.cform.id ? '강의 정보를 저장했어요' : '강의를 만들었어요 · 첫 강을 써 봐요')
    S.cform = null
    location.hash === `#/lecture/${r.id}` ? reload() : (location.hash = `#/lecture/${r.id}`)
  },
  courseDel: async () => {
    await DEL(`/api/courses/${S.data.ce.course.id}`)
    S.cform = null
    toast('강의를 지웠어요')
    location.hash = '#/lecture'
  },
  edAdd: (k) => {
    S.ed.blocks.push(k === 'quiz' ? { t: k, q: '', options: ['', ''], answer: 0, why: '' } : k === 'code' ? { t: k, name: '', code: '' } : { t: k, text: '' })
    S.ed.focus = S.ed.blocks.length - 1 // 작업대: 새 블록이 있는 장을 미리 보기에
    S.ed.pvk = undefined
    render()
  },
  edMove: (v) => {
    const [i, d] = v.split('|').map(Number)
    const b = S.ed.blocks
    if (i + d < 0 || i + d >= b.length) return
    ;[b[i], b[i + d]] = [b[i + d], b[i]]
    S.ed.focus = S.ed.focus === i ? i + d : S.ed.focus === i + d ? i : S.ed.focus // 고치던 블록을 따라가요
    S.ed.pvk = undefined
    render()
    // 작업대: 키보드 초점도 옮긴 블록의 같은 단추로 (그대로 두면 같은 자리에 온 다른 블록의 단추에 남아요) · 끝에 닿아 막히면 반대 단추로
    const at = document.querySelector(`.lw .lblk[data-i="${i + d}"]`)
    ;(at?.querySelector(`[data-act=edMove][data-v="${i + d}|${d}"]:not([aria-disabled])`) || at?.querySelector('[data-act=edMove]:not([aria-disabled])'))?.focus({ preventScroll: true })
  },
  edDel: (i) => {
    S.ed.blocks.splice(Number(i), 1)
    const f = S.ed.focus
    S.ed.focus = f == null || f === Number(i) ? undefined : f > Number(i) ? f - 1 : f
    S.ed.pvk = undefined
    render()
  },
  // 작업대 (1안): 한 칸일 때 쓰기 ↔ 미리 보기 · 미리 보기 기기 · 미리 보기 장 넘기기 · 새 강의 칸으로
  lwMode: (v) => {
    S.ed.preview = !!v
    render()
  },
  lwPvDev: (v) => {
    S.lwpv = v
    lwLive(true)
  },
  pvStep: (d) => {
    S.ed.pvk = Math.max(0, Math.min((S.ed.pvShown ?? 0) + Number(d), stepsOf(S.ed.blocks).length - 1))
    lwLive(true)
  },
  pvTo: (i) => {
    S.ed.pvk = Number(i)
    lwLive(true)
  },
  lwNew: () => {
    const el = $('#lwnt')
    el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    el?.focus({ preventScroll: true })
  },
  edAns: (v) => {
    const [i, k] = v.split('|').map(Number)
    S.ed.blocks[i].answer = k
    render()
  },
  edOptAdd: (i) => {
    const o = S.ed.blocks[Number(i)].options
    if (o.length < 5) o.push('')
    render()
  },
  edOptDel: (v) => {
    const [i, k] = v.split('|').map(Number)
    const b = S.ed.blocks[i]
    if (b.options.length <= 2) return toast('보기는 2개부터예요')
    b.options.splice(k, 1)
    if (b.answer >= b.options.length) b.answer = 0
    render()
  },
  edPreview: () => {
    S.ed.preview = !S.ed.preview
    render()
  },
  edSave: async (open) => {
    const e = S.ed
    try {
      const r = await POST('/api/lessons', { courseId: e.courseId, id: e.id || undefined, title: e.title, blocks: e.blocks, open: open === '1' })
      // 작업대(PC · 태블릿): 임시 저장은 그 자리에 머물고 위 줄에 '임시 저장됨 · 시각' (휴대폰은 예전처럼 강의 정보로)
      if (open !== '1' && lwWide()) {
        Object.assign(e, { id: r.id, key: `${e.courseId}/${r.id}`, open: false, savedAt: Date.now() })
        S.edDirty = false
        toast('임시 저장했어요 · 나에게만 보여요')
        const to = `#/lecture/${e.courseId}/${r.id}`
        return location.hash === to ? reload() : (location.hash = to)
      }
      S.ed = null
      toast(open === '1' ? '강을 올렸어요 · 에듀에 보여요' : '임시 저장했어요 · 나에게만 보여요')
      location.hash = open === '1' ? `#/lesson/${r.id}` : `#/lecture/${e.courseId}`
    } catch (err) {
      if (err.code === 'check') {
        S.form.found = err.data.found
        S.sheet = 'check'
        return render()
      }
      throw err
    }
  },
  lessonDel: async () => {
    const cid = S.ed.courseId
    await DEL(`/api/lessons/${S.ed.id}`)
    S.ed = null
    toast('강을 지웠어요')
    location.hash = `#/lecture/${cid}`
  },
  // 설정
  theme: (v) => {
    S.theme = v
    lsSet('mb-theme', v)
    render()
  },
  themeFlip: () => ACT.theme(night() ? 'light' : 'night'),
  renameOpen: async () => {
    S.form.rkind = S.me.tag.kind === '회사원' && S.me.age < 20 ? '동물' : S.me.tag.kind
    S.form.rtag = null
    S.sheet = 'rename'
    render()
    await ACT.renameDraw()
  },
  renameKind: async (k) => {
    if (k === '회사원' && S.me.age < 20) return toast('회사원 이름표는 만 20세 이상만 고를 수 있어요')
    S.form.rkind = k
    await ACT.renameDraw()
  },
  renameDraw: async () => {
    S.form.rtag = (await api(`/api/me/name/draw?kind=${encodeURIComponent(S.form.rkind)}`)).tag
    render()
  },
  renameDo: async () => {
    const r = await POST('/api/me/name', S.form.rtag)
    S.me = r.me
    S.sheet = null
    toast(`이제 ${josa(S.me.name, '이에요', '예요')}`)
    render()
  },
  changePw: async () => {
    await POST('/api/me/password', { current: S.form.pw0 || '', password: S.form.pw1 || '' })
    S.form.pw0 = S.form.pw1 = ''
    S.sheet = null
    toast('비밀번호를 바꿨어요')
    render()
  },
  newCode: async () => {
    S.form.newCode = (await POST('/api/me/recovery', { password: S.form.pw0 || '' })).recovery
    S.form.pw0 = ''
    render()
  },
  leave: async () => {
    await POST('/api/me/leave', { password: S.form.pw0 || '', keep: S.form.keep !== false })
    S.me = null
    S.data = {}
    S.sheet = null
    toast('그동안 고마웠어요')
    location.hash = '#/feed'
  },
  // 운영실
  repStatus: (v) => {
    S.repStatus = v
    reload()
  },
  memberFilter: (v) => {
    S.memberFilter = v
    reload()
  },
  aSearch: reload,
  // 운영실 회원: 100명씩 이어 받아요
  memMore: async () => {
    const d = S.data.mem
    const r = await api(`/api/admin/members?${new URLSearchParams({ q: S.form.q || '', filter: S.memberFilter, before: d.next })}`)
    S.data.mem = { ...r, list: [...d.list, ...r.list] }
    render()
  },
  aHide: async () => {
    const [type, id] = S.arg.split('|')
    await POST('/api/admin/hide', { type, id: Number(id), reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('숨겼어요 · 쓴 사람과 신고한 사람에게 알렸어요')
    reload()
  },
  aRestore: async (v) => {
    const [type, id] = v.split('|')
    await POST('/api/admin/restore', { type, id: Number(id) })
    toast('다시 보이게 했어요')
    reload()
  },
  aDismiss: async (v) => {
    const [type, id] = v.split('|')
    await POST('/api/admin/dismiss', { type, id: Number(id) })
    toast('신고를 닫았어요 · 신고한 사람에게 알렸어요')
    reload()
  },
  aWarn: async () => {
    await POST('/api/admin/warn', { userId: Number(S.arg), reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('경고를 남겼어요')
    reload()
  },
  aSuspend: async () => {
    await POST('/api/admin/actions', { userId: Number(S.arg), kind: 'suspend', days: Number(pickDefault(S.form.days, 7)), reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('확인 요청을 보냈어요 · 다른 운영진이 확인하면 적용돼요')
    reload()
  },
  aBan: async () => {
    await POST('/api/admin/actions', { userId: Number(S.arg), kind: 'ban', reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('확인 요청을 보냈어요')
    reload()
  },
  aConfirm: async (id) => {
    await POST(`/api/admin/actions/${id}/confirm`)
    toast('확인했어요 · 적용됐어요')
    reload()
  },
  aCancel: async (id) => {
    await POST(`/api/admin/actions/${id}/cancel`)
    toast('요청을 취소했어요')
    reload()
  },
  aLift: async (id) => {
    await POST('/api/admin/lift', { userId: Number(id) })
    toast('막기를 풀었어요')
    reload()
  },
  aRename: async (id) => {
    const r = await POST(`/api/admin/members/${id}/rename`)
    toast(`새 이름표: ${r.name}`)
    reload()
  },
  aRole: async (v) => {
    const [id, role, guardian] = v.split('|')
    await POST(`/api/admin/members/${id}/role`, { role, guardian: guardian === '1' })
    toast('권한을 바꿨어요')
    reload()
  },
  aHelp: async (id) => {
    await POST('/api/admin/help', { userId: Number(id) })
    toast('1388 안내를 보냈어요')
  },
  aFlagOk: async (id) => {
    await POST('/api/admin/flag-ok', { id: Number(id) })
    toast('살펴봤어요로 표시했어요')
    reload()
  },
  aMsgDone: async (id) => {
    await POST(`/api/admin/messages/${id}/done`)
    toast('처리 끝으로 표시했어요')
    reload()
  },
  aMsgReply: async () => {
    const text = (S.form.mreply || '').trim()
    if (!text) return toast('답을 적어 주세요')
    await POST(`/api/admin/messages/${encodeURIComponent(S.arg)}/reply`, { text })
    S.form.mreply = ''
    S.sheet = null
    toast('답을 보냈어요 · 보낸 사람의 알림으로 갔어요')
    reload()
  },
  aIpReq: async () => {
    const [type, id] = S.arg.split('|')
    await POST('/api/admin/ip', { type, id: Number(id), reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('확인 요청을 보냈어요 · 다른 운영진이 확인하면 30분 열려요')
    reload()
  },
  aIpApprove: async (id) => {
    await POST(`/api/admin/ip/${id}/approve`)
    toast('확인했어요 · 요청한 사람에게 30분 열려요')
    reload()
  },
  aIpView: async (id) => {
    const r = await api(`/api/admin/ip/${id}`)
    S.form.ip = { ...(S.form.ip || {}), [id]: r.value }
    render()
  },
  aQuestion: async () => {
    await POST('/api/admin/questions', { day: S.arg, id: S.form.qid ? Number(S.form.qid) : undefined, text: S.form.qtext || undefined })
    S.form.qid = ''
    S.form.qtext = ''
    S.sheet = null
    toast('질문을 예약했어요')
    reload()
  },
  aNotice: async () => {
    await POST('/api/admin/notice', { text: S.form.notice || '', from: S.form.nfrom || undefined, until: S.form.nuntil || undefined })
    S.form.notice = S.form.nfrom = S.form.nuntil = ''
    toast('공지를 걸었어요')
    reload()
  },
  aNoticeDel: async (id) => {
    await DEL(`/api/admin/notice/${id}`)
    toast('공지를 내렸어요')
    reload()
  },
  aSeason: async () => {
    const s = S.season || {}
    await POST('/api/admin/season', { name: S.form.sname ?? s.name ?? '', until: S.form.suntil ?? s.until ?? '', goal: Number(S.form.sgoal ?? s.goal ?? 0) })
    toast(S.season ? '시즌을 고쳤어요' : '시즌을 열었어요')
    S.form.sname = S.form.suntil = S.form.sgoal = undefined
    reload()
  },
  aSeasonOff: async () => {
    await DEL('/api/admin/season')
    S.form.sname = S.form.suntil = S.form.sgoal = undefined
    toast('시즌을 끝냈어요')
    reload()
  },
  savePost: async () => {
    const p = S.data.post
    const r = p.saved ? await DEL(`/api/posts/${p.post.id}/save`) : await POST(`/api/posts/${p.post.id}/save`)
    p.saved = r.saved
    render()
    if (r.saved) toast("저장했어요 · '나 → 저장한 글'에서 봐요")
    else undoToast('저장을 뺐어요', async () => {
      p.saved = (await POST(`/api/posts/${p.post.id}/save`)).saved
      render()
    })
  },
  subToggle: async (topic) => {
    const on = !S.data.feed?.sub
    await POST('/api/topics/sub', { topic, on })
    if (S.data.feed) S.data.feed.sub = on
    await refreshMe()
    render()
    if (on) toast(`${topic} 구독 · 새 글 수가 내 책상에 보여요`)
    else undoToast(`${topic} 구독을 껐어요`, async () => {
      await POST('/api/topics/sub', { topic, on: true })
      if (S.data.feed) S.data.feed.sub = true
      await refreshMe()
      render()
    })
  },
  groomGo: async () => {
    const again = S.groomAgain
    S.groomAgain = null
    S.sheet = null
    render()
    await again?.()
  },
  draftOpen: (did) => {
    const x = drafts().find((d) => d.did === did)
    if (!x) return
    S.draft = { ...x, restored: true }
    S.sheet = null
    location.hash === '#/write' ? render() : (location.hash = '#/write')
  },
  draftDel: (did) => {
    LS.set(draftsKey(), drafts().filter((d) => d.did !== did))
    if (S.draft.did === did) S.draft = blankDraft()
    render()
  },
  draftNew: () => {
    S.draft = blankDraft()
    S.sheet = null
    location.hash === '#/write' ? render() : (location.hash = '#/write')
  },
  welNext: () => {
    if ((S.wi || 0) >= 2) return ACT.close()
    S.wi = (S.wi || 0) + 1
    render()
  },
  lbOpen: (i) => {
    S.lb = Number(i) || 0
    S.sheet = 'lightbox'
    render()
  },
  lbGo: (d) => {
    const n = S.data.post?.post?.images?.length || 0
    if (n < 2) return
    S.lb = ((S.lb || 0) + Number(d) + n) % n
    render()
  },
  mfaSetup: async () => {
    const password = S.form.mpw || ''
    S.form.mpw = ''
    S.data.mfaNew = await POST('/api/admin/2fa/setup', { password })
    render()
  },
  mfaVerify: async () => {
    const code = String(S.form.otp || '').replace(/\D/g, '')
    if (code.length !== 6) return toast('6자리 숫자를 넣어 주세요')
    await POST('/api/admin/2fa/verify', { code })
    S.form.otp = ''
    S.data.mfaNew = null
    toast('확인했어요 · 이 기기에서 12시간 동안 운영실이 열려요')
    const back = S.mfaBack && S.mfaBack !== '#/admin/mfa' ? S.mfaBack : '#/admin'
    S.mfaBack = null
    location.hash = back
  },
  aMfaReset: async (id) => {
    await POST(`/api/admin/members/${id}/2fa`)
    S.sheet = null
    toast('OTP 연결을 지웠어요 · 다음에 운영실에 들어갈 때 다시 연결해요')
    reload()
  },
  lawAdd: async () => {
    const f = S.form
    await POST('/api/admin/law', { agency: f.lagency || '', docNo: f.ldoc || '', receivedOn: f.lday || today(), kind: f.lkind || '', scope: f.lscope || '', target: f.ltarget || '', note: f.lnote || '' })
    for (const k of ['lagency', 'ldoc', 'lday', 'lkind', 'lscope', 'ltarget', 'lnote']) f[k] = ''
    toast('적었어요 · 다른 운영진 한 사람이 확인해야 내보내요')
    reload()
  },
  lawDo: async () => {
    const [id, d] = String(S.arg).split('|')
    await POST(`/api/admin/law/${id}`, { do: d, memo: S.form.lmemo || '' })
    S.form.lmemo = ''
    S.sheet = null
    toast({ ok: '확인했어요', sent: '내보낸 것을 적었어요', no: '거절로 닫았어요' }[d])
    reload()
  },
  wRule: (id) => {
    const o = (S.form.woff ||= [])
    const i = o.indexOf(id)
    if (i >= 0) o.splice(i, 1)
    else o.push(id)
    render()
  },
  wAdd: () => {
    const w = String(S.form.wnew || '').replace(/\s+/g, ' ').trim()
    if (w.length < 2 || w.length > 20) return toast('낱말은 2~20자예요')
    const e = (S.form.wextra ||= [])
    if (!e.includes(w)) e.push(w)
    S.form.wnew = ''
    render()
  },
  wDel: (i) => {
    S.form.wextra.splice(Number(i), 1)
    render()
  },
  wSave: async () => {
    await POST('/api/admin/groom', { off: S.form.woff || [], extra: S.form.wextra || [] })
    toast('낱말 규칙을 저장했어요 · 바로 쓰여요')
    reload()
  },
  wTest: async () => {
    const t = String(S.form.wtest || '').trim()
    if (!t) return toast('시험할 문장을 넣어 주세요')
    S.data.wtest = (await POST('/api/admin/groom/test', { text: t })).hit
    render()
  },
  repPick: (k) => {
    S.pick ||= {}
    if (S.pick[k]) delete S.pick[k]
    else S.pick[k] = true
    render()
  },
  repPickAll: () => {
    S.pick = Object.fromEntries(S.data.reps.list.filter((r) => r.priority > 0).map((r) => [`${r.type}:${r.target}`, true]))
    render()
  },
  repPickWhy: (p) => {
    S.pick ||= {}
    for (const r of S.data.reps.list) if (r.priority === Number(p)) S.pick[`${r.type}:${r.target}`] = true
    render()
  },
  repPickNone: () => {
    S.pick = {}
    render()
  },
  repBulk: async (action) => {
    const items = Object.keys(S.pick || {}).map((k) => ({ type: k.split(':')[0], id: Number(k.split(':')[1]) }))
    if (!items.length) return toast('처리할 신고를 골라 주세요')
    const r = await POST('/api/admin/reports/bulk', { items, action, reason: action === 'hide' ? S.form.why || '' : undefined })
    S.pick = {}
    S.sheet = null
    S.form.why = ''
    toast(`${r.done}개를 ${action === 'hide' ? '숨겼어요' : "'문제 없음'으로 닫았어요"}`)
    reload()
  },
  docT: (i) => {
    const s = S.docOpen?.s
    if (!s) return
    const n = Number(i)
    if (s.has(n)) s.delete(n)
    else s.add(n)
    render()
  },
  docAll: () => {
    const s = S.docOpen?.s
    if (!s) return
    const n = DOCS(S.config)[S.docOpen.k].sections.length
    if (s.size === n) s.clear()
    else for (let i = 0; i < n; i++) s.add(i)
    render()
  },
  docJump: (i) => document.getElementById(`dsec${i}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
  aDocs: async () => {
    const y = S.data.sys.docs
    await POST('/api/admin/docs', { terms: String(S.form.dterms ?? y.terms).trim(), privacy: String(S.form.dprivacy ?? y.privacy).trim() })
    S.form.dterms = S.form.dprivacy = undefined
    await refreshMe()
    toast('문서 주소를 저장했어요')
    reload()
  },
  aEduOk: async (id) => {
    await POST(`/api/admin/edu/apps/${id}`, { ok: true })
    toast('강의자로 인정했어요 · 알림을 보냈어요')
    reload()
  },
  aEduNo: async () => {
    await POST(`/api/admin/edu/apps/${S.arg}`, { ok: false, reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('거절했어요 · 이유를 알렸어요')
    reload()
  },
  aEduOff: async () => {
    await POST('/api/admin/edu/revoke', { userId: Number(S.arg), reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('강의자 인정을 거뒀어요')
    reload()
  },
  aEduQ: async () => {
    const r = await POST('/api/admin/edu/questions', { on: !S.data.aedu.askOn })
    S.data.aedu.askOn = r.askOn
    toast(r.askOn ? '강의 질문을 받아요' : '강의 질문을 껐어요')
    render()
  },
  aAppealOk: async (id) => {
    const ap = S.data.appeals?.list.find((x) => String(x.id) === String(id))
    await POST(`/api/admin/appeals/${id}`, { ok: true })
    toast(ap?.kind === 'delete' ? '지웠어요' : '받아들였어요 · 요청한 사람에게 알렸어요')
    reload()
  },
  aAppealNo: async () => {
    await POST(`/api/admin/appeals/${S.arg}`, { ok: false, reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('그대로 두기로 했어요 · 이유를 알렸어요')
    reload()
  },
  // 글 꾸미기 · 투표 · 사진 · 한 장씩
  fmt: (i) => {
    const ta = bodyTa()
    if (ta) fmtApply(ta, FMT[Number(i)])
  },
  mdPreview: () => {
    S.draft.preview = !S.draft.preview
    render()
  },
  slashPick: (k) => {
    const ta = bodyTa()
    const sl = S.slash
    if (!ta || !sl) return
    const f = sl.items[Number(k)]
    ta.parentElement.querySelector('.slash')?.remove()
    S.slash = null
    const v = ta.value
    ta.value = v.slice(0, sl.at) + v.slice(sl.at + 1 + sl.q.length)
    S.draft.body = ta.value
    ta.focus()
    ta.setSelectionRange(sl.at, sl.at)
    if (!f) return
    if (f.go === 'pollOn') return ACT.pollOn()
    if (f.go === 'img') return document.querySelector('[data-upload]')?.click()
    fmtApply(ta, f)
  },
  pollOn: () => {
    S.draft.poll = { options: ['', ''], days: '3' }
    render()
  },
  pollOff: () => {
    S.draft.poll = null
    render()
  },
  pollAdd: () => {
    if (S.draft.poll.options.length < 4) S.draft.poll.options.push('')
    render()
  },
  pollDel: (i) => {
    S.draft.poll.options.splice(Number(i), 1)
    render()
  },
  imgDel: (i) => {
    S.draft.images.splice(Number(i), 1)
    render()
  },
  draftUnmeet: () => {
    S.draft.meet = null
    render()
  },
  vote: async (v) => {
    const [pid, ch] = v.split('|').map(Number)
    S.data.post.poll = await POST(`/api/posts/${pid}/vote`, { choice: ch })
    render()
  },
  swGo: (n) => {
    const el = document.querySelector('[data-swipe]')
    if (el) el.scrollBy({ left: Number(n) * el.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  },
  qSuggest: async () => {
    const text = (S.form.qs || '').trim()
    if (text.length < 5) return toast('질문을 5자 이상 써 주세요')
    try {
      await POST('/api/questions/suggest', { text })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    S.form.qs = ''
    S.sheet = null
    toast('제안을 보냈어요 · 운영진이 고르면 알려 줘요')
    render()
  },
  // 손님 글
  gComment: async (_, gok) => {
    const body = (S.form.comment || '').trim()
    if (!body) return toast('댓글을 써 주세요')
    let r
    try {
      r = await POST('/api/guest/comments', { postId: S.data.post.post.id, body, parentId: S.reply || undefined, password: S.form.gpw || '', age: !!S.form.gage, groomOk: gok === true || undefined })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    if (r?.groom) return groomSheet(r, () => ACT.gComment(undefined, true))
    S.form.comment = ''
    S.reply = null
    S.data.post = await api(`/api/posts/${S.data.post.post.id}`)
    render()
    toast("손님 댓글을 달았어요 · '지나가던 ○○'로 보여요")
  },
  gEditPost: () => {
    const p = S.data.post.post
    S.draft = { gid: p.id, topic: p.topic, tag: p.tag || '잡담', title: p.title, body: p.body, password: '' }
    S.sheet = null
    location.hash = '#/write'
  },
  gCmOpen: (id) => {
    S.arg = id
    S.form.cme = S.data.post.comments.find((x) => String(x.id) === String(id))?.body || ''
    S.form.gpw2 = ''
    S.sheet = 'gCmEdit'
    render()
  },
  gCmDo: async (_, gok) => {
    let r
    try {
      r = await PUT(`/api/guest/comments/${S.arg}`, { body: S.form.cme || '', password: S.form.gpw2 || '', groomOk: gok === true || undefined })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    if (r?.groom) return groomSheet(r, () => ACT.gCmDo(undefined, true))
    S.sheet = null
    S.data.post = await api(`/api/posts/${S.data.post.post.id}`)
    toast('댓글을 고쳤어요')
    render()
  },
  gDelOpen: (v) => {
    S.arg = v
    S.form.gpw2 = ''
    S.form.why = ''
    S.sheet = 'gDel'
    render()
  },
  gDelDo: async () => {
    const [type, id] = String(S.arg).split('|')
    await POST('/api/guest/delete', { type, id: Number(id), password: S.form.gpw2 || '', reason: S.form.why || '' })
    S.sheet = null
    toast('요청했어요 · 운영진이 하루 안에 봐요')
    render()
  },
  // 모임
  meetCreate: async () => {
    const name = (S.form.mname || '').trim()
    if (name.length < 2) return toast('모임 이름을 2자 이상 써 주세요')
    const r = await POST('/api/meets', { name, intro: S.form.mintro2 || '', locked: !!S.form.mlocked, study: !!S.form.mstudy2, adult: !!S.form.madult })
    Object.assign(S.form, { mname: '', mintro2: '', mlocked: false, mstudy2: false, madult: false })
    S.sheet = null
    if (r.wait) {
      toast('만들기 신청을 보냈어요 · 운영진이 확인하면 열려요')
      return location.hash === '#/meets' ? reload() : (location.hash = '#/meets')
    }
    S.side = null
    toast('모임을 열었어요')
    location.hash = `#/meet/${r.id}`
  },
  meetJoin: async () => {
    const r = await POST(`/api/meets/${S.data.meet.meet.id}/join`, {})
    S.side = null
    toast(r.status === 'ok' ? '모임에 들어왔어요' : '들어가기 신청을 보냈어요')
    reload()
  },
  meetCode: async () => {
    const code = (S.form.mcode || '').trim()
    if (!code) return toast('초대 코드를 넣어 주세요')
    await POST(`/api/meets/${S.data.meet.meet.id}/join`, { code })
    S.form.mcode = ''
    S.side = null
    toast('모임에 들어왔어요')
    reload()
  },
  meetAskDo: async () => {
    await POST(`/api/meets/${S.data.meet.meet.id}/join`, { note: S.form.mnote || '' })
    S.form.mnote = ''
    S.sheet = null
    toast('들어가기 신청을 보냈어요 · 대표가 확인하면 알려 줘요')
    reload()
  },
  meetLeaveDo: async () => {
    await POST(`/api/meets/${S.data.meet.meet.id}/leave`)
    S.sheet = null
    S.side = null
    toast('모임에서 나왔어요')
    reload()
  },
  meetDo: async (v) => {
    const [action, uid] = v.split('|')
    const id = S.data.meet.meet.id
    await POST(`/api/meets/${id}/manage`, { action, userId: Number(uid) })
    S.sheet = null
    toast({ approve: '들여보냈어요 · 알림으로 알려 줬어요', reject: '신청을 거절했어요', sub: '부대표로 정했어요', unsub: '부대표에서 뺐어요', leader: '대표를 넘겼어요' }[action] || '했어요')
    if (action === 'leader') location.hash = `#/meet/${id}`
    else reload()
  },
  meetSave: async () => {
    const m = S.data.meet.meet
    await POST(`/api/meets/${m.id}/manage`, { action: 'settings', intro: S.form.mintro ?? m.intro, study: S.form.mstudy ?? m.study, goal: Math.round(Number(S.form.mgoal ?? m.goalMins / 60) * 60) || 0 })
    toast('저장했어요')
    reload()
  },
  meetNewCode: async () => {
    const m = S.data.meet.meet
    await POST(`/api/meets/${m.id}/manage`, { action: 'settings', intro: m.intro, study: m.study, newCode: true })
    toast('새 초대 코드를 만들었어요 · 예전 코드는 이제 못 써요')
    reload()
  },
  meetWrite: () => {
    const m = S.data.meet.meet
    S.draft.meet = { id: m.id, name: m.name, locked: m.locked }
    location.hash = '#/write'
  },
  meetMore: async () => {
    const d = S.data.meet
    const r = await api(`/api/meets/${d.meet.id}?${new URLSearchParams({ before: d.next })}`)
    d.posts.push(...r.posts)
    d.next = r.next
    render()
  },
  meetHideDo: async () => {
    const mt = S.data.post.meet
    const pass = !!S.form.mpass
    await POST(`/api/meets/${mt.id}/manage`, { action: 'hide', postId: Number(S.arg), reason: S.form.why || '', pass })
    S.sheet = null
    S.form.mpass = false
    toast(pass ? '숨기고 운영진에게 넘겼어요' : '모임에서 숨겼어요 · 쓴 사람에게 알렸어요')
    location.hash = `#/meet/${mt.id}`
  },
  meetNotice: async (v) => {
    const [mid, pid] = v.split('|')
    await POST(`/api/meets/${mid}/manage`, { action: 'notice', postId: pid ? Number(pid) : null })
    S.sheet = null
    toast(pid ? '모임 공지로 걸었어요' : '모임 공지를 내렸어요')
    if (pid) location.hash = `#/meet/${mid}`
    else reload()
  },
  // 소속
  orgJoin: async () => {
    const code = (S.form.ocode || '').trim()
    if (!code) return toast('초대 코드를 넣어 주세요')
    const r = await POST('/api/me/org', { code })
    S.me = r.me
    S.form.ocode = ''
    toast(`'${r.me.org?.name || ''}' 소속을 붙였어요`)
    render()
  },
  orgShow: async () => {
    const r = await POST('/api/me/org/show', { shown: !S.me.org?.shown })
    S.me = r.me
    render()
  },
  orgLeave: async () => {
    const r = await DEL('/api/me/org')
    S.me = r.me
    toast('소속을 뺐어요')
    render()
  },
  // 운영실: 모임 · 소속 · 질문 제안 · 켜고 끄기 · 손님 IP · 사진
  aMeet: async (v) => {
    const [action, id] = v.split('|')
    await POST(`/api/admin/meets/${id}`, { action })
    toast(action === 'ok' ? '모임을 열었어요 · 만든 사람에게 알렸어요' : '부대표에게 대표를 넘겼어요')
    reload()
  },
  aMeetWhyDo: async () => {
    const [action, id] = String(S.arg).split('|')
    await POST(`/api/admin/meets/${id}`, { action, reason: S.form.why || '' })
    S.sheet = null
    toast(action === 'no' ? '열지 않기로 했어요 · 이유를 알렸어요' : '모임을 닫았어요 · 대표에게 알렸어요')
    reload()
  },
  aOrgNew: async () => {
    const name = (S.form.oname || '').trim()
    if (name.length < 2) return toast('소속 이름을 2자 이상 써 주세요')
    await POST('/api/admin/orgs', { name })
    S.form.oname = ''
    toast('초대 코드를 만들었어요')
    reload()
  },
  aOrgToggle: async (v) => {
    const [id, on] = v.split('|')
    await POST(`/api/admin/orgs/${id}`, { active: on === '1' })
    toast(on === '1' ? '다시 켰어요' : '껐어요 · 이름표 옆에서 사라져요')
    reload()
  },
  aQs: async (v) => {
    const [action, id] = v.split('|')
    await POST(`/api/admin/questions/suggest/${id}`, { action })
    toast(action === 'pool' ? '질문 목록에 넣었어요 · 제안한 사람에게 알렸어요' : '고르지 않았어요 · 제안한 사람에게 알렸어요')
    reload()
  },
  aQsDay: async () => {
    const day = S.form.qsd
    if (!day) return toast('날짜를 골라 주세요')
    await POST(`/api/admin/questions/suggest/${S.arg}`, { action: 'day', day })
    S.sheet = null
    S.form.qsd = ''
    toast(`${dayLabel(day)} 질문으로 예약했어요`)
    reload()
  },
  aToggle: async (v) => {
    const [key, on] = v.split('|')
    await POST('/api/admin/toggle', { key, on: on === '1' })
    await refreshMe()
    toast(`${{ uploads: '사진 올리기를', guest_review: '손님 첫 글 확인을' }[key] || '손님 글쓰기를'} ${on === '1' ? '켰어요' : '껐어요'}`)
    reload()
  },
  aIpBan: async () => {
    const [type, id] = String(S.arg).split('|')
    const days = Number(S.form.bdays || 7)
    await POST('/api/admin/ipban', { type, id: Number(id), days: days || null, reason: S.form.why || '' })
    S.sheet = null
    toast(days ? `이 손님을 ${days}일 동안 막았어요` : '이 손님을 영구히 막았어요')
    reload()
  },
  aMediaLock: async () => {
    await POST(`/api/admin/media/${S.arg}/lock`)
    S.sheet = null
    toast('원본을 잠그고 글을 숨겼어요 · 청소년 보호 담당에게 알렸어요')
    reload()
  },
  cmMore: () => {
    S.cmMore = (S.cmMore || 0) + 100
    render()
  },
  // 모임 더 보기: 새로 붙은 첫 카드로 초점 (키보드로 누른 사람이 이어서 볼 수 있게)
  meetMore: () => {
    const n = S.mshow || MEET_PAGE
    S.mshow = n + MEET_PAGE
    render()
    document.querySelectorAll('[data-mrest] .mcard')[n]?.focus({ preventScroll: true })
  },
  // 같이 공부하기 방: 탭 · 자리 ↔ 목록 · 거르기 · 쪽 · 찾기 지우기
  roomTab: (t) => {
    S.roomTab = t
    if (t === 'chat') S.chatNew = false
    render()
  },
  roomView: (v) => {
    S.roomView = v === 'list' ? 'list' : 'seat'
    lsSet('mb-roomview', S.roomView)
    render()
  },
  roomF: (f) => {
    S.roomF = S.roomF === f ? '' : f
    S.roomFrom = 0
    return roomFind()
  },
  roomPage: (f) => {
    S.roomFrom = Number(f) || 0
    return roomFind()
  },
  roomQClear: () => {
    S.form.rq = ''
    S.roomFrom = 0
    return roomFind(true)
  },
  // 공부방 채팅
  chatToggle: async (v) => {
    const on = v === '1'
    await POST('/api/study/chat', { on })
    S.me.chatOn = on
    S.data.room.chatOn = on
    S.data.chat = []
    S.chatAfter = 0
    if (on) await chatLoad()
    render()
    refreshRoom()
    toast(on ? '채팅을 켰어요 · 이 방에서 채팅을 켠 사람끼리만 보여요' : '채팅을 껐어요 · 조용히 공부해요')
  },
  chatSend: async (mode, gok) => {
    const body = (S.form.chat || '').trim()
    if (!body) return
    let r
    try {
      r = await POST(`/api/study/room/${encodeURIComponent(S.data.room.room.id)}/chat`, { body, mode: typeof mode === 'string' ? mode : undefined, groomOk: gok === true || undefined })
    } catch (e) {
      if (e.code === 'check') {
        S.form.found = e.data.found
        S.sheet = 'check'
        return render()
      }
      throw e
    }
    if (r.crisis) {
      S.sheet = 'chatHard'
      return render()
    }
    if (r.groom) return groomSheet(r, () => ACT.chatSend(typeof mode === 'string' ? mode : undefined, true), '보내기')
    S.form.chat = ''
    const inp = document.querySelector('[data-bind="form.chat"]')
    if (inp) inp.value = ''
    await chatPoll()
    inp?.focus()
  },
  chatAnyway: async () => {
    S.sheet = null
    render()
    await ACT.chatSend('anyway')
  },
  chatDel: async (id) => {
    await DEL(`/api/study/chat/${id}`)
    S.sheet = null
    await chatLoad()
    render()
  },
  chatBlock: async (id) => {
    await POST('/api/block', { userId: Number(id) })
    S.sheet = null
    await chatLoad()
    render()
    toast('이제 이 사람 채팅 · 글이 안 보여요 · 상대는 몰라요')
  },
  // ── 넷째 묶음 ──
  undo: async () => {
    const fn = S.undo
    S.undo = null
    S.toast = ''
    paintToast()
    if (!fn) return
    await fn()
    toast('되돌렸어요')
  },
  efocus: () => {
    S.efocus = !S.efocus
    lsSet('mb-efocus', S.efocus ? '1' : '0')
    if (!S.efocus && S.eft?.at) S.eft = { at: 0, acc: S.eft.acc + Date.now() - S.eft.at } // 끄면 타이머도 멈춰요
    render()
  },
  efTimer: () => {
    const e = (S.eft ||= { at: 0, acc: 0 })
    if (e.at) S.eft = { at: 0, acc: e.acc + Date.now() - e.at }
    else S.eft = { at: Date.now(), acc: e.acc >= EF_MS ? 0 : e.acc }
    render()
  },
  efReset: () => {
    S.eft = { at: 0, acc: 0 }
    render()
  },
  lstep: (d) => {
    const n = stepsOf(S.data.lesson.lesson.blocks).length
    S.step = Math.max(0, Math.min(n - 1, (S.step || 0) + Number(d)))
    render()
    document.querySelector('.stagec')?.scrollIntoView({ block: 'nearest' })
  },
  lstepTo: (i) => {
    S.step = Number(i) || 0
    render()
  },
  eduSubj: (s) => {
    S.eduSubj = s || '전체'
    render()
  },
  wrongTry: (v) => {
    const i = v.lastIndexOf('|')
    const key = v.slice(0, i)
    const k = Number(v.slice(i + 1))
    const w = LS.get('mb-wrong', {})[key]
    if (!w) return
    ;(S.wtry ||= {})[key] = k
    render()
    if (k !== w.answer) return toast('아쉬워요 · 해설을 읽고 다시 골라 봐요')
    toast('맞혔어요 · 오답 노트에서 뺄게요')
    setTimeout(() => {
      const W = LS.get('mb-wrong', {})
      delete W[key]
      LS.set('mb-wrong', W)
      delete S.wtry[key]
      if (S.route.name === 'wrongs') render()
    }, 1400)
  },
  wrongDel: (key) => {
    const W = LS.get('mb-wrong', {})
    delete W[key]
    LS.set('mb-wrong', W)
    render()
  },
  acceptAns: async (cid) => {
    const r = await POST(`/api/posts/${S.data.post.post.id}/accept`, { commentId: Number(cid) })
    S.data.post.answerId = r.answerId
    S.data.post.post.answered = !!r.answerId
    toast(r.answerId ? "'도움 된 답'으로 골랐어요 · 쓴 사람에게 알려요" : "'도움 된 답'을 풀었어요")
    render()
  },
  cmSort: (v) => {
    S.cmSort = v === 'new' ? 'new' : 'old'
    render()
  },
  cmOp: () => {
    S.cmOp = !S.cmOp
    render()
  },
  feedNew: () => {
    $('#main').scrollTop = 0
    reload()
  },
  wopen: () => {
    S.wopen = true
    render()
  },
  sqDel: (x) => {
    LS.set('mb-sq', LS.get('mb-sq', []).filter((y) => y !== x))
    render()
  },
  kwAdd: async () => {
    const r = await POST('/api/me/keywords', { word: S.form.kw || '' })
    S.data.kw = r.list
    S.form.kw = ''
    toast('키워드를 더했어요 · 새 글에 들어 있으면 알려 줘요')
    render()
  },
  kwDel: async (w) => {
    S.data.kw = (await POST('/api/me/keywords', { word: w, on: false })).list
    render()
    undoToast(`'${w}' 키워드를 뺐어요`, async () => {
      S.data.kw = (await POST('/api/me/keywords', { word: w })).list
      render()
    })
  },
  sessOut: async (id) => {
    await POST('/api/me/sessions/out', { id: Number(id) })
    S.data.sess = (await api('/api/me/sessions')).list
    toast('그 기기를 로그아웃했어요')
    render()
  },
  sessOutAll: async () => {
    await POST('/api/me/sessions/out', { others: true })
    S.data.sess = (await api('/api/me/sessions')).list
    toast('이 기기 빼고 모두 로그아웃했어요')
    render()
  },
  fontSize: (v) => {
    S.fs = ['s', 'l'].includes(v) ? v : ''
    lsSet('mb-fs', S.fs)
    render()
  },
  quietToggle: () => {
    S.quiet = !S.quiet
    lsSet('mb-quiet', S.quiet ? '1' : '0')
    toast(S.quiet ? '밤 11시 ~ 아침 7시에는 알림 수를 숨겨요' : '조용한 시간을 껐어요')
    render()
  },
  bdgHint: (v) => toast(v),
  lgMore: () => {
    S.lgAll = !S.lgAll
    render()
  },
  stripToggle: () => {
    S.stripOff = !S.stripOff
    lsSet('mb-strip', S.stripOff ? '0' : '1')
    render()
  },
  reflSave: async () => {
    const rf = S.data.refl
    const mine = rf?.list.find((x) => x.day === rf.today)
    const text = String(S.form.rtext ?? mine?.text ?? '').trim()
    if (!text) return toast('오늘 한 줄을 써 주세요')
    const r = await POST('/api/me/reflections', { text, mood: S.form.rmood ?? mine?.mood ?? undefined })
    S.data.refl = await api('/api/me/reflections')
    S.form.rtext = S.form.rmood = undefined
    if (r.help) S.sheet = 'reflHelp'
    else toast('오늘 한 줄을 남겼어요 · 나만 봐요')
    render()
  },
  reflDel: async (day) => {
    await DEL(`/api/me/reflections/${day}`)
    S.data.refl = await api('/api/me/reflections')
    toast('지웠어요')
    render()
  },
  nkind: (g) => {
    S.nkind = g
    render()
  },
  notesRead: async () => {
    await POST('/api/notes/read')
    for (const n of S.data.notes.list) n.read = 1
    S.unread = 0
    toast('모두 읽음으로 바꿨어요')
    render()
  },
  noteOpen: (id) => {
    const n = S.data.notes.list.find((x) => String(x.id) === String(id))
    if (n && !n.read) {
      n.read = 1
      S.unread = Math.max(0, S.unread - 1)
      POST('/api/notes/read', { id: n.id }).catch(() => {})
    }
    if (n?.link) location.hash = n.link
    else render()
  },
  cheerSend: async (kind) => {
    await POST('/api/study/cheer', { room: S.data.room.room.id, to: Number(S.arg), kind })
    S.sheet = null
    toast(`'${kind}' 응원을 보냈어요`)
    render()
  },
  bigClock: () => {
    S.big = !S.big
    if (S.big) document.documentElement.requestFullscreen?.().catch(() => {})
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    render()
  },
  meetEvAdd: async () => {
    const m = S.data.meet.meet
    await POST(`/api/meets/${m.id}/events`, { title: S.form.etitle || '', day: S.form.eday || '', time: S.form.etime || undefined })
    S.form.etitle = S.form.eday = S.form.etime = ''
    S.sheet = null
    toast('일정을 올렸어요 · 모임 사람에게 알렸어요')
    reload()
  },
  meetEvDel: async (id) => {
    await DEL(`/api/meets/${S.data.meet.meet.id}/events/${id}`)
    toast('일정을 지웠어요')
    reload()
  },
  aNoteAdd: async (uid) => {
    await POST(`/api/admin/members/${uid}/notes`, { text: S.form.snote || '' })
    S.form.snote = ''
    toast('메모를 남겼어요 · 운영진끼리만 봐요')
    reload()
  },
  aNoteDel: async (id) => {
    await DEL(`/api/admin/staff-notes/${id}`)
    toast('메모를 지웠어요')
    reload()
  },
  toTop: () => $('#main').scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
  aBackup: async () => {
    const r = await POST('/api/admin/backup')
    toast(`백업했어요 · ${r.name}`)
    reload()
  },
}

// ── 이벤트 ──
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act],[data-sheet]')
  if (!t || t.hasAttribute('disabled')) return
  e.preventDefault()
  if (t.dataset.sheet !== undefined && !t.dataset.act) {
    if (!t.dataset.sheet) return
    S.sheet = t.dataset.sheet
    S.arg = t.dataset.v ?? null
    if (['hide', 'warn', 'suspend', 'ban', 'ipreq', 'eduNo', 'eduOff', 'appealNo', 'ipban', 'meetHide', 'aMeetWhy'].includes(S.sheet)) S.form.why = ''
    if (S.sheet === 'ipban') S.form.bdays = '7'
    if (S.sheet === 'meetHide') S.form.mpass = false
    if (S.sheet === 'lawDo') S.form.lmemo = ''
    if (S.sheet === 'bulkHide') S.form.why = ''
    S.sheetFrom = keyOf(t)
    return render()
  }
  if (!S.me && MEMBER_ACTS.includes(t.dataset.act) && t.dataset.act !== 'more' && !(S.config.guestWrite && ['post', 'postAnyway', 'replyTo'].includes(t.dataset.act))) {
    S.sheet = 'join'
    return render()
  }
  const fn = ACT[t.dataset.act]
  if (!fn || S.busy) return
  S.busy = true
  t.classList.add('busy')
  try {
    await fn(t.dataset.v)
  } catch (err) {
    console.warn(err)
    MORE.x.onErr(err, t)
    toast(sayErr(err), 'err')
    if (err.status === 401) {
      S.me = null
      location.hash = '#/login'
    }
    if (err.code === 'mfa') {
      S.mfaBack = location.hash
      location.hash = '#/admin/mfa'
    }
  } finally {
    S.busy = false
    t.classList.remove('busy')
  }
})
const bind = (e) => {
  const b = e.target.dataset?.bind
  if (b) setPath(S, b, e.target.type === 'checkbox' ? e.target.checked : e.target.value)
  if (b === 'form.memo' && S.data.lesson) lsSet(`mb-memo-${S.data.lesson.course.id}`, e.target.value)
  if (b === 'draft.body' && e.type === 'input') slashCheck(e.target)
  if (b?.startsWith('draft.') && S.route.name === 'write') saveDraft()
  // 같이 공부하기 방 이름표 찾기: 치는 대로 0.3초 쉬었다가 찾아요
  if (b === 'form.rq' && e.type === 'input') {
    clearTimeout(roomFindT)
    roomFindT = setTimeout(() => {
      S.roomFrom = 0
      roomFind(true).catch(() => {})
    }, 300)
  }
  // 댓글 칸: 쓰는 만큼 늘어나요 (160px 까지)
  if (e.type === 'input' && b === 'form.comment' && e.target.tagName === 'TEXTAREA') {
    e.target.style.height = 'auto'
    e.target.style.height = `${Math.min(160, e.target.scrollHeight)}px`
  }
  // 강의 쓰기 작업대: 쓰는 대로 미리 보기 · 에듀 카드 · 저장 표시를 바꿔요
  if (S.route.name === 'lecture' && (b?.startsWith('ed.') || b?.startsWith('cform.'))) lwLive()
}
document.addEventListener('input', bind)
document.addEventListener('change', bind)
// 작업대: 고치는 블록을 따라 미리 보기 장을 바꿔요 — 블록 머리의 ↑ ↓ ✕ 에 초점이 가는 것은 '고치기'가 아니라서 빼요
document.addEventListener('focusin', (e) => {
  const b = e.target.closest?.('.lw .lblk[data-i]')
  if (!b || e.target.closest('.lbh') || !S.ed || S.ed.focus === Number(b.dataset.i)) return
  S.ed.focus = Number(b.dataset.i)
  S.ed.pvk = undefined
  for (const x of document.querySelectorAll('.lw .lblk.on')) x.classList.remove('on')
  b.classList.add('on')
  lwLive(true)
})
// 작업대: 강 차례를 끌어서 바꿔요 (마우스 · 손가락 · 펜) — 손잡이를 누른 채 위아래로, 놓으면 저장
document.addEventListener('pointerdown', (e) => {
  const h = e.target.closest?.('[data-lgrip]')
  const row = h?.closest('[data-lid]')
  const list = row?.parentElement
  if (!list?.matches('[data-lorder]') || e.button > 0) return
  e.preventDefault()
  h.setPointerCapture(e.pointerId)
  row.classList.add('drag')
  const ac = new AbortController()
  h.addEventListener('pointermove', (ev) => {
    const rows = [...list.querySelectorAll(':scope > [data-lid]')].filter((r) => r !== row)
    const at = rows.find((r) => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2 })
    if (at) at.previousElementSibling !== row && at.before(row)
    else rows.at(-1)?.nextElementSibling !== row && rows.at(-1)?.after(row)
  }, { signal: ac.signal })
  const up = () => {
    ac.abort()
    row.classList.remove('drag')
    lwOrder(list).catch(() => {})
  }
  h.addEventListener('pointerup', up, { signal: ac.signal })
  h.addEventListener('pointercancel', up, { signal: ac.signal })
})
// … 손잡이에서 위 · 아래 화살표로도 옮겨요 (키보드)
document.addEventListener('keydown', (e) => {
  const h = e.target.closest?.('[data-lgrip]')
  if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
  const row = h.closest('[data-lid]')
  const sib = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling
  if (!sib?.matches('[data-lid]')) return
  e.preventDefault()
  e.key === 'ArrowUp' ? sib.before(row) : sib.after(row)
  h.focus()
  lwOrder(row.parentElement, row.dataset.lid).catch(() => {})
})
document.addEventListener('keydown', (e) => {
  // '/' 꾸미기 메뉴: ↑↓ 로 고르고 Enter · Tab 으로 넣기, Esc 로 닫기
  const sl = S.slash && document.querySelector('.slash')
  if (sl && e.target.dataset?.bind === 'draft.body' && !e.isComposing) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      S.slash.i = (S.slash.i + (e.key === 'ArrowDown' ? 1 : -1) + S.slash.items.length) % S.slash.items.length
      sl.querySelectorAll('a').forEach((a, k) => {
        a.classList.toggle('on', k === S.slash.i)
        a.setAttribute('aria-selected', k === S.slash.i)
      })
      return
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault()
      return ACT.slashPick(S.slash.i)
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      sl.remove()
      S.slash = null
      return
    }
  }
  // 단축키 (글 쓰는 칸 밖에서만): / 찾기 · ? 안내 · j k 목록 · ← → 강의 장 · Esc 집중 모드 · 크게 보기 나가기
  if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing && !e.target.closest?.('input, textarea, select, [contenteditable="true"]') && !S.sheet) {
    if (e.key === '/') {
      e.preventDefault()
      if (S.route.name !== 'search') location.hash = '#/search'
      setTimeout(() => document.querySelector('[data-bind="form.sq"]')?.focus(), 150)
      return
    }
    if (e.key === '?') {
      e.preventDefault()
      S.sheet = 'keys'
      return render()
    }
    if (e.key === 'j' || e.key === 'k') {
      const items = [...document.querySelectorAll('#main :is(.rows .row2, .post.card, .egrid .ecard, .mgrid2 .mcard)')].filter((x) => x.offsetParent)
      if (!items.length) return
      e.preventDefault()
      const i = items.indexOf(document.activeElement)
      const n = items[i < 0 ? 0 : Math.max(0, Math.min(items.length - 1, i + (e.key === 'j' ? 1 : -1)))]
      n.focus()
      n.scrollIntoView({ block: 'nearest' })
      return
    }
    if (S.route.name === 'lesson' && !S.efocus && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      return ACT.lstep(e.key === 'ArrowRight' ? 1 : -1)
    }
    if (e.key === 'Escape' && S.big) return ACT.bigClock()
    if (e.key === 'Escape' && S.efocus && S.route.name === 'lesson') return ACT.efocus()
  }
  // 한 장씩 넘겨 보기: ← →
  if (S.route.name === 'swipe' && !S.sheet && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.target.closest?.('input, textarea')) {
    e.preventDefault()
    return ACT.swGo(e.key === 'ArrowRight' ? 1 : -1)
  }
  // 사진 크게 보기: ← →
  if (S.sheet === 'lightbox' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault()
    return ACT.lbGo(e.key === 'ArrowRight' ? 1 : -1)
  }
  // 단추 역할(role=button)인 링크 · 칸: Enter · Space 로 눌러요
  if ((e.key === 'Enter' || e.key === ' ') && !e.isComposing && e.target.matches?.(':is([role="button"], [role="radio"], [role="checkbox"], [role="switch"], [role="tab"]):is([data-act], [data-sheet]):not(button):not(a[href])')) {
    e.preventDefault()
    return e.target.click()
  }
  if (e.key === 'Escape' && S.sheet) return ACT.close()
  const a = e.target.dataset?.enter
  if (e.key === 'Enter' && a && !e.isComposing && !e.shiftKey) {
    e.preventDefault()
    bind(e)
    e.target.closest('.pad, .sheet, .apad, .sroom')?.querySelector(`[data-act="${a}"]`)?.click() // .sroom: 같이 공부하기 방 새 틀(2026-12-02)은 .pad 상자 없이 칸을 나눠요
  }
})
window.addEventListener('hashchange', (e) => leaveGuard(e) || go())
// 화면이 다시 보이면: 공부 신호를 바로 보내 시계를 맞추고, 화면 켜 두기를 다시 걸어요
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) studyPing()
  keepAwake()
})
// 사진 크게 보기: 옆으로 밀어서 넘겨요
let lbX = null
document.addEventListener('touchstart', (e) => {
  lbX = e.target.closest?.('[data-lb]') ? e.touches[0].clientX : null
}, { passive: true })
document.addEventListener('touchend', (e) => {
  if (lbX === null) return
  const dx = e.changedTouches[0].clientX - lbX
  lbX = null
  if (Math.abs(dx) > 40) ACT.lbGo(dx < 0 ? 1 : -1)
}, { passive: true })
// 30초마다: 첫 화면 광장만 새로 (화면 전체를 다시 그리지 않아요)
setInterval(async () => {
  if (document.hidden || S.route.name !== 'feed' || S.route.args[0] || !document.querySelector('.plz')) return
  const pz = await api('/api/plaza').catch(() => null)
  if (!pz || S.route.name !== 'feed' || S.route.args[0]) return
  S.data.plaza = pz
  for (const el of document.querySelectorAll('.plz')) el.outerHTML = plazaCard(S.data.feed)
  icons()
}, 30_000)
// 6초마다: 공지가 여러 개면 돌려 보여요 (화면 전체를 다시 그리지 않아요)
setInterval(() => {
  const n = S.notices?.length || 0
  if (n < 2 || document.hidden) return
  S.ni = (S.ni + 1) % n
  document.querySelectorAll('[data-ntext]').forEach((el) => (el.textContent = S.notices[S.ni].text))
  document.querySelectorAll('[data-nidx]').forEach((el) => (el.textContent = `${S.ni + 1} / ${n}`))
}, 6000)
// 30초마다: 보고 있는 목록보다 새 글이 올라왔으면 '새 글 N개 보기'
setInterval(async () => {
  const pill = document.querySelector('[data-newpill]')
  if (!pill || document.hidden || S.route.name !== 'feed' || ['mine', 'saved'].includes(S.route.args[0])) return
  const top = Math.max(0, ...(S.data.feed?.posts || []).map((p) => p.id))
  const r = await api(`/api/feed/new?${new URLSearchParams({ since: top, ...(S.route.args[0] ? { topic: S.route.args[0] } : {}) })}`).catch(() => null)
  if (!r || !document.contains(pill)) return
  pill.hidden = !r.n
  pill.textContent = r.n ? `새 글 ${r.n}개 보기` : ''
}, 30_000)
// 오프라인 띠: 인터넷이 끊기면 맨 위에 한 줄 · 다시 이어지면 지금 화면을 새로
addEventListener('offline', () => {
  S.offline = true
  render()
})
addEventListener('online', () => {
  S.offline = false
  toast('다시 이어졌어요')
  reload()
})
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && S.big) {
    S.big = false
    render()
  }
})
// 사진 고르기 · 꾸미기 단추를 눌러도 글 쓰는 칸의 커서가 그대로 · 한 장씩 넘길 때 몇 번째인지
document.addEventListener('change', (e) => {
  if (e.target.matches?.('[data-upload]') && e.target.files?.length) uploadImages(e.target)
})
document.addEventListener('mousedown', (e) => {
  if (e.target.closest?.('.mtool, .slash a')) e.preventDefault()
})
document.addEventListener('scroll', (e) => {
  const el = e.target
  if (el.classList?.contains('sdots')) return dotsMore(el)
  if (el.matches?.('[data-msum]')) { // 나: 요약 세 장을 넘기면 아래 점이 따라가요
    const at = Math.round(el.scrollLeft / Math.max(1, el.firstElementChild.offsetWidth + 10))
    el.nextElementSibling?.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i === Math.min(at, el.children.length - 1)))
    return
  }
  if (!el.matches?.('[data-swipe]')) return
  S.swI = Math.round(el.scrollLeft / Math.max(1, el.clientWidth))
  const n = document.querySelector('[data-swn]')
  if (n) n.textContent = `${S.swI + 1} / ${el.children.length}`
}, { capture: true, passive: true })
// 강의 읽기: 읽은 만큼 위 막대가 차요
$('#main').addEventListener('scroll', (e) => {
  $('.totop')?.toggleAttribute('hidden', e.currentTarget.scrollTop < 700)
  const bar = document.querySelector('[data-rd]')
  if (!bar) return
  const m = e.currentTarget
  bar.style.width = `${Math.min(100, Math.round((m.scrollTop / Math.max(1, m.scrollHeight - m.clientHeight)) * 100))}%`
}, { passive: true })
matchMedia('(min-width: 900px)').addEventListener('change', (e) => {
  MODE = M_ROUTE ? 'phone' : e.matches ? 'desk' : 'phone'
  render()
  if (MODE === 'desk') loadSide().then((changed) => changed && render()).catch(() => {})
})
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => S.theme === 'auto' && render())
matchMedia('(min-width: 1000px)').addEventListener('change', () => MODE === 'phone' && S.config && render()) // 태블릿을 돌리면 오른쪽 칸을 붙이거나 떼요
matchMedia('(min-width: 700px)').addEventListener('change', () => MODE === 'phone' && S.config && S.route?.name === 'lecture' && render()) // 강의 쓰기: 700px 를 넘나들면 작업대 ↔ 휴대폰 한 칸
addEventListener('resize', () => dotsFit(document), { passive: true }) // 화면을 돌리거나 창을 줄이면 장 고르기 점 줄의 가운데 · 끝 흐림을 다시 맞춰요

// 1초마다: 공부 시간 · 집중 타이머 · 쉬는 시간 · '아직 공부 중?'
setInterval(() => {
  document.querySelectorAll('[data-tick="today"]').forEach((el) => (el.textContent = clock(todaySec())))
  document.querySelectorAll('[data-tick="clock"]').forEach((el) => (el.textContent = kclock(kst())))
  const p = pomo()
  document.querySelectorAll('[data-tick="pomo"]').forEach((el) => (el.textContent = p.text))
  document.querySelectorAll('[data-ring]').forEach((el) => el.style.setProperty('--p', p.pct))
  document.querySelectorAll('[data-tick="cycle"]').forEach((el) => (el.textContent = p.label))
  // 에듀 집중 모드 타이머
  const ef = document.querySelector('[data-tick="ef"]')
  if (ef) {
    const t = efTime()
    ef.textContent = t.text
    document.querySelectorAll('[data-tick="efl"]').forEach((el) => (el.textContent = t.label))
    document.querySelectorAll('[data-efring]').forEach((el) => el.style.setProperty('--p', t.pct))
    if (S.eft?.at && t.el >= EF_MS) {
      S.eft = { at: 0, acc: EF_MS }
      toast('25분 집중 끝 · 5분 쉬고 와요')
      buzz()
      render()
    }
  }
  const gl = document.querySelector('[data-tick="goal"]')
  if (gl && S.data.study) gl.textContent = `${Math.min(100, Math.round((todaySec() / 60 / S.data.study.goal) * 100))}%`
  if (S.breakUntil) {
    const left = S.breakUntil - Date.now()
    document.querySelectorAll('[data-tick="break"]').forEach((el) => (el.textContent = clock(Math.max(0, left) / 1000).slice(2)))
    if (left <= 0) {
      S.breakUntil = 0
      toast('쉬는 시간이 끝났어요')
      buzz()
      if (S.route.name === 'room') render()
    }
  }
  const a = S.data.study?.active
  if (a && S.route.name === 'room') {
    if (!S.sheet && Date.now() - Math.max(a.startedAt, S.stillOk || 0) > 2 * 3_600_000) {
      S.sheet = 'still'
      S.stillAt = Date.now()
      render()
    } else if (S.sheet === 'still' && Date.now() - S.stillAt > 300_000) ACT.stopStudy(S.stillAt).catch(() => {})
  }
}, 1000)
// 3초마다: 공부방 채팅 새 글 (채팅을 켰을 때만 · 화면을 다시 그리지 않고 아래에 붙여요)
setInterval(() => {
  if (!document.hidden && S.route.name === 'room' && S.data.room?.chatOn) chatPoll().catch(() => {})
}, 3000)
// 1분마다: 공부 중이면 서버에 알리기 · 같은 방 사람 새로 · 알림 수
setInterval(async () => {
  if (!S.me || document.hidden) return
  await studyPing()
  if (S.route.name === 'room' && !S.sheet) {
    S.data.room = await api(roomUrl(S.route.args[0])).catch(() => S.data.room)
    cheerCheck(S.data.room)
    if (!typingRoom()) render()
  }
  const before = S.unread
  await refreshMe().catch(() => {})
  if (S.unread !== before && !quietNow() && !S.sheet && !['write', 'post', 'answers', 'lesson', 'lecture', 'lecture.apply', 'signup', 'search'].includes(S.route.name)) render()
}, 60_000)

// ── 여섯째 묶음: 새 쪽 · 판 · 동작 붙이기 (public/more.js) ──
Object.assign(SCREENS, MORE.screens)
Object.assign(SHEETS, MORE.sheets)
Object.assign(ACT, MORE.act)
Object.assign(SKELS, MORE.skels)
Object.assign(ACTION, MORE.action)
PUBLIC.push(...MORE.pub)
STUDY_ROUTES.push(...MORE.study)
EDU_ROUTES.push(...MORE.edu)
MORE.install()

// ── 시작 ──
;(async () => {
  try {
    await refreshMe()
  } catch {
    S.config = MORE.offlineConfig() // 끊겼어도 읽던 강의 쪽이면 기기에 남은 것으로 열어요
    if (S.config) Object.assign(S, { me: null, live: 0, unread: 0, notices: [], notice: null, season: null, subs: [], offline: true })
  }
  if (!S.config) {
    $('#main').innerHTML = '<div class="pad"><div class="empty"><div class="h2">서버에 닿지 않아요</div><p class="s mt4">잠시 뒤에 다시 열어 주세요</p></div></div>'
    return
  }
  // 맨 위로 단추 · 오프라인 띠 (화면 틀에 한 번만 붙여요)
  $('.app').insertAdjacentHTML('beforeend', `<a class="totop" data-act="toTop" aria-label="맨 위로" title="맨 위로" hidden>${ic('arrow-up')}</a><div class="offbar" role="status">${ic('wifi-off')} 인터넷이 끊겼어요 · 다시 이어지면 저절로 돌아와요</div>`)
  MORE.boot()
  if (!location.hash || location.hash === '#' || location.hash === '#/') location.replace('#/feed')
  else go()
})()

export const mode = () => MODE
export { M_ROUTE, touchDev, sayErr, auditWhat }
export { $, esc, nl, lsGet, lsSet, lsDel, LS, josa, api, POST, DEL, PUT, S, isStaff, DAYMS, W, today, dayLabel, when, until, hm, hm2, clock, AVU, MEAV, NAME, PILL, KPI, SW, SUBJ, CC, TG, TCOLOR, toast, undoToast, render, paintRes, go, reload, refreshMe, loadStudy, todaySec, night, kst, docsFoot, qCard, eduCard, postRow, meetCard, SCREENS, SHEETS, ACT, md, eduRead, eduProg, courseCard, loadSummary, pendingList, drafts, TAG_EX, GUEST_RAIL, EDU_RAIL, MICO, SKB, SKN, SKT, STATUS, ROLE, kindSeg, quietNow, ACTION, rich, shrink }
