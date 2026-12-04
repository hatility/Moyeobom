// 오픈 전 전체 점검: 기기 다섯 가지로 모든 화면을 열어 누르는 곳 크기 · 이름 없는 단추 · 잘린 글자 · 작은 글자 · 탭 줄에 가린 내용 · 옆으로 넘침을 재요
//   node scripts/ui/audit.mjs [기기 이름 …]   (phone360 · phone390 · tabP · tabL · pc — 안 주면 모두 · phone320 · pc640 · pc1920 · pc2560 은 이름을 줄 때만)
//   같은 꼴은 한 줄로 묶어 많이 나온 차례로 보여 줘요. 고칠 곳을 찾는 도구라 check:ui 묶음에는 넣지 않아요.
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { TEST, browserKit, chromium, client, kstDay, member, startServer } from './lib.mjs'

const DEV = { phone360: [360, 780, true], phone390: [390, 844, true], tabP: [820, 1180, true], tabL: [1180, 820, true], pc: [1440, 900, false] }
// 이름을 줄 때만 도는 기기 (12-04): 가장 작은 휴대폰(글자 400% 확대와 같은 폭) · PC 200% 확대 · 큰 모니터 둘
const MORE = { phone320: [320, 568, true], pc640: [640, 800, false], pc1920: [1920, 1080, false], pc2560: [2560, 1440, false] }
const pick = process.argv.slice(2).filter((x) => DEV[x] || MORE[x])
for (const x of pick) DEV[x] ||= MORE[x]
// 운영하는 곳 이름 · 소스 주소를 넣어야 푸터가 실제 운영처럼 다 그려져요 (12-03 · 이름이 없어 .sfc 겹침을 못 봤어요)
const srv = await startServer({ STAFF_2FA: 'off', CLUB_NAME: 'Team hatility', SOURCE_URL: 'https://github.com/hatility/Moyeobom' })
const { BASE } = srv
try {
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const me = await member(BASE, 'audit01', '김점검', 16)
  const bread = await member(BASE, 'audit02', '박소금', 17, '빵')
  const meId = (await me('GET', '/api/me')).me.id
  // 지난 나흘 공부 기록(2시간 30분 · 45분 · 10시간 5분 · 1시간): 통계 · 기록 · 달력 칸이 비면 칸 안 글자 넘침을 못 봐요 (12-04 · 동네 시험에 붙을 때는 DB 를 안 건드려요)
  if (srv.DATA) {
    const db = new DatabaseSync(join(srv.DATA, 'moyeobom.db'))
    db.exec('PRAGMA busy_timeout = 3000')
    const ins = db.prepare('INSERT INTO study(user_id, subject, room, started_at, ended_at, ping_at) VALUES(?, ?, ?, ?, ?, ?)')
    for (const [d, mins, subj] of [[0, 150, '수학'], [1, 45, '영어'], [2, 605, '과학'], [3, 60, '국어']]) {
      const end = Date.now() - d * 86_400_000 - 60_000
      ins.run(meId, subj, 'all', end - mins * 60_000, end, end)
    }
    db.close()
  }
  await me('POST', '/api/me/tasks', { title: '과학 실험 보고서', subject: '과학', due: kstDay(1), memo: '실험복' })
  await me('POST', '/api/me/vocab/import', { items: [['abandon', '버리다'], ['benefit', '이익'], ['consider', '생각하다'], ['determine', '결정하다']] })
  await me('POST', '/api/todos', { text: '수학 문제집 42~45쪽', subject: '수학' })
  // 동네 시험(BASE_URL)에 다시 붙으면 지난번에 만든 모임이 있어요 → 그 모임을 그대로 써요 (12-04)
  const meet = (await me('POST', '/api/meets', { name: '기말 수학 스터디', intro: '매주 모의고사 한 회씩 풀어요', study: true }).catch(async (e) => { if (!/ 409 /.test(e.message)) throw e; return (await me('GET', '/api/meets')).list.find((m) => m.name === '기말 수학 스터디') })).id
  await bread('POST', `/api/meets/${meet}/join`, {})
  await me('POST', `/api/meets/${meet}/events`, { title: '모의고사 1회 풀기', day: kstDay(2), time: '19:00' })
  await me('POST', `/api/meets/${meet}/todos`, { text: '교재 3단원 읽어 오기' })
  const p1 = (await bread('POST', '/api/posts', { topic: '#공부', tag: '질문', title: '이차방정식 근의 공식, 노래 말고 원리로 이해하고 싶은데 좋은 방법이 있을까요', body: '완전제곱식으로 바꾸는 곳이 막혀요.\n\n## 해 본 것\n교과서 예제는 따라 했어요.' })).id
  await me('POST', `/api/posts/${p1}/comments`, { body: '저는 완전제곱식부터 다시 봤어요. 아 씨발 그때 진짜 어려웠는데' })
  await me('POST', `/api/posts/${p1}/save`)
  await me('POST', '/api/answers', { body: '시험 끝나면 늦잠!' }).catch(() => {})
  await owner('POST', '/api/admin/notice', { title: '12월 10일 밤 점검', text: '12월 10일 밤 10시부터 30분 동안 점검해요', body: '점검하는 동안에는 글을 읽을 수만 있어요.' }).catch((e) => { if (!/ 400 \{"error":"many"/.test(e.message)) throw e }) // 동네 시험에는 공지 5개가 이미 걸려 있을 수 있어요
  await owner('POST', '/api/admin/boards', { tag: '기말고사', desc: '시험 범위 · 공부법 · 응원 한마디', color: '#4F86F0' }).catch((e) => { if (!/ 409 /.test(e.message)) throw e }) // 동네 시험(BASE_URL)에는 이미 있어요
  await owner('POST', '/api/admin/season', { name: '기말 시즌', until: kstDay(14), goal: 500 })
  await me('POST', '/api/report', { type: 'post', id: p1, reason: (await me('GET', '/api/me')).config.reasons[0] }).catch(() => {})
  const course = (await me('GET', '/api/edu')).courses[0]
  // 강의 쓰기 작업대(1안 · 12-04): 운영 책임자의 강의로 목록 · 강의 정보 · 강 쓰기 · 새 강 — 운영 책임자 로그인으로 돌아요 (강의가 없으면 목록만)
  const oc = (await owner('GET', '/api/edu')).me?.mine?.[0]
  const ol = oc && (await owner('GET', `/api/courses/${oc.id}/edit`)).lessons[0]
  const LECT = ['#/lecture', ...(oc ? [`#/lecture/${oc.id}`, `#/lecture/${oc.id}/new`] : []), ...(ol ? [`#/lecture/${oc.id}/${ol.id}`] : [])]
  const MEMBER = ['#/feed', '#/topics', '#/feed/%23공부', `#/post/${p1}`, '#/write', '#/search', '#/answers', '#/meets', `#/meet/${meet}`, `#/meetinfo/${meet}`, '#/meetcal', '#/study', '#/rooms', '#/room/all', '#/studylog', '#/planner', '#/exam', '#/stats', '#/month', '#/today', '#/tasks', '#/vocab', '#/vocabtest', '#/timetable', '#/timer', '#/subjgoals', '#/week', '#/edu', `#/course/${course.id}`, `#/lesson/${course.lessons[0].id}`, '#/wrongs', '#/roadmap', '#/lnotes', '#/tracks', '#/teach', '#/me', '#/settings', '#/noti', '#/mycomments', '#/myanswers', '#/calendar', '#/myreports', '#/myaccepted', '#/timeline', '#/saves', '#/notices', '#/help', '#/news', '#/hello', '#/welcome', '#/safety', '#/parents', '#/teachers', '#/lecguide', '#/easyprivacy', '#/staff', '#/status', '#/seasons', '#/boards', '#/proofs', '#/openq', '#/rules', '#/about', '#/terms', '#/privacy', '#/youth', '#/ai', '#/eopneun-jjok', '#/post/999999']
  const GUEST = ['#/feed', `#/post/${p1}`, '#/login', '#/signup', '#/recover', '#/edu', '#/study', '#/help']
  const ADMIN = ['#/admin', '#/admin/live', '#/admin/risk', '#/admin/stats', '#/admin/reportstats', '#/admin/weekly', '#/admin/reports', '#/admin/messages', '#/admin/pending', '#/admin/appeals', '#/admin/edu', '#/admin/meets', '#/admin/prof', '#/admin/rooms', '#/admin/members', `#/admin/member/${meId}`, `#/admin/usertl/${meId}`, '#/admin/questions', '#/admin/orgs', '#/admin/media', '#/admin/boards', '#/admin/ncal', '#/admin/qpack', '#/admin/faq', '#/admin/words', '#/admin/proflab', '#/admin/audit', '#/admin/law', '#/admin/system', '#/admin/guide', ...LECT]

  const SHOTS = ['#/feed', `#/post/${p1}`, '#/study', '#/planner', '#/tasks', '#/today', '#/me', '#/settings', '#/edu', `#/meet/${meet}`, '#/admin', '#/admin/reports'] // SHOT=1 이면 이 화면들은 사진도 찍어요
  const br = await chromium.launch()
  const { errs, open, visit, wideOf } = browserKit(br, BASE, join(TEST, '.ui', 'audit'))
  // 한 화면을 재요 (브라우저 안에서 돌아요)
  const measure = (touch) => {
    const out = { tiny: [], small: [], nolabel: [], nokey: [], hord: [], noalt: [], clip: [], font: [], hidden: [], lonely: [], wrap2: [], headend: [], ph: [], edgeoff: [], lightbox: [], spill: [], cut: [] }
    const cls = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).filter((c) => !/^(on|off|now|done|cur|busy|live|stud|mt\d+|mb\d+|f1|sp)$/.test(c)).slice(0, 3).join('.')}` : ''}`
    const where = (el) => { const p = el.closest('.card, .acard, .tbl, .top, .sheet, nav, header, footer, .hdin, .ptop, #tb, #nav, #rail'); return p && p !== el ? `${cls(p)} > ${cls(el)}` : cls(el) }
    const inScroller = (el) => { for (let a = el.parentElement; a; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true; return false }
    const scrollerNear = (el) => { for (let a = el.parentElement, i = 0; a && i < 5; a = a.parentElement, i++) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true; return false } // 옆으로 미는 줄 안은 넘치는 게 정상이에요
    const seen = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.opacity !== '0' && !el.closest('[hidden], [aria-hidden="true"]') }
    for (const el of document.querySelectorAll('a[href], a[data-act], a[data-sheet], button, input:not([type=hidden]):not([type=file]), select, textarea, [role=button], [role=switch], [role=checkbox], [role=radio], [role=tab]')) {
      if (!seen(el) || el.disabled || el.getAttribute('aria-disabled') === 'true') continue
      const r0 = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      // ::before · ::after 로 누르는 자리만 넓힌 것(체크 칸 · 스위치)은 그만큼 더해서 봐요
      let gx = 0, gy = 0
      for (const ps of ['::before', '::after']) { const p = getComputedStyle(el, ps); if (p.content !== 'none' && p.position === 'absolute' && parseFloat(p.top) < 0) { gy = Math.max(gy, -parseFloat(p.top) - parseFloat(p.bottom)); gx = Math.max(gx, -parseFloat(p.left) - parseFloat(p.right)) } }
      const r = { width: r0.width + gx, height: r0.height + gy }
      const inline = el.tagName === 'A' && cs.display === 'inline' // 글 속 링크는 크기 기준에서 빼요 (WCAG 2.5.8 예외)
      if (!inline) {
        if (r.width < 24 || r.height < 24) out.tiny.push(`${where(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
        // 장 고르기 점(.sdots)은 이전 · 다음 단추(40px 넘음)와 같은 일을 하는 덧붙은 줄이라 위 24px(WCAG 2.5.8)만 봐요 — 장이 많거나 폭이 좁으면 24px 까지 줄고 그래도 넘치면 옆으로 미는 줄이 돼요 (12-04)
        else if (touch && Math.min(r.width, r.height) < 40 && !el.closest('.sdots')) out.small.push(`${where(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
      }
      // 화면 끝에 잘린 단추 · 링크: 위 상자가 넘친 것을 잘라서 '옆으로 넘침'에는 안 잡혀요 (12-04 휴대폰 머리줄 '알림' · '가입' 이 320 · 360 에서 화면 밖) — 옆으로 미는 줄 안은 빼요
      if ((r0.right > innerWidth + 1 || r0.left < -1) && !inScroller(el)) out.cut.push(`${where(el)} "${((el.innerText || '').trim() || el.getAttribute('aria-label') || '').slice(0, 12)}" ${Math.round(r0.left)}~${Math.round(r0.right)} / 화면 ${innerWidth}`)
      const label = (el.innerText || '').trim() || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || el.querySelector('img[alt]:not([alt=""])') || (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.closest('label')?.innerText.trim() || el.getAttribute('aria-labelledby')
      if (!label) out.nolabel.push(where(el))
    }
    // 키보드(Tab)로 못 닿는 단추: 주소 없이 누르는 것(data-act · data-sheet)인데 tabindex 가 안 붙었어요 — 화면을 그린 뒤 덧붙이거나 일부만 다시 그린 곳에서 빠져요 (12-04 강의 쓰기 미리 보기)
    for (const el of document.querySelectorAll('.app :is(a, span, div, li)[data-act]:not([href]):not(.dim), .app :is(a, span, div, li)[data-sheet]:not([href])')) if (seen(el) && !el.hasAttribute('tabindex') && !el.closest('[inert]')) out.nokey.push(`${where(el)} "${((el.innerText || '').trim() || el.getAttribute('aria-label') || el.dataset.act || el.dataset.sheet || '').slice(0, 14)}"`)
    // 제목 순서: 단계가 한 번에 둘 이상 내려가면(h1 → h3) 화면 읽기 프로그램의 제목 목록에서 구조가 끊겨요 (Lighthouse heading-order · 12-04 휴대폰 강의 읽기 '이 강의')
    { let prev = 0; for (const el of document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role=heading][aria-level]')) { if (!seen(el)) continue; const lv = Number(el.getAttribute('aria-level')) || Number(el.tagName[1]); if (prev && lv > prev + 1) out.hord.push(`${where(el)} h${prev} → h${lv} "${(el.textContent || '').trim().slice(0, 14)}"`); prev = lv } }
    for (const el of document.querySelectorAll('#main img, #layer img, #rail img')) if (seen(el) && !el.hasAttribute('alt')) out.noalt.push(where(el))
    for (const el of document.querySelectorAll('#main *, #nav *, #tb *, #rail *, #layer *')) {
      if (!seen(el) || ![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue
      const cs = getComputedStyle(el)
      if (parseFloat(cs.fontSize) < 11 && parseFloat(cs.fontSize) > 0) out.font.push(`${where(el)} ${cs.fontSize}`) // 0px 는 일부러 숨긴 글자(좁은 휴대폰 머리줄 로고 · 이름은 aria-label)라 빼요
      // 말줄임표 없이 잘린 글자 (일부러 줄인 것은 빼요 · 1px 로 숨겨 화면 읽기 프로그램만 읽는 글자도 빼요 — 자리표 .ssub · 12-04)
      if (el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none' && !el.closest('.mz, .ell, .ell2, .sr1')) out.clip.push(`${where(el)} "${el.textContent.trim().slice(0, 14)}"`)
      // 칸 밖으로 삐져나온 글자: 글자가 자기 상자나 바로 위 상자를 넘어 옆 칸에 닿아요 — 화면 밖 넘침 · 잘림 검사로는 안 보여요 (12-04 과목별 통계 달력 '2시간 30분')
      if (!/absolute|fixed/.test(cs.position) && !el.closest('.sr1, .ssub') && !scrollerNear(el)) {
        const rg = document.createRange()
        rg.selectNodeContents(el)
        const tr = rg.getBoundingClientRect()
        let c = el.parentElement
        while (c && /^(inline|contents)$/.test(getComputedStyle(c).display)) c = c.parentElement
        // 스스로 잘라 보이는 상자(말줄임표 등)면 보이는 글자는 그 상자 안까지만이에요
        const own = cs.display !== 'inline' && cs.overflowX === 'visible', er = el.getBoundingClientRect()
        const L = own || cs.display === 'inline' ? tr.left : Math.max(tr.left, er.left), R = own || cs.display === 'inline' ? tr.right : Math.min(tr.right, er.right)
        const over = (b) => { const r = b.getBoundingClientRect(); return Math.max(r.left - L, R - r.right) }
        const o = Math.max(own ? over(el) : 0, c && getComputedStyle(c).overflowX === 'visible' ? over(c) : 0)
        if (tr.width > 1 && o > 1.5) out.spill.push(`${where(el)} "${el.textContent.trim().slice(0, 14)}" ${Math.round(o)}px`)
      }
    }
    // ── 자리 · 꺾임 (2026-12-04 · '나' 쪽 더 보기가 왼쪽에 붙던 것 같은 꼴) ──
    const box = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { l: r.left + parseFloat(cs.paddingLeft), r: r.right - parseFloat(cs.paddingRight) } }
    const lineTops = (el) => { // 글자 줄 수 (아이콘 · 그림은 빼고 글자만)
      const tops = [], rg = document.createRange(), tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let n; (n = tw.nextNode());) { if (!n.textContent.trim()) continue; rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1 && !tops.some((t) => Math.abs(t - q.top) < q.height / 2)) tops.push(q.top) }
      return tops.length
    }
    for (const el of document.querySelectorAll('#main :is(a,button), #layer :is(a,button)')) {
      if (!seen(el)) continue
      const t = (el.innerText || '').replace(/\s+/g, ' ').trim()
      // 1) 줄에 혼자 있는 '더 보기 · 접기'가 한쪽에 붙음 (가운데이거나 가로 전체여야 해요)
      if (/^(더 ?보기|접기|모두 보기|전체 보기|더 불러오기)|더 보기/.test(t) && getComputedStyle(el).display !== 'inline') {
        const r = el.getBoundingClientRect(), b = box(el.parentElement)
        const alone = ![...el.parentElement.children].some((k) => k !== el && seen(k) && k.getBoundingClientRect().top < r.bottom - 4 && k.getBoundingClientRect().bottom > r.top + 4) && ![...el.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) // 제목 글자와 한 줄인 링크는 빼요
        if (alone && r.width < (b.r - b.l) * 0.6 && Math.abs((r.left + r.right) / 2 - (b.l + b.r) / 2) > (b.r - b.l) * 0.15) out.lonely.push(`${where(el)} "${t.slice(0, 12)}" 왼쪽 ${Math.round(r.left - b.l)} · 오른쪽 ${Math.round(b.r - r.right)}`)
      }
      // 2) 짧은 글귀(단추 · 링크 · 탭)가 두 줄로 꺾임 (일부러 줄을 나눈 것은 빼요)
      if (t && t.length <= 14 && getComputedStyle(el).display !== 'inline' && !/\n/.test((el.innerText || '').trim()) && lineTops(el) > 1) out.wrap2.push(/* 문장 속 링크(inline)는 줄을 넘어가도 괜찮아요 */ `${where(el)} "${t}" ${Math.round(el.getBoundingClientRect().width)}px`)
    }
    // 2-1) 칩 · 알약 · 표 머리 · 이름표도 같은 기준
    for (const el of document.querySelectorAll('#main :is(.chip,.pill,.kind,.spb,.schip,.sdot,.tn,th,label,.lbl,.lbl2), #layer :is(.chip,.pill,th,label)')) {
      if (!seen(el) || el.closest('a,button')) continue
      const t = (el.innerText || '').trim()
      if (t && t.length <= 14 && !/\n/.test(t) && lineTops(el) > 1) out.wrap2.push(`${where(el)} "${t}" ${Math.round(el.getBoundingClientRect().width)}px`)
    }
    // 3) '제목 + 끝 단추' 머리줄인데 끝 단추가 오른쪽 끝에 안 붙음
    for (const row of document.querySelectorAll('#main *, #layer *')) {
      const cs = getComputedStyle(row)
      if (!/flex$/.test(cs.display) || !cs.flexDirection.startsWith('row') || !seen(row)) continue
      const kids = [...row.children].filter(seen)
      if (kids.length < 2) continue
      const first = kids[0], last = kids.at(-1)
      if (!last.matches('a,button,[data-act],[data-sheet]') || !first.matches('h1,h2,h3,h4,b,strong,.h1,.h2,.h3')) continue
      const fr = first.getBoundingClientRect(), lr = last.getBoundingClientRect(), b = box(row)
      if (Math.abs(lr.top - fr.top) < 24 && b.r - lr.right > 24) out.headend.push(`${where(row)}: "${first.innerText.trim().slice(0, 10)}" … "${(last.innerText || last.getAttribute('aria-label') || '').trim().slice(0, 8)}" 끝에서 ${Math.round(b.r - lr.right)}px 떨어짐`)
    }
    // 4) 입력 칸 안내 글이 칸보다 길어 말줄임표 없이 잘림
    const cv = document.createElement('canvas').getContext('2d')
    for (const el of document.querySelectorAll('#main input[placeholder], #layer input[placeholder]')) {
      if (!seen(el) || el.value || /checkbox|radio|range|color/.test(el.type)) continue
      const cs = getComputedStyle(el)
      cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
      const tw = cv.measureText(el.placeholder).width, cw = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
      if (tw > cw + 1 && cs.textOverflow !== 'ellipsis') out.ph.push(`${where(el)} "${el.placeholder.slice(0, 18)}" 글 ${Math.round(tw)} > 칸 ${Math.round(cw)}`)
    }
    // 5) 같은 세로 줄(본문 칸) 상자들의 왼쪽 끝이 1~12px 어긋남
    for (const col of document.querySelectorAll('#main .pad, #main .apad, #layer .sheet')) {
      if (getComputedStyle(col).alignItems === 'center') continue // 가운데로 모으는 칸(타이머 판 등)은 왼쪽 끝을 견줄 수 없어요
      const kids = [...col.children].filter((k) => seen(k) && !/inline/.test(getComputedStyle(k).display) && getComputedStyle(k).position === 'static' && getComputedStyle(k).float === 'none')
      if (kids.length < 3) continue
      const ls = kids.map((k) => Math.round(k.getBoundingClientRect().left))
      const mode = ls.sort((a, b) => ls.filter((v) => v === a).length - ls.filter((v) => v === b).length).at(-1)
      for (const k of kids) { const d = Math.round(k.getBoundingClientRect().left) - mode; if (Math.abs(d) >= 3 && Math.abs(d) <= 12) out.edgeoff.push(/* 2px 는 머리줄(.mlh · .dlh)을 카드 테두리에 눈으로 맞춘 것이라 빼요 */ `${where(k)} 왼쪽 끝 ${d > 0 ? '+' : ''}${d}px`) }
    }
    // 6) 어둡게(DARK=1)에서 밝은 큰 상자 — 어둡게를 빠뜨린 칸 (고른 칩 · 단추처럼 일부러 흰 것은 빼요)
    if (document.querySelector('.app.night')) {
      const lum = (c) => { const m = c.match(/[\d.]+/g); if (!m || (m[3] !== undefined && +m[3] < 0.5)) return 0; const [r, g, b] = m.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
      for (const el of document.querySelectorAll('#main *, #layer *, #rail *, #nav *')) {
        if (!seen(el) || el.matches('img,video,iframe,canvas,svg,svg *,.on,.on *,input[type=checkbox],input[type=radio]') || el.closest('.on, [data-light], #ytdock')) continue
        const r = el.getBoundingClientRect()
        if (r.width * r.height < 2400) continue
        if (lum(getComputedStyle(el).backgroundColor) > 0.75) out.lightbox.push(`${where(el)} ${Math.round(r.width)}×${Math.round(r.height)} 바탕 ${getComputedStyle(el).backgroundColor}`)
      }
    }
    // 휴대폰 아래 탭 줄에 가린 내용: 맨 아래까지 내렸을 때 마지막 것이 탭 줄 위에 있어야 해요
    const tb = document.getElementById('tb')
    const m = document.getElementById('main')
    if (tb && seen(tb) && getComputedStyle(tb).position === 'fixed') {
      m.scrollTop = m.scrollHeight
      scrollTo(0, document.documentElement.scrollHeight)
      const last = [...m.querySelectorAll('.pad > *, .apad > *')].filter(seen).at(-1)
      if (last && last.getBoundingClientRect().bottom > tb.getBoundingClientRect().top + 2) out.hidden.push(`${cls(last)} 가 탭 줄에 ${Math.round(last.getBoundingClientRect().bottom - tb.getBoundingClientRect().top)}px 가려요`)
    }
    return out
  }
  // SHOT=all: 모든 쪽을 기기마다 '긴 사진'으로 (본문을 끝까지 펼쳐 한 장 · 6000px 까지) → SHOT_DIR (없으면 .ui/audit/all)
  //   이름: '<기기>/<누구> · <차례> <쪽 제목>.png' (제목은 탭 제목에서 '모여봄 · ' 를 뺀 것)
  const DEV_NAME = { pc: 'PC', tabL: '태블릿 가로', tabP: '태블릿 세로', phone390: '휴대폰', phone360: '휴대폰 360' }
  const SHOT_DIR = process.env.SHOT_DIR || join(TEST, '.ui', 'audit', 'all')
  let shotN = 0
  const shotAll = async (p, dev, whoName, route, h0) => {
    const title = (await p.title()).replace(/^모여봄 · /, '').replace(/[/\\:*?"<>|]/g, '·').slice(0, 40) || route
    const tall = await p.evaluate(() => {
      const m = document.getElementById('main')
      return m ? Math.ceil(m.scrollHeight + (innerHeight - m.clientHeight)) : innerHeight
    })
    const vp = p.viewportSize()
    if (tall > vp.height + 4) {
      await p.setViewportSize({ width: vp.width, height: Math.min(6000, tall) })
      await p.waitForTimeout(250)
    }
    const dir = join(SHOT_DIR, DEV_NAME[dev] || dev) // 기기마다 폴더 하나
    ;(await import('node:fs')).mkdirSync(dir, { recursive: true })
    await p.screenshot({ path: join(dir, `${whoName} · ${String(++shotN).padStart(3, '0')} ${title}.png`) })
    if (tall > vp.height + 4) await p.setViewportSize({ width: vp.width, height: h0 })
  }
  if (process.env.SHOT === 'all') (await import('node:fs')).mkdirSync(SHOT_DIR, { recursive: true })
  const all = {}
  const add = (kind, dev, route, list) => { for (const x of list) { const key = `${kind}|${x.replace(/ \d+×\d+$/, '').replace(/ "[^"]*"$/, '')}`; const e = (all[key] ||= { n: 0, ex: x, at: `${dev} ${route}`, devs: new Set() }); e.n++; e.devs.add(dev) } }
  for (const [dev, [w, h, touch]] of Object.entries(DEV)) {
    if (pick.length && !pick.includes(dev)) continue
    shotN = 0 // 기기 폴더마다 001 부터
    for (const [who, routes] of [[me, MEMBER], [null, GUEST], [owner, ADMIN]]) {
      const p = await open({ who: who || undefined, w, h, phone: touch, dark: process.env.DARK === '1' }) // DARK=1: 어둡게로 열어요
      for (const r of routes) {
        await visit(p, r, '#main')
        const o = await wideOf(p)
        if (o) add('wide', dev, r, [o])
        if (process.env.SHOT === 'all') await shotAll(p, dev, who === null ? '손님' : who === owner ? '운영실' : '회원', r, h)
        else if (process.env.SHOT && SHOTS.includes(r) && who !== null) await p.screenshot({ path: join(TEST, '.ui', 'audit', `${dev} ${r.replace(/[#/%]/g, '_')}.png`) })
        const mres = await p.evaluate(measure, touch)
        for (const k of Object.keys(mres)) add(k, dev, r, mres[k])
      }
      await p.context().close()
    }
    console.log('✓', dev, `${w}×${h}`)
  }
  // 판(시트) 안에 초점이 갇히는지 · Esc 로 닫히고 누른 곳으로 초점이 돌아오는지
  const fp = await open({ who: me })
  await visit(fp, '#/study', '[data-sheet]')
  // 동네 시험(BASE_URL)처럼 저절로 열리는 판(팝업 공지 등)이 있으면 먼저 닫아요 (12-04)
  for (let i = 0; i < 3 && (await fp.$('#layer .dim')); i++) { await fp.keyboard.press('Escape'); await fp.waitForTimeout(300) }
  await fp.click('#main [data-sheet]')
  await fp.waitForSelector('#layer .sheet')
  let out = 0
  for (let i = 0; i < 25; i++) { await fp.keyboard.press('Tab'); if (!(await fp.evaluate(() => !!document.activeElement.closest('#layer')))) out++ }
  await fp.keyboard.press('Escape')
  await fp.waitForTimeout(300)
  console.log(out ? `✗ 판을 연 채 Tab 을 누르면 ${out}번 판 밖으로 나가요` : '✓ 판 안에 초점이 갇혀요', (await fp.$('#layer .sheet')) ? '· ✗ Esc 로 안 닫혀요' : '· ✓ Esc 로 닫혀요', (await fp.evaluate(() => !!document.activeElement?.closest('#main'))) ? '· ✓ 닫으면 초점이 본문으로 돌아와요' : '· ✗ 닫은 뒤 초점이 본문에 없어요')
  await br.close()

  const T = { cut: '화면 끝에 잘린 단추 · 링크', spill: '칸 밖으로 삐져나온 글자 (옆 칸에 닿음)', lightbox: '어둡게에서 밝은 큰 상자 (DARK=1)', lonely: "줄에 혼자 있는 '더 보기'가 한쪽에 붙음", wrap2: '짧은 글귀가 두 줄로 꺾임', headend: '머리줄 끝 단추가 오른쪽 끝에 안 붙음', ph: '안내 글이 말줄임표 없이 잘림', edgeoff: '같은 칸 상자의 왼쪽 끝이 3~12px 어긋남', wide: '옆으로 넘침', tiny: '누르는 곳이 24px 보다 작음', small: '손가락으로 누르기 작음 (40px 미만 · 터치 기기)', nolabel: '이름 없는 단추 · 입력 칸', nokey: '키보드(Tab)로 못 닿는 단추', hord: '제목 순서가 건너뜀 (h1 → h3 같은)', noalt: '설명 없는 그림', clip: '말줄임표 없이 잘린 글자', font: '11px 보다 작은 글자', hidden: '아래 탭 줄에 가림' }
  for (const [kind, title] of Object.entries(T)) {
    const rows = Object.entries(all).filter(([k]) => k.startsWith(`${kind}|`)).map(([, v]) => v).sort((a, b) => b.n - a.n)
    console.log(`\n■ ${title}: ${rows.length}가지 · ${rows.reduce((m, r) => m + r.n, 0)}곳`)
    for (const r of rows.slice(0, 28)) console.log(`  ${String(r.n).padStart(4)}  ${r.ex}   [${[...r.devs].join(' ')}] 예: ${r.at}`)
  }
  if (errs.length) console.log(`\n■ 콘솔 오류 ${new Set(errs).size}가지\n  ${[...new Set(errs)].slice(0, 12).join('\n  ')}`)
  srv.stop()
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + srv.log().slice(-1200))
  srv.stop()
  process.exit(1)
}
