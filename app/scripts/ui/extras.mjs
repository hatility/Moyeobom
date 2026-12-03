// 셋째 묶음 점검 · 사진: OTP QR(맥이면 Vision 으로 다시 읽기) · 낱말 규칙 · 신고 한꺼번에 · 사진 설명 · 도움받을 곳 · 공부방 다듬기 · 방 타이머 아래 글씨
//   node scripts/ui/extras.mjs [사진 폴더]   (npm run check:ui 가 함께 돌려요)
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { PWD, TEST, browserKit, chromium, client, member, startServer } from './lib.mjs'
import { totp } from '../../lib/core.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'extras')
const srv = await startServer()
const { BASE } = srv
const step = (t) => console.log('✓', t)
const slots = new Map()
async function code(who, secret) {
  const s = Math.max(Math.floor(Date.now() / 30_000), (slots.get(who) ?? -1) + 1)
  while (s > Math.floor(Date.now() / 30_000) + 1) await new Promise((r) => setTimeout(r, 1000))
  slots.set(who, s)
  return totp(secret, s * 30_000 + 1000)
}
try {
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const osec = (await owner('POST', '/api/admin/2fa/setup', { password: 'owner-pass-ui-1' })).secret
  await owner('POST', '/api/admin/2fa/verify', { code: await code('owner', osec) })
  await owner('POST', '/api/admin/toggle', { key: 'uploads', on: true })
  const me = await member(BASE, 'sudal01', '김수달', 16)
  const panda = await member(BASE, 'panda02', '박판다', 17)
  const tokki = await member(BASE, 'tokki03', '이토끼', 15)
  const gom = await member(BASE, 'gomgom4', '최곰', 18)
  const yeou = await member(BASE, 'yeou05', '정여우', 16)
  await owner('POST', `/api/admin/members/${(await panda('GET', '/api/me')).me.id}/role`, { role: 'staff' })
  const reps = []
  for (const [who, title, why] of [[tokki, '공짜 기프티콘 받는 법', '광고 · 도배 · 그 밖에'], [gom, '이거 보고 웃었다 ㅋㅋ', '괴롭힘 · 욕설'], [yeou, '오늘 급식 메뉴', '광고 · 도배 · 그 밖에']]) {
    const id = (await who('POST', '/api/posts', { topic: '#게임', title, body: '내용' })).id
    await me('POST', '/api/report', { type: 'post', id, reason: why })
    reps.push(id)
  }
  await tokki('POST', '/api/study/start', { subject: '영어', room: 'all' })
  await gom('POST', '/api/study/start', { subject: '코딩', room: 'all' })
  step('운영진 · 신고 셋 · 같이 공부하는 두 사람')

  const b = await chromium.launch({ channel: 'chrome' })
  const { errs, shots, open, visit, shot, wideOf } = browserKit(b, BASE, OUT)
  const must = (ok, msg) => ok || errs.push(msg)
  let n = 0
  const N = () => String(++n).padStart(2, '0')
  const part = async (p, sel, name) => {
    await p.locator(sel).first().screenshot({ path: `${OUT}/${name}.png` })
    shots.push(name)
  }

  // ── 공부방: 시작 전 (과목 고르고 바로 시작) → 방 (링 아래 글씨) → 공부 중 ──
  const sp = await open({ who: me })
  await visit(sp, '#/study', '.timer')
  must(await sp.$('.tsub a.on'), '공부방 시작 전에 과목 칩이 없어요')
  must(await sp.$('.mates .mate'), '같이 공부 중인 사람이 작은 줄로 안 보여요')
  must(await sp.$('.ttnone'), '기록이 없을 때 타임테이블 안내가 없어요')
  await shot(sp, `${N()} 공부방 · 시작 전 · 과목 고르고 바로 시작 (PC)`)
  const sh = await open({ phone: true, who: me })
  await visit(sh, '#/study', '.timer')
  await shot(sh, `${N()} 공부방 · 시작 전 (휴대폰)`)
  await sp.click('.tsub a:text-is("영어")')
  must((await sp.textContent('.tbtn [data-act="startStudy"]')).includes('영어 공부 시작'), '과목을 고르면 시작 단추가 바뀌지 않아요')
  await sp.click('.tbtn [data-act="startStudy"]')
  await sp.waitForURL((u) => u.hash === '#/room/all')
  await sp.waitForSelector('.rtoday em')
  await sp.waitForTimeout(1500)
  must((await sp.textContent('.bigring span')).includes('회차'), '링 안 글씨가 바뀌지 않았어요')
  await part(sp, '.bigring', `${N()} 방 · 링 안 글씨 '집중 1회차 · 25분씩' (PC)`)
  await shot(sp, `${N()} 방 · 링 아래 '오늘 공부 · 시간 · 과목' (PC)`)
  await visit(sh, '#/room/all', '.rtoday em')
  await sh.waitForTimeout(1200)
  await shot(sh, `${N()} 방 · 타이머 아래 글씨 (휴대폰)`)
  await visit(sp, '#/study', '.tnow')
  await shot(sp, `${N()} 공부방 · 공부 중 · 방으로 돌아가기 (PC)`)
  step('공부방: 과목 칩 → 바로 시작 → 방 타이머 아래 글씨 → 공부 중')

  // ── 사진 설명: 글쓰기 칸 → 크게 보기 아래 설명 ──
  const jp = await open({ w: 600, h: 450 })
  const files = []
  for (const [i, c] of [['#3A6FD8', '#9DBBFF'], ['#2F9A5E', '#BDE8CF']].entries()) {
    await jp.setContent(`<div style="width:600px;height:450px;background:linear-gradient(135deg,${c[0]},${c[1]})"></div>`)
    const f = join(OUT, `_img${i}.jpg`)
    await jp.screenshot({ path: f, type: 'jpeg', quality: 90 })
    files.push(f)
  }
  await visit(sp, '#/write', '[data-bind="draft.title"]')
  await sp.setInputFiles('[data-upload]', files)
  await sp.waitForSelector('.alts input >> nth=1')
  await sp.fill('[data-bind="draft.title"]', '오늘 공부한 자리')
  await sp.fill('[data-bind="draft.body"]', '창가 자리가 제일 집중 잘 돼요')
  const alts = await sp.$$('.alts input')
  await alts[0].fill('도서관 창가 자리, 파란 하늘')
  await alts[1].fill('책상 위 초록 노트')
  await shot(sp, `${N()} 글쓰기 · 사진마다 한 줄 설명 (PC)`)
  await sp.click('.top [data-act="post"]')
  await sp.waitForURL((u) => u.hash.startsWith('#/post/'))
  await sp.waitForSelector('.pimgs img')
  must((await sp.getAttribute('.pimgs img >> nth=0', 'alt')) === '도서관 창가 자리, 파란 하늘', '글 사진에 설명(alt)이 안 붙었어요')
  await sp.click('.pimgs a >> nth=0')
  await sp.waitForSelector('.s-lightbox .lbc')
  await sp.waitForTimeout(400)
  await shot(sp, `${N()} 사진 크게 보기 · 아래에 사진 설명 (PC)`)
  await sp.keyboard.press('Escape')
  step('사진 설명: 글쓰기 칸 · 글 사진 alt · 크게 보기 아래 설명')

  // ── 아래 문서 링크: '힘들 때 도움받을 곳' → 청소년 보호정책 '도움받을 수 있는 곳' ──
  const fh = await open({ phone: true })
  await visit(fh, '#/feed', '.sfoot')
  must(!(await fh.$('.sfoot .shelp')), '아래 문서 링크에 분홍 상자가 아직 있어요')
  await fh.evaluate(() => (document.querySelector('#main').scrollTop = 1e6))
  await fh.waitForTimeout(250)
  await shot(fh, `${N()} 아래 문서 링크 · 힘들 때 도움받을 곳 (휴대폰)`)
  await fh.click('.sfoot a.hlp')
  await fh.waitForURL((u) => u.hash === '#/youth/help')
  await fh.waitForTimeout(600)
  must((await fh.$eval('section.dcard:last-of-type', (el) => Math.round(el.getBoundingClientRect().top))) < 400, '도움받을 곳으로 바로 가지 않아요')
  await shot(fh, `${N()} 도움받을 곳 · 청소년 보호정책으로 바로 (휴대폰)`)
  step('도움받을 곳 링크 → 그 칸으로')

  // ── 운영진 처음 연결: QR 코드 (맥이면 Vision 으로 다시 읽어요) ──
  const ap = await open({ who: panda })
  await visit(ap, '#/admin', '.app')
  await ap.waitForURL((u) => u.hash === '#/admin/mfa')
  await ap.fill('[data-bind="form.mpw"]', PWD('panda02'))
  await ap.click('[data-act="mfaSetup"]')
  await ap.waitForSelector('.mqr svg.qr')
  const asec = await ap.getAttribute('.mkey [data-act="copyCode"]', 'data-v')
  await shot(ap, `${N()} 운영실 2단계 확인 · QR 코드로 연결 (PC 운영진)`)
  const qrPng = join(OUT, '_qr.png')
  await ap.locator('.mqr svg.qr').screenshot({ path: qrPng })
  const swift = ['/usr/bin/swift', '/usr/local/bin/swift'].find(existsSync)
  if (process.platform === 'darwin' && swift) {
    const got = execFileSync(swift, [join(TEST, 'scripts/ui/qr-decode.swift'), qrPng], { encoding: 'utf8' }).trim()
    must(got.startsWith('otpauth://totp/') && got.includes(`secret=${asec}`), `QR 을 다시 읽으니 다른 글자예요: ${got.slice(0, 80)}`)
    step('QR 을 맥 Vision 으로 다시 읽으면 OTP 주소 · 열쇠가 그대로예요')
  } else console.log('· QR 다시 읽기는 맥에서만 해요 (건너뜀)')
  await ap.fill('[data-bind="form.otp"]', await code('panda', asec))
  await ap.click('[data-act="mfaVerify"]')
  await ap.waitForURL((u) => u.hash === '#/admin')
  step('QR 로 연결 → 6자리 → 대시보드')

  // ── 낱말 규칙 (운영 책임자) ──
  const op = await open({ who: owner })
  await visit(op, '#/admin/words', '.wchips')
  await op.click('.rowv:has-text("나이 묻기") [data-act="wRule"]')
  await op.fill('[data-bind="form.wnew"]', '번호 줘')
  await op.click('[data-act="wAdd"]')
  await op.fill('[data-bind="form.wtest"]', '우리 따로 만나서 놀래?')
  await op.click('[data-act="wTest"]')
  await op.waitForSelector('.note.pk')
  await shot(op, `${N()} 운영실 낱말 규칙 · 끄기 · 더하기 · 시험해 보기 (PC)`)
  await op.click('[data-act="wSave"]')
  await op.waitForTimeout(600)
  const saved = await owner('GET', '/api/admin/groom')
  must(saved.extra.includes('번호 줘') && saved.rules.find((r) => r.id === 'age').on === false, '낱말 규칙 저장이 안 됐어요')
  step('낱말 규칙: 규칙 끄기 · 낱말 더하기 · 시험 · 저장')

  // ── 신고 한꺼번에 ──
  await visit(op, '#/admin/reports', '.tbl')
  await op.click('[data-act="repPickAll"]')
  must((await op.$$('.tr.picked')).length === 3, '위험 빼고 모두를 누르면 셋이 골라져야 해요')
  await shot(op, `${N()} 신고 · 여러 개 골라 한꺼번에 (PC)`)
  await op.click('.bulkbar [data-sheet="bulkHide"]')
  await op.click('.s-bulkHide .chip:text-is("도배")')
  await shot(op, `${N()} 신고 · 고른 것 한꺼번에 숨기기 (PC)`)
  await op.click('.s-bulkHide [data-act="repBulk"]')
  await op.waitForSelector('.s-bulkHide', { state: 'detached' })
  await op.waitForTimeout(500)
  const left = (await owner('GET', '/api/admin/reports')).list.length
  must(left === 0, `한꺼번에 숨겼는데 신고가 ${left}개 남았어요`)
  await shot(op, `${N()} 신고 · 처리한 뒤 (PC)`)
  const oh = await open({ phone: true, who: owner })
  await visit(oh, '#/admin/words', '.wchips')
  await shot(oh, `${N()} 운영실 낱말 규칙 (휴대폰)`)
  step('신고 한꺼번에: 고르기 · 숨기기 시트 · 처리')

  // ── 옆으로 넘침 ──
  const wide = []
  for (const w of [360, 390, 768, 1024, 1280, 1440]) {
    const p = await open({ who: me, w, h: 860 })
    for (const h of ['#/study', '#/room/all', '#/write', '#/youth/help']) {
      await visit(p, h, '#main')
      const o = await wideOf(p)
      if (o) wide.push(`${w}px ${h}: ${o}`)
    }
    const a = await open({ who: owner, w, h: 860 })
    for (const h of ['#/admin/words', '#/admin/reports']) {
      await visit(a, h, '#main')
      const o = await wideOf(a)
      if (o) wide.push(`${w}px ${h}: ${o}`)
    }
  }
  await b.close()
  console.log(`찍음 ${shots.length}장 → ${OUT}`)
  console.log(wide.length ? `넘침 ${wide.length}곳\n${wide.join('\n')}` : '여섯 가지 폭 넘침 없음')
  console.log(errs.length ? `\n문제 ${errs.length}개\n${[...new Set(errs)].join('\n')}` : '오류 · 안 그려진 아이콘 없음')
  srv.stop()
  process.exit(errs.length || wide.length ? 1 : 0)
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + srv.log().slice(-1500))
  srv.stop()
  process.exit(1)
}
