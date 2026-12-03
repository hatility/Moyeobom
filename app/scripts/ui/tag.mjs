// (scripts/ui 로 옮김 · 운영실 2단계 확인은 끄고 돌려요) node scripts/ui/tag.mjs [사진 폴더]
// 모여봄 이름표 종류 점검: 만 20세 미만은 동물 · 빵 두 칸, 만 20세 이상은 세 칸 · 빵 · 회사원 그림이 글 목록에 보이는지
//   node ui-tag.mjs <개발/test 폴더> <사진 폴더>
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium, TEST as HERE } from './lib.mjs'
const TEST = HERE
const OUT = process.argv[2] || join(HERE, '.ui', 'tag')
mkdirSync(OUT, { recursive: true })
const PORT = 19000 + Math.floor(Math.random() * 900)
const BASE = `http://127.0.0.1:${PORT}`
const DATA = mkdtempSync(join(tmpdir(), 'moyeobom-tag-'))
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.mjs'], { cwd: TEST, env: { ...process.env, STAFF_2FA: 'off', LISTEN_PORT: String(PORT), DATA_DIR: DATA, SIGNUP_OPEN: '1', OWNER_LOGIN: 'owner', OWNER_PASSWORD: 'owner-pass-check-1', IP_KEY: 'tag-check-key' }, stdio: ['ignore', 'pipe', 'pipe'] })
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
async function member(login, name, birth, kind) {
  const call = client()
  const d = await call('GET', `/api/names/draw?kind=${encodeURIComponent(kind)}&birth=${birth}`)
  await call('POST', '/api/signup', { name, login, password: PWD(login), birth, ...d.tag, agree: true })
  return call
}
const step = (t) => console.log('✓', t)
try {
  // 첫 화면에 보일 글: 동물 · 빵(10대) · 회사원(20대)
  const posts = [['sudal01', '김수달', '2009-05', '동물', '#공부', '수학 서술형 이렇게 쓰니까 부분 점수 올랐어요'], ['bread02', '박빵빵', '2010-02', '빵', '#음악', '어제 코노에서 고음 처음으로 성공함'], ['office03', '이직장', '2001-07', '회사원', '#고민', '고등학생 때 진로 고민, 지나고 보니 이랬어요'], ['bread04', '최소금', '2008-11', '빵', '#게임', '시험 끝나면 같이 할 게임 추천해 주세요']]
  for (const [login, name, birth, kind, topic, title] of posts) {
    const c = await member(login, name, birth, kind)
    await c('POST', '/api/posts', { topic, title, body: '본문이에요' })
  }
  const b = await chromium.launch({ channel: 'chrome' })
  const errs = []
  const watch = (p) => {
    p.on('pageerror', (e) => errs.push(`페이지 오류: ${e.message}`))
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) errs.push(`콘솔: ${m.text().slice(0, 160)}`) })
  }
  const shot = async (p, n) => {
    await p.waitForTimeout(380)
    await p.screenshot({ path: `${OUT}/${n}.png` })
    console.log('찍음', n)
  }
  const kinds = (p) => p.$$eval('.seg.kinds > span', (xs) => xs.map((x) => x.textContent.trim()))
  const picked = async (p, k) => {
    for (let i = 0; i < 40 && !(await p.$eval('.seg.kinds .on', (x, k) => x.textContent.trim() === k, k)); i++) await p.waitForTimeout(100)
    await p.waitForTimeout(400)
  }
  // 휴대폰 가입: 첫 단계 채우기
  const signup = async (p, login, by, bm) => {
    await p.goto(BASE + '/#/signup', { waitUntil: 'networkidle' })
    await p.reload({ waitUntil: 'networkidle' })
    await p.fill('[data-bind="signup.name"]', '홍길동')
    await p.fill('[data-bind="signup.login"]', login)
    await p.fill('[data-bind="signup.password"]', 'secret-word-x9')
    await p.fill('[data-bind="signup.password2"]', 'secret-word-x9')
    await p.selectOption('[data-bind="signup.by"]', by)
    await p.selectOption('[data-bind="signup.bm"]', bm)
    await p.click('[data-act="signupNext"]')
    await p.waitForSelector('.seg.kinds')
    await p.waitForSelector('.pick .av')
  }
  const ph = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage()
  watch(ph)
  const y = new Date().getFullYear()
  await signup(ph, 'teen0001', String(y - 16), '03')
  const k1 = await kinds(ph)
  if (k1.join() !== '동물,빵') throw new Error(`만 20세 미만인데 종류가 ${k1.join()}`)
  step('만 20세 미만 가입: 동물 · 빵 두 칸만')
  await shot(ph, '01 휴대폰 가입 이름 뽑기 (만 20세 미만 · 동물)')
  await ph.click('.seg.kinds [data-v="빵"]')
  await picked(ph, '빵')
  step(`빵 고르기 → ${await ph.textContent('.pick .nm')}`)
  await shot(ph, '02 휴대폰 가입 이름 뽑기 (빵)')
  await signup(ph, 'adult001', String(y - 25), '06')
  const k2 = await kinds(ph)
  if (k2.join() !== '동물,빵,회사원') throw new Error(`만 20세 이상인데 종류가 ${k2.join()}`)
  await ph.click('.seg.kinds [data-v="회사원"]')
  await picked(ph, '회사원')
  step(`만 20세 이상 가입: 세 칸 · 회사원 고르기 → ${await ph.textContent('.pick .nm')}`)
  await shot(ph, '03 휴대폰 가입 이름 뽑기 (만 20세 이상 · 회사원)')
  // 가입 끝내기 (회사원)
  await ph.check('[data-bind="signup.agree"]')
  await ph.click('[data-act="signupDo"]')
  await ph.waitForSelector('[data-bind="signup.saved"]')
  await ph.check('[data-bind="signup.saved"]')
  await ph.click('[data-act="signupDone"]')
  await ph.waitForSelector('#tb a')
  step('회사원 이름표로 가입 끝')

  // PC: 회사원(성인) 이름표 바꾸기 판 · 첫 화면 글 목록
  const pc = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  watch(pc)
  await pc.goto(BASE + '#/login', { waitUntil: 'networkidle' })
  await pc.fill('[data-bind="login.login"]', 'office03')
  await pc.fill('[data-bind="login.password"]', PWD('office03'))
  await pc.click('[data-act="login"]')
  await pc.waitForSelector('.nav.hd2 .hme')
  await pc.goto(BASE + '/#/feed')
  await pc.waitForSelector('.dsk .ccol'); await pc.waitForTimeout(800); console.log('그림 수', await pc.$$eval('.dsk .ccol .av', (xs) => xs.length), await pc.$$eval('.dsk .ccol .av', (xs) => xs.filter((x) => x.getBoundingClientRect().width > 0).length))
  await shot(pc, '04 PC 첫 화면 (동물 · 빵 · 회사원 이름표)')
  // 시험용: 가입하자마자는 30일 동안 이름표를 못 바꿔서, 임시 DB 의 바꾼 날짜를 비워 판을 열어 봐요
  { const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(join(DATA, 'moyeobom.db')); db.exec('UPDATE users SET renamed_at = 1'); db.close() }
  await pc.goto(BASE + '/#/settings')
  await pc.reload({ waitUntil: 'networkidle' })
  await pc.waitForSelector('[data-act="renameOpen"]')
  const line = await pc.textContent('[data-act="renameOpen"]')
  if (!line.includes('동물 · 빵 · 회사원')) throw new Error(`성인 설정 안내: ${line}`)
  await pc.click('[data-act="renameOpen"]')
  await pc.waitForSelector('.s-rename .seg.kinds')
  await pc.waitForSelector('.s-rename .pick .av')
  if ((await kinds(pc)).length !== 3) throw new Error('성인 이름표 바꾸기에 세 칸이 아니에요')
  step('성인 이름표 바꾸기: 세 칸')
  await shot(pc, '05 PC 이름표 바꾸기 (만 20세 이상 · 세 가지)')
  // 10대(빵) 이름표 바꾸기: 두 칸
  const t2 = await (await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })).newPage()
  watch(t2)
  await t2.goto(BASE + '#/login', { waitUntil: 'networkidle' })
  await t2.fill('[data-bind="login.login"]', 'bread02')
  await t2.fill('[data-bind="login.password"]', PWD('bread02'))
  await t2.click('[data-act="login"]')
  await t2.waitForSelector('#tb a')
  await t2.goto(BASE + '/#/settings')
  await t2.waitForSelector('[data-act="renameOpen"]')
  const line2 = await t2.textContent('[data-act="renameOpen"]')
  if (line2.includes('회사원')) throw new Error(`10대 설정 안내에 회사원이 보여요: ${line2}`)
  await t2.click('[data-act="renameOpen"]')
  await t2.waitForSelector('.s-rename .pick .av')
  if ((await kinds(t2)).join() !== '동물,빵') throw new Error('10대 이름표 바꾸기가 두 칸이 아니에요')
  step('10대 이름표 바꾸기: 동물 · 빵 두 칸')
  await shot(t2, '06 휴대폰 이름표 바꾸기 (만 20세 미만 · 두 가지)')
  await b.close()
  console.log(errs.length ? `\n문제 ${errs.length}개\n${errs.join('\n')}` : '\n문제 없음')
  stop(errs.length ? 1 : 0)
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + log.slice(-1500))
  stop(1)
}
