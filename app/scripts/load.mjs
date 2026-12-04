// 부하 시험: 회원 수천 명 · 운영진 4명 · 손님이 한꺼번에 쓰는 모습을 흉내 내고, 길마다 빠르기 · 오류 · 서버 CPU · 메모리를 재요
//   PLAYWRIGHT_FROM=<playwright-core 가 깔린 프로젝트>/package.json node scripts/load.mjs [옵션]
//     --members 2000   가입할 회원 수                      --guests 1000   몰림 시험에 더할 손님 수 (로그인 없이 읽기)
//     --steps 500,1000,2000,3000   동시 접속 단계           --hold 40       단계마다 버티는 시간(초)
//     --history 14     미리 채울 운영 날수 (0 이면 안 채움)   --no-ui         자료가 많은 화면 재기 빼기
//     --out <파일>     결과 JSON 저장                       --quick         작게 한 바퀴 (스크립트 점검용)
//   빈 자료로 시험 서버를 따로 띄워요 (127.0.0.1 · TRUST_PROXY=1 로 사람마다 다른 IP 를 흉내). 실제 서버(8084)에는 보내지 않아요.
//   check:ui 묶음에는 넣지 않아요 (15~25분 걸려요). 부하를 만드는 쪽과 서버가 같은 컴퓨터에서 돌아서, 실제 서버보다 조금 박하게 나와요.
import { spawn, execFile } from 'node:child_process'
import http from 'node:http'
import { gunzipSync } from 'node:zlib'
import { mkdtempSync, rmSync, statSync, readdirSync, existsSync, writeFileSync, readFileSync, openSync, closeSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { totp } from '../lib/core.mjs'

// ── 옵션 ──
const ARG = {}
for (let i = 2; i < process.argv.length; i++) if (process.argv[i].startsWith('--')) ARG[process.argv[i].slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[++i] : '1'
const QUICK = !!ARG.quick
const M = Number(ARG.members || (QUICK ? 60 : 2000))
const G = Number(ARG.guests || (QUICK ? 30 : 1000))
const STEPS = String(ARG.steps || (QUICK ? '30,90' : '500,1000,2000,3000')).split(',').map(Number)
const HOLD = Number(ARG.hold || (QUICK ? 8 : 40)) * 1000
const HIST = Number(ARG.history ?? (QUICK ? 2 : 14))
const UI = !ARG['no-ui']
// 동네 시험 (12-04): --town 'node scripts/ui/audit.mjs;;node scripts/ui/deep.mjs' 처럼 브라우저 점검을 ;; 로 이어 주면,
//   하루 활동 뒤 회원 · 손님 · 운영진이 계속 쓰는 동안 그 점검들을 BASE_URL 로 이 서버에 붙여 돌리고, 다 끝나면 몰림 단계로 가요
//   브라우저 점검이 운영 책임자로 로그인하도록 비밀번호는 owner-pass-ui-1 · 운영진 2단계 확인은 꺼요 · --staff 10 으로 운영진 수 · --live 로 계속 쓰는 회원 수
const TOWN = ARG.town ? String(ARG.town).split(';;').map((s) => s.trim()).filter(Boolean) : null
const STAFF_N = Number(ARG.staff || 3)
const LIVE = Number(ARG.live || M)

// ── 시험 서버 ──
const TEST = fileURLToPath(new URL('..', import.meta.url))
const PORT = 19500 + Math.floor(Math.random() * 400)
const BASE = `http://127.0.0.1:${PORT}`
const DATA = mkdtempSync(join(tmpdir(), 'moyeobom-load-'))
const OWNER_PW = TOWN ? 'owner-pass-ui-1' : 'owner-pass-load-1'
const ENV = { ...process.env, LISTEN_PORT: String(PORT), LISTEN_HOST: '127.0.0.1', DATA_DIR: DATA, SIGNUP_OPEN: '1', OWNER_LOGIN: 'owner', OWNER_PASSWORD: OWNER_PW, IP_KEY: 'load-check-key', TRUST_PROXY: '1', NODE_ENV: 'production', ...(TOWN ? { STAFF_2FA: 'off', CLUB_NAME: 'Team hatility', SOURCE_URL: 'https://github.com/hatility/Moyeobom' } : {}) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let srv = null
let srvLog = ''
let srvErrors = 0
async function boot() {
  const t0 = Date.now()
  // LOAD_NODE_ARGS='--cpu-prof --cpu-prof-dir=…' 처럼 서버에 Node 옵션을 줄 수 있어요 (어디서 CPU 를 쓰는지 잴 때)
  srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', ...String(process.env.LOAD_NODE_ARGS || '').split(' ').filter(Boolean), 'server.mjs'], { cwd: TEST, env: ENV, stdio: ['ignore', 'pipe', 'pipe'] })
  const onData = (d) => {
    const s = String(d)
    srvLog = (srvLog + s).slice(-150_000)
    srvErrors += (s.match(/\[모여봄\] (?:GET|POST|PUT|DELETE) /g) || []).length
  }
  srv.stdout.on('data', onData)
  srv.stderr.on('data', onData)
  for (let i = 0; i < 1200; i++) {
    try {
      if ((await fetch(`${BASE}/healthz`)).ok) return Date.now() - t0
    } catch {}
    await sleep(25)
  }
  throw new Error('시험 서버가 뜨지 않았어요\n' + srvLog.slice(-1500))
}
async function halt() {
  if (!srv) return
  const p = srv
  srv = null
  p.kill('SIGTERM')
  await new Promise((r) => {
    p.once('exit', r)
    setTimeout(r, 8000)
  })
}
process.on('exit', () => {
  try { srv?.kill('SIGKILL') } catch {}
  if (!ARG.keep) rmSync(DATA, { recursive: true, force: true })
})
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(130))
const UNCAUGHT = []
process.on('uncaughtException', (e) => UNCAUGHT.push(String(e?.code || e?.message || e).slice(0, 120)))

// ── 기록 ──
let PHASE = '준비'
const PH = new Map()
const phase = (name) => {
  PHASE = name
  if (!PH.has(name)) PH.set(name, { t0: Date.now(), t1: 0, n: 0, ms: [], codes: {}, routes: new Map(), lag: [], use: [] })
  console.log(`\n── ${name} ──`)
  return PH.get(name)
}
const endPhase = () => {
  const p = PH.get(PHASE)
  if (p && !p.t1) p.t1 = Date.now()
}
const bump = (o, k, n = 1) => (o[k] = (o[k] || 0) + n)
function rec(key, code, ms, bytes) {
  const p = PH.get(PHASE)
  if (!p) return
  p.n++
  p.ms.push(ms)
  bump(p.codes, code)
  let r = p.routes.get(key)
  if (!r) p.routes.set(key, (r = { n: 0, ms: [], bytes: 0, maxBytes: 0, codes: {} }))
  r.n++
  r.ms.push(ms)
  r.bytes += bytes
  r.maxBytes = Math.max(r.maxBytes, bytes)
  bump(r.codes, code)
}
const pct = (arr, q) => {
  if (!arr.length) return 0
  const s = Float64Array.from(arr).sort()
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}
const r0 = (x) => Math.round(x)
// 가장 큰 값: Math.max(...배열) 은 20만 개쯤부터 RangeError 라, 오래 도는 동네 단계(요청 수십만)에서 결과를 못 찍고 멈췄어요 (12-04)
const top = (arr) => arr.reduce((m, x) => (x > m ? x : m), 0)
const keyOf = (m, path) => `${m} ${path.split('?')[0].replace(/\/(?:\d+|[rm]\d+|[0-9a-f]{24})(?=\/|$)/g, '/:id')}`

// 서버 CPU · 메모리 (1초마다) · 이벤트 루프가 밀린 정도 (healthz 를 0.25초마다 불러 걸린 시간)
const USE = []
setInterval(() => {
  if (!srv?.pid) return
  execFile('ps', ['-o', 'rss=,%cpu=', '-p', String(srv.pid)], (e, out) => {
    if (e) return
    const [rss, cpu] = String(out).trim().split(/\s+/).map(Number)
    const x = { t: Date.now(), rss: rss / 1024, cpu }
    USE.push(x)
    PH.get(PHASE)?.use.push(x)
  })
}, 1000).unref()
let lagOn = true
;(async () => {
  while (lagOn) {
    const t0 = performance.now()
    try {
      const r = srv ? await send({ ip: '127.0.0.250', jar: '' }, 'GET', '/healthz') : null
      if (srv && r?.status === 200) PH.get(PHASE)?.lag.push(performance.now() - t0)
    } catch {}
    await sleep(250)
  }
})()

// ── 사람 · 요청 ──
const UA = { phone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1', pc: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0 Safari/537.36' }
const ipOf = (n, a) => `${a}.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}`
// 요청은 Node 기본 http 로 보내요: 내장 fetch(undici)는 연결이 수천 개일 때 부하를 만드는 쪽이 먼저 쓰러져요 (setTypeOfService EINVAL)
// 브라우저처럼 gzip 을 받고, 쉬던 연결이 서버 쪽에서 닫혀 있으면 한 번만 다시 보내요
const AGENT = new http.Agent({ keepAlive: true, maxSockets: Infinity, maxFreeSockets: 8192, keepAliveMsecs: 1000 })
const BASE_URL = new URL(BASE)
function send(p, method, path, body, tries = 2, idem = method === 'GET' ? '' : randomUUID()) {
  return new Promise((resolve) => {
    const payload = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))
    const headers = { 'x-forwarded-for': p.ip, 'user-agent': p.ua || UA.phone, 'accept-encoding': 'gzip' }
    if (p.jar) headers.cookie = p.jar
    if (method !== 'GET') Object.assign(headers, { 'content-type': Buffer.isBuffer(body) ? 'image/jpeg' : 'application/json', 'x-moyeobom': '1', 'x-idem': idem, 'content-length': payload ? payload.length : 0 })
    const req = http.request({ host: BASE_URL.hostname, port: BASE_URL.port, path, method, headers, agent: AGENT }, (res) => {
      const parts = []
      res.on('data', (c) => parts.push(c))
      res.on('error', () => resolve({ status: 0, code: 'conn' }))
      res.on('end', () => {
        let buf = Buffer.concat(parts)
        if (res.headers['content-encoding'] === 'gzip') try { buf = gunzipSync(buf) } catch {}
        resolve({ status: res.statusCode, code: res.statusCode, setCookie: res.headers['set-cookie'] || [], text: buf.toString('utf8') })
      })
    })
    req.setTimeout(20_000, () => req.destroy(Object.assign(new Error('timeout'), { code: 'LOAD_TIMEOUT' })))
    req.on('error', (e) => {
      if (tries > 0 && req.reusedSocket && /ECONNRESET|EPIPE/.test(e.code)) return resolve(send(p, method, path, body, tries - 1, idem))
      // 앱(public/app.js api())처럼: 끊기면 두 번까지 다시 (0.3~1초 · 그다음 1~2.5초 뒤) — 쓰기도 같은 표(x-idem)라 두 번 올라가지 않아요 · 다시 한 수는 결과에 따로 적어요
      if (tries > 0 && e.code !== 'LOAD_TIMEOUT') {
        bump(R.retried, `${method === 'GET' ? '읽기' : '쓰기'} ${e.code}`)
        return setTimeout(() => resolve(send(p, method, path, body, tries - 1, idem)), tries > 1 ? 300 + Math.random() * 700 : 1000 + Math.random() * 1500)
      }
      resolve({ status: 0, code: e.code === 'LOAD_TIMEOUT' ? 'timeout' : 'conn', why: e.code })
    })
    if (payload) req.write(payload)
    req.end()
  })
}
async function call(p, method, path, body) {
  const t0 = performance.now()
  const r = await send(p, method, path, body)
  const status = r.status
  const code = r.code
  const text = r.text || ''
  const set = (r.setCookie || []).find((c) => /^mb_s=[0-9a-f]{64}/.test(c))
  if (set) p.jar = set.split(';')[0]
  if (r.why) bump(R.connWhy, r.why)
  const ms = performance.now() - t0
  rec(keyOf(method, path), code, ms, text.length)
  if (process.env.LOAD_DEBUG && status >= 400 && new RegExp(process.env.LOAD_DEBUG).test(`${method} ${path}`)) console.log(`  [살펴보기] ${method} ${path} → ${status} ${text.slice(0, 160)}`) // LOAD_DEBUG='admin/target' 처럼 길을 주면 실패한 응답을 찍어요
  let data = null
  if (text && text[0] === '{') try { data = JSON.parse(text) } catch {}
  return { status, data, ms, code }
}
const rnd = (n) => Math.floor(Math.random() * n)
const pick = (a) => a[rnd(a.length)]
const chance = (x) => Math.random() < x
async function pool(items, n, fn) {
  let i = 0
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, async () => {
    while (i < items.length) {
      const k = i++
      await fn(items[k], k)
    }
  }))
}

// ── 글감 (시험용 가짜 글) ──
const SUR = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍']
const GIV = ['민준', '서연', '도윤', '하은', '시우', '지우', '주원', '서윤', '하준', '지민', '예준', '수아', '건우', '채원', '우진', '지아', '선우', '다은', '현우', '소율', '유준', '하린', '정우', '예린', '승우', '윤서', '지호', '아린', '준서', '시은']
const SUBJ = ['국어', '영어', '수학', '과학', '사회', '코딩', '기타']
const KINDS = ['공감', 'ㅋㅋ', '토닥', '도움', '궁금']
const MOODS = ['뿌듯', '좋음', '보통', '지침', '속상']
const TITLES = ['기말 수학 범위 어디까지예요?', '영어 단어 외우는 법 공유해요', '수행평가 발표 순서 어떻게 정해요?', '오늘 급식 진짜 맛있었다', '시험 끝나면 뭐 할 거예요?', '코딩 동아리 들어가고 싶어요', '과학 실험 보고서 쓰는 법', '공부 자극 사진 올려요', '새벽 공부 같이 할 사람', '노래 추천해 주세요', '체육대회 준비 중', '친구랑 싸웠는데 어떡하죠', '독서록 뭐 읽을까요', '이번 주 목표 세웠어요', '플래너 쓰는 법 알려 주세요', '모의고사 성적 올리는 법', '게임 추천 좀 해 주세요', '그림 연습 기록', '진로 고민이 많아요', '방학 계획 세우는 중']
const BODIES = ['이번에 범위가 너무 넓어서 걱정이에요. 다들 어떻게 공부하세요?', '하루에 30개씩 외우고 자기 전에 한 번 더 봐요. 생각보다 효과 있어요.', '발표 자료는 다 만들었는데 순서를 아직 못 정했어요.', '떡볶이 나와서 행복했어요 ㅋㅋ', '저는 밀린 웹툰 정주행할 거예요!', '프로그래밍 처음인데 파이썬부터 하면 될까요?', '결과 정리할 때 표로 만들면 깔끔해요.', '오늘 5시간 공부했어요. 다들 화이팅!', '같이 공부방 켜 둘 사람 구해요 밤 11시까지', '요즘 이 노래만 들어요 추천해요', '반 티 정하는 중인데 의견 주세요', '먼저 사과하는 게 좋을까요 아니면 기다릴까요', '짧고 재미있는 책 추천해 주세요', '이번 주에는 수학 문제집 한 권 끝내기!', '시간 단위로 쓰니까 덜 미루게 돼요', '오답 노트를 꾸준히 쓰는 게 제일 중요한 것 같아요']
const CMS_TXT = ['저도 그래요 ㅠㅠ', '좋은 정보 고마워요', '화이팅!', '저는 문제집 위주로 해요', '오 이거 좋네요', '저도 궁금했어요', '같이 해요!', '와 대단해요', 'ㅋㅋㅋㅋ 공감', '다음에 꼭 해 볼게요', '선생님께 여쭤보는 게 제일 빨라요', '저는 아침에 해요']
const PROF_TXT = ['아 존나 어렵다 진짜', '시험 범위 개많네 씨발', 'ㅅㅂ 오늘 수학 망했다']
const SEARCH = ['수학', '시험', '공부', '게임', '고민', '영어', '수행평가', '급식', '동아리', '노래', '플래너', '코딩']
const AGES = [14, 14, 15, 15, 15, 16, 16, 16, 16, 17, 17, 17, 17, 18, 18, 18, 19, 19, 20, 22] // 열에 하나는 만 20세 이상
const kst = (t = Date.now()) => new Date(t + 9 * 3_600_000)
const kstDay = (plus = 0, t = Date.now()) => kst(t + plus * 86_400_000).toISOString().slice(0, 10)
const YEAR = kst().getUTCFullYear()
function member(i) {
  const age = AGES[i % AGES.length]
  const kind = age >= 20 ? ['동물', '빵', '회사원'][i % 3] : i % 2 ? '빵' : '동물'
  return { i, kind: 'm', ip: ipOf(i + 1, 10), ua: i % 4 === 0 ? UA.pc : UA.phone, jar: '', login: `ld${String(i).padStart(5, '0')}`, pw: `pass-${(i * 7919) % 100003}-moyeo`, name: SUR[i % SUR.length] + GIV[Math.floor(i / SUR.length) % GIV.length], age, birth: `${YEAR - age - 1}-0${1 + (i % 9)}`, tagKind: kind }
}
const guest = (i) => ({ i, kind: 'g', ip: ipOf(i + 1, 172), ua: i % 3 ? UA.phone : UA.pc, jar: '' })

// ── 결과 모음 ──
const R = { connWhy: {}, retried: {}, members: M, guests: G, steps: STEPS, hold: HOLD / 1000, history: HIST, sign: { ok: 0, taken: 0, full: {}, switched: 0, firstFull: 0, fail: {} }, ops: {}, scenes: {}, ui: [], boot: {}, db: {}, notes: [] }
const opRec = (name, r) => {
  const o = (R.ops[name] ||= { n: 0, ok: 0, codes: {}, ms: [] })
  o.n++
  if (r.status >= 200 && r.status < 300) o.ok++
  bump(o.codes, r.code)
  o.ms.push(r.ms)
  return r
}

// ════════ 1) 가입 ════════
async function signup(p) {
  let kind = p.tagKind
  for (let t = 0; t < 6; t++) {
    const d = await call(p, 'GET', `/api/names/draw?kind=${encodeURIComponent(kind)}&birth=${p.birth}`)
    if (d.status === 503) {
      bump(R.sign.full, kind)
      if (!R.sign.firstFull) R.sign.firstFull = R.sign.ok + 1
      // 화면에서처럼 다른 종류를 골라 다시 뽑아요 (청소년은 동물 ↔ 빵, 성인은 회사원도)
      const next = kind === '동물' ? '빵' : kind === '빵' ? (p.age >= 20 ? '회사원' : '동물') : null
      if (!next || (p.triedKinds ||= new Set()).has(next)) break
      p.triedKinds.add(kind)
      kind = next
      R.sign.switched++
      continue
    }
    if (d.status !== 200) {
      bump(R.sign.fail, `뽑기 ${d.code} ${d.data?.error || ''}`.trim())
      return false
    }
    const r = await call(p, 'POST', '/api/signup', { name: p.name, login: p.login, password: p.pw, birth: p.birth, ...d.data.tag, agree: true })
    if (r.status === 200) {
      p.id = r.data.me.id
      p.tag = r.data.me.name
      R.sign.ok++
      return true
    }
    if (r.data?.error === 'tagtaken') {
      R.sign.taken++
      continue
    }
    bump(R.sign.fail, `가입 ${r.code} ${r.data?.error || ''}`.trim())
    return false
  }
  bump(R.sign.fail, '이름표 바닥 (동물 · 빵 모두)')
  return false
}

// ════════ 2) 2주 운영한 것처럼 자료 채우기 (서버를 끈 채 SQLite 에 바로) ════════
function seedHistory(days) {
  const db = new DatabaseSync(join(DATA, 'moyeobom.db'))
  db.exec('PRAGMA busy_timeout = 5000')
  const uids = db.prepare("SELECT id FROM users WHERE role = 'member' AND status = 'ok'").all().map((r) => r.id)
  const topics = ['#공부', '#게임', '#그림', '#음악', '#운동', '#고민', '#자유']
  const okTopics = new Set(db.prepare('SELECT DISTINCT topic FROM posts').all().map((r) => r.topic))
  const T = Date.now()
  const DAY = 86_400_000
  const span = days * DAY
  const at = () => T - 3_600_000 - rnd(span)
  const c = { posts: 0, comments: 0, reactions: 0, answers: 0, study: 0, notes: 0, chats: 0, todos: 0, saves: 0 }
  const insPost = db.prepare('INSERT INTO posts(user_id, topic, title, body, created_at, tag, views, prof_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)')
  const insCm = db.prepare('INSERT INTO comments(post_id, user_id, body, created_at, prof_at) VALUES(?, ?, ?, ?, ?)')
  const insRx = db.prepare('INSERT OR IGNORE INTO reactions(type, target, user_id, kind) VALUES(?, ?, ?, ?)')
  const insAns = db.prepare('INSERT OR IGNORE INTO answers(day, user_id, body, created_at, prof_at) VALUES(?, ?, ?, ?, ?)')
  const insStudy = db.prepare('INSERT INTO study(user_id, subject, room, started_at, ended_at, ping_at) VALUES(?, ?, ?, ?, ?, ?)')
  const insNote = db.prepare('INSERT INTO notes(user_id, kind, text, link, created_at, read) VALUES(?, ?, ?, ?, ?, ?)')
  const insChat = db.prepare('INSERT INTO chats(room, user_id, body, created_at, prof_at) VALUES(?, ?, ?, ?, ?)')
  const insTodo = db.prepare('INSERT INTO todos(user_id, day, text, subject, done) VALUES(?, ?, ?, ?, ?)')
  const insSave = db.prepare('INSERT OR IGNORE INTO saves(user_id, post_id, created_at) VALUES(?, ?, ?)')
  void okTopics
  db.exec('BEGIN')
  db.prepare("UPDATE users SET created_at = created_at - ? WHERE role = 'member' AND id % 7 = 0").run(40 * DAY) // 이름표 바꾸기는 가입 30일 뒤부터라, 일곱에 하나는 오래된 회원으로
  const posts = []
  const nPost = Math.round(uids.length * 0.25 * days)
  for (let k = 0; k < nPost; k++) {
    const t = at()
    const id = Number(insPost.run(pick(uids), pick(topics), pick(TITLES), pick(BODIES), t, pick(['잡담', '질문', '정보', '후기', '인증']), rnd(80), t).lastInsertRowid)
    posts.push([id, t])
    c.posts++
  }
  // 인기 글 하나: 댓글 300개 (긴 댓글 목록 화면을 재려고)
  const hot = posts[0]
  const cms = []
  for (const [pid, pt] of posts) {
    const n = pid === hot[0] ? 300 : rnd(11)
    for (let k = 0; k < n; k++) {
      const t = Math.min(T - 60_000, pt + rnd(3 * DAY))
      cms.push(Number(insCm.run(pid, pick(uids), pick(CMS_TXT), t, t).lastInsertRowid))
      c.comments++
    }
  }
  for (let k = 0; k < uids.length * 3.5 * days; k++) {
    const post = chance(0.6)
    insRx.run(post ? 'post' : 'comment', post ? pick(posts)[0] : pick(cms), pick(uids), pick(KINDS))
    c.reactions++
  }
  for (let d = 1; d <= days; d++) for (const u of uids) if (chance(0.5)) {
    insAns.run(kstDay(-d), u, pick(CMS_TXT), T - d * DAY, T - d * DAY)
    c.answers++
  }
  for (let d = 1; d <= days; d++) for (const u of uids) for (let k = 0; k < 2; k++) if (chance(0.7)) {
    const s = T - d * DAY + rnd(8) * 3_600_000
    const e = s + (20 + rnd(100)) * 60_000
    insStudy.run(u, pick(SUBJ), chance(0.6) ? 'all' : 'exam', s, e, e)
    c.study++
  }
  const heavy = uids[0] // 알림이 많이 쌓인 회원 (알림 화면을 재려고)
  for (let k = 0; k < uids.length * 2 * days; k++) {
    const u = k % 10 === 0 ? heavy : pick(uids)
    const t = at()
    insNote.run(u, pick(['comment', 'react', 'study', 'meet']), pick(['새 댓글이 달렸어요: "저도 그래요"', '내 글에 공감 스티커가 붙었어요', '같이 공부하던 친구가 응원을 보냈어요', '모임에 새 일정이 있어요']), `#/post/${pick(posts)[0]}`, t, chance(0.8) ? 1 : 0)
    c.notes++
  }
  for (let k = 0; k < uids.length * 5; k++) {
    const t = T - rnd(6 * DAY)
    insChat.run(chance(0.7) ? 'all' : 'exam', pick(uids), pick(CMS_TXT), t, t)
    c.chats++
  }
  for (let d = 0; d < days; d++) for (const u of uids) if (chance(0.6)) for (let k = 0; k < 2; k++) {
    insTodo.run(u, kstDay(-d), pick(['수학 문제집 3쪽', '영어 단어 30개', '과학 정리', '국어 문학 복습', '코딩 강의 1강']), pick(SUBJ), d ? 1 : 0)
    c.todos++
  }
  for (let k = 0; k < uids.length * 3; k++) {
    insSave.run(pick(uids), pick(posts)[0], at())
    c.saves++
  }
  db.exec('COMMIT')
  db.close()
  return { ...c, hotPost: hot[0], heavyUser: heavy, posts: posts.map((x) => x[0]) }
}

// ════════ 운영진 ════════
async function mfa(p) {
  if (TOWN) return // 동네 시험은 2단계 확인을 꺼요 (브라우저 점검이 운영 책임자로 바로 로그인)
  const s = await call(p, 'POST', '/api/admin/2fa/setup', { password: p.pw })
  if (!s.data?.secret) throw new Error(`2단계 확인 연결 실패 ${s.code} ${JSON.stringify(s.data)}`)
  const v = await call(p, 'POST', '/api/admin/2fa/verify', { code: totp(s.data.secret, Date.now()) })
  if (v.status !== 200) throw new Error(`2단계 확인 실패 ${v.code} ${JSON.stringify(v.data)}`)
}
let opsOn = false
async function opLoop(op, k, people) {
  while (opsOn) {
    const r = Math.random()
    const reports = async () => {
      const l = await call(op, 'GET', '/api/admin/reports')
      const list = l.data?.list || []
      if (!list.length) return
      if (chance(0.3) && list.length > 3) {
        const items = list.slice(0, Math.min(20, list.length)).map((x) => ({ type: x.type, id: x.target }))
        opRec('신고 한꺼번에 처리', await call(op, 'POST', '/api/admin/reports/bulk', { items, action: chance(0.5) ? 'hide' : 'dismiss', reason: '이용 규칙 위반' }))
      } else {
        const x = pick(list)
        await call(op, 'GET', `/api/admin/target/${x.type}/${x.target}`)
        opRec(chance(0.5) ? '신고 숨기기' : '신고 문제 없음', chance(0.5) ? await call(op, 'POST', '/api/admin/hide', { type: x.type, id: x.target, reason: '이용 규칙 위반' }) : await call(op, 'POST', '/api/admin/dismiss', { type: x.type, id: x.target }))
      }
    }
    try {
      if (r < 0.18) await call(op, 'GET', '/api/admin/summary')
      else if (r < 0.38) await reports()
      else if (r < 0.48) {
        const q = chance(0.5) ? '' : encodeURIComponent(pick(['고양이', '식빵', '느긋한', '요리하는', '토끼']))
        const l = await call(op, 'GET', `/api/admin/members?q=${q}${chance(0.3) ? '&filter=member' : ''}`)
        const u = pick(l.data?.list || [])
        if (u) {
          await call(op, 'GET', `/api/admin/members/${u.id}`)
          if (chance(0.4)) await call(op, 'GET', `/api/admin/members/${u.id}/timeline`)
        }
      } else if (r < 0.54) await call(op, 'GET', '/api/admin/overview?days=30')
      else if (r < 0.58) await call(op, 'GET', '/api/admin/reportstats')
      else if (r < 0.62) await call(op, 'GET', '/api/admin/audit')
      else if (r < 0.68) {
        const q = await call(op, 'GET', '/api/admin/prof/queue')
        const items = (q.data?.list || []).slice(0, 10).map((x) => ({ type: x.type, id: x.id }))
        if (items.length && chance(0.5)) opRec('사전이 가려 둔 것 넘기기', await call(op, 'POST', '/api/admin/prof/pass', { items }))
      } else if (r < 0.72) {
        const l = await call(op, 'GET', '/api/admin/meets')
        const w = (l.data?.list || []).find((m) => m.status === 'wait')
        if (w) opRec('잠긴 모임 허락', await call(op, 'POST', `/api/admin/meets/${w.id}`, { action: 'ok' }))
      } else if (r < 0.76) {
        const l = await call(op, 'GET', '/api/admin/edu')
        const a = (l.data?.apps || [])[0]
        if (a) opRec('강의자 인정', await call(op, 'POST', `/api/admin/edu/apps/${a.id}`, { ok: true }))
      } else if (r < 0.79) await call(op, 'GET', '/api/admin/rooms')
      else if (r < 0.82) await call(op, 'GET', '/api/admin/questions')
      else if (r < 0.85) await call(op, 'GET', '/api/admin/notices/all')
      else if (r < 0.88) await call(op, 'GET', '/api/admin/messages')
      else if (r < 0.9) await call(op, 'GET', '/api/admin/pending')
      else if (r < 0.92) await call(op, 'GET', '/api/admin/appeals')
      else if (r < 0.94) await call(op, 'GET', '/api/admin/media')
      else if (r < 0.96 && k === 0) await call(op, 'GET', '/api/admin/system')
      else if (r < 0.98 && k === 0) await call(op, 'GET', '/api/admin/stats.csv')
      else if (chance(0.5)) {
        const u = pick(people)
        if (u?.id) opRec('경고', await call(op, 'POST', '/api/admin/warn', { userId: u.id, reason: '도배 주의' }))
      }
    } catch (e) {
      R.notes.push(`운영진 ${k}: ${e.message}`)
    }
    await sleep(800 + rnd(2200))
  }
}

// ════════ 3) 하루 활동 ════════
const S = { posts: [], comments: [], meets: [], rooms: ['all', 'exam'], privRooms: [], lessons: [], reasons: [], topics: [] }
async function activity(people, owner, staff) {
  // 주제 · 신고 까닭 · 강의 (화면이 처음에 받는 것)
  const me = await call(people[0], 'GET', '/api/me')
  S.topics = (me.data?.config?.topics || []).map((t) => t[0]).filter(Boolean)
  S.reasons = me.data?.config?.reasons || ['광고 · 도배 · 그 밖에']
  const edu = await call(people[0], 'GET', '/api/edu')
  S.lessons = (edu.data?.courses || []).flatMap((c) => c.lessons.map((l) => l.id))
  const topics = S.topics.length ? S.topics : ['#공부']
  // 운영 책임자: 손님 글쓰기 켜기 · 시즌 · 특별 게시판 · 팝업 공지 · 자주 묻는 것 · 소속
  opRec('켜고 끄기 (손님 글쓰기)', await call(owner, 'POST', '/api/admin/toggle', { key: 'guest_write', on: true }))
  opRec('시즌 열기', await call(owner, 'POST', '/api/admin/season', { name: '기말 시즌', until: kstDay(14), goal: 50000 }))
  opRec('특별 게시판 열기', await call(owner, 'POST', '/api/admin/boards', { tag: '기말고사', desc: '시험 범위 · 공부법 · 응원 한마디', color: '#4F86F0' }))
  opRec('팝업 공지', await call(owner, 'POST', '/api/admin/notice', { title: '기말 시즌 시작', text: '기말 시즌이 시작됐어요 · 모두의 목표에 같이 쌓아요', body: '공부방에서 공부한 시간이 모두의 목표에 쌓여요.', popup: true }))
  opRec('자주 묻는 것 더하기', await call(owner, 'POST', '/api/admin/faq', { q: '이름표는 언제 바꿀 수 있어요?', a: '30일에 한 번 바꿀 수 있어요.' }))
  opRec('소속 만들기', await call(owner, 'POST', '/api/admin/orgs', { name: '3기 코딩 동아리' }))
  const org = (await call(owner, 'GET', '/api/admin/orgs')).data?.list?.[0]
  // a) 글 (회원 셋 중 하나 · 일부는 투표 · 욕설이 섞인 글 몇 개 · 힘든 글 몇 개)
  await pool(people.filter(() => chance(0.33)), 150, async (p, k) => {
    const prof = k % 60 === 0
    const body = prof ? pick(PROF_TXT) : pick(BODIES)
    const b = { topic: k % 25 === 0 ? '#기말고사' : pick(topics), tag: chance(0.2) ? '질문' : pick(['잡담', '정보', '후기']), title: pick(TITLES), body, ...(k % 20 === 0 ? { poll: { options: ['좋아요', '별로예요', '모르겠어요'], days: 3 } } : {}) }
    const r = await call(p, 'POST', '/api/posts', b)
    if (r.data?.id) S.posts.push(r.data.id)
  })
  // b) 댓글 · 공감 · 오늘의 질문 답 · 구독 · 저장 · 투표
  await pool(people, 150, async (p, k) => {
    if (chance(0.7)) for (let n = 0; n < 3; n++) {
      const id = pick(S.posts)
      const r = await call(p, 'POST', `/api/posts/${id}/comments`, { body: k % 80 === 0 && n === 0 ? pick(PROF_TXT) : pick(CMS_TXT) })
      if (r.data?.id) S.comments.push(r.data.id)
    }
    if (chance(0.8)) for (let n = 0; n < 5; n++) await call(p, 'POST', '/api/react', { type: 'post', id: pick(S.posts), kind: pick(KINDS) })
    if (chance(0.6)) await call(p, 'POST', '/api/answers', { body: pick(['시험 끝나면 늦잠!', '떡볶이요', '치킨 먹을래요', '여행 가고 싶어요', '밀린 드라마 보기']) })
    if (chance(0.3)) await call(p, 'POST', '/api/topics/sub', { topic: pick(topics), on: true })
    if (chance(0.25)) await call(p, 'POST', `/api/posts/${pick(S.posts)}/save`, {})
    if (chance(0.2)) {
      const post = await call(p, 'GET', `/api/posts/${pick(S.posts)}`)
      if (post.data?.poll && !post.data.poll.mine) await call(p, 'POST', `/api/posts/${post.data.post.id}/vote`, { choice: rnd(post.data.poll.options.length) })
    }
    if (org && k % 25 === 0) await call(p, 'POST', '/api/me/org', { code: org.code })
  })
  // c) 모임: 만들기(일부 잠긴 모임 · 공부방 있는 모임) → 들어가기 → 일정 · 할 일 · 모임 글
  await pool(people.slice(0, Math.max(3, Math.round(people.length * 0.07))), 100, async (p, k) => {
    const r = await call(p, 'POST', '/api/meets', { name: `${pick(['기말', '수학', '영어', '코딩', '그림', '밴드', '독서'])} 모임 ${k + 1}`, intro: '같이 공부하고 이야기해요', locked: k % 6 === 0, study: k % 2 === 0 })
    if (r.data?.id) S.meets.push({ id: r.data.id, leader: p, locked: k % 6 === 0, study: k % 2 === 0 })
  })
  await pool(people, 150, async (p) => {
    if (!chance(0.6) || !S.meets.length) return
    for (let n = 0; n < 2; n++) {
      const m = pick(S.meets)
      const r = await call(p, 'POST', `/api/meets/${m.id}/join`, {})
      if (r.data?.status === 'ok' && m.study) (p.meets ||= []).push(m.id)
    }
  })
  await pool(S.meets, 60, async (m) => {
    const L = m.leader
    await call(L, 'POST', `/api/meets/${m.id}/events`, { title: '모의고사 같이 풀기', day: kstDay(2), time: '19:00' })
    await call(L, 'POST', `/api/meets/${m.id}/todos`, { text: '교재 3단원 읽어 오기' })
    const r = await call(L, 'POST', '/api/posts', { meetId: m.id, tag: '잡담', title: '이번 주 모임 안내', body: '이번 주에는 3단원까지 같이 봐요' })
    if (r.data?.id) S.posts.push(r.data.id)
  })
  // d) 회원이 여는 공부방 (일부 비공개) · 공부 시작 · 채팅
  await pool(people.slice(0, Math.max(2, Math.round(people.length * 0.03))), 60, async (p, k) => {
    const r = await call(p, 'POST', '/api/study/rooms', { name: `${pick(['새벽', '밤샘', '기말', '조용한'])} 공부방 ${k + 1}`, intro: '같이 켜 두고 공부해요', private: k % 3 === 0 })
    if (r.data?.id) (k % 3 === 0 ? S.privRooms : S.rooms).push(k % 3 === 0 ? { id: r.data.id, code: r.data.code } : r.data.id)
  })
  await pool(people, 150, async (p) => {
    if (!chance(0.55)) return
    let room = 'all'
    const r = Math.random()
    if (r < 0.2) room = 'exam'
    else if (r < 0.35 && p.meets?.length) room = `m${pick(p.meets)}`
    else if (r < 0.5 && S.rooms.length > 2) room = pick(S.rooms.slice(2))
    else if (r < 0.58 && S.privRooms.length) {
      const pr = pick(S.privRooms)
      const j = await call(p, 'POST', '/api/study/rooms/join', { code: pr.code })
      if (j.status === 200) room = pr.id
    }
    const s = await call(p, 'POST', '/api/study/start', { subject: pick(SUBJ), room })
    if (s.status === 200) p.studying = room
    if (room === 'all' && chance(0.35)) {
      await call(p, 'POST', '/api/study/chat', { on: true })
      p.chat = true
      for (let n = 0; n < 2; n++) {
        await call(p, 'POST', '/api/study/room/all/chat', { body: pick(['같이 공부해요', '화이팅!', '오늘 목표 3시간', '수학 하는 중', '조금만 더 하자']) })
        await sleep(1600)
      }
    }
  })
  // e) 나만 보는 공부 도구 · 하루 끝 한 줄 · 신고
  await pool(people, 150, async (p, k) => {
    if (chance(0.5)) for (let n = 0; n < 2; n++) await call(p, 'POST', '/api/todos', { text: pick(['수학 문제집 3쪽', '영어 단어 30개', '과학 정리']), subject: pick(SUBJ) })
    if (chance(0.2)) await call(p, 'POST', '/api/ddays', { title: '기말고사', day: kstDay(10) })
    if (chance(0.2)) await call(p, 'POST', '/api/me/tasks', { title: '과학 실험 보고서', subject: '과학', due: kstDay(3), memo: '실험복' })
    if (chance(0.15)) await call(p, 'POST', '/api/me/vocab/import', { items: [['abandon', '버리다'], ['benefit', '이익'], ['consider', '생각하다'], ['determine', '결정하다'], ['efficient', '효율적인']] })
    if (chance(0.15)) await call(p, 'POST', '/api/me/reflections', { text: '오늘도 조금 해냈다', mood: pick(MOODS) })
    if (chance(0.1)) await call(p, 'POST', '/api/me/subject-goals', { goals: { 수학: 120, 영어: 90 } })
    if (chance(0.08)) await call(p, 'POST', '/api/me/timetable', { cells: Array.from({ length: 5 }, () => Array.from({ length: 7 }, () => pick(SUBJ))) })
    if (chance(0.1)) await call(p, 'POST', '/api/me/keywords', { word: pick(['수행평가', '기말', '코딩']) })
    if (chance(0.12)) {
      const cm = chance(0.5) && S.comments.length
      await call(p, 'POST', '/api/report', { type: cm ? 'comment' : 'post', id: cm ? pick(S.comments) : pick(S.posts), reason: pick(S.reasons) })
    }
    if (k < 10) await call(p, 'POST', '/api/lecturer/apply', { topic: `${pick(['분수', '영어 문법', '파이썬', '그림'])} 처음 배우기 ${k}`, level: '처음 해 보는 사람', sample: '처음 배우는 사람도 따라 할 수 있게 하나씩 설명해요.', source: true, safe: true })
    if (chance(0.05) && S.lessons.length) await call(p, 'POST', `/api/lessons/${pick(S.lessons)}/questions`, { body: '이 부분이 잘 이해가 안 돼요. 다시 설명해 주실 수 있나요?' })
    await call(p, 'GET', '/api/notes')
    if (chance(0.5)) await call(p, 'POST', '/api/notes/read', {})
  })
  // 같은 글에 신고 셋 (저절로 숨겨지는지)
  const target = pick(S.posts)
  for (const p of people.slice(-3)) await call(p, 'POST', '/api/report', { type: 'post', id: target, reason: pick(S.reasons) })
  // f) 손님 글 (가입 없이)
  await pool(Array.from({ length: Math.min(60, G) }, (_, i) => guest(50_000 + i)), 30, async (g) => {
    await call(g, 'POST', '/api/guest/posts', { topic: pick(topics), title: '지나가다 질문 하나', body: '이 사이트는 누구나 읽을 수 있나요?', password: '1234', age: true })
  })
  // g) 운영진 4명이 손을 맞춰야 하는 일: 쉬게 하기(요청 → 다른 운영진 확인) · 수사기관 요청(적기 → 다른 운영진 확인)
  const bad = pick(people.slice(10))
  const act = opRec('쉬게 하기 요청', await call(staff[0], 'POST', '/api/admin/actions', { userId: bad.id, kind: 'suspend', days: 1, reason: '도배' }))
  if (act.data?.id) opRec('쉬게 하기 확인 (다른 운영진)', await call(staff[1], 'POST', `/api/admin/actions/${act.data.id}/confirm`, {}))
  const lw = opRec('수사기관 요청 적기', await call(staff[2], 'POST', '/api/admin/law', { agency: '하남경찰서', docNo: '제2026-777호', receivedOn: kstDay(0), kind: '법원 영장 (압수 · 수색)', scope: '글 한 개의 쓴 시각 · IP', target: `글 #${pick(S.posts)}` }))
  if (lw.data?.id) opRec('수사기관 요청 확인 (다른 운영진)', await call(owner, 'POST', `/api/admin/law/${lw.data.id}`, { do: 'ok' }))
}

// ════════ 3-2) 구석구석 (--town): 하루 활동이 안 쓰는 기능까지 회원 · 손님 · 강의자 · 운영진이 실제처럼 써요 (12-04) ════════
// 시험 사진: 브라우저 캔버스로 만든 8×8 진짜 JPG (315바이트) — 예전 손으로 짠 JPG 는 그림 크기 정보(SOF)가 없어 화면에서 깨진 그림으로 보였어요 (12-04)
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAdEAABAgcAAAAAAAAAAAAAAAAAERYmMlNmg5Lw/8QAFQEBAQAAAAAAAAAAAAAAAAAABQb/xAAZEQACAwEAAAAAAAAAAAAAAAAAEQECEiH/2gAMAwEAAhEDEQA/ALyKH5bWKlvPyAAhL30uJDsQj//Z', 'base64')
async function corners(people, owner, staff) {
  const some = (n, from = people) => [...from].sort(() => Math.random() - 0.5).slice(0, n)
  const fresh = people.slice(Math.min(200, people.length >> 1)) // 하루 활동에서 방 · 모임을 연 적 없는 회원
  // 글은 30초에 하나씩이라, 방금 글을 쓴 회원이면 30초 기다렸다가 한 번 더 (화면에서 다시 누르듯)
  const post = async (p, b) => {
    const r = await call(p, 'POST', '/api/posts', b)
    return r.status === 429 ? (await sleep(31_000), call(p, 'POST', '/api/posts', b)) : r
  }
  const topics = S.topics.length ? S.topics : ['#공부']
  const [s1, s2, s3, s4] = [staff[0], staff[1], staff[2], staff[3] || owner]
  const login = (p) => {
    p.jar = ''
    return call(p, 'POST', '/api/login', { login: p.login, password: p.pw })
  }
  // a) 계정: 떼어 둔 회원 여덟 (기기 이름 · 다른 기기 로그아웃 · 비밀번호 · 복구 코드 · 내려받기 · 로그아웃 · 2단계 확인 · 탈퇴)
  const [a0, a1, a2, a3, a4, a5, a6, a7] = people.splice(-8)
  const sl = await call(a0, 'GET', '/api/me/sessions')
  if (sl.data?.list?.[0]) await call(a0, 'POST', `/api/me/sessions/${sl.data.list[0].id}/name`, { name: '내 휴대폰' })
  await call(a0, 'POST', '/api/me/sessions/out', { others: true })
  if ((await call(a1, 'POST', '/api/me/password', { current: a1.pw, password: `${a1.pw}-new` })).status === 200) a1.pw += '-new'
  const rc = await call(a2, 'POST', '/api/me/recovery', { password: a2.pw })
  if (rc.data?.recovery && (await call({ ...a2, jar: '' }, 'POST', '/api/recover', { login: a2.login, code: rc.data.recovery, password: `${a2.pw}-re` })).status === 200) {
    a2.pw += '-re'
    await login(a2)
  }
  await call(a3, 'GET', '/api/me/export')
  await call(a4, 'POST', '/api/logout', {})
  await login(a4)
  const tf = await call(a5, 'POST', '/api/me/2fa/setup', { password: a5.pw })
  if (tf.data?.secret) {
    await call(a5, 'POST', '/api/me/2fa/on', { code: totp(tf.data.secret, Date.now()) })
    await call(a5, 'POST', '/api/me/2fa/off', { password: a5.pw })
  }
  await call(a6, 'POST', '/api/me/leave', { password: a6.pw, keep: false })
  await call(a7, 'POST', '/api/me/leave', { password: a7.pw, keep: true })
  for (const p of people.filter((x) => x.id % 7 === 0).slice(0, 6)) {
    const d = await call(p, 'GET', `/api/me/name/draw?kind=${encodeURIComponent(p.age >= 20 ? '회사원' : '동물')}`)
    if (d.data?.tag) await call(p, 'POST', '/api/me/name', d.data.tag)
  }
  // b) 글 · 댓글: 질문 글 → 답 → 도움 된 답 고르기 · 글 · 댓글 고치기 · 지우기 · 저장 폴더 · 투표 · 오늘의 질문 · 차단 · 미리 낱말 확인
  const qs = []
  await pool(some(40), 20, async (p) => {
    const r = await post(p, { topic: pick(topics), tag: '질문', title: '이 문제 어떻게 풀어요?', body: '이차방정식 근의 공식 유도가 헷갈려요' })
    if (r.data?.id) qs.push({ id: r.data.id, by: p })
  })
  await pool(qs, 20, async (q) => {
    const helpers = some(4).filter((x) => x !== q.by).slice(0, 3)
    const cms = []
    for (const h of helpers) {
      const c = await call(h, 'POST', `/api/posts/${q.id}/comments`, { body: pick(['완전제곱식으로 바꿔 보면 보여요', '교과서 예제 3번이랑 같아요', '저도 궁금했어요']) })
      if (c.data?.id) cms.push({ id: c.data.id, by: h })
    }
    if (cms[0]) await call(q.by, 'POST', `/api/posts/${q.id}/accept`, { commentId: cms[0].id })
    if (cms[1]) await call(cms[1].by, 'PUT', `/api/comments/${cms[1].id}`, { body: '완전제곱식으로 바꾸면 근의 공식이 나와요 (고침)' })
    if (cms[2] && chance(0.5)) await call(cms[2].by, 'DELETE', `/api/comments/${cms[2].id}`)
    await call(q.by, 'PUT', `/api/posts/${q.id}`, { topic: pick(topics), title: '이 문제 어떻게 풀어요? (해결)', body: '답 고마워요! 완전제곱식으로 풀었어요' })
    const sv = helpers[0]
    if (sv) {
      await call(sv, 'POST', `/api/posts/${q.id}/save`, {})
      await call(sv, 'POST', `/api/posts/${q.id}/folder`, { folder: '기말 수학' })
      await call(sv, 'GET', '/api/me/saves')
      if (chance(0.3)) await call(sv, 'DELETE', `/api/posts/${q.id}/save`)
    }
    S.posts.push(q.id)
  })
  for (const q of qs.slice(-4)) await call(q.by, 'DELETE', `/api/posts/${q.id}`)
  const pollBy = pick(people)
  const poll = await post(pollBy, { topic: pick(topics), tag: '잡담', title: '기말 끝나고 뭐 할래요?', body: '골라 주세요', poll: { options: ['잠', '게임', '여행'], days: 3 } })
  if (poll.data?.id) await pool(some(60).filter((p) => p !== pollBy), 20, (p) => call(p, 'POST', `/api/posts/${poll.data.id}/vote`, { choice: rnd(3) }))
  await pool(some(40), 20, async (p) => {
    await call(p, 'POST', '/api/answers', { body: pick(['시험 끝나면 늦잠!', '떡볶이요', '여행 가고 싶어요']) })
    const mine = (await call(p, 'GET', '/api/me/answers')).data?.list?.[0]
    if (mine?.id && chance(0.3)) await call(p, 'DELETE', `/api/answers/${mine.id}`)
    if (chance(0.3)) await call(p, 'POST', '/api/questions/suggest', { text: pick(['가장 좋아하는 급식 반찬은?', '요즘 듣는 노래는?', '시험 끝나고 제일 하고 싶은 것은?']) })
    for (const path of ['/api/questions/open', '/api/topics', '/api/me/comments', '/api/me/stats', '/api/me/accepted', '/api/me/reports', '/api/me/events', '/api/me/month', '/api/me/keywords', '/api/me/reflections', '/api/me/vocab', '/api/me/timetable', '/api/me/subject-goals', '/api/me/todo-rules', '/api/staff', '/api/seasons', '/api/boards', '/api/status', '/api/faq', '/api/notices', '/api/edu/tracks', '/api/study/stats', '/api/blocks']) if (chance(0.5)) await call(p, 'GET', path)
    await call(p, 'POST', '/api/prof/check', { text: chance(0.3) ? pick(PROF_TXT) : pick(BODIES) })
  })
  await pool(some(10), 10, async (p) => {
    const other = pick(people.filter((x) => x !== p))
    await call(p, 'POST', '/api/block', { userId: other.id })
    await call(p, 'GET', '/api/blocks')
    if (chance(0.5)) await call(p, 'DELETE', `/api/block/${other.id}`)
  })
  // c) 공부방: 시작 → 응원 → 채팅 지우기 → 멈추기 · 하루 기록 지우기 · 비공개 방(코드 바꾸기 · 시간 정하기 · 들어가기 · 나가기 · 닫기) · 운영진이 방 닫기
  const st = some(20)
  for (const p of st) await call(p, 'POST', '/api/study/start', { subject: pick(SUBJ), room: 'all' })
  await pool(st, 10, async (p, k) => {
    await call(p, 'POST', '/api/study/cheer', { room: 'all', to: st[(k + 1) % st.length].id, kind: pick(['힘내요', '같이 해요', '대단해요', '쉬엄쉬엄']) })
    await call(p, 'POST', '/api/study/chat', { on: true })
    const c = await call(p, 'POST', '/api/study/room/all/chat', { body: '잠깐 쉬었다 올게요' })
    if (c.data?.id && chance(0.5)) await call(p, 'DELETE', `/api/study/chat/${c.data.id}`)
  })
  for (const p of st.slice(0, 10)) await call(p, 'POST', '/api/study/stop', {})
  for (const p of st.slice(10)) p.studying = 'all'
  for (const p of st.slice(0, 3)) await call(p, 'POST', '/api/study/clear', { day: kstDay(-1) })
  const [host, ...roomies] = some(4, fresh)
  const pr = await call(host, 'POST', '/api/study/rooms', { name: '구석구석 비공개 방', intro: '셋이 모이면 채팅이 열려요', private: true })
  if (pr.data?.id) {
    const rid = String(pr.data.id).slice(1)
    const code = (await call(host, 'POST', `/api/study/rooms/${rid}/code`, {})).data?.code || pr.data.code
    await call(host, 'POST', `/api/study/rooms/${rid}/time`, { at: `${kstDay(1)}T19:00` })
    for (const g of roomies) await call(g, 'POST', '/api/study/rooms/join', { code })
    await call(roomies[0], 'POST', `/api/study/rooms/${rid}/leave`, {})
    await call(host, 'POST', `/api/study/rooms/${rid}/close`, {})
  }
  const pub = await call(some(1, fresh.filter((x) => x !== host && !roomies.includes(x)))[0], 'POST', '/api/study/rooms', { name: '같이 공부해요 방', intro: '아무나 와요', private: false })
  if (pub.data?.id) opRec('운영진이 회원 방 닫기', await call(s1, 'POST', `/api/admin/rooms/${String(pub.data.id).slice(1)}/close`, { reason: '방 소개가 이용 규칙에 맞지 않아요' }))
  // d) 나만 보는 도구: 할 일(끝 · 옮기기 · 지우기) · D-day 시험 범위 · 하루 목표 · 과제 · 단어 · 반복 할 일 · 하루 끝 한 줄 · 에듀 기록 · 소속 보이기
  await pool(some(40), 20, async (p) => {
    const td = (await call(p, 'POST', '/api/todos', { text: '영어 단어 30개', subject: '영어' })).data?.todos?.at?.(-1)
    if (td) {
      await call(p, 'POST', `/api/todos/${td.id}/toggle`, {})
      await call(p, 'POST', `/api/todos/${td.id}/move`, { day: kstDay(2) })
      if (chance(0.5)) await call(p, 'DELETE', `/api/todos/${td.id}`)
    }
    await call(p, 'POST', '/api/ddays', { title: '기말고사', day: kstDay(12) })
    const dd = (await call(p, 'GET', '/api/exam')).data?.ddays?.[0]
    if (dd) {
      const it = (await call(p, 'POST', `/api/exam/${dd.id}/items`, { text: '2단원 방정식', subject: '수학' })).data?.ddays?.find((x) => x.id === dd.id)?.items?.at?.(-1)
      if (it) {
        await call(p, 'POST', `/api/exam/items/${it.id}/toggle`, {})
        if (chance(0.5)) await call(p, 'DELETE', `/api/exam/items/${it.id}`)
      }
      if (chance(0.3)) await call(p, 'DELETE', `/api/ddays/${dd.id}`)
    }
    await call(p, 'POST', '/api/me/goal', { day: pick([60, 120, 180, 240]) })
    const tk = (await call(p, 'POST', '/api/me/tasks', { title: '수행평가 발표 자료', subject: '사회', due: kstDay(4) })).data?.list?.[0]
    if (tk) {
      await call(p, 'POST', `/api/me/tasks/${tk.id}/toggle`, {})
      if (chance(0.4)) await call(p, 'DELETE', `/api/me/tasks/${tk.id}`)
    }
    const vc = (await call(p, 'POST', '/api/me/vocab', { word: pick(['abandon', 'benefit', 'consider', 'determine']), meaning: pick(['버리다', '이익', '생각하다', '결정하다']) })).data?.list?.[0]
    if (vc) {
      await call(p, 'POST', `/api/me/vocab/${vc.id}/known`, {})
      if (chance(0.3)) await call(p, 'DELETE', `/api/me/vocab/${vc.id}`)
    }
    const rule = (await call(p, 'POST', '/api/me/todo-rules', { text: '영어 단어 30개', subject: '영어', days: [rnd(7), rnd(7)] })).data?.list?.[0]
    await call(p, 'POST', '/api/me/todo-rules/fill', {})
    if (rule && chance(0.4)) await call(p, 'DELETE', `/api/me/todo-rules/${rule.id}`)
    await call(p, 'POST', '/api/me/reflections', { text: '오늘도 조금 해냈다', mood: pick(MOODS) })
    if (chance(0.3)) await call(p, 'DELETE', `/api/me/reflections/${kstDay(0)}`)
    if (chance(0.3)) {
      await call(p, 'POST', '/api/me/edu-sync', { data: { edu: { 1: { read: [1, 2] } } } })
      await call(p, 'GET', '/api/me/edu-sync')
      if (chance(0.5)) await call(p, 'DELETE', '/api/me/edu-sync')
    }
  })
  for (const p of people.filter((x) => x.i % 25 === 0).slice(0, 6)) {
    await call(p, 'POST', '/api/me/org/show', { shown: chance(0.5) })
    if (chance(0.4)) await call(p, 'DELETE', '/api/me/org')
  }
  // e) 모임: 잠긴 모임 들여보내기 · 일정 갈게요 · 할 일 맡기 · 끝 · 지우기 · 일정 지우기 · 모임 나가기
  const leaderOf = new Map(S.meets.map((m) => [m.id, m]))
  await pool(S.meets.slice(0, 30), 10, async (m) => {
    const L = m.leader
    const v = await call(L, 'GET', `/api/meets/${m.id}`)
    for (const w of (v.data?.waiting || []).slice(0, 3)) await call(L, 'POST', `/api/meets/${m.id}/manage`, { action: 'approve', userId: w.id })
    const ev = await call(L, 'POST', `/api/meets/${m.id}/events`, { title: '오답 풀이 같이 하기', day: kstDay(3), time: '20:00' })
    const eid = ev.data?.id || (await call(L, 'GET', `/api/meets/${m.id}`)).data?.events?.at?.(-1)?.id
    const td = await call(L, 'POST', `/api/meets/${m.id}/todos`, { text: '단어 시험지 만들기' })
    const tid = td.data?.id || td.data?.todos?.at?.(-1)?.id || td.data?.list?.at?.(-1)?.id
    const mates = people.filter((p) => p.meets?.includes(m.id)).slice(0, 3)
    for (const p of mates) {
      if (eid) await call(p, 'POST', `/api/meets/${m.id}/events/${eid}/att`, {})
      await call(p, 'GET', `/api/meets/${m.id}/extra`)
    }
    if (tid && mates[0]) {
      await call(mates[0], 'POST', `/api/meets/${m.id}/todos/${tid}/mine`, {})
      await call(mates[0], 'POST', `/api/meets/${m.id}/todos/${tid}/toggle`, {})
    }
    if (tid && chance(0.4)) await call(L, 'DELETE', `/api/meets/${m.id}/todos/${tid}`)
    if (eid && chance(0.3)) await call(L, 'DELETE', `/api/meets/${m.id}/events/${eid}`)
    if (mates[2] && chance(0.5)) await call(mates[2], 'POST', `/api/meets/${m.id}/leave`, {})
  })
  void leaderOf
  // f) 사진: 사진 올리기 켜기 → 회원이 사진 · 작은 판을 올려 글에 붙여요 → 운영진이 하나 잠가요
  opRec('켜고 끄기 (사진 올리기)', await call(owner, 'POST', '/api/admin/toggle', { key: 'uploads', on: true }))
  const shots = []
  await pool(some(10), 5, async (p) => {
    const up = await call(p, 'POST', '/api/media', JPG)
    if (!up.data?.id) return
    await call(p, 'POST', `/api/media/${up.data.id}/thumb`, JPG)
    const r = await post(p, { topic: pick(topics), tag: '인증', title: '오늘 공부 인증', body: '책상 사진 올려요', images: [up.data.id], imageAlts: { [up.data.id]: '책상 위 문제집' } })
    if (r.data?.id) shots.push(up.data.id)
  })
  if (shots[0]) opRec('사진 잠그기', await call(s2, 'POST', `/api/admin/media/${shots[0]}/lock`, {}))
  // g) 손님: 글 · 댓글 · 고치기 · 지워 달라기 → 운영진이 도배 손님 IP 막기
  const gs = Array.from({ length: 8 }, (_, i) => guest(60_000 + i))
  let gcm = null
  await pool(gs, 8, async (g, k) => {
    const gp = await call(g, 'POST', '/api/guest/posts', { topic: pick(topics), title: '손님이 묻는 것', body: '가입 안 해도 글 쓸 수 있나요?', password: '1234', age: true })
    if (!gp.data?.id) return
    const gc = await call(g, 'POST', '/api/guest/comments', { postId: gp.data.id, body: '제가 쓴 글이에요', password: '5678', age: true })
    if (gc.data?.id) gcm = gc.data.id
    await call(g, 'PUT', `/api/guest/posts/${gp.data.id}`, { password: '1234', topic: pick(topics), title: '손님이 묻는 것 (고침)', body: '고쳤어요' })
    if (k % 3 === 0) await call(g, 'POST', '/api/guest/delete', { type: 'post', id: gp.data.id, password: '1234' })
  })
  if (gcm) opRec('손님 IP 막기', await call(s3, 'POST', '/api/admin/ipban', { type: 'comment', id: gcm, days: 1, reason: '도배' }))
  // h) 강의자: 신청 다 받아 주기 → 강의 · 차시 만들기 → 수강생 질문 → 답 · 지우기 · 실명 보이기 · 대시보드 → 하나는 거두기
  const apps = (await call(owner, 'GET', '/api/admin/edu')).data?.apps || []
  for (const a of apps) opRec('강의자 인정', await call(owner, 'POST', `/api/admin/edu/apps/${a.id}`, { ok: true }))
  const lecs = []
  for (const p of people.slice(0, 12)) if ((await call(p, 'GET', '/api/me')).data?.me?.lecturer) lecs.push(p)
  for (const [k, L] of lecs.slice(0, 4).entries()) {
    const cr = await call(L, 'POST', '/api/courses', { title: `${pick(['분수', '영어 문법', '파이썬', '그림'])} 처음 배우기`, subject: pick(['수학', '영어', '코딩', '기타']), level: '처음 해 보는 사람' })
    if (!cr.data?.id) continue
    const ls = await call(L, 'POST', '/api/lessons', { courseId: cr.data.id, title: '1강 시작하기', blocks: [{ t: 'text', text: '처음 배우는 사람도 따라 할 수 있게 하나씩 설명해요.' }], open: true })
    await call(L, 'GET', `/api/courses/${cr.data.id}/edit`)
    await call(L, 'GET', '/api/edu/dash')
    await call(pick(people), 'GET', `/api/courses/${cr.data.id}`)
    await call(pick(people), 'GET', `/api/edu/teacher/${L.id}`)
    if (ls.data?.id) {
      S.lessons.push(ls.data.id)
      const asker = pick(people.slice(20))
      const lq = await call(asker, 'POST', `/api/lessons/${ls.data.id}/questions`, { body: '예제 2번이 왜 그렇게 되는지 모르겠어요' })
      if (lq.data?.id) {
        await call(L, 'POST', `/api/lqs/${lq.data.id}/reply`, { body: '분모를 먼저 같게 만들어서 그래요' })
        if (k === 0) await call(asker, 'DELETE', `/api/lqs/${lq.data.id}`)
      }
      if (k === 1) await call(L, 'DELETE', `/api/lessons/${ls.data.id}`)
    }
    if (k === 2) await call(L, 'DELETE', `/api/courses/${cr.data.id}`)
    await call(L, 'POST', '/api/lecturer/name', { on: true })
  }
  if (lecs[3]) opRec('강의자 인정 거두기', await call(s1, 'POST', '/api/admin/edu/revoke', { userId: lecs[3].id, reason: '강의 안내를 지키지 않았어요' }))
  opRec('강의 질문 켜기', await call(owner, 'POST', '/api/admin/edu/questions', { on: true }))
  // i) 운영진 열 명이 운영실 구석구석: 신고 대상 보기 · 숨기기 · 되돌리기 · 문제 없음 · 걸린 글 괜찮음 · 운영진에게만 보낸 글 끝내기 · 도움 연결 ·
  //    쉬게 하기 요청 → 취소 · 풀기 · 메모 · 이름표 다시 뽑기 · 낱말 규칙 · IP 보기(요청 → 다른 운영진 확인 → 보기) · 고정 · 다시 봐 달라 받기 · 소속 끄기 · 질문 예약 ·
  //    공부 소리 목록 · 공지 고치기 · 지우기 · 문서 주소 · 백업 내려받기 · 욕설 사전 · 게시판 · 점검 안내 · 처리 문구 · 코스 · 질문 묶음 · 실시간 · 위험 신호 · 비상 스위치
  const victims = some(12)
  const vp = []
  for (const v of victims.slice(0, 6)) {
    const r = await post(v, { topic: pick(topics), tag: '잡담', title: '오늘 있었던 일', body: '그냥 적어 봐요' })
    if (r.data?.id) vp.push({ id: r.data.id, by: v })
  }
  for (const [k, x] of vp.entries()) {
    const op = staff[k % staff.length]
    await call(op, 'GET', `/api/admin/target/post/${x.id}`)
    opRec('숨기기', await call(op, 'POST', '/api/admin/hide', { type: 'post', id: x.id, reason: '이용 규칙 위반' }))
    if (k % 3 === 0) opRec('되돌리기', await call(staff[(k + 1) % staff.length], 'POST', '/api/admin/restore', { type: 'post', id: x.id, reason: '다시 보니 괜찮아요' }))
    else if (k % 3 === 1) opRec('문제 없음', await call(staff[(k + 1) % staff.length], 'POST', '/api/admin/dismiss', { type: 'post', id: x.id }))
    else await call(x.by, 'POST', '/api/appeals', { type: 'post', id: x.id, body: '공부 이야기라 다시 봐 주세요' })
  }
  for (const a of ((await call(s2, 'GET', '/api/admin/appeals')).data?.list || []).filter((x) => x.status === 'open').slice(0, 3)) opRec('다시 봐 달라 받기', await call(s2, 'POST', `/api/admin/appeals/${a.id}`, { ok: chance(0.5) }))
  opRec('걸린 글 괜찮음', await call(s3, 'POST', '/api/admin/flag-ok', { id: pick(S.posts) }))
  await post(victims[6], { topic: '#고민', title: '운영진에게만', body: '조용히 말하고 싶어요', mode: 'staff' })
  const msg = (await call(s4, 'GET', '/api/admin/messages')).data?.list?.[0]
  if (msg) opRec('운영진에게만 온 글 끝내기', await call(s4, 'POST', `/api/admin/messages/${msg.id}/done`, {}))
  opRec('도움 연결', await call(s1, 'POST', '/api/admin/help', { userId: victims[7].id }))
  const ac = await call(s2, 'POST', '/api/admin/actions', { userId: victims[8].id, kind: 'suspend', days: 1, reason: '도배' })
  if (ac.data?.id) opRec('쉬게 하기 요청 취소', await call(s2, 'POST', `/api/admin/actions/${ac.data.id}/cancel`, {}))
  const ac2 = await call(s3, 'POST', '/api/admin/actions', { userId: victims[9].id, kind: 'suspend', days: 1, reason: '도배' })
  if (ac2.data?.id) {
    await call(s4, 'POST', `/api/admin/actions/${ac2.data.id}/confirm`, {})
    opRec('쉬게 한 것 풀기', await call(owner, 'POST', '/api/admin/lift', { userId: victims[9].id }))
  }
  const nn = await call(s1, 'POST', `/api/admin/members/${victims[10].id}/notes`, { text: '응원 스티커를 자주 보냄 · 지켜보기' })
  const nid = nn.data?.id || (await call(owner, 'GET', `/api/admin/members/${victims[10].id}`)).data?.notes?.[0]?.id
  await call(s2, 'GET', `/api/admin/members/${victims[10].id}/facts`)
  if (nid) opRec('운영진 메모 지우기', await call(owner, 'DELETE', `/api/admin/staff-notes/${nid}`))
  opRec('이름표 다시 뽑기', await call(s3, 'POST', `/api/admin/members/${victims[11].id}/rename`, {}))
  opRec('운영진 OTP 지우기', await call(owner, 'POST', `/api/admin/members/${s4.id || s1.id}/2fa`, {}))
  const gr = await call(owner, 'GET', '/api/admin/groom')
  opRec('낱말 규칙 고치기', await call(owner, 'POST', '/api/admin/groom', { off: [], extra: ['번호 줘', '사진 교환'] }))
  await call(owner, 'POST', '/api/admin/groom/test', { text: '너 몇 살이야? 번호 줘' })
  void gr
  await call(owner, 'GET', '/api/admin/2fa')
  await call(s1, 'GET', '/api/admin/law')
  const ip = await call(s1, 'POST', '/api/admin/ip', { type: 'post', id: pick(S.posts), reason: '같은 사람이 도배하는지 확인' })
  if (ip.data?.id) {
    opRec('IP 보기 확인 (다른 운영진)', await call(s2, 'POST', `/api/admin/ip/${ip.data.id}/approve`, {}))
    opRec('IP 보기', await call(s1, 'GET', `/api/admin/ip/${ip.data.id}`))
  }
  const pin = pick(S.posts)
  opRec('공지 고정', await call(s4, 'POST', '/api/admin/pin', { id: pin, on: true }))
  await call(s4, 'POST', '/api/admin/pin', { id: pin, on: false })
  const org = (await call(owner, 'GET', '/api/admin/orgs')).data?.list?.[0]
  if (org) {
    opRec('소속 끄기', await call(owner, 'POST', `/api/admin/orgs/${org.id}`, { active: false }))
    await call(owner, 'POST', `/api/admin/orgs/${org.id}`, { active: true })
  }
  const aq = await call(owner, 'GET', '/api/admin/questions')
  const sg = aq.data?.suggestions?.[0]
  if (sg) opRec('제안 질문 예약', await call(owner, 'POST', `/api/admin/questions/suggest/${sg.id}`, { action: 'day', day: kstDay(2) }))
  opRec('오늘의 질문 정하기', await call(owner, 'POST', '/api/admin/questions', { day: kstDay(3), text: '이번 주에 제일 뿌듯했던 일은?' }))
  opRec('공부 소리 목록', await call(owner, 'POST', '/api/admin/ytlist', { text: 'https://www.youtube.com/watch?v=rFZHOHl-L8A | 로파이 | Lofi Girl\nhttps://youtu.be/N0snMcR6aaA | 피아노 | Lofi Girl' }))
  const nt = await call(owner, 'POST', '/api/admin/notice', { title: '구석구석 공지', text: '고쳐 볼 공지예요', body: '본문', popup: false })
  const notices = (await call(owner, 'GET', '/api/admin/notices')).data?.list || []
  const ntId = nt.data?.id || notices[0]?.id
  if (ntId) {
    opRec('공지 고치기', await call(owner, 'PUT', `/api/admin/notice/${ntId}`, { title: '구석구석 공지 (고침)', text: '고친 공지예요', body: '고친 본문', popup: false }))
    opRec('공지 하나 지우기', await call(owner, 'DELETE', `/api/admin/notice/${ntId}`))
  }
  opRec('문서 주소 (비우기)', await call(owner, 'POST', '/api/admin/docs', { terms: '', privacy: '' }))
  const bk = await call(owner, 'POST', '/api/admin/backup', {})
  const bname = bk.data?.name || (await call(owner, 'GET', '/api/admin/system')).data?.backups?.[0]?.name
  if (bname) opRec('백업 내려받기', await call(owner, 'GET', `/api/admin/backups/${encodeURIComponent(bname)}`))
  await call(owner, 'GET', '/api/admin/prof')
  opRec('욕설 사전 고치기', await call(owner, 'POST', '/api/admin/prof', { on: true, extra: ['바보멍청이'], skip: [] }))
  await call(owner, 'POST', '/api/admin/prof/test', { text: '바보멍청이 그리고 씨발' })
  await call(s1, 'POST', '/api/admin/prof/lab', { text: '아 존나 어렵다\n시험 범위 개많네\n오늘 날씨 좋다' })
  const pq = ((await call(s2, 'GET', '/api/admin/prof/queue')).data?.list || []).slice(0, 4)
  if (pq.length > 1) {
    opRec('사전이 가려 둔 것 넘기기', await call(s2, 'POST', '/api/admin/prof/pass', { items: pq.slice(0, 2).map((x) => ({ type: x.type, id: x.id })) }))
    opRec('사전이 가려 둔 것 숨기기', await call(s2, 'POST', '/api/admin/prof/hide', { items: pq.slice(2).map((x) => ({ type: x.type, id: x.id })), reason: '욕설이나 심한 말이 있어요' }))
  }
  const bds = (await call(owner, 'GET', '/api/admin/boards')).data?.list || []
  if (bds[0]) opRec('게시판 끝 날짜', await call(owner, 'POST', `/api/admin/boards/${bds[0].id}`, { action: 'until', until: `${kstDay(20)}T23:00` }))
  const stx = await call(owner, 'POST', '/api/admin/status', { kind: 'plan', text: '서버 점검으로 잠시 멈춰요' })
  const sid = stx.data?.id || (await call(pick(people), 'GET', '/api/status')).data?.list?.[0]?.id
  if (sid) opRec('점검 안내 내리기', await call(owner, 'DELETE', `/api/admin/status/${sid}`))
  await call(owner, 'GET', '/api/admin/presets')
  opRec('처리 문구', await call(owner, 'POST', '/api/admin/presets', { reasons: ['광고 · 도배', '욕설 · 비하'], templates: [{ name: '시험 공지', title: '시험 기간', text: '시험 기간이에요', body: '응원해요' }] }))
  const cids = ((await call(owner, 'GET', '/api/edu')).data?.courses || []).map((c) => c.id).slice(0, 3)
  opRec('코스 묶기', await call(owner, 'POST', '/api/admin/tracks', { list: [{ name: '처음 코딩', intro: '처음 배우는 사람 코스', ids: cids }] }))
  await call(owner, 'GET', '/api/admin/qpacks')
  opRec('질문 묶음', await call(owner, 'POST', '/api/admin/qpacks', { list: [{ name: '시험 기간', list: ['오늘 공부한 과목은?', '내일 목표는?'] }] }))
  await pool(staff, staff.length, async (op) => {
    await call(op, 'GET', '/api/admin/live')
    await call(op, 'GET', '/api/admin/risk')
  })
  // 비상 스위치: 가입만 15분 멈췄다가 바로 풀어요 (몰림 단계 앞)
  opRec('비상 스위치 (가입 멈춤)', await call(owner, 'POST', '/api/admin/pause', { kind: 'signup', minutes: 15, reason: '점검' }))
  opRec('비상 스위치 풀기', await call(owner, 'POST', '/api/admin/pause', { kind: 'signup', minutes: 0 }))
  // 시즌 끝내기 · 공지 모두 내리기 → 다시 열기 (화면 점검이 시즌 · 공지 있는 모습을 보게)
  opRec('시즌 끝내기', await call(owner, 'DELETE', '/api/admin/season'))
  opRec('공지 모두 내리기', await call(owner, 'DELETE', '/api/admin/notice'))
  await call(owner, 'POST', '/api/admin/season', { name: '겨울 시즌', until: kstDay(20), goal: 60000 })
  await call(owner, 'POST', '/api/admin/notice', { title: '겨울 시즌 시작', text: '겨울 시즌이 시작됐어요', body: '공부방에서 공부한 시간이 모두의 목표에 쌓여요.', popup: true })
}

// ════════ 4) 동시 접속 몰림 ════════
let vuOn = false
async function memberVU(p, until) {
  let lastMe = 0
  let lastPing = Date.now() - rnd(60_000)
  let lastChat = 0
  let chatAfter = 0
  await sleep(rnd(10_000)) // 10초 동안 나눠서 들어와요
  while (vuOn && Date.now() < until) {
    if (Date.now() - lastMe > 60_000) {
      const me = await call(p, 'GET', '/api/me')
      lastMe = Date.now()
      const pop = (me.data?.notices || []).find((n) => n.popup && !(p.seenN ||= new Set()).has(n.id))
      if (pop) {
        p.seenN.add(pop.id)
        await call(p, 'POST', '/api/notices/seen', { ids: [pop.id] })
      }
    }
    if (p.studying && Date.now() - lastPing > 60_000) {
      await call(p, 'POST', '/api/study/ping', {})
      lastPing = Date.now()
    }
    const r = Math.random()
    if (r < 0.32) {
      await call(p, 'GET', `/api/feed${chance(0.3) ? `?topic=${encodeURIComponent(pick(S.topics.length ? S.topics : ['#공부']))}` : ''}`)
      if (chance(0.3)) await call(p, 'GET', '/api/plaza')
      if (chance(0.25)) await call(p, 'GET', `/api/feed/new?since=${S.posts.at(-1) || 0}`)
    } else if (r < 0.52) {
      const id = chance(0.7) ? pick(S.posts.slice(-400)) : pick(S.posts)
      await call(p, 'GET', `/api/posts/${id}`)
      if (chance(0.08)) await call(p, 'POST', `/api/posts/${id}/comments`, { body: pick(CMS_TXT) })
      if (chance(0.12)) await call(p, 'POST', '/api/react', { type: 'post', id, kind: pick(KINDS) })
    } else if (r < 0.64) {
      await call(p, 'GET', '/api/study')
    } else if (r < 0.7) {
      const room = p.studying && !String(p.studying).startsWith('r') ? p.studying : 'all'
      await call(p, 'GET', `/api/study/room/${room}`)
      if (p.chat && Date.now() - lastChat > 3000) {
        const c = await call(p, 'GET', `/api/study/room/all/chat?after=${chatAfter}`)
        chatAfter = c.data?.list?.at?.(-1)?.id || chatAfter
        lastChat = Date.now()
      }
    } else if (r < 0.75) {
      await call(p, 'GET', '/api/notes')
    } else if (r < 0.79) {
      await call(p, 'GET', `/api/search?q=${encodeURIComponent(pick(SEARCH))}`)
    } else if (r < 0.85) {
      await call(p, 'GET', '/api/meets')
      if (S.meets.length && chance(0.5)) await call(p, 'GET', `/api/meets/${pick(S.meets).id}`)
    } else if (r < 0.89) {
      await call(p, 'GET', '/api/edu')
      if (S.lessons.length && chance(0.5)) await call(p, 'GET', `/api/lessons/${pick(S.lessons)}`)
    } else if (r < 0.95) {
      await call(p, 'GET', pick(['/api/planner', '/api/me/today', '/api/me/tasks', '/api/exam', '/api/me/week', '/api/me/vocab', '/api/me/timeline']))
    } else {
      await call(p, 'GET', '/api/question')
    }
    if (chance(0.01)) await call(p, 'POST', '/api/posts', { topic: pick(S.topics.length ? S.topics : ['#공부']), tag: '잡담', title: pick(TITLES), body: pick(BODIES) })
    await sleep(3000 + rnd(5000))
  }
}
async function guestVU(g, until) {
  await sleep(rnd(10_000))
  while (vuOn && Date.now() < until) {
    const r = Math.random()
    if (r < 0.5) await call(g, 'GET', '/api/feed')
    else if (r < 0.8) await call(g, 'GET', `/api/posts/${chance(0.7) ? pick(S.posts.slice(-400)) : pick(S.posts)}`)
    else if (r < 0.88) await call(g, 'GET', `/api/search?q=${encodeURIComponent(pick(SEARCH))}`)
    else if (r < 0.95) await call(g, 'GET', '/api/edu')
    else await call(g, 'GET', '/api/meets')
    if (chance(0.2)) await call(g, 'GET', '/api/me')
    await sleep(3000 + rnd(5000))
  }
}

// ════════ 6) 자료가 많은 화면 재기 (브라우저) ════════
async function uiPhase(owner, heavy, hotPost, sample) {
  const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || join(TEST, 'package.json'))('playwright-core')
  const br = await chromium.launch()
  const shots = join(TEST, '.ui', 'load')
  rmSync(shots, { recursive: true, force: true })
  const { mkdirSync } = await import('node:fs')
  mkdirSync(shots, { recursive: true })
  const open = async (who, phone) => {
    const c = await br.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA.phone } : { viewport: { width: 1440, height: 900 }, userAgent: UA.pc })
    if (who?.jar) {
      const [name, value] = who.jar.split('=')
      await c.addCookies([{ name, value, url: BASE }])
    }
    await c.setExtraHTTPHeaders({ 'x-forwarded-for': who?.ip || '172.31.255.1' })
    await c.addInitScript(() => localStorage.setItem('mb-site', 'x'))
    const p = await c.newPage()
    const res = []
    p.on('response', async (r) => {
      if (!r.url().includes('/api/')) return
      try { res.push({ t: Date.now(), url: r.url(), n: (await r.body()).length }) } catch {}
    })
    p.res = res
    return p
  }
  const measure = async (p, label, hash, dev) => {
    const t0 = Date.now()
    const m = await p.evaluate(async (h) => {
      const s = performance.now()
      location.hash = h
      const main = document.getElementById('main')
      let last = performance.now()
      const mo = new MutationObserver(() => (last = performance.now()))
      mo.observe(main, { childList: true, subtree: true, characterData: true })
      await new Promise((res) => {
        const iv = setInterval(() => {
          if ((performance.now() - last > 400 && !main.querySelector('.sk, .spin')) || performance.now() - s > 20_000) {
            clearInterval(iv)
            res()
          }
        }, 30)
      })
      mo.disconnect()
      return { ms: Math.round(last - s), dom: document.getElementsByTagName('*').length, err: !!main.querySelector('.nf'), wide: document.documentElement.scrollWidth > innerWidth + 1 }
    }, hash)
    await p.keyboard.press('Escape').catch(() => {})
    const api = p.res.filter((x) => x.t >= t0).reduce((s, x) => s + x.n, 0)
    R.ui.push({ label, dev, ms: m.ms, dom: m.dom, apiKB: Math.round(api / 1024), err: m.err, wide: m.wide })
    await p.screenshot({ path: join(shots, `${dev} · ${label}.png`) })
    console.log(`  ${dev} ${label}: ${m.ms}ms · 요소 ${m.dom}개 · 받은 것 ${Math.round(api / 1024)}KB${m.err ? ' · ✗ 없는 쪽' : ''}${m.wide ? ' · ✗ 넘침' : ''}`)
  }
  // 사람이 많을 때만 생기는 자리(+N명 · 더 보기 · 이름표 남은 양)는 그 자리까지 내려서 한 장 더
  // 셋째 칸이 있으면 맨 아래까지 내려 한 장 더 ('맨 위로' 단추가 마지막 줄을 덮지 않는지)
  const TAIL = { '회원 목록': ['[data-act="memMore"]', '회원 목록 · 아래 더 보기'], '시스템': ['.ttl2:text-is("이름표")', '시스템 · 이름표 남은 양'], '같이 공부하기 방(모두)': ['.rpages', '같이 공부하기 방(모두) · 자리 쪽', '같이 공부하기 방(모두) · 맨 아래'], '공부방': ['.mate.more', '공부방 · 같이 공부 중 +N명'] }
  const tail = async (p, label, dev) => {
    if (!TAIL[label]) return
    const [sel, name, bottom] = TAIL[label]
    const el = p.locator(sel).first()
    if (!(await el.count())) return console.log(`  ${dev} ${name}: ✗ ${sel} 없음`)
    await el.scrollIntoViewIfNeeded()
    await p.screenshot({ path: join(shots, `${dev} · ${name}.png`) })
    if (!bottom) return
    await p.mouse.move(200, 400)
    await p.mouse.wheel(0, 20_000)
    await p.waitForTimeout(400)
    await p.screenshot({ path: join(shots, `${dev} · ${bottom}.png`) })
  }
  const adm = await open(owner, false)
  await adm.goto(`${BASE}/#/admin`, { waitUntil: 'networkidle' })
  for (const [label, hash] of [['운영실 대시보드', '#/admin'], ['회원 목록', '#/admin/members'], ['신고', '#/admin/reports'], ['통계 30일', '#/admin/stats'], ['신고 통계', '#/admin/reportstats'], ['처리 기록', '#/admin/audit'], ['사전이 가려 둔 것', '#/admin/prof'], ['모임', '#/admin/meets'], ['회원이 연 공부방', '#/admin/rooms'], ['시스템', '#/admin/system']]) {
    await measure(adm, label, hash, 'PC 운영실')
    await tail(adm, label, 'PC 운영실')
  }
  await adm.context().close()
  for (const [dev, phone] of [['휴대폰', true], ['PC', false]]) {
    const p = await open(heavy, phone)
    await p.goto(`${BASE}/${phone ? 'm' : ''}#/feed`, { waitUntil: 'networkidle' })
    await p.keyboard.press('Escape').catch(() => {})
    for (const [label, hash] of [['첫 화면', '#/feed'], ['댓글 300개 글', `#/post/${hotPost}`], ['공부방', '#/study'], ['같이 공부하기 방(모두)', '#/room/all'], ['알림 많은 회원', '#/noti'], ['찾기 "수학"', `#/search/${encodeURIComponent('수학')}`], ['모임 목록', '#/meets'], ['공부방 목록', '#/rooms'], ['내 활동', '#/timeline']]) {
      await measure(p, label, hash, dev)
      await tail(p, label, dev)
    }
    await p.context().close()
  }
  const gp = await open(sample, true)
  await gp.context().clearCookies()
  await gp.goto(`${BASE}/m#/feed`, { waitUntil: 'networkidle' })
  await measure(gp, '손님 첫 화면', '#/feed', '휴대폰 손님')
  await gp.context().close()
  await br.close()
}

// ════════ 차례대로 ════════
const T0 = Date.now()
try {
  console.log(`부하 시험: 회원 ${M}명 · 손님 ${G}명 · 운영진 ${STAFF_N + 1}명 · 동시 접속 ${STEPS.join(' → ')} · 단계마다 ${HOLD / 1000}초 · 미리 채울 날 ${HIST}일`)
  phase('서버 켜기 (빈 자료)')
  R.boot.empty = await boot()
  endPhase()

  // 운영 책임자 + 2단계 확인
  phase('가입')
  const owner = { i: -1, kind: 'o', ip: '192.168.0.10', ua: UA.pc, jar: '', pw: OWNER_PW }
  const lo = await call(owner, 'POST', '/api/login', { login: 'owner', password: OWNER_PW })
  if (lo.status !== 200) throw new Error(`운영 책임자 로그인 실패 ${lo.code} ${JSON.stringify(lo.data)}`)
  await mfa(owner)
  const people = Array.from({ length: M }, (_, i) => member(i))
  const tSign = Date.now()
  await pool(people, 40, (p) => signup(p))
  R.sign.seconds = (Date.now() - tSign) / 1000
  const joined = people.filter((p) => p.id)
  console.log(`  가입 ${R.sign.ok}/${M} · ${R.sign.seconds.toFixed(1)}초 · 이름표 겹쳐 다시 뽑기 ${R.sign.taken} · ${R.sign.firstFull ? `이름표 바닥 ${JSON.stringify(R.sign.full)} (${R.sign.firstFull}번째부터)` : '이름표 바닥 없음'} · 실패 ${Object.keys(R.sign.fail).length ? JSON.stringify(R.sign.fail) : '없음'}`)
  // 운영진 셋(--staff): 성인 회원을 운영 책임자가 정해요 (한 명은 청소년 보호 담당) → 각자 2단계 확인
  const staff = joined.filter((p) => p.age >= 20).slice(0, Math.max(3, STAFF_N))
  for (const [k, s] of staff.entries()) {
    opRec('운영진 정하기', await call(owner, 'POST', `/api/admin/members/${s.id}/role`, { role: 'staff', guardian: k === 0 ? 1 : 0 }))
    s.ip = `192.168.${1 + Math.floor(k / 200)}.${11 + (k % 200)}`
    s.ua = UA.pc
    await mfa(s)
  }
  const ops = [owner, ...staff]
  const crowd = joined.filter((p) => !staff.includes(p))
  endPhase()

  // 2주 운영한 것처럼 채우기 → 다시 켜기 (정리 작업 · 사전 다시 보기를 큰 자료로)
  let hist = { posts: [] }
  if (HIST > 0) {
    phase('2주치 자료 채우기')
    await halt()
    const t = Date.now()
    hist = seedHistory(HIST)
    R.history = { days: HIST, ...hist, posts: hist.posts.length, seconds: (Date.now() - t) / 1000 }
    console.log(`  글 ${hist.posts.length} · 댓글 ${hist.comments} · 공감 ${hist.reactions} · 답 ${hist.answers} · 공부 기록 ${hist.study} · 알림 ${hist.notes} · 채팅 ${hist.chats} · 할 일 ${hist.todos} · 저장 ${hist.saves}`)
    R.boot.withHistory = await boot()
    console.log(`  다시 켜기 ${R.boot.withHistory}ms`)
    endPhase()
  }
  S.posts.push(...hist.posts.slice(-3000))

  // 하루 활동 + 운영진 4명이 같이 일해요
  phase(`하루 활동 + 운영진 ${ops.length}명`)
  opsOn = true
  const opRuns = ops.map((op, k) => opLoop(op, k, crowd))
  const tAct = Date.now()
  await activity(crowd, owner, staff)
  R.activitySeconds = (Date.now() - tAct) / 1000
  console.log(`  하루 활동 ${R.activitySeconds.toFixed(0)}초 · 새 글 ${S.posts.length - hist.posts.slice(-3000).length} · 모임 ${S.meets.length} · 회원이 연 공부방 ${S.rooms.length - 2 + S.privRooms.length} · 공부 중 ${crowd.filter((p) => p.studying).length}명`)
  endPhase()

  // 동네 (--town): 회원 · 손님 · 운영진이 계속 쓰는 동안 브라우저 점검을 이 서버에 붙여 돌려요 (BASE_URL) · 다 끝나면 아래 몰림 단계로
  if (TOWN) {
    phase('구석구석 (회원 · 손님 · 강의자 · 운영진)')
    await corners(crowd, owner, staff)
    endPhase()
    const live = crowd.slice(0, LIVE)
    phase(`동네 (회원 ${live.length} · 손님 100 · 운영진 ${ops.length} · 브라우저 점검 ${TOWN.length})`)
    vuOn = true
    const vus = Promise.all([...live.map((p) => memberVU(p, Date.now() + 6 * 3_600_000)), ...Array.from({ length: 100 }, (_, i) => guestVU(guest(i), Date.now() + 6 * 3_600_000))])
    const outBase = ARG.out ? String(ARG.out).replace(/\.json$/, '') : join(tmpdir(), `moyeobom-town-${PORT}`)
    R.town = await Promise.all(TOWN.map((cmd, k) => new Promise((done) => {
      const t = Date.now()
      const log = `${outBase}.${k + 1}.log`
      const fd = openSync(log, 'w')
      console.log(`  [${k + 1}] ${cmd} → ${log}`)
      spawn(cmd, { shell: true, cwd: TEST, env: { ...process.env, BASE_URL: BASE }, stdio: ['ignore', fd, fd] }).on('exit', (code) => {
        closeSync(fd)
        const min = +((Date.now() - t) / 60000).toFixed(1)
        console.log(`  [${k + 1}] ${code === 0 ? '통과' : `멈춤(${code})`} · ${min}분 · ${cmd}`)
        done({ cmd, code, log, min })
      })
    })))
    vuOn = false
    await vus
    endPhase()
  }

  // 동시 접속 단계 (운영진은 계속 일해요)
  for (const n of STEPS) {
    const nm = Math.min(crowd.length, Math.round((n * 2) / 3))
    const ng = n - nm
    const gs = Array.from({ length: ng }, (_, i) => guest(i))
    phase(`동시 접속 ${n} (회원 ${nm} · 손님 ${ng})`)
    vuOn = true
    const until = Date.now() + 10_000 + HOLD
    const ms = crowd.slice(0, nm)
    await Promise.all([...ms.map((p) => memberVU(p, until)), ...gs.map((g) => guestVU(g, until))])
    vuOn = false
    endPhase()
    const P = PH.get(PHASE)
    console.log(`  요청 ${P.n} · 초당 ${(P.n / ((P.t1 - P.t0) / 1000)).toFixed(0)} · p95 ${r0(pct(P.ms, 0.95))}ms · healthz p95 ${r0(pct(P.lag, 0.95))}ms · 오류 ${Object.entries(P.codes).filter(([c]) => !/^[23]/.test(c)).map(([c, k]) => `${c}×${k}`).join(' ') || '없음'}`)
  }

  // 한꺼번에 몰려 들어오기: 모두가 같은 순간에 앱을 열어요 (저녁 9시 · 공지 알림 직후)
  phase('한꺼번에 몰려 들어오기')
  const tHerd = Date.now()
  await Promise.all(crowd.map(async (p) => {
    await call(p, 'GET', '/api/me')
    await call(p, 'GET', '/api/feed')
    await call(p, 'GET', '/api/study')
  }))
  R.scenes.herd = { people: crowd.length, seconds: (Date.now() - tHerd) / 1000 }
  console.log(`  ${crowd.length}명이 한꺼번에 앱을 열었을 때 모두 다 뜨기까지 ${R.scenes.herd.seconds.toFixed(1)}초`)
  endPhase()

  // 로그인 폭주: 새 기기에서 다시 로그인 (비밀번호 계산이 무거워요)
  phase('로그인 폭주')
  const re = crowd.slice(0, Math.min(400, crowd.length)).map((p) => ({ ...p, jar: '', ip: ipOf(p.i + 1, 11) }))
  const tLogin = Date.now()
  await Promise.all(re.map((p) => call(p, 'POST', '/api/login', { login: p.login, password: p.pw })))
  R.scenes.login = { people: re.length, seconds: (Date.now() - tLogin) / 1000 }
  console.log(`  ${re.length}명이 한꺼번에 로그인 · 모두 끝나기까지 ${R.scenes.login.seconds.toFixed(1)}초`)
  endPhase()

  // 수련관 와이파이: 한 IP 뒤에 여러 명 — 손님 40명이 1분 동안 읽기 · 성인 35명이 한 시간 안에 가입
  phase('수련관 와이파이 (한 IP 에 여러 명)')
  const wifi = '203.0.113.7'
  const gw = Array.from({ length: 40 }, (_, i) => ({ ...guest(90_000 + i), ip: wifi }))
  const wEnd = Date.now() + 60_000
  await Promise.all(gw.map(async (g) => {
    await sleep(rnd(5000))
    while (Date.now() < wEnd) {
      await call(g, 'GET', chance(0.6) ? '/api/feed' : `/api/posts/${pick(S.posts.slice(-200))}`)
      await sleep(4000 + rnd(4000))
    }
  }))
  const wifiCodes = PH.get(PHASE).codes
  const adults = Array.from({ length: 35 }, (_, i) => ({ ...member(800_000 + i), age: 25, birth: `${YEAR - 26}-05`, tagKind: '회사원', ip: wifi, login: `wf${String(i).padStart(4, '0')}`, pw: `wifi-${i}-moyeobom` }))
  let wOk = 0
  let w429 = 0
  for (const a of adults) {
    const d = await call(a, 'GET', `/api/names/draw?kind=${encodeURIComponent('회사원')}&birth=${a.birth}`)
    const r = d.data?.tag ? await call(a, 'POST', '/api/signup', { name: a.name, login: a.login, password: a.pw, birth: a.birth, ...d.data.tag, agree: true }) : d
    if (r.status === 200) wOk++
    if (r.status === 429) w429++
  }
  R.scenes.wifi = { guests: gw.length, codes: { ...wifiCodes }, signups: adults.length, signupOk: wOk, signup429: w429 }
  console.log(`  손님 40명 · 1분: ${Object.entries(wifiCodes).map(([c, k]) => `${c}×${k}`).join(' ')} · 가입 35명 → 됨 ${wOk} · 막힘(429) ${w429}`)
  endPhase()

  // 운영 책임자 백업 (큰 자료로 VACUUM INTO — 그동안 서버가 멈추는지)
  phase('백업 (운영 책임자)')
  opRec('백업 만들기', await call(owner, 'POST', '/api/admin/backup', {}))
  endPhase()
  opsOn = false
  await Promise.race([Promise.all(opRuns), sleep(5000)])

  // 자료가 많은 화면
  if (UI) {
    phase('자료가 많은 화면 (브라우저)')
    await uiPhase(owner, crowd.find((p) => p.id === hist.heavyUser) || crowd[0], hist.hotPost || S.posts[0], crowd[1])
    endPhase()
  }

  // 자료 크기 · 다시 켜기
  phase('다시 켜기 (큰 자료)')
  await halt()
  const sz = (f) => (existsSync(f) ? statSync(f).size : 0)
  R.db.mb = +(sz(join(DATA, 'moyeobom.db')) / 1048576).toFixed(1)
  R.db.walMb = +(sz(join(DATA, 'moyeobom.db-wal')) / 1048576).toFixed(1)
  R.db.backups = existsSync(join(DATA, 'backups')) ? readdirSync(join(DATA, 'backups')).length : 0
  const db = new DatabaseSync(join(DATA, 'moyeobom.db'), { readOnly: true })
  for (const t of ['users', 'sessions', 'posts', 'comments', 'reactions', 'answers', 'study', 'notes', 'chats', 'todos', 'reports', 'audit', 'meets', 'meet_members']) R.db[t] = db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n
  // 자료가 망가지지 않았는지 (12-04): SQLite 자체 검사 · 외래 키 · 가리키는 글/댓글이 없는 공감 · 신고 · 끝이 시작보다 이른 공부 기록 · 설정 이름
  R.db.integrity = db.prepare('PRAGMA integrity_check').get().integrity_check
  R.db.fkBad = db.prepare('PRAGMA foreign_key_check').all().length
  const orphan = (t) => db.prepare(`SELECT COUNT(*) n FROM ${t} x WHERE (x.type = 'post' AND NOT EXISTS (SELECT 1 FROM posts WHERE id = x.target)) OR (x.type = 'comment' AND NOT EXISTS (SELECT 1 FROM comments WHERE id = x.target))`).get().n
  R.db.orphanReactions = orphan('reactions')
  R.db.orphanReports = orphan('reports')
  R.db.studyBackwards = db.prepare('SELECT COUNT(*) n FROM study WHERE ended_at IS NOT NULL AND ended_at < started_at').get().n
  R.db.settingKeys = db.prepare('SELECT k FROM settings ORDER BY k').all().map((r) => r.k).join(' ')
  db.close()
  R.boot.big = await boot()
  console.log(`  자료 ${R.db.mb}MB · 다시 켜기 ${R.boot.big}ms (빈 자료 ${R.boot.empty}ms)`)
  endPhase()
  await halt()
} catch (e) {
  console.error('\n✗ 시험이 멈췄어요:', e.stack || e.message)
  console.error('--- 서버 기록 ---\n' + srvLog.slice(-2500))
  R.crash = e.message
}
lagOn = false
vuOn = false
opsOn = false

// ════════ 결과 ════════
const fmt = (x) => (x >= 1000 ? `${(x / 1000).toFixed(1)}s` : `${r0(x)}ms`)
console.log(`\n════════ 결과 (${((Date.now() - T0) / 60_000).toFixed(1)}분) ════════`)
R.phases = []
for (const [name, P] of PH) {
  const sec = Math.max(1, ((P.t1 || Date.now()) - P.t0) / 1000)
  const bad = Object.entries(P.codes).filter(([c]) => !/^[23]/.test(c))
  const fiveXX = bad.filter(([c]) => /^5/.test(c) || c === 'timeout' || c === 'conn').reduce((s, [, k]) => s + k, 0)
  const cpu = P.use.map((u) => u.cpu)
  const rss = P.use.map((u) => u.rss)
  const row = { name, n: P.n, rps: +(P.n / sec).toFixed(1), p50: r0(pct(P.ms, 0.5)), p95: r0(pct(P.ms, 0.95)), p99: r0(pct(P.ms, 0.99)), max: r0(top(P.ms)), lagP95: r0(pct(P.lag, 0.95)), lagMax: r0(top(P.lag)), cpuAvg: r0(cpu.reduce((a, b) => a + b, 0) / Math.max(1, cpu.length)), cpuMax: r0(top(cpu)), rssMax: r0(top(rss)), fiveXX, codes: Object.fromEntries(bad) }
  R.phases.push(row)
  console.log(`■ ${name}: 요청 ${row.n} · 초당 ${row.rps} · p50 ${fmt(row.p50)} · p95 ${fmt(row.p95)} · p99 ${fmt(row.p99)} · 가장 느림 ${fmt(row.max)} · 서버 멈칫(healthz) p95 ${fmt(row.lagP95)} · 최대 ${fmt(row.lagMax)} · CPU 평균 ${row.cpuAvg}% 최대 ${row.cpuMax}% · 메모리 최대 ${row.rssMax}MB${bad.length ? ` · 오류 ${bad.map(([c, k]) => `${c}×${k}`).join(' ')}` : ''}`)
}
// 길마다 (모든 단계 합쳐서)
const all = new Map()
for (const [, P] of PH) for (const [k, r] of P.routes) {
  const a = all.get(k) || { n: 0, ms: [], bytes: 0, maxBytes: 0, codes: {} }
  a.n += r.n
  for (const x of r.ms) a.ms.push(x)
  a.bytes += r.bytes
  a.maxBytes = Math.max(a.maxBytes, r.maxBytes)
  for (const [c, x] of Object.entries(r.codes)) bump(a.codes, c, x)
  all.set(k, a)
}
R.routes = [...all].map(([k, a]) => ({ route: k, n: a.n, p50: r0(pct(a.ms, 0.5)), p95: r0(pct(a.ms, 0.95)), max: r0(top(a.ms)), avgKB: +(a.bytes / a.n / 1024).toFixed(1), maxKB: +(a.maxBytes / 1024).toFixed(1), codes: a.codes }))
console.log('\n■ 느린 길 (p95 · 10번 넘게 부른 것)')
for (const r of R.routes.filter((x) => x.n >= 10).sort((a, b) => b.p95 - a.p95).slice(0, 25)) console.log(`  ${r.route.padEnd(44)} ${String(r.n).padStart(6)}번 · p50 ${fmt(r.p50).padStart(6)} · p95 ${fmt(r.p95).padStart(6)} · 최대 ${fmt(r.max).padStart(6)} · 평균 ${r.avgKB}KB`)
console.log('\n■ 큰 응답 (가장 큰 것)')
for (const r of [...R.routes].sort((a, b) => b.maxKB - a.maxKB).slice(0, 12)) console.log(`  ${r.route.padEnd(44)} 최대 ${r.maxKB}KB · 평균 ${r.avgKB}KB`)
console.log('\n■ 오류 · 막힘 (2xx · 3xx 가 아닌 것)')
for (const r of R.routes.filter((x) => Object.keys(x.codes).some((c) => !/^[23]/.test(c))).sort((a, b) => b.n - a.n)) console.log(`  ${r.route.padEnd(44)} ${Object.entries(r.codes).filter(([c]) => !/^[23]/.test(c)).map(([c, k]) => `${c}×${k}`).join(' ')}  (모두 ${r.n}번)`)
// 구석구석 썼는지: 서버에 있는 길 중 이 시험이 한 번도 부르지 않은 것 (브라우저 점검이 부른 것은 따로 세지 않아요)
const ROUTES = [join(TEST, 'server.mjs'), ...readdirSync(join(TEST, 'lib')).filter((f) => f.endsWith('.mjs')).map((f) => join(TEST, 'lib', f))].flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/\bon\('(GET|POST|PUT|DELETE)', '(\/api\/[^']+)'/g)].map((m) => `${m[1]} ${m[2]}`))
R.unused = ROUTES.filter((r) => !R.routes.some((x) => new RegExp(`^${r.replace(/:[a-zA-Z]+/g, '[^/]+')}$`).test(x.route)))
console.log(`\n■ 안 부른 길 ${R.unused.length}/${ROUTES.length}: ${R.unused.join(' · ')}`)
console.log('\n■ 운영진이 한 일')
for (const [k, o] of Object.entries(R.ops)) console.log(`  ${k}: ${o.ok}/${o.n} 성공 · 가장 느림 ${fmt(top(o.ms))}${o.ok < o.n ? ` · ${JSON.stringify(o.codes)}` : ''}`)
console.log(`\n■ 서버 쪽 오류 기록(500): ${srvErrors}건`)
if (srvErrors) console.log(srvLog.split('\n').filter((l) => l.includes('[모여봄]')).slice(-8).join('\n'))
console.log(`■ 가입: ${JSON.stringify(R.sign)}`)
console.log(`■ 장면: ${JSON.stringify(R.scenes)}`)
console.log(`■ 켜기: ${JSON.stringify(R.boot)} · 자료: ${JSON.stringify(R.db)}`)
if (R.notes.length) console.log(`■ 메모: ${R.notes.slice(0, 10).join(' | ')}`)
console.log(`■ 연결 문제 까닭 (다시 해도 안 된 것): ${JSON.stringify(R.connWhy)} · 다시 한 것(두 번까지 · 쓰기는 같은 표로): ${JSON.stringify(R.retried)} · 부하 쪽 잡히지 않은 오류: ${UNCAUGHT.length}건 ${[...new Set(UNCAUGHT)].slice(0, 3).join(' | ')}`)
if (ARG.out) writeFileSync(ARG.out, JSON.stringify(R, null, 1))
process.exit(R.crash ? 1 : 0)
