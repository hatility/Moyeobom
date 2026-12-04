// 운영실 '실시간 현황' · '위험 신호' · 비상 스위치 (2026-12-02 · 동접 5,000 준비): server.mjs 가 도우미를 넘겨 길만 더해요
//   실시간: lib/live.mjs (메모리에만 · 이름 · 아이디 · IP 없음, 로그인 실패 · 가입은 되돌릴 수 없는 IP 꼬리표만) + DB · 백업 · 연결 수
//   위험 신호: 이름표와 숫자만 — 실명 · IP 는 지금처럼 '실명 보기' · 'IP 보기'(다른 운영진 확인 · 30분 · 기록) 뒤에만
//   비상 스위치: 도배 · 몰려오는 공격 때 '글쓰기 잠시 멈춤(운영진 빼고)' · '가입 잠시 멈춤' — 끝나는 시각 · 까닭 · 기록, 사이트 위에 안내
import { statSync } from 'node:fs'
import { join } from 'node:path'
import * as live from './live.mjs'

const PAUSE = { write: 'pause_write', signup: 'pause_signup' }
const MINUTES = [0, 15, 30, 60, 180, 720]
// 멈추는 쓰기: 글 · 댓글 · 고치기 · 오늘의 질문 답 · 손님 글 · 공부방 채팅 · 강의 질문 · 모임 만들기 (지우기 · 신고 · 차단 · 공부 기록 · 할 일은 그대로)
const WRITE_RE = /^\/api\/(posts(\/\d+(\/comments)?)?|comments\/\d+|answers|guest\/(posts|comments)|study\/room\/[^/]+\/chat|lessons\/\d+\/questions|meets)$/

export function installOps(k) {
  const { on, get, all, fail, now, audit, setting, tagName, liveCount, dbBytes, backupFiles, DATA, DAY, dayOf, conns, guestId, ageBand, intId } = k
  const pauseOf = (kind) => {
    try {
      const v = JSON.parse(setting(PAUSE[kind]) || 'null')
      return v && v.until > now() ? v : null
    } catch {
      return null
    }
  }
  const pauseInfo = () => ({ write: pauseOf('write'), signup: pauseOf('signup') })
  const hm = (ms) => new Date(ms).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' })
  const pauseMsg = (kind) => {
    const p = pauseOf(kind)
    return p ? `운영진이 ${kind === 'write' ? '글쓰기' : '가입'}를 잠시 멈췄어요 · ${hm(p.until)}까지${p.reason ? ` · ${p.reason}` : ''}` : ''
  }
  // 요청마다 부르는 문지기: 멈춘 동안 회원 · 손님의 쓰기를 막아요 (운영진은 그대로 · 읽기 · 지우기는 그대로)
  //   423(잠김): 503 이면 앱이 '프록시 문제'로 알고 다시 해 봐요
  const gate = (m, path, staff) => {
    if (m === 'GET' || staff) return
    if ((m === 'POST' || m === 'PUT') && WRITE_RE.test(path) && pauseOf('write')) fail(423, 'paused', pauseMsg('write'))
    if (m === 'POST' && path === '/api/signup' && pauseOf('signup')) fail(423, 'paused', pauseMsg('signup'))
  }
  // 오늘 가장 많았던 동시 접속: 10초마다 지금 들어온 사람 수를 적어요
  setInterval(() => live.notePeak(liveCount(), dayOf()), 10_000).unref()

  on('GET', '/api/admin/live', async () => {
    const files = backupFiles()
    const last = files.at(-1)
    const bstat = last ? statSync(join(DATA, 'backups', last)) : null
    let wal = 0
    try { wal = statSync(join(DATA, 'moyeobom.db-wal')).size } catch {}
    return {
      ...live.snapshot({ conns: await conns(), live: liveCount() }),
      up: Math.round(process.uptime()), node: process.version,
      db: { bytes: dbBytes(), wal },
      backup: bstat ? { at: bstat.mtimeMs, bytes: bstat.size, n: files.length } : null,
      pause: pauseInfo(),
    }
  }, 'staff')

  // 위험 신호: 지켜볼 회원을 숫자로만 (판단은 운영진이 회원 쪽에서 · 이 화면에서 바로 벌주지 않아요)
  on('GET', '/api/admin/risk', () => {
    const t = now()
    const w = t - 7 * DAY
    const d = t - DAY
    const g = guestId()
    const who = (rows) => rows.map((r) => {
      const u = get('SELECT id, kind, animal, mod, rank, status, warns, created_at, seen_at, birth, role FROM users WHERE id = ?', r.id)
      return u && u.status !== 'left' ? { id: u.id, name: tagName(u), kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank, status: u.status, warns: u.warns, staff: u.role !== 'member', ageBand: ageBand(u.birth), joined: u.created_at, seen: u.seen_at, n: r.n, items: r.items, last: r.last } : null
    }).filter(Boolean)
    // 사람이 한 신고만 (사전이 스스로 올린 것은 아래 '사전에 걸린 것'으로)
    const reported = all(`SELECT owner AS id, COUNT(*) n, COUNT(DISTINCT type || ':' || target) items, MAX(created_at) last FROM (
        SELECT r.type, r.target, r.created_at, CASE r.type WHEN 'post' THEN (SELECT user_id FROM posts WHERE id = r.target) WHEN 'comment' THEN (SELECT user_id FROM comments WHERE id = r.target)
          WHEN 'answer' THEN (SELECT user_id FROM answers WHERE id = r.target) WHEN 'chat' THEN (SELECT user_id FROM chats WHERE id = r.target) END owner
        FROM reports r WHERE r.created_at > ? AND r.reporter IS NOT NULL)
      WHERE owner IS NOT NULL AND owner <> ? GROUP BY owner ORDER BY n DESC LIMIT 10`, w, g)
    const blocked = all('SELECT blocked AS id, COUNT(*) n FROM blocks WHERE blocked <> ? GROUP BY blocked HAVING n >= 2 ORDER BY n DESC LIMIT 10', g)
    const prof = all(`SELECT user_id AS id, COUNT(*) n, MAX(created_at) last FROM (
        SELECT user_id, created_at FROM posts WHERE orig IS NOT NULL AND created_at > ? UNION ALL SELECT user_id, created_at FROM comments WHERE orig IS NOT NULL AND created_at > ?
        UNION ALL SELECT user_id, created_at FROM answers WHERE orig IS NOT NULL AND created_at > ? UNION ALL SELECT user_id, created_at FROM chats WHERE orig IS NOT NULL AND created_at > ?)
      WHERE user_id <> ? GROUP BY user_id ORDER BY n DESC LIMIT 10`, w, w, w, w, g)
    // 갓 가입(하루 안)했는데 빨리 많이 쓰는 회원: 글 + 댓글 + 채팅 5개 넘게
    const fresh = all(`SELECT u.id, (SELECT COUNT(*) FROM posts WHERE user_id = u.id AND created_at > ?) + (SELECT COUNT(*) FROM comments WHERE user_id = u.id AND created_at > ?)
        + (SELECT COUNT(*) FROM chats WHERE user_id = u.id AND created_at > ?) n, u.created_at last FROM users u WHERE u.created_at > ? AND u.role = 'member' AND u.status <> 'left'`, d, d, d, d)
      .filter((x) => x.n >= 5).sort((a, b) => b.n - a.n).slice(0, 10)
    const sanctioned = all('SELECT user_id AS id, COUNT(*) n, MAX(created_at) last FROM actions WHERE created_at > ? AND canceled = 0 GROUP BY user_id ORDER BY last DESC LIMIT 10', t - 30 * DAY)
    return {
      reported: who(reported), blocked: who(blocked), prof: who(prof), fresh: who(fresh), sanctioned: who(sanctioned),
      counts: {
        openReports: get("SELECT COUNT(DISTINCT type || ':' || target) n FROM reports WHERE status = 'open'").n,
        reports7: get('SELECT COUNT(*) n FROM reports WHERE created_at > ? AND reporter IS NOT NULL', w).n,
        prof7: prof.reduce((s, r) => s + r.n, 0),
        newMembers1: get("SELECT COUNT(*) n FROM users WHERE created_at > ? AND role = 'member'", d).n,
        suspended: get("SELECT COUNT(*) n FROM users WHERE status = 'suspended'").n,
      },
    }
  }, 'staff')

  // 회원 제어판의 숫자 한 줄: 판단에 쓰는 것만 (공부 기록은 '본인만 · 운영진도 못 봄' 약속대로 넣지 않아요)
  on('GET', '/api/admin/members/:id/facts', ({ p }) => {
    const id = intId(p.id)
    const u = get('SELECT id, status, seen_at, created_at, chat_on FROM users WHERE id = ?', id)
    if (!u || u.status === 'left' || id === guestId()) fail(404, 'gone', '없는 사람이에요')
    const n = (sql, ...a) => get(sql, ...a).n
    const w = now() - 7 * DAY
    const theirs = `((r.type = 'post' AND r.target IN (SELECT id FROM posts WHERE user_id = ?)) OR (r.type = 'comment' AND r.target IN (SELECT id FROM comments WHERE user_id = ?))
      OR (r.type = 'answer' AND r.target IN (SELECT id FROM answers WHERE user_id = ?)) OR (r.type = 'chat' AND r.target IN (SELECT id FROM chats WHERE user_id = ?)))`
    return {
      posts: n('SELECT COUNT(*) n FROM posts WHERE user_id = ? AND deleted = 0', id),
      comments: n('SELECT COUNT(*) n FROM comments WHERE user_id = ? AND deleted = 0', id),
      answers: n('SELECT COUNT(*) n FROM answers WHERE user_id = ? AND deleted = 0', id),
      chats: n('SELECT COUNT(*) n FROM chats WHERE user_id = ? AND deleted = 0', id),
      hidden: n('SELECT (SELECT COUNT(*) FROM posts WHERE user_id = ? AND hidden = 1 AND deleted = 0) + (SELECT COUNT(*) FROM comments WHERE user_id = ? AND hidden = 1 AND deleted = 0) n', id, id),
      reported7: n(`SELECT COUNT(*) n FROM reports r WHERE r.reporter IS NOT NULL AND r.created_at > ? AND ${theirs}`, w, id, id, id, id),
      reportedAll: n(`SELECT COUNT(*) n FROM reports r WHERE r.reporter IS NOT NULL AND ${theirs}`, id, id, id, id),
      prof7: n(`SELECT (SELECT COUNT(*) FROM posts WHERE user_id = ? AND orig IS NOT NULL AND created_at > ?) + (SELECT COUNT(*) FROM comments WHERE user_id = ? AND orig IS NOT NULL AND created_at > ?)
        + (SELECT COUNT(*) FROM answers WHERE user_id = ? AND orig IS NOT NULL AND created_at > ?) + (SELECT COUNT(*) FROM chats WHERE user_id = ? AND orig IS NOT NULL AND created_at > ?) n`, id, w, id, w, id, w, id, w),
      madeReports: n('SELECT COUNT(*) n FROM reports WHERE reporter = ?', id),
      blockedBy: n('SELECT COUNT(*) n FROM blocks WHERE blocked = ?', id),
      blocks: n('SELECT COUNT(*) n FROM blocks WHERE user_id = ?', id),
      meets: n('SELECT COUNT(*) n FROM meet_members WHERE user_id = ?', id),
      sessions: n('SELECT COUNT(*) n FROM sessions WHERE user_id = ?', id),
      seen: u.seen_at, chatOn: !!u.chat_on,
    }
  }, 'staff')

  on('POST', '/api/admin/pause', ({ user, body: b }) => {
    if (typeof b.kind !== 'string' || !Object.hasOwn(PAUSE, b.kind)) fail(400, 'kind', '모르는 스위치예요') // 'constructor' 가 Object 의 것을 집어 설정에 엉뚱한 줄을 쓰던 것 (12-04)
    const min = Number(b.minutes)
    if (!MINUTES.includes(min)) fail(400, 'minutes', '얼마나 멈출지 골라 주세요')
    const reason = String(b.reason || '').replace(/\s+/g, ' ').trim().slice(0, 60)
    if (min === 0) {
      setting(PAUSE[b.kind], 'null')
      audit(user.id, `pause-${b.kind}-off`, '')
    } else {
      setting(PAUSE[b.kind], JSON.stringify({ until: now() + min * 60_000, reason, by: user.id, at: now(), minutes: min }))
      audit(user.id, `pause-${b.kind}`, `${min}분${reason ? ` · ${reason}` : ''}`)
    }
    return pauseInfo()
  }, 'staff')

  return { gate, pauseInfo, track: live.track, routeKey: live.routeKey, loginFail: live.loginFail, signup: live.signup, limited: live.limited }
}
