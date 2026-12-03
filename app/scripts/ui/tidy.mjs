// (scripts/ui 로 옮김 · 운영실 2단계 확인은 끄고 돌려요) node scripts/ui/tidy.mjs [사진 폴더]
// 섞은 안 정리판 반영 점검: 빈 데이터로 서버를 띄워 회원 · 글 · 댓글 · 답 · 공부 · 시즌을 넣고, PC · 휴대폰 · 밝게 · 어둡게 사진을 찍어요
//   node ui-tidy.mjs <개발/test 폴더> <사진 폴더>
//   살펴보는 것: 페이지 오류 · 콘솔 오류 · 안 그려진 아이콘 · 8가지 폭에서 옆으로 넘침
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium, TEST as HERE } from './lib.mjs'
const TEST = HERE
const OUT = process.argv[2] || join(HERE, '.ui', 'tidy')
mkdirSync(OUT, { recursive: true })
const PORT = 19000 + Math.floor(Math.random() * 900)
const BASE = `http://127.0.0.1:${PORT}`
const DATA = mkdtempSync(join(tmpdir(), 'moyeobom-tidy-'))
const OWNER_PW = 'owner-pass-tidy-1'
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.mjs'], { cwd: TEST, env: { ...process.env, STAFF_2FA: 'off', LISTEN_PORT: String(PORT), DATA_DIR: DATA, SIGNUP_OPEN: '1', OWNER_LOGIN: 'owner', OWNER_PASSWORD: OWNER_PW, IP_KEY: 'tidy-check-key' }, stdio: ['ignore', 'pipe', 'pipe'] })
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
  const call = async (method, path, body) => {
    const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', 'x-moyeobom': '1', cookie: jar }, body: body ? JSON.stringify(body) : undefined })
    const set = r.headers.get('set-cookie')
    if (set) jar = set.split(';')[0]
    const data = await r.json()
    if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${JSON.stringify(data)}`)
    return data
  }
  call.jar = () => jar
  return call
}
const y = new Date().getFullYear()
const PWD = (login) => `secret-word-${login.length}7x`
async function member(login, name, age, kind) {
  const call = client()
  const birth = `${y - age}-03`
  const d = await call('GET', `/api/names/draw?kind=${encodeURIComponent(kind)}&birth=${birth}`)
  await call('POST', '/api/signup', { name, login, password: PWD(login), birth, ...d.tag, agree: true })
  return call
}
const kstDay = (plus) => new Date(Date.now() + 9 * 3_600_000 + plus * 86_400_000).toISOString().slice(0, 10)
const step = (t) => console.log('✓', t)
try {
  // ── 넣을 것: 시즌 · 회원 여섯 · 글 · 댓글 · 오늘의 질문 답 · 모임 · 공부 · 할 일 · D-day ──
  const owner = client()
  await owner('POST', '/api/login', { login: 'owner', password: OWNER_PW })
  await owner('POST', '/api/admin/season', { name: '시험 시즌', until: kstDay(12), goal: 1000 })
  const P = [
    ['sudal01', '김수달', 16, '동물', '#공부', '정보', '수학 서술형 이렇게 쓰니까 부분 점수 올랐어요', '풀이 첫 줄에 무엇을 구하는지 써요'],
    ['bread02', '박빵빵', 15, '빵', '#음악', '후기', '어제 코노에서 고음 처음으로 성공함', '목 풀고 갔더니 됐어요'],
    ['office03', '이직장', 25, '회사원', '#고민', '정보', '고등학생 때 진로 고민, 지나고 보니 이랬어요', '조급해하지 않아도 돼요'],
    ['gamer04', '최게임', 17, '동물', '#게임', '질문', '이번 시즌 메타 vs 지난 시즌 메타, 뭐가 나아요?', '여러분 생각은요'],
    ['runner05', '정달리', 16, '동물', '#운동', '인증', '아침 러닝 3km, 4주째 이어 가는 중', '오늘도 완주'],
    ['draw06', '한그림', 18, '빵', '#그림', '질문', '원근법 처음 배울 때 무엇부터 해요?', '소실점이 어려워요'],
  ]
  const M = {}
  const ids = {}
  for (const [login, name, age, kind, topic, tag, title, body] of P) {
    M[login] = await member(login, name, age, kind)
    ids[login] = (await M[login]('POST', '/api/posts', { topic, tag, title, body })).id
  }
  await M.bread02('POST', `/api/posts/${ids.sudal01}/comments`, { body: '식마다 이유 쓰는 거 진짜 중요해요' })
  await M.office03('POST', `/api/posts/${ids.sudal01}/comments`, { body: '결론 줄에 단위까지 쓰면 더 좋아요' })
  await M.gamer04('POST', '/api/answers', { body: '게임 OST 틀어 놓고 공부해요' })
  await M.draw06('POST', '/api/answers', { body: '비 오는 날 듣는 잔잔한 노래요' })
  await M.runner05('POST', '/api/meets', { name: '아침 러닝 크루', intro: '매일 아침 7시에 달리고 인증해요' })
  const me = M.sudal01
  await me('POST', '/api/todos', { text: '파이썬 4강 읽기', subject: '코딩' })
  await me('POST', '/api/todos', { text: '서술형 기출 5문제', subject: '수학' })
  await me('POST', '/api/ddays', { title: '기말고사', day: kstDay(12) })
  await M.office03('POST', '/api/study/start', { subject: '영어', room: 'all' })
  await me('POST', '/api/study/start', { subject: '코딩', room: 'all' })
  step('시즌 · 회원 6 · 글 6 · 댓글 2 · 답 2 · 모임 · 할 일 · D-day · 공부 중 2명')

  const b = await chromium.launch({ channel: 'chrome' })
  const errs = []
  const shots = []
  const ctx = async ({ phone, dark, who }) => {
    const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } })
    if (who) {
      const [name, value] = who.jar().split('=')
      await c.addCookies([{ name, value, url: BASE }])
    }
    await c.addInitScript((t) => localStorage.setItem('mb-theme', t), dark ? 'night' : 'light')
    const p = await c.newPage()
    p.on('pageerror', (e) => errs.push(`페이지 오류: ${e.message}`))
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) errs.push(`콘솔: ${m.text().slice(0, 160)}`) })
    return p
  }
  const visit = async (p, hash, wait = '.app') => {
    await p.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' })
    await p.waitForSelector(wait)
    await p.waitForTimeout(450)
  }
  const shot = async (p, name) => {
    const left = await p.$$eval('i[data-lucide]', (xs) => [...new Set(xs.map((x) => x.getAttribute('data-lucide')))])
    if (left.length) errs.push(`${name}: 안 그려진 아이콘 ${left.join(', ')}`)
    await p.screenshot({ path: `${OUT}/${name}.png` })
    shots.push(name)
  }
  const pages = [['#/feed', '홈', '.nst'], ['#/topics', '주제', '.board'], [`#/feed/${encodeURIComponent('#공부')}`, '주제 · #공부', '.nst'], [`#/post/${ids.sudal01}`, '글 보기', '.phead'], ['#/meets', '모임', '.top'], ['#/study', '공부방', '.edug'], ['#/edu', '에듀', '.top'], ['#/me', '나', '.msum'], ['#/answers', '오늘의 질문', '.qdark']]
  let n = 1
  for (const [phone, dark] of [[false, false], [true, false], [false, true], [true, true]]) {
    const p = await ctx({ phone, dark, who: me })
    for (const [hash, label, wait] of pages) {
      if (dark && !['홈', '글 보기', '공부방', '오늘의 질문'].includes(label)) continue
      await visit(p, hash, wait)
      await shot(p, `${String(n++).padStart(2, '0')} ${label} (${phone ? '휴대폰' : 'PC'}${dark ? ' · 어둡게' : ''})`)
    }
  }
  step('회원 화면 · 밝게 · 어둡게')
  // 손님: 첫 화면 · 공부방 (가입 안내)
  for (const phone of [false, true]) {
    const p = await ctx({ phone })
    await visit(p, '#/feed', '.nst')
    if (await p.$('.kv2')) errs.push('손님 첫 화면에 내 책상이 보여요')
    if (await p.$('.evr .gdot')) errs.push('손님 광장에 공부 시작이 보여요')
    await shot(p, `${String(n++).padStart(2, '0')} 손님 첫 화면 (${phone ? '휴대폰' : 'PC'})`)
    await visit(p, '#/study', '.top')
    await shot(p, `${String(n++).padStart(2, '0')} 손님 공부방 (${phone ? '휴대폰' : 'PC'})`)
  }
  step('손님 화면: 내 책상 없음 · 광장에 공부 시작 없음')
  // 운영실: 시즌 카드
  const ap = await ctx({ who: owner })
  await visit(ap, '#/admin/questions', '.acard')
  await shot(ap, `${String(n++).padStart(2, '0')} 운영실 시즌 카드 (PC)`)
  // 어둡게 단추: 눌러서 바뀌는지
  const tp = await ctx({ who: me })
  await visit(tp, '#/feed', '.nst')
  await tp.click('.hact [data-act="themeFlip"]')
  await tp.waitForTimeout(300)
  if (!(await tp.$('.app.night'))) errs.push('머리의 어둡게 단추를 눌러도 어두워지지 않아요')
  if ((await tp.evaluate(() => localStorage.getItem('mb-theme'))) !== 'night') errs.push('어둡게를 눌러도 기억하지 않아요')
  step('머리 어둡게 단추 → 어두워지고 기억해요')
  // 넘침: 8가지 폭
  const wide = []
  for (const w of [360, 390, 430, 768, 900, 1024, 1280, 1440]) {
    const c = await b.newContext({ viewport: { width: w, height: 860 } })
    const [name, value] = me.jar().split('=')
    await c.addCookies([{ name, value, url: BASE }])
    const p = await c.newPage()
    p.on('pageerror', (e) => errs.push(`페이지 오류(${w}): ${e.message}`))
    for (const [hash, label, wait] of pages) {
      await visit(p, hash, wait)
      const o = await p.evaluate(() => {
        const W = innerWidth
        const doc = document.documentElement.scrollWidth > W + 1
        const bad = [...document.querySelectorAll('#main *, #nav *')].filter((el) => {
          const r = el.getBoundingClientRect()
          if (!r.width || r.right <= W + 1) return false
          for (let a = el.parentElement; a; a = a.parentElement) {
            const cs = getComputedStyle(a)
            if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) { const ar = a.getBoundingClientRect(); if (ar.right <= W + 1) return false }
          }
          return true
        }).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`)
        return doc || bad.length ? `${doc ? '문서 ' : ''}${bad.join(' ')}` : ''
      })
      if (o) wide.push(`${w}px ${label}: ${o}`)
    }
    await c.close()
  }
  await b.close()
  console.log(`찍음 ${shots.length}장`)
  console.log(wide.length ? `넘침 ${wide.length}곳\n${wide.join('\n')}` : '8가지 폭 넘침 없음')
  console.log(errs.length ? `\n문제 ${errs.length}개\n${[...new Set(errs)].join('\n')}` : '오류 · 안 그려진 아이콘 없음')
  stop(errs.length || wide.length ? 1 : 0)
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + log.slice(-1500))
  stop(1)
}
