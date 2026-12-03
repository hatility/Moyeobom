// 다듬은 화면 점검 · 사진: 문서 여섯 쪽(소개 · 이용약관 · 처리방침 · 청소년 보호정책 · AI 사용 안내 · 이용 규칙) · 아래 문서 링크 · 모임 목록 · 모임 한 곳
//   node scripts/ui/pages.mjs [사진 폴더]   (npm run check:ui 가 함께 돌려요)
import { join } from 'node:path'
import { TEST, browserKit, chromium, client, member, startServer } from './lib.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'pages')
const srv = await startServer({ STAFF_2FA: 'off' })
const { BASE } = srv
const step = (t) => console.log('✓', t)
try {
  // ── 넣을 것: 모임 다섯 (열린 · 잠긴 · 미성년자 제한 · 내가 대표 · 내가 들어간 곳) · 모임 글 ──
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const me = await member(BASE, 'sudal01', '김수달', 16)
  const a = await member(BASE, 'panda02', '박판다', 17)
  const b = await member(BASE, 'tokki03', '이토끼', 15)
  const c = await member(BASE, 'gomgom4', '최곰', 20)
  const d = await member(BASE, 'yeou05', '정여우', 16)
  const run = (await a('POST', '/api/meets', { name: '아침 러닝 크루', intro: '매일 아침 7시에 달리고 인증해요 · 이번 달 목표는 5km 완주', study: true })).id
  const math = (await b('POST', '/api/meets', { name: '수학 경시 스터디', intro: '경시 기출을 같이 풀고 풀이를 나눠요 · 초대 코드로 들어와요', locked: true })).id
  const adult = (await c('POST', '/api/meets', { name: '수능 끝난 사람들', intro: '수능 끝나고 뭐 할지 이야기해요', adult: true })).id
  await owner('POST', `/api/admin/meets/${math}`, { action: 'ok' })
  await owner('POST', `/api/admin/meets/${adult}`, { action: 'ok' })
  await d('POST', '/api/meets', { name: '그림 크로키 연습', intro: '매주 주제 하나씩 크로키를 올려요' })
  const mine = (await me('POST', '/api/meets', { name: '영어 단어 챌린지', intro: '하루 30개씩 외우고 인증해요', study: true })).id
  await me('POST', `/api/meets/${run}/join`, {})
  await a('POST', '/api/posts', { meetId: run, title: '오늘 3km 완주했어요', body: '날씨가 추워서 장갑 꼭 챙기세요' })
  await me('POST', '/api/posts', { meetId: run, title: '내일은 공원 한 바퀴 더', body: '7시에 정문에서 출발해요' })
  await b('POST', `/api/meets/${mine}/join`, {})
  step('모임 다섯 · 모임 글 둘 · 들어가기 신청')

  const br = await chromium.launch({ channel: 'chrome' })
  const { errs, shots, open, visit, shot, wideOf } = browserKit(br, BASE, OUT)
  const must = (ok, msg) => ok || errs.push(msg)
  let n = 0
  const N = () => String(++n).padStart(2, '0')
  const DOCS6 = [['about', '모여봄 소개'], ['terms', '이용약관'], ['privacy', '개인정보 처리방침'], ['youth', '청소년 보호정책'], ['ai', 'AI 사용 안내'], ['rules', '이용 규칙']]

  // ── 문서 여섯 쪽: PC · 휴대폰 (손님) ──
  for (const phone of [false, true]) {
    const p = await open({ phone })
    for (const [k, t] of DOCS6) {
      await visit(p, `#/${k}`, '.dhero .dh1')
      must((await p.textContent('.dhero .dh1')) === t, `${k}: 제목이 ${t} 가 아니에요`)
      if (['about', 'youth', 'ai'].includes(k)) {
        must((await p.$$('.dcard')).length > 3, `${k}: 조각 카드가 없어요`)
        if (!phone) must(await p.$('.rcol .dtoc2 a'), `${k}: PC 오른쪽에 차례가 없어요`)
      }
      if (k === 'rules') must((await p.$$('.rule')).length === 8, '이용 규칙 카드가 여덟 장이 아니에요')
      if (phone) must((await p.$$('.dswitch a')).length === 6 && (await p.$('.dswitch a.on')), `${k}: 휴대폰 문서 칩이 없어요`)
      await shot(p, `${N()} ${t} (${phone ? '휴대폰' : 'PC'})`)
    }
  }
  step('문서 여섯 쪽: 머리 카드 · 조각 카드 · PC 차례 · 휴대폰 문서 칩 · 이용 규칙 여덟 장')
  // 차례를 누르면 그 조각으로
  const pj = await open()
  await visit(pj, '#/youth', '.rcol .dtoc2')
  await pj.click('.rcol .dtoc2 a >> nth=3')
  await pj.waitForTimeout(700)
  const top = await pj.$eval('#dsec3', (el) => Math.round(el.getBoundingClientRect().top))
  must(top < 300, `차례를 눌러도 그 조각으로 가지 않아요 (${top}px)`)
  const tall = await open({ h: 2400 })
  await visit(tall, '#/about', '.dcard')
  await shot(tall, `${N()} 모여봄 소개 · 긴 화면 (PC)`)
  const dk = await open({ dark: true })
  await visit(dk, '#/youth', '.dcard')
  await shot(dk, `${N()} 청소년 보호정책 · 어둡게 (PC)`)
  const dkh = await open({ phone: true, dark: true })
  await visit(dkh, '#/rules', '.rule')
  await shot(dkh, `${N()} 이용 규칙 · 어둡게 (휴대폰)`)
  step(`차례 → 그 조각으로 (${top}px) · 긴 화면 · 어둡게`)

  // ── 모임: 목록 · 한 곳 · 잠긴 곳 · 관리 ──
  const mp = await open({ who: me })
  await visit(mp, '#/meets', '.mgrid2')
  must((await mp.$$('.mcard')).length === 5, '모임 카드가 다섯 장이 아니에요')
  must((await mp.textContent('.pad')).includes('내 모임'), '내 모임 칸이 없어요')
  await shot(mp, `${N()} 모임 목록 · 카드 (PC)`, { fullPage: true })
  await visit(mp, `#/meet/${run}`, '.mhead')
  must((await mp.$$('.mhead .mchips .chip')).length >= 3, '모임 머리에 표시 칩이 없어요')
  await shot(mp, `${N()} 모임 한 곳 · 머리 카드 (PC)`)
  await visit(mp, `#/meet/${math}`, '.mhead')
  await shot(mp, `${N()} 잠긴 모임 · 들어가기 전 (PC)`)
  const mh = await open({ phone: true, who: me })
  await visit(mh, '#/meets', '.mgrid2')
  await shot(mh, `${N()} 모임 목록 · 카드 (휴대폰)`)
  await visit(mh, `#/meet/${run}`, '.mhead')
  await shot(mh, `${N()} 모임 한 곳 (휴대폰)`)
  await visit(mh, `#/meet/${mine}/manage`, '.top')
  await shot(mh, `${N()} 모임 관리 · 대표 (휴대폰)`)
  const md = await open({ phone: true, who: me, dark: true })
  await visit(md, '#/meets', '.mgrid2')
  await shot(md, `${N()} 모임 목록 · 어둡게 (휴대폰)`)
  const mg = await open()
  await visit(mg, '#/meets', '.mgrid2')
  await shot(mg, `${N()} 모임 목록 · 손님 (PC)`)
  step('모임: 목록 카드 · 머리 카드 · 잠긴 모임 · 관리 · 어둡게 · 손님')

  // ── 아래 문서 링크 ──
  await visit(mh, '#/me', '.sfoot')
  await mh.evaluate(() => (document.querySelector('#main').scrollTop = 1e6))
  await mh.waitForTimeout(250)
  await shot(mh, `${N()} 아래 문서 링크 · 나 맨 아래 (휴대폰)`)
  await visit(mp, '#/feed', '.rcol .sfoot')
  await mp.locator('.rcol .sfoot').screenshot({ path: `${OUT}/${N()} 아래 문서 링크 (PC 오른쪽 칸).png` })
  shots.push('아래 문서 링크 PC')
  step('아래 문서 링크')

  // ── 옆으로 넘침: 여섯 가지 폭 ──
  const wide = []
  const pages = ['#/meets', `#/meet/${run}`, `#/meet/${math}`, `#/meet/${mine}/manage`, ...DOCS6.map(([k]) => `#/${k}`)]
  for (const w of [360, 390, 768, 1024, 1280, 1440]) {
    const p = await open({ who: me, w, h: 860 })
    for (const h of pages) {
      await visit(p, h, '#main')
      const o = await wideOf(p)
      if (o) wide.push(`${w}px ${h}: ${o}`)
    }
  }
  await br.close()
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
