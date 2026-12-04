// 브라우저 점검 도우미: playwright-core 찾기 · 빈 데이터로 서버 띄우기 · API 로 부르는 사람 · 회원 만들기 · 겹침 · 사진
//   playwright-core 는 이 폴더에 깔려 있으면 그것을, 없으면 PLAYWRIGHT_FROM(그것이 깔린 다른 프로젝트의 package.json)에서 불러요
//   브라우저는 이 컴퓨터에 깔린 Chrome 을 써요 (따로 내려받지 않아요)
import { createRequire } from 'node:module'
import { spawn } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TEST = fileURLToPath(new URL('../..', import.meta.url))
function findPlaywright() {
  for (const from of [join(TEST, 'package.json'), process.env.PLAYWRIGHT_FROM].filter(Boolean)) {
    try {
      return createRequire(from)('playwright-core')
    } catch {}
  }
  console.error('playwright-core 를 못 찾았어요. 한 번만 npm i --no-save playwright-core 하거나, PLAYWRIGHT_FROM=<playwright-core 가 깔린 프로젝트>/package.json 을 주세요')
  process.exit(2)
}
// PW_ENGINE=webkit(사파리 엔진) · firefox 로 바꿔 돌릴 수 있어요 — 부르는 쪽을 안 고치게 이름은 그대로 chromium 으로 내보내요 (12-04)
//   channel: 'chrome' 을 쓰는 묶음(features · sound 등)은 chromium 에서만 돌아요
const PW = findPlaywright()
export const chromium = PW[process.env.PW_ENGINE || 'chromium']

export async function startServer(extra = {}) {
  // BASE_URL=http://127.0.0.1:<포트> 면 새로 띄우지 않고 이미 도는 시험 서버(1000명 시뮬레이션 등)에 붙어요 (12-04)
  //   그 서버는 OWNER_PASSWORD=owner-pass-ui-1 · STAFF_2FA=off 로 띄워야 해요 · 회원 · 글을 만들어서 실제 서버(8084)에는 붙지 않아요
  if (process.env.BASE_URL) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.BASE_URL) || /:8084$/.test(process.env.BASE_URL)) throw new Error('BASE_URL 은 따로 띄운 시험 서버(http://127.0.0.1:포트, 8084 아님)만 돼요')
    return { BASE: process.env.BASE_URL, DATA: null, log: () => '', stop: () => {} }
  }
  const PORT = 19000 + Math.floor(Math.random() * 900)
  const DATA = mkdtempSync(join(tmpdir(), 'moyeobom-ui-'))
  const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.mjs'], {
    cwd: TEST,
    env: { ...process.env, LISTEN_PORT: String(PORT), LISTEN_HOST: '127.0.0.1', DATA_DIR: DATA, SIGNUP_OPEN: '1', OWNER_LOGIN: 'owner', OWNER_PASSWORD: 'owner-pass-ui-1', IP_KEY: 'ui-check-key', ...extra },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  process.on('exit', () => srv.kill()) // 점검이 중간에 멈춰도 시험 서버가 남지 않게
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))
  let log = ''
  srv.stdout.on('data', (d) => (log += d))
  srv.stderr.on('data', (d) => (log += d))
  const BASE = `http://127.0.0.1:${PORT}`
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) break
    } catch {}
    await new Promise((r) => setTimeout(r, 100))
  }
  return { BASE, DATA, log: () => log, stop: () => (srv.kill(), rmSync(DATA, { recursive: true, force: true })) }
}

// API 로 부르는 사람 하나 (쿠키 하나) · 실패하면 바로 멈춰요
export function client(BASE) {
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
export const PWD = (login) => `secret-word-${login.length}7x`
export async function member(BASE, login, name, age, kind = '동물') {
  const call = client(BASE)
  const birth = `${new Date().getFullYear() - age}-03`
  const d = await call('GET', `/api/names/draw?kind=${encodeURIComponent(kind)}&birth=${birth}`)
  try {
    await call('POST', '/api/signup', { name, login, password: PWD(login), birth, ...d.tag, agree: true })
  } catch (e) {
    // 같은 시험 서버(BASE_URL)에 다시 붙으면 아이디가 이미 있어요 → 같은 비밀번호로 로그인 (12-04)
    if (!process.env.BASE_URL || !/ 409 .*"taken"/.test(e.message)) throw e
    await call('POST', '/api/login', { login, password: PWD(login) })
  }
  return call
}
export const kstDay = (plus = 0) => new Date(Date.now() + 9 * 3_600_000 + plus * 86_400_000).toISOString().slice(0, 10)

// 브라우저: 사람마다 창 하나 (휴대폰 · 어둡게 · 쿠키) · 오류 모으기 · 사진 · 옆으로 넘침 찾기
export function browserKit(b, BASE, OUT) {
  mkdirSync(OUT, { recursive: true })
  const errs = []
  const shots = []
  const open = async ({ phone, dark, who, w, h, clock } = {}) => {
    const c = await b.newContext(phone ? { viewport: { width: w || 390, height: h || 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w || 1440, height: h || 900 } })
    if (clock) await c.clock.setFixedTime(clock)
    if (who) {
      const [name, value] = who.jar().split('=')
      await c.addCookies([{ name, value, url: BASE }])
    }
    await c.addInitScript((t) => localStorage.getItem('mb-theme') || localStorage.setItem('mb-theme', t), dark ? 'night' : 'light')
    // 동네 시험(BASE_URL)에서는 동네 자료의 팝업 공지를 사람처럼 바로 닫아요 — 안 닫으면 어두운 막이 모든 단추를 가려 점검이 멈춰요 (12-04)
    if (process.env.BASE_URL) await c.addInitScript(() => new MutationObserver(() => document.querySelector('#layer .s-noticePop [data-act=close]')?.click()).observe(document, { childList: true, subtree: true }))
    const p = await c.newPage()
    p.on('pageerror', (e) => errs.push(`페이지 오류: ${e.message}`))
    p.on('console', (m) => {
      if (m.type() === 'error' && !/status of 40[03]/.test(m.text())) errs.push(`콘솔: ${m.text().slice(0, 160)}${m.location()?.url ? ` · ${m.location().url.replace(/^https?:\/\/[^/]+/, '')}` : ''}`)
    })
    return p
  }
  const visit = async (p, hash, wait = '.app') => {
    await p.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' })
    await p.waitForSelector(wait)
    await p.waitForTimeout(400)
  }
  const shot = async (p, name, opts = {}) => {
    const left = await p.$$eval('i[data-lucide]', (xs) => [...new Set(xs.map((x) => x.getAttribute('data-lucide')))])
    if (left.length) errs.push(`${name}: 안 그려진 아이콘 ${left.join(', ')}`)
    await p.screenshot({ path: `${OUT}/${name}.png`, ...opts })
    shots.push(name)
  }
  const wideOf = (p) => p.evaluate(() => {
    const W = innerWidth
    const doc = document.documentElement.scrollWidth > W + 1
    const bad = [...document.querySelectorAll('#main *, #nav *, #layer *')].filter((el) => {
      const r = el.getBoundingClientRect()
      if (!r.width || r.right <= W + 1) return false
      for (let a = el.parentElement; a; a = a.parentElement) {
        const cs = getComputedStyle(a)
        if (/(auto|scroll|hidden|clip)/.test(cs.overflowX)) {
          const ar = a.getBoundingClientRect()
          if (ar.right <= W + 1) return false
        }
      }
      return true
    }).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`)
    return doc || bad.length ? `${doc ? '문서 ' : ''}${bad.join(' ')}` : ''
  })
  return { errs, shots, open, visit, shot, wideOf }
}

// 어둡게 대비: 글자와 바탕의 대비 (보통 글 4.5 · 큰 글 3) — 모자란 글자를 돌려줘요
export const contrast = (p) => p.evaluate(() => {
  const lum = ({ r, g, b }) => [r, g, b].map((c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0)
  const rgba = (s) => {
    const m = /rgba?\(([^)]+)\)/.exec(s)
    if (!m) return null
    const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number)
    return { r, g, b, a }
  }
  const mix = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 })
  const bgOf = (el) => {
    const layers = []
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e)
      // 같은 색 두 점 그러데이션(강의 표지 · 강의 머리 · 완주 카드의 검은 막)은 바탕 색 위 한 겹으로 셈해요 — 건너뛰면 과목 색 위 흰 글자를 한 번도 안 재요 (12-04)
      if (cs.backgroundImage !== 'none') {
        const g = /^linear-gradient\((rgba?\([^)]*\)),\s*(rgba?\([^)]*\))\)(?:,\s*none)*$/.exec(cs.backgroundImage) // 'background: 그러데이션, 색' 은 'linear-gradient(…), none' 두 층으로 나와요
        if (!g || g[1] !== g[2]) return null // 그 밖의 그림 · 그러데이션 바탕은 건너뛰어요
        layers.push(rgba(g[1]))
      }
      const c = rgba(cs.backgroundColor)
      if (c && c.a > 0) {
        layers.push(c)
        if (c.a >= 1) break
      }
    }
    return layers.reverse().reduce((b, c) => mix(c, b), { r: 255, g: 255, b: 255, a: 1 })
  }
  const out = []
  for (const el of document.querySelectorAll('#main *, #nav *, #tb *')) {
    if (![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue
    const rc = el.getBoundingClientRect()
    if (!rc.width || !rc.height) continue
    let op = 1
    for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity)
    if (op < 0.9) continue // 흐리게 둔 끈 단추 · 장식은 빼요
    const cs = getComputedStyle(el)
    const bg = bgOf(el)
    const fg = rgba(cs.color)
    if (!bg || !fg) continue
    fg.a *= op // 글자에 걸린 불투명도(예: .92)도 글자 색에 섞어요
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
    const r = ratio(mix(fg, bg), bg)
    const size = parseFloat(cs.fontSize)
    const need = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700) ? 3 : 4.5
    if (r < need) out.push(`${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : ''} "${el.textContent.trim().slice(0, 18)}" ${r.toFixed(2)} (기준 ${need})`)
  }
  return out
})
