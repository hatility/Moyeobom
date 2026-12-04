// 모여봄 서버 바탕: DB 구조 · 한국 시간 · 나이 · 비밀번호 · IP 숨기기 · 글 점검 · 이름표
import { DatabaseSync } from 'node:sqlite'
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual } from 'node:crypto'
import { closeSync, fstatSync, openSync, readFileSync, readSync, unlinkSync, writeSync } from 'node:fs'
import { promisify } from 'node:util'
import vm from 'node:vm'

const scryptAsync = promisify(scrypt)
export const DAY = 86_400_000

// ── 한국 시간 기준 날짜 ──
const DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })
export const dayOf = (t = Date.now()) => DAY_FMT.format(new Date(t)) // 'YYYY-MM-DD'
export const dayStart = (day) => Date.parse(`${day}T00:00:00+09:00`)
export const addDays = (day, n) => dayOf(dayStart(day) + n * DAY + 3_600_000)
export const hourOf = (t) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', hour12: false }).format(new Date(t))) % 24

// ── 나이: 태어난 해와 달만 받아요. 생일을 그 달의 끝으로 보고 늦게 세요 (만 14세 기준을 넘지 않게) ──
export function ageOf(birth, t = Date.now()) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(birth || ''))
  if (!m || +m[2] < 1 || +m[2] > 12) return -1
  const [y, mo] = dayOf(t).split('-').map(Number)
  return y - +m[1] - (mo <= +m[2] ? 1 : 0)
}

// ── 비밀번호 · 복구 코드 · 로그인 표 ──
export async function hashPass(p) {
  const salt = randomBytes(16)
  return `${salt.toString('hex')}:${(await scryptAsync(String(p), salt, 32)).toString('hex')}`
}
export async function checkPass(p, stored) {
  if (!stored || !stored.includes(':')) return false
  const [s, h] = stored.split(':')
  const got = await scryptAsync(String(p), Buffer.from(s, 'hex'), 32)
  const want = Buffer.from(h, 'hex')
  return got.length === want.length && timingSafeEqual(got, want)
}
const CODE_CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newCode = () => Array.from({ length: 3 }, () => Array.from({ length: 4 }, () => CODE_CH[randomInt(CODE_CH.length)]).join('')).join('-')
export const normCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
export const newToken = () => randomBytes(32).toString('hex')
export const sha = (s) => createHash('sha256').update(String(s)).digest('hex')

// ── IP 숨기기: 암호화해 두고(운영진 두 사람이 확인해야 풂), 같은 사람인지는 꼬리표로만 비교해요 ──
export function ipBox(key) {
  const k = createHash('sha256').update(`mb-ip|${key}`).digest()
  const hk = createHash('sha256').update(`mb-tag|${key}`).digest()
  return {
    seal(ip) {
      const iv = randomBytes(12)
      const c = createCipheriv('aes-256-gcm', k, iv)
      const enc = Buffer.concat([c.update(String(ip), 'utf8'), c.final()])
      return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64')
    },
    open(b64) {
      const b = Buffer.from(String(b64), 'base64')
      const d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12))
      d.setAuthTag(b.subarray(12, 28))
      return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8')
    },
    tag: (ip) => createHmac('sha256', hk).update(String(ip)).digest('hex').slice(0, 16),
  }
}

// ── 글 점검: 연락처 · 학교와 반 · 바깥 대화방 링크는 막고, 힘든 낱말은 상담 안내를 먼저 보여 줘요 ──
const CHECKS = [
  ['phone', '전화번호', /(?:\+?82[-.\s]?)?0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}/],
  ['email', '이메일', /[\w.+-]+@[\w-]+\.[a-z]{2,}/i],
  ['chat', '바깥 대화방 링크', /(open\.kakao\.com|kakaotalk\.link|discord\.gg|discord\.com\/invite|t\.me\/|line\.me\/|band\.us\/)/i],
  ['sns', 'SNS 아이디', /(인스타|insta(?:gram)?|카톡|카카오\s*아이디|디코|디스코드|텔레(?:그램)?|페메|틱톡|오픈\s*채팅|오픈톡|단톡방?)\s*(?:아이디|id)?\s*[:：]?\s*@?[A-Za-z0-9._-]{3,}/i],
  ['school', '학교와 반', /[가-힣A-Za-z0-9]{1,12}\s?(?:초|중|고)(?:등학교|학교)?\s*\d\s*학년\s*\d{1,2}\s*반/],
]
const CRISIS = /(죽고\s*싶|그만\s*두고\s*싶|사라지고\s*싶|살기\s*싫|자해|자살|목숨을?\s*끊)/
// 그루밍 신호(나이 · 사는 곳 묻기 · 사진 달라기 · 따로 만나자 · 비밀로 하자 · 선물 줄게 · 다른 앱으로 옮기자):
//   막지는 않아요. 한 번 되묻고, 그래도 올리면 올린 뒤 운영진에게만 알려요 ('만나서 반가워' 같은 말은 걸리지 않게)
//   운영 책임자 · 청소년 보호 담당이 운영실 '낱말 규칙'에서 규칙을 끄고 켜거나 낱말을 더해요 (setGroom)
export const GROOM_RULES = [
  ['alone', '둘이서만 · 단둘이', '(둘이서?|단둘이)\\s*만', '우리 둘이서만 얘기하자'],
  ['meet', '따로 · 직접 만나자', '(따로|직접|실제로|밖에서|오프(라인)?(로|에서)?)\\s*(한\\s*번\\s*)?만나|만나서\\s*(놀|밥|같이|얘기|이야기|데이트)', '따로 만나서 놀자'],
  ['photo', '사진 · 셀카 달라기', '(사진|셀카|얼굴|몸|전신)\\s*(좀\\s*|하나만\\s*)?(보내|찍어\\s*보내|보여\\s*줘)', '셀카 좀 보내 줘'],
  ['secret', '비밀로 하자 · 말하지 마', '비밀로\\s*(하자|해|해\\s*줘)|(아무|엄마|아빠|부모님?|선생님|쌤)\\s*(한테|께|에게)?도?\\s*말하지\\s*마', '엄마한테 말하지 마'],
  ['gift', '용돈 · 선물 줄게', '(용돈|기프티콘|문상|문화상품권|상품권|선물|돈)\\s*(줄게|보내\\s*줄게|사\\s*줄게|쏠게|줄\\s*테니)', '기프티콘 줄게'],
  ['where', '사는 곳 · 학교 묻기', '어디\\s*살아|사는\\s*(곳|데)\\s*(가|이)?\\s*어디|집\\s*(이|은)?\\s*어디(야|에요|예요|니)|(무슨|어느)\\s*학교\\s*다녀', '어디 살아?'],
  ['age', '나이 묻기', '몇\\s*살(이야|이에요|이예요|이니|임|이세요)', '몇 살이야?'],
  ['move', '다른 앱으로 옮기자', '(카톡|라인|텔레(그램)?|디코|디스코드|인스타|페메|dm|디엠)\\s*(으로|로)?\\s*(옮기|넘어와|와\\s*줘|하자|할래)', '카톡으로 옮기자'],
]
// 더한 낱말: 띄어쓰기가 달라도 걸리게 (번호 줘 → 번호\s*줘)
export const wordRe = (w) => String(w).trim().split(/\s+/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*')
let GROOM = null
let GROOM_ON = []
let GROOM_EXTRA = []
export function setGroom({ off = [], extra = [] } = {}) {
  GROOM_ON = GROOM_RULES.filter(([id]) => !off.includes(id))
  GROOM_EXTRA = extra
  const parts = [...GROOM_ON.map(([, , re]) => re), ...extra.map(wordRe)]
  GROOM = parts.length ? new RegExp(parts.join('|'), 'i') : null
}
setGroom()
// 어느 규칙에 걸렸는지 (운영실 '시험해 보기')
export function groomWhich(text) {
  for (const [id, label, re] of GROOM_ON) {
    const m = new RegExp(re, 'i').exec(text)
    if (m) return { id, label, word: m[0] }
  }
  for (const w of GROOM_EXTRA) {
    const m = new RegExp(wordRe(w), 'i').exec(text)
    if (m) return { id: 'extra', label: `더한 낱말 · ${w}`, word: m[0] }
  }
  return null
}
export function checkText(...parts) {
  // 전각 숫자(０１０) · 풀어 쓴 한글 · 폭 없는 글자를 끼워 넣어 점검을 피하지 못하게 먼저 고르게 펴요
  const t = parts.map((x) => String(x || '')).join('\n').normalize('NFKC').replace(/[\u200B\u200C\u200E\u200F\u2060-\u2064\uFEFF]/g, '')
  const found = []
  for (const [kind, label, re] of CHECKS) {
    const m = re.exec(t)
    if (m) found.push({ kind, label, sample: m[0].slice(0, 40) })
  }
  return { found, crisis: CRISIS.test(t), groom: GROOM?.exec(t)?.[0].slice(0, 30) || null }
}

// ── 운영실 2단계 확인(TOTP, RFC 6238): 휴대폰 OTP 앱이 30초마다 바꾸는 6자리 ──
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
export const newTotpSecret = () => [...randomBytes(20)].map((x) => x.toString(2).padStart(8, '0')).join('').match(/.{5}/g).map((x) => B32[parseInt(x, 2)]).join('')
export function totp(secret, t = Date.now()) {
  const bits = String(secret).replace(/[^A-Z2-7]/g, '').split('').map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('')
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(Math.floor(t / 30_000)))
  const h = createHmac('sha1', Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2)))).update(msg).digest()
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

// ── 백업 잠그기 (AES-256-GCM): 'MBK1' + iv 12 + 내용 + 확인값 16 · 열쇠는 BACKUP_KEY, 없으면 IP_KEY 에서 나눠요 ──
//   파일에서 파일로 1MB 씩 잠그고 풀어요 (2026-12-02 부하 시험: 통째로 올리면 DB 크기의 두 배만큼 메모리가 늘어서,
//   DB 가 커지면 도커 메모리 한도 512MB 를 넘겨 백업하다 서버가 꺼질 수 있어요)
export const backupSecret = (e) => e.BACKUP_KEY || (e.IP_KEY ? `${e.IP_KEY}|backup` : '')
export const backupKey = (secret) => scryptSync(String(secret), 'moyeobom-backup-v1', 32)
const CHUNK = 1 << 20
export function sealFile(key, src, dst) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, iv)
  const buf = Buffer.allocUnsafe(CHUNK)
  const fi = openSync(src, 'r')
  try {
    const fo = openSync(dst, 'w', 0o600)
    try {
      writeSync(fo, Buffer.concat([Buffer.from('MBK1'), iv]))
      for (let n; (n = readSync(fi, buf, 0, CHUNK, null)) > 0; ) writeSync(fo, c.update(buf.subarray(0, n)))
      writeSync(fo, Buffer.concat([c.final(), c.getAuthTag()]))
    } finally {
      closeSync(fo)
    }
  } finally {
    closeSync(fi)
  }
}
// 풀기: 끝의 확인값을 먼저 읽어 두고 1MB 씩 풀어요 · 열쇠가 다르거나 파일이 바뀌었으면 풀던 파일을 지워요
export function openFile(key, src, dst) {
  const fi = openSync(src, 'r')
  try {
    const size = fstatSync(fi).size
    const head = Buffer.alloc(16)
    const tag = Buffer.alloc(16)
    if (size >= 32) readSync(fi, head, 0, 16, 0)
    if (head.subarray(0, 4).toString() !== 'MBK1') throw new Error('모여봄이 잠근 백업 파일이 아니에요')
    readSync(fi, tag, 0, 16, size - 16)
    const d = createDecipheriv('aes-256-gcm', key, head.subarray(4, 16))
    d.setAuthTag(tag)
    const buf = Buffer.allocUnsafe(CHUNK)
    const fo = openSync(dst, 'wx', 0o600)
    try {
      for (let at = 16; at < size - 16; ) {
        const n = readSync(fi, buf, 0, Math.min(CHUNK, size - 16 - at), at)
        writeSync(fo, d.update(buf.subarray(0, n)))
        at += n
      }
      writeSync(fo, d.final())
    } catch (e) {
      closeSync(fo)
      unlinkSync(dst)
      throw e
    }
    closeSync(fo)
  } finally {
    closeSync(fi)
  }
}
export function openBackup(key, buf) {
  if (buf.subarray(0, 4).toString() !== 'MBK1') throw new Error('모여봄이 잠근 백업 파일이 아니에요')
  const d = createDecipheriv('aes-256-gcm', key, buf.subarray(4, 16))
  d.setAuthTag(buf.subarray(-16))
  return Buffer.concat([d.update(buf.subarray(16, -16)), d.final()])
}

// ── 이름표: 그림 파일(모여봄 이름표.js)의 목록을 그대로 써요 ──
export function loadNames(file) {
  const box = {}
  vm.runInNewContext(`${readFileSync(file, 'utf8')}\n;__out.v = { A: Object.keys(ANIMALS), B: Object.keys(BREADS), ACT: Object.keys(ACTS), ADJ: Object.keys(ADJ), OACT: Object.keys(OACTS), OADJ: Object.keys(OADJ), RANK: Object.keys(RANK) }`, { __out: box })
  const n = box.v
  const mods = [...n.ACT, ...n.ADJ]
  const omods = [...n.OACT, ...n.OADJ]
  const all = [...n.A, ...n.B]
  const pick = (a) => a[randomInt(a.length)]
  return {
    animals: n.A,
    count: { 동물: n.A.length * mods.length, 빵: n.B.length * mods.length, 회사원: all.length * omods.length * n.RANK.length },
    valid(t) {
      if (t.kind === '동물') return n.A.includes(t.animal) && mods.includes(t.mod) && !t.rank
      if (t.kind === '빵') return n.B.includes(t.animal) && mods.includes(t.mod) && !t.rank
      if (t.kind === '회사원') return all.includes(t.animal) && omods.includes(t.mod) && n.RANK.includes(t.rank)
      return false
    },
    // 한 종류의 이름표 모두 (거의 다 쓴 종류에서 남은 것을 고를 때만 써요)
    every(kind) {
      if (kind === '회사원') return all.flatMap((a) => omods.flatMap((m) => n.RANK.map((r) => ({ kind, animal: a, mod: m, rank: r }))))
      return (kind === '빵' ? n.B : n.A).flatMap((a) => mods.map((m) => ({ kind, animal: a, mod: m, rank: null })))
    },
    random(kind) {
      if (kind === '빵') return { kind, animal: pick(n.B), mod: pick(mods), rank: null }
      if (kind === '회사원') return { kind, animal: pick(all), mod: pick(omods), rank: pick(n.RANK) }
      return { kind: '동물', animal: pick(n.A), mod: pick(mods), rank: null }
    },
  }
}
export const tagName = (u) => (u ? `${u.mod} ${u.animal}${u.rank ? ` ${u.rank}` : ''}` : '')

// ── DB ──
const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE, pw TEXT, birth TEXT,
  kind TEXT NOT NULL, animal TEXT NOT NULL, mod TEXT NOT NULL, rank TEXT,
  recovery TEXT, role TEXT NOT NULL DEFAULT 'member', guardian INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ok', until INTEGER, reason TEXT, warns INTEGER NOT NULL DEFAULT 0,
  renamed_at INTEGER, created_at INTEGER NOT NULL, seen_at INTEGER, name_enc TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS users_tag ON users(kind, animal, mod, IFNULL(rank, '')) WHERE status <> 'left';
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, seen_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), topic TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
  created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, hidden_reason TEXT, hidden_by INTEGER,
  flagged INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, ip_enc TEXT, ip_tag TEXT,
  edited_at INTEGER, views INTEGER NOT NULL DEFAULT 0, tag TEXT, pinned INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS posts_topic ON posts(topic, id);
CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id),
  body TEXT NOT NULL, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, hidden_reason TEXT, hidden_by INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0, ip_enc TEXT, ip_tag TEXT, edited_at INTEGER, parent_id INTEGER);
CREATE INDEX IF NOT EXISTS comments_post ON comments(post_id, id);
CREATE TABLE IF NOT EXISTS reactions (type TEXT NOT NULL, target INTEGER NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, PRIMARY KEY (type, target, user_id));
CREATE TABLE IF NOT EXISTS questions (id INTEGER PRIMARY KEY, text TEXT NOT NULL, day TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS answers (
  id INTEGER PRIMARY KEY, day TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0, hidden_reason TEXT, hidden_by INTEGER, deleted INTEGER NOT NULL DEFAULT 0, ip_enc TEXT, ip_tag TEXT,
  UNIQUE (day, user_id));
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY, type TEXT NOT NULL, target INTEGER NOT NULL, reporter INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL, memo TEXT, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open',
  handled_by INTEGER, handled_at INTEGER, result TEXT, escalated INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS reports_once ON reports(type, target, reporter) WHERE reporter IS NOT NULL;
CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (user_id, blocked));
CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, text TEXT NOT NULL, link TEXT, created_at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS notes_user ON notes(user_id, id);
CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE SET NULL, title TEXT NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', handled_by INTEGER, handled_at INTEGER);
CREATE TABLE IF NOT EXISTS study (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, subject TEXT NOT NULL, room TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER, ping_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS study_user ON study(user_id, started_at);
CREATE TABLE IF NOT EXISTS ddays (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, day TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS todos (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, text TEXT NOT NULL, subject TEXT, minutes INTEGER, done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS actions (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id), days INTEGER, reason TEXT NOT NULL, requested_by INTEGER NOT NULL, created_at INTEGER NOT NULL, confirmed_by INTEGER, confirmed_at INTEGER, canceled INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS ipreq (id INTEGER PRIMARY KEY, type TEXT NOT NULL, target INTEGER NOT NULL, reason TEXT NOT NULL, requested_by INTEGER NOT NULL, created_at INTEGER NOT NULL, approved_by INTEGER, approved_at INTEGER);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, staff_id INTEGER, action TEXT NOT NULL, target TEXT, reason TEXT, created_at INTEGER NOT NULL);
-- 다시 봐 달라는 요청: 숨겨진 내 글(type = post · comment · answer · lesson · lq) 또는 경고 · 쉬게 하기(type = account)
CREATE TABLE IF NOT EXISTS appeals (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, type TEXT NOT NULL, target INTEGER, body TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', result TEXT, created_at INTEGER NOT NULL, handled_by INTEGER, handled_at INTEGER);
-- 모임: 열린 모임은 바로 열려요 · 잠긴 모임과 미성년자 제한(만 19세 이상)은 운영진이 허락해야 열려요 (status wait → ok · no · closed)
CREATE TABLE IF NOT EXISTS meets (id INTEGER PRIMARY KEY, name TEXT NOT NULL, intro TEXT NOT NULL DEFAULT '', locked INTEGER NOT NULL DEFAULT 0, adult INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'ok', study INTEGER NOT NULL DEFAULT 0, notice INTEGER, code TEXT, created_by INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL, decided_by INTEGER, decided_at INTEGER, reason TEXT);
CREATE TABLE IF NOT EXISTS meet_members (meet_id INTEGER NOT NULL REFERENCES meets(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, role TEXT NOT NULL DEFAULT 'member', status TEXT NOT NULL DEFAULT 'ok', note TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (meet_id, user_id));
-- 투표: 글 하나에 보기 2~4개 · 한 사람 한 표(끝나기 전에는 바꿀 수 있어요)
CREATE TABLE IF NOT EXISTS polls (post_id INTEGER PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE, options TEXT NOT NULL, closes_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS votes (post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, choice INTEGER NOT NULL, PRIMARY KEY (post_id, user_id));
-- 오늘의 질문 제안
CREATE TABLE IF NOT EXISTS qsuggest (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', day TEXT, created_at INTEGER NOT NULL, handled_by INTEGER, handled_at INTEGER);
-- 소속: 운영진이 만든 초대 코드로 동아리 · 프로그램 이름을 이름표 옆에 붙여요 (고른 사람만 · 숨길 수 있어요)
CREATE TABLE IF NOT EXISTS orgs (id INTEGER PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL UNIQUE, active INTEGER NOT NULL DEFAULT 1, created_by INTEGER, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS user_orgs (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, org_id INTEGER NOT NULL REFERENCES orgs(id) ON DELETE CASCADE, shown INTEGER NOT NULL DEFAULT 1, joined_at INTEGER NOT NULL);
-- 손님 글을 고치면 고치기 전 내용을 남겨요 (운영진만 봐요 · 글이 지워지면 함께 지워요) · 손님 IP 막기(꼬리표)
CREATE TABLE IF NOT EXISTS edits (id INTEGER PRIMARY KEY, type TEXT NOT NULL, target INTEGER NOT NULL, title TEXT, body TEXT NOT NULL, edited_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ipbans (tag TEXT PRIMARY KEY, reason TEXT NOT NULL, by INTEGER, created_at INTEGER NOT NULL, until INTEGER);
-- 공부방 채팅: 채팅을 켠 사람끼리만 · 같은 방 단체 채팅(1:1 없음) · 7일 뒤 지워요(신고된 건 신고 기록과 함께) · IP 는 남기지 않아요
CREATE TABLE IF NOT EXISTS chats (id INTEGER PRIMARY KEY, room TEXT NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, body TEXT NOT NULL, created_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, hidden_reason TEXT, hidden_by INTEGER, deleted INTEGER NOT NULL DEFAULT 0, flagged INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS chats_room ON chats (room, id);
-- 사진: 위치 같은 숨은 정보(EXIF)를 지우고 JPG 로만 저장해요
CREATE TABLE IF NOT EXISTS media (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), post_id INTEGER, bytes INTEGER NOT NULL, created_at INTEGER NOT NULL, locked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY, text TEXT NOT NULL, created_at INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
-- 에듀: 강의자 신청(wait → ok · no, 인정을 거두면 off) · 강의 묶음 · 강(내용은 블록 JSON) · 강의 질문
CREATE TABLE IF NOT EXISTS lecturers (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, topic TEXT NOT NULL, level TEXT NOT NULL, sample TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'wait', created_at INTEGER NOT NULL, decided_by INTEGER, decided_at INTEGER, note TEXT);
CREATE TABLE IF NOT EXISTS courses (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), title TEXT NOT NULL, subject TEXT NOT NULL, level TEXT NOT NULL, intro TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, hidden INTEGER NOT NULL DEFAULT 0, hidden_reason TEXT, hidden_by INTEGER, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS lessons (
  id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id), no INTEGER NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL, open INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0, hidden_reason TEXT, hidden_by INTEGER, deleted INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS lessons_course ON lessons(course_id, no);
CREATE TABLE IF NOT EXISTS lqs (
  id INTEGER PRIMARY KEY, lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at INTEGER NOT NULL,
  reply TEXT, reply_at INTEGER, hidden INTEGER NOT NULL DEFAULT 0, hidden_reason TEXT, hidden_by INTEGER, deleted INTEGER NOT NULL DEFAULT 0, ip_enc TEXT, ip_tag TEXT);
-- 글 저장(나만 봐요) · #주제 구독(그 주제의 새 글 수만 세요 · seen_id 다음 글부터 '새 글')
CREATE TABLE IF NOT EXISTS saves (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, post_id));
CREATE TABLE IF NOT EXISTS subs (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, topic TEXT NOT NULL, seen_id INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, topic));
-- 수사기관 요청: 받은 것을 적고, 적은 사람이 아닌 운영진 한 사람이 확인해야 내보내요 (wait → ok → sent · 언제든 no)
CREATE TABLE IF NOT EXISTS lawreq (id INTEGER PRIMARY KEY, agency TEXT NOT NULL, doc_no TEXT NOT NULL, received_on TEXT NOT NULL, kind TEXT NOT NULL, scope TEXT NOT NULL, target TEXT NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'wait', created_by INTEGER NOT NULL, created_at INTEGER NOT NULL, approved_by INTEGER, approved_at INTEGER, closed_by INTEGER, closed_at INTEGER, result TEXT);
-- 키워드 알림: 회원마다 낱말 5개까지 · 새 공개 글에 들어 있으면 알려요 (나만 봐요)
CREATE TABLE IF NOT EXISTS keywords (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, word TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, word));
-- 하루 끝 회고: 나만 보는 한 줄 (하루 하나 · 1년 뒤 지워요)
CREATE TABLE IF NOT EXISTS reflections (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, day TEXT NOT NULL, text TEXT NOT NULL, mood TEXT, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, day));
-- 공부방 응원 스티커: 같은 방에서 정해진 말 하나 (하루 뒤 지워요)
CREATE TABLE IF NOT EXISTS cheers (id INTEGER PRIMARY KEY, room TEXT NOT NULL, from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, created_at INTEGER NOT NULL);
-- 모임 일정: 대표 · 부대표가 올려요 (모임 사람만 봐요 · 지난 일정은 30일 뒤 지워요)
CREATE TABLE IF NOT EXISTS meet_events (id INTEGER PRIMARY KEY, meet_id INTEGER NOT NULL REFERENCES meets(id) ON DELETE CASCADE, title TEXT NOT NULL, day TEXT NOT NULL, time TEXT, created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at INTEGER NOT NULL);
-- 운영진 회원 메모: 운영진끼리만 봐요 (1년 뒤 · 탈퇴하면 지워요)
CREATE TABLE IF NOT EXISTS staff_notes (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, staff_id INTEGER, text TEXT NOT NULL, created_at INTEGER NOT NULL);
-- 특별 게시판: 운영진이 시즌 · 행사 동안 여는 #주제 (기간이 끝나면 글쓰기가 닫히고 읽기만 남아요)
CREATE TABLE IF NOT EXISTS boards (id INTEGER PRIMARY KEY, tag TEXT NOT NULL UNIQUE, desc TEXT NOT NULL, color TEXT NOT NULL, starts_at INTEGER, ends_at INTEGER, active INTEGER NOT NULL DEFAULT 1, created_by INTEGER, created_at INTEGER NOT NULL);
-- 시험 범위 체크리스트: D-day 하나에 범위를 적고 하나씩 지워요 (나만 봐요 · D-day 를 지우면 함께 지워요)
CREATE TABLE IF NOT EXISTS exam_items (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, dday_id INTEGER NOT NULL REFERENCES ddays(id) ON DELETE CASCADE, subject TEXT, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS exam_user ON exam_items(user_id, dday_id);
-- 회원이 여는 공부방: 공개는 누구나, 비공개는 초대 코드로 들어온 사람만 (비공개 방 채팅은 세 사람 이상이 함께 공부할 때만 · 14일 동안 아무도 공부하지 않으면 저절로 닫혀요)
CREATE TABLE IF NOT EXISTS study_rooms (id INTEGER PRIMARY KEY, name TEXT NOT NULL, intro TEXT NOT NULL DEFAULT '', private INTEGER NOT NULL DEFAULT 0, code TEXT, owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, last_at INTEGER NOT NULL, closed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS study_room_members (room_id INTEGER NOT NULL REFERENCES study_rooms(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, joined_at INTEGER NOT NULL, PRIMARY KEY (room_id, user_id));
CREATE INDEX IF NOT EXISTS todos_user ON todos(user_id, day);
`
export function openDb(file) {
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;')
  db.exec(SCHEMA)
  // 예전 DB 에 새 칸 더하기 (2026-11-30: 실명 · 고친 시각 · 조회수 · 말머리 · 공지 고정 · 답글)
  const addCol = (tb, col, type) => db.prepare(`PRAGMA table_info(${tb})`).all().some((c) => c.name === col) || db.exec(`ALTER TABLE ${tb} ADD COLUMN ${col} ${type}`)
  addCol('users', 'name_enc', 'TEXT')
  addCol('users', 'chat_on', 'INTEGER NOT NULL DEFAULT 0')
  addCol('posts', 'edited_at', 'INTEGER')
  addCol('posts', 'views', 'INTEGER NOT NULL DEFAULT 0')
  addCol('posts', 'tag', 'TEXT')
  addCol('posts', 'pinned', 'INTEGER NOT NULL DEFAULT 0')
  addCol('comments', 'edited_at', 'INTEGER')
  addCol('comments', 'parent_id', 'INTEGER')
  // 2단계 확인: OTP 열쇠(잠가 둠) · 켰는지 · 마지막으로 쓴 30초 칸(같은 6자리를 두 번 못 쓰게) · 세션마다 확인한 시각
  for (const [tb, col, type] of [['users', 'totp_enc', 'TEXT'], ['users', 'totp_on', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'totp_last', 'INTEGER'], ['sessions', 'mfa_at', 'INTEGER'], ['media', 'alt', 'TEXT']]) addCol(tb, col, type)
  for (const [tb, col, type] of [['posts', 'meet_id', 'INTEGER'], ['posts', 'guest_name', 'TEXT'], ['posts', 'guest_pw', 'TEXT'], ['posts', 'images', 'TEXT'], ['comments', 'guest_name', 'TEXT'], ['comments', 'guest_pw', 'TEXT'], ['appeals', 'kind', "TEXT NOT NULL DEFAULT 'appeal'"]]) addCol(tb, col, type)
  // 넷째 묶음: 도움 된 답 · 모임 주간 목표 · 로그인 기기 이름 · 공지 예약 · 강 본 사람 수 · 먼저 들을 강의
  for (const [tb, col, type] of [['posts', 'answer_id', 'INTEGER'], ['meets', 'goal_mins', 'INTEGER'], ['sessions', 'device', 'TEXT'], ['notices', 'starts_at', 'INTEGER'], ['notices', 'ends_at', 'INTEGER'], ['lessons', 'views', 'INTEGER NOT NULL DEFAULT 0'], ['courses', 'prev_id', 'INTEGER']]) addCol(tb, col, type)
  // 자주 찾는 길 색인 (새 칸을 더한 뒤에 만들어요): 내 글 · 모임 글 · 내 댓글 · 신고 대상 · 로그인 기기 · 방에 있는 사람 · 글의 사진
  // 여섯째 묶음: 공지 제목 · 자세한 내용 · 팝업, 내 공부 목표(하루 · 한 주, 분)
  for (const [tb, col, type] of [['notices', 'title', 'TEXT'], ['notices', 'body', 'TEXT'], ['notices', 'popup', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'goal_day', 'INTEGER'], ['users', 'goal_week', 'INTEGER'], ['users', 'edu_name', 'INTEGER NOT NULL DEFAULT 0'], ['notices', 'images', 'TEXT'], ['media', 'notice_id', 'INTEGER'],
    // 욕설 · 비속어: 가려 둔 동안 원문은 orig 에 (운영진이 넘기면 되돌리고 비워요) · prof_at = 사전으로 살펴본 때
    ...['posts', 'comments', 'answers', 'chats'].flatMap((tb) => [[tb, 'orig', 'TEXT'], [tb, 'prof_at', 'INTEGER']])]) addCol(tb, col, type)
  // 일곱째 묶음: 과제 마감 · 단어장 · 반복 할 일 · 모임 출석 · 모임 할 일 · 시즌 기록 · 점검 안내 · 에듀 기록 저장
  db.exec(`CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, subject TEXT, due TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, n1 INTEGER NOT NULL DEFAULT 0, n0 INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS tasks_user ON tasks(user_id, due);
    CREATE TABLE IF NOT EXISTS vocab (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, word TEXT NOT NULL, meaning TEXT NOT NULL, known INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS vocab_user ON vocab(user_id, id);
    CREATE TABLE IF NOT EXISTS todo_rules (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, subject TEXT, days TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS event_att (event_id INTEGER NOT NULL REFERENCES meet_events(id) ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (event_id, user_id));
    CREATE TABLE IF NOT EXISTS meet_todos (id INTEGER PRIMARY KEY, meet_id INTEGER NOT NULL REFERENCES meets(id) ON DELETE CASCADE, text TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, by_id INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS seasons (id INTEGER PRIMARY KEY, name TEXT NOT NULL, from_day TEXT NOT NULL, until_day TEXT NOT NULL, goal INTEGER NOT NULL DEFAULT 0, mins INTEGER NOT NULL DEFAULT 0, ended_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS status_log (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, text TEXT NOT NULL, starts_at INTEGER, ends_at INTEGER, created_by INTEGER, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS edu_sync (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at INTEGER NOT NULL);`)
  // 시간표(JSON) · 로그인 2단계 확인(운영실 것과 다른 열쇠) · 로그인해 본 기기 이름들 · 저장 폴더 · 투표 끝 알림 · 방 시작 시간 · 반복 할 일에서 생긴 할 일
  for (const [tb, col, type] of [['users', 'timetable', 'TEXT'], ['users', 'login2fa', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'login_totp', 'TEXT'], ['users', 'devices', 'TEXT'], ['saves', 'folder', 'TEXT'], ['polls', 'noted', 'INTEGER NOT NULL DEFAULT 0'], ['study_rooms', 'starts_at', 'INTEGER'], ['study_rooms', 'starts_noted', 'INTEGER NOT NULL DEFAULT 0'], ['todos', 'rule_id', 'INTEGER'],
    // 여덟째 묶음: 과제 메모 · 과목별 목표(JSON, 분) · 로그인 예비 코드(되돌릴 수 없게 바꾼 것) · 기기에 붙인 이름 · 모임 할 일 맡은 사람 · 모임 일정 하루 전 알림
    ['tasks', 'memo', 'TEXT'], ['users', 'subj_goals', 'TEXT'], ['users', 'login_backup', 'TEXT'], ['sessions', 'label', 'TEXT'], ['meet_todos', 'who_id', 'INTEGER'], ['meet_events', 'noted', 'INTEGER NOT NULL DEFAULT 0']]) addCol(tb, col, type)
  // 운영진에게만 보낸 글(12-04): 힘든 낱말이 있었는지 · 운영진 답(보낸 사람 알림으로 한 번) — 예전 쪽지는 '힘든 낱말' 판에서만 보낼 수 있었어서 crisis 기본값은 1 (새 쪽지는 늘 값을 넣어요)
  for (const [tb, col, type] of [['messages', 'crisis', 'INTEGER NOT NULL DEFAULT 1'], ['messages', 'reply', 'TEXT'], ['messages', 'reply_by', 'INTEGER'], ['messages', 'reply_at', 'INTEGER']]) addCol(tb, col, type)
  // 공지 읽음(수만 세요) · 반복 할 일을 그날만 건너뛴 것
  db.exec(`CREATE TABLE IF NOT EXISTS notice_reads (notice_id INTEGER NOT NULL, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (notice_id, user_id));
    CREATE TABLE IF NOT EXISTS rule_skips (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, rule_id INTEGER NOT NULL, day TEXT NOT NULL, PRIMARY KEY (user_id, rule_id, day));`)
  db.exec(`CREATE INDEX IF NOT EXISTS posts_user ON posts(user_id, id);
    CREATE INDEX IF NOT EXISTS posts_meet ON posts(meet_id, id);
    CREATE INDEX IF NOT EXISTS comments_user ON comments(user_id, id);
    CREATE INDEX IF NOT EXISTS reports_target ON reports(type, target, status);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS study_room ON study(room, ended_at);
    CREATE INDEX IF NOT EXISTS media_post ON media(post_id);`)
  // 2026-12-02 부하 시험 (회원 2000 · 동시 접속 3000): 글 쓸 때마다 표 전체를 훑던 질의 · 첫 화면 고정 글 · 공부 중인 사람 수를 색인으로
  db.exec(`CREATE INDEX IF NOT EXISTS posts_created ON posts(created_at);
    CREATE INDEX IF NOT EXISTS posts_edited ON posts(edited_at) WHERE edited_at IS NOT NULL;
    CREATE INDEX IF NOT EXISTS posts_pinned ON posts(id) WHERE pinned = 1;
    CREATE INDEX IF NOT EXISTS comments_created ON comments(created_at);
    CREATE INDEX IF NOT EXISTS comments_edited ON comments(edited_at) WHERE edited_at IS NOT NULL;
    CREATE INDEX IF NOT EXISTS answers_created ON answers(created_at);
    CREATE INDEX IF NOT EXISTS chats_created ON chats(created_at);
    CREATE INDEX IF NOT EXISTS study_open ON study(ping_at) WHERE ended_at IS NULL;
    CREATE INDEX IF NOT EXISTS users_seen ON users(seen_at);`)
  // 2026-12-02 부하 시험 2차: 광장 · 같이 공부하기 방이 정렬 없이 새 것부터 읽고 바로 멈추게 (오늘의 답 · 지금 공부 중 · 방별 지금 공부 중)
  db.exec(`CREATE INDEX IF NOT EXISTS answers_day ON answers(day, id);
    CREATE INDEX IF NOT EXISTS study_live ON study(started_at) WHERE ended_at IS NULL;
    CREATE INDEX IF NOT EXISTS study_room_live ON study(room, started_at) WHERE ended_at IS NULL;`)
  // 2026-12-02 동접 5,000: 운영실 대시보드의 날짜별 · 과목별 공부 시간이 '그날 뒤에 끝난 기록'만 읽게 ('끝난 시각' = 끝났으면 그때, 아니면 마지막 소식 + 10분)
  //   600000 은 server.mjs 의 STALE(10분)과 같아야 해요 — 질의의 식과 글자까지 같아야 색인을 써요. 공부 기록 1년 치(255만 줄)에서 1.2초 → 19ms
  db.exec('CREATE INDEX IF NOT EXISTS study_end ON study(COALESCE(ended_at, ping_at + 600000), started_at, ended_at, ping_at)')
  const cache = new Map()
  const st = (sql) => {
    let s = cache.get(sql)
    if (!s) cache.set(sql, (s = db.prepare(sql)))
    return s
  }
  return {
    db,
    run: (sql, ...a) => st(sql).run(...a),
    get: (sql, ...a) => st(sql).get(...a),
    all: (sql, ...a) => st(sql).all(...a),
    tx(fn) {
      db.exec('BEGIN')
      try {
        const r = fn()
        db.exec('COMMIT')
        return r
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
  }
}
