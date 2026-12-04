// 일곱째 묶음에서 더한 길: 과제 마감 · 단어장 · 시간표 · 반복 할 일 · 답 없는 질문 · 강의자 소개 · 운영진 소개 · 내 활동 · 저장 폴더 ·
// 시즌 기록 · 특별 게시판 모음 · 신고 통계 · 사전 살펴보기 · 점검 안내 · 올리기 전 욕설 확인 · 에듀 기록 저장 · 모임 출석 · 모임 할 일 ·
// 방 초대 코드 새로 · 로그인 2단계 확인 · 공지 고치기 · 자주 쓰는 숨김 이유 · 공지 틀
// server.mjs 가 가진 도우미를 받아서 길만 더해요 (DB 틀은 lib/core.mjs)
export function installMore2(k) {
  const { on, get, all, run, fail, str, intId, limit, now, note, audit, toStaff, dayOf, dayStart, addDays, DAY, STALE, tagName, author, eduAuthor, realDay, SUBJECTS, KO, prof, profOn, meetRole, meetSee, staffLike, tidy, memo, kstTime, newCode, checkPass, TOTPBOX, newTotpSecret, totp, sha, normCode, setting, VERSION, boot, closeReports, hideTarget, origOf, PROF_TB, meOut, pwTry, canWrite, checked, userFromId } = k
  const n = (sql, ...a) => get(sql, ...a).n
  const jlist = (key) => {
    try {
      const v = JSON.parse(setting(key) || '[]')
      return Array.isArray(v) ? v : []
    } catch {
      return []
    }
  }

  // ── 과제 · 수행평가 마감 (나만 봐요 · 하루 전과 당일에 알림) ──
  const tasksOf = (uid) => {
    const today = dayOf()
    return { today, subjects: SUBJECTS, list: all('SELECT id, title, subject, due, done, memo FROM tasks WHERE user_id = ? AND (done = 0 OR due >= ?) ORDER BY done, due, id LIMIT 200', uid, addDays(today, -30)).map((t) => ({ ...t, left: Math.round((dayStart(t.due) - dayStart(today)) / DAY) })) }
  }
  on('GET', '/api/me/tasks', ({ user }) => tasksOf(user.id), 'user')
  on('POST', '/api/me/tasks', ({ user, body: b }) => {
    const title = str(b.title, 40, '과제 이름')
    if (b.subject && !SUBJECTS.includes(b.subject)) fail(400, 'subject', '과목을 골라 주세요')
    if (!realDay(b.due) || b.due < dayOf() || b.due > addDays(dayOf(), 366)) fail(400, 'due', '오늘부터 1년 안의 날짜를 골라 주세요')
    if (n('SELECT COUNT(*) n FROM tasks WHERE user_id = ? AND done = 0', user.id) >= 50) fail(400, 'many', '끝내지 않은 과제는 50개까지예요')
    const tmemo = memo(b.memo, 80) // 준비물 · 메모
    if (tmemo) checked(tmemo)
    run('INSERT INTO tasks(user_id, title, subject, due, memo, created_at) VALUES(?, ?, ?, ?, ?, ?)', user.id, title, b.subject || null, b.due, tmemo, now())
    return tasksOf(user.id)
  }, 'user')
  on('POST', '/api/me/tasks/:id/toggle', ({ user, p }) => {
    run('UPDATE tasks SET done = 1 - done WHERE id = ? AND user_id = ?', intId(p.id), user.id)
    return tasksOf(user.id)
  }, 'user')
  on('DELETE', '/api/me/tasks/:id', ({ user, p }) => {
    run('DELETE FROM tasks WHERE id = ? AND user_id = ?', intId(p.id), user.id)
    return tasksOf(user.id)
  }, 'user')

  // ── 단어장 (나만 봐요 · 500개까지) ──
  const vocabOf = (uid) => ({ list: all('SELECT id, word, meaning, known FROM vocab WHERE user_id = ? ORDER BY known, id DESC', uid) })
  on('GET', '/api/me/vocab', ({ user }) => vocabOf(user.id), 'user')
  on('POST', '/api/me/vocab', ({ user, body: b }) => {
    limit(`vocab:${user.id}`, 120, 60_000)
    const word = str(b.word, 40, '낱말')
    const meaning = str(b.meaning, 80, '뜻')
    if (n('SELECT COUNT(*) n FROM vocab WHERE user_id = ?', user.id) >= 500) fail(400, 'many', '단어장은 500개까지예요. 다 외운 낱말을 지워 주세요')
    run('INSERT INTO vocab(user_id, word, meaning, created_at) VALUES(?, ?, ?, ?)', user.id, word, meaning, now())
    return vocabOf(user.id)
  }, 'user')
  on('POST', '/api/me/vocab/:id/known', ({ user, p }) => {
    run('UPDATE vocab SET known = 1 - known WHERE id = ? AND user_id = ?', intId(p.id), user.id)
    return vocabOf(user.id)
  }, 'user')
  on('DELETE', '/api/me/vocab/:id', ({ user, p }) => {
    run('DELETE FROM vocab WHERE id = ? AND user_id = ?', intId(p.id), user.id)
    return vocabOf(user.id)
  }, 'user')

  // ── 학교 시간표: 월~금 · 7교시 (나만 봐요) ──
  const ttOf = (u) => {
    let cells = null
    try { cells = JSON.parse(u.timetable || 'null') } catch {}
    return { cells: Array.isArray(cells) && cells.length === 5 ? cells : Array.from({ length: 5 }, () => Array(7).fill('')) }
  }
  on('GET', '/api/me/timetable', ({ user }) => ttOf(user), 'user')
  on('POST', '/api/me/timetable', ({ user, body: b }) => {
    if (!Array.isArray(b.cells) || b.cells.length !== 5 || b.cells.some((d) => !Array.isArray(d) || d.length !== 7)) fail(400, 'cells', '시간표 모양이 맞지 않아요')
    const cells = b.cells.map((d) => d.map((x) => tidy(x).replace(/\s+/g, ' ').trim().slice(0, 6)))
    checked(cells.flat().join(' '))
    run('UPDATE users SET timetable = ? WHERE id = ?', JSON.stringify(cells), user.id)
    return { cells }
  }, 'user')

  // ── 반복 할 일: 요일마다 저절로 생겨요 (10개까지 · 0 = 월 … 6 = 일) ──
  const rulesOf = (uid) => all('SELECT id, text, subject, days FROM todo_rules WHERE user_id = ? ORDER BY id', uid).map((r) => ({ ...r, days: r.days.split(',').map(Number) }))
  const dowOf = (day) => (new Date(`${day}T12:00:00+09:00`).getUTCDay() + 6) % 7
  function fillRules(uid, days) {
    const rules = rulesOf(uid)
    for (const d of days) for (const r of rules) {
      if (!r.days.includes(dowOf(d)) || get('SELECT 1 FROM todos WHERE user_id = ? AND day = ? AND rule_id = ?', uid, d, r.id)) continue
      if (get('SELECT 1 FROM rule_skips WHERE user_id = ? AND rule_id = ? AND day = ?', uid, r.id, d)) continue // 그날만 건너뛰기로 한 것
      if (n('SELECT COUNT(*) n FROM todos WHERE user_id = ? AND day = ?', uid, d) >= 20) continue
      run('INSERT INTO todos(user_id, day, text, subject, rule_id) VALUES(?, ?, ?, ?, ?)', uid, d, r.text, r.subject, r.id)
    }
  }
  on('GET', '/api/me/todo-rules', ({ user }) => ({ list: rulesOf(user.id) }), 'user')
  on('POST', '/api/me/todo-rules', ({ user, body: b }) => {
    const text = str(b.text, 40, '할 일')
    if (b.subject && !SUBJECTS.includes(b.subject)) fail(400, 'subject', '과목을 골라 주세요')
    const days = [...new Set((Array.isArray(b.days) ? b.days : []).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort()
    if (!days.length) fail(400, 'days', '되풀이할 요일을 골라 주세요')
    if (n('SELECT COUNT(*) n FROM todo_rules WHERE user_id = ?', user.id) >= 10) fail(400, 'many', '반복 할 일은 10개까지예요')
    run('INSERT INTO todo_rules(user_id, text, subject, days, created_at) VALUES(?, ?, ?, ?, ?)', user.id, text, b.subject || null, days.join(','), now())
    return { list: rulesOf(user.id) }
  }, 'user')
  on('DELETE', '/api/me/todo-rules/:id', ({ user, p }) => {
    run('DELETE FROM todo_rules WHERE id = ? AND user_id = ?', intId(p.id), user.id)
    return { list: rulesOf(user.id) }
  }, 'user')
  // 보는 주(오늘부터)에 반복 할 일을 채워요 (화면이 플래너 · 공부방을 열 때 불러요)
  on('POST', '/api/me/todo-rules/fill', ({ user, body: b }) => {
    limit(`fill:${user.id}`, 60, 60_000)
    const today = dayOf()
    const from = realDay(b.from) && b.from >= addDays(today, -7) && b.from <= addDays(today, 60) ? b.from : today
    fillRules(user.id, Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d) => d >= today))
    return { ok: true }
  }, 'user')

  // ── 아직 답 없는 질문 (누구나) ──
  on('GET', '/api/questions/open', ({ user }) => {
    const uid = user?.id || 0
    return { list: all("SELECT p.id, p.topic, p.title, p.created_at, (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.deleted = 0 AND c.hidden = 0) cm FROM posts p WHERE p.tag = '질문' AND p.deleted = 0 AND p.hidden = 0 AND p.meet_id IS NULL AND p.answer_id IS NULL AND p.created_at > ? AND p.user_id NOT IN (SELECT blocked FROM blocks WHERE user_id = ?) ORDER BY cm, p.id DESC LIMIT 40", now() - 30 * DAY, uid).map((p) => ({ id: p.id, topic: p.topic, title: p.title, createdAt: p.created_at, comments: p.cm })) }
  }, 'reader')

  // ── 강의자 소개 (누구나 · 에듀 안) ──
  on('GET', '/api/edu/teacher/:id', ({ p }) => {
    const u = userFromId(intId(p.id))
    const lec = u && u.status !== 'left' && get("SELECT topic, decided_at FROM lecturers WHERE user_id = ? AND status = 'ok' ORDER BY id DESC LIMIT 1", u.id)
    if (!lec) fail(404, 'gone', '없는 강의자예요')
    const courses = all('SELECT c.id, c.title, c.subject, c.level, c.intro, (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id AND l.open = 1 AND l.deleted = 0 AND l.hidden = 0) lessons FROM courses c WHERE c.user_id = ? AND c.deleted = 0 AND c.hidden = 0 ORDER BY c.updated_at DESC', u.id).filter((c) => c.lessons)
    return { author: eduAuthor({ ...u, user_id: u.id, ustatus: u.status }), topic: lec.topic, since: lec.decided_at, courses }
  }, 'reader')

  // ── 운영진 소개 (누구나): 이름표와 맡은 일만 ──
  on('GET', '/api/staff', () => ({
    list: all("SELECT id, kind, animal, mod, rank, role, guardian FROM users WHERE role IN ('staff', 'owner') AND status = 'ok' ORDER BY role = 'owner' DESC, id").map((u) => ({ name: tagName(u), kind: u.kind, animal: u.animal, mod: u.mod, rank: u.rank, role: u.role, guardian: !!u.guardian })),
  }), 'reader')

  // ── 내 활동: 글 · 댓글 · 오늘의 질문 답을 날짜순으로 ──
  on('GET', '/api/me/timeline', ({ user, q }) => {
    const before = Number(q.before) || now() + 1
    const rows = [
      ...all('SELECT id, title AS text, created_at, hidden FROM posts WHERE user_id = ? AND deleted = 0 AND created_at < ? ORDER BY created_at DESC LIMIT 31', user.id, before).map((r) => ({ kind: 'post', id: r.id, text: r.text, at: r.created_at, hidden: !!r.hidden, link: `#/post/${r.id}` })),
      ...all('SELECT c.id, c.body AS text, c.created_at, c.hidden, c.post_id FROM comments c JOIN posts p ON p.id = c.post_id WHERE c.user_id = ? AND c.deleted = 0 AND p.deleted = 0 AND c.created_at < ? ORDER BY c.created_at DESC LIMIT 31', user.id, before).map((r) => ({ kind: 'comment', id: r.id, text: r.text, at: r.created_at, hidden: !!r.hidden, link: `#/post/${r.post_id}/c/${r.id}` })),
      ...all('SELECT id, body AS text, created_at, hidden FROM answers WHERE user_id = ? AND deleted = 0 AND created_at < ? ORDER BY created_at DESC LIMIT 31', user.id, before).map((r) => ({ kind: 'answer', id: r.id, text: r.text, at: r.created_at, hidden: !!r.hidden, link: '#/myanswers' })),
    ].sort((a, b) => b.at - a.at)
    const list = rows.slice(0, 30)
    return { list, next: rows.length > 30 ? list.at(-1).at : null }
  }, 'user')

  // ── 저장한 글 폴더 ──
  on('GET', '/api/me/saves', ({ user }) => ({
    list: all('SELECT s.post_id, s.folder, s.created_at, p.title, p.topic, p.deleted, p.hidden FROM saves s JOIN posts p ON p.id = s.post_id WHERE s.user_id = ? ORDER BY s.created_at DESC', user.id).filter((r) => !r.deleted && !r.hidden).map((r) => ({ id: r.post_id, title: r.title, topic: r.topic, folder: r.folder || '', savedAt: r.created_at })),
  }), 'user')
  on('POST', '/api/posts/:id/folder', ({ user, p, body: b }) => {
    const folder = tidy(b.folder).replace(/\s+/g, ' ').trim().slice(0, 12)
    if (folder) checked(folder)
    if (!run('UPDATE saves SET folder = ? WHERE user_id = ? AND post_id = ?', folder || null, user.id, intId(p.id)).changes) fail(404, 'gone', '저장한 글이 아니에요')
    return { ok: true }
  }, 'user')

  // ── 시즌 기록: 끝난 시즌의 이름과 모두 합친 공부 시간 ──
  function archiveSeason() {
    let s = null
    try { s = JSON.parse(setting('season') || 'null') } catch {}
    if (!s?.name || !s.from || !s.until) return
    if (get('SELECT 1 FROM seasons WHERE name = ? AND from_day = ?', s.name, s.from)) return
    const a = dayStart(s.from)
    const z = Math.min(now(), dayStart(s.until) + DAY)
    const mins = Math.round((get('SELECT SUM(MAX(0, MIN(COALESCE(ended_at, ping_at + ?), ?) - MAX(started_at, ?))) s FROM study WHERE started_at < ? AND COALESCE(ended_at, ping_at + ?) > ?', STALE, z, a, z, STALE, a).s || 0) / 60_000)
    run('INSERT INTO seasons(name, from_day, until_day, goal, mins, ended_at) VALUES(?, ?, ?, ?, ?, ?)', s.name, s.from, s.until < dayOf() ? s.until : dayOf(), s.goal || 0, mins, now())
  }
  on('GET', '/api/seasons', () => ({ now: k.seasonOut(), list: all('SELECT name, from_day AS "from", until_day AS until, goal, mins FROM seasons ORDER BY id DESC LIMIT 30') }), 'reader')

  // ── 특별 게시판 모음 (누구나): 열린 것과 지난 것 ──
  on('GET', '/api/boards', () => {
    const t = now()
    return { list: all('SELECT b.*, (SELECT COUNT(*) FROM posts p WHERE p.topic = b.tag AND p.deleted = 0 AND p.hidden = 0) posts FROM boards b WHERE b.active = 1 AND (b.starts_at IS NULL OR b.starts_at <= ?) ORDER BY b.id DESC', t).map((b) => ({ tag: b.tag, desc: b.desc, color: b.color, open: !b.ends_at || b.ends_at > t, startsAt: b.starts_at || b.created_at, endsAt: b.ends_at, posts: b.posts })) }
  }, 'reader')

  // ── 운영실: 신고 통계 (모두 합친 수만) ──
  on('GET', '/api/admin/reportstats', () => {
    const t = now()
    const weeks = []
    for (let i = 7; i >= 0; i--) {
      const z = t - i * 7 * DAY
      const a = z - 7 * DAY
      const hd = all('SELECT MIN(created_at) a, MAX(handled_at) b FROM reports WHERE handled_at > ? AND handled_at <= ? GROUP BY type, target', a, z).map((r) => r.b - r.a).sort((x, y) => x - y)
      weeks.push({ from: dayOf(a), to: dayOf(z), in: n('SELECT COUNT(*) n FROM reports WHERE created_at > ? AND created_at <= ?', a, z), handled: hd.length, midHours: hd.length ? Math.round(hd[Math.floor(hd.length / 2)] / 360_000) / 10 : null, in48: hd.length ? Math.round((hd.filter((x) => x <= 2 * DAY).length / hd.length) * 100) : null })
    }
    const since = t - 90 * DAY
    return {
      weeks,
      reasons: all('SELECT reason, COUNT(*) n FROM reports WHERE created_at > ? GROUP BY reason ORDER BY n DESC', since),
      types: all('SELECT type, COUNT(*) n FROM reports WHERE created_at > ? GROUP BY type ORDER BY n DESC', since).map((r) => ({ type: KO[r.type] || r.type, n: r.n })),
      results: { hidden: n("SELECT COUNT(*) n FROM reports WHERE created_at > ? AND result = 'hidden'", since), kept: n("SELECT COUNT(*) n FROM reports WHERE created_at > ? AND status <> 'open' AND IFNULL(result, '') <> 'hidden'", since), open: n("SELECT COUNT(*) n FROM reports WHERE status = 'open'") },
      auto: { system: n('SELECT COUNT(*) n FROM reports WHERE created_at > ? AND reporter IS NULL', since), people: n('SELECT COUNT(*) n FROM reports WHERE created_at > ? AND reporter IS NOT NULL', since), prof: n("SELECT COUNT(*) n FROM reports WHERE created_at > ? AND reporter IS NULL AND memo LIKE '비속어 사전%'", since) },
    }
  }, 'staff')

  // ── 운영실: 사전이 가려 둔 것만 모아 보기 · 한 번에 넘기기 / 숨기기 ──
  on('GET', '/api/admin/prof/queue', () => {
    const list = []
    for (const [type, tb] of Object.entries(PROF_TB)) {
      for (const r of all(`SELECT x.*, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM ${tb} x JOIN users u ON u.id = x.user_id WHERE x.orig IS NOT NULL AND x.deleted = 0 AND x.hidden = 0 ORDER BY x.id DESC LIMIT 100`)) {
        const o = origOf(r)
        const text = [o.title, o.body].filter(Boolean).join(' — ')
        list.push({ type, kind: KO[type], id: r.id, at: r.created_at, author: author(r), userId: r.user_id, text: text.slice(0, 300), shown: [type === 'post' ? r.title : null, r.body].filter(Boolean).join(' — ').slice(0, 300), words: prof().mask(text).words, week: n("SELECT COUNT(*) n FROM reports WHERE reporter IS NULL AND memo LIKE '비속어 사전%' AND created_at > ? AND ((type = 'post' AND target IN (SELECT id FROM posts WHERE user_id = ?)) OR (type = 'comment' AND target IN (SELECT id FROM comments WHERE user_id = ?)) OR (type = 'answer' AND target IN (SELECT id FROM answers WHERE user_id = ?)) OR (type = 'chat' AND target IN (SELECT id FROM chats WHERE user_id = ?)))", now() - 7 * DAY, r.user_id, r.user_id, r.user_id, r.user_id) })
      }
    }
    return { on: profOn(), list: list.sort((a, b) => b.at - a.at) }
  }, 'staff')
  const itemsOf = (b) => (Array.isArray(b.items) ? b.items : []).filter((x) => typeof x?.type === 'string' && PROF_TB[x.type] && Number.isInteger(Number(x.id))).slice(0, 100)
  on('POST', '/api/admin/prof/pass', ({ user, body: b }) => {
    const items = itemsOf(b)
    if (!items.length) fail(400, 'empty', '넘길 것을 골라 주세요')
    for (const it of items) closeReports(it.type, Number(it.id), 'ok', user.id)
    audit(user.id, 'prof-pass', null, `사전이 가려 둔 ${items.length}개를 문제 없음으로 넘김`)
    return { ok: true, n: items.length }
  }, 'staff')
  on('POST', '/api/admin/prof/hide', ({ user, body: b }) => {
    const items = itemsOf(b)
    if (!items.length) fail(400, 'empty', '숨길 것을 골라 주세요')
    const reason = str(b.reason, 60, '이유')
    for (const it of items) hideTarget(it.type, Number(it.id), reason, user.id)
    audit(user.id, 'prof-hide', null, `사전이 가려 둔 ${items.length}개를 숨김 · ${reason}`)
    return { ok: true, n: items.length }
  }, 'staff')

  // ── 점검 · 장애 안내 (누구나 읽고 운영진이 적어요) ──
  const KINDS = ['plan', 'issue', 'done']
  on('GET', '/api/status', () => ({
    version: VERSION, upSince: boot(), now: now(),
    list: all('SELECT id, kind, text, starts_at AS startsAt, ends_at AS endsAt, created_at AS createdAt FROM status_log WHERE created_at > ? ORDER BY COALESCE(starts_at, created_at) DESC LIMIT 40', now() - 60 * DAY),
  }), 'reader')
  on('POST', '/api/admin/status', ({ user, body: b }) => {
    if (!KINDS.includes(b.kind)) fail(400, 'kind', '종류를 골라 주세요')
    const text = str(b.text, 120, '내용')
    const from = kstTime(b.from)
    const until = kstTime(b.until)
    if (from && until && until <= from) fail(400, 'until', '끝나는 때는 시작하는 때보다 뒤여야 해요')
    run('INSERT INTO status_log(kind, text, starts_at, ends_at, created_by, created_at) VALUES(?, ?, ?, ?, ?, ?)', b.kind, text, from, until, user.id, now())
    audit(user.id, 'status', b.kind, text)
    return { ok: true }
  }, 'staff')
  on('DELETE', '/api/admin/status/:id', ({ user, p }) => {
    run('DELETE FROM status_log WHERE id = ?', intId(p.id))
    audit(user.id, 'status-off', `status:${intId(p.id)}`)
    return { ok: true }
  }, 'staff')

  // ── 올리기 전에: 가려질 낱말이 있는지 미리 알려 줘요 (저장하지 않아요) ──
  on('POST', '/api/prof/check', ({ user, body: b, ip }) => {
    limit(`pchk:${user ? `u${user.id}` : ip}`, 60, 60_000)
    if (!profOn()) return { words: [] }
    return { words: prof().mask(tidy(b.text).slice(0, 2600)).words.slice(0, 8) }
  }, 'reader')

  // ── 에듀 기록(읽은 강 · 오답 노트)을 계정에 저장: 스스로 켠 사람만 ──
  on('GET', '/api/me/edu-sync', ({ user }) => {
    const r = get('SELECT data, updated_at FROM edu_sync WHERE user_id = ?', user.id)
    let data = null
    try { data = r ? JSON.parse(r.data) : null } catch {}
    return { data, updatedAt: r?.updated_at || null }
  }, 'user')
  on('POST', '/api/me/edu-sync', ({ user, body: b }) => {
    limit(`esync:${user.id}`, 30, 600_000)
    const s = JSON.stringify(b.data && typeof b.data === 'object' ? b.data : {})
    if (s.length > 60_000) fail(400, 'big', '기록이 너무 커요. 오답 노트를 조금 정리해 주세요')
    run('INSERT INTO edu_sync(user_id, data, updated_at) VALUES(?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at', user.id, s, now())
    return { ok: true, updatedAt: now() }
  }, 'user')
  on('DELETE', '/api/me/edu-sync', ({ user }) => {
    run('DELETE FROM edu_sync WHERE user_id = ?', user.id)
    return { ok: true }
  }, 'user')

  // ── 모임: 일정에 '갈게요' · 모임 할 일 (모임 사람끼리) ──
  const meetExtra = (meetId, user) => {
    const mine = !!(user && meetRole(meetId, user.id))
    const att = {}
    for (const r of all('SELECT a.event_id, COUNT(*) c, SUM(a.user_id = ?) me FROM event_att a JOIN meet_events e ON e.id = a.event_id WHERE e.meet_id = ? GROUP BY a.event_id', user?.id || 0, meetId)) att[r.event_id] = { n: r.c, me: !!r.me }
    return { member: mine, att, todos: mine ? all('SELECT t.id, t.text, t.done, t.who_id, u.kind, u.animal, u.mod, u.rank, u.status AS ustatus FROM meet_todos t LEFT JOIN users u ON u.id = t.who_id WHERE t.meet_id = ? ORDER BY t.done, t.id', meetId).map((t) => ({ id: t.id, text: t.text, done: t.done, who: t.who_id && t.ustatus !== 'left' ? { name: tagName(t), me: t.who_id === user.id } : null })) : [] }
  }
  const memberOnly = (meetId, user) => {
    meetSee(meetId, user)
    if (!meetRole(meetId, user.id)) fail(403, 'meet', '모임에 들어간 사람만 할 수 있어요')
  }
  on('GET', '/api/meets/:id/extra', ({ user, p }) => {
    const id = intId(p.id)
    meetSee(id, user)
    return meetExtra(id, user)
  }, 'reader')
  on('POST', '/api/meets/:id/events/:eid/att', ({ user, p }) => {
    const id = intId(p.id)
    memberOnly(id, user)
    const e = get('SELECT id FROM meet_events WHERE id = ? AND meet_id = ?', intId(p.eid), id)
    if (!e) fail(404, 'gone', '없는 일정이에요')
    if (!run('DELETE FROM event_att WHERE event_id = ? AND user_id = ?', e.id, user.id).changes) run('INSERT INTO event_att(event_id, user_id) VALUES(?, ?)', e.id, user.id)
    return meetExtra(id, user)
  }, 'user')
  on('POST', '/api/meets/:id/todos', ({ user, p, body: b }) => {
    const id = intId(p.id)
    memberOnly(id, user)
    canWrite(user)
    const text = str(b.text, 40, '할 일')
    checked(text)
    if (n('SELECT COUNT(*) n FROM meet_todos WHERE meet_id = ?', id) >= 30) fail(400, 'many', '모임 할 일은 30개까지예요')
    run('INSERT INTO meet_todos(meet_id, text, by_id, created_at) VALUES(?, ?, ?, ?)', id, text, user.id, now())
    return meetExtra(id, user)
  }, 'user')
  on('POST', '/api/meets/:id/todos/:tid/toggle', ({ user, p }) => {
    const id = intId(p.id)
    memberOnly(id, user)
    run('UPDATE meet_todos SET done = 1 - done WHERE id = ? AND meet_id = ?', intId(p.tid), id)
    return meetExtra(id, user)
  }, 'user')
  on('DELETE', '/api/meets/:id/todos/:tid', ({ user, p }) => {
    const id = intId(p.id)
    memberOnly(id, user)
    const t = get('SELECT * FROM meet_todos WHERE id = ? AND meet_id = ?', intId(p.tid), id)
    if (t && t.by_id !== user.id && !['leader', 'sub'].includes(meetRole(id, user.id))) fail(403, 'mine', '내가 적은 것이나 대표 · 부대표만 지울 수 있어요')
    if (t) run('DELETE FROM meet_todos WHERE id = ?', t.id)
    return meetExtra(id, user)
  }, 'user')

  // ── 내가 연 비공개 방: 초대 코드 새로 만들기 (예전 코드는 못 써요 · 이미 들어온 사람은 그대로) ──
  on('POST', '/api/study/rooms/:id/code', ({ user, p }) => {
    const r = get('SELECT * FROM study_rooms WHERE id = ? AND closed = 0 AND private = 1 AND owner_id = ?', intId(p.id), user.id)
    if (!r) fail(404, 'room', '내가 연 비공개 방만 바꿀 수 있어요')
    limit(`rcode:${user.id}`, 10, 3_600_000)
    let code = null
    while (!code || get('SELECT 1 FROM study_rooms WHERE code = ? AND closed = 0', code)) code = newCode().slice(0, 9)
    run('UPDATE study_rooms SET code = ? WHERE id = ?', code, r.id)
    return { code, study: k.studyOf(user) }
  }, 'user')

  // ── 로그인 2단계 확인 (회원이 스스로 켜요 · 인증 앱 6자리) ──
  const okCode = (secret, code) => String(code || '').length === 6 && [0, -1, 1].some((x) => totp(secret, now() + x * 30_000) === String(code))
  on('POST', '/api/me/2fa/setup', async ({ user, body: b }) => {
    pwTry(user)
    if (!(await checkPass(String(b.password || ''), user.pw))) fail(401, 'wrong', '비밀번호가 맞지 않아요')
    if (user.login2fa) fail(400, 'state', '이미 켜져 있어요')
    limit(`tfaset:${user.id}`, 10, 3_600_000)
    const secret = newTotpSecret() // 운영실 2단계 확인(totp_enc)과는 다른 열쇠예요
    run('UPDATE users SET login_totp = ? WHERE id = ?', TOTPBOX.seal(secret), user.id)
    return { secret, uri: `otpauth://totp/${encodeURIComponent('모여봄')}:${encodeURIComponent(user.login)}?secret=${secret}&issuer=${encodeURIComponent('모여봄')}` }
  }, 'user')
  on('POST', '/api/me/2fa/on', ({ user, body: b }) => {
    limit(`tfa:${user.id}`, 10, 600_000, '6자리를 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요')
    if (!user.login_totp || !okCode(TOTPBOX.open(user.login_totp), String(b.code || '').replace(/\D/g, ''))) fail(400, 'code', '6자리가 맞지 않아요. 인증 앱의 지금 숫자를 넣어 주세요')
    // 예비 코드 다섯 개: 인증 앱을 잃었을 때 6자리 대신 한 번씩 써요 (되돌릴 수 없게 바꿔서 저장 · 지금 한 번만 보여 줘요)
    const backup = Array.from({ length: 5 }, () => newCode().slice(0, 9))
    run('UPDATE users SET login2fa = 1, login_backup = ? WHERE id = ?', JSON.stringify(backup.map((c) => sha(normCode(c)))), user.id)
    note(user.id, 'safe', '로그인 2단계 확인을 켰어요. 다음 로그인부터 인증 앱의 6자리를 함께 넣어요.', '#/settings')
    return { me: meOut(userFromId(user.id)), backup }
  }, 'user')
  on('POST', '/api/me/2fa/off', async ({ user, body: b }) => {
    pwTry(user)
    if (!(await checkPass(String(b.password || ''), user.pw))) fail(401, 'wrong', '비밀번호가 맞지 않아요')
    run('UPDATE users SET login2fa = 0, login_totp = NULL, login_backup = NULL WHERE id = ?', user.id)
    note(user.id, 'safe', '로그인 2단계 확인을 껐어요. 내가 한 일이 아니라면 비밀번호를 바꿔 주세요.', '#/settings')
    return { me: meOut(userFromId(user.id)) }
  }, 'user')

  // ── 운영실: 공지 고치기 · 자주 쓰는 숨김 이유 · 공지 틀 ──
  on('PUT', '/api/admin/notice/:id', ({ user, p, body: b }) => {
    const r = get('SELECT * FROM notices WHERE id = ? AND active = 1', intId(p.id))
    if (!r) fail(404, 'gone', '내린 공지는 고칠 수 없어요')
    const text = str(b.text, 120, '공지')
    const until = b.until ? kstTime(b.until) : null
    if (b.until && (!until || until <= now())) fail(400, 'until', '내리는 때는 지금보다 뒤여야 해요')
    run('UPDATE notices SET text = ?, title = ?, body = ?, popup = ?, ends_at = ? WHERE id = ?', text, memo(b.title, 30), tidy(b.body).trim().slice(0, 2000) || null, b.popup ? 1 : 0, until, r.id)
    if (Array.isArray(b.alts) && r.images) JSON.parse(r.images).forEach((m, i) => run('UPDATE media SET alt = ? WHERE id = ? AND notice_id = ?', memo(b.alts[i], 60), m, r.id))
    audit(user.id, 'notice-edit', `notice:${r.id}`, text)
    return { ok: true }
  }, 'staff')
  on('GET', '/api/admin/presets', () => ({ reasons: jlist('hide_reasons').filter((x) => typeof x === 'string'), templates: jlist('notice_tpl').filter((x) => x && typeof x.text === 'string') }), 'staff')
  on('POST', '/api/admin/presets', ({ user, body: b }) => {
    const reasons = [...new Set((Array.isArray(b.reasons) ? b.reasons : []).map((x) => tidy(x).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean))].slice(0, 12)
    const templates = (Array.isArray(b.templates) ? b.templates : []).map((x) => ({ name: tidy(x?.name).trim().slice(0, 16), title: tidy(x?.title).trim().slice(0, 30), text: tidy(x?.text).trim().slice(0, 120), body: tidy(x?.body).trim().slice(0, 2000) })).filter((x) => x.name && x.text).slice(0, 8)
    setting('hide_reasons', JSON.stringify(reasons))
    setting('notice_tpl', JSON.stringify(templates))
    audit(user.id, 'presets', null, `숨김 이유 ${reasons.length} · 공지 틀 ${templates.length}`)
    return { reasons, templates }
  }, 'staff')

  // ── 운영실: 공지 달력에 쓸 공지 모두 (지난 90일 · 예약 · 내린 것까지) ──
  on('GET', '/api/admin/notices/all', () => ({
    now: now(),
    list: all('SELECT id, text, title, body, images, popup, active, created_at AS createdAt, starts_at AS startsAt, ends_at AS endsAt FROM notices WHERE created_at > ? OR ends_at > ? OR active = 1 ORDER BY COALESCE(starts_at, created_at) DESC LIMIT 200', now() - 90 * DAY, now() - 90 * DAY).map((x) => { const images = x.images ? JSON.parse(x.images) : []; return { ...x, reads: get('SELECT COUNT(*) n FROM notice_reads WHERE notice_id = ?', x.id).n, images, alts: images.map((m) => get('SELECT alt FROM media WHERE id = ?', m)?.alt || ''), popup: !!x.popup, active: !!x.active } }),
  }), 'staff')

  // ── 내가 연 방: 같이 시작할 시간 (그때 방에 들어와 있던 사람들에게 알려요) ──
  on('POST', '/api/study/rooms/:id/time', ({ user, p, body: b }) => {
    const r = get('SELECT * FROM study_rooms WHERE id = ? AND closed = 0 AND owner_id = ?', intId(p.id), user.id)
    if (!r) fail(404, 'room', '내가 연 방만 바꿀 수 있어요')
    const at = b.at ? kstTime(b.at) : null
    if (b.at && (!at || at < now() + 5 * 60_000 || at > now() + 14 * DAY)) fail(400, 'at', '5분 뒤부터 2주 안의 시간을 골라 주세요')
    run('UPDATE study_rooms SET starts_at = ?, starts_noted = 0 WHERE id = ?', at, r.id)
    return { study: k.studyOf(user) }
  }, 'user')

  // ── 10분마다: 과제 마감 알림 · 끝난 투표 알림 · 끝난 시즌 기록 ──
  function sweepMore() {
    const today = dayOf()
    for (const t of all('SELECT * FROM tasks WHERE done = 0 AND n1 = 0 AND due = ?', addDays(today, 1))) {
      run('UPDATE tasks SET n1 = 1 WHERE id = ?', t.id)
      note(t.user_id, 'study', `내일까지예요: ${t.title}${t.subject ? ` (${t.subject})` : ''}`, '#/tasks')
    }
    for (const t of all('SELECT * FROM tasks WHERE done = 0 AND n0 = 0 AND due = ?', today)) {
      run('UPDATE tasks SET n0 = 1, n1 = 1 WHERE id = ?', t.id)
      note(t.user_id, 'study', `오늘까지예요: ${t.title}`, '#/tasks')
    }
    run('DELETE FROM tasks WHERE due < ?', addDays(today, -180))
    for (const pl of all('SELECT pl.post_id, p.user_id, p.title FROM polls pl JOIN posts p ON p.id = pl.post_id WHERE pl.noted = 0 AND pl.closes_at <= ? AND p.deleted = 0', now())) {
      run('UPDATE polls SET noted = 1 WHERE post_id = ?', pl.post_id)
      note(pl.user_id, 'comment', `투표가 끝났어요: "${String(pl.title).slice(0, 30)}"`, `#/post/${pl.post_id}`)
    }
    let s = null
    try { s = JSON.parse(setting('season') || 'null') } catch {}
    if (s?.until && s.until < today) {
      archiveSeason()
      setting('season', 'null')
    }
    run('DELETE FROM status_log WHERE created_at < ?', now() - 180 * DAY)
    // 같이 시작할 시간이 10분 안으로 다가온 방: 연 사람과 초대받은 사람에게 한 번 알려요
    for (const r of all('SELECT * FROM study_rooms WHERE closed = 0 AND starts_at IS NOT NULL AND starts_noted = 0 AND starts_at <= ?', now() + 10 * 60_000)) {
      run('UPDATE study_rooms SET starts_noted = 1 WHERE id = ?', r.id)
      if (r.starts_at < now() - 3_600_000) continue
      for (const uid of new Set([r.owner_id, ...all('SELECT user_id FROM study_room_members WHERE room_id = ?', r.id).map((x) => x.user_id)])) note(uid, 'study', `곧 같이 시작해요: ${r.name}`, '#/rooms')
    }
  }
  void toStaff
  void staffLike
  return { sweepMore, archiveSeason, fillRules }
}
