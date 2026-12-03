// 운영실 실시간 현황 · 위험 신호 · 비상 스위치 (2026-12-02): PC · 태블릿에서 열어 보고, 글쓰기 멈춤을 켜면 회원 화면 위에 안내가 뜨는지 · 끄면 사라지는지
//   node scripts/ui/ops.mjs [사진 폴더]   (빈 자료로 따로 띄운 서버만 써요)
import { join } from 'node:path'
import { chromium, startServer, browserKit, client, member, TEST } from './lib.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'ops')
const { BASE, stop, log } = await startServer({ STAFF_2FA: 'off' })
const bad = []
const must = (ok, msg) => ok || bad.push(msg)
const until = async (p, fn, arg, what) => {
  for (let i = 0; i < 80; i++) {
    if (await p.evaluate(fn, arg)) return
    await p.waitForTimeout(100)
  }
  throw new Error(`기다려도 안 돼요: ${what}`)
}
const b = await chromium.launch({ channel: 'chrome' })
const { errs, open, visit, shot, wideOf } = browserKit(b, BASE, OUT)
try {
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const me = await member(BASE, 'opsui01', '김화면', 16)
  // 실시간 현황에 보일 요청 · 로그인 실패 하나
  for (let i = 0; i < 20; i++) await me('GET', '/api/feed')
  await client(BASE)('POST', '/api/login', { login: 'nobody', password: 'wrong-pass-9' }).catch(() => {})

  const pc = await open({ who: owner })
  await visit(pc, '#/admin/live', '.lvbars, .kgrid2')
  must((await pc.$$('.lvk .kpi')).length === 8, 'PC 실시간 현황: 숫자 칸이 여덟 개(4 + 4)가 아니에요')
  must(await pc.$$eval('.lvk .kpi em', (xs) => xs.every((x) => x.scrollWidth <= x.clientWidth + 1)), 'PC 실시간 현황: 숫자 칸 아래 글이 잘려요')
  must((await pc.textContent('#main')).includes('로그인 실패'), 'PC 실시간 현황: 로그인 실패 칸이 없어요')
  must(!(await wideOf(pc)), `PC 실시간 현황: 옆으로 넘쳐요 ${await wideOf(pc)}`)
  must(await pc.$('a[href="#/admin/live"]'), '운영실 메뉴에 실시간 현황이 없어요')
  await shot(pc, '01 PC 실시간 현황')
  // 글쓰기 잠시 멈춤 켜기
  await pc.click('[data-sheet="pauseSet"][data-v="write"]')
  await pc.waitForSelector('.s-pauseSet')
  await pc.click('.s-pauseSet [data-v="form.pmin|60"]')
  await pc.fill('.s-pauseSet [data-bind="form.preason"]', '도배 글을 정리하고 있어요')
  await shot(pc, '02 PC 글쓰기 잠시 멈춤 판')
  await pc.click('.s-pauseSet [data-act="pauseSet"]')
  await pc.waitForSelector('.s-pauseSet', { state: 'detached' })
  await until(pc, () => document.querySelector('#main').textContent.includes('까지 멈춤'), null, '멈춤 표시')
  await shot(pc, '03 PC 실시간 현황 · 글쓰기 멈춤 켬')
  // 대시보드 '먼저 할 일'에도 떠요 (켜 둔 채 잊지 않게)
  await visit(pc, '#/admin', '.kpis')
  must((await pc.textContent('#main')).includes('글쓰기를 멈춰 둔 중'), '대시보드 먼저 할 일에 비상 스위치가 안 보여요')
  await shot(pc, '03b PC 대시보드 · 비상 스위치 알림')
  await visit(pc, '#/admin/live', '.lvk')

  // 회원 화면 (휴대폰 · PC) 위에 안내 줄
  const ph = await open({ who: me, phone: true })
  await visit(ph, 'm#/feed', '.pausebar')
  must((await ph.textContent('.pausebar')).includes('도배 글을 정리하고 있어요'), '휴대폰: 멈춤 안내에 까닭이 없어요')
  must(!(await wideOf(ph)), `휴대폰: 멈춤 안내가 옆으로 넘쳐요 ${await wideOf(ph)}`)
  await shot(ph, '04 휴대폰 첫 화면 · 글쓰기 멈춤 안내')
  const mpc = await open({ who: me })
  await visit(mpc, '#/feed', '.pausebar')
  await shot(mpc, '05 PC 첫 화면 · 글쓰기 멈춤 안내')
  // 운영실에서 다시 열기 → 안내가 사라져요
  await pc.click('[data-act="pauseOff"][data-v="write"]')
  await until(pc, () => !document.querySelector('#main').textContent.includes('까지 멈춤'), null, '멈춤 풀림')
  await ph.reload({ waitUntil: 'networkidle' }) // 같은 주소로 가면 다시 불러오지 않아요 (실제로는 1분마다 설정을 새로 받아요)
  await ph.waitForSelector('.app')
  must(!(await ph.$('.pausebar')), '휴대폰: 멈춤을 풀었는데 안내가 그대로예요')

  // 위험 신호 (PC · 태블릿 세로)
  await visit(pc, '#/admin/risk', '.kgrid2')
  must((await pc.$$('.acard')).length >= 5, 'PC 위험 신호: 카드가 다섯 개가 안 돼요')
  must(!(await wideOf(pc)), `PC 위험 신호: 옆으로 넘쳐요 ${await wideOf(pc)}`)
  await shot(pc, '06 PC 위험 신호')
  const tb = await open({ who: owner, phone: true, w: 820, h: 1180 })
  for (const [hash, name] of [['m#/admin/live', '실시간 현황'], ['m#/admin/risk', '위험 신호']]) {
    await visit(tb, hash, '.kgrid2')
    must(!(await wideOf(tb)), `태블릿 세로 ${name}: 옆으로 넘쳐요 ${await wideOf(tb)}`)
    await shot(tb, `0${name === '실시간 현황' ? 7 : 8} 태블릿 세로 ${name}`)
  }
  // 회원 제어판 숫자 한 줄
  const meId = (await me('GET', '/api/me')).me.id
  await visit(pc, `#/admin/member/${meId}`, '.mfacts')
  must((await pc.$$('.mfacts .kpi')).length === 8, 'PC 회원 제어판: 숫자 칸이 여덟 개가 아니에요')
  must(!(await wideOf(pc)), `PC 회원 제어판: 옆으로 넘쳐요 ${await wideOf(pc)}`)
  await shot(pc, '09 PC 회원 제어판 · 숫자 한 줄')
  // 운영 기록에 남았는지
  await visit(pc, '#/admin/audit', '#main')
  must((await pc.textContent('#main')).includes('글쓰기 잠시 멈춤'), '운영 기록에 글쓰기 잠시 멈춤이 없어요')
} finally {
  await b.close()
  stop()
}
const all = [...bad, ...errs]
if (/\[모여봄\] (?:GET|POST)/.test(log())) all.push('서버 오류: ' + log().match(/\[모여봄\][^\n]*/)[0])
console.log(all.length ? `✗ ${all.join('\n✗ ')}` : `✓ 운영실 실시간 현황 · 위험 신호 · 비상 스위치 (PC · 태블릿 · 휴대폰 안내) · 사진은 ${OUT}`)
process.exit(all.length ? 1 : 0)
