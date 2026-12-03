// 오픈 전 전체 점검: 기기 다섯 가지로 모든 화면을 열어 누르는 곳 크기 · 이름 없는 단추 · 잘린 글자 · 작은 글자 · 탭 줄에 가린 내용 · 옆으로 넘침을 재요
//   node scripts/ui/audit.mjs [기기 이름 …]   (phone360 · phone390 · tabP · tabL · pc — 안 주면 모두)
//   같은 꼴은 한 줄로 묶어 많이 나온 차례로 보여 줘요. 고칠 곳을 찾는 도구라 check:ui 묶음에는 넣지 않아요.
import { join } from 'node:path'
import { TEST, browserKit, chromium, client, kstDay, member, startServer } from './lib.mjs'

const DEV = { phone360: [360, 780, true], phone390: [390, 844, true], tabP: [820, 1180, true], tabL: [1180, 820, true], pc: [1440, 900, false] }
const pick = process.argv.slice(2).filter((x) => DEV[x])
const srv = await startServer({ STAFF_2FA: 'off' })
const { BASE } = srv
try {
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const me = await member(BASE, 'audit01', '김점검', 16)
  const bread = await member(BASE, 'audit02', '박소금', 17, '빵')
  const meId = (await me('GET', '/api/me')).me.id
  await me('POST', '/api/me/tasks', { title: '과학 실험 보고서', subject: '과학', due: kstDay(1), memo: '실험복' })
  await me('POST', '/api/me/vocab/import', { items: [['abandon', '버리다'], ['benefit', '이익'], ['consider', '생각하다'], ['determine', '결정하다']] })
  await me('POST', '/api/todos', { text: '수학 문제집 42~45쪽', subject: '수학' })
  const meet = (await me('POST', '/api/meets', { name: '기말 수학 스터디', intro: '매주 모의고사 한 회씩 풀어요', study: true })).id
  await bread('POST', `/api/meets/${meet}/join`, {})
  await me('POST', `/api/meets/${meet}/events`, { title: '모의고사 1회 풀기', day: kstDay(2), time: '19:00' })
  await me('POST', `/api/meets/${meet}/todos`, { text: '교재 3단원 읽어 오기' })
  const p1 = (await bread('POST', '/api/posts', { topic: '#공부', tag: '질문', title: '이차방정식 근의 공식, 노래 말고 원리로 이해하고 싶은데 좋은 방법이 있을까요', body: '완전제곱식으로 바꾸는 곳이 막혀요.\n\n## 해 본 것\n교과서 예제는 따라 했어요.' })).id
  await me('POST', `/api/posts/${p1}/comments`, { body: '저는 완전제곱식부터 다시 봤어요. 아 씨발 그때 진짜 어려웠는데' })
  await me('POST', `/api/posts/${p1}/save`)
  await me('POST', '/api/answers', { body: '시험 끝나면 늦잠!' }).catch(() => {})
  await owner('POST', '/api/admin/notice', { title: '12월 10일 밤 점검', text: '12월 10일 밤 10시부터 30분 동안 점검해요', body: '점검하는 동안에는 글을 읽을 수만 있어요.' })
  await owner('POST', '/api/admin/boards', { tag: '기말고사', desc: '시험 범위 · 공부법 · 응원 한마디', color: '#4F86F0' })
  await owner('POST', '/api/admin/season', { name: '기말 시즌', until: kstDay(14), goal: 500 })
  await me('POST', '/api/report', { type: 'post', id: p1, reason: (await me('GET', '/api/me')).config.reasons[0] }).catch(() => {})
  const course = (await me('GET', '/api/edu')).courses[0]
  const MEMBER = ['#/feed', '#/topics', '#/feed/%23공부', `#/post/${p1}`, '#/write', '#/search', '#/answers', '#/meets', `#/meet/${meet}`, `#/meetinfo/${meet}`, '#/meetcal', '#/study', '#/rooms', '#/room/all', '#/studylog', '#/planner', '#/exam', '#/stats', '#/month', '#/today', '#/tasks', '#/vocab', '#/vocabtest', '#/timetable', '#/timer', '#/subjgoals', '#/week', '#/edu', `#/course/${course.id}`, `#/lesson/${course.lessons[0].id}`, '#/wrongs', '#/roadmap', '#/lnotes', '#/tracks', '#/teach', '#/me', '#/settings', '#/noti', '#/mycomments', '#/myanswers', '#/calendar', '#/myreports', '#/myaccepted', '#/timeline', '#/saves', '#/notices', '#/help', '#/news', '#/hello', '#/welcome', '#/safety', '#/parents', '#/teachers', '#/lecguide', '#/easyprivacy', '#/staff', '#/status', '#/seasons', '#/boards', '#/proofs', '#/openq', '#/rules', '#/about', '#/terms', '#/privacy', '#/youth', '#/ai', '#/eopneun-jjok', '#/post/999999']
  const GUEST = ['#/feed', `#/post/${p1}`, '#/login', '#/signup', '#/recover', '#/edu', '#/study', '#/help']
  const ADMIN = ['#/admin', '#/admin/live', '#/admin/risk', '#/admin/stats', '#/admin/reportstats', '#/admin/weekly', '#/admin/reports', '#/admin/messages', '#/admin/pending', '#/admin/appeals', '#/admin/edu', '#/admin/meets', '#/admin/prof', '#/admin/rooms', '#/admin/members', `#/admin/member/${meId}`, `#/admin/usertl/${meId}`, '#/admin/questions', '#/admin/orgs', '#/admin/media', '#/admin/boards', '#/admin/ncal', '#/admin/qpack', '#/admin/faq', '#/admin/words', '#/admin/proflab', '#/admin/audit', '#/admin/law', '#/admin/system', '#/admin/guide']

  const SHOTS = ['#/feed', `#/post/${p1}`, '#/study', '#/planner', '#/tasks', '#/today', '#/me', '#/settings', '#/edu', `#/meet/${meet}`, '#/admin', '#/admin/reports'] // SHOT=1 이면 이 화면들은 사진도 찍어요
  const br = await chromium.launch()
  const { errs, open, visit, wideOf } = browserKit(br, BASE, join(TEST, '.ui', 'audit'))
  // 한 화면을 재요 (브라우저 안에서 돌아요)
  const measure = (touch) => {
    const out = { tiny: [], small: [], nolabel: [], noalt: [], clip: [], font: [], hidden: [] }
    const cls = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).filter((c) => !/^(on|off|now|done|cur|busy|live|stud|mt\d+|mb\d+|f1|sp)$/.test(c)).slice(0, 3).join('.')}` : ''}`
    const where = (el) => { const p = el.closest('.card, .acard, .tbl, .top, .sheet, nav, header, footer, .hdin, .ptop, #tb, #nav, #rail'); return p && p !== el ? `${cls(p)} > ${cls(el)}` : cls(el) }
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
        else if (touch && Math.min(r.width, r.height) < 40) out.small.push(`${where(el)} ${Math.round(r.width)}×${Math.round(r.height)}`)
      }
      const label = (el.innerText || '').trim() || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || el.querySelector('img[alt]:not([alt=""])') || (el.id && document.querySelector(`label[for="${el.id}"]`)) || el.closest('label')?.innerText.trim() || el.getAttribute('aria-labelledby')
      if (!label) out.nolabel.push(where(el))
    }
    for (const el of document.querySelectorAll('#main img, #layer img, #rail img')) if (seen(el) && !el.hasAttribute('alt')) out.noalt.push(where(el))
    for (const el of document.querySelectorAll('#main *, #nav *, #tb *, #rail *, #layer *')) {
      if (!seen(el) || ![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue
      const cs = getComputedStyle(el)
      if (parseFloat(cs.fontSize) < 11) out.font.push(`${where(el)} ${cs.fontSize}`)
      // 말줄임표 없이 잘린 글자 (일부러 줄인 것은 빼요)
      if (el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none' && !el.closest('.mz, .ell, .ell2, .sr1')) out.clip.push(`${where(el)} "${el.textContent.trim().slice(0, 14)}"`)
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
      const p = await open({ who: who || undefined, w, h, phone: touch })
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
  await fp.click('#main [data-sheet]')
  await fp.waitForSelector('#layer .sheet')
  let out = 0
  for (let i = 0; i < 25; i++) { await fp.keyboard.press('Tab'); if (!(await fp.evaluate(() => !!document.activeElement.closest('#layer')))) out++ }
  await fp.keyboard.press('Escape')
  await fp.waitForTimeout(300)
  console.log(out ? `✗ 판을 연 채 Tab 을 누르면 ${out}번 판 밖으로 나가요` : '✓ 판 안에 초점이 갇혀요', (await fp.$('#layer .sheet')) ? '· ✗ Esc 로 안 닫혀요' : '· ✓ Esc 로 닫혀요', (await fp.evaluate(() => !!document.activeElement?.closest('#main'))) ? '· ✓ 닫으면 초점이 본문으로 돌아와요' : '· ✗ 닫은 뒤 초점이 본문에 없어요')
  await br.close()

  const T = { wide: '옆으로 넘침', tiny: '누르는 곳이 24px 보다 작음', small: '손가락으로 누르기 작음 (40px 미만 · 터치 기기)', nolabel: '이름 없는 단추 · 입력 칸', noalt: '설명 없는 그림', clip: '말줄임표 없이 잘린 글자', font: '11px 보다 작은 글자', hidden: '아래 탭 줄에 가림' }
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
