// (scripts/ui 로 옮김 · 운영실 2단계 확인은 끄고 돌려요) node scripts/ui/docs.mjs [사진 폴더]
// 사이트 문서 점검: 소개 · 이용약관 · 개인정보 처리방침 · 청소년 보호정책 · AI 사용 안내 (PC · 휴대폰 · 어둡게), 아래 문서 링크,
//   예시본 안내, 운영실 문서 주소 → 밖 주소로 바로 가기, 8가지 폭 넘침 · 오류 · 안 그려진 아이콘
//   node ui-docs.mjs <개발/test 폴더> <사진 폴더>
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { chromium, TEST as HERE } from './lib.mjs'
const TEST = HERE
const OUT = process.argv[2] || join(HERE, '.ui', 'docs')
mkdirSync(OUT, { recursive: true })
const PORT = 19000 + Math.floor(Math.random() * 900)
const BASE = `http://127.0.0.1:${PORT}`
const DATA = mkdtempSync(join(tmpdir(), 'moyeobom-docs-'))
const OWNER_PW = 'owner-pass-docs-1'
const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'server.mjs'], { cwd: TEST, env: { ...process.env, STAFF_2FA: 'off', LISTEN_PORT: String(PORT), DATA_DIR: DATA, SIGNUP_OPEN: '1', OWNER_LOGIN: 'owner', OWNER_PASSWORD: OWNER_PW, IP_KEY: 'docs-check-key', CLUB_NAME: 'Team hatility' }, stdio: ['ignore', 'pipe', 'pipe'] })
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
const step = (t) => console.log('✓', t)
try {
  const owner = client()
  await owner('POST', '/api/login', { login: 'owner', password: OWNER_PW })
  const me = client()
  const y = new Date().getFullYear()
  const d = await me('GET', `/api/names/draw?kind=${encodeURIComponent('동물')}&birth=${y - 16}-03`)
  await me('POST', '/api/signup', { name: '김문서', login: 'docs01', password: 'secret-word-docs-1', birth: `${y - 16}-03`, ...d.tag, agree: true })

  const b = await chromium.launch({ channel: 'chrome' })
  const errs = []
  const ctx = async ({ phone, dark, who, w }) => {
    const c = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: w || 1440, height: 900 } })
    if (who) {
      const [name, value] = who.jar().split('=')
      await c.addCookies([{ name, value, url: BASE }])
    }
    await c.addInitScript((t) => localStorage.setItem('mb-theme', t), dark ? 'night' : 'light')
    const p = await c.newPage()
    p.on('pageerror', (e) => errs.push(`페이지 오류: ${e.message}`))
    p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|net::ERR_/.test(m.text())) errs.push(`콘솔: ${m.text().slice(0, 160)}`) })
    return p
  }
  const visit = async (p, hash, wait = '.app') => {
    await p.goto(`${BASE}/${hash}`, { waitUntil: 'networkidle' })
    await p.waitForSelector(wait)
    await p.waitForTimeout(350)
  }
  let n = 1
  const shot = async (p, name, full = false) => {
    const left = await p.$$eval('i[data-lucide]', (xs) => [...new Set(xs.map((x) => x.getAttribute('data-lucide')))])
    if (left.length) errs.push(`${name}: 안 그려진 아이콘 ${left.join(', ')}`)
    await p.screenshot({ path: `${OUT}/${String(n++).padStart(2, '0')} ${name}.png`, fullPage: full })
  }
  const DOCS = [['about', '모여봄 소개'], ['terms', '이용약관'], ['privacy', '개인정보 처리방침'], ['youth', '청소년 보호정책'], ['ai', 'AI 사용 안내']]
  // 손님: 문서 다섯 (PC · 휴대폰)
  for (const phone of [false, true]) {
    const p = await ctx({ phone })
    for (const [k, t] of DOCS) {
      await visit(p, `#/${k}`, '.doc .dh1')
      const h = await p.textContent('.doc .dh1')
      if (h !== t) errs.push(`${k}: 제목이 ${h}`)
      const sample = !!(await p.$('.dsample'))
      if (sample !== ['terms', 'privacy'].includes(k)) errs.push(`${k}: 예시본 안내 ${sample ? '있음' : '없음'}`)
      await shot(p, `${t} (${phone ? '휴대폰' : 'PC'} · 손님)`)
    }
  }
  step('문서 다섯: 제목 · 이용약관 · 처리방침에만 예시본 안내')
  // 차례 누르면 그 칸으로
  const pj = await ctx({})
  await visit(pj, '#/youth', '.rcol .dtoc2')
  await pj.click('.rcol .dtoc2 a >> nth=3')
  await pj.waitForTimeout(700)
  const top = await pj.$eval('#dsec3', (el) => Math.round(el.getBoundingClientRect().top))
  if (top > 300) errs.push(`차례를 눌러도 그 칸으로 가지 않아요 (${top}px)`)
  step(`차례 → 그 칸으로 (${top}px)`)
  // 어둡게 · 회원
  const dk = await ctx({ dark: true, who: me })
  await visit(dk, '#/privacy', '.doc .dh1')
  await shot(dk, '개인정보 처리방침 (PC · 어둡게 · 회원)')
  const dkp = await ctx({ phone: true, dark: true, who: me })
  await visit(dkp, '#/terms', '.doc .dh1')
  await shot(dkp, '이용약관 (휴대폰 · 어둡게)')
  // 아래 문서 링크: PC 오른쪽 칸 · 휴대폰 첫 화면 · 나 · 설정
  const hp = await ctx({ who: me })
  await visit(hp, '#/feed', '.rcol .sfoot')
  const pv = await hp.$eval('.rcol .sfoot a.pv', (a) => [a.textContent, getComputedStyle(a).fontWeight])
  if (pv[0] !== '개인정보 처리방침' || Number(pv[1]) < 600) errs.push(`처리방침 링크가 구별되지 않아요 ${pv}`)
  // 운영하는 곳 이름(CLUB_NAME): 폴더 색 동그라미(.sfc)와 클래스가 겹쳐 28px 동그라미에 갇혀 한두 글자씩 꺾였어요 (12-03) — 클래스 이름 대신 머리줄 마지막 칸을 재요
  const clubOf = (el) => { const r = el.getBoundingClientRect(); return [el.textContent, Math.round(r.width), Math.round(r.height)] }
  const club = await hp.$eval('.rcol .sfh > span:last-child', clubOf)
  if (club[0] !== 'Team hatility 동아리 운영' || club[1] < 100 || club[2] > 24) errs.push(`PC 오른쪽 칸: 운영하는 곳 이름이 한 줄로 안 보여요 (${club})`)
  await hp.evaluate(() => document.querySelector('.rcol .sfoot').scrollIntoView())
  await hp.waitForTimeout(200)
  await shot(hp, 'PC 오른쪽 칸 아래 문서 링크')
  const pp = await ctx({ phone: true, who: me })
  for (const [hash, name, wait] of [['#/feed', '휴대폰 첫 화면 맨 아래', '.nst'], ['#/me', '휴대폰 나 맨 아래', '.mtop'], ['#/settings', '휴대폰 설정 맨 아래', '[data-act="theme"]']]) {
    await visit(pp, hash, wait)
    if (!(await pp.$('.sfoot a.pv'))) errs.push(`${name}: 문서 링크가 없어요`)
    const pclub = await pp.$eval('.sfoot .sfh > span:last-child', clubOf)
    if (pclub[0] !== 'Team hatility 동아리 운영' || pclub[1] < 100 || pclub[2] > 24) errs.push(`${name}: 운영하는 곳 이름이 한 줄로 안 보여요 (${pclub})`)
    // '나' 메뉴 아래 '더 보기'(.mmore): 손가락 기기의 '아이콘만 있는 링크' 규칙(fit.css)에 글자 + 아이콘도 잡혀 왼쪽에 붙던 것 (12-04) — 가로 가운데여야 해요
    if (hash === '#/me') {
      const off = await pp.$eval('.mmore', (el) => { const r = el.getBoundingClientRect(), p = el.parentElement.getBoundingClientRect(); return Math.round(Math.abs((r.left + r.right) / 2 - (p.left + p.right) / 2)) })
      if (off > 8) errs.push(`휴대폰 나: 메뉴 아래 '더 보기'가 가운데에서 ${off}px 벗어나요`)
    }
    await pp.evaluate(() => { const m = document.querySelector('#main'); m.scrollTop = m.scrollHeight })
    await pp.waitForTimeout(250)
    await shot(pp, name)
  }
  step('아래 문서 링크: PC 오른쪽 칸 · 휴대폰 첫 화면 · 나 · 설정 (처리방침은 굵게)')
  // 가입 2단계 동의 글 · 개인정보 안내
  const sp = await ctx({ phone: true })
  await visit(sp, '#/signup', '[data-bind="signup.name"]')
  await sp.fill('[data-bind="signup.name"]', '홍길동')
  await sp.fill('[data-bind="signup.login"]', 'signup77')
  await sp.fill('[data-bind="signup.password"]', 'secret-word-x9')
  await sp.fill('[data-bind="signup.password2"]', 'secret-word-x9')
  await sp.selectOption('[data-bind="signup.by"]', String(y - 16))
  await sp.selectOption('[data-bind="signup.bm"]', '03')
  await sp.click('[data-act="signupNext"]')
  await sp.waitForSelector('.pick .av')
  if (!(await sp.$('label.chk a[href="#/terms"]'))) errs.push('가입 동의 글에 이용약관 링크가 없어요')
  await sp.evaluate(() => { const m = document.querySelector('#main'); m.scrollTop = m.scrollHeight })
  await sp.waitForTimeout(250)
  await shot(sp, '휴대폰 가입 2단계 동의 (이용약관 링크)')
  await sp.click('[data-sheet="privacy"]')
  await sp.waitForSelector('.s-privacy')
  const bk = await sp.textContent('.s-privacy')
  if (!bk.includes('최대 14일')) errs.push('개인정보 안내의 백업 날 수가 서버와 달라요')
  await shot(sp, '휴대폰 개인정보 안내 (백업 14일 · 전문 링크)')
  step('가입: 이용약관 링크 · 개인정보 안내 백업 14일')
  // 운영실: 문서 주소 → 밖으로 바로 가기
  const ap = await ctx({ who: owner })
  await visit(ap, '#/admin/system', '[data-bind="form.dterms"]')
  await ap.evaluate(() => document.querySelector('[data-bind="form.dterms"]').scrollIntoView({ block: 'center' }))
  await shot(ap, '운영실 시스템 문서 주소 (비어 있음)')
  await ap.fill('[data-bind="form.dterms"]', 'https://example.kr/terms')
  await ap.click('[data-act="aDocs"]')
  for (let i = 0; i < 40; i++) {
    if ((await owner('GET', '/api/me')).config.termsUrl === 'https://example.kr/terms') break
    await new Promise((r) => setTimeout(r, 100))
  }
  if ((await owner('GET', '/api/me')).config.termsUrl !== 'https://example.kr/terms') errs.push('운영실에서 저장한 약관 주소가 서버에 없어요')
  await ap.waitForTimeout(500)
  await ap.evaluate(() => document.querySelector('[data-bind="form.dterms"]')?.scrollIntoView({ block: 'center' }))
  await shot(ap, '운영실 시스템 문서 주소 (이용약관만 밖)')
  const gp = await ctx({})
  await gp.route('https://example.kr/**', (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>밖 약관</title><h1>운영하는 곳의 이용약관</h1>' }))
  await visit(gp, '#/feed', '.rcol .sfoot')
  const ta = await gp.$eval('.rcol .sfoot a[href^="https://example.kr/terms"]', (a) => [a.target, a.rel])
  if (ta[0] !== '_blank' || !ta[1].includes('noopener')) errs.push(`밖 약관 링크가 새 창 · noopener 가 아니에요 ${ta}`)
  const pa = await gp.$eval('.rcol .sfoot a.pv', (a) => a.getAttribute('href'))
  if (pa !== '#/privacy') errs.push(`처리방침은 아직 사이트 안이어야 해요 (${pa})`)
  await gp.goto(`${BASE}/#/terms`)
  await gp.waitForURL('https://example.kr/terms', { timeout: 5000 }).catch(() => errs.push(`#/terms 가 밖 주소로 가지 않아요 (${gp.url()})`))
  step(`밖 주소: 아래 링크는 새 창 · #/terms 는 ${gp.url()} 로`)
  await owner('POST', '/api/admin/docs', { terms: '', privacy: '' })
  // 넘침: 8가지 폭 × 문서 다섯
  const wide = []
  for (const w of [360, 390, 430, 768, 900, 1024, 1280, 1440]) {
    const c = await b.newContext({ viewport: { width: w, height: 860 } })
    const p = await c.newPage()
    p.on('pageerror', (e) => errs.push(`페이지 오류(${w}): ${e.message}`))
    for (const [k, t] of DOCS) {
      await visit(p, `#/${k}`, '.doc .dh1')
      const o = await p.evaluate(() => {
        const W = innerWidth
        const doc = document.documentElement.scrollWidth > W + 1
        const bad = [...document.querySelectorAll('#main *, #nav *')].filter((el) => {
          const r = el.getBoundingClientRect()
          if (!r.width || r.right <= W + 1) return false
          for (let a = el.parentElement; a; a = a.parentElement) {
            if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(a).overflowX)) { if (a.getBoundingClientRect().right <= W + 1) return false }
          }
          return true
        }).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`)
        return doc || bad.length ? `${doc ? '문서 ' : ''}${bad.join(' ')}` : ''
      })
      if (o) wide.push(`${w}px ${t}: ${o}`)
    }
    await c.close()
  }
  await b.close()
  console.log(`찍음 ${n - 1}장`)
  console.log(wide.length ? `넘침 ${wide.length}곳\n${wide.join('\n')}` : '8가지 폭 넘침 없음')
  console.log(errs.length ? `\n문제 ${errs.length}개\n${[...new Set(errs)].join('\n')}` : '오류 · 안 그려진 아이콘 없음')
  stop(errs.length || wide.length ? 1 : 0)
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + log.slice(-1500))
  stop(1)
}
