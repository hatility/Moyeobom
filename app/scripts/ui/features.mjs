// 0.1.0 새 기능 점검 · 사진: 바로 답하기 · 읽은 글 · 책상 공부 시작 · 구독 · 저장 · 임시 저장 · 그루밍 신호 · 밤 안내 · 처음 안내
//   · 사진 크게 보기 · 운영실 2단계 확인 · 수사기관 요청 · 잠근 백업 · 약관 1안 · 아래 안전 한 줄 · 키보드 초점 · 옆으로 넘침
//   node scripts/ui/features.mjs [사진 폴더]   (npm run check:ui 가 함께 돌려요)
import { join } from 'node:path'
import { PWD, TEST, browserKit, chromium, client, kstDay, member, startServer } from './lib.mjs'
import { totp } from '../../lib/core.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'features')
const srv = await startServer() // 운영실 2단계 확인은 켠 채로 (기본)
const { BASE } = srv
const step = (t) => console.log('✓', t)
// OTP: 사람마다 마지막으로 쓴 30초 칸 다음 칸의 6자리 (같은 칸은 다시 못 써요)
const slots = new Map()
async function code(who, secret) {
  const s = Math.max(Math.floor(Date.now() / 30_000), (slots.get(who) ?? -1) + 1)
  while (s > Math.floor(Date.now() / 30_000) + 1) await new Promise((r) => setTimeout(r, 1000))
  slots.set(who, s)
  return totp(secret, s * 30_000 + 1000)
}
try {
  // ── 넣을 것 ──
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const osec = (await owner('POST', '/api/admin/2fa/setup', { password: 'owner-pass-ui-1' })).secret
  await owner('POST', '/api/admin/2fa/verify', { code: await code('owner', osec) })
  await owner('POST', '/api/admin/season', { name: '시험 시즌', until: kstDay(12), goal: 1000 })
  await owner('POST', '/api/admin/toggle', { key: 'uploads', on: true })
  const me = await member(BASE, 'sudal01', '김수달', 16)
  const panda = await member(BASE, 'panda02', '박판다', 17)
  const tokki = await member(BASE, 'tokki03', '이토끼', 15)
  const gom = await member(BASE, 'gomgom4', '최곰', 18)
  const yeou = await member(BASE, 'yeou05', '정여우', 16)
  const A = (await tokki('POST', '/api/posts', { topic: '#공부', tag: '정보', title: '수학 오답 노트 이렇게 쓰니까 덜 틀려요', body: '틀린 이유를 한 줄로 적고\n**비슷한 문제**를 하나 더 풀어요' })).id
  const B = (await panda('POST', '/api/posts', { topic: '#고민', tag: '질문', title: '요즘 잠이 부족한데 다들 몇 시에 자요?', body: '학원 끝나고 숙제하면 1시가 넘어요' })).id
  await gom('POST', `/api/posts/${A}/comments`, { body: '오답 노트 꿀팁 고마워요' })
  for (const [who, body] of [[tokki, '밀린 웹툰 정주행'], [gom, '농구 한 판'], [panda, '일찍 자기']]) await who('POST', '/api/answers', { body })
  await me('POST', '/api/topics/sub', { topic: '#음악', on: true })
  await gom('POST', '/api/posts', { topic: '#음악', tag: '정보', title: '공부할 때 듣기 좋은 잔잔한 플리', body: '가사 없는 곡으로만 모았어요' })
  const pandaId = (await panda('GET', '/api/me')).me.id
  await owner('POST', `/api/admin/members/${pandaId}/role`, { role: 'staff', guardian: 1 })
  const law1 = (await owner('POST', '/api/admin/law', { agency: '하남경찰서', docNo: '제2026-1182호', receivedOn: kstDay(-2), kind: '법원 영장 (압수 · 수색)', scope: '글 한 개의 쓴 시각 · IP', target: `글 #${A}` })).id
  const law2 = (await owner('POST', '/api/admin/law', { agency: '하남경찰서', docNo: '전화 요청', receivedOn: kstDay(-1), kind: '영장 없는 요청 (공문 · 전화)', scope: '회원 실명과 아이디', target: '이름표 하나' })).id
  await owner('POST', '/api/admin/law', { agency: '서울동부지방법원', docNo: '2026-허-77', receivedOn: kstDay(0), kind: '법원 허가서 (통신사실 확인자료)', scope: '로그인한 시각 · IP (11월 한 달)', target: '이름표 하나', note: '회신 기한 12월 5일' })
  await owner('POST', `/api/admin/law/${law2}`, { do: 'no', memo: '영장 없는 요청이라 거절 · 공문으로 회신' })
  await owner('POST', '/api/admin/backup')
  step('회원 다섯 · 글 · 댓글 · 오늘의 질문 답 · 구독 · 운영진 · 수사기관 요청 셋 · 백업')

  const b = await chromium.launch({ channel: 'chrome' })
  const { errs, shots, open, visit, shot, wideOf } = browserKit(b, BASE, OUT)
  const must = (ok, msg) => ok || errs.push(msg)
  // 사이트가 eval 을 막아서(CSP) waitForFunction 대신 evaluate 로 기다려요
  const until = async (p, fn, ms = 15_000) => {
    for (const t = Date.now(); !(await p.evaluate(fn)); await p.waitForTimeout(100)) if (Date.now() - t > ms) throw new Error(`기다리다 시간이 다 됐어요: ${fn}`)
  }
  let n = 0
  const N = () => String(++n).padStart(2, '0')
  const part = async (p, sel, name) => {
    await p.locator(sel).first().screenshot({ path: `${OUT}/${name}.png` })
    shots.push(name)
  }

  // 사진 두 장 붙인 글 (브라우저에서 그림을 그려 JPG 로 올려요)
  const yp = await open({ who: yeou })
  await visit(yp, '#/feed', '.nst')
  const imgs = await yp.evaluate(async () => {
    const mk = async (hue, label) => {
      const c = document.createElement('canvas')
      c.width = 1200
      c.height = 900
      const g = c.getContext('2d')
      const gr = g.createLinearGradient(0, 0, 1200, 900)
      gr.addColorStop(0, `hsl(${hue} 65% 64%)`)
      gr.addColorStop(1, `hsl(${hue + 40} 60% 38%)`)
      g.fillStyle = gr
      g.fillRect(0, 0, 1200, 900)
      g.fillStyle = 'rgba(255,255,255,.92)'
      g.font = 'bold 92px sans-serif'
      g.fillText(label, 72, 820)
      const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
      const r = await fetch('/api/media', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg', 'x-moyeobom': '1' }, body: blob })
      return (await r.json()).id
    }
    return [await mk(205, '노을 지는 공원'), await mk(330, '도서관 창가')]
  })
  const P = (await yeou('POST', '/api/posts', { topic: '#그림', tag: '후기', title: '오늘 그린 풍경 두 장', body: '색연필로 그렸어요. 두 번째가 더 마음에 들어요', images: imgs })).id

  // ── 회원 첫 화면: 읽은 글 · 새 댓글 +1 · 바로 답하기 · 내 책상 공부 시작 · 구독 새 글 ──
  const mp = await open({ who: me })
  await visit(mp, `#/post/${A}`, '.phead')
  await panda('POST', `/api/posts/${A}/comments`, { body: '저도 이렇게 해 볼게요' })
  await visit(mp, '#/feed', '.nst')
  must(await mp.$('.feedq .qin2 input'), '첫 화면에 바로 답하는 칸이 없어요')
  must((await mp.$eval(`.row2.rd[href="#/post/${A}"] .ncm`, (x) => x.textContent).catch(() => '')) === '+1', '읽은 글이 흐려지지 않거나 새 댓글 +1 이 없어요')
  must(await mp.$('.desk2 [data-act="startStudy"]'), '내 책상에 공부 시작 단추가 없어요')
  must((await mp.$eval('.subs2', (x) => x.textContent).catch(() => '')).includes('새 글 1'), '구독한 주제 새 글 수가 없어요')
  must(!(await mp.$eval('.rcol', (x) => x.textContent)).includes('알아 두기'), '오른쪽 칸에 안전 도움 · 알아 두기 카드가 아직 보여요')
  must(await mp.$('.rcol .sfoot a.hlp'), "아래 문서 링크에 '힘들 때 도움받을 곳'이 없어요")
  await shot(mp, `${N()} 첫 화면 · 바로 답하기 · 읽은 글 · 공부 시작 · 구독 새 글 (PC)`)
  await part(mp, '.nst', `${N()} 읽은 글은 흐리게 · 새 댓글 +1 (PC 목록)`)
  await mp.keyboard.press('Tab')
  await mp.focus('.rcol [data-act="startStudy"]')
  await part(mp, '.rcol .desk2', `${N()} 키보드 초점 · 내 책상 공부 시작 (PC)`)
  must(await mp.$eval('[data-act="ftag"]', (x) => x.tabIndex === 0 && x.getAttribute('role') === 'button'), '주소 없는 단추에 Tab · 역할이 안 붙었어요')
  await part(mp, '.rcol .sfoot', `${N()} 아래 문서 링크 · 도움받을 곳 (PC 오른쪽 칸)`)
  step('첫 화면: 바로 답하기 · 읽은 글 +1 · 공부 시작 · 구독 새 글 · 안전 카드 없음 · 안전 한 줄')

  // 바로 답하기: 칸에 쓰고 Enter
  await mp.fill('.feedq .qin2 input', '오늘은 영어 단어 50개')
  await mp.press('.feedq .qin2 input', 'Enter')
  await mp.waitForSelector('a.feedq')
  step('첫 화면에서 바로 답하면 답 모아 보기로 바뀌어요')

  // ── 한 장씩 넘겨 보기: 글쓴이 줄에 모임 할 일 '맡은 사람' 이름표 꼴(.who · more2.css)이 겹쳐 붙던 것 (12-03) — 클래스 이름 대신 카드의 마지막 줄을 재요 ──
  await visit(mp, '#/swipe', '.swcard')
  const sw = await mp.$eval('.swcard > div:last-of-type', (el) => { const cs = getComputedStyle(el); return [cs.backgroundColor, cs.marginLeft, cs.whiteSpace] })
  must(sw[0] === 'rgba(0, 0, 0, 0)' && sw[1] === '0px' && sw[2] !== 'nowrap', `한 장씩 넘겨 보기 글쓴이 줄에 다른 이름표 꼴이 붙었어요 (${sw.join(' · ')})`)
  await shot(mp, `${N()} 한 장씩 넘겨 보기 (PC)`)
  step('한 장씩 넘겨 보기: 글쓴이 줄은 카드 바탕 그대로')

  // ── #주제 구독 · 글 저장 ──
  await visit(mp, `#/feed/${encodeURIComponent('#음악')}`, '.bhead')
  must(await mp.$('.bhead [data-act="subToggle"][aria-pressed="true"]'), '구독한 주제에 구독 중 표시가 없어요')
  await shot(mp, `${N()} #주제 구독 중 (PC)`)
  await visit(mp, `#/post/${B}`, '.phead')
  await mp.click('.top .savb')
  await mp.waitForSelector('.top .savb.on')
  await shot(mp, `${N()} 글 저장 · 위 책갈피 (PC)`)
  step('구독 중 · 글 저장')

  // ── 임시 저장 → 다시 열면 불러와요 · 그루밍 신호 ──
  await visit(mp, '#/write', '[data-bind="draft.title"]')
  await mp.fill('[data-bind="draft.title"]', '기말 대비 영어 단어 외우는 법')
  await mp.fill('[data-bind="draft.body"]', '하루 30개씩 소리 내서 읽고\n자기 전에 한 번 더 봐요')
  await visit(mp, '#/feed', '.nst')
  await mp.reload({ waitUntil: 'networkidle' }) // 창을 새로 열어도 (메모리가 비어도) 이 기기에서 불러와요
  await visit(mp, '#/write', '.dnote')
  must((await mp.inputValue('[data-bind="draft.title"]')) === '기말 대비 영어 단어 외우는 법', '쓰다 만 글 제목을 못 불러왔어요')
  await shot(mp, `${N()} 글쓰기 · 쓰다 만 글 불러옴 (PC)`)
  await mp.fill('[data-bind="draft.body"]', '같이 공부할 사람? 우리 둘이서만 따로 만나서 하자')
  await mp.click('.top [data-act="post"]')
  await mp.waitForSelector('.s-groom')
  must((await mp.textContent('.s-groom')).includes('둘이서만'), '그루밍 신호 안내에 걸린 말이 없어요')
  await shot(mp, `${N()} 그루밍 신호 · 올리기 전에 한 번 더 (PC)`)
  await mp.click('.s-groom [data-act="close"]')
  await mp.click('.dnote [data-act="draftNew"]') // 쓰다 만 글은 초안함에 두고 새 글로 (넷째 묶음)
  must(!(await mp.inputValue('[data-bind="draft.title"]')), "'새 글로 쓰기'를 눌렀는데 제목이 남아 있어요")
  step('임시 저장 불러오기 · 그루밍 신호 되묻기 · 새 글로 쓰기')

  // ── 사진 크게 보기 ──
  await visit(mp, `#/post/${P}`, '.pimgs img')
  await until(mp, () => [...document.querySelectorAll('.pimgs img')].every((i) => i.complete && i.naturalWidth))
  await mp.click('.pimgs a')
  await mp.waitForSelector('.s-lightbox img')
  await until(mp, () => document.querySelector('.s-lightbox img')?.complete)
  must((await mp.textContent('.lbf .tn')) === '1 / 2', '크게 보기 번호가 1 / 2 가 아니에요')
  await shot(mp, `${N()} 사진 크게 보기 1 · 2 (PC)`)
  await mp.keyboard.press('ArrowRight')
  await until(mp, () => document.querySelector('.lbf .tn')?.textContent === '2 / 2')
  await until(mp, () => document.querySelector('.s-lightbox img')?.complete)
  await shot(mp, `${N()} 사진 크게 보기 2 · 2 · 오른쪽 화살표 (PC)`)
  await mp.keyboard.press('Escape')
  must(!(await mp.$('.s-lightbox')), 'Esc 로 크게 보기가 닫히지 않아요')
  step('사진 크게 보기 · ← → · Esc')

  // ── 휴대폰: 첫 화면 · 저장한 글 · 그루밍 신호 · 처음 안내 세 장 · 사진 크게 보기 ──
  const mh = await open({ phone: true, who: me })
  await visit(mh, '#/feed', '.nst')
  await shot(mh, `${N()} 첫 화면 · 내 책상 · 구독 (휴대폰)`)
  await visit(mh, '#/feed/saved', '.nst')
  must((await mh.textContent('.nst')).includes('잠이 부족한데'), '저장한 글 목록에 저장한 글이 없어요')
  await shot(mh, `${N()} 저장한 글 (휴대폰)`)
  await visit(mh, '#/write', '[data-bind="draft.title"]')
  await mh.fill('[data-bind="draft.title"]', '스터디 구해요')
  await mh.fill('[data-bind="draft.body"]', '몇 살이야? 카톡으로 옮기자')
  await mh.click('.top [data-act="post"]')
  await mh.waitForSelector('.s-groom')
  await shot(mh, `${N()} 그루밍 신호 · 한 번 더 묻기 (휴대폰)`)
  await mh.click('.s-groom [data-act="close"]')
  // 처음 안내 세 장: 진짜 가입 흐름으로 (내 정보 → 이름표 → 복구 코드 → 시작하기)
  const wp = await open({ phone: true })
  await visit(wp, '#/signup', '[data-bind="signup.name"]')
  await wp.fill('[data-bind="signup.name"]', '한새봄')
  await wp.fill('[data-bind="signup.login"]', 'saebom06')
  await wp.fill('[data-bind="signup.password"]', 'secret-word-new-6x')
  await wp.fill('[data-bind="signup.password2"]', 'secret-word-new-6x')
  await wp.selectOption('[data-bind="signup.by"]', String(new Date().getFullYear() - 16))
  await wp.selectOption('[data-bind="signup.bm"]', '05')
  await wp.click('[data-act="signupNext"]')
  await wp.waitForSelector('.pick .nm:not(:empty)')
  await wp.check('[data-bind="signup.agree"]')
  await wp.click('[data-act="signupDo"]')
  await wp.waitForSelector('.codebox')
  await wp.check('[data-bind="signup.saved"]')
  await wp.click('[data-act="signupDone"]')
  const mh0 = mh
  for (const [k, v] of Object.entries({ mh: wp })) void k, void v
  for (let i = 1; i <= 3; i++) {
    await wp.waitForSelector(`.s-welcome .wel .xs:text-is("${i} / 3")`)
    await shot(wp, `${N()} 처음 가입 안내 ${i} · 3 (휴대폰)`)
    await wp.click('.s-welcome [data-act="welNext"]')
  }
  must(!(await wp.$('.s-welcome')), '처음 안내가 세 장 뒤에 닫히지 않아요')
  void mh0
  await visit(mh, `#/post/${P}`, '.pimgs img')
  await until(mh, () => [...document.querySelectorAll('.pimgs img')].every((i) => i.complete && i.naturalWidth))
  await mh.click('.pimgs a')
  await mh.waitForSelector('.s-lightbox img')
  await until(mh, () => document.querySelector('.s-lightbox img')?.complete)
  await shot(mh, `${N()} 사진 크게 보기 (휴대폰)`)
  step('휴대폰: 첫 화면 · 저장한 글 · 그루밍 신호 · 처음 안내 세 장 · 사진 크게 보기')

  // ── 밤 안내 (한국 시간 새벽 1시 30분) ──
  const night = new Date('2026-12-01T01:30:00+09:00')
  const np = await open({ who: me, clock: night })
  await visit(np, '#/feed', '.nst')
  must((await np.textContent('.dayw')).includes('늦었어요'), '새벽에 오늘 띠가 쉬자고 하지 않아요')
  await np.screenshot({ path: `${OUT}/${N()} 밤 안내 · 늦었어요 이제 쉬어요 (PC 오늘 띠).png`, clip: { x: 0, y: 0, width: 1440, height: 130 } })
  const nh = await open({ phone: true, who: me, clock: night })
  await visit(nh, '#/feed', '.nst')
  await nh.screenshot({ path: `${OUT}/${N()} 밤 안내 (휴대폰 오늘 띠).png`, clip: { x: 0, y: 0, width: 390, height: 120 } })
  shots.push('밤 안내 PC', '밤 안내 휴대폰')
  step('밤 안내')

  // ── 운영실: 처음 연결(운영진) · 6자리(운영 책임자) · 수사기관 요청 · 시스템 · 대시보드 ──
  const sp = await open({ who: panda })
  await visit(sp, '#/admin', '.app')
  await sp.waitForURL((u) => u.hash === '#/admin/mfa')
  await sp.fill('[data-bind="form.mpw"]', PWD('panda02'))
  await sp.click('[data-act="mfaSetup"]')
  await sp.waitForSelector('.mkey code')
  await shot(sp, `${N()} 운영실 2단계 확인 · 처음 OTP 앱 연결 (PC 운영진)`)
  const ssec = await sp.getAttribute('.mkey [data-act="copyCode"]', 'data-v') // 화면에 보이는 열쇠 (복사 단추에 든 값)
  await sp.fill('[data-bind="form.otp"]', await code('panda', ssec))
  await sp.click('[data-act="mfaVerify"]')
  await sp.waitForURL((u) => u.hash === '#/admin')
  step('운영진: 처음 OTP 앱 연결 → 대시보드')
  await visit(sp, '#/admin/law', '.lws')
  await sp.click(`[data-sheet="lawDo"][data-v="${law1}|ok"]`)
  await sp.waitForSelector('.s-lawDo')
  await shot(sp, `${N()} 수사기관 요청 · 다른 운영진이 확인하기 (PC)`)
  await sp.click('.s-lawDo [data-act="lawDo"]')
  await until(sp, () => !document.querySelector('.s-lawDo'))
  await owner('POST', `/api/admin/law/${law1}`, { do: 'sent', memo: '쓴 시각과 IP 를 공문으로 회신' })
  await sp.reload({ waitUntil: 'networkidle' }) // 같은 주소라 새로 불러와야 운영 책임자가 바꾼 것이 보여요
  await sp.waitForSelector('.lws')
  must((await sp.textContent('.lws')).includes('내보냄'), '내보낸 수사기관 요청이 내보냄으로 안 보여요')
  must((await sp.$$('.lw')).length === 3, '수사기관 요청이 세 개가 아니에요')
  await shot(sp, `${N()} 수사기관 요청 · 적기 · 확인 · 내보냄 · 거절 (PC)`)
  const own2 = client(BASE)
  await own2('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const op = await open({ who: own2 })
  await visit(op, '#/admin/system', '.app')
  await op.waitForURL((u) => u.hash === '#/admin/mfa')
  await op.waitForSelector('[data-act="mfaVerify"]')
  await shot(op, `${N()} 운영실 2단계 확인 · 6자리 넣기 (PC 운영 책임자)`)
  await op.fill('[data-bind="form.otp"]', await code('owner', osec))
  await op.press('[data-bind="form.otp"]', 'Enter')
  await op.waitForURL((u) => u.hash === '#/admin/system')
  await op.waitForSelector('.bkr')
  must((await op.$$('.bkr a[download]')).length >= 1, '운영 책임자에게 백업 내려받기 단추가 없어요')
  await shot(op, `${N()} 운영실 시스템 · 잠근 백업 · 운영진 OTP (PC)`, { fullPage: true })
  await visit(op, '#/admin', '.kpis')
  await shot(op, `${N()} 운영실 대시보드 · 수사기관 할 일 (PC)`)
  const lp = await open({ phone: true, who: panda })
  await visit(lp, '#/admin/law', '.lws')
  await shot(lp, `${N()} 수사기관 요청 (휴대폰)`)
  step('운영 책임자: 6자리 → 가려던 시스템으로 · 잠근 백업 내려받기 · 대시보드 · 휴대폰 수사기관 요청')

  // ── 약관 · 처리방침 1안 (손님) ──
  const gp = await open()
  await visit(gp, '#/terms', '.dacc')
  must((await gp.$$('.dit')).length === 15, '이용약관 조가 15개가 아니에요')
  await shot(gp, `${N()} 이용약관 1안 · 핵심 다섯 · 접는 전문 (PC)`)
  await visit(gp, '#/privacy', '.dacc')
  await shot(gp, `${N()} 개인정보 처리방침 1안 (PC)`)
  const gt = await open({ h: 2600 })
  await visit(gt, '#/privacy', '.dacc')
  await gt.click('[data-act="docAll"]')
  must((await gt.$$('.dit.on')).length === 13, '모두 펼치기를 눌러도 다 안 펼쳐져요')
  await shot(gt, `${N()} 개인정보 처리방침 · 모두 펼치기 (PC 긴 화면)`)
  const gh = await open({ phone: true })
  await visit(gh, '#/terms', '.dacc')
  await shot(gh, `${N()} 이용약관 1안 (휴대폰)`)
  const gl = await open({ phone: true, h: 3000 })
  await visit(gl, '#/privacy', '.dacc')
  await gl.click('[data-act="docAll"]')
  await shot(gl, `${N()} 처리방침 · 표가 카드로 (휴대폰 긴 화면)`)
  const gd = await open({ dark: true })
  await visit(gd, '#/terms', '.dacc')
  await shot(gd, `${N()} 이용약관 1안 · 어둡게 (PC)`)
  const gdh = await open({ phone: true, dark: true })
  await visit(gdh, '#/privacy', '.dacc')
  await gdh.click('.dih[data-v="1"]')
  await shot(gdh, `${N()} 개인정보 처리방침 · 어둡게 (휴대폰)`)
  await visit(gh, '#/feed', '.nst')
  await gh.evaluate(() => (document.querySelector('#main').scrollTop = 1e6))
  await gh.waitForTimeout(250)
  await shot(gh, `${N()} 첫 화면 맨 아래 · 도움받을 곳 · 문서 링크 (휴대폰 손님)`)
  step('약관 · 처리방침 1안: PC · 휴대폰 · 어둡게 · 모두 펼치기 · 표 카드')

  // ── 옆으로 넘침: 여섯 가지 폭 ──
  const wide = []
  const pages = ['#/feed', `#/post/${A}`, `#/post/${P}`, '#/write', '#/terms', '#/privacy', '#/feed/saved', `#/feed/${encodeURIComponent('#음악')}`, '#/me']
  for (const w of [360, 390, 768, 1024, 1280, 1440]) {
    const p = await open({ who: me, w, h: 860 })
    for (const h of pages) {
      await visit(p, h, '#main')
      const o = await wideOf(p)
      if (o) wide.push(`${w}px ${h}: ${o}`)
    }
    const a = await open({ who: own2, w, h: 860 })
    for (const h of ['#/admin', '#/admin/law', '#/admin/system']) {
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
