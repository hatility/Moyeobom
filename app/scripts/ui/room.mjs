// (scripts/ui 로 옮김 · 운영실 2단계 확인은 끄고 돌려요) node scripts/ui/room.mjs [사진 폴더]
// 모여봄 같이 공부하기 방 점검: 과목 바꾸기(번쩍임 · 링 끊김 없음) · 목표 · 할 일 · 채팅 켠 사람끼리 · 신고 → 운영실 앞뒤 채팅
//   node ui-room.mjs <개발/test 폴더> <사진 폴더>
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium, TEST as HERE } from './lib.mjs'
const TEST = HERE
const OUT = process.argv[2] || join(HERE, '.ui', 'room')
mkdirSync(OUT, { recursive: true })
const PORT = 19000 + Math.floor(Math.random() * 900)
const BASE = `http://127.0.0.1:${PORT}`
const DATA = mkdtempSync(join(tmpdir(), 'moyeobom-room-'))
const OWNER_PW = 'owner-pass-check-1'
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.mjs'], { cwd: TEST, env: { ...process.env, STAFF_2FA: 'off', LISTEN_PORT: String(PORT), DATA_DIR: DATA, SIGNUP_OPEN: '1', OWNER_LOGIN: 'owner', OWNER_PASSWORD: OWNER_PW, IP_KEY: 'room-check-key' }, stdio: ['ignore', 'pipe', 'pipe'] })
let log = ''
srv.stdout.on('data', (d) => (log += d))
srv.stderr.on('data', (d) => (log += d))
const stop = (code) => {
  srv.kill()
  rmSync(DATA, { recursive: true, force: true })
  process.exit(code)
}
for (let i = 0; i < 80; i++) {
  try { if ((await fetch(`${BASE}/healthz`)).ok) break } catch {}
  await new Promise((r) => setTimeout(r, 100))
}
function client() {
  let jar = ''
  return async (method, path, body) => {
    const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', 'x-moyeobom': '1', cookie: jar }, body: body ? JSON.stringify(body) : undefined })
    const set = r.headers.get('set-cookie')
    if (set) jar = set.split(';')[0]
    const data = await r.json()
    if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${JSON.stringify(data)}`)
    return data
  }
}
const PWD = (login) => `secret-word-${login.length}7x`
async function member(login, name) {
  const call = client()
  const d = await call('GET', `/api/names/draw?kind=${encodeURIComponent('동물')}&birth=2009-05`)
  await call('POST', '/api/signup', { name, login, password: PWD(login), birth: '2009-05', ...d.tag, agree: true })
  return call
}
const step = (t) => console.log('✓', t)
try {
  const sudal = await member('sudal01', '김수달')
  const panda = await member('panda02', '박판다')
  const tokki = await member('tokki03', '이토끼')
  await member('yeou04', '최여우')
  // 박판다: 오늘 할 일 · D-day (방 화면 왼쪽에 보여요)
  for (const [text, subject] of [['수학 문제집 3쪽', '수학'], ['영어 단어 30개', '영어'], ['과학 실험 보고서', '과학']]) await panda('POST', '/api/todos', { text, subject, minutes: 30 })
  const t1 = (await panda('GET', '/api/study')).todos[1]
  await panda('POST', `/api/todos/${t1.id}/toggle`)
  const day = new Date(Date.now() + 12 * 86400_000 + 9 * 3600_000).toISOString().slice(0, 10)
  await panda('POST', '/api/ddays', { title: '2학기 기말', day })
  // 김수달 (채팅 켬) · 이토끼 (채팅 끔) 먼저 방에
  await sudal('POST', '/api/study/start', { subject: '영어', room: 'all' })
  await sudal('POST', '/api/study/chat', { on: true })
  await tokki('POST', '/api/study/start', { subject: '과학', room: 'all' })

  const b = await chromium.launch({ channel: 'chrome' })
  const errs = []
  const watch = (p, who) => {
    p.on('pageerror', (e) => errs.push(`${who} 페이지 오류: ${e.message}`))
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) errs.push(`${who} 콘솔: ${m.text().slice(0, 160)}`) })
  }
  const until = async (p, fn, arg, what = '조건') => {
    for (let i = 0; i < 100; i++) {
      if (await p.evaluate(fn, arg)) return
      await p.waitForTimeout(100)
    }
    throw new Error(`기다리다 시간 초과: ${what}`)
  }
  const shot = async (p, n, full = false) => {
    await p.waitForTimeout(380)
    await p.screenshot({ path: `${OUT}/${n}.png`, fullPage: full })
    console.log('찍음', n)
  }
  const login = async (p, id, pw) => {
    await p.goto(BASE + '#/login', { waitUntil: 'networkidle' })
    await p.fill('[data-bind="login.login"]', id)
    await p.fill('[data-bind="login.password"]', pw)
    await p.click('[data-act="login"]')
    await p.waitForSelector('.bellb:visible')
  }
  const chatTexts = (p) => p.$$eval('[data-chat] .chatl .ctx', (xs) => xs.map((x) => x.textContent))

  // ── PC 1440: 박판다 ──
  const pc = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  watch(pc, 'PC')
  await login(pc, 'panda02', PWD('panda02'))
  await pc.goto(BASE + '/#/room/all')
  await pc.waitForSelector('.sroom .rstart')
  if ((await pc.$$('.rseats .seat.on')).length !== 2) throw new Error('같이 공부 중 2명이 안 보여요')
  if (!(await pc.$('.rseats .schat'))) throw new Error('채팅 켠 사람 표시가 없어요')
  // 채팅은 오른쪽 칸 '채팅' 탭 안에 있어요 (2026-12-02 새 틀)
  await pc.click('.rtabs [data-v="chat"]')
  await pc.waitForSelector('.chatoff')
  if (await pc.$('.chatbox')) throw new Error('채팅을 켜지 않았는데 채팅 칸이 보여요')
  await pc.click('.rtabs [data-v="people"]')
  await pc.waitForSelector('.rseats')
  step('들어가기 전: 같이 공부 중 2명 (과목 · 채팅 켠 사람 표시) · 채팅은 꺼져 있어요')
  await shot(pc, '01 PC 방 들어가기 전 (과목 고르기 · 같이 공부 중)')
  await pc.click('.rstart [data-act="subject"][data-v="수학"]')
  await pc.click('.rstart [data-act="startStudy"]')
  await pc.waitForSelector('[data-ring]')
  await pc.waitForSelector('.rgoal .subj')
  await pc.waitForSelector('.rtodo .td')
  step('공부 시작: 25분 링 · 오늘 목표 · 오늘 할 일')
  await pc.waitForTimeout(6200)
  await shot(pc, '02 PC 공부 중 (링 · 목표 · 할 일 · 같이 공부 중)')

  // 과목 바꾸기: 뼈대(.sk)가 한 번이라도 생기거나 방 화면이 사라지면 실패 · 링 시계는 25:00 으로 돌아가지 않아요
  const before = await pc.evaluate(() => ({ pomo: document.querySelector('[data-tick="pomo"]').textContent, today: document.querySelector('[data-tick="today"]').textContent }))
  await pc.evaluate(() => {
    window.__flash = 0
    window.__gone = 0
    new MutationObserver(() => {
      if (document.querySelector('#main .sk')) window.__flash++
      if (!document.querySelector('#main .sroom')) window.__gone++
    }).observe(document.getElementById('main'), { childList: true, subtree: true })
  })
  await pc.click('.rsub [data-act="switchSubject"][data-v="영어"]')
  await until(pc, () => document.querySelector('.rsub .chip.on')?.textContent === '영어', null, '영어로 바뀜')
  await pc.waitForTimeout(700)
  const after = await pc.evaluate(() => ({ pomo: document.querySelector('[data-tick="pomo"]').textContent, today: document.querySelector('[data-tick="today"]').textContent, flash: window.__flash, gone: window.__gone, sub: document.querySelector('.rtoday').textContent }))
  if (after.flash || after.gone) throw new Error(`과목을 바꿀 때 화면이 번쩍여요 (뼈대 ${after.flash} · 사라짐 ${after.gone})`)
  if (after.pomo === '25:00' || after.pomo > before.pomo) throw new Error(`과목을 바꾸니 링이 처음으로 돌아가요 (${before.pomo} → ${after.pomo})`)
  if (after.today < before.today) throw new Error(`오늘 시간이 뒤로 갔어요 (${before.today} → ${after.today})`)
  if (!after.sub.includes('영어')) throw new Error('오늘 줄에 바뀐 과목이 없어요')
  step(`과목 바꾸기: 번쩍임 없음 · 링 ${before.pomo} → ${after.pomo} · 오늘 ${before.today} → ${after.today}`)
  await pc.waitForTimeout(1200)
  const mySeat = await pc.$eval('.rseats .seat.me .ssub', (x) => x.textContent)
  if (mySeat !== '영어') throw new Error(`내 자리에 과목이 안 바뀌어요: ${mySeat}`)
  step('내 자리 과목도 영어로')
  await shot(pc, '03 PC 과목 바꿔도 링 · 시간 그대로')

  // 할 일 누르기 (방에서 바로)
  await pc.click('.rtodo .td:not(.on)')
  await until(pc, () => document.querySelectorAll('.rtodo .td.on').length === 2, null, '할 일 지우기')
  step('방에서 할 일 하나 지우기')

  // 채팅 켜기 → 김수달 채팅이 3초 안에 와요 · 내가 보낸 것도 바로
  await pc.click('.rtabs [data-v="chat"]')
  await pc.click('.chatoff [data-act="chatToggle"]')
  await pc.waitForSelector('.chatbox [data-chat]')
  await sudal('POST', '/api/study/room/all/chat', { body: '안녕하세요 저는 영어 단어 외우는 중이에요' })
  await until(pc, () => [...document.querySelectorAll('[data-chat] .ctx')].some((x) => x.textContent.includes('영어 단어 외우는')), null, '김수달 채팅이 와요')
  step('채팅 켜면 켠 사람 채팅이 3초 안에 보여요')
  await pc.fill('[data-bind="form.chat"]', '반가워요! 저는 수학 문제집 풀어요')
  await pc.press('[data-bind="form.chat"]', 'Enter')
  await until(pc, () => [...document.querySelectorAll('[data-chat] .chatl.me .ctx')].some((x) => x.textContent.includes('수학 문제집')), null, '내 채팅')
  if (await pc.inputValue('[data-bind="form.chat"]')) throw new Error('보낸 뒤 채팅 칸이 비지 않아요')
  step('Enter 로 보내기 · 칸이 비어요')
  // 쓰는 중에 새 채팅이 와도 쓰던 글 · 커서가 그대로
  await pc.fill('[data-bind="form.chat"]', '쓰는 중')
  await pc.waitForTimeout(1600) // 같은 사람 채팅은 1.5초에 하나 (서버 규칙)
  await sudal('POST', '/api/study/room/all/chat', { body: '좋아요 30분 뒤에 쉬어요' })
  await until(pc, () => [...document.querySelectorAll('[data-chat] .ctx')].some((x) => x.textContent.includes('30분 뒤')), null, '두 번째 채팅')
  const typing = await pc.evaluate(() => ({ v: document.activeElement?.value, f: document.activeElement?.dataset?.bind }))
  if (typing.v !== '쓰는 중' || typing.f !== 'form.chat') throw new Error(`새 채팅이 오니 쓰던 글이 사라져요: ${JSON.stringify(typing)}`)
  step('쓰는 중에 새 채팅이 와도 쓰던 글 · 커서 그대로')
  await pc.fill('[data-bind="form.chat"]', '')
  await shot(pc, '04 PC 채팅 켬 (켠 사람끼리만)')

  // 연락처는 못 보내요
  await pc.fill('[data-bind="form.chat"]', '내 번호 010-1234-5678 로 연락해')
  await pc.press('[data-bind="form.chat"]', 'Enter')
  await pc.waitForSelector('.s-check')
  step('연락처가 보이면 보내기 전에 막아요')
  await shot(pc, '05 PC 채팅에 연락처는 못 보내요')
  await pc.click('.s-check [data-act="close"]')
  await pc.fill('[data-bind="form.chat"]', '')

  // 힘든 낱말이면 상담 안내 먼저
  await pc.fill('[data-bind="form.chat"]', '요즘 너무 지쳐서 사라지고 싶다')
  await pc.press('[data-bind="form.chat"]', 'Enter')
  await pc.waitForSelector('.s-chatHard')
  step('힘든 낱말이면 1388 · 109 안내 먼저')
  await shot(pc, '06 PC 힘든 낱말이면 상담 먼저')
  await pc.click('[data-act="chatAnyway"]')
  await until(pc, () => [...document.querySelectorAll('[data-chat] .chatl.me .ctx')].some((x) => x.textContent.includes('지쳐서')), null, '그래도 보내기')
  step('그래도 보내기')

  // 남의 채팅 메뉴: 신고 · 차단
  await pc.click('[data-chat] .chatl:not(.me) .cmenu')
  await pc.waitForSelector('.s-chatMenu')
  await shot(pc, '07 PC 채팅 메뉴 (신고 · 차단)')
  await pc.click('.s-chatMenu [data-act="openReport"]')
  await pc.waitForSelector('.s-report')
  await pc.click('.s-report .rad >> nth=0')
  await pc.click('.s-report [data-act="report"]')
  await pc.waitForSelector('.s-report', { state: 'detached' })
  if (!(await pc.$('.sroom'))) throw new Error('신고하니 방에서 나가졌어요')
  step('채팅 신고 · 방에 그대로')

  // ── 휴대폰 390: 이토끼 (채팅 끔 → 켬) ──
  const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage()
  watch(ph, '휴대폰')
  await login(ph, 'tokki03', PWD('tokki03'))
  await ph.goto(BASE + '/#/room/all')
  await ph.waitForSelector('[data-ring]')
  if (await ph.$('.chatbox')) throw new Error('휴대폰: 채팅 끈 사람에게 채팅이 보여요')
  const w = await ph.evaluate(() => document.documentElement.scrollWidth)
  if (w > 390) throw new Error(`휴대폰 방이 옆으로 넘쳐요 (${w}px)`)
  await ph.click('.rtabs [data-v="chat"]')
  await ph.waitForSelector('.chatoff')
  if (await ph.$('.chatbox')) throw new Error('휴대폰: 채팅 탭에서도 채팅 끈 사람에게 채팅이 보여요')
  step('휴대폰: 채팅 끈 사람은 채팅이 안 보여요 · 옆으로 안 넘쳐요')
  await shot(ph, '08 휴대폰 방 (채팅 꺼짐)')
  await shot(ph, '09 휴대폰 방 전체 (채팅 꺼짐)', true)
  await ph.click('.chatoff [data-act="chatToggle"]')
  await ph.waitForSelector('.chatbox [data-chat] .chatl')
  const seen = await chatTexts(ph)
  if (!seen.some((t) => t.includes('수학 문제집')) || !seen.some((t) => t.includes('30분 뒤'))) throw new Error(`휴대폰: 켠 뒤 채팅이 안 보여요 ${JSON.stringify(seen)}`)
  step('휴대폰: 켜면 이 방 채팅이 보여요')
  await ph.evaluate(() => document.querySelector('.chatbox').scrollIntoView({ block: 'center' }))
  await shot(ph, '10 휴대폰 채팅 켬')

  // 폭 8가지: 방 안 어떤 것도 화면 밖으로 넘치지 않아요 (채팅 켠 상태)
  for (const width of [320, 360, 390, 768, 900, 1024, 1180, 1440]) {
    await ph.setViewportSize({ width, height: 860 })
    await ph.waitForTimeout(350)
    await ph.waitForSelector('.sroom .chatbox')
    const bad = await ph.evaluate(() => {
      const W = document.documentElement.clientWidth
      const out = []
      if (document.documentElement.scrollWidth > W) out.push(`문서 ${document.documentElement.scrollWidth}px`)
      // 옆으로 미는 줄(가로 스크롤 · 휴대폰 과목 칩 · 거르기 칩) 안의 칸은 빼요: 줄 자체가 화면 안이면 괜찮아요 (lib.mjs wideOf 와 같은 기준)
      const inScroller = (el) => {
        for (let a = el.parentElement; a; a = a.parentElement) {
          if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowX)) {
            const ar = a.getBoundingClientRect()
            return ar.right <= W + 1 && ar.left >= -1
          }
        }
        return false
      }
      for (const el of document.querySelectorAll('.sroom *')) {
        const r = el.getBoundingClientRect()
        if (r.width && (r.right > W + 1 || r.left < -1) && !inScroller(el)) out.push(`${el.className || el.tagName} ${Math.round(r.left)}~${Math.round(r.right)}`)
      }
      return out.slice(0, 6)
    })
    if (bad.length) throw new Error(`${width}px 에서 넘쳐요: ${bad.join(' | ')}`)
  }
  await ph.setViewportSize({ width: 390, height: 844 })
  step('폭 8가지 (320~1440) 넘침 없음')
  // PC 박판다가 채팅을 끄면 칸이 사라지고 더는 안 물어봐요
  await pc.click('.chatbox [data-act="chatToggle"]')
  await pc.waitForSelector('.chatoff')
  step('채팅 끄기 → 칸이 사라져요')

  // ── 운영실: 채팅 신고 → 앞뒤 채팅 ──
  const own = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  watch(own, '운영실')
  await login(own, 'owner', OWNER_PW)
  await own.goto(BASE + '/#/admin/reports')
  await own.waitForSelector('.tr a[href*="/admin/target/chat/"]')
  await shot(own, '11 운영실 신고 목록 (채팅)')
  await own.click('.tr a[href*="/admin/target/chat/"]')
  await own.waitForSelector('.ttl2:has-text("앞뒤 채팅")')
  const ctx = await own.$$eval('.ttl2:has-text("앞뒤 채팅") + .tbl .tr', (xs) => xs.map((x) => x.textContent))
  if (!(await own.$('.ttl2:has-text("앞뒤 채팅") + .tbl .tr.hot'))) throw new Error('신고된 채팅 줄이 눈에 띄지 않아요')
  if (!ctx.some((t) => t.includes('수학 문제집'))) throw new Error(`운영실 앞뒤 채팅에 앞 대화가 없어요 ${JSON.stringify(ctx)}`)
  if (!(await own.textContent('body')).includes('채팅은 IP 를 남기지 않아요')) throw new Error('운영실에 IP 안내가 없어요')
  step('운영실: 신고된 채팅과 앞뒤 10분 대화 · IP 안 남김 안내')
  await shot(own, '12 운영실 채팅 살펴보기 (앞뒤 10분)', true)

  await b.close()
  console.log(errs.length ? `\n문제 ${errs.length}개\n${errs.join('\n')}` : '\n문제 없음')
  stop(errs.length ? 1 : 0)
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + log.slice(-1500))
  stop(1)
}
