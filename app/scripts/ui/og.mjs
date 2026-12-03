// 링크 미리보기 그림 · README 사진 만들기
//   빈 자료로 따로 띄운 서버에 보기 좋은 예시(글 · 댓글 · 오늘의 질문 · 모임 · 같이 공부하기)를 채우고 쪽마다 화면을 찍어요 (8084 는 건드리지 않아요)
//   → public/og/<종류>.png : 1200×630 · 카카오톡 · 디스코드에 주소를 보낼 때 뜨는 그림 (종류는 server.mjs 의 OG 와 같아요)
//   node scripts/ui/og.mjs [README 사진 폴더]   ← 폴더를 주면 README 에 쓰는 화면 사진도 그 폴더에 찍어요
import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { TEST, PWD, browserKit, chromium, kstDay, startServer } from './lib.mjs'

const OUT = join(TEST, 'public', 'og')
const SHOTS = process.argv[2] ? resolve(process.argv[2]) : ''
const { BASE, DATA, stop, log } = await startServer({ TRUST_PROXY: '1', STAFF_2FA: 'off' })

// 사람마다 다른 IP (한 IP 가입은 1시간에 60명까지라)
function person(i) {
  let jar = ''
  const ip = `10.7.${(i >> 8) & 255}.${i & 255}`
  const call = async (method, path, body) => {
    const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', 'x-moyeobom': '1', 'x-forwarded-for': ip, cookie: jar }, body: body ? JSON.stringify(body) : undefined })
    const set = r.headers.get('set-cookie')
    if (set) jar = set.split(';')[0]
    const data = await r.json()
    if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${JSON.stringify(data)}`)
    return data
  }
  call.jar = () => jar
  return call
}
const FAM = '김이박최정강조윤장임한오서신권황안송류홍'
const GIV = ['하늘', '서준', '지유', '도윤', '하린', '민재', '유나', '시우', '서아', '준호', '소율', '지안', '예린', '태오', '다온', '라희']
async function join1(i, age = 14 + (i % 5)) {
  const call = person(i + 1)
  const birth = `${new Date().getFullYear() - age}-03`
  const login = `demo${i}`
  for (let k = 0; ; k++) {
    const d = await call('GET', `/api/names/draw?kind=${i % 3 === 2 ? '빵' : '동물'}&birth=${birth}`)
    try {
      await call('POST', '/api/signup', { name: FAM[i % FAM.length] + GIV[i % GIV.length], login, password: PWD(login), birth, ...d.tag, agree: true })
      break
    } catch (e) {
      if (k > 4 || !/tagtaken/.test(e.message)) throw e
    }
  }
  call.id = (await call('GET', '/api/me')).me.id
  return call
}

try {
  const owner = person(0)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  await owner('POST', '/api/admin/season', { name: '기말 시즌', until: kstDay(18), goal: 800 })
  await owner('POST', '/api/admin/questions', { day: kstDay(0), text: '요즘 공부할 때 꼭 하는 나만의 습관은?' })
  const ppl = []
  for (let i = 0; i < 32; i++) ppl.push(await join1(i))
  const me = ppl[0]

  // 이야기: 한 사람이 30초에 한 글이라 사람마다 하나씩
  const POSTS = [
    ['#공부', '질문', '기말 3주 남았는데 수학 어디부터 다시 볼까요', '모의고사 오답이 함수 쪽에 몰려 있어요.\n\n개념부터 다시 볼지, 기출부터 돌릴지 고민이에요. 다들 시험 3주 전엔 어떻게 해요?'],
    ['#공부', '후기', '영단어 하루 30개, 2주 해 본 후기', '아침에 15개, 자기 전에 15개씩 외웠어요.\n\n2주 지나니까 단어 시험이 확실히 덜 무서워요. 틀린 단어만 모아 두는 게 제일 도움 됐어요.'],
    ['#음악', '정보', '공부할 때 듣는 가사 없는 플리 공유해요', '로파이 → 피아노 → 빗소리 순서로 들어요. 가사 있는 노래는 자꾸 따라 불러서 안 되더라고요. 다들 뭐 들어요?'],
    ['#운동', '인증', '아침 줄넘기 1,000개 7일째', '처음엔 300개도 힘들었는데 이제 할 만해요. 일주일만 더 채워 볼게요.'],
    ['#그림', '잡담', '수행평가 포스터 마감 하루 전', '색칠만 남았는데 왜 이렇게 오래 걸리죠… 오늘 안에 끝내고 잘 거예요.'],
    ['#고민', '질문', '친구랑 가고 싶은 학교가 달라요', '같은 학교 가자고 했었는데 요즘은 다른 쪽이 더 끌려요. 말을 어떻게 꺼내야 할지 모르겠어요.'],
    ['#게임', '잡담', '시험 끝나면 제일 먼저 할 것은?', '딱 하나만 골라요.', ['늦잠', '게임', '노래방', '밀린 웹툰']],
    ['#공부', '정보', '스카 대신 집에서 집중하는 방법 정리', '1. 휴대폰은 다른 방에\n2. 25분 집중 · 5분 쉬기\n3. 책상 위엔 그 과목 책만\n\n같이 공부하기 방을 켜 두면 생각보다 효과 있어요.'],
  ]
  const ids = []
  for (const [k, [topic, tag, title, body, poll]] of POSTS.entries()) ids.push((await ppl[k + 1]('POST', '/api/posts', { topic, tag, title, body, ...(poll ? { poll: { options: poll } } : {}) })).id)
  const p1 = ids[0]
  for (const [k, body] of ['저는 개념 먼저 한 번 훑고 기출 돌렸어요. 함수는 그래프를 직접 그려 보면 금방 와닿아요.', '오답 노트부터 다시 보는 거 추천해요. 틀린 데서 또 틀리더라고요.', '3주면 개념 1주 · 기출 2주 어때요?', '같이 공부하기 방에서 수학만 하는 시간 정해 두면 좋아요.'].entries()) await ppl[k + 10]('POST', `/api/posts/${p1}/comments`, { body })
  const KINDS = ['공감', '도움', 'ㅋㅋ', '토닥', '궁금']
  for (const [k, id] of ids.entries()) for (let j = 0; j < 3 + ((k * 5) % 7); j++) await ppl[(k * 3 + j) % 30 + 1]('POST', '/api/react', { type: 'post', id, kind: KINDS[(k + j) % 5] }).catch(() => {})

  // 오늘의 질문 답
  for (const [k, body] of ['휴대폰은 다른 방에 두기', '25분 집중하고 5분 쉬기', '시작 전에 책상 정리부터', '오늘 할 일 세 개만 적기', '같이 공부하기 방 켜 두기', '물 한 컵 떠 놓고 시작', '끝나면 플래너에 체크', '어려운 과목을 제일 먼저'].entries()) await ppl[k + 2]('POST', '/api/answers', { body })

  // 모임
  const MEETS = [[0, '기말 수학 스터디', '매주 모의고사 한 회씩 같이 풀어요', true], [3, '아침 6시 기상 인증', '일어나면 한 줄 인증하고 하루를 시작해요', false], [5, '코딩 처음 하는 사람들', '파이썬부터 천천히, 모르는 건 같이 찾아봐요', true], [7, '그림 연습 모임', '하루 한 장, 크로키부터 같이 그려요', false], [9, '영어 단어 매일 30개', '단어장을 나누고 주말에 단어 시험을 봐요', true], [11, '밴드부 합주 연습', '합주 날짜를 잡고 연습곡을 정해요', false]]
  const meets = []
  for (const [k, [lead, name, intro, study]] of MEETS.entries()) {
    const id = (await ppl[lead]('POST', '/api/meets', { name, intro, study })).id
    meets.push(id)
    for (let j = 1; j <= 3 + k; j++) await ppl[(lead + j * 2) % 30 + 1]('POST', `/api/meets/${id}/join`, {}).catch(() => {})
  }
  await me('POST', `/api/meets/${meets[0]}/events`, { title: '모의고사 1회 풀기', day: kstDay(2), time: '19:00' })
  await me('POST', `/api/meets/${meets[0]}/todos`, { text: '교재 3단원 읽어 오기' })

  // 내 공부방: D-day · 할 일 · 과제
  await me('POST', '/api/ddays', { title: '기말고사', day: kstDay(18) })
  await me('POST', '/api/ddays', { title: '수행평가 발표', day: kstDay(5) })
  for (const [text, subject] of [['수학 문제집 42~45쪽', '수학'], ['영단어 30개', '영어'], ['과학 보고서 마무리', '과학']]) await me('POST', '/api/todos', { text, subject })
  await me('POST', '/api/me/tasks', { title: '과학 실험 보고서', subject: '과학', due: kstDay(3), memo: '그래프 두 개' }).catch(() => {})

  // 지난 공부 기록: 오늘 아침부터 지금까지와 지난 엿새 (빈 자료라 시험 서버의 표에 바로 넣어요)
  const NOW = Date.now()
  const T0 = Date.parse(`${kstDay(0)}T00:00:00+09:00`)
  const db = new DatabaseSync(join(DATA, 'moyeobom.db'))
  db.exec('PRAGMA busy_timeout = 5000')
  const ins = db.prepare('INSERT INTO study(user_id, subject, room, started_at, ended_at, ping_at) VALUES(?, ?, ?, ?, ?, ?)')
  const SUBJ = ['수학', '영어', '국어', '과학', '사회', '코딩']
  const today = (uid, mins) => {
    const fit = (NOW - T0 - 40 * 60_000) / mins.reduce((a, b) => a + b + 10, 0) / 60_000 // 오늘 지난 시간에 맞춰 줄여요 (새벽에 돌려도)
    let t = T0 + 20 * 60_000
    for (const [k, m] of mins.entries()) {
      const len = Math.max(5, Math.round(m * Math.min(1, fit))) * 60_000
      ins.run(uid, SUBJ[(uid + k) % SUBJ.length], 'all', t, t + len, t + len)
      t += len + 10 * 60_000
    }
  }
  today(me.id, [80, 45, 30])
  for (const [d, m] of [120, 95, 150, 60, 110, 75].entries()) {
    const s = T0 - (d + 1) * 86_400_000 + 15 * 3_600_000
    ins.run(me.id, SUBJ[d % 4], 'all', s, s + m * 60_000, s + m * 60_000)
  }
  for (const c of ppl.slice(1)) today(c.id, [30 + ((c.id * 37) % 120), 20 + ((c.id * 13) % 50)])
  db.close()

  // 같이 공부하기: 스물네 명이 지금 공부 중 · 몇 명은 채팅
  for (const [k, c] of ppl.slice(1, 25).entries()) await c('POST', '/api/study/start', { subject: SUBJ[k % SUBJ.length], room: 'all' })
  for (const k of [1, 4, 7, 10]) await ppl[k]('POST', '/api/study/chat', { on: true })
  for (const [k, body] of ['같이 공부해요', '수학 문제집 끝!', '10분만 쉬고 올게요', '오늘 목표 3시간'].entries()) await ppl[[1, 4, 7, 10][k]]('POST', '/api/study/room/all/chat', { body })
  await me('POST', '/api/study/chat', { on: true })
  await me('POST', '/api/study/start', { subject: '수학', room: 'all' })
  const edu = await me('GET', '/api/edu')
  const course = edu.courses.find((c) => /파이썬/.test(c.title)) || edu.courses[0]
  const lesson = course.lessons[Math.min(1, course.lessons.length - 1)].id
  await new Promise((r) => setTimeout(r, 11_000)) // 첫 화면 숫자 기억(10초)이 지나고 찍어요

  // ── 화면 찍기 ──
  const br = await chromium.launch()
  const { errs, open, visit } = browserKit(br, BASE, join(TEST, '.ui', 'og'))
  const pc = await open({ who: me })
  const phone = await open({ who: me, phone: true })
  const guest = await open({})
  for (const p of [pc, phone, guest]) p.on('pageerror', (e) => console.log(`  페이지 오류 자리: ${(e.stack || '').split('\n').slice(0, 3).join(' | ')}`))
  // 쪽마다 새로 열어요 (# 만 바꾸면 불러오기를 안 기다려서 뼈대가 찍혀요) · 뼈대(.sk)가 사라질 때까지 기다려요
  const shot = async (p, hash, wait = '#main') => {
    await p.goto(`${BASE}/robots.txt`)
    await visit(p, hash, wait)
    for (let i = 0; i < 40 && (await p.evaluate(() => !!document.querySelector('#main .sk, #main .skg, #main .spin'))); i++) await p.waitForTimeout(150)
    await p.addStyleTag({ content: '#toast{visibility:hidden!important}' }) // 알림 띠는 숨기기만 해요 (지우면 화면이 나중에 다시 찾다가 오류가 나요)
    await p.waitForTimeout(300)
    return p.screenshot()
  }
  const S = {
    home: await shot(pc, '#/feed'),
    post: await shot(pc, `#/post/${p1}`),
    topic: await shot(pc, '#/topics'),
    question: await shot(phone, '#/answers'),
    meets: await shot(pc, '#/meets'),
    edu: await shot(pc, '#/edu'),
    lesson: await shot(pc, `#/lesson/${lesson}`),
    study: await shot(phone, '#/study'),
    room: await shot(pc, '#/room/all'),
    about: await shot(guest, '#/about'),
    docs: await shot(guest, '#/privacy'),
  }

  // ── 1200×630 카드: 왼쪽 글 · 오른쪽 그 쪽 화면 (PC 창 또는 휴대폰) ──
  const LOGO = (pole) => `<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="translate(-2.5 0)"><path d="M12.5 5V43" stroke="${pole}" stroke-width="4" stroke-linecap="round"/><path d="M14 6H38L33 13L38 20H14z" fill="#E2487B"/><circle cx="21.5" cy="39" r="3.6" fill="#F6C344"/><circle cx="30.5" cy="39" r="3.6" fill="#3FAF6E"/><circle cx="39.5" cy="39" r="3.6" fill="#4F86F0"/></g></svg>`
  const PINK = { acc: '#E2487B', bg: '#FFF4F7' }
  const SKY = { acc: '#4F86F0', bg: '#F1F6FF' }
  const LEAF = { acc: '#3FAF6E', bg: '#EFF9F3' }
  const INK = { acc: '#1F1D24', bg: '#F5F6F8' }
  const CARDS = {
    home: { ...PINK, chip: '청소년 커뮤니티', h: '오늘 모여서<br>같이 보는 곳', sub: '동물 이름표로 이야기하고<br>같이 공부해요' },
    post: { ...PINK, chip: '이야기', h: '이름표로 나누는<br>오늘의 이야기', sub: '로그인 없이 읽고<br>가입하면 댓글 · 공감 스티커' },
    topic: { ...SKY, chip: '#주제', h: '공부부터 게임까지<br>주제별로 모아 봐요', sub: '#공부 #게임 #그림<br>#음악 #운동 #고민' },
    question: { acc: '#F6C344', on: '#1F1D24', bg: '#FFF9E8', chip: '오늘의 질문', h: '매일 질문 하나,<br>한 줄로 답해요', sub: '다른 친구들은<br>뭐라고 했을까요', phone: true },
    meets: { ...LEAF, chip: '모임', h: '스터디 · 동아리<br>작은 모임을 열어요', sub: '일정 · 할 일 · 모임 공부방까지<br>한곳에서' },
    edu: { ...SKY, chip: '에듀', h: '가입 없이 누구나<br>읽는 강의실', sub: '한 장씩 넘기며<br>확인 문제를 풀어요' },
    lesson: { ...SKY, chip: '강의 읽기', h: '교재 한 쪽처럼<br>읽고 바로 풀어요', sub: '코드 · 핵심 정리 · 확인 문제<br>집중 모드까지' },
    study: { ...LEAF, chip: '공부방', h: '타이머 켜고<br>오늘 공부 시작', sub: 'D-day · 플래너 · 과목별 기록<br>기록은 나만 봐요', phone: true },
    room: { acc: '#3FAF6E', bg: '#1F1D24', dark: true, chip: '같이 공부하기', h: '한 방에서<br>각자 집중해요', sub: '지금 누가 어떤 과목을 하는지<br>자리로 보여요' },
    about: { ...INK, on: '#FFFFFF', chip: '모여봄 소개', h: '실명은 잠그고<br>이름표로 이야기해요', sub: '1:1 쪽지 없음<br>신고는 24시간 안에 봐요' },
    docs: { ...INK, on: '#FFFFFF', chip: '안내 문서', h: '약속을 쉬운 말로<br>적어 뒀어요', sub: '이용약관 · 개인정보 처리방침<br>청소년 보호 · AI 활용' },
  }
  const page = (c, png) => `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<link rel="stylesheet" href="/vendor/plex/500.css"><link rel="stylesheet" href="/vendor/plex/600.css"><link rel="stylesheet" href="/vendor/plex/700.css">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px;overflow:hidden}
body{position:relative;font-family:'IBM Plex Sans KR',system-ui,sans-serif;background:${c.bg};color:${c.dark ? '#FFFFFF' : '#1F1D24'};word-break:keep-all;-webkit-font-smoothing:antialiased}
.glow{position:absolute;width:760px;height:760px;right:-220px;top:-260px;border-radius:50%;background:radial-gradient(closest-side,${c.acc},transparent);opacity:${c.dark ? 0.22 : 0.16}}
.l{position:absolute;left:72px;top:62px;bottom:54px;width:470px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:12px;font-size:30px;font-weight:700;letter-spacing:-.02em}
.brand svg{width:46px;height:46px}
.chip{align-self:flex-start;margin-top:50px;padding:7px 18px;border-radius:999px;background:${c.acc};color:${c.on || '#FFFFFF'};font-size:22px;font-weight:600}
h1{margin-top:22px;font-size:54px;line-height:1.18;font-weight:700;letter-spacing:-.035em}
.sub{margin-top:20px;font-size:25px;line-height:1.5;font-weight:500;color:${c.dark ? 'rgba(255,255,255,.74)' : '#4B5160'}}
.foot{margin-top:auto;font-size:18px;font-weight:500;color:${c.dark ? 'rgba(255,255,255,.6)' : '#6B7280'}}
.win{position:absolute;left:566px;top:80px;width:860px;border-radius:18px;overflow:hidden;background:#fff;border:1px solid ${c.dark ? 'rgba(255,255,255,.14)' : 'rgba(31,29,36,.09)'};box-shadow:0 30px 70px rgba(15,14,20,${c.dark ? 0.55 : 0.2})}
.bar{height:36px;display:flex;align-items:center;gap:8px;padding:0 16px;background:#F5F6F8;border-bottom:1px solid rgba(31,29,36,.07)}
.bar i{width:11px;height:11px;border-radius:50%;background:#D5D8DF}
.win img{display:block;width:860px}
.ph{position:absolute;left:740px;top:56px;width:330px;padding:12px;border-radius:50px;background:#1F1D24;box-shadow:0 30px 70px rgba(15,14,20,.3)}
.ph img{display:block;width:306px;border-radius:39px}
</style></head><body><div class="glow"></div>
<div class="l"><div class="brand">${LOGO(c.dark ? '#FFFFFF' : '#1F1D24')}모여봄</div><span class="chip">${c.chip}</span><h1>${c.h}</h1><p class="sub">${c.sub}</p><p class="foot">만 14세 이상 청소년 커뮤니티 · 로그인 없이 읽어요</p></div>
${c.phone ? `<div class="ph"><img src="data:image/png;base64,${png.toString('base64')}" alt=""></div>` : `<div class="win"><div class="bar"><i></i><i></i><i></i></div><img src="data:image/png;base64,${png.toString('base64')}" alt=""></div>`}
</body></html>`
  mkdirSync(OUT, { recursive: true })
  for (const f of readdirSync(OUT)) if (f.endsWith('.png')) unlinkSync(join(OUT, f))
  const cardCtx = await br.newContext({ viewport: { width: 1200, height: 630 } })
  const cp = await cardCtx.newPage()
  for (const [kind, c] of Object.entries(CARDS)) {
    const html = page(c, S[kind])
    await cp.route(`${BASE}/__og`, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }))
    await cp.goto(`${BASE}/__og`, { waitUntil: 'networkidle' })
    await cp.evaluate(() => document.fonts.ready)
    await cp.screenshot({ path: join(OUT, `${kind}.png`) })
    await cp.unroute(`${BASE}/__og`)
  }
  console.log(`✓ 미리보기 그림 ${Object.keys(CARDS).length}장 → public/og/`)

  // ── README 사진 ──
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    const save = (name, buf) => writeFileSync(join(SHOTS, `${name}.png`), buf)
    save('home-pc', S.home)
    save('room-pc', S.room)
    save('lesson-pc', S.lesson)
    save('study-phone', S.study)
    save('question-phone', S.question)
    save('home-phone', await shot(phone, '#/feed'))
    save('post-phone', await shot(phone, `#/post/${p1}`))
    save('meet-pc', await shot(pc, `#/meet/${meets[0]}`))
    const op = await open({ who: owner })
    save('admin-pc', await shot(op, '#/admin'))
    save('admin-live-pc', await shot(op, '#/admin/live'))
    const tab = await open({ who: me, phone: true, w: 1180, h: 820 })
    save('tablet', await shot(tab, '#/feed'))
    const dark = await open({ who: me, dark: true })
    save('dark-pc', await shot(dark, '#/feed'))
    console.log(`✓ README 사진 12장 → ${SHOTS}`)
  }
  await br.close()
  if (errs.length) console.log(`! 화면 오류 ${new Set(errs).size}가지\n  ${[...new Set(errs)].slice(0, 8).join('\n  ')}`)
  stop()
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + log().slice(-1500))
  stop()
  process.exit(1)
}
