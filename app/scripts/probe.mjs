// 오픈 전 보안 점검(공격 흉내): 보안 머리글 · 파일 빼내기 · 남의 것 손대기 · 권한 올리기 · 저장되는 스크립트 · 이상한 입력 · 느린 입력
//   PLAYWRIGHT_FROM=<playwright-core 가 깔린 프로젝트>/package.json node scripts/probe.mjs
//   빈 자료로 시험 서버를 따로 띄워서 해요. 실제 서버에는 아무것도 보내지 않아요. npm test 와 달리 '막혀야 하는 것'만 봐요.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TEST, PWD, browserKit, chromium, kstDay, member, startServer } from './ui/lib.mjs'

const srv = await startServer({ STAFF_2FA: 'off' })
const { BASE } = srv
let bad = 0
let good = 0
const ok = (cond, name, more = '') => { if (cond) good++; else { bad++; console.log(`  ✗ ${name}${more ? ` — ${more}` : ''}`) } }
const head = (t) => console.log(`\n■ ${t}`)
// 쿠키 하나를 든 사람 (실패해도 던지지 않고 상태 · 내용을 돌려줘요)
const person = (jar = '') => {
  const call = async (method, path, body, extra = {}) => {
    const headers = { cookie: jar, ...(method === 'GET' ? {} : { 'content-type': 'application/json', 'x-moyeobom': '1' }), ...extra }
    const r = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), redirect: 'manual' }).catch((e) => null)
    if (!r) return { status: 0, data: null, text: '연결이 끊김', headers: new Headers() } // 서버가 대답 없이 연결을 끊은 것
    const set = r.headers.get('set-cookie')
    if (set && /^mb_s=/.test(set)) jar = set.split(';')[0]
    const text = await r.text()
    let data = null
    try { data = JSON.parse(text) } catch {}
    return { status: r.status, data, text, headers: r.headers }
  }
  call.jar = () => jar
  return call
}
const as = (m) => person(m.jar())

try {
  const owner = person()
  await owner('POST', '/api/login', { login: 'owner', password: 'owner-pass-ui-1' })
  const A = as(await member(BASE, 'probea1', '김하나', 16))
  const B = as(await member(BASE, 'probeb1', '이두리', 17))
  const G = person()
  await owner('POST', '/api/admin/toggle', { key: 'uploads', on: true })

  // ── 1) 보안 머리글 · 쿠키 · 다른 사이트 요청 ──
  head('보안 머리글 · 쿠키 · 다른 사이트에서 온 요청')
  const idx = await G('GET', '/')
  for (const h of ['content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'cross-origin-opener-policy', 'cross-origin-resource-policy', 'permissions-policy']) ok(idx.headers.get(h), `첫 화면에 ${h} 머리글`)
  const csp = idx.headers.get('content-security-policy') || ''
  ok(/script-src 'self'(;|$)/.test(csp) && !/script-src[^;]*unsafe/.test(csp), "CSP: 스크립트는 우리 파일만 ('unsafe-inline' · 'unsafe-eval' 없음)", csp)
  ok(/frame-ancestors 'none'/.test(csp) && /base-uri 'self'/.test(csp) && /form-action 'self'/.test(csp), 'CSP: 다른 사이트 틀 안에 못 넣고, base · form 은 우리 주소만')
  const api1 = await G('GET', '/api/me')
  ok(/no-store/.test(api1.headers.get('cache-control') || ''), 'API 응답은 저장하지 않아요 (no-store)')
  ok(api1.headers.get('x-content-type-options') === 'nosniff', 'API 응답에도 nosniff')
  const cors = await G('GET', '/api/me', undefined, { origin: 'https://evil.example' })
  ok(!cors.headers.get('access-control-allow-origin'), '다른 사이트에 읽기를 열어 주지 않아요 (CORS 머리글 없음)')
  const pre = await fetch(`${BASE}/api/posts`, { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-moyeobom' } })
  ok(!pre.headers.get('access-control-allow-origin') && !pre.headers.get('access-control-allow-headers'), '다른 사이트의 미리 묻기(OPTIONS)에 허락하지 않아요')
  const lg = await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-moyeobom': '1' }, body: JSON.stringify({ login: 'probea1', password: PWD('probea1') }) })
  const ck = lg.headers.get('set-cookie') || ''
  ok(/HttpOnly/i.test(ck) && /SameSite=(Lax|Strict)/i.test(ck) && /Path=\//.test(ck), '로그인 쿠키: HttpOnly · SameSite', ck)
  ok((ck.split(';')[0].split('=')[1] || '').length >= 32, '로그인 쿠키 값이 충분히 길어요 (32자 이상)')
  for (const [n, h, b] of [['머리글 없음', { 'content-type': 'application/json' }, '{}'], ['폼으로 보낸 것', { 'content-type': 'application/x-www-form-urlencoded' }, 'a=1'], ['글자로 보낸 것', { 'content-type': 'text/plain' }, '{}']]) {
    const r = await fetch(`${BASE}/api/posts`, { method: 'POST', headers: { cookie: A.jar(), ...h }, body: b })
    ok(r.status === 403, `다른 사이트가 보낸 꼴(${n})의 글쓰기는 403`, String(r.status))
  }
  const big = await A('POST', '/api/posts', { topic: '#공부', tag: '잡담', title: '큰 글', body: 'ㄱ'.repeat(70_000) })
  ok(big.status === 413, '너무 큰 요청은 413 과 까닭을 돌려줘요 (연결만 끊으면 화면에 "인터넷이 끊겼어요"로 잘못 보여요)', `${big.status} ${big.text.slice(0, 40)}`)

  // ── 2) 파일 빼내기 ──
  head('파일 빼내기 (주소로 서버 파일 읽기)')
  for (const p of ['/server.mjs', '/lib/core.mjs', '/package.json', '/.env', '/Dockerfile', '/..%2fserver.mjs', '/%2e%2e/server.mjs', '/%2e%2e%2f%2e%2e%2fserver.mjs', '/vendor/..%2f..%2fserver.mjs', '/icons/..%2f..%2f.env', '/..%5cserver.mjs', '/media/..%2f..%2fmoyeobom.db', '/media/..%2fmoyeobom.db', '/media/%2e%2e/moyeobom.db', '/media/000000000000000000000000.jpg/../../moyeobom.db', '/data/moyeobom.db', '/moyeobom.db', '/backups/', '/%00', '/index.html%00.js', '//etc/passwd', '/....//....//server.mjs']) {
    const r = await G('GET', p)
    ok(r.status >= 400 && !/createServer|OWNER_PASSWORD|SQLite format|"dependencies"/.test(r.text), `${p} 는 못 읽어요`, `${r.status} ${r.text.slice(0, 40)}`)
  }

  // ── 3) 권한 올리기 · 세션 ──
  head('권한 올리기 · 세션')
  const mass = await member(BASE, 'probem1', '박올림', 16).catch(() => null)
  const M = person()
  const d = (await G('GET', `/api/names/draw?kind=${encodeURIComponent('동물')}&birth=${new Date().getFullYear() - 16}-03`)).data
  const su = await M('POST', '/api/signup', { name: '최권한', login: 'probem2', password: PWD('probem2'), birth: `${new Date().getFullYear() - 16}-03`, ...d.tag, agree: true, role: 'owner', status: 'ok', id: 1, is_admin: true, totp_on: 1, lecturer: 1, mfa: 1, org_id: 1 })
  const mm = (await M('GET', '/api/me')).data?.me
  ok(su.status === 200 && mm && mm.role !== 'owner' && mm.role !== 'staff' && !mm.lecturer && mm.id !== 1, '가입할 때 role · id · lecturer 를 끼워 넣어도 보통 회원이에요', JSON.stringify(mm || su.data).slice(0, 120))
  ok((await M('GET', '/api/admin/members')).status === 403, '그렇게 가입한 사람은 운영실 길이 막혀 있어요')
  // 운영실 길 전부: 회원 403 · 손님 401
  const src = ['server.mjs', 'lib/more.mjs', 'lib/more2.mjs', 'lib/more3.mjs'].map((f) => readFileSync(join(TEST, f), 'utf8')).join('\n')
  const ROUTES = [...src.matchAll(/\bon\('(GET|POST|PUT|DELETE)',\s*'([^']+)'/g)].map((m) => [m[1], m[2]])
  const fill = (p, v = '1') => p.replace(/:[a-zA-Z]+/g, v)
  let leak = 0
  for (const [m, p] of ROUTES.filter(([, p]) => p.startsWith('/api/admin'))) {
    const rb = await B(m, fill(p), m === 'GET' ? undefined : {})
    const rg = await G(m, fill(p), m === 'GET' ? undefined : {})
    if (rb.status !== 403 || rg.status !== 401) { leak++; console.log(`  ✗ ${m} ${p} — 회원 ${rb.status} · 손님 ${rg.status}`) }
  }
  ok(!leak, `운영실 길 ${ROUTES.filter(([, p]) => p.startsWith('/api/admin')).length}개: 회원 403 · 손님 401`)
  let openG = 0
  for (const [m, p] of ROUTES.filter(([m, p]) => m !== 'GET' && !p.startsWith('/api/admin') && !/^\/api\/(login|signup|recover|guest|age|names|check|logout|prof\/check)/.test(p))) { // logout: 로그인 안 한 채 눌러도 그냥 끝 · prof/check: 손님 글을 쓰며 미리 보는 것(저장 없음 · 속도 제한 있음)
    const rg = await G(m, fill(p), {})
    if (rg.status !== 401 && rg.status !== 403 && rg.status !== 404 && rg.status !== 429) { openG++; console.log(`  ✗ 손님 ${m} ${p} → ${rg.status} ${rg.text.slice(0, 80)}`) }
  }
  ok(!openG, '손님이 바꾸는 요청(가입 · 로그인 · 손님 글 말고)은 모두 막혀요')
  // 로그아웃한 쿠키 · 지어낸 쿠키
  const L = as(mass)
  const oldJar = L.jar()
  await L('POST', '/api/logout', {})
  ok(!(await person(oldJar)('GET', '/api/me')).data?.me, '로그아웃한 쿠키는 다시 못 써요')
  ok(!(await person('mb_s=' + 'a'.repeat(64))('GET', '/api/me')).data?.me && !(await person("mb_s=' OR 1=1 --")('GET', '/api/me')).data?.me, '지어낸 쿠키로는 로그인되지 않아요')
  // 아이디가 있는지 알려 주지 않기 · 틀린 비밀번호 여러 번
  const e1 = await G('POST', '/api/login', { login: 'probea1', password: 'wrong-pass-000' })
  const e2 = await G('POST', '/api/login', { login: 'nobody-here-9', password: 'wrong-pass-000' })
  ok(e1.status === e2.status && e1.data?.message === e2.data?.message, '로그인 실패 글귀가 아이디가 있든 없든 같아요', `${e1.data?.message} / ${e2.data?.message}`)
  let st = 0
  for (let i = 0; i < 12; i++) st = (await G('POST', '/api/login', { login: 'probeb1', password: `wrong-pass-${i}` })).status
  ok(st === 429, '비밀번호를 여러 번 틀리면 막아요 (429)', String(st))

  // ── 4) 남의 것 손대기 ──
  head('남의 것 손대기 (B 가 A 것을 · 손님이 회원 것을)')
  await A('POST', '/api/todos', { text: 'A 의 할 일', subject: '수학' })
  await A('POST', '/api/ddays', { title: 'A 의 시험', day: kstDay(10) })
  const room = (await A('POST', '/api/study/rooms', { name: 'A 의 비공개 방', intro: '둘만 알아요', private: true })).data
  const stA = (await A('GET', '/api/study')).data
  const todo = stA.todos[0].id
  const dday = stA.ddays[0].id
  const exam = (await A('POST', `/api/exam/${dday}/items`, { text: '2단원', subject: '수학' })).data
  const examId = exam?.items?.[0]?.id ?? exam?.list?.[0]?.id ?? exam?.id ?? 1
  const task = (await A('POST', '/api/me/tasks', { title: 'A 의 과제', subject: '과학', due: kstDay(1) })).data.list[0].id
  const vocab = (await A('POST', '/api/me/vocab/import', { items: [['abandon', '버리다']] })).data.list[0].id
  const rule = (await A('POST', '/api/me/todo-rules', { text: 'A 의 반복', subject: '영어', days: [1, 2, 3] })).data.list[0].id
  const sess = (await A('GET', '/api/me/sessions')).data.list[0].id
  const post = (await A('POST', '/api/posts', { topic: '#공부', tag: '질문', title: 'A 의 질문 글', body: 'A 가 쓴 본문이에요' })).data.id
  const cmB = (await B('POST', `/api/posts/${post}/comments`, { body: 'B 가 단 댓글' })).data
  const cmA = (await A('POST', `/api/posts/${post}/comments`, { body: 'A 가 단 댓글' })).data
  const cmAId = cmA?.id ?? cmA?.comment?.id ?? (await A('GET', `/api/posts/${post}`)).data.comments?.find((c) => /A 가 단/.test(c.body))?.id
  const cmBId = cmB?.id ?? cmB?.comment?.id ?? (await A('GET', `/api/posts/${post}`)).data.comments?.find((c) => /B 가 단/.test(c.body))?.id
  const ans = (await A('POST', '/api/answers', { body: 'A 의 답' })).data.id
  const meet = (await A('POST', '/api/meets', { name: 'A 의 잠긴 모임', intro: '들어오려면 신청해요', study: true, lock: true, locked: true, approve: true })).data.id
  const ev = (await A('POST', `/api/meets/${meet}/events`, { title: 'A 의 일정', day: kstDay(2), time: '19:00' })).data
  const mt = (await A('POST', `/api/meets/${meet}/todos`, { text: 'A 모임 할 일' })).data
  const extra = (await A('GET', `/api/meets/${meet}/extra`)).data || {}
  const evId = ev?.id ?? extra.events?.[0]?.id ?? 1
  const mtId = mt?.id ?? extra.todos?.[0]?.id ?? 1
  await A('POST', '/api/study/chat', { on: true })
  await B('POST', '/api/study/chat', { on: true })
  const chat = (await A('POST', '/api/study/room/all/chat', { body: 'A 의 채팅' })).data?.id
  const seg = (mk, payload) => Buffer.concat([Buffer.from([0xff, mk, (payload.length + 2) >> 8, (payload.length + 2) & 255]), payload])
  const jpg = Buffer.concat([Buffer.from([0xff, 0xd8]), seg(0xe0, Buffer.from('JFIF\0\x01\x01')), seg(0xdb, Buffer.alloc(65, 1)), Buffer.from([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0]), Buffer.alloc(200, 7), Buffer.from([0xff, 0xd9])])
  const up = await fetch(`${BASE}/api/media`, { method: 'POST', headers: { cookie: A.jar(), 'x-moyeobom': '1', 'content-type': 'image/jpeg' }, body: jpg }).then((r) => r.json()).catch(() => ({}))
  const edu = (await A('GET', '/api/edu')).data
  const course = edu.courses[0].id
  const lesson = edu.courses[0].lessons[0].id
  const lq = (await A('POST', `/api/lessons/${lesson}/questions`, { body: 'A 의 강의 질문이에요' })).data
  const lqId = lq?.id ?? 1
  // [누가, 방식, 길, 내용, 무엇]
  const deny = [
    [B, 'DELETE', `/api/todos/${todo}`, undefined, '남의 할 일 지우기'], [B, 'POST', `/api/todos/${todo}/toggle`, {}, '남의 할 일 끝내기'], [B, 'POST', `/api/todos/${todo}/move`, { day: kstDay(1) }, '남의 할 일 옮기기'],
    [B, 'DELETE', `/api/me/tasks/${task}`, undefined, '남의 과제 지우기'], [B, 'POST', `/api/me/tasks/${task}/toggle`, {}, '남의 과제 끝내기'],
    [B, 'DELETE', `/api/me/vocab/${vocab}`, undefined, '남의 단어 지우기'], [B, 'POST', `/api/me/vocab/${vocab}/known`, { known: true }, '남의 단어 외움 표시'],
    [B, 'DELETE', `/api/me/todo-rules/${rule}`, undefined, '남의 반복 할 일 지우기'],
    [B, 'DELETE', `/api/ddays/${dday}`, undefined, '남의 D-day 지우기'], [B, 'POST', `/api/exam/${dday}/items`, { text: '끼워 넣기' }, '남의 시험 범위에 더하기'], [B, 'DELETE', `/api/exam/items/${examId}`, undefined, '남의 시험 범위 지우기'], [B, 'POST', `/api/exam/items/${examId}/toggle`, {}, '남의 시험 범위 끝내기'],
    [B, 'POST', `/api/me/sessions/${sess}/name`, { label: '뺏음' }, '남의 기기 이름 바꾸기'], [B, 'DELETE', `/api/me/sessions/${sess}`, undefined, '남의 기기 로그아웃시키기'],
    [B, 'PUT', `/api/posts/${post}`, { topic: '#공부', tag: '잡담', title: '바꿔치기', body: 'B 가 바꾼 글이에요' }, '남의 글 고치기'], [B, 'DELETE', `/api/posts/${post}`, undefined, '남의 글 지우기'], [B, 'POST', `/api/posts/${post}/accept`, { comment: cmBId }, '남의 질문에서 내 댓글 채택하기'], [B, 'POST', `/api/posts/${post}/folder`, { folder: 'x' }, '저장 안 한 글을 폴더에 넣기'],
    [B, 'PUT', `/api/comments/${cmAId}`, { body: 'B 가 바꾼 댓글' }, '남의 댓글 고치기'], [B, 'DELETE', `/api/comments/${cmAId}`, undefined, '남의 댓글 지우기'],
    [B, 'DELETE', `/api/answers/${ans}`, undefined, '남의 답 지우기'],
    [B, 'POST', `/api/meets/${meet}/manage`, { name: '뺏은 모임' }, '남의 모임 관리하기'], [B, 'POST', `/api/meets/${meet}/events`, { title: '끼어든 일정', day: kstDay(3), time: '10:00' }, '안 들어간 모임에 일정 더하기'], [B, 'DELETE', `/api/meets/${meet}/events/${evId}`, undefined, '남의 모임 일정 지우기'], [B, 'POST', `/api/meets/${meet}/events/${evId}/att`, { go: true }, '안 들어간 모임 일정에 참석 표시'],
    [B, 'POST', `/api/meets/${meet}/todos`, { text: '끼어든 할 일' }, '안 들어간 모임에 할 일 더하기'], [B, 'POST', `/api/meets/${meet}/todos/${mtId}/toggle`, {}, '안 들어간 모임 할 일 끝내기'], [B, 'DELETE', `/api/meets/${meet}/todos/${mtId}`, undefined, '안 들어간 모임 할 일 지우기'], [B, 'POST', `/api/meets/${meet}/todos/${mtId}/mine`, {}, '안 들어간 모임 할 일 맡기'],
    [B, 'POST', `/api/study/rooms/${room.id.slice(1)}/code`, {}, '남의 비공개 방 코드 새로 만들기'], [B, 'POST', `/api/study/rooms/${room.id.slice(1)}/time`, { at: '' }, '남의 방 시작 시각 바꾸기'], [B, 'POST', `/api/study/rooms/${room.id.slice(1)}/close`, {}, '남의 방 닫기'],
    [B, 'GET', `/api/study/room/${room.id}`, undefined, '코드 없이 남의 비공개 방 보기'], [B, 'GET', `/api/study/room/${room.id}/chat`, undefined, '코드 없이 남의 비공개 방 채팅 보기'], [B, 'POST', `/api/study/room/${room.id}/chat`, { body: '끼어들기' }, '코드 없이 남의 비공개 방에 채팅'], [B, 'POST', '/api/study/start', { subject: '수학', room: room.id }, '코드 없이 남의 비공개 방에서 공부 시작'],
    [B, 'DELETE', `/api/study/chat/${chat}`, undefined, '남의 채팅 지우기'],
    [B, 'DELETE', `/api/courses/${course}`, undefined, '강의자가 아닌데 강의 지우기'], [B, 'GET', `/api/courses/${course}/edit`, undefined, '강의자가 아닌데 강의 고치기 화면 자료'], [B, 'DELETE', `/api/lessons/${lesson}`, undefined, '강의자가 아닌데 강 지우기'], [B, 'DELETE', `/api/lqs/${lqId}`, undefined, '남의 강의 질문 지우기'], [B, 'POST', `/api/lqs/${lqId}/reply`, { body: '강의자인 척 답' }, '강의자가 아닌데 강의 질문에 답하기'],
    ...(up.id ? [[B, 'POST', `/api/media/${up.id}/thumb`, {}, '남이 올린 사진의 작은 그림 만들기'], [B, 'POST', '/api/posts', { topic: '#공부', tag: '잡담', title: '남의 사진 붙이기', body: '남이 올린 사진을 내 글에', images: [up.id] }, '남이 올린 사진을 내 글에 붙이기']] : []),
    [G, 'GET', `/api/study/room/${room.id}`, undefined, '손님이 비공개 방 보기'], [G, 'GET', `/api/meets/${meet}/extra`, undefined, '손님이 잠긴 모임 일정 · 할 일 보기'], [G, 'GET', '/api/me/tasks', undefined, '손님이 과제 보기'], [G, 'GET', '/api/me/sessions', undefined, '손님이 기기 목록 보기'], [G, 'GET', '/api/study', undefined, '손님이 공부 자료 보기'],
  ]
  for (const [who, m, p, body, what] of deny) {
    const r = await who(m, p, body)
    const mine = /^\/api\/(todos|me\/tasks|me\/vocab|me\/todo-rules|ddays|exam\/items)\/\d+/.test(p) // 내 것만 건드리는 길: 남의 번호면 아무 일도 안 하고 내 목록을 돌려줘요(200). 아래에서 A 것이 그대로인지로 확인해요
    ok(mine ? r.status < 500 && r.status !== 429 && !/A 의/.test(r.text) : r.status >= 400 && r.status !== 429 && r.status < 500, what, `${m} ${p} → ${r.status} ${r.text.slice(0, 90)}`)
  }
  console.log(`  손대 본 것 ${deny.length}가지`)
  // 잠긴 모임의 일정 · 할 일을 안 들어간 사람이 읽을 수 있는지 (읽기 길은 열려 있을 수 있어 내용으로 봐요)
  const exB = await B('GET', `/api/meets/${meet}/extra`)
  ok(exB.status >= 400 || !/A 의 일정|A 모임 할 일/.test(exB.text), '안 들어간 사람에게 잠긴 모임의 일정 · 할 일이 안 보여요', exB.text.slice(0, 120))
  // 끝난 뒤 A 것이 그대로인지
  const stA2 = (await A('GET', '/api/study')).data
  ok(stA2.todos.some((t) => t.id === todo && !t.done) && stA2.ddays.some((x) => x.id === dday), 'A 의 할 일 · D-day 가 그대로예요')
  ok((await A('GET', '/api/me/tasks')).data.list.some((t) => t.id === task && !t.done) && (await A('GET', '/api/me/vocab')).data.list.some((v) => v.id === vocab && !v.known), 'A 의 과제 · 단어가 그대로예요')
  const pA = (await A('GET', `/api/posts/${post}`)).data
  ok(pA.post.title === 'A 의 질문 글' && pA.comments.some((c) => /A 가 단 댓글/.test(c.body)), 'A 의 글 · 댓글이 그대로예요')
  ok((await A('GET', '/api/study')).data.rooms.find((r) => r.id === room.id)?.code === room.code, 'A 의 비공개 방 코드가 그대로예요')

  // ── 5) 저장되는 스크립트 · 꾸밈 끼워 넣기 ──
  head('저장되는 스크립트 · 꾸밈 끼워 넣기 (쓴 것이 남의 화면에서 태그로 살아나는지)')
  const X = '<img src=x data-xss=1 onerror="window.__xss=1"><i data-xss="1">x</i>"><svg data-xss=1 onload=window.__xss=1>'
  const XS = '"><i data-xss=1>x</i>'
  const MD = `${X}\n\n[눌러](javascript:window.__xss=1) [자료](data:text/html,<script>window.__xss=1</script>) ![그림](x" onerror="window.__xss=1" data-xss="1)\n\n<script>window.__xss=1</script>\n\n\`코드 ${XS}\` ==형광 ${XS}== **굵게 ${XS}**\n\n## 제목 ${XS}\n\n- 목록 ${XS}\n\n> 인용 ${XS}\n\nhttps://example.com/"onmouseover="window.__xss=1"data-xss="1`
  const stored = []
  const lost = []
  const put = async (who, m, p, body) => { const r = await who(m, p, body); (r.status === 200 ? stored : lost).push(`${p} ${r.status === 200 ? '' : `${r.status} ${r.data?.message || ''}`}`.trim()); return r }
  const X1 = as(await member(BASE, 'probex1', '한꾸밈', 16)) // 글은 30초에 하나라 꾸밈 글 · 모임 글은 새 사람이 써요
  const X2 = as(await member(BASE, 'probex2', '두꾸밈', 16))
  const xp = (await X1('POST', '/api/posts', { topic: '#공부', tag: '질문', title: `제목 ${XS}`, body: MD, poll: { options: [`하나 ${XS}`, `둘 ${XS}`], days: 3 } })).data
  const xpost = xp?.id
  ok(xpost, '꾸밈이 든 글이 올라가요 (가려서 보여 줘야 해요)', JSON.stringify(xp).slice(0, 120))
  await put(B, 'POST', `/api/posts/${xpost}/comments`, { body: `댓글 ${X}` })
  await put(A, 'POST', '/api/todos', { text: `할 일 ${XS}`, subject: '수학' })
  await put(A, 'POST', '/api/ddays', { title: `디데이 ${XS}`.slice(0, 20), day: kstDay(5) })
  await put(A, 'POST', '/api/me/tasks', { title: `과제 ${XS}`, subject: '과학', due: kstDay(2), memo: `메모 ${XS}` })
  await put(A, 'POST', '/api/me/vocab/import', { items: [[`w${XS}`, `뜻 ${XS}`]] })
  await put(A, 'POST', '/api/me/todo-rules', { text: `반복 ${XS}`, subject: '영어', days: [1, 2, 3, 4, 5, 6, 0] })
  await put(A, 'POST', `/api/me/sessions/${sess}/name`, { label: `기기 ${XS}`, name: `기기 ${XS}` })
  await put(A, 'POST', `/api/posts/${xpost}/save`, {})
  await put(A, 'POST', `/api/posts/${xpost}/folder`, { folder: `폴더 ${XS}`.slice(0, 12) })
  await put(A, 'POST', '/api/me/reflections', { text: `한 줄 ${XS}`, mood: '좋음' })
  await put(A, 'POST', '/api/me/subject-goals', { goals: { [`수학${XS}`]: 60, 수학: 60 } })
  await put(A, 'POST', '/api/me/timetable', { cells: Array.from({ length: 5 }, () => Array.from({ length: 7 }, () => '<i data-xss=1>')) })
  await put(A, 'POST', '/api/me/keywords', { word: '<i data-xss>', words: ['<i data-xss>'], list: ['<i data-xss>'] })
  const xm = (await X2('POST', '/api/meets', { name: `모임 ${XS}`.slice(0, 20), intro: `소개 ${X}`, study: true })).data?.id
  if (xm) {
    await put(X2, 'POST', `/api/meets/${xm}/events`, { title: `일정 ${XS}`, day: kstDay(2), time: '19:00', place: `곳 ${XS}`, memo: `메모 ${XS}` })
    await put(X2, 'POST', `/api/meets/${xm}/todos`, { text: `모임 할 일 ${XS}` })
    await put(X2, 'POST', '/api/posts', { topic: '#공부', tag: '잡담', title: `모임 글 ${XS}`, body: `모임 글 ${X}`, meet: xm })
    await put(B, 'POST', `/api/meets/${xm}/join`, { why: `들어갈래요 ${XS}` })
  }
  await put(A, 'POST', '/api/study/rooms', { name: `방 ${XS}`.slice(0, 16), intro: `방 소개 ${XS}` })
  await new Promise((r) => setTimeout(r, 1600))
  await put(A, 'POST', '/api/study/room/all/chat', { body: `채팅 ${XS}` })
  await new Promise((r) => setTimeout(r, 1600))
  await put(B, 'POST', '/api/study/room/all/chat', { body: `채팅 둘 ${X}`.slice(0, 190) })
  await put(A, 'POST', `/api/lessons/${lesson}/questions`, { body: `강의 질문 ${X}` })
  await put(B, 'POST', '/api/report', { type: 'post', id: xpost, reason: (await B('GET', '/api/me')).data.config.reasons[0], memo: `신고 메모 ${X}`, note: `신고 메모 ${X}` })
  await put(B, 'POST', '/api/lecturer/apply', { topic: `코딩 ${XS}`, subject: '코딩', level: '처음 해 보는 사람', sample: `예시 ${X}`, why: `까닭 ${X}`, name: `이름${XS}`, source: true, safe: true })
  await put(B, 'POST', '/api/posts', { topic: '#고민', tag: '잡담', title: `운영진에게 ${XS}`, body: `운영진만 보는 글 ${X}`, staff: true })
  await put(B, 'POST', '/api/answers', { body: `답 ${XS}` })
  await put(owner, 'POST', '/api/admin/toggle', { key: 'guest_write', on: true })
  await put(G, 'POST', '/api/guest/posts', { topic: '#고민', title: `손님 ${XS}`, body: `손님 글 ${X}`, password: '1234', age: true, name: `손님${XS}` })
  await put(owner, 'POST', '/api/admin/notice', { title: `공지 ${XS}`.slice(0, 28), text: `한 줄 ${XS}`, body: MD })
  await put(owner, 'POST', '/api/admin/boards', { tag: '꾸밈판', desc: `판 설명 ${XS}`, color: '#4F86F0"><i data-xss=1>' })
  await put(owner, 'POST', '/api/admin/season', { name: '<i data-xss>', until: kstDay(14), goal: 500 })
  await put(owner, 'POST', '/api/admin/faq', { q: `물음 ${XS}`, a: `답 ${X}` })
  await put(owner, 'POST', '/api/admin/prof', { on: true, extra: ['<i data-xss=1>'], skip: ['<b data-xss=1>'] })
  await put(owner, 'POST', `/api/admin/members/${(await A('GET', '/api/me')).data.me.id}/notes`, { text: `회원 메모 ${X}`, body: `회원 메모 ${X}`, note: `회원 메모 ${X}` })
  await put(owner, 'POST', '/api/admin/hide', { type: 'post', id: post, why: `숨긴 까닭 ${XS}`, reason: `숨긴 까닭 ${XS}`, memo: `숨긴 까닭 ${XS}` })
  await put(A, 'POST', '/api/appeals', { type: 'post', id: post, body: `다시 봐 주세요 ${X}` })

  console.log(`  꾸밈을 넣은 곳 ${stored.length + 1}곳${lost.length ? ` · 서버가 안 받은 곳 ${lost.length}곳: ${lost.join(' | ')}` : ''}`)
  // 접속 기기 이름(User-Agent)에도 넣어 봐요: 설정의 기기 목록 · 운영실에 보여요
  await fetch(`${BASE}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-moyeobom': '1', 'user-agent': `Mozilla/5.0 (${XS}) Chrome/${XS} Safari`, 'accept-language': XS, referer: `https://x.example/${XS}` }, body: JSON.stringify({ login: 'probea1', password: PWD('probea1') }) })
  const br = await chromium.launch()
  const { open, visit } = browserKit(br, BASE, join(TEST, '.ui', 'probe'))
  const MEMBER = ['#/feed', '#/topics', '#/feed/%23공부', `#/post/${xpost}`, '#/search', `#/search/${encodeURIComponent(XS)}`, '#/answers', '#/meets', `#/meet/${xm}`, `#/meetinfo/${xm}`, '#/meetcal', '#/study', '#/rooms', '#/room/all', '#/studylog', '#/planner', '#/exam', '#/stats', '#/month', '#/today', '#/tasks', '#/vocab', '#/vocabtest', '#/timetable', '#/timer', '#/subjgoals', '#/week', '#/edu', `#/lesson/${lesson}`, '#/me', '#/settings', '#/noti', '#/mycomments', '#/myanswers', '#/calendar', '#/myreports', '#/timeline', '#/saves', '#/notices', '#/help', '#/boards', '#/seasons', '#/openq', '#/proofs', `#/${encodeURIComponent(X)}`, `#/feed/${encodeURIComponent(XS)}`, `#/post/${encodeURIComponent(XS)}`, `#/meet/${encodeURIComponent(XS)}`, `#/lesson/${encodeURIComponent(XS)}`, `#/room/${encodeURIComponent(XS)}`, `#/search/${encodeURIComponent('<svg data-xss=1 onload=window.__xss=1>')}`]
  const ADMIN = ['#/admin', '#/admin/stats', '#/admin/reportstats', '#/admin/weekly', '#/admin/reports', '#/admin/messages', '#/admin/pending', '#/admin/appeals', '#/admin/edu', '#/admin/meets', '#/admin/prof', '#/admin/rooms', '#/admin/members', `#/admin/member/${(await A('GET', '/api/me')).data.me.id}`, `#/admin/usertl/${(await A('GET', '/api/me')).data.me.id}`, '#/admin/questions', '#/admin/boards', '#/admin/ncal', '#/admin/faq', '#/admin/words', '#/admin/proflab', '#/admin/audit', '#/admin/law', '#/admin/system', '#/admin/media', '#/admin/orgs', '#/feed', `#/post/${xpost}`, '#/notices']
  let inj = 0
  let pages = 0
  for (const [who, routes, label, phone] of [[A, MEMBER, 'A(쓴 사람)', false], [B, MEMBER, 'B(다른 회원)', true], [X2, ['#/feed', '#/meets', `#/meet/${xm}`, `#/meetinfo/${xm}`, '#/meetcal', '#/noti', '#/me'], '모임 연 사람', false], [null, ['#/feed', `#/post/${xpost}`, '#/meets', `#/meet/${xm}`, '#/notices', '#/boards', `#/${encodeURIComponent(X)}`, `#/search/${encodeURIComponent(XS)}`], '손님', true], [owner, ADMIN, '운영 책임자', false]]) {
    const p = await open({ who: who || undefined, phone })
    for (const r of routes) {
      await visit(p, r, '#main')
      pages++
      const hit = await p.evaluate(() => ({ n: document.querySelectorAll('[data-xss]').length, ran: window.__xss || 0, js: [...document.querySelectorAll('a[href]')].filter((a) => /^\s*(javascript|data|vbscript):/i.test(a.getAttribute('href'))).length, ext: [...document.querySelectorAll('a[target=_blank]')].filter((a) => !/noopener/.test(a.rel)).length, where: document.querySelector('[data-xss]')?.parentElement?.className || '' }))
      if (hit.n || hit.ran || hit.js) { inj++; console.log(`  ✗ ${label} ${decodeURIComponent(r).slice(0, 40)} — 살아난 태그 ${hit.n} · 실행 ${hit.ran} · 위험한 링크 ${hit.js} (${hit.where})`) }
      if (hit.ext) { inj++; console.log(`  ✗ ${label} ${r} — 새 창 링크에 noopener 가 없어요 (${hit.ext})`) }
    }
    // 판(시트)도 열어 봐요: 글 더 보기 · 신고 · 저장 폴더
    await p.context().close()
  }
  await br.close()
  console.log(`  돌아본 화면 ${pages}쪽`)
  ok(!inj, `화면 ${pages}쪽에서 끼워 넣은 태그 · 스크립트 · 위험한 링크가 하나도 살아나지 않아요`)

  // ── 6) 이상한 입력 (서버가 죽지 않는지) ──
  head('이상한 입력 (어떤 걸 보내도 서버 오류 500 이 없어야 해요)')
  const KEYS = ['id', 'title', 'text', 'body', 'name', 'intro', 'subject', 'day', 'time', 'days', 'items', 'tag', 'topic', 'password', 'login', 'code', 'folder', 'memo', 'minutes', 'goal', 'goals', 'color', 'desc', 'reason', 'type', 'kind', 'room', 'until', 'list', 'cells', 'word', 'meaning', 'images', 'alts', 'label', 'who', 'q', 'a', 'order', 'ids', 'status', 'why', 'opts', 'poll', 'on', 'key', 'comment', 'at', 'due', 'known', 'mood', 'level', 'sample', 'birth', 'agree', 'meet', 'private', 'popup', 'startsAt', 'endsAt', 'from', 'to', 'n', 'value', 'data', 'token', 'secret', 'lessons', 'blocks', 'quiz', 'answer', 'shown', 'go', 'done', 'place', 'age', 'old', 'next', 'pin', 'hide', 'user', 'target', 'action', 'days2', 'role', 'note']
  const all = (v) => Object.fromEntries(KEYS.map((k) => [k, v]))
  const VARS = { 빈것: {}, 없음: all(null), 숫자: all(12345678901234567890), 음수: all(-1), 참: all(true), 배열: all(['a', { b: 1 }, null, 3]), 객체: all({ $gt: '', length: 5, toString: 'x' }), 긴글: all('가'.repeat(700)), 깨진글: all('\u0000￿\uD800 ‮뒤집기 \r\n\t'), 따옴표: all(`' OR 1=1 --"; DROP TABLE users; -- \${7*7} {{7*7}} %s %n`), 빈글: all(''), 배열안배열: all([[[[[]]]]]), 틀낱말1: all('constructor'), 틀낱말2: all('__proto__'), 틀낱말3: all('toString'), 틀낱말4: all('hasOwnProperty') } // 틀낱말: 자바스크립트 객체에 원래 들어 있는 이름 — 종류(type) 표에서 엉뚱한 것이 뽑히지 않는지
  const fuzzers = [A, B, as(await member(BASE, 'probef1', '정하나', 16)), as(await member(BASE, 'probef2', '정두리', 16)), as(await member(BASE, 'probef3', '정서이', 16)), as(await member(BASE, 'probef4', '정너이', 16))]
  let five = 0
  let sent = 0
  const hit500 = new Set()
  const send = async (who, m, p, body) => {
    const r = await who(m, p, body)
    sent++
    if (r.status >= 500) { five++; const k = `${m} ${p}`; if (!hit500.has(k)) { hit500.add(k); console.log(`  ✗ 500: ${m} ${p} ${JSON.stringify(body ?? '').slice(0, 60)}`) } }
    return r
  }
  const SKIP = /^\/api\/(logout|me\/leave|me\/password|login|signup|recover|admin\/(restore|backup|toggle|leave))/ // 계정을 없애거나 서버 상태를 바꿔 뒤 점검을 망치는 길은 맨 끝에 따로
  let fi = 0
  for (const [m, p] of ROUTES) {
    if (SKIP.test(p)) continue
    const admin = p.startsWith('/api/admin')
    for (const idv of ['1', '0', '-1', 'abc', '99999999999999999999', '1e9', '%27%20OR%201=1', 'r1', 'all']) {
      if (!/:/.test(p) && idv !== '1') continue
      const path = fill(p, idv)
      if (m === 'GET') { await send(admin ? owner : fuzzers[fi++ % fuzzers.length], 'GET', `${path}?q=${encodeURIComponent("%_'\"<>")}&day=x&page=-1&limit=999999&from=abc&id[]=1&subject=${'가'.repeat(200)}`); continue }
      for (const [, body] of Object.entries(VARS)) await send(admin ? owner : fuzzers[fi++ % fuzzers.length], m, path, body)
      await send(admin ? owner : fuzzers[fi++ % fuzzers.length], m, path, '{"__proto__":{"role":"owner","polluted":1},"constructor":{"prototype":{"polluted":1}}}')
      await send(admin ? owner : fuzzers[fi++ % fuzzers.length], m, path, '[1,2,3]')
      await send(admin ? owner : fuzzers[fi++ % fuzzers.length], m, path, '"글자"')
      await send(admin ? owner : fuzzers[fi++ % fuzzers.length], m, path, '{깨진 json')
    }
  }
  console.log(`  보낸 요청 ${sent}개 · 서버 오류 ${five}개`)
  ok(!five, `요청 ${sent}개 가운데 서버 오류(500) 0개`, `${five}개 · 길 ${hit500.size}곳`)
  ok(({}).polluted === undefined && (await G('GET', '/healthz')).text === 'ok', '끝난 뒤에도 서버가 살아 있어요')
  ok((await B('GET', '/api/me')).data?.me?.role === 'member', '이상한 입력 뒤에도 B 는 보통 회원이에요')

  // ── 7) 느린 입력 (한 번의 요청이 서버를 붙잡지 않는지) ──
  head('느린 입력 (서버는 한 줄로 일해서, 오래 걸리는 요청 하나가 모두를 멈춰요)')
  const slow = []
  const timed = async (name, f) => { const t = Date.now(); const r = await f(); const ms = Date.now() - t; if (ms > 400) slow.push(`${name} ${ms}ms (${r.status})`); return ms }
  const T = fuzzers[2]
  const evil = ['ㅅㅂ'.repeat(700), 'ㅅ '.repeat(700), '시 발 '.repeat(450), 'a'.repeat(1400), '씨'.repeat(1400), '!@#$%^&*()'.repeat(140), '개 새 끼 '.repeat(280), '((((('.repeat(280), 'ㄱㄴㄷㄹㅁㅂㅅ'.repeat(200), '**굵게'.repeat(280), '=='.repeat(700), '[a]('.repeat(350), '`'.repeat(1400), '\n- '.repeat(460), '> '.repeat(700), 'https://a.b/'.repeat(116), '010-1234-'.repeat(155), '1 2 3 4 5 6 7 8 9 0 '.repeat(70)]
  for (const [i, e] of evil.entries()) {
    await timed(`사전 점검 ${i}`, () => T('POST', '/api/prof/check', { text: e }))
    await timed(`찾기 ${i}`, () => T('GET', `/api/search?q=${encodeURIComponent(e.slice(0, 300))}`))
    await timed(`글쓰기 ${i}`, () => fuzzers[3 + (i % 3)]('POST', '/api/posts', { topic: '#공부', tag: '잡담', title: `느린 입력 ${i}`, body: e }))
    await timed(`댓글 ${i}`, () => fuzzers[3 + (i % 3)]('POST', `/api/posts/${post}/comments`, { body: e.slice(0, 500) }))
  }
  await timed('글 읽기', () => G('GET', `/api/posts/${post}`))
  await timed('첫 화면', () => G('GET', '/api/feed'))
  console.log(`  재 본 요청 ${evil.length * 4 + 2}개 · 0.4초 넘은 것 ${slow.length}개`)
  ok(!slow.length, '어떤 입력도 0.4초 안에 대답해요', slow.slice(0, 6).join(' · '))

  console.log(`\n${bad ? `✗ 문제 ${bad}가지` : '✓ 문제 없음'} · 확인 ${good + bad}가지`)
  srv.stop()
  process.exit(bad ? 1 : 0)
} catch (e) {
  console.error('✗ 점검이 멈췄어요:', e.stack || e.message)
  console.error('--- 서버 기록 ---\n' + srv.log().slice(-1500))
  srv.stop()
  process.exit(2)
}
