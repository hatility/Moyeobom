// 넷째 묶음 점검 · 사진: 에듀 1안 강의실 · 강의 한 곳 · 한 장씩 플레이어 · 집중 모드 · 오답 노트 · 완주 · 강의자 화면 · 먼저 들을 강의 · 푸터
//   · 도움 된 답 · 댓글 순서 · 키워드 · 이번 주 나 · 하루 끝 한 줄 · 응원 · 모임 일정 · 주간 목표 · 초안함 · 로그인 기기 · 손님 첫 글 확인
//   · 공지 예약 · 신고 처리 시간 · 회원 메모 · 통계 CSV · UI/UX (글자 크기 · 새 글 N개 · 맨 위로 · 되돌리기 · 단축키 · 찾기 강조 · 알림 거르기
//   · 오늘 띠 접기 · 오프라인 띠 · 큰 시계 · '나' 탭 · 운영실 메뉴) · 어둡게 대비 · 옆으로 넘침
//   node scripts/ui/fourth.mjs [사진 폴더]   (npm run check:ui 가 함께 돌려요)
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { TEST, browserKit, chromium, client, kstDay, member, startServer } from './lib.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'fourth')
const srv = await startServer({ STAFF_2FA: 'off' })
const { BASE } = srv
const step = (t) => console.log('✓', t)
try {
  // ── 넣을 것: 회원 넷 · 강의 넷 더 · 질문 글 · 키워드 · 공지 · 모임 · 지난 공부 기록 ──
  const owner = client(BASE)
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const me = await member(BASE, 'sudal01', '김수달', 16)
  const panda = await member(BASE, 'panda02', '박판다', 17)
  const tokki = await member(BASE, 'tokki03', '이토끼', 15)
  const gom = await member(BASE, 'gomgom4', '최곰', 16)
  const yeou = await member(BASE, 'yeou005', '정여우', 15) // '새 글 N개 보기'용 (글은 30초에 하나라서 따로)
  const meId = (await me('GET', '/api/me')).me.id
  const pandaId = (await panda('GET', '/api/me')).me.id

  const L = (title, ...blocks) => ({ title, blocks })
  const COURSES = [
    ['이차함수 그래프 한 번에', '수학', '조금 해 본 사람', '꼭짓점부터 실전 문제까지 그래프로 풀어요', [
      L('꼭짓점 찾기', { t: 'text', text: 'y = a(x - p)² + q 꼴로 바꾸면 꼭짓점은 (p, q) 예요.' }, { t: 'key', text: '완전제곱식으로 바꾸면 꼭짓점이 바로 보여요' }, { t: 'quiz', q: 'y = (x - 2)² + 3 의 꼭짓점은?', options: ['(2, 3)', '(-2, 3)', '(3, 2)'], answer: 0, why: 'x - p 에서 p = 2, q = 3 이에요' }),
      L('평행이동', { t: 'text', text: '그래프를 x 축으로 m, y 축으로 n 만큼 옮기면 x 대신 x - m, y 대신 y - n 을 넣어요.' }),
      L('축과 만나는 점', { t: 'text', text: 'x 축과 만나는 점은 y = 0 을 넣어 풀어요.' }),
    ]],
    ['수능 영어 빈칸 추론', '영어', '잘하는 사람', '빈칸 위치와 주제문으로 답을 좁혀요', [
      L('빈칸 위치 보기', { t: 'text', text: '빈칸이 첫 문장 근처면 주제문일 때가 많아요.' }),
      L('주제문 찾기', { t: 'text', text: '역접 연결어(However, But) 뒤를 먼저 봐요.' }, { t: 'key', text: 'However 뒤가 글쓴이의 진짜 생각이에요' }),
      L('재진술 읽기', { t: 'text', text: '빈칸 뒤 문장이 같은 말을 다르게 하는지 봐요.' }),
      L('실전 1', { t: 'text', text: '한 문제를 3분 안에 풀어 봐요.' }),
    ]],
    ['화학 반응식 맞추기', '과학', '조금 해 본 사람', '원자 수 세기부터 계수 맞추기까지', [
      L('원자 수 세기', { t: 'text', text: '반응 전과 후의 원자 수는 같아야 해요.' }),
      L('계수 맞추기', { t: 'text', text: '가장 복잡한 분자부터 계수를 정해요.' }, { t: 'quiz', q: 'H₂ + O₂ → H₂O 를 맞추면 H₂ 의 계수는?', options: ['1', '2', '3'], answer: 1, why: '2H₂ + O₂ → 2H₂O 예요' }),
    ]],
    ['인체 크로키 기초', '그림', '처음 해 보는 사람', '1분 크로키로 선과 비율을 익혀요', [
      L('선 긋기', { t: 'text', text: '어깨 힘을 빼고 팔 전체로 길게 그어요.' }),
      L('비율', { t: 'text', text: '사람 키는 머리 7~8개 정도예요.' }),
      L('동세', { t: 'text', text: '몸의 큰 흐름을 곡선 하나로 먼저 잡아요.' }),
    ]],
  ]
  const ids = {}
  for (const [title, subject, level, intro, lessons] of COURSES) {
    const { id } = await owner('POST', '/api/courses', { title, subject, level, intro })
    ids[subject] = id
    for (const l of lessons) await owner('POST', '/api/lessons', { courseId: id, title: l.title, blocks: l.blocks, open: true })
  }
  await owner('POST', '/api/courses', { id: ids.과학, title: '화학 반응식 맞추기', subject: '과학', level: '조금 해 본 사람', intro: '원자 수 세기부터 계수 맞추기까지', prevId: ids.수학 })
  const edu = await me('GET', '/api/edu')
  const py = edu.courses.find((c) => c.title === '처음 하는 파이썬')
  const draw = edu.courses.find((c) => c.subject === '그림')
  const sci = edu.courses.find((c) => c.subject === '과학')
  await panda('POST', `/api/lessons/${py.lessons[1].id}/questions`, { body: '= 랑 == 는 어떻게 달라요?' })
  step('강의 넷 더 · 먼저 들을 강의 · 강의 질문')

  await me('POST', '/api/me/keywords', { word: '수행평가' })
  await me('POST', '/api/me/keywords', { word: '코딩 대회' })
  const qp = (await panda('POST', '/api/posts', { topic: '#공부', tag: '질문', title: '수행평가 발표 순서 어떻게 정해요?', body: '조별로 발표하는데 순서 정하는 좋은 방법 있을까요? 다들 첫 순서는 싫어해서요' })).id
  const c1 = (await me('POST', `/api/posts/${qp}/comments`, { body: '사다리 타기 앱 쓰면 공평하고 빨라요' })).id
  const c2 = (await tokki('POST', `/api/posts/${qp}/comments`, { body: '준비가 덜 된 조가 마지막에 하게 해 달라고 선생님께 말해 봐요' })).id
  await panda('POST', `/api/posts/${qp}/comments`, { body: '오 그거 좋다', parentId: c1 })
  await panda('POST', `/api/posts/${qp}/comments`, { body: '고마워요 둘 다 해 볼게요' })
  await panda('POST', `/api/posts/${qp}/accept`, { commentId: c2 })
  await tokki('POST', '/api/posts', { topic: '#게임', tag: '잡담', title: '오늘 랭크 몇 판 했어요?', body: '저는 세 판 하고 숙제하러 가요' })
  await gom('POST', '/api/posts', { topic: '#운동', tag: '인증', title: '줄넘기 1000개 성공', body: '이틀 걸렸어요' })
  await owner('POST', '/api/admin/notice', { text: '12월 10일 밤 10시부터 30분 동안 점검해요' })
  await owner('POST', '/api/admin/notice', { text: '기말 기간에는 시험 대비 방이 밤 12시까지 열려 있어요' })
  await owner('POST', '/api/admin/notice', { text: '방학 맞이 새 시즌이 열려요', from: `${kstDay(3)}T09:00`, until: `${kstDay(10)}T23:00` })
  await owner('POST', `/api/admin/members/${pandaId}/notes`, { text: '11/30 질문 글에 도움 된 답을 잘 골라 줌 · 강의자 후보로 봐도 좋겠음' })
  step('질문 글 · 도움 된 답 · 키워드 · 공지 셋(하나는 예약) · 운영진 메모')

  const mid = (await me('POST', '/api/meets', { name: '영어 단어 챌린지', intro: '하루 30개씩 외우고 인증해요', study: true })).id
  await panda('POST', `/api/meets/${mid}/join`, {})
  await tokki('POST', `/api/meets/${mid}/join`, {})
  await me('POST', `/api/meets/${mid}/events`, { title: '단어 시험 같이 보기', day: kstDay(1), time: '19:30' })
  await me('POST', `/api/meets/${mid}/events`, { title: '기말 범위 정리', day: kstDay(4) })
  await me('POST', `/api/meets/${mid}/manage`, { action: 'settings', intro: '하루 30개씩 외우고 인증해요', study: true, goal: 600 })
  await me('POST', '/api/posts', { meetId: mid, title: '오늘 30개 인증', body: 'abandon ~ abundant' })
  // 지난 공부 기록 · 지난 한 줄 (이번 주 나 · 모임 목표가 비어 보이지 않게)
  const db = new DatabaseSync(join(srv.DATA, 'moyeobom.db'))
  db.exec('PRAGMA busy_timeout = 3000')
  const H = 3_600_000
  const t = Date.now()
  const ins = db.prepare('INSERT INTO study(user_id, subject, room, started_at, ended_at, ping_at) VALUES(?, ?, ?, ?, ?, ?)')
  for (const [uid, subj, room, a, b] of [[meId, '수학', 'all', t - 26 * H, t - 24 * H], [meId, '영어', 'all', t - 50 * H, t - 48.5 * H], [meId, '과학', 'all', t - 74 * H, t - 73 * H], [meId, '영어', `m${mid}`, t - 3 * H, t - 1.2 * H], [pandaId, '영어', `m${mid}`, t - 2.5 * H, t - 1.5 * H]]) ins.run(uid, subj, room, a, b, b)
  const rin = db.prepare('INSERT INTO reflections(user_id, day, text, mood, created_at) VALUES(?, ?, ?, ?, ?)')
  for (const [d, text, mood] of [[-1, '수학 오답 정리 끝 · 내일은 영어 단어', '뿌듯'], [-2, '학원 숙제가 많아서 조금 지쳤다', '지침'], [-3, '체육 시간에 줄넘기 기록 갱신', '좋음']]) rin.run(meId, kstDay(d), text, mood, t + d * 24 * H)
  db.close()
  // 공부방: 수달 · 판다 · 토끼가 같은 방에서 공부 중 · 토끼가 수달에게 응원 (판다는 화면에서 보내요 · 같은 사람에게 10분에 한 번)
  await me('POST', '/api/study/start', { subject: '수학', room: 'all' })
  await panda('POST', '/api/study/start', { subject: '영어', room: 'all' })
  await tokki('POST', '/api/study/start', { subject: '과학', room: 'all' })
  await tokki('POST', '/api/study/cheer', { room: 'all', to: meId, kind: '힘내요' })
  await me('POST', '/api/todos', { text: '수학 익힘책 3쪽', subject: '수학', minutes: 30 })
  await me('POST', '/api/todos', { text: '영어 단어 30개', subject: '영어', minutes: 30 })
  step('모임 일정 둘 · 주간 목표 · 지난 기록 · 공부 중 응원 · 할 일')

  const br = await chromium.launch({ channel: 'chrome' })
  const { errs, shots, open, visit, shot, wideOf } = browserKit(br, BASE, OUT)
  const must = (ok, msg) => ok || errs.push(msg)
  const until = async (p, fn, ms = 15_000) => {
    for (const s = Date.now(); !(await p.evaluate(fn)); await p.waitForTimeout(100)) if (Date.now() - s > ms) throw new Error(`기다리다 시간이 다 됐어요: ${fn}`)
  }
  let n = 0
  const N = () => String(++n).padStart(2, '0')
  const part = async (p, sel, name) => {
    await p.locator(sel).first().screenshot({ path: `${OUT}/${name}.png` })
    shots.push(name)
  }

  // ── 에듀 1안: 이어서 듣기 · 강의 카드 · 강의 한 곳 · 한 장씩 · 확인 문제 · 오답 노트 ──
  const ep = await open({ who: me })
  await visit(ep, `#/lesson/${py.lessons[0].id}`, '.stagec')
  await visit(ep, `#/lesson/${py.lessons[1].id}`, '.stagec')
  await visit(ep, '#/edu', '.econt')
  must((await ep.textContent('.econt .lb')) === '이어서 듣기', '에듀 첫 화면에 이어서 듣기가 없어요')
  must((await ep.$$('.egrid .ecard')).length === 9, '강의 카드가 아홉 장(첫 강의 다섯 + 넣은 넷)이 아니에요')
  await shot(ep, `${N()} 에듀 · 이어서 듣기 · 강의 카드 (PC)`)
  await ep.click('.etabs a[data-v="수학"]')
  must((await ep.$$('.egrid .ecard')).length === 1, '과목 탭으로 거르지 못했어요')
  await ep.click('.etabs a[data-v="전체"]')
  await visit(ep, `#/course/${py.id}`, '.echd')
  must((await ep.$$('.ecur > a.done')).length === 2 && (await ep.$('.ecur > a.now')), '커리큘럼에 들은 강 · 이어서가 없어요')
  await shot(ep, `${N()} 강의 한 곳 · 커리큘럼 (PC)`)
  await visit(ep, `#/lesson/${py.lessons[1].id}`, '.stagec')
  must((await ep.textContent('.stop .tn')).trim() === '1 / 4', '강의 장 수가 맞지 않아요 (글 · 코드는 한 장)')
  must(await ep.$('.slide .ed'), '첫 장에 코드가 함께 보이지 않아요')
  await shot(ep, `${N()} 강의 읽기 · 한 장씩 (PC)`)
  await ep.keyboard.press('ArrowRight')
  await ep.keyboard.press('ArrowRight')
  must((await ep.textContent('.stop .tn')).trim() === '3 / 4', '← → 키로 장을 넘기지 못했어요')
  await ep.click('.sdots a:last-child')
  await ep.click('.slide .quiz2 .opt >> nth=0')
  await ep.waitForTimeout(200)
  must(await ep.$('.slide .opt.no'), '틀린 답 표시가 없어요')
  await shot(ep, `${N()} 강의 읽기 · 확인 문제 틀림 → 오답 노트 (PC)`)
  await visit(ep, '#/wrongs', '.wrong')
  must((await ep.$$('.wrong')).length === 1, '오답 노트에 틀린 문제가 없어요')
  await shot(ep, `${N()} 오답 노트 (PC)`)
  await ep.click('.wrong .opt >> nth=1')
  await ep.waitForTimeout(1800)
  must(!(await ep.$('.wrong')), '다시 맞힌 문제가 오답 노트에서 빠지지 않았어요')
  step('에듀: 이어서 듣기 · 과목 탭 · 커리큘럼 · 한 장씩(글+코드 한 장) · ← → · 오답 노트 · 다시 맞히면 빠짐')

  // 집중 모드: 어둡게 쭉 읽기 · 25분 타이머 · Esc 로 나가기
  await visit(ep, `#/lesson/${py.lessons[2].id}`, '.stagec')
  await ep.click('[data-act="efocus"]')
  await ep.waitForSelector('.efoc')
  must(await ep.evaluate(() => document.querySelector('.app').classList.contains('dark') && document.querySelector('.app').classList.contains('focus')), '집중 모드가 어두운 화면이 아니에요')
  await ep.click('[data-act="efTimer"]')
  await ep.waitForTimeout(2200)
  must((await ep.textContent('[data-tick="ef"]')) !== '25:00', '집중 타이머가 흐르지 않아요')
  await shot(ep, `${N()} 집중 모드 · 25분 타이머 (PC)`)
  await ep.keyboard.press('Escape')
  await ep.waitForSelector('.stagec')
  const eh = await open({ phone: true, who: me })
  await visit(eh, '#/edu', '.econt')
  await shot(eh, `${N()} 에듀 · 이어서 듣기 (휴대폰)`)
  await visit(eh, `#/course/${sci.id}`, '.echd')
  must(await eh.$('.elink'), '먼저 들을 강의 칸이 없어요')
  await shot(eh, `${N()} 강의 한 곳 · 먼저 들을 강의 (휴대폰)`, { fullPage: true })
  await visit(eh, `#/lesson/${py.lessons[1].id}`, '.stagec')
  await shot(eh, `${N()} 강의 읽기 · 한 장씩 (휴대폰)`)
  await eh.click('[data-act="efocus"]')
  await eh.waitForSelector('.efoc')
  await shot(eh, `${N()} 집중 모드 (휴대폰)`)
  await eh.click('[data-act="efocus"]')
  // 완주: 그림 강의 세 강을 모두 열면 '다 들었어요'
  const gp = await open({ phone: true, who: gom })
  for (const l of draw.lessons) await visit(gp, `#/lesson/${l.id}`, '.stagec')
  await visit(gp, `#/course/${draw.id}`, '.echd')
  must(await gp.$('.echd .pl.ok'), '완주 표시가 없어요')
  await shot(gp, `${N()} 강의 · 다 들었어요 (휴대폰)`)
  await visit(gp, '#/edu', '.egrid')
  must(await gp.$('.lvp.ok'), '강의 카드에 다 들음 표시가 없어요')
  const ed = await open({ who: me, dark: true })
  await visit(ed, '#/edu', '.econt')
  await shot(ed, `${N()} 에듀 · 어둡게 (PC)`)
  // 강의자 화면 · 먼저 들을 강의 고르기 (운영 책임자 = 첫 강의 강의자)
  const op = await open({ who: owner })
  await visit(op, '#/teach', '.kv3')
  must((await op.$$('.tbl .tr')).length >= 6, '강의자 화면에 강 목록이 없어요')
  await shot(op, `${N()} 강의자 화면 · 본 사람 · 답 기다리는 질문 (PC)`, { fullPage: true })
  await visit(op, `#/lecture/${sci.id}`, 'select[data-bind="cform.prevId"]')
  must((await op.$eval('select[data-bind="cform.prevId"]', (s) => s.selectedOptions[0]?.textContent || '')).includes('이차함수'), '먼저 들을 강의가 골라져 있지 않아요')
  await shot(op, `${N()} 강의 쓰기 · 먼저 들을 강의 (PC)`)
  step('집중 모드 · 타이머 · Esc · 휴대폰 · 완주 · 어둡게 · 강의자 화면 · 먼저 들을 강의')

  // ── 푸터 ──
  await visit(ep, '#/feed', '.rcol .sfoot')
  must((await ep.$$('.rcol .sfoot .sfn:not(.sfn2) a')).length === 6, '푸터 문서 링크가 여섯 개가 아니에요')
  must((await ep.$$('.rcol .sfoot .sfn2 a')).length === 7, '푸터 도움 줄(공지 · 도움말 · 바뀐 점 · 처음 왔어요 · 안전 센터 · 운영진 소개 · 점검 안내)이 일곱이 아니에요')
  await part(ep, '.rcol .sfoot', `${N()} 푸터 · 정리한 모양 (PC 오른쪽 칸)`)
  const fh = await open({ phone: true, who: me })
  await visit(fh, '#/me', '.sfoot')
  await fh.evaluate(() => (document.querySelector('#main').scrollTop = 1e6))
  await fh.waitForTimeout(300)
  await shot(fh, `${N()} 푸터 · 나 맨 아래 (휴대폰)`)
  step('푸터: 문서 여섯 칸 격자 · 도움받을 곳 · 만든 곳')

  // ── 글: 도움 된 답 · 댓글 순서 · 글쓴이만 · 읽기 막대 ──
  const pp = await open({ who: panda })
  await visit(pp, `#/post/${qp}`, '.cm.ans')
  must(await pp.$eval('.cm', (el) => el.classList.contains('ans')), '도움 된 답이 맨 위에 있지 않아요')
  must(await pp.$('.cma.acc'), '글쓴이에게 도움 된 답 고르기 단추가 없어요')
  await shot(pp, `${N()} 글 · 도움 된 답 · 댓글 순서 (PC)`, { fullPage: true })
  const ph = await open({ phone: true, who: me })
  await visit(ph, `#/post/${qp}`, '.cmbar')
  await ph.click('[data-act="cmOp"]')
  must((await ph.$$('.cm')).length === 2, '글쓴이 댓글만 보이지 않아요')
  await shot(ph, `${N()} 글 · 글쓴이 댓글만 (휴대폰)`)
  await ph.click('[data-act="cmOp"]')
  step('글: 도움 된 답 맨 위 · 해결 표시 · 등록순/최신순 · 글쓴이만')

  // ── 첫 화면: 공지 돌려 보이기 · 새 글 N개 보기 · '나' 탭 · 오늘 띠 접기 ──
  // PC 첫 화면은 공지가 오른쪽 칸 카드에 모여 있고, 휴대폰은 맨 위 한 줄에서 돌아가요
  const fp = await open({ who: me })
  await visit(fp, '#/feed', '.htabs a[href="#/notices"]')
  must((await fp.$$('.rcol .ntc')).length === 0, 'PC 오른쪽 칸에 공지 카드가 아직 남아 있어요 (위 메뉴로 옮겼어요)')
  must(await fp.$('.htabs a[href="#/notices"] .ndot'), "위 메뉴 '공지'에 새 공지 점이 없어요")
  const np = await open({ phone: true, who: me })
  await visit(np, '#/feed', '.fnote')
  must((await np.textContent('.fnote [data-nidx]'))?.trim() === '1 / 2', '휴대폰 공지 줄이 둘을 돌려 보이지 않아요 (예약 공지는 빼고)')
  const first = await np.textContent('[data-ntext]')
  await np.waitForTimeout(6500)
  must((await np.textContent('[data-ntext]')) !== first, '6초 뒤에 다음 공지로 바뀌지 않아요')
  await shot(np, `${N()} 첫 화면 · 공지 둘 돌려 보이기 · 지난 7일 나 (휴대폰)`)
  await np.context().close()
  await yeou('POST', '/api/posts', { topic: '#고민', tag: '잡담', title: '시험 끝나고 뭐 할까요', body: '추천 받아요' })
  await until(fp, () => !document.querySelector('[data-newpill]').hidden, 40_000)
  must((await fp.textContent('[data-newpill]')).includes('새 글 1개'), "'새 글 N개 보기'가 나오지 않아요")
  await shot(fp, `${N()} 첫 화면 · 위 메뉴 공지 · 새 글 N개 보기 (PC)`)
  await fp.click('[data-newpill]')
  await fp.waitForTimeout(600)
  must(await fp.evaluate(() => document.querySelector('[data-newpill]').hidden), '새 글을 불러온 뒤에도 알림이 남아 있어요')
  const fh2 = await open({ phone: true, who: me })
  await visit(fh2, '#/feed', '.tb')
  must(await fh2.$('.tb a[href="#/me"]'), "휴대폰 아래 탭에 '나'가 없어요")
  await fh2.click('[data-act="stripToggle"]')
  must(!(await fh2.$('.ptop .dayw')), '오늘 띠가 접히지 않아요')
  await shot(fh2, `${N()} 첫 화면 · '나' 탭 · 오늘 띠 접기 (휴대폰)`)
  await fh2.click('[data-act="stripToggle"]')
  step("첫 화면: 공지 둘(예약 빼고) · 6초마다 다음 · 새 글 N개 보기 · '나' 탭 · 오늘 띠 접기")

  // ── 찾기 · 알림 · 나 · 설정 ──
  await visit(fp, '#/search', '[data-bind="form.sq"]')
  await fp.fill('[data-bind="form.sq"]', '수행평가')
  await fp.keyboard.press('Enter')
  await fp.waitForSelector('mark.qhl')
  await shot(fp, `${N()} 찾기 · 찾은 말 형광펜 · 최근 찾은 말 (PC)`)
  await visit(fh2, '#/noti', '.nli')
  must(await fh2.$('.nkinds'), '알림 종류 칩이 없어요')
  must(await fh2.$('.nli.un'), '안 읽은 알림 표시가 없어요')
  await shot(fh2, `${N()} 알림 · 종류 거르기 · 안 읽음 (휴대폰)`)
  await fh2.click('.nkinds a[data-v="키워드"]')
  must((await fh2.$$('.nli')).length >= 1, '키워드 알림만 거르지 못했어요')
  await fh2.click('[data-act="notesRead"]')
  await until(fh2, () => !document.querySelector('[data-act="notesRead"]'), 5000).catch(() => {})
  must(!(await fh2.$('.nli.un')), '모두 읽음이 되지 않았어요')
  await visit(fh2, '#/me', '.msum')
  await fh2.click('.moods a[data-v="form.rmood|뿌듯"]')
  await fh2.fill('[data-bind="form.rtext"]', '파이썬 2강까지 듣고 오답 노트 정리')
  await fh2.click('[data-act="reflSave"]')
  await fh2.waitForTimeout(500)
  must((await fh2.$$('.rli')).length === 4, '하루 끝 한 줄이 남지 않았어요')
  await fh2.evaluate(() => {
    document.querySelector('.mtwo').scrollIntoView({ block: 'start' })
    document.querySelector('#main').scrollTop -= 190 // 위 머리에 가리지 않게
  })
  await fh2.waitForTimeout(200)
  await shot(fh2, `${N()} 나 · 이번 주 나 · 하루 끝 한 줄 (휴대폰)`)
  await visit(fh2, '#/settings', '.kwc')
  await fh2.click('[data-act="fontSize"][data-v="l"]')
  must(await fh2.evaluate(() => document.body.classList.contains('fs-l')), '글자 크기를 바꾸지 못했어요')
  await fh2.click('[data-act="quietToggle"]')
  await shot(fh2, `${N()} 설정 · 글자 크기 · 조용한 시간 · 로그인한 기기 · 키워드 (휴대폰)`, { fullPage: true })
  await visit(fh2, `#/post/${qp}`, '.pbody')
  await shot(fh2, `${N()} 글자 크게 · 글 읽기 (휴대폰)`)
  await visit(fh2, '#/settings', '.kwc')
  await fh2.click('[data-act="fontSize"][data-v=""]')
  await fh2.click('[data-act="quietToggle"]')
  await fh2.click('[data-act="kwDel"][data-v="코딩 대회"]')
  await fh2.waitForSelector('#toast.un')
  await fh2.click('#toast [data-act="undo"]')
  await fh2.waitForTimeout(500)
  must((await fh2.$$('.kwc')).length === 2, '키워드 빼기를 되돌리지 못했어요')
  step('찾기 형광펜 · 알림 거르기 · 모두 읽음 · 이번 주 나 · 하루 끝 한 줄 · 글자 크기 · 조용한 시간 · 키워드 되돌리기')

  // ── 글쓰기: 초안함 (쓰다 만 글 둘) · 휴대폰 #주제 · 말머리 접기 ──
  for (const [title, body] of [['기말 끝나고 할 것 목록', '1. 밀린 웹툰\n2. 영화 두 편'], ['수학 질문 정리', '이차함수 꼭짓점이 헷갈려요']]) {
    await visit(fh2, '#/write', '[data-bind="draft.title"]')
    // 쓰는 중인 글이 있으면 위 막대의 초안함에서 '새 글로 쓰기' (쓰던 글은 초안함에 남아요)
    if (await fh2.$('.top .wdr')) {
      await fh2.click('.top .wdr')
      await fh2.waitForSelector('.s-drafts')
      await fh2.click('.s-drafts [data-act="draftNew"]')
      await fh2.waitForTimeout(200)
    }
    await fh2.fill('[data-bind="draft.title"]', title)
    await fh2.fill('[data-bind="draft.body"]', body)
    await fh2.waitForTimeout(200)
    await visit(fh2, '#/feed', '.rows')
  }
  await visit(fh2, '#/me', '.mmenu [data-sheet="drafts"]')
  await fh2.click('.mmenu [data-sheet="drafts"]')
  await fh2.waitForSelector('.s-drafts')
  must((await fh2.$$('.s-drafts .li')).length === 2, '초안함에 쓰다 만 글 둘이 없어요')
  await shot(fh2, `${N()} 초안함 · 쓰다 만 글 둘 (휴대폰)`)
  await fh2.click('.s-drafts [data-act="draftNew"]')
  await fh2.waitForSelector('.wsum')
  must(!(await fh2.$eval('[data-bind="draft.title"]', (el) => el.value)), "'새 글로 쓰기'인데 쓰다 만 글을 불러왔어요")
  await shot(fh2, `${N()} 글쓰기 · #주제 · 말머리 접기 (휴대폰)`)
  await fh2.click('.wsum')
  must(await fh2.$('[data-act="draftTopic"]'), '접은 #주제 · 말머리가 펴지지 않아요')
  step('초안함(쓰다 만 글 둘 · 새 글로 쓰기) · 휴대폰 #주제 · 말머리 접기')

  // ── 모임: 일정 · 주간 목표 · 카드 최근 글 · 관리 ──
  await visit(fp, `#/meet/${mid}`, '.mevs')
  must((await fp.$$('.mev')).length === 2 && (await fp.$('.mgoal .gb2 i')), '모임 일정 · 주간 목표가 없어요')
  await shot(fp, `${N()} 모임 · 다가오는 일정 · 이번 주 목표 (PC)`)
  await visit(fh2, '#/meets', '.mcard')
  must(await fh2.$('.mclast'), '모임 카드에 최근 글이 없어요')
  await shot(fh2, `${N()} 모임 목록 · 최근 글 (휴대폰)`)
  await visit(fh2, `#/meet/${mid}/manage`, '[data-bind="form.mgoal"]')
  await fh2.evaluate(() => document.querySelector('[data-bind="form.mgoal"]').scrollIntoView({ block: 'center' }))
  await shot(fh2, `${N()} 모임 관리 · 주간 목표 (휴대폰)`)
  await visit(fh2, `#/meet/${mid}`, '.mevs')
  await fh2.click('.mevs [data-sheet="meetEvent"]')
  await fh2.waitForSelector('.s-meetEvent')
  await shot(fh2, `${N()} 모임 일정 올리기 (휴대폰)`)
  await fh2.keyboard.press('Escape')
  step('모임: 일정 둘 · 주간 목표 · 카드 최근 글 · 관리 · 일정 올리기 판')

  // ── 공부방: 받은 응원 · 응원 보내기 · 크게 보기 · 할 일 지우고 되돌리기 ──
  await visit(fp, '#/room/all', '.rgrid')
  must(await fp.$('.rcheer'), '받은 응원이 보이지 않아요')
  await shot(fp, `${N()} 공부방 · 받은 응원 (PC)`)
  await fp.click('[data-act="bigClock"]')
  await fp.waitForSelector('.bigclock')
  await shot(fp, `${N()} 공부방 · 시계 크게 보기 (PC)`)
  await fp.keyboard.press('Escape')
  await fp.waitForTimeout(300)
  must(!(await fp.$('.bigclock')), 'Esc 로 크게 보기가 닫히지 않아요')
  const rp = await open({ phone: true, who: panda })
  await visit(rp, '#/room/all', '.rseats')
  await rp.click('.seat .chr')
  await rp.waitForSelector('.s-cheer')
  await shot(rp, `${N()} 공부방 · 응원 보내기 (휴대폰)`)
  await rp.click('.s-cheer [data-v="같이 해요"]')
  await rp.waitForTimeout(400)
  await visit(fh2, '#/study', '.etodo')
  await fh2.click('.etodo [data-act="delTodo"] >> nth=0')
  await fh2.waitForSelector('#toast.un')
  await shot(fh2, `${N()} 할 일 지우고 되돌리기 (휴대폰)`)
  await fh2.click('#toast [data-act="undo"]')
  await fh2.waitForTimeout(600)
  must((await fh2.$$('.etodo .td')).length === 2, '지운 할 일을 되돌리지 못했어요')
  step('공부방: 받은 응원 · 크게 보기 · Esc · 응원 보내기 · 할 일 되돌리기')

  // ── 단축키 · 맨 위로 · 오프라인 띠 ──
  await visit(fp, '#/feed', '.rows')
  await fp.keyboard.press('?')
  await fp.waitForSelector('.s-keys')
  await shot(fp, `${N()} 단축키 안내 (PC)`)
  await fp.keyboard.press('Escape')
  await fp.keyboard.press('j')
  must(await fp.evaluate(() => document.activeElement?.matches('.row2, .post.card')), 'j 로 목록 글을 고르지 못했어요')
  await visit(fh2, '#/edu', '.egrid')
  await fh2.evaluate(() => (document.querySelector('#main').scrollTop = 1600))
  await fh2.waitForTimeout(300)
  must(await fh2.evaluate(() => !document.querySelector('.totop').hidden), '맨 위로 단추가 나오지 않아요')
  await shot(fh2, `${N()} 맨 위로 단추 (휴대폰)`)
  await fh2.click('.totop')
  await fh2.waitForTimeout(900)
  must(await fh2.evaluate(() => document.querySelector('#main').scrollTop < 50), '맨 위로 가지 않아요')
  await fh2.context().setOffline(true)
  await fh2.waitForTimeout(400)
  must(await fh2.evaluate(() => getComputedStyle(document.querySelector('.offbar')).display !== 'none'), '오프라인 띠가 나오지 않아요')
  await shot(fh2, `${N()} 오프라인 띠 (휴대폰)`)
  await fh2.context().setOffline(false)
  await fh2.waitForTimeout(800)
  step('단축키(? · j) · 맨 위로 · 오프라인 띠')

  // ── 운영실: 처리 시간 · 통계 CSV · 회원 메모 · 공지 예약 · 손님 첫 글 확인 · 휴대폰 메뉴 ──
  await owner('POST', '/api/admin/toggle', { key: 'guest_review', on: true })
  const gw = client(BASE)
  await gw('POST', '/api/guest/posts', { topic: '#고민', title: '처음 써 봐요', body: '손님으로 써도 되나요', password: '1234', age: true })
  await visit(op, '#/admin', '.kpis')
  must((await op.textContent('.kpis')).includes('신고 처리'), '대시보드에 신고 처리 시간이 없어요')
  const csv = await fetch(`${BASE}/api/admin/stats.csv`, { headers: { cookie: owner.jar() } })
  must(csv.status === 200 && (await csv.text()).includes('날짜,새 회원'), '통계 CSV 를 내려받지 못했어요')
  await shot(op, `${N()} 운영실 · 신고 처리 시간 · 통계 CSV (PC)`)
  await visit(op, `#/admin/member/${pandaId}`, '.acard')
  must((await op.textContent('#main')).includes('강의자 후보'), '운영진 메모가 없어요')
  await shot(op, `${N()} 운영실 회원 · 운영진 메모 (PC)`, { fullPage: true })
  await visit(op, '#/admin/questions', '[data-bind="form.nfrom"]')
  must((await op.$$('[data-act="aNoticeDel"]')).length === 3, '공지 셋(예약 하나)이 운영실에 없어요')
  await shot(op, `${N()} 운영실 · 공지 예약 · 여러 개 (PC)`)
  await visit(op, '#/admin/system', '.rowv')
  await shot(op, `${N()} 운영실 시스템 · 손님 첫 글 확인 (PC)`, { fullPage: true })
  await visit(op, '#/admin/reports', '.tr')
  must((await op.textContent('#main')).includes('손님 글 확인'), '신고 목록에 손님 글 확인이 없어요')
  await shot(op, `${N()} 운영실 신고 · 손님 글 확인 (PC)`)
  const oh = await open({ phone: true, who: owner })
  await visit(oh, '#/admin', '.tb')
  await oh.click('.tb a[data-sheet="amenu"]')
  await oh.waitForSelector('.s-amenu')
  await shot(oh, `${N()} 운영실 메뉴 판 (휴대폰)`)
  const gh = await open({ phone: true })
  await visit(gh, '#/write', '[data-bind="draft.password"]')
  must((await gh.textContent('#main')).includes('손님 첫 글을 운영진이 보고 나서'), '손님 글쓰기에 첫 글 확인 안내가 없어요')
  await gh.evaluate(() => document.querySelector('[data-bind="draft.password"]').scrollIntoView({ block: 'center' }))
  await shot(gh, `${N()} 손님 글쓰기 · 첫 글 확인 안내 (휴대폰)`)
  step('운영실: 처리 시간 · CSV · 회원 메모 · 공지 예약 · 손님 첫 글 확인 · 휴대폰 메뉴')

  // ── 어둡게 대비: 글자와 바탕의 대비 (보통 글 4.5 · 큰 글 3) ──
  const contrast = (p) => p.evaluate(() => {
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
        if (cs.backgroundImage !== 'none') return null // 그림 · 그러데이션 바탕은 건너뛰어요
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
      const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05)
      const r = ratio(mix(fg, bg), bg)
      const size = parseFloat(cs.fontSize)
      const need = size >= 24 || (size >= 18.66 && Number(cs.fontWeight) >= 700) ? 3 : 4.5
      if (r < need) out.push(`${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : ''} "${el.textContent.trim().slice(0, 18)}" ${r.toFixed(2)} (기준 ${need})`)
    }
    return out
  })
  const low = new Map()
  for (const [phone, hash, who] of [[false, '#/feed', me], [false, `#/post/${qp}`, me], [false, '#/edu', me], [false, `#/course/${py.id}`, me], [false, `#/lesson/${py.lessons[1].id}`, me], [true, '#/me', me], [true, '#/settings', me], [true, '#/noti', me], [true, '#/study', me], [true, `#/meet/${mid}`, me], [false, '#/teach', owner], [true, '#/wrongs', me]]) {
    const p = await open({ phone, dark: true, who })
    await visit(p, hash, '#main')
    for (const x of await contrast(p)) low.set(x.replace(/ [\d.]+ \(기준.*$/, ''), `${hash} ${x}`)
    await p.context().close()
  }
  console.log(low.size ? `어둡게 대비 모자람 ${low.size}곳\n${[...low.values()].slice(0, 40).join('\n')}` : '어둡게 대비: 모자란 글자 없음')
  if (low.size) errs.push(`어둡게 대비가 모자란 글자 ${low.size}곳`)

  // ── 장이 많은 강(블록 30개 = 30장) · 휴대폰 320: 장 고르기 점이 한 줄 · 칸 24px 이상 · 지금 장이 줄 가운데 · 양 끝 흐림 (12-04 — 전에는 칸 4px · 막대 0px) ──
  const long = await owner('POST', '/api/lessons', { courseId: py.id, title: '장 서른 개', blocks: Array.from({ length: 30 }, (_, i) => ({ t: 'text', text: `${i + 1}장 설명이에요` })), open: true })
  const lp = await open({ phone: true, who: me, w: 320, h: 640 })
  await visit(lp, `m#/lesson/${long.id}`, '.ctrl')
  for (let i = 0; i < 15; i++) await lp.click('.ctrl .nb.pri')
  const dots = await lp.evaluate(() => {
    const d = document.querySelector('.ctrl .sdots'), a = [...d.querySelectorAll('a')], on = d.querySelector('.on'), dr = d.getBoundingClientRect(), or = on.getBoundingClientRect()
    return { k: a.indexOf(on) + 1, rows: new Set(a.map((x) => Math.round(x.getBoundingClientRect().top))).size, minW: Math.min(...a.map((x) => Math.round(x.getBoundingClientRect().width))), off: Math.round((or.left + or.right) / 2 - (dr.left + dr.right) / 2), more: d.dataset.more, h: Math.round(document.querySelector('.ctrl').getBoundingClientRect().height) }
  })
  must(dots.k === 16 && dots.rows === 1 && dots.minW >= 24 && Math.abs(dots.off) <= 1 && dots.more === 'lr' && dots.h <= 70, `장 서른 개 강의 점 줄이 한 줄 · 24px 이상 · 가운데가 아니에요 (${JSON.stringify(dots)})`)
  await shot(lp, `${N()} 강의 읽기 · 장 서른 개 점 줄 (휴대폰 320)`)
  await lp.context().close()
  step('강의 읽기: 장이 서른 개여도 점 줄은 한 줄 · 칸 24px 이상 · 지금 장이 가운데')

  // ── 키보드만으로 (12-04): 그린 뒤 덧붙인 단추도 Tab 으로 닿고 · 판 안에서 칩을 눌러도 초점이 남고 · 강의 쓰기 미리 보기 '다음'이 Enter 로 계속 넘어가요 ──
  const kp = await open({ who: me })
  for (const r of ['#/settings', '#/planner', '#/study']) {
    await visit(kp, r, '#main')
    const nokey = await kp.evaluate(() => [...document.querySelectorAll('.app :is(a, span, div, li)[data-act]:not([href]):not(.dim), .app :is(a, span, div, li)[data-sheet]:not([href])')].filter((el) => el.getClientRects().length && !el.hasAttribute('tabindex')).map((el) => el.dataset.act || el.dataset.sheet))
    must(!nokey.length, `${r}: Tab 으로 못 닿는 단추가 있어요 (${nokey.join(' · ')})`)
  }
  await visit(kp, '#/settings', '#main') // '떠나기' 판의 고르는 칩(글 남기기 · 모두 지우기)으로 — 고르기만 하고 닫아요
  await kp.click('.app [data-sheet="leave"]:visible')
  await kp.waitForSelector('#layer .sheet [data-act="pick"]')
  await kp.focus('#layer .sheet [data-act="pick"]')
  const pickKey = await kp.evaluate(() => document.activeElement.dataset.v)
  await kp.keyboard.press('Enter')
  await kp.waitForTimeout(200)
  must((await kp.evaluate(() => (document.activeElement.closest('#layer') ? document.activeElement.dataset.v : ''))) === pickKey, '판 안에서 칩을 Enter 로 누르면 초점이 사라져요')
  await kp.context().close()
  const kw = await open({ who: owner })
  await visit(kw, '#/admin', '#main')
  must((await kw.evaluate(() => [...document.querySelectorAll('.app :is(a, span, div, li)[data-act]:not([href]):not(.dim), .app :is(a, span, div, li)[data-sheet]:not([href])')].filter((el) => el.getClientRects().length && !el.hasAttribute('tabindex')).length)) === 0, '운영실 대시보드: Tab 으로 못 닿는 단추가 있어요')
  await visit(kw, `#/lecture/${py.id}/${py.lessons[1].id}`, '.lw .pprev .ctrl')
  await kw.focus('.lw .pprev .ctrl .nb.pri')
  for (let i = 0; i < 3; i++) { await kw.keyboard.press('Enter'); await kw.waitForTimeout(120) }
  must((await kw.textContent('.lw .pprev .tn')).trim() === '4 / 4' && (await kw.evaluate(() => document.activeElement.dataset.act)) === 'pvStep', `강의 쓰기 미리 보기: '다음'에서 Enter 세 번에 4 / 4 가 아니거나 초점이 사라져요 (${(await kw.textContent('.lw .pprev .tn')).trim()})`)
  await kw.context().close()
  step('키보드: 덧붙인 단추 Tab · 판 안 칩 초점 · 강의 쓰기 미리 보기 Enter')

  // ── 과목 열 가지 색 (12-04): '처음 하는 파이썬'의 과목을 하나씩 바꿔 가며 강의 머리 · 에듀 카드 · 완주 카드(꾸밈 셋)의 대비와 완주 카드 크기 · 색을 재요
  //    완주 카드 '과목 색'이 공부방 과목 막대(.subj · 높이 8px)와 클래스가 겹쳐 64px 로 접히고, 공부방 색표(SUBJ)를 써서 강의 색과 달랐어요
  const sp = await open({ who: me })
  await visit(sp, '#/edu', '#main')
  const pyAll = (await owner('GET', `/api/courses/${py.id}`)).lessons.map((l) => l.id)
  await sp.evaluate(([id, ids]) => { const r = JSON.parse(localStorage.getItem('mb-edu') || '{}'); r[id] = { ...(r[id] || {}), read: ids }; localStorage.setItem('mb-edu', JSON.stringify(r)) }, [py.id, pyAll])
  const pyInfo = (await owner('GET', `/api/courses/${py.id}/edit`)).course
  const subjLow = new Set()
  for (const subject of ['국어', '영어', '수학', '과학', '사회', '코딩', '그림', '음악', '운동', '기타']) {
    await owner('POST', '/api/courses', { id: py.id, title: pyInfo.title, subject, level: pyInfo.level, intro: pyInfo.intro || '' })
    await visit(sp, `#/course/${py.id}`, '.echd')
    const cc = await sp.evaluate(() => getComputedStyle(document.querySelector('.echd')).getPropertyValue('--cc').trim().toLowerCase())
    for (const x of await contrast(sp)) subjLow.add(`${subject} 강의 머리: ${x}`)
    await visit(sp, '#/edu', '.egrid')
    for (const x of await contrast(sp)) subjLow.add(`${subject} 에듀: ${x}`)
    for (const st of ['dark', 'light', 'subj']) {
      await visit(sp, `#/done/${py.id}`, '#fin')
      await sp.click(`[data-act="finStyle"][data-v="${st}"]`)
      await sp.waitForSelector(`#fin.f-${st}`)
      const f = await sp.$eval('#fin', (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), c: getComputedStyle(el).getPropertyValue('--fc2').trim().toLowerCase() } })
      must(f.w >= 280 && Math.abs(f.w - f.h) <= 1 && f.c === cc, `완주 카드 ${subject} ${st}: ${f.w}×${f.h} · 색 ${f.c} (강의 머리 ${cc})`)
      for (const x of await contrast(sp)) subjLow.add(`${subject} 완주 ${st}: ${x}`)
    }
  }
  await owner('POST', '/api/courses', { id: py.id, title: pyInfo.title, subject: pyInfo.subject, level: pyInfo.level, intro: pyInfo.intro || '' })
  must(!subjLow.size, `과목 색 위 글자 대비가 모자라요\n${[...subjLow].slice(0, 12).join('\n')}`)
  await shot(sp, `${N()} 완주 카드 · 과목 색 (PC)`)
  await sp.context().close()
  step('과목 열 가지: 강의 머리 · 에듀 카드 · 완주 카드(꾸밈 셋) 대비 · 완주 카드 네모 · 강의와 같은 색')

  // ── 옆으로 넘침: 여섯 가지 폭 ──
  const wide = []
  const pages = ['#/edu', `#/course/${py.id}`, `#/lesson/${py.lessons[1].id}`, '#/wrongs', '#/me', '#/settings', '#/noti', `#/post/${qp}`, `#/meet/${mid}`, '#/feed', '#/write', '#/search/수행평가', '#/room/all']
  for (const w of [360, 390, 768, 1024, 1280, 1440]) {
    const p = await open({ who: me, w, h: 860 })
    for (const h of pages) {
      await visit(p, h, '#main')
      const o = await wideOf(p)
      if (o) wide.push(`${w}px ${h}: ${o}`)
    }
    await p.context().close()
  }
  await br.close()
  // 오프라인 띠를 시험할 때 일부러 끊은 요청은 빼요
  for (let i = errs.length - 1; i >= 0; i--) if (/ERR_INTERNET_DISCONNECTED/.test(errs[i])) errs.splice(i, 1)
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
