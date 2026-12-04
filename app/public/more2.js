// 모여봄 0.1.0 — 일곱째 묶음에서 더한 쪽 · 판 · 동작 (more.js 가 불러서 MORE 에 합쳐요)
// 안전: 사람이 쓴 글은 모두 esc() 를 거쳐 넣어요.
/* global ic, qrSvg */
import { sayErr, esc, lsGet, lsSet, lsDel, LS, api, POST, DEL, PUT, S, isStaff, W, today, dayLabel, when, until, hm, hm2, clock, AVU, NAME, PILL, KPI, SUBJ, CC, toast, render, reload, refreshMe, loadStudy, todaySec, postRow, ACT, SCREENS as APP, mode, rich, M_ROUTE, touchDev } from './app.js'
import { MORE3 } from './more3.js'
import { OPS } from './ops.js' // 운영실 실시간 현황 · 위험 신호 · 비상 스위치 (2026-12-02)
import { QPACK, DOCS2, NOTICE_TPL, HIDE_STD, TOPIC_HINT, BOARD_EX, SAY, CASES, GUIDE_PROF, TOPIC_SAY } from './words2.js'

// ── 작은 조각 ──
const top = (title, back = '', right = '') => `<div class="top"><a ${back ? `href="${back}"` : 'data-act="back"'} aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">${title}</b><span class="sp"></span>${right}</div>`
const LOCK = () => `<span class="lockc">${ic('lock')}나만 봐요</span>`
const emptyBox = (icon, title, text, btn = '') => `<div class="empty"><div class="circ">${ic(icon)}</div><div class="h2">${title}</div><p class="s mt4">${text}</p>${btn}</div>`
const md2 = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const wdOf = (iso) => W[new Date(`${iso}T12:00:00+09:00`).getUTCDay()]
const kday = (t) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(new Date(t))
const ktime = (t) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(t))
const isoOf = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t))
const addDay = (iso, n) => isoOf(Date.parse(`${iso}T12:00:00+09:00`) + n * 86_400_000)
const subjDot = (s) => (s ? `<em class="sdot" style="--c:${SUBJ[s] || SUBJ.기타}">${esc(s)}</em>` : '')
const subjSel = (bind, cur) => `<select class="in" data-bind="${bind}" aria-label="과목"><option value="">과목 없음</option>${Object.keys(SUBJ).map((s) => `<option${cur === s ? ' selected' : ''}>${s}</option>`).join('')}</select>`
const hbars = (rows, fmt = (v) => v) => {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return rows.length ? `<div class="hbars">${rows.map(([l, v, c]) => `<div><span class="l ell">${esc(l)}</span><span class="b"><i style="width:${((v / max) * 100).toFixed(1)}%;background:${c || 'var(--ink)'}"></i></span><em class="tn">${esc(fmt(v))}</em></div>`).join('')}</div>` : '<div class="xs">아직 기록이 없어요</div>'
}
const monthGrid = (ym, cell) => {
  const first = new Date(`${ym}-01T12:00:00+09:00`).getUTCDay()
  const count = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0).getDate()
  return `<div class="mcal"><div class="calh">${W.map((w) => `<span>${w}</span>`).join('')}</div><div class="calb">${'<i class="no"></i>'.repeat(first)}${Array.from({ length: count }, (_, i) => cell(`${ym}-${String(i + 1).padStart(2, '0')}`, i + 1)).join('')}</div></div>`
}
const docPage = (key, back) => {
  const d = DOCS2[key]
  return { html: `<div class="pad docp">${top(d.title, back, `<a class="btn sm gh" data-act="print">${ic('printer')} 인쇄</a>`)}<p class="s lead">${esc(d.lead)}</p>${d.parts.map(([i, h, lines]) => `<section class="card gsec"><h2 class="h3">${ic(i)} ${esc(h)}</h2><ul>${lines.map((l) => `<li>${l}</li>`).join('')}</ul></section>`).join('')}${d.foot ? `<p class="xs mt12">${d.foot}</p>` : ''}</div>` }
}
// 오늘 시간표에 든 과목 (타이머 과목을 미리 고르기 쉽게 · 한 번만 받아요)
const ttToday = () => {
  if (!S.me) return []
  if (S.tt7 === undefined) {
    S.tt7 = null
    api('/api/me/timetable').then((r) => { const dow = (new Date(`${today()}T12:00:00+09:00`).getUTCDay() + 6) % 7; S.tt7 = dow < 5 ? [...new Set(r.cells[dow].filter((x) => SUBJ[x]))] : []; if (S.tt7.length) render() }).catch(() => { S.tt7 = [] })
  }
  return S.tt7 || []
}
const ttRow = (act) => { const l = ttToday(); return l.length ? `<div class="tthint"><span class="xs">오늘 시간표</span>${l.map((x) => `<a class="chip" data-act="${act}" data-v="${act === 'pick' ? `subject|${x}` : x}">${x}</a>`).join('')}</div>` : '' }
const SFC = ['#E2487B', '#F08A5D', '#F6C344', '#3FAF6E', '#4F86F0', '#9B7BEA', '#646A77']
const fcOf = (name) => { const c = LS.get('mb-sfc', {})[name]; return SFC.includes(c) ? c : '#646A77' }
const qpacks = () => ({ exam: ['시험 기간', QPACK.exam], vacation: ['방학', QPACK.vacation], newterm: ['새 학기', QPACK.newterm], ...Object.fromEntries((S.data.qpk?.list || []).map((x, i) => [`c${i}`, [x.name, x.list]])) })
const ttRead = () => { const c = S.data.tt?.cells; if (c) for (const el of document.querySelectorAll('[data-tt]')) { const [d, q] = el.dataset.tt.split(',').map(Number); c[d][q] = el.value } }
const ROLE_T = (u) => (u.role === 'owner' ? '운영 책임자' : u.guardian ? '청소년 보호 담당' : '운영진')
const LEFT = (n) => (n < 0 ? `${-n}일 지남` : n === 0 ? '오늘까지' : n === 1 ? '내일까지' : `D-${n}`)

// ── 쪽 ──
const NF_LINKS = [['house', '첫 화면', '#/feed'], ['hash', '주제', '#/topics'], ['timer', '공부방', '#/study'], ['book-open', '에듀', '#/edu'], ['megaphone', '공지', '#/notices'], ['circle-help', '도움말', '#/help']]
const nfLinks = () => `<nav class="nfl" aria-label="자주 가는 곳">${NF_LINKS.map(([i, t, h]) => `<a href="${h}">${ic(i)}<span>${t}</span></a>`).join('')}</nav>`
const SCREENS = {
  // 없는 쪽: 위 메뉴는 그대로 두고, 잘못 온 주소 · 찾기 · 자주 가는 곳을 보여 줘요
  notFound: { title: '없는 쪽', tab: '홈', nav: '홈', view: () => ({ html: `<div class="pad nf">
    <div class="nfnum" aria-hidden="true"><b>4</b><b class="z">0</b><b>4</b></div>
    <h1 class="h1">여기는 시험 범위가 아니에요</h1>
    <p class="s mt8">주소가 바뀌었거나 지워진 쪽이에요. 찾던 것을 아래에서 다시 찾아봐요.</p>
    <code class="nfat" aria-label="들어온 주소">${esc(location.hash.slice(0, 60) || '/')}</code>
    <div class="row nfs"><input class="in f1" data-bind="form.sq" value="" maxlength="40" placeholder="이야기 · 강의 찾기" aria-label="찾기" data-enter="nfSearch" enterkeyhint="search"><button class="btn" data-act="nfSearch">${ic('search')} 찾기</button></div>
    ${nfLinks()}
    <a class="lnk nfback" data-act="back">${ic('arrow-left')} 보던 곳으로 돌아가기</a></div>` }) },
  // 주간 리포트: 지난 7일을 한 장으로 (나만 봐요 · 인쇄할 수 있어요)
  week: { title: '주간 리포트', tab: '나', nav: '나', load: async () => { const [w] = await Promise.all([api('/api/me/week'), loadStudy()]); S.data.wk = w }, view: () => {
    const w = S.data.wk
    const days = S.data.study?.week || []
    const max = Math.max(60, ...days.map((d) => d.mins))
    return { html: `<div class="pad">${top('주간 리포트', '#/me', `${LOCK()}<a class="btn sm gh" data-act="print">${ic('printer')} 인쇄</a>`)}
      <section class="card wkhero"><span class="xs tn">${md2(w.from)} ~ ${md2(w.to)}</span><b class="wkbig tn">${hm(w.studyMins)}</b><span class="s">지난 7일 동안 ${w.studyDays}일 공부했어요${w.best ? ` · 가장 길게 한 날은 ${dayLabel(w.best.day)} ${hm(w.best.mins)}` : ''}</span>
        ${days.length ? `<div class="wkbars" role="img" aria-label="${esc(days.map((d) => `${wdOf(d.day)} ${hm(d.mins)}`).join(', '))}">${days.map((d) => `<span><em class="tn">${d.mins ? hm2(d.mins) : ''}</em><i style="height:${d.mins ? Math.max(4, (d.mins / max) * 100).toFixed(1) : 0}%"></i><b>${wdOf(d.day)}</b></span>`).join('')}</div>` : ''}</section>
      ${w.prevMins != null ? `<section class="card mt12 wkcmp"><div class="lbl2" style="margin-top:0">그 앞 7일과 견줘 보기</div>${[['이번 7일', w.studyMins, 'var(--ink)'], ['그 앞 7일', w.prevMins, '#9A9CA6']].map(([l, v, c]) => `<div><span class="xs">${l}</span><span class="b"><i style="width:${((v / Math.max(1, w.studyMins, w.prevMins)) * 100).toFixed(1)}%;background:${c}"></i></span><em class="tn">${hm(v)}</em></div>`).join('')}<p class="xs mt8">${w.studyMins === w.prevMins ? '그 앞 주와 같아요' : w.studyMins > w.prevMins ? `그 앞 주보다 ${hm(w.studyMins - w.prevMins)} 더 했어요` : `그 앞 주보다 ${hm(w.prevMins - w.studyMins)} 덜 했어요 · 그런 주도 있어요`}</p></section>` : ''}
      <div class="kgrid2">${KPI('끝낸 할 일', `${w.todos}개`)}${KPI('쓴 글', `${w.posts}개`)}${KPI('단 댓글', `${w.comments}개`)}${KPI('오늘의 질문 답', `${w.answers}번`)}${KPI('하루 끝 회고', `${w.reflections}번`)}${KPI('도움 된 답으로 뽑힘', `${w.accepted}번`)}</div>
      <p class="xs mt12">다른 사람과 견주지 않아요. 지난주의 나하고만 견줘 봐요 · <a class="lnk" href="#/stats">과목별 통계</a> · <a class="lnk" href="#/month">한 달 돌아보기</a></p></div>` }
  } },
  // 인증 모아 보기: 말머리 '인증' 글만
  proofs: { title: '인증 모아 보기', tab: '홈', nav: '홈', load: async () => { S.data.proofs = await api('/api/feed?tag=%EC%9D%B8%EC%A6%9D') }, view: () => {
    const f = S.data.proofs
    return { html: `<div class="pad">${top('인증 모아 보기', '#/feed')}<p class="s">공부 · 계획 · 완주를 인증한 글만 모았어요. 글 쓸 때 말머리를 '인증'으로 고르면 여기에 보여요.</p>
      ${f.posts.length ? `<div class="list mt12">${f.posts.map((p) => postRow(p)).join('')}</div>` : emptyBox('camera', '아직 인증 글이 없어요', "오늘 한 공부를 사진 한 장이나 한 줄로 남겨 봐요. 첫 인증이 될 수 있어요.", '<a class="btn mt16" href="#/write">인증 글 쓰기</a>')}</div>` }
  } },
  // 아직 답 없는 질문
  openq: { title: '답을 기다리는 질문', tab: '홈', nav: '홈', load: async () => { S.data.openq = await api('/api/questions/open') }, view: () => {
    const l = S.data.openq.list
    return { html: `<div class="pad">${top('답을 기다리는 질문', '#/feed')}<p class="s">지난 30일 동안 올라온 질문 가운데 도움 된 답이 아직 뽑히지 않은 것이에요. 아는 것이 있으면 한 줄만 남겨도 큰 힘이 돼요.</p>
      ${l.length ? `<div class="list mt12">${l.map((p) => `<a class="row2" href="#/post/${p.id}"><div class="l1"><span class="mh" style="--tg:#3A6FD8">질문</span><b class="ttl">${esc(p.title)}</b><em class="cc">${p.comments ? `[${p.comments}]` : ''}</em></div><div class="xs">${esc(p.topic)} · ${when(p.createdAt)} · ${p.comments ? `댓글 ${p.comments}` : '아직 댓글 없음'}</div></a>`).join('')}</div>` : emptyBox('message-circle-question', '기다리는 질문이 없어요', '모든 질문에 답이 달렸어요. 궁금한 것이 생기면 말머리를 \'질문\'으로 골라 올려 봐요.')}</div>` }
  } },
  // 모임 소개 쪽: 밖에 보여 줄 한 장 (이름 · 소개 · 일정 · 들어오는 길)
  meetinfo: { title: '모임 소개', tab: '모임', nav: '모임', load: async (id) => { S.data.meet = await api(`/api/meets/${encodeURIComponent(id)}`) }, view: () => {
    const d = S.data.meet
    const m = d.meet || d
    const url = `${location.origin}/meet/${m.id}` // # 없는 주소: 메신저 미리보기에 모임 이름 · 그림이 떠요
    return { html: `<div class="pad">${top('모임 소개', `#/meet/${m.id}`, `<a class="btn sm gh" data-act="print">${ic('printer')} 인쇄</a>`)}
      <section class="card minfo"><b class="h1">${esc(m.name)}</b><p class="t mt8">${esc(m.intro || '소개 글이 아직 없어요')}</p><div class="chips wrap mt12" style="margin:0">${m.study ? PILL('공부 모임', 'b') : ''}${m.locked ? PILL('잠긴 모임', '') : PILL('열린 모임', 'g')}${m.adult ? PILL('미성년자 제한', 'y') : ''}${d.count != null ? PILL(`${d.count}명`, '') : ''}</div>
        ${d.goal ? `<div class="note bl mt12">이번 주 같이 공부 목표 ${hm(d.goal.mins)} · 지금까지 ${hm(d.goal.done)}</div>` : ''}
        ${(d.events || []).length ? `<div class="lbl2">다가오는 일정</div>${d.events.slice(0, 5).map((e) => `<div class="rowv"><span class="tn">${md2(e.day)} ${wdOf(e.day)}${e.time ? ` ${esc(e.time)}` : ''}</span><span class="f1 ell">${esc(e.title)}</span></div>`).join('')}` : ''}
        <div class="qrrow mt16"><div class="qrbox sm">${qrSvg(url, '모임으로 가는 QR 코드')}</div><div class="f1"><b class="t">들어오는 길</b><p class="xs mt4">QR 을 찍거나 모여봄 → 모임에서 '${esc(m.name)}'을 찾아요.${m.locked ? ' 잠긴 모임이라 대표가 받아 줘야 들어와요.' : ''}</p><a class="btn sm mt8" href="#/meet/${m.id}">모임으로 가기</a></div></div></section></div>` }
  } },
  // 강의자 소개
  teacher: { title: '강의자 소개', tab: '에듀', nav: '에듀', load: async (id) => { S.data.teacher = await api(`/api/edu/teacher/${encodeURIComponent(id)}`) }, view: () => {
    const d = S.data.teacher
    const a = d.author
    return { html: `<div class="pad">${top('강의자 소개', '#/edu')}
      <section class="card tprof">${AVU(a, 64)}<div class="f1"><b class="h2">${NAME(a)}</b>${a.real ? `<div class="xs">실명 ${esc(a.real)}</div>` : ''}<div class="s mt4">가르치는 것 · ${esc(d.topic)}</div><div class="xs mt4">${d.since ? `${kday(d.since)}부터 강의자` : '강의자'} · 강의 ${d.courses.length}개</div></div></section>
      <div class="lbl2">올린 강의</div>${d.courses.length ? d.courses.map((c) => `<a class="card elink" href="#/course/${c.id}">${ic('book-open')}<span class="f1" style="min-width:0"><b class="t ell" style="display:block">${esc(c.title)}</b><span class="xs">${esc(c.subject)} · ${esc(c.level)} · ${c.lessons}강</span></span>${ic('chevron-right')}</a>`).join('') : '<div class="xs">아직 연 강의가 없어요</div>'}
      <p class="xs mt12">강의자는 운영진이 예시 글을 보고 정해요. 실명은 만 19세 이상 강의자가 스스로 켰을 때만 에듀에서 보여요 · <a class="lnk" href="#/lecguide">강의자 안내</a></p></div>` }
  } },
  // 강의 완주 카드
  done: { title: '완주 카드', tab: '에듀', nav: '에듀', load: async (id) => { S.data.dn = await api(`/api/courses/${encodeURIComponent(id)}`) }, view: () => {
    const d = S.data.dn
    const c = d.course
    const rd = (LS.get('mb-edu', {})[c.id]?.read || [])
    const read = d.lessons.filter((l) => rd.includes(l.id)).length
    const all = read >= d.lessons.length
    return { html: `<div class="pad">${top('완주 카드', `#/course/${c.id}`)}
      ${all ? `<section class="fin f-${S.finStyle || 'dark'}" id="fin" style="--fc2:${CC[c.subject] || CC.기타}"><span class="fk">완주</span><b class="ft">${esc(c.title)}</b><span class="fs">${esc(c.subject)} · ${d.lessons.length}강을 모두 읽었어요</span><span class="fn">${S.me ? NAME(S.me) : '모여봄 에듀'} · ${esc(today())}</span><i class="fl">모여봄 에듀</i></section>
        <div class="chips mt12" role="radiogroup" aria-label="카드 꾸밈" style="margin-bottom:0;justify-content:center">${[['dark', '어둡게'], ['light', '밝게'], ['subj', '과목 색']].map(([v, t]) => `<a class="chip${(S.finStyle || 'dark') === v ? ' on' : ''}" data-act="finStyle" data-v="${v}" role="radio" aria-checked="${(S.finStyle || 'dark') === v}">${t}</a>`).join('')}</div><div class="row mt12" style="gap:8px"><button class="btn f1" data-act="doneSave" data-v="${c.id}">${ic('download')} 사진으로 저장</button><a class="btn gh f1" href="#/write">${ic('pen-line')} 인증 글 쓰기</a></div><p class="xs mt8">카드는 이 기기에서만 만들어요. 서버에 남지 않아요.</p>`
    : emptyBox('flag', `${d.lessons.length}강 가운데 ${read}강을 읽었어요`, '모든 강을 끝까지 읽으면 완주 카드가 생겨요.', `<a class="btn mt16" href="#/course/${c.id}">이어서 읽기</a>`)}</div>` }
  } },
  // 학교 시간표 (나만 봐요)
  timetable: { title: '시간표', tab: '공부방', nav: '공부방', load: async () => { S.data.tt = await api('/api/me/timetable') }, view: () => {
    const c = S.data.tt.cells
    const dow = (new Date(`${today()}T12:00:00+09:00`).getUTCDay() + 6) % 7
    return { html: `<div class="pad">${top('시간표', '#/study', LOCK())}
      <div class="card ttwrap"><div class="chips wrap ttp" role="radiogroup" aria-label="칸에 채울 과목" style="margin:0 0 8px"><span class="xs">과목을 누른 다음 칸을 누르면 채워져요</span>${Object.keys(SUBJ).map((x) => `<a class="chip${S.ttPick === x ? ' on' : ''}" data-act="ttPick" data-v="${x}" role="radio" aria-checked="${S.ttPick === x}">${x}</a>`).join('')}<a class="chip${S.ttPick === '' ? ' on' : ''}" data-act="ttPick" data-v="" role="radio" aria-checked="${S.ttPick === ''}">지우개</a></div><div class="ttg" role="table" aria-label="시간표"><span></span>${['월', '화', '수', '목', '금'].map((d, i) => `<b class="${i === dow ? 'now' : ''}">${d}</b>`).join('')}
        ${Array.from({ length: 7 }, (_, p) => `<span class="tn">${p + 1}</span>${c.map((day, d) => `<input class="in${d === dow ? ' now' : ''}" data-tt="${d},${p}" value="${esc(day[p] || '')}" maxlength="6" aria-label="${['월', '화', '수', '목', '금'][d]}요일 ${p + 1}교시" style="--c:${SUBJ[day[p]] || 'transparent'}">`).join('')}`).join('')}</div>
        <div class="row mt12" style="gap:8px"><span class="xs f1">과목 이름을 과목 색과 같게 쓰면(국어 · 수학 …) 같은 색 줄이 생겨요 · 칸마다 6자까지</span><button class="btn" data-act="ttSave">저장</button></div></div></div>` }
  } },
  // 과제 · 수행평가 마감
  tasks: { title: '과제 · 수행평가', tab: '공부방', nav: '공부방', load: async () => { S.data.tasks = await api('/api/me/tasks') }, view: () => {
    const d = S.data.tasks
    const ym = d.today.slice(0, 7)
    const by = {}
    for (const t of d.list) if (!t.done) (by[t.due] ||= []).push(t)
    const row = (t) => `<div class="td${t.done ? ' on' : ''}"><a class="ck" data-act="tkToggle" data-v="${t.id}" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.title)}">${t.done ? ic('check') : ''}</a><span class="f1">${t.done ? `<s>${esc(t.title)}</s>` : esc(t.title)}${subjDot(t.subject)}${t.memo ? `<span class="xs tmemo">${esc(t.memo)}</span>` : ''}</span><em class="dleft tn${!t.done && t.left <= 1 ? ' hot' : ''}">${t.done ? md2(t.due) : LEFT(t.left)}</em><a class="xs" data-act="tkDel" data-v="${t.id}" aria-label="지우기">${ic('x')}</a></div>`
    const open = d.list.filter((t) => !t.done)
    const done = d.list.filter((t) => t.done)
    return { html: `<div class="pad">${top('과제 · 수행평가', '#/study', LOCK())}
      <div class="card pladd"><input class="in" type="date" data-bind="form.tkdue" value="${esc(S.form.tkdue || addDay(d.today, 1))}" min="${d.today}" aria-label="마감 날짜">${subjSel('form.tksubj', S.form.tksubj)}<input class="in f1" data-bind="form.tktitle" value="${esc(S.form.tktitle || '')}" maxlength="40" placeholder="예: 과학 실험 보고서" aria-label="과제 이름" data-enter="tkAdd"><button class="btn" data-act="tkAdd">${ic('plus')} 더하기</button></div>
      <div class="row tkx mt8" style="gap:8px"><input class="in f1" data-bind="form.tkmemo" value="${esc(S.form.tkmemo || '')}" maxlength="80" placeholder="준비물 · 메모 (비워도 돼요)" aria-label="준비물 · 메모" data-enter="tkAdd"><a class="chip${S.form.tkplan ? ' on' : ''}" data-act="pick" data-v="form.tkplan|${S.form.tkplan ? '' : '1'}" role="checkbox" aria-checked="${!!S.form.tkplan}">${ic('calendar-range')} 플래너에도</a></div>
      <div class="tk2"><section class="card"><div class="lbl2" style="margin-top:0">할 것 ${open.length}</div>${open.map(row).join('') || '<div class="xs none">남은 과제가 없어요. 받은 과제를 바로 적어 두면 하루 전과 당일에 알려 줘요.</div>'}${done.length ? `<details class="mt12"><summary class="xs">끝낸 것 ${done.length}</summary>${done.map(row).join('')}</details>` : ''}</section>
        <section class="card tkw"><div class="lbl2" style="margin-top:0">앞으로 7일</div><div class="wk7">${Array.from({ length: 7 }, (_, i) => { const iso = addDay(d.today, i); return `<span class="${i === 0 ? 'now' : ''}${by[iso] ? ' has' : ''}"><em>${wdOf(iso)}</em><b class="tn">${Number(iso.slice(8))}</b>${by[iso] ? `<i>${by[iso].length}</i>` : ''}</span>` }).join('')}</div></section>
        <section class="card tkm"><div class="lbl2" style="margin-top:0">${Number(ym.slice(5))}월 마감</div>${monthGrid(ym, (iso, n) => `<span class="${iso === d.today ? 'now' : ''}${by[iso] ? ' has' : ''}" ${by[iso] ? `title="${esc(by[iso].map((t) => t.title).join(', '))}"` : ''}><b class="tn">${n}</b>${by[iso] ? `<i>${by[iso].length}</i>` : ''}</span>`)}</section></div>
      <p class="xs mt8">마감 하루 전과 당일 아침에 알림으로 알려 줘요 · 끝내지 않은 과제는 50개까지 · 지난 과제는 180일 뒤 지워요</p></div>` }
  } },
  // 단어장
  vocab: { title: '단어장', tab: '공부방', nav: '공부방', load: async () => { S.data.vocab = await api('/api/me/vocab') }, view: () => {
    const l = S.data.vocab.list
    const hide = !!S.vhide
    const left = l.filter((x) => !x.known).length
    return { html: `<div class="pad">${top('단어장', '#/study', LOCK())}
      <div class="card pladd"><input class="in" data-bind="form.vword" value="${esc(S.form.vword || '')}" maxlength="40" placeholder="낱말 · 예: abandon" aria-label="낱말" autocapitalize="off" data-enter="vNext"><input class="in f1" data-bind="form.vmean" value="${esc(S.form.vmean || '')}" maxlength="80" placeholder="뜻 · 예: 버리다, 그만두다" aria-label="뜻" data-enter="vAdd"><button class="btn" data-act="vAdd">${ic('plus')} 더하기</button></div>
      <div class="row mt12 vtools" style="gap:8px"><span class="xs f1">${l.length}개 가운데 ${left}개를 아직 외우는 중 · 500개까지</span><a class="btn sm gh" href="#/vocabtest">${ic('spell-check')} 시험</a><a class="btn sm gh" data-sheet="vimport">${ic('upload')} 넣기</a>${l.length ? `<a class="btn sm gh" data-act="vExport">${ic('download')} 받기</a>` : ''}<a class="btn sm gh" data-act="vHide" role="switch" aria-checked="${hide}">${ic(hide ? 'eye' : 'eye-off')} ${hide ? '뜻 보기' : '뜻 가리기'}</a></div>
      ${l.length ? `<div class="card vlist mt8">${l.map((x) => `<div class="vrow${x.known ? ' on' : ''}"><b class="vw">${esc(x.word)}</b><span class="vm f1${hide && !x.known ? ' hid' : ''}" tabindex="0"${hide && !x.known ? ' aria-label="가린 뜻 · 누르면 보여요"' : ''}>${esc(x.meaning)}</span><a class="btn sm ${x.known ? 'gh' : ''}" data-act="vKnown" data-v="${x.id}" aria-pressed="${!!x.known}">${x.known ? '다시 외우기' : '외웠어요'}</a><a class="xs" data-act="vDel" data-v="${x.id}" aria-label="지우기">${ic('x')}</a></div>`).join('')}</div>` : emptyBox('book-a', '단어장이 비어 있어요', '오늘 헷갈린 낱말 하나부터 적어 봐요. 뜻을 가리고 떠올려 보면 더 오래 남아요.')}</div>` }
  } },
  // 타이머만 크게
  timer: { title: '타이머', tab: '공부방', nav: '공부방', load: loadStudy, view: () => {
    const st = S.data.study
    return { wide: true, html: `<div class="pad bigt"><a class="xs lnk" href="#/study">${ic('arrow-left')} 공부방</a>
      <div class="bigc"><span class="xs">${st.active ? `${esc(st.active.subject)} 공부 중` : '오늘 공부'}</span><b class="tn" data-bigclock aria-hidden="true">${clock(todaySec())}</b><span class="xs tn">목표 ${hm(st.goal)} 가운데 ${Math.min(100, Math.round((todaySec() / 60 / Math.max(1, st.goal)) * 100))}%</span>${S.breakUntil > Date.now() ? `<span class="brk tn" data-break>쉬는 중 · ${clock((S.breakUntil - Date.now()) / 1000)} 남음</span>` : ''}</div>
      ${st.active ? `<div class="tbtn"><button class="btn" data-act="stopStudy">${ic('square')} 그만하기</button><a class="btn gh" data-act="fsToggle">${ic('maximize')} 화면 가득</a></div>`
    : `<div class="tsub" role="radiogroup" aria-label="과목">${Object.keys(SUBJ).map((s) => `<a class="${S.subject === s ? 'on' : ''}" data-act="pick" data-v="subject|${s}" role="radio" aria-checked="${S.subject === s}" style="--c:${SUBJ[s]}">${s}</a>`).join('')}</div>${ttRow('pick')}<div class="tbtn"><button class="btn" data-act="startStudy" data-v="all">${ic('play')} ${esc(S.subject)} 공부 시작</button><a class="btn gh" data-act="fsToggle">${ic('maximize')} 화면 가득</a></div>`}</div>` }
  } },
  // 운영진 소개
  staff: { title: '운영진 소개', tab: '홈', nav: '홈', load: async () => { S.data.staff = await api('/api/staff') }, view: () => ({ html: `<div class="pad">${top('운영진 소개', '#/help')}
    <p class="s">모여봄은 아래 사람들이 살펴요. 운영진도 이름표로 활동하고, 실명은 보이지 않아요.</p>
    <div class="sgrid mt12">${S.data.staff.list.map((u) => `<div class="card scard">${AVU(u, 48)}<div class="f1"><b class="t">${NAME(u)}</b><div class="xs">${ROLE_T(u)}</div></div></div>`).join('') || '<div class="xs">아직 정해진 운영진이 없어요</div>'}</div>
    <section class="card gsec mt12"><h2 class="h3">${ic('shield-check')} 운영진이 하는 일</h2><ul><li>신고된 글을 읽고 그대로 둘지 숨길지 정해요. 숨기면 이유를 알려요.</li><li>힘들다는 글이 보이면 청소년 보호 담당이 먼저 살펴요.</li><li>모임 · 강의자 신청을 확인해요.</li><li>회원의 실명이나 쪽지는 볼 수 없어요. (쪽지 기능 자체가 없어요)</li></ul></section>
    <p class="xs mt12">운영진에게 알릴 일이 있으면 글 · 댓글의 신고를 쓰거나, <a class="lnk" href="#/about">모여봄 소개</a>에 적힌 운영 연락처로 알려 주세요 · <a class="lnk" href="#/safety">안전 센터</a></p></div>` }) },
  safety: { title: '안전 센터', tab: '홈', nav: '홈', view: () => docPage('safety', '#/help') },
  parents: { title: '보호자 안내', view: () => docPage('parents', '#/help') },
  teachers: { title: '선생님께', view: () => docPage('teachers', '#/help') },
  lecguide: { title: '강의자 안내', nav: '에듀', view: () => docPage('lecguide', '#/edu') },
  easyprivacy: { title: '처리방침 쉬운 요약', view: () => docPage('easyprivacy', '#/privacy') },
  welcome: { title: '환영해요', view: () => docPage('welcome', '#/feed') },
  // 내 활동: 글 · 댓글 · 오늘의 질문 답을 날짜순으로
  timeline: { title: '내 활동', tab: '나', nav: '나', load: async () => { S.data.tl = await api('/api/me/timeline') }, view: () => {
    const d = S.data.tl
    const K = { post: ['file-text', '글'], comment: ['message-circle', '댓글'], answer: ['calendar-heart', '오늘의 질문 답'] }
    let last = ''
    return { html: `<div class="pad">${top('내 활동', '#/me', LOCK())}
      ${d.list.length ? `<div class="tl">${d.list.map((x) => { const day = isoOf(x.at); const head = day !== last ? `<div class="tld tn">${dayLabel(day)}</div>` : ''; last = day; return `${head}<a class="tli" href="${x.link}">${ic(K[x.kind][0])}<span class="f1" style="min-width:0"><span class="xs">${K[x.kind][1]}${x.hidden ? ' · 숨겨짐' : ''}</span><b class="t ell" style="display:block">${esc(String(x.text).replace(/\s+/g, ' ').slice(0, 80))}</b></span><span class="xs tn">${new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' }).format(new Date(x.at))}</span></a>` }).join('')}</div>${d.next ? '<button class="btn gh mt12" data-act="tlMore" style="width:100%">더 보기</button>' : ''}` : emptyBox('footprints', '아직 남긴 것이 없어요', '글 · 댓글 · 오늘의 질문 답을 남기면 날짜순으로 여기에 모여요.')}</div>` }
  } },
  // 저장한 글 폴더
  saves: { title: '저장한 글', tab: '나', nav: '나', load: async () => { S.data.saves = await api('/api/me/saves') }, view: () => {
    const l = S.data.saves.list
    const folders = [...new Set(l.map((x) => x.folder).filter(Boolean))].sort()
    const cur = S.sfolder ?? ''
    const shown = l.filter((x) => (cur === '' ? true : cur === '-' ? !x.folder : x.folder === cur))
    return { html: `<div class="pad">${top('저장한 글', '#/me', LOCK())}
      ${folders.length ? `<div class="chips" role="radiogroup" aria-label="폴더">${[['', '모두'], ...folders.map((f) => [f, f]), ['-', '폴더 없음']].map(([v, t]) => `<a class="chip${cur === v ? ' on' : ''}" data-act="sfPick" data-v="${esc(v)}" role="radio" aria-checked="${cur === v}">${v && v !== '-' ? `<i class="fdot" style="background:${fcOf(v)}"></i>` : ''}${esc(t)}</a>`).join('')}</div>` : ''}
      ${shown.length ? `<div class="list mt8">${shown.map((p) => `<div class="svrow"><a class="f1" href="#/post/${p.id}" style="min-width:0"><b class="t ell" style="display:block">${esc(p.title)}</b><span class="xs">${esc(p.topic)}${p.folder ? ` · <i class="fdot" style="background:${fcOf(p.folder)}"></i>${esc(p.folder)}` : ''} · ${when(p.savedAt)}에 저장</span></a><a class="btn sm gh" data-sheet="saveFolder" data-v="${p.id}">${ic('folder-input')} 폴더</a></div>`).join('')}</div>` : emptyBox('bookmark', l.length ? '이 폴더는 비어 있어요' : '저장한 글이 없어요', '글 아래의 책갈피를 누르면 여기에 모여요. 폴더로 나눠 두면 시험 때 찾기 쉬워요.')}</div>` }
  } },
  // 시즌 기록관
  seasons: { title: '시즌 기록', tab: '홈', nav: '홈', load: async () => { S.data.ssn = await api('/api/seasons') }, view: () => {
    const d = S.data.ssn
    const card = (s, now) => { const pct = Math.min(100, Math.round((s.mins / 60 / Math.max(1, s.goal)) * 100)); return `<section class="card ssn${now ? ' now' : ''}"><div class="row"><b class="h3 f1">${esc(s.name)}</b>${now ? PILL('지금', 'b') : ''}</div><div class="xs tn mt4">${esc(s.from)} ~ ${esc(s.until)}</div><div class="tgb2 mt8"><i style="width:${pct}%"></i></div><div class="s mt8">모두 합쳐 <b class="tn">${Math.floor(s.mins / 60).toLocaleString()}시간</b> · 목표 ${Number(s.goal).toLocaleString()}시간의 ${pct}%</div></section>` }
    return { html: `<div class="pad">${top('시즌 기록', '#/feed')}<p class="s">시즌마다 모두가 함께 채운 공부 시간이에요. 사람마다 숫자는 남기지 않아요.</p>
      ${d.now ? card(d.now, true) : ''}${d.list.map((s) => card(s)).join('')}${!d.now && !d.list.length ? emptyBox('trophy', '아직 지난 시즌이 없어요', '운영진이 시즌을 열면 모두 합친 공부 시간이 여기에 남아요.') : ''}</div>` }
  } },
  // 특별 게시판 모음
  boards: { title: '특별 게시판 모음', tab: '주제', nav: '주제', load: async () => { S.data.bds = await api('/api/boards') }, view: () => {
    const l = S.data.bds.list
    const row = (b) => `<a class="card bdrow" href="#/feed/${encodeURIComponent(b.tag)}" style="--bc:${esc(b.color || '#6B7280')}"><i></i><span class="f1" style="min-width:0"><b class="t">${esc(b.tag)}</b><span class="xs ell" style="display:block">${esc(b.desc || '')}</span><span class="xs tn">${kday(b.startsAt)}${b.endsAt ? ` ~ ${kday(b.endsAt)}` : ' ~'} · 글 ${b.posts}</span></span>${b.open ? PILL('열림', 'g') : PILL('읽기만', '')}</a>`
    return { html: `<div class="pad">${top('특별 게시판 모음', '#/topics')}<p class="s">시즌이나 행사 동안만 열리는 게시판이에요. 닫힌 뒤에도 글은 읽을 수 있어요.</p>
      ${l.length ? `<div class="lbl2">지금 열린 곳</div>${l.filter((b) => b.open).map(row).join('') || '<div class="xs">지금 열린 특별 게시판이 없어요</div>'}<div class="lbl2">지난 곳</div>${l.filter((b) => !b.open).map(row).join('') || '<div class="xs">아직 닫힌 게시판이 없어요</div>'}` : emptyBox('sparkles', '아직 열린 적이 없어요', '시험 기간 · 방학 · 축제처럼 때가 되면 운영진이 열어요.')}</div>` }
  } },
  // 점검 · 장애 안내
  status: { title: '점검 · 장애 안내', load: async () => { S.data.stt = await api('/api/status') }, view: () => {
    const d = S.data.stt
    const K = { plan: ['calendar-clock', '점검 예정', 'b'], issue: ['triangle-alert', '장애', 'y'], done: ['circle-check', '해결', 'g'] }
    const live = d.list.find((x) => x.kind === 'issue' && (!x.endsAt || x.endsAt > d.now)) || d.list.find((x) => x.kind === 'plan' && x.startsAt && x.startsAt > d.now - 3_600_000 && (!x.endsAt || x.endsAt > d.now))
    const up = Math.floor((d.now - d.upSince) / 3_600_000)
    return { html: `<div class="pad">${top('점검 · 장애 안내', '#/help')}
      <section class="card stnow ${live ? (live.kind === 'issue' ? 'bad' : 'plan') : 'ok'}">${ic(live ? K[live.kind][0] : 'circle-check')}<div class="f1"><b class="h3">${live ? (live.kind === 'issue' ? '지금 문제가 있어요' : '점검이 잡혀 있어요') : '지금은 잘 돌아가고 있어요'}</b><div class="xs mt4">${live ? esc(live.text) : `마지막으로 다시 켠 뒤 ${up >= 48 ? `${Math.floor(up / 24)}일` : `${up}시간`} · 버전 ${esc(d.version)}`}</div></div></section>
      ${isStaff() ? `<section class="card mt12"><div class="lbl2" style="margin-top:0">운영진: 안내 올리기</div><div class="chips" role="radiogroup" aria-label="종류">${Object.entries(K).map(([k, v]) => `<a class="chip${(S.form.stkind || 'plan') === k ? ' on' : ''}" data-act="pick" data-v="form.stkind|${k}" role="radio" aria-checked="${(S.form.stkind || 'plan') === k}">${v[1]}</a>`).join('')}</div><input class="in mt8" data-bind="form.sttext" value="${esc(S.form.sttext || '')}" maxlength="120" placeholder="예: 서버 옮기는 동안 30분쯤 멈춰요" aria-label="내용"><div class="row mt8" style="gap:8px"><input class="in f1" type="datetime-local" data-bind="form.stfrom" value="${esc(S.form.stfrom || '')}" aria-label="시작"><input class="in f1" type="datetime-local" data-bind="form.stuntil" value="${esc(S.form.stuntil || '')}" aria-label="끝"><button class="btn" data-act="stAdd">올리기</button></div><div class="xs mt4">시작 · 끝은 비워도 돼요 · 중요한 안내는 공지 팝업도 함께 걸어 주세요</div></section>` : ''}
      <div class="lbl2">지난 60일</div>${d.list.length ? d.list.map((x) => `<div class="card strow">${ic(K[x.kind][0])}<div class="f1"><div class="row">${PILL(K[x.kind][1], K[x.kind][2])}<span class="xs tn">${ktime(x.startsAt || x.createdAt)}${x.endsAt ? ` ~ ${ktime(x.endsAt)}` : ''}</span></div><p class="t mt4">${esc(x.text)}</p></div>${isStaff() ? `<a class="xs" data-act="stDel" data-v="${x.id}" aria-label="지우기">${ic('x')}</a>` : ''}</div>`).join('') : '<div class="xs">지난 60일 동안 점검이나 장애가 없었어요</div>'}
      <p class="xs mt12">접속이 안 될 때는 잠시 뒤에 다시 열어 봐요. 쓰던 글 · 댓글은 기기에 남아 있어요.</p></div>` }
  } },
  // ── 운영실 ──
  'admin.reportstats': { title: '신고 통계', layout: 'admin', nav: '신고 통계', load: async () => { const [r, p] = await Promise.all([api('/api/admin/reportstats'), api('/api/admin/presets')]); S.data.rst = r; S.presets = p }, view: () => {
    const d = S.data.rst
    const p = S.presets
    return { html: `<div class="apad"><div class="ahead"><div><h2>신고 통계</h2><p class="s mt4">누가 신고했는지는 세지 않아요. 얼마나 들어오고 얼마나 빨리 살폈는지만 봐요</p></div></div>
      <div class="kgrid2">${KPI('살펴볼 신고', `${d.results.open}건`, '지금')}${KPI('숨김', `${d.results.hidden}건`, '지난 90일')}${KPI('문제 없음', `${d.results.kept}건`, '지난 90일')}${KPI('사전이 먼저 알림', `${d.auto.prof}건`, `자동 ${d.auto.system} · 사람 ${d.auto.people}`)}</div>
      <div class="agrid"><div class="acard"><div class="ach"><b>주마다</b><span class="xs">들어온 것 · 처리한 것 · 걸린 시간(가운데 값)</span></div><div class="tbl stt"><div class="tr th" style="--cols:1.4fr 1fr 1fr 1fr 1fr"><span>주</span><span>들어옴</span><span>처리</span><span>걸린 시간</span><span>48시간 안</span></div>${d.weeks.map((w) => `<div class="tr" style="--cols:1.4fr 1fr 1fr 1fr 1fr"><span class="tn">${md2(w.from)}~${md2(w.to)}</span><span class="tn">${w.in}</span><span class="tn">${w.handled}</span><span class="tn">${w.midHours == null ? '-' : `${w.midHours}시간`}</span><span class="tn">${w.in48 == null ? '-' : `${w.in48}%`}</span></div>`).join('')}</div></div>
        <div class="acard"><div class="ach"><b>이유별 (90일)</b></div>${hbars(d.reasons.map((r) => [r.reason, r.n]), (v) => `${v}건`)}<div class="ach mt12"><b>대상별</b></div>${hbars(d.types.map((r) => [r.type, r.n]), (v) => `${v}건`)}</div></div>
      <div class="acard mt12"><div class="ach"><b>자주 쓰는 숨김 이유</b><span class="xs">숨기기 판에 단추로 보여요 · 한 줄에 하나 · 12개까지</span></div><textarea class="in" rows="5" data-bind="form.preasons" aria-label="자주 쓰는 숨김 이유" placeholder="${esc(HIDE_STD.join('\n'))}">${esc(S.form.preasons ?? p.reasons.join('\n'))}</textarea><div class="row mt8" style="gap:8px"><a class="btn gh" data-act="prStd">표준 문구 넣기</a><span class="sp"></span><button class="btn" data-act="prSave">저장</button></div></div></div>` }
  } },
  'admin.prof': { title: '사전이 가려 둔 것', layout: 'admin', nav: '사전이 가려 둔 것', load: async () => { S.data.pq = await api('/api/admin/prof/queue'); S.pqSel = {} }, view: () => {
    const d = S.data.pq
    const sel = Object.keys(S.pqSel || {}).filter((k) => S.pqSel[k])
    return { html: `<div class="apad"><div class="ahead"><div><h2>사전이 가려 둔 것</h2><p class="s mt4">욕설 · 비속어 사전이 낱말을 흐리게 가려 둔 글이에요. 잘못 가린 것은 넘기고, 정말 욕설이면 숨겨요${d.on ? '' : ' · 지금 사전은 꺼져 있어요'}</p></div><a class="btn gh" href="#/admin/words">사전 설정</a></div>
      ${d.list.length ? `<div class="row pqbar"><a class="btn sm gh" data-act="pqAll">${sel.length === d.list.length ? '모두 풀기' : '모두 고르기'}</a><span class="xs f1">${sel.length}개 고름</span><button class="btn sm gh" data-act="pqPass"${sel.length ? '' : ' disabled'}>${ic('check')} 넘기기</button><button class="btn sm" data-act="pqHide"${sel.length ? '' : ' disabled'}>${ic('eye-off')} 숨기기</button></div>
        <div class="tbl">${d.list.map((x) => { const key = `${x.type}:${x.id}`; return `<div class="tr pqrow"><a class="ck" data-act="pqPick" data-v="${key}" role="checkbox" aria-checked="${!!S.pqSel?.[key]}" aria-label="고르기">${S.pqSel?.[key] ? ic('check') : ''}</a><div class="f1" style="min-width:0"><div class="row">${PILL(x.kind, '')}<b class="t">${NAME(x.author)}</b>${x.week >= 3 ? PILL(`이번 주 ${x.week}번`, 'y') : ''}<span class="xs tn">${when(x.at)}</span></div><p class="t mt4 pqt">${esc(x.text)}</p><div class="xs">가린 낱말 · ${x.words.map((w) => `<b>${esc(w)}</b>`).join(', ') || '지금 사전으로는 없음'}</div></div><a class="btn sm gh" href="#/admin/target/${x.type}/${x.id}">자세히</a></div>` }).join('')}</div>` : '<div class="acard"><div class="empty"><div class="circ">' + ic('check-check') + '</div><div class="h2">가려 둔 글이 없어요</div><p class="s mt4">사전이 새로 가리면 여기에 모여요.</p></div></div>'}</div>` }
  } },
  'admin.ncal': { title: '공지 달력', layout: 'admin', nav: '공지 달력', load: async () => { const [n, p] = await Promise.all([api('/api/admin/notices/all'), api('/api/admin/presets')]); S.data.ncal = n; S.presets = p }, view: () => {
    const d = S.data.ncal
    const ym = S.ncalYm || today().slice(0, 7)
    const on = (n, iso) => { const a = isoOf(n.startsAt || n.createdAt); const z = n.endsAt ? isoOf(n.endsAt) : a; return a <= iso && iso <= z } // 끝나는 날이 없는 공지는 시작한 날에만 표시해요
    const mv = (k) => { const dt = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1 + k, 1); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}` }
    const state = (n) => (!n.active ? ['내림', ''] : n.startsAt && n.startsAt > d.now ? ['예약', 'b'] : n.endsAt && n.endsAt <= d.now ? ['끝남', ''] : ['걸림', 'g'])
    const tpls = [...NOTICE_TPL, ...S.presets.templates]
    return { html: `<div class="apad"><div class="ahead"><div><h2>공지 달력</h2><p class="s mt4">언제 어떤 공지가 걸리는지 한눈에 봐요. 걸려 있는 공지는 여기서 고칠 수 있어요</p></div><a class="btn" href="#/admin/questions">새 공지 쓰기</a></div>
      <div class="agrid"><div class="acard"><div class="mnav"><a class="ibtn" data-act="ncalMv" data-v="${mv(-1)}" aria-label="앞 달">${ic('chevron-left')}</a><b class="tn">${Number(ym.slice(0, 4))}년 ${Number(ym.slice(5))}월</b><a class="ibtn" data-act="ncalMv" data-v="${mv(1)}" aria-label="다음 달">${ic('chevron-right')}</a></div>${monthGrid(ym, (iso, n) => { const c = d.list.filter((x) => on(x, iso)).length; return `<span class="${iso === today() ? 'now' : ''}${c ? ' has' : ''}"><b class="tn">${n}</b>${c ? `<i>${c}</i>` : ''}</span>` })}<div class="xs mt8">숫자는 그날 걸린 공지 수 · 내리는 때를 정하지 않은 공지는 올린 날에만 표시해요</div></div>
        <div class="acard"><div class="ach"><b>공지 ${d.list.length}</b><span class="xs">지난 90일 · 예약 포함</span></div>${d.list.map((n) => { const s = state(n); return `<div class="rowv ncrow"><div class="f1" style="min-width:0"><div class="row">${PILL(s[0], s[1])}${n.popup ? PILL('팝업', 'b') : ''}<span class="xs tn">${ktime(n.startsAt || n.createdAt)}${n.endsAt ? ` ~ ${ktime(n.endsAt)}` : ''}</span></div><b class="t ell" style="display:block">${esc(n.title || n.text)}</b></div><span class="xs tn nrd">읽음 ${n.reads ?? 0}</span>${n.active ? `<a class="btn sm gh" data-act="nEdit" data-v="${n.id}">고치기</a>` : ''}</div>` }).join('') || '<div class="xs">공지가 없어요</div>'}</div></div>
      <div class="acard mt12"><div class="ach"><b>공지 글 틀</b><span class="xs">누르면 새 공지 칸에 채워져요 · 고쳐서 올려요</span></div><div class="tplg">${tpls.map((t, i) => `<a class="tpl" data-act="tplUse" data-v="${i}"><b class="t">${esc(t.name)}</b><span class="xs ell2">${esc(t.text)}</span></a>`).join('')}</div><div class="xs mt8">지금 새 공지 칸에 쓴 내용을 틀로 남기려면 → <a class="lnk" data-act="tplSave">내 틀로 저장</a> (8개까지)${S.presets.templates.length ? ` · <a class="lnk" data-act="tplClear">내 틀 모두 지우기</a>` : ''}</div></div></div>` }
  } },
  'admin.qpack': { title: '질문 묶음', layout: 'admin', nav: '질문 묶음', load: async () => { S.data.qpk = await api('/api/admin/qpacks') }, view: () => {
    const P = qpacks()
    const k = P[S.qpk] ? S.qpk : 'exam'
    const list = P[k][1]
    return { html: `<div class="apad"><div class="ahead"><div><h2>질문 묶음</h2><p class="s mt4">때에 맞춘 오늘의 질문 묶음이에요. 고른 날부터 하루에 하나씩 넣어요 (그날 이미 정해 둔 질문은 바뀌어요)</p></div></div>
      <div class="acard"><div class="chips wrap" role="radiogroup" aria-label="묶음" style="margin:0">${Object.entries(P).map(([v, [t, l]]) => `<a class="chip${k === v ? ' on' : ''}" data-act="qpkPick" data-v="${v}" role="radio" aria-checked="${k === v}">${esc(t)} ${l.length}</a>`).join('')}</div>
        <div class="row mt12" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div><div class="lbl2" style="margin-top:0">시작하는 날</div><input class="in" type="date" data-bind="form.qpfrom" value="${esc(S.form.qpfrom || addDay(today(), 1))}" min="${today()}" aria-label="시작하는 날"></div><div><div class="lbl2" style="margin-top:0">며칠 동안</div><select class="in" data-bind="form.qpn" aria-label="며칠 동안">${[...new Set([7, 14, list.length])].filter((n) => n <= list.length).map((n) => `<option value="${n}"${Number(S.form.qpn || 7) === n ? ' selected' : ''}>${n}일</option>`).join('')}</select></div><button class="btn" data-act="qpkGo">넣기</button>${k[0] === 'c' ? `<a class="btn gh" data-act="qpkDel" data-v="${k.slice(1)}">이 묶음 지우기</a>` : ''}</div>
        <ol class="qpl mt12">${list.map((q) => `<li>${esc(q)}</li>`).join('')}</ol></div>
      <div class="acard mt12"><div class="ach"><b>묶음 직접 만들기</b><span class="xs">한 줄에 질문 하나 · 60자 · 8묶음까지</span></div><input class="in" data-bind="form.qpname" value="${esc(S.form.qpname || '')}" maxlength="16" placeholder="묶음 이름 · 예: 축제 주간" aria-label="묶음 이름"><textarea class="in mt8" rows="5" data-bind="form.qplist" placeholder="어느 부스가 가장 기대돼요?&#10;축제에서 꼭 먹고 싶은 것은?" aria-label="질문들">${esc(S.form.qplist || '')}</textarea><div class="row mt8"><span class="sp"></span><button class="btn" data-act="qpkAdd">묶음 저장</button></div></div></div>` }
  } },
}

const STAFF_HI = '<ul class="hi5 mt8"><li>신고는 <b>48시간 안</b>에 살펴요. 급한 것(힘들다는 글 · 개인정보)이 먼저예요.</li><li>숨길 때는 <b>이유</b>를 꼭 골라요. 쓴 사람과 신고한 사람에게 그대로 전해져요.</li><li>회원의 실명 · IP 는 운영 책임자만, 기록을 남기고 봐요.</li><li>헷갈리면 혼자 정하지 말고 <b>운영 안내서</b>의 사례를 먼저 봐요.</li><li><b>?</b> 를 누르면 운영실 단축키가 보여요.</li></ul>'
// ── 판 ──
const DOW = ['월', '화', '수', '목', '금', '토', '일']
const SHEETS = {
  tfa: () => {
    const t = S.tfa
    if (S.me?.login2fa) return `<b class="h2">로그인 2단계 확인 끄기</b><p class="s mt4">끄면 비밀번호만으로 로그인돼요.</p><input class="in mt12" type="password" data-bind="form.tfapw" value="" placeholder="지금 비밀번호" autocomplete="current-password" aria-label="지금 비밀번호" data-enter="tfaOff"><button class="btn mt12" data-act="tfaOff" style="width:100%">끄기</button>`
    if (!t) return `<b class="h2">로그인 2단계 확인 켜기</b><p class="s mt4">로그인할 때 비밀번호에 더해 인증 앱(구글 OTP · 마이크로소프트 인증 앱 같은 것)의 6자리를 넣어요. 비밀번호가 새어도 내 계정을 지켜 줘요.</p><input class="in mt12" type="password" data-bind="form.tfapw" value="" placeholder="지금 비밀번호" autocomplete="current-password" aria-label="지금 비밀번호" data-enter="tfaSetup"><button class="btn mt12" data-act="tfaSetup" style="width:100%">다음</button><p class="xs mt8">인증 앱을 잃어버리면 복구 코드로 비밀번호를 다시 정해서 들어와요. 복구 코드를 꼭 가지고 있어요.</p>`
    return `<b class="h2">인증 앱에 더하기</b><div class="mqr mt12">${qrSvg(t.uri, '인증 앱으로 찍는 QR 코드')}<div class="f1" style="min-width:0"><div class="xs">인증 앱 → '+' → 'QR 코드 찍기'. 찍기 어려우면 아래 열쇠를 직접 넣어요</div><code class="ic2 tkey">${esc(t.secret)}</code></div></div><input class="in mt12" data-bind="form.tfacode" value="${esc(S.form.tfacode || '')}" inputmode="numeric" maxlength="6" placeholder="앱에 보이는 6자리" autocomplete="one-time-code" aria-label="6자리" data-enter="tfaOn"><button class="btn mt12" data-act="tfaOn" style="width:100%">켜기</button>`
  },
  roomTime: () => `<b class="h2">같이 시작할 시간</b><p class="s mt4">그 시간 10분 전에 방을 연 사람과 초대받은 사람에게 알림이 가요.</p><input class="in mt12" type="datetime-local" data-bind="form.rtime" value="${esc(S.form.rtime || '')}" aria-label="시작 시간"><div class="row mt12" style="gap:8px"><button class="btn gh f1" data-act="roomTimeOff">시간 없애기</button><button class="btn f1" data-act="roomTimeSet">정하기</button></div>`,
  saveFolder: () => {
    const folders = [...new Set((S.data.saves?.list || []).map((x) => x.folder).filter(Boolean))]
    return `<b class="h2">폴더에 넣기</b><input class="in mt12" data-bind="form.sfname" value="${esc(S.form.sfname || '')}" maxlength="12" placeholder="폴더 이름 · 예: 기말 수학" aria-label="폴더 이름" data-enter="sfSet">${folders.length ? `<div class="chips wrap mt8" style="margin:0">${folders.map((f) => `<a class="chip" data-act="pick" data-v="form.sfname|${esc(f)}">${esc(f)}</a>`).join('')}</div>` : ''}<div class="sfcs mt8" role="radiogroup" aria-label="폴더 색"><span class="xs">색</span>${SFC.map((c) => `<a class="sfc${(S.form.sfcolor || fcOf(S.form.sfname || '')) === c ? ' on' : ''}" data-act="pick" data-v="form.sfcolor|${c}" role="radio" aria-checked="${(S.form.sfcolor || fcOf(S.form.sfname || '')) === c}" aria-label="색 ${SFC.indexOf(c) + 1}" style="background:${c}"></a>`).join('')}</div><div class="row mt12" style="gap:8px"><button class="btn gh f1" data-act="sfOut">폴더에서 빼기</button><button class="btn f1" data-act="sfSet">넣기</button></div>`
  },
  rules: () => {
    const l = S.data.rules || []
    const days = S.form.rdays || []
    return `<b class="h2">반복 할 일</b><p class="s mt4">고른 요일마다 플래너에 저절로 생겨요. 10개까지.</p>${l.map((r) => `<div class="td"><span class="f1">${esc(r.text)}${subjDot(r.subject)}<span class="xs"> · ${r.days.map((d) => DOW[d]).join(' ')}</span></span><a class="xs" data-act="ruleDel" data-v="${r.id}" aria-label="지우기">${ic('x')}</a></div>`).join('')}
      <input class="in mt12" data-bind="form.rtext" value="${esc(S.form.rtext || '')}" maxlength="40" placeholder="예: 영어 단어 30개" aria-label="할 일"><div class="row mt8" style="gap:8px">${subjSel('form.rsubj', S.form.rsubj)}<div class="chips f1" role="group" aria-label="요일" style="margin:0">${DOW.map((d, i) => `<a class="chip${days.includes(i) ? ' on' : ''}" data-act="rDay" data-v="${i}" role="checkbox" aria-checked="${days.includes(i)}">${d}</a>`).join('')}</div></div><button class="btn mt12" data-act="ruleAdd" style="width:100%">${ic('plus')} 더하기</button>`
  },
  profWarn: () => `<b class="h2">올리기 전에 한 번만</b><p class="s mt4">이 낱말은 다른 사람에게 ▒ 로 가려져 보이고, 운영진이 살펴봐요.</p><div class="chips wrap mt8" style="margin:0">${(S.pw?.words || []).map((w) => `<span class="chip on">${esc(w)}</span>`).join('')}</div><div class="row mt16" style="gap:8px"><button class="btn gh f1" data-act="pwGo">그대로 올리기</button><button class="btn f1" data-act="close">고칠게요</button></div><p class="xs mt8">욕설이 아닌데 걸렸다면 그대로 올려도 돼요. 운영진이 보고 되돌려요.</p>`,
  quickSubj: () => `<b class="h2">어떤 공부를 시작할까요?</b><div class="tsub mt12" role="radiogroup" aria-label="과목">${Object.keys(SUBJ).map((s) => `<a class="${S.subject === s ? 'on' : ''}" data-act="qsGo" data-v="${s}" role="radio" aria-checked="${S.subject === s}" style="--c:${SUBJ[s]}">${s}</a>`).join('')}</div>${ttRow('qsGo')}<p class="xs mt12">고르면 바로 시작해요 · 시계를 누르면 공부방으로 가요</p>`,
  keys: () => `<b class="h2">운영실 단축키</b><div class="kys mt12">${[['g → d', '대시보드'], ['g → r', '신고'], ['g → p', '확인 기다림'], ['g → m', '회원'], ['g → s', '통계'], ['g → q', '오늘의 질문 · 공지'], ['g → w', '사전이 가려 둔 것'], ['j · k', '가려 둔 것에서 위 · 아래'], ['x · p · h', '고르기 · 넘기기 · 숨기기'], ['?', '이 판 열기']].map(([k, t]) => `<div><kbd>${k}</kbd><span>${t}</span></div>`).join('')}</div><p class="xs mt12">글을 쓰는 칸 안에서는 듣지 않아요</p>`,
  zoom: () => `<div class="zoomb"><img src="${esc(S.zoom?.src || '')}" alt="${esc(S.zoom?.alt || '공지 사진')}"></div><div class="row mt12" style="gap:8px"><a class="btn gh f1" href="${esc(S.zoom?.src || '')}" target="_blank" rel="noopener">새 창으로 열기</a><button class="btn f1" data-act="close">닫기</button></div>`,
  noticeEdit: () => {
    const n = S.ned
    if (!n) return ''
    return `<b class="h2">공지 고치기</b><div class="lbl2">제목</div><input class="in" data-bind="ned.title" value="${esc(n.title || '')}" maxlength="30" aria-label="제목"><div class="lbl2">한 줄</div><input class="in" data-bind="ned.text" value="${esc(n.text || '')}" maxlength="120" aria-label="한 줄"><div class="lbl2">자세한 내용 (마크다운)</div><textarea class="in" rows="6" data-bind="ned.body" maxlength="2000" aria-label="자세한 내용">${esc(n.body || '')}</textarea>
      ${(n.images || []).map((id, i) => `<div class="row mt8" style="gap:8px"><img class="nthumb" src="/media/${id}.jpg" alt=""><input class="in f1" data-bind="ned.alt${i}" value="${esc(n[`alt${i}`] ?? n.alts?.[i] ?? '')}" maxlength="60" placeholder="사진 ${i + 1} 설명 (화면 읽기 도구가 읽어요)" aria-label="사진 ${i + 1} 설명"></div>`).join('')}
      <a class="btn sm gh mt8" data-act="nedPrev" aria-pressed="${!!n.prev}">${ic('eye')} ${n.prev ? '미리 보기 닫기' : '미리 보기'}</a>${n.prev ? `<div class="card nprev mt8"><div class="xs">이렇게 보여요</div><b class="h3">${esc(n.title || '공지')}</b><p class="t mt8">${esc(n.text || '')}</p>${n.body ? `<div class="mdx nbody mt8">${rich(n.body)}</div>` : ''}</div>` : ''}
      <div class="row mt12"><span class="f1 t">팝업으로 띄우기</span><a class="tg${n.popup ? '' : ' off'}" data-act="nedPop" role="switch" aria-checked="${!!n.popup}" aria-label="팝업으로 띄우기"><i></i></a></div><button class="btn mt12" data-act="nedSave" style="width:100%">저장</button>`
  },
}

// ── 동작 ──
const need = (v, msg) => { if (!String(v || '').trim()) throw new Error(msg); return String(v).trim() }
const ACTS = {
  // 과제
  tkAdd: async () => {
    const t = { title: need(S.form.tktitle, '과제 이름을 적어 주세요'), subject: S.form.tksubj || '', due: S.form.tkdue || addDay(today(), 1), memo: S.form.tkmemo || '' }
    S.data.tasks = await POST('/api/me/tasks', t)
    // '플래너에도'를 골랐으면 마감 날 할 일로도 넣어요 (60일 안일 때만 · 못 넣어도 과제는 남아요)
    if (S.form.tkplan) await POST('/api/todos', { text: t.title, subject: t.subject || undefined, day: t.due }).then(() => toast('과제와 플래너에 넣었어요', 'ok')).catch(() => toast('과제는 넣었어요 · 플래너는 60일 안의 날만 넣을 수 있어요'))
    S.form.tktitle = S.form.tkmemo = ''
    render()
  },
  tkToggle: async (v) => { S.data.tasks = await POST(`/api/me/tasks/${v}/toggle`); render() },
  tkDel: async (v) => { S.data.tasks = await DEL(`/api/me/tasks/${v}`); render() },
  // 단어장
  vAdd: async () => { S.data.vocab = await POST('/api/me/vocab', { word: need(S.form.vword, '낱말을 적어 주세요'), meaning: need(S.form.vmean, '뜻을 적어 주세요') }); S.form.vword = S.form.vmean = ''; render(); document.querySelector('[data-bind="form.vword"]')?.focus() },
  vKnown: async (v) => { S.data.vocab = await POST(`/api/me/vocab/${v}/known`); render() },
  vDel: async (v) => { S.data.vocab = await DEL(`/api/me/vocab/${v}`); render() },
  vHide: () => { S.vhide = !S.vhide; render() },
  // 시간표
  ttSave: async () => {
    const cells = Array.from({ length: 5 }, () => Array(7).fill(''))
    for (const el of document.querySelectorAll('[data-tt]')) { const [d, p] = el.dataset.tt.split(',').map(Number); cells[d][p] = el.value }
    S.data.tt = await POST('/api/me/timetable', { cells })
    S.tt7 = undefined
    S.ttPick = null
    toast('시간표를 저장했어요', 'ok')
    render()
  },
  fsToggle: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => toast('이 브라우저에서는 화면 가득 보기가 안 돼요'))),
  tlMore: async () => { const d = S.data.tl; const r = await api(`/api/me/timeline?before=${d.next}`); S.data.tl = { list: [...d.list, ...r.list], next: r.next }; render() },
  // 저장 폴더
  sfPick: (v) => { S.sfolder = v; render() },
  sfSet: async () => { const name = need(S.form.sfname, '폴더 이름을 적어 주세요'); await POST(`/api/posts/${S.arg}/folder`, { folder: name }); if (SFC.includes(S.form.sfcolor)) LS.set('mb-sfc', { ...LS.get('mb-sfc', {}), [name.slice(0, 12)]: S.form.sfcolor }); S.sheet = null; S.form.sfname = S.form.sfcolor = ''; await reload() },
  sfOut: async () => { await POST(`/api/posts/${S.arg}/folder`, { folder: '' }); S.sheet = null; await reload() },
  // 완주 카드: 이 기기에서 그림으로
  doneSave: () => {
    const d = S.data.dn
    const cv = document.createElement('canvas')
    cv.width = 1080
    cv.height = 1080
    const g = cv.getContext('2d')
    const fst = S.finStyle || 'dark'
    const cc = CC[d.course.subject] || CC.기타 // 에듀의 강의 색(표지 · 강의 머리)과 같은 색표 — 공부방 과목 색(SUBJ)은 과목도 색도 달라요 (12-04)
    const fg = fst === 'light' ? '#17161C' : '#fff'
    const fsub = fst === 'dark' ? '#C9C7D1' : fst === 'light' ? '#646A77' : '#fff'
    g.fillStyle = fst === 'light' ? '#FFFFFF' : fst === 'subj' ? cc : '#17161C'
    g.fillRect(0, 0, 1080, 1080)
    if (fst === 'subj') { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, 1080, 1080) } // 강의 머리와 같은 검은 막 — 흰 글자가 어느 과목에서나 4.5:1 넘게
    g.fillStyle = fst === 'subj' ? 'rgba(255,255,255,.92)' : cc
    g.fillRect(0, 0, 1080, 28)
    g.fillStyle = fg
    g.font = '600 44px "IBM Plex Sans KR", sans-serif'
    g.fillText('완주', 96, 220)
    g.font = '700 84px "IBM Plex Sans KR", sans-serif'
    const words = d.course.title.split(' ')
    let line = ''
    let y = 380
    for (const w of words) { if (g.measureText(`${line} ${w}`).width > 880 && line) { g.fillText(line, 96, y); y += 108; line = w } else line = line ? `${line} ${w}` : w }
    g.fillText(line, 96, y)
    g.font = '400 40px "IBM Plex Sans KR", sans-serif'
    g.fillStyle = fsub
    g.fillText(`${d.course.subject} · ${d.lessons.length}강을 모두 읽었어요`, 96, y + 96)
    g.fillText(`${S.me?.name || '모여봄 에듀'} · ${today()}`, 96, 940)
    g.fillStyle = fg
    g.font = '700 40px "IBM Plex Sans KR", sans-serif'
    g.fillText('모여봄 에듀', 96, 1000)
    const a = document.createElement('a')
    a.href = cv.toDataURL('image/png')
    a.download = `모여봄-완주-${today()}.png`
    a.click()
    toast('완주 카드를 저장했어요', 'ok')
  },
  // 점검 안내
  stAdd: async () => { await POST('/api/admin/status', { kind: S.form.stkind || 'plan', text: need(S.form.sttext, '내용을 적어 주세요'), from: S.form.stfrom || '', until: S.form.stuntil || '' }); S.form.sttext = S.form.stfrom = S.form.stuntil = ''; toast('안내를 올렸어요', 'ok'); await reload() },
  stDel: async (v) => { await DEL(`/api/admin/status/${v}`); await reload() },
  // 운영실: 숨김 이유 · 사전 살펴보기 · 공지
  prStd: () => { S.form.preasons = HIDE_STD.join('\n'); render() },
  prSave: async () => { S.presets = await POST('/api/admin/presets', { reasons: String(S.form.preasons ?? S.presets.reasons.join('\n')).split('\n'), templates: S.presets.templates }); S.form.preasons = undefined; toast('저장했어요', 'ok'); render() },
  pqPick: (v) => { S.pqSel = { ...S.pqSel, [v]: !S.pqSel?.[v] }; render() },
  pqAll: () => { const l = S.data.pq.list; const all = l.every((x) => S.pqSel?.[`${x.type}:${x.id}`]); S.pqSel = all ? {} : Object.fromEntries(l.map((x) => [`${x.type}:${x.id}`, true])); render() },
  pqPass: async () => { const r = await POST('/api/admin/prof/pass', { items: pqItems() }); toast(`${r.n}개를 넘겼어요 · 원문으로 돌아가요`, 'ok'); await reload() },
  pqHide: async () => { const r = await POST('/api/admin/prof/hide', { items: pqItems(), reason: '괴롭힘 · 욕설' }); toast(`${r.n}개를 숨겼어요`, 'ok'); await reload() },
  ncalMv: (v) => { S.ncalYm = v; render() },
  nEdit: (v) => { const n = S.data.ncal?.list.find((x) => x.id === Number(v) && x.active); if (!n) return toast('내린 공지는 고칠 수 없어요'); S.ned = { ...n }; S.sheet = 'noticeEdit'; render() },
  nedPop: () => { S.ned.popup = !S.ned.popup; render() },
  nedSave: async () => { const n = S.ned; await PUT(`/api/admin/notice/${n.id}`, { text: need(n.text, '한 줄을 적어 주세요'), title: n.title || '', body: n.body || '', popup: !!n.popup, until: n.endsAt ? new Date(n.endsAt + 9 * 3_600_000).toISOString().slice(0, 16) : '', alts: (n.images || []).map((_, i) => n[`alt${i}`] ?? n.alts?.[i] ?? '') }); S.sheet = null; S.ned = null; toast('공지를 고쳤어요', 'ok'); await refreshMe(); await reload() },
  tplUse: (v) => { const t = [...NOTICE_TPL, ...S.presets.templates][Number(v)]; Object.assign(S.form, { ntitle: t.title || '', notice: t.text, nbody: t.body || '' }); location.hash = '#/admin/questions'; toast('새 공지 칸에 채웠어요 · 고쳐서 올려요', 'ok') },
  tplSave: async () => { const text = need(S.form.notice, "먼저 '오늘의 질문 · 공지'의 새 공지 칸에 내용을 써 주세요"); const name = (S.form.ntitle || text).slice(0, 16); S.presets = await POST('/api/admin/presets', { reasons: S.presets.reasons, templates: [...S.presets.templates, { name, title: S.form.ntitle || '', text, body: S.form.nbody || '' }] }); toast('내 틀로 저장했어요', 'ok'); render() },
  tplClear: async () => { S.presets = await POST('/api/admin/presets', { reasons: S.presets.reasons, templates: [] }); render() },
  qpkPick: (v) => { S.qpk = v; render() },
  qpkAdd: async () => { const mine = S.data.qpk?.list || []; S.data.qpk = await POST('/api/admin/qpacks', { list: [...mine, { name: need(S.form.qpname, '묶음 이름을 적어 주세요'), list: need(S.form.qplist, '질문을 한 줄에 하나씩 적어 주세요').split('\n') }] }); S.form.qpname = S.form.qplist = ''; S.qpk = `c${S.data.qpk.list.length - 1}`; toast('질문 묶음을 저장했어요', 'ok'); render() },
  qpkDel: async (v) => { const mine = [...(S.data.qpk?.list || [])]; mine.splice(Number(v), 1); S.data.qpk = await POST('/api/admin/qpacks', { list: mine }); S.qpk = 'exam'; render() },
  nfSearch: () => { const q = (S.form.sq || '').trim(); if (!q) throw new Error('찾을 말을 적어 주세요'); location.hash = '#/search'; setTimeout(() => ACT.search?.(), 350) },
  vNext: () => document.querySelector('[data-bind="form.vmean"]')?.focus(),
  ttPick: (v) => { ttRead(); S.ttPick = S.ttPick === v ? null : v; render() },
  finStyle: (v) => { S.finStyle = v; render() },
  nedPrev: () => { S.ned.prev = !S.ned.prev; render() },
  qpkGo: async () => {
    const P = qpacks()
    const list = (P[S.qpk] || P.exam)[1]
    const from = S.form.qpfrom || addDay(today(), 1)
    const n = Math.min(list.length, Number(S.form.qpn || 7))
    for (let i = 0; i < n; i++) await POST('/api/admin/questions', { day: addDay(from, i), text: list[i] })
    toast(`${md2(from)}부터 ${n}일 동안 질문을 넣었어요`, 'ok')
    location.hash = '#/admin/questions'
  },
  // 반복 할 일
  rulesOpen: async () => { S.data.rules = (await api('/api/me/todo-rules')).list; S.form.rdays = []; S.sheet = 'rules'; render() },
  rDay: (v) => { const d = S.form.rdays || []; const i = Number(v); S.form.rdays = d.includes(i) ? d.filter((x) => x !== i) : [...d, i]; render() },
  ruleAdd: async () => { S.data.rules = (await POST('/api/me/todo-rules', { text: need(S.form.rtext, '할 일을 적어 주세요'), subject: S.form.rsubj || '', days: S.form.rdays || [] })).list; S.form.rtext = ''; S.form.rdays = []; S.plFilled = ''; toast('반복 할 일을 더했어요', 'ok'); if (S.route.name === 'planner') { S.sheet = null; await reload() } else render() },
  ruleDel: async (v) => { S.data.rules = (await DEL(`/api/me/todo-rules/${v}`)).list; render() },
  // 플래너 할 일에서 바로 타이머
  plStart: async (v) => {
    const t = (S.data.pl?.days || []).flatMap((d) => d.todos).find((x) => x.id === Number(v))
    if (t?.subject) S.subject = t.subject
    await ACT.startStudy('all')
    toast(`${t ? `'${t.text}' · ` : ''}${S.subject} 공부 시작`, 'ok')
    render()
  },
  // 올리기 전에 가려질 낱말 알림
  pwGo: async () => { const p = S.pw; S.sheet = null; S.pwOk = p.key; await ACT[p.name](...(p.args || [])) },
  qsGo: async (v) => { S.subject = v; S.sheet = null; S.qsOk = true; try { await ACT.quickStudy() } finally { S.qsOk = false } },
  // 모임: 일정에 갈게요 · 모임 할 일
  evAtt: async (v) => { S.data.mx = await POST(`/api/meets/${mid()}/events/${v}/att`); render() },
  mtAdd: async () => { S.data.mx = await POST(`/api/meets/${mid()}/todos`, { text: need(S.form.mttext, '할 일을 적어 주세요') }); S.form.mttext = ''; render() },
  mtToggle: async (v) => { S.data.mx = await POST(`/api/meets/${mid()}/todos/${v}/toggle`); render() },
  mtDel: async (v) => { S.data.mx = await DEL(`/api/meets/${mid()}/todos/${v}`); render() },
  // 내가 연 방: 초대 코드 공유 · 새로 만들기 · 시작 시간
  roomShare: async (v) => {
    const text = `모여봄 공부방 초대 코드: ${v}\n${location.origin}/rooms 에서 '초대 코드로 들어가기'에 넣어요`
    if (navigator.share) return navigator.share({ text }).catch(() => {})
    await navigator.clipboard?.writeText(text)
    toast('초대 글을 복사했어요', 'ok')
  },
  roomCode: async (v) => { const r = await POST(`/api/study/rooms/${String(v).replace(/^r/, '')}/code`); S.data.study = r.study; S.data.studyAt = Date.now(); toast(`새 초대 코드: ${r.code} · 예전 코드는 못 써요`, 'ok'); render() },
  roomTimeSet: async () => { const r = await POST(`/api/study/rooms/${String(S.arg).replace(/^r/, '')}/time`, { at: need(S.form.rtime, '시간을 골라 주세요') }); S.data.study = r.study; S.data.studyAt = Date.now(); S.sheet = null; toast('같이 시작할 시간을 정했어요', 'ok'); render() },
  roomTimeOff: async () => { const r = await POST(`/api/study/rooms/${String(S.arg).replace(/^r/, '')}/time`, { at: '' }); S.data.study = r.study; S.data.studyAt = Date.now(); S.sheet = null; render() },
  // 로그인 2단계 확인
  tfaSetup: async () => { S.tfa = await POST('/api/me/2fa/setup', { password: S.form.tfapw || '' }); S.form.tfapw = ''; S.form.tfacode = ''; render() },
  tfaOn: async () => { const r = await POST('/api/me/2fa/on', { code: S.form.tfacode || '' }); S.me = { ...S.me, ...r.me }; S.tfa = null; S.backup = r.backup || null; S.sheet = r.backup ? 'tfaBackup' : null; toast('로그인 2단계 확인을 켰어요', 'ok'); render() },
  tfaOff: async () => { const r = await POST('/api/me/2fa/off', { password: S.form.tfapw || '' }); S.me = { ...S.me, ...r.me }; S.form.tfapw = ''; S.sheet = null; toast('로그인 2단계 확인을 껐어요'); render() },
  // 설정: 고대비 · 에듀 기록 계정 저장 · 읽기 쉬운 내 정보
  // 화면 고르기: 기기가 저절로 고르는 쪽과 같으면 '직접 고름' 표시를 지워요 (다음에도 저절로 맞추게)
  siteView: (v) => { if ((v === 'm') === touchDev()) lsDel('mb-site'); else lsSet('mb-site', v); location.replace(`${v === 'm' ? '/m' : '/'}${location.hash}`) },
  hcToggle: () => { lsSet('mb-hc', lsGet('mb-hc') === '1' ? '0' : '1'); paintBody(); render() },
  railToggle: () => { lsSet('mb-rail', lsGet('mb-rail') === '0' ? '1' : '0'); paintBody(); render() },
  esToggle: async () => {
    if (lsGet('mb-esync') === '1') { lsSet('mb-esync', '0'); await DEL('/api/me/edu-sync'); toast('계정에 저장해 둔 에듀 기록을 지웠어요 · 이 기기의 기록은 그대로예요'); return render() }
    lsSet('mb-esync', '1')
    await eduSync(true)
    toast('읽은 강 · 오답 노트를 계정에 저장해요 · 다른 기기에서도 이어져요', 'ok')
    render()
  },
  exportDoc: async () => {
    const d = await api('/api/me/export')
    const sec = (k, v) => (Array.isArray(v) ? (v.length ? `<h2>${esc(k)} (${v.length})</h2><table><tr>${Object.keys(v[0]).map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${v.map((r) => `<tr>${Object.values(typeof r === 'object' && r ? r : { 값: r }).map((c) => `<td>${esc(typeof c === 'number' && c > 1e12 ? new Date(c).toLocaleString('ko-KR') : c && typeof c === 'object' ? JSON.stringify(c) : c ?? '')}</td>`).join('')}</tr>`).join('')}</table>` : '') : v && typeof v === 'object' ? `<h2>${esc(k)}</h2><table>${Object.entries(v).map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b ?? '')}</td></tr>`).join('')}</table>` : `<p>${esc(v ?? '')}</p>`)
    const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>모여봄 내 정보 ${today()}</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 16px;color:#17161c}h1{font-size:24px}h2{font-size:17px;margin-top:32px;border-bottom:2px solid #17161c;padding-bottom:4px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #d9d8de;padding:4px 8px;text-align:left;vertical-align:top;word-break:break-all}th{background:#f4f3f7;white-space:nowrap}</style><h1>모여봄에 저장된 내 정보</h1><p>${esc(today())}에 내려받았어요. ${esc(d.안내 || '')}</p>${Object.entries(d).filter(([k]) => k !== '안내').map(([k, v]) => sec(k, v)).join('')}</html>`
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
    a.download = `모여봄-내정보-${today()}.html`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    toast('읽기 쉬운 문서로 받았어요 · 브라우저로 열어 봐요', 'ok')
  },
  // 공지: 다시 보지 않기 · 사진 크게
  popNever: () => { if (S.pop) LS.set('mb-npop', { ...Object.fromEntries(Object.entries(LS.get('mb-npop', {})).slice(-20)), [S.pop.id]: '9999-12-31' }); ACT.close() },
  zoom: (v) => { const [src, alt] = String(v).split('|'); S.zoom = { src, alt }; S.sheet = 'zoom'; render() },
  // 본문으로 건너뛰기 · 대시보드 카드 접기 · 맨 위로
  skipMain: () => { const m = document.getElementById('main'); m.tabIndex = -1; m.focus() },
  staffHiOk: () => { lsSet(`mb-staffhi:${S.me.id}`, '1'); render() },
  adFold: (v) => { const f = LS.get('mb-adf', {}); f[v] = !f[v]; LS.set('mb-adf', f); render() },
  adPin: (v) => { const p = LS.get('mb-adp', []); LS.set('mb-adp', p.includes(v) ? p.filter((x) => x !== v) : [v, ...p].slice(0, 6)); render() },
  bdEx: (v) => { S.form.bdesc = BOARD_EX[Number(v)][1]; if (!S.form.btag) S.form.btag = BOARD_EX[Number(v)][0]; render() },
}
const mid = () => (S.data.meet?.meet || S.data.meet)?.id
const pqItems = () => Object.keys(S.pqSel || {}).filter((k) => S.pqSel[k]).map((k) => ({ type: k.split(':')[0], id: Number(k.split(':')[1]) }))

// ── 몸통에 거는 상태: 고대비 · 오른쪽 칸 접기 ──
function paintBody() {
  document.body.classList.toggle('hc', lsGet('mb-hc') === '1')
  document.body.classList.toggle('norail', lsGet('mb-rail') === '0')
  document.body.classList.toggle('mroute', M_ROUTE) // /m: 휴대폰 · 태블릿 화면
}
// 읽은 강 · 오답 노트를 계정에 (스스로 켠 사람만 · 기기 것이 더 새로우면 올리고, 계정 것이 더 새로우면 받아요)
async function eduSync(first) {
  if (!S.me || lsGet('mb-esync') !== '1') return
  const local = JSON.stringify({ edu: LS.get('mb-edu', {}), done: LS.get('mb-edu-done', {}), wrong: LS.get('mb-wrong', {}) })
  if (!first && local === lsGet('mb-esync-last')) return
  const r = first || !lsGet('mb-esync-last') ? await api('/api/me/edu-sync').catch(() => null) : null
  if (r?.data && (local === '{"edu":{},"done":{},"wrong":{}}' || (!first && !lsGet('mb-esync-last')))) {
    LS.set('mb-edu', r.data.edu || {})
    LS.set('mb-edu-done', r.data.done || {})
    LS.set('mb-wrong', r.data.wrong || {})
    return lsSet('mb-esync-last', JSON.stringify({ edu: r.data.edu || {}, done: r.data.done || {}, wrong: r.data.wrong || {} }))
  }
  await POST('/api/me/edu-sync', { data: JSON.parse(local) }).then(() => lsSet('mb-esync-last', local)).catch(() => {})
}

// ── 그린 뒤 손질 ──
const main = () => document.getElementById('main')
const once = (sel, where, html, root = main()) => { if (!root || root.querySelector(sel)) return null; const el = typeof where === 'string' ? root.querySelector(where) : where; if (!el) return null; el.insertAdjacentHTML(html[0], html[1]); return el }
// ▒ 로 가린 낱말을 흐린 조각으로: 화면 읽기 도구에는 '가려진 낱말'로 읽혀요
function maskSpans(root) {
  if (!root || !root.textContent.includes('▒')) return
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes = []
  while (w.nextNode()) if (w.currentNode.nodeValue.includes('▒') && !w.currentNode.parentElement.closest('.mz, textarea, script, style, code')) nodes.push(w.currentNode)
  for (const n of nodes) {
    const f = document.createDocumentFragment()
    for (const part of n.nodeValue.split(/(▒+)/)) {
      if (!part) continue
      if (part[0] !== '▒') { f.append(part); continue }
      const s = document.createElement('span')
      s.className = 'mz'
      s.setAttribute('role', 'img')
      s.setAttribute('aria-label', '가려진 낱말')
      s.style.setProperty('--n', part.length)
      s.textContent = part
      f.append(s)
    }
    n.replaceWith(f)
  }
}
const EMPTY_TONE = { proofs: 'pk', openq: 'bl', vocab: 'pu', tasks: 'ye', saves: 'pk', timeline: 'gr', seasons: 'ye', boards: 'pu', mycomments: 'bl', myanswers: 'pk', calendar: 'gr', myreports: 'bl', wrongs: 'pu', notices: 'ye', search: 'bl', meets: 'gr', rooms: 'bl', studylog: 'pu' }
let savedT = 0
function afterRender() {
  const rn = S.route.name
  const m = main()
  paintBody() // 그릴 때마다 몸통 클래스가 새로 써져서 다시 걸어요
  if (!m) return
  maskSpans(m)
  maskSpans(document.getElementById('layer'))
  maskSpans(document.getElementById('rail'))
  for (const e of m.querySelectorAll('.empty:not([data-tone])')) e.dataset.tone = EMPTY_TONE[rn] || ''
  // 아래 탭 '공부방': 공부 중이면 점
  document.querySelector('#tb a[href="#/study"]')?.classList.toggle('stud', !!S.data.study?.active)
  // 로그인: 2단계 확인을 켠 계정이면 6자리 칸
  if (rn === 'login' && S.login.need2) once('[data-bind="login.code"]', '[data-bind="login.password"]', ['afterend', `<input class="in mt8" data-bind="login.code" value="${esc(S.login.code || '')}" maxlength="12" placeholder="인증 앱의 6자리 · 없으면 예비 코드" autocomplete="one-time-code" aria-label="인증 앱의 6자리 또는 예비 코드" data-enter="login" autocapitalize="characters">`])
  if (rn === 'meet' && S.data.mx) {
    const x = S.data.mx
    const evs = S.data.meet?.events || []
    m.querySelectorAll('.mevs .mev').forEach((el, i) => { const e = evs[i]; if (!e || el.querySelector('.att')) return; const a = x.att[e.id] || { n: 0, me: false }; el.insertAdjacentHTML('beforeend', x.member ? `<a class="btn sm ${a.me ? '' : 'gh'} att" data-act="evAtt" data-v="${e.id}" aria-pressed="${a.me}">${a.me ? ic('check') : ''} 갈게요${a.n ? ` ${a.n}` : ''}</a>` : a.n ? `<span class="xs att">${a.n}명 와요</span>` : '<i class="att"></i>') })
    if (x.member) once('.mtodo', m.querySelector('.mevs') || m.querySelector('.pad > .card'), ['afterend', `<div class="card mtodo"><div class="row"><b class="t f1">${ic('list-checks')} 모임 할 일</b><span class="xs tn">${x.todos.filter((t) => t.done).length} / ${x.todos.length}</span></div>${x.todos.map((t) => `<div class="td${t.done ? ' on' : ''}"><a class="ck" data-act="mtToggle" data-v="${t.id}" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.text)}">${t.done ? ic('check') : ''}</a><span class="f1">${t.done ? `<s>${esc(t.text)}</s>` : esc(t.text)}${t.who ? `<em class="mtwho">${esc(t.who.name)}</em>` : ''}</span>${!t.done && (!t.who || t.who.me) ? `<a class="btn sm gh" data-act="mtMine" data-v="${t.id}" aria-pressed="${!!t.who?.me}">${t.who?.me ? '내려놓기' : '내가 할게요'}</a>` : ''}<a class="xs" data-act="mtDel" data-v="${t.id}" aria-label="지우기">${ic('x')}</a></div>`).join('') || '<div class="xs none">같이 챙길 것을 적어 봐요 · 예: 교재 3단원 읽어 오기</div>'}<div class="row mt8" style="gap:8px"><input class="in f1" data-bind="form.mttext" value="${esc(S.form.mttext || '')}" maxlength="40" placeholder="할 일" aria-label="모임 할 일" data-enter="mtAdd"><button class="btn sm" data-act="mtAdd">${ic('plus')} 더하기</button></div></div>`])
    once('.minfol', '.pad', ['beforeend', `<a class="xs lnk minfol" href="#/meetinfo/${mid()}" style="display:inline-block;margin-top:12px">${ic('file-text')} 모임 소개 쪽 (인쇄 · QR)</a>`])
  }
  if (rn === 'planner') {
    once('.plrule', '.plhead .sp', ['beforebegin', `<a class="btn sm gh plrule" data-act="rulesOpen">${ic('repeat')} 반복</a>`])
    const p = S.data.pl
    m.querySelectorAll('.pld').forEach((sec, i) => {
      const d = p?.days[i]
      if (!d) return
      sec.dataset.day = d.day
      sec.querySelectorAll('.td').forEach((td) => {
        const id = td.querySelector('.ck')?.dataset.v
        if (mode() !== 'phone' && d.day >= p.today) { td.draggable = true; td.dataset.tid = id }
        if (d.day === p.today && !td.classList.contains('on') && !td.querySelector('.go') && !S.data.study?.active) td.querySelector('.f1')?.insertAdjacentHTML('afterend', `<a class="xs go" data-act="plStart" data-v="${id}" title="이 할 일로 공부 시작" aria-label="이 할 일로 공부 시작">${ic('play')}</a>`)
      })
    })
    if (mode() === 'phone' && S.plSeen !== location.hash) { S.plSeen = location.hash; m.querySelector('.pld.now')?.scrollIntoView({ block: 'center' }) }
  }
  if (rn === 'rooms' && S.data.study) {
    const rooms = S.data.study.rooms || []
    const mine = rooms.filter((r) => r.user && r.mine)
    const soon = rooms.filter((r) => r.startsAt)
    if (soon.length) once('.rsoon', '.pad .top', ['afterend', `<div class="note bl mb8 rsoon">${ic('alarm-clock')} 같이 시작해요 · ${soon.map((r) => `<b>${esc(r.name)}</b> ${ktime(r.startsAt)}`).join(' · ')}</div>`])
    m.querySelectorAll('.rtools .rmine').forEach((row, i) => {
      const r = mine[i]
      if (!r || row.querySelector('.r7')) return
      row.querySelector('[data-act="roomClose"]')?.insertAdjacentHTML('beforebegin', `${r.code ? `<a class="btn sm gh r7" data-act="roomShare" data-v="${esc(r.code)}">${ic('share-2')} 공유</a><a class="btn sm gh r7" data-act="roomCode" data-v="${r.id}">${ic('refresh-cw')} 새 코드</a>` : ''}<a class="btn sm gh r7" data-sheet="roomTime" data-v="${r.id}">${ic('alarm-clock')} 시간</a>`)
    })
  }
  if (rn === 'notices' && S.data.ntc) {
    const was = S.nseenWas ?? Infinity
    m.querySelectorAll('.ntcard:not(.past)').forEach((el, i) => { const n = S.data.ntc.now[i]; if (n && n.id > was && !el.querySelector('.nnew')) el.querySelector('.h3')?.insertAdjacentHTML('afterend', '<em class="nnew">새</em>') })
  }
  // 공지 사진: 누르면 크게 · 대체 글
  for (const a of document.querySelectorAll('.nimgs a:not([data-act])')) { const img = a.querySelector('img'); a.dataset.act = 'zoom'; a.dataset.v = `${a.getAttribute('href')}|${img?.alt || ''}`; a.removeAttribute('href'); a.removeAttribute('target'); a.setAttribute('role', 'button'); a.tabIndex = 0 }
  if (S.sheet === 'noticePop' && S.pop && S.me && S.popSeen !== S.pop.id) { S.popSeen = S.pop.id; POST('/api/notices/seen', { ids: [S.pop.id] }).catch(() => {}) }
  if (S.sheet === 'noticePop') once('[data-act="popNever"]', '#layer [data-act="popToday"]', ['beforebegin', '<button class="btn gh f1" data-act="popNever">다시 보지 않기</button>'], document.body)
  if (rn === 'settings' && S.me) {
    const sw = (on, act, label) => `<a class="tg${on ? '' : ' off'}" data-act="${act}" role="switch" aria-checked="${on}" aria-label="${label}"><i></i></a>`
    once('.set7', m.querySelector('.pad > .phone-only') || '.pad', [m.querySelector('.pad > .phone-only') ? 'beforebegin' : 'beforeend', `<div class="lbl2 set7">더 안전하게 · 더 편하게</div><div class="card set7c"><div class="li">${ic('lock-keyhole')}<span class="f1 t">로그인 2단계 확인<div class="xs">로그인할 때 인증 앱의 6자리도 넣어요 · ${S.me.login2fa ? '켜져 있어요' : '꺼져 있어요'}</div></span><a class="btn sm ${S.me.login2fa ? 'gh' : ''}" data-sheet="tfa">${S.me.login2fa ? '끄기' : '켜기'}</a></div><div class="li">${ic('contrast')}<span class="f1 t">고대비로 보기<div class="xs">글자와 선을 더 진하게 · 흐린 글씨가 읽기 어려울 때</div></span>${sw(lsGet('mb-hc') === '1', 'hcToggle', '고대비로 보기')}</div><div class="li">${ic('panel-right-close')}<span class="f1 t">오른쪽 칸 접기<div class="xs">태블릿 가로 · PC 에서 본문을 넓게 써요</div></span>${sw(lsGet('mb-rail') === '0', 'railToggle', '오른쪽 칸 접기')}</div><div class="li">${ic('cloud-upload')}<span class="f1 t">에듀 기록을 계정에 저장<div class="xs">읽은 강 · 오답 노트를 다른 기기에서도 이어 봐요 · 끄면 계정에서 지워요</div></span>${sw(lsGet('mb-esync') === '1', 'esToggle', '에듀 기록을 계정에 저장')}</div><div class="li">${ic('file-down')}<span class="f1 t">내 정보를 읽기 쉬운 문서로<div class="xs">표로 정리한 문서(.html)로 받아요 · 브라우저로 열어요</div></span><a class="btn sm gh" data-act="exportDoc">받기</a></div><div class="li">${ic('monitor-smartphone')}<span class="f1 t">화면 고르기<div class="xs">지금은 ${M_ROUTE ? '휴대폰 · 태블릿 화면 (/m)' : 'PC 화면'} · 기기에 맞춰 저절로 고르지만 직접 바꿀 수 있어요</div></span><a class="btn sm gh" data-act="siteView" data-v="${M_ROUTE ? 'pc' : 'm'}">${M_ROUTE ? 'PC 화면으로' : '휴대폰 화면으로'}</a></div><a class="li" href="#/safety">${ic('life-buoy')}<span class="f1 t">안전 센터<div class="xs">신고 · 차단 · 도움받을 곳 · 내 계정 지키기</div></span>${ic('chevron-right')}</a><a class="li" href="#/status">${ic('activity')}<span class="f1 t">점검 · 장애 안내</span>${ic('chevron-right')}</a></div>`])
  }
  // 새 쪽으로 가는 길: 주제(모아 보기) · 도움말(안내 글) · 강의(강의자 소개 · 완주 카드)
  const links = (cls, label, list) => `<nav class="more7 ${cls}" aria-label="${label}"><span class="xs">${label}</span>${list.map(([i, t, h]) => `<a href="${h}">${ic(i)}<span>${t}</span></a>`).join('')}</nav>`
  if (rn === 'topics') once('.more7', '.pad', ['beforeend', links('t7', '모아 보기', [['camera', '인증 모아 보기', '#/proofs'], ['message-circle-question', '답을 기다리는 질문', '#/openq'], ['sparkles', '특별 게시판 모음', '#/boards'], ['trophy', '시즌 기록', '#/seasons']])])
  if (rn === 'help') once('.more7', '.pad .top', ['afterend', links('h7', '안내', [['hand', '환영해요', '#/welcome'], ['life-buoy', '안전 센터', '#/safety'], ['users', '운영진 소개', '#/staff'], ['house', '보호자 안내', '#/parents'], ['school', '선생님께', '#/teachers'], ['pen-line', '강의자 안내', '#/lecguide'], ['activity', '점검 안내', '#/status']])])
  if (rn === 'course' && S.data.course?.course) {
    const c = S.data.course
    const rd = LS.get('mb-edu', {})[c.course.id]?.read || []
    const all = c.lessons.length && c.lessons.every((l) => rd.includes(l.id))
    once('.more7', '.pad', ['beforeend', links('c7', '이 강의', [...(c.course.author?.lecturer ? [['id-card', '강의자 소개', `#/teacher/${c.course.author.id}`]] : []), ...(all ? [['award', '완주 카드 받기', `#/done/${c.course.id}`]] : [])])])
  }
  // 오답 노트: 그 문제가 나온 강으로 돌아가는 길
  if (rn === 'wrongs') {
    const items = Object.entries(LS.get('mb-wrong', {})).sort((a, b) => b[1].at - a[1].at)
    m.querySelectorAll('.card.wrong').forEach((el, i) => { const w = items[i]?.[1]; if (w?.lid && !el.querySelector('.wlid')) el.insertAdjacentHTML('beforeend', `<a class="xs lnk wlid" href="#/lesson/${Number(w.lid)}">${ic('corner-up-left')} 이 강 다시 보기</a>`) })
  }
  if (rn === 'write') {
    const t = S.draft?.topic
    const hint = TOPIC_HINT[t]
    const old = m.querySelector('.thint')
    if (old && old.dataset.t !== t) old.remove()
    if (hint) once('.thint', m.querySelector('.chips.wrap') || '.pad .top', ['afterend', `<div class="xs thint" data-t="${esc(t)}">${ic('lightbulb')} ${esc(t)}에는 이런 글을 써요 · ${esc(hint)}</div>`])
    once('.svd', '.pad .top .sp', ['afterend', `<span class="xs svd" role="status">${savedT ? '기기에 저장됨' : ''}</span>`])
  }
  if (rn === 'admin') {
    const fold = LS.get('mb-adf', {})
    const pin = LS.get('mb-adp', [])
    m.querySelectorAll('.acard').forEach((c) => {
      const h = c.querySelector(':scope > .ach')
      const name = h?.querySelector('b')?.textContent.trim()
      if (!name) return
      c.classList.toggle('fold', !!fold[name])
      c.style.order = pin.includes(name) ? String(pin.indexOf(name) - 10) : ''
      if (!h.querySelector('.adt')) h.insertAdjacentHTML('beforeend', `<span class="adt"><a data-act="adPin" data-v="${esc(name)}" aria-label="${pin.includes(name) ? '맨 위에서 내리기' : '맨 위로 올리기'}" title="${pin.includes(name) ? '맨 위에서 내리기' : '맨 위로'}" aria-pressed="${pin.includes(name)}">${ic(pin.includes(name) ? 'pin-off' : 'pin')}</a><a data-act="adFold" data-v="${esc(name)}" aria-label="${fold[name] ? '펴기' : '접기'}" aria-expanded="${!fold[name]}">${ic(fold[name] ? 'chevron-down' : 'chevron-up')}</a></span>`)
    })
    if (isStaff() && lsGet(`mb-staffhi:${S.me.id}`) !== '1') once('.shi', '.apad .ahead', ['afterend', `<div class="acard shi"><div class="ach"><b>운영실에 처음 왔어요</b></div>${STAFF_HI}<div class="row mt12" style="gap:8px"><a class="btn sm gh" href="#/admin/guide">운영 안내서</a><button class="btn sm" data-act="staffHiOk">알겠어요</button></div></div>`])
  }
  if (rn === 'admin.boards') once('.bdex', '[data-bind="form.bdesc"]', ['afterend', `<div class="chips wrap bdex" style="margin:8px 0 0">${BOARD_EX.map((b, i) => `<a class="chip" data-act="bdEx" data-v="${i}">${esc(b[0])}</a>`).join('')}</div><div class="xs">예시를 누르면 설명이 채워져요</div>`])
  if (rn === 'admin.questions') once('.qpl2', '.apad .ahead', ['afterend', `<div class="row qpl2 mb8" style="gap:8px;flex-wrap:wrap"><a class="btn sm gh" href="#/admin/qpack">${ic('package')} 질문 묶음 (시험 기간 · 방학)</a><a class="btn sm gh" href="#/admin/ncal">${ic('calendar-days')} 공지 달력 · 글 틀</a></div>`])
  if (rn === 'admin.reports' || rn === 'admin.words') once('.pql', '.apad .ahead', ['afterend', `<div class="row pql mb8" style="gap:8px"><a class="btn sm gh" href="#/admin/prof">${ic('eye-off')} 사전이 가려 둔 것만 보기</a><a class="btn sm gh" href="#/admin/reportstats">${ic('chart-column')} 신고 통계</a></div>`])
  // 숨기기 판: 자주 쓰는 이유(운영진이 저장한 것 · 없으면 표준 문구)
  if (S.sheet === 'hide') {
    if (!S.presets && !S.presetsWait) { S.presetsWait = true; api('/api/admin/presets').then((p) => { S.presets = p; render() }).catch(() => {}) }
    const rs = S.presets?.reasons?.length ? S.presets.reasons : HIDE_STD
    once('.hstd', '#layer .chips', ['afterend', `<div class="xs mt8">자주 쓰는 문구</div><div class="chips wrap hstd" style="margin:4px 0 0">${rs.map((r) => `<a class="chip${S.form.why === r ? ' on' : ''}" data-act="pick" data-v="form.why|${esc(r)}">${esc(r)}</a>`).join('')}</div>`], document.body)
  }
  // 찾기: 전에 찾은 말 · #주제를 미리 보여 줘요
  if (rn === 'search') {
    const inp = m.querySelector('[data-bind="form.sq"]')
    if (inp && !inp.getAttribute('list')) { inp.setAttribute('list', 'sqdl'); inp.insertAdjacentHTML('afterend', `<datalist id="sqdl">${[...new Set([...LS.get('mb-sq2', []), ...(S.config?.topics || []).map((x) => x[0].replace('#', ''))])].slice(0, 20).map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`) }
  }
  // 운영실: 어둡게 단추 · 단축키 안내
  if (location.hash.startsWith('#/admin')) once('.akeys', document.querySelector('.atop .sp'), ['afterend', `<a class="btn sm gh akeys" data-sheet="keys" aria-label="단축키">${ic('keyboard')}</a><a class="btn sm gh" data-act="themeFlip" aria-label="어둡게 · 밝게">${ic('moon')}</a>`], document.body)
  // 뒤로 왔을 때 보던 자리로
  if (S.backTo === location.hash && !S.loading) { const y = POS[location.hash]; S.backTo = null; if (y) requestAnimationFrame(() => { m.scrollTop = y; if (!m.scrollTop) scrollTo(0, y) }) }
  window.lucide?.createIcons?.({ attrs: { 'stroke-width': 1.8 } }) // 끼워 넣은 아이콘 그리기
}
function afterLoad(r) {
  if (r.name === 'notices') S.nseenWas = S.nseenPrev ?? 0
  if (r.name === 'notices' && S.me && S.data.ntc?.now?.length) POST('/api/notices/seen', { ids: S.data.ntc.now.map((x) => x.id) }).catch(() => {})
  if (r.name !== 'saves') S.sfolder = ''
}

// ── 붙이기 ──
const POS = {}
function install() {
  const wrap = (name, fn) => { const orig = ACT[name]; if (orig) ACT[name] = (...a) => fn(orig, ...a) }
  const wrapLoad = (name, fn) => { const sc = APP[name]; if (sc?.load) { const l0 = sc.load; sc.load = (...a) => fn(l0, ...a) } }
  // 모임: 일정 출석 · 모임 할 일을 함께 받아요
  wrapLoad('meet', async (l0, id, ...a) => { S.data.mx = null; await l0(id, ...a); S.data.mx = await api(`/api/meets/${encodeURIComponent(id)}/extra`).catch(() => null) })
  // 플래너: 보는 주에 반복 할 일을 먼저 채워요
  wrapLoad('planner', async (l0, from, ...a) => { if (S.me && S.plFilled !== `${from || ''}|${today()}`) { await POST('/api/me/todo-rules/fill', { from: from || today() }).catch(() => {}); S.plFilled = `${from || ''}|${today()}` } return l0(from, ...a) })
  // 공지 쪽: '새' 표시를 위해 들어오기 전에 본 번호를 기억해요
  wrapLoad('notices', async (l0, ...a) => { S.nseenPrev = Number(lsGet('mb-nseen') || 0); return l0(...a) })
  // 로그인: 2단계 확인이 켜진 계정이면 6자리 칸을 보여 줘요 · 풀렸던 로그인은 보던 곳으로
  wrap('login', async (orig, ...a) => {
    try { await orig(...a) } catch (e) { if (e.code === 'code2') { S.login.need2 = true; render() } throw e }
    S.login.need2 = false
    S.login.code = ''
    const back = sessionStorage.getItem('mb-back')
    sessionStorage.removeItem('mb-back')
    if (back && !/^#\/(login|signup|recover)/.test(back)) location.hash = back
  })
  // 글 · 댓글: 올리기 전에 가려질 낱말이 있으면 한 번 알려요
  const pre = (name, text) => wrap(name, async (orig, ...a) => {
    const t = text()
    const key = `${name}|${t}`
    if (t.trim() && S.pwOk !== key && S.me) {
      const r = await POST('/api/prof/check', { text: t }).catch(() => null)
      if (r?.words?.length) { S.pw = { name, args: a, key, words: r.words }; S.sheet = 'profWarn'; return render() }
    }
    S.pwOk = null
    return orig(...a)
  })
  pre('post', () => `${S.draft?.title || ''}\n${S.draft?.body || ''}`)
  // 댓글: 끊겼으면 기기에 두었다가 이어지면 보내요 · 올린 댓글은 그 자리로 가서 잠깐 밝혀요
  wrap('comment', async (orig, ...a) => {
    const id = S.data.post?.post?.id
    const body = (S.form.comment || '').trim()
    const n0 = document.querySelectorAll('#main .cm').length
    try { await orig(...a) } catch (e) {
      if (e.code === 'offline' && id && body) { LS.set('mb-cq', { id, body, parentId: S.reply || null }); e.message = '연결이 끊겼어요. 댓글은 기기에 남겨 뒀고, 이어지면 보낼게요' }
      throw e
    }
    if (body && !S.form.comment) setTimeout(() => { const all = document.querySelectorAll('#main .cm'); if (all.length <= n0) return; const mine = [...all].reverse().find((el) => el.textContent.includes(body.slice(0, 12))) || all[all.length - 1]; mine.classList.add('flash'); mine.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, 60)
  })
  pre('comment', () => S.form.comment || '')
  // 머리 줄 공부 단추: 과목부터 골라요
  wrap('quickStudy', (orig, ...a) => { if (S.qsOk) return orig(...a); S.sheet = 'quickSubj'; return render() })
  // 찾은 말을 기억해요 (기기에만 · 20개)
  wrap('search', (orig, ...a) => { const q = (S.form.sq || '').trim(); if (q) LS.set('mb-sq2', [q, ...LS.get('mb-sq2', []).filter((x) => x !== q)].slice(0, 20)); return orig(...a) })
  // 신고를 처리하면 다음 신고로
  for (const n of ['aHide', 'aDismiss']) wrap(n, async (orig, ...a) => {
    const at = S.route.name === 'admin.target' ? location.hash : ''
    await orig(...a)
    if (!at || location.hash !== at) return
    const next = (await api('/api/admin/reports').catch(() => null))?.list?.find((x) => `#/admin/target/${x.type}/${x.target}` !== at)
    if (next) { location.hash = `#/admin/target/${next.type}/${next.target}`; toast('처리했어요 · 다음 신고로 넘어왔어요', 'ok') } else { location.hash = '#/admin/reports'; toast('처리했어요 · 살펴볼 신고가 더 없어요', 'ok') }
  })
}
function boot() {
  paintBody()
  document.body.insertAdjacentHTML('afterbegin', '<button class="skip" data-act="skipMain">본문으로 건너뛰기</button>')
  // 큰 타이머는 1초마다 숫자만 바꿔요
  setInterval(() => { const el = document.querySelector('[data-bigclock]'); if (el) el.textContent = clock(todaySec()); const b = document.querySelector('[data-break]'); if (b) b.textContent = S.breakUntil > Date.now() ? `쉬는 중 · ${clock((S.breakUntil - Date.now()) / 1000)} 남음` : '쉬는 시간 끝' }, 1000)
  // 글쓰기: 초안이 기기에 저장되면 '저장됨'
  document.addEventListener('input', (e) => {
    if (S.route.name === 'write' && e.target.closest?.('[data-bind^="draft."]')) { savedT = Date.now(); const el = document.querySelector('#main .svd'); if (el) el.textContent = '기기에 저장됨' }
    e.target.removeAttribute?.('aria-invalid')
  })
  // 휴대폰 자판이 입력 칸을 가리지 않게 가운데로
  //   0.32초 뒤에도 그 칸에 초점이 있을 때만: Tab 으로 지나가거나 바로 다른 곳을 누르면 지나온 칸으로 화면이 되돌아가 튀었어요 (12-04 초점 점검)
  document.addEventListener('focusin', (e) => { if (mode() === 'phone' && e.target.matches?.('input:not([type=checkbox]):not([type=radio]), textarea')) setTimeout(() => { if (document.activeElement === e.target) e.target.scrollIntoView({ block: 'center' }) }, 320) })
  // 보던 자리 기억 (뒤로 · 앞으로 왔을 때만 되돌려요)
  document.addEventListener('scroll', (e) => { const t = e.target === document ? document.scrollingElement : e.target; if (t?.id === 'main' || t === document.scrollingElement) POS[location.hash] = t.scrollTop }, { capture: true, passive: true })
  addEventListener('popstate', () => { S.backTo = location.hash })
  // 플래너: 할 일을 끌어서 다른 날로
  document.addEventListener('dragstart', (e) => { const td = e.target.closest?.('.pld .td[data-tid]'); if (td) { e.dataTransfer.setData('text/plain', td.dataset.tid); e.dataTransfer.effectAllowed = 'move' } })
  document.addEventListener('dragover', (e) => { const sec = e.target.closest?.('.pld[data-day]'); if (sec && sec.dataset.day >= today()) { e.preventDefault(); sec.classList.add('drop') } })
  document.addEventListener('dragleave', (e) => e.target.closest?.('.pld')?.classList.remove('drop'))
  document.addEventListener('drop', async (e) => {
    const sec = e.target.closest?.('.pld[data-day]')
    const id = e.dataTransfer?.getData('text/plain')
    if (!sec || !id) return
    e.preventDefault()
    sec.classList.remove('drop')
    try { await POST(`/api/todos/${id}/move`, { day: sec.dataset.day }); toast(`${md2(sec.dataset.day)}로 옮겼어요`, 'ok'); await reload() } catch (err) { toast(err.message, 'err') }
  })
  // 운영실 단축키: g 다음 글자 · ? 는 안내
  let gAt = 0
  const GO = { d: '#/admin', r: '#/admin/reports', p: '#/admin/pending', m: '#/admin/members', s: '#/admin/stats', q: '#/admin/questions', w: '#/admin/prof' }
  document.addEventListener('keydown', (e) => {
    if (!location.hash.startsWith('#/admin') || e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.('input, textarea, select, [contenteditable]')) return
    if (e.key === '?') { S.sheet = 'keys'; return render() }
    if (e.key === 'g') { gAt = Date.now(); return }
    if (Date.now() - gAt < 1200 && GO[e.key]) { gAt = 0; location.hash = GO[e.key] }
  })
  // 방 목록: 다른 탭에 다녀오면 새로 받아요 · 1분마다도
  const fresh = () => { if (S.route.name === 'rooms' && !document.hidden && !S.sheet && !S.busy) loadStudy().then(render).catch(() => {}) }
  document.addEventListener('visibilitychange', fresh)
  setInterval(fresh, 60_000)
  // 끊겼을 때 남겨 둔 댓글: 이어지면 보내요
  const flush = async () => {
    const q = LS.get('mb-cq', null)
    if (!q || !S.me) return
    try { await POST(`/api/posts/${q.id}/comments`, { body: q.body, parentId: q.parentId || undefined }); lsDel('mb-cq'); lsDel(`mb-cm:${S.me.id}:${q.id}`); toast('남겨 둔 댓글을 보냈어요', 'ok'); if (S.route.name === 'post') reload() } catch (e) { if (e.code !== 'offline') lsDel('mb-cq') }
  }
  addEventListener('online', flush)
  setTimeout(flush, 3000)
  // 에듀 기록 계정 저장 (켠 사람만): 열 때 한 번 · 화면을 떠날 때
  setTimeout(() => eduSync(false), 2500)
  document.addEventListener('visibilitychange', () => { if (document.hidden) eduSync(false) })
}

Object.assign(SCREENS, MORE3.screens, OPS.screens)
Object.assign(SHEETS, MORE3.sheets, OPS.sheets)
Object.assign(ACTS, MORE3.act, OPS.act)
export const MORE2 = {
  screens: SCREENS, sheets: SHEETS, act: ACTS, afterLoad, install,
  afterRender: () => { afterRender(); MORE3.afterRender(); window.lucide?.createIcons?.({ attrs: { 'stroke-width': 1.8 } }) },
  boot: () => { boot(); MORE3.boot() },
  skels: {},
  action: { status: '점검 · 장애 안내 올림', 'status-off': '점검 · 장애 안내 지움', 'notice-edit': '공지 고침', presets: '자주 쓰는 숨김 이유 · 공지 틀 바꿈', 'prof-pass': '사전이 가려 둔 것 넘김', 'prof-hide': '사전이 가려 둔 것 숨김', ...OPS.action },
  pub: ['proofs', 'openq', 'meetinfo', 'teacher', 'done', 'timer', 'staff', 'safety', 'parents', 'teachers', 'lecguide', 'easyprivacy', 'welcome', 'seasons', 'boards', 'status'],
  study: ['timetable', 'tasks', 'vocab', 'timer'],
  edu: ['teacher', 'done', 'lecguide'],
  // 오류가 났을 때: 로그인이 풀렸으면 보던 곳을 기억 · 입력 칸에 표시
  onErr: (err, t) => {
    if (err.status === 401 && S.me && !['wrong', 'code2'].includes(err.code)) { sessionStorage.setItem('mb-back', location.hash); err.message = '로그인이 풀렸어요. 다시 로그인하면 보던 곳으로 돌아가요 · 쓰던 글은 기기에 남아 있어요' }
    const box = t?.closest?.('.card, .acard, .sheet, #layer > *, .pad')
    const inp = box && [...box.querySelectorAll('input.in, textarea.in')].find((el) => !el.value.trim()) || document.activeElement
    if (err.status === 400 && inp?.matches?.('input, textarea')) inp.setAttribute('aria-invalid', 'true')
  },
  guideCases: () => `<div class="acard gcase mt12"><div class="ach"><b>${ic('messages-square')} 사례로 보는 문답</b><span class="xs">정답이 아니라 기준이에요</span></div>${CASES.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div><div class="acard mt12"><div class="ach"><b>${ic('eye-off')} 사전 다루는 법</b></div><ul class="hi5">${GUIDE_PROF.map((x) => `<li>${x}</li>`).join('')}</ul></div>`,
  // 불러오다 막혔을 때: 까닭마다 다른 아이콘 · 제목 · 다음에 할 일
  errView: (e) => {
    const off = e.code === 'offline'
    const gone = e.status === 404
    const denied = e.status === 403
    const [icon, title, tone] = gone ? ['eye-off', '숨겨졌거나 지워졌어요', 'pu'] : off ? ['wifi-off', '인터넷 연결이 끊겼어요', 'bl'] : denied ? ['lock', '여기는 들어올 수 없어요', 'ye'] : ['cloud-off', '잠깐 멈췄어요', 'ye']
    return { title, html: `<div class="pad nf"><div class="empty" data-tone="${tone}"><div class="circ">${ic(icon)}</div><h1 class="h2">${title}</h1><p class="s mt4">${esc(sayErr(e))}</p>
      <div class="row nfb">${gone || denied ? '' : `<a class="btn" data-act="retry">${ic('rotate-cw')} 다시 해 보기</a>`}<a class="btn gh" data-act="back">${ic('arrow-left')} 돌아가기</a><a class="btn gh" href="#/feed">첫 화면으로</a></div>
      ${off ? '<p class="xs nfx">쓰던 글 · 댓글은 이 기기에 남아 있어요. 이어지면 다시 해 봐요.</p>' : gone ? '<p class="xs nfx">찾던 이야기가 없어졌다면 여기서 다시 찾아봐요.</p>' : denied ? '' : '<p class="xs nfx">계속 안 되면 <a class="lnk" href="#/status">점검 · 장애 안내</a>를 봐요.</p>'}</div>${gone ? nfLinks() : ''}</div>` }
  },
  rulesEx: () => `<section class="card sayc mt16"><h2 class="h3">${ic('messages-square')} 이렇게 말해요</h2><div class="sayg">${SAY.map(([no, yes]) => `<div><span class="no">${ic('x')} ${esc(no)}</span><span class="yes">${ic('check')} ${esc(yes)}</span></div>`).join('')}</div><h2 class="h3 mt16">${ic('hash')} 주제마다 한 가지씩</h2><div class="sayg">${Object.entries(TOPIC_SAY).map(([t, [no, yes]]) => `<div><span class="no"><b>${esc(t)}</b> ${esc(no)}</span><span class="yes">${ic('check')} ${esc(yes)}</span></div>`).join('')}</div></section>`,
  // PC 오른쪽 칸: 푸터를 뺀 쪽에 넣는 바로 가기 (그 쪽이 속한 묶음에 맞춰요 · 지금 쪽은 굵게)
  deskRail: (rn) => {
    const L = (title, list) => `<div class="wg rl r7"><h3>${title}</h3><nav class="rlnk" aria-label="${title}">${list.map(([i, t, h]) => `<a href="${h}"${location.hash.split('/').slice(0, 2).join('/') === h ? ' aria-current="page"' : ''}>${ic(i)}<span>${t}</span></a>`).join('')}</nav></div>`
    const st = S.data.study
    const TODAY = S.me && st?.today ? `<div class="wg rl r7"><h3>오늘</h3><div class="rtoday"><b class="tn">${todaySec() >= 60 ? hm(Math.floor(todaySec() / 60)) : '0분'}</b><span class="xs">공부 · 목표 ${hm(st.goal)}</span></div><div class="tgb2 mt8"><i style="width:${Math.min(100, Math.round((todaySec() / 60 / Math.max(1, st.goal)) * 100))}%"></i></div><a class="btn sm mt12" href="#/timer">${ic('play')} 타이머 열기</a></div>` : ''
    const HELP = `<div class="wg rl r7"><h3>힘들 때</h3><p class="xs">혼자 참지 않아도 돼요. 24시간 열려 있어요.</p><a class="rtel" href="tel:1388"><b class="tn">1388</b><span>청소년 상담 · 전화 · 문자 · 카톡</span></a><a class="rtel" href="tel:109"><b class="tn">109</b><span>자살 예방 상담</span></a></div>`
    if (['study', 'rooms', 'studylog', 'planner', 'exam', 'stats', 'month', 'week', 'today', 'tasks', 'vocab', 'vocabtest', 'timetable', 'timer', 'subjgoals'].includes(rn)) return TODAY + L('공부 도구', [['sun', '오늘 한 장', '#/today'], ['calendar-range', '플래너', '#/planner'], ['clipboard-list', '과제 · 수행평가', '#/tasks'], ['book-a', '단어장', '#/vocab'], ['table-2', '시간표', '#/timetable'], ['target', '과목별 목표', '#/subjgoals'], ['clipboard-check', '시험 기간', '#/exam'], ['chart-pie', '과목별 통계', '#/stats']])
    if (['me', 'settings', 'notes', 'mycomments', 'myanswers', 'calendar', 'myreports', 'myaccepted', 'timeline', 'saves'].includes(rn)) return L('나', [['user-round', '나', '#/me'], ['footprints', '내 활동', '#/timeline'], ['folder', '저장 폴더', '#/saves'], ['message-square-text', '내 댓글', '#/mycomments'], ['badge-check', '받은 도움 된 답', '#/myaccepted'], ['calendar-days', '내 일정', '#/calendar'], ['shield-question', '내 신고', '#/myreports'], ['settings', '설정', '#/settings']])
    if (['edu', 'course', 'lesson', 'wrongs', 'wrongtest', 'roadmap', 'lnotes', 'tracks', 'teacher', 'done', 'teach', 'lecture', 'lecguide'].includes(rn)) return L('에듀', [['book-open', '강의실', '#/edu'], ['route', '강의 묶음', '#/tracks'], ['waypoints', '듣는 차례', '#/roadmap'], ['notebook-pen', '오답 노트', '#/wrongs'], ['notebook-text', '노트 모음', '#/lnotes'], ['pen-line', '강의자 안내', '#/lecguide']])
    if (['safety', 'parents', 'teachers', 'easyprivacy', 'staff', 'status', 'notices'].includes(rn)) return L('안내', [['megaphone', '공지', '#/notices'], ['circle-help', '도움말', '#/help'], ['life-buoy', '안전 센터', '#/safety'], ['users', '운영진 소개', '#/staff'], ['house', '보호자 안내', '#/parents'], ['school', '선생님께', '#/teachers'], ['activity', '점검 안내', '#/status']]) + HELP
    return L('모아 보기', [['hash', '주제', '#/topics'], ['camera', '인증 모아 보기', '#/proofs'], ['message-circle-question', '답을 기다리는 질문', '#/openq'], ['sparkles', '특별 게시판 모음', '#/boards'], ['trophy', '시즌 기록', '#/seasons'], ['calendar-days', '모임 달력', '#/meetcal'], ['book-check', '이용 규칙', '#/rules']])
  },
  miniFoot: () => `<div class="mfoot"><a href="#/about">모여봄 소개 · 문서</a><a href="#/privacy"><b>개인정보 처리방침</b></a><a href="#/help">도움말</a><span class="tn">${esc(S.config?.version || '')}</span></div>`,
  menu: () => [['target', '과목별 목표', '#/subjgoals', '#2F9A5E'], ['badge-check', '받은 도움 된 답', '#/myaccepted', '#2E62C9'], ['clipboard-list', '과제 · 수행평가', '#/tasks', '#C2306A'], ['book-a', '단어장', '#/vocab', '#7B5BD6'], ['table-2', '시간표', '#/timetable', '#2E62C9'], ['file-chart-column', '주간 리포트', '#/week', '#2F9A5E'], ['folder', '저장 폴더', '#/saves', '#8A6200'], ['footprints', '내 활동', '#/timeline', '#4B5160']],
  studyLinks: () => [['sun', '오늘 한 장', '#/today'], ['clipboard-list', '과제 · 수행평가', '#/tasks'], ['book-a', '단어장', '#/vocab'], ['table-2', '시간표', '#/timetable'], ['maximize', '타이머만 크게', '#/timer']],
}
Object.assign(MORE2.action, MORE3.action)
MORE2.pub.push(...MORE3.pub)
MORE2.study.push(...MORE3.study)
MORE2.edu.push(...MORE3.edu)
