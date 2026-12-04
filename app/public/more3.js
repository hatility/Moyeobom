// 모여봄 0.1.0 — 여덟째 묶음에서 더한 쪽 · 판 · 동작 (more2.js 가 불러서 합쳐요)
// 안전: 사람이 쓴 글은 모두 esc() 를 거쳐 넣어요.
/* global ic */
import { esc, LS, api, POST, S, isStaff, W, today, dayLabel, when, hm, PILL, KPI, SUBJ, toast, render, reload, ACT } from './app.js' // 서로 불러오는 사이라 맨 위에서 바로 쓰면 안 돼요 (함수 안에서만)
import * as SND from './sound.js' // 공부할 때 소리 (잔잔한 소리 · 유튜브 플리)
// 유튜브 칸을 화면 안으로: 칸 높이(--ytslot-h)는 sound.js 의 ResizeObserver 가 다음 그리기 전에 채워요.
// 켠 바로 그때만 맞추면 칸이 다 늘어난 뒤 아래가 화면 밖으로 나갔어요(휴대폰 360 · 8px) — 두 프레임 뒤에 한 번 더 (12-04)
const ytShow = () => { const go = () => document.querySelector('.ytslot')?.scrollIntoView({ block: 'nearest' }); go(); requestAnimationFrame(() => requestAnimationFrame(go)) }

const top = (title, back = '', right = '') => `<div class="top"><a ${back ? `href="${back}"` : 'data-act="back"'} aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">${title}</b><span class="sp"></span>${right}</div>`
const LOCK = () => `<span class="lockc">${ic('lock')}나만 봐요</span>`
const emptyBox = (icon, title, text, btn = '') => `<div class="empty"><div class="circ">${ic(icon)}</div><div class="h2">${title}</div><p class="s mt4">${text}</p>${btn}</div>`
const md2 = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const wdOf = (iso) => W[new Date(`${iso}T12:00:00+09:00`).getUTCDay()]
const subjDot = (s) => (s ? `<em class="sdot" style="--c:${SUBJ[s] || SUBJ.기타}">${esc(s)}</em>` : '')
const LEFT = (n) => (n < 0 ? `${-n}일 지남` : n === 0 ? '오늘까지' : n === 1 ? '내일까지' : `D-${n}`)
const shuffle = (a) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
const readOf = (c) => { const rd = LS.get('mb-edu', {})[c.id]?.read || []; return c.lessons.filter((id) => rd.includes(id)).length }
const sum7 = (rows, key) => rows.reduce((m, r) => m + (r[key] || 0), 0)

const SCREENS = {
  // 오늘 한 장: 오늘 할 것을 한 화면에
  today: { title: '오늘 한 장', tab: '공부방', nav: '공부방', load: async () => { S.data.td = await api('/api/me/today') }, view: () => {
    const d = S.data.td
    const pct = Math.min(100, Math.round((d.mins / Math.max(1, d.goal)) * 100))
    const done = d.todos.filter((t) => t.done).length
    return { html: `<div class="pad">${top('오늘 한 장', '#/study', LOCK())}
      <section class="card t1hero"><span class="xs">${esc(dayLabel(d.day))}</span><b class="t1big tn">${hm(d.mins)}</b><span class="s">오늘 공부 · 목표 ${hm(d.goal)}의 ${pct}%${d.active ? ` · 지금 ${esc(d.active)} 공부 중` : ''}</span><div class="tgb2 mt8"><i style="width:${pct}%"></i></div><div class="row mt12" style="gap:8px"><a class="btn" href="#/timer">${ic('play')} 타이머</a><a class="btn gh" href="#/planner">${ic('calendar-range')} 플래너</a></div></section>
      ${d.timetable.length ? `<section class="card mt12"><div class="row"><b class="t f1">오늘 시간표</b><a class="xs lnk" href="#/timetable">고치기</a></div><div class="t1tt">${d.timetable.map((s, i) => (s ? `<span style="--c:${SUBJ[s] || 'var(--line)'}"><em class="tn">${i + 1}</em>${esc(s)}</span>` : '')).join('')}</div></section>` : ''}
      <div class="t1g">
        <section class="card"><div class="row"><b class="t f1">오늘 할 일</b><span class="xs tn">${d.todos.length ? `${done} / ${d.todos.length}` : ''}</span></div>${d.todos.map((t) => `<div class="td${t.done ? ' on' : ''}"><a class="ck" data-act="tdToggle" data-v="${t.id}" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.text)}">${t.done ? ic('check') : ''}</a><span class="f1">${t.done ? `<s>${esc(t.text)}</s>` : esc(t.text)}${subjDot(t.subject)}</span></div>`).join('') || '<div class="xs none">오늘 할 일을 플래너에 적어 봐요. 세 개면 충분해요.</div>'}</section>
        <section class="card"><div class="row"><b class="t f1">다가온 과제</b><a class="xs lnk" href="#/tasks">모두</a></div>${d.tasks.map((t) => `<div class="td"><span class="f1">${esc(t.title)}${subjDot(t.subject)}${t.memo ? `<span class="xs tmemo">${esc(t.memo)}</span>` : ''}</span><em class="dleft tn${t.left <= 1 ? ' hot' : ''}">${LEFT(t.left)}</em></div>`).join('') || '<div class="xs none">사흘 안에 마감인 과제가 없어요</div>'}</section>
      </div>
      ${d.events.length ? `<section class="card mt12"><b class="t">오늘 모임 일정</b>${d.events.map((e) => `<a class="rowv" href="#/meet/${e.meetId}"><span class="tn">${esc(e.time || '종일')}</span><span class="f1 ell">${esc(e.title)}</span><span class="xs ell">${esc(e.meet)}</span></a>`).join('')}</section>` : ''}
      ${d.ddays.length ? `<div class="chips wrap mt12" style="margin-bottom:0">${d.ddays.map((x) => `<span class="chip">${esc(x.title)} <b class="tn">${x.left ? `D-${x.left}` : 'D‑day'}</b></span>`).join('')}</div>` : ''}</div>` }
  } },
  // 단어 시험: 단어장에서 뜻 고르기
  vocabtest: { title: '단어 시험', tab: '공부방', nav: '공부방', load: async () => { S.data.vocab = await api('/api/me/vocab'); S.vt = null }, view: () => {
    const l = S.data.vocab.list
    const t = S.vt
    const left = l.filter((x) => !x.known).length
    if (!t) return { html: `<div class="pad">${top('단어 시험', '#/vocab', LOCK())}${l.length >= 4 && left ? `<section class="card c vt0"><div class="circ">${ic('spell-check')}</div><b class="h2 mt12" style="display:block">외우는 낱말 ${left}개 가운데 ${Math.min(10, left)}문제</b><p class="s mt4">낱말을 보고 뜻을 골라요. 맞힌 낱말은 '외웠어요'로 옮길 수 있어요.</p><button class="btn mt16" data-act="vtStart">${ic('play')} 시작하기</button></section>` : emptyBox('spell-check', '아직 시험을 볼 수 없어요', '단어장에 낱말이 네 개는 있어야 보기를 만들 수 있어요.', '<a class="btn mt16" href="#/vocab">단어장으로</a>')}</div>` }
    if (t.i >= t.items.length) return { html: `<div class="pad">${top('단어 시험', '#/vocab', LOCK())}<section class="card c vt0"><div class="circ">${ic('party-popper')}</div><b class="h2 mt12" style="display:block">${t.items.length}문제 가운데 ${t.right}문제 맞혔어요</b><p class="s mt4">${t.right === t.items.length ? '모두 맞혔어요. 내일 한 번 더 보면 더 오래 남아요.' : '틀린 낱말은 단어장에 그대로 있어요. 뜻을 가리고 다시 떠올려 봐요.'}</p><div class="row mt16" style="gap:8px;justify-content:center"><button class="btn" data-act="vtStart">다시 풀기</button><a class="btn gh" href="#/vocab">단어장</a></div></section></div>` }
    const q = t.items[t.i]
    const picked = t.pick != null
    return { html: `<div class="pad">${top('단어 시험', '#/vocab', `<span class="xs tn">${t.i + 1} / ${t.items.length}</span>`)}
      <section class="card vtq"><b class="vtw">${esc(q.word)}</b><div class="vto" role="radiogroup" aria-label="뜻 고르기">${q.opts.map((o, k) => `<a class="opt${picked && k === q.answer ? ' ok' : ''}${picked && t.pick === k && k !== q.answer ? ' no' : ''}" data-act="vtPick" data-v="${k}" role="radio" aria-checked="${t.pick === k}"${picked ? ' aria-disabled="true"' : ''}>${esc(o)}</a>`).join('')}</div>
        ${picked ? `<div class="row mt12" style="gap:8px">${t.pick === q.answer ? `<a class="btn gh" data-act="vtKnown" data-v="${q.id}">${ic('check')} 외웠어요로 옮기기</a>` : `<span class="xs f1">정답은 '${esc(q.opts[q.answer])}'</span>`}<span class="sp"></span><button class="btn" data-act="vtNext">${t.i + 1 === t.items.length ? '결과 보기' : '다음'}</button></div>` : ''}</section></div>` }
  } },
  // 과목별 목표
  subjgoals: { title: '과목별 목표', tab: '공부방', nav: '공부방', load: async () => { S.data.sg = await api('/api/me/subject-goals') }, view: () => {
    const d = S.data.sg
    return { html: `<div class="pad">${top('과목별 목표', '#/study', LOCK())}<p class="s">과목마다 한 주에 얼마나 할지 정해요. 이번 주(${md2(d.from)} ~ ${md2(d.to)}) 공부한 시간과 함께 보여요. 비워 두면 목표 없이 시간만 보여요.</p>
      <section class="card mt12 sgl">${d.subjects.map((s) => { const g = d.goals[s] || 0; const m = d.mins[s] || 0; const pct = g ? Math.min(100, Math.round((m / g) * 100)) : 0; return `<div class="sgr"><b class="sgn" style="--c:${SUBJ[s] || SUBJ.기타}">${esc(s)}</b><div class="f1"><div class="tgb2"><i style="width:${g ? pct : m ? 100 : 0}%;background:${SUBJ[s] || SUBJ.기타}"></i></div><span class="xs tn">${hm(m)}${g ? ` / ${hm(g)} · ${pct}%` : ''}</span></div><label class="sgi"><input class="in" type="number" min="0" max="50" step="0.5" data-sg="${esc(s)}" value="${g ? g / 60 : ''}" placeholder="0" aria-label="${esc(s)} 한 주 목표 시간"><span class="xs">시간</span></label></div>` }).join('')}<div class="row mt12"><span class="xs f1">한 주 10분(0.5시간이면 30분)부터 50시간까지</span><button class="btn" data-act="sgSave">저장</button></div></section></div>` }
  } },
  // 모임 달력: 들어간 모임의 일정을 한데
  meetcal: { title: '모임 달력', tab: '모임', nav: '모임', load: async () => { const a = await api('/api/me/events'); const b = a.next ? await api(`/api/me/events?ym=${a.next}`).catch(() => null) : null; S.data.mc = { a, b } }, view: () => {
    const { a, b } = S.data.mc
    const evs = [...a.events, ...(b?.events || [])].filter((e) => e.meetId && e.day >= a.today).sort((x, y) => (x.day + (x.time || '')).localeCompare(y.day + (y.time || '')))
    const by = {}
    for (const e of a.events) if (e.meetId) by[e.day] = (by[e.day] || 0) + 1
    let last = ''
    return { html: `<div class="pad">${top('모임 달력', '#/meets')}
      <div class="tk2"><section class="card"><div class="lbl2" style="margin-top:0">다가오는 모임 일정 ${evs.length}</div>${evs.map((e) => { const head = e.day !== last ? `<div class="tld tn">${esc(dayLabel(e.day))}</div>` : ''; last = e.day; return `${head}<a class="rowv" href="#/meet/${e.meetId}"><span class="tn">${esc(e.time || '종일')}</span><span class="f1 ell">${esc(e.title)}</span><span class="xs ell">${esc(e.meet)}</span></a>` }).join('') || '<div class="xs none">다가오는 모임 일정이 없어요. 모임 대표가 일정을 올리면 여기에 모여요.</div>'}</section>
        <section class="card"><div class="lbl2" style="margin-top:0">${Number(a.ym.slice(5))}월</div><div class="mcal"><div class="calh">${W.map((w) => `<span>${w}</span>`).join('')}</div><div class="calb">${'<i class="no"></i>'.repeat(a.first)}${Array.from({ length: a.count }, (_, i) => { const iso = `${a.ym}-${String(i + 1).padStart(2, '0')}`; return `<span class="${iso === a.today ? 'now' : ''}${by[iso] ? ' has' : ''}"><b class="tn">${i + 1}</b>${by[iso] ? `<i>${by[iso]}</i>` : ''}</span>` }).join('')}</div></div></section></div>
      <p class="xs mt8">D‑day 와 함께 보려면 <a class="lnk" href="#/calendar">내 일정</a> · 내일 있는 일정은 '갈게요'를 누른 사람에게 하루 전에 알려 줘요</p></div>` }
  } },
  // 강의 묶음: 차례로 듣는 길
  tracks: { title: '강의 묶음', tab: '에듀', nav: '에듀', load: async () => { S.data.trk = await api('/api/edu/tracks'); S.trSel = {} }, view: () => {
    const d = S.data.trk
    const card = (t, i) => { const next = t.courses.find((c) => readOf(c) < c.lessons.length); return `<section class="card trk"><div class="row"><b class="h3 f1">${esc(t.name)}</b>${isStaff() ? `<a class="xs" data-act="trDel" data-v="${i}" aria-label="묶음 지우기">${ic('x')}</a>` : ''}</div>${t.intro ? `<p class="s mt4">${esc(t.intro)}</p>` : ''}<ol class="trl">${t.courses.map((c) => { const r = readOf(c); return `<li><a href="#/course/${c.id}"><span class="f1 ell">${esc(c.title)}</span><span class="xs tn">${r} / ${c.lessons.length}강</span>${r >= c.lessons.length ? ic('check') : ''}</a></li>` }).join('')}</ol>${next ? `<a class="btn sm mt8" href="#/course/${next.id}">${ic('play')} ${esc(next.title)} 이어서</a>` : `<div class="note bl mt8">${ic('party-popper')} 이 묶음을 모두 들었어요</div>`}</section>` }
    return { html: `<div class="pad">${top('강의 묶음', '#/edu')}<p class="s">무엇부터 들을지 모를 때, 차례로 묶어 둔 길을 따라가요.</p>
      ${d.list.map(card).join('') || emptyBox('route', '아직 묶음이 없어요', '운영진이 강의를 차례로 묶으면 여기에 보여요. 그동안은 에듀에서 마음에 드는 강의부터 들어 봐요.', '<a class="btn mt16" href="#/edu">에듀로</a>')}
      ${isStaff() ? `<section class="card mt12"><div class="lbl2" style="margin-top:0">운영진: 묶음 만들기 <span class="xs">고른 차례대로 · 10개까지</span></div><input class="in" data-bind="form.trname" value="${esc(S.form.trname || '')}" maxlength="20" placeholder="묶음 이름 · 예: 공부 습관 잡기" aria-label="묶음 이름"><input class="in mt8" data-bind="form.trintro" value="${esc(S.form.trintro || '')}" maxlength="60" placeholder="한 줄 소개" aria-label="한 줄 소개"><div class="chips wrap mt8" style="margin:0" role="group" aria-label="강의 고르기">${d.all.map((c) => { const k = (S.trOrder || []).indexOf(c.id); return `<a class="chip${k >= 0 ? ' on' : ''}" data-act="trPick" data-v="${c.id}" role="checkbox" aria-checked="${k >= 0}">${k >= 0 ? `${k + 1}. ` : ''}${esc(c.title)}</a>` }).join('')}</div><button class="btn mt12" data-act="trAdd">묶음 더하기</button></section>` : ''}</div>` }
  } },
  // 내가 받은 도움 된 답
  myaccepted: { title: '받은 도움 된 답', tab: '나', nav: '나', load: async () => { S.data.acc = await api('/api/me/accepted') }, view: () => {
    const l = S.data.acc.list
    return { html: `<div class="pad">${top('받은 도움 된 답', '#/me', LOCK())}${l.length ? `<p class="s">질문한 사람이 내 댓글을 도움 된 답으로 뽑은 것이에요. 모두 ${l.length}개.</p><div class="list mt12">${l.map((x) => `<a class="row2" href="#/post/${x.postId}/c/${x.id}"><div class="l1"><span class="slv">도움 된 답</span><b class="ttl">${esc(x.title)}</b></div><div class="xs">${esc(String(x.body).replace(/\s+/g, ' ').slice(0, 90))} · ${when(x.at)}</div></a>`).join('')}</div>` : emptyBox('badge-check', '아직 뽑힌 답이 없어요', "답을 기다리는 질문에 아는 것을 한 줄 남겨 봐요. 질문한 사람이 도움 된 답으로 뽑으면 여기에 모여요.", '<a class="btn mt16" href="#/openq">답을 기다리는 질문</a>')}</div>` }
  } },
  // ── 운영실 ──
  'admin.usertl': { title: '회원이 남긴 것', layout: 'admin', nav: '회원', load: async (id) => { S.data.utl = await api(`/api/admin/members/${encodeURIComponent(id)}/timeline`) }, view: () => {
    const d = S.data.utl
    return { html: `<div class="apad"><div class="ahead"><div><h2>${esc(d.member.name)} · 남긴 것</h2><p class="s mt4">글 · 댓글 · 오늘의 질문 답을 날짜순으로 봐요. 실명과 공부 기록은 여기에 없어요 · 경고 ${d.member.warns}번 · 숨긴 것 ${d.counts.hidden} · 신고된 것 ${d.counts.reported}</p></div><a class="btn gh" href="#/admin/member/${d.member.id}">회원 제어판</a></div>
      <div class="tbl">${d.list.map((x) => `<a class="tr utr" href="${x.type === 'answer' ? `#/admin/member/${d.member.id}` : `#/admin/target/${x.type}/${x.id}`}">${PILL(x.kind, '')}<span class="f1 ell">${esc(x.text)}</span>${x.hidden ? PILL(`숨김${x.reason ? ` · ${x.reason}` : ''}`, 'y') : ''}${x.reports ? PILL(`신고 ${x.reports}`, 'r') : ''}<span class="xs tn">${when(x.at)}</span></a>`).join('') || '<div class="tr"><span class="xs">남긴 것이 없어요</span></div>'}</div></div>` }
  } },
  'admin.proflab': { title: '사전 시험장', layout: 'admin', nav: '낱말 규칙', view: () => {
    const r = S.data.lab
    return { html: `<div class="apad"><div class="ahead"><div><h2>사전 시험장</h2><p class="s mt4">문장을 여러 줄 붙여 넣고 사전이 무엇을 가리는지 한꺼번에 봐요. 저장하지 않아요 · 한 번에 300줄</p></div><a class="btn gh" href="#/admin/words">사전 설정</a></div>
      <div class="acard"><textarea class="in" rows="8" data-bind="form.labtext" placeholder="한 줄에 한 문장씩&#10;예: 공지 봤어요&#10;예: 작년에 비해 쉬워요" aria-label="시험할 문장들">${esc(S.form.labtext || '')}</textarea><div class="row mt8"><span class="xs f1">평범한 말이 가려지면 낱말 규칙의 '가리지 않을 말'에 더해요</span><button class="btn" data-act="labRun">재 보기</button></div></div>
      ${r ? `<div class="kgrid2">${KPI('잰 문장', `${r.total}줄`)}${KPI('가린 문장', `${r.hit}줄`, `${Math.round((r.hit / Math.max(1, r.total)) * 100)}%`)}${KPI('걸린 낱말', `${r.words.length}가지`)}</div>
        ${r.words.length ? `<div class="acard mt12"><div class="ach"><b>많이 걸린 낱말</b></div><div class="chips wrap" style="margin:0">${r.words.map(([w, c]) => `<span class="chip">${esc(w)} <b class="tn">${c}</b></span>`).join('')}</div></div>` : ''}
        <div class="tbl mt12">${r.rows.filter((x) => x.words.length).map((x) => `<div class="tr labr"><span class="f1">${esc(x.masked)}</span><span class="xs">${x.words.map((w) => esc(w)).join(', ')}</span></div>`).join('') || '<div class="tr"><span class="xs">가린 문장이 없어요</span></div>'}</div>` : ''}</div>` }
  } },
  'admin.weekly': { title: '주간 보고', layout: 'admin', nav: '주간 보고', load: async () => { const [o, r] = await Promise.all([api('/api/admin/overview?days=14'), api('/api/admin/reportstats')]); S.data.wkr = { o, r } }, view: () => {
    const { o, r } = S.data.wkr
    const cur = o.series.slice(-7)
    const prev = o.series.slice(-14, -7)
    const rw = r.weeks.at(-1)
    const row = (label, key, fmt = (v) => `${v}`) => { const a = sum7(cur, key); const b = sum7(prev, key); const d = a - b; return `<div class="tr" style="--cols:1.4fr 1fr 1fr 1fr"><span>${label}</span><span class="tn">${fmt(a)}</span><span class="tn">${fmt(b)}</span><span class="tn">${d === 0 ? '같음' : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}`}</span></div>` }
    return { html: `<div class="apad wkrep"><div class="ahead"><div><h2>주간 보고</h2><p class="s mt4">${md2(cur[0].day)} ~ ${md2(cur.at(-1).day)} · 모두 합친 수예요. 사람마다 숫자는 없어요</p></div><a class="btn gh" data-act="print">${ic('printer')} 인쇄</a></div>
      <div class="tbl stt"><div class="tr th" style="--cols:1.4fr 1fr 1fr 1fr"><span>항목</span><span>이번 7일</span><span>그 앞 7일</span><span>달라진 것</span></div>${row('새 회원', 'members')}${row('글', 'posts')}${row('댓글', 'comments')}${row('오늘의 질문 답', 'answers')}${row('공부 시간', 'study', (v) => hm(v))}${row('들어온 신고', 'reports')}${row('처리한 신고', 'handled')}</div>
      <div class="agrid mt12"><div class="acard"><div class="ach"><b>신고 살피기</b></div><ul class="hi5"><li>지금 살펴볼 신고 <b>${r.results.open}건</b></li><li>이번 주 처리에 걸린 시간(가운데 값) <b>${rw.midHours == null ? '처리한 것 없음' : `${rw.midHours}시간`}</b></li><li>48시간 안에 처리한 비율 <b>${rw.in48 == null ? '-' : `${rw.in48}%`}</b></li><li>사전이 먼저 알린 것(90일) <b>${r.auto.prof}건</b></li></ul></div>
        <div class="acard"><div class="ach"><b>지금</b></div><ul class="hi5"><li>회원 <b>${o.totals?.members ?? '-'}명</b> · 지난 7일에 들어온 사람 <b>${o.active?.d7 ?? '-'}명</b></li><li>걸려 있는 공지 <b>${o.notices?.length ?? 0}개</b> · 열린 특별 게시판 <b>${(o.boards || []).length}개</b></li><li>${o.season ? `시즌 '${esc(o.season.name)}' · ${Math.floor(o.season.mins / 60)} / ${o.season.goal}시간` : '열린 시즌 없음'}</li></ul></div></div>
      <p class="xs mt12">다음 주에 볼 것을 한 줄 적어 운영진과 나눠요 (인쇄하면 이 한 장만 나와요)</p></div>` }
  } },
  'admin.faq': { title: '자주 묻는 것', layout: 'admin', nav: '자주 묻는 것', load: async () => { S.data.faq = await api('/api/faq'); S.form.faqtext = S.data.faq.list.map(([q, a]) => `${q} | ${a}`).join('\n') }, view: () => ({ html: `<div class="apad"><div class="ahead"><div><h2>자주 묻는 것</h2><p class="s mt4">도움말 맨 위 '운영진이 알려 줘요'에 보여요. 요즘 자주 들어오는 질문을 적어 두면 같은 답을 여러 번 하지 않아도 돼요</p></div><a class="btn gh" href="#/help">도움말 보기</a></div>
    <div class="acard"><textarea class="in" rows="10" data-bind="form.faqtext" placeholder="한 줄에 하나 · 질문 | 답&#10;예: 급식 사진 올려도 돼요? | 네, 얼굴이 안 나오게만 찍어 주세요" aria-label="자주 묻는 것">${esc(S.form.faqtext || '')}</textarea><div class="row mt8"><span class="xs f1">질문 60자 · 답 300자 · 20개까지 · 세로 줄( | )로 나눠요</span><button class="btn" data-act="faqSave">저장</button></div></div></div>` }) },
}

const SHEETS = {
  // 공부할 때 소리: 잔잔한 소리(사이트 안에서 만듦) · 유튜브 플리(운영진이 고른 공식 채널 · 누를 때만 불러옴)
  sound: () => {
    const s = SND.soundNow()
    return `<b class="h2">공부할 때 소리</b><p class="s mt4">방을 나가면 저절로 꺼져요</p>
      <div class="lbl2">잔잔한 소리 <span class="xs">사이트 안에서 만들어요 · 바깥으로 아무것도 안 가요</span></div>
      <div class="sndg" role="radiogroup" aria-label="잔잔한 소리">${SND.NOISES.map(([k, t, i]) => `<a class="sndt${s.noise === k ? ' on' : ''}" data-act="sndPick" data-v="${k}" role="radio" aria-checked="${s.noise === k}">${ic(i)}<span>${t}</span></a>`).join('')}</div>
      <label class="sndv">${ic(s.vol ? 'volume-2' : 'volume-x')}<input type="range" min="0" max="100" step="5" value="${Math.round(s.vol * 100)}" data-snd-vol aria-label="소리 크기"></label>
      ${s.noise ? `<a class="btn wide gh mt8" data-act="sndOff">${ic('volume-x')} 소리 끄기</a>` : ''}
      ${S.config.youtube === false || !S.config.ytList?.length ? '' : `<div class="lbl2">유튜브 플리 <span class="xs">운영진이 고른 공식 채널 · 24시간 라이브</span></div>
      <div class="note bl">누르면 이 기기의 접속 정보(IP 등)가 YouTube(Google)로 가요 · 광고가 나올 수 있어요 · 플레이어가 화면에 보일 때만 들려요${SND.pipOk() ? ' · 이 브라우저는 작은 창에 띄워요' : ''}</div>
      <div class="ytl mt8">${S.config.ytList.map(([id, t, ch]) => `<a class="li${s.yt === id ? ' on' : ''}" data-act="ytPlay" data-v="${id}"><span class="yti">${ic('music-2')}</span><span class="f1 t">${esc(t)}<div class="xs">${esc(ch)} · 라이브</div></span>${s.yt === id ? (s.fold ? PILL('접어서 멈춤') : PILL(s.pip ? '작은 창' : '듣는 중', 'g')) : ic('play')}</a>`).join('')}</div>
      ${s.yt ? `<a class="btn wide gh mt8" data-act="ytClose">${ic('x')} 유튜브 끄기</a>` : ''}`}
      <a class="btn wide gh mt12" data-act="close">닫기</a>`
  },
  devName: () => `<b class="h2">기기 이름</b><p class="s mt4">내가 알아볼 이름을 붙여요. 나만 봐요.</p><input class="in mt12" data-bind="form.devname" value="${esc(S.form.devname || '')}" maxlength="16" placeholder="예: 내 방 노트북" aria-label="기기 이름" data-enter="devNameSet"><div class="row mt12" style="gap:8px"><button class="btn gh f1" data-act="devNameOff">이름 지우기</button><button class="btn f1" data-act="devNameSet">저장</button></div>`,
  vimport: () => `<b class="h2">낱말 한꺼번에 넣기</b><p class="s mt4">한 줄에 하나씩 '낱말, 뜻'으로 적어요. 표에서 복사해 붙여도 돼요(탭으로 나뉜 것). 한 번에 200개.</p><textarea class="in mt12" rows="8" data-bind="form.vimp" placeholder="abandon, 버리다&#10;benefit, 이익" aria-label="낱말과 뜻">${esc(S.form.vimp || '')}</textarea><button class="btn mt12" data-act="vImportDo" style="width:100%">넣기</button>`,
  tfaBackup: () => `<b class="h2">예비 코드 다섯 개</b><p class="s mt4">인증 앱을 잃어버렸을 때 6자리 대신 넣어요. 하나는 한 번만 쓸 수 있어요. <b>지금만 보여 줘요.</b></p><div class="bkc mt12">${(S.backup || []).map((c) => `<code>${esc(c)}</code>`).join('')}</div><div class="row mt12" style="gap:8px"><button class="btn gh f1" data-act="bkSave">${ic('download')} 파일로 저장</button><button class="btn f1" data-act="bkDone">적어 뒀어요</button></div>`,
}

const need = (v, msg) => { if (!String(v || '').trim()) throw new Error(msg); return String(v).trim() }
const ACTS = {
  // 공부할 때 소리: 한 번에 하나만 (잔잔한 소리를 켜면 유튜브는 꺼요 · 반대도)
  sndPick: async (k) => {
    SND.ytClose()
    if (SND.soundNow().noise === k) SND.stopNoise()
    else await SND.playNoise(k)
    render()
  },
  sndOff: () => { SND.stopNoise(); render() },
  ytPlay: (id) => {
    const how = SND.ytOpen(id, S.config.ytList || []) // 'pip' = PC 작은 창 · 'dock' = 방 안 한 칸
    if (!how) return
    S.sheet = null
    render()
    if (how === 'pip') return toast('작은 창에 띄웠어요 · 안 나오면 창에서 ▶ 를 눌러요', 'ok')
    ytShow() // 켤 때 플레이어가 화면 안에 있게 (유튜브: 안 보이는 채로 자동 재생 금지)
    toast('유튜브를 켰어요 · 타이머 아래에 있어요', 'ok')
  },
  ytFold: () => SND.ytFold(), // 플레이어 제목 줄: 접으면 멈추고 펴면 다시 틀어요 (sound.js)
  ytClose: () => { SND.ytClose(); render() },
  // 운영실 시스템: 유튜브 플리 목록 (운영 책임자 · 한 줄에 '주소 | 제목 | 채널' · 비우면 기본값)
  ytListSave: async () => {
    const r = await POST('/api/admin/ytlist', { text: S.form.ytl ?? '' })
    S.config.ytList = S.config.youtube === false ? [] : r.list
    S.form.ytl = r.list.map(([id, t, c]) => `https://youtu.be/${id} | ${t} | ${c}`).join('\n')
    toast(`유튜브 플리 ${r.list.length}개를 저장했어요`, 'ok')
    render()
  },
  tdToggle: async (v) => { await POST(`/api/todos/${v}/toggle`); await reload() },
  vtStart: () => {
    const l = S.data.vocab.list
    const pool = shuffle(l.filter((x) => !x.known)).slice(0, 10)
    S.vt = { i: 0, right: 0, pick: null, items: pool.map((w) => { const opts = shuffle([w.meaning, ...shuffle([...new Set(l.filter((x) => x.meaning !== w.meaning).map((x) => x.meaning))]).slice(0, 3)]); return { id: w.id, word: w.word, opts, answer: opts.indexOf(w.meaning) } }) }
    render()
  },
  vtPick: (v) => { const t = S.vt; if (t.pick != null) return; t.pick = Number(v); if (t.pick === t.items[t.i].answer) t.right++; render() },
  vtNext: () => { S.vt.i++; S.vt.pick = null; render() },
  vtKnown: async (v) => { S.data.vocab = await POST(`/api/me/vocab/${v}/known`); toast("'외웠어요'로 옮겼어요", 'ok'); ACTS.vtNext() },
  sgSave: async () => {
    const goals = {}
    for (const el of document.querySelectorAll('[data-sg]')) if (Number(el.value) > 0) goals[el.dataset.sg] = Math.round(Number(el.value) * 60)
    S.data.sg = await POST('/api/me/subject-goals', { goals })
    toast('과목별 목표를 저장했어요', 'ok')
    render()
  },
  trPick: (v) => { const id = Number(v); const o = S.trOrder || []; S.trOrder = o.includes(id) ? o.filter((x) => x !== id) : [...o, id]; render() },
  trAdd: async () => {
    const cur = S.data.trk.list.map((t) => ({ name: t.name, intro: t.intro, ids: t.courses.map((c) => c.id) }))
    if (!(S.trOrder || []).length) throw new Error('묶을 강의를 골라 주세요')
    const r = await POST('/api/admin/tracks', { list: [...cur, { name: need(S.form.trname, '묶음 이름을 적어 주세요'), intro: S.form.trintro || '', ids: S.trOrder }] })
    S.data.trk.list = r.list
    S.form.trname = S.form.trintro = ''
    S.trOrder = []
    toast('강의 묶음을 더했어요', 'ok')
    render()
  },
  trDel: async (v) => { const cur = S.data.trk.list.map((t) => ({ name: t.name, intro: t.intro, ids: t.courses.map((c) => c.id) })); cur.splice(Number(v), 1); S.data.trk.list = (await POST('/api/admin/tracks', { list: cur })).list; render() },
  faqSave: async () => { const list = String(S.form.faqtext || '').split('\n').map((x) => x.split('|').map((y) => y.trim())).filter((x) => x[0] && x[1]).map((x) => [x[0], x.slice(1).join(' | ')]); S.data.faq = await POST('/api/admin/faq', { list }); S.faqx = null; toast(`자주 묻는 것 ${S.data.faq.list.length}개를 저장했어요`, 'ok'); render() },
  labRun: async () => { S.data.lab = await POST('/api/admin/prof/lab', { text: need(S.form.labtext, '한 줄에 한 문장씩 적어 주세요') }); render() },
  devNameSet: async () => { await POST(`/api/me/sessions/${S.arg}/name`, { name: need(S.form.devname, '이름을 적어 주세요') }); S.sheet = null; S.form.devname = ''; S.data.sess = (await api('/api/me/sessions')).list; render() },
  devNameOff: async () => { await POST(`/api/me/sessions/${S.arg}/name`, { name: '' }); S.sheet = null; S.data.sess = (await api('/api/me/sessions')).list; render() },
  vExport: () => {
    const rows = S.data.vocab.list.map((x) => [x.word, x.meaning, x.known ? '외움' : ''].map((c) => `"${String(c).replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`).join(',')) // = + - @ 로 시작하면 표 프로그램이 수식으로 읽지 않게 ' 를 붙여요
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([`﻿낱말,뜻,외움\n${rows.join('\n')}`], { type: 'text/csv' }))
    a.download = `모여봄-단어장-${today()}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    toast('단어장을 CSV 로 받았어요', 'ok')
  },
  vImportDo: async () => {
    const items = need(S.form.vimp, "한 줄에 '낱말, 뜻'을 적어 주세요").split('\n').map((l) => { const i = l.search(/[,\t]/); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : null }).filter(Boolean)
    const r = await POST('/api/me/vocab/import', { items })
    S.data.vocab = { list: r.list }
    S.sheet = null
    S.form.vimp = ''
    toast(`${r.added}개를 넣었어요${r.skipped ? ` · ${r.skipped}개는 이미 있거나 자리가 없어요` : ''}`, 'ok')
    render()
  },
  bkSave: () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`모여봄 로그인 예비 코드 (${today()})\n하나는 한 번만 쓸 수 있어요.\n\n${(S.backup || []).join('\n')}\n`], { type: 'text/plain' })); a.download = `모여봄-예비코드-${today()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) },
  bkDone: () => { S.backup = null; S.sheet = null; render() },
  mtMine: async (v) => { const id = (S.data.meet?.meet || S.data.meet)?.id; await POST(`/api/meets/${id}/todos/${v}/mine`); S.data.mx = await api(`/api/meets/${id}/extra`); render() },
}

// ── 그린 뒤 손질 ──
const main = () => document.getElementById('main')
const once = (sel, where, html, root = main()) => { if (!root || root.querySelector(sel)) return null; const el = typeof where === 'string' ? root.querySelector(where) : where; if (!el) return null; el.insertAdjacentHTML(html[0], html[1]); return el }
const links = (cls, label, list) => `<nav class="more7 ${cls}" aria-label="${label}"><span class="xs">${label}</span>${list.map(([i, t, h]) => `<a href="${h}">${ic(i)}<span>${t}</span></a>`).join('')}</nav>`
const HELP_PICS = [['tasks', '과제 · 수행평가', '#/tasks'], ['vocab', '단어장', '#/vocab'], ['planner', '플래너', '#/planner'], ['safety', '안전 센터', '#/safety']]
// 이름 없는 단추 · 스위치 · 입력 칸에 이름 붙이기 (화면 읽기 도구가 '단추'라고만 읽지 않게 · 그릴 때마다 빠진 곳만 채워요)
const ICON_NAME = { 'arrow-left': '뒤로', x: '지우기', 'chevron-right': '열기', 'chevron-left': '앞으로', 'chevron-down': '펴기', 'chevron-up': '접기', bookmark: '저장', 'more-horizontal': '더 보기', ellipsis: '더 보기', search: '찾기', bell: '알림', plus: '더하기', 'arrow-right': '다음', copy: '복사', share: '공유', 'share-2': '공유', pencil: '고치기', 'pen-line': '쓰기', trash: '지우기', 'trash-2': '지우기', eye: '보기', 'eye-off': '가리기', check: '확인', printer: '인쇄', download: '내려받기', moon: '어둡게', sun: '밝게' }
function nameThings(root) {
  if (!root) return
  for (const el of root.querySelectorAll('a.tg:not([aria-label]), [role=switch]:not([aria-label])')) {
    const row = el.closest('.li, .rowv, .row, .td, label')
    const t = (row?.querySelector('.t, .f1, b')?.childNodes[0]?.textContent || row?.textContent || el.parentElement?.textContent || '').trim().split('\n')[0].slice(0, 30)
    if (t) el.setAttribute('aria-label', t)
    if (!el.hasAttribute('role')) el.setAttribute('role', 'switch')
    if (!el.hasAttribute('aria-checked')) el.setAttribute('aria-checked', String(!el.classList.contains('off')))
  }
  for (const el of root.querySelectorAll('input:not([type=hidden]):not([type=file]):not([aria-label]):not([placeholder]), select:not([aria-label]), textarea:not([aria-label]):not([placeholder])')) {
    if (el.id && root.querySelector(`label[for="${el.id}"]`)) continue
    if (el.closest('label')?.textContent.trim()) continue
    let p = el.previousElementSibling
    while (p && !p.textContent.trim()) p = p.previousElementSibling
    const t = (p?.matches('.lbl2, label, .xs, b, span') ? p.textContent : el.closest('.row, .li, .rowv')?.querySelector('.lbl2, .t, b')?.textContent || '').trim().slice(0, 30)
    if (t) el.setAttribute('aria-label', t)
  }
  for (const el of root.querySelectorAll('a:not([aria-label]):not([title]), button:not([aria-label]):not([title])')) {
    if ((el.textContent || '').trim() || el.querySelector('img[alt]:not([alt=""])')) continue
    if (el.dataset.act === 'react') { el.setAttribute('aria-label', `${(el.dataset.v || '').split('|')[2] || '공감'} 스티커`); continue }
    const svg = el.querySelector('svg, i[data-lucide]')
    const icon = svg?.getAttribute('data-lucide') || [...(svg?.classList || [])].find((c) => c.startsWith('lucide-') && c !== 'lucide-icon')?.slice(7)
    if (icon) el.setAttribute('aria-label', ICON_NAME[icon] || icon.replace(/-/g, ' '))
    else if (el.matches('.top > a:first-child')) el.setAttribute('aria-label', '뒤로') // 직접 그린 아이콘(이름 없음)의 뒤로 화살표
  }
}
function afterRender() {
  const rn = S.route.name
  // 공부할 때 소리: 같이 공부하기 방에서만 · 방을 나가면 꺼요 (유튜브는 화면에 안 보이는 재생이 안 돼요)
  if (rn === 'room') {
    const s = SND.soundNow()
    const on = s.noise || s.yt
    if (s.pip) once('.rpip', '.rtop', ['beforeend', `<span class="rpip" role="status" title="플레이어는 작은 창에 있어요 · 창을 닫으면 타이머 아래로 돌아와요">${ic('picture-in-picture-2')}<span>작은 창에서 듣는 중</span></span>`])
    once('.rsnd', '.rtop', ['beforeend', `<a class="rsnd${on ? ' on' : ''}" data-sheet="sound" aria-label="공부할 때 소리${on ? ' · 켜져 있어요' : ''}" title="공부할 때 소리">${ic(on ? 'audio-lines' : 'headphones')}<span>소리</span></a>`])
    // 방 안 한 칸: 유튜브 플레이어 자리(타이머 아래) — 플레이어는 body 에 있고 이 자리에 붙어요 (sound.js · more2.css)
    if (document.getElementById('ytdock')) {
      const at = main()?.querySelector('.rmain > .rclk') || main()?.querySelector('.rmain > :first-child')
      if (at) once('.ytslot', at, ['afterend', '<div class="ytslot" aria-hidden="true"></div>'])
      SND.ytSync()
    }
  } else {
    SND.stopNoise()
    SND.ytClose()
  }
  const m = main()
  nameThings(document.querySelector('.app'))
  if (!m) return
  if (rn === 'meets') once('.more7', '.pad', ['beforeend', links('m7', '모임 도구', [['calendar-days', '모임 달력', '#/meetcal']])])
  if (rn === 'edu') once('.more7', '.pad', ['beforeend', links('e7', '에듀 더 보기', [['route', '강의 묶음', '#/tracks'], ['pen-line', '강의자 안내', '#/lecguide']])])
  if (rn === 'help') {
    if (S.faqx === undefined || S.faqx === null) { S.faqx = []; api('/api/faq').then((r) => { S.faqx = r.list; if (r.list.length) render() }).catch(() => {}) }
    if (S.faqx?.length) once('.faqx', '.faq', ['afterbegin', `<section class="faqx"><h2 class="lbl2">운영진이 알려 줘요</h2>${S.faqx.map(([q, a]) => `<details class="card"><summary>${esc(q)}${ic('chevron-down')}</summary><p class="s">${esc(a)}</p></details>`).join('')}</section>`])
    once('.hpics', '.faq', ['beforebegin', `<div class="lbl2">화면으로 보기</div><div class="hpics">${HELP_PICS.map(([f, t, h]) => `<a href="${h}"><img loading="lazy" decoding="async" src="/help/${f}.png" alt="${t} 화면" width="320" height="200"><span>${t}</span></a>`).join('')}</div>`])
  }
  if (rn === 'admin.member' && S.data.mm) { const id = S.route.args[0]; once('.utll', '.apad .ahead', ['afterend', `<div class="row utll mb8"><a class="btn sm gh" href="#/admin/usertl/${encodeURIComponent(id)}">${ic('history')} 남긴 것 날짜순으로</a></div>`]) }
  if (rn === 'admin.prof' || rn === 'admin.words') once('.labl', '.apad .ahead', ['afterend', `<div class="row labl mb8"><a class="btn sm gh" href="#/admin/proflab">${ic('flask-conical')} 사전 시험장 (여러 줄 한꺼번에)</a></div>`])
  if (rn === 'admin.prof') m.querySelectorAll('.pqrow').forEach((el, i) => el.classList.toggle('cur', i === (S.pqCur ?? -1)))
  if (rn === 'admin') {
    const order = LS.get('mb-ado', [])
    m.querySelectorAll('.acard:not(.shi)').forEach((c) => { const name = c.querySelector(':scope > .ach b')?.textContent.trim(); if (!name) return; c.draggable = true; c.dataset.ad = name; if (!c.style.order && order.includes(name)) c.style.order = String(order.indexOf(name) + 1) })
  }
}

// ── 붙이기 ──
let hintT = 0
function boot() {
  // 공부할 때 소리: 소리 크기 (판을 다시 그리지 않고 바로)
  document.addEventListener('input', (e) => { if (e.target.matches?.('[data-snd-vol]')) SND.setVol(Number(e.target.value) / 100) })
  // 공부할 때 소리: 작은 창이 열리고 닫힐 때 · 못 열어서 방 안 한 칸으로 바꿨을 때 (sound.js 가 알려요)
  addEventListener('ytchange', (e) => {
    render()
    if (e.detail === 'pipback') { // 작은 창을 닫으면(탭으로 돌아가기 · ✕) 타이머 아래 한 칸으로 옮겨 계속 들어요
      ytShow()
      toast(SND.soundNow().fold ? '작은 창을 닫아서 타이머 아래로 옮겼어요 · 제목을 누르면 다시 나와요' : '작은 창을 닫아서 타이머 아래로 옮겼어요 · 끄려면 ✕', 'ok')
    }
    if (e.detail === 'dock') {
      ytShow()
      toast('작은 창을 못 열어서 타이머 아래에 띄웠어요', 'ok')
    }
  })
  // 판(시트)이 열려 있는 동안 Tab 초점은 판 안에서만 돌아요 (판 뒤의 본문으로 빠져나가지 않게)
  // 다음 칸은 늘 여기서 정해요: 끝에서만 잡으면, 사파리처럼 기본 설정에서 Tab 이 링크를 건너뛰는 브라우저는 판 안 남은 것이 링크뿐일 때 판 뒤 입력 칸으로 빠져나갔어요 (12-04)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return
    const sheet = document.querySelector('#layer .sheet')
    if (!sheet) return
    const list = [...sheet.querySelectorAll('a[href], a[data-act], a[data-sheet], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])')].filter((el) => el.tabIndex >= 0 && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && !el.closest('[inert]'))
    e.preventDefault()
    const n = list.length
    const step = e.shiftKey ? n - 1 : 1
    const i = list.indexOf(document.activeElement) // 판 자체(처음 열 때)나 판 밖이면 -1 → Tab 은 첫 칸 · Shift+Tab 은 끝 칸
    // 초점을 못 받는 것(주소도 tabindex 도 없는 a 등)이 끼어 있으면 건너뛰어요 — 거기서 멈추면 Tab 이 더 안 가요
    for (let t = 0, j = i < 0 ? (e.shiftKey ? n - 1 : 0) : (i + step) % n; t < n; t++, j = (j + step) % n) {
      list[j].focus()
      if (document.activeElement === list[j]) return
    }
    sheet.focus()
  }, true)
  // 6자리를 다 넣으면 저절로 다음으로 · 글을 쓰는 동안 가려질 낱말 미리 알려 주기
  document.addEventListener('input', (e) => {
    const t = e.target
    if (!t.matches) return
    if (t.matches('[data-bind="form.tfacode"]') && /^\d{6}$/.test(t.value.trim())) { S.form.tfacode = t.value.trim(); document.querySelector('#layer [data-act="tfaOn"]')?.click() }
    if (S.me && t.matches('[data-bind="form.comment"], [data-bind="draft.body"], [data-bind="draft.title"]')) {
      clearTimeout(hintT)
      hintT = setTimeout(async () => {
        const text = t.matches('[data-bind="form.comment"]') ? t.value : `${S.draft?.title || ''}\n${S.draft?.body || ''}`
        const r = text.trim().length > 1 ? await POST('/api/prof/check', { text }).catch(() => null) : null
        const box = t.closest('.card, .pad') || t.parentElement
        let h = box.querySelector('.pfh')
        if (!r?.words?.length) return h?.remove()
        if (!h) { t.insertAdjacentHTML('afterend', '<div class="xs pfh" role="status"></div>'); h = box.querySelector('.pfh') }
        h.textContent = `올리면 가려질 낱말: ${r.words.join(', ')} · 욕설이 아니면 그대로 올려도 운영진이 되돌려요`
      }, 900)
    }
  })
  // 시간표: 과목 단추를 고른 채로 칸을 누르면 채워져요
  //   (누를 때만 채워요 · Tab 으로 지나가기만 해도 덮어쓰면 안 되니까)
  document.addEventListener('click', (e) => { const t = e.target; if (S.route.name === 'timetable' && S.ttPick != null && t.matches?.('[data-tt]')) { t.value = S.ttPick; t.style.setProperty('--c', SUBJ[S.ttPick] || 'transparent') } })
  // 사전이 가려 둔 것: j k 로 고르고 x 로 표시 · p 넘기기 · h 숨기기
  document.addEventListener('keydown', (e) => {
    if (S.route.name !== 'admin.prof' || S.sheet || e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input, textarea, select')) return
    const l = S.data.pq?.list || []
    if (!l.length) return
    if (e.key === 'j' || e.key === 'k') { S.pqCur = Math.max(0, Math.min(l.length - 1, (S.pqCur ?? -1) + (e.key === 'j' ? 1 : -1))); render(); document.querySelector('.pqrow.cur')?.scrollIntoView({ block: 'nearest' }) }
    else if (e.key === 'x' && S.pqCur != null) ACT.pqPick(`${l[S.pqCur].type}:${l[S.pqCur].id}`)
    else if (e.key === 'p') document.querySelector('[data-act="pqPass"]:not([disabled])')?.click()
    else if (e.key === 'h') document.querySelector('[data-act="pqHide"]:not([disabled])')?.click()
  })
  // 대시보드 카드: 끌어서 차례 바꾸기 (이 기기에 기억해요)
  let drag = null
  document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('.acard[data-ad]'); if (c && S.route.name === 'admin') { drag = c; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.dataset.ad) } })
  document.addEventListener('dragover', (e) => { const c = e.target.closest?.('.acard[data-ad]'); if (drag && c && c !== drag && c.parentElement === drag.parentElement) e.preventDefault() })
  document.addEventListener('drop', (e) => {
    const c = e.target.closest?.('.acard[data-ad]')
    if (!drag || !c || c === drag || c.parentElement !== drag.parentElement) return
    e.preventDefault()
    const sib = [...drag.parentElement.querySelectorAll(':scope > .acard[data-ad]')].sort((a, b) => (Number(a.style.order) || 0) - (Number(b.style.order) || 0))
    const names = sib.map((x) => x.dataset.ad).filter((n) => n !== drag.dataset.ad)
    names.splice(names.indexOf(c.dataset.ad), 0, drag.dataset.ad)
    const rest = LS.get('mb-ado', []).filter((n) => !names.includes(n))
    LS.set('mb-ado', [...names, ...rest])
    names.forEach((n, i) => { const el = sib.find((x) => x.dataset.ad === n); if (el) el.style.order = String(i + 1) })
    drag = null
    toast('카드 차례를 바꿨어요 · 이 기기에 기억해요', 'ok')
  })
  document.addEventListener('dragend', () => { drag = null })
  // 휴대폰: 과제를 왼쪽으로 밀면 끝냈어요
  let sx = 0, sy = 0, sid = null
  document.addEventListener('touchstart', (e) => { const td = e.target.closest?.('.tk2 .td, .tkw .td'); sid = td?.querySelector('.ck')?.dataset.v || null; sx = e.touches[0].clientX; sy = e.touches[0].clientY }, { passive: true })
  document.addEventListener('touchend', (e) => { if (!sid || S.route.name !== 'tasks') return; const dx = e.changedTouches[0].clientX - sx; const dy = e.changedTouches[0].clientY - sy; const id = sid; sid = null; if (dx < -64 && Math.abs(dy) < 32) ACT.tkToggle(id).then(() => toast('끝냈어요 · 다시 밀면 되돌려요', 'ok')).catch((err) => toast(err.message, 'err')) }, { passive: true })
}

export const MORE3 = {
  screens: SCREENS, sheets: SHEETS, act: ACTS, afterRender, boot,
  action: { faq: '자주 묻는 것 바꿈', tracks: '강의 묶음 바꿈', qpacks: '질문 묶음 바꿈' },
  pub: ['tracks'],
  study: ['today', 'vocabtest', 'subjgoals'],
  edu: ['tracks'],
}
