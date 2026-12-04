// 여섯째 묶음에서 더한 길: 공지 모아 보기 · 특별 게시판 · 공부 목표 · 플래너 · 시험 범위 · 과목별 통계 ·
// 내 댓글 · 내 답 달력 · 내 일정 · 내 신고 · 한 달 돌아보기 · 운영실 한눈에(통계)
// server.mjs 가 가진 도우미를 받아서 길만 더해요 (DB 틀은 lib/core.mjs)
export const BOARD_COLORS = ['#E2487B', '#4F86F0', '#3FAF6E', '#E0A800', '#9B7BEA', '#F08A5D', '#2FB5A8', '#6B7280']

export function installMore(k) {
  const { on, get, all, run, fail, str, intId, limit, now, audit, dayOf, dayStart, addDays, DAY, STALE, tagName, author, realDay, SUBJECTS, KO, TABLE, studyOf, overlap, minsOn, BASE_TOPICS, boardOpen, dropBoards, kstTime, questionOf, badgesOf, meetRole, pinnedOf, ageOf, liveCount, seasonOut, dbBytes, checked } = k
  const n = (sql, ...a) => get(sql, ...a).n
  if (STALE !== 600_000) throw new Error('STALE 을 바꾸면 lib/core.mjs 의 study_end 색인(600000)도 같은 값으로 바꿔 주세요') // 색인과 질의의 식이 같아야 색인을 써요
  const ymOk = (v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(v || ''))
  const nextYm = (ym) => {
    const [y, m] = ym.split('-').map(Number)
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  }
  const prevYm = (ym) => {
    const [y, m] = ym.split('-').map(Number)
    return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  }
  // 고를 수 있는 달: 가입한 달부터 이번 달까지 (없는 달 · 앞날은 이번 달로)
  const monthOf = (user, v) => {
    const cur = dayOf().slice(0, 7)
    const first = dayOf(user.created_at).slice(0, 7)
    return ymOk(v) && v >= first && v <= cur ? v : cur
  }
  const sessionsIn = (uid, a, z) => all('SELECT * FROM study WHERE user_id = ? AND started_at < ? AND COALESCE(ended_at, ping_at + ?) > ?', uid, z, STALE, a)

  // ── 공지 모아 보기 (누구나) ──
  const noticeOut = (r) => ({ id: r.id, title: r.title || null, text: r.text, body: r.body || null, images: r.images ? JSON.parse(r.images) : [], alts: r.images ? JSON.parse(r.images).map((m) => get('SELECT alt FROM media WHERE id = ?', m)?.alt || '') : [], popup: !!r.popup, createdAt: r.created_at, startsAt: r.starts_at, endsAt: r.ends_at })
  on('GET', '/api/notices', ({ user }) => {
    const t = now()
    const rows = all('SELECT * FROM notices WHERE (starts_at IS NULL OR starts_at <= ?) AND created_at > ? ORDER BY id DESC LIMIT 60', t, t - 365 * DAY)
    const live = (r) => r.active && (!r.ends_at || r.ends_at > t)
    return { now: rows.filter(live).map(noticeOut), past: rows.filter((r) => !live(r)).slice(0, 30).map(noticeOut), pinned: pinnedOf(user?.id || 0) }
  }, 'reader')

  // ── 특별 게시판 (운영진) ──
  const boardOut = (b) => ({ id: b.id, tag: b.tag, desc: b.desc, color: b.color, startsAt: b.starts_at, endsAt: b.ends_at, createdAt: b.created_at, open: boardOpen(b), soon: !!b.starts_at && b.starts_at > now(), posts: b.posts ?? 0 })
  on('GET', '/api/admin/boards', () => ({ colors: BOARD_COLORS, list: all('SELECT b.*, (SELECT COUNT(*) FROM posts p WHERE p.topic = b.tag AND p.deleted = 0) posts FROM boards b WHERE b.active = 1 ORDER BY b.id DESC').map(boardOut) }), 'staff')
  on('POST', '/api/admin/boards', ({ user, body: b }) => {
    const name = str(b.tag, 11, '게시판 이름', 2).replace(/^#+/, '')
    if (!/^[가-힣A-Za-z0-9]{2,10}$/.test(name)) fail(400, 'tag', '이름은 한글 · 영문 · 숫자 2~10자로 지어 주세요 (띄어쓰기 없이)')
    const tag = `#${name}`
    if (BASE_TOPICS.includes(tag) || get('SELECT 1 FROM boards WHERE tag = ?', tag)) fail(409, 'dup', '같은 이름의 #주제가 이미 있어요')
    const desc = str(b.desc, 40, '설명')
    checked(tag, desc)
    const color = BOARD_COLORS.includes(b.color) ? b.color : BOARD_COLORS[0]
    const from = kstTime(b.from)
    const until = kstTime(b.until)
    if (until && until <= Math.max(from || 0, now())) fail(400, 'until', '닫는 때는 여는 때 · 지금보다 뒤여야 해요')
    if (all('SELECT * FROM boards WHERE active = 1').filter((x) => !x.ends_at || x.ends_at > now()).length >= 4) fail(400, 'many', '특별 게시판은 4개까지 함께 열어요. 끝난 것을 닫아 주세요')
    run('INSERT INTO boards(tag, desc, color, starts_at, ends_at, created_by, created_at) VALUES(?, ?, ?, ?, ?, ?, ?)', tag, desc, color, from, until, user.id, now())
    audit(user.id, 'board', tag, desc)
    dropBoards()
    return { ok: true }
  }, 'staff')
  // close: 지금 닫기(읽기만 남아요) · until: 닫는 때 바꾸기(다시 열기도) · remove: 글이 하나도 없을 때만 없애기
  on('POST', '/api/admin/boards/:id', ({ user, p, body: b }) => {
    const r = get('SELECT * FROM boards WHERE id = ? AND active = 1', intId(p.id))
    if (!r) fail(404, 'gone', '없는 게시판이에요')
    if (b.action === 'close') run('UPDATE boards SET ends_at = ? WHERE id = ?', now(), r.id)
    else if (b.action === 'until') {
      const until = b.until ? kstTime(b.until) : null
      if (b.until && (!until || until <= now())) fail(400, 'until', '닫는 때는 지금보다 뒤여야 해요')
      run('UPDATE boards SET ends_at = ? WHERE id = ?', until, r.id)
    } else if (b.action === 'remove') {
      if (n('SELECT COUNT(*) n FROM posts WHERE topic = ?', r.tag)) fail(400, 'posts', '글이 있는 게시판은 없앨 수 없어요. 닫으면 읽기만 남아요')
      run('DELETE FROM boards WHERE id = ?', r.id)
      run('DELETE FROM subs WHERE topic = ?', r.tag)
    } else fail(400, 'action', '잘못된 요청이에요')
    audit(user.id, `board-${b.action}`, r.tag)
    dropBoards()
    return { ok: true }
  }, 'staff')

  // ── 내 공부 목표 (하루 · 한 주, 분) ──
  on('POST', '/api/me/goal', ({ user, body: b }) => {
    limit(`goal:${user.id}`, 20, 60_000)
    const day = Number(b.day)
    const week = Number(b.week || 0)
    if (!Number.isInteger(day) || day < 10 || day > 960) fail(400, 'goal', '하루 목표는 10분부터 16시간 사이로 정해 주세요')
    if (!Number.isInteger(week) || week < 0 || week > 6720) fail(400, 'goal', '한 주 목표는 112시간까지 정할 수 있어요')
    run('UPDATE users SET goal_day = ?, goal_week = ? WHERE id = ?', day, week || null, user.id)
    return studyOf({ ...user, goal_day: day, goal_week: week || null })
  }, 'user')

  // ── 플래너: 한 주(월~일)의 할 일 · 공부 시간 · D-day · 내 모임 일정 ──
  const weekFrom = (v) => {
    const today = dayOf()
    const base = realDay(v) && v >= addDays(today, -366) && v <= addDays(today, 60) ? v : today
    return addDays(base, -((new Date(`${base}T12:00:00+09:00`).getUTCDay() + 6) % 7))
  }
  const myEvents = (uid, a, z) => all("SELECT e.id, e.title, e.day, e.time, m.id AS meetId, m.name AS meet FROM meet_events e JOIN meets m ON m.id = e.meet_id JOIN meet_members x ON x.meet_id = m.id AND x.user_id = ? AND x.status = 'ok' WHERE m.status = 'ok' AND e.day >= ? AND e.day <= ? ORDER BY e.day, e.time", uid, a, z)
  on('GET', '/api/planner', ({ user, q }) => {
    limit(`plan:${user.id}`, 120, 60_000)
    const t = now()
    const from = weekFrom(q.from)
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
    const todos = all('SELECT id, day, text, subject, minutes, done FROM todos WHERE user_id = ? AND day >= ? AND day <= ? ORDER BY day, id', user.id, days[0], days[6])
    const ss = sessionsIn(user.id, dayStart(days[0]), dayStart(days[6]) + DAY)
    const dd = all('SELECT id, title, day FROM ddays WHERE user_id = ? AND day >= ? AND day <= ?', user.id, days[0], days[6])
    const ev = myEvents(user.id, days[0], days[6])
    return {
      from, today: dayOf(t), prev: addDays(from, -7), next: addDays(from, 7), goal: user.goal_day || 180, goalWeek: user.goal_week || 0,
      days: days.map((d) => ({ day: d, mins: d > dayOf(t) ? 0 : minsOn(ss, d, t), todos: todos.filter((x) => x.day === d), ddays: dd.filter((x) => x.day === d), events: ev.filter((x) => x.day === d) })),
    }
  }, 'user')
  // 할 일을 다른 날로 옮기기 (오늘부터 60일 뒤까지)
  on('POST', '/api/todos/:id/move', ({ user, p, body: b }) => {
    limit(`tmove:${user.id}`, 60, 60_000)
    const today = dayOf()
    if (!realDay(b.day) || b.day < today || b.day > addDays(today, 60)) fail(400, 'day', '오늘부터 60일 뒤까지 옮길 수 있어요')
    if (n('SELECT COUNT(*) n FROM todos WHERE user_id = ? AND day = ?', user.id, b.day) >= 20) fail(400, 'many', '할 일은 하루 20개까지예요')
    run('UPDATE todos SET day = ? WHERE id = ? AND user_id = ?', b.day, intId(p.id), user.id)
    return { ok: true }
  }, 'user')

  // ── 시험 기간: D-day 마다 시험 범위 체크리스트 (나만 봐요) ──
  const examOut = (uid) => {
    const today = dayOf()
    const items = all('SELECT id, dday_id AS ddayId, subject, text, done FROM exam_items WHERE user_id = ? ORDER BY id', uid)
    return { subjects: SUBJECTS, ddays: all('SELECT id, title, day FROM ddays WHERE user_id = ? AND day >= ? ORDER BY day', uid, today).map((d) => ({ ...d, left: Math.round((dayStart(d.day) - dayStart(today)) / DAY), items: items.filter((x) => x.ddayId === d.id) })) }
  }
  on('GET', '/api/exam', ({ user }) => examOut(user.id), 'user')
  on('POST', '/api/exam/:dday/items', ({ user, p, body: b }) => {
    const d = get('SELECT id FROM ddays WHERE id = ? AND user_id = ?', intId(p.dday), user.id)
    if (!d) fail(404, 'gone', '없는 D-day 예요')
    limit(`exam:${user.id}`, 60, 60_000)
    const text = str(b.text, 40, '시험 범위')
    if (b.subject && !SUBJECTS.includes(b.subject)) fail(400, 'subject', '과목을 골라 주세요')
    if (n('SELECT COUNT(*) n FROM exam_items WHERE dday_id = ?', d.id) >= 40) fail(400, 'many', '시험 범위는 D-day 하나에 40개까지예요')
    run('INSERT INTO exam_items(user_id, dday_id, subject, text) VALUES(?, ?, ?, ?)', user.id, d.id, b.subject || null, text)
    return examOut(user.id)
  }, 'user')
  on('POST', '/api/exam/items/:id/toggle', ({ user, p }) => {
    run('UPDATE exam_items SET done = 1 - done WHERE id = ? AND user_id = ?', intId(p.id), user.id)
    return examOut(user.id)
  }, 'user')
  on('DELETE', '/api/exam/items/:id', ({ user, p }) => {
    run('DELETE FROM exam_items WHERE id = ? AND user_id = ?', intId(p.id), user.id)
    return examOut(user.id)
  }, 'user')

  // ── 과목별 통계: 한 달 (나만 봐요) ──
  function monthStudy(user, ym) {
    const t = now()
    const a = dayStart(`${ym}-01`)
    const z = dayStart(`${nextYm(ym)}-01`)
    const ss = sessionsIn(user.id, a, z)
    const by = {}
    for (const s of ss) {
      const m = overlap(s, a, z, t) / 60_000
      if (m > 0) by[s.subject] = (by[s.subject] || 0) + m
    }
    const today = dayOf(t)
    const count = Math.round((z - a) / DAY)
    const days = Array.from({ length: count }, (_, i) => {
      const d = `${ym}-${String(i + 1).padStart(2, '0')}`
      return d > today ? null : minsOn(ss, d, t)
    })
    const wd = [0, 0, 0, 0, 0, 0, 0] // 월~일
    days.forEach((m, i) => {
      if (m) wd[(new Date(`${ym}-${String(i + 1).padStart(2, '0')}T12:00:00+09:00`).getUTCDay() + 6) % 7] += m
    })
    const total = days.reduce((x, y) => x + (y || 0), 0)
    const studied = days.filter((x) => x > 0).length
    const best = days.reduce((m, x, i) => (x > (m?.mins || 0) ? { day: `${ym}-${String(i + 1).padStart(2, '0')}`, mins: x } : m), null)
    return { ym, first: new Date(`${ym}-01T12:00:00+09:00`).getUTCDay(), days, total, studied, best, weekdays: wd, bySubject: Object.entries(by).map(([s, m]) => [s, Math.round(m)]).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]) }
  }
  on('GET', '/api/study/stats', ({ user, q }) => {
    limit(`stats:${user.id}`, 60, 60_000) // 여섯 달을 다시 세는 일이라 조금 무거워요
    const ym = monthOf(user, q.ym)
    const cur = dayOf().slice(0, 7)
    const first = dayOf(user.created_at).slice(0, 7)
    const me = monthStudy(user, ym)
    const trend = []
    for (let m = cur, i = 0; i < 6 && m >= first; i++, m = prevYm(m)) trend.unshift({ ym: m, total: m === ym ? me.total : monthStudy(user, m).total })
    return { ...me, goal: user.goal_day || 180, prev: ym > first ? prevYm(ym) : null, next: ym < cur ? nextYm(ym) : null, trend }
  }, 'user')

  // ── 내 댓글 모아 보기 ──
  on('GET', '/api/me/comments', ({ user, q }) => {
    const before = Number(q.before) || 2 ** 52
    const rows = all('SELECT c.id, c.body, c.created_at, c.hidden, c.post_id, p.title, p.topic, p.meet_id, p.deleted AS pdel, p.hidden AS phid FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.user_id = ? AND c.deleted = 0 AND c.id < ? ORDER BY c.id DESC LIMIT 31', user.id, before)
    const list = rows.slice(0, 30)
    return {
      total: n('SELECT COUNT(*) n FROM comments WHERE user_id = ? AND deleted = 0', user.id),
      next: rows.length > 30 ? list.at(-1).id : null,
      // 글 제목: 지워졌거나 숨겨진 글, 지금은 못 들어가는 모임 글은 제목을 보여 주지 않아요
      list: list.map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, hidden: !!c.hidden, post: c.pdel || c.phid || (c.meet_id && !meetRole(c.meet_id, user.id)) ? null : { id: c.post_id, title: c.title, topic: c.meet_id ? '모임' : c.topic } })),
    }
  }, 'user')

  // ── 내가 답한 오늘의 질문: 한 달 달력 ──
  on('GET', '/api/me/answers', ({ user, q }) => {
    const ym = monthOf(user, q.ym)
    const cur = dayOf().slice(0, 7)
    const first = dayOf(user.created_at).slice(0, 7)
    const rows = all('SELECT id, day, body, hidden FROM answers WHERE user_id = ? AND deleted = 0 AND day >= ? AND day < ? ORDER BY day', user.id, `${ym}-01`, `${nextYm(ym)}-01`)
    const b = badgesOf(user)
    return {
      ym, first: new Date(`${ym}-01T12:00:00+09:00`).getUTCDay(), count: Math.round((dayStart(`${nextYm(ym)}-01`) - dayStart(`${ym}-01`)) / DAY), today: dayOf(),
      prev: ym > first ? prevYm(ym) : null, next: ym < cur ? nextYm(ym) : null,
      total: n('SELECT COUNT(*) n FROM answers WHERE user_id = ? AND deleted = 0', user.id), streak: b.streak, best: b.best,
      list: rows.map((r) => ({ id: r.id, day: r.day, body: r.body, hidden: !!r.hidden, question: questionOf(r.day).text })),
    }
  }, 'user')

  // ── 내 일정 달력: 내 모임 일정 + 내 D-day (한 달) ──
  on('GET', '/api/me/events', ({ user, q }) => {
    const cur = dayOf().slice(0, 7)
    const ym = ymOk(q.ym) && q.ym >= prevYm(cur) && q.ym <= `${Number(cur.slice(0, 4)) + 1}-${cur.slice(5)}` ? q.ym : cur
    const a = `${ym}-01`
    const z = addDays(`${nextYm(ym)}-01`, -1)
    return {
      ym, first: new Date(`${a}T12:00:00+09:00`).getUTCDay(), count: Number(z.slice(8)), today: dayOf(), prev: ym > prevYm(cur) ? prevYm(ym) : null, next: ym < `${Number(cur.slice(0, 4)) + 1}-${cur.slice(5)}` ? nextYm(ym) : null,
      events: myEvents(user.id, a, z).map((e) => ({ id: e.id, title: e.title, day: e.day, time: e.time, meetId: e.meetId, meet: e.meet })),
      ddays: all('SELECT id, title, day FROM ddays WHERE user_id = ? AND day >= ? AND day <= ? ORDER BY day', user.id, a, z),
      meets: n("SELECT COUNT(*) n FROM meet_members x JOIN meets m ON m.id = x.meet_id WHERE x.user_id = ? AND x.status = 'ok' AND m.status = 'ok'", user.id),
    }
  }, 'user')

  // ── 내 신고: 어떻게 처리됐는지 (신고 기록이 남아 있는 동안) ──
  on('GET', '/api/me/reports', ({ user }) => ({
    list: all('SELECT id, type, target, reason, created_at, status, result, handled_at FROM reports WHERE reporter = ? ORDER BY id DESC LIMIT 50', user.id).map((r) => {
      const row = TABLE[r.type] ? get(`SELECT * FROM ${TABLE[r.type]} WHERE id = ?`, r.target) : null
      const seen = row && !row.deleted && !row.hidden
      return {
        id: r.id, kind: KO[r.type] || '글', reason: r.reason, createdAt: r.created_at, handledAt: r.handled_at,
        state: r.status === 'open' ? 'open' : r.result === 'hidden' ? 'hidden' : !row || row.deleted ? 'gone' : 'kept', // 지워진 것을 '그대로 두기로 했어요'로 알리던 것 (12-04)
        link: seen && r.type === 'post' ? `#/post/${r.target}` : seen && r.type === 'comment' ? `#/post/${row.post_id}` : null,
        gone: !!row?.deleted,
      }
    }),
  }), 'user')

  // ── 한 달 돌아보기 (나만 봐요) ──
  on('GET', '/api/me/month', ({ user, q }) => {
    limit(`stats:${user.id}`, 60, 60_000)
    const ym = monthOf(user, q.ym)
    const cur = dayOf().slice(0, 7)
    const first = dayOf(user.created_at).slice(0, 7)
    const a = dayStart(`${ym}-01`)
    const z = dayStart(`${nextYm(ym)}-01`)
    const d0 = `${ym}-01`
    const d1 = `${nextYm(ym)}-01`
    const st = monthStudy(user, ym)
    const before = ym > first ? monthStudy(user, prevYm(ym)).total : null
    const refl = all('SELECT day, text, mood FROM reflections WHERE user_id = ? AND day >= ? AND day < ? ORDER BY day', user.id, d0, d1)
    const moods = {}
    for (const r of refl) if (r.mood) moods[r.mood] = (moods[r.mood] || 0) + 1
    return {
      ym, prev: ym > first ? prevYm(ym) : null, next: ym < cur ? nextYm(ym) : null, done: ym < cur,
      study: { total: st.total, studied: st.studied, best: st.best, top: st.bySubject.slice(0, 3), before, days: st.days, first: st.first },
      posts: n('SELECT COUNT(*) n FROM posts WHERE user_id = ? AND deleted = 0 AND created_at >= ? AND created_at < ?', user.id, a, z),
      comments: n('SELECT COUNT(*) n FROM comments WHERE user_id = ? AND deleted = 0 AND created_at >= ? AND created_at < ?', user.id, a, z),
      answers: n('SELECT COUNT(*) n FROM answers WHERE user_id = ? AND deleted = 0 AND day >= ? AND day < ?', user.id, d0, d1),
      todos: get('SELECT COUNT(*) n, IFNULL(SUM(done), 0) done FROM todos WHERE user_id = ? AND day >= ? AND day < ?', user.id, d0, d1),
      refl: { count: refl.length, moods, last: refl.slice(-3).reverse() },
    }
  }, 'user')

  // ── 운영실 한눈에: 모두 합친 수만 (이름 · 아이디 · IP 없음) ──
  const band = (birth) => {
    const a = ageOf(birth)
    return a < 0 ? '모름' : a < 19 ? '만 14~18' : a < 20 ? '만 19' : '만 20+' // 회원 화면과 같은 묶음 (더 잘게 나누지 않아요)
  }
  // 모두 합친 수(글 · 댓글 · 답 · 숨김 …): 표 전체를 세서 자료가 쌓일수록 느려져요(1년이면 0.4초쯤) → 1분 동안 기억해요
  let totalsAt = -Infinity
  let totalsV = null
  const totalsOf = () => {
    if (now() - totalsAt < 60_000) return totalsV
    const media = get('SELECT COUNT(*) n, IFNULL(SUM(bytes), 0) b FROM media')
    totalsV = {
      posts: n('SELECT COUNT(*) n FROM posts WHERE deleted = 0'), comments: n('SELECT COUNT(*) n FROM comments WHERE deleted = 0'), answers: n('SELECT COUNT(*) n FROM answers WHERE deleted = 0'),
      meets: n("SELECT COUNT(*) n FROM meets WHERE status = 'ok'"), courses: n('SELECT COUNT(*) n FROM courses WHERE deleted = 0 AND hidden = 0'), lessons: n('SELECT COUNT(*) n FROM lessons WHERE open = 1 AND deleted = 0 AND hidden = 0'),
      hidden: n('SELECT COUNT(*) n FROM posts WHERE hidden = 1 AND deleted = 0') + n('SELECT COUNT(*) n FROM comments WHERE hidden = 1 AND deleted = 0'),
      left: n("SELECT COUNT(*) n FROM users WHERE status = 'left'"), banned: n("SELECT COUNT(*) n FROM users WHERE status = 'banned'"),
      staff: n("SELECT COUNT(*) n FROM users WHERE role IN ('staff', 'owner') AND status = 'ok'"), lecturers: n("SELECT COUNT(*) n FROM lecturers WHERE status = 'ok'"),
      media: media.n, mediaBytes: media.b, dbBytes: dbBytes(),
    }
    totalsAt = now()
    return totalsV
  }
  on('GET', '/api/admin/overview', ({ q }) => {
    const t = now()
    const today = dayOf(t)
    const d0 = dayStart(today)
    const span = q.days === '30' ? 30 : 14
    const w0 = t - 7 * DAY
    // 공부 시간: '끝난 시각' 색인(study_end · lib/core.mjs)으로 그날 뒤에 끝난 기록만 읽어요
    //   예전엔 날마다(15번) 공부 기록 전체를 훑어서, 1년 치(255만 줄)면 대시보드 한 번에 1.2초 → 19ms (한 번 읽어 JS 로 나누기는 줄마다 객체를 만들어 더 느렸어요)
    const E = `COALESCE(ended_at, ping_at + ${STALE})` // 색인의 식과 글자까지 같아야 색인을 써요
    const studySum = (a, z) => Math.round((get(`SELECT SUM(MAX(0, MIN(${E}, ?) - MAX(started_at, ?))) s FROM study WHERE ${E} > ? AND started_at < ?`, z, a, a, z).s || 0) / 60_000)
    const series = []
    for (let i = span - 1; i >= 0; i--) {
      const d = addDays(today, -i)
      const a = dayStart(d)
      const z = Math.min(a + DAY, t)
      series.push({
        day: d,
        members: n("SELECT COUNT(*) n FROM users WHERE created_at >= ? AND created_at < ? AND role <> 'guest'", a, z),
        posts: n('SELECT COUNT(*) n FROM posts WHERE created_at >= ? AND created_at < ?', a, z),
        comments: n('SELECT COUNT(*) n FROM comments WHERE created_at >= ? AND created_at < ?', a, z),
        answers: n('SELECT COUNT(*) n FROM answers WHERE day = ?', d),
        study: studySum(a, z),
        reports: n('SELECT COUNT(*) n FROM reports WHERE created_at >= ? AND created_at < ?', a, z),
        handled: n('SELECT COUNT(*) n FROM reports WHERE handled_at >= ? AND handled_at < ?', a, z),
      })
    }
    const hours = Array(24).fill(0)
    // 한국 시각의 '몇 시': 한국은 서머타임이 없어서 9시간을 더해 셈으로 (2만 줄마다 날짜 변환기를 부르면 느려요)
    for (const r of all('SELECT created_at FROM posts WHERE created_at > ? UNION ALL SELECT created_at FROM comments WHERE created_at > ? LIMIT 20000', w0, w0)) hours[Math.floor(r.created_at / 3_600_000 + 9) % 24]++
    const ages = {}
    for (const u of all("SELECT birth FROM users WHERE status IN ('ok', 'suspended') AND role <> 'guest'")) ages[band(u.birth)] = (ages[band(u.birth)] || 0) + 1
    const devices = {}
    for (const s of all('SELECT device FROM sessions WHERE seen_at > ?', t - 30 * DAY)) {
      const os = String(s.device || '알 수 없는 기기').split(' · ')[0]
      devices[os] = (devices[os] || 0) + 1
    }
    const seen = (ms) => n("SELECT COUNT(*) n FROM users WHERE seen_at > ? AND status <> 'left' AND role <> 'guest'", t - ms)
    return {
      span, series,
      today: {
        live: liveCount(), studying: n('SELECT COUNT(DISTINCT user_id) n FROM study WHERE ended_at IS NULL AND ping_at > ?', t - STALE),
        comments: n('SELECT COUNT(*) n FROM comments WHERE created_at >= ? AND deleted = 0', d0),
        study: studySum(d0, t),
        guestPosts: n('SELECT COUNT(*) n FROM posts WHERE created_at >= ? AND guest_name IS NOT NULL', d0),
        chats: n('SELECT COUNT(*) n FROM chats WHERE created_at >= ?', d0),
        reflections: n('SELECT COUNT(*) n FROM reflections WHERE day = ?', today),
        todosDone: n('SELECT COUNT(*) n FROM todos WHERE day = ? AND done = 1', today),
      },
      active: { d1: seen(DAY), d7: seen(7 * DAY), d30: seen(30 * DAY), all: n("SELECT COUNT(*) n FROM users WHERE status IN ('ok', 'suspended') AND role <> 'guest'") },
      totals: totalsOf(),
      topics: all('SELECT topic, COUNT(*) n FROM posts WHERE created_at > ? AND deleted = 0 AND meet_id IS NULL GROUP BY topic ORDER BY n DESC LIMIT 12', w0),
      tags: all("SELECT IFNULL(tag, '잡담') tag, COUNT(*) n FROM posts WHERE created_at > ? AND deleted = 0 GROUP BY 1 ORDER BY n DESC", w0),
      subjects: all(`SELECT subject, ROUND(SUM(MAX(0, MIN(${E}, ?) - MAX(started_at, ?))) / 60000.0) m FROM study WHERE ${E} > ? GROUP BY subject ORDER BY m DESC`, t, w0, w0).filter((x) => x.m > 0),
      reasons: all('SELECT reason, COUNT(*) n FROM reports WHERE created_at > ? GROUP BY reason ORDER BY n DESC', t - 30 * DAY),
      hours, ages, devices,
      recentMembers: all("SELECT kind, animal, mod, rank, created_at FROM users WHERE role <> 'guest' AND status <> 'left' ORDER BY id DESC LIMIT 6").map((u) => ({ name: tagName(u), kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank, createdAt: u.created_at })),
      recentPosts: all('SELECT p.id, p.title, p.topic, p.created_at, p.hidden, p.guest_name, p.meet_id, p.user_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM posts p JOIN users u ON u.id = p.user_id WHERE p.deleted = 0 ORDER BY p.id DESC LIMIT 6').map((p) => ({ id: p.id, title: p.title, topic: p.meet_id ? '모임' : p.topic, createdAt: p.created_at, hidden: !!p.hidden, author: author(p) })),
      recentAudit: all('SELECT a.action, a.target, a.created_at, u.kind, u.animal, u.mod, u.rank FROM audit a LEFT JOIN users u ON u.id = a.staff_id ORDER BY a.id DESC LIMIT 6').map((a) => ({ action: a.action, target: a.target, createdAt: a.created_at, by: a.kind ? tagName(a) : '자동' })),
      boards: all('SELECT b.*, (SELECT COUNT(*) FROM posts p WHERE p.topic = b.tag AND p.deleted = 0) posts FROM boards b WHERE b.active = 1 ORDER BY b.id DESC').map(boardOut),
      notices: n('SELECT COUNT(*) n FROM notices WHERE active = 1 AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?)', t, t),
      season: seasonOut(),
    }
  }, 'staff')
}
