// 여덟째 묶음에서 더한 길: 오늘 한 장 · 과목별 목표 · 받은 도움 된 답 · 단어 가져오기 · 기기 이름 · 공지 읽은 수 ·
// 자주 묻는 것(운영진이 더함) · 강의 묶음 · 질문 묶음 · 운영실(회원 타임라인 · 사전 시험장) · 모임 일정 하루 전 알림
// server.mjs 가 가진 도우미를 받아서 길만 더해요 (DB 틀은 lib/core.mjs)
export function installMore3(k) {
  const { on, get, all, run, fail, str, intId, limit, now, note, audit, dayOf, dayStart, addDays, DAY, STALE, tagName, author, SUBJECTS, KO, prof, tidy, setting, studyOf, checked, userFromId, meetRole, meetSee } = k
  const n = (sql, ...a) => get(sql, ...a).n
  const jset = (key, dflt) => {
    try {
      const v = JSON.parse(setting(key) || 'null')
      return v ?? dflt
    } catch {
      return dflt
    }
  }
  const dowOf = (day) => (new Date(`${day}T12:00:00+09:00`).getUTCDay() + 6) % 7
  const line = (v, max) => tidy(v).replace(/\s+/g, ' ').trim().slice(0, max)

  // ── 오늘 한 장: 오늘 할 일 · 다가온 과제 · 오늘 시간표 · 오늘 모임 일정 · 오늘 공부 (나만 봐요) ──
  on('GET', '/api/me/today', ({ user }) => {
    const today = dayOf()
    const st = studyOf(user)
    let tt = []
    try { tt = (JSON.parse(user.timetable || 'null') || [])[dowOf(today)] || [] } catch {}
    return {
      day: today, mins: st.today.total, goal: st.goal, active: st.active ? st.active.subject : null,
      todos: all('SELECT id, text, subject, done FROM todos WHERE user_id = ? AND day = ? ORDER BY done, id', user.id, today),
      tasks: all('SELECT id, title, subject, due, memo FROM tasks WHERE user_id = ? AND done = 0 AND due <= ? ORDER BY due, id LIMIT 20', user.id, addDays(today, 3)).map((t) => ({ ...t, left: Math.round((dayStart(t.due) - dayStart(today)) / DAY) })),
      timetable: tt.filter(Boolean).length ? tt : [],
      events: all("SELECT e.id, e.title, e.time, e.meet_id AS meetId, m.name AS meet FROM meet_events e JOIN meets m ON m.id = e.meet_id JOIN meet_members x ON x.meet_id = m.id WHERE x.user_id = ? AND x.status = 'ok' AND m.status = 'ok' AND e.day = ? ORDER BY e.time, e.id", user.id, today),
      ddays: all('SELECT title, day FROM ddays WHERE user_id = ? AND day >= ? ORDER BY day LIMIT 3', user.id, today).map((d) => ({ ...d, left: Math.round((dayStart(d.day) - dayStart(today)) / DAY) })),
    }
  }, 'user')

  // ── 과목별 목표: 과목마다 한 주에 몇 분 (나만 봐요) · 이번 주(월요일부터) 과목별 공부 시간과 함께 ──
  const subjOut = (u) => {
    const today = dayOf()
    const from = addDays(today, -dowOf(today))
    const a = dayStart(from)
    const t = now()
    let goals = {}
    try { goals = JSON.parse(u.subj_goals || '{}') || {} } catch {}
    const mins = Object.fromEntries(all('SELECT subject, SUM(MAX(0, MIN(COALESCE(ended_at, ping_at + ?), ?) - MAX(started_at, ?))) ms FROM study WHERE user_id = ? AND COALESCE(ended_at, ping_at + ?) > ? GROUP BY subject', STALE, t, a, u.id, STALE, a).map((r) => [r.subject, Math.round((r.ms || 0) / 60_000)]))
    return { from, to: addDays(from, 6), subjects: SUBJECTS, goals, mins }
  }
  on('GET', '/api/me/subject-goals', ({ user }) => subjOut(user), 'user')
  on('POST', '/api/me/subject-goals', ({ user, body: b }) => {
    limit(`sgoal:${user.id}`, 30, 60_000)
    const goals = {}
    for (const s of SUBJECTS) {
      const v = Number(b.goals?.[s])
      if (!v) continue
      if (!Number.isInteger(v) || v < 10 || v > 3000) fail(400, 'goal', '과목마다 한 주 10분부터 50시간까지 정할 수 있어요')
      goals[s] = v
    }
    run('UPDATE users SET subj_goals = ? WHERE id = ?', JSON.stringify(goals), user.id)
    return subjOut(userFromId(user.id))
  }, 'user')

  // ── 내가 받은 도움 된 답: 질문 쓴 사람이 내 댓글을 뽑은 것 ──
  on('GET', '/api/me/accepted', ({ user }) => ({
    list: all('SELECT c.id, c.body, c.created_at, p.id AS postId, p.title FROM posts p JOIN comments c ON c.id = p.answer_id WHERE c.user_id = ? AND p.deleted = 0 AND p.hidden = 0 AND c.deleted = 0 AND c.hidden = 0 ORDER BY c.id DESC LIMIT 100', user.id).map((r) => ({ id: r.id, body: r.body, at: r.created_at, postId: r.postId, title: r.title })),
  }), 'user')

  // ── 단어장 가져오기: 한 번에 200개까지 (낱말 · 뜻) ──
  on('POST', '/api/me/vocab/import', ({ user, body: b }) => {
    limit(`vimp:${user.id}`, 6, 600_000)
    const items = (Array.isArray(b.items) ? b.items : []).map((x) => [line(x?.[0], 40), line(x?.[1], 80)]).filter((x) => x[0] && x[1]).slice(0, 200)
    if (!items.length) fail(400, 'empty', "한 줄에 '낱말, 뜻'을 적어 주세요")
    const have = new Set(all('SELECT word FROM vocab WHERE user_id = ?', user.id).map((r) => r.word))
    let room = 500 - have.size
    let added = 0
    for (const [w, m] of items) {
      if (have.has(w) || room <= 0) continue
      checked(w, m)
      run('INSERT INTO vocab(user_id, word, meaning, created_at) VALUES(?, ?, ?, ?)', user.id, w, m, now())
      have.add(w)
      room--
      added++
    }
    return { added, skipped: items.length - added, list: all('SELECT id, word, meaning, known FROM vocab WHERE user_id = ? ORDER BY known, id DESC', user.id) }
  }, 'user')

  // ── 로그인한 기기에 내가 알아볼 이름 붙이기 ──
  on('POST', '/api/me/sessions/:id/name', ({ user, p, body: b }) => {
    const label = line(b.name, 16)
    if (label) checked(label)
    if (!run('UPDATE sessions SET label = ? WHERE rowid = ? AND user_id = ?', label || null, intId(p.id), user.id).changes) fail(404, 'gone', '없는 기기예요')
    return { ok: true }
  }, 'user')

  // ── 공지를 읽은 사람 수 (누가 읽었는지는 운영진에게도 보여 주지 않고 수만 세요) ──
  on('POST', '/api/notices/seen', ({ user, body: b }) => {
    limit(`nseen:${user.id}`, 60, 60_000)
    for (const id of (Array.isArray(b.ids) ? b.ids : []).map(Number).filter(Number.isInteger).slice(0, 10)) if (get('SELECT 1 FROM notices WHERE id = ?', id)) run('INSERT OR IGNORE INTO notice_reads(notice_id, user_id) VALUES(?, ?)', id, user.id)
    return { ok: true }
  }, 'user')

  // ── 자주 묻는 것: 운영진이 더한 문답 (도움말 맨 위에 보여요) ──
  on('GET', '/api/faq', () => ({ list: jset('faq_extra', []) }), 'reader')
  on('POST', '/api/admin/faq', ({ user, body: b }) => {
    const list = (Array.isArray(b.list) ? b.list : []).map((x) => [line(x?.[0], 60), line(x?.[1], 300)]).filter((x) => x[0] && x[1]).slice(0, 20)
    setting('faq_extra', JSON.stringify(list))
    audit(user.id, 'faq', null, `자주 묻는 것 ${list.length}개`)
    return { list }
  }, 'staff')

  // ── 강의 묶음: 운영진이 강의 여러 개를 차례로 묶어요 (에듀에서 누구나 봐요) ──
  const tracksOut = () => jset('edu_tracks', []).map((t) => ({ name: t.name, intro: t.intro || '', courses: (t.ids || []).map((id) => get('SELECT c.id, c.title, c.subject, c.level FROM courses c WHERE c.id = ? AND c.deleted = 0 AND c.hidden = 0', id)).filter(Boolean).map((c) => ({ ...c, lessons: all('SELECT id FROM lessons WHERE course_id = ? AND open = 1 AND deleted = 0 AND hidden = 0 ORDER BY no, id', c.id).map((l) => l.id) })).filter((c) => c.lessons.length) })).filter((t) => t.courses.length)
  on('GET', '/api/edu/tracks', () => ({ list: tracksOut(), all: all('SELECT c.id, c.title, c.subject FROM courses c WHERE c.deleted = 0 AND c.hidden = 0 AND EXISTS (SELECT 1 FROM lessons l WHERE l.course_id = c.id AND l.open = 1 AND l.deleted = 0 AND l.hidden = 0) ORDER BY c.id') }), 'reader')
  on('POST', '/api/admin/tracks', ({ user, body: b }) => {
    const list = (Array.isArray(b.list) ? b.list : []).map((t) => ({ name: line(t?.name, 20), intro: line(t?.intro, 60), ids: [...new Set((Array.isArray(t?.ids) ? t.ids : []).map(Number).filter(Number.isInteger))].slice(0, 8) })).filter((t) => t.name && t.ids.length).slice(0, 10)
    setting('edu_tracks', JSON.stringify(list))
    audit(user.id, 'tracks', null, `강의 묶음 ${list.length}개`)
    return { list: tracksOut() }
  }, 'staff')

  // ── 질문 묶음: 운영진이 직접 만든 묶음 (기본 묶음은 화면 파일에 있어요) ──
  on('GET', '/api/admin/qpacks', () => ({ list: jset('qpacks', []) }), 'staff')
  on('POST', '/api/admin/qpacks', ({ user, body: b }) => {
    const list = (Array.isArray(b.list) ? b.list : []).map((x) => ({ name: line(x?.name, 16), list: (Array.isArray(x?.list) ? x.list : []).map((q) => line(q, 60)).filter(Boolean).slice(0, 60) })).filter((x) => x.name && x.list.length).slice(0, 8)
    setting('qpacks', JSON.stringify(list))
    audit(user.id, 'qpacks', null, `질문 묶음 ${list.length}개`)
    return { list }
  }, 'staff')

  // ── 운영실: 한 회원이 남긴 것을 날짜순으로 (숨긴 것 · 신고 수 포함 · 실명과 공부 기록은 없어요) ──
  on('GET', '/api/admin/members/:id/timeline', ({ p }) => {
    const u = userFromId(intId(p.id))
    if (!u || u.role === 'guest') fail(404, 'gone', '없는 회원이에요')
    const rep = (type, id) => n('SELECT COUNT(*) n FROM reports WHERE type = ? AND target = ?', type, id)
    const rows = [
      ...all('SELECT id, title AS text, created_at, hidden, hidden_reason FROM posts WHERE user_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 60', u.id).map((r) => ({ type: 'post', ...r })),
      ...all('SELECT id, body AS text, created_at, hidden, hidden_reason FROM comments WHERE user_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 60', u.id).map((r) => ({ type: 'comment', ...r })),
      ...all('SELECT id, body AS text, created_at, hidden, hidden_reason FROM answers WHERE user_id = ? AND deleted = 0 ORDER BY id DESC LIMIT 30', u.id).map((r) => ({ type: 'answer', ...r })),
    ].sort((a, b) => b.created_at - a.created_at).slice(0, 100)
    return {
      member: { id: u.id, name: u.status === 'left' ? '떠난 회원' : tagName(u), status: u.status, warns: u.warns || 0, createdAt: u.created_at },
      list: rows.map((r) => ({ type: r.type, kind: KO[r.type], id: r.id, text: String(r.text).replace(/\s+/g, ' ').slice(0, 140), at: r.created_at, hidden: !!r.hidden, reason: r.hidden_reason || '', reports: rep(r.type, r.id) })),
      counts: { hidden: rows.filter((r) => r.hidden).length, reported: rows.filter((r) => rep(r.type, r.id)).length },
    }
  }, 'staff')

  // ── 운영실: 사전 시험장 — 문장 여러 줄을 한꺼번에 재 봐요 (저장하지 않아요) ──
  on('POST', '/api/admin/prof/lab', ({ body: b }) => {
    const lines = String(b.text || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 300)
    if (!lines.length) fail(400, 'empty', '한 줄에 한 문장씩 적어 주세요')
    const rows = lines.map((t) => { const m = prof().mask(t.slice(0, 300)); return { text: t.slice(0, 300), masked: m.text, words: m.words } })
    const hit = rows.filter((r) => r.words.length)
    const count = {}
    for (const r of hit) for (const w of r.words) count[w] = (count[w] || 0) + 1
    return { total: rows.length, hit: hit.length, rows: rows.slice(0, 300), words: Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 30) }
  }, 'staff')

  // ── 모임 할 일: 내가 맡을게요 (다시 누르면 내려놓아요) ──
  on('POST', '/api/meets/:id/todos/:tid/mine', ({ user, p }) => {
    const id = intId(p.id)
    meetSee(id, user)
    if (!meetRole(id, user.id)) fail(403, 'meet', '모임에 들어간 사람만 할 수 있어요')
    const t = get('SELECT * FROM meet_todos WHERE id = ? AND meet_id = ?', intId(p.tid), id)
    if (!t) fail(404, 'gone', '없는 할 일이에요')
    if (t.who_id && t.who_id !== user.id) fail(409, 'taken', '다른 사람이 맡았어요')
    run('UPDATE meet_todos SET who_id = ? WHERE id = ?', t.who_id === user.id ? null : user.id, t.id)
    return { ok: true }
  }, 'user')

  // ── 10분마다: 내일 있는 모임 일정을 '갈게요' 누른 사람과 올린 사람에게 한 번 알려요 ──
  function sweep3() {
    const tomorrow = addDays(dayOf(), 1)
    for (const e of all("SELECT e.*, m.name AS meet FROM meet_events e JOIN meets m ON m.id = e.meet_id WHERE e.noted = 0 AND e.day = ? AND m.status = 'ok'", tomorrow)) {
      run('UPDATE meet_events SET noted = 1 WHERE id = ?', e.id)
      const to = new Set(all('SELECT user_id FROM event_att WHERE event_id = ?', e.id).map((x) => x.user_id))
      if (e.created_by) to.add(e.created_by)
      for (const uid of to) note(uid, 'meet', `내일${e.time ? ` ${e.time}` : ''} '${e.meet}' 일정이 있어요: ${e.title}`, `#/meet/${e.meet_id}`)
    }
  }
  void author
  return { sweep3 }
}
