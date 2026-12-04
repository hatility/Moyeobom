// 공부할 때 소리: 같이 공부하기 방의 소리 단추 · 잔잔한 소리 켜고 끄기 · 소리 크기 · 유튜브 플리
//   유튜브는 실제로 부르지 않고 가짜 플레이어로 받아요 (시험이 바깥으로 나가지 않게)
//   유튜브 자리 두 가지 (sound.js): 작은 창이 되는 PC 크롬 = 작은 창 · 그 밖(휴대폰 · 태블릿 · 사파리 · 파이어폭스) = 방 안 한 칸
//     방 안 한 칸: 타이머 아래 자리에 딱 맞게 · 아무것도 안 덮음 · 스크롤 · 다시 그리기에도 붙어 있음 · 접기(멈춤) · 소리 판이 위 · '크게 보기' 위
//                  · 앵커(CSS anchor)를 모르는 옛 브라우저는 스크립트로 · PC 에서 작은 창이 없는 브라우저는 왼쪽 칸
//     작은 창: 따로 뜬 창에 플레이어 · 창 주소가 사이트 주소(리퍼러 · 오류 153 없음) · 방 화면엔 플레이어 없음 · 다시 그려도 그대로
//              · 같은 창에서 바꾸기 · 200 아래로 줄이면 멈춤 · 안 되는 전체 화면 단추는 숨김
//              · 창을 닫으면 끄지 않고 타이머 아래 한 칸으로(본 창이 안 보이면 접은 채) · 다시 고르면 작은 창으로 · 방을 나가면 창도 닫힘
//     작은 창은 설치된 크롬으로 시험해요 (기본 시험 브라우저에는 작은 창 기능이 없어요)
//   누르기 전엔 안 부름 · 200×200 넘게 · 리퍼러 · 방을 나가면 꺼짐 · 운영 책임자가 끄면 목록이 사라짐
//   node scripts/ui/sound.mjs [사진 폴더]
import { join } from 'node:path'
import { TEST, browserKit, chromium, client, member, startServer } from './lib.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'sound')
const { BASE, stop, log } = await startServer({ STAFF_2FA: 'off' })
const bad = []
const must = (ok, msg) => (ok ? console.log(`  ✓ ${msg}`) : (bad.push(msg), console.log(`  ✗ ${msg}`)))
const FAKE = '<!doctype html><meta charset="utf-8"><body style="margin:0;height:100vh;display:grid;place-items:center;background:#111;color:#fff;font:14px sans-serif">YouTube 플레이어 자리 (시험)</body>'
const NOPIP = () => Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true }) // 휴대폰 · 사파리처럼 작은 창이 없는 브라우저
// 플레이어(#ytdock)가 자리(.ytslot)에 딱 맞는지
const fit = (p) => p.evaluate(() => {
  const d = document.getElementById('ytdock')?.getBoundingClientRect()
  const s = document.querySelector('.ytslot')?.getBoundingClientRect()
  if (!d || !s) return { ok: false, off: `${d ? '' : '플레이어 없음 '}${s ? '' : '자리 없음'}` }
  const off = Math.max(Math.abs(d.left - s.left), Math.abs(d.top - s.top), Math.abs(d.width - s.width), Math.abs(d.height - s.height))
  return { ok: off <= 2, off: Math.round(off), top: d.top, bottom: d.bottom, vh: innerHeight }
})
// 그 칸 가운데를 누르면 맞는 것이 그 칸인지 (위에 덮인 것이 없는지)
const seen = (p, sel) => p.evaluate((sel) => {
  const el = [...document.querySelectorAll(sel)].at(-1)
  if (!el) return false
  el.scrollIntoView({ block: 'center' })
  el.style.pointerEvents = 'auto' // 알림처럼 누를 수 없게 둔 것도 잴 때만 풀어요
  const r = el.getBoundingClientRect()
  const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
  return !!t && (t === el || el.contains(t))
}, sel)
const toTop = (p) => p.evaluate(() => { document.getElementById('main').scrollTop = 0 })

try {
  const me = await member(BASE, 'sound01', '김소리', 16)
  await me('POST', '/api/study/start', { subject: '수학', room: 'all' })
  const br = await chromium.launch()
  const { errs, open, shot } = browserKit(br, BASE, OUT)
  const asked = []
  const fake = async (p) => p.context().route('https://www.youtube-nocookie.com/**', (r) => { asked.push(r.request()); r.fulfill({ contentType: 'text/html; charset=utf-8', body: FAKE }) })
  const room = async (p) => {
    await p.goto(`${BASE}/#/room/all`, { waitUntil: 'networkidle' })
    await p.waitForSelector('.rtop .rsnd')
  }
  const sheet = async (p) => {
    await p.click('.rtop .rsnd')
    await p.waitForSelector('#layer .sndg')
    await p.waitForTimeout(250)
  }
  const unsheet = async (p) => {
    await p.click('#layer .sheet [data-act="close"] >> nth=0')
    await p.waitForTimeout(250)
  }

  // ── PC (기본 시험 브라우저): 소리 판 · 잔잔한 소리 · 작은 창이 끝내 안 열리면 2초 뒤 왼쪽 칸 한 칸 ──
  const pc = await open({ who: me })
  await pc.addInitScript(() => Object.defineProperty(window, 'documentPictureInPicture', { value: { requestWindow: () => new Promise(() => {}) }, configurable: true })) // 기능은 있다면서 창을 안 여는 브라우저
  await fake(pc)
  await room(pc)
  must(asked.length === 0, '방에 들어와도 유튜브는 부르지 않아요 (누르기 전)')
  await sheet(pc)
  must((await pc.$$('#layer .sndt')).length === 4 && (await pc.$$('#layer .ytl .li')).length === 6, '소리 판: 잔잔한 소리 넷 · 유튜브 플리 여섯')
  await pc.click('#layer .sndt[data-v="rain"]')
  await pc.waitForSelector('#layer .sndt.on[data-v="rain"]')
  must(await pc.evaluate(() => !!document.querySelector('.rtop .rsnd.on')), '빗소리를 켜면 머리줄 소리 단추에 켜짐 표시')
  await pc.$eval('#layer [data-snd-vol]', (el) => { el.value = '30'; el.dispatchEvent(new Event('input', { bubbles: true })) })
  must((await pc.evaluate(() => localStorage.getItem('mb-svol'))) === '0.3', '소리 크기는 바로 바뀌고 이 기기에 남아요')
  await pc.click('#layer .sndt[data-v="waves"]')
  await pc.waitForSelector('#layer .sndt.on[data-v="waves"]')
  must((await pc.$$('#layer .sndt.on')).length === 1, '한 번에 하나만 (빗소리 → 파도)')
  await pc.click('#layer [data-act="sndOff"]')
  await pc.waitForTimeout(200)
  must(await pc.evaluate(() => !document.querySelector('.rtop .rsnd.on') && !document.querySelector('#layer .sndt.on')), '소리 끄기')
  await shot(pc, '01 PC 소리 판')
  await pc.click('#layer .ytl .li >> nth=0')
  await pc.waitForSelector('#ytdock iframe')
  await pc.waitForTimeout(500)
  must((await pc.$eval('#toast', (el) => el.textContent)).includes('못 열어서'), "작은 창이 안 열리면 2초 뒤 타이머 아래 한 칸으로 · '못 열어서' 알림")
  const f = await pc.$eval('#ytdock iframe', (el) => { const r = el.getBoundingClientRect(); return { src: el.src, rp: el.getAttribute('referrerpolicy'), allow: el.getAttribute('allow'), w: r.width, h: r.height } })
  must(f.src.startsWith('https://www.youtube-nocookie.com/embed/rFZHOHl-L8A?') && /autoplay=1/.test(f.src) && f.rp === 'strict-origin-when-cross-origin' && /autoplay/.test(f.allow), '누르면 그때 youtube-nocookie 플레이어 · 리퍼러 strict-origin-when-cross-origin')
  must(f.w >= 200 && f.h >= 200, `플레이어가 200×200 넘게 보여요 (${Math.round(f.w)}×${Math.round(f.h)})`)
  const ref = asked[0]?.headers().referer || ''
  must(asked.length >= 1 && (ref === '' || ref === `${BASE}/`), `유튜브로 가는 주소는 사이트 주소(${ref || '없음'})까지만 · 쪽 주소는 안 가요`)
  const pb = await pc.evaluate(() => {
    const d = document.getElementById('ytdock').getBoundingClientRect()
    const t = document.querySelector('.rmain .rtodo')?.getBoundingClientRect()
    const m = document.querySelector('.rmain').getBoundingClientRect()
    return { inLeft: d.left >= m.left && d.right <= m.right, above: !t || d.bottom <= t.top + 1 }
  })
  must(pb.inLeft && pb.above && (await fit(pc)).ok, 'PC(작은 창이 안 되는 브라우저): 왼쪽 칸 타이머 아래 자리 · 할 일을 덮지 않아요')
  await shot(pc, '02 PC 작은 창 안 되는 브라우저 · 왼쪽 칸')
  await sheet(pc)
  const t0 = Date.now()
  await pc.click('#layer .ytl .li >> nth=1')
  await pc.waitForFunction(() => document.querySelector('#ytdock iframe')?.src.includes('embed/N0snMcR6aaA?'), null, { timeout: 3000 })
  must(Date.now() - t0 < 1200, `한 번 안 열린 뒤로는 기다리지 않고 바로 한 칸에서 바꿔요 (${Date.now() - t0}ms)`)
  await pc.context().close()

  // ── 휴대폰 360 · 방 안 한 칸 ──
  const ph = await open({ who: me, phone: true, w: 360, h: 780 })
  await ph.addInitScript(NOPIP)
  await fake(ph)
  await room(ph)
  const top = await ph.$eval('.rtop', (el) => ({ over: el.scrollWidth > el.clientWidth + 1, b: el.querySelector('.rsnd').getBoundingClientRect().toJSON() }))
  must(!top.over && top.b.width >= 40 && top.b.height >= 40 && top.b.right <= 360, `휴대폰 360: 머리줄이 넘치지 않고 소리 단추 ${Math.round(top.b.width)}×${Math.round(top.b.height)}`)
  await sheet(ph)
  const tiles = await ph.$$eval('#layer .sndt', (xs) => xs.map((x) => { const r = x.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.width), Math.round(r.height)] }))
  must(new Set(tiles.map((t) => t[0])).size === 1 && tiles.every((t) => t[1] >= 40 && t[2] >= 40), '휴대폰 360: 잔잔한 소리 넷이 한 줄 · 누르는 칸 40px 넘게')
  await shot(ph, '03 휴대폰 360 소리 판')
  await ph.click('#layer .ytl .li >> nth=1')
  await ph.waitForSelector('#ytdock iframe')
  await ph.waitForTimeout(500)
  const g = await fit(ph)
  const pi = await ph.$eval('#ytdock iframe', (el) => el.getBoundingClientRect().toJSON())
  must(g.ok && g.top >= 0 && g.bottom <= g.vh && pi.width >= 200 && pi.height >= 200, `휴대폰: 켜면 타이머 아래 자리에 딱 맞고 화면 안 · ${Math.round(pi.width)}×${Math.round(pi.height)} (어긋남 ${g.off}px · 위 ${Math.round(g.top)} · 아래 ${Math.round(g.bottom)} / 화면 ${g.vh})`)
  const ord = await ph.evaluate(() => {
    const c = document.querySelector('.rclk').getBoundingClientRect()
    const d = document.getElementById('ytdock').getBoundingClientRect()
    const t = document.querySelector('.rtabs').getBoundingClientRect()
    return { c: c.bottom, dt: d.top, db: d.bottom, t: t.top }
  })
  must(ord.dt >= ord.c - 1 && ord.db <= ord.t + 1, '휴대폰: 타이머 · 탭 줄을 덮지 않아요 (자리를 차지해요)')
  await shot(ph, '04 휴대폰 360 방 안 한 칸')
  await ph.evaluate(() => { document.getElementById('main').scrollTop += 120 })
  await ph.waitForTimeout(250)
  must((await fit(ph)).ok, '휴대폰: 스크롤해도 자리에 붙어 같이 움직여요')
  await ph.evaluate(() => { document.querySelector('#ytdock iframe').dataset.keep = '1' })
  await ph.click('.rtabs a[data-v="chat"]')
  await ph.waitForTimeout(400)
  must(await ph.evaluate(() => document.querySelector('#ytdock iframe')?.dataset.keep === '1') && (await fit(ph)).ok, '방 화면을 다시 그려도 플레이어가 그대로 · 자리에 붙어 있어요 (끊기지 않아요)')
  must(await ph.evaluate(() => !!document.querySelector('.rtop .rsnd.on')), '유튜브를 켜도 소리 단추에 켜짐 표시')
  await ph.click('.rtabs a[data-v="people"]')
  await ph.waitForTimeout(300)

  // 접기 · 펴기 (제목 줄): 접으면 제목 줄만 남기고 플레이어를 내려요(안 보이는 재생 금지) · 자리도 줄어요 · 0.26초 안에 다시 펴면 끊기지 않아요
  await toTop(ph)
  await ph.click('#ytdock .ydt')
  await ph.click('#ytdock .ydt', { force: true }) // 내려가는 동안 바로 (멈출 때까지 기다리지 않고)
  await ph.waitForTimeout(400)
  must(await ph.evaluate(() => document.querySelector('#ytdock iframe')?.dataset.keep === '1'), '접었다가 바로 펴면 플레이어가 끊기지 않아요')
  const tabsBefore = await ph.$eval('.rtabs', (el) => el.getBoundingClientRect().top)
  await ph.click('#ytdock .ydt')
  await ph.waitForTimeout(500)
  const fo = await ph.evaluate(() => {
    const d = document.getElementById('ytdock')
    return { fold: d.classList.contains('fold'), ex: d.querySelector('.ydt').getAttribute('aria-expanded'), frames: d.querySelectorAll('iframe').length, h: d.getBoundingClientRect().height, slot: document.querySelector('.ytslot').getBoundingClientRect().height, tabs: document.querySelector('.rtabs').getBoundingClientRect().top, chip: getComputedStyle(d.querySelector('.ydt em')).display }
  })
  must(fo.fold && fo.ex === 'false' && fo.frames === 0 && fo.chip !== 'none' && fo.h <= 60, `제목을 누르면 접혀요 · 플레이어를 내려서 멈춰요 (안 보이는 재생 없음) · 멈춤 표시 (${Math.round(fo.h)}px)`)
  must(Math.abs(fo.slot - fo.h) <= 2 && fo.tabs < tabsBefore - 100, `접으면 자리도 줄어 탭이 올라와요 (${Math.round(tabsBefore - fo.tabs)}px)`)
  await shot(ph, '05 휴대폰 360 접은 플레이어')
  await sheet(ph)
  must((await ph.$eval('#layer .ytl .li.on', (el) => el.textContent)).includes('접어서 멈춤'), "소리 판에 '접어서 멈춤' 표시")
  await unsheet(ph)
  await ph.click('#ytdock .ydt')
  await ph.waitForTimeout(500)
  const un = await ph.evaluate(() => { const i = document.querySelector('#ytdock iframe')?.getBoundingClientRect(); return { src: document.querySelector('#ytdock iframe')?.src || '', w: i?.width || 0, h: i?.height || 0 } })
  must(un.src.includes('embed/N0snMcR6aaA?') && un.w >= 200 && un.h >= 200 && (await fit(ph)).ok, `다시 누르면 펴지고 같은 방송을 다시 틀어요 (${Math.round(un.w)}×${Math.round(un.h)})`)

  // 겹침: 소리 판은 플레이어 위 · '크게 보기' 중에는 플레이어가 큰 시계 위 (자리가 스크롤 밖이어도 · 큰 시계가 덮으면 안 보이는 재생)
  await toTop(ph)
  await sheet(ph)
  must(await seen(ph, '#layer [data-act="close"]'), '소리 판이 플레이어 위에 떠요 (닫기 단추가 안 가려요)')
  await shot(ph, '06 휴대폰 360 소리 판 · 플레이어 위')
  await unsheet(ph)
  await ph.evaluate(() => { document.getElementById('main').scrollTop = 99999 })
  await ph.waitForTimeout(200)
  await ph.evaluate(() => document.querySelector('[data-act="bigClock"]').click())
  await ph.waitForSelector('.bigclock')
  await ph.waitForTimeout(300)
  must(await seen(ph, '#ytdock iframe'), "'크게 보기' 중에도 플레이어가 큰 시계 위에 보여요 (안 보이는 재생 없음)")
  await shot(ph, '07 휴대폰 360 크게 보기 · 플레이어')
  await ph.click('.bigclock .bcx')
  await ph.waitForTimeout(300)
  await ph.evaluate(() => { location.hash = '#/study' })
  await ph.waitForTimeout(600)
  must(await ph.evaluate(() => !document.getElementById('ytdock')), '방을 나가면 유튜브가 꺼져요 (안 보이는 재생 없음)')

  // ── 앵커(CSS anchor positioning)를 모르는 옛 브라우저(예: iOS 18 아래 사파리): 스크립트가 자리에 맞춰요 ──
  const old = await open({ who: me, phone: true, w: 390, h: 844 })
  await old.addInitScript(() => {
    Object.defineProperty(window, 'documentPictureInPicture', { value: undefined, configurable: true })
    const sup = CSS.supports.bind(CSS)
    CSS.supports = (...a) => (/anchor/.test(a.join(' ')) ? false : sup(...a))
    addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style')
      st.textContent = '.ytslot{anchor-name:none!important}#ytdock{position-anchor:auto!important;top:var(--yty,0px)!important;left:var(--ytx,0px)!important;width:var(--ytw,0px)!important}'
      document.head.append(st)
    })
  })
  await fake(old)
  await room(old)
  await sheet(old)
  await old.click('#layer .ytl .li >> nth=0')
  await old.waitForSelector('#ytdock iframe')
  await old.waitForTimeout(400)
  const o1 = await fit(old)
  await old.evaluate(() => { document.getElementById('main').scrollTop += 150 })
  await old.waitForTimeout(250)
  const o2 = await fit(old)
  await old.click('.rtabs a[data-v="chat"]')
  await old.waitForTimeout(400)
  const o3 = await fit(old)
  must(o1.ok && o2.ok && o3.ok, `앵커를 모르는 옛 브라우저도 켤 때 · 스크롤 · 다시 그리기에 자리에 맞춰요 (어긋남 ${o1.off} · ${o2.off} · ${o3.off}px)`)
  await old.context().close()

  // ── PC · 작은 창 (설치된 크롬 · Document Picture-in-Picture) ──
  const chrome = await chromium.launch({ channel: 'chrome' })
  const kit = browserKit(chrome, BASE, OUT)
  const pw = await kit.open({ who: me })
  await fake(pw)
  await room(pw)
  await sheet(pw)
  const n0 = asked.length
  const winP = pw.context().waitForEvent('page')
  await pw.click('#layer .ytl .li >> nth=0')
  const win = await winP
  await win.waitForSelector('iframe')
  await pw.waitForTimeout(600)
  const w1 = await win.evaluate(() => { const fr = document.querySelector('iframe'); return { src: fr.src, rp: fr.getAttribute('referrerpolicy'), url: document.URL, fs: fr.hasAttribute('allowfullscreen') } })
  must(w1.src.startsWith('https://www.youtube-nocookie.com/embed/rFZHOHl-L8A?') && w1.rp === 'strict-origin-when-cross-origin', 'PC: 누르면 작은 창에 youtube-nocookie 플레이어')
  must(!w1.fs, 'PC: 작은 창 안에서는 안 되는 전체 화면 단추를 숨겨요 (크롬이 작은 창의 전체 화면을 거절해요)')
  const ref2 = asked[n0]?.headers().referer || ''
  must(w1.url.startsWith(BASE) && ref2 === `${BASE}/`, `PC: 작은 창도 사이트 주소로 열려 유튜브에 사이트 주소까지만 가요 (오류 153 없음 · ${ref2 || '없음'})`)
  must(await pw.evaluate(() => !document.getElementById('ytdock') && !document.querySelector('.ytslot') && !!document.querySelector('.rtop .rpip') && !!document.querySelector('.rtop .rsnd.on')), 'PC: 방 화면엔 플레이어가 없고 머리줄에 작은 창에서 듣는 중')
  await kit.shot(pw, '08 PC 작은 창에서 듣는 중 (방 화면)')
  await win.screenshot({ path: join(OUT, '08 PC 작은 창 (따로 뜬 창).png') })
  await win.evaluate(() => { document.querySelector('iframe').dataset.keep = '1' })
  await pw.click('.rtabs a[data-v="chat"]')
  await pw.waitForTimeout(400)
  must(await win.evaluate(() => document.querySelector('iframe')?.dataset.keep === '1'), 'PC: 방 화면을 다시 그려도 작은 창 플레이어는 그대로')
  await sheet(pw)
  must((await pw.$eval('#layer .ytl .li.on', (el) => el.textContent)).includes('작은 창'), "PC: 소리 판에 '작은 창' 표시")
  const pages0 = pw.context().pages().length
  await pw.click('#layer .ytl .li >> nth=1')
  await pw.waitForTimeout(600)
  must(pw.context().pages().length === pages0 && (await win.evaluate(() => document.querySelector('iframe')?.src || '')).includes('embed/N0snMcR6aaA?'), 'PC: 다른 방송을 고르면 같은 작은 창에서 바뀌어요')
  await win.setViewportSize({ width: 320, height: 180 })
  await win.waitForTimeout(400)
  must(await win.evaluate(() => !document.querySelector('iframe') && !!document.querySelector('p')), 'PC: 작은 창을 200 아래로 줄이면 플레이어를 내려요 (유튜브 규칙)')
  await win.setViewportSize({ width: 400, height: 225 })
  await win.waitForTimeout(400)
  must(await win.evaluate(() => !!document.querySelector('iframe')), 'PC: 다시 키우면 다시 나와요')
  // 작은 창을 닫으면(크롬 '탭으로 돌아가기' · ✕) 끄지 않고 타이머 아래 한 칸으로 옮겨 계속 들어요 — 2026-12-03 '크게 하려니 꺼진다'
  await win.evaluate(() => window.close())
  await pw.waitForTimeout(700)
  const back = await pw.evaluate(() => ({ pip: !!document.querySelector('.rtop .rpip'), src: document.querySelector('#ytdock iframe')?.src || '', fs: !!document.querySelector('#ytdock iframe')?.hasAttribute('allowfullscreen'), fold: !!document.querySelector('#ytdock.fold'), toast: document.getElementById('toast').textContent }))
  must(!back.pip && back.src.includes('embed/N0snMcR6aaA?') && !back.fold && (await fit(pw)).ok && back.toast.includes('타이머 아래로'), 'PC: 작은 창을 닫으면 끄지 않고 타이머 아래 한 칸으로 옮겨 같은 방송을 계속 틀어요')
  must(back.fs, 'PC: 방 안 한 칸에서는 유튜브 전체 화면 단추로 크게 볼 수 있어요')
  await kit.shot(pw, '09 PC 작은 창을 닫으면 타이머 아래로')
  await sheet(pw)
  const win2P = pw.context().waitForEvent('page')
  await pw.click('#layer .ytl .li >> nth=0')
  const win2 = await win2P
  await win2.waitForSelector('iframe')
  await pw.waitForTimeout(400)
  must(await pw.evaluate(() => !document.getElementById('ytdock') && !!document.querySelector('.rtop .rpip')), 'PC: 다시 고르면 작은 창으로 · 방 안 플레이어는 치워요 (두 곳에서 소리가 나지 않게)')
  // 본 창이 안 보이는 때(최소화 등) 작은 창을 닫으면 접은 채(멈춤)로 옮겨요 — 안 보이는 재생 금지
  await pw.evaluate(() => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }))
  await win2.evaluate(() => window.close())
  await pw.waitForTimeout(700)
  must(await pw.evaluate(() => !!document.querySelector('#ytdock.fold') && !document.querySelector('#ytdock iframe')), 'PC: 본 창이 안 보일 때 작은 창을 닫으면 접은 채(멈춤)로 옮겨요 (안 보이는 재생 없음)')
  await pw.evaluate(() => delete document.visibilityState)
  await sheet(pw)
  const win3P = pw.context().waitForEvent('page')
  await pw.click('#layer .ytl .li >> nth=0')
  const win3 = await win3P
  await win3.waitForSelector('iframe')
  await pw.evaluate(() => { location.hash = '#/study' })
  await pw.waitForTimeout(800)
  must(win3.isClosed() && (await pw.evaluate(() => !document.getElementById('ytdock'))), '방을 나가면 작은 창도 닫혀요 (안 보이는 재생 없음)')
  errs.push(...kit.errs)
  await chrome.close()

  // 운영 책임자가 끄면 목록이 사라져요 (잔잔한 소리는 그대로)
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  await owner('POST', '/api/admin/toggle', { key: 'youtube', on: false })
  const p2 = await open({ who: me })
  await room(p2)
  await sheet(p2)
  must(!(await p2.$('#layer .ytl')) && (await p2.$$('#layer .sndt')).length === 4, '운영 책임자가 유튜브 플리를 끄면 목록이 사라지고 잔잔한 소리는 그대로')
  await owner('POST', '/api/admin/toggle', { key: 'youtube', on: true })
  await br.close()
  if (errs.length) for (const e of new Set(errs)) must(false, e)
  stop()
  if (bad.length) {
    console.log(`\n✗ ${bad.length}개 문제`)
    process.exit(1)
  }
  console.log('\n✓ 공부할 때 소리 모두 통과')
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + log().slice(-1200))
  stop()
  process.exit(1)
}
