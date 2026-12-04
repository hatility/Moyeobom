// 모여봄 서버 — Node 하나로 화면 · API · 저장 (node:sqlite, 따로 설치하는 것 없음)
//   npm start            → http://localhost:8084  (.env 를 읽어요)
//   도커에서는 LISTEN_PORT=8080 · DATA_DIR=/data
import { createServer } from 'node:http'
import { copyFileSync, createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHmac, randomBytes } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { DAY, GROOM_RULES, addDays, ageOf, backupKey, backupSecret, checkPass, checkText, dayOf, dayStart, groomWhich, hashPass, hourOf, ipBox, loadNames, newCode, newToken, newTotpSecret, normCode, openDb, sealFile, setGroom, sha, tagName, totp } from './lib/core.mjs'
import { QUESTIONS, TOPICS } from './lib/questions.mjs'
import { STARTER } from './lib/edu.mjs'
import { STARTERS2 } from './lib/edu2.mjs'
import { STARTERS3 } from './lib/edu3.mjs'
import { installMore } from './lib/more.mjs'
import { installMore2 } from './lib/more2.mjs'
import { installMore3 } from './lib/more3.mjs'
import { installOps } from './lib/ops.mjs'
import { makeProf } from './lib/prof.mjs'

const env = process.env
const HERE = fileURLToPath(new URL('.', import.meta.url))
const VERSION = JSON.parse(readFileSync(join(HERE, 'package.json'), 'utf8')).version
const PORT = Number(env.LISTEN_PORT || 8084)
const HOST = env.LISTEN_HOST || undefined // 비우면 모든 주소에서 받아요(도커 · 같은 와이파이 휴대폰). 시험 서버는 127.0.0.1 로 이 컴퓨터 안에서만 열어요
const DATA = resolve(env.DATA_DIR || join(HERE, '.data'))
const STATIC = resolve(env.STATIC_DIR || join(HERE, 'public'))
const NAMETAG = resolve(env.NAMETAG_FILE || join(STATIC, 'nametag.js'))
const TRUST_PROXY = env.TRUST_PROXY === '1'
// 바깥에서 쓰는 진짜 주소 (예: https://moyeobom.kr) — 링크 미리보기 그림 주소에 써요. 비우면 들어온 요청의 주소로 만들어요
const SITE_URL = /^https?:\/\/[^\s"'<>]+$/.test(env.SITE_URL || '') ? env.SITE_URL.replace(/\/+$/, '') : ''
const CFG ={ club: env.CLUB_NAME || '', operator: env.OPERATOR_NAME || '', guardian: env.GUARDIAN_NAME || '', guardianContact: env.GUARDIAN_CONTACT || '', copyright: env.COPYRIGHT_CONTACT || '' }
// 운영 책임자 · 청소년 보호 담당이 비어 있으면 '시험 운영 중' — 가입이 열리지 않아요 (처리방침 10번)
const signupOpen = () => Boolean(CFG.operator && CFG.guardian) || env.SIGNUP_OPEN === '1'
const BACKUP_KEEP = Number(env.BACKUP_KEEP || 14)
const SESSION_MS = 90 * DAY // 로그인은 로그아웃할 때까지 · 90일 동안 안 쓰면 다시 로그인

mkdirSync(join(DATA, 'backups'), { recursive: true })
// SQL 에 묶는 값은 글자 · 숫자 · null · 바이트만 (12-04 흔들기): 맞는 값을 배열로 감싼 것(['all'])은 includes 말고 정규식 · 표 찾기 검사를
//   글자 'all' 로 통과해서, 그대로 묶이면 SQLite 오류(500)가 나거나 첫 자리면 '이름 붙은 값'으로 읽혀 자리가 밀려요 — 길마다 검사가 빠져도 400 으로 막아요
const { run, get, all, tx } = ((d) => {
  const bad = (a) => a.some((v) => typeof v === 'function' || (v !== null && typeof v === 'object' && !ArrayBuffer.isView(v)))
  const guard = (f) => (sql, ...a) => (bad(a) ? fail(400, 'input', '잘못된 요청이에요') : f(sql, ...a))
  return { run: guard(d.run), get: guard(d.get), all: guard(d.all), tx: d.tx }
})(openDb(join(DATA, 'moyeobom.db')))
const setting = (k, v) => (v === undefined ? get('SELECT v FROM settings WHERE k = ?', k)?.v : run('INSERT INTO settings(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, String(v)))
// 이용약관 · 개인정보 처리방침을 다른 곳(운영하는 곳 홈페이지)에 둘 때 그 주소: 운영실 '시스템'에서 넣은 값이 먼저, 없으면 .env 의 TERMS_URL · PRIVACY_URL
//   http(s) 만 · 200자까지 · 비어 있으면 사이트 안 예시본이 맨 위 '예시본' 안내와 함께 보여요
const outUrl = (v) => {
  const s = String(v ?? '').trim()
  return s.length <= 200 && /^https?:\/\/[^\s<>"'\\]+$/i.test(s) ? s : ''
}
const docUrl = (k) => outUrl(setting(`${k}_url`)) || outUrl(env[`${k.toUpperCase()}_URL`])
let ipKey = env.IP_KEY
if (!ipKey) {
  if (!setting('ip_key')) setting('ip_key', randomBytes(32).toString('hex'))
  ipKey = setting('ip_key')
  console.warn('[모여봄] IP_KEY 가 없어서 DB 안의 열쇠를 써요. 운영할 때는 .env 에 IP_KEY 를 따로 두세요.')
}
const IP = ipBox(ipKey)
const NAMEBOX = ipBox(`${ipKey}|name`) // 실명도 IP 처럼 잠가 둬요 (같은 열쇠에서 나눈 다른 열쇠)
const TOTPBOX = ipBox(`${ipKey}|totp`) // 운영진 OTP 열쇠도 같은 열쇠에서 나눠 잠가요
// 운영실 2단계 확인: 운영진 · 운영 책임자는 OTP 앱 6자리를 넣으면 그 기기에서 12시간 동안 운영실을 써요
//   STAFF_2FA=off 면 꺼요(시험 운영용) · 휴대폰을 잃었으면 STAFF_2FA_RESET=<아이디> 로 한 번 띄워 그 사람의 연결을 지워요
const MFA_ON = env.STAFF_2FA !== 'off'
const MFA_MS = 12 * 3_600_000
if (env.STAFF_2FA_RESET && run("UPDATE users SET totp_enc = NULL, totp_on = 0, totp_last = NULL WHERE login = ? AND role IN ('staff', 'owner')", env.STAFF_2FA_RESET).changes) {
  run('UPDATE sessions SET mfa_at = NULL WHERE user_id = (SELECT id FROM users WHERE login = ?)', env.STAFF_2FA_RESET)
  console.warn(`[모여봄] ${env.STAFF_2FA_RESET} 의 2단계 확인 연결을 지웠어요. 운영실에 들어갈 때 다시 연결해요. .env 의 STAFF_2FA_RESET 은 지워 주세요.`)
}
// 백업 열쇠: BACKUP_KEY, 없으면 IP_KEY 에서 나눠요. 둘 다 .env 에 없으면 잠그지 않아요 (DB 안의 열쇠로 잠그면 DB 를 잃었을 때 백업도 못 풀어서)
const BKEY = backupSecret(env) ? backupKey(backupSecret(env)) : null
const NAMES = loadNames(NAMETAG)
// 욕설 · 비속어 사전 (lib/prof.mjs · 자료는 MIT): 운영실에서 켜고 끄고, 더할 낱말 · 가리지 않을 말을 정해요
const jsonList = (k) => {
  try {
    const v = JSON.parse(setting(k) || '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
let PROF = makeProf({ skip: jsonList('prof_skip'), extra: jsonList('prof_extra') })
const profOn = () => setting('prof_on') !== '0'

// ── 정해진 목록 ──
const BASE_TOPICS = TOPICS.map((t) => t[0])
// 특별 게시판: 운영진이 시즌 · 행사 동안 여는 #주제 (30초 동안 기억해요 · 바꾸면 바로 다시 읽어요)
let boardCache = { at: 0, list: [] }
const boardsAll = () => {
  if (Date.now() - boardCache.at > 30_000) boardCache = { at: Date.now(), list: all('SELECT * FROM boards WHERE active = 1 ORDER BY id') }
  return boardCache.list
}
const boardOpen = (b, t = Date.now()) => (!b.starts_at || b.starts_at <= t) && (!b.ends_at || b.ends_at > t)
const boardsNow = () => boardsAll().filter((b) => boardOpen(b))
const topicsNow = () => [...boardsNow().map((b) => [b.tag, b.desc, { special: true, color: b.color, until: b.ends_at || null }]), ...TOPICS]
// 읽기: 끝난 특별 게시판도 읽어요 (아직 안 열린 것은 빼요) · 쓰기: 지금 열린 곳만
const TOPIC_LIST = { includes: (v) => BASE_TOPICS.includes(v) || boardsAll().some((b) => b.tag === v && (!b.starts_at || b.starts_at <= Date.now())) }
const canPostTopic = (v) => BASE_TOPICS.includes(v) || boardsNow().some((b) => b.tag === v)
const boardInfoOf = (tag) => {
  const b = boardsAll().find((x) => x.tag === tag)
  return b ? { tag: b.tag, desc: b.desc, color: b.color, until: b.ends_at || null, open: boardOpen(b) } : null
}
const topicFail = (v) => fail(400, 'topic', TOPIC_LIST.includes(v) ? '끝난 특별 게시판이에요. 읽기만 할 수 있어요' : '#주제를 골라 주세요')
const REASONS = ['위험해 보여요 (자해 · 자살)', '성적인 내용 · 따로 만나자는 말', '개인정보가 보여요 (학교 · 이름 · 연락처)', '괴롭힘 · 욕설', '광고 · 도배 · 그 밖에', '남의 자료를 옮겼어요 (저작권)']
const COPY = REASONS[5]
const KINDS = ['공감', 'ㅋㅋ', '토닥', '도움', '궁금']
const TAGS = ['잡담', '질문', '정보', '후기', '인증', '투표'] // 말머리 (투표는 투표가 있는 글에 저절로 붙어요)
const tagOf = (v) => (TAGS.includes(v) && v !== '투표' ? v : '잡담')
const SUBJECTS = ['국어', '영어', '수학', '과학', '사회', '코딩', '기타']
const ROOMS = { __proto__: null, all: '모여봄 공부방', exam: '시험 대비 방' } // __proto__: null — 사용자가 보낸 값으로 찾는 표라, 'constructor' 같은 원래 들어 있는 이름이 뽑히지 않게
const EDU_SUBJECTS = ['국어', '영어', '수학', '과학', '사회', '코딩', '그림', '음악', '운동', '기타']
const LEVELS = ['처음 해 보는 사람', '조금 해 본 사람', '잘하는 사람']
const HELP = '혹시 많이 힘들어요? 1388 청소년 상담(전화 · 문자 · 카톡, 24시간) · 109 자살 예방 상담(24시간)에서 바로 이야기를 들어 줘요. 운영진에게만 이야기하고 싶으면 글쓰기에서 \'운영진에게만 보내기\'를 써도 돼요.'
const TABLE = { __proto__: null, post: 'posts', comment: 'comments', answer: 'answers', lesson: 'lessons', lq: 'lqs', chat: 'chats' }
const KO = { post: '글', comment: '댓글', answer: '답', lesson: '강의', lq: '강의 질문', chat: '채팅' }
const REVIEW = '손님 글 확인' // 손님 첫 글 확인을 켜면 이 이유로 신고 목록에 들어가요 (위험 신고보다 뒤)
const CHEERS = ['힘내요', '같이 해요', '대단해요', '쉬엄쉬엄'] // 공부방 응원: 정해진 말만 (글을 쓰지 않아요)
const MOODS = ['뿌듯', '좋음', '보통', '지침', '속상'] // 하루 끝 회고 기분

if (!get('SELECT 1 FROM questions LIMIT 1')) tx(() => QUESTIONS.forEach((q) => run('INSERT INTO questions(text) VALUES(?)', q)))

// ── 작은 도구 ──
const now = () => Date.now()
class Fail extends Error {
  constructor(status, code, message, extra) {
    super(message)
    Object.assign(this, { status, code, extra })
  }
}
const fail = (status, code, message, extra) => {
  throw new Fail(status, code, message, extra)
}
// 글자 다듬기: 줄바꿈을 맞추고, 보이지 않는 제어 문자 · 폭 없는 글자 · 글 방향을 뒤집는 글자를 지워요 (낱말 점검을 피하거나 화면을 흐트러뜨리지 못하게) · 풀어 쓴 한글은 모아요
const tidy = (v) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '').normalize('NFC')
// 조사 고르기: 끝 글자에 받침이 있으면 앞 것, 없으면 뒤 것 ('댓글을' · '강의를' · '제목은' · '이유는')
const josa = (w, withB, noB) => {
  const t = String(w).replace(/[\s'"’”)\]]+$/, '')
  const c = t.charCodeAt(t.length - 1)
  const b = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 > 0 : /[013678lmnLMN]$/.test(t)
  return `${w}${b ? withB : noB}`
}
const str = (v, max, name, min = 1) => {
  const s = tidy(v).trim()
  if (s.length < min) fail(400, 'empty', `${josa(name, '을', '를')} 써 주세요`)
  if (s.length > max) fail(400, 'long', `${josa(name, '은', '는')} ${max}자까지예요`)
  return s
}
// 꼭 쓰지 않아도 되는 짧은 글 (이유 · 한마디): 다듬고 길이만 맞춰요
const memo = (v, max = 100) => tidy(v).replace(/\s+/g, ' ').trim().slice(0, max) || null
const intId = (v) => {
  const n = Number(v)
  if (!Number.isInteger(n) || n < 1) fail(400, 'id', '잘못된 번호예요')
  return n
}
const marks = (n) => Array(n).fill('?').join(',')
const hits = new Map()
const seen = new Map() // 조회수: 글 + 보는 사람 → 다시 셀 수 있는 시각
let opsHook = null // 운영실 실시간 현황 (lib/ops.mjs · 아래에서 켜요): 막힌 요청 · 로그인 실패 · 가입을 세요
function limit(key, max, ms, msg = '너무 빨라요. 잠시 뒤에 다시 해 주세요') {
  const t = now()
  let h = hits.get(key)
  if (!h || h.reset < t) hits.set(key, (h = { n: 0, reset: t + ms }))
  if (++h.n > max) {
    opsHook?.limited(key)
    fail(429, 'slow', msg)
  }
}
// 같은 쓰기를 두 번 받아도 한 번만 (2026-12-02): 앱이 쓰기마다 고유 표(x-idem)를 붙여, 연결이 끊기면 같은 표로 다시 보내요
//   처음 대답(쿠키 포함)을 30초 동안 기억했다가 그대로 돌려줘요(앱은 3.5초 안에 다시 보내요) · 사람(또는 IP)마다 따로라 남의 표로는 못 열어요
//   메모리: 동접 5,000 시험에서 1분 · 2만 개면 몇십 MB 를 잡아 두어서 30초 · 1만 개로 줄였어요
const IDEM = new Map()
setInterval(() => {
  const t = now()
  for (const [k, h] of hits) if (h.reset < t) hits.delete(k)
  for (const [k, v] of seen) if (v < t) seen.delete(k)
}, 60_000).unref()
setInterval(() => {
  const t = now() - 30_000
  for (const [k, v] of IDEM) if (v.at < t) IDEM.delete(k)
    else break // 넣은 차례라 앞에서부터 오래됐어요
}, 10_000).unref()

let GUEST_ID = 0 // 손님 글이 붙는 자리 (처음 켤 때 만들어요)
const ORGMAP = new Map() // 회원 번호 → 보이는 소속 이름
// 알림 글에 남의 글을 옮겨 적을 때도 욕설 · 비속어는 가려요 (운영진 · 처리 알림은 그대로)
const note = (userId, kind, text, link = null) => userId === GUEST_ID ? null : run('INSERT INTO notes(user_id, kind, text, link, created_at) VALUES(?, ?, ?, ?, ?)', userId, kind, ['staff', 'risk', 'mod', 'report', 'reply'].includes(kind) || !profOn() ? text : PROF.mask(text).text, link, now())
const audit = (staffId, action, target, reason = null) => run('INSERT INTO audit(staff_id, action, target, reason, created_at) VALUES(?, ?, ?, ?, ?)', staffId, action, target, reason, now())
// 위험한 일은 청소년 보호 담당(없으면 운영 책임자)에게 바로 알려요
function toGuardians(text, link) {
  let list = all("SELECT id FROM users WHERE guardian = 1 AND status = 'ok'")
  if (!list.length) list = all("SELECT id FROM users WHERE role = 'owner' AND status = 'ok'")
  for (const u of list) note(u.id, 'risk', text, link)
}
const author = (r) => (r.ustatus === 'left' ? { left: true, name: '떠난 회원' } : r.user_id === GUEST_ID ? { guest: true, kind: '동물', animal: String(r.guest_name || '').split(' ')[1] || '고양이', mod: '지나가던', name: r.guest_name || '지나가던 손님' } : { id: r.user_id, kind: r.kind, animal: r.animal, mod: r.mod, rank: r.rank, name: tagName(r), org: ORGMAP.get(r.user_id) || null })
// 에듀에서만: 만 19세 이상 강의자가 스스로 켰을 때 강의 · 강에 실명을 함께 보여 줘요 (인정을 거두거나 떠나면 저절로 안 보여요)
const eduAuthor = (r) => {
  const a = author(r)
  if (!a.id || !isLecturer(a.id)) return a
  a.lecturer = true // 강의자 소개(#/teacher) 쪽은 인정받은 강의자만 있어요 — 인정을 거둔 강의자의 강의에 링크가 남아 '없는 강의자예요'로 가던 것을 막아요 (12-04)
  const u = get('SELECT name_enc, edu_name, birth FROM users WHERE id = ?', a.id)
  if (u?.edu_name && u.name_enc && ageOf(u.birth) >= 19) a.real = NAMEBOX.open(u.name_enc)
  return a
}
const isLecturer = (id) => !!get("SELECT 1 FROM lecturers WHERE user_id = ? AND status = 'ok'", id)
const toStaff = (text, link, except = 0) => all("SELECT id FROM users WHERE role IN ('staff', 'owner') AND status = 'ok' AND id <> ?", except).forEach((s) => note(s.id, 'staff', text, link))
const meOut = (u) => ({ id: u.id, login2fa: !!u.login2fa, eduName: !!u.edu_name, name: tagName(u), tag: { kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank }, role: u.role, guardian: !!u.guardian, status: u.status, until: u.until, reason: u.reason, age: ageOf(u.birth), renamedAt: u.renamed_at || u.created_at, createdAt: u.created_at, warns: u.warns, lecturer: isLecturer(u.id), chatOn: !!u.chat_on, org: get('SELECT o.name, uo.shown FROM user_orgs uo JOIN orgs o ON o.id = uo.org_id WHERE uo.user_id = ? AND o.active = 1', u.id) || null })
// 잠깐 기억해 두기: 모두에게 같은 숫자(지금 들어온 사람 · 이번 주 모여봄 · 모두의 목표)는 몇 초~몇십 초 늦어도 괜찮아요.
// 요청마다 표를 처음부터 끝까지 다시 세면 회원 2000명 · 동시 접속 2000 에서 서버 CPU 의 절반 넘게를 여기에 써요 (2026-12-02 부하 시험)
const keepFor = (ms, fn) => {
  let at = -Infinity
  let v
  return () => {
    const t = now()
    if (t - at > ms) {
      v = fn()
      at = t
    }
    return v
  }
}
const liveCount = keepFor(10_000, () => get('SELECT COUNT(*) n FROM users WHERE seen_at > ? AND status <> ?', now() - 5 * 60_000, 'left').n)
const blockedBy = (uid) => all('SELECT blocked FROM blocks WHERE user_id = ?', uid).map((r) => r.blocked)
const canWrite = (u) => {
  if (u.status === 'suspended') fail(403, 'suspended', `${new Date(u.until).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric' })}까지 글 · 댓글을 쓸 수 없어요 · 이유: ${u.reason || '이용 규칙'}`)
}
function checked(...parts) {
  const c = checkText(...parts)
  if (c.found.length) fail(400, 'check', `${josa(c.found.map((f) => f.label).join(' · '), '이', '가')} 보여요. 빼고 다시 올려 주세요`, { found: c.found })
  return c
}
// 모임 · 방 이름과 소개는 누구에게나 보여서, 욕설로 보이는 낱말이 있으면 처음부터 받지 않아요
function cleanName(...parts) {
  const w = profOn() ? PROF.mask(parts.filter(Boolean).join('\n')).words : []
  if (w.length) fail(400, 'prof', `이름 · 소개에 쓸 수 없는 낱말이 있어요: "${w[0]}". 다른 말로 바꿔 주세요`)
}
// 그루밍 신호(따로 만나자 · 사진 보내 · 비밀로 하자 …)가 보이면 한 번 되묻고(groom), 그래도 올리면(groomOk) 올린 뒤 운영진에게만 알려요
//   되물을 때 '올리면 운영진이 한 번 살펴봐요'라고 미리 말해요 · 신고한 사람 칸은 비워 둬요(낱말 규칙)
const groomAsk = (c, b) => (c.groom && !b.groomOk ? { groom: true, word: c.groom } : null)
function groomFlag(type, id, c) {
  if (!c.groom) return
  run('INSERT INTO reports(type, target, reporter, reason, memo, created_at) VALUES(?, ?, NULL, ?, ?, ?)', type, id, REASONS[1], `낱말 규칙이 먼저 알렸어요 · "${c.groom}"`, now())
  toStaff(`따로 만나자 · 사진 같은 말이 들어간 ${KO[type]}이 올라왔어요. 확인해 주세요.`, `#/admin/target/${type}/${id}`)
}

// ── 쿠키 · 세션 ──
const cookies = (req) => Object.fromEntries(String(req.headers.cookie || '').split(';').map((p) => p.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => {
  try {
    return [k, decodeURIComponent(v.join('='))]
  } catch {
    return [k, ''] // 잘못된 % 가 섞인 쿠키는 없는 것으로 봐요
  }
}))
const isHttps = (req) => req.socket.encrypted || (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https')
const clientIp = (req) => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim()) || req.socket.remoteAddress || '?'
const cookie = (req, value, ms) => `mb_s=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${isHttps(req) ? '; Secure' : ''}`
function userFrom(req) {
  const tok = cookies(req).mb_s
  if (!tok || tok.length !== 64) return null
  const s = get('SELECT * FROM sessions WHERE token = ?', sha(tok))
  if (!s) return null
  const t = now()
  if (s.seen_at < t - SESSION_MS) {
    run('DELETE FROM sessions WHERE token = ?', s.token)
    return null
  }
  let u = get('SELECT * FROM users WHERE id = ?', s.user_id)
  if (!u || u.status === 'left' || u.status === 'banned') return null
  if (u.status === 'suspended' && u.until && u.until < t) {
    run("UPDATE users SET status = 'ok', until = NULL, reason = NULL WHERE id = ?", u.id)
    u = { ...u, status: 'ok', until: null, reason: null }
  }
  if (t - s.seen_at > 60_000) run('UPDATE sessions SET seen_at = ? WHERE token = ?', t, s.token)
  if (!u.seen_at || t - u.seen_at > 30_000) run('UPDATE users SET seen_at = ? WHERE id = ?', t, u.id)
  return Object.assign(u, { _sid: s.token, _mfa: s.mfa_at || 0 })
}
// 로그인 기기 이름: 기기 · 브라우저 이름만 남겨요 (User-Agent 원문 · IP 는 남기지 않아요)
const deviceOf = (ua = '') => {
  const os = /iPad/.test(ua) ? '아이패드' : /iPhone/.test(ua) ? '아이폰' : /Android/.test(ua) ? '안드로이드' : /CrOS/.test(ua) ? '크롬북' : /Mac OS X|Macintosh/.test(ua) ? '맥' : /Windows/.test(ua) ? '윈도우' : /Linux/.test(ua) ? '리눅스' : '알 수 없는 기기'
  const br = /Edg\//.test(ua) ? '엣지' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Whale/.test(ua) ? '웨일' : /Firefox|FxiOS/.test(ua) ? '파이어폭스' : /Chrome|CriOS/.test(ua) ? '크롬' : /Safari/.test(ua) ? '사파리' : '브라우저'
  return `${os} · ${br}`
}
function startSession(ctx, u) {
  const tok = newToken()
  run('INSERT INTO sessions(token, user_id, created_at, seen_at, device) VALUES(?, ?, ?, ?, ?)', sha(tok), u.id, now(), now(), deviceOf(String(ctx.req.headers['user-agent'] || '')))
  run('UPDATE users SET seen_at = ? WHERE id = ?', now(), u.id)
  ctx.headers = { 'Set-Cookie': cookie(ctx.req, tok, SESSION_MS) }
}
const DUMMY = await hashPass(randomBytes(8).toString('hex')) // 없는 아이디도 같은 시간이 걸리게

// ── 이름표 뽑기: 지금 쓰는 사람과 겹치지 않게 ──
function drawTag(kind) {
  for (let i = 0; i < 60; i++) {
    const t = NAMES.random(kind)
    if (!get("SELECT 1 FROM users WHERE kind = ? AND animal = ? AND mod = ? AND IFNULL(rank, '') = ? AND status <> 'left'", t.kind, t.animal, t.mod, t.rank || '')) return t
  }
  // 거의 다 쓴 종류: 무작위로 60번 뽑아 못 찾았으면 남은 이름표 가운데서 골라요 (95% 넘게 쓰이면 무작위로는 잘 안 걸려요)
  const used = new Set(all("SELECT animal, mod, IFNULL(rank, '') r FROM users WHERE kind = ? AND status <> 'left'", kind).map((u) => `${u.animal}|${u.mod}|${u.r}`))
  const free = NAMES.every(kind).filter((t) => !used.has(`${t.animal}|${t.mod}|${t.rank || ''}`))
  if (free.length) return free[Math.floor(Math.random() * free.length)]
  fail(503, 'full', '이름표를 다 썼어요. 다른 종류를 골라 주세요')
}
// 이름표가 얼마나 쓰였는지 (운영실 시스템 · 90% 를 넘으면 운영진에게 한 번 알려요)
const tagUse = () => Object.entries(NAMES.count).map(([kind, total]) => ({ kind, total, used: get("SELECT COUNT(*) n FROM users WHERE kind = ? AND status <> 'left' AND role <> 'guest'", kind).n }))
function tagWatch(kind) {
  const u = tagUse().find((x) => x.kind === kind)
  if (!u || u.used < u.total * 0.9 || setting(`tag_warn_${kind}`)) return
  setting(`tag_warn_${kind}`, String(now()))
  toStaff(`${kind} 이름표가 90% 넘게 쓰였어요 (${u.used} / ${u.total}). 더 늘리려면 이름표 파일에 꾸밈말을 더해요.`, '#/admin/system')
}
function tagRule(kind, age) {
  if (!['동물', '빵', '회사원'].includes(kind)) fail(400, 'kind', '이름표 종류를 골라 주세요')
  if (kind === '회사원' && age < 20) fail(403, 'adult', '회사원 이름표는 만 20세 이상만 고를 수 있어요')
}

// ── 오늘의 질문: 예약한 질문이 없으면 차례대로 ──
const FIRST_DAY = '2026-11-30'
function questionOf(day) {
  const fixed = get('SELECT id, text FROM questions WHERE day = ?', day)
  if (fixed) return fixed
  const pool = all('SELECT id, text FROM questions WHERE day IS NULL ORDER BY id')
  if (!pool.length) return { id: 0, text: '오늘 기분을 한 줄로 말하면?' }
  const n = Math.round((dayStart(day) - dayStart(FIRST_DAY)) / DAY)
  return pool[((n % pool.length) + pool.length) % pool.length]
}

// ── 신고 대상 ──
function targetRow(type, id) {
  const t = typeof type === 'string' ? TABLE[type] : null // ['post'] 도 표 찾기에서는 'post' 로 읽혀요 — 글자만 받아요 (12-04)
  if (!t) fail(400, 'type', '잘못된 대상이에요')
  const r = get(`SELECT * FROM ${t} WHERE id = ?`, intId(id))
  if (!r) fail(404, 'gone', '없는 글이에요')
  return r
}
const snippet = (type, r) => (type === 'post' ? `${r.title} — ${r.body}` : type === 'lesson' ? `${r.title} — ${plainOf(blocksOf(r.body))}` : r.body).slice(0, 80)
// ── 욕설 · 비속어: 새로 쓰거나 고친 글 · 댓글 · 답 · 채팅에서 찾으면 그 낱말만 가려 두고(원문은 orig 에), 운영진이 넘기면 되돌려요 ──
const PROF_TB = { __proto__: null, post: 'posts', comment: 'comments', answer: 'answers', chat: 'chats' }
const origOf = (r) => {
  try {
    return r?.orig ? JSON.parse(r.orig) : {}
  } catch {
    return {}
  }
}
// 쓴 사람 본인에게는 원문을 보여 줘요 (고칠 수 있게) · 다른 사람에게는 가린 글
const mineOrig = (r, uid, k) => (r.orig && r.user_id === uid && r.user_id !== GUEST_ID ? origOf(r)[k] ?? r[k] : r[k])
let profNoteAt = 0
const profHits = new Map()
const profDone = (type, id, result) => run("UPDATE reports SET status = 'dismissed', handled_at = ?, result = ? WHERE type = ? AND target = ? AND reporter IS NULL AND status = 'open' AND memo LIKE '비속어 사전%'", now(), result, type, id)
// 사전이 바뀌면(낱말을 빼거나 예외를 더하면) 가려 둔 것을 다시 봐서, 이제 욕설이 아닌 것은 원문으로 되돌려요
function profRecheck() {
  if (!profOn()) return 0
  let n = 0
  for (const [type, tb] of Object.entries(PROF_TB)) for (const r of all(`SELECT * FROM ${tb} WHERE orig IS NOT NULL AND hidden = 0 AND deleted = 0`)) {
    const o = origOf(r)
    if (PROF.mask([o.title, o.body].filter(Boolean).join('\n')).words.length) continue
    profRestore(type, r.id)
    profDone(type, r.id, 'dict')
    n++
  }
  if (n) console.log(`[사전] 다시 보니 욕설이 아닌 ${n}개를 원문으로 되돌렸어요`)
  return n
}
function profApply(type, r) {
  const tb = PROF_TB[type]
  const t = now()
  const none = { words: [] }
  const mt = profOn() && type === 'post' ? PROF.mask(r.title) : none
  const mb = profOn() ? PROF.mask(r.body) : none
  const words = [...new Set([...mt.words, ...mb.words])]
  if (!words.length) {
    if (r.orig) profDone(type, r.id, 'fixed') // 쓴 사람이 고쳐서 풀렸으면 사전이 올린 신고도 닫아요
    return run(`UPDATE ${tb} SET orig = NULL, prof_at = ? WHERE id = ?`, t, r.id)
  }
  if (type === 'post') run('UPDATE posts SET orig = ?, title = ?, body = ?, prof_at = ? WHERE id = ?', JSON.stringify({ title: r.title, body: r.body }), mt.text, mb.text, t, r.id)
  else run(`UPDATE ${tb} SET orig = ?, body = ?, prof_at = ? WHERE id = ?`, JSON.stringify({ body: r.body }), mb.text, t, r.id)
  if (!get("SELECT 1 FROM reports WHERE type = ? AND target = ? AND reporter IS NULL AND status = 'open' AND memo LIKE '비속어 사전%'", type, r.id)) run('INSERT INTO reports(type, target, reporter, reason, memo, created_at) VALUES(?, ?, NULL, ?, ?, ?)', type, r.id, REASONS[3], `비속어 사전이 먼저 알렸어요 · ${words.slice(0, 5).map((w) => `"${w}"`).join(' ')}`, t)
  if (!r.orig && r.user_id !== GUEST_ID) {
    // 쓴 사람에게: 왜 가려졌는지 · 어떻게 풀리는지 (글 · 댓글은 고치면 바로 풀려요)
    const canEdit = type === 'post' || type === 'comment'
    note(r.user_id, 'mod', `내 ${KO[type]}의 낱말 하나가 다른 사람에게 가려져 보여요. 자동으로 걸린 것이라 틀릴 수 있어요. ${canEdit ? '그 낱말만 고치면 바로 풀려요. ' : ''}그대로 두어도 운영진이 보고, 괜찮은 말이면 되돌려 놓을게요.`, type === 'post' ? `#/post/${r.id}` : type === 'comment' ? `#/post/${r.post_id}/c/${r.id}` : null)
    // 한 주에 다섯 번 가려진 회원은 운영진에게 한 번 알려요 (서버를 다시 켜면 처음부터 세요)
    const hits = [...(profHits.get(r.user_id) || []), t].filter((x) => x > t - 7 * DAY)
    profHits.set(r.user_id, hits)
    if (hits.length === 5) toStaff('한 회원의 글에서 이번 주에 욕설로 보이는 낱말이 다섯 번 가려졌어요. 회원 화면에서 살펴봐 주세요.', `#/admin/member/${r.user_id}`)
  }
  // 운영진 알림은 3분에 한 번만 (욕이 여러 개 이어져도 알림이 쏟아지지 않게 · 신고 목록에는 모두 들어가요)
  if (t - profNoteAt > 180_000) {
    profNoteAt = t
    toStaff(`욕설 · 비속어로 보이는 낱말을 가려 둔 ${KO[type]}이 있어요. 넘길지 숨길지 정해 주세요.`, `#/admin/target/${type}/${r.id}`)
  }
}
// 이번 요청으로 새로 생기거나 고쳐진 줄만 살펴봐요 (prof_at 으로 두 번 보지 않아요)
//   created_at · edited_at 색인으로 두 번 나눠 물어요 (OR 로 한 번에 물으면 색인을 못 타고 글이 쌓일수록 느려져요)
function profScan(t0) {
  for (const [type, tb] of Object.entries(PROF_TB)) {
    const rows = all(`SELECT * FROM ${tb} WHERE created_at >= ? AND prof_at IS NULL AND deleted = 0`, t0)
    if (type === 'post' || type === 'comment') rows.push(...all(`SELECT * FROM ${tb} WHERE edited_at >= ? AND (prof_at IS NULL OR prof_at < edited_at) AND deleted = 0 AND NOT (created_at >= ? AND prof_at IS NULL)`, t0, t0))
    for (const r of rows) profApply(type, r)
  }
}
// 운영진이 '문제 없음'으로 넘기면 원문으로 되돌려요
function profRestore(type, id) {
  const tb = PROF_TB[type]
  const r = tb && get(`SELECT * FROM ${tb} WHERE id = ?`, id)
  if (!r?.orig) return
  const o = origOf(r)
  if (type === 'post') run('UPDATE posts SET title = ?, body = ?, orig = NULL, prof_at = ? WHERE id = ?', o.title ?? r.title, o.body ?? r.body, now(), r.id)
  else run(`UPDATE ${tb} SET body = ?, orig = NULL, prof_at = ? WHERE id = ?`, o.body ?? r.body, now(), r.id)
}
function hideTarget(type, id, reason, staffId) {
  const r = targetRow(type, id)
  run(`UPDATE ${TABLE[type]} SET hidden = 1, hidden_reason = ?, hidden_by = ? WHERE id = ?`, reason, staffId, r.id)
  note(r.user_id, 'mod', `${josa(KO[type], '을', '를')} 운영진이 숨겼어요 · 이유: ${reason}. 억울하면 '다시 봐 달라고' 요청할 수 있어요.`, type === 'post' ? `#/post/${r.id}` : type === 'lesson' ? `#/lesson/${r.id}` : type === 'lq' ? `#/lesson/${r.lesson_id}` : null)
  closeReports(type, r.id, 'hidden', staffId, reason)
  return r
}
function closeReports(type, id, result, staffId, reason = '') {
  if (result !== 'hidden') profRestore(type, id) // 넘기면 가려 둔 낱말을 되돌려요
  const open = all("SELECT id, reporter FROM reports WHERE type = ? AND target = ? AND status = 'open'", type, id)
  run("UPDATE reports SET status = ?, handled_by = ?, handled_at = ?, result = ? WHERE type = ? AND target = ? AND status = 'open'", result === 'hidden' ? 'done' : 'dismissed', staffId, now(), result, type, id)
  for (const rp of open) if (rp.reporter) note(rp.reporter, 'report', result === 'hidden' ? `신고한 ${josa(KO[type], '을', '를')} 운영진이 숨겼어요${reason ? ` · 이유: ${reason}` : ''}. 알려 줘서 고마워요.` : `신고한 ${josa(KO[type], '을', '를')} 운영진이 살펴봤어요. 이용 규칙에 어긋나지 않는다고 봤어요. 보기 싫으면 차단할 수 있어요.`, '#/myreports')
}

// ── 공부 시간 계산 (한국 날짜 기준) ──
const STALE = 10 * 60_000 // 10분 넘게 소식이 없으면 그때까지만 세요
const endOf = (s, t) => s.ended_at ?? Math.min(t, s.ping_at + STALE)
const overlap = (s, a, b, t) => Math.max(0, Math.min(endOf(s, t), b) - Math.max(s.started_at, a))
const minsOn = (sessions, day, t) => {
  const a = dayStart(day)
  return Math.round(sessions.reduce((m, s) => m + overlap(s, a, a + DAY, t), 0) / 60_000)
}
function studyOf(u) {
  const t = now()
  const today = dayOf(t)
  const monthFirst = `${today.slice(0, 8)}01`
  const since = Math.min(dayStart(monthFirst), dayStart(addDays(today, -6)))
  const ss = all('SELECT * FROM study WHERE user_id = ? AND (ended_at IS NULL OR ended_at > ?) ORDER BY started_at', u.id, since)
  const a = dayStart(today)
  const bySubject = {}
  for (const s of ss) {
    const m = overlap(s, a, a + DAY, t) / 60_000
    if (m > 0) bySubject[s.subject] = Math.round((bySubject[s.subject] || 0) + m)
  }
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(today, i - 6)
    const by = {}
    for (const s of ss) {
      const m = overlap(s, dayStart(d), dayStart(d) + DAY, t) / 60_000
      if (m > 0) by[s.subject] = Math.round((by[s.subject] || 0) + m)
    }
    return { day: d, mins: Object.values(by).reduce((x, y) => x + y, 0), by }
  })
  const daysInMonth = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0).getDate()
  const month = Array.from({ length: daysInMonth }, (_, i) => {
    const d = `${today.slice(0, 8)}${String(i + 1).padStart(2, '0')}`
    return d > today ? null : minsOn(ss, d, t)
  })
  // 오늘 타임테이블: 10분 한 칸, 가장 오래 한 과목 색
  const cells = {}
  for (let c = 0; c < 144; c++) {
    const c0 = a + c * 600_000
    let best = null
    let bestM = 0
    for (const s of ss) {
      const m = overlap(s, c0, c0 + 600_000, t)
      if (m > bestM) [best, bestM] = [s.subject, m]
    }
    if (bestM >= 120_000) cells[c] = best
  }
  const hours = Object.keys(cells).map((c) => Math.floor(c / 6))
  const nowH = hourOf(t)
  const from = Math.max(0, Math.min(nowH - 2, ...hours))
  const to = Math.min(23, Math.max(from + 5, nowH, ...hours))
  const active = ss.find((s) => !s.ended_at && s.ping_at > t - STALE)
  return {
    today: { day: today, total: Object.values(bySubject).reduce((x, y) => x + y, 0), bySubject },
    week,
    month: { ym: today.slice(0, 7), first: new Date(`${monthFirst}T00:00:00+09:00`).getUTCDay(), days: month },
    table: { from, to, cells },
    active: active ? { id: active.id, subject: active.subject, room: active.room, startedAt: active.started_at, todayBefore: minsOn(ss.filter((s) => s !== active), today, t) } : null,
    ddays: all('SELECT id, title, day FROM ddays WHERE user_id = ? AND day >= ? ORDER BY day', u.id, today).map((d) => ({ ...d, left: Math.round((dayStart(d.day) - dayStart(today)) / DAY) })),
    todos: all('SELECT id, text, subject, minutes, done FROM todos WHERE user_id = ? AND day = ? ORDER BY id', u.id, today),
    rooms: [...[...Object.entries(ROOMS), ...meetRooms(u.id)].map(([id, name]) => ({ id, name })), ...userRooms(u.id)].map(({ id, name, ...x }) => ({ ...x, id, name, count: get('SELECT COUNT(DISTINCT user_id) n FROM study WHERE room = ? AND ended_at IS NULL AND ping_at > ?', id, t - STALE).n })),
    goal: u.goal_day || 180, goalWeek: u.goal_week || 0,
  }
}
function closeStudy(uid, at = now()) {
  const open = get('SELECT * FROM study WHERE user_id = ? AND ended_at IS NULL', uid)
  if (open) run('UPDATE study SET ended_at = ? WHERE id = ?', Math.max(open.started_at, Math.min(at, open.ping_at + STALE, now())), open.id)
  return open
}

// ── 운영 책임자 계정 (.env 의 OWNER_LOGIN · OWNER_PASSWORD) ──
if (env.OWNER_LOGIN && env.OWNER_PASSWORD) {
  const login = String(env.OWNER_LOGIN).toLowerCase()
  const ex = get('SELECT id, role FROM users WHERE login = ?', login)
  if (!ex) {
    const t = drawTag('동물')
    run("INSERT INTO users(login, pw, kind, animal, mod, rank, role, guardian, created_at) VALUES(?, ?, ?, ?, ?, NULL, 'owner', 0, ?)", login, await hashPass(env.OWNER_PASSWORD), t.kind, t.animal, t.mod, now())
    console.log(`[모여봄] 운영 책임자 계정을 만들었어요: ${login} (${tagName(t)})`)
  } else if (ex.role !== 'owner') run("UPDATE users SET role = 'owner' WHERE id = ?", ex.id)
} else console.warn('[모여봄] OWNER_LOGIN · OWNER_PASSWORD 가 없어서 운영실에 들어갈 계정이 없어요.')

// ── 에듀 첫 강의: 처음 켤 때 한 번만 운영 책임자 이름으로 넣어요 (지워도 다시 넣지 않아요) ──
const ownerRow = get("SELECT id FROM users WHERE role = 'owner' AND status = 'ok' ORDER BY id LIMIT 1")
if (ownerRow && !setting('edu_starter')) {
  tx(() => {
    if (!isLecturer(ownerRow.id)) run("INSERT INTO lecturers(user_id, topic, level, sample, status, created_at, decided_at, note) VALUES(?, ?, ?, ?, 'ok', ?, ?, '운영 책임자 · 첫 강의')", ownerRow.id, STARTER.title, STARTER.level, STARTER.intro, now(), now())
    const cid = run('INSERT INTO courses(user_id, title, subject, level, intro, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?)', ownerRow.id, STARTER.title, STARTER.subject, STARTER.level, STARTER.intro, now(), now()).lastInsertRowid
    STARTER.lessons.forEach((l, i) => run('INSERT INTO lessons(course_id, user_id, no, title, body, open, created_at, updated_at) VALUES(?, ?, ?, ?, ?, 1, ?, ?)', cid, ownerRow.id, i + 1, l.title, JSON.stringify(l.blocks), now(), now()))
    setting('edu_starter', '1')
  })
  console.log(`[모여봄] 에듀 첫 강의 '${STARTER.title}' ${STARTER.lessons.length}강을 넣었어요`)
}
// 공부법 · 시간 관리 강의도 한 번만 (이미 돌아가던 서버에도 다음에 켤 때 들어가요)
if (ownerRow && !setting('edu_starter2')) {
  tx(() => {
    STARTERS2.forEach((c, k) => {
      const t2 = now() - 1000 * (k + 1) // 같은 순간에 넣으면 목록 차례가 흔들려서 1초씩 앞으로 (처음 켠 서버에서는 파이썬 강의가 맨 앞)
      const cid = run('INSERT INTO courses(user_id, title, subject, level, intro, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?)', ownerRow.id, c.title, c.subject, c.level, c.intro, t2, t2).lastInsertRowid
      c.lessons.forEach((l, i) => run('INSERT INTO lessons(course_id, user_id, no, title, body, open, created_at, updated_at) VALUES(?, ?, ?, ?, ?, 1, ?, ?)', cid, ownerRow.id, i + 1, l.title, JSON.stringify(l.blocks), t2, t2))
    })
    setting('edu_starter2', '1')
  })
  console.log(`[모여봄] 에듀 강의 ${STARTERS2.map((c) => `'${c.title}'`).join(' · ')}을 넣었어요`)
}

// 과목별 공부법 · 수행평가 준비 강의도 한 번만
if (ownerRow && !setting('edu_starter3')) {
  tx(() => {
    STARTERS3.forEach((c, k) => {
      const t3 = now() - 1000 * (k + 3)
      const cid = run('INSERT INTO courses(user_id, title, subject, level, intro, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?)', ownerRow.id, c.title, c.subject, c.level, c.intro, t3, t3).lastInsertRowid
      c.lessons.forEach((l, i) => run('INSERT INTO lessons(course_id, user_id, no, title, body, open, created_at, updated_at) VALUES(?, ?, ?, ?, ?, 1, ?, ?)', cid, ownerRow.id, i + 1, l.title, JSON.stringify(l.blocks), t3, t3))
    })
    setting('edu_starter3', '1')
  })
  console.log(`[모여봄] 에듀 강의 ${STARTERS3.map((c) => `'${c.title}'`).join(' · ')}을 넣었어요`)
}

// ── 손님 글이 붙는 자리: 로그인하지 않은 사람의 글은 모두 이 자리에 '지나가던 ○○'로 붙어요 ──
GUEST_ID = get("SELECT id FROM users WHERE login = '__guest__'")?.id || run("INSERT INTO users(login, kind, animal, mod, role, status, created_at) VALUES('__guest__', '동물', '손님', '지나가던', 'guest', 'system', ?)", now()).lastInsertRowid
const staffLike = (u) => !!u && ['staff', 'owner'].includes(u.role) && u.status === 'ok' // 쉬는 중(suspended)인 운영진은 운영진 권한을 쓰지 못해요

// ── 소속: 이름표 옆에 붙는 동아리 · 프로그램 이름 (보이기로 한 사람만) ──
function loadOrgs() {
  ORGMAP.clear()
  for (const r of all('SELECT uo.user_id, o.name FROM user_orgs uo JOIN orgs o ON o.id = uo.org_id WHERE uo.shown = 1 AND o.active = 1')) ORGMAP.set(r.user_id, r.name)
}
loadOrgs()
const codeView = (c) => String(c || '').replace(/(.{4})(?=.)/g, '$1-')

// ── 모임 ──
const meetRow = (id) => get('SELECT * FROM meets WHERE id = ?', intId(id))
const memberOf = (meetId, uid) => (uid ? get('SELECT * FROM meet_members WHERE meet_id = ? AND user_id = ?', meetId, uid) : null)
const meetRole = (meetId, uid) => {
  const mm = memberOf(meetId, uid)
  return mm && mm.status === 'ok' ? mm.role : null
}
// 읽을 수 있는지: 잠긴 모임 · 미성년자 제한은 들어간 사람(과 운영진)만
function meetSee(meetId, user) {
  const m = meetRow(meetId)
  if (!m || (m.status !== 'ok' && !staffLike(user))) fail(404, 'gone', '없는 모임이에요')
  if ((m.locked || m.adult) && !staffLike(user) && !meetRole(m.id, user?.id)) fail(403, 'meet', m.locked ? '잠긴 모임이에요. 들어간 사람만 볼 수 있어요' : '미성년자 제한 모임이에요. 들어간 사람만 볼 수 있어요')
  return m
}
// 글을 쓸 수 있는지: 모임에 들어간 사람만
function meetMember(user, meetId) {
  const m = meetRow(meetId)
  if (!m || m.status !== 'ok') fail(404, 'gone', '없는 모임이에요')
  if (!meetRole(m.id, user.id)) fail(403, 'meet', '모임에 들어간 사람만 글을 써요')
  return m
}
function meetRooms(uid) {
  return all("SELECT m.id, m.name FROM meets m JOIN meet_members x ON x.meet_id = m.id WHERE x.user_id = ? AND x.status = 'ok' AND m.status = 'ok' AND m.study = 1", uid).map((m) => [`m${m.id}`, `${m.name} 공부방`])
}
// 회원이 여는 공부방 (id 는 r번호): 공개는 누구나 · 비공개는 연 사람과 초대 코드로 들어온 사람만
let roomSweepAt = 0
const userRoom = (id) => {
  const k = /^r(\d+)$/.exec(String(id || ''))
  return k ? get('SELECT * FROM study_rooms WHERE id = ? AND closed = 0', Number(k[1])) : null
}
const userRoomOk = (r, uid) => !!r && (!r.private || r.owner_id === uid || !!get('SELECT 1 FROM study_room_members WHERE room_id = ? AND user_id = ?', r.id, uid))
function userRooms(uid) {
  const t = now()
  if (t - roomSweepAt > 600_000) {
    roomSweepAt = t
    run('UPDATE study_rooms SET closed = 1 WHERE closed = 0 AND last_at < ?', t - 14 * DAY) // 14일 동안 아무도 공부하지 않은 방은 닫아요
  }
  const mine = all('SELECT * FROM study_rooms WHERE closed = 0 AND (owner_id = ? OR id IN (SELECT room_id FROM study_room_members WHERE user_id = ?)) ORDER BY id', uid, uid)
  const pub = all("SELECT r.* FROM study_rooms r JOIN users u ON u.id = r.owner_id WHERE r.closed = 0 AND r.private = 0 AND r.owner_id <> ? AND u.status = 'ok' AND r.owner_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY r.last_at DESC LIMIT 20", uid, uid)
  return [...mine, ...pub].map((r) => ({ id: `r${r.id}`, name: r.name, user: true, intro: r.intro, private: !!r.private, mine: r.owner_id === uid, code: r.owner_id === uid ? r.code : null, startsAt: r.starts_at && r.starts_at > t - 3_600_000 ? r.starts_at : null })).sort((x, y) => (x.startsAt ? 0 : 1) - (y.startsAt ? 0 : 1) || (x.startsAt || 0) - (y.startsAt || 0)) // 곧 같이 시작하는 방이 맨 위로
}
// 비공개 방 채팅: 지금 그 방에서 공부하는 사람이 셋 이상일 때만 열려요 (둘이서만 하는 채팅은 1:1 쪽지와 같아서)
const ROOM_CHAT_MIN = 3
const roomNow = (room) => get('SELECT COUNT(DISTINCT user_id) n FROM study WHERE room = ? AND ended_at IS NULL AND ping_at > ?', room, now() - STALE).n
const roomChatShut = (room) => !!userRoom(room)?.private && roomNow(room) < ROOM_CHAT_MIN
function roomName(user, id) {
  if (typeof id !== 'string') return null // ['all'] 같은 배열이 'all' 로 읽혀 통과하지 않게 (12-04)
  if (ROOMS[id]) return ROOMS[id]
  const k = /^m(\d+)$/.exec(String(id || ''))
  const m = k && get('SELECT * FROM meets WHERE id = ?', Number(k[1]))
  if (m && m.status === 'ok' && m.study && meetRole(m.id, user.id)) return `${m.name} 공부방`
  const ur = userRoom(id)
  return ur && userRoomOk(ur, user.id) ? ur.name : null
}

// ── 투표 ──
function pollIn(v) {
  if (!v) return null
  const options = (Array.isArray(v.options) ? v.options : []).map((o) => String(o ?? '').trim()).filter(Boolean)
  if (options.length < 2 || options.length > 4) fail(400, 'poll', '투표 보기는 2~4개예요')
  if (options.some((o) => o.length > 40)) fail(400, 'poll', '투표 보기는 40자까지예요')
  return { options, days: [1, 3, 7].includes(Number(v.days)) ? Number(v.days) : 3 }
}
// 결과는 투표한 뒤나 끝난 뒤에 보여요 (손님은 투표를 못 해서 그냥 보여요)
function pollOut(postId, uid) {
  const pl = get('SELECT * FROM polls WHERE post_id = ?', postId)
  if (!pl) return null
  const options = JSON.parse(pl.options)
  const counts = options.map(() => 0)
  for (const r of all('SELECT choice, COUNT(*) n FROM votes WHERE post_id = ? GROUP BY choice', postId)) if (r.choice in counts) counts[r.choice] = r.n
  const mine = uid ? get('SELECT choice FROM votes WHERE post_id = ? AND user_id = ?', postId, uid)?.choice ?? null : null
  const closed = pl.closes_at < now()
  return { options, total: counts.reduce((a, b) => a + b, 0), closesAt: pl.closes_at, closed, mine, counts: mine !== null || closed || !uid ? counts : null }
}

// ── 사진: JPG 만 받고, 위치 같은 숨은 정보(APP1~15 · 주석)를 지워서 저장해요 ──
const MEDIA = join(DATA, 'media')
mkdirSync(MEDIA, { recursive: true })
const uploadsOn = () => setting('uploads') === '1'
function stripJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) fail(400, 'type', 'JPG 사진만 올릴 수 있어요')
  const out = [buf.subarray(0, 2)]
  let i = 2
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) fail(400, 'type', '사진을 읽을 수 없어요')
    const mk = buf[i + 1]
    if (mk === 0xda) {
      out.push(buf.subarray(i))
      return Buffer.concat(out)
    }
    const end = i + 2 + buf.readUInt16BE(i + 2)
    if (end > buf.length) fail(400, 'type', '사진을 읽을 수 없어요')
    if (!((mk >= 0xe1 && mk <= 0xef) || mk === 0xfe)) out.push(buf.subarray(i, end))
    i = end
  }
  return fail(400, 'type', '사진을 읽을 수 없어요')
}
function imagesFor(user, ids) {
  if (!Array.isArray(ids) || !ids.length) return []
  if (!uploadsOn()) fail(403, 'off', '사진 올리기는 아직 꺼져 있어요')
  if (ids.length > 4) fail(400, 'many', '사진은 글 하나에 4장까지예요')
  for (const id of ids) if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id) || !get('SELECT 1 FROM media WHERE id = ? AND user_id = ? AND post_id IS NULL AND notice_id IS NULL AND locked = 0', id, user.id)) fail(400, 'media', '사진을 다시 올려 주세요')
  return [...new Set(ids)]
}
function dropFile(id) {
  for (const f of [`${id}.jpg`, `${id}_s.jpg`]) {
    try {
      unlinkSync(join(MEDIA, f))
    } catch {}
  }
}
// 불법 촬영물로 잠근 원본(locked)은 글을 지우거나 탈퇴해도 남겨요 · 수사 협조가 끝나면 운영 책임자가 따로 지워요
function dropMedia(postId) {
  for (const m of all('SELECT id FROM media WHERE post_id = ? AND locked = 0', postId)) dropFile(m.id)
  run('DELETE FROM media WHERE post_id = ? AND locked = 0', postId)
}
// 파일 내보내기: 읽는 도중 파일이 사라지거나 못 읽어도 서버가 죽지 않게 그 연결만 끊어요
const pipeFile = (file, res) => createReadStream(file).on('error', () => res.destroy()).pipe(res)
// 너무 큰 요청: 연결을 바로 끊지 않고, 오는 것을 버리면서(16MB 까지) 까닭(413)을 돌려줘요.
// 바로 끊으면 화면이 까닭을 못 받고 '인터넷 연결이 끊겼어요'로 잘못 알려요
function drain(req) {
  let left = 16_000_000
  req.removeAllListeners('data')
  req.on('data', (c) => {
    if ((left -= c.length) < 0) req.destroy()
  })
}
function readRaw(req, max) {
  return new Promise((ok, no) => {
    let size = 0
    const parts = []
    req.on('data', (c) => {
      size += c.length
      if (size > max) {
        no(new Fail(413, 'big', '사진이 너무 커요 (4MB 까지)'))
        drain(req)
      } else parts.push(c)
    })
    req.on('end', () => ok(Buffer.concat(parts)))
    req.on('error', no)
  })
}
function serveMedia(req, res, path) {
  const k = /^\/media\/([0-9a-f]{24})(_s)?\.jpg$/.exec(path) // _s: 목록용 작은 판 (없으면 원본)
  const row = k && get('SELECT * FROM media WHERE id = ?', k[1])
  const user = row ? userFrom(req) : null
  let ok = !!row && !row.locked
  if (ok && row.post_id) {
    const post = get('SELECT * FROM posts WHERE id = ?', row.post_id)
    ok = !!post && !post.deleted && (!post.hidden || post.user_id === user?.id || staffLike(user))
    if (ok && post.meet_id) {
      try {
        meetSee(post.meet_id, user)
      } catch {
        ok = false
      }
    }
  } else if (ok) ok = row.notice_id > 0 || row.user_id === user?.id // 공지에 붙은 사진은 누구나 · 아직 붙지 않은 사진은 올린 사람만
  const file = k && join(MEDIA, k[2] && existsSync(join(MEDIA, `${k[1]}_s.jpg`)) ? `${k[1]}_s.jpg` : `${k[1]}.jpg`)
  if (!ok || !existsSync(file)) return send(res, 404, '없는 사진이에요', { 'Content-Type': 'text/plain; charset=utf-8' })
  res.writeHead(200, { ...SEC, 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' })
  pipeFile(file, res)
}

// ── 손님 글쓰기: 만 14세 이상 확인(한 기기에 1년) · 글 비밀번호 · 이름은 한 글 안에서만 같은 '지나가던 ○○' ──
const guestName = (ip, scope) => `지나가던 ${NAMES.animals[parseInt(createHmac('sha256', ipKey).update(`${ip}|${scope}`).digest('hex').slice(0, 8), 16) % NAMES.animals.length]}`
const bannedIp = (ip) => !!get('SELECT 1 FROM ipbans WHERE tag = ? AND (until IS NULL OR until > ?)', IP.tag(ip), now())
function guestGate(ctx) {
  const { body: b, req, ip, user } = ctx
  if (user) fail(400, 'member', '로그인했으면 회원으로 써 주세요')
  if (setting('guest_write') === '0') fail(403, 'off', '지금은 손님 글쓰기를 쉬고 있어요. 가입하면 쓸 수 있어요')
  if (bannedIp(ip)) fail(403, 'banned', '이곳에서는 손님 글을 쓸 수 없어요')
  if (cookies(req).mb_age !== '1') {
    if (!b.age) fail(400, 'age', '만 14세 이상인지 확인해 주세요')
    ctx.headers = { 'Set-Cookie': `mb_age=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${isHttps(req) ? '; Secure' : ''}` }
  }
  const pw = String(b.password || '')
  if (pw.length < 4 || pw.length > 20) fail(400, 'password', '글 비밀번호는 4~20자예요')
  return pw
}
async function guestOwned(ctx, type, id) {
  const r = targetRow(type, id)
  if (r.user_id !== GUEST_ID || r.deleted) fail(403, 'guest', '손님 글만 글 비밀번호로 다룰 수 있어요')
  limit(`gpw:${IP.tag(ctx.ip)}`, 10, 600_000, '글 비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요')
  if (!(await checkPass(String(ctx.body.password || ''), r.guest_pw))) fail(401, 'wrong', '글 비밀번호가 맞지 않아요')
  return r
}

// ════════════════════════ API ════════════════════════
const routes = []
const on = (method, pattern, fn, who = null, opts = {}) => routes.push({ method, re: new RegExp(`^${pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`), fn, who, ...opts })

// ── 처음 · 나 ──
on('GET', '/api/me', ({ user }) => ({
  me: user ? meOut(user) : null,
  config: { version: VERSION, pause: OPS.pauseInfo(), sourceUrl: outUrl(env.SOURCE_URL), termsUrl: docUrl('terms'), privacyUrl: docUrl('privacy'), backupDays: BACKUP_KEEP, club: CFG.club, operator: CFG.operator, guardian: CFG.guardian, guardianContact: CFG.guardianContact, copyright: CFG.copyright, signupOpen: signupOpen(), topics: topicsNow(), reasons: REASONS, stickers: KINDS, tags: TAGS.filter((x) => x !== '투표'), guestWrite: setting('guest_write') !== '0', uploads: setting('uploads') === '1', subjects: SUBJECTS, rooms: ROOMS, eduSubjects: EDU_SUBJECTS, levels: LEVELS, guestReview: setting('guest_review') === '1', youtube: setting('youtube') !== '0', ytList: setting('youtube') !== '0' ? ytList() : [] },
  live: liveCount(),
  unread: user ? get('SELECT COUNT(*) n FROM notes WHERE user_id = ? AND read = 0', user.id).n : 0,
  notices: noticesNow(),
  season: seasonOut(),
  subs: user ? subsOf(user.id) : [],
}))
// 지금 보이는 공지: 올리는 때가 됐고 내리는 때가 지나지 않은 것 (5개까지 · 화면에서 돌려 보여요)
const altOf = (id) => get('SELECT alt FROM media WHERE id = ?', id)?.alt || ''
const noticesNow = () => all('SELECT id, text, title, body, popup, images, created_at AS createdAt FROM notices WHERE active = 1 AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?) ORDER BY id DESC LIMIT 5', now(), now()).map((n) => ({ ...n, popup: !!n.popup, images: n.images ? JSON.parse(n.images) : [], alts: n.images ? JSON.parse(n.images).map(altOf) : [] }))
// 구독한 #주제의 새 글 수 (내 글 · 안 보기로 한 사람 · 숨긴 글은 빼요)
const subsOf = (uid) => all('SELECT s.topic, (SELECT COUNT(*) FROM posts p WHERE p.topic = s.topic AND p.id > s.seen_id AND p.deleted = 0 AND p.hidden = 0 AND p.meet_id IS NULL AND p.user_id <> s.user_id AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = s.user_id)) AS n FROM subs s WHERE s.user_id = ? ORDER BY s.created_at', uid)

// ── 가입 · 로그인 ──
const birthOf = (b) => {
  const age = ageOf(b)
  if (age < 0 || age > 100) fail(400, 'birth', '태어난 해와 달을 골라 주세요')
  if (age < 14) fail(403, 'under14', '모여봄 이야기 공간은 만 14세 이상만 쓸 수 있어요')
  return age
}
on('GET', '/api/names/draw', ({ q, ip }) => {
  limit(`draw:${ip}`, 600, 600_000) // 수련관 와이파이처럼 한 IP 뒤에 여러 명이 있어요
  const age = birthOf(q.birth)
  tagRule(q.kind || '동물', age)
  return { tag: drawTag(q.kind || '동물') }
})
on('POST', '/api/signup', async (ctx) => {
  const { body: b, ip } = ctx
  if (!signupOpen()) fail(403, 'closed', '지금은 시험 운영 중이라 가입이 열리지 않아요')
  limit(`signup:${ip}`, 60, 3_600_000, '이곳에서 한 시간 동안 가입이 너무 많았어요. 잠시 뒤에 다시 해 주세요') // 한 와이파이에서 한 반(30~40명)이 같이 가입해도 되게
  const login = String(b.login || '').trim().toLowerCase()
  const name = String(b.name ?? '').replace(/\s+/g, ' ').trim()
  if (!/^[가-힣a-zA-Z][가-힣a-zA-Z ]{0,18}[가-힣a-zA-Z]$/.test(name)) fail(400, 'name', '실명을 한글이나 영어로 2~20자 써 주세요')
  if (!/^[a-z0-9_]{4,20}$/.test(login)) fail(400, 'login', '아이디는 영어 소문자 · 숫자 · _ 로 4~20자예요')
  if (/^\d{9,}$/.test(login)) fail(400, 'login', '전화번호 같은 아이디는 쓸 수 없어요')
  const pw = String(b.password || '')
  pwRule(pw, login)
  const age = birthOf(b.birth)
  const t = { kind: b.kind, animal: b.animal, mod: b.mod, rank: b.rank || null }
  tagRule(t.kind, age)
  if (!NAMES.valid(t)) fail(400, 'tag', '이름표를 다시 뽑아 주세요')
  if (!b.agree) fail(400, 'agree', '이용 규칙에 동의해 주세요')
  if (get('SELECT 1 FROM users WHERE login = ?', login)) fail(409, 'taken', '이미 쓰는 아이디예요')
  const code = newCode()
  let id
  try {
    id = run("INSERT INTO users(login, pw, birth, kind, animal, mod, rank, recovery, created_at, name_enc) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", login, await hashPass(pw), b.birth, t.kind, t.animal, t.mod, t.rank, await hashPass(normCode(code)), now(), NAMEBOX.seal(name)).lastInsertRowid
  } catch (e) {
    if (/UNIQUE.*users\.login\b/.test(String(e.message))) fail(409, 'taken', '이미 쓰는 아이디예요') // 같은 아이디로 동시에 가입하면 이름표 안내가 나가던 것 (12-04)
    if (String(e.message).includes('UNIQUE')) fail(409, 'tagtaken', '방금 다른 사람이 그 이름표를 가져갔어요. 다시 뽑아 주세요')
    throw e
  }
  const u = get('SELECT * FROM users WHERE id = ?', id)
  note(u.id, 'hello', '모여봄에 온 걸 환영해요. 오늘의 질문부터 답해 볼까요?', '#/feed')
  tagWatch(u.kind)
  opsHook?.signup(IP.tag(ip)) // 운영실 '가입 몰림' (되돌릴 수 없는 IP 꼬리표만)
  startSession(ctx, u)
  return { me: meOut(u), recovery: code }
})
on('POST', '/api/login', async (ctx) => {
  const { body: b, ip } = ctx
  // 아이디는 20자까지라 앞 40자만 봐요: 64KB 짜리 아이디로 속도 제한 표(메모리)를 부풀리지 못하게 (12-04 보안 점검)
  const login = String(b.login || '').trim().toLowerCase().slice(0, 40)
  limit(`login:${ip}`, 100, 600_000)
  limit(`login:${ip}:${login}`, 10, 600_000, '로그인을 너무 많이 틀렸어요. 10분 뒤에 다시 해 주세요')
  const u = get("SELECT * FROM users WHERE login = ? AND status <> 'left'", login)
  const okPw = await checkPass(String(b.password || ''), u?.pw || DUMMY)
  if (!u || !okPw) {
    opsHook?.loginFail(IP.tag(ip)) // 운영실 '로그인 실패' (아이디는 남기지 않고 IP 꼬리표만)
    fail(401, 'wrong', '아이디나 비밀번호가 맞지 않아요')
  }
  if (u.status === 'banned') fail(403, 'banned', `모여봄을 더는 쓸 수 없어요 · 이유: ${u.reason || '이용 규칙'}`)
  if (u.login2fa && u.login_totp) {
    const raw = String(b.code || '').trim()
    if (!raw) fail(401, 'code2', '인증 앱의 6자리도 넣어 주세요', { need2fa: true })
    limit(`login2:${u.id}`, 8, 600_000, '6자리를 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요')
    // 하루 30번까지: 10분에 8번만으로는 비밀번호를 아는 사람이 몇 주 동안 6자리를 맞혀 볼 수 있어요 (12-04 보안 점검 · 잊었으면 복구 코드로)
    limit(`login2d:${u.id}`, 30, DAY, '오늘 6자리를 너무 많이 넣었어요. 내일 다시 하거나 복구 코드로 비밀번호를 바꿔 주세요')
    const code = raw.replace(/\D/g, '')
    const sec = TOTPBOX.open(u.login_totp)
    const okTotp = /^[\d\s]+$/.test(raw) && code.length === 6 && [0, -1, 1].some((x) => totp(sec, now() + x * 30_000) === code)
    // 인증 앱을 잃었을 때: 예비 코드 하나를 6자리 대신 (한 번 쓰면 없어져요)
    let bk = []
    try { bk = JSON.parse(u.login_backup || '[]') } catch {}
    const bi = okTotp ? -1 : bk.indexOf(sha(normCode(raw)))
    if (!okTotp && bi < 0) {
      // 비밀번호는 맞았는데 6자리가 틀렸어요: 비밀번호가 새어 나갔을 수 있으니 본인에게 알려요 (한 시간에 한 번)
      if (!(seen.get(`miss2:${u.id}`) > now())) {
        seen.set(`miss2:${u.id}`, now() + 3_600_000)
        note(u.id, 'safe', '비밀번호는 맞았는데 6자리가 틀린 로그인이 있었어요. 내가 한 일이 아니면 지금 비밀번호를 바꿔 주세요.', '#/settings')
      }
      fail(401, 'code2', '6자리가 맞지 않아요. 인증 앱의 지금 숫자나 예비 코드를 넣어 주세요', { need2fa: true })
    }
    if (bi >= 0) {
      bk.splice(bi, 1)
      run('UPDATE users SET login_backup = ? WHERE id = ?', JSON.stringify(bk), u.id)
      note(u.id, 'safe', `예비 코드로 로그인했어요 · 남은 예비 코드 ${bk.length}개. 인증 앱을 잃었다면 설정에서 2단계 확인을 껐다가 다시 켜 주세요.`, '#/settings')
    }
  }
  // 처음 보는 기기(기기 · 브라우저 이름)로 들어오면 알림 한 줄 (첫 로그인은 빼요 · 이름은 10개까지만 기억해요)
  const dev = deviceOf(String(ctx.req.headers['user-agent'] || ''))
  let devs = []
  try { devs = JSON.parse(u.devices || '[]') } catch {}
  if (!devs.includes(dev)) {
    if (devs.length) note(u.id, 'safe', `새 기기에서 로그인했어요: ${dev}. 내가 한 일이 아니면 비밀번호를 바꾸고, 설정에서 다른 기기를 로그아웃해 주세요.`, '#/settings')
    run('UPDATE users SET devices = ? WHERE id = ?', JSON.stringify([...devs, dev].slice(-10)), u.id)
  }
  startSession(ctx, u)
  return { me: meOut(userFromId(u.id)) }
})
const userFromId = (id) => get('SELECT * FROM users WHERE id = ?', id)
// 로그인한 채로 비밀번호를 다시 묻는 길(바꾸기 · 복구 코드 · 탈퇴): 훔친 로그인으로 비밀번호를 맞혀 보지 못하게 10분에 10번까지
const pwTry = (user) => limit(`pwtry:${user.id}`, 10, 600_000, '비밀번호를 여러 번 확인했어요. 10분 뒤에 다시 해 주세요')
const pwRule = (pw, login, name = '비밀번호') => {
  if (pw.length < 8 || pw.length > 64) fail(400, 'password', `${name}는 8~64자예요`)
  if (login && pw.toLowerCase().includes(login)) fail(400, 'password', '비밀번호에 아이디를 넣지 말아 주세요')
}
on('POST', '/api/logout', (ctx) => {
  const tok = cookies(ctx.req).mb_s
  if (tok) run('DELETE FROM sessions WHERE token = ?', sha(tok))
  ctx.headers = { 'Set-Cookie': cookie(ctx.req, '', 0) }
  return { ok: true }
})
on('POST', '/api/recover', async (ctx) => {
  const { body: b, ip } = ctx
  limit(`recover:${ip}`, 8, 600_000)
  const u = get("SELECT * FROM users WHERE login = ? AND status NOT IN ('left', 'banned')", String(b.login || '').trim().toLowerCase())
  const ok = await checkPass(normCode(b.code), u?.recovery || DUMMY)
  if (!u || !ok) fail(401, 'wrong', '아이디나 복구 코드가 맞지 않아요')
  const pw = String(b.password || '')
  pwRule(pw, u.login, '새 비밀번호')
  const code = newCode()
  run('UPDATE users SET pw = ?, recovery = ?, login2fa = 0, login_totp = NULL, login_backup = NULL WHERE id = ?', await hashPass(pw), await hashPass(normCode(code)), u.id) // 복구 코드로 들어오면 로그인 2단계 확인도 꺼요 (인증 앱을 잃었을 때 들어오는 길)
  run('DELETE FROM sessions WHERE user_id = ?', u.id)
  startSession(ctx, u)
  return { me: meOut(userFromId(u.id)), recovery: code }
})
on('POST', '/api/me/password', async ({ user, body: b, req }) => {
  pwTry(user)
  if (!(await checkPass(String(b.current || ''), user.pw))) fail(401, 'wrong', '지금 비밀번호가 맞지 않아요')
  const pw = String(b.password || '')
  pwRule(pw, user.login, '새 비밀번호')
  run('UPDATE users SET pw = ? WHERE id = ?', await hashPass(pw), user.id)
  run('DELETE FROM sessions WHERE user_id = ? AND token <> ?', user.id, sha(cookies(req).mb_s))
  return { ok: true }
}, 'user')
on('POST', '/api/me/recovery', async ({ user, body: b }) => {
  pwTry(user)
  if (!(await checkPass(String(b.password || ''), user.pw))) fail(401, 'wrong', '비밀번호가 맞지 않아요')
  const code = newCode()
  run('UPDATE users SET recovery = ? WHERE id = ?', await hashPass(normCode(code)), user.id)
  return { recovery: code }
}, 'user')
const renameLeft = (u) => Math.max(0, Math.ceil(((u.renamed_at || u.created_at) + 30 * DAY - now()) / DAY))
on('GET', '/api/me/name/draw', ({ user, q }) => {
  if (renameLeft(user) > 0) fail(403, 'wait', `${renameLeft(user)}일 뒤에 바꿀 수 있어요`)
  tagRule(q.kind || '동물', ageOf(user.birth))
  return { tag: drawTag(q.kind || '동물') }
}, 'user')
on('POST', '/api/me/name', ({ user, body: b }) => {
  if (renameLeft(user) > 0) fail(403, 'wait', `${renameLeft(user)}일 뒤에 바꿀 수 있어요`)
  const t = { kind: b.kind, animal: b.animal, mod: b.mod, rank: b.rank || null }
  tagRule(t.kind, ageOf(user.birth))
  if (!NAMES.valid(t)) fail(400, 'tag', '이름표를 다시 뽑아 주세요')
  try {
    run('UPDATE users SET kind = ?, animal = ?, mod = ?, rank = ?, renamed_at = ? WHERE id = ?', t.kind, t.animal, t.mod, t.rank, now(), user.id)
  } catch {
    fail(409, 'tagtaken', '방금 다른 사람이 그 이름표를 가져갔어요. 다시 뽑아 주세요')
  }
  return { me: meOut(userFromId(user.id)) }
}, 'user')
on('GET', '/api/me/export', ({ user, res }) => {
  limit(`export:${user.id}`, 6, 600_000)
  const u = user
  const data = {
    안내: '모여봄에 저장된 내 정보예요. 비밀번호와 복구 코드는 되돌릴 수 없게 바꿔서 저장해서 들어 있지 않아요.',
    계정: { 실명: u.name_enc ? NAMEBOX.open(u.name_enc) : null, 아이디: u.login, 태어난해와달: u.birth, 이름표: tagName(u), 강의자: isLecturer(u.id), 에듀에서실명보이기: !!u.edu_name, 가입: new Date(u.created_at).toISOString() },
    글: all('SELECT id, topic, title, body, created_at FROM posts WHERE user_id = ? AND deleted = 0', u.id),
    댓글: all('SELECT id, post_id, body, created_at FROM comments WHERE user_id = ? AND deleted = 0', u.id),
    오늘의질문답: all('SELECT day, body, created_at FROM answers WHERE user_id = ? AND deleted = 0', u.id),
    공부기록: all('SELECT subject, room, started_at, ended_at FROM study WHERE user_id = ?', u.id),
    디데이: all('SELECT title, day FROM ddays WHERE user_id = ?', u.id),
    할일: all('SELECT day, text, subject, minutes, done FROM todos WHERE user_id = ?', u.id),
    공부목표: { 하루_분: u.goal_day || null, 한주_분: u.goal_week || null },
    내가연공부방: all('SELECT name, intro, private, created_at, closed FROM study_rooms WHERE owner_id = ?', u.id),
    시험범위: all('SELECT d.title AS dday, e.subject, e.text, e.done FROM exam_items e JOIN ddays d ON d.id = e.dday_id WHERE e.user_id = ?', u.id),
    강의: all('SELECT id, title, subject, level, intro, created_at FROM courses WHERE user_id = ? AND deleted = 0', u.id).map((c) => ({ ...c, 강: all('SELECT title, body, open, created_at FROM lessons WHERE course_id = ? AND deleted = 0 ORDER BY no', c.id).map((l) => ({ ...l, body: blocksOf(l.body) })) })),
    강의질문: all('SELECT lesson_id, body, reply, created_at FROM lqs WHERE user_id = ? AND deleted = 0', u.id),
    소속: get('SELECT o.name, uo.shown, uo.joined_at FROM user_orgs uo JOIN orgs o ON o.id = uo.org_id WHERE uo.user_id = ?', u.id) || null,
    모임: all('SELECT m.name, x.role, x.status, x.created_at FROM meet_members x JOIN meets m ON m.id = x.meet_id WHERE x.user_id = ?', u.id),
    투표: all('SELECT post_id, choice FROM votes WHERE user_id = ?', u.id),
    질문제안: all('SELECT text, status, created_at FROM qsuggest WHERE user_id = ?', u.id),
    채팅: all('SELECT room, body, created_at FROM chats WHERE user_id = ? AND deleted = 0', u.id),
    사진: all('SELECT id, post_id, bytes, alt, created_at FROM media WHERE user_id = ?', u.id),
    알림: all('SELECT kind, text, created_at FROM notes WHERE user_id = ?', u.id),
    저장한글: all('SELECT post_id, created_at FROM saves WHERE user_id = ?', u.id),
    구독한주제: all('SELECT topic, created_at FROM subs WHERE user_id = ?', u.id).map((x) => x.topic),
    키워드: all('SELECT word, created_at FROM keywords WHERE user_id = ?', u.id).map((x) => x.word),
    하루끝회고: all('SELECT day, text, mood FROM reflections WHERE user_id = ? ORDER BY day', u.id),
    응원: all("SELECT kind, created_at, CASE WHEN from_id = ? THEN '보냄' ELSE '받음' END AS dir FROM cheers WHERE from_id = ? OR to_id = ?", u.id, u.id, u.id),
    로그인기기: all('SELECT device, created_at, seen_at FROM sessions WHERE user_id = ?', u.id),
  }
  res.writeHead(200, { ...SEC, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="moyeobom-${dayOf()}.json"` })
  res.end(JSON.stringify(data, null, 2))
  return { __raw: true }
}, 'user')
on('POST', '/api/me/leave', async (ctx) => {
  const { user: u, body: b } = ctx
  pwTry(u)
  if (!(await checkPass(String(b.password || ''), u.pw))) fail(401, 'wrong', '비밀번호가 맞지 않아요')
  if (u.role === 'owner') fail(403, 'owner', '운영 책임자는 .env 에서 바꾼 뒤에 떠날 수 있어요')
  tx(() => {
    if (!b.keep) {
      // '내 글 지우기'와 같은 방식: 내용은 바로 비우고 줄은 남겨요 (12-04 동네 시험) — 줄째 지우면 그 글에 걸린 신고가 운영실에 닫을 수 없게 남고,
      //   글 번호가 다시 쓰여 새 글에 옛 신고 · 공감 · 고친 기록이 붙었어요 · 남은 공감 · 투표 · 저장 · 고친 기록은 정리 작업(sweep)이 지워요
      for (const x of all('SELECT id FROM posts WHERE user_id = ?', u.id)) dropMedia(x.id)
      run("UPDATE comments SET deleted = 1, body = '', guest_pw = NULL WHERE deleted = 0 AND post_id IN (SELECT id FROM posts WHERE user_id = ?) AND id NOT IN (SELECT target FROM reports WHERE type = 'comment')", u.id)
      run("UPDATE posts SET deleted = 1, title = '', body = '' WHERE user_id = ?", u.id)
      run('UPDATE posts SET answer_id = NULL WHERE answer_id IN (SELECT id FROM comments WHERE user_id = ?)', u.id)
      run("UPDATE comments SET deleted = 1, body = '' WHERE user_id = ?", u.id)
      run("UPDATE answers SET deleted = 1, body = '' WHERE user_id = ?", u.id)
      run("UPDATE lqs SET deleted = 1, body = '' WHERE user_id = ?", u.id)
      run('UPDATE lessons SET deleted = 1 WHERE course_id IN (SELECT id FROM courses WHERE user_id = ?)', u.id)
      run('UPDATE courses SET deleted = 1 WHERE user_id = ?', u.id)
    }
    run("UPDATE lecturers SET status = 'off', note = '떠남' WHERE user_id = ? AND status IN ('ok', 'wait')", u.id)
    // 내가 대표인 모임: 부대표 → 가장 먼저 들어온 사람 순으로 대표를 넘기고, 아무도 없으면 모임을 닫아요 (대표 없는 모임이 남지 않게)
    for (const m of all("SELECT m.id, m.name FROM meets m JOIN meet_members x ON x.meet_id = m.id WHERE x.user_id = ? AND x.role = 'leader' AND x.status = 'ok' AND m.status IN ('ok', 'wait')", u.id)) {
      const next = get("SELECT user_id FROM meet_members WHERE meet_id = ? AND user_id <> ? AND status = 'ok' ORDER BY role = 'sub' DESC, created_at LIMIT 1", m.id, u.id)
      if (next) {
        run("UPDATE meet_members SET role = 'leader' WHERE meet_id = ? AND user_id = ?", m.id, next.user_id)
        note(next.user_id, 'meet', `'${m.name}' 대표가 모여봄을 떠나서 이제 내가 대표예요`, `#/meet/${m.id}`)
      } else run("UPDATE meets SET status = 'closed', reason = '대표가 떠나서 닫았어요', decided_at = ? WHERE id = ?", now(), m.id)
    }
    run('UPDATE study_rooms SET closed = 1 WHERE owner_id = ?', u.id) // 떠나면 내가 연 공부방도 닫아요
    for (const t of ['reactions', 'notes', 'study', 'study_room_members', 'exam_items', 'tasks', 'vocab', 'todo_rules', 'rule_skips', 'notice_reads', 'edu_sync', 'event_att', 'ddays', 'todos', 'sessions', 'appeals', 'saves', 'subs', 'keywords', 'reflections', 'staff_notes']) run(`DELETE FROM ${t} WHERE user_id = ?`, u.id)
    run('DELETE FROM cheers WHERE from_id = ? OR to_id = ?', u.id, u.id)
    run('UPDATE meet_events SET created_by = NULL WHERE created_by = ?', u.id)
    run('UPDATE meet_todos SET by_id = NULL WHERE by_id = ?', u.id)
    run('UPDATE meet_todos SET who_id = NULL WHERE who_id = ?', u.id)
    run('DELETE FROM blocks WHERE user_id = ? OR blocked = ?', u.id, u.id)
    for (const tb of ['meet_members', 'user_orgs', 'votes', 'qsuggest']) run(`DELETE FROM ${tb} WHERE user_id = ?`, u.id)
    // 채팅: 신고 안 된 것은 지우고, 신고된 것은 방에서는 지운 채로 운영진 판단용으로만 남겨요 (탈퇴로 증거가 사라지지 않게)
    run("DELETE FROM chats WHERE user_id = ? AND id NOT IN (SELECT target FROM reports WHERE type = 'chat')", u.id)
    run('UPDATE chats SET deleted = 1 WHERE user_id = ?', u.id)
    run("UPDATE users SET login = ?, pw = NULL, birth = NULL, recovery = NULL, name_enc = NULL, status = 'left', role = 'member', guardian = 0, seen_at = NULL, totp_enc = NULL, totp_on = 0, totp_last = NULL, login2fa = 0, login_totp = NULL, login_backup = NULL, subj_goals = NULL, timetable = NULL, devices = NULL WHERE id = ?", `left-${u.id}-${randomBytes(4).toString('hex')}`, u.id)
  })
  ctx.headers = { 'Set-Cookie': cookie(ctx.req, '', 0) }
  return { ok: true }
}, 'user')

// 로그인 기기: 지금 로그인해 있는 곳 (기기 · 브라우저 이름 · 처음 · 마지막) · 하나씩 또는 이 기기 빼고 모두 로그아웃
on('GET', '/api/me/sessions', ({ user }) => ({
  list: all('SELECT rowid AS id, token, device, label, created_at, seen_at FROM sessions WHERE user_id = ? ORDER BY seen_at DESC', user.id).map((s) => ({ id: s.id, device: s.device || '예전에 로그인한 기기', label: s.label || '', createdAt: s.created_at, seenAt: s.seen_at, current: s.token === user._sid })),
}), 'user')
on('POST', '/api/me/sessions/out', ({ user, body: b }) => {
  if (b.others) run('DELETE FROM sessions WHERE user_id = ? AND token <> ?', user.id, user._sid)
  else run('DELETE FROM sessions WHERE user_id = ? AND rowid = ? AND token <> ?', user.id, intId(b.id), user._sid)
  return { ok: true }
}, 'user')
// 키워드 알림: 낱말 5개까지 (2~12자) · 새 공개 글 제목 · 내용에 들어 있으면 알려요
const myWords = (uid) => all('SELECT word FROM keywords WHERE user_id = ? ORDER BY created_at', uid).map((k) => k.word)
on('GET', '/api/me/keywords', ({ user }) => ({ list: myWords(user.id) }), 'user')
on('POST', '/api/me/keywords', ({ user, body: b }) => {
  const word = String(b.word || '').replace(/\s+/g, ' ').trim()
  if (b.on === false) run('DELETE FROM keywords WHERE user_id = ? AND word = ?', user.id, word)
  else {
    if (word.length < 2 || word.length > 12) fail(400, 'word', '키워드는 2~12자예요')
    checked(word)
    if (get('SELECT COUNT(*) n FROM keywords WHERE user_id = ?', user.id).n >= 5) fail(400, 'many', '키워드는 5개까지예요')
    run('INSERT INTO keywords(user_id, word, created_at) VALUES(?, ?, ?) ON CONFLICT DO NOTHING', user.id, word, now())
  }
  return { list: myWords(user.id) }
}, 'user')
// ponytail: 글이 올라올 때마다 키워드 전체를 훑어요 — 회원이 수만 명이 되면 낱말별 색인으로 바꾸기
function keywordNotes(postId, title, body, authorId, meetId = null) {
  const text = `${title}\n${body}`.toLowerCase()
  const done = new Set()
  for (const k of all("SELECT user_id, word FROM keywords WHERE user_id <> ? AND user_id NOT IN (SELECT user_id FROM blocks WHERE blocked = ?) AND (? IS NULL OR user_id IN (SELECT user_id FROM meet_members WHERE meet_id = ? AND status = 'ok'))", authorId, authorId, meetId, meetId)) {
    if (done.has(k.user_id) || !text.includes(k.word.toLowerCase())) continue
    done.add(k.user_id)
    if (get("SELECT COUNT(*) n FROM notes WHERE user_id = ? AND kind = 'keyword' AND created_at > ?", k.user_id, now() - DAY).n >= 20) continue // 한 사람 하루 20개까지
    note(k.user_id, 'keyword', `'${k.word}' 들어간 ${meetId ? '내 모임 ' : ''}새 글: "${title.slice(0, 30)}"`, `#/post/${postId}`)
  }
}
// 이번 주 나: 지난 7일 내 기록을 한 장으로 (나만 봐요 · 다른 사람과 견주지 않아요)
on('GET', '/api/me/week', ({ user }) => {
  const today = dayOf()
  const w0 = addDays(today, -6)
  const a = dayStart(w0)
  const { week } = studyOf(user)
  const best = week.reduce((m, d) => (d.mins > (m?.mins || 0) ? d : m), null)
  return {
    from: w0, to: today,
    studyMins: week.reduce((m, d) => m + d.mins, 0),
    prevMins: Math.round((get('SELECT SUM(MAX(0, MIN(COALESCE(ended_at, ping_at + ?), ?) - MAX(started_at, ?))) s FROM study WHERE user_id = ? AND started_at < ? AND COALESCE(ended_at, ping_at + ?) > ?', STALE, a, a - 7 * DAY, user.id, a, STALE, a - 7 * DAY).s || 0) / 60_000), // 그 앞 7일 (지난주의 나와 견줘요)
    studyDays: week.filter((d) => d.mins > 0).length,
    best: best ? { day: best.day, mins: best.mins } : null,
    posts: get('SELECT COUNT(*) n FROM posts WHERE user_id = ? AND deleted = 0 AND created_at >= ?', user.id, a).n,
    comments: get('SELECT COUNT(*) n FROM comments WHERE user_id = ? AND deleted = 0 AND created_at >= ?', user.id, a).n,
    answers: get('SELECT COUNT(*) n FROM answers WHERE user_id = ? AND deleted = 0 AND day >= ?', user.id, w0).n,
    todos: get('SELECT COUNT(*) n FROM todos WHERE user_id = ? AND done = 1 AND day >= ?', user.id, w0).n,
    reflections: get('SELECT COUNT(*) n FROM reflections WHERE user_id = ? AND day >= ?', user.id, w0).n,
    accepted: get('SELECT COUNT(*) n FROM posts p JOIN comments c ON c.id = p.answer_id WHERE c.user_id = ? AND p.deleted = 0 AND c.created_at >= ?', user.id, a).n, // 이번 주에 단 댓글 가운데 뽑힌 것
  }
}, 'user')
// 하루 끝 회고: 나만 보는 한 줄 (하루 하나 · 고쳐 쓸 수 있어요) · 힘든 낱말이 보이면 도움받을 곳만 알려 줘요 (운영진에게 가지 않아요)
on('GET', '/api/me/reflections', ({ user }) => ({ moods: MOODS, today: dayOf(), list: all('SELECT day, text, mood FROM reflections WHERE user_id = ? ORDER BY day DESC LIMIT 30', user.id) }), 'user')
on('POST', '/api/me/reflections', ({ user, body: b }) => {
  const text = str(b.text, 200, '오늘 한 줄')
  limit(`refl:${user.id}`, 30, DAY)
  run('INSERT INTO reflections(user_id, day, text, mood, created_at) VALUES(?, ?, ?, ?, ?) ON CONFLICT(user_id, day) DO UPDATE SET text = excluded.text, mood = excluded.mood', user.id, dayOf(), text, MOODS.includes(b.mood) ? b.mood : null, now())
  const crisis = checkText(text).crisis
  if (crisis && !get("SELECT 1 FROM notes WHERE user_id = ? AND kind = 'help' AND created_at > ?", user.id, now() - DAY)) note(user.id, 'help', HELP)
  return { ok: true, help: crisis ? HELP : null }
}, 'user')
on('DELETE', '/api/me/reflections/:day', ({ user, p }) => {
  run('DELETE FROM reflections WHERE user_id = ? AND day = ?', user.id, String(p.day))
  return { ok: true }
}, 'user')

// ── 첫 화면 · 글 ──
function reactionsFor(type, ids, uid) {
  const out = Object.fromEntries(ids.map((id) => [id, { counts: {}, mine: null }]))
  if (!ids.length) return out
  for (const r of all(`SELECT target, kind, COUNT(*) n FROM reactions WHERE type = ? AND target IN (${marks(ids.length)}) GROUP BY target, kind`, type, ...ids)) out[r.target].counts[r.kind] = r.n
  for (const r of all(`SELECT target, kind FROM reactions WHERE type = ? AND user_id = ? AND target IN (${marks(ids.length)})`, type, uid, ...ids)) out[r.target].mine = r.kind
  return out
}
const postOut = (p, rx, uid) => ({ id: p.id, topic: p.topic, title: mineOrig(p, uid, 'title'), body: mineOrig(p, uid, 'body'), masked: !!p.orig, createdAt: p.created_at, author: author(p), mine: p.user_id === uid, hidden: !!p.hidden, hiddenReason: p.hidden ? p.hidden_reason : null, comments: p.cm ?? 0, reactions: rx?.counts || {}, myReaction: rx?.mine || null, editedAt: p.edited_at || null, views: p.views || 0, tag: p.tag || null, pinned: !!p.pinned, images: p.images ? JSON.parse(p.images) : [], poll: !!get('SELECT 1 FROM polls WHERE post_id = ?', p.id), meetId: p.meet_id || null, guest: p.user_id === GUEST_ID, answered: !!p.answer_id })
// 첫 화면 오늘 띠 · 이번 주 모여봄 (모두 합친 수만 · 사람 순위는 없어요) · 30초 동안 기억해 둬요
const feedNumbers = keepFor(30_000, () => {
  const t = now()
  const today = dayOf(t)
  const w0 = dayStart(addDays(today, -6))
  return {
    studying: get('SELECT COUNT(DISTINCT user_id) n FROM study WHERE ended_at IS NULL AND ping_at > ?', t - STALE).n,
    postsToday: get('SELECT COUNT(*) n FROM posts WHERE created_at >= ? AND deleted = 0 AND hidden = 0 AND meet_id IS NULL', dayStart(today)).n,
    week: {
      posts: get('SELECT COUNT(*) n FROM posts WHERE created_at >= ? AND deleted = 0 AND hidden = 0 AND meet_id IS NULL', w0).n,
      answers: get('SELECT COUNT(*) n FROM answers WHERE day >= ? AND deleted = 0 AND hidden = 0', addDays(today, -6)).n,
      studyMins: Math.round((get('SELECT SUM(MAX(0, MIN(COALESCE(ended_at, ping_at + ?), ?) - MAX(started_at, ?))) s FROM study WHERE COALESCE(ended_at, ping_at + ?) > ?', STALE, t, w0, STALE, w0).s || 0) / 60_000),
      newMembers: get("SELECT COUNT(*) n FROM users WHERE created_at >= ? AND status <> 'left' AND role <> 'guest'", w0).n,
    },
  }
})
// 시즌 · 모두의 목표 (운영진이 정해요): 이름 · 끝나는 날 · 목표 시간과, 시작한 날부터 모두 합친 공부 시간 (사람마다 숫자는 없어요)
let seasonMemo = { at: 0, from: '', mins: 0 } // 모두의 목표는 30초 동안 기억해 둬요 (시즌을 새로 열면 바로 다시 세요)
function seasonOut() {
  let s = null
  try { s = JSON.parse(setting('season') || 'null') } catch {}
  const today = dayOf()
  if (!s?.until || s.until < today) return null
  const t = now()
  const a = dayStart(s.from)
  if (t - seasonMemo.at > 30_000 || seasonMemo.from !== s.from) seasonMemo = { at: t, from: s.from, mins: Math.round((get('SELECT SUM(MAX(0, MIN(COALESCE(ended_at, ping_at + ?), ?) - MAX(started_at, ?))) s FROM study WHERE COALESCE(ended_at, ping_at + ?) > ?', STALE, t, a, STALE, a).s || 0) / 60_000) }
  const mins = seasonMemo.mins
  return { name: s.name, from: s.from, until: s.until, goal: s.goal, left: Math.round((dayStart(s.until) - dayStart(today)) / DAY), mins }
}
// 공지로 고정한 글 (운영진이 정해요 · 3개까지)
//   INDEXED BY: 그냥 두면 '모임 글 아님(meet_id IS NULL)' 색인을 골라 첫 화면마다 글을 거의 다 훑었어요 (2026-12-02 부하 시험 2차 · CPU 의 8%)
const pinnedOf = (uid) => all(`SELECT p.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) AS cm FROM posts p INDEXED BY posts_pinned JOIN users u ON u.id = p.user_id WHERE p.pinned = 1 AND p.deleted = 0 AND p.hidden = 0 AND p.meet_id IS NULL ORDER BY p.id DESC LIMIT 3`).map((p) => postOut(p, null, uid))
on('GET', '/api/feed', ({ user, q }) => {
  const uid = user?.id || 0 // 손님은 0 — 내 글 · 차단 · 내 스티커가 없어요
  const topic = TOPIC_LIST.includes(q.topic) ? q.topic : ''
  const tag = TAGS.includes(q.tag) ? q.tag : ''
  const before = Number(q.before) || 2 ** 52
  const blocked = blockedBy(uid)
  const rows = all(
    `SELECT p.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus,
      (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) AS cm
     FROM posts p JOIN users u ON u.id = p.user_id
     WHERE p.deleted = 0 AND p.meet_id IS NULL AND (p.hidden = 0 OR p.user_id = ?) AND (? = '' OR p.topic = ?) AND p.id < ? AND (? = 0 OR p.user_id = ?) AND (? = '' OR p.tag = ?)
       AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) AND (? = 0 OR p.id IN (SELECT post_id FROM saves WHERE user_id = ?))
     ORDER BY p.id DESC LIMIT 21`,
    uid, topic, topic, before, q.mine && user ? 1 : 0, uid, tag, tag, uid, q.saved && user ? 1 : 0, uid,
  )
  const more = rows.length > 20
  const list = rows.slice(0, 20)
  const rx = reactionsFor('post', list.map((p) => p.id), uid)
  const recent = recentFaces()
  return { posts: list.map((p) => postOut(p, rx[p.id], uid)), next: more ? list.at(-1).id : null, blockedCount: blocked.length, recent, sub: topic && user ? subMark(uid, topic) : null, board: topic ? boardInfoOf(topic) : null, ...(q.before ? {} : { ...feedNumbers(), pinned: pinnedOf(uid) }) }
}, 'reader')
const recentFaces = keepFor(10_000, () => all("SELECT kind, animal, mod, rank FROM users WHERE seen_at > ? AND status = 'ok' ORDER BY seen_at DESC LIMIT 6", now() - 5 * 60_000)) // 방금 들어온 사람 얼굴 · 10초 동안 기억해 둬요
// '새 글 N개 보기': 지금 보는 목록 맨 위 글보다 새로 올라온 글 수 (내 글 · 안 보기로 한 사람 · 숨긴 글 빼고)
on('GET', '/api/feed/new', ({ user, q }) => {
  const uid = user?.id || 0
  const topic = TOPIC_LIST.includes(q.topic) ? q.topic : ''
  return { n: get("SELECT COUNT(*) n FROM posts p WHERE p.deleted = 0 AND p.hidden = 0 AND p.meet_id IS NULL AND p.id > ? AND (? = '' OR p.topic = ?) AND p.user_id <> ? AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?)", Number(q.since) || 0, topic, topic, uid, uid).n }
}, 'reader')
function subMark(uid, topic) {
  const on = !!get('SELECT 1 FROM subs WHERE user_id = ? AND topic = ?', uid, topic)
  if (on) run('UPDATE subs SET seen_id = (SELECT IFNULL(MAX(id), 0) FROM posts) WHERE user_id = ? AND topic = ?', uid, topic)
  return on
}
on('POST', '/api/topics/sub', ({ user, body: b }) => {
  if (!TOPIC_LIST.includes(b.topic)) fail(400, 'topic', '#주제를 골라 주세요')
  if (b.on) run('INSERT INTO subs(user_id, topic, seen_id, created_at) VALUES(?, ?, (SELECT IFNULL(MAX(id), 0) FROM posts), ?) ON CONFLICT DO NOTHING', user.id, b.topic, now())
  else run('DELETE FROM subs WHERE user_id = ? AND topic = ?', user.id, b.topic)
  return { on: !!b.on }
}, 'user')
// 글 저장: 나만 보는 책갈피 (모임 글은 모임을 나가면 못 보니 저장하지 않아요 · 500개까지)
on('POST', '/api/posts/:id/save', ({ user, p }) => {
  const r = targetRow('post', p.id)
  if (r.deleted || r.hidden) fail(404, 'gone', '숨겨졌거나 지워진 글이에요')
  if (r.meet_id) fail(400, 'meet', '모임 글은 저장하지 않아요')
  limit(`save:${user.id}`, 60, 60_000)
  if (get('SELECT COUNT(*) n FROM saves WHERE user_id = ?', user.id).n >= 500) fail(400, 'full', '저장은 500개까지예요. 다 본 글을 빼 주세요')
  run('INSERT INTO saves(user_id, post_id, created_at) VALUES(?, ?, ?) ON CONFLICT DO NOTHING', user.id, r.id, now())
  return { saved: true }
}, 'user')
on('DELETE', '/api/posts/:id/save', ({ user, p }) => {
  run('DELETE FROM saves WHERE user_id = ? AND post_id = ?', user.id, intId(p.id))
  return { saved: false }
}, 'user')
// 도움 된 답: '질문' 말머리 글을 쓴 회원이 댓글 하나를 골라요 (다시 누르면 풀려요) · 고른 댓글 쓴 사람에게 알려요
on('POST', '/api/posts/:id/accept', ({ user, p, body: b }) => {
  const post = targetRow('post', p.id)
  if (post.user_id !== user.id || post.deleted) fail(403, 'mine', '내 글에서만 고를 수 있어요')
  if (post.tag !== '질문') fail(400, 'tag', "'질문' 말머리 글에서만 고를 수 있어요")
  const cid = b.commentId ? intId(b.commentId) : null
  if (!cid || cid === post.answer_id) {
    run('UPDATE posts SET answer_id = NULL WHERE id = ?', post.id)
    return { answerId: null }
  }
  const c = get('SELECT * FROM comments WHERE id = ? AND post_id = ? AND deleted = 0 AND hidden = 0', cid, post.id)
  if (!c) fail(404, 'gone', '없는 댓글이에요')
  if (c.user_id === user.id) fail(400, 'self', '내 댓글은 고를 수 없어요')
  limit(`accept:${user.id}`, 20, 3_600_000) // 골랐다 풀었다 하며 알림을 쏟아 내지 못하게
  run('UPDATE posts SET answer_id = ? WHERE id = ?', c.id, post.id)
  note(c.user_id, 'answer', `내 댓글이 '도움 된 답'으로 뽑혔어요: "${post.title.slice(0, 30)}"`, `#/post/${post.id}`)
  return { answerId: c.id }
}, 'user')
// 광장: 지금 일어나는 일 — 누구나 읽는 글 · 댓글 · 오늘의 질문 답, 회원에게는 누구나 들어가는 방의 '공부 시작'도 (그 방에 들어가면 보이는 것과 같은 범위)
//   모임 글 · 숨긴 것 · 지운 것 · 안 보기로 한 사람은 빼요 · 방 이름은 보여 주지 않아요
on('GET', '/api/plaza', ({ user }) => {
  const uid = user?.id || 0
  const t = now()
  const U = 'u.kind, u.animal, u.mod, u.rank, u.status AS ustatus'
  const nb = 'NOT IN (SELECT blocked FROM blocks WHERE user_id = ?)'
  const cut = (s) => (s.length > 60 ? `${s.slice(0, 60)}…` : s)
  const ev = [
    ...all(`SELECT p.id AS post, p.title AS text, p.topic, p.created_at AS at, p.user_id, p.guest_name, ${U} FROM posts p JOIN users u ON u.id = p.user_id WHERE p.created_at > ? AND p.deleted = 0 AND p.hidden = 0 AND p.meet_id IS NULL AND p.user_id ${nb} ORDER BY p.id DESC LIMIT 8`, t - DAY, uid).map((r) => ({ ...r, type: 'post' })),
    // 댓글은 새 것부터 거꾸로 보며 8개에서 멈춰요 (CROSS JOIN · +created_at: 그냥 두면 글마다 댓글을 모두 훑고 정렬했어요 · 2026-12-02 부하 시험 2차)
    ...all(`SELECT c.post_id AS post, c.body AS text, c.created_at AS at, c.user_id, c.guest_name, ${U} FROM comments c CROSS JOIN posts p ON p.id = c.post_id CROSS JOIN users u ON u.id = c.user_id WHERE +c.created_at > ? AND c.deleted = 0 AND c.hidden = 0 AND p.deleted = 0 AND p.hidden = 0 AND p.meet_id IS NULL AND c.user_id ${nb} ORDER BY c.id DESC LIMIT 8`, t - DAY, uid).map((r) => ({ ...r, type: 'comment' })),
    ...all(`SELECT a.body AS text, a.created_at AS at, a.user_id, ${U} FROM answers a JOIN users u ON u.id = a.user_id WHERE a.day = ? AND a.deleted = 0 AND a.hidden = 0 AND a.user_id ${nb} ORDER BY a.id DESC LIMIT 8`, dayOf(t), uid).map((r) => ({ ...r, type: 'answer' })),
    // 공부 시작은 누구나 들어가는 방(ROOMS)만: 모임 공부방은 그 모임 사람만 봐요 (처리방침 '같은 방 사람에게만')
    ...(uid ? all(`SELECT s.subject, s.started_at AS at, s.user_id, ${U} FROM study s INDEXED BY study_live JOIN users u ON u.id = s.user_id WHERE s.ended_at IS NULL AND s.ping_at > ? AND s.room IN (${marks(Object.keys(ROOMS).length)}) AND s.user_id ${nb} ORDER BY s.started_at DESC LIMIT 8`, t - STALE, ...Object.keys(ROOMS), uid).map((r) => ({ ...r, type: 'study' })) : []),
  ]
  return { list: ev.sort((x, y) => y.at - x.at).slice(0, 8).map((r) => ({ type: r.type, at: r.at, author: author(r), text: r.text ? cut(r.text) : '', topic: r.topic || null, post: r.post || null, subject: r.subject || null })) }
}, 'reader')
on('GET', '/api/posts/:id', ({ user, p, ip }) => {
  const uid = user?.id || 0
  const post = get('SELECT p.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ? AND p.deleted = 0', intId(p.id))
  if (!post || (post.hidden && post.user_id !== uid)) fail(404, 'gone', '숨겨졌거나 지워진 글이에요')
  const meet = post.meet_id ? meetSee(post.meet_id, user) : null
  const key = `${post.id}:${uid ? `u${uid}` : IP.tag(ip)}`
  if (!(seen.get(key) > now())) {
    seen.set(key, now() + 6 * 3_600_000)
    run('UPDATE posts SET views = views + 1 WHERE id = ?', post.id)
    post.views = (post.views || 0) + 1
  }
  const blocked = new Set(blockedBy(uid))
  // 지운 댓글이라도 답글이 달려 있으면 '지워진 댓글' 자리만 남겨요
  const cms = all('SELECT c.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM comments c JOIN users u ON u.id = c.user_id WHERE c.post_id = ? AND (c.deleted = 0 OR EXISTS (SELECT 1 FROM comments r WHERE r.parent_id = c.id AND r.deleted = 0)) ORDER BY c.id', post.id)
    .filter((c) => (!c.hidden || c.user_id === uid) && !blocked.has(c.user_id))
  const live = cms.filter((c) => !c.deleted)
  const rx = reactionsFor('post', [post.id], uid)
  const crx = reactionsFor('comment', live.map((c) => c.id), uid)
  const more = all(`SELECT p.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) AS cm FROM posts p JOIN users u ON u.id = p.user_id WHERE ${meet ? 'p.meet_id = ?' : 'p.topic = ? AND p.meet_id IS NULL'} AND p.id <> ? AND p.deleted = 0 AND p.hidden = 0 AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY p.id DESC LIMIT 5`, meet ? meet.id : post.topic, post.id, uid)
  const isOp = (c) => c.user_id === post.user_id && (post.user_id !== GUEST_ID || c.guest_name === post.guest_name)
  return {
    post: postOut({ ...post, cm: live.length }, rx[post.id], uid),
    saved: !!(uid && get('SELECT 1 FROM saves WHERE user_id = ? AND post_id = ?', uid, post.id)),
    answerId: post.answer_id || null,
    imageAlts: (post.images ? JSON.parse(post.images) : []).map((m) => get('SELECT alt FROM media WHERE id = ?', m)?.alt || ''),
    authorBlocked: blocked.has(post.user_id),
    comments: cms.map((c) => (c.deleted ? { id: c.id, gone: true, parentId: c.parent_id || null } : { id: c.id, parentId: c.parent_id || null, body: mineOrig(c, uid, 'body'), masked: !!c.orig, createdAt: c.created_at, editedAt: c.edited_at || null, author: author(c), mine: c.user_id === uid, guest: c.user_id === GUEST_ID, op: isOp(c), hidden: !!c.hidden, reactions: crx[c.id].counts, myReaction: crx[c.id].mine })),
    more: more.map((m) => postOut(m, null, uid)),
    poll: pollOut(post.id, uid),
    meet: meet ? { id: meet.id, name: meet.name, locked: !!meet.locked, adult: !!meet.adult, role: meetRole(meet.id, uid) } : null,
  }
}, 'reader')
on('POST', '/api/posts', ({ user, body: b, ip }) => {
  if (b.mode !== 'staff') canWrite(user) // '운영진에게만 보내기'는 쉬는 중에도 열려 있어요 (힘들 때 닿을 길)
  const meet = b.meetId ? meetMember(user, b.meetId) : null
  if (!meet && b.mode !== 'staff' && !canPostTopic(b.topic)) topicFail(b.topic) // 운영진에게만 보내기는 #주제와 상관없어요
  const title = str(b.title, 60, '제목')
  const body = str(b.body, 2000, '내용')
  const poll = pollIn(b.poll)
  // 사진 설명(화면 읽기 도구 · 크게 보기 아래 한 줄): 사진마다 100자 · 글과 같은 점검을 거쳐요
  const alts = Array.isArray(b.images) ? b.images.map((m) => String(b.imageAlts?.[m] ?? '').replace(/\s+/g, ' ').trim().slice(0, 100)) : []
  const c = checked(title, body, ...(poll ? poll.options : []), ...alts)
  if (c.crisis && b.mode !== 'anyway' && b.mode !== 'staff') return { crisis: true }
  const g = b.mode !== 'staff' && groomAsk(c, b)
  if (g) return g
  if (b.mode === 'staff') {
    limit(`staffmsg:${user.id}`, 5, 3_600_000, '운영진에게만 보내기는 한 시간에 다섯 번까지예요. 급하면 1388 · 109 로 바로 연락해 주세요')
    // 글쓰기에서 늘 보낼 수 있어요(12-04) — 힘든 낱말이 있을 때만 청소년 보호 담당을 바로 부르고 1388 안내를 붙여요 (질문 · 요청까지 '힘든 마음'으로 부르면 급한 알림이 묻혀요)
    run('INSERT INTO messages(user_id, title, body, created_at, crisis) VALUES(?, ?, ?, ?, ?)', user.id, title, body, now(), c.crisis ? 1 : 0)
    if (c.crisis) toGuardians('힘든 마음을 운영진에게만 보낸 글이 있어요. 운영실에서 먼저 봐 주세요.', '#/admin/messages')
    note(user.id, 'help', c.crisis ? `운영진에게만 보냈어요. 당번이 먼저 살펴봐요. ${HELP}` : '운영진에게만 보냈어요. 다른 사람에게는 보이지 않아요. 답이 필요하면 운영진이 알림으로 보내요.')
    return { sent: 'staff' }
  }
  const imgs = imagesFor(user, b.images)
  limit(`post:${user.id}`, 1, 30_000, '글은 30초에 하나씩 올릴 수 있어요')
  limit(`postday:${user.id}`, 30, DAY, '오늘은 글을 많이 올렸어요. 내일 다시 올려 주세요')
  const id = tx(() => {
    const id = run('INSERT INTO posts(user_id, topic, tag, title, body, created_at, flagged, ip_enc, ip_tag, meet_id, images) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', user.id, meet ? '' : b.topic, poll ? '투표' : tagOf(b.tag), title, body, now(), c.crisis ? 1 : 0, IP.seal(ip), IP.tag(ip), meet?.id || null, imgs.length ? JSON.stringify(imgs) : null).lastInsertRowid
    if (poll) run('INSERT INTO polls(post_id, options, closes_at) VALUES(?, ?, ?)', id, JSON.stringify(poll.options), now() + poll.days * DAY)
    for (const m of imgs) run('UPDATE media SET post_id = ?, alt = ? WHERE id = ?', id, alts[b.images.indexOf(m)] || null, m)
    return id
  })
  if (c.crisis) {
    toGuardians('힘든 낱말이 들어간 글이 올라왔어요. 운영실에서 먼저 봐 주세요.', '#/admin')
    note(user.id, 'help', HELP)
  }
  groomFlag('post', id, c)
  if (!c.crisis && !c.groom) keywordNotes(id, title, body, user.id, meet ? meet.id : null)
  return { id }
}, 'user')
// 내 글 · 댓글 고치기: '고침'이 함께 보여요. 운영진이 숨긴 글은 고쳐도 숨겨진 채로 있어요
on('PUT', '/api/posts/:id', ({ user, p, body: b }) => {
  canWrite(user)
  const r = targetRow('post', p.id)
  if (r.user_id !== user.id || r.deleted) fail(403, 'mine', '내 글만 고칠 수 있어요')
  if (!r.meet_id && !(b.topic === r.topic ? TOPIC_LIST.includes(b.topic) : canPostTopic(b.topic))) topicFail(b.topic) // 끝난 특별 게시판의 내 글은 그 자리에서만 고쳐요
  const title = str(b.title, 60, '제목')
  const body = str(b.body, 2000, '내용')
  const c = checked(title, body)
  const g = groomAsk(c, b)
  if (g) return g
  limit(`edit:${user.id}`, 30, 3_600_000, '한 시간에 30번까지 고칠 수 있어요')
  groomFlag('post', r.id, c)
  run('UPDATE posts SET topic = ?, tag = ?, title = ?, body = ?, edited_at = ? WHERE id = ?', r.meet_id ? '' : b.topic, get('SELECT 1 FROM polls WHERE post_id = ?', r.id) ? '투표' : tagOf(b.tag), title, body, now(), r.id)
  if (c.crisis) {
    run('UPDATE posts SET flagged = 1 WHERE id = ? AND flagged = 0', r.id)
    toGuardians('힘든 낱말이 들어가게 고친 글이 있어요. 운영실에서 먼저 봐 주세요.', `#/admin/target/post/${r.id}`)
    note(user.id, 'help', HELP)
  }
  return { id: r.id }
}, 'user')
on('PUT', '/api/comments/:id', ({ user, p, body: b }) => {
  canWrite(user)
  const r = targetRow('comment', p.id)
  if (r.user_id !== user.id || r.deleted) fail(403, 'mine', '내 댓글만 고칠 수 있어요')
  const body = str(b.body, 500, '댓글')
  const c = checked(body)
  const g = groomAsk(c, b)
  if (g) return g
  limit(`edit:${user.id}`, 30, 3_600_000, '한 시간에 30번까지 고칠 수 있어요')
  run('UPDATE comments SET body = ?, edited_at = ? WHERE id = ?', body, now(), r.id)
  groomFlag('comment', r.id, c)
  if (c.crisis) {
    toGuardians('힘든 낱말이 들어가게 고친 댓글이 있어요.', `#/admin/target/comment/${r.id}`)
    note(user.id, 'help', HELP)
  }
  return { ok: true }
}, 'user')
on('DELETE', '/api/posts/:id', ({ user, p }) => {
  const r = targetRow('post', p.id)
  if (r.user_id !== user.id) fail(403, 'mine', '내 글만 지울 수 있어요')
  run("UPDATE posts SET deleted = 1, title = '', body = '' WHERE id = ?", r.id)
  dropMedia(r.id)
  return { ok: true }
}, 'user')
on('POST', '/api/posts/:id/comments', ({ user, p, body: b, ip }) => {
  canWrite(user)
  const post = targetRow('post', p.id)
  if (post.deleted || post.hidden) fail(404, 'gone', '숨겨졌거나 지워진 글이에요')
  if (post.meet_id) {
    meetSee(post.meet_id, user)
    // 모임 글 댓글은 모임에 들어간 사람(과 운영진)만: 열린 모임은 누구나 읽지만 쓰는 건 모임 사람이에요
    if (!meetRole(post.meet_id, user.id) && !staffLike(user)) fail(403, 'meet', '모임에 들어간 사람만 댓글을 달아요')
  }
  const body = str(b.body, 500, '댓글')
  const c = checked(body)
  const g = groomAsk(c, b)
  if (g) return g
  limit(`cm:${user.id}`, 10, 60_000, '댓글은 1분에 10개까지 달 수 있어요')
  let parent = null
  if (b.parentId) {
    parent = get('SELECT * FROM comments WHERE id = ? AND post_id = ? AND deleted = 0', intId(b.parentId), post.id)
    if (!parent) fail(404, 'gone', '답글을 달 댓글이 없어요')
    if (parent.parent_id) parent = get('SELECT * FROM comments WHERE id = ?', parent.parent_id) || parent // 답글의 답글은 같은 줄기에 달아요
  }
  const id = run('INSERT INTO comments(post_id, user_id, body, created_at, ip_enc, ip_tag, parent_id) VALUES(?, ?, ?, ?, ?, ?, ?)', post.id, user.id, body, now(), IP.seal(ip), IP.tag(ip), parent?.id || null).lastInsertRowid
  if (parent && parent.user_id !== user.id && parent.user_id !== post.user_id && !get('SELECT 1 FROM blocks WHERE user_id = ? AND blocked = ?', parent.user_id, user.id)) note(parent.user_id, 'comment', `${josa(tagName(user), '이', '가')} 내 댓글에 답글을 달았어요: "${body.slice(0, 30)}"`, `#/post/${post.id}/c/${id}`)
  if (post.user_id !== user.id && !get('SELECT 1 FROM blocks WHERE user_id = ? AND blocked = ?', post.user_id, user.id)) note(post.user_id, 'comment', `${josa(tagName(user), '이', '가')} 내 글에 댓글을 달았어요: "${body.slice(0, 30)}"`, `#/post/${post.id}/c/${id}`)
  if (c.crisis) {
    toGuardians('힘든 낱말이 들어간 댓글이 있어요.', `#/admin/target/comment/${id}`)
    note(user.id, 'help', HELP)
  }
  groomFlag('comment', id, c)
  return { id }
}, 'user')
on('DELETE', '/api/comments/:id', ({ user, p }) => {
  const r = targetRow('comment', p.id)
  if (r.user_id !== user.id) fail(403, 'mine', '내 댓글만 지울 수 있어요')
  run("UPDATE comments SET deleted = 1, body = '' WHERE id = ?", r.id)
  run('UPDATE posts SET answer_id = NULL WHERE answer_id = ?', r.id)
  return { ok: true }
}, 'user')
on('POST', '/api/react', ({ user, body: b }) => {
  if (!KINDS.includes(b.kind)) fail(400, 'kind', '공감 스티커를 골라 주세요')
  if (!['post', 'comment', 'answer'].includes(b.type)) fail(400, 'type', '잘못된 대상이에요')
  const r = targetRow(b.type, b.id)
  if (r.deleted || r.hidden) fail(404, 'gone', '숨겨졌거나 지워진 글이에요')
  const rp = b.type === 'post' ? r : b.type === 'comment' ? get('SELECT meet_id FROM posts WHERE id = ?', r.post_id) : null
  if (rp?.meet_id) meetSee(rp.meet_id, user)
  limit(`react:${user.id}`, 60, 60_000)
  const ex = get('SELECT kind FROM reactions WHERE type = ? AND target = ? AND user_id = ?', b.type, r.id, user.id)
  if (ex?.kind === b.kind) run('DELETE FROM reactions WHERE type = ? AND target = ? AND user_id = ?', b.type, r.id, user.id)
  else run('INSERT INTO reactions(type, target, user_id, kind) VALUES(?, ?, ?, ?) ON CONFLICT(type, target, user_id) DO UPDATE SET kind = excluded.kind', b.type, r.id, user.id, b.kind)
  return reactionsFor(b.type, [r.id], user.id)[r.id]
}, 'user')

// ── 신고 · 차단 ──
on('POST', '/api/report', ({ user, body: b }) => {
  if (!REASONS.includes(b.reason)) fail(400, 'reason', '무엇이 문제인지 골라 주세요')
  const r = targetRow(b.type, b.id)
  if (r.user_id === user.id) fail(400, 'mine', '내 글은 신고할 수 없어요')
  // 읽을 수 없는 것은 신고할 수 없어요 (12-04 보안 점검): 잠긴 · 미성년자 제한 모임 안 글 · 댓글, 아직 안 올린 강의
  //   공감(/api/react)과 같은 확인 — 사진 글은 신고 하나로 · 강의는 저작권 신고 하나로 먼저 숨어서, 모임 밖 사람이 볼 수 없는 글을 숨길 수 있었어요
  const mid = b.type === 'post' ? r.meet_id : b.type === 'comment' ? get('SELECT meet_id FROM posts WHERE id = ?', r.post_id)?.meet_id : null
  if (mid) meetSee(mid, user)
  // 강의 · 강의 질문: 강의 읽기(GET /api/lessons/:id)와 같은 규칙 — 지운 것 · 닫은 것 · 숨긴 것은 그 강의를 쓴 사람만 봐요
  if (b.type === 'lesson' || b.type === 'lq') {
    const l = get('SELECT l.open, l.hidden, l.deleted, c.user_id AS cuser, c.hidden AS chidden, c.deleted AS cdeleted FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ?', b.type === 'lesson' ? r.id : r.lesson_id)
    if (!l || l.deleted || l.cdeleted || ((!l.open || l.hidden || l.chidden) && l.cuser !== user.id)) fail(404, 'gone', '없는 글이에요')
  }
  // 채팅: 그 방에 들어갈 수 있는 사람만 (모임 공부방은 모임 사람 · 비공개 방은 그 방 사람) — 채팅 켜기 · 세 사람 조건은 안 봐요(봤던 것을 나중에 신고해도 돼요)
  if (b.type === 'chat' && !roomName(user, r.room)) fail(404, 'gone', '없는 글이에요')
  limit(`report:${user.id}`, 30, 3_600_000)
  run('INSERT INTO reports(type, target, reporter, reason, memo, created_at) VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', b.type, r.id, user.id, b.reason, memo(b.memo, 200), now())
  if (b.reason === REASONS[0]) toGuardians('위험해 보인다는 신고가 들어왔어요. 운영실에서 먼저 봐 주세요.', `#/admin/target/${b.type}/${r.id}`)
  // 같은 글에 서로 다른 세 사람이 신고하면 운영진이 보기 전에 먼저 숨겨요
  const n = get("SELECT COUNT(DISTINCT reporter) n FROM reports WHERE type = ? AND target = ? AND status = 'open'", b.type, r.id).n
  if (n >= 3 && !r.hidden) run(`UPDATE ${TABLE[b.type]} SET hidden = 1, hidden_reason = '신고 3개 · 운영진 확인 전', hidden_by = NULL WHERE id = ?`, r.id)
  else if (b.type === 'post' && r.images && !r.hidden) run("UPDATE posts SET hidden = 1, hidden_reason = '사진 신고 · 운영진 확인 전', hidden_by = NULL WHERE id = ?", r.id)
  // 강의 저작권 신고는 바로 숨기고 양쪽에 알려요 (저작권법 제103조) · 운영진이 '문제 없음'으로 닫으면 다시 보여요
  if (b.type === 'lesson' && b.reason === COPY && !r.hidden) {
    run("UPDATE lessons SET hidden = 1, hidden_reason = '저작권 신고 · 운영진 확인 전', hidden_by = NULL WHERE id = ?", r.id)
    note(r.user_id, 'mod', `강의 '${r.title}'에 저작권 신고가 들어와 잠시 숨겼어요. 직접 만든 내용이면 운영진이 확인한 뒤 다시 보이게 해요.`, `#/lesson/${r.id}`)
    note(user.id, 'report', `저작권 신고를 받았어요. 강의 ${josa(`'${r.title}'`, '을', '를')} 잠시 숨기고 운영진이 확인해요.`)
    toStaff(`저작권 신고로 강의를 잠시 숨겼어요 · '${r.title}'`, `#/admin/target/lesson/${r.id}`)
  }
  const block = !!b.block && r.user_id !== GUEST_ID
  if (block) run('INSERT INTO blocks(user_id, blocked) VALUES(?, ?) ON CONFLICT DO NOTHING', user.id, r.user_id)
  return { ok: true, blocked: block }
}, 'user')
on('POST', '/api/block', ({ user, body: b }) => {
  const id = intId(b.userId)
  if (id === user.id) fail(400, 'self', '나를 차단할 수는 없어요')
  if (id === GUEST_ID) fail(400, 'guest', '손님은 차단 대신 신고해 주세요')
  if (!userFromId(id)) fail(404, 'gone', '없는 사람이에요')
  run('INSERT INTO blocks(user_id, blocked) VALUES(?, ?) ON CONFLICT DO NOTHING', user.id, id)
  return { ok: true }
}, 'user')
on('DELETE', '/api/block/:id', ({ user, p }) => {
  run('DELETE FROM blocks WHERE user_id = ? AND blocked = ?', user.id, intId(p.id))
  return { ok: true }
}, 'user')
on('GET', '/api/blocks', ({ user }) => ({ list: all('SELECT u.id AS user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM blocks b JOIN users u ON u.id = b.blocked WHERE b.user_id = ?', user.id).map(author) }), 'user')

// ── 찾기: 이야기 제목 · 내용과 에듀 강의 (누구나) ──
const likeOf = (s) => `%${s.replace(/[\\%_]/g, (m) => `\\${m}`)}%`
on('GET', '/api/search', ({ user, q, ip }) => {
  limit(`search:${user ? `u${user.id}` : ip}`, 30, 60_000, '너무 자주 찾았어요. 잠시 뒤에 다시 해 주세요')
  const s = tidy(q.q).replace(/\s+/g, ' ').trim()
  if (s.length < 2 || s.length > 40) fail(400, 'q', '두 글자 이상 40자까지 찾을 수 있어요')
  const uid = user?.id || 0
  const like = likeOf(s)
  const topic = TOPIC_LIST.includes(q.topic) ? q.topic : ''
  const tag = TAGS.includes(q.tag) ? q.tag : '' // 찾은 결과를 #주제 · 말머리로 걸러요
  const rows = all(
    `SELECT p.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus,
      (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) AS cm
     FROM posts p JOIN users u ON u.id = p.user_id
     WHERE p.deleted = 0 AND p.hidden = 0 AND p.meet_id IS NULL AND (p.title LIKE ? ESCAPE '\\' OR p.body LIKE ? ESCAPE '\\') AND (? = '' OR p.topic = ?) AND (? = '' OR IFNULL(p.tag, '잡담') = ?)
       AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?)
     ORDER BY p.id DESC LIMIT 30`,
    like, like, topic, topic, tag, tag, uid,
  )
  const rx = reactionsFor('post', rows.map((r) => r.id), uid)
  const lessons = all(
    `SELECT l.id, l.title, c.title AS course, c.subject FROM lessons l JOIN courses c ON c.id = l.course_id
     WHERE l.open = 1 AND l.deleted = 0 AND l.hidden = 0 AND c.deleted = 0 AND c.hidden = 0
       AND (l.title LIKE ? ESCAPE '\\' OR c.title LIKE ? ESCAPE '\\' OR l.body LIKE ? ESCAPE '\\') ORDER BY c.id, l.no LIMIT 20`,
    like, like, like,
  )
  return { q: s, topic, posts: rows.map((r) => postOut(r, rx[r.id], uid)), lessons }
}, 'reader')

// ── 다시 봐 달라는 요청: 숨겨진 내 글이나 경고 · 쉬게 하기를 다른 운영진이 다시 봐요 ──
on('POST', '/api/appeals', ({ user, body: b }) => {
  const text = str(b.body, 500, '이유', 5)
  let type = 'account'
  let target = null
  if (b.type && b.type !== 'account') {
    const r = targetRow(b.type, b.id)
    if (r.user_id !== user.id) fail(403, 'mine', '내 글만 다시 봐 달라고 할 수 있어요')
    if (!r.hidden) fail(400, 'state', '숨겨진 글이 아니에요')
    type = b.type
    target = r.id
  } else if (user.status !== 'suspended' && !user.warns) fail(400, 'state', '다시 봐 달라고 할 일이 없어요')
  if (get("SELECT 1 FROM appeals WHERE user_id = ? AND type = ? AND IFNULL(target, 0) = ? AND status = 'open'", user.id, type, target || 0)) fail(409, 'dup', '이미 요청했어요. 운영진이 살펴보고 알려 줘요')
  limit(`appeal:${user.id}`, 5, DAY, '요청은 하루에 다섯 번까지예요')
  run('INSERT INTO appeals(user_id, type, target, body, created_at) VALUES(?, ?, ?, ?, ?)', user.id, type, target, text, now())
  toStaff(`다시 봐 달라는 요청이 있어요 · ${tagName(user)}`, '#/admin/appeals', user.id)
  return { ok: true }
}, 'user')

// ── #주제 · 오늘의 질문 · 알림 ──
on('GET', '/api/topics', ({ user }) => {
  const today = dayStart(dayOf())
  return {
    topics: topicsNow().map(([tag, desc, sp]) => {
      const latest = get('SELECT title FROM posts WHERE topic = ? AND deleted = 0 AND hidden = 0 AND user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY id DESC LIMIT 1', tag, user?.id || 0)
      const c = get('SELECT COUNT(*) n, SUM(created_at >= ?) today, COUNT(DISTINCT CASE WHEN created_at >= ? THEN user_id END) people FROM posts WHERE topic = ? AND deleted = 0 AND hidden = 0', today, today, tag)
      const posts = all('SELECT p.id, p.title, p.tag, p.created_at, (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) cm FROM posts p WHERE p.topic = ? AND p.deleted = 0 AND p.hidden = 0 AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY p.id DESC LIMIT 3', tag, user?.id || 0).map((r) => ({ id: r.id, title: r.title, tag: r.tag, createdAt: r.created_at, comments: r.cm }))
      return { tag, desc, special: !!sp, color: sp?.color || null, until: sp?.until || null, count: c.n, today: c.today || 0, people: c.people || 0, latest: latest?.title || null, posts }
    }),
    // 끝난 특별 게시판: 글쓰기는 닫혔고 읽기만 남아요 (최근 6개)
    past: boardsAll().filter((b) => b.ends_at && b.ends_at <= now()).slice(-6).reverse().map((b) => ({ tag: b.tag, desc: b.desc, color: b.color, endedAt: b.ends_at, count: get('SELECT COUNT(*) n FROM posts WHERE topic = ? AND deleted = 0 AND hidden = 0', b.tag).n })),
  }
}, 'reader')
on('GET', '/api/question', ({ user, q }) => {
  const uid = user?.id || 0
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q.day || '') && q.day <= dayOf() ? q.day : dayOf()
  const qs = questionOf(day)
  const mineRow = get('SELECT id, body FROM answers WHERE day = ? AND user_id = ? AND deleted = 0', day, uid)
  const rows = all('SELECT a.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM answers a JOIN users u ON u.id = a.user_id WHERE a.day = ? AND a.deleted = 0 AND a.hidden = 0 AND a.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY a.id DESC LIMIT 60', day, uid)
  const rx = reactionsFor('answer', rows.map((r) => r.id), uid)
  return {
    day, question: qs.text,
    count: get('SELECT COUNT(*) n FROM answers WHERE day = ? AND deleted = 0 AND hidden = 0', day).n,
    mine: mineRow ? { id: mineRow.id, body: mineRow.body } : null,
    answers: rows.map((r) => ({ id: r.id, body: mineOrig(r, uid, 'body'), masked: !!r.orig, createdAt: r.created_at, author: author(r), mine: r.user_id === uid, reactions: rx[r.id].counts, myReaction: rx[r.id].mine })),
    past: Array.from({ length: 7 }, (_, i) => addDays(dayOf(), -(i + 1))).map((d) => ({ day: d, question: questionOf(d).text, count: get('SELECT COUNT(*) n FROM answers WHERE day = ? AND deleted = 0 AND hidden = 0', d).n })),
  }
}, 'reader')
on('POST', '/api/answers', ({ user, body: b, ip }) => {
  canWrite(user)
  const body = str(b.body, 100, '답')
  const c = checked(body)
  const day = dayOf()
  if (get('SELECT 1 FROM answers WHERE day = ? AND user_id = ? AND deleted = 0', day, user.id)) fail(409, 'dup', '오늘은 이미 답했어요')
  limit(`ans:${user.id}`, 10, DAY, '오늘은 답을 여러 번 다시 썼어요. 내일 다시 답해 주세요')
  run('DELETE FROM answers WHERE day = ? AND user_id = ? AND deleted = 1', day, user.id)
  const id = run('INSERT INTO answers(day, user_id, body, created_at, ip_enc, ip_tag) VALUES(?, ?, ?, ?, ?, ?)', day, user.id, body, now(), IP.seal(ip), IP.tag(ip)).lastInsertRowid
  if (c.crisis) {
    toGuardians('힘든 낱말이 들어간 오늘의 질문 답이 있어요.', `#/admin/target/answer/${id}`)
    note(user.id, 'help', HELP)
  }
  return { id, count: get('SELECT COUNT(*) n FROM answers WHERE day = ? AND deleted = 0 AND hidden = 0', day).n }
}, 'user')
on('DELETE', '/api/answers/:id', ({ user, p }) => {
  const r = targetRow('answer', p.id)
  if (r.user_id !== user.id) fail(403, 'mine', '내 답만 지울 수 있어요')
  run("UPDATE answers SET deleted = 1, body = '' WHERE id = ?", r.id)
  return { ok: true }
}, 'user')
on('GET', '/api/notes', ({ user }) => ({ list: all('SELECT id, kind, text, link, created_at AS createdAt, read FROM notes WHERE user_id = ? ORDER BY id DESC LIMIT 60', user.id) }), 'user')
// 알림 읽음: 하나(id) 또는 모두
on('POST', '/api/notes/read', ({ user, body: b }) => {
  if (b.id) run('UPDATE notes SET read = 1 WHERE user_id = ? AND id = ?', user.id, intId(b.id))
  else run('UPDATE notes SET read = 1 WHERE user_id = ? AND read = 0', user.id)
  return { ok: true }
}, 'user')
on('GET', '/api/me/stats', ({ user }) => {
  const today = dayOf()
  const s = studyOf(user)
  return {
    posts: get('SELECT COUNT(*) n FROM posts WHERE user_id = ? AND deleted = 0', user.id).n,
    answers: get('SELECT COUNT(*) n FROM answers WHERE user_id = ? AND deleted = 0', user.id).n,
    studyWeek: s.week.reduce((m, d) => m + d.mins, 0),
    todayAnswer: get('SELECT body FROM answers WHERE day = ? AND user_id = ? AND deleted = 0', today, user.id)?.body || null,
    stickers: Object.fromEntries(all(`SELECT r.kind, COUNT(*) n FROM reactions r LEFT JOIN posts p ON r.type = 'post' AND p.id = r.target LEFT JOIN comments c ON r.type = 'comment' AND c.id = r.target LEFT JOIN answers a ON r.type = 'answer' AND a.id = r.target WHERE COALESCE(p.user_id, c.user_id, a.user_id) = ? GROUP BY r.kind`, user.id).map((r) => [r.kind, r.n])),
    blocked: blockedBy(user.id).length,
    ...badgesOf(user),
  }
}, 'user')
// 배지: 나만 보는 활동 기록이에요 (다른 사람과 견주는 순위는 없어요)
function badgesOf(u) {
  const days = new Set(all('SELECT day FROM answers WHERE user_id = ? AND deleted = 0', u.id).map((r) => r.day))
  let streak = 0
  let d = days.has(dayOf()) ? dayOf() : addDays(dayOf(), -1)
  while (days.has(d)) {
    streak++
    d = addDays(d, -1)
  }
  let best = 0
  let len = 0
  let prev = null
  for (const x of [...days].sort()) {
    len = prev && addDays(prev, 1) === x ? len + 1 : 1
    best = Math.max(best, len)
    prev = x
  }
  const posts = get('SELECT COUNT(*) n FROM posts WHERE user_id = ? AND deleted = 0', u.id).n
  const studyAll = Math.round((get('SELECT SUM(COALESCE(ended_at, ping_at) - started_at) s FROM study WHERE user_id = ?', u.id).s || 0) / 60_000)
  const help = get("SELECT COUNT(*) n FROM reactions r JOIN posts p ON r.type = 'post' AND p.id = r.target WHERE p.user_id = ? AND r.kind = '도움'", u.id).n + get("SELECT COUNT(*) n FROM reactions r JOIN comments c ON r.type = 'comment' AND c.id = r.target WHERE c.user_id = ? AND r.kind = '도움'", u.id).n
  const memberDays = Math.floor((now() - u.created_at) / DAY)
  return {
    streak, best, studyAll, memberDays,
    badges: [
      ['첫 이야기', 'pencil-line', posts >= 1, '이야기 1개 쓰기'],
      ['이야기 10', 'messages-square', posts >= 10, `이야기 10개 · 지금 ${posts}`],
      ['첫 답', 'message-circle', days.size >= 1, '오늘의 질문에 답하기'],
      ['7일 연속 답', 'flame', best >= 7, `7일 이어서 답하기 · 가장 길게 ${best}일`],
      ['공부 10시간', 'timer', studyAll >= 600, `공부 타이머 10시간 · 지금 ${Math.floor(studyAll / 60)}시간`],
      ['도움 10', 'lightbulb', help >= 10, `도움 스티커 10개 받기 · 지금 ${help}`],
      ['강의자', 'graduation-cap', isLecturer(u.id), '강의자 되기'],
      ['모여봄 30일', 'calendar-check', memberDays >= 30, `가입하고 30일 · 지금 ${memberDays}일`],
    ].map(([label, icon, got, hint]) => ({ label, icon, got, hint })),
  }
}

// ── 공부방 ──
on('GET', '/api/study', ({ user }) => studyOf(user), 'user')
on('POST', '/api/study/start', ({ user, body: b }) => {
  if (!SUBJECTS.includes(b.subject)) fail(400, 'subject', '과목을 골라 주세요')
  if (!roomName(user, b.room)) fail(400, 'room', '방을 골라 주세요')
  if (userRoom(b.room)) run('UPDATE study_rooms SET last_at = ? WHERE id = ?', now(), userRoom(b.room).id)
  limit(`study:${user.id}`, 30, 60_000)
  tx(() => {
    closeStudy(user.id)
    run('INSERT INTO study(user_id, subject, room, started_at, ping_at) VALUES(?, ?, ?, ?, ?)', user.id, b.subject, b.room, now(), now())
  })
  return studyOf(user)
}, 'user')
// 공부 신호(1분마다 · 화면이 보일 때): 10분 넘게 끊겼다가 다시 오면 그 사이를 통째로 세지 않고, 끊긴 뒤 10분까지만 세고 기록을 닫아요
on('POST', '/api/study/ping', ({ user }) => {
  const t = now()
  const open = get('SELECT id, ping_at FROM study WHERE user_id = ? AND ended_at IS NULL', user.id)
  if (!open) return { ok: true, active: false }
  if (open.ping_at < t - STALE) {
    closeStudy(user.id)
    return { ok: true, active: false }
  }
  run('UPDATE study SET ping_at = ? WHERE id = ?', t, open.id)
  return { ok: true, active: true }
}, 'user')
on('POST', '/api/study/stop', ({ user, body: b }) => {
  closeStudy(user.id, Number(b.at) || now())
  return studyOf(user)
}, 'user')
const ROOM_SHOW = 60 // 같이 공부하기 방에 한 번에 보여 주는 자리 수 (넘기면 다음 60자리)
on('GET', '/api/study/room/:room', ({ user, p, q }) => {
  const rname = roomName(user, p.room)
  if (!rname) fail(404, 'room', '없는 방이에요')
  const t = now()
  const today = dayOf(t)
  const crowd = all('SELECT s.user_id, s.subject, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, u.chat_on FROM study s JOIN users u ON u.id = s.user_id WHERE s.room = ? AND s.ended_at IS NULL AND s.ping_at > ? ORDER BY s.started_at', p.room, t - STALE)
  // 자리 번호: 나는 늘 001 · 나머지는 먼저 들어온 차례. 1000명을 다 보내면 볼 때마다 50KB 가 넘고 화면도 무거워서 60자리씩 넘겨 봐요
  const me = crowd.find((r) => r.user_id === user.id)
  const bySubject = {}
  for (const r of crowd) bySubject[r.subject] = (bySubject[r.subject] || 0) + 1
  // 거르기(f = 과목 하나 · 'chat' = 채팅 켠 사람) · 이름표 찾기(q) 를 해도 자리 번호는 그대로예요
  let list = [...(me ? [me] : []), ...crowd.filter((r) => r !== me)].map((r, i) => ({ r, seat: i + 1 }))
  const f = String(q.f || '')
  if (f === 'chat') list = list.filter((x) => x.r.chat_on)
  else if (SUBJECTS.includes(f)) list = list.filter((x) => x.r.subject === f)
  const word = String(q.q || '').trim().slice(0, 20)
  if (word) list = list.filter((x) => author(x.r).name.includes(word))
  // 몇째 자리부터: 60의 배수로 맞추고, 그새 사람이 줄어 끝을 넘으면 마지막 쪽으로
  const last = list.length ? Math.floor((list.length - 1) / ROOM_SHOW) * ROOM_SHOW : 0
  const from = Math.min(last, Math.max(0, Math.floor((Number(q.from) || 0) / ROOM_SHOW) * ROOM_SHOW))
  const page = list.slice(from, from + ROOM_SHOW)
  const people = page.map((x) => x.r)
  // 오늘 공부한 시간: 보여 줄 사람들 것을 한 번에 불러요 (사람마다 따로 물으면 1000명 방에서 질의가 1000번)
  const ss = new Map()
  if (people.length) for (const s of all(`SELECT * FROM study WHERE user_id IN (${marks(people.length)}) AND (ended_at IS NULL OR ended_at > ?)`, ...people.map((r) => r.user_id), dayStart(today))) (ss.get(s.user_id) || ss.set(s.user_id, []).get(s.user_id)).push(s)
  return {
    room: { id: p.room, name: rname },
    chatOn: !!user.chat_on && !roomChatShut(p.room),
    noChat: roomChatShut(p.room), // 비공개 방은 세 사람 이상이 함께 공부할 때만 채팅이 열려요
    chatMin: userRoom(p.room)?.private ? ROOM_CHAT_MIN : 0,
    cheerKinds: CHEERS,
    cheers: all('SELECT c.id, c.kind AS cheer, c.created_at, c.from_id AS user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM cheers c JOIN users u ON u.id = c.from_id WHERE c.to_id = ? AND c.room = ? AND c.created_at > ? AND c.from_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY c.id DESC LIMIT 20', user.id, p.room, t - DAY, user.id).map((x) => ({ id: x.id, kind: x.cheer, at: x.created_at, from: author(x).name })),
    count: crowd.length,
    chatCount: crowd.filter((r) => r.chat_on).length,
    bySubject,
    total: list.length, // 거르고 찾은 뒤 사람 수 (쪽 나누기)
    from,
    people: page.map(({ r, seat }) => ({ ...author(r), seat, subject: r.subject, chat: !!r.chat_on, me: r.user_id === user.id, today: minsOn(ss.get(r.user_id) || [], today, t) })),
  }
}, 'user')
// 공부방 응원 스티커: 같은 방에서 지금 공부하는 사람에게 정해진 말 하나 · 차단한 사이는 안 돼요 · 같은 사람에게 10분에 한 번 · 하루 뒤 지워요
on('POST', '/api/study/cheer', ({ user, body: b }) => {
  if (!CHEERS.includes(b.kind)) fail(400, 'kind', '응원을 골라 주세요')
  const to = intId(b.to)
  const t = now()
  const room = String(b.room || '')
  const inRoom = (uid) => !!get('SELECT 1 FROM study WHERE user_id = ? AND room = ? AND ended_at IS NULL AND ping_at > ?', uid, room, t - STALE)
  if (to === user.id || !roomName(user, room) || !inRoom(user.id) || !inRoom(to)) fail(400, 'room', '같은 방에서 지금 공부하는 사람에게만 보낼 수 있어요')
  if (get('SELECT 1 FROM blocks WHERE (user_id = ? AND blocked = ?) OR (user_id = ? AND blocked = ?)', user.id, to, to, user.id)) fail(403, 'block', '보낼 수 없는 사람이에요')
  limit(`cheer:${user.id}:${to}`, 1, 10 * 60_000, '같은 사람에게는 10분에 한 번 보낼 수 있어요')
  limit(`cheer:${user.id}`, 20, 3_600_000)
  run('INSERT INTO cheers(room, from_id, to_id, kind, created_at) VALUES(?, ?, ?, ?, ?)', room, user.id, to, b.kind, t)
  return { ok: true }
}, 'user')
// ── 공부방 채팅: 켠 사람끼리만 · 같은 방 단체 채팅(1:1 은 없어요) · 글과 같은 점검 · 신고 · 차단 · 7일 뒤 지움 ──
// ponytail: 화면이 3초마다 새 채팅을 물어요(polling) — 방이 붐비면 SSE 로 바꾸기
const chatOut = (c, uid) => ({ id: c.id, body: c.deleted ? '' : mineOrig(c, uid, 'body'), createdAt: c.created_at, author: author(c), mine: c.user_id === uid, hidden: !!c.hidden, gone: !!c.deleted })
function chatRoom(user, room) {
  if (!roomName(user, room)) fail(404, 'room', '없는 방이에요')
  if (roomChatShut(room)) fail(403, 'few', `비공개 방 채팅은 ${ROOM_CHAT_MIN}명 이상이 함께 공부할 때 열려요`)
  if (!user.chat_on) fail(403, 'off', '채팅을 켜야 보고 보낼 수 있어요')
}
const roomTitle = (id) => {
  if (ROOMS[id]) return ROOMS[id]
  const ur = /^r(\d+)$/.exec(String(id || ''))
  if (ur) return get('SELECT name FROM study_rooms WHERE id = ?', Number(ur[1]))?.name || '회원이 연 방'
  const k = /^m(\d+)$/.exec(String(id || ''))
  return k ? `${get('SELECT name FROM meets WHERE id = ?', Number(k[1]))?.name || '모임'} 공부방` : String(id)
}
on('POST', '/api/study/chat', ({ user, body: b }) => {
  run('UPDATE users SET chat_on = ? WHERE id = ?', b.on ? 1 : 0, user.id)
  return { chatOn: !!b.on }
}, 'user')
on('GET', '/api/study/room/:room/chat', ({ user, p, q }) => {
  chatRoom(user, p.room)
  const rows = all(`SELECT c.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM chats c JOIN users u ON u.id = c.user_id WHERE c.room = ? AND c.id > ? AND c.created_at > ? AND (c.hidden = 0 OR c.user_id = ?) AND c.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY c.id DESC LIMIT 60`, p.room, Number(q.after) || 0, now() - DAY, user.id, user.id)
  return { list: rows.reverse().map((c) => chatOut(c, user.id)) }
}, 'user')
on('POST', '/api/study/room/:room/chat', ({ user, p, body: b }) => {
  canWrite(user)
  chatRoom(user, p.room)
  const body = str(b.body, 200, '채팅')
  const c = checked(body)
  if (c.crisis && b.mode !== 'anyway') return { crisis: true }
  const g = groomAsk(c, b)
  if (g) return g
  limit(`chat:${user.id}`, 1, 1500, '조금만 천천히 보내 주세요')
  limit(`chatmin:${user.id}`, 20, 60_000, '채팅은 1분에 20개까지 보낼 수 있어요')
  const id = run('INSERT INTO chats(room, user_id, body, created_at, flagged) VALUES(?, ?, ?, ?, ?)', p.room, user.id, body, now(), c.crisis ? 1 : 0).lastInsertRowid
  if (c.crisis) toGuardians('공부방 채팅에 힘든 낱말이 있어요. 운영실에서 먼저 봐 주세요.', `#/admin/target/chat/${id}`)
  groomFlag('chat', id, c)
  return { id }
}, 'user')
on('DELETE', '/api/study/chat/:id', ({ user, p }) => {
  const c = targetRow('chat', p.id)
  if (c.user_id !== user.id) fail(403, 'mine', '내 채팅만 지울 수 있어요')
  // 신고된 채팅은 방에서만 지우고 내용은 운영진이 판단할 수 있게 남겨요 (신고 기록과 함께 1년 안에 지워져요)
  run("UPDATE chats SET deleted = 1, body = CASE WHEN id IN (SELECT target FROM reports WHERE type = 'chat') THEN body ELSE '' END WHERE id = ?", c.id)
  return { ok: true }
}, 'user')
on('POST', '/api/ddays', ({ user, body: b }) => {
  const title = str(b.title, 20, 'D-day 이름')
  if (!realDay(b.day) || b.day < dayOf()) fail(400, 'day', '오늘이나 그 뒤 날짜를 골라 주세요') // 2026-13-45 처럼 없는 날짜도 걸러요
  if (get('SELECT COUNT(*) n FROM ddays WHERE user_id = ?', user.id).n >= 10) fail(400, 'many', 'D-day 는 10개까지예요')
  run('INSERT INTO ddays(user_id, title, day) VALUES(?, ?, ?)', user.id, title, b.day)
  return studyOf(user)
}, 'user')
on('DELETE', '/api/ddays/:id', ({ user, p }) => {
  run('DELETE FROM ddays WHERE id = ? AND user_id = ?', intId(p.id), user.id)
  return studyOf(user)
}, 'user')
on('POST', '/api/todos', ({ user, body: b }) => {
  const text = str(b.text, 40, '할 일')
  if (b.subject && !SUBJECTS.includes(b.subject)) fail(400, 'subject', '과목을 골라 주세요')
  // 플래너: 오늘부터 60일 뒤까지 날짜를 정해 미리 적어 둘 수 있어요 (안 정하면 오늘)
  const day = b.day === undefined ? dayOf() : realDay(b.day) && b.day >= dayOf() && b.day <= addDays(dayOf(), 60) ? b.day : fail(400, 'day', '오늘부터 60일 뒤까지 정할 수 있어요')
  if (get('SELECT COUNT(*) n FROM todos WHERE user_id = ? AND day = ?', user.id, day).n >= 20) fail(400, 'many', '할 일은 하루 20개까지예요')
  run('INSERT INTO todos(user_id, day, text, subject, minutes) VALUES(?, ?, ?, ?, ?)', user.id, day, text, b.subject || null, Number.isInteger(b.minutes) ? Math.min(600, Math.max(5, b.minutes)) : null)
  return studyOf(user)
}, 'user')
on('POST', '/api/todos/:id/toggle', ({ user, p }) => {
  run('UPDATE todos SET done = 1 - done WHERE id = ? AND user_id = ?', intId(p.id), user.id)
  return studyOf(user)
}, 'user')
on('DELETE', '/api/todos/:id', ({ user, p }) => {
  // 반복 할 일에서 생긴 것을 지우면 그날만 건너뛴 것으로 적어 둬요 (안 그러면 다음에 플래너를 열 때 다시 생겨요)
  const td = get('SELECT rule_id, day FROM todos WHERE id = ? AND user_id = ?', intId(p.id), user.id)
  if (td?.rule_id) run('INSERT OR IGNORE INTO rule_skips(user_id, rule_id, day) VALUES(?, ?, ?)', user.id, td.rule_id, td.day)
  run('DELETE FROM todos WHERE id = ? AND user_id = ?', intId(p.id), user.id)
  return studyOf(user)
}, 'user')
on('POST', '/api/study/clear', ({ user, body: b }) => {
  if (b.day) run('DELETE FROM study WHERE user_id = ? AND started_at >= ? AND started_at < ? AND ended_at IS NOT NULL', user.id, dayStart(b.day), dayStart(b.day) + DAY)
  else run('DELETE FROM study WHERE user_id = ? AND ended_at IS NOT NULL', user.id)
  return studyOf(user)
}, 'user')

// ════════════════════════ 에듀 ════════════════════════
// 누구나 로그인 없이 읽어요 (만 14세 미만도) · 읽기만 하면 IP 를 저장하지 않아요 · 강의는 운영진이 인정한 강의자만 써요
const eduQOn = () => setting('edu_q') !== '0'
function blocksOf(json) {
  try {
    const v = JSON.parse(json)
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}
const plainOf = (blocks) => blocks.map((x) => [x.text, x.name, x.code, x.q, ...(x.options || []), x.why].filter(Boolean).join(' ')).join('\n')
const minutesOf = (blocks) => Math.max(1, Math.round(plainOf(blocks).length / 250) + blocks.filter((x) => x.t === 'quiz').length)
function cleanBlocks(list) {
  if (!Array.isArray(list) || !list.length) fail(400, 'blocks', '글이나 코드를 하나 이상 넣어 주세요')
  if (list.length > 30) fail(400, 'blocks', '블록은 한 강에 30개까지예요')
  return list.map((x) => {
    if (x?.t === 'text') return { t: 'text', text: str(x.text, 1500, '글') }
    if (x?.t === 'key') return { t: 'key', text: str(x.text, 300, '핵심') }
    if (x?.t === 'code') return { t: 'code', name: String(x.name || '').trim().slice(0, 40), code: str(x.code, 3000, '코드') }
    if (x?.t === 'quiz') {
      const options = (Array.isArray(x.options) ? x.options : []).map((o) => String(o ?? '').trim()).filter(Boolean)
      if (options.length < 2 || options.length > 5) fail(400, 'quiz', '확인 문제 보기는 2~5개예요')
      if (options.some((o) => o.length > 80)) fail(400, 'quiz', '보기는 80자까지예요')
      const answer = Number(x.answer)
      if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) fail(400, 'quiz', '확인 문제의 정답을 골라 주세요')
      return { t: 'quiz', q: str(x.q, 200, '확인 문제'), options, answer, why: String(x.why || '').trim().slice(0, 300) }
    }
    return fail(400, 'blocks', '모르는 블록이에요')
  })
}
const lecturerOnly = (user) => {
  if (!isLecturer(user.id)) fail(403, 'lecturer', '운영진이 인정한 강의자만 강의를 써요')
  canWrite(user)
}
function myCourse(user, id) {
  const c = get('SELECT * FROM courses WHERE id = ? AND deleted = 0', intId(id))
  if (!c || c.user_id !== user.id) fail(404, 'gone', '내 강의가 아니에요')
  return c
}
const openLessons = (courseId) => all('SELECT id, no, title FROM lessons WHERE course_id = ? AND open = 1 AND deleted = 0 AND hidden = 0 ORDER BY no, id', courseId)
on('GET', '/api/edu', ({ user, ip }) => {
  if (!user) limit(`edu:${ip}`, 240, 60_000)
  const courses = all('SELECT c.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM courses c JOIN users u ON u.id = c.user_id WHERE c.deleted = 0 AND c.hidden = 0 ORDER BY c.updated_at DESC LIMIT 60')
    .map((c) => ({ id: c.id, title: c.title, subject: c.subject, level: c.level, intro: c.intro, prevId: c.prev_id || null, author: eduAuthor(c), lessons: all('SELECT id, title, body FROM lessons WHERE course_id = ? AND open = 1 AND deleted = 0 AND hidden = 0 ORDER BY no, id', c.id).map((l) => {
      const bs = blocksOf(l.body)
      return { id: l.id, title: l.title, minutes: minutesOf(bs), quiz: bs.filter((x) => x.t === 'quiz').length } // 강의 카드 · 이어서 듣기에 걸리는 시간 · 확인 문제 수
    }) }))
    .filter((c) => c.lessons.length)
  const lec = user && isLecturer(user.id)
  return {
    courses,
    askOn: eduQOn(),
    me: user ? {
      lecturer: lec,
      app: get('SELECT topic, level, status, note, created_at AS createdAt FROM lecturers WHERE user_id = ? ORDER BY id DESC LIMIT 1', user.id) || null,
      // 강의 쓰기 목록 카드(1안): 누구를 위한 강의 · 마지막으로 고친 때(강의 정보나 강) · 아직 답하지 않은 질문
      mine: lec ? all('SELECT id, title, subject, level, hidden, updated_at FROM courses WHERE user_id = ? AND deleted = 0 ORDER BY updated_at DESC', user.id).map(({ updated_at: up, ...c }) => ({
        ...c,
        lessons: get('SELECT COUNT(*) n FROM lessons WHERE course_id = ? AND deleted = 0', c.id).n,
        open: openLessons(c.id).length,
        edited: Math.max(up || 0, get('SELECT MAX(updated_at) m FROM lessons WHERE course_id = ? AND deleted = 0', c.id).m || 0),
        wait: get('SELECT COUNT(*) n FROM lqs q JOIN lessons l ON l.id = q.lesson_id WHERE l.course_id = ? AND l.deleted = 0 AND q.deleted = 0 AND q.hidden = 0 AND q.reply IS NULL', c.id).n,
      })) : [],
    } : null,
  }
})
on('GET', '/api/lessons/:id', ({ user, p, ip }) => {
  if (!user) limit(`edu:${ip}`, 240, 60_000)
  const uid = user?.id || 0
  const l = get('SELECT l.*, c.title AS ctitle, c.subject, c.level, c.user_id AS cuser, c.hidden AS chidden, c.deleted AS cdeleted, c.prev_id AS cprev FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ?', intId(p.id))
  const mine = !!l && l.cuser === uid
  if (!l || l.deleted || l.cdeleted || ((!l.open || l.hidden || l.chidden) && !mine)) fail(404, 'gone', '숨겨졌거나 아직 올라오지 않은 강의예요')
  // 본 사람 수: 같은 사람은 6시간에 한 번 (강의자 화면에서만 보여요 · 쓴 사람은 세지 않아요)
  const vk = `l${l.id}:${uid ? `u${uid}` : IP.tag(ip)}`
  if (!mine && !(seen.get(vk) > now())) {
    seen.set(vk, now() + 6 * 3_600_000)
    run('UPDATE lessons SET views = views + 1 WHERE id = ?', l.id)
  }
  const toc = all('SELECT id, title FROM lessons WHERE course_id = ? AND deleted = 0 AND ((open = 1 AND hidden = 0) OR ? = 1) ORDER BY no, id', l.course_id, mine ? 1 : 0)
  const i = toc.findIndex((x) => x.id === l.id)
  const au = get('SELECT id AS user_id, kind, animal, mod, rank, status AS ustatus FROM users WHERE id = ?', l.cuser)
  const blocks = blocksOf(l.body)
  const qs = user ? all('SELECT q.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM lqs q JOIN users u ON u.id = q.user_id WHERE q.lesson_id = ? AND q.deleted = 0 AND (q.hidden = 0 OR q.user_id = ?) AND q.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY q.id', l.id, uid, uid) : null
  return {
    lesson: { id: l.id, no: i + 1, title: l.title, blocks, minutes: minutesOf(blocks), open: !!l.open, hidden: !!l.hidden, hiddenReason: l.hidden ? l.hidden_reason : null, updatedAt: l.updated_at },
    course: { id: l.course_id, title: l.ctitle, subject: l.subject, level: l.level, author: eduAuthor(au), prev: l.cprev ? get('SELECT id, title FROM courses WHERE id = ? AND deleted = 0 AND hidden = 0', l.cprev) || null : null },
    toc, prev: toc[i - 1] || null, next: toc[i + 1] || null, mine,
    askOn: eduQOn(),
    qCount: get('SELECT COUNT(*) n FROM lqs WHERE lesson_id = ? AND deleted = 0 AND hidden = 0', l.id).n,
    questions: qs && qs.map((q) => ({ id: q.id, body: q.body, createdAt: q.created_at, author: author(q), mine: q.user_id === uid, hidden: !!q.hidden, reply: q.reply, replyAt: q.reply_at })),
  }
})
// 강의 한 곳: 소개 · 차례(강마다 걸리는 시간) · 먼저 들을 강의 · 이어 들을 강의
on('GET', '/api/courses/:id', ({ user, p, ip }) => {
  if (!user) limit(`edu:${ip}`, 240, 60_000)
  const c = get('SELECT c.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM courses c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.deleted = 0', intId(p.id))
  const mine = !!c && c.user_id === user?.id
  if (!c || (c.hidden && !mine)) fail(404, 'gone', '숨겨졌거나 지워진 강의예요')
  const ls = all('SELECT id, title, body FROM lessons WHERE course_id = ? AND deleted = 0 AND ((open = 1 AND hidden = 0) OR ? = 1) ORDER BY no, id', c.id, mine ? 1 : 0)
  if (!ls.length && !mine) fail(404, 'gone', '아직 올라온 강이 없어요')
  return {
    course: {
      id: c.id, title: c.title, subject: c.subject, level: c.level, intro: c.intro, author: eduAuthor(c), updatedAt: c.updated_at, mine,
      prev: c.prev_id ? get('SELECT id, title FROM courses WHERE id = ? AND deleted = 0 AND hidden = 0', c.prev_id) || null : null,
      next: all('SELECT id, title FROM courses c2 WHERE prev_id = ? AND deleted = 0 AND hidden = 0 AND EXISTS (SELECT 1 FROM lessons l WHERE l.course_id = c2.id AND l.open = 1 AND l.deleted = 0 AND l.hidden = 0) LIMIT 3', c.id),
    },
    lessons: ls.map((l) => ({ id: l.id, title: l.title, minutes: minutesOf(blocksOf(l.body)) })),
    qCount: get('SELECT COUNT(*) n FROM lqs q JOIN lessons l ON l.id = q.lesson_id WHERE l.course_id = ? AND q.deleted = 0 AND q.hidden = 0', c.id).n,
  }
})
// 강의자 화면: 내 강의마다 강별 본 사람 수 · 질문 수 · 아직 답하지 않은 질문
on('GET', '/api/edu/dash', ({ user }) => {
  lecturerOnly(user)
  const courses = all('SELECT id, title, subject, hidden FROM courses WHERE user_id = ? AND deleted = 0 ORDER BY updated_at DESC', user.id).map((c) => ({
    id: c.id, title: c.title, subject: c.subject, hidden: !!c.hidden,
    lessons: all('SELECT l.id, l.no, l.title, l.open, l.hidden, l.views, (SELECT COUNT(*) FROM lqs q WHERE q.lesson_id = l.id AND q.deleted = 0) qs, (SELECT COUNT(*) FROM lqs q WHERE q.lesson_id = l.id AND q.deleted = 0 AND q.hidden = 0 AND q.reply IS NULL) wait FROM lessons l WHERE l.course_id = ? AND l.deleted = 0 ORDER BY l.no, l.id', c.id).map((l) => ({ ...l, open: !!l.open, hidden: !!l.hidden })),
  }))
  const waiting = all('SELECT q.id, q.body, q.created_at, q.lesson_id, l.title AS ltitle, q.user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM lqs q JOIN lessons l ON l.id = q.lesson_id JOIN courses c ON c.id = l.course_id JOIN users u ON u.id = q.user_id WHERE c.user_id = ? AND c.deleted = 0 AND l.deleted = 0 AND q.deleted = 0 AND q.hidden = 0 AND q.reply IS NULL ORDER BY q.id LIMIT 20', user.id)
  return { courses, waiting: waiting.map((q) => ({ id: q.id, body: q.body, createdAt: q.created_at, lessonId: q.lesson_id, lesson: q.ltitle, author: author(q) })) }
}, 'user')
// 강의자 신청 → 운영진이 확인해요 (내 신청은 다른 운영진이)
on('POST', '/api/lecturer/apply', ({ user, body: b }) => {
  canWrite(user)
  if (isLecturer(user.id)) fail(409, 'already', '이미 강의자예요')
  if (get("SELECT 1 FROM lecturers WHERE user_id = ? AND status = 'wait'", user.id)) fail(409, 'wait', '운영진이 신청을 확인하고 있어요')
  const topic = str(b.topic, 40, '가르칠 것')
  if (!LEVELS.includes(b.level)) fail(400, 'level', '누구를 위한 강의인지 골라 주세요')
  const sample = str(b.sample, 600, '예시 글', 20)
  if (!b.source || !b.safe) fail(400, 'agree', '두 가지 약속에 모두 동의해 주세요')
  checked(topic, sample)
  limit(`apply:${user.id}`, 3, DAY, '신청은 하루에 세 번까지예요')
  run('INSERT INTO lecturers(user_id, topic, level, sample, created_at) VALUES(?, ?, ?, ?, ?)', user.id, topic, b.level, sample, now())
  toStaff(`강의자 신청이 있어요 · ${tagName(user)} · '${topic}'`, '#/admin/edu', user.id)
  return { ok: true }
}, 'user')
on('POST', '/api/courses', ({ user, body: b }) => {
  lecturerOnly(user)
  const title = str(b.title, 40, '강의 이름')
  if (!EDU_SUBJECTS.includes(b.subject)) fail(400, 'subject', '과목을 골라 주세요')
  if (!LEVELS.includes(b.level)) fail(400, 'level', '누구를 위한 강의인지 골라 주세요')
  const intro = tidy(b.intro).trim().slice(0, 200)
  checked(title, intro)
  // 먼저 들을 강의: 열려 있는 다른 강의 하나 (자기 자신은 안 돼요)
  const prev = b.prevId ? intId(b.prevId) : null
  if (prev && (prev === Number(b.id) || !get('SELECT 1 FROM courses WHERE id = ? AND deleted = 0 AND hidden = 0', prev))) fail(400, 'prev', '먼저 들을 강의를 다시 골라 주세요')
  if (b.id) {
    const c = myCourse(user, b.id)
    run('UPDATE courses SET title = ?, subject = ?, level = ?, intro = ?, prev_id = ?, updated_at = ? WHERE id = ?', title, b.subject, b.level, intro, prev, now(), c.id)
    return { id: c.id }
  }
  if (get('SELECT COUNT(*) n FROM courses WHERE user_id = ? AND deleted = 0', user.id).n >= 10) fail(400, 'many', '강의는 한 사람에 10개까지예요')
  return { id: run('INSERT INTO courses(user_id, title, subject, level, intro, prev_id, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)', user.id, title, b.subject, b.level, intro, prev, now(), now()).lastInsertRowid }
}, 'user')
on('GET', '/api/courses/:id/edit', ({ user, p }) => {
  const c = myCourse(user, p.id)
  return {
    course: { id: c.id, title: c.title, subject: c.subject, level: c.level, intro: c.intro, hidden: !!c.hidden, prevId: c.prev_id || null },
    // 강의 쓰기 작업대(1안) '차례 한눈에': 강마다 본 사람 · 질문 · 아직 답하지 않은 질문 (강의자 화면 /api/edu/dash 와 같은 셈)
    lessons: all('SELECT l.*, (SELECT COUNT(*) FROM lqs q WHERE q.lesson_id = l.id AND q.deleted = 0) qs, (SELECT COUNT(*) FROM lqs q WHERE q.lesson_id = l.id AND q.deleted = 0 AND q.hidden = 0 AND q.reply IS NULL) wait FROM lessons l WHERE l.course_id = ? AND l.deleted = 0 ORDER BY l.no, l.id', c.id).map((l) => ({ id: l.id, title: l.title, blocks: blocksOf(l.body), open: !!l.open, hidden: !!l.hidden, hiddenReason: l.hidden_reason, updatedAt: l.updated_at, views: l.views || 0, qs: l.qs, wait: l.wait })),
  }
}, 'user')
// 강 차례 바꾸기 (작업대에서 끌어서): 이 강의의 강을 빠짐없이 한 번씩 받아 1강부터 다시 매겨요 — 빠지거나 겹치면 받지 않아요
on('POST', '/api/courses/:id/order', ({ user, p, body: b }) => {
  lecturerOnly(user)
  const c = myCourse(user, p.id)
  const have = all('SELECT id FROM lessons WHERE course_id = ? AND deleted = 0', c.id).map((r) => r.id)
  const ids = Array.isArray(b.ids) ? b.ids.slice(0, 41).map(intId) : []
  if (ids.length !== have.length || new Set(ids).size !== ids.length || !ids.every((id) => have.includes(id))) fail(400, 'order', '차례가 맞지 않아요 · 새로 고친 뒤 다시 해 봐요')
  tx(() => ids.forEach((id, i) => run('UPDATE lessons SET no = ? WHERE id = ?', i + 1, id)))
  return { ok: true }
}, 'user')
on('DELETE', '/api/courses/:id', ({ user, p }) => {
  const c = myCourse(user, p.id)
  run('UPDATE lessons SET deleted = 1 WHERE course_id = ?', c.id)
  run('UPDATE courses SET deleted = 1 WHERE id = ?', c.id)
  return { ok: true }
}, 'user')
on('POST', '/api/lessons', ({ user, body: b }) => {
  lecturerOnly(user)
  const c = myCourse(user, b.courseId)
  const title = str(b.title, 40, '강 제목')
  const blocks = cleanBlocks(b.blocks)
  checked(title, plainOf(blocks))
  limit(`lesson:${user.id}`, 60, 3_600_000)
  const open = b.open ? 1 : 0
  let id = b.id ? intId(b.id) : 0
  if (id) {
    if (!get('SELECT 1 FROM lessons WHERE id = ? AND course_id = ? AND deleted = 0', id, c.id)) fail(404, 'gone', '없는 강이에요')
    run('UPDATE lessons SET title = ?, body = ?, open = ?, updated_at = ? WHERE id = ?', title, JSON.stringify(blocks), open, now(), id)
  } else {
    if (get('SELECT COUNT(*) n FROM lessons WHERE course_id = ? AND deleted = 0', c.id).n >= 40) fail(400, 'many', '한 강의에 40강까지예요')
    const no = (get('SELECT MAX(no) m FROM lessons WHERE course_id = ?', c.id).m || 0) + 1
    id = run('INSERT INTO lessons(course_id, user_id, no, title, body, open, created_at, updated_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?)', c.id, user.id, no, title, JSON.stringify(blocks), open, now(), now()).lastInsertRowid
  }
  if (open) run('UPDATE courses SET updated_at = ? WHERE id = ?', now(), c.id)
  return { id }
}, 'user')
on('DELETE', '/api/lessons/:id', ({ user, p }) => {
  const l = get('SELECT l.id, c.user_id FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ? AND l.deleted = 0', intId(p.id))
  if (!l || l.user_id !== user.id) fail(404, 'gone', '내 강이 아니에요')
  run('UPDATE lessons SET deleted = 1 WHERE id = ?', l.id)
  return { ok: true }
}, 'user')
// 강의 질문: 만 14세 이상 회원이 남기고, 그 강의를 쓴 강의자가 답해요
on('POST', '/api/lessons/:id/questions', ({ user, p, body: b, ip }) => {
  canWrite(user)
  if (!eduQOn()) fail(403, 'off', '지금은 강의 질문을 받지 않아요')
  const l = get('SELECT l.id, l.title, c.user_id AS cuser FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ? AND l.open = 1 AND l.deleted = 0 AND l.hidden = 0 AND c.deleted = 0 AND c.hidden = 0', intId(p.id))
  if (!l) fail(404, 'gone', '없는 강의예요')
  const body = str(b.body, 300, '질문')
  const c = checked(body)
  limit(`lq:${user.id}`, 10, 3_600_000, '질문은 한 시간에 10개까지예요')
  const id = run('INSERT INTO lqs(lesson_id, user_id, body, created_at, ip_enc, ip_tag) VALUES(?, ?, ?, ?, ?, ?)', l.id, user.id, body, now(), IP.seal(ip), IP.tag(ip)).lastInsertRowid
  if (l.cuser !== user.id) note(l.cuser, 'edu', `강의 '${l.title}'에 질문이 왔어요: "${body.slice(0, 30)}"`, `#/lesson/${l.id}`)
  if (c.crisis) {
    toGuardians('힘든 낱말이 들어간 강의 질문이 있어요.', `#/admin/target/lq/${id}`)
    note(user.id, 'help', HELP)
  }
  return { id }
}, 'user')
on('POST', '/api/lqs/:id/reply', ({ user, p, body: b }) => {
  canWrite(user)
  const q = get('SELECT q.id, q.user_id, l.id AS lid, l.title, c.user_id AS cuser FROM lqs q JOIN lessons l ON l.id = q.lesson_id JOIN courses c ON c.id = l.course_id WHERE q.id = ? AND q.deleted = 0', intId(p.id))
  if (!q || q.cuser !== user.id) fail(403, 'lecturer', '이 강의를 쓴 강의자만 답할 수 있어요')
  const reply = str(b.body, 500, '답')
  checked(reply)
  run('UPDATE lqs SET reply = ?, reply_at = ? WHERE id = ?', reply, now(), q.id)
  if (q.user_id !== user.id) note(q.user_id, 'edu', `강의자가 내 질문에 답했어요 · '${q.title}'`, `#/lesson/${q.lid}`)
  return { ok: true }
}, 'user')
on('DELETE', '/api/lqs/:id', ({ user, p }) => {
  const r = targetRow('lq', p.id)
  if (r.user_id !== user.id) fail(403, 'mine', '내 질문만 지울 수 있어요')
  run("UPDATE lqs SET deleted = 1, body = '' WHERE id = ?", r.id)
  return { ok: true }
}, 'user')

// ════════════════════════ 모임 ════════════════════════
const meetOut = (m) => ({ id: m.id, name: m.name, intro: m.intro, locked: !!m.locked, adult: !!m.adult, study: !!m.study, status: m.status, reason: m.reason, members: m.members ?? 0, posts: m.posts ?? 0, last: m.last || m.created_at, myRole: m.myrole || null, myStatus: m.mystatus || null, goalMins: m.goal_mins || 0 })
// 모임 주간 목표: 이번 주(월요일부터) 모임 공부방에서 모두 합친 공부 시간 (사람마다 숫자는 없어요)
const weekStart = (day) => addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7))
function meetWeekMins(id) {
  const t = now()
  const a = dayStart(weekStart(dayOf(t)))
  return Math.round((get('SELECT SUM(MAX(0, MIN(COALESCE(ended_at, ping_at + ?), ?) - MAX(started_at, ?))) s FROM study WHERE room = ? AND COALESCE(ended_at, ping_at + ?) > ?', STALE, t, a, `m${id}`, STALE, a).s || 0) / 60_000)
}
on('GET', '/api/meets', ({ user }) => {
  const uid = user?.id || 0
  const list = all(`SELECT m.*, (SELECT COUNT(*) FROM meet_members x WHERE x.meet_id = m.id AND x.status = 'ok') members, (SELECT COUNT(*) FROM posts p WHERE p.meet_id = m.id AND p.deleted = 0 AND p.hidden = 0) posts, (SELECT MAX(created_at) FROM posts p WHERE p.meet_id = m.id AND p.deleted = 0) last, (SELECT title FROM posts p WHERE p.meet_id = m.id AND p.deleted = 0 AND p.hidden = 0 ORDER BY p.id DESC LIMIT 1) lasttitle, (SELECT role FROM meet_members x WHERE x.meet_id = m.id AND x.user_id = ? AND x.status = 'ok') myrole, (SELECT status FROM meet_members x WHERE x.meet_id = m.id AND x.user_id = ?) mystatus FROM meets m WHERE m.status = 'ok' OR (m.created_by = ? AND m.status IN ('wait', 'no')) ORDER BY COALESCE(last, m.created_at) DESC, m.id DESC LIMIT 200`, uid, uid, uid)
  // 모임 카드 최근 글 제목: 누구나 읽는 모임이거나 내가 들어간 모임만
  return { list: list.map((m) => ({ ...meetOut(m), lastTitle: (!m.locked && !m.adult) || m.myrole ? m.lasttitle || null : null })) }
}, 'reader')
on('POST', '/api/meets', ({ user, body: b }) => {
  canWrite(user)
  const name = str(b.name, 20, '모임 이름', 2)
  const intro = tidy(b.intro).trim().slice(0, 200)
  checked(name, intro)
  cleanName(name, intro)
  const locked = b.locked ? 1 : 0
  const adult = b.adult ? 1 : 0
  if (adult && ageOf(user.birth) < 19) fail(403, 'adult', '미성년자 제한 모임은 만 19세 이상만 열 수 있어요')
  if (get("SELECT COUNT(*) n FROM meet_members x JOIN meets m ON m.id = x.meet_id WHERE x.user_id = ? AND x.role = 'leader' AND m.status IN ('ok', 'wait')", user.id).n >= 3) fail(400, 'many', '대표는 모임 3개까지 맡을 수 있어요')
  if (get("SELECT 1 FROM meets WHERE name = ? AND status IN ('ok', 'wait')", name)) fail(409, 'dup', '같은 이름의 모임이 있어요')
  limit(`meet:${user.id}`, 3, DAY, '모임은 하루에 세 개까지 열 수 있어요')
  const wait = locked || adult
  const id = tx(() => {
    const id = run('INSERT INTO meets(name, intro, locked, adult, status, study, code, created_by, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)', name, intro, locked, adult, wait ? 'wait' : 'ok', b.study ? 1 : 0, locked ? normCode(newCode()) : null, user.id, now()).lastInsertRowid
    run("INSERT INTO meet_members(meet_id, user_id, role, status, created_at) VALUES(?, ?, 'leader', 'ok', ?)", id, user.id, now())
    return id
  })
  if (wait) toStaff(`${locked ? '잠긴 모임' : '미성년자 제한 모임'} 만들기 신청이 있어요 · '${name}'`, '#/admin/meets', user.id)
  return { id, wait: !!wait }
}, 'user')
on('GET', '/api/meets/:id', ({ user, p, q }) => {
  const uid = user?.id || 0
  const m = meetRow(p.id)
  if (!m || (m.status !== 'ok' && m.created_by !== uid && !staffLike(user))) fail(404, 'gone', '없는 모임이에요')
  const mm = memberOf(m.id, uid)
  const role = mm?.status === 'ok' ? mm.role : null
  const boss = role === 'leader' || role === 'sub'
  const canRead = m.status === 'ok' && (!(m.locked || m.adult) || !!role || staffLike(user))
  const before = Number(q.before) || 2 ** 52
  const rows = canRead ? all(`SELECT p.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) AS cm FROM posts p JOIN users u ON u.id = p.user_id WHERE p.meet_id = ? AND p.deleted = 0 AND (p.hidden = 0 OR p.user_id = ? OR ? = 1) AND p.id < ? AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY p.id DESC LIMIT 21`, m.id, uid, boss ? 1 : 0, before, uid) : []
  const rx = reactionsFor('post', rows.slice(0, 20).map((x) => x.id), uid)
  const notice = canRead && m.notice ? get('SELECT p.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ? AND p.meet_id = ? AND p.deleted = 0 AND p.hidden = 0', m.notice, m.id) : null
  const people = (sql) => all(`SELECT x.role, x.status, x.note, x.created_at, x.user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM meet_members x JOIN users u ON u.id = x.user_id WHERE x.meet_id = ? AND ${sql} ORDER BY x.created_at`, m.id).map((x) => ({ ...author(x), role: x.role, note: x.note, since: x.created_at }))
  return {
    meet: { ...meetOut({ ...m, members: get("SELECT COUNT(*) n FROM meet_members WHERE meet_id = ? AND status = 'ok'", m.id).n }), code: boss && m.code ? codeView(m.code) : null },
    role, myStatus: mm?.status || null, canRead,
    leaders: people("x.status = 'ok' AND x.role IN ('leader', 'sub')"),
    waiting: boss ? people("x.status = 'wait'") : [],
    members: role === 'leader' ? people("x.status = 'ok'") : [],
    notice: notice ? postOut(notice, null, uid) : null,
    posts: rows.slice(0, 20).map((x) => postOut(x, rx[x.id], uid)),
    next: rows.length > 20 ? rows[19].id : null,
    events: canRead ? all('SELECT id, title, day, time FROM meet_events WHERE meet_id = ? AND day >= ? ORDER BY day, time, id LIMIT 12', m.id, dayOf()) : [],
    goal: canRead && m.study && m.goal_mins ? { mins: m.goal_mins, done: meetWeekMins(m.id), from: weekStart(dayOf()) } : null,
  }
}, 'reader')
on('POST', '/api/meets/:id/join', ({ user, p, body: b }) => {
  const m = meetRow(p.id)
  if (!m || m.status !== 'ok') fail(404, 'gone', '없는 모임이에요')
  if (m.adult && ageOf(user.birth) < 19) fail(403, 'adult', '만 19세 이상 모임이에요')
  const mm = memberOf(m.id, user.id)
  if (mm?.status === 'ok') return { status: 'ok' }
  limit(`join:${user.id}`, 20, 3_600_000)
  if (!m.locked || (b.code && normCode(b.code) === m.code)) {
    run("INSERT INTO meet_members(meet_id, user_id, role, status, created_at) VALUES(?, ?, 'member', 'ok', ?) ON CONFLICT(meet_id, user_id) DO UPDATE SET status = 'ok', note = NULL", m.id, user.id, now())
    return { status: 'ok' }
  }
  if (b.code) fail(400, 'code', '초대 코드가 맞지 않아요')
  if (mm?.status === 'wait') return { status: 'wait' } // 이미 신청했으면 대표에게 알림을 또 보내지 않아요
  const why = memo(b.note, 100) || ''
  if (why) {
    canWrite(user)
    checked(why)
  }
  run("INSERT INTO meet_members(meet_id, user_id, role, status, note, created_at) VALUES(?, ?, 'member', 'wait', ?, ?) ON CONFLICT(meet_id, user_id) DO UPDATE SET status = 'wait', note = excluded.note", m.id, user.id, why || null, now())
  for (const x of all("SELECT user_id FROM meet_members WHERE meet_id = ? AND role IN ('leader', 'sub') AND status = 'ok'", m.id)) note(x.user_id, 'meet', `'${m.name}'에 들어가고 싶다는 신청이 있어요 · ${tagName(user)}`, `#/meet/${m.id}/manage`)
  return { status: 'wait' }
}, 'user')
on('POST', '/api/meets/:id/leave', ({ user, p }) => {
  const m = meetRow(p.id)
  if (!m) fail(404, 'gone', '없는 모임이에요')
  const mm = memberOf(m.id, user.id)
  if (!mm) return { ok: true }
  if (mm.role === 'leader' && mm.status === 'ok') {
    const sub = get("SELECT user_id FROM meet_members WHERE meet_id = ? AND role = 'sub' AND status = 'ok' ORDER BY created_at LIMIT 1", m.id)
    if (!sub) fail(400, 'leader', '대표는 다른 사람에게 대표를 넘긴 뒤에 나갈 수 있어요')
    run("UPDATE meet_members SET role = 'leader' WHERE meet_id = ? AND user_id = ?", m.id, sub.user_id)
    note(sub.user_id, 'meet', `'${m.name}' 대표가 나가서 이제 내가 대표예요`, `#/meet/${m.id}`)
  }
  run('DELETE FROM meet_members WHERE meet_id = ? AND user_id = ?', m.id, user.id)
  return { ok: true }
}, 'user')
// 대표 · 부대표의 작은 운영실: 들여보내기 · 부대표 정하기 · 대표 넘기기 · 소개 · 공부방 · 공지 고정 · 글 숨기기(넘기기). 내보내기 · 막기는 운영진만
on('POST', '/api/meets/:id/manage', ({ user, p, body: b }) => {
  const m = meetRow(p.id)
  if (!m || m.status !== 'ok') fail(404, 'gone', '없는 모임이에요')
  const role = meetRole(m.id, user.id)
  if (role !== 'leader' && role !== 'sub') fail(403, 'role', '대표 · 부대표만 할 수 있어요')
  const leaderOnly = () => role === 'leader' || fail(403, 'role', '대표만 할 수 있어요')
  const target = b.userId ? intId(b.userId) : 0
  const tm = target ? memberOf(m.id, target) : null
  if (b.action === 'approve' || b.action === 'reject') {
    if (!tm || tm.status !== 'wait') fail(404, 'gone', '기다리는 신청이 아니에요')
    if (b.action === 'approve') run("UPDATE meet_members SET status = 'ok', note = NULL WHERE meet_id = ? AND user_id = ?", m.id, target)
    else run('DELETE FROM meet_members WHERE meet_id = ? AND user_id = ?', m.id, target)
    note(target, 'meet', b.action === 'approve' ? `'${m.name}'에 들어왔어요` : `'${m.name}' 들어가기 신청이 이번에는 받아들여지지 않았어요`, `#/meet/${m.id}`)
  } else if (['sub', 'unsub', 'leader'].includes(b.action)) {
    leaderOnly()
    if (!tm || tm.status !== 'ok' || target === user.id) fail(400, 'state', '모임 사람이 아니에요')
    if (b.action === 'sub') {
      if (get("SELECT COUNT(*) n FROM meet_members WHERE meet_id = ? AND role = 'sub'", m.id).n >= 2) fail(400, 'many', '부대표는 두 명까지예요')
      run("UPDATE meet_members SET role = 'sub' WHERE meet_id = ? AND user_id = ?", m.id, target)
      note(target, 'meet', `'${m.name}' 부대표가 됐어요`, `#/meet/${m.id}`)
    } else if (b.action === 'unsub') run("UPDATE meet_members SET role = 'member' WHERE meet_id = ? AND user_id = ? AND role = 'sub'", m.id, target)
    else {
      tx(() => {
        run("UPDATE meet_members SET role = 'member' WHERE meet_id = ? AND user_id = ?", m.id, user.id)
        run("UPDATE meet_members SET role = 'leader' WHERE meet_id = ? AND user_id = ?", m.id, target)
      })
      note(target, 'meet', `'${m.name}' 대표를 넘겨받았어요`, `#/meet/${m.id}`)
    }
  } else if (b.action === 'settings') {
    leaderOnly()
    canWrite(user)
    const intro = tidy(b.intro ?? m.intro).trim().slice(0, 200)
    checked(intro)
    const goal = Math.max(0, Math.min(6000, Math.round(Number(b.goal ?? m.goal_mins ?? 0) / 10) * 10)) || null // 주간 목표: 10분 단위 · 100시간까지 · 0 이면 없음
    run('UPDATE meets SET intro = ?, study = ?, goal_mins = ? WHERE id = ?', intro, b.study ? 1 : 0, goal, m.id)
    if (b.newCode && m.locked) run('UPDATE meets SET code = ? WHERE id = ?', normCode(newCode()), m.id)
  } else if (b.action === 'notice') {
    leaderOnly()
    const pid = b.postId ? intId(b.postId) : null
    if (pid && !get('SELECT 1 FROM posts WHERE id = ? AND meet_id = ? AND deleted = 0 AND hidden = 0', pid, m.id)) fail(404, 'gone', '이 모임 글이 아니에요')
    run('UPDATE meets SET notice = ? WHERE id = ?', pid, m.id)
  } else if (b.action === 'hide') {
    const post = get('SELECT * FROM posts WHERE id = ? AND meet_id = ? AND deleted = 0', intId(b.postId), m.id)
    if (!post) fail(404, 'gone', '이 모임 글이 아니에요')
    canWrite(user)
    const reason = str(b.reason, 60, '이유')
    run('UPDATE posts SET hidden = 1, hidden_reason = ?, hidden_by = ? WHERE id = ?', `모임 대표가 숨김 · ${reason}`, user.id, post.id)
    note(post.user_id, 'mod', `'${m.name}' 대표가 글을 숨겼어요 · 이유: ${reason}. 억울하면 다시 봐 달라고 요청할 수 있어요.`, `#/post/${post.id}`)
    // 바깥 링크가 있거나 '넘기기'를 고르면 운영진 신고 목록에 '대표가 넘김'으로 들어가요
    if (b.pass || /https?:\/\//i.test(post.body)) {
      run('INSERT INTO reports(type, target, reporter, reason, memo, created_at) VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', 'post', post.id, user.id, REASONS[4], `대표가 넘김 · ${reason}`, now())
      toStaff(`모임 대표가 숨기고 넘긴 글이 있어요 · '${m.name}'`, `#/admin/target/post/${post.id}`, user.id)
    }
  } else fail(400, 'action', '무엇을 할지 골라 주세요')
  return { ok: true }
}, 'user')

// 모임 일정: 대표 · 부대표가 올려요 (다가오는 일정 20개까지) · 모임 사람에게 알려요
const realDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v
function meetBoss(user, id) {
  const m = meetRow(id)
  if (!m || m.status !== 'ok') fail(404, 'gone', '없는 모임이에요')
  const role = meetRole(m.id, user.id)
  if (role !== 'leader' && role !== 'sub') fail(403, 'role', '대표 · 부대표만 할 수 있어요')
  return m
}
on('POST', '/api/meets/:id/events', ({ user, p, body: b }) => {
  canWrite(user)
  const m = meetBoss(user, p.id)
  const title = str(b.title, 30, '일정 이름')
  checked(title)
  const today = dayOf()
  if (!realDay(b.day) || b.day < today || b.day > addDays(today, 365)) fail(400, 'day', '오늘부터 1년 안의 날을 골라 주세요')
  const time = typeof b.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time) ? b.time : null
  if (get('SELECT COUNT(*) n FROM meet_events WHERE meet_id = ? AND day >= ?', m.id, today).n >= 20) fail(400, 'many', '다가오는 일정은 20개까지예요')
  limit(`mev:${user.id}`, 20, DAY)
  const id = run('INSERT INTO meet_events(meet_id, title, day, time, created_by, created_at) VALUES(?, ?, ?, ?, ?, ?)', m.id, title, b.day, time, user.id, now()).lastInsertRowid
  for (const x of all("SELECT user_id FROM meet_members WHERE meet_id = ? AND status = 'ok' AND user_id <> ?", m.id, user.id)) note(x.user_id, 'meet', `'${m.name}' 새 일정: ${title} · ${Number(b.day.slice(5, 7))}월 ${Number(b.day.slice(8))}일${time ? ` ${time}` : ''}`, `#/meet/${m.id}`)
  return { id }
}, 'user')
on('DELETE', '/api/meets/:id/events/:eid', ({ user, p }) => {
  const m = meetBoss(user, p.id)
  run('DELETE FROM meet_events WHERE id = ? AND meet_id = ?', intId(p.eid), m.id)
  return { ok: true }
}, 'user')

// ── 투표 · 질문 제안 · 소속 ──
on('POST', '/api/posts/:id/vote', ({ user, p, body: b }) => {
  const post = get('SELECT * FROM posts WHERE id = ? AND deleted = 0 AND hidden = 0', intId(p.id))
  if (!post) fail(404, 'gone', '숨겨졌거나 지워진 글이에요')
  if (post.meet_id) meetSee(post.meet_id, user)
  const pl = get('SELECT * FROM polls WHERE post_id = ?', post.id)
  if (!pl) fail(404, 'gone', '투표가 없는 글이에요')
  if (pl.closes_at < now()) fail(400, 'closed', '투표가 끝났어요')
  const ch = Number(b.choice)
  if (!Number.isInteger(ch) || ch < 0 || ch >= JSON.parse(pl.options).length) fail(400, 'choice', '보기를 골라 주세요')
  limit(`vote:${user.id}`, 30, 60_000)
  run('INSERT INTO votes(post_id, user_id, choice) VALUES(?, ?, ?) ON CONFLICT(post_id, user_id) DO UPDATE SET choice = excluded.choice', post.id, user.id, ch)
  return pollOut(post.id, user.id)
}, 'user')
on('POST', '/api/questions/suggest', ({ user, body: b }) => {
  canWrite(user)
  const text = str(b.text, 60, '질문', 5)
  checked(text)
  limit(`qs:${user.id}`, 3, DAY, '질문 제안은 하루에 세 개까지예요')
  run('INSERT INTO qsuggest(user_id, text, created_at) VALUES(?, ?, ?)', user.id, text, now())
  toStaff(`오늘의 질문 제안이 있어요 · "${text.slice(0, 24)}"`, '#/admin/questions', user.id)
  return { ok: true }
}, 'user')
on('POST', '/api/me/org', ({ user, body: b }) => {
  limit(`org:${user.id}`, 10, 3_600_000, '초대 코드를 너무 많이 넣었어요. 잠시 뒤에 해 주세요')
  const o = get('SELECT * FROM orgs WHERE code = ? AND active = 1', normCode(b.code))
  if (!o) fail(404, 'code', '초대 코드가 맞지 않아요')
  run('INSERT INTO user_orgs(user_id, org_id, shown, joined_at) VALUES(?, ?, 1, ?) ON CONFLICT(user_id) DO UPDATE SET org_id = excluded.org_id, shown = 1, joined_at = excluded.joined_at', user.id, o.id, now())
  loadOrgs()
  return { me: meOut(userFromId(user.id)) }
}, 'user')
on('POST', '/api/me/org/show', ({ user, body: b }) => {
  run('UPDATE user_orgs SET shown = ? WHERE user_id = ?', b.shown ? 1 : 0, user.id)
  loadOrgs()
  return { me: meOut(userFromId(user.id)) }
}, 'user')
on('DELETE', '/api/me/org', ({ user }) => {
  run('DELETE FROM user_orgs WHERE user_id = ?', user.id)
  loadOrgs()
  return { me: meOut(userFromId(user.id)) }
}, 'user')

// ── 손님 글 · 댓글 ──
on('POST', '/api/guest/posts', async (ctx) => {
  const { body: b, ip } = ctx
  const pw = guestGate(ctx)
  if (!canPostTopic(b.topic)) topicFail(b.topic)
  const title = str(b.title, 60, '제목')
  const body = str(b.body, 2000, '내용')
  const c = checked(title, body)
  if (c.crisis && b.mode !== 'anyway') return { crisis: true }
  const g = groomAsk(c, b)
  if (g) return g
  limit(`gpost:${IP.tag(ip)}`, 1, 60_000, '손님 글은 1분에 하나씩 올릴 수 있어요')
  limit(`gpostday:${IP.tag(ip)}`, 10, DAY, '오늘은 손님 글을 많이 올렸어요. 가입하면 더 쓸 수 있어요')
  // 손님 첫 글 확인(운영실 · 켜면): 이 IP 에서 운영진이 보고 보여 준 손님 글이 아직 없으면, 운영진이 보기 전까지 숨겨 둬요
  const held = setting('guest_review') === '1' && !get('SELECT 1 FROM posts WHERE user_id = ? AND ip_tag = ? AND hidden = 0 AND deleted = 0 LIMIT 1', GUEST_ID, IP.tag(ip))
  const id = run('INSERT INTO posts(user_id, topic, tag, title, body, created_at, flagged, ip_enc, ip_tag, guest_pw, hidden, hidden_reason) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', GUEST_ID, b.topic, tagOf(b.tag), title, body, now(), c.crisis ? 1 : 0, IP.seal(ip), IP.tag(ip), await hashPass(pw), held ? 1 : 0, held ? '운영진이 확인하고 있어요' : null).lastInsertRowid
  run('UPDATE posts SET guest_name = ? WHERE id = ?', guestName(ip, `p${id}`), id)
  if (c.crisis) toGuardians('힘든 낱말이 들어간 손님 글이 올라왔어요. 운영실에서 먼저 봐 주세요.', `#/admin/target/post/${id}`)
  groomFlag('post', id, c)
  if (held) {
    run('INSERT INTO reports(type, target, reporter, reason, memo, created_at) VALUES(?, ?, NULL, ?, ?, ?)', 'post', id, REVIEW, "손님 첫 글 확인을 켜 둬서 운영진이 보고 나서 보여요 · '문제 없음'으로 닫으면 보여요", now())
    toStaff('확인을 기다리는 손님 글이 있어요.', `#/admin/target/post/${id}`)
  } else if (!c.crisis && !c.groom) keywordNotes(id, title, body, GUEST_ID)
  return { id, held }
})
on('POST', '/api/guest/comments', async (ctx) => {
  const { body: b, ip } = ctx
  const pw = guestGate(ctx)
  const post = targetRow('post', b.postId)
  if (post.deleted || post.hidden) fail(404, 'gone', '숨겨졌거나 지워진 글이에요')
  if (post.meet_id) fail(403, 'meet', '모임 글에는 회원만 댓글을 달아요')
  const body = str(b.body, 500, '댓글')
  const c = checked(body)
  const g = groomAsk(c, b)
  if (g) return g
  limit(`gcm:${IP.tag(ip)}`, 5, 60_000, '손님 댓글은 1분에 다섯 개까지예요')
  limit(`gcmday:${IP.tag(ip)}`, 60, DAY, '오늘은 손님 댓글을 많이 달았어요. 가입하면 더 쓸 수 있어요')
  let parent = null
  if (b.parentId) {
    parent = get('SELECT * FROM comments WHERE id = ? AND post_id = ? AND deleted = 0', intId(b.parentId), post.id)
    if (!parent) fail(404, 'gone', '답글을 달 댓글이 없어요')
    if (parent.parent_id) parent = get('SELECT * FROM comments WHERE id = ?', parent.parent_id) || parent
  }
  const gname = guestName(ip, `p${post.id}`)
  const id = run('INSERT INTO comments(post_id, user_id, body, created_at, ip_enc, ip_tag, parent_id, guest_name, guest_pw) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)', post.id, GUEST_ID, body, now(), IP.seal(ip), IP.tag(ip), parent?.id || null, gname, await hashPass(pw)).lastInsertRowid
  if (parent && parent.user_id !== post.user_id) note(parent.user_id, 'comment', `${gname}(손님)이 내 댓글에 답글을 달았어요: "${body.slice(0, 30)}"`, `#/post/${post.id}`)
  note(post.user_id, 'comment', `${gname}(손님)이 내 글에 댓글을 달았어요: "${body.slice(0, 30)}"`, `#/post/${post.id}`)
  if (c.crisis) toGuardians('힘든 낱말이 들어간 손님 댓글이 있어요.', `#/admin/target/comment/${id}`)
  groomFlag('comment', id, c)
  return { id }
})
// 손님은 글 비밀번호로 고쳐요 · 고치기 전 내용은 운영진만 볼 수 있게 남아요
on('PUT', '/api/guest/:kind/:id', async (ctx) => {
  const { p, body: b } = ctx
  if (!['posts', 'comments'].includes(p.kind)) fail(404, 'nf', '없는 주소예요')
  const type = p.kind === 'posts' ? 'post' : 'comment'
  if (bannedIp(ctx.ip)) fail(403, 'banned', '이곳에서는 손님 글을 고칠 수 없어요')
  const r = await guestOwned(ctx, type, p.id)
  if (type === 'post') {
    if (!(b.topic === r.topic ? TOPIC_LIST.includes(b.topic) : canPostTopic(b.topic))) topicFail(b.topic)
    const title = str(b.title, 60, '제목')
    const body = str(b.body, 2000, '내용')
    const c = checked(title, body)
    const g = groomAsk(c, b)
    if (g) return g
    run('INSERT INTO edits(type, target, title, body, edited_at) VALUES(?, ?, ?, ?, ?)', 'post', r.id, r.title, r.body, now())
    run('UPDATE posts SET topic = ?, tag = ?, title = ?, body = ?, edited_at = ? WHERE id = ?', b.topic, tagOf(b.tag), title, body, now(), r.id)
    groomFlag('post', r.id, c)
  } else {
    const body = str(b.body, 500, '댓글')
    const c = checked(body)
    const g = groomAsk(c, b)
    if (g) return g
    run('INSERT INTO edits(type, target, body, edited_at) VALUES(?, ?, ?, ?)', 'comment', r.id, r.body, now())
    run('UPDATE comments SET body = ?, edited_at = ? WHERE id = ?', body, now(), r.id)
    groomFlag('comment', r.id, c)
  }
  return { ok: true }
})
// 손님은 직접 지울 수 없고 '지워 달라고 요청'해요 (운영진이 하루 안에 봐요)
on('POST', '/api/guest/delete', async (ctx) => {
  const { body: b } = ctx
  const type = b.type === 'comment' ? 'comment' : 'post'
  const r = await guestOwned(ctx, type, b.id)
  if (get("SELECT 1 FROM appeals WHERE type = ? AND target = ? AND kind = 'delete' AND status = 'open'", type, r.id)) fail(409, 'dup', '이미 요청했어요. 운영진이 하루 안에 봐요')
  run("INSERT INTO appeals(user_id, type, target, body, created_at, kind) VALUES(?, ?, ?, ?, ?, 'delete')", GUEST_ID, type, r.id, memo(b.reason, 200) || '손님이 지워 달라고 요청했어요', now())
  toStaff('손님이 지워 달라고 요청한 글이 있어요 · 하루 안에 봐 주세요', '#/admin/appeals')
  return { ok: true }
})

// ── 사진 올리기 (운영 책임자가 켜야 해요 · 회원만) ──
on('POST', '/api/media', ({ user, body: buf, q }) => {
  canWrite(user)
  const forNotice = q.for === 'notice' && staffLike(user) // 공지 사진: 운영진은 사진 올리기가 꺼져 있어도 올려요 (공지에만 붙일 수 있어요)
  if (!forNotice && !uploadsOn()) fail(403, 'off', '사진 올리기는 아직 꺼져 있어요')
  if (!Buffer.isBuffer(buf) || buf.length < 100) fail(400, 'empty', '사진을 골라 주세요')
  limit(`media:${user.id}`, 30, 3_600_000, '사진은 한 시간에 30장까지 올릴 수 있어요')
  const clean = stripJpeg(buf)
  const id = randomBytes(12).toString('hex')
  writeFileSync(join(MEDIA, `${id}.jpg`), clean)
  run('INSERT INTO media(id, user_id, bytes, created_at, notice_id) VALUES(?, ?, ?, ?, ?)', id, user.id, clean.length, now(), forNotice ? 0 : null) // notice_id 0 = 공지에 붙기를 기다리는 사진
  return { id, url: `/media/${id}.jpg` }
}, 'user', { raw: true })
// 사진 작은 판(목록 · 480px): 올린 사람의 화면이 줄여서 보내요 · 원본과 같은 점검(JPG · 숨은 정보 지우기) · 잠근 사진은 안 돼요
on('POST', '/api/media/:id/thumb', ({ user, p, body: buf }) => {
  canWrite(user)
  const m = /^[0-9a-f]{24}$/.test(p.id) && get('SELECT * FROM media WHERE id = ? AND user_id = ? AND locked = 0 AND post_id IS NULL', p.id, user.id)
  if (!m) fail(404, 'gone', '없는 사진이에요') // 글에 붙은 뒤에는 작은 판을 바꿀 수 없어요
  limit(`thumb:${user.id}`, 60, 3_600_000)
  if (!Buffer.isBuffer(buf) || buf.length < 100 || buf.length > 400_000) fail(400, 'size', '작은 판이 너무 커요')
  writeFileSync(join(MEDIA, `${m.id}_s.jpg`), stripJpeg(buf))
  return { ok: true }
}, 'user', { raw: true })

// ════════════════════════ 운영실 ════════════════════════
const ageBand = (birth) => {
  const a = ageOf(birth)
  return a < 0 ? '—' : a < 19 ? '만 14~18' : a < 20 ? '만 19' : '만 20+'
}
on('GET', '/api/admin/summary', ({ user }) => {
  const t = now()
  const today = dayStart(dayOf())
  const reports = all("SELECT type, target, COUNT(*) n, MIN(created_at) first, GROUP_CONCAT(DISTINCT reason) reasons FROM reports WHERE status = 'open' GROUP BY type, target")
  // 신고 처리 시간: 지난 30일에 닫은 신고 묶음마다 처음 들어온 때 → 닫은 때 (가운데 값 · 48시간 안에 닫은 몫)
  const hd = all('SELECT MIN(created_at) a, MAX(handled_at) b FROM reports WHERE handled_at > ? GROUP BY type, target', t - 30 * DAY).map((r) => r.b - r.a).sort((x, y) => x - y)
  return {
    kpi: {
      handled: hd.length,
      handledMid: hd.length ? Math.round(hd[Math.floor(hd.length / 2)] / 360_000) / 10 : null,
      handled48: hd.length ? Math.round((hd.filter((x) => x <= 2 * DAY).length / hd.length) * 100) : null,
      reports: reports.length,
      risk: reports.filter((r) => String(r.reasons).includes(REASONS[0])).length + get("SELECT COUNT(*) n FROM messages WHERE status = 'open'").n + get('SELECT COUNT(*) n FROM posts WHERE flagged = 1 AND deleted = 0').n,
      old: reports.filter((r) => r.first < t - 2 * DAY).length,
      members: get("SELECT COUNT(*) n FROM users WHERE status IN ('ok', 'suspended')").n,
      newMembers: get("SELECT COUNT(*) n FROM users WHERE created_at >= ? AND role <> 'guest'", today).n,
      postsToday: get('SELECT COUNT(*) n FROM posts WHERE created_at >= ? AND deleted = 0', today).n,
      answersToday: get('SELECT COUNT(*) n FROM answers WHERE day = ? AND deleted = 0', dayOf()).n,
      live: liveCount(),
      suspended: get("SELECT COUNT(*) n FROM users WHERE status = 'suspended'").n,
      eduWait: get("SELECT COUNT(*) n FROM lecturers WHERE status = 'wait'").n,
      appeals: get("SELECT COUNT(*) n FROM appeals WHERE status = 'open'").n,
      meetsWait: get("SELECT COUNT(*) n FROM meets WHERE status = 'wait'").n,
      qsuggest: get("SELECT COUNT(*) n FROM qsuggest WHERE status = 'open'").n,
      law: get("SELECT COUNT(*) n FROM lawreq WHERE status IN ('wait', 'ok')").n,
    },
    messages: all("SELECT m.id, m.title, m.created_at, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, m.user_id FROM messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.status = 'open' ORDER BY m.id").map((m) => ({ id: m.id, title: m.title, createdAt: m.created_at, author: m.user_id ? author(m) : { left: true, name: '떠난 회원' } })),
    flagged: all('SELECT p.id, p.title, p.created_at, p.user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM posts p JOIN users u ON u.id = p.user_id WHERE p.flagged = 1 AND p.deleted = 0 ORDER BY p.id').map((p) => ({ id: p.id, title: p.title, createdAt: p.created_at, author: author(p) })),
    pending: pendingOut(user),
  }
}, 'staff')
function pendingOut(user) {
  const acts = all('SELECT a.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, r.kind AS rkind, r.animal AS ranimal, r.mod AS rmod, r.rank AS rrank FROM actions a JOIN users u ON u.id = a.user_id JOIN users r ON r.id = a.requested_by WHERE a.confirmed_by IS NULL AND a.canceled = 0 ORDER BY a.id')
  const ips = all('SELECT i.*, r.kind, r.animal, r.mod, r.rank FROM ipreq i JOIN users r ON r.id = i.requested_by ORDER BY i.id DESC LIMIT 20')
  return {
    actions: acts.map((a) => ({ id: a.id, kind: a.kind, days: a.days, reason: a.reason, createdAt: a.created_at, target: author(a), by: tagName({ kind: a.rkind, animal: a.ranimal, mod: a.rmod, rank: a.rrank }), mine: a.requested_by === user.id })),
    ip: ips.filter((i) => !i.approved_by || (i.requested_by === user.id && i.approved_at > now() - 30 * 60_000)).map((i) => ({ id: i.id, type: i.type, target: i.target, label: i.type === 'name' ? `실명 보기 · ${tagName(userFromId(i.target)) || '떠난 회원'}` : `IP 보기 · ${KO[i.type]} #${i.target}`, reason: i.reason, createdAt: i.created_at, by: tagName(i), mine: i.requested_by === user.id, approved: !!i.approved_by })),
  }
}
on('GET', '/api/admin/reports', ({ q }) => {
  const where = q.status === 'done' ? "status <> 'open'" : "status = 'open'"
  const groups = all(`SELECT type, target, COUNT(*) n, MIN(created_at) first, MAX(created_at) last, GROUP_CONCAT(reason, '|') reasons FROM reports WHERE ${where} GROUP BY type, target ORDER BY last DESC LIMIT 200`)
  return {
    list: groups.map((g) => {
      const r = get(`SELECT * FROM ${TABLE[g.type]} WHERE id = ?`, g.target)
      const reasons = [...new Set(String(g.reasons).split('|'))]
      return { type: g.type, target: g.target, count: g.n, first: g.first, last: g.last, reasons, priority: Math.min(...reasons.map((x) => (x === REVIEW ? 6 : Math.max(0, REASONS.indexOf(x))))), snippet: r ? (r.deleted ? '(지워진 글)' : snippet(g.type, r)) : '(없는 글)', hidden: !!r?.hidden, auto: !!(r?.hidden && !r.hidden_by) }
    }).sort((a, b) => a.priority - b.priority || a.first - b.first),
  }
}, 'staff')
on('GET', '/api/admin/target/:type/:id', ({ p }) => {
  const r = targetRow(p.type, p.id)
  const u = userFromId(r.user_id)
  const rows = all('SELECT r.*, u.kind, u.animal, u.mod, u.rank FROM reports r LEFT JOIN users u ON u.id = r.reporter WHERE r.type = ? AND r.target = ? ORDER BY r.id', p.type, r.id)
  const same = r.ip_tag ? get('SELECT (SELECT COUNT(*) FROM posts WHERE ip_tag = ?) + (SELECT COUNT(*) FROM comments WHERE ip_tag = ?) + (SELECT COUNT(*) FROM answers WHERE ip_tag = ?) n', r.ip_tag, r.ip_tag, r.ip_tag).n : 0
  const post = p.type === 'comment' ? get('SELECT id, title FROM posts WHERE id = ?', r.post_id) : null
  return {
    type: p.type, id: r.id,
    link: p.type === 'post' ? `#/post/${r.id}` : p.type === 'lesson' ? `#/lesson/${r.id}` : p.type === 'lq' ? `#/lesson/${r.lesson_id}` : null,
    content: { title: origOf(r).title ?? r.title ?? null, body: p.type === 'lesson' ? plainOf(blocksOf(r.body)) : origOf(r).body ?? r.body, masked: !!r.orig, shown: r.orig ? { title: r.title || null, body: r.body } : null, createdAt: r.created_at, hidden: !!r.hidden, hiddenReason: r.hidden_reason, auto: !!(r.hidden && !r.hidden_by), deleted: !!r.deleted, flagged: r.flagged || 0, post },
    author: { id: u.id, guest: u.id === GUEST_ID, name: u.id === GUEST_ID ? r.guest_name || '손님' : u.status === 'left' ? '떠난 회원' : tagName(u), kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank, status: u.status, until: u.until, warns: u.warns, ageBand: ageBand(u.birth), createdAt: u.created_at, role: u.role, hasName: !!u.name_enc },
    ip: r.ip_tag ? { mark: r.ip_tag.slice(0, 4), same, kept: !!r.ip_enc, banned: !!get('SELECT 1 FROM ipbans WHERE tag = ? AND (until IS NULL OR until > ?)', r.ip_tag, now()) } : null,
    edits: all('SELECT title, body, edited_at AS editedAt FROM edits WHERE type = ? AND target = ? ORDER BY id DESC', p.type, r.id),
    // 채팅이면 어느 방인지와 앞뒤 10분 대화를 함께 봐요 (판단할 때 맥락이 필요해서)
    chat: p.type === 'chat' ? { room: roomTitle(r.room), context: all('SELECT c.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM chats c JOIN users u ON u.id = c.user_id WHERE c.room = ? AND c.created_at BETWEEN ? AND ? ORDER BY c.id LIMIT 40', r.room, r.created_at - 10 * 60_000, r.created_at + 10 * 60_000).map((c) => ({ id: c.id, body: c.deleted ? (c.body ? `(쓴 사람이 지움) ${c.body}` : '(지운 채팅)') : c.body, at: c.created_at, who: author(c).name, me: c.id === r.id })) } : null,
    reports: rows.map((x) => ({ id: x.id, reason: x.reason, memo: x.memo, createdAt: x.created_at, status: x.status, result: x.result, auto: x.reporter == null, by: x.reporter == null ? '모여봄 낱말 규칙 (저절로)' : x.kind ? tagName(x) : '떠난 회원' })),
  }
}, 'staff')
on('POST', '/api/admin/hide', ({ user, body: b }) => {
  const reason = str(b.reason, 60, '이유')
  const r = hideTarget(b.type, b.id, reason, user.id)
  audit(user.id, 'hide', `${b.type}:${r.id}`, reason)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/restore', ({ user, body: b }) => {
  const r = targetRow(b.type, b.id)
  run(`UPDATE ${TABLE[b.type]} SET hidden = 0, hidden_reason = NULL, hidden_by = NULL WHERE id = ?`, r.id)
  audit(user.id, 'restore', `${b.type}:${r.id}`, memo(b.reason))
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/dismiss', ({ user, body: b }) => {
  const r = targetRow(b.type, b.id)
  if (r.hidden && !r.hidden_by) run(`UPDATE ${TABLE[b.type]} SET hidden = 0, hidden_reason = NULL WHERE id = ?`, r.id)
  closeReports(b.type, r.id, 'ok', user.id)
  audit(user.id, 'dismiss', `${b.type}:${r.id}`, memo(b.reason) || '문제 없음')
  return { ok: true }
}, 'staff')
// 신고 한꺼번에 처리: 고른 것(글 · 댓글 · 채팅 …)을 한 번에 숨기거나 '문제 없음'으로 닫아요 (50개까지 · 열린 신고만 · 하나하나 기록에 남아요)
on('POST', '/api/admin/reports/bulk', ({ user, body: b }) => {
  const items = Array.isArray(b.items) ? b.items : []
  if (!items.length) fail(400, 'none', '처리할 신고를 골라 주세요')
  if (items.length > 50) fail(400, 'many', '한 번에 50개까지 처리해요')
  if (!['hide', 'dismiss'].includes(b.action)) fail(400, 'action', '무엇을 할지 골라 주세요')
  const reason = b.action === 'hide' ? str(b.reason, 60, '이유') : null
  let done = 0
  tx(() => {
    for (const it of items) {
      const tb = typeof it?.type === 'string' ? TABLE[it.type] : null
      const id = Number(it?.id)
      if (!tb || !Number.isInteger(id) || !get("SELECT 1 FROM reports WHERE type = ? AND target = ? AND status = 'open'", it.type, id)) continue
      const r = get(`SELECT * FROM ${tb} WHERE id = ?`, id)
      if (!r) continue
      if (b.action === 'hide') {
        hideTarget(it.type, r.id, reason, user.id)
        audit(user.id, 'hide', `${it.type}:${r.id}`, `${reason} · 한꺼번에`)
      } else {
        if (r.hidden && !r.hidden_by) run(`UPDATE ${tb} SET hidden = 0, hidden_reason = NULL WHERE id = ?`, r.id)
        closeReports(it.type, r.id, 'ok', user.id)
        audit(user.id, 'dismiss', `${it.type}:${r.id}`, '문제 없음 · 한꺼번에')
      }
      done++
    }
  })
  return { done }
}, 'staff')
on('POST', '/api/admin/flag-ok', ({ user, body: b }) => {
  run('UPDATE posts SET flagged = 2 WHERE id = ?', intId(b.id))
  audit(user.id, 'flag-ok', `post:${b.id}`)
  return { ok: true }
}, 'staff')
on('GET', '/api/admin/messages', () => ({ list: all("SELECT m.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, r.kind AS rkind, r.animal AS ranimal, r.mod AS rmod, r.rank AS rrank FROM messages m LEFT JOIN users u ON u.id = m.user_id LEFT JOIN users r ON r.id = m.reply_by ORDER BY m.status = 'open' DESC, m.id DESC LIMIT 100").map((m) => ({ id: m.id, title: m.title, body: m.body, createdAt: m.created_at, status: m.status, crisis: !!m.crisis, reply: m.reply || null, replyAt: m.reply_at || null, replyBy: m.reply_by ? tagName({ kind: m.rkind, animal: m.ranimal, mod: m.rmod, rank: m.rrank }) : null, author: m.user_id ? author(m) : { left: true, name: '떠난 회원' }, userId: m.ustatus === 'left' ? null : m.user_id })) }), 'staff')
// 운영진 답(12-04): 보낸 사람의 알림으로 한 번 — 대화창이 아니에요(1:1 쪽지는 만들지 않아요). 답은 한 번만 · 답하면 처리 끝
on('POST', '/api/admin/messages/:id/reply', ({ user, p, body: b }) => {
  const m = get('SELECT m.*, u.status AS ustatus FROM messages m LEFT JOIN users u ON u.id = m.user_id WHERE m.id = ?', intId(p.id))
  if (!m) fail(404, 'gone', '없는 쪽지예요')
  if (!m.user_id || m.ustatus === 'left') fail(410, 'left', '보낸 사람이 떠나서 답할 수 없어요')
  const text = str(b.text, 500, '답')
  // 두 운영진이 동시에 눌러도 답은 하나만 (먼저 저장된 것)
  if (!run("UPDATE messages SET reply = ?, reply_by = ?, reply_at = ?, status = 'done', handled_by = COALESCE(handled_by, ?), handled_at = COALESCE(handled_at, ?) WHERE id = ? AND reply IS NULL", text, user.id, now(), user.id, now(), m.id).changes) fail(409, 'replied', '이미 답했어요 · 답은 한 번만 보내요')
  note(m.user_id, 'reply', `운영진이 답했어요 · '${m.title.slice(0, 30)}' — ${text}`)
  audit(user.id, 'message-reply', `message:${m.id}`)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/messages/:id/done', ({ user, p }) => {
  // 없는 쪽지에 '처리함' 기록이 남지 않게 (12-04 동네 시험)
  if (!run("UPDATE messages SET status = 'done', handled_by = ?, handled_at = ? WHERE id = ?", user.id, now(), intId(p.id)).changes) fail(404, 'gone', '없는 쪽지예요')
  audit(user.id, 'message-done', `message:${p.id}`)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/help', ({ user, body: b }) => {
  const u = userFromId(intId(b.userId))
  if (!u) fail(404, 'gone', '없는 사람이에요')
  note(u.id, 'help', HELP)
  audit(user.id, 'help', `user:${u.id}`)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/warn', ({ user, body: b }) => {
  const u = userFromId(intId(b.userId))
  if (!u || u.status === 'left' || u.id === GUEST_ID) fail(404, 'gone', '없는 사람이에요 (손님은 IP 막기로 처리해요)')
  if (u.role === 'owner' || u.id === user.id) fail(403, 'owner', '운영 책임자와 나에게는 경고를 남길 수 없어요')
  const reason = str(b.reason, 60, '이유')
  run('UPDATE users SET warns = warns + 1 WHERE id = ?', u.id)
  note(u.id, 'mod', `운영진이 경고를 한 번 남겼어요 · 이유: ${reason}. 지금 막히는 것은 없어요. 같은 일이 한 번 더 있으면 하루 동안 글 · 댓글 쓰기가 멈춰요. 잘못 본 것 같으면 '다시 봐 달라고' 요청해 주세요.`)
  audit(user.id, 'warn', `user:${u.id}`, reason)
  return { ok: true }
}, 'staff')
// 쉬게 하기 · 영구히 막기는 다른 운영진 한 명이 확인해야 적용돼요 (영구는 둘 중 하나가 운영 책임자)
on('POST', '/api/admin/actions', ({ user, body: b }) => {
  const u = userFromId(intId(b.userId))
  if (!u || u.status === 'left' || u.id === GUEST_ID) fail(404, 'gone', '없는 사람이에요 (손님은 IP 막기로 처리해요)')
  if (u.role === 'owner') fail(403, 'owner', '운영 책임자는 막을 수 없어요')
  if (u.id === user.id) fail(403, 'self', '나를 막을 수는 없어요')
  if (!['suspend', 'ban'].includes(b.kind)) fail(400, 'kind', '무엇을 할지 골라 주세요')
  const days = b.kind === 'suspend' ? Number(b.days) : null
  if (b.kind === 'suspend' && ![1, 7, 30].includes(days)) fail(400, 'days', '1일 · 7일 · 30일 중에서 골라 주세요')
  const reason = str(b.reason, 60, '이유')
  const id = run('INSERT INTO actions(kind, user_id, days, reason, requested_by, created_at) VALUES(?, ?, ?, ?, ?, ?)', b.kind, u.id, days, reason, user.id, now()).lastInsertRowid
  audit(user.id, `${b.kind}-request`, `user:${u.id}`, reason)
  for (const s of all("SELECT id FROM users WHERE role IN ('staff', 'owner') AND status = 'ok' AND id <> ?", user.id)) note(s.id, 'staff', `${b.kind === 'ban' ? '영구히 막기' : `쉬게 하기 ${days}일`} 확인 요청이 있어요 · ${tagName(u)}`, '#/admin')
  return { id }
}, 'staff')
on('POST', '/api/admin/actions/:id/confirm', ({ user, p }) => {
  const a = get('SELECT * FROM actions WHERE id = ?', intId(p.id))
  if (!a || a.canceled || a.confirmed_by) fail(404, 'gone', '이미 끝난 요청이에요')
  if (a.requested_by === user.id) fail(403, 'self', '요청한 사람이 아닌 다른 운영진이 확인해야 해요')
  if (a.kind === 'ban' && user.role !== 'owner' && userFromId(a.requested_by)?.role !== 'owner') fail(403, 'owner', '영구히 막기는 운영 책임자가 요청하거나 확인해야 해요')
  const u = userFromId(a.user_id)
  if (!u || u.status === 'left') { // 그 사이에 떠난 회원: 막으면 '떠난 회원'이 되살아나니 요청만 닫아요
    run('UPDATE actions SET canceled = 1 WHERE id = ?', a.id)
    fail(404, 'gone', '이미 떠난 회원이라 요청을 닫았어요')
  }
  tx(() => {
    run('UPDATE actions SET confirmed_by = ?, confirmed_at = ? WHERE id = ?', user.id, now(), a.id)
    if (a.kind === 'ban') {
      // 영구히 막힌 운영진은 운영진 자리도 내려놔요 (풀려도 다시 맡으려면 운영 책임자가 정해요)
      run("UPDATE users SET status = 'banned', until = NULL, reason = ?, role = CASE WHEN role = 'staff' THEN 'member' ELSE role END, guardian = 0 WHERE id = ?", a.reason, u.id)
      run('DELETE FROM sessions WHERE user_id = ?', u.id)
    } else {
      const until = now() + a.days * DAY
      run("UPDATE users SET status = 'suspended', until = ?, reason = ? WHERE id = ?", until, a.reason, u.id)
      note(u.id, 'mod', `${new Date(until).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric' })}까지 글 · 댓글 쓰기가 멈춰요 · 이유: ${a.reason}. 읽기 · 공감 스티커 · 공부방 타이머는 그대로 쓸 수 있고, 그 시간이 지나면 저절로 풀려요. 잘못 본 것 같으면 '다시 봐 달라고' 요청해 주세요.`)
    }
    audit(user.id, `${a.kind}-confirm`, `user:${u.id}`, a.reason)
  })
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/actions/:id/cancel', ({ user, p }) => {
  const a = get('SELECT * FROM actions WHERE id = ?', intId(p.id))
  if (!a || a.confirmed_by) fail(404, 'gone', '이미 끝난 요청이에요')
  if (a.requested_by !== user.id && user.role !== 'owner') fail(403, 'mine', '요청한 사람이나 운영 책임자만 취소할 수 있어요')
  run('UPDATE actions SET canceled = 1 WHERE id = ?', a.id)
  audit(user.id, 'action-cancel', `user:${a.user_id}`)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/lift', ({ user, body: b }) => {
  const u = userFromId(intId(b.userId))
  if (!u || !['suspended', 'banned'].includes(u.status)) fail(400, 'state', '막힌 사람이 아니에요')
  if (u.id === user.id) fail(403, 'self', '내 막기는 다른 운영진이 풀어요')
  if (u.status === 'banned' && user.role !== 'owner') fail(403, 'owner', '영구히 막기는 운영 책임자만 풀 수 있어요')
  run("UPDATE users SET status = 'ok', until = NULL, reason = NULL WHERE id = ?", u.id)
  note(u.id, 'mod', '막기를 풀었어요. 다시 글 · 댓글을 쓸 수 있어요.')
  audit(user.id, 'lift', `user:${u.id}`, memo(b.reason))
  return { ok: true }
}, 'staff')
on('GET', '/api/admin/members', ({ q }) => {
  const s = String(q.q || '').trim()
  const f = ['staff', 'owner', 'member'].includes(q.filter) ? ['role', q.filter] : ['suspended', 'banned'].includes(q.filter) ? ['status', q.filter] : null
  const where = `status <> 'left' AND role <> 'guest' AND (? = '' OR (mod || ' ' || animal || IFNULL(' ' || rank, '')) LIKE ? ESCAPE '\\') ${f ? `AND ${f[0]} = ?` : 'AND ? IS NULL'}`
  const rows = all(`SELECT id, kind, animal, mod, rank, role, guardian, status, until, warns, birth, created_at, seen_at, (SELECT COUNT(*) FROM posts WHERE user_id = users.id AND deleted = 0) posts FROM users WHERE ${where} AND id < ? ORDER BY id DESC LIMIT 101`, s, likeOf(s), f ? f[1] : null, Number(q.before) || 2 ** 52)
  const total = get(`SELECT COUNT(*) n FROM users WHERE ${where}`, s, likeOf(s), f ? f[1] : null).n
  const more = rows.length > 100 // 100명씩 · '더 보기'로 이어 봐요 (예전에는 최근 200명에서 끊겨 그보다 앞의 회원은 찾기로만 볼 수 있었어요)
  return { total, next: more ? rows[99].id : null, list: rows.slice(0, 100).map((u) => ({ id: u.id, name: tagName(u), kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank, role: u.role, guardian: !!u.guardian, status: u.status, until: u.until, warns: u.warns, ageBand: ageBand(u.birth), createdAt: u.created_at, seenAt: u.seen_at, posts: u.posts })) }
}, 'staff')
on('GET', '/api/admin/members/:id', ({ user, p }) => {
  const u = userFromId(intId(p.id))
  if (!u || u.status === 'left' || u.id === GUEST_ID) fail(404, 'gone', '없는 사람이에요 (손님은 IP 막기로 처리해요)')
  return {
    member: { id: u.id, name: tagName(u), kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank, role: u.role, guardian: !!u.guardian, status: u.status, until: u.until, reason: u.reason, warns: u.warns, ageBand: ageBand(u.birth), createdAt: u.created_at, seenAt: u.seen_at, hasName: !!u.name_enc, lecturer: isLecturer(u.id) },
    posts: all('SELECT id, topic, title, created_at, hidden FROM posts WHERE user_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 20', u.id),
    reports: all("SELECT r.type, r.target, r.reason, r.created_at, r.status FROM reports r LEFT JOIN posts p ON r.type = 'post' AND p.id = r.target LEFT JOIN comments c ON r.type = 'comment' AND c.id = r.target LEFT JOIN answers a ON r.type = 'answer' AND a.id = r.target WHERE COALESCE(p.user_id, c.user_id, a.user_id) = ? ORDER BY r.id DESC LIMIT 30", u.id),
    actions: all('SELECT kind, days, reason, created_at, confirmed_at, canceled FROM actions WHERE user_id = ? ORDER BY id DESC LIMIT 20', u.id),
    notes: all('SELECT id, staff_id, text, created_at FROM staff_notes WHERE user_id = ? ORDER BY id DESC LIMIT 30', u.id).map((n) => ({ id: n.id, text: n.text, createdAt: n.created_at, by: whoName(n.staff_id), mine: n.staff_id === user.id })),
  }
}, 'staff')
// 운영진 회원 메모: 운영진끼리만 보는 판단 메모 (300자 · 1년 뒤 · 탈퇴하면 지워요) · 쓰고 지운 것은 기록에 남아요
on('POST', '/api/admin/members/:id/notes', ({ user, p, body: b }) => {
  const u = userFromId(intId(p.id))
  if (!u || u.status === 'left' || u.id === GUEST_ID) fail(404, 'gone', '없는 사람이에요')
  const text = str(b.text, 300, '메모')
  limit(`snote:${user.id}`, 60, 3_600_000)
  run('INSERT INTO staff_notes(user_id, staff_id, text, created_at) VALUES(?, ?, ?, ?)', u.id, user.id, text, now())
  audit(user.id, 'staff-note', `user:${u.id}`)
  return { ok: true }
}, 'staff')
on('DELETE', '/api/admin/staff-notes/:id', ({ user, p }) => {
  const n = get('SELECT * FROM staff_notes WHERE id = ?', intId(p.id))
  if (!n) fail(404, 'gone', '없는 메모예요')
  if (n.staff_id !== user.id && user.role !== 'owner') fail(403, 'mine', '쓴 사람이나 운영 책임자만 지울 수 있어요')
  run('DELETE FROM staff_notes WHERE id = ?', n.id)
  audit(user.id, 'staff-note-off', `user:${n.user_id}`)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/members/:id/rename', ({ user, p }) => {
  const u = userFromId(intId(p.id))
  if (!u || u.status === 'left' || u.id === GUEST_ID) fail(404, 'gone', '없는 사람이에요 (손님은 IP 막기로 처리해요)')
  const t = drawTag(u.kind === '회사원' ? '동물' : u.kind)
  run('UPDATE users SET kind = ?, animal = ?, mod = ?, rank = ? WHERE id = ?', t.kind, t.animal, t.mod, t.rank, u.id)
  note(u.id, 'mod', `운영진이 이름표를 새로 뽑았어요 · 새 이름표: ${tagName(t)}`)
  audit(user.id, 'rename', `user:${u.id}`)
  return { name: tagName(t) }
}, 'staff')
on('POST', '/api/admin/members/:id/role', ({ user, p, body: b }) => {
  const u = userFromId(intId(p.id))
  if (!u || u.status !== 'ok') fail(400, 'state', '지금 쓸 수 있는 회원만 바꿀 수 있어요')
  if (u.role === 'owner') fail(403, 'owner', '운영 책임자는 .env 에서 바꿔요')
  if (!['member', 'staff'].includes(b.role)) fail(400, 'role', '역할을 골라 주세요')
  run('UPDATE users SET role = ?, guardian = ? WHERE id = ?', b.role, b.role === 'staff' && b.guardian ? 1 : 0, u.id)
  note(u.id, 'staff', b.role === 'staff' ? `운영진이 됐어요${b.guardian ? ' (청소년 보호 담당)' : ''}. 시작하기 전에 운영진 안내서를 꼭 읽어 주세요.` : '운영진 권한을 반납했어요. 고마워요.')
  audit(user.id, 'role', `user:${u.id}`, `${b.role}${b.guardian ? '+guardian' : ''}`)
  return { ok: true }
}, 'owner')
on('GET', '/api/admin/pending', ({ user }) => pendingOut(user), 'staff')
// 운영진의 OTP 앱 연결 지우기 (휴대폰을 잃었을 때 · 운영 책임자만) · 지우면 다음에 운영실에 들어갈 때 다시 연결해요
on('POST', '/api/admin/members/:id/2fa', ({ user, p }) => {
  const u = userFromId(intId(p.id))
  if (!u || !u.totp_enc) fail(400, 'state', '연결된 OTP 앱이 없어요')
  run('UPDATE users SET totp_enc = NULL, totp_on = 0, totp_last = NULL WHERE id = ?', u.id)
  run('UPDATE sessions SET mfa_at = NULL WHERE user_id = ?', u.id)
  audit(user.id, '2fa-reset', `user:${u.id}`)
  return { ok: true }
}, 'owner')

// ── 그루밍 낱말 규칙: 운영 책임자 · 청소년 보호 담당이 규칙을 끄고 켜거나 낱말을 더해요 (모두 기록에 남아요) ──
const groomCfg = () => {
  try {
    const v = JSON.parse(setting('groom') || '{}')
    return { off: Array.isArray(v.off) ? v.off : [], extra: Array.isArray(v.extra) ? v.extra : [] }
  } catch {
    return { off: [], extra: [] }
  }
}
setGroom(groomCfg())
const canWords = (u) => u.role === 'owner' || !!u.guardian
on('GET', '/api/admin/groom', ({ user }) => {
  const g = groomCfg()
  return { canEdit: canWords(user), rules: GROOM_RULES.map(([id, label, , example]) => ({ id, label, example, on: !g.off.includes(id) })), extra: g.extra }
}, 'staff')
on('POST', '/api/admin/groom', ({ user, body: b }) => {
  if (!canWords(user)) fail(403, 'guardian', '운영 책임자나 청소년 보호 담당만 바꿔요')
  const ids = GROOM_RULES.map(([id]) => id)
  const off = [...new Set((Array.isArray(b.off) ? b.off : []).filter((x) => ids.includes(x)))]
  const extra = [...new Set((Array.isArray(b.extra) ? b.extra : []).map((w) => String(w ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean))]
  if (extra.length > 50) fail(400, 'many', '더한 낱말은 50개까지예요')
  if (extra.some((w) => w.length < 2 || w.length > 20)) fail(400, 'len', '낱말은 2~20자예요')
  const old = groomCfg()
  const diff = [
    ...off.filter((x) => !old.off.includes(x)).map((x) => `끔 ${x}`),
    ...old.off.filter((x) => !off.includes(x)).map((x) => `켬 ${x}`),
    ...extra.filter((w) => !old.extra.includes(w)).map((w) => `+${w}`),
    ...old.extra.filter((w) => !extra.includes(w)).map((w) => `-${w}`),
  ]
  setting('groom', JSON.stringify({ off, extra }))
  setGroom({ off, extra })
  audit(user.id, 'groom', null, diff.join(' · ').slice(0, 300) || '바뀐 것 없음')
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/groom/test', ({ body: b }) => ({ hit: groomWhich(str(b.text, 200, '시험할 말')) }), 'staff')

// ── 운영실 2단계 확인: 이 길은 확인 전에도 열려 있어야 해서 'user' 로 두고 안에서 운영진인지 봐요 ──
const staffOnly = (u) => staffLike(u) || fail(403, 'staff', '운영진만 할 수 있어요')
on('GET', '/api/admin/2fa', ({ user }) => {
  staffOnly(user)
  return { required: MFA_ON, on: !!user.totp_on, ok: user._mfa > now() - MFA_MS, until: user._mfa ? user._mfa + MFA_MS : null }
}, 'user')
on('POST', '/api/admin/2fa/setup', async ({ user, body: b }) => {
  staffOnly(user)
  if (user.totp_on) fail(409, 'on', '이미 연결했어요. 휴대폰을 바꿨으면 운영 책임자에게 연결을 지워 달라고 해 주세요')
  limit(`mfaset:${user.id}`, 10, 3_600_000)
  // 로그인 쿠키만 가진 사람이 자기 휴대폰을 연결하지 못하게 비밀번호를 한 번 더 확인해요 (틀려도 로그아웃되지 않게 400)
  if (!(await checkPass(String(b.password || ''), user.pw))) fail(400, 'wrong', '비밀번호가 맞지 않아요')
  const secret = newTotpSecret()
  run('UPDATE users SET totp_enc = ? WHERE id = ?', TOTPBOX.seal(secret), user.id)
  return { secret, uri: `otpauth://totp/${encodeURIComponent(`모여봄 운영실:${user.login}`)}?secret=${secret}&issuer=${encodeURIComponent('모여봄')}&algorithm=SHA1&digits=6&period=30` }
}, 'user')
on('POST', '/api/admin/2fa/verify', ({ user, body: b }) => {
  staffOnly(user)
  if (!user.totp_enc) fail(400, 'setup', '먼저 OTP 앱을 연결해 주세요')
  limit(`mfa:${user.id}`, 5, 5 * 60_000, '여러 번 틀렸어요. 5분 뒤에 다시 넣어 주세요')
  // 하루 30번까지: 로그인을 훔친 사람이 5분에 5번씩 몇 주 동안 6자리를 맞혀 보지 못하게 (12-04 보안 점검)
  limit(`mfad:${user.id}`, 30, DAY, '오늘 6자리를 너무 많이 넣었어요. 내일 다시 하거나 운영 책임자에게 OTP 연결을 지워 달라고 해 주세요')
  const code = String(b.code || '').replace(/\D/g, '')
  const secret = TOTPBOX.open(user.totp_enc)
  const t = now()
  // 앞뒤 30초 칸까지 받아요 (휴대폰 시계가 조금 달라도) · 한 번 쓴 칸은 다시 못 써요
  const d = code.length === 6 ? [0, -1, 1].find((x) => totp(secret, t + x * 30_000) === code) : undefined
  const slot = d === undefined ? null : Math.floor(t / 30_000) + d
  if (slot === null || (user.totp_last && slot <= user.totp_last)) fail(400, 'code', '6자리가 맞지 않아요. 앱에 지금 보이는 숫자를 넣어 주세요')
  run('UPDATE users SET totp_on = 1, totp_last = ? WHERE id = ?', slot, user.id)
  run('UPDATE sessions SET mfa_at = ? WHERE token = ?', t, user._sid)
  if (!user.totp_on) audit(user.id, '2fa', `user:${user.id}`, 'OTP 앱 연결')
  return { ok: true, until: t + MFA_MS }
}, 'user')

// ── 수사기관 요청: 받은 공문 · 영장을 적어 두고, 적은 사람이 아닌 운영진 한 사람이 확인해야 내보내요 ──
//   영장 없는 요청은 원칙적으로 내보내지 않아요 (처리방침) · 모든 단계가 기록에 남아요
const LAW_KINDS = ['법원 영장 (압수 · 수색)', '법원 허가서 (통신사실 확인자료)', '영장 없는 요청 (공문 · 전화)', '그 밖에']
const whoName = (id) => (id ? tagName(userFromId(id)) || '떠난 회원' : null)
on('GET', '/api/admin/law', ({ user }) => ({
  kinds: LAW_KINDS,
  list: all('SELECT * FROM lawreq ORDER BY id DESC LIMIT 100').map((x) => ({ id: x.id, agency: x.agency, docNo: x.doc_no, receivedOn: x.received_on, kind: x.kind, scope: x.scope, target: x.target, note: x.note, status: x.status, createdAt: x.created_at, by: whoName(x.created_by), mine: x.created_by === user.id, approvedBy: whoName(x.approved_by), approvedAt: x.approved_at, closedBy: whoName(x.closed_by), closedAt: x.closed_at, result: x.result })),
}), 'staff')
on('POST', '/api/admin/law', ({ user, body: b }) => {
  const agency = str(b.agency, 40, '요청한 곳')
  const docNo = str(b.docNo, 60, '문서 번호')
  if (!realDay(b.receivedOn) || b.receivedOn > dayOf()) fail(400, 'day', '받은 날을 골라 주세요 (오늘이나 그 앞 날)')
  if (!LAW_KINDS.includes(b.kind)) fail(400, 'kind', '요청 종류를 골라 주세요')
  const scope = str(b.scope, 300, '요청한 내용')
  const target = str(b.target, 100, '대상')
  const note = str(b.note, 300, '메모', 0) || null
  limit(`law:${user.id}`, 20, DAY)
  const id = run('INSERT INTO lawreq(agency, doc_no, received_on, kind, scope, target, note, created_by, created_at) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)', agency, docNo, b.receivedOn, b.kind, scope, target, note, user.id, now()).lastInsertRowid
  audit(user.id, 'law', `law:${id}`, `${agency} · ${b.kind}`)
  toStaff('수사기관 요청이 적혔어요. 적은 사람이 아닌 운영진 한 사람이 확인해 주세요.', '#/admin/law', user.id)
  return { id }
}, 'staff')
on('POST', '/api/admin/law/:id', ({ user, p, body: b }) => {
  const x = get('SELECT * FROM lawreq WHERE id = ?', intId(p.id)) || fail(404, 'nf', '없는 요청이에요')
  const memo = str(b.memo, 300, b.do === 'sent' ? '내보낸 것' : '이유', b.do === 'ok' ? 0 : 1)
  if (b.do === 'ok') {
    if (x.status !== 'wait') fail(409, 'state', '확인을 기다리는 요청이 아니에요')
    if (x.created_by === user.id) fail(403, 'self', '적은 사람이 아닌 다른 운영진이 확인해요')
    run("UPDATE lawreq SET status = 'ok', approved_by = ?, approved_at = ?, note = COALESCE(?, note) WHERE id = ?", user.id, now(), memo || null, x.id)
  } else if (b.do === 'sent') {
    if (x.status !== 'ok') fail(409, 'state', '다른 운영진이 확인한 뒤에 내보내요')
    run("UPDATE lawreq SET status = 'sent', closed_by = ?, closed_at = ?, result = ? WHERE id = ?", user.id, now(), memo, x.id)
  } else if (b.do === 'no') {
    if (!['wait', 'ok'].includes(x.status)) fail(409, 'state', '이미 끝난 요청이에요')
    run("UPDATE lawreq SET status = 'no', closed_by = ?, closed_at = ?, result = ? WHERE id = ?", user.id, now(), memo, x.id)
  } else fail(400, 'do', '무엇을 할지 골라 주세요')
  audit(user.id, `law-${b.do}`, `law:${x.id}`, memo || null)
  return { ok: true }
}, 'staff')
// 진짜 IP · 실명 보기: 이유를 적고 다른 운영진 한 명이 확인하면 30분 동안 요청한 사람에게만 열려요
const KIND = (type) => (type === 'name' ? 'name' : 'ip')
on('POST', '/api/admin/ip', ({ user, body: b }) => {
  let target
  if (b.type === 'name') {
    const u = userFromId(intId(b.id))
    if (!u?.name_enc) fail(404, 'gone', '받아 둔 실명이 없어요 (실명을 받기 전에 가입했거나 떠난 회원)')
    target = u.id
  } else {
    const r = targetRow(b.type, b.id)
    if (!r.ip_enc) fail(404, 'gone', '보관 기간(90일)이 지나 IP 가 없어요')
    target = r.id
  }
  const reason = str(b.reason, 100, '이유', 5)
  const id = run('INSERT INTO ipreq(type, target, reason, requested_by, created_at) VALUES(?, ?, ?, ?, ?)', b.type, target, reason, user.id, now()).lastInsertRowid
  audit(user.id, `${KIND(b.type)}-request`, `${b.type}:${target}`, reason)
  toStaff(`${b.type === 'name' ? '실명' : 'IP'} 보기 확인 요청이 있어요`, '#/admin/pending', user.id)
  return { id }
}, 'staff')
on('POST', '/api/admin/ip/:id/approve', ({ user, p }) => {
  const i = get('SELECT * FROM ipreq WHERE id = ?', intId(p.id))
  if (!i || i.approved_by) fail(404, 'gone', '이미 끝난 요청이에요')
  if (i.requested_by === user.id) fail(403, 'self', '요청한 사람이 아닌 다른 운영진이 확인해야 해요')
  run('UPDATE ipreq SET approved_by = ?, approved_at = ? WHERE id = ?', user.id, now(), i.id)
  audit(user.id, `${KIND(i.type)}-approve`, `${i.type}:${i.target}`, i.reason)
  return { ok: true }
}, 'staff')
on('GET', '/api/admin/ip/:id', ({ user, p }) => {
  const i = get('SELECT * FROM ipreq WHERE id = ?', intId(p.id))
  if (!i || i.requested_by !== user.id) fail(404, 'gone', '내 요청이 아니에요')
  if (!i.approved_at || i.approved_at < now() - 30 * 60_000) fail(403, 'wait', '다른 운영진이 확인하면 30분 동안 열려요')
  let value
  if (i.type === 'name') {
    const u = userFromId(i.target)
    if (!u?.name_enc) fail(404, 'gone', '받아 둔 실명이 없어요')
    value = NAMEBOX.open(u.name_enc)
  } else {
    const r = targetRow(i.type, i.target)
    if (!r.ip_enc) fail(404, 'gone', '보관 기간이 지나 IP 가 없어요')
    value = IP.open(r.ip_enc)
  }
  audit(user.id, `${KIND(i.type)}-view`, `${i.type}:${i.target}`, i.reason)
  return { value, until: i.approved_at + 30 * 60_000 }
}, 'staff')
// 공지로 고정 · 풀기 (3개까지)
on('POST', '/api/admin/pin', ({ user, body: b }) => {
  const r = targetRow('post', b.id)
  if (b.on && (r.deleted || r.hidden)) fail(400, 'state', '숨겨졌거나 지워진 글은 고정할 수 없어요')
  if (b.on && !r.pinned && get('SELECT COUNT(*) n FROM posts WHERE pinned = 1 AND deleted = 0 AND hidden = 0').n >= 3) fail(400, 'many', '공지 고정은 3개까지예요')
  run('UPDATE posts SET pinned = ? WHERE id = ?', b.on ? 1 : 0, r.id)
  audit(user.id, b.on ? 'pin' : 'unpin', `post:${r.id}`)
  return { ok: true }
}, 'staff')
// 다시 봐 달라는 요청: 받아들이면 글을 되돌리거나(쉬게 하기는 풀고 · 경고는 하나 줄여요), 아니면 이유를 알려요
on('GET', '/api/admin/appeals', () => ({
  list: all("SELECT a.*, a.kind AS akind, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, u.warns, u.until, u.reason AS ureason FROM appeals a JOIN users u ON u.id = a.user_id ORDER BY a.status = 'open' DESC, a.id DESC LIMIT 100").map((a) => {
    const r = a.target ? get(`SELECT * FROM ${TABLE[a.type]} WHERE id = ?`, a.target) : null
    const link = a.type === 'lesson' ? `#/lesson/${a.target}` : a.target ? `#/admin/target/${a.type}/${a.target}` : `#/admin/member/${a.user_id}`
    return { id: a.id, kind: a.akind || 'appeal', type: a.type, target: a.target, body: a.body, status: a.status, result: a.result, createdAt: a.created_at, author: author({ ...a, guest_name: r?.guest_name }), userId: a.user_id, link, snippet: r ? (r.deleted ? '(지워진 글)' : snippet(a.type, r)) : null, hiddenReason: r?.hidden_reason || null, account: a.type === 'account' ? { status: a.ustatus, warns: a.warns, until: a.until, reason: a.ureason } : null }
  }),
}), 'staff')
on('POST', '/api/admin/appeals/:id', ({ user, p, body: b }) => {
  const a = get("SELECT * FROM appeals WHERE id = ? AND status = 'open'", intId(p.id))
  if (!a) fail(404, 'gone', '이미 끝난 요청이에요')
  if (a.user_id === user.id) fail(403, 'self', '내 요청은 다른 운영진이 봐요')
  const yes = !!b.ok
  const why = yes ? '' : str(b.reason, 100, '이유')
  tx(() => {
    if (yes && a.kind === 'delete') run(`UPDATE ${TABLE[a.type]} SET deleted = 1, body = '', guest_pw = NULL${a.type === 'post' ? ", title = ''" : ''} WHERE id = ?`, a.target)
    else if (yes && a.target) {
      run(`UPDATE ${TABLE[a.type]} SET hidden = 0, hidden_reason = NULL, hidden_by = NULL WHERE id = ?`, a.target)
      closeReports(a.type, a.target, 'ok', user.id)
    } else if (yes) {
      const u = userFromId(a.user_id)
      if (u.status === 'suspended') run("UPDATE users SET status = 'ok', until = NULL, reason = NULL WHERE id = ?", u.id)
      else run('UPDATE users SET warns = MAX(0, warns - 1) WHERE id = ?', u.id)
    }
    run("UPDATE appeals SET status = 'done', result = ?, handled_by = ?, handled_at = ? WHERE id = ?", yes ? 'ok' : why, user.id, now(), a.id)
  })
  note(a.user_id, 'mod', yes ? (a.target ? '다시 봐 달라는 요청을 받아들였어요. 글을 다시 보이게 했어요.' : '다시 봐 달라는 요청을 받아들였어요. 막기를 풀거나 경고를 하나 줄였어요.') : `다시 봐 달라는 요청을 살펴봤어요. 그대로 두기로 했어요 · 이유: ${why}`, a.type === 'post' ? `#/post/${a.target}` : null)
  audit(user.id, yes ? 'appeal-ok' : 'appeal-no', a.target ? `${a.type}:${a.target}` : `user:${a.user_id}`, why || null)
  return { ok: true }
}, 'staff')
// 모임: 잠긴 모임 · 미성년자 제한 허락 · 닫기 · 대표가 30일 넘게 안 오면 부대표에게 넘기기
on('GET', '/api/admin/meets', () => ({
  list: all(`SELECT m.*, m.created_by AS user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, (SELECT COUNT(*) FROM meet_members x WHERE x.meet_id = m.id AND x.status = 'ok') members, (SELECT COUNT(*) FROM posts p WHERE p.meet_id = m.id AND p.deleted = 0) posts, (SELECT u2.seen_at FROM meet_members x JOIN users u2 ON u2.id = x.user_id WHERE x.meet_id = m.id AND x.role = 'leader') leader_seen, (SELECT COUNT(*) FROM meet_members x WHERE x.meet_id = m.id AND x.role = 'sub' AND x.status = 'ok') subs FROM meets m JOIN users u ON u.id = m.created_by ORDER BY m.status = 'wait' DESC, m.id DESC LIMIT 200`)
    .map((m) => ({ ...meetOut(m), createdAt: m.created_at, author: author(m), idle: m.status === 'ok' && (m.leader_seen || 0) < now() - 30 * DAY && m.subs > 0 })),
}), 'staff')
on('POST', '/api/admin/meets/:id', ({ user, p, body: b }) => {
  const m = meetRow(p.id)
  if (!m) fail(404, 'gone', '없는 모임이에요')
  const act = b.action
  let why = null
  if (act === 'ok' || act === 'no') {
    if (m.status !== 'wait') fail(400, 'state', '기다리는 신청이 아니에요')
    if (act === 'no') why = str(b.reason, 100, '이유')
    run('UPDATE meets SET status = ?, decided_by = ?, decided_at = ?, reason = ? WHERE id = ?', act, user.id, now(), why, m.id)
    note(m.created_by, 'meet', act === 'ok' ? `'${m.name}' 모임을 열었어요` : `'${m.name}' 모임은 이번에는 열지 않기로 했어요 · 이유: ${why}`, `#/meet/${m.id}`)
  } else if (act === 'close') {
    why = str(b.reason, 100, '이유')
    run("UPDATE meets SET status = 'closed', reason = ?, decided_by = ?, decided_at = ? WHERE id = ?", why, user.id, now(), m.id)
    for (const x of all("SELECT user_id FROM meet_members WHERE meet_id = ? AND role IN ('leader', 'sub')", m.id)) note(x.user_id, 'meet', `'${m.name}' 모임을 운영진이 닫았어요 · 이유: ${why}`)
  } else if (act === 'handover') {
    const sub = get("SELECT user_id FROM meet_members WHERE meet_id = ? AND role = 'sub' AND status = 'ok' ORDER BY created_at LIMIT 1", m.id)
    if (!sub) fail(400, 'state', '대표를 넘겨받을 부대표가 없어요')
    tx(() => {
      run("UPDATE meet_members SET role = 'member' WHERE meet_id = ? AND role = 'leader'", m.id)
      run("UPDATE meet_members SET role = 'leader' WHERE meet_id = ? AND user_id = ?", m.id, sub.user_id)
    })
    note(sub.user_id, 'meet', `'${m.name}' 대표가 30일 넘게 오지 않아서 이제 내가 대표예요`, `#/meet/${m.id}`)
  } else fail(400, 'action', '무엇을 할지 골라 주세요')
  audit(user.id, `meet-${act}`, `meet:${m.id}`, why)
  return { ok: true }
}, 'staff')
// 소속 (초대 코드)
on('GET', '/api/admin/orgs', () => ({ list: all('SELECT o.*, (SELECT COUNT(*) FROM user_orgs x WHERE x.org_id = o.id) members FROM orgs o ORDER BY o.id DESC').map((o) => ({ id: o.id, name: o.name, code: codeView(o.code), active: !!o.active, members: o.members, createdAt: o.created_at })) }), 'staff')
on('POST', '/api/admin/orgs', ({ user, body: b }) => {
  const name = str(b.name, 24, '소속 이름', 2)
  checked(name)
  run('INSERT INTO orgs(name, code, created_by, created_at) VALUES(?, ?, ?, ?)', name, normCode(newCode()), user.id, now())
  audit(user.id, 'org-new', null, name)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/orgs/:id', ({ user, p, body: b }) => {
  const o = get('SELECT * FROM orgs WHERE id = ?', intId(p.id))
  if (!o) fail(404, 'gone', '없는 소속이에요')
  run('UPDATE orgs SET active = ? WHERE id = ?', b.active ? 1 : 0, o.id)
  loadOrgs()
  audit(user.id, b.active ? 'org-on' : 'org-off', `org:${o.id}`, o.name)
  return { ok: true }
}, 'staff')
// 질문 제안: 날짜에 예약 · 목록에 넣기 · 고르지 않기
on('POST', '/api/admin/questions/suggest/:id', ({ user, p, body: b }) => {
  const s = get("SELECT * FROM qsuggest WHERE id = ? AND status = 'open'", intId(p.id))
  if (!s) fail(404, 'gone', '이미 끝난 제안이에요')
  if (b.action === 'day') {
    if (typeof b.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.day) || b.day < dayOf()) fail(400, 'day', '오늘이나 그 뒤 날짜를 골라 주세요')
    tx(() => {
      run('UPDATE questions SET day = NULL WHERE day = ?', b.day)
      run('INSERT INTO questions(text, day) VALUES(?, ?)', s.text, b.day)
    })
    note(s.user_id, 'hello', `제안한 질문이 ${b.day} 오늘의 질문으로 정해졌어요: "${s.text}"`, '#/answers')
  } else if (b.action === 'pool') {
    run('INSERT INTO questions(text) VALUES(?)', s.text)
    note(s.user_id, 'hello', `제안한 질문을 오늘의 질문 목록에 넣었어요: "${s.text}"`)
  } else if (b.action === 'no') note(s.user_id, 'hello', `제안한 질문을 이번에는 고르지 않았어요: "${s.text}". 다른 질문도 기다릴게요`)
  else fail(400, 'action', '무엇을 할지 골라 주세요')
  run('UPDATE qsuggest SET status = ?, day = ?, handled_by = ?, handled_at = ? WHERE id = ?', b.action, b.action === 'day' ? b.day : null, user.id, now(), s.id)
  audit(user.id, `qsuggest-${b.action}`, `qsuggest:${s.id}`, s.text)
  return { ok: true }
}, 'staff')
// 손님 글쓰기 · 사진 올리기 켜고 끄기 (사진은 운영 책임자만)
on('POST', '/api/admin/toggle', ({ user, body: b }) => {
  if (!['guest_write', 'uploads', 'guest_review', 'youtube'].includes(b.key)) fail(400, 'key', '모르는 설정이에요')
  if (b.key === 'uploads' && user.role !== 'owner') fail(403, 'owner', '사진 올리기는 운영 책임자가 켜고 꺼요')
  if (b.key === 'youtube' && user.role !== 'owner') fail(403, 'owner', '유튜브 플리는 운영 책임자가 켜고 꺼요 (처리방침과 함께 정해요)')
  setting(b.key, b.on ? '1' : '0')
  audit(user.id, 'toggle', b.key, b.on ? '켬' : '끔')
  return { ok: true }
}, 'staff')
// 공부방 유튜브 플리: 운영 책임자가 고쳐요 (라이브 주소는 방송을 새로 열면 바뀌어요 — '재생할 수 없음'이 뜨면 채널의 라이브 탭에서 새 주소로)
//   기본값 = 2026-12-03 에 확인한 공식 채널 라이브: 올린 곳이 저작권자 레이블 채널 · 퍼가기 허락 · 가족 시청 가능 · 지금 방송 중
const YT_DEFAULT = [
  ['rFZHOHl-L8A', '로파이 힙합 · 공부할 때', 'Lofi Girl'],
  ['N0snMcR6aaA', '잔잔한 피아노 · 집중할 때', 'Lofi Girl'],
  ['E2vONfzoyRI', '재즈 로파이', 'Lofi Girl'],
  ['jXAEIWcGXwE', '클래식 · 책 읽을 때', 'Lofi Girl'],
  ['7NOSDKb0HlU', '로파이 힙합 · 공부할 때', 'Chillhop Music'],
  ['5yx6BWlEVcY', '칠홉 라디오 · 재즈 힙합', 'Chillhop Music'],
]
const ytList = () => {
  try {
    const v = JSON.parse(setting('yt_list') || 'null')
    if (Array.isArray(v) && v.length) return v
  } catch {}
  return YT_DEFAULT
}
// 주소에서 영상 번호(11자)만: watch?v= · youtu.be/ · /live/ · /embed/ · /shorts/ · 번호만
const ytIdOf = (s) => (/(?:[?&]v=|youtu\.be\/|\/live\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/.exec(s) || /^([A-Za-z0-9_-]{11})$/.exec(String(s).trim()) || [])[1] || null
on('POST', '/api/admin/ytlist', ({ user, body: b }) => {
  if (user.role !== 'owner') fail(403, 'owner', '유튜브 플리는 운영 책임자가 고쳐요')
  const lines = String(b.text ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
  if (lines.length > 12) fail(400, 'many', '유튜브 플리는 12개까지예요')
  const list = lines.map((l, i) => {
    const [u = '', t = '', c = ''] = l.split('|').map((x) => x.trim())
    const id = ytIdOf(u)
    if (!id) fail(400, 'url', `${i + 1}번째 줄: 유튜브 주소를 알아볼 수 없어요`)
    if (!t || t.length > 30) fail(400, 'title', `${i + 1}번째 줄: 제목은 1~30자예요`)
    if (!c || c.length > 30) fail(400, 'channel', `${i + 1}번째 줄: 채널 이름은 1~30자예요`)
    return [id, t, c]
  })
  setting('yt_list', list.length ? JSON.stringify(list) : '')
  audit(user.id, 'ytlist', '', list.length ? `${list.length}개` : '기본값으로')
  return { ok: true, list: ytList() }
}, 'staff')
// 손님 IP 막기: 1 · 7 · 30일 (영구는 운영 책임자만)
on('POST', '/api/admin/ipban', ({ user, body: b }) => {
  const r = targetRow(b.type, b.id)
  if (!r.ip_tag) fail(404, 'gone', '보관 기간이 지나 IP 꼬리표가 없어요')
  const days = [1, 7, 30].includes(Number(b.days)) ? Number(b.days) : null
  if (!days && user.role !== 'owner') fail(403, 'owner', '영구히 막기는 운영 책임자만 해요')
  const reason = str(b.reason, 60, '이유')
  run('INSERT INTO ipbans(tag, reason, by, created_at, until) VALUES(?, ?, ?, ?, ?) ON CONFLICT(tag) DO UPDATE SET reason = excluded.reason, by = excluded.by, created_at = excluded.created_at, until = excluded.until', r.ip_tag, reason, user.id, now(), days ? now() + days * DAY : null)
  audit(user.id, 'ipban', `${b.type}:${r.id}`, `${days ? `${days}일` : '영구'} · ${reason}`)
  return { ok: true }
}, 'staff')
// 새 사진 훑어보기 · 불법 촬영물 처리(원본 잠그고 글 숨기기)
on('GET', '/api/admin/media', () => ({ list: all('SELECT m.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM media m JOIN users u ON u.id = m.user_id WHERE m.post_id IS NOT NULL ORDER BY m.created_at DESC LIMIT 60').map((m) => ({ id: m.id, postId: m.post_id, locked: !!m.locked, createdAt: m.created_at, author: author(m) })) }), 'staff')
on('POST', '/api/admin/media/:id/lock', ({ user, p }) => {
  const m = get('SELECT * FROM media WHERE id = ?', String(p.id))
  if (!m) fail(404, 'gone', '없는 사진이에요')
  run('UPDATE media SET locked = 1 WHERE id = ?', m.id)
  if (m.post_id) run("UPDATE posts SET hidden = 1, hidden_reason = '불법 촬영물 처리', hidden_by = ? WHERE id = ?", user.id, m.post_id)
  toGuardians('불법 촬영물 처리를 한 사진이 있어요. 운영 책임자가 확인해 주세요.', m.post_id ? `#/admin/target/post/${m.post_id}` : '#/admin')
  audit(user.id, 'media-lock', `media:${m.id}`)
  return { ok: true }
}, 'staff')
// 에듀: 강의자 신청 확인 · 인정 거두기 · 강의 질문 켜고 끄기
on('GET', '/api/admin/edu', () => ({
  apps: all("SELECT l.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus, u.created_at AS ucreated, u.warns FROM lecturers l JOIN users u ON u.id = l.user_id WHERE l.status = 'wait' ORDER BY l.id")
    .map((a) => ({ id: a.id, userId: a.user_id, topic: a.topic, level: a.level, sample: a.sample, createdAt: a.created_at, author: author(a), days: Math.floor((now() - a.ucreated) / DAY), warns: a.warns })),
  lecturers: all("SELECT l.user_id, l.topic, l.decided_at, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM lecturers l JOIN users u ON u.id = l.user_id WHERE l.status = 'ok' ORDER BY l.decided_at DESC")
    .map((x) => ({ userId: x.user_id, topic: x.topic, since: x.decided_at, author: author(x), courses: get('SELECT COUNT(*) n FROM courses WHERE user_id = ? AND deleted = 0', x.user_id).n })),
  askOn: eduQOn(),
}), 'staff')
on('POST', '/api/admin/edu/apps/:id', ({ user, p, body: b }) => {
  const a = get("SELECT * FROM lecturers WHERE id = ? AND status = 'wait'", intId(p.id))
  if (!a) fail(404, 'gone', '이미 끝난 신청이에요')
  if (a.user_id === user.id) fail(403, 'self', '내 신청은 다른 운영진이 확인해요')
  const yes = !!b.ok
  const why = yes ? null : str(b.reason, 100, '이유')
  run('UPDATE lecturers SET status = ?, decided_by = ?, decided_at = ?, note = ? WHERE id = ?', yes ? 'ok' : 'no', user.id, now(), why, a.id)
  note(a.user_id, 'edu', yes ? '강의자가 됐어요 — 이제 에듀에 강의를 쓸 수 있어요. 남의 책이나 유료 강의를 옮기지 않기, 출처 적기를 지켜 주세요.' : `강의자 신청을 이번에는 인정하지 않았어요 · 이유: ${why}. 고쳐서 다시 신청할 수 있어요.`, yes ? '#/lecture' : '#/lecture/apply')
  audit(user.id, yes ? 'edu-ok' : 'edu-no', `user:${a.user_id}`, yes ? a.topic : why)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/edu/revoke', ({ user, body: b }) => {
  const uid = intId(b.userId)
  const why = str(b.reason, 100, '이유')
  if (!isLecturer(uid)) fail(404, 'gone', '강의자가 아니에요')
  run("UPDATE lecturers SET status = 'off', note = ?, decided_by = ?, decided_at = ? WHERE user_id = ? AND status = 'ok'", why, user.id, now(), uid)
  note(uid, 'edu', `강의자 인정을 거뒀어요 · 이유: ${why}. 이미 올린 강의는 운영진이 살펴보고, 새 강의는 쓸 수 없어요.`)
  audit(user.id, 'edu-off', `user:${uid}`, why)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/edu/questions', ({ user, body: b }) => {
  setting('edu_q', b.on ? '1' : '0')
  audit(user.id, 'eduq', null, b.on ? '켬' : '끔')
  return { askOn: eduQOn() }
}, 'staff')
on('GET', '/api/admin/audit', () => ({ list: all('SELECT a.*, u.kind, u.animal, u.mod, u.rank FROM audit a LEFT JOIN users u ON u.id = a.staff_id ORDER BY a.id DESC LIMIT 200').map((a) => ({ id: a.id, action: a.action, target: a.target, reason: a.reason, createdAt: a.created_at, by: a.kind ? tagName(a) : '시스템' })) }), 'staff')
on('GET', '/api/admin/questions', () => {
  const today = dayOf()
  return { days: Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((d) => ({ day: d, ...questionOf(d), fixed: !!get('SELECT 1 FROM questions WHERE day = ?', d) })), pool: all('SELECT id, text FROM questions WHERE day IS NULL ORDER BY id'), suggestions: all("SELECT s.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM qsuggest s JOIN users u ON u.id = s.user_id WHERE s.status = 'open' ORDER BY s.id").map((s) => ({ id: s.id, text: s.text, createdAt: s.created_at, author: author(s) })) }
}, 'staff')
on('POST', '/api/admin/questions', ({ user, body: b }) => {
  if (typeof b.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.day) || b.day < dayOf()) fail(400, 'day', '오늘이나 그 뒤 날짜를 골라 주세요')
  const text = b.id ? null : str(b.text, 60, '질문')
  tx(() => {
    run('UPDATE questions SET day = NULL WHERE day = ?', b.day)
    if (b.id) run('UPDATE questions SET day = ? WHERE id = ?', b.day, intId(b.id))
    else run('INSERT INTO questions(text, day) VALUES(?, ?)', text, b.day)
  })
  audit(user.id, 'question', b.day, text || `#${b.id}`)
  return { ok: true }
}, 'staff')
// 공지: 5개까지 함께 걸어 화면에서 돌려 보여요 · 올리는 때 · 내리는 때를 정할 수 있어요 (한국 시각 · 비우면 바로 · 계속)
const kstTime = (v) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(v || '')) ? Date.parse(`${v}:00+09:00`) || null : null)
on('GET', '/api/admin/notices', () => ({ list: all('SELECT id, text, title, body, popup, images, starts_at AS startsAt, ends_at AS endsAt, created_at AS createdAt FROM notices WHERE active = 1 ORDER BY id DESC').map((n) => ({ ...n, images: n.images ? JSON.parse(n.images) : [] })) }), 'staff')
on('POST', '/api/admin/notice', ({ user, body: b }) => {
  const text = str(b.text, 120, '공지')
  const title = memo(b.title, 30) // 공지 쪽 · 팝업의 제목 (비우면 '공지')
  const body = tidy(b.body).trim().slice(0, 2000) || null // 자세한 내용: 마크다운 (공지 쪽 · 팝업에서 보여요)
  const imgs = Array.isArray(b.images) ? [...new Set(b.images)] : []
  if (imgs.length > 4) fail(400, 'many', '사진은 공지 하나에 4장까지예요')
  for (const m of imgs) if (typeof m !== 'string' || !/^[0-9a-f]{24}$/.test(m) || !get('SELECT 1 FROM media WHERE id = ? AND user_id = ? AND notice_id = 0 AND locked = 0', m, user.id)) fail(400, 'media', '사진을 다시 올려 주세요')
  const from = kstTime(b.from)
  const until = kstTime(b.until)
  if (until && until <= Math.max(from || 0, now())) fail(400, 'until', '내리는 때는 올리는 때 · 지금보다 뒤여야 해요')
  if (get('SELECT COUNT(*) n FROM notices WHERE active = 1').n >= 5) fail(400, 'many', '공지는 5개까지 함께 걸어요. 지난 공지를 내려 주세요')
  const nid = run('INSERT INTO notices(text, title, body, popup, created_at, starts_at, ends_at, images) VALUES(?, ?, ?, ?, ?, ?, ?, ?)', text, title, body, b.popup ? 1 : 0, now(), from, until, imgs.length ? JSON.stringify(imgs) : null).lastInsertRowid
  imgs.forEach((m, i) => run('UPDATE media SET notice_id = ?, alt = ? WHERE id = ?', nid, memo(Array.isArray(b.alts) ? b.alts[i] : null, 60), m))
  audit(user.id, 'notice', null, `${b.popup ? '[팝업] ' : ''}${text}`)
  return { ok: true }
}, 'staff')
on('DELETE', '/api/admin/notice/:id', ({ user, p }) => {
  run('UPDATE notices SET active = 0 WHERE id = ?', intId(p.id))
  audit(user.id, 'notice-off', `notice:${intId(p.id)}`)
  return { ok: true }
}, 'staff')
on('DELETE', '/api/admin/notice', ({ user }) => {
  run('UPDATE notices SET active = 0')
  audit(user.id, 'notice-off', null)
  return { ok: true }
}, 'staff')
// 시즌: 고쳐도 시작한 날은 그대로 (모두 합친 시간이 이어져요) · 새로 세려면 끝낸 뒤 다시 열어요
on('POST', '/api/admin/season', ({ user, body: b }) => {
  const name = str(b.name, 12, '시즌 이름')
  const today = dayOf()
  if (typeof b.until !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.until) || b.until < today || b.until > addDays(today, 366)) fail(400, 'until', '오늘부터 1년 안의 날짜를 골라 주세요') // 배열(['2026-12-11'])이 시즌 설정에 그대로 저장되던 것 (12-04)
  const goal = Number(b.goal)
  if (!Number.isInteger(goal) || goal < 1 || goal > 100000) fail(400, 'goal', '목표는 1~100,000시간 사이로 정해 주세요')
  const old = seasonOut()
  setting('season', JSON.stringify({ name, from: old ? old.from : today, until: b.until, goal }))
  audit(user.id, 'season', b.until, `${name} · ${goal}시간`)
  return { ok: true, season: seasonOut() }
}, 'staff')
on('DELETE', '/api/admin/season', ({ user }) => {
  MORE2.archiveSeason()
  setting('season', 'null')
  audit(user.id, 'season-off', null)
  return { ok: true }
}, 'staff')
// 이용약관 · 개인정보 처리방침 주소 (운영 책임자만): 비우면 .env 값, 그것도 없으면 사이트 안 예시본
on('POST', '/api/admin/docs', ({ user, body: b }) => {
  const v = {}
  for (const k of ['terms', 'privacy']) {
    const s = String(b[k] ?? '').trim()
    if (s && !outUrl(s)) fail(400, 'url', 'http:// 나 https:// 로 시작하는 200자 안의 주소를 넣어 주세요')
    v[k] = outUrl(s)
  }
  setting('terms_url', v.terms)
  setting('privacy_url', v.privacy)
  audit(user.id, 'docs', null, `이용약관 ${v.terms || '기본'} · 처리방침 ${v.privacy || '기본'}`)
  return { ok: true, termsUrl: docUrl('terms'), privacyUrl: docUrl('privacy') }
}, 'owner')
on('GET', '/api/admin/system', () => ({
  version: VERSION, node: process.version, upSince: BOOT, dbBytes: statSync(join(DATA, 'moyeobom.db')).size,
  backups: backupFiles().reverse().map((f) => ({ name: f, bytes: statSync(join(DATA, 'backups', f)).size, locked: f.endsWith('.enc') })),
  checks: [
    ['운영 책임자 이름 (OPERATOR_NAME)', !!CFG.operator],
    ['청소년 보호 담당 (GUARDIAN_NAME)', !!CFG.guardian],
    ['IP 열쇠를 .env 에 따로 둠 (IP_KEY)', !!env.IP_KEY],
    ['프록시 뒤 진짜 IP 받기 (TRUST_PROXY)', TRUST_PROXY],
    ['바깥 주소 · 링크 미리보기 그림 주소 (SITE_URL)', !!SITE_URL],
    ['운영 책임자 계정 (OWNER_LOGIN)', !!env.OWNER_LOGIN],
    ['저작권 신고 받는 곳 (COPYRIGHT_CONTACT)', !!CFG.copyright],
    ['이용약관 주소 (운영실 · TERMS_URL) · 없으면 예시본', !!docUrl('terms')],
    ['개인정보 처리방침 주소 (운영실 · PRIVACY_URL) · 없으면 예시본', !!docUrl('privacy')],
    ['운영실 2단계 확인 (STAFF_2FA)', MFA_ON],
    ['백업 잠그기 (BACKUP_KEY · 없으면 IP_KEY)', !!BKEY],
    ['백업을 다른 곳에도 한 벌 (BACKUP_COPY_DIR)', !!env.BACKUP_COPY_DIR],
  ],
  signupOpen: signupOpen(),
  tags: tagUse(),
  toggles: { guestWrite: setting('guest_write') !== '0', uploads: setting('uploads') === '1', guestReview: setting('guest_review') === '1', youtube: setting('youtube') !== '0' },
  ytText: ytList().map(([id, t, c]) => `https://youtu.be/${id} | ${t} | ${c}`).join('\n'),
  docs: { terms: outUrl(setting('terms_url')), privacy: outUrl(setting('privacy_url')), envTerms: outUrl(env.TERMS_URL), envPrivacy: outUrl(env.PRIVACY_URL) },
  staff: all("SELECT id, kind, animal, mod, rank, role, guardian, totp_on, seen_at FROM users WHERE role IN ('staff', 'owner') AND status = 'ok' ORDER BY role DESC, id").map((u) => ({ id: u.id, name: tagName(u), role: u.role, guardian: !!u.guardian, kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank, mfa: !!u.totp_on, seenAt: u.seen_at })),
}), 'staff')
// 운영 통계 CSV: 지난 30일 날마다 모두 합친 수만 (이름 · 아이디 · IP 없음) · 내려받으면 기록에 남아요
on('GET', '/api/admin/stats.csv', ({ user, res }) => {
  const today = dayOf()
  const rows = [['날짜', '새 회원', '글', '댓글', '오늘의 질문 답', '공부 시간(분)', '들어온 신고', '처리한 신고']]
  const n = (sql, ...x) => get(sql, ...x).n
  for (let i = 29; i >= 0; i--) {
    const d = addDays(today, -i)
    const a = dayStart(d)
    const z = Math.min(dayStart(addDays(d, 1)), now())
    rows.push([d,
      n("SELECT COUNT(*) n FROM users WHERE created_at >= ? AND created_at < ? AND role <> 'guest'", a, z),
      n('SELECT COUNT(*) n FROM posts WHERE created_at >= ? AND created_at < ?', a, z),
      n('SELECT COUNT(*) n FROM comments WHERE created_at >= ? AND created_at < ?', a, z),
      n('SELECT COUNT(*) n FROM answers WHERE day = ?', d),
      Math.round((get('SELECT SUM(MAX(0, MIN(COALESCE(ended_at, ping_at + ?), ?) - MAX(started_at, ?))) s FROM study WHERE started_at < ? AND COALESCE(ended_at, ping_at + ?) > ?', STALE, z, a, z, STALE, a).s || 0) / 60_000),
      n('SELECT COUNT(*) n FROM reports WHERE created_at >= ? AND created_at < ?', a, z),
      n('SELECT COUNT(*) n FROM reports WHERE handled_at >= ? AND handled_at < ?', a, z),
    ])
  }
  audit(user.id, 'stats-csv', null)
  res.writeHead(200, { ...SEC, 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="moyeobom-stats-${today}.csv"` })
  res.end(`\uFEFF${rows.map((r) => r.join(',')).join('\r\n')}`)
  return { __raw: true }
}, 'staff')
on('POST', '/api/admin/backup', ({ user }) => {
  const f = backup(true)
  audit(user.id, 'backup', f)
  return { name: f }
}, 'owner')
// 백업 내려받기 (운영 책임자만 · 기록에 남아요) · 잠근 파일은 scripts/restore.mjs 로 풀어요
on('GET', '/api/admin/backups/:name', ({ user, p, res }) => {
  const f = backupFiles().find((x) => x === p.name) || fail(404, 'nf', '없는 백업이에요')
  audit(user.id, 'backup-get', f)
  res.writeHead(200, { ...SEC, 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${f}"` })
  pipeFile(join(DATA, 'backups', f), res)
  return { __raw: true }
}, 'owner')

// ── 백업 · 정리 (보관 기간이 지나면 사람이 손대지 않아도 지워요) ──
// ── 욕설 · 비속어 사전: 켜고 끄기 · 더할 낱말 · 가리지 않을 말 · 문장으로 시험해 보기 ──
on('GET', '/api/admin/prof', () => ({ on: profOn(), counts: PROF.counts, skip: jsonList('prof_skip'), extra: jsonList('prof_extra'), waiting: get("SELECT COUNT(*) n FROM reports WHERE status = 'open' AND reporter IS NULL AND memo LIKE '비속어 사전%'").n }), 'staff')
on('POST', '/api/admin/prof', ({ user, body: b }) => {
  const list = (v, name) => {
    const a = [...new Set((Array.isArray(v) ? v : []).map((x) => tidy(x).replace(/\s+/g, ' ').trim()).filter(Boolean))]
    if (a.length > 200 || a.some((x) => x.length > 20)) fail(400, 'list', `${name}은 200개까지 · 하나에 20자까지예요`)
    return a
  }
  const skip = list(b.skip, '가리지 않을 말')
  const extra = list(b.extra, '더할 낱말')
  if (extra.some((x) => x.replace(/\s/g, '').length < 2)) fail(400, 'short', '더할 낱말은 두 글자부터예요')
  setting('prof_on', b.on === false ? '0' : '1')
  setting('prof_skip', JSON.stringify(skip))
  setting('prof_extra', JSON.stringify(extra))
  PROF = makeProf({ skip, extra })
  profRecheck()
  audit(user.id, 'prof', null, `${b.on === false ? '끔' : '켬'} · 더한 낱말 ${extra.length} · 가리지 않을 말 ${skip.length}`)
  return { ok: true }
}, 'staff')
on('POST', '/api/admin/prof/test', ({ body: b }) => {
  const m = PROF.mask(tidy(b.text).slice(0, 500))
  return { masked: m.text, words: m.words }
}, 'staff')
// ── 회원이 여는 공부방: 만들기 · 초대 코드로 들어가기 · 닫기 · 나가기 · 운영실 ──
on('POST', '/api/study/rooms', ({ user, body: b }) => {
  canWrite(user)
  const name = str(b.name, 16, '방 이름', 2)
  const intro = tidy(b.intro).replace(/\s+/g, ' ').trim().slice(0, 40)
  checked(name, intro)
  cleanName(name, intro)
  const priv = b.private ? 1 : 0
  if (Object.values(ROOMS).includes(name)) fail(409, 'dup', '같은 이름의 방이 있어요')
  if (get('SELECT COUNT(*) n FROM study_rooms WHERE owner_id = ? AND closed = 0', user.id).n >= 2) fail(400, 'many', '내가 연 방은 2개까지예요. 안 쓰는 방을 닫아 주세요')
  if (!priv && get('SELECT 1 FROM study_rooms WHERE name = ? AND closed = 0 AND private = 0', name)) fail(409, 'dup', '같은 이름의 방이 열려 있어요')
  if (!priv && get('SELECT COUNT(*) n FROM study_rooms WHERE closed = 0 AND private = 0').n >= 50) fail(400, 'full', '열린 방이 너무 많아요. 이미 열린 방에 들어가 봐요')
  limit(`room:${user.id}`, 3, DAY, '방은 하루에 세 개까지 열 수 있어요')
  let code = null
  while (priv && (!code || get('SELECT 1 FROM study_rooms WHERE code = ? AND closed = 0', code))) code = newCode().slice(0, 9)
  const id = run('INSERT INTO study_rooms(name, intro, private, code, owner_id, created_at, last_at) VALUES(?, ?, ?, ?, ?, ?, ?)', name, intro, priv, code, user.id, now(), now()).lastInsertRowid
  return { id: `r${id}`, code, study: studyOf(user) }
}, 'user')
on('POST', '/api/study/rooms/join', ({ user, body: b }) => {
  limit(`rjoin:${user.id}`, 10, 600_000, '초대 코드를 너무 많이 넣었어요. 잠시 뒤에 다시 해 주세요')
  const code = normCode(b.code)
  const r = code.length === 8 ? all('SELECT * FROM study_rooms WHERE closed = 0 AND private = 1').find((x) => normCode(x.code) === code) : null
  // 방을 연 사람이 나를 안 보기로 했으면 없는 코드처럼 답해요
  if (!r || get('SELECT 1 FROM blocks WHERE user_id = ? AND blocked = ?', r.owner_id, user.id)) fail(404, 'code', '초대 코드가 맞지 않아요')
  if (r.owner_id !== user.id && !get('SELECT 1 FROM study_room_members WHERE room_id = ? AND user_id = ?', r.id, user.id)) {
    if (get('SELECT COUNT(*) n FROM study_room_members WHERE room_id = ?', r.id).n >= 30) fail(400, 'full', '이 방은 30명까지 들어올 수 있어요')
    run('INSERT INTO study_room_members(room_id, user_id, joined_at) VALUES(?, ?, ?)', r.id, user.id, now())
  }
  return { id: `r${r.id}`, name: r.name, study: studyOf(user) }
}, 'user')
const shutRoom = (r) => {
  run('UPDATE study_rooms SET closed = 1 WHERE id = ?', r.id)
  run('UPDATE study SET ended_at = MAX(started_at, MIN(?, ping_at + ?)) WHERE room = ? AND ended_at IS NULL', now(), STALE, `r${r.id}`)
}
on('POST', '/api/study/rooms/:id/close', ({ user, p }) => {
  const r = get('SELECT * FROM study_rooms WHERE id = ? AND closed = 0', intId(p.id))
  if (!r || r.owner_id !== user.id) fail(404, 'room', '내가 연 방만 닫을 수 있어요')
  shutRoom(r)
  return { ok: true, study: studyOf(user) }
}, 'user')
on('POST', '/api/study/rooms/:id/leave', ({ user, p }) => {
  const id = intId(p.id)
  run('DELETE FROM study_room_members WHERE room_id = ? AND user_id = ?', id, user.id)
  run('UPDATE study SET ended_at = MAX(started_at, MIN(?, ping_at + ?)) WHERE room = ? AND user_id = ? AND ended_at IS NULL', now(), STALE, `r${id}`, user.id)
  return { ok: true, study: studyOf(user) }
}, 'user')
on('GET', '/api/admin/rooms', () => {
  const t = now()
  return { list: all('SELECT r.*, r.owner_id AS user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM study_rooms r JOIN users u ON u.id = r.owner_id WHERE r.closed = 0 ORDER BY r.last_at DESC LIMIT 200').map((r) => ({
    id: r.id, name: r.name, intro: r.intro, private: !!r.private, owner: author(r), createdAt: r.created_at, lastAt: r.last_at,
    members: r.private ? get('SELECT COUNT(*) n FROM study_room_members WHERE room_id = ?', r.id).n + 1 : null,
    now: get('SELECT COUNT(DISTINCT user_id) n FROM study WHERE room = ? AND ended_at IS NULL AND ping_at > ?', `r${r.id}`, t - STALE).n,
  })) }
}, 'staff')
on('POST', '/api/admin/rooms/:id/close', ({ user, p, body: b }) => {
  const r = get('SELECT * FROM study_rooms WHERE id = ? AND closed = 0', intId(p.id))
  if (!r) fail(404, 'room', '없는 방이에요')
  const why = str(b.reason, 100, '이유')
  shutRoom(r)
  audit(user.id, 'room-close', `room:${r.id}`, `${r.name} · ${why}`)
  note(r.owner_id, 'mod', `내가 연 공부방 '${r.name}'을 운영진이 닫았어요 · 이유: ${why}`, '#/rooms')
  return { ok: true }
}, 'staff')
on('POST', '/api/lecturer/name', ({ user, body: b }) => {
  if (!isLecturer(user.id)) fail(403, 'lecturer', '강의자만 정할 수 있어요')
  if (b.on && ageOf(user.birth) < 19) fail(403, 'adult', '실명 보이기는 만 19세 이상 강의자만 켤 수 있어요')
  if (b.on && !user.name_enc) fail(400, 'name', '저장된 실명이 없어서 켤 수 없어요')
  run('UPDATE users SET edu_name = ? WHERE id = ?', b.on ? 1 : 0, user.id)
  return { me: meOut({ ...user, edu_name: b.on ? 1 : 0 }) }
}, 'user')
// 여섯째 묶음에서 더한 길 (lib/more.mjs): 공지 모아 보기 · 특별 게시판 · 공부 목표 · 플래너 · 시험 범위 · 통계 · 내 댓글 · 내 답 · 내 일정 · 내 신고 · 한 달 돌아보기 · 운영실 한눈에
installMore({ on, get, all, run, fail, str, intId, limit, now, audit, dayOf, dayStart, addDays, DAY, STALE, tagName, author, realDay, SUBJECTS, KO, TABLE, studyOf, overlap, minsOn, BASE_TOPICS, boardOpen, dropBoards: () => (boardCache.at = 0), kstTime, questionOf, badgesOf, meetRole, pinnedOf, ageOf, liveCount, seasonOut, dbBytes: () => statSync(join(DATA, 'moyeobom.db')).size, checked })
const BOOT = now()
const MORE2 = installMore2({ on, get, all, run, fail, str, intId, limit, now, note, audit, toStaff, dayOf, dayStart, addDays, DAY, STALE, tagName, author, eduAuthor, realDay, SUBJECTS, KO, prof: () => PROF, profOn, meetRole, meetSee, staffLike, tidy, memo, kstTime, newCode, checkPass, TOTPBOX, newTotpSecret, totp, sha, normCode, setting, VERSION, boot: () => BOOT, closeReports, hideTarget, origOf, PROF_TB, meOut, pwTry, canWrite, checked, userFromId, seasonOut, studyOf })
const MORE3 = installMore3({ on, get, all, run, fail, str, intId, limit, now, note, audit, dayOf, dayStart, addDays, DAY, STALE, tagName, author, SUBJECTS, KO, prof: () => PROF, tidy, setting, studyOf, checked, userFromId, meetRole, meetSee })
// 운영실 실시간 현황 · 위험 신호 · 비상 스위치 (lib/ops.mjs · lib/live.mjs) — backupFiles 는 아래에서 정해져서 부를 때 찾아요
const OPS = installOps({ on, get, all, fail, now, audit, setting, tagName, liveCount, dbBytes: () => statSync(join(DATA, 'moyeobom.db')).size, backupFiles: () => backupFiles(), DATA, DAY, dayOf, conns: () => new Promise((ok) => server.getConnections((e, n) => ok(e ? null : n))), guestId: () => GUEST_ID, ageBand, intId })
opsHook = OPS
profRecheck()
const BK = join(DATA, 'backups')
const BACKUP_RE = /^moyeobom-[\d-]+\.db(\.enc)?$/
const backupFiles = (dir = BK) => readdirSync(dir).filter((f) => BACKUP_RE.test(f)).sort()
const prune = (dir) => {
  const files = backupFiles(dir)
  for (const f of files.slice(0, Math.max(0, files.length - BACKUP_KEEP))) unlinkSync(join(dir, f))
}
const sealInto = (raw, file) => {
  sealFile(BKEY, raw, file)
  unlinkSync(raw)
}
// 예전에 잠그지 않고 남긴 백업은 열쇠가 생기면 잠가 둬요
if (BKEY) for (const f of readdirSync(BK).filter((x) => /^moyeobom-[\d-]+\.db$/.test(x))) sealInto(join(BK, f), join(BK, `${f}.enc`))
function backup(force = false) {
  const base = `moyeobom-${dayOf()}${force ? `-${String(Date.now()).slice(-6)}` : ''}.db`
  const name = BKEY ? `${base}.enc` : base
  const file = join(BK, name)
  if (!existsSync(file)) {
    const raw = join(BK, `${base}.tmp`)
    if (existsSync(raw)) unlinkSync(raw)
    run('PRAGMA wal_checkpoint(TRUNCATE)')
    run(`VACUUM INTO '${raw.replaceAll("'", "''")}'`)
    if (BKEY) sealInto(raw, file)
    else renameSync(raw, file)
    // 다른 디스크 · 폴더에 한 벌 더 (집 서버 디스크가 고장 나도 남게)
    if (env.BACKUP_COPY_DIR) {
      try {
        mkdirSync(env.BACKUP_COPY_DIR, { recursive: true })
        copyFileSync(file, join(env.BACKUP_COPY_DIR, name))
        prune(env.BACKUP_COPY_DIR)
      } catch (e) {
        console.error('[모여봄] 백업을 BACKUP_COPY_DIR 에 두지 못했어요:', e.message)
      }
    }
  }
  prune(BK)
  return name
}
function sweep() {
  const t = now()
  try { MORE2.sweepMore(); MORE3.sweep3() } catch (e) { console.error('[sweepMore]', e) }
  try {
    for (const tb of ['posts', 'comments', 'answers', 'lqs']) run(`UPDATE ${tb} SET ip_enc = NULL, ip_tag = NULL WHERE ip_enc IS NOT NULL AND created_at < ?`, t - 90 * DAY)
    run('DELETE FROM sessions WHERE seen_at < ?', t - SESSION_MS)
    run('DELETE FROM notes WHERE created_at < ?', t - 90 * DAY)
    for (const [tb, col] of [['reports', 'created_at'], ['audit', 'created_at'], ['messages', 'created_at'], ['actions', 'created_at'], ['ipreq', 'created_at'], ['appeals', 'created_at'], ['study', 'started_at']]) run(`DELETE FROM ${tb} WHERE ${col} < ?`, t - 365 * DAY)
    run('DELETE FROM todos WHERE day < ?', addDays(dayOf(t), -365))
    run('DELETE FROM lawreq WHERE closed_at < ?', t - 7 * 365 * DAY)
    // 90일 넘게 들어오지 않은 운영진(운영 책임자 빼고)은 회원으로 돌려요 · 다시 맡으려면 운영 책임자가 정해요
    for (const u of all("SELECT id FROM users WHERE role = 'staff' AND status = 'ok' AND IFNULL(seen_at, created_at) < ?", t - 90 * DAY)) {
      run("UPDATE users SET role = 'member', guardian = 0 WHERE id = ?", u.id)
      run('UPDATE sessions SET mfa_at = NULL WHERE user_id = ?', u.id)
      audit(null, 'role', `user:${u.id}`, '90일 동안 들어오지 않아 운영진을 쉬게 했어요 (저절로)')
      note(u.id, 'staff', '90일 동안 들어오지 않아서 운영진 권한을 잠시 내려놨어요. 다시 맡으려면 운영 책임자에게 말해 주세요.')
    }
    run('UPDATE study SET ended_at = ping_at + ? WHERE ended_at IS NULL AND ping_at < ?', STALE, t - STALE)
    for (const u of all("SELECT id FROM users WHERE status = 'suspended' AND until < ?", t)) {
      run("UPDATE users SET status = 'ok', until = NULL, reason = NULL WHERE id = ?", u.id)
      note(u.id, 'mod', '쉬는 기간이 끝났어요. 다시 글 · 댓글을 쓸 수 있어요.')
    }
    // 대상이 없어진 열린 신고(예전 '모두 지우고 떠나기'가 줄째 지운 글 등)는 닫아요 — 운영실에서 열 수도 닫을 수도 없이 쌓이고, 담당 어른 알림만 가던 것 (12-04)
    for (const [type, tb] of Object.entries(TABLE)) run(`UPDATE reports SET status = 'dismissed', result = 'gone', handled_at = ? WHERE type = ? AND status = 'open' AND target NOT IN (SELECT id FROM ${tb})`, t, type)
    // 48시간 넘게 처리하지 못한 신고는 담당 어른에게 한 번 알려요
    for (const r of all("SELECT DISTINCT type, target FROM reports WHERE status = 'open' AND escalated = 0 AND created_at < ?", t - 2 * DAY)) {
      run("UPDATE reports SET escalated = 1 WHERE type = ? AND target = ? AND status = 'open'", r.type, r.target)
      toGuardians('48시간 넘게 처리하지 못한 신고가 있어요.', `#/admin/target/${r.type}/${r.target}`)
    }
    for (const x of all('SELECT id FROM media WHERE post_id IS NULL AND IFNULL(notice_id, 0) = 0 AND created_at < ?', t - DAY)) dropFile(x.id)
    run('DELETE FROM media WHERE post_id IS NULL AND IFNULL(notice_id, 0) = 0 AND created_at < ?', t - DAY)
    run("DELETE FROM chats WHERE created_at < ? AND id NOT IN (SELECT target FROM reports WHERE type = 'chat')", t - 7 * DAY)
    run('DELETE FROM chats WHERE created_at < ?', t - 365 * DAY)
    run('DELETE FROM ipbans WHERE until IS NOT NULL AND until < ?', t)
    run('DELETE FROM cheers WHERE created_at < ?', t - DAY)
    run('DELETE FROM meet_events WHERE day < ?', addDays(dayOf(t), -30))
    run('DELETE FROM staff_notes WHERE created_at < ?', t - 365 * DAY)
    run('DELETE FROM reflections WHERE day < ?', addDays(dayOf(t), -365))
    run('UPDATE notices SET active = 0 WHERE active = 1 AND ends_at IS NOT NULL AND ends_at < ?', t)
    // 지운 글에 달려 있던 것: 댓글은 내용을 비우고(신고된 댓글은 신고 기록과 함께 1년 안에), 투표 · 저장은 함께 지워요 (처리방침 '글을 지우면 그 글의 댓글 · 투표도 함께')
    run("UPDATE comments SET deleted = 1, body = '', guest_pw = NULL WHERE deleted = 0 AND post_id IN (SELECT id FROM posts WHERE deleted = 1) AND id NOT IN (SELECT target FROM reports WHERE type = 'comment')")
    for (const tb of ['votes', 'polls', 'saves']) run(`DELETE FROM ${tb} WHERE post_id IN (SELECT id FROM posts WHERE deleted = 1)`)
    // 지워진 글 · 댓글 · 답에 붙은 공감 스티커는 함께 지워요 ('받은 스티커' 수에 지운 글이 남지 않게)
    for (const [type, tb] of [['post', 'posts'], ['comment', 'comments'], ['answer', 'answers']]) run(`DELETE FROM reactions WHERE type = ? AND target NOT IN (SELECT id FROM ${tb} WHERE deleted = 0)`, type)
    run("DELETE FROM reactions WHERE type NOT IN ('post', 'comment', 'answer')")
    run("DELETE FROM edits WHERE (type = 'post' AND target NOT IN (SELECT id FROM posts WHERE deleted = 0)) OR (type = 'comment' AND target NOT IN (SELECT id FROM comments WHERE deleted = 0))") // 지운 것 · 없어진 것 모두 (12-04)
    backup()
  } catch (e) {
    console.error('[모여봄] 정리하다 문제가 생겼어요:', e.message)
  }
}
sweep()
setInterval(sweep, 10 * 60_000).unref()

// ════════════════════════ 서버 ════════════════════════
const SEC = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  // frame-src: 공부방 '유튜브 플리'만 (회원이 직접 누를 때 youtube-nocookie 플레이어 하나 · 운영 책임자가 끌 수 있어요)
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; manifest-src 'self'; frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  'X-Robots-Tag': 'noindex, nofollow',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8' }
const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { ...SEC, ...headers })
  res.end(body)
}
// 글자로 된 응답은 눌러서 보내요 (휴대폰 데이터 · 느린 와이파이에서 첫 화면이 4분의 1 크기로)
const wantsGzip = (req) => /\bgzip\b/.test(String(req?.headers['accept-encoding'] || ''))
const GZ = new Map() // 정적 파일: 경로 → { tag, buf } · 파일이 바뀌면(tag 가 달라지면) 다시 눌러요
const json = (res, status, obj, headers = {}) => {
  let body = JSON.stringify(obj)
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }
  if (body.length > 1400 && wantsGzip(res.req)) {
    body = gzipSync(body)
    h['Content-Encoding'] = 'gzip'
    h.Vary = 'Accept-Encoding'
  }
  send(res, status, body, h)
}
function readBody(req) {
  return new Promise((ok, no) => {
    let size = 0
    const parts = []
    req.on('data', (c) => {
      size += c.length
      if (size > 65_536) {
        no(new Fail(413, 'big', '보낸 내용이 너무 커요'))
        drain(req)
      } else parts.push(c)
    })
    req.on('end', () => {
      if (!size) return ok({})
      try {
        // 글자 자리에 '글자로 바꿀 수 없는 객체'({ toString: 1 })를 보내 서버 오류를 내는 것을 받는 문에서 막아요
        const v = JSON.parse(Buffer.concat(parts).toString('utf8'), (k, x) => (k === 'toString' || k === 'valueOf' || k === '__proto__' ? undefined : x))
        ok(v && typeof v === 'object' ? v : {})
      } catch {
        no(new Fail(400, 'json', '잘못된 요청이에요'))
      }
    })
    req.on('error', no)
  })
}
async function api(req, res, url, path) {
  const m = req.method
  // 다른 사이트가 몰래 보내는 요청 막기: 우리 화면만 붙이는 머리글을 확인해요
  if (m !== 'GET' && req.headers['x-moyeobom'] !== '1') fail(403, 'csrf', '잘못된 요청이에요')
  for (const r of routes) {
    if (r.method !== m) continue
    const mm = r.re.exec(path)
    if (!mm) continue
    const user = userFrom(req)
    // 바꾸는 요청은 사람마다(손님은 주소마다) 1분에 600번까지: 길마다 둔 제한이 빠진 곳이 있어도 쏟아붓지 못하게
    if (m !== 'GET') limit(`w:${user ? `u${user.id}` : clientIp(req)}`, 600, 60_000)
    // 'reader': 누구나 로그인 없이 읽어요 (손님은 읽기만 · 속도 제한 · 아무것도 저장하지 않아요)
    if (r.who === 'reader' && !user) limit(`read:${clientIp(req)}`, 1200, 60_000) // 한 와이파이(학교 · 수련관) 뒤 손님 40명이 1분 읽어도 막히지 않게 (240 이었을 때 25% 가 막혔어요)
    else if (r.who && !user) fail(401, 'login', '로그인이 필요해요')
    if ((r.who === 'staff' || r.who === 'owner') && !staffLike(user)) fail(403, 'staff', ['staff', 'owner'].includes(user.role) ? '쉬는 동안에는 운영실을 쓸 수 없어요' : '운영진만 할 수 있어요')
    if (r.who === 'owner' && user.role !== 'owner') fail(403, 'owner', '운영 책임자만 할 수 있어요')
    // 운영실 2단계 확인: 운영진 길(staff · owner)은 이 기기에서 12시간 안에 OTP 6자리를 넣었어야 해요
    if (MFA_ON && (r.who === 'staff' || r.who === 'owner') && !(user._mfa > now() - MFA_MS)) fail(403, 'mfa', '운영실에 들어가려면 2단계 확인이 필요해요', { mfa: user.totp_on ? 'check' : 'setup' })
    OPS.gate(m, path, staffLike(user)) // 비상 스위치: 글쓰기 · 가입을 잠시 멈춘 동안 (운영진은 그대로)
    // 같은 표(x-idem)로 다시 온 쓰기: 끝난 것은 처음 대답을 그대로 · 아직 하는 중이면 기다려 달라고 (두 번 올라가지 않게)
    const idem = m !== 'GET' && !r.raw && /^[\w-]{8,64}$/.test(req.headers['x-idem'] || '') ? `${user ? `u${user.id}` : clientIp(req)}|${req.headers['x-idem']}` : ''
    if (idem) {
      const hit = IDEM.get(idem)
      if (hit?.out) return json(res, hit.status, hit.out, { ...hit.headers, 'X-Idem-Replay': '1' })
      if (hit) fail(409, 'busy', '조금 전에 보낸 것을 아직 처리하고 있어요. 잠시 뒤에 확인해 주세요')
      IDEM.set(idem, { at: now() })
      if (IDEM.size > 10_000) for (const k of IDEM.keys()) if (IDEM.size > 8_000) IDEM.delete(k); else break // 많아지면 오래된 것부터
    }
    try {
      const body = m === 'GET' ? {} : r.raw ? await readRaw(req, 4_500_000) : await readBody(req)
      const ctx = { req, res, url, body, user, p: mm.groups || {}, ip: clientIp(req), q: Object.fromEntries(url.searchParams), headers: {} }
      const t0 = now()
      const out = await r.fn(ctx)
      if (m !== 'GET' && /^\/api\/(posts|comments|answers|guest|study\/room)\b/.test(path)) profScan(t0) // 새로 쓰거나 고친 글에서 욕설 · 비속어 찾기
      if (out?.__raw) {
        if (idem) IDEM.delete(idem)
        return
      }
      if (idem) IDEM.set(idem, { at: now(), status: 200, out: out ?? { ok: true }, headers: ctx.headers })
      return json(res, 200, out ?? { ok: true }, ctx.headers)
    } catch (e) {
      // 사람 쪽 문제(400 · 403 · 409 …)는 같은 대답을 기억하고, 서버 문제 · 너무 빠름(429)은 다시 해 볼 수 있게 지워요
      if (idem) {
        if (e instanceof Fail && e.status < 500 && e.status !== 429) IDEM.set(idem, { at: now(), status: e.status, out: { error: e.code, message: e.message, ...(e.extra || {}) }, headers: {} })
        else IDEM.delete(idem)
      }
      throw e
    }
  }
  fail(404, 'nf', '없는 주소예요')
}
// ── 링크 미리보기 (카카오톡 · 디스코드 · 슬랙 …) ──
//   나눔 주소(/post/12 처럼 # 없는 주소)를 보고 쪽마다 다른 제목 · 그림을 index.html 에 넣어 내줘요. 화면은 그 주소를 # 주소로 바꿔 열어요 (app.js 맨 위)
//   그림은 public/og/<종류>.png — 화면이 많이 바뀌면 node scripts/ui/og.mjs 로 다시 만들어요
//   숨기거나 지운 글 · 모임 글 · 잠긴 · 미성년자 제한 모임 · 숨긴 강의는 제목을 넣지 않아요 (있는지도 드러나지 않게 기본 글로)
const OG = {
  home: ['모여봄 — 오늘 모여서 같이 보는 곳', '이름표로 이야기하고 같이 공부하는 청소년 커뮤니티예요. 로그인 없이 읽을 수 있어요.', '첫 화면'],
  post: ['모여봄 이야기', '만 14세 이상 청소년이 동물 이름표로 나누는 이야기예요. 로그인 없이 읽어요.', '이야기'],
  topic: ['#주제 · 모여봄', '#공부 #게임 #그림 #음악 #운동 #고민, 주제마다 모인 이야기를 봐요.', '#주제'],
  question: ['오늘의 질문 · 모여봄', '매일 질문 하나에 한 줄로 답해요. 다른 친구들의 답도 봐요.', '오늘의 질문'],
  meets: ['모임 · 모여봄', '스터디 · 동아리 · 같은 관심사끼리 작은 모임을 열고 같이 공부해요.', '모임'],
  edu: ['에듀 · 모여봄', '가입 없이 누구나 읽는 강의실이에요. 한 장씩 넘기며 확인 문제를 풀어요.', '에듀'],
  lesson: ['강의 읽기 · 모여봄 에듀', '교재 한 쪽처럼 읽고 확인 문제로 바로 풀어 봐요. 가입 없이 누구나 읽어요.', '강의 읽기'],
  study: ['공부방 · 모여봄', '공부 타이머 · D-day · 플래너 · 같이 공부하기. 공부 기록은 나만 봐요.', '공부방'],
  room: ['같이 공부하기 · 모여봄', '한 방에서 각자 공부해요. 지금 누가 어떤 과목을 하는지 자리로 보여요.', '같이 공부하기'],
  about: ['모여봄은 이렇게 써요', '실명은 잠가 두고 동물 이름표로 이야기해요. 1:1 쪽지가 없고, 신고는 24시간 안에 봐요.', '소개'],
  docs: ['모여봄 안내 문서', '이용약관 · 개인정보 처리방침 · 청소년 보호 · AI 활용 안내를 쉬운 말로 적었어요.', '안내 문서'],
}
const OG_ROUTE = { feed: 'home', signup: 'home', post: 'post', topics: 'topic', answers: 'question', meets: 'meets', meet: 'meets', edu: 'edu', course: 'edu', lesson: 'lesson', study: 'study', rooms: 'room', room: 'room', about: 'about', rules: 'about', help: 'about', terms: 'docs', privacy: 'docs', youth: 'docs', ai: 'docs' }
const OG_PAGE = { signup: '가입하기', rules: '이용 규칙', help: '도움말', terms: '이용약관', privacy: '개인정보 처리방침', youth: '청소년 보호 · 도움받을 곳', ai: 'AI 활용 안내' }
const ogCut = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}
const ogEsc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
function ogOf(path) {
  const [name = 'feed', arg] = path.split('/').filter(Boolean)
  const kind = Object.hasOwn(OG_ROUTE, name) ? OG_ROUTE[name] : null // /constructor 같은 주소가 Object 의 것을 집지 않게
  if (!kind) return null
  let [title, desc] = OG[kind]
  const id = /^\d{1,12}$/.test(arg || '') ? Number(arg) : 0
  if (OG_PAGE[name]) title = `${OG_PAGE[name]} · 모여봄`
  if (name === 'post' && id) {
    const p = get('SELECT p.title, p.topic, p.meet_id, (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) cm FROM posts p WHERE p.id = ? AND p.deleted = 0 AND p.hidden = 0', id)
    if (p && !p.meet_id) [title, desc] = [ogCut(p.title, 80), `${p.topic} 이야기${p.cm ? ` · 댓글 ${p.cm}` : ''} · 모여봄`]
  } else if (name === 'feed' && arg && TOPIC_LIST.includes(arg)) {
    return { kind: 'topic', title: `${arg} 이야기 · 모여봄`, desc: ogCut(topicsNow().find((t) => t[0] === arg)?.[1] || OG.topic[1], 100) }
  } else if (name === 'meet' && id) {
    const m = get("SELECT name, intro FROM meets WHERE id = ? AND status = 'ok' AND locked = 0 AND adult = 0", id)
    if (m) [title, desc] = [`${ogCut(m.name, 40)} · 모여봄 모임`, ogCut(m.intro, 100) || OG.meets[1]]
  } else if (name === 'course' && id) {
    const c = get('SELECT c.title, c.subject, (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id AND l.open = 1 AND l.deleted = 0 AND l.hidden = 0) n FROM courses c WHERE c.id = ? AND c.deleted = 0 AND c.hidden = 0', id)
    if (c?.n) [title, desc] = [`${ogCut(c.title, 60)} · 모여봄 에듀`, `${c.subject} · ${c.n}강 · 가입 없이 누구나 읽어요`]
  } else if (name === 'lesson' && id) {
    const l = get('SELECT l.title, c.title ct FROM lessons l JOIN courses c ON c.id = l.course_id WHERE l.id = ? AND l.open = 1 AND l.deleted = 0 AND l.hidden = 0 AND c.deleted = 0 AND c.hidden = 0', id)
    if (l) [title, desc] = [`${ogCut(l.title, 50)} · ${ogCut(l.ct, 30)}`, `모여봄 에듀 강의예요. ${OG.lesson[1]}`]
  } else if (name === 'answers') {
    title = `오늘의 질문 — ${ogCut(questionOf(dayOf()).text, 60)}`
  }
  return { kind, title, desc }
}
let PAGE = { mt: 0, html: '' }
function sendPage(req, res, og, path) {
  const file = join(STATIC, 'index.html')
  const mt = statSync(file).mtimeMs
  if (PAGE.mt !== mt) PAGE = { mt, html: readFileSync(file, 'utf8') }
  const host = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(req.headers.host || '') ? req.headers.host : 'localhost'
  const origin = SITE_URL || `${isHttps(req) ? 'https' : 'http'}://${host}`
  const at = path === '/m' ? '/' : path.split('/').map(encodeURIComponent).join('/')
  const t = ogEsc(og.title)
  const d = ogEsc(og.desc)
  const tags = `<title>${t}</title>
<meta name="description" content="${d}">
<meta property="og:type" content="${og.kind === 'post' || og.kind === 'lesson' ? 'article' : 'website'}">
<meta property="og:site_name" content="모여봄">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${origin}${at}">
<meta property="og:image" content="${origin}/og/${og.kind}.png">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="모여봄 ${OG[og.kind][2]} 화면">
<meta name="twitter:card" content="summary_large_image">`
  const html = PAGE.html.replace(/<!-- og -->[\s\S]*?<!-- \/og -->/, () => `<!-- og -->\n${tags}\n<!-- /og -->`)
  const head = { ...SEC, 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' }
  if (req.method === 'HEAD') {
    res.writeHead(200, head)
    return res.end()
  }
  if (wantsGzip(req)) {
    const z = gzipSync(html)
    res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': z.length })
    return res.end(z)
  }
  res.writeHead(200, head)
  res.end(html)
}
function serveStatic(req, res, path) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '')
  // '/' = PC 화면 · '/m' = 휴대폰 · 태블릿 화면 · 나눔 주소(/post/12 …) — 모두 같은 index.html 에 그 쪽의 링크 미리보기를 넣어 내줘요 (화면 쪽이 주소를 보고 틀을 골라요)
  if (path === '/m/') return send(res, 302, '', { Location: '/m' })
  const og = path === '/' || path === '/m' || path === '/index.html' ? ogOf('/feed') : extname(path) ? null : ogOf(path)
  if (og) return sendPage(req, res, og, path === '/index.html' ? '/' : path)
  let p = path
  if (p === '/favicon.ico') p = '/icons/favicon-32.png'
  const file = resolve(STATIC, `.${p}`)
  if (!file.startsWith(STATIC + sep) || !existsSync(file) || !statSync(file).isFile()) {
    // 사람이 주소를 잘못 친 것(확장자 없는 주소 · .html)에는 꾸민 한 장을, 파일 요청에는 짧은 글자만
    const page = resolve(STATIC, '404.html')
    if ((!extname(p) || extname(p) === '.html') && existsSync(page)) return send(res, 404, readFileSync(page), { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    return send(res, 404, '없는 쪽이에요', { 'Content-Type': 'text/plain; charset=utf-8' })
  }
  const ext = extname(file)
  // 바뀌지 않은 파일은 다시 보내지 않아요(304) · 글자 파일은 한 번 눌러 두고 다시 써요
  const st = statSync(file)
  const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`
  const head = { ...SEC, 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Cache-Control': ext === '.html' || ext === '.js' || ext === '.css' ? 'no-cache' : p.startsWith('/vendor/') ? 'public, max-age=604800' : 'public, max-age=3600', ETag: tag }
  if (p.startsWith('/og/')) head['Cross-Origin-Resource-Policy'] = 'cross-origin' // 링크 미리보기 그림은 메신저 · 다른 사이트에서도 불러가요
  if (req.headers['if-none-match'] === tag) {
    res.writeHead(304, head)
    return res.end()
  }
  if (/^text\/|json|javascript|svg/.test(TYPES[ext] || '') && st.size > 1400 && wantsGzip(req)) {
    let z = GZ.get(file)
    if (!z || z.tag !== tag) GZ.set(file, (z = { tag, buf: gzipSync(readFileSync(file)) }))
    res.writeHead(200, { ...head, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': z.buf.length })
    return res.end(req.method === 'HEAD' ? undefined : z.buf)
  }
  res.writeHead(200, head)
  if (req.method === 'HEAD') return res.end()
  pipeFile(file, res)
}
const server = createServer(async (req, res) => {
  let path = '/'
  try {
    if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=15552000') // https 로 한 번 온 브라우저는 반년 동안 https 로만
    const url = new URL(req.url, 'http://local')
    path = decodeURIComponent(url.pathname)
    if (path === '/healthz') return send(res, 200, 'ok', { 'Content-Type': 'text/plain' })
    OPS.track(req, res, OPS.routeKey(req.method, path)) // 운영실 실시간 현황 (길 · 상태 · 걸린 시간만)
    if (path.startsWith('/media/')) return serveMedia(req, res, path)
    if (path.startsWith('/api/')) return await api(req, res, url, path)
    return serveStatic(req, res, path)
  } catch (e) {
    if (res.headersSent) return res.end()
    if (e instanceof URIError || e?.code === 'ERR_INVALID_URL') return json(res, 400, { error: 'uri', message: '잘못된 주소예요' })
    if (!(e instanceof Fail)) console.error('[모여봄]', req.method, path, e)
    return json(res, e.status || 500, { error: e.code || 'server', message: e instanceof Fail ? e.message : '잠깐 문제가 생겼어요. 다시 해 주세요', ...(e.extra || {}) })
  }
})
server.keepAliveTimeout = 65_000 // 쉬는 연결을 65초 두어요 (기본 5초면 몇 초마다 새로 연결해요 · 몰릴 때 끊김이 늘어요)
server.headersTimeout = 66_000 // 위보다 길어야 해요
server.listen({ port: PORT, host: HOST, backlog: 2048 }, () => console.log(`[모여봄 ${VERSION}] http://localhost:${PORT} · 데이터 ${DATA} · 가입 ${signupOpen() ? '열림' : '닫힘(시험 운영 중)'}`))
// 끝낼 때: 새 연결은 받지 않고, 쉬는 연결은 바로 닫고, 5초 안에 안 끝나면 그냥 끝내요
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => {
  server.close(() => process.exit(0))
  server.closeIdleConnections?.()
  setTimeout(() => process.exit(0), 5000).unref()
})
