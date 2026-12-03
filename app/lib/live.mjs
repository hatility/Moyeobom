// 운영실 '실시간 현황' (2026-12-02): 서버가 지금 어떤지 메모리에만 모아요 — 다시 켜면 처음부터
//   요청 수 · 빠르기(50 · 95 · 99%) · 상태(2xx~5xx · 401 · 403 · 404 · 429) · 느린 길 · 많이 부른 길 · 막힌 요청 종류
//   로그인 실패 · 가입 몰림(IP 는 되돌릴 수 없는 꼬리표만) · 이벤트 루프 지연 · CPU · 메모리 · 연결 수 · 오늘 가장 많았던 동시 접속
//   이름 · 아이디 · IP · 글 내용은 남기지 않아요 (개인정보 처리방침 '운영 기록' 범위 안)
import { monitorEventLoopDelay } from 'node:perf_hooks'
import { readFileSync } from 'node:fs'

// 메모리 한도: 도커(cgroup v2 · v1)가 정한 값 · 맥에서 바로 켜면 없어요(null)
const LIMIT_MB = (() => {
  for (const f of ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory/memory.limit_in_bytes']) {
    try {
      const v = Number(readFileSync(f, 'utf8').trim())
      if (v > 0 && v < 2 ** 50) return Math.round(v / 1048576)
    } catch {}
  }
  return null
})()

const STEP = 10_000 // 10초 한 칸
const SPAN = 60 // 10분 = 60칸
const SAMPLE = 300 // 칸마다 빠르기 표본
const cells = [] // { t, n, ms: [], codes: {} , e5, l4 }
const routes = new Map() // 길 → { t: [], ms: [], s: [] } (최근 표본 · 길마다 200개)
const events = { login: [], signup: [], limit: [] } // { t, k } (하루 · 많아도 2만 개)
const peak = { day: '', n: 0, at: 0 }
let cpuPct = 0
const loop = monitorEventLoopDelay({ resolution: 20 })
loop.enable()
let loopLast = { p50: 0, p95: 0, max: 0 }
let cpu0 = process.cpuUsage()
let t0 = performance.now()
setInterval(() => {
  const c = process.cpuUsage(cpu0)
  const dt = performance.now() - t0
  cpuPct = Math.round(((c.user + c.system) / 1000 / dt) * 100) // 한 코어 = 100% (비밀번호 계산 · 압축은 일꾼이 따로 써서 100 을 넘을 수 있어요)
  cpu0 = process.cpuUsage()
  t0 = performance.now()
  loopLast = { p50: loop.percentile(50) / 1e6, p95: loop.percentile(95) / 1e6, max: loop.max / 1e6 }
  loop.reset()
}, 5000).unref()

const cellNow = (t) => {
  const start = t - (t % STEP)
  let c = cells.at(-1)
  if (!c || c.t !== start) {
    cells.push((c = { t: start, n: 0, ms: [], codes: {}, e5: 0, l4: 0 }))
    if (cells.length > SPAN) cells.shift()
  }
  return c
}
// 주소 → 길 이름: 숫자 · 방 번호 · 긴 꼬리는 :id 로 (사람마다 다른 주소가 길 목록을 채우지 않게)
export const routeKey = (method, path) => (path.startsWith('/api/') ? `${method} ${path.replace(/\/(?:\d+|[rm]\d+|[0-9a-f]{16,}|[A-Za-z0-9_-]{20,})(?=\/|$)/g, '/:id')}` : path.startsWith('/media/') ? `${method} /media` : `${method} 화면 · 파일`)

export function record(key, status, ms, t = Date.now()) {
  const c = cellNow(t)
  c.n++
  if (c.ms.length < SAMPLE) c.ms.push(ms)
  else c.ms[(c.n * 7919) % SAMPLE] = ms // 표본을 고르게 바꿔 넣어요
  const cls = `${Math.floor(status / 100)}xx`
  c.codes[cls] = (c.codes[cls] || 0) + 1
  if ([401, 403, 404, 429].includes(status)) c.codes[status] = (c.codes[status] || 0) + 1
  if (status >= 500) c.e5++
  if (status === 429) c.l4++
  let r = routes.get(key)
  if (!r) {
    if (routes.size > 600) return // 길 이름이 너무 많아지면(이상한 주소를 마구 부를 때) 더 모으지 않아요
    routes.set(key, (r = { t: [], ms: [], s: [] }))
  }
  r.t.push(t)
  r.ms.push(ms)
  r.s.push(status)
  if (r.t.length > 200) r.t.shift(), r.ms.shift(), r.s.shift()
}
// 요청 하나를 재요: 끝날 때 길 · 상태 · 걸린 시간을 적어요
export function track(req, res, key) {
  const t = performance.now()
  res.once('finish', () => record(key, res.statusCode, performance.now() - t))
}
const push = (arr, k) => {
  const t = Date.now()
  arr.push({ t, k })
  if (arr.length > 20_000) arr.splice(0, arr.length - 20_000)
}
export const loginFail = (tag) => push(events.login, tag || '?')
export const signup = (tag) => push(events.signup, tag || '?')
export const limited = (key) => push(events.limit, String(key).split(':')[0] || '?') // 'login:…' → login (사람 · 주소는 버려요)
// 오늘 가장 많았던 동시 접속 (지금 들어온 사람 수를 10초마다 받아요)
export function notePeak(n, day) {
  if (peak.day !== day) Object.assign(peak, { day, n: 0, at: 0 })
  if (n > peak.n) Object.assign(peak, { n, at: Date.now() })
}

const pct = (a, q) => {
  if (!a.length) return 0
  const s = Float64Array.from(a).sort()
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]
}
const r1 = (x) => Math.round(x * 10) / 10
const topCount = (arr, since, n = 6) => {
  const m = new Map()
  for (const e of arr) if (e.t > since) m.set(e.k, (m.get(e.k) || 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => ({ k, n: c }))
}
const countSince = (arr, since) => {
  let n = 0
  for (let i = arr.length - 1; i >= 0 && arr[i].t > since; i--) n++
  return n
}

export function snapshot({ conns = null, live = 0 } = {}) {
  const t = Date.now()
  const recent = cells.filter((c) => c.t > t - 5 * 60_000)
  const last1 = cells.filter((c) => c.t > t - 60_000)
  const ms5 = recent.flatMap((c) => c.ms)
  const codes = {}
  for (const c of recent) for (const [k, v] of Object.entries(c.codes)) codes[k] = (codes[k] || 0) + v
  const n1 = last1.reduce((s, c) => s + c.n, 0)
  const since10 = t - 10 * 60_000
  const per = [...routes].map(([key, r]) => {
    const ms = []
    let e5 = 0
    let l4 = 0
    for (let i = 0; i < r.t.length; i++) if (r.t[i] > since10) {
      ms.push(r.ms[i])
      if (r.s[i] >= 500) e5++
      if (r.s[i] === 429) l4++
    }
    return { key, n: ms.length, p95: r1(pct(ms, 0.95)), max: r1(ms.length ? Math.max(...ms) : 0), e5, l4 }
  }).filter((x) => x.n)
  const m = process.memoryUsage()
  return {
    at: t,
    rps: r1(n1 / Math.max(1, Math.min(60, (t - (last1[0]?.t ?? t)) / 1000 + STEP / 1000))),
    p50: r1(pct(ms5, 0.5)), p95: r1(pct(ms5, 0.95)), p99: r1(pct(ms5, 0.99)),
    n5: recent.reduce((s, c) => s + c.n, 0), codes,
    series: cells.filter((c) => c.t > since10).map((c) => ({ t: c.t, n: c.n, p95: r1(pct(c.ms, 0.95)), e5: c.e5, l4: c.l4 })),
    slow: per.filter((x) => x.n >= 5).sort((a, b) => b.p95 - a.p95).slice(0, 8),
    busy: per.sort((a, b) => b.n - a.n).slice(0, 8),
    limited: topCount(events.limit, t - 3_600_000, 8),
    login: { h1: countSince(events.login, t - 3_600_000), h24: countSince(events.login, t - 86_400_000), top: topCount(events.login, t - 86_400_000, 5) },
    signup: { h1: countSince(events.signup, t - 3_600_000), h24: countSince(events.signup, t - 86_400_000), top: topCount(events.signup, t - 3_600_000, 5) },
    sys: { cpu: cpuPct, rss: Math.round(m.rss / 1048576), heap: Math.round(m.heapUsed / 1048576), limit: LIMIT_MB, loop: { p50: r1(loopLast.p50), p95: r1(loopLast.p95), max: r1(loopLast.max) }, conns },
    live, peak: { n: Math.max(peak.n, live), at: peak.n >= live ? peak.at : t },
  }
}

// 스스로 점검: node lib/live.mjs (경로에 한글이 있으면 import.meta.url 이 %인코딩이라 경로로 견줘요)
if (process.argv[1] && (await import('node:url')).fileURLToPath(import.meta.url) === (await import('node:path')).resolve(process.argv[1])) {
  const assert = (await import('node:assert')).strict
  assert.equal(routeKey('GET', '/api/posts/123/comments'), 'GET /api/posts/:id/comments')
  assert.equal(routeKey('GET', '/api/study/room/r12'), 'GET /api/study/room/:id')
  assert.equal(routeKey('GET', '/app.js'), 'GET 화면 · 파일')
  for (let i = 0; i < 50; i++) record('GET /api/feed', i === 0 ? 500 : 200, i)
  record('POST /api/login', 429, 3)
  limited('login:1.2.3.4')
  loginFail('abcd1234')
  signup('abcd1234')
  notePeak(12, '2026-12-02')
  const s = snapshot({ live: 5 })
  assert.equal(s.n5, 51)
  assert.equal(s.codes['5xx'], 1)
  assert.equal(s.codes[429], 1)
  assert.equal(s.limited[0].k, 'login')
  assert.equal(s.login.h1, 1)
  assert.equal(s.peak.n, 12)
  assert.ok(s.busy[0].key === 'GET /api/feed' && s.busy[0].e5 === 1)
  console.log('live.mjs 스스로 점검 통과')
  process.exit(0)
}
