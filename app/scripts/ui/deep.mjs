// 오픈 전 깊은 화면 점검: audit.mjs(넘침 · 누르는 곳 · 이름)가 못 보는 것을 재요
//   글자 이상(undefined · 빈 괄호 · 줄 끝 '·' …) · 밝게/어둡게 대비 · 겹친 단추 · 상자 밖으로 나간 글 · 화면 끝에 붙은 글 · 붙은 상자 ·
//   높이 다른 단추 · 큰 제목 · 깨진 그림 · 죽은 링크 · 서버가 거절한 요청 · 긴 글자를 넣었을 때 · 큰 글자 · 처음 가입한 사람 화면 · 반응 시간 · 초점 테두리
//   PLAYWRIGHT_FROM=… node scripts/ui/deep.mjs [기기 …]   (phone360 · phone390 · tabP · tabL · pc — 안 주면 모두) · SHOT=1 이면 모든 쪽 사진도
//   고칠 곳을 찾는 도구라 check:ui 묶음에는 넣지 않아요.
import { join } from 'node:path'
import { TEST, browserKit, chromium, client, contrast, kstDay, member, startServer } from './lib.mjs'

const DEV = { phone360: [360, 780, true], phone390: [390, 844, true], tabP: [820, 1180, true], tabL: [1180, 820, true], pc: [1440, 900, false] }
const pick = process.argv.slice(2).filter((x) => DEV[x])
const want = (d) => !pick.length || pick.includes(d)
const srv = await startServer({ STAFF_2FA: 'off', CLUB_NAME: 'Team hatility', SOURCE_URL: 'https://github.com/hatility/Moyeobom' }) // 푸터까지 실제처럼 (12-04)
const { BASE } = srv
try {
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const me = await member(BASE, 'deep01', '김점검', 16)
  const bread = await member(BASE, 'deep02', '박소금', 17, '빵')
  const fresh = await member(BASE, 'deep03', '새내기', 15) // 아무것도 안 한 사람: 빈 화면이 비어 보이지 않는지
  const meId = (await me('GET', '/api/me')).me.id
  // 받는 가장 긴 글자를 찾아 넣어요 (띄어쓰기 없는 영문 · 주소: 줄이 안 꺾여 넘치기 쉬운 꼴)
  const W = (n) => 'W'.repeat(Math.ceil(n / 2)) + 'ㅋ'.repeat(Math.floor(n / 2))
  const longest = async (f, sizes = [300, 200, 120, 80, 60, 50, 40, 30, 24, 20, 16, 12, 10, 8, 6]) => { for (const n of sizes) { try { return await f(W(n), n) } catch {} } return null }
  await owner('POST', '/api/admin/toggle', { key: 'uploads', on: true }).catch(() => {})
  await longest((t) => me('POST', '/api/me/tasks', { title: t, subject: '과학', due: kstDay(1), memo: t }))
  await me('POST', '/api/me/tasks', { title: '과학 실험 보고서', subject: '과학', due: kstDay(1), memo: '실험복' })
  await me('POST', '/api/me/vocab/import', { items: [['abandon', '버리다'], ['benefit', '이익'], ['consider', '생각하다'], ['determine', '결정하다']] })
  await longest((t) => me('POST', '/api/me/vocab/import', { items: [[t, t]] }), [60, 40, 30, 24, 20, 16, 12])
  await me('POST', '/api/todos', { text: '수학 문제집 42~45쪽', subject: '수학' })
  await longest((t) => me('POST', '/api/todos', { text: t, subject: '수학' }))
  await longest((t) => me('POST', '/api/ddays', { title: t, day: kstDay(9) }), [40, 30, 24, 20, 16, 12, 10, 8])
  await longest((t) => me('POST', '/api/me/todo-rules', { text: t, subject: '영어', days: [0, 1, 2, 3, 4, 5, 6] }))
  await longest((t) => me('POST', '/api/me/reflections', { text: t, mood: '좋음' }))
  await longest((t) => me('POST', '/api/study/rooms', { name: t, intro: t }), [40, 30, 24, 20, 16, 12, 10, 8])
  const sess = (await me('GET', '/api/me/sessions')).list[0].id
  await longest((t) => me('POST', `/api/me/sessions/${sess}/name`, { label: t, name: t }), [40, 30, 24, 20, 16, 12])
  const meet = (await me('POST', '/api/meets', { name: '기말 수학 스터디반', intro: '매주 모의고사 한 회씩 풀어요', study: true }).catch(async (e) => { if (!/ 409 /.test(e.message)) throw e; return (await me('GET', '/api/meets')).list.find((m) => m.name === '기말 수학 스터디반') })).id // 동네 시험(BASE_URL)에는 같은 이름이 이미 있을 수 있어요
  await longest((t) => bread('POST', '/api/meets', { name: t, intro: W(120), study: true }), [40, 30, 24, 20, 16, 12])
  await bread('POST', `/api/meets/${meet}/join`, {})
  await me('POST', `/api/meets/${meet}/events`, { title: '모의고사 1회 풀기', day: kstDay(2), time: '19:00' })
  await longest((t) => me('POST', `/api/meets/${meet}/events`, { title: t, day: kstDay(3), time: '20:00' }), [60, 40, 30, 24, 20])
  await me('POST', `/api/meets/${meet}/todos`, { text: '교재 3단원 읽어 오기' })
  await longest((t) => me('POST', `/api/meets/${meet}/todos`, { text: t }), [120, 80, 60, 40, 30])
  const p1 = (await bread('POST', '/api/posts', { topic: '#공부', tag: '질문', title: '이차방정식 근의 공식, 노래 말고 원리로 이해하고 싶은데 좋은 방법이 있을까요', body: `완전제곱식으로 바꾸는 곳이 막혀요.\n\n## 해 본 것\n교과서 예제는 따라 했어요.\n\nhttps://example.com/${'a'.repeat(180)}\n\n${W(200)}\n\n| 표 | 칸 |\n|---|---|\n| ${W(40)} | 둘 |\n\n\`${W(90)}\`` })).id
  await me('POST', `/api/posts/${p1}/comments`, { body: '저는 완전제곱식부터 다시 봤어요. 아 씨발 그때 진짜 어려웠는데' })
  await longest((t) => me('POST', `/api/posts/${p1}/comments`, { body: t }), [300, 200, 120, 80])
  await me('POST', `/api/posts/${p1}/save`)
  await longest((t) => me('POST', `/api/posts/${p1}/folder`, { folder: t }), [30, 20, 16, 12, 10, 8])
  await longest((t) => me('POST', '/api/posts', { topic: '#공부', tag: '잡담', title: t, body: `${t} ${W(60)}` }), [80, 60, 50, 40, 30])
  await longest((t) => me('POST', '/api/answers', { body: t }), [200, 120, 80, 60, 40])
  await bread('POST', '/api/answers', { body: '시험 끝나면 늦잠!' }).catch(() => {})
  await owner('POST', '/api/admin/notice', { title: '12월 10일 밤 점검', text: '12월 10일 밤 10시부터 30분 동안 점검해요', body: '점검하는 동안에는 글을 읽을 수만 있어요.' }).catch((e) => { if (!/ 400 \{"error":"many"/.test(e.message)) throw e }) // 동네 시험에는 공지 5개가 이미 걸려 있을 수 있어요
  await longest((t) => owner('POST', '/api/admin/notice', { title: t, text: W(100), body: `${W(160)}\n\nhttps://example.com/${'b'.repeat(150)}` }), [30, 24, 20, 16])
  await owner('POST', '/api/admin/boards', { tag: '기말고사', desc: '시험 범위 · 공부법 · 응원 한마디', color: '#4F86F0' }).catch((e) => { if (!/ 409 /.test(e.message)) throw e }) // 동네 시험(BASE_URL)에는 이미 있어요
  await owner('POST', '/api/admin/season', { name: '기말 시즌', until: kstDay(14), goal: 500 })
  await longest((t) => owner('POST', '/api/admin/faq', { q: t, a: `${t} ${W(100)}` }), [120, 80, 60, 40])
  await me('POST', '/api/report', { type: 'post', id: p1, reason: (await me('GET', '/api/me')).config.reasons[0] }).catch(() => {})
  await me('POST', '/api/study/chat', { on: true }).catch(() => {})
  await longest((t) => me('POST', '/api/study/room/all/chat', { body: t }), [200, 120, 80, 60])
  const course = (await me('GET', '/api/edu')).courses[0]
  // 강의 쓰기 작업대(1안 · 12-04): 운영 책임자의 강의로 목록 · 강의 정보 · 강 쓰기 · 새 강 — 운영 책임자 로그인으로 돌아요 (강의가 없으면 목록만)
  const oc = (await owner('GET', '/api/edu')).me?.mine?.[0]
  const ol = oc && (await owner('GET', `/api/courses/${oc.id}/edit`)).lessons[0]
  const LECT = ['#/lecture', ...(oc ? [`#/lecture/${oc.id}`, `#/lecture/${oc.id}/new`] : []), ...(ol ? [`#/lecture/${oc.id}/${ol.id}`] : [])]
  await longest((t) => me('POST', `/api/lessons/${course.lessons[0].id}/questions`, { body: t }), [300, 200, 120])
  const MEMBER = ['#/feed', '#/topics', '#/feed/%23공부', `#/post/${p1}`, '#/write', '#/search', '#/search/수학', '#/answers', '#/meets', `#/meet/${meet}`, `#/meetinfo/${meet}`, '#/meetcal', '#/study', '#/rooms', '#/room/all', '#/studylog', '#/planner', '#/exam', '#/stats', '#/month', '#/today', '#/tasks', '#/vocab', '#/vocabtest', '#/timetable', '#/timer', '#/subjgoals', '#/week', '#/edu', `#/course/${course.id}`, `#/lesson/${course.lessons[0].id}`, '#/wrongs', '#/roadmap', '#/lnotes', '#/tracks', '#/teach', '#/me', '#/settings', '#/noti', '#/mycomments', '#/myanswers', '#/calendar', '#/myreports', '#/myaccepted', '#/timeline', '#/saves', '#/notices', '#/help', '#/news', '#/hello', '#/welcome', '#/safety', '#/parents', '#/teachers', '#/lecguide', '#/easyprivacy', '#/staff', '#/status', '#/seasons', '#/boards', '#/proofs', '#/openq', '#/rules', '#/about', '#/terms', '#/privacy', '#/youth', '#/ai', '#/eopneun-jjok', '#/post/999999']
  const GUEST = ['#/feed', `#/post/${p1}`, '#/topics', '#/meets', `#/meet/${meet}`, '#/search', '#/login', '#/signup', '#/recover', '#/edu', `#/lesson/${course.lessons[0].id}`, '#/study', '#/help', '#/notices', '#/about', '#/eopneun-jjok']
  const ADMIN = ['#/admin', '#/admin/stats', '#/admin/reportstats', '#/admin/weekly', '#/admin/reports', '#/admin/messages', '#/admin/pending', '#/admin/appeals', '#/admin/edu', '#/admin/meets', '#/admin/prof', '#/admin/rooms', '#/admin/members', `#/admin/member/${meId}`, `#/admin/usertl/${meId}`, '#/admin/questions', '#/admin/orgs', '#/admin/media', '#/admin/boards', '#/admin/ncal', '#/admin/qpack', '#/admin/faq', '#/admin/words', '#/admin/proflab', '#/admin/audit', '#/admin/law', '#/admin/system', '#/admin/guide', ...LECT]
  const only = (process.env.ROUTES || '').split(',').filter(Boolean)
  const QUICK = !!process.env.QUICK || only.length > 0 // 일부 쪽만 볼 때는 밝게 한 바퀴만
  if (only.length) for (const L of [MEMBER, GUEST, ADMIN]) L.splice(0, L.length, ...L.filter((r) => only.some((o) => decodeURIComponent(r).includes(o))))
  const EXPECT_FAIL = /post\/999999|eopneun/ // 일부러 없는 것을 여는 쪽
  const EXPECT_DENY = /\/api\/edu\/dash/ // 강의자가 아닌 회원이 강의자 화면을 열면 서버가 막아요(403) — 화면은 '들어올 수 없어요'를 보여 줘요

  const br = await chromium.launch()
  const OUT = join(TEST, '.ui', 'deep')
  const { errs, open, visit, wideOf } = browserKit(br, BASE, OUT)

  // 한 화면을 재요 (브라우저 안에서 돌아요)
  const deep = (touch) => {
    const out = { text: [], eng: [], cover: [], spill: [], edge: [], gap: [], rowh: [], btn: [], squeeze: [], h1: [], img: [], scroll: [], cursor: [], empty: [], dup: [], clip: [], bleed: [], cut: [] }
    const cls = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).filter((c) => !/^(on|off|now|done|cur|busy|live|stud|mt\d+|mb\d+|f1|sp)$/.test(c)).slice(0, 3).join('.')}` : ''}`
    const where = (el) => { const p = el.closest('.card, .acard, .tbl, .top, .sheet, nav, header, footer, .hdin, .ptop, #tb, #nav, #rail'); return p && p !== el ? `${cls(p)} > ${cls(el)}` : cls(el) }
    const seen = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.opacity !== '0' && !el.closest('[hidden], [aria-hidden="true"]') }
    const W = innerWidth
    const main = document.getElementById('main')
    const roots = ['main', 'nav', 'tb', 'rail', 'layer'].map((id) => document.getElementById(id)).filter(Boolean)
    // 좌우로 밀어 보는 줄 안에 있는지 · 넘친 것을 잘라 주는 조상이 있는지
    const scrollsX = (el) => { for (let a = el.parentElement; a; a = a.parentElement) if (/(auto|scroll)/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth + 1) return true; return false }
    const clippedBy = (el, stop) => { for (let a = el.parentElement; a && a !== stop; a = a.parentElement) if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowX)) return true; return false }
    // 1) 글자 이상
    const PAT = [[/\bundefined\b/, 'undefined'], [/\bNaN\b/, 'NaN'], [/\bnull\b/, 'null'], [/\[object [A-Za-z]+\]/, '[object …]'], [/Invalid Date/, 'Invalid Date'], [/\$\{/, '${ 그대로'], [/&(lt|gt|amp|quot|#39|nbsp|#\d+);/, '&…; 그대로'], [/<\/?(b|i|a|div|span|br|p|strong|em|img|svg|script)\b[^>]*>/, '태그 그대로'], [/ ·\s+·/, "'·' 두 번"], [/\(\s*\)/, '빈 괄호'], [/(^|[^\d~-])-\d+\s?(분|명|개|일|시간|장|번|쪽)/, '음수'], [/Infinity/, 'Infinity'], [/\b(true|false)\b/, 'true · false'], [/(을\(를\)|이\(가\)|은\(는\)|와\(과\)|\(으\)로|\(이\))/, '조사 둘 다'], [/�/, '깨진 글자'], [/\d{1,2}:\d{1,2}:\d{1,2}\.\d+|\d{4}-\d{2}-\d{2}T\d/, '기계식 시각'], [/\b1[5-9]\d{11}\b/, '숫자 그대로인 시각'], [/[가-힣]\s{2,}[가-힣]/, '띄어쓰기 두 칸']]
    const ENG_OK = /^(OTP|QR|AI|PC|CSV|AGPL|Team|HATILITY|JPG|JPEG|PNG|IP|URL|FAQ|OK|ID|TOP|Day|day|D|vs|PDF|GPS|KST|Tab|Enter|Esc|Shift|Ctrl|Cmd|Space|TOTP|Google|Authenticator|Chrome|Safari|Edge|Firefox|iPhone|iPad|Android|Mac|Windows|macOS|iOS|Wi|Fi|SNS|DM|MBTI|EBS|KBS|SBS|MBC|IT|TV|BGM|ASMR|GitHub|https|http|www|com|example|kr|co|org|HTML|CSS|JS|SQL|API|JSON|DB|No|ON|OFF|MFA|NPM|XSS|or|and|the|to|of|in|is|it|a|an)$/
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const t = n.textContent
      const el = n.parentElement
      if (!t.trim() || !el || !roots.some((r) => r.contains(el)) || el.closest('pre, code, .code, kbd, script, style, textarea, .mz, .codebox, .mkey') || !seen(el)) continue
      for (const [re, name] of PAT) { const m = re.exec(t); if (m) out.text.push(`${name} "${t.trim().slice(Math.max(0, m.index - 12), m.index + 22)}" @ ${where(el)}`) }
      const tt = t.trim()
      if (/^·/.test(tt) && !/^·+$/.test(tt) && !n.previousSibling && !el.previousSibling) out.text.push(`줄 맨 앞 '·' "${tt.slice(0, 20)}" @ ${where(el)}`)
      if (/·$/.test(tt) && !/^·+$/.test(tt) && !n.nextSibling && !el.nextSibling) out.text.push(`줄 끝 '·' "${tt.slice(-20)}" @ ${where(el)}`)
      if (!el.closest('.pbody, .cm, .lbody, .efread, .slide, .vrow, .nbody, [data-user]')) for (const w of tt.match(/[A-Za-z][A-Za-z]{2,}/g) || []) if (!ENG_OK.test(w) && !/^W+$/.test(w) && !/W{4}/.test(w)) out.eng.push(`${w} @ ${where(el)}`)
      // 화면 끝에 붙은 글 (휴대폰 · 태블릿: 양옆 4px 안)
      if (touch && !scrollsX(el) && !clippedBy(el, document.body) && !el.closest('.sr1')) {
        const rg = document.createRange(); rg.selectNodeContents(n)
        for (const r of rg.getClientRects()) if (r.width > 2 && r.height > 2 && (r.left < 4 || r.right > W - 4) && r.right > 0 && r.left < W) { out.edge.push(`"${tt.slice(0, 14)}" 왼 ${Math.round(r.left)} 오 ${Math.round(W - r.right)} @ ${where(el)}`); break }
      }
    }
    // 2) 겹친 단추 (서로 안팎이 아닌데 자리가 겹침 · 떠 있는 것끼리 또는 흐르는 것끼리만)
    const fixedOf = (el) => { const bar = el.closest('#tb, #nav, .fab, .totop, #toast, #layer, .ptop, .hd2'); if (bar) return bar; for (let a = el; a && a !== document.body; a = a.parentElement) if (/fixed|sticky/.test(getComputedStyle(a).position)) return a; return null } // 탭 줄 · 머리 줄 · 떠 있는 단추는 본문과 따로 봐요
    // 보이는 부분만: 넘친 것을 자르는 조상(굴리는 줄 · 본문)마다 그 안쪽으로 줄여요
    const vis = (el) => { let { top: t, bottom: b, left: l, right: rr } = el.getBoundingClientRect(); for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (/(auto|scroll|hidden|clip)/.test(c.overflowX + c.overflowY)) { const q = a.getBoundingClientRect(); t = Math.max(t, q.top); b = Math.min(b, q.bottom); l = Math.max(l, q.left); rr = Math.min(rr, q.right) } } return b - t > 1 && rr - l > 1 ? { top: t, bottom: b, left: l, right: rr } : null }
    const acts = [...document.querySelectorAll('a[href], a[data-act], a[data-sheet], button, input:not([type=hidden]):not([type=file]), select, textarea, [role=button], [role=switch]')].filter((el) => seen(el) && !el.disabled && !(getComputedStyle(el).display === 'inline' && el.getClientRects().length > 1)).map((el) => ({ el, r: vis(el), fx: fixedOf(el) })).filter((x) => x.r) // 두 줄에 걸친 글 속 링크는 네모가 두 줄을 다 덮어서 빼요
    for (let i = 0; i < acts.length; i++) for (let j = i + 1; j < acts.length; j++) {
      const a = acts[i], b = acts[j]
      if (a.el.contains(b.el) || b.el.contains(a.el) || a.fx !== b.fx) continue
      const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
      const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (ox > 8 && oy > 8 && !a.el.closest('label')?.contains(b.el)) out.cover.push(`${where(a.el)} "${(a.el.innerText || a.el.getAttribute('aria-label') || '').trim().slice(0, 8)}" ↔ ${cls(b.el)} "${(b.el.innerText || b.el.getAttribute('aria-label') || b.el.getAttribute('href') || '').trim().slice(0, 8)}" ${Math.round(ox)}×${Math.round(oy)}`)
    }
    // 3) 잘린 글: 글자가 '넘친 것을 자르는 조상' 밖까지 나가 있는데 말줄임표 · 줄 수 제한이 없는 것 (긴 이름이 카드 끝에서 뚝 끊겨 보여요)
    const tw2 = document.createTreeWalker(main, NodeFilter.SHOW_TEXT)
    const cutSeen = new Set()
    for (let n = tw2.nextNode(); n; n = tw2.nextNode()) {
      const el = n.parentElement
      if (!n.textContent.trim() || !el || cutSeen.has(el) || !seen(el) || el.closest('.sr1, .mz, pre, code, .code')) continue
      let clipper = null, cut = false
      for (let a = el; a && a !== document.body; a = a.parentElement) {
        const c = getComputedStyle(a)
        if (c.textOverflow === 'ellipsis' || c.webkitLineClamp !== 'none' || a.matches('.ell, .ell2')) { cut = true; break }
        if (a !== el && /(auto|scroll|hidden|clip)/.test(c.overflowX)) { clipper = a; break }
      }
      if (cut || !clipper || (/(auto|scroll)/.test(getComputedStyle(clipper).overflowX) && clipper.scrollWidth > clipper.clientWidth + 1)) continue
      const rg = document.createRange(); rg.selectNodeContents(n)
      const r = rg.getBoundingClientRect(), cr = clipper.getBoundingClientRect()
      if (r.width > 2 && (r.right > cr.right + 2 || r.left < cr.left - 2)) { cutSeen.add(el); out.spill.push(`${where(el)} "${n.textContent.trim().slice(0, 12)}" ${Math.round(Math.max(r.right - cr.right, cr.left - r.left))}px (자르는 곳 ${cls(clipper)})`) }
    }
    // 4) 붙은 상자 · 겹친 상자 (위아래 이웃)
    const boxy = (el) => { const cs = getComputedStyle(el); return parseFloat(cs.borderTopWidth) > 0 || (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== getComputedStyle(el.parentElement).backgroundColor) || cs.boxShadow !== 'none' }
    for (const col of document.querySelectorAll('#main .pad, #main .ccol, #main .rcol, #main .acol, #main .hside, #main .apad')) {
      const kids = [...col.children].filter(seen)
      for (let i = 0; i + 1 < kids.length; i++) {
        const a = kids[i].getBoundingClientRect(), b = kids[i + 1].getBoundingClientRect()
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) < 20 || !boxy(kids[i]) || !boxy(kids[i + 1]) || /sticky|fixed|absolute/.test(getComputedStyle(kids[i]).position + getComputedStyle(kids[i + 1]).position)) continue // 아래에 붙어 있는 줄(댓글 쓰기)은 일부러 겹쳐요
        const g = b.top - a.bottom
        if (g < -1.5) out.gap.push(`겹침 ${Math.round(-g)}px: ${cls(kids[i])} ↕ ${cls(kids[i + 1])}`)
        else if (g < 3.5 && getComputedStyle(kids[i]).borderBottomWidth !== '0px' && getComputedStyle(kids[i + 1]).borderTopWidth !== '0px') out.gap.push(`붙음 ${Math.round(g)}px: ${cls(kids[i])} ↕ ${cls(kids[i + 1])}`)
      }
    }
    // 5) 같은 줄 단추 높이가 다름
    for (const row of new Set([...document.querySelectorAll('#main .btn, #layer .btn')].map((b) => b.parentElement))) {
      const bs = [...row.children].filter((x) => x.matches('.btn') && seen(x))
      if (bs.length < 2 || !/flex/.test(getComputedStyle(row).display) || /column/.test(getComputedStyle(row).flexDirection)) continue
      const tops = bs.map((b) => Math.round(b.getBoundingClientRect().top))
      if (Math.max(...tops) - Math.min(...tops) > 12) continue // 줄이 넘어간 것
      const hs = bs.map((b) => Math.round(b.getBoundingClientRect().height))
      if (Math.max(...hs) - Math.min(...hs) > 2) out.rowh.push(`${where(row)}: ${bs.map((b, i) => `${b.textContent.trim().slice(0, 8)} ${hs[i]}`).join(' / ')}`)
    }
    // 5-1) 단추 · 칩의 글자가 단추보다 김 (가운데 맞춘 글자는 양옆으로 삐져나가요 · 흰 글자는 밖에서 안 보여요)
    for (const b of document.querySelectorAll('a, button, [role=button], [role=tab], .chip, .seg span')) {
      if (!seen(b) || getComputedStyle(b).display === 'inline' || b.querySelector('a, button, .ell, .ell2, img, h1, h2, h3, p, div') || /hidden|clip|auto|scroll/.test(getComputedStyle(b).overflowX)) continue // 글자만 든 단추 · 탭 · 링크: 글자가 제 칸보다 넓으면 옆 칸 위로 겹쳐요
      const r = b.getBoundingClientRect()
      const rg = document.createRange(); rg.selectNodeContents(b)
      const t = rg.getBoundingClientRect()
      if (t.width > 2 && (t.left < r.left - 1.5 || t.right > r.right + 1.5)) out.btn.push(`${where(b)} "${b.textContent.trim().slice(0, 14)}" 글자 ${Math.round(t.width)} > 단추 ${Math.round(r.width)}`)
    }
    // 5-2) 낱말이 한 글자씩 꺾일 만큼 눌린 글 (폭이 글자 두 개도 안 되는데 세 줄 넘게)
    for (const el of document.querySelectorAll('#main *, #layer *')) {
      if (!seen(el) || el.children.length || !el.textContent.trim() || el.textContent.trim().length < 6) continue
      const r = el.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(el).fontSize)
      if (r.width < fs * 3.2 && r.height > fs * 4.2 && getComputedStyle(el).writingMode === 'horizontal-tb') out.squeeze.push(`${where(el)} "${el.textContent.trim().slice(0, 14)}" ${Math.round(r.width)}×${Math.round(r.height)}`)
    }
    // 6) 큰 제목 · 깨진 그림 · 두 겹 스크롤 · 손 모양 · 빈 화면 · 겹친 id
    const h1 = [...document.querySelectorAll('#main h1, #main [aria-level="1"]')].filter((x) => x.matches('.sr1') || seen(x))
    if (h1.length !== 1) out.h1.push(h1.length ? `큰 제목 ${h1.length}개: ${h1.map((h) => h.textContent.trim().slice(0, 10)).join(' | ')}` : '큰 제목 없음')
    for (const im of document.querySelectorAll('img')) if (seen(im) && im.complete && !im.naturalWidth) out.img.push(`${where(im)} ${im.getAttribute('src')?.slice(0, 40)}`)
    if (document.documentElement.scrollHeight > innerHeight + 4 && main && main.scrollHeight > main.clientHeight + 4 && getComputedStyle(main).overflowY !== 'visible') out.scroll.push(`문서 ${document.documentElement.scrollHeight - innerHeight}px + 본문 ${main.scrollHeight - main.clientHeight}px`)
    for (const el of document.querySelectorAll('[data-act], [data-sheet]')) if (seen(el) && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA|LABEL|SUMMARY)$/.test(el.tagName) && getComputedStyle(el).cursor !== 'pointer') out.cursor.push(where(el))
    if (main && main.innerText.trim().length < 12) out.empty.push(`본문 글자 ${main.innerText.trim().length}자`)
    const ids = {}
    for (const el of document.querySelectorAll('[id]')) ids[el.id] = (ids[el.id] || 0) + 1
    for (const [k, v] of Object.entries(ids)) if (v > 1) out.dup.push(`#${k} ×${v}`)
    // 7) 말줄임표 없이 잘린 글자 (긴 글자를 넣었을 때 · 1px 로 숨긴 글자는 빼요 — 자리표 .ssub · 12-04)
    for (const el of document.querySelectorAll('#main *, #layer *, #rail *')) {
      if (!seen(el) || ![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue
      const cs = getComputedStyle(el)
      if (el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none' && !el.closest('.mz, .ell, .ell2, .sr1')) out.clip.push(`${where(el)} "${el.textContent.trim().slice(0, 14)}"`)
      // 8) 칸 밖으로 삐져나온 글자: 자기 상자나 바로 위 상자를 넘어 옆 칸에 닿아요 (자르지 않는 상자라 위 검사에는 안 잡혀요 · 12-04 audit 와 같은 기준)
      if (!/absolute|fixed/.test(cs.position) && !el.closest('.sr1, .ssub') && !scrollsX(el)) {
        const rg = document.createRange()
        rg.selectNodeContents(el)
        const tr = rg.getBoundingClientRect()
        let c = el.parentElement
        while (c && /^(inline|contents)$/.test(getComputedStyle(c).display)) c = c.parentElement
        const own = cs.display !== 'inline' && cs.overflowX === 'visible', er = el.getBoundingClientRect()
        const L = own || cs.display === 'inline' ? tr.left : Math.max(tr.left, er.left), R = own || cs.display === 'inline' ? tr.right : Math.min(tr.right, er.right)
        const over = (b) => { const r = b.getBoundingClientRect(); return Math.max(r.left - L, R - r.right) }
        const o = Math.max(own ? over(el) : 0, c && getComputedStyle(c).overflowX === 'visible' ? over(c) : 0)
        if (tr.width > 1 && o > 1.5) out.bleed.push(`${where(el)} "${el.textContent.trim().slice(0, 14)}" ${Math.round(o)}px`)
      }
    }
    // 9) 화면 끝에 잘린 단추 · 링크: 위 상자가 잘라서 '옆으로 넘침'에는 안 잡혀요 (12-04 휴대폰 머리줄 '알림' · '가입') — 옆으로 미는 줄 안은 빼요
    for (const el of document.querySelectorAll('a[href], a[data-act], a[data-sheet], button, [role=button], [role=tab]')) {
      if (!seen(el)) continue
      const r = el.getBoundingClientRect()
      if ((r.right > W + 1 || r.left < -1) && !scrollsX(el)) out.cut.push(`${where(el)} "${((el.innerText || '').trim() || el.getAttribute('aria-label') || '').slice(0, 12)}" ${Math.round(r.left)}~${Math.round(r.right)} / 화면 ${W}`)
    }
    return out
  }

  const all = {}
  const norm = (x) => x.replace(/ \d+×\d+$/, '').replace(/"[^"]*"/g, '""').replace(/-?\d+(px)?/g, '#')
  const add = (kind, dev, route, list) => { for (const x of list) { const key = `${kind}|${norm(x)}`; const e = (all[key] ||= { n: 0, ex: x, at: `${dev} ${route}`, devs: new Set(), routes: new Set() }); e.n++; e.devs.add(dev); e.routes.add(route) } }
  const links = new Set()
  const titles = {}
  const watch = (p, dev) => {
    p.on('response', (r) => { const u = r.url().replace(BASE, ''); if (r.status() >= 400 && !EXPECT_FAIL.test(p.url()) && !EXPECT_DENY.test(u) && !/\/api\/(posts\/999999)/.test(u)) add('net', dev, decodeURIComponent(p.url().split('#')[1] || '/'), [`${r.status()} ${r.request().method()} ${u.split('?')[0].replace(/\d+/g, '#')}`]) })
    p.on('requestfailed', (r) => /ABORTED/.test(r.failure()?.errorText || '') || add('net', dev, decodeURIComponent(p.url().split('#')[1] || '/'), [`끊김 ${r.method()} ${r.url().replace(BASE, '').split('?')[0]}`]))
  }

  // ── 밝게: 기기마다 모든 쪽 ──
  for (const [dev, [w, h, touch]] of Object.entries(DEV)) {
    if (!want(dev)) continue
    for (const [who, routes, label] of [[me, MEMBER, '회원'], [null, GUEST, '손님'], [owner, ADMIN, '운영실']]) {
      const p = await open({ who: who || undefined, w, h, phone: touch })
      watch(p, dev)
      for (const r of routes) {
        await visit(p, r, '#main')
        const o = await wideOf(p)
        if (o) add('wide', dev, r, [o])
        const res = await p.evaluate(deep, touch)
        if (EXPECT_FAIL.test(r)) res.h1 = []
        else if (await p.$('#main .nfnum')) add('dead', dev, label, [`${decodeURIComponent(r)} → 점검 목록에 있는 주소인데 없는 쪽이 나와요`])
        for (const k of Object.keys(res)) add(k, dev, r, res[k])
        if (['phone390', 'tabP', 'pc'].includes(dev)) add('lowc', dev, r, await contrast(p))
        if (dev === 'pc' || dev === 'phone390') {
          for (const h of await p.$$eval('a[href^="#/"]', (xs) => xs.map((a) => a.getAttribute('href')))) links.add(`${label}|${h}`)
          const t = await p.title()
          ;(titles[t] ||= []).push(`${label} ${r}`)
        }
        if (process.env.EVAL) console.log(`  [${dev} ${r}]`, JSON.stringify(await p.evaluate(process.env.EVAL)).slice(0, 1500)) // 살펴볼 때: 쪽마다 식 하나를 돌려 찍어요
        if (process.env.DUMP) console.log(`  [${dev} ${r}]`, (await p.$$eval(process.env.DUMP, (xs) => xs.slice(0, 4).map((x) => x.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '<svg/>').slice(0, 700)))).join('\n    '))
        if (process.env.SHOT && who !== null) await p.screenshot({ path: join(OUT, `${dev} ${label} ${r.replace(/[#/%]/g, '_').slice(0, 40)}.png`), fullPage: false })
      }
      await p.context().close()
    }
    console.log('✓ 밝게', dev, `${w}×${h}`)
  }
  // ── 어둡게: 대비만 (휴대폰 · 태블릿 · PC) ──
  for (const dev of ['phone390', 'tabP', 'pc']) {
    if (!want(dev) || QUICK) continue
    const [w, h, touch] = DEV[dev]
    for (const [who, routes] of [[me, MEMBER], [null, GUEST], [owner, ADMIN]]) {
      const p = await open({ who: who || undefined, w, h, phone: touch, dark: true })
      for (const r of routes) { await visit(p, r, '#main'); add('lowd', dev, r, await contrast(p)); const o = await wideOf(p); if (o) add('wide', `${dev}(어둡게)`, r, [o]) }
      await p.context().close()
    }
    console.log('✓ 어둡게', dev)
  }
  // ── 큰 글자: 넘침 · 잘림 · 상자 밖 (좁은 휴대폰 · 태블릿) ──
  for (const dev of ['phone360', 'tabP']) {
    if (!want(dev) || QUICK) continue
    const [w, h, touch] = DEV[dev]
    const p = await open({ who: me, w, h, phone: touch })
    await p.context().addInitScript(() => localStorage.setItem('mb-fs', 'l'))
    for (const r of MEMBER) { await visit(p, r, '#main'); const o = await wideOf(p); if (o) add('wide', `${dev}(큰 글자)`, r, [o]); const res = await p.evaluate(deep, touch); for (const k of ['spill', 'clip', 'cover', 'edge', 'rowh', 'btn', 'squeeze']) add(k, `${dev}(큰 글자)`, r, res[k]) }
    await p.context().close()
    console.log('✓ 큰 글자', dev)
  }
  // ── 처음 가입한 사람: 빈 화면 · 글자 이상 ──
  for (const dev of ['phone390', 'pc']) {
    if (!want(dev) || QUICK) continue
    const [w, h, touch] = DEV[dev]
    const p = await open({ who: fresh, w, h, phone: touch })
    watch(p, `${dev}(새내기)`)
    for (const r of MEMBER.filter((x) => !EXPECT_FAIL.test(x))) { await visit(p, r, '#main'); const res = await p.evaluate(deep, touch); for (const k of ['text', 'empty', 'cover', 'spill', 'gap', 'rowh', 'edge']) add(k, `${dev}(새내기)`, r, res[k]); const o = await wideOf(p); if (o) add('wide', `${dev}(새내기)`, r, [o]) }
    await p.context().close()
    console.log('✓ 새내기', dev)
  }
  // ── 죽은 링크: 화면에 나온 사이트 안 링크를 모두 열어 '없는 쪽'이 나오는지 ──
  if (want('pc') && !QUICK) {
    const seenL = new Set([...MEMBER, ...GUEST, ...ADMIN].map((x) => decodeURIComponent(x)))
    for (const [label, who] of [['회원', me], ['손님', null], ['운영실', owner]]) {
      const todo = [...links].filter((x) => x.startsWith(`${label}|`)).map((x) => x.split('|')[1]).filter((hh) => !seenL.has(decodeURIComponent(hh)))
      const p = await open({ who: who || undefined })
      for (const hh of todo) { seenL.add(decodeURIComponent(hh)); await visit(p, hh, '#main'); if (await p.$('#main .nfnum')) add('dead', 'pc', label, [`${decodeURIComponent(hh)} → 없는 쪽`]); else if (label === '손님' && /#\/login/.test(p.url()) && !/login/.test(hh)) add('gate', 'pc', label, [`${decodeURIComponent(hh).replace(/\d+/g, '#')} → 로그인으로`]) }
      await p.context().close()
    }
    console.log('✓ 링크', links.size)
  }
  // ── 반응 시간: 쪽을 옮길 때 그려지기까지 (PC 그대로 · 휴대폰은 느린 기기 흉내 4배) ──
  const slow = []
  for (const [dev, rate, lim] of [['pc', 1, 400], ['phone390', 4, 1200]]) {
    if (!want(dev) || QUICK) continue
    const [w, h, touch] = DEV[dev]
    const p = await open({ who: me, w, h, phone: touch })
    await visit(p, '#/feed', '#main')
    const cdp = await p.context().newCDPSession(p)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    const times = []
    for (const r of MEMBER.filter((x) => !EXPECT_FAIL.test(x) && x !== '#/feed')) {
      const ms = await p.evaluate(async (hh) => {
        const t0 = performance.now()
        location.hash = hh
        const m = document.getElementById('main')
        let last = performance.now()
        const mo = new MutationObserver(() => { last = performance.now() })
        mo.observe(m, { childList: true, subtree: true, characterData: true })
        await new Promise((res) => { const iv = setInterval(() => { if ((performance.now() - last > 250 && !m.querySelector('.sk, .spin')) || performance.now() - t0 > 8000) { clearInterval(iv); res() } }, 25) })
        mo.disconnect()
        return Math.round(last - t0)
      }, r)
      times.push([ms, r])
      if (ms > lim) slow.push(`${dev} ${decodeURIComponent(r)} ${ms}ms (기준 ${lim})`)
    }
    times.sort((a, b) => b[0] - a[0])
    console.log(`✓ 반응 시간 ${dev}${rate > 1 ? ` (느린 기기 ${rate}배)` : ''}: 가운데 ${times[Math.floor(times.length / 2)][0]}ms · 가장 느린 셋 ${times.slice(0, 3).map(([ms, r]) => `${decodeURIComponent(r)} ${ms}ms`).join(' · ')}`)
    await p.context().close()
  }
  // ── 초점 테두리: Tab 으로 갔을 때 어디 있는지 보이는지 (PC 주요 쪽) ──
  const nofocus = new Set()
  if (want('pc') && !QUICK) {
    const p = await open({ who: me })
    for (const r of ['#/feed', `#/post/${p1}`, '#/study', '#/tasks', '#/settings', '#/write', '#/me']) {
      await visit(p, r, '#main')
      for (let i = 0; i < 40; i++) {
        await p.keyboard.press('Tab')
        const bad = await p.evaluate(() => { const el = document.activeElement; if (!el || el === document.body) return ''; const cs = getComputedStyle(el); const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'; return ring ? '' : `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')}` })
        if (bad) nofocus.add(`${bad} @ ${r}`)
      }
    }
    await p.context().close()
    console.log('✓ 초점 테두리')
  }
  await br.close()

  const T = { cut: '화면 끝에 잘린 단추 · 링크', bleed: '칸 밖으로 삐져나온 글자 (옆 칸에 닿음)', wide: '옆으로 넘침', text: '글자 이상', empty: '거의 빈 화면', cover: '겹친 단추', spill: '말줄임표 없이 잘린 글 (자르는 상자 밖으로 나감)', clip: '말줄임표 없이 잘린 글자', edge: '화면 끝에 붙은 글 (4px 안)', gap: '붙은 · 겹친 상자', rowh: '같은 줄 단추 높이가 다름', btn: '단추 글자가 단추보다 김', squeeze: '눌려서 한 글자씩 꺾인 글', h1: '큰 제목이 하나가 아님', img: '깨진 그림', scroll: '두 겹 스크롤', cursor: '누르는 곳인데 손 모양이 아님 (아이폰에서 안 눌릴 수 있음)', dup: '겹친 id', net: '서버가 거절한 요청 · 끊긴 요청', dead: '죽은 링크', gate: '손님이 누르면 로그인으로 가는 링크', lowc: '밝게 대비 모자람', lowd: '어둡게 대비 모자람', eng: '영어 낱말 (눈으로 볼 것)' }
  let kinds = 0
  for (const [kind, title] of Object.entries(T)) {
    const rows = Object.entries(all).filter(([k]) => k.startsWith(`${kind}|`)).map(([, v]) => v).sort((a, b) => b.n - a.n)
    if (kind !== 'eng' && kind !== 'gate') kinds += rows.length
    console.log(`\n■ ${title}: ${rows.length}가지 · ${rows.reduce((m, r) => m + r.n, 0)}곳`)
    for (const r of rows.slice(0, kind === 'eng' ? 60 : 30)) console.log(`  ${String(r.n).padStart(4)}  ${r.ex}   [${[...r.devs].join(' ')}] ${[...r.routes].slice(0, 3).map((x) => decodeURIComponent(x)).join(' ')}${r.routes.size > 3 ? ` 외 ${r.routes.size - 3}` : ''}`)
  }
  const dupT = Object.entries(titles).filter(([t, v]) => new Set(v.map((x) => x.split(' ')[1])).size > 1 || /undefined|·\s*$/.test(t))
  console.log(`\n■ 탭 제목이 같거나 빈 쪽: ${dupT.length}가지`)
  for (const [t, v] of dupT.slice(0, 20)) console.log(`  "${t}" ← ${[...new Set(v)].slice(0, 5).join(', ')}`)
  console.log(`\n■ 초점 테두리가 안 보이는 곳: ${nofocus.size}가지\n  ${[...nofocus].slice(0, 15).join('\n  ')}`)
  console.log(`\n■ 느린 쪽: ${slow.length}가지\n  ${slow.slice(0, 15).join('\n  ')}`)
  if (errs.length) console.log(`\n■ 콘솔 오류 ${new Set(errs).size}가지\n  ${[...new Set(errs)].slice(0, 12).join('\n  ')}`)
  console.log(`\n모두 ${kinds + dupT.length + nofocus.size + slow.length}가지 (영어 낱말 · 손님 링크는 눈으로 볼 목록이라 빼고)`)
  srv.stop()
} catch (e) {
  console.error('✗ 실패:', e.stack || e.message)
  console.error('--- 서버 기록 ---\n' + srv.log().slice(-1200))
  srv.stop()
  process.exit(1)
}
