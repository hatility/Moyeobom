// 모여봄 0.1.0 — 여섯째 묶음에서 더한 쪽 · 판 · 동작 (app.js 가 불러서 붙여요)
// 안전: 사람이 쓴 글은 모두 esc() 를 거쳐 넣어요.
/* global ic, qrSvg */
import { auditWhat, esc, nl, lsGet, lsSet, lsDel, LS, api, POST, DEL, S, W, today, dayLabel, when, until, hm, hm2, clock, AVU, NAME, PILL, KPI, SUBJ, CC, TCOLOR, toast, undoToast, render, paintRes, reload, loadStudy, todaySec, docsFoot, ACT, ACTION, md, eduProg, loadSummary, pendingList, rich, shrink, SCREENS as APP_SCREENS } from './app.js'
import { MORE2 } from './more2.js'
const SCREENS_ALL = () => APP_SCREENS

// ── 작은 조각 ──
const top = (title, back = '', right = '') => `<div class="top"><a ${back ? `href="${back}"` : 'data-act="back"'} aria-label="뒤로">${ic('arrow-left')}</a><b class="h3">${title}</b><span class="sp"></span>${right}</div>`
const LOCK = () => `<span class="lockc">${ic('lock')}나만 봐요</span>`
const emptyBox = (icon, title, text, btn = '') => `<div class="empty"><div class="circ">${ic(icon)}</div><div class="h2">${title}</div><p class="s mt4">${text}</p>${btn}</div>`
const ymLabel = (ym) => `${Number(ym.slice(0, 4))}년 ${Number(ym.slice(5))}월`
const md2 = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`
const wdOf = (iso) => W[new Date(`${iso}T12:00:00+09:00`).getUTCDay()]
const kday = (t) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric' }).format(new Date(t))
const mnav = (base, d) => `<div class="mnav">${d.prev ? `<a class="ibtn" href="#/${base}/${d.prev}" aria-label="앞 달">${ic('chevron-left')}</a>` : `<span class="ibtn off" aria-hidden="true">${ic('chevron-left')}</span>`}<b class="tn">${ymLabel(d.ym)}</b>${d.next ? `<a class="ibtn" href="#/${base}/${d.next}" aria-label="다음 달">${ic('chevron-right')}</a>` : `<span class="ibtn off" aria-hidden="true">${ic('chevron-right')}</span>`}</div>`
const calGrid = (first, count, cell) => `<div class="mcal"><div class="calh">${W.map((w) => `<span>${w}</span>`).join('')}</div><div class="calb">${'<i class="no"></i>'.repeat(first)}${Array.from({ length: count }, (_, i) => cell(i + 1)).join('')}</div></div>`
// 막대 그림: 세로(날마다) · 가로(종류마다) — 글로도 읽히게 aria-label 을 함께 넣어요
const cols = (vals, labels, fmt = (v) => v, color = 'var(--ink)') => {
  const max = Math.max(1, ...vals)
  // 칸 위 숫자: 7칸까지는 모두(좁은 그래프는 가장 큰 칸만 · more2.css), 그보다 많으면 가장 큰 칸만 — 14칸에 '1시간 15분'을 다 달면 겹쳐요 (모든 값은 title · 읽어 주기에 있어요)
  const top = vals.lastIndexOf(Math.max(...vals))
  const tag = (v, i) => (v && (vals.length <= 7 || i === top) ? `<em class="cv tn${i === top ? ' mx' : ''}">${esc(fmt(v))}</em>` : '')
  return `<div class="cols" role="img" aria-label="${esc(labels.map((l, i) => `${l} ${fmt(vals[i])}`).join(', '))}">${vals.map((v, i) => `<span title="${esc(`${labels[i]} · ${fmt(v)}`)}" style="--h:${v ? Math.max(4, (v / max) * 100).toFixed(1) : 0}%">${tag(v, i)}<i style="height:${v ? Math.max(4, (v / max) * 100).toFixed(1) : 0}%;background:${color}"></i></span>`).join('')}</div>`
}
const hbars = (rows, fmt = (v) => v) => {
  const max = Math.max(1, ...rows.map((r) => r[1]))
  return rows.length ? `<div class="hbars">${rows.map(([l, v, c]) => `<div><span class="l ell">${esc(l)}</span><span class="b"><i style="width:${((v / max) * 100).toFixed(1)}%;background:${c || 'var(--ink)'}"></i></span><em class="tn">${esc(fmt(v))}</em></div>`).join('')}</div>` : '<div class="xs">아직 기록이 없어요</div>'
}
// 과목 색은 여기 한 곳에서: 공부방 · 플래너 · 통계가 같은 색 · 같은 차례를 써요
export const subjLegend = (only) => `<div class="slg" aria-label="과목 색">${Object.keys(SUBJ).filter((s) => !only || only.includes(s)).map((s) => `<span><i style="background:${SUBJ[s]}"></i>${s}</span>`).join('')}</div>`
const subjDot = (s) => (s ? `<em class="sdot" style="--c:${SUBJ[s] || SUBJ.기타}">${esc(s)}</em>` : '')

// ── 공지: 위 메뉴 · 새 공지 점 · 팝업 ──
export const noticeNew = () => (S.notices || []).some((n) => n.id > Number(lsGet('mb-nseen') || 0))
export function popCheck(r) {
  if (S.sheet || S.err || !['feed', 'topics', 'meets', 'study', 'edu', 'notices', 'me'].includes(r.name)) return
  const hide = LS.get('mb-npop', {}) // 공지 번호 → 그날까지 안 보기
  const p = (S.notices || []).find((n) => n.popup && !S.popShown?.[n.id] && !(hide[n.id] >= today()))
  if (!p) return
  // 한 탭에서 한 번만: 닫기 · Esc 말고 '공지 모두 보기' · 뒤로 가기로 벗어나도 같은 팝업이 또 덮지 않아요 (12-04)
  S.popShown = { ...S.popShown, [p.id]: 1 }
  S.pop = p
  S.sheet = 'noticePop'
}
// 공지 본문은 마크다운(글쓰기와 같은 꾸미기) · 사진은 4장까지
const nImgs = (n) => (n.images?.length ? `<div class="nimgs n${Math.min(4, n.images.length)}">${n.images.map((id, i) => `<a href="/media/${id}.jpg" target="_blank" rel="noopener" aria-label="공지 사진 ${i + 1} 크게 보기"><img loading="lazy" decoding="async" src="/media/${id}.jpg" alt="${esc(n.alts?.[i] || `공지 사진 ${i + 1}`)}"></a>`).join('')}</div>` : '')
const nBody = (n) => `${n.body ? `<div class="mdx nbody mt8">${rich(n.body)}</div>` : ''}${nImgs(n)}`
// 운영실 공지 걸기: 마크다운 안내 · 사진 넣기 · 미리 보기
export const noticeTools = () => {
  const imgs = S.form.nimgs || []
  return `<div class="ntools"><span class="xs f1">## 소제목 · **굵게** · - 목록 · > 인용 · \`코드\`</span><label class="btn sm gh"${imgs.length >= 4 ? ' aria-disabled="true"' : ''}>${ic('image-plus')} 사진 ${imgs.length} / 4<input type="file" accept="image/*" multiple data-nupload hidden${imgs.length >= 4 ? ' disabled' : ''}></label><a class="btn sm gh" data-act="pick" data-v="form.nprev|${S.form.nprev ? '' : '1'}" aria-pressed="${!!S.form.nprev}">${ic('eye')} ${S.form.nprev ? '미리 보기 닫기' : '미리 보기'}</a></div>${imgs.length ? `<div class="nthumbs">${imgs.map((id, i) => `<span><img src="/media/${id}.jpg" alt="붙인 사진 ${i + 1}"><a data-act="nImgDel" data-v="${i}" role="button" tabindex="0" aria-label="사진 ${i + 1} 빼기">${ic('x')}</a></span>`).join('')}</div>${imgs.map((_, i) => `<input class="in mt4" data-bind="form.nalt${i}" value="${esc(S.form[`nalt${i}`] || '')}" maxlength="60" placeholder="사진 ${i + 1} 설명 (화면 읽기 도구가 읽어요 · 비워도 돼요)" aria-label="사진 ${i + 1} 설명">`).join('')}` : ''}${S.form.nprev ? `<div class="card nprev"><div class="xs">이렇게 보여요</div><b class="h3">${esc(S.form.ntitle || '공지')}</b><p class="t mt8">${esc(S.form.notice || '')}</p>${nBody({ body: S.form.nbody, images: imgs })}</div>` : ''}`
}
async function noticeUpload(input) {
  const have = S.form.nimgs || []
  const files = [...input.files].slice(0, 4 - have.length)
  input.value = ''
  if (!files.length) return toast('사진은 공지 하나에 4장까지예요')
  try {
    for (const f of files) {
      if (!f.type.startsWith('image/')) throw new Error('사진 파일만 올릴 수 있어요')
      const r = await fetch('/api/media?for=notice', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/jpeg', 'x-moyeobom': '1' }, body: await shrink(f), signal: AbortSignal.timeout?.(60_000) }).catch((e) => { throw new Error(e?.name === 'TimeoutError' ? '사진 올리기가 너무 오래 걸려요. 다시 해 주세요' : '인터넷 연결이 끊겼어요. 이어지면 다시 올려 주세요') })
      const data = await r.json().catch(() => null)
      if (!r.ok) throw new Error(data?.message || '사진을 올리지 못했어요')
      S.form.nimgs = [...(S.form.nimgs || []), data.id]
    }
    toast('사진을 붙였어요 · 위치 같은 숨은 정보는 지웠어요', 'ok')
  } catch (e) {
    toast(e instanceof DOMException ? '이 사진은 열 수 없어요 · JPG · PNG 로 다시 골라 주세요' : e.message || '사진을 올리지 못했어요', 'err')
  }
  render()
}
const noticeCardFull = (n, past) => `<article class="card ntcard${past ? ' past' : ''}"><div class="row"><span class="nic">${ic('megaphone')}</span><b class="h3 f1">${esc(n.title || '공지')}</b>${n.popup && !past ? PILL('팝업', 'b') : ''}<span class="xs tn">${esc(kday(n.startsAt || n.createdAt))}</span></div><p class="t mt8">${esc(n.text)}</p>${nBody(n)}${n.endsAt && !past ? `<div class="xs mt8">${esc(until(n.endsAt))}까지 보여요</div>` : ''}</article>`

// ── 특별 게시판 ──
const specials = () => (S.config?.topics || []).filter((x) => x[2]?.special)
export const boardColor = (t) => S.config?.topics?.find((x) => x[0] === t)?.[2]?.color || (S.data.feed?.board?.tag === t && S.data.feed.board.color) || S.data.topics?.past?.find((x) => x.tag === t)?.color || ''
export const boardClosed = (tag) => {
  const b = S.data.feed?.board
  return !!(tag && b && b.tag === tag && !b.open)
}
export const spBadge = (tag, x) => {
  const sp = x?.special ? x : specials().find((y) => y[0] === tag)?.[2]
  const fb = S.data.feed?.board
  if (!sp && !(fb && fb.tag === tag)) return ''
  if (!sp && fb && !fb.open) return `<span class="spb off">${ic('sparkles')}끝난 특별 게시판</span>`
  const u = sp?.until ?? fb?.until
  return `<span class="spb">${ic('sparkles')}특별${u ? ` · ${esc(kday(u))}까지` : ''}</span>`
}
export const spStrip = () => {
  const L = specials()
  return L.length ? `<div class="spstrip" aria-label="특별 게시판">${L.map(([tag, desc, x]) => `<a class="spc" href="#/feed/${encodeURIComponent(tag)}" style="--tc:${x.color}"><span class="spi">${ic('sparkles')}</span><span class="f1"><b>${esc(tag)}</b><span class="xs ell">${esc(desc)}</span></span><em class="xs">${x.until ? `${esc(kday(x.until))}까지` : '특별 게시판'}</em>${ic('chevron-right')}</a>`).join('')}</div>` : ''
}
export const pastBoards = () => {
  const L = S.data.topics?.past || []
  return L.length ? `<div class="lbl2">지난 특별 게시판 <span class="xs">글쓰기는 닫혔고 읽기만 남아요</span></div>${L.map((b) => `<a class="li pastb" href="#/feed/${encodeURIComponent(b.tag)}" style="--tc:${b.color}"><i class="pdot"></i><span class="f1 t">${esc(b.tag)}<div class="xs">${esc(b.desc)} · ${esc(kday(b.endedAt))}에 끝남</div></span><span class="xs tn">이야기 ${b.count}</span>${ic('chevron-right')}</a>`).join('')}` : ''
}

// ── 어느 화면에서나 한 번에 공부 시작 (머리 줄) ──
export const studyChip = (phone) => {
  const st = S.data.study
  if (!S.me || !st || ['study', 'room', 'rooms'].includes(S.route.name)) return ''
  if (st.active) return `<a class="schip on" href="#/room/${encodeURIComponent(st.active.room)}" aria-label="${esc(st.active.subject)} 공부 중 · 공부방으로 돌아가기" title="${esc(st.active.subject)} 공부 중"><i class="gdot"></i><span class="tn" data-tick="today">${clock(todaySec())}</span></a>`
  return `<a class="schip" data-act="quickStudy" aria-label="${esc(S.subject)} 공부 시작" title="${esc(S.subject)} 공부 시작">${ic('play')}${phone ? '' : '<span>공부 시작</span>'}</a>`
}
export const studyLinks = () => `<nav class="slinks" aria-label="공부 도구">${[['calendar-range', '플래너', '#/planner'], ['clipboard-check', '시험 기간', '#/exam'], ['chart-pie', '과목별 통계', '#/stats'], ['book-heart', '한 달 돌아보기', '#/month'], ...MORE2.studyLinks()].map(([i, t, h]) => `<a href="${h}">${ic(i)}<span>${t}</span></a>`).join('')}</nav>`
export const meMenuMore = () => [['message-square-text', '내 댓글', '#/mycomments', '#2E62C9'], ['calendar-heart', '내 답 달력', '#/myanswers', '#C2306A'], ['calendar-days', '내 일정', '#/calendar', '#2F9A5E'], ['calendar-range', '플래너', '#/planner', '#7B5BD6'], ['clipboard-check', '시험 기간', '#/exam', '#8A6200'], ['chart-pie', '과목별 통계', '#/stats', '#2E62C9'], ['book-heart', '한 달 돌아보기', '#/month', '#C2306A'], ['shield-question', '내 신고', '#/myreports', '#4B5160'], ...MORE2.menu()]

// ── 회원이 여는 공부방: 방 고르기 화면 아래에 만들기 · 초대 코드 · 내가 연 방 ──
export const roomTools = () => {
  const rs = (S.data.study?.rooms || []).filter((r) => r.user)
  const mine = rs.filter((r) => r.mine)
  const joined = rs.filter((r) => r.private && !r.mine)
  const ok = S.me?.status !== 'suspended'
  return `<div class="lbl2">내가 여는 방 <span class="xs">공개는 누구나 · 비공개는 초대 코드로만</span></div>
    <div class="card rtools">${ok ? `<a class="btn wide" data-sheet="roomNew">${ic('plus')} 방 만들기</a>` : '<div class="xs">쉬는 동안에는 방을 만들 수 없어요</div>'}
      <div class="row mt8" style="gap:8px"><input class="in f1" data-bind="form.rcode" value="${esc(S.form.rcode || '')}" maxlength="12" placeholder="초대 코드 · 예: ABCD-EFGH" aria-label="비공개 방 초대 코드" autocapitalize="characters" spellcheck="false" data-enter="roomJoin"><button class="btn gh" data-act="roomJoin">들어가기</button></div>
      ${mine.map((r) => `<div class="li rmine">${ic(r.private ? 'lock' : 'door-open')}<span class="f1 t">${esc(r.name)}<div class="xs">${r.private ? '비공개' : '공개'} · 내가 연 방${r.count ? ` · 지금 ${r.count}명` : ''}</div></span>${r.private ? `<b class="code2">${esc(r.code || '')}</b><button class="btn sm gh" data-act="copyCode" data-v="${esc(r.code || '')}">${ic('copy')} 복사</button>` : ''}<a class="btn sm gh" data-act="roomClose" data-v="${r.id.slice(1)}">닫기</a></div>`).join('')}
      ${joined.map((r) => `<div class="li rmine">${ic('lock')}<span class="f1 t">${esc(r.name)}<div class="xs">비공개 · 초대받아 들어온 방</div></span><a class="btn sm gh" data-act="roomLeave" data-v="${r.id.slice(1)}">나가기</a></div>`).join('')}
      <div class="xs mt8">방은 2개까지 열 수 있어요 · 14일 동안 아무도 공부하지 않으면 저절로 닫혀요 · 비공개 방 채팅은 세 사람 이상이 함께 공부할 때 열려요</div></div>`
}

// ── 처음 사흘: 해 볼 것 (첫 화면에 한 장 · 닫을 수 있어요) ──
const didMark = (k) => {
  if (!S.me) return
  const d = LS.get(`mb-did:${S.me.id}`, {})
  if (!d[k]) LS.set(`mb-did:${S.me.id}`, { ...d, [k]: 1 })
}
export const startCard = () => {
  if (!S.me || Date.now() - S.me.createdAt > 3 * 86_400_000 || lsGet(`mb-start-hide:${S.me.id}`)) return ''
  const did = LS.get(`mb-did:${S.me.id}`, {})
  const items = [['오늘의 질문에 한 줄 답하기', '#/answers', !!S.data.q?.mine || did.answer], ['첫 이야기나 댓글 남기기', '#/write', did.post || did.comment], ['공부 타이머 한 번 켜 보기', '#/study', (S.data.study?.today.total || 0) > 0 || !!S.data.study?.active || did.study], ['마음에 드는 #주제 구독하기', '#/topics', (S.subs || []).length > 0], ['1분 이용 규칙 읽기', '#/rules', did.rules]]
  const n = items.filter((x) => x[2]).length
  if (n === items.length) return ''
  return `<div class="wg startc"><h3>${ic('rocket')} 처음 사흘 · 해 볼 것<span class="sp tn">${n} / ${items.length}</span></h3>${items.map(([t, h, ok]) => `<a class="sti${ok ? ' on' : ''}" href="${h}"><span class="ck">${ok ? ic('check') : ''}</span><span class="f1">${t}</span>${ok ? '' : ic('chevron-right')}</a>`).join('')}<div class="row mt8"><a class="xs lnk" href="#/hello">처음 온 사람 안내</a><span class="sp"></span><a class="xs lnk" data-act="startHide">그만 보기</a></div></div>`
}

// ── 모임 찾기 · 찾기 거르기 ──
const MKINDS = ['전체', '열린 모임', '잠긴 모임', '공부방 있음']
export const meetFilter = (list) => {
  const k = S.mkind || '전체'
  const q = (S.mq || '').trim().toLowerCase()
  return list.filter((m) => (k === '전체' || (k === '열린 모임' ? !m.locked && !m.adult : k === '잠긴 모임' ? m.locked : m.study)) && (!q || `${m.name} ${m.intro || ''}`.toLowerCase().includes(q)))
}
export const meetFilterBar = (all) => (all.length > 3 || S.mq || (S.mkind && S.mkind !== '전체') ? `<div class="mfil"><input class="in" type="search" data-mq value="${esc(S.mq || '')}" maxlength="20" placeholder="모임 이름 · 소개로 찾기" aria-label="모임 찾기" data-enter="mfilGo"><div class="chips" role="radiogroup" aria-label="모임 종류">${MKINDS.map((k) => `<a class="chip${(S.mkind || '전체') === k ? ' on' : ''}" data-act="mkind" data-v="${k}" role="radio" aria-checked="${(S.mkind || '전체') === k}">${k}</a>`).join('')}</div><a data-act="mfilGo" hidden></a></div>` : '')
export const searchFilters = () => `<div class="sfil"><div class="chips" role="radiogroup" aria-label="#주제로 거르기"><span class="xs">주제</span>${['', ...S.config.topics.map((x) => x[0])].map((t) => `<a class="chip${(S.stopic || '') === t ? ' on' : ''}" data-act="sfil" data-v="topic|${esc(t)}" role="radio" aria-checked="${(S.stopic || '') === t}">${esc(t || '전체')}</a>`).join('')}</div><div class="chips" role="radiogroup" aria-label="말머리로 거르기"><span class="xs">말머리</span>${['', ...S.config.tags].map((t) => `<a class="chip${(S.stag || '') === t ? ' on' : ''}" data-act="sfil" data-v="tag|${esc(t)}" role="radio" aria-checked="${(S.stag || '') === t}">${esc(t || '전체')}</a>`).join('')}</div></div>`

// ── 쉬는 시간 끝: 소리 · 진동 (설정에서 켜요 · 기본은 꺼짐) ──
export function buzz() {
  if (lsGet('mb-buzz') !== '1') return
  try {
    navigator.vibrate?.([180, 90, 180])
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'sine'
    o.frequency.value = 880
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.03)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.65)
    o.onended = () => ctx.close()
  } catch {}
}
export const buzzRow = () => `<div class="li">${ic('volume-2')}<span class="f1 t">쉬는 시간 끝 알림음 · 진동<div class="xs">쉬는 시간 · 25분 집중이 끝나면 짧게 알려 줘요 · 진동은 되는 휴대폰만</div></span><a class="tg${lsGet('mb-buzz') === '1' ? '' : ' off'}" data-act="buzzToggle" role="switch" aria-checked="${lsGet('mb-buzz') === '1'}" aria-label="쉬는 시간 끝 알림음 · 진동"><i></i></a></div>`

// ── 올린 글 5초 안에 되돌리기: 글을 지우고 쓰던 내용을 글쓰기로 되돌려요 ──
export const unpost = (id, d) => async () => {
  await DEL(`/api/posts/${id}`)
  S.draft = { ...d, fresh: false }
  location.hash = '#/write'
}

// ── 강의 쓰다 나가기: 저장 안 된 내용이 있으면 한 번 물어요 ──
export function leaveGuard() {
  if (S.edLeaveOk) {
    S.edLeaveOk = false
    S.edDirty = false
    return false
  }
  if (!S.edDirty || S.route.name !== 'lecture' || !S.ed) return false
  S.edGo = location.hash
  history.replaceState(null, '', S.edAt || '#/lecture')
  S.sheet = 'edLeave'
  render()
  return true
}

// ── 그리기 앞 · 뒤 손질 ──
const cmKey = (id) => `mb-cm:${S.me?.id || 0}:${id}`
export function afterLoad(r) {
  if (r.name === 'post' && S.data.post?.post && !S.form.comment) S.form.comment = lsGet(cmKey(S.data.post.post.id)) || '' // 쓰다 만 댓글
  if (r.name === 'notices' && S.data.ntc) lsSet('mb-nseen', String(Math.max(0, ...S.data.ntc.now.map((n) => n.id), ...(S.notices || []).map((n) => n.id))))
  if (r.name === 'rules') didMark('rules')
  if (r.name !== 'wrongtest') S.wt = null // 오답 다시 풀기는 나갔다 오면 처음부터
  if (r.name === 'lecture') S.edAt = location.hash
  else S.edDirty = false
}
const pwScore = (v) => {
  if (!v) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(v)).length
  return v.length < 8 ? 1 : v.length >= 12 && kinds >= 3 ? 3 : v.length >= 10 && kinds >= 2 ? 2 : kinds >= 3 ? 2 : 1
}
const PW_T = ['', '약해요 · 8자 넘게, 글자 종류를 섞어요', '괜찮아요 · 더 길면 더 좋아요', '튼튼해요']
const PW_SEL = 'input[data-bind="signup.password"], input[data-bind="form.pw1"], input[data-bind="rec.password"]'
function pwPaint(inp) {
  let m = inp.nextElementSibling
  if (!m?.classList.contains('pwm')) {
    inp.insertAdjacentHTML('afterend', '<div class="pwm" role="status" aria-live="polite"><span><i></i><i></i><i></i></span><em></em></div>')
    m = inp.nextElementSibling
  }
  const s = pwScore(inp.value)
  m.dataset.s = s
  m.querySelector('em').textContent = PW_T[s]
}
function filterList(q, rows, none) {
  const s = q.trim().toLowerCase()
  let hit = 0
  for (const el of rows) {
    const ok = !s || el.textContent.replace(/\u2011/g, '-').toLowerCase().includes(s) // D‑day 는 줄 안 갈리는 하이픈이라 보통 하이픈으로 맞춰요
    el.hidden = !ok
    if (ok) hit++
  }
  if (none) none.hidden = !!hit
}
function setqApply() {
  const inp = document.querySelector('[data-setq]')
  if (!inp) return
  const pad = inp.closest('.pad')
  const s = inp.value.trim().toLowerCase()
  let hit = 0
  for (const c of pad.querySelectorAll(':scope > .card')) {
    const lbl = c.previousElementSibling?.classList.contains('lbl2') ? c.previousElementSibling : null
    const ok = !s || `${lbl?.textContent || ''} ${c.textContent}`.replace(/\u2011/g, '-').toLowerCase().includes(s)
    c.hidden = !ok
    if (lbl) lbl.hidden = !ok
    if (ok) hit++
  }
  const none = pad.querySelector('.setnone')
  if (none) none.hidden = !!hit
}
function helpApply(v) {
  const s = v.trim()
  for (const d of document.querySelectorAll('#main .faq details')) d.open = !!s
  filterList(v, document.querySelectorAll('#main .faq details'), document.querySelector('#main .helpnone'))
  for (const sec of document.querySelectorAll('#main .faq section')) sec.hidden = ![...sec.querySelectorAll('details')].some((d) => !d.hidden)
}
// 운영실 → 낱말 규칙: 욕설 · 비속어 사전 칸
const profCard = () => {
  const d = S.data.prof
  if (!d) return ''
  const total = Object.values(d.counts).reduce((a, b) => a + b, 0)
  const t = S.data.profTest
  return `<div class="profcard"><div class="ttl2">욕설 · 비속어 사전</div><div class="acard"><div class="rowv" style="border-top:0"><span class="f1">사전으로 가려 두기<div class="xs">글 · 댓글 · 오늘의 질문 답 · 채팅에서 욕설로 보이는 낱말만 ▒ 로 가리고 신고 목록에 올려요. 운영진이 '문제 없음'으로 넘기면 그대로 보이고, 숨기면 글 전체가 안 보여요 · 쓴 사람에게는 원문이 보여요</div></span><a class="tg${d.on ? '' : ' off'}" data-act="profToggle" role="switch" aria-checked="${d.on}" aria-label="욕설 · 비속어 사전"><i></i></a></div><div class="xs mt8">낱말 ${total.toLocaleString()}개 · 욕설 ${d.counts.general} · 성적인 말 ${d.counts.sexual} · 깎아내리는 말 ${d.counts.belittle} · 인종 ${d.counts.race} · 부모 욕 ${d.counts.parent}${d.waiting ? ` · <a class="lnk" href="#/admin/reports">살펴볼 것 ${d.waiting}</a>` : ''} · 자료: Korcen · bad-word-filtering (MIT)</div></div><div class="agrid"><div class="acard"><div class="ach"><b>더할 낱말</b><span class="xs">사전에 없는 말 · 쉼표나 줄바꿈으로 나눠요</span></div><textarea class="in" rows="3" data-bind="form.pextra" maxlength="4000" placeholder="예: 우리 사이트에서만 쓰는 은어" aria-label="더할 낱말">${esc(S.form.pextra ?? d.extra.join(', '))}</textarea><div class="ach mt12"><b>가리지 않을 말</b><span class="xs">잘못 가리는 말을 적어요</span></div><textarea class="in" rows="3" data-bind="form.pskip" maxlength="4000" placeholder="예: 시발점, 새끼 고양이" aria-label="가리지 않을 말">${esc(S.form.pskip ?? d.skip.join(', '))}</textarea><div class="row mt8"><button class="btn" data-act="profSave">저장</button></div></div><div class="acard"><div class="ach"><b>문장으로 시험해 보기</b><span class="xs">저장되지 않아요</span></div><textarea class="in" rows="3" data-bind="form.ptest" maxlength="500" placeholder="문장을 넣으면 어디가 가려지는지 보여 줘요" aria-label="시험할 문장">${esc(S.form.ptest || '')}</textarea><div class="row mt8"><button class="btn gh" data-act="profTest">시험해 보기</button></div>${t ? `<div class="note ${t.words.length ? 'pk' : 'gr'} mt8">${t.words.length ? `가려지는 낱말 ${t.words.length}개 · ${esc(t.words.join(' · '))}` : '가려지는 낱말이 없어요'}</div><div class="gbox mt8"><div class="t" style="white-space:pre-wrap;word-break:break-word">${esc(t.masked)}</div></div>` : ''}</div></div></div>`
}
export function afterRender() {
  const rn = S.route.name
  if (rn === 'admin.words' && S.data.prof && !document.querySelector('#main .profcard')) document.querySelector('#main .apad')?.insertAdjacentHTML('beforeend', profCard())
  // 가려 둔 낱말이 있는 글: 왜 ▒ 가 보이는지 한 줄
  const mp = rn === 'post' && S.data.post?.post
  if (mp?.masked && !document.querySelector('#main .mznote')) document.querySelector('#main .pbody')?.insertAdjacentHTML('afterend', `<div class="note mznote">${ic('eye-off')} ${mp.mine ? '내 글의 낱말 하나가 다른 사람에게 가려져 보여요 · 자동으로 걸린 것이라 틀릴 수 있어요. 고치면 바로 풀리고, 괜찮은 말이면 그대로 두어도 운영진이 되돌려요' : '흐리게 가린 곳은 욕설로 보여서 운영진이 살펴보는 낱말이에요'}</div>`)
  const tg = rn === 'admin.target' && S.data.tg?.content
  if (tg?.masked && !document.querySelector('#main .mznote')) document.querySelector('#main .apad .ahead')?.insertAdjacentHTML('afterend', `<div class="note pk mznote mb8">${ic('eye-off')} 지금 다른 사람에게는 이렇게 가려져 보여요: <b>${esc([tg.shown?.title, tg.shown?.body].filter(Boolean).join(' — ').slice(0, 120))}</b> · '문제 없음'으로 닫으면 그대로 보이고, 숨기면 전체가 안 보여요</div>`)
  // 타이머: 화면 읽기 도구에는 '오늘 공부 1시간 20분'으로 읽혀요 (초마다 읽지 않게 · 이름은 1분마다만 바꿔요)
  for (const el of document.querySelectorAll('[data-tick="today"]')) {
    el.setAttribute('role', 'timer')
    el.setAttribute('aria-live', 'off')
    el.setAttribute('aria-label', `오늘 공부 ${hm(todaySec() / 60)}`)
  }
  for (const inp of document.querySelectorAll(PW_SEL)) pwPaint(inp)
  // 복구 코드: 복사 옆에 '파일로 저장'
  for (const b of document.querySelectorAll('[data-act="copyCode"]')) {
    if (/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(b.dataset.v || '') && !b.parentElement.querySelector('[data-act="codeFile"]')) b.insertAdjacentHTML('afterend', `<a class="btn sm gh" data-act="codeFile" data-v="${esc(b.dataset.v)}" role="button" tabindex="0">${ic('download')} 파일로 저장</a>`)
  }
  // 긴 글: 소제목이 셋 넘으면 맨 위에 차례
  const body = rn === 'post' ? document.querySelector('#main .pbody') : null
  if (body && !body.querySelector('.ptoc')) {
    const hs = [...body.querySelectorAll('h2')]
    if (hs.length >= 3) {
      hs.forEach((h, i) => (h.id = `ph${i}`))
      body.insertAdjacentHTML('afterbegin', `<nav class="ptoc" aria-label="이 글의 차례"><b>${ic('list')} 차례</b>${hs.map((h, i) => `<a data-act="tocGo" data-v="${i}" role="button" tabindex="0">${esc(h.textContent)}</a>`).join('')}</nav>`)
    }
  }
  // 알림에서 바로 답글
  if (rn === 'noti' && S.me?.status !== 'suspended') {
    for (const a of document.querySelectorAll('#main .nli[data-nk="comment"][href^="#/post/"]')) {
      const m = /^#\/post\/(\d+)(?:\/c\/(\d+))?/.exec(a.getAttribute('href'))
      if (m && !a.nextElementSibling?.classList.contains('nrep')) a.insertAdjacentHTML('afterend', `<a class="nrep" data-sheet="nreply" data-v="${m[1]}|${m[2] || ''}" role="button" tabindex="0">${ic('corner-down-right')} 여기서 바로 답글</a>`)
    }
  }
  // 초대 코드 옆에 'QR 인쇄'
  if (rn === 'meet' || rn === 'admin.orgs') {
    for (const b of document.querySelectorAll('#main b.code2')) {
      const code = b.textContent.trim()
      if (!code || (b.closest('.tr') || b.parentElement).querySelector('.qrl')) continue
      const name = rn === 'meet' ? S.data.meet?.meet?.name || '모임' : b.closest('.tr')?.querySelector('b.t')?.textContent || '소속'
      ;(rn === 'meet' ? b.parentElement : b.closest('.tr')?.lastElementChild || b.parentElement).insertAdjacentHTML('beforeend', `<a class="btn sm gh qrl" href="#/qr/${rn === 'meet' ? 'meet' : 'org'}/${encodeURIComponent(code)}/${encodeURIComponent(name)}${rn === 'meet' ? `/${S.data.meet.meet.id}` : ''}">${ic('qr-code')} QR 인쇄</a>`)
    }
  }
  // 인쇄: 강의 · 사이트 문서
  if (['lesson', 'terms', 'privacy', 'youth', 'about', 'ai', 'rules'].includes(rn)) {
    const t = document.querySelector('#main .top')
    if (t && !t.querySelector('[data-act="print"]')) t.insertAdjacentHTML('beforeend', `<a class="ibtn prt" data-act="print" role="button" tabindex="0" aria-label="인쇄" title="인쇄">${ic('printer')}</a>`)
  }
  setqApply()
  const hq = document.querySelector('[data-helpq]')
  if (hq?.value) helpApply(hq.value)
  window.lucide?.createIcons?.({ attrs: { 'stroke-width': 1.8 } })
}

// ── 쪽에 쓰는 글 ──
const HELP = [
  ['가입 · 계정', [
    ['누가 가입할 수 있어요?', '만 14세 이상이면 누구나 가입해요. 실명 · 아이디 · 비밀번호 · 태어난 해와 달만 받아요. 이메일과 전화번호는 받지 않아요.'],
    ['비밀번호를 잊어버렸어요', '가입할 때 받은 복구 코드로 바꿔요. 로그인 화면에서 비밀번호 바꾸기로 가서 아이디와 복구 코드를 넣어요. 복구 코드도 없으면 운영진이 대신 찾아 줄 수 없으니 꼭 적어 두세요.'],
    ['복구 코드를 잃어버렸어요', '로그인한 상태라면 설정 → 새 복구 코드 만들기에서 새로 받아요. 예전 코드는 못 쓰게 돼요.'],
    ['모여봄을 떠나고 싶어요', '설정 맨 아래 모여봄 떠나기에서 비밀번호를 넣고 떠나요. 떠나기 전에 내 정보 내려받기로 내 글과 기록을 받아 둘 수 있어요.'],
  ]],
  ['이름표', [
    ['실명이 다른 사람에게 보이나요?', '안 보여요. 실명은 잠가서 따로 두고, 다른 사람에게는 동물 이름표만 보여요.'],
    ['이름표를 바꾸고 싶어요', '설정 → 이름표 바꾸기에서 바꿔요. 한 번 바꾸면 30일 뒤에 다시 바꿀 수 있어요.'],
  ]],
  ['글 · 댓글', [
    ['가입하지 않아도 읽을 수 있나요?', '네. 첫 화면 · 주제 · 모임 · 에듀는 로그인 없이 읽어요. 공감 · 댓글 · 글쓰기 · 오늘의 질문 답은 가입한 뒤에 해요.'],
    ['글을 친구에게 보내고 싶어요', '글 · 강의 · 모임 위 오른쪽의 나누기 단추를 눌러요. 휴대폰은 공유 창이 뜨고, PC 는 주소가 복사돼요. 카카오톡 · 디스코드에 붙이면 그 쪽 그림과 제목이 떠요. 숨긴 글이나 잠긴 모임은 이름을 보여 주지 않아요.'],
    ['방금 올린 글을 되돌리고 싶어요', '올린 직후 5초 동안 아래에 뜨는 되돌리기를 누르면 글이 지워지고 쓰던 내용이 글쓰기로 돌아와요. 그 뒤에는 글의 메뉴(···)에서 고치거나 지워요.'],
    ['쓰다 만 글은 어디 있어요?', '나 → 초안함에 있어요. 이 기기에만 7일 동안, 10개까지 남아요. 쓰다 만 댓글도 그 글로 돌아가면 그대로 있어요.'],
    ['전화번호나 SNS 아이디를 쓰면 왜 안 올라가요?', '청소년 보호를 위해 전화번호 · 이메일 · 바깥 대화방 링크 · SNS 아이디 · 학교와 반은 올리기 전에 걸러요. 빼고 다시 올려 주세요.'],
    ['글에 ▒▒ 가 보여요', '욕설이나 비속어로 보이는 낱말은 운영진이 살펴보기 전까지 그 낱말만 ▒ 로 가려져요. 운영진이 문제없다고 보면 그대로 보이고, 규칙에 어긋나면 글이 숨겨져요. 쓴 사람에게는 원래 글이 보여요.'],
    ['특별 게시판이 뭐예요?', '운영진이 시즌이나 행사 동안 여는 #주제예요. 기간이 끝나면 글쓰기는 닫히고 읽기만 남아요.'],
  ]],
  ['공부방', [
    ['공부 기록은 누가 봐요?', '나만 봐요. 운영진도 못 봐요. 같이 공부하기 방에 있는 동안만 같은 방 사람에게 이름표 · 과목 · 오늘 공부 시간이 보여요.'],
    ['공부하면서 음악을 들을 수 있어요?', '같이 공부하기 방 위 오른쪽의 소리 단추를 눌러요. 빗소리 · 파도 · 백색소음 · 갈색소음은 사이트 안에서 만들어서 바깥으로 아무것도 가지 않아요. 유튜브 플리는 운영진이 고른 공식 채널 라이브만 있고, 누를 때 YouTube(Google)로 이 기기의 접속 정보가 가요. PC(크롬 · 엣지 · 웨일)는 플레이어가 따로 떠 있는 작은 창에 떠서 방 화면을 가리지 않아요(처음 한 번은 창의 ▶ 를 눌러요). 휴대폰 · 태블릿은 타이머 아래 자기 자리에 들어가요. 작은 창을 닫으면 타이머 아래로 돌아와 계속 들리고, 크게 보려면 거기서 유튜브 전체 화면 단추를 눌러요. 유튜브 규칙상 플레이어가 안 보이면 소리를 낼 수 없어서, 접으면 멈춰요. 방을 나가면 저절로 꺼져요.'],
    ['화면을 꺼 두면 시간이 계속 가나요?', '화면을 떠난 뒤 10분까지만 세고 멈춰요. 돌아오면 이어서 할지 물어봐요.'],
    ['친구들끼리만 공부하는 방을 만들 수 있나요?', '공부방 → 방 고르기에서 방 만들기를 눌러요. 공개 방은 누구나 들어오고, 비공개 방은 초대 코드를 아는 사람만 들어와요. 비공개 방의 채팅은 세 사람 이상이 함께 공부할 때만 열려요.'],
    ['하루 목표는 어떻게 바꿔요?', '공부방의 목표 숫자를 누르면 하루 · 한 주 목표를 정할 수 있어요. 처음 값은 하루 3시간이에요.'],
    ['플래너와 시험 기간은 뭐가 달라요?', '플래너는 한 주의 할 일을 날짜별로 적는 곳이고, 시험 기간은 D‑day 마다 시험 범위를 적고 하나씩 지워 가는 곳이에요. 둘 다 나만 봐요.'],
  ]],
  ['에듀', [
    ['강의는 누가 올려요?', '운영진이 인정한 강의자가 올려요. 나 → 강의자 신청에서 신청할 수 있어요.'],
    ['읽은 곳 · 필기 · 오답은 어디에 남아요?', '이 기기에만 남아요. 서버로 가지 않아서 다른 기기에서는 안 보여요.'],
    ['인터넷이 끊겨도 강의를 볼 수 있나요?', '한 번 읽은 강은 이 기기에 남아서 끊긴 동안에도 열 수 있어요. 처음 여는 강은 인터넷이 필요해요.'],
  ]],
  ['모임', [
    ['모임은 누가 만들 수 있어요?', '회원 누구나 만들어요. 한 사람이 대표로 맡을 수 있는 모임은 3개까지예요. 잠긴 모임과 미성년자 제한 모임은 운영진이 확인한 뒤 열려요.'],
    ['잠긴 모임에는 어떻게 들어가요?', '대표에게 받은 초대 코드를 넣거나, 들어가고 싶다고 신청하면 대표 · 부대표가 확인해요.'],
  ]],
  ['안전 · 신고', [
    ['신고하면 어떻게 돼요?', '운영진이 24시간 안에 봐요. 누가 신고했는지는 쓴 사람에게 알리지 않아요. 처리 결과는 알림과 나 → 내 신고에서 볼 수 있어요.'],
    ['보기 싫은 사람이 있어요', '글이나 댓글의 메뉴에서 안 보기를 누르면 그 사람의 글이 내게 보이지 않아요. 설정 → 안전에서 다시 볼 수 있어요.'],
    ['1:1 쪽지는 없나요?', '없어요. 청소년 보호를 위해 일부러 만들지 않았어요. 운영진에게만 하고 싶은 말은 글쓰기 맨 아래 운영진에게만 보내기를 써요. 답이 필요하면 운영진이 알림으로 한 번 보내요.'],
    ['지금 많이 힘들어요', '혼자 견디지 않아도 돼요. 1388 청소년 상담(전화 · 문자 · 카톡, 24시간)과 109 자살 예방 상담(24시간)이 바로 이야기를 들어 줘요.'],
  ]],
  ['공부 도구 · 계정 지키기', [
    ['과제 마감을 잊지 않으려면?', '공부방 → 과제 · 수행평가에 마감 날짜와 함께 적어 두면 하루 전과 당일에 알림이 와요. 나만 봐요.'],
    ['날마다 하는 일을 매번 적기 귀찮아요', '플래너 → 반복에서 요일을 골라 두면 그 요일마다 할 일이 저절로 생겨요.'],
    ['단어장은 어떻게 외우나요?', '뜻 가리기를 켜면 뜻이 흐려져요. 떠올려 본 다음 눌러서 확인하고, 외웠으면 외웠어요를 눌러요.'],
    ['로그인 2단계 확인이 뭔가요?', '로그인할 때 비밀번호에 더해 인증 앱의 6자리를 넣는 것이에요. 설정에서 켜요. 인증 앱을 잃어버리면 복구 코드로 비밀번호를 다시 정해서 들어와요.'],
    ['새 기기에서 로그인했다는 알림이 왔어요', '내가 한 것이면 그대로 두면 돼요. 아니라면 바로 비밀번호를 바꾸고, 설정 → 로그인한 기기에서 다른 기기를 로그아웃해요.'],
    ['내 글의 낱말이 흐리게 가려졌어요', '욕설로 보이는 낱말은 운영진이 살펴볼 때까지 가려 둬요. 그 낱말만 고치면 바로 풀려요. 욕설이 아닌데 가려졌다면 그대로 두어도 운영진이 되돌려요.'],
    ['저장한 글이 너무 많아요', '나 → 저장 폴더에서 글마다 폴더를 정할 수 있어요. 과목이나 시험별로 나눠 두면 찾기 쉬워요.'],
    ['다른 기기에서도 읽은 강을 이어 보고 싶어요', '설정 → 에듀 기록을 계정에 저장을 켜요. 읽은 강과 오답 노트가 계정에 저장돼요. 끄면 계정에서 지워요.'],
  ]],
  ['알림 · 설정', [
    ['밤에 알림 수를 숨기고 싶어요', '설정 → 알림 조용한 시간을 켜면 밤 11시부터 아침 7시까지 알림 수를 숨겨요. 알림은 그대로 쌓여요.'],
    ['글자가 작아요', '설정 → 글자 크기에서 크게로 바꿔요. 어둡게 보기도 같은 곳에 있어요.'],
    ['앱처럼 쓸 수 있나요?', '설정 → 앱처럼 깔기를 보면 홈 화면에 모여봄 아이콘을 만드는 방법이 있어요.'],
  ]],
]
const NEWS = [
  ['2026-12-03', '링크 나누기 · 모임 더 보기', [
    ['share-2', '링크 나누기', '글 · 강의 · 모임 위의 나누기 단추로 주소를 보내면 카카오톡 · 디스코드에 그 쪽 그림과 제목이 떠요. 숨긴 글 · 잠긴 모임은 이름을 보여 주지 않아요.'],
    ['users-round', '모임 더 보기', '모임이 많아도 30개씩 보여 주고 \'모임 더 보기\'로 이어 봐요.'],
    ['search', '한글로 찾기', '모임 · 이름표를 찾을 때 글자를 치는 동안 한글이 끊기지 않게 고쳤어요.'],
    ['heart', '공감 스티커 한 줄', '휴대폰에서도 공감 스티커 다섯 개가 한 줄로 보여요.'],
    ['headphones', '공부할 때 소리', '같이 공부하기 방의 소리 단추로 빗소리 · 파도 · 백색소음 · 갈색소음을 켜요. 운영진이 고른 유튜브 공식 채널 라이브도 들을 수 있어요. PC 는 작은 창에, 휴대폰은 타이머 아래에 떠서 방 화면을 가리지 않아요.'],
  ]],
  ['2026-12-02', '사람 많은 공부방 · 휴대폰 주소', [
    ['armchair', '같이 공부하기 방', '사람이 많아도 좌석표 · 과목 막대 · 이름표 찾기로 한눈에 봐요. 자리와 목록으로 바꿔 볼 수 있어요.'],
    ['smartphone', '휴대폰 · 태블릿 화면 /m', '손가락으로 쓰는 기기는 /m 화면으로 열려요. 태블릿은 아래 가운데 떠 있는 탭 줄을 써요.'],
    ['sun', '오늘 한 장 · 단어 시험', '오늘 할 일과 공부를 한 장에 모았어요. 단어장으로 단어 시험도 봐요.'],
    ['target', '과목별 목표', '과목마다 한 주에 얼마나 할지 정하고 얼마나 했는지 봐요.'],
    ['route', '강의 묶음', '차례로 들으면 좋은 강의를 한 줄로 이어 봤어요.'],
    ['key-round', '예비 코드', '로그인 2단계 확인을 켰다면 인증 앱을 잃어도 들어올 수 있는 예비 코드 다섯 개를 받아요.'],
  ]],
  ['2026-12-01', '과제 · 단어장 · 시간표와 안전 센터', [
    ['clipboard-list', '과제 · 수행평가', '마감을 적어 두면 하루 전과 당일에 알려 줘요.'],
    ['book-a', '단어장 · 시간표', '뜻을 가리고 외우는 단어장과 학교 시간표가 생겼어요. 나만 봐요.'],
    ['repeat', '반복 할 일', '요일을 골라 두면 플래너에 저절로 생겨요. 할 일에서 바로 타이머도 켜요.'],
    ['lock-keyhole', '로그인 2단계 확인', '스스로 켜면 로그인할 때 인증 앱의 6자리도 넣어요. 새 기기 로그인은 알림으로 알려 줘요.'],
    ['life-buoy', '안전 센터', '신고 · 안 보기 · 도움받을 곳 · 계정 지키기를 한곳에 모았어요. 보호자 · 선생님께 드리는 글도 있어요.'],
    ['eye-off', '욕설 가림이 더 정확해졌어요', '공지 · 운영자 · 작년에 비해 같은 평범한 말을 잘못 가리던 것을 고쳤어요. 올리기 전에 미리 알려 줘요.'],
  ]],
  ['2026-12-01', '공부 도구와 공지 메뉴가 생겼어요', [
    ['calendar-range', '플래너', '한 주의 할 일을 날짜별로 적고, 날마다 공부한 시간과 함께 봐요.'],
    ['clipboard-check', '시험 기간', 'D‑day 마다 시험 범위를 적고 하나씩 지워 가요.'],
    ['target', '내 공부 목표', '하루 · 한 주 목표를 내가 정해요. 공부방의 목표 숫자를 누르면 돼요.'],
    ['chart-pie', '과목별 통계 · 한 달 돌아보기', '한 달 동안 어떤 과목을 얼마나 했는지 봐요. 나만 봐요.'],
    ['megaphone', '공지 메뉴', '공지가 위 메뉴로 옮겨 갔어요. 중요한 공지는 들어올 때 한 번 팝업으로 떠요.'],
    ['sparkles', '특별 게시판', '시즌이나 행사 동안만 열리는 #주제예요. 끝나면 읽기만 남아요.'],
    ['door-open', '내가 여는 공부방', '공개 방이나 초대 코드로 들어오는 비공개 방을 직접 열 수 있어요.'],
    ['play', '어디서나 공부 시작', '머리 줄의 공부 단추로 어느 화면에서나 한 번에 시작해요.'],
    ['undo-2', '올린 글 되돌리기', '올린 직후 5초 동안 되돌릴 수 있어요.'],
  ]],
  ['2026-12-01', '나 화면과 태블릿', [
    ['circle-user-round', '나 화면', '요약 세 장과 메뉴 판으로 바뀌었어요.'],
    ['tablet', '태블릿', '세로로 들면 두 칸, 가로로 들면 넓은 화면으로 보여요.'],
    ['timer', '공부 타이머', '화면을 떠난 뒤 10분까지만 세고, 돌아오면 이어서 할지 물어봐요.'],
  ]],
  ['2026-11-30', '모여봄이 문을 열었어요', [
    ['messages-square', '이야기', '#주제 · 말머리 · 투표 · 사진으로 이야기해요.'],
    ['message-circle', '오늘의 질문', '날마다 질문 하나에 한 줄로 답해요.'],
    ['users-round', '모임 · 공부방 · 에듀', '같은 취미끼리 모이고, 같이 공부하고, 강의를 읽어요.'],
  ]],
]
const plLoad = async (from) => {
  S.data.pl = await api(`/api/planner${from ? `?from=${encodeURIComponent(from)}` : ''}`)
}
const reloadIf = (...names) => (names.includes(S.route.name) ? reload() : render())

// ── 쪽 ──
const SCREENS = {
  // 공지 모아 보기 (누구나)
  notices: { title: '공지', tab: '홈', nav: '공지', load: async () => { S.data.ntc = await api('/api/notices') }, view: () => {
    const d = S.data.ntc
    return { html: `<div class="pad">
      <div class="top"><span class="big">공지</span><span class="xs sp">운영진이 알리는 소식</span></div>
      ${d.now.length ? d.now.map((n) => noticeCardFull(n)).join('') : emptyBox('megaphone', '지금 걸린 공지가 없어요', '점검이나 행사 소식이 생기면 여기에 걸려요. 위 메뉴의 빨간 점으로도 알려 줘요')}
      ${d.pinned.length ? `<div class="lbl2">공지로 올려 둔 글</div><div class="rows">${d.pinned.map((p) => `<a class="row2 pinned" href="#/post/${p.id}"><div class="l1"><span class="mh" style="--tg:#C2306A">공지</span><b class="tt ell">${esc(p.title)}</b>${p.comments ? `<em class="cc">[${p.comments}]</em>` : ''}</div></a>`).join('')}</div>` : ''}
      ${d.past.length ? `<div class="lbl2">지난 공지 <span class="xs">${d.past.length}개 · 1년 동안 남아요</span></div>${d.past.map((n) => noticeCardFull(n, true)).join('')}` : ''}
      <div class="phone-only mt16">${docsFoot()}</div></div>`,
      cards: `<div class="wg"><h3>${ic('megaphone')} 공지는</h3><div class="t" style="line-height:1.9">${ic('check')} 운영진이 올려요<br>${ic('check')} 중요한 공지는 들어올 때 한 번 팝업으로 떠요<br>${ic('check')} 지난 공지도 여기서 다시 봐요</div></div>` }
  } },
  // 도움말 · 자주 묻는 것 (누구나)
  help: { title: '도움말', nav: '홈', view: () => ({ html: `<div class="pad">
    ${top('도움말 · 자주 묻는 것')}
    <input class="in" type="search" data-helpq value="${esc(S.form.helpq || '')}" placeholder="궁금한 것 찾기 · 예: 비밀번호, 신고, 이름표" aria-label="도움말 찾기" autocapitalize="off">
    <div class="xs helpnone mt8" hidden>맞는 도움말이 없어요 · 다른 말로 찾아보거나 글쓰기의 운영진에게만 보내기로 물어봐요</div>
    <div class="faq">${HELP.map(([g, qs]) => `<section><h2 class="lbl2">${g}</h2>${qs.map(([q, a]) => `<details class="card"><summary>${esc(q)}${ic('chevron-down')}</summary><p class="s">${esc(a)}</p></details>`).join('')}</section>`).join('')}</div>
    <div class="note pk mt16">힘들 땐 혼자 견디지 않아도 돼요 · 1388 청소년 상담 · 109 자살 예방 상담 (24시간) · <a class="lnk" href="#/youth/help">도움받을 곳 더 보기</a></div>
    <div class="row mt12" style="gap:8px;flex-wrap:wrap"><a class="btn sm gh" href="#/hello">${ic('compass')} 처음 온 사람 안내</a><a class="btn sm gh" href="#/news">${ic('newspaper')} 바뀐 점</a><a class="btn sm gh" href="#/rules">${ic('scroll-text')} 이용 규칙</a></div>
    <div class="phone-only mt16">${docsFoot()}</div></div>`,
    cards: `<div class="wg"><h3>${ic('life-buoy')} 여기 없는 건</h3><div class="t" style="line-height:1.8">글쓰기 맨 아래 <b>운영진에게만 보내기</b>로 물어봐요. 다른 사람에게는 보이지 않고, 답은 알림으로 와요.</div>${S.me ? '<a class="btn sm wide mt8" href="#/write">글쓰기로 가기</a>' : ''}</div>` }) },
  // 바뀐 점 (누구나)
  news: { title: '바뀐 점', nav: '홈', view: () => ({ html: `<div class="pad">
    ${top('바뀐 점')}
    <p class="s">새로 생기거나 달라진 것을 날짜 차례로 모았어요.</p>
    ${NEWS.map(([day, title, items]) => `<section class="card newsc"><div class="row"><b class="h3 f1">${esc(title)}</b><span class="xs tn">${esc(day.replace(/-/g, '. '))}</span></div>${items.map(([i, t, x]) => `<div class="nwi"><span class="nic">${ic(i)}</span><div class="f1"><b class="t">${esc(t)}</b><div class="s">${esc(x)}</div></div></div>`).join('')}</section>`).join('')}
    <div class="xs mt12">모여봄 ${esc(S.config.version)}</div>
    <div class="phone-only mt16">${docsFoot()}</div></div>` }) },
  // 처음 온 사람 안내 한 장 (누구나)
  hello: { title: '처음 왔어요', nav: '홈', view: () => ({ html: `<div class="pad">
    ${top('처음 온 사람 안내')}
    <section class="card hello1"><b class="h1">모여봄은 이렇게 써요</b><p class="s mt8">만 14세 이상 청소년이 동물 이름표로 이야기하고, 같이 공부하는 곳이에요.</p></section>
    <ol class="hsteps">${[
    ['eye', '먼저 둘러봐요', '가입하지 않아도 첫 화면 · 주제 · 모임 · 에듀 강의를 읽을 수 있어요.', '#/feed', '첫 화면 보기'],
    ['id-card', '가입하면 이름표를 받아요', '실명은 잠가 두고, 다른 사람에게는 동물 이름표만 보여요. 이메일 · 전화번호는 받지 않아요.', S.me ? '' : '#/signup', '가입하기'],
    ['message-circle', '오늘의 질문에 한 줄', '날마다 바뀌는 질문에 한 줄로 답해요. 글쓰기가 어색할 때 좋은 첫걸음이에요.', '#/answers', '오늘의 질문'],
    ['timer', '공부방에서 타이머를 켜요', '공부 타이머 · 할 일 · D‑day · 플래너를 써요. 기록은 나만 봐요.', '#/study', '공부방'],
    ['shield-check', '불편하면 바로 알려요', '신고는 24시간 안에 봐요. 보기 싫은 사람은 안 보기로 할 수 있고, 1:1 쪽지는 없어요.', '#/rules', '이용 규칙 보기'],
  ].map(([i, t, x, h, b], k) => `<li class="card"><span class="hn tn">${k + 1}</span><div class="f1"><b class="t">${ic(i)} ${t}</b><div class="s mt4">${x}</div></div>${h ? `<a class="btn sm gh" href="${h}">${b}</a>` : ''}</li>`).join('')}</ol>
    <div class="note pk mt12">힘들 땐 혼자 견디지 않아도 돼요 · 1388 · 109 (24시간)</div>
    <div class="row mt12" style="gap:8px;flex-wrap:wrap"><a class="btn sm gh" href="#/help">${ic('circle-help')} 도움말</a><a class="btn sm gh" href="#/about">${ic('info')} 모여봄 소개</a></div>
    <div class="phone-only mt16">${docsFoot()}</div></div>` }) },

  // ── 플래너: 한 주 ──
  planner: { title: '플래너', tab: '공부방', nav: '공부방', load: async (from) => { await Promise.all([plLoad(from), loadStudy()]) }, view: () => {
    const p = S.data.pl
    const sum = p.days.reduce((m, d) => m + d.mins, 0)
    const goalW = p.goalWeek || p.goal * 7
    const pct = Math.min(100, Math.round((sum / Math.max(1, goalW)) * 100))
    const max = Math.max(60, p.goal, ...p.days.map((d) => d.mins))
    const cur = p.days.some((d) => d.day === p.today)
    const addDay = S.form.plday && S.form.plday >= p.today ? S.form.plday : p.today
    const day = (d) => {
      const past = d.day < p.today
      const done = d.todos.filter((x) => x.done).length
      return `<section class="pld${d.day === p.today ? ' now' : ''}${past ? ' past' : ''}"><header><b>${wdOf(d.day)}</b><span class="tn">${md2(d.day)}</span>${d.day === p.today ? '<em>오늘</em>' : ''}<span class="sp xs tn">${d.todos.length ? `${done} / ${d.todos.length}` : ''}</span></header>
        <div class="plm" title="공부 ${hm(d.mins)}"><i style="width:${Math.min(100, (d.mins / max) * 100).toFixed(1)}%"></i><span class="tn">${d.mins ? hm(d.mins) : past || d.day === p.today ? '0분' : ''}</span></div>
        ${d.ddays.map((x) => `<div class="plx pdd">${ic('flag')}<span class="ell">${esc(x.title)}</span></div>`).join('')}${d.events.map((x) => `<a class="plx ev" href="#/meet/${x.meetId}">${ic('users-round')}<span class="ell">${x.time ? `${esc(x.time)} ` : ''}${esc(x.title)}</span></a>`).join('')}
        ${d.todos.map((t) => `<div class="td${t.done ? ' on' : ''}"><a class="ck" data-act="plToggle" data-v="${t.id}" role="checkbox" aria-checked="${!!t.done}" aria-label="${esc(t.text)}">${t.done ? ic('check') : ''}</a><span class="f1">${t.done ? `<s>${esc(t.text)}</s>` : esc(t.text)}${subjDot(t.subject)}</span>${!t.done && d.day <= p.today ? `<a class="xs mv" data-act="plMove" data-v="${t.id}" title="내일로 미루기" aria-label="내일로 미루기">${ic('arrow-right')}</a>` : ''}<a class="xs" data-act="plDel" data-v="${t.id}" aria-label="지우기">${ic('x')}</a></div>`).join('') || (past ? '' : '<div class="xs none">할 일 없음</div>')}</section>`
    }
    return { wide: true, html: `<div class="pad plpad">
      ${top('플래너', '#/study', LOCK())}
      <div class="plhead"><div class="mnav"><a class="ibtn" href="#/planner/${p.prev}" aria-label="앞 주">${ic('chevron-left')}</a><b class="tn">${md2(p.days[0].day)} ~ ${md2(p.days[6].day)}</b><a class="ibtn" href="#/planner/${p.next}" aria-label="다음 주">${ic('chevron-right')}</a></div>${cur ? '' : '<a class="btn sm gh" href="#/planner">이번 주</a>'}<span class="sp"></span><a class="plgoal" data-sheet="goal" role="button" aria-label="공부 목표 바꾸기"><span class="xs">이 주 공부 <b class="tn">${hm(sum)}</b> / ${hm(goalW)}</span><span class="tgb2"><i style="width:${pct}%"></i></span></a></div>
      <div class="card pladd"><input class="in" type="date" data-bind="form.plday" value="${esc(addDay)}" min="${p.today}" aria-label="날짜"><select class="in" data-bind="form.plsubj" aria-label="과목"><option value="">과목 없음</option>${Object.keys(SUBJ).map((s) => `<option${S.form.plsubj === s ? ' selected' : ''}>${s}</option>`).join('')}</select><input class="in f1" data-bind="form.pltext" value="${esc(S.form.pltext || '')}" maxlength="40" placeholder="할 일 · 예: 수학 문제집 30쪽" aria-label="할 일" data-enter="plAdd"><button class="btn" data-act="plAdd">${ic('plus')} 더하기</button></div>
      <div class="plweek">${p.days.map(day).join('')}</div>
      ${subjLegend()}
      <div class="xs mt8">오늘부터 60일 뒤까지 미리 적어 둘 수 있어요 · 날마다 20개까지 · 지난 날의 할 일은 1년 뒤 지워요</div></div>` }
  } },
  // ── 시험 기간: D‑day 마다 시험 범위 ──
  exam: { title: '시험 기간', tab: '공부방', nav: '공부방', load: async () => { const [e] = await Promise.all([api('/api/exam'), loadStudy()]); S.data.exam = e }, view: () => {
    const e = S.data.exam
    const st = S.data.study
    const first = e.ddays[0]
    const card = (d) => {
      const done = d.items.filter((x) => x.done).length
      const pct = d.items.length ? Math.round((done / d.items.length) * 100) : 0
      const groups = [...new Set(d.items.map((x) => x.subject || ''))]
      return `<section class="card exc"><div class="row"><b class="exd tn">${d.left ? `D-${d.left}` : 'D‑day'}</b><div class="f1"><b class="h3">${esc(d.title)}</b><div class="xs">${esc(dayLabel(d.day))}</div></div><a class="btn sm" data-sheet="examAdd" data-v="${d.id}">${ic('plus')} 범위 더하기</a></div>
        ${d.items.length ? `<div class="exp"><span class="tgb2"><i style="width:${pct}%"></i></span><span class="xs tn">${done} / ${d.items.length} · ${pct}%</span></div>${groups.map((g) => `<div class="exg">${g ? `<div class="exs">${subjDot(g)}</div>` : ''}${d.items.filter((x) => (x.subject || '') === g).map((x) => `<div class="td${x.done ? ' on' : ''}"><a class="ck" data-act="exToggle" data-v="${x.id}" role="checkbox" aria-checked="${!!x.done}" aria-label="${esc(x.text)}">${x.done ? ic('check') : ''}</a><span class="f1">${x.done ? `<s>${esc(x.text)}</s>` : esc(x.text)}</span><a class="xs" data-act="exDel" data-v="${x.id}" aria-label="지우기">${ic('x')}</a></div>`).join('')}</div>`).join('')}` : '<div class="xs mt8">시험 범위를 적어 두고 끝낸 것부터 지워 가요 · 예: 수학 2단원 · 영어 본문 3과</div>'}</section>`
    }
    return { html: `<div class="pad">
      ${top('시험 기간', '#/study', LOCK())}
      ${first ? `<div class="exhero"><div><span class="xs">가장 가까운 시험</span><b class="tn">${first.left ? `D-${first.left}` : 'D‑day'}</b><span class="t ell">${esc(first.title)}</span></div><div><span class="xs">오늘 공부</span><b class="tn" data-tick="today">${clock(todaySec())}</b><span class="t">목표 ${hm(st.goal)}</span></div></div>
      <div class="row exact" style="gap:8px;flex-wrap:wrap">${st.active ? `<a class="btn f1" href="#/room/${encodeURIComponent(st.active.room)}">${ic('door-open')} 공부방으로 돌아가기</a>` : `<button class="btn f1" data-act="startStudy" data-v="exam">${ic('play')} 시험 대비 방에서 ${esc(S.subject)} 시작</button>`}<a class="btn gh" href="#/planner">${ic('calendar-range')} 플래너</a><a class="btn gh" data-sheet="ddayAdd">${ic('plus')} D‑day</a></div>
      ${e.ddays.map(card).join('')}` : emptyBox('clipboard-check', '다가오는 시험이 없어요', '시험 날짜를 D‑day 로 만들면 시험 범위를 적고 하나씩 지워 갈 수 있어요', `<a class="btn mt16" data-sheet="ddayAdd">${ic('plus')} D‑day 만들기</a>`)}
      <div class="xs mt12">시험 범위는 D‑day 하나에 40개까지 · D‑day 를 지우면 범위도 함께 지워져요</div></div>`,
      cards: `<div class="wg"><h3>${ic('clipboard-check')} 시험 기간은</h3><div class="t" style="line-height:1.9">${ic('check')} D‑day 마다 시험 범위를 적어요<br>${ic('check')} 끝낸 범위는 눌러서 지워요<br>${ic('check')} 나만 봐요 · 운영진도 못 봐요</div></div>` }
  } },
  // ── 과목별 통계: 한 달 ──
  stats: { title: '과목별 통계', tab: '공부방', nav: '공부방', load: async (ym) => { S.data.sst = await api(`/api/study/stats${ym ? `?ym=${encodeURIComponent(ym)}` : ''}`) }, view: () => {
    const d = S.data.sst
    const avg = d.studied ? d.total / d.studied : 0
    const maxDay = Math.max(1, ...d.days.map((x) => x || 0))
    const WD = ['월', '화', '수', '목', '금', '토', '일']
    return { wide: true, html: `<div class="pad stpad">
      ${top('과목별 통계', '#/study', LOCK())}
      ${mnav('stats', d)}
      <div class="kv4">${[[hm(d.total), '이달 공부'], [`${d.studied}일`, '공부한 날'], [hm(avg), '공부한 날 평균'], [d.best ? hm(d.best.mins) : '—', d.best ? `가장 오래 · ${md2(d.best.day)}` : '가장 오래 한 날']].map(([v, t]) => `<div><b class="tn">${esc(v)}</b><span>${esc(t)}</span></div>`).join('')}</div>
      ${d.total ? `<div class="stgrid">
        <section class="card"><b class="h3">과목 비중</b><div class="share" role="img" aria-label="${esc(d.bySubject.map(([s, m]) => `${s} ${Math.round((m / d.total) * 100)}%`).join(', '))}">${d.bySubject.map(([s, m]) => `<i style="flex:${m};background:${SUBJ[s] || SUBJ.기타}" title="${esc(s)} ${hm(m)}"></i>`).join('')}</div>${d.bySubject.map(([s, m]) => `<div class="shr"><i style="background:${SUBJ[s] || SUBJ.기타}"></i><span class="f1">${esc(s)}</span><b class="tn">${hm(m)}</b><em class="tn">${Math.round((m / d.total) * 100)}%</em></div>`).join('')}</section>
        <section class="card"><b class="h3">요일마다</b>${cols(d.weekdays, WD, hm, '#4F86F0')}<div class="colx">${WD.map((x) => `<span>${x}</span>`).join('')}</div><b class="h3 mt16" style="display:block">지난 여섯 달</b>${cols(d.trend.map((x) => x.total), d.trend.map((x) => `${Number(x.ym.slice(5))}월`), hm, '#3FAF6E')}<div class="colx">${d.trend.map((x) => `<span>${Number(x.ym.slice(5))}월</span>`).join('')}</div></section>
        <section class="card stcal"><b class="h3">날마다</b>${calGrid(d.first, d.days.length, (n) => { const m = d.days[n - 1]; return `<span class="${m ? 'on' : ''}${m === null ? ' fut' : ''}" style="${m ? `--a:${(0.18 + 0.82 * (m / maxDay)).toFixed(2)}` : ''}" title="${n}일 · ${m ? hm(m) : '기록 없음'}"><b class="tn">${n}</b>${m ? `<em class="tn" aria-hidden="true">${hm2(m)}</em><span class="sr1">${hm(m)}</span>` : ''}</span>` })}<div class="xs mt8">진할수록 오래 한 날이에요 · 2:30 = 2시간 30분 · 하루 목표 ${hm(d.goal)}</div></section></div>
      <div class="lbl2">과목 색</div>${subjLegend()}` : emptyBox('chart-pie', `${ymLabel(d.ym)}에는 공부 기록이 없어요`, '공부 타이머를 켜면 과목마다 시간이 쌓여요', `<a class="btn mt16" href="#/study">${ic('timer')} 공부방으로</a>`)}
      </div>` }
  } },
  // ── 내 댓글 ──
  mycomments: { title: '내 댓글', tab: '나', nav: '나', load: async () => { S.data.myc = await api('/api/me/comments') }, view: () => {
    const d = S.data.myc
    return { html: `<div class="pad">
      ${top('내 댓글', '#/me', `<span class="xs tn">${d.total}개</span>`)}
      ${d.list.length ? d.list.map((c) => `<a class="card myc${c.hidden ? ' hid' : ''}" ${c.post ? `href="#/post/${c.post.id}"` : ''}><div class="xs row">${c.post ? `<span class="ell f1">${esc(c.post.topic)} · ${esc(c.post.title)}</span>` : '<span class="f1">지워졌거나 지금은 볼 수 없는 글</span>'}<span class="tn">${when(c.createdAt)}</span></div><div class="t mt4">${esc(c.body)}</div>${c.hidden ? `<div class="xs mt4">${ic('eye-off')} 운영진이 숨긴 댓글이에요</div>` : ''}</a>`).join('') : emptyBox('message-square-text', '아직 단 댓글이 없어요', '마음에 드는 이야기에 한마디 남겨 봐요', `<a class="btn mt16" href="#/feed">${ic('house')} 이야기 보러 가기</a>`)}
      ${d.next ? '<button class="btn wide gh mt8" data-act="mycMore">더 보기</button>' : ''}</div>`,
      cards: `<div class="wg"><h3>${ic('message-square-text')} 내 댓글은</h3><div class="t" style="line-height:1.9">${ic('check')} 나만 모아 봐요<br>${ic('check')} 누르면 그 글로 가요<br>${ic('check')} 고치기 · 지우기는 글에서 해요</div></div>` }
  } },
  // ── 내가 답한 오늘의 질문: 달력 ──
  myanswers: { title: '내 답 달력', tab: '나', nav: '나', load: async (ym) => { S.data.mya = await api(`/api/me/answers${ym ? `?ym=${encodeURIComponent(ym)}` : ''}`) }, view: () => {
    const d = S.data.mya
    const by = Object.fromEntries(d.list.map((a) => [Number(a.day.slice(8)), a]))
    return { html: `<div class="pad">
      ${top('내 답 달력', '#/me', LOCK())}
      <div class="kv4 k3">${[[`${d.total}개`, '모두 답한 수'], [`${d.streak}일`, '지금 연속'], [`${d.best}일`, '가장 길게']].map(([v, t]) => `<div><b class="tn">${v}</b><span>${t}</span></div>`).join('')}</div>
      ${mnav('myanswers', d)}
      <div class="card">${calGrid(d.first, d.count, (n) => { const day = `${d.ym}-${String(n).padStart(2, '0')}`; return `<span class="${by[n] ? 'on ans' : ''}${day > d.today ? ' fut' : ''}${day === d.today ? ' tod' : ''}" title="${n}일${by[n] ? ` · ${esc(by[n].body)}` : ''}"><b class="tn">${n}</b>${by[n] ? ic('check') : ''}</span>` })}</div>
      ${d.list.length ? `<div class="lbl2">${ymLabel(d.ym)}에 답한 것 <span class="xs">${d.list.length}개</span></div>${[...d.list].reverse().map((a) => `<div class="card mya"><div class="xs row"><span class="f1">${esc(dayLabel(a.day))}</span>${a.hidden ? '<span>숨겨짐</span>' : ''}</div><div class="s mt4">${esc(a.question)}</div><b class="t">${esc(a.body)}</b></div>`).join('')}` : `<div class="xs mt12 c">${ymLabel(d.ym)}에는 답한 날이 없어요</div>`}
      ${d.ym === d.today.slice(0, 7) && !by[Number(d.today.slice(8))] ? `<a class="btn wide mt12" href="#/answers">${ic('message-circle')} 오늘의 질문 답하러 가기</a>` : ''}</div>`,
      cards: `<div class="wg"><h3>${ic('calendar-heart')} 답 달력은</h3><div class="t" style="line-height:1.9">${ic('check')} 답한 날에 표시가 남아요<br>${ic('check')} 달력은 나만 봐요<br>${ic('check')} 답은 그날 오늘의 질문에서 모두가 봐요</div></div>` }
  } },
  // ── 내 일정: 내 모임 일정 + D‑day ──
  calendar: { title: '내 일정', tab: '나', nav: '나', load: async (ym) => { S.data.cal = await api(`/api/me/events${ym ? `?ym=${encodeURIComponent(ym)}` : ''}`) }, view: () => {
    const d = S.data.cal
    const all = [...d.events.map((e) => ({ ...e, k: 'ev' })), ...d.ddays.map((x) => ({ ...x, k: 'dd' }))].sort((a, b) => (a.day + (a.time || '')).localeCompare(b.day + (b.time || '')))
    const byDay = {}
    for (const e of all) (byDay[Number(e.day.slice(8))] ||= []).push(e)
    return { html: `<div class="pad">
      ${top('내 일정', '#/me', LOCK())}
      ${mnav('calendar', d)}
      <div class="card">${calGrid(d.first, d.count, (n) => { const day = `${d.ym}-${String(n).padStart(2, '0')}`; const L = byDay[n] || []; return `<span class="${L.length ? 'on' : ''}${day === d.today ? ' tod' : ''}${day < d.today ? ' fut' : ''}" title="${n}일${L.length ? ` · ${esc(L.map((x) => x.title).join(', '))}` : ''}"><b class="tn">${n}</b>${L.length ? `<span class="evdots">${L.slice(0, 3).map((x) => `<i class="k-${x.k}"></i>`).join('')}</span>` : ''}</span>` })}<div class="slg mt8"><span><i style="background:#2F9A5E"></i>모임 일정</span><span><i style="background:#C2306A"></i>D‑day</span></div></div>
      ${all.length ? `<div class="lbl2">${ymLabel(d.ym)} 일정 <span class="xs">${all.length}개</span></div>${all.map((e) => `<a class="li evl${e.day < d.today ? ' old' : ''}" ${e.k === 'ev' ? `href="#/meet/${e.meetId}"` : 'href="#/exam"'}><span class="evd"><b class="tn">${Number(e.day.slice(8))}</b><em>${wdOf(e.day)}</em></span><span class="f1 t">${esc(e.title)}<div class="xs">${e.k === 'ev' ? `${esc(e.meet)}${e.time ? ` · ${esc(e.time)}` : ''}` : 'D‑day'}</div></span>${ic(e.k === 'ev' ? 'users-round' : 'flag')}</a>`).join('')}` : emptyBox('calendar-days', `${ymLabel(d.ym)}에는 일정이 없어요`, d.meets ? '모임 대표 · 부대표가 일정을 올리면 여기에 모여요' : '모임에 들어가면 모임 일정이 여기에 모여요', `<a class="btn mt16" href="#/meets">${ic('users-round')} 모임 둘러보기</a>`)}</div>`,
      cards: `<div class="wg"><h3>${ic('calendar-days')} 내 일정은</h3><div class="t" style="line-height:1.9">${ic('check')} 내가 들어간 모임의 일정<br>${ic('check')} 내 D‑day<br>${ic('check')} 할 일은 플래너에서 봐요</div><a class="btn sm gh wide mt8" href="#/planner">플래너 열기</a></div>` }
  } },
  // ── 내 신고: 처리 현황 ──
  myreports: { title: '내 신고', tab: '나', nav: '나', load: async () => { S.data.myr = await api('/api/me/reports') }, view: () => {
    const L = S.data.myr.list
    const ST = { open: ['살펴보는 중', 'y'], hidden: ['숨겼어요', 'g'], kept: ['그대로 두기로 했어요', ''], gone: ['지워졌어요', ''] }
    return { html: `<div class="pad">
      ${top('내 신고', '#/me', LOCK())}
      <div class="note bl mb8">누가 신고했는지는 쓴 사람에게 알리지 않아요 · 운영진이 24시간 안에 봐요</div>
      ${L.length ? L.map((r) => `<div class="card myr"><div class="row">${PILL(ST[r.state][0], ST[r.state][1])}<b class="t f1">${esc(r.kind)} 신고</b><span class="xs tn">${when(r.createdAt)}</span></div><div class="s mt4">${esc(r.reason)}</div><div class="xs mt4">${r.state === 'open' ? '운영진이 확인하면 알림으로 알려 줘요' : r.state === 'hidden' ? `운영진이 숨겼어요 · ${when(r.handledAt)}` : r.state === 'gone' ? `쓴 사람이 지워서 더는 보이지 않아요 · ${when(r.handledAt)}` : `이용 규칙에 어긋나지 않는다고 봤어요 · ${when(r.handledAt)} · 보기 싫으면 안 보기로 할 수 있어요`}</div>${r.link ? `<a class="xs lnk" href="${esc(r.link)}">신고한 글 보기</a>` : ''}</div>`).join('') : emptyBox('shield-question', '신고한 것이 없어요', '불편한 글이나 댓글은 메뉴(···)에서 신고할 수 있어요')}
      <div class="xs mt12">신고 기록은 처리한 뒤에도 한동안 남았다가 지워져요</div></div>`,
      cards: `<div class="wg"><h3>${ic('shield-check')} 신고는</h3><div class="t" style="line-height:1.9">${ic('check')} 위험해 보이는 글부터 먼저 봐요<br>${ic('check')} 결과는 알림으로도 와요<br>${ic('check')} 급하면 1388 · 109</div></div>` }
  } },
  // ── 한 달 돌아보기 ──
  month: { title: '한 달 돌아보기', tab: '나', nav: '나', load: async (ym) => { S.data.mon = await api(`/api/me/month${ym ? `?ym=${encodeURIComponent(ym)}` : ''}`) }, view: () => {
    const d = S.data.mon
    const s = d.study
    const diff = s.before === null ? null : s.total - s.before
    const maxDay = Math.max(1, ...s.days.map((x) => x || 0))
    const moods = Object.entries(d.refl.moods).sort((a, b) => b[1] - a[1])
    const quiet = !s.total && !d.posts && !d.comments && !d.answers && !d.refl.count
    return { html: `<div class="pad">
      ${top('한 달 돌아보기', '#/me', LOCK())}
      ${mnav('month', d)}
      ${quiet ? emptyBox('book-heart', `${ymLabel(d.ym)}은 조용했어요`, '공부 타이머 · 오늘의 질문 · 하루 끝 한 줄을 쓰면 여기에 모여요') : `<section class="card monh"><span class="xs">${ymLabel(d.ym)}${d.done ? '' : ' · 아직 지나는 중'}</span><b class="h1 tn">${hm(s.total)}</b><span class="t">${s.studied}일 공부했어요${diff === null ? '' : diff === 0 ? ' · 지난달과 같아요' : ` · 지난달보다 ${hm(Math.abs(diff))} ${diff > 0 ? '더' : '덜'}`}</span>
        <div class="mond" role="img" aria-label="날마다 공부한 시간">${s.days.map((m, i) => `<i class="${m === null ? 'fut' : ''}" style="${m ? `height:${Math.max(8, (m / maxDay) * 100).toFixed(0)}%` : ''}" title="${i + 1}일 · ${m ? hm(m) : '기록 없음'}"></i>`).join('')}</div></section>
      <div class="kv4">${[[d.answers, '오늘의 질문 답'], [d.posts, '쓴 이야기'], [d.comments, '단 댓글'], [`${d.todos.done} / ${d.todos.n}`, '끝낸 할 일']].map(([v, t]) => `<div><b class="tn">${v}</b><span>${t}</span></div>`).join('')}</div>
      ${s.top.length ? `<section class="card"><b class="h3">많이 한 과목</b>${hbars(s.top.map(([x, m]) => [x, m, SUBJ[x] || SUBJ.기타]), hm)}${s.best ? `<div class="xs mt8">가장 오래 한 날은 ${md2(s.best.day)} · ${hm(s.best.mins)}</div>` : ''}</section>` : ''}
      ${d.refl.count ? `<section class="card"><b class="h3">하루 끝 한 줄 <span class="xs tn">${d.refl.count}번</span></b>${moods.length ? `<div class="chips wrap mt8" style="margin-bottom:0">${moods.map(([m, c]) => `<span class="chip">${esc(m)} ${c}</span>`).join('')}</div>` : ''}${d.refl.last.map((r) => `<div class="s mt8">${md2(r.day)} · ${esc(r.text)}</div>`).join('')}</section>` : ''}`}
      <div class="row mt12" style="gap:8px;flex-wrap:wrap"><a class="btn sm gh" href="#/stats/${d.ym}">${ic('chart-pie')} 과목별 통계</a><a class="btn sm gh" href="#/myanswers/${d.ym}">${ic('calendar-heart')} 내 답 달력</a></div></div>`,
      cards: `<div class="wg"><h3>${ic('book-heart')} 돌아보기는</h3><div class="t" style="line-height:1.9">${ic('check')} 한 달을 한 장으로 모아요<br>${ic('check')} 나만 봐요<br>${ic('check')} 다른 사람과 견주지 않아요</div></div>` }
  } },

  // ── 에듀: 강의 로드맵 · 강의 노트 모음 · 오답 다시 풀기 ──
  roadmap: { title: '강의 로드맵', nav: '에듀', load: async () => { S.data.edu = await api('/api/edu') }, view: () => {
    const cs = S.data.edu.courses
    const ids = new Set(cs.map((c) => c.id))
    const kids = (id) => cs.filter((c) => c.prevId === id)
    const node = (c, depth) => {
      const p = eduProg(c)
      return `<div class="rmn" style="--d:${Math.min(depth, 3)}">${depth ? `<span class="rma">${ic('corner-down-right')}</span>` : ''}<a class="card rmc" href="#/course/${c.id}"><span class="esq" style="background:${CC[c.subject] || CC.기타}">${esc(String(c.subject).slice(0, 2))}</span><span class="f1"><b class="t ell">${esc(c.title)}</b><span class="xs">${esc(c.level)} · ${c.lessons.length}강 · ${p.mins}분${p.read ? ` · ${p.pct}% 들음` : ''}</span></span>${p.pct === 100 ? PILL('완주', 'g') : p.read ? PILL('듣는 중', 'b') : ''}</a></div>${depth < 8 ? kids(c.id).map((k) => node(k, depth + 1)).join('') : ''}`
    }
    const roots = cs.filter((c) => !c.prevId || !ids.has(c.prevId))
    const subjects = [...new Set(roots.map((c) => c.subject))]
    return { html: `<div class="pad">
      ${top('강의 로드맵', '#/edu')}
      <p class="s">먼저 들으면 좋은 강의에서 이어 듣는 강의로 내려가요. 강의자가 정한 차례예요.</p>
      ${cs.length ? subjects.map((s) => `<div class="lbl2">${esc(s)}</div>${roots.filter((c) => c.subject === s).map((c) => node(c, 0)).join('')}`).join('') : emptyBox('route', '아직 강의가 없어요', '강의가 올라오면 무엇부터 들으면 좋은지 차례를 그려 줘요')}
      </div>`,
      cards: `<div class="wg"><h3>${ic('route')} 로드맵은</h3><div class="t" style="line-height:1.9">${ic('check')} 강의마다 정해 둔 '먼저 들을 강의'를 이어서 보여 줘요<br>${ic('check')} 들은 만큼은 이 기기에만 남아요</div></div>` }
  } },
  lnotes: { title: '강의 노트', nav: '에듀', load: async () => { S.data.edu = await api('/api/edu').catch(() => ({ courses: [] })) }, view: () => {
    const cs = S.data.edu.courses
    const notes = []
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)
      const m = /^mb-memo-(\d+)$/.exec(k || '')
      const v = m ? lsGet(k) : ''
      if (m && v?.trim()) notes.push({ id: Number(m[1]), text: v, course: cs.find((c) => c.id === Number(m[1])) })
    }
    return { html: `<div class="pad">
      ${top('강의 노트', '#/edu', `<span class="xs">${notes.length}개 · 이 기기에만 남아요</span>`)}
      ${notes.length ? `${notes.map((n) => `<section class="card lnote" style="--cc:${CC[n.course?.subject] || CC.기타}"><div class="row"><b class="h3 f1 ell">${esc(n.course?.title || '지금은 볼 수 없는 강의')}</b>${n.course ? `<a class="btn sm gh" href="#/course/${n.course.id}">강의로</a>` : ''}<a class="ibtn sm" data-act="lnDel" data-v="${n.id}" aria-label="이 노트 지우기" title="지우기">${ic('trash-2')}</a></div><p class="t mt8 lnt">${nl(n.text)}</p></section>`).join('')}<button class="btn gh wide mt8" data-act="lnSave">${ic('download')} 노트를 파일 하나로 저장</button>` : emptyBox('notebook-text', '적어 둔 노트가 없어요', '강의를 읽으면서 옆의 필기 칸에 적으면 여기에 모여요', `<a class="btn mt16" href="#/edu">${ic('book-open')} 강의 보러 가기</a>`)}
      </div>`,
      cards: `<div class="wg"><h3>${ic('notebook-text')} 강의 노트는</h3><div class="t" style="line-height:1.9">${ic('check')} 강의마다 하나씩 적어요<br>${ic('check')} 이 기기에만 남고 서버로 가지 않아요<br>${ic('check')} 파일로 받아 둘 수 있어요</div></div>` }
  } },
  wrongtest: { title: '오답 다시 풀기', nav: '에듀', view: () => {
    const Wn = LS.get('mb-wrong', {})
    const t = S.wt
    if (!t) {
      const n = Object.keys(Wn).length
      return { html: `<div class="pad">${top('오답 다시 풀기', '#/wrongs')}${n ? `<section class="card c wt0"><div class="circ">${ic('shuffle')}</div><b class="h2 mt12" style="display:block">틀린 문제 ${n}개 가운데 ${Math.min(10, n)}문제</b><p class="s mt4">아무 차례로 섞어서 내요. 맞히면 오답 노트에서 빠져요.</p><button class="btn mt16" data-act="wtStart">${ic('play')} 시작하기</button></section>` : emptyBox('notebook-pen', '다시 풀 문제가 없어요', '강의 확인 문제를 틀리면 오답 노트에 모여요', `<a class="btn mt16" href="#/edu">${ic('book-open')} 강의 들으러 가기</a>`)}</div>` }
    }
    if (t.i >= t.keys.length) {
      return { html: `<div class="pad">${top('오답 다시 풀기', '#/wrongs')}<section class="card c wt0"><div class="circ ok">${ic('party-popper')}</div><b class="h2 mt12" style="display:block">${t.keys.length}문제 가운데 ${t.right}문제 맞혔어요</b><p class="s mt4">${t.right === t.keys.length ? '모두 맞혔어요 · 오답 노트에서 뺐어요' : `틀린 ${t.keys.length - t.right}문제는 오답 노트에 그대로 있어요`}</p><div class="row mt16" style="justify-content:center;gap:8px"><a class="btn gh" href="#/wrongs">오답 노트로</a>${Object.keys(Wn).length ? `<button class="btn" data-act="wtStart">${ic('shuffle')} 한 번 더</button>` : ''}</div></section></div>` }
    }
    const key = t.keys[t.i]
    const w = t.items[key]
    const got = t.pick
    return { html: `<div class="pad">${top('오답 다시 풀기', '#/wrongs', `<span class="xs tn">${t.i + 1} / ${t.keys.length}</span>`)}
      <div class="wtbar"><i style="width:${(t.i / t.keys.length) * 100}%"></i></div>
      <section class="card wrong" style="--cc:${CC[w.subject] || CC.기타}"><div class="xs ell">${esc(w.course)} · ${esc(w.lesson)}</div><div class="t mt8">${md(w.q)}</div>${w.options.map((o, k) => `<a class="opt${got !== undefined && k === w.answer ? ' ok' : ''}${got === k && k !== w.answer ? ' no' : ''}" ${got === undefined ? `data-act="wtPick" data-v="${k}"` : ''} role="button">${esc(o)}</a>`).join('')}${got !== undefined ? `<div class="note ${got === w.answer ? 'gr' : 'pk'} mt8">${got === w.answer ? '맞혔어요' : '아쉬워요'}${w.why ? ` · ${esc(w.why)}` : ''}</div><button class="btn wide mt8" data-act="wtNext">${t.i + 1 < t.keys.length ? '다음 문제' : '결과 보기'}</button>` : ''}</section></div>` }
  } },
  // ── 초대 코드 QR 인쇄 (동아리 게시판에 붙이는 한 장) ──
  qr: { title: '초대 코드 인쇄', nav: '모임', view: (kind, code, name, id) => {
    const url = kind === 'meet' && id ? `${location.origin}/meet/${id}` : `${location.origin}/#/settings` // 모임은 # 없는 주소라 찍어서 보낸 링크에 모임 미리보기가 떠요
    return { wide: true, html: `<div class="pad qrpad">
      ${top('초대 코드 인쇄', '', `<button class="btn sm" data-act="print">${ic('printer')} 인쇄</button>`)}
      <section class="card qrsheet"><span class="logo">모여봄</span><b class="h1 mt8">${esc(name || '')}</b><p class="s mt4">${kind === 'meet' ? '모임에 들어오는 초대 코드예요' : '이름표 옆에 소속을 붙이는 초대 코드예요'}</p>
        <div class="qrbox">${qrSvg(url, '모여봄으로 가는 QR 코드')}</div>
        <b class="qrcode tn">${esc(code || '')}</b>
        <ol class="s">${(kind === 'meet' ? ['QR 을 찍어 모여봄의 모임 쪽을 열어요', '가입하거나 로그인해요 (만 14세 이상)', '초대 코드 칸에 위 코드를 넣어요'] : ['QR 을 찍어 모여봄을 열고 로그인해요', '나 → 설정 → 소속으로 가요', '초대 코드 칸에 위 코드를 넣어요']).map((x) => `<li>${x}</li>`).join('')}</ol>
        <div class="xs">${esc(location.host)} · 코드는 아는 사람에게만 알려 주세요</div></section>
      <div class="xs mt8 noprint">인쇄하면 이 종이만 나와요 · 코드를 새로 만들면 예전 코드는 못 쓰게 돼요</div></div>` }
  } },
}

// ── 운영실: 더 많은 정보 ──
const ALABEL = { notice: '공지 걸기', 'notice-off': '공지 내리기', season: '시즌 정함', 'season-off': '시즌 끝냄', hide: '숨기기', restore: '다시 보이기', dismiss: '문제 없음', warn: '경고', backup: '백업', docs: '문서 주소 바꿈', 'org-new': '소속 만들기' } // 기록 화면에 이름이 없는 것만
export const mb = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)}MB` : `${Math.round(b / 1024)}KB`)
const miniChart = (title, key, s, color, fmt = (v) => v) => {
  const vals = s.map((x) => x[key])
  return `<div class="minic"><div class="row"><b>${title}</b><span class="sp xs tn">합 ${esc(fmt(vals.reduce((a, b) => a + b, 0)))} · 오늘 ${esc(fmt(vals.at(-1)))}</span></div>${cols(vals, s.map((x) => md2(x.day)), fmt, color)}</div>`
}
const ovLoad = async (days) => {
  S.data.ov = await api(`/api/admin/overview${days ? `?days=${days}` : ''}`)
}
Object.assign(SCREENS, {
  admin: { title: '대시보드', layout: 'admin', nav: '대시보드', load: async () => { await Promise.all([loadSummary(), ovLoad(), api('/api/admin/live').then((x) => { S.data.live = x }, () => {})]) }, view: () => {
    const s = S.data.sum
    const k = s.kpi
    const o = S.data.ov
    // 서버 상태: 비상 스위치를 켜 둔 채 잊지 않게 · 최근 5분 서버 오류 · 느려짐 (실시간 현황으로)
    const lv = S.data.live
    const hhmm = (t) => new Date(t).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' })
    const health = lv ? [
      ...['write', 'signup'].filter((x) => lv.pause?.[x]).map((x) => `<a class="li" href="#/admin/live">${PILL('비상 스위치', 'r')}<span class="f1 t">${x === 'write' ? '글쓰기' : '가입'}를 멈춰 둔 중 · ${hhmm(lv.pause[x].until)}까지</span>${ic('chevron-right')}</a>`),
      lv.codes?.['5xx'] ? `<a class="li" href="#/admin/live">${PILL(`서버 오류 ${lv.codes['5xx']}`, 'r')}<span class="f1 t">최근 5분 · 어느 길인지 실시간 현황에서 봐요</span>${ic('chevron-right')}</a>` : '',
      lv.p95 > 1000 ? `<a class="li" href="#/admin/live">${PILL('느려요', 'y')}<span class="f1 t">응답 95%가 ${(lv.p95 / 1000).toFixed(1)}초 · 최근 5분</span>${ic('chevron-right')}</a>` : '',
    ] : []
    const todo = [
      ...health,
      ...s.messages.map((m) => `<a class="li" href="#/admin/messages">${PILL('운영진에게만', 'r')}<span class="f1 t ell">${esc(m.title)}</span><span class="xs">${when(m.createdAt)}</span></a>`),
      ...s.flagged.map((p) => `<div class="li">${PILL('힘든 낱말', 'r')}<a class="f1 t ell" href="#/admin/target/post/${p.id}">${esc(p.title)}</a><a class="btn sm gh" data-act="aFlagOk" data-v="${p.id}">살펴봤어요</a></div>`),
      k.appeals ? `<a class="li" href="#/admin/appeals">${PILL(`요청 ${k.appeals}`, 'y')}<span class="f1 t">다시 봐 달라는 요청</span>${ic('chevron-right')}</a>` : '',
      k.eduWait ? `<a class="li" href="#/admin/edu">${PILL(`강의자 신청 ${k.eduWait}`, 'y')}<span class="f1 t">확인할 강의자 신청</span>${ic('chevron-right')}</a>` : '',
      k.meetsWait ? `<a class="li" href="#/admin/meets">${PILL(`모임 ${k.meetsWait}`, 'y')}<span class="f1 t">잠긴 모임 · 미성년자 제한 모임 만들기 신청</span>${ic('chevron-right')}</a>` : '',
      k.qsuggest ? `<a class="li" href="#/admin/questions">${PILL(`질문 제안 ${k.qsuggest}`, '')}<span class="f1 t">회원이 보낸 오늘의 질문</span>${ic('chevron-right')}</a>` : '',
      k.law ? `<a class="li" href="#/admin/law">${PILL(`수사기관 ${k.law}`, 'r')}<span class="f1 t">확인하거나 마무리할 수사기관 요청</span>${ic('chevron-right')}</a>` : '',
      k.reports ? `<a class="li" href="#/admin/reports">${PILL(`신고 ${k.reports}`, k.old ? 'r' : 'y')}<span class="f1 t">처리할 신고${k.old ? ` · 48시간 넘은 것 ${k.old}` : ''}</span>${ic('chevron-right')}</a>` : '',
    ].filter(Boolean)
    const openB = o.boards.filter((b) => b.open)
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>대시보드</h2><p class="s mt4">${esc(dayLabel(today()))} · 지금 ${k.live}명 · 공부 중 ${o.today.studying}명</p></div><a class="btn sm gh" href="#/admin/stats">${ic('chart-column')} 통계 자세히</a></div>
      <div class="kpis">${KPI('처리할 신고', k.reports, k.old ? `48시간 넘음 ${k.old}` : '24시간 안에', k.old ? 'r' : '')}${KPI('먼저 볼 것', k.risk, '위험 신고 · 운영진에게만 · 힘든 글', k.risk ? 'r' : '')}${KPI('회원', k.members, `오늘 새로 ${k.newMembers}`)}${KPI('오늘 글', k.postsToday, `댓글 ${o.today.comments}`)}${KPI('오늘의 질문 답', k.answersToday)}${KPI('쉬는 중', k.suspended)}${KPI('신고 처리 · 30일', k.handledMid === null ? '—' : `${k.handledMid}시간`, k.handled ? `가운데 값 · 48시간 안 ${k.handled48}% · ${k.handled}건` : '닫은 신고가 아직 없어요', k.handled48 !== null && k.handled48 < 80 ? 'r' : '')}</div>
      <div class="kpis k2">${KPI('오늘 들어온 회원', o.active.d1, `7일 ${o.active.d7} · 30일 ${o.active.d30}`)}${KPI('오늘 공부 시간', hm(o.today.study), `지금 공부 중 ${o.today.studying}명`)}${KPI('오늘 손님 글', o.today.guestPosts)}${KPI('오늘 채팅', o.today.chats, '공부방 · 수만 세요')}${KPI('하루 끝 한 줄', o.today.reflections, '오늘 남긴 사람 수')}${KPI('끝낸 할 일', o.today.todosDone, '오늘 · 모두 합쳐')}</div>
      <div class="agrid">
        <div class="acard"><div class="ach"><b>먼저 할 일</b></div>${todo.join('') || '<div class="xs">지금 급한 일은 없어요</div>'}</div>
        <div class="acard"><div class="ach"><b>확인 기다림</b><a class="xs lnk" href="#/admin/pending">모두</a></div>${pendingList(s.pending) || '<div class="xs">기다리는 확인이 없어요</div>'}</div>
      </div>
      <div class="ttl2">지난 ${o.span}일 흐름</div>
      <div class="agrid g4"><div class="acard">${miniChart('새 회원', 'members', o.series, '#E2487B')}</div><div class="acard">${miniChart('글', 'posts', o.series, '#4F86F0')}</div><div class="acard">${miniChart('댓글', 'comments', o.series, '#9B7BEA')}</div><div class="acard">${miniChart('공부 시간', 'study', o.series, '#3FAF6E', hm)}</div></div>
      <div class="agrid">
        <div class="acard"><div class="ach"><b>지난 7일 · #주제마다 글</b></div>${hbars(o.topics.map((t) => [t.topic, t.n, TCOLOR(t.topic)]), (v) => `${v}개`)}</div>
        <div class="acard"><div class="ach"><b>지난 7일 · 시간대마다 글 · 댓글</b><span class="xs">한국 시각</span></div>${cols(o.hours, o.hours.map((_, h) => `${h}시`), (v) => `${v}개`, '#F08A5D')}<div class="colx h24">${[0, 6, 12, 18, 23].map((h) => `<span style="left:${((h + 0.5) / 24) * 100}%">${h}시</span>`).join('')}</div></div>
      </div>
      <div class="agrid g3">
        <div class="acard"><div class="ach"><b>새로 온 회원</b><a class="xs lnk" href="#/admin/members">회원</a></div>${o.recentMembers.map((u) => `<div class="rowv">${AVU(u, 24)}<span class="f1 ell">${esc(u.name)}</span><span class="xs">${when(u.createdAt)}</span></div>`).join('') || '<div class="xs">아직 없어요</div>'}</div>
        <div class="acard"><div class="ach"><b>새 글</b></div>${o.recentPosts.map((p) => `<a class="rowv" href="#/admin/target/post/${p.id}"><span class="f1 ell">${p.hidden ? `${PILL('숨김', 'y')} ` : ''}${esc(p.title)}<div class="xs">${esc(p.topic)} · ${NAME(p.author)}</div></span><span class="xs">${when(p.createdAt)}</span></a>`).join('') || '<div class="xs">아직 없어요</div>'}</div>
        <div class="acard"><div class="ach"><b>운영 기록</b><a class="xs lnk" href="#/admin/audit">모두</a></div>${o.recentAudit.map((a) => `<div class="rowv"><span class="f1 ell">${esc(ACTION[a.action] || ALABEL[a.action] || a.action)}<div class="xs">${auditWhat(a.by, a.target)}</div></span><span class="xs">${when(a.createdAt)}</span></div>`).join('') || '<div class="xs">아직 없어요</div>'}</div>
      </div>
      <div class="agrid">
        <div class="acard"><div class="ach"><b>지금 걸려 있는 것</b></div>
          <a class="rowv" href="#/admin/questions"><span class="f1">공지</span><span class="xs">${o.notices}개 보이는 중</span>${ic('chevron-right')}</a>
          <a class="rowv" href="#/admin/boards"><span class="f1">특별 게시판</span><span class="xs">${openB.length ? openB.map((b) => `${esc(b.tag)} ${b.posts}`).join(' · ') : '열린 것 없음'}</span>${ic('chevron-right')}</a>
          <a class="rowv" href="#/admin/questions"><span class="f1">시즌</span><span class="xs">${o.season ? `${esc(o.season.name)} · ${o.season.left ? `D-${o.season.left}` : 'D‑day'} · ${Math.floor(o.season.mins / 60).toLocaleString()} / ${o.season.goal.toLocaleString()}시간` : '없음'}</span>${ic('chevron-right')}</a></div>
        <div class="acard"><div class="ach"><b>모두 합쳐</b><span class="xs">DB ${mb(o.totals.dbBytes)} · 사진 ${o.totals.media}장 ${mb(o.totals.mediaBytes)}</span></div><div class="tots">${[['이야기', o.totals.posts], ['댓글', o.totals.comments], ['질문 답', o.totals.answers], ['모임', o.totals.meets], ['강의', `${o.totals.courses} · ${o.totals.lessons}강`], ['강의자', o.totals.lecturers], ['운영진', o.totals.staff], ['숨긴 글 · 댓글', o.totals.hidden], ['떠난 회원', o.totals.left], ['영구히 막힘', o.totals.banned]].map(([t, v]) => `<div><span>${t}</span><b class="tn">${typeof v === 'number' ? v.toLocaleString() : v}</b></div>`).join('')}</div></div>
      </div>
      <div class="note bl mt12">쉬게 하기 · 영구히 막기 · 진짜 IP 보기 · 실명 보기는 다른 운영진 한 명이 확인해야 적용돼요. 모든 처리는 기록에 남아요 · 여기 숫자는 모두 합친 수이고, 누가 무엇을 했는지는 보여 주지 않아요</div></div>` }
  } },
  'admin.stats': { title: '통계', layout: 'admin', nav: '통계', load: async () => { await ovLoad(30) }, view: () => {
    const o = S.data.ov
    const s = o.series
    const obj = (x, c) => Object.entries(x).sort((a, b) => b[1] - a[1]).map(([l, v]) => [l, v, c])
    const C8 = '--cols:90px repeat(7,1fr);--colsm:70px repeat(4,1fr)'
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>통계</h2><p class="s mt4">지난 30일 · 날마다 모두 합친 수만 보여 줘요 (이름 · 아이디 · IP 없음)</p></div><a class="btn sm gh" href="/api/admin/stats.csv" download>${ic('download')} CSV · 30일</a></div>
      <div class="kpis">${KPI('회원', o.active.all)}${KPI('오늘 들어옴', o.active.d1)}${KPI('7일 안에 들어옴', o.active.d7, o.active.all ? `${Math.round((o.active.d7 / o.active.all) * 100)}%` : '')}${KPI('30일 안에 들어옴', o.active.d30, o.active.all ? `${Math.round((o.active.d30 / o.active.all) * 100)}%` : '')}${KPI('30일 글', s.reduce((m, x) => m + x.posts, 0))}${KPI('30일 공부', hm(s.reduce((m, x) => m + x.study, 0)))}</div>
      <div class="agrid"><div class="acard">${miniChart('새 회원', 'members', s, '#E2487B')}</div><div class="acard">${miniChart('글', 'posts', s, '#4F86F0')}</div><div class="acard">${miniChart('댓글', 'comments', s, '#9B7BEA')}</div><div class="acard">${miniChart('오늘의 질문 답', 'answers', s, '#E0A800')}</div><div class="acard">${miniChart('공부 시간', 'study', s, '#3FAF6E', hm)}</div><div class="acard">${miniChart('들어온 신고', 'reports', s, '#F08A5D')}</div></div>
      <div class="agrid g3">
        <div class="acard"><div class="ach"><b>나이대</b><span class="xs">지금 회원</span></div>${hbars(obj(o.ages, '#4F86F0'), (v) => `${v}명`)}</div>
        <div class="acard"><div class="ach"><b>쓰는 기기</b><span class="xs">30일 · 로그인한 기기 수</span></div>${hbars(obj(o.devices, '#2FB5A8'), (v) => `${v}대`)}</div>
        <div class="acard"><div class="ach"><b>신고 이유</b><span class="xs">30일</span></div>${hbars(o.reasons.map((r) => [r.reason, r.n, '#F08A5D']), (v) => `${v}건`)}</div>
        <div class="acard"><div class="ach"><b>#주제마다 글</b><span class="xs">7일</span></div>${hbars(o.topics.map((t) => [t.topic, t.n, TCOLOR(t.topic)]), (v) => `${v}개`)}</div>
        <div class="acard"><div class="ach"><b>말머리</b><span class="xs">7일</span></div>${hbars(o.tags.map((t) => [t.tag, t.n, '#6B7280']), (v) => `${v}개`)}</div>
        <div class="acard"><div class="ach"><b>과목마다 공부</b><span class="xs">7일 · 모두 합쳐</span></div>${hbars(o.subjects.map((x) => [x.subject, x.m, SUBJ[x.subject] || SUBJ.기타]), hm)}</div>
      </div>
      <div class="ttl2">날마다</div><div class="tbl stt"><div class="tr th" style="${C8}"><span>날짜</span><span>새 회원</span><span>글</span><span>댓글</span><span>질문 답</span><span class="hm">공부</span><span class="hm">신고</span><span class="hm">처리</span></div>${[...s].reverse().map((x) => `<div class="tr" style="${C8}"><span class="tn">${md2(x.day)} ${wdOf(x.day)}</span><span class="tn">${x.members}</span><span class="tn">${x.posts}</span><span class="tn">${x.comments}</span><span class="tn">${x.answers}</span><span class="tn hm">${hm(x.study)}</span><span class="tn hm">${x.reports}</span><span class="tn hm">${x.handled}</span></div>`).join('')}</div></div>` }
  } },
  'admin.boards': { title: '특별 게시판', layout: 'admin', nav: '특별 게시판', load: async () => { S.data.abd = await api('/api/admin/boards') }, view: () => {
    const d = S.data.abd
    const live = d.list.filter((b) => b.open || b.soon)
    const color = S.form.bcolor || d.colors[0]
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>특별 게시판</h2><p class="s mt4">시즌이나 행사 동안만 여는 #주제예요. 주제 맨 앞과 첫 화면에 따로 보이고, 닫으면 읽기만 남아요</p></div></div>
      <div class="agrid"><div class="acard"><div class="ach"><b>새로 열기</b><span class="xs">${live.length} / 4</span></div>
        <div class="lbl2" style="margin-top:0">이름</div><div class="row" style="gap:8px"><b>#</b><input class="in f1" data-bind="form.btag" value="${esc(S.form.btag || '')}" maxlength="10" placeholder="예: 기말고사 · 겨울방학 · 축제" aria-label="게시판 이름" autocapitalize="off"></div><div class="xs mt4">한글 · 영문 · 숫자 2~10자 · 띄어쓰기 없이</div>
        <div class="lbl2">설명</div><input class="in" data-bind="form.bdesc" value="${esc(S.form.bdesc || '')}" maxlength="40" placeholder="예: 시험 범위 · 공부법 · 응원 한마디" aria-label="설명">
        <div class="lbl2">색</div><div class="bcols" role="radiogroup" aria-label="색">${d.colors.map((c) => `<a class="${color === c ? 'on' : ''}" data-act="pick" data-v="form.bcolor|${c}" role="radio" aria-checked="${color === c}" aria-label="색 ${c}" style="--c:${c}"></a>`).join('')}</div>
        <div class="row mt8" style="gap:8px;flex-wrap:wrap"><label class="f1" style="min-width:150px"><span class="xs">여는 때 · 비우면 바로</span><input class="in" type="datetime-local" data-bind="form.bfrom" value="${esc(S.form.bfrom || '')}"></label><label class="f1" style="min-width:150px"><span class="xs">닫는 때 · 비우면 닫을 때까지</span><input class="in" type="datetime-local" data-bind="form.buntil" value="${esc(S.form.buntil || '')}"></label></div>
        <div class="row mt12"><button class="btn" data-act="aBoardNew"${live.length >= 4 ? ' disabled' : ''}>${ic('sparkles')} 특별 게시판 열기</button></div></div>
        <div class="acard"><div class="ach"><b>이렇게 보여요</b></div><div class="spstrip"><a class="spc" style="--tc:${color}"><span class="spi">${ic('sparkles')}</span><span class="f1"><b>#${esc(S.form.btag || '기말고사')}</b><span class="xs ell">${esc(S.form.bdesc || '시험 범위 · 공부법 · 응원 한마디')}</span></span><em class="xs">특별 게시판</em>${ic('chevron-right')}</a></div><div class="xs mt8">말머리(잡담 · 질문 · 정보 · 후기 · 인증)와 투표 · 신고 · 낱말 규칙은 다른 #주제와 똑같이 돼요. 손님 글쓰기가 켜져 있으면 손님도 써요</div></div></div>
      <div class="ttl2">게시판 ${d.list.length}</div>
      ${d.list.length ? `<div class="tbl">${d.list.map((b) => `<div class="tr" style="--cols:1fr 240px 220px;--colsm:1fr auto"><span><i class="bdot" style="background:${b.color}"></i><b class="t">${esc(b.tag)}</b> ${PILL(b.soon ? '예약' : b.open ? '열림' : '끝남', b.soon ? 'y' : b.open ? 'g' : '')}<div class="xs">${esc(b.desc)} · 이야기 ${b.posts}</div></span><span class="xs hm">${b.startsAt ? `${esc(until(b.startsAt))}부터` : `${when(b.createdAt)}에 열림`}<br>${b.endsAt ? `${esc(until(b.endsAt))}${b.open || b.soon ? '까지' : '에 끝남'}` : '닫을 때까지'}</span><span class="row" style="gap:8px;flex-wrap:wrap;justify-content:flex-end">${b.open ? `<a class="btn sm gh" data-act="aBoardDo" data-v="close|${b.id}">지금 닫기</a>` : ''}<a class="btn sm gh" data-sheet="boardUntil" data-v="${b.id}">${b.open || b.soon ? '닫는 때' : '다시 열기'}</a>${b.posts ? '' : `<a class="btn sm gh" data-act="aBoardDo" data-v="remove|${b.id}">없애기</a>`}</span></div>`).join('')}</div>` : '<div class="acard"><div class="xs">아직 연 특별 게시판이 없어요</div></div>'}
      <div class="note bl mt12">글이 하나라도 있는 게시판은 없앨 수 없어요 · 닫으면 주제 화면 아래 '지난 특별 게시판'에서 읽을 수 있어요</div></div>` }
  } },
  'admin.rooms': { title: '회원이 연 공부방', layout: 'admin', nav: '회원이 연 공부방', load: async () => { S.data.arooms = await api('/api/admin/rooms') }, view: () => {
    const L = S.data.arooms.list
    const C = '--cols:1fr 200px 150px 90px;--colsm:1fr auto'
    return { html: `<div class="apad">
      <div class="ahead"><div><h2>회원이 연 공부방</h2><p class="s mt4">회원이 직접 연 방 ${L.length}개 · 방 이름 · 소개 · 사람 수만 봐요 (공부 기록은 볼 수 없어요)</p></div></div>
      ${L.length ? `<div class="tbl"><div class="tr th" style="${C}"><span>방</span><span class="hm">연 사람</span><span class="hm">사람</span><span></span></div>${L.map((r) => `<div class="tr" style="${C}"><span><b class="t">${esc(r.name)}</b> ${PILL(r.private ? '비공개' : '공개', r.private ? 'y' : 'g')}<div class="xs">${r.intro ? `${esc(r.intro)} · ` : ''}${when(r.createdAt)}에 열림 · 마지막 공부 ${when(r.lastAt)}</div></span><span class="row hm">${AVU(r.owner, 24)}<span class="ell">${NAME(r.owner)}</span></span><span class="xs hm">지금 ${r.now}명${r.members === null ? '' : ` · 들어온 사람 ${r.members}명`}</span><span><a class="btn sm gh" data-sheet="roomShut" data-v="${r.id}">닫기</a></span></div>`).join('')}</div>` : '<div class="acard"><div class="xs">회원이 연 방이 아직 없어요</div></div>'}
      <div class="note bl mt12">비공개 방 채팅은 세 사람 이상이 함께 공부할 때만 열려요 · 채팅 신고는 다른 방과 똑같이 들어와요 · 14일 동안 아무도 공부하지 않은 방은 저절로 닫혀요</div></div>` }
  } },
  'admin.guide': { title: '운영 안내서', layout: 'admin', nav: '운영 안내서', view: () => ({ html: `<div class="apad">
    <div class="ahead"><div><h2>운영 안내서</h2><p class="s mt4">운영진끼리 같은 기준으로 처리하려고 적어 둔 것이에요</p></div></div>
    <div class="agrid guide">${[
    ['sunrise', '하루 순서', ['대시보드의 <b>먼저 할 일</b>부터 봐요: 운영진에게만 보낸 글 · 힘든 낱말 · 위험 신고', '신고는 들어온 지 <b>24시간 안에</b> 보고, 48시간이 넘으면 빨갛게 표시돼요', '확인 기다림에 다른 운영진의 요청이 있으면 확인해 줘요', '새 사진 · 강의자 신청 · 모임 만들기 신청을 살펴봐요']],
    ['activity', '실시간 현황 · 위험 신호 · 비상 스위치', ['<b>실시간 현황</b>: 지금 접속 · 빠르기 · 서버 오류 · 느린 길 · CPU · 메모리를 봐요. IP 는 되돌릴 수 없는 꼬리표로만 보여요', '<b>위험 신호</b>: 신고를 많이 받거나 · 차단을 많이 당하거나 · 사전에 자주 걸리거나 · 가입하자마자 많이 쓰는 회원을 모아요. 바로 막지 말고 글부터 살펴요', '<b>비상 스위치</b>: 도배 · 공격 때 글쓰기나 가입을 15분 ~ 12시간 잠시 멈춰요. 운영진은 그대로 쓰고, 회원 화면 위에 안내 한 줄이 뜨고, 기록에 남아요', '스위치를 켜 둔 동안 · 서버 오류 · 느려짐은 대시보드 <b>먼저 할 일</b> 맨 위에 떠요']],
    ['siren', '신고는 이 차례로', ['① 위험 (자해 · 자살) ② 성적인 내용 · 따로 만나자는 말 ③ 개인정보 ④ 괴롭힘 · 욕설 ⑤ 광고 · 도배 ⑥ 저작권 ⑦ 손님 글 확인', '숨기면 쓴 사람과 신고한 사람에게 이유를 알려요. 누가 신고했는지는 알리지 않아요', '어긋나지 않으면 <b>문제 없음</b>으로 닫아요. 신고한 사람에게도 알림이 가요']],
    ['heart-handshake', '힘든 글을 봤을 때', ['숨기기보다 먼저 안부를 묻고, 도움받을 곳을 알려요', '1388 청소년 상담 · 109 자살 예방 상담을 안내해요 (둘 다 24시간)', '방법을 자세히 적은 글은 숨기고, 청소년 보호 담당에게 알려요']],
    ['users', '두 사람이 확인해야 하는 일', ['쉬게 하기 · 영구히 막기 · 진짜 IP 보기 · 실명 보기는 요청한 사람이 아닌 <b>다른 운영진 한 명</b>이 확인해야 적용돼요', '경고는 혼자 남길 수 있어요. 자기 자신에게는 어떤 처리도 할 수 없어요', '영구히 막은 회원은 운영 책임자만 풀 수 있어요']],
    ['lock', '개인정보', ['실명과 IP 는 잠가 두고, 꼭 필요할 때만 이유를 적어 요청해요. 본 기록이 남아요', 'IP 는 90일 뒤 지워요. 공부 기록 · 하루 끝 한 줄은 운영진도 볼 수 없어요', '통계는 모두 합친 수만 봐요. 회원 한 사람의 활동을 캐묻지 않아요']],
    ['megaphone', '공지 · 특별 게시판 · 시즌', ['공지는 5개까지 함께 걸어요. 팝업은 꼭 알려야 하는 것에만 써요', '특별 게시판은 4개까지 함께 열어요. 끝나면 닫아서 읽기만 남겨요', '시즌은 모두 합친 공부 시간만 보여 줘요. 사람마다 순위는 만들지 않아요']],
    ['scale', '수사기관 요청', ['받은 문서 번호 · 기관 · 범위를 적어요', '적은 사람이 아닌 운영진 한 명이 확인해야 내보낼 수 있어요', '요청 범위 밖의 정보는 주지 않아요']],
    ['server', '시스템', ['운영실은 기기마다 12시간에 한 번 OTP 6자리를 넣어요', '90일 동안 들어오지 않은 운영진은 저절로 회원으로 돌아가요 (운영 책임자 빼고)', `백업은 하루에 한 번 저절로 떠서 ${S.config.backupDays || 14}개까지 남겨요. 시스템 화면에서 확인해요`, '메신저 링크 미리보기는 <b>.env 의 SITE_URL</b>(바깥 주소)로 그림 주소를 만들어요. 숨긴 글 · 잠긴 모임은 미리보기에 이름이 나오지 않아요', '공부방 <b>유튜브 플리</b>는 운영 책임자가 시스템에서 켜고 끄고 목록을 고쳐요. 저작권자가 직접 올린 공식 채널 라이브만 넣어요. 라이브 주소는 방송을 새로 열면 바뀌어서, \'재생할 수 없음\'이 뜨면 채널의 라이브 탭에서 새 주소로 바꿔요']],
  ].map(([i, t, L]) => `<div class="acard"><div class="ach"><b>${ic(i)} ${t}</b></div><ul>${L.map((x) => `<li>${x}</li>`).join('')}</ul></div>`).join('')}</div>
    ${MORE2.guideCases()}
    <div class="note bl mt12">기준이 애매하면 혼자 정하지 말고 다른 운영진과 이야기해요 · 모든 처리는 기록에 남아요</div></div>` }) },
})

// ── 판 ──
const GOALS = [60, 120, 180, 240, 300, 360]
const SHEETS = {
  noticePop: () => {
    const n = S.pop
    return n ? `<div class="npop"><span class="nic big">${ic('megaphone')}</span><b class="h2">${esc(n.title || '공지')}</b><p class="t mt8">${esc(n.text)}</p>${nBody(n)}<div class="xs mt8">${esc(kday(n.createdAt))}</div><div class="row mt16" style="gap:8px"><button class="btn gh f1" data-act="popToday">오늘 하루 안 보기</button><button class="btn f1" data-act="close">닫기</button></div><a class="xs lnk" href="#/notices" style="display:inline-block;margin-top:12px">공지 모두 보기</a></div>` : ''
  },
  goal: () => {
    const st = S.data.study || S.data.pl || {}
    const day = Number(S.form.gday ?? st.goal ?? 180)
    const week = Number(st.goalWeek ?? 0)
    return `<b class="h2">공부 목표</b><div class="xs mt4">나만 봐요 · 언제든 바꿀 수 있어요</div>
      <div class="lbl2">하루 목표</div><div class="chips wrap" role="radiogroup" aria-label="하루 목표" style="margin:0">${GOALS.map((g) => `<a class="chip${day === g ? ' on' : ''}" data-act="pick" data-v="form.gday|${g}" role="radio" aria-checked="${day === g}">${hm(g)}</a>`).join('')}</div>
      <div class="row mt8" style="gap:8px"><input class="in" type="number" inputmode="numeric" min="10" max="960" step="10" data-bind="form.gday" value="${day}" aria-label="하루 목표 (분)" style="width:110px"><span class="s">분</span></div>
      <div class="lbl2">한 주 목표 <span class="xs">안 정하면 하루 목표 × 7</span></div>
      <div class="row" style="gap:8px"><input class="in" type="number" inputmode="numeric" min="0" max="112" step="1" data-bind="form.gweekh" value="${S.form.gweekh ?? (week ? Math.round(week / 60) : '')}" placeholder="${Math.round((day * 7) / 60)}" aria-label="한 주 목표 (시간)" style="width:110px"><span class="s">시간</span></div>
      <button class="btn wide mt16" data-act="goalSave">목표 정하기</button>`
  },
  roomNew: () => {
    const priv = S.form.rpriv === '1'
    return `<b class="h2">공부방 만들기</b><div class="xs mt4">같이 켜 두고 각자 공부하는 방이에요 · 2개까지 열 수 있어요</div>
      <div class="lbl2">방 이름</div><input class="in" data-bind="form.rname" value="${esc(S.form.rname || '')}" maxlength="16" placeholder="예: 새벽 수학 · 2학년 3반 시험 대비" aria-label="방 이름">
      <div class="lbl2">한 줄 소개 <span class="xs">안 써도 돼요</span></div><input class="in" data-bind="form.rintro" value="${esc(S.form.rintro || '')}" maxlength="40" placeholder="예: 밤 9시부터 11시까지 같이 해요" aria-label="한 줄 소개" data-enter="roomCreate">
      <div class="lbl2">누가 들어올 수 있나요?</div><div class="seg" role="radiogroup" aria-label="공개 여부">${[['', '공개 · 누구나'], ['1', '비공개 · 초대 코드']].map(([k, t]) => `<span class="${(S.form.rpriv || '') === k ? 'on' : ''}" data-act="pick" data-v="form.rpriv|${k}" role="radio" aria-checked="${(S.form.rpriv || '') === k}">${t}</span>`).join('')}</div>
      <div class="note bl mt8">${priv ? '초대 코드를 아는 사람만 들어와요 · 30명까지 · 채팅은 세 사람 이상이 함께 공부할 때만 열려요 · 운영진은 안전을 위해 방 이름과 사람 수를 볼 수 있어요' : '방 목록에 보이고 회원 누구나 들어와요 · 채팅은 켠 사람끼리만 · 이름과 소개에 연락처는 쓸 수 없어요'}</div>
      <button class="btn wide mt12" data-act="roomCreate">${ic('plus')} 방 열기</button>`
  },
  roomShut: () => `<b class="h2">이 방을 닫을까요?</b><div class="xs mt4">방을 연 사람에게 이유를 알려요 · 기록에 남아요</div><input class="in mt12" data-bind="form.why" value="${esc(S.form.why || '')}" maxlength="100" placeholder="예: 방 이름에 부적절한 말이 있어요" aria-label="이유" data-enter="aRoomShut"><button class="btn wide mt12 danger" data-act="aRoomShut">닫기</button>`,
  resume: () => `<div class="c"><div class="circ" style="background:var(--yl);color:#8A6500">${ic('timer')}</div><b class="h2 mt12" style="display:block">자리를 비운 사이 타이머를 멈췄어요</b><p class="s mt4">화면을 10분 넘게 떠나 있어서, 떠난 뒤 10분까지만 셌어요</p><div class="row mt16" style="gap:8px"><button class="btn gh f1" data-act="close">그만하기</button><button class="btn f1" data-act="resumeYes">${ic('play')} ${esc(S.resume?.subject || S.subject)} 이어서 하기</button></div></div>`,
  sure: () => `<b class="h2">${esc(S.sure?.title || '정말 지울까요?')}</b><div class="s mt4">${esc(S.sure?.text || '되돌릴 수 없어요')}</div><div class="row mt16" style="gap:8px"><button class="btn gh f1" data-act="close">그대로 두기</button><button class="btn f1 danger" data-act="sureYes">${esc(S.sure?.yes || '지우기')}</button></div>`,
  edLeave: () => `<b class="h2">저장하지 않고 나갈까요?</b><div class="s mt4">쓰던 강의 내용이 아직 저장되지 않았어요. 나가면 사라져요</div><div class="row mt16" style="gap:8px"><button class="btn gh f1" data-act="edLeaveGo">나가기</button><button class="btn f1" data-act="close">계속 쓰기</button></div>`,
  examAdd: () => {
    const d = S.data.exam?.ddays.find((x) => String(x.id) === String(S.arg))
    return `<b class="h2">시험 범위 더하기</b><div class="xs mt4">${esc(d?.title || '')} · ${d ? d.items.length : 0} / 40</div><div class="lbl2">과목</div><div class="chips wrap" role="radiogroup" aria-label="과목" style="margin:0">${['', ...Object.keys(SUBJ)].map((s) => `<a class="chip${(S.form.exsubj || '') === s ? ' on' : ''}" data-act="pick" data-v="form.exsubj|${s}" role="radio" aria-checked="${(S.form.exsubj || '') === s}">${s || '없음'}</a>`).join('')}</div><div class="lbl2">범위</div><input class="in" data-bind="form.extext" value="${esc(S.form.extext || '')}" maxlength="40" placeholder="예: 2단원 방정식 · 본문 3과" aria-label="시험 범위" data-enter="exAdd"><button class="btn wide mt12" data-act="exAdd">${ic('plus')} 더하기</button><div class="xs mt8">더한 뒤에도 이 판이 열려 있어서 이어서 적을 수 있어요</div>`
  },
  nreply: () => `<b class="h2">바로 답글 달기</b><div class="xs mt4">알림을 준 글에 댓글로 달려요</div><textarea class="in mt12" data-bind="form.nrtext" maxlength="500" rows="3" placeholder="답글 · 500자" aria-label="답글">${esc(S.form.nrtext || '')}</textarea><div class="row mt12" style="gap:8px"><a class="btn gh f1" href="#/post/${esc(String(S.arg).split('|')[0])}">글 열어 보기</a><button class="btn f1" data-act="nreplyDo">답글 달기</button></div>`,
  boardUntil: () => {
    const b = S.data.abd?.list.find((x) => String(x.id) === String(S.arg))
    return `<b class="h2">${esc(b?.tag || '')} 닫는 때</b><div class="s mt4">${b && !b.open && !b.soon ? '닫는 때를 뒤로 정하면 다시 열려요' : '비우면 닫을 때까지 열어 둬요'} · 한국 시각</div><input class="in mt12" type="datetime-local" data-bind="form.bnew" value="${esc(S.form.bnew || '')}" aria-label="닫는 때"><button class="btn wide mt12" data-act="aBoardUntil">정하기</button>`
  },
}

// ── 동작 ──
const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const saveFile = (name, text) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
const ACTS = {
  print: () => {
    if (S.route.name === 'lesson' && !S.efocus) {
      S.efocus = true
      S.printBack = true
      render()
    }
    setTimeout(() => window.print(), 60)
  },
  tocGo: (i) => document.getElementById(`ph${i}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }),
  popToday: () => {
    if (S.pop) LS.set('mb-npop', { ...Object.fromEntries(Object.entries(LS.get('mb-npop', {})).slice(-20)), [S.pop.id]: today() })
    ACT.close()
  },
  eduName: async () => {
    const r = await POST('/api/lecturer/name', { on: !S.me.eduName })
    S.me = r.me
    S.side = null
    toast(S.me.eduName ? '에듀에서 실명을 함께 보여 줘요' : '에듀에서 실명을 숨겼어요', 'ok')
    render()
  },
  profToggle: async () => {
    const d = S.data.prof
    await POST('/api/admin/prof', { on: !d.on, skip: d.skip, extra: d.extra })
    toast(d.on ? '욕설 · 비속어 사전을 껐어요 · 이미 가려 둔 글은 그대로예요' : '욕설 · 비속어 사전을 켰어요', 'ok')
    reload()
  },
  profSave: async () => {
    const d = S.data.prof
    const split = (v, old) => (v === undefined ? old : String(v).split(/[,\n]/).map((x) => x.trim()).filter(Boolean))
    await POST('/api/admin/prof', { on: d.on, extra: split(S.form.pextra, d.extra), skip: split(S.form.pskip, d.skip) })
    S.form.pextra = S.form.pskip = undefined
    toast('사전을 저장했어요 · 새로 쓰는 글부터 적용돼요', 'ok')
    reload()
  },
  profTest: async () => {
    const text = (S.form.ptest || '').trim()
    if (!text) return toast('시험할 문장을 써 주세요')
    S.data.profTest = await POST('/api/admin/prof/test', { text })
    document.querySelector('#main .profcard')?.remove()
    render()
  },
  nImgDel: (i) => {
    S.form.nimgs = (S.form.nimgs || []).filter((_, k) => k !== Number(i))
    render()
  },
  mmToggle: () => {
    S.mmAll = !S.mmAll
    lsSet('mb-mm', S.mmAll ? '1' : '0')
    render()
  },
  startHide: () => {
    lsSet(`mb-start-hide:${S.me.id}`, '1')
    render()
  },
  buzzToggle: () => {
    const on = lsGet('mb-buzz') !== '1'
    lsSet('mb-buzz', on ? '1' : '0')
    if (on) buzz()
    toast(on ? '쉬는 시간이 끝나면 소리와 진동으로 알려요' : '쉬는 시간 끝 알림을 껐어요', 'ok')
    render()
  },
  codeFile: (v) => {
    saveFile('모여봄-복구-코드.txt', `모여봄 복구 코드\n\n${v}\n\n비밀번호를 잊었을 때 아이디와 함께 넣어요.\n다른 사람에게 보여 주지 말고, 나만 아는 곳에 두세요.\n${location.host}\n`)
    toast('복구 코드를 파일로 저장했어요')
  },
  goalSave: async () => {
    const day = Number(S.form.gday ?? S.data.study?.goal ?? 180)
    const wh = S.form.gweekh === undefined ? Math.round((S.data.study?.goalWeek || 0) / 60) : Number(S.form.gweekh || 0)
    S.data.study = await POST('/api/me/goal', { day, week: Math.round(wh * 60) })
    S.data.studyAt = Date.now()
    S.form.gday = S.form.gweekh = undefined
    S.sheet = null
    toast(`하루 ${hm(day)}로 목표를 정했어요`)
    reloadIf('planner', 'stats', 'exam')
  },
  roomCreate: async () => {
    const r = await POST('/api/study/rooms', { name: S.form.rname || '', intro: S.form.rintro || '', private: S.form.rpriv === '1' })
    S.data.study = r.study
    S.data.studyAt = Date.now()
    S.form.rname = S.form.rintro = ''
    S.form.rpriv = ''
    S.sheet = null
    toast(r.code ? `비공개 방을 열었어요 · 초대 코드 ${r.code}` : '방을 열었어요 · 방 목록에 보여요', 'ok')
    render()
  },
  roomJoin: async () => {
    const code = (S.form.rcode || '').trim()
    if (!code) return toast('초대 코드를 넣어 주세요')
    const r = await POST('/api/study/rooms/join', { code })
    S.data.study = r.study
    S.data.studyAt = Date.now()
    S.form.rcode = ''
    toast(`'${r.name}' 방에 들어왔어요 · 목록에서 눌러 시작해요`, 'ok')
    render()
  },
  roomClose: async (id) => {
    // 운영진이 먼저 닫았거나 목록이 낡았으면 목록부터 새로 받아요
    const r = await POST(`/api/study/rooms/${id}/close`).catch(async (e) => {
      await loadStudy().catch(() => {})
      render()
      throw e
    })
    S.data.study = r.study
    S.data.studyAt = Date.now()
    toast('방을 닫았어요', 'ok')
    render()
  },
  roomLeave: async (id) => {
    const r = await POST(`/api/study/rooms/${id}/leave`)
    S.data.study = r.study
    S.data.studyAt = Date.now()
    toast('방에서 나갔어요', 'ok')
    render()
  },
  aRoomShut: async () => {
    await POST(`/api/admin/rooms/${S.arg}/close`, { reason: S.form.why || '' })
    S.form.why = ''
    S.sheet = null
    toast('방을 닫았어요 · 연 사람에게 알렸어요', 'ok')
    reload()
  },
  quickStudy: async () => {
    S.breakUntil = 0
    S.stillOk = Date.now()
    S.data.study = await POST('/api/study/start', { subject: S.subject, room: 'all' })
    S.data.studyAt = Date.now()
    S.focusAt = Date.now()
    didMark('study')
    toast(`${S.subject} 공부 시작 · 시계를 누르면 공부방으로 가요`, 'ok')
    render()
  },
  resumeYes: async () => {
    const r = S.resume
    S.sheet = null
    if (r?.subject) S.subject = r.subject
    await ACT.startStudy(r?.room || 'all')
  },
  sureYes: async () => {
    const s = S.sure
    if (!s) return
    S.sureOk = `${s.name}|${s.v}`
    S.sheet = null
    await ACT[s.name](s.v)
  },
  edLeaveGo: () => {
    S.edLeaveOk = true
    S.ed = null
    S.sheet = null
    location.hash = S.edGo || '#/feed'
  },
  // 플래너
  plAdd: async () => {
    const text = (S.form.pltext || '').trim()
    if (!text) return toast('할 일을 써 주세요')
    S.data.study = await POST('/api/todos', { text, subject: S.form.plsubj || undefined, day: S.form.plday || undefined })
    S.data.studyAt = Date.now()
    S.form.pltext = ''
    const day = S.form.plday || S.data.pl.today
    if (!S.data.pl.days.some((d) => d.day === day)) toast(`${md2(day)}에 더했어요 · 그 주로 넘기면 보여요`, 'ok')
    reload()
  },
  plToggle: async (id) => {
    S.data.study = await POST(`/api/todos/${id}/toggle`)
    S.data.studyAt = Date.now()
    await plLoad(S.data.pl.from)
    render()
  },
  plDel: async (id) => {
    const t = S.data.pl.days.flatMap((d) => d.todos).find((x) => String(x.id) === String(id))
    S.data.study = await DEL(`/api/todos/${id}`)
    S.data.studyAt = Date.now()
    await plLoad(S.data.pl.from)
    render()
    if (t && t.day >= S.data.pl.today) undoToast('할 일을 지웠어요', async () => {
      S.data.study = await POST('/api/todos', { text: t.text, subject: t.subject || undefined, day: t.day })
      S.data.studyAt = Date.now()
      await plLoad(S.data.pl.from)
      render()
    })
    else toast('할 일을 지웠어요')
  },
  plMove: async (id) => {
    const p = S.data.pl
    const next = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.parse(`${p.today}T12:00:00+09:00`) + 86_400_000))
    await POST(`/api/todos/${id}/move`, { day: next })
    await Promise.all([plLoad(p.from), loadStudy()])
    toast('내일로 옮겼어요')
    render()
  },
  // 시험 기간
  exAdd: async () => {
    const text = (S.form.extext || '').trim()
    if (!text) return toast('시험 범위를 써 주세요')
    S.data.exam = await POST(`/api/exam/${S.arg}/items`, { text, subject: S.form.exsubj || undefined })
    S.form.extext = ''
    toast('시험 범위를 더했어요')
    render()
    setTimeout(() => document.querySelector('.sheet [data-bind="form.extext"]')?.focus(), 30)
  },
  exToggle: async (id) => {
    S.data.exam = await POST(`/api/exam/items/${id}/toggle`)
    render()
  },
  exDel: async (id) => {
    const d = S.data.exam.ddays.find((x) => x.items.some((i) => String(i.id) === String(id)))
    const it = d?.items.find((i) => String(i.id) === String(id))
    S.data.exam = await DEL(`/api/exam/items/${id}`)
    render()
    if (it) undoToast('시험 범위를 지웠어요', async () => {
      S.data.exam = await POST(`/api/exam/${d.id}/items`, { text: it.text, subject: it.subject || undefined })
      render()
    })
  },
  mycMore: async () => {
    const d = S.data.myc
    const r = await api(`/api/me/comments?before=${d.next}`)
    d.list.push(...r.list)
    d.next = r.next
    render()
  },
  // 오답 다시 풀기
  wtStart: () => {
    const items = LS.get('mb-wrong', {})
    S.wt = { items, keys: shuffle(Object.keys(items)).slice(0, 10), i: 0, right: 0, pick: undefined }
    render()
  },
  wtPick: (k) => {
    const t = S.wt
    const key = t.keys[t.i]
    t.pick = Number(k)
    if (t.pick === t.items[key].answer) {
      t.right++
      const Wn = LS.get('mb-wrong', {})
      delete Wn[key]
      LS.set('mb-wrong', Wn)
    }
    render()
  },
  wtNext: () => {
    S.wt.i++
    S.wt.pick = undefined
    render()
  },
  lnDel: (id) => {
    lsDel(`mb-memo-${id}`)
    toast('노트를 지웠어요')
    render()
  },
  lnSave: () => {
    const cs = S.data.edu?.courses || []
    const out = []
    for (let i = 0; i < localStorage.length; i++) {
      const m = /^mb-memo-(\d+)$/.exec(localStorage.key(i) || '')
      const v = m ? lsGet(localStorage.key(i)) : ''
      if (m && v?.trim()) out.push(`■ ${cs.find((c) => c.id === Number(m[1]))?.title || `강의 ${m[1]}`}\n${v.trim()}\n`)
    }
    saveFile('모여봄-강의-노트.txt', `모여봄 강의 노트 · ${today()}\n\n${out.join('\n')}`)
    toast('노트를 파일로 저장했어요')
  },
  nreplyDo: async () => {
    const body = (S.form.nrtext || '').trim()
    if (!body) return toast('답글을 써 주세요')
    const [pid, cid] = String(S.arg).split('|')
    const r = await POST(`/api/posts/${pid}/comments`, { body, parentId: cid ? Number(cid) : undefined })
    if (r?.groom) return toast('따로 만나자는 말처럼 보여요 · 글을 열어서 다시 확인해 주세요', 'warn')
    S.form.nrtext = ''
    S.sheet = null
    didMark('comment')
    toast('답글을 달았어요', 'ok')
    render()
  },
  // 모임 찾기 · 찾기 거르기
  mkind: (k) => {
    S.mkind = k
    S.mshow = 0
    render()
  },
  mfilGo: () => render(),
  sfil: (v) => {
    const [k, ...r] = v.split('|')
    if (k === 'topic') S.stopic = r.join('|')
    else S.stag = r.join('|')
    reload()
  },
  // 운영실: 공지 · 특별 게시판
  aNotice: async () => {
    await POST('/api/admin/notice', { text: S.form.notice || '', title: S.form.ntitle || undefined, body: S.form.nbody || undefined, images: S.form.nimgs?.length ? S.form.nimgs : undefined, alts: (S.form.nimgs || []).map((_, i) => S.form[`nalt${i}`] || ''), popup: !!S.form.npop, from: S.form.nfrom || undefined, until: S.form.nuntil || undefined })
    S.form.notice = S.form.nfrom = S.form.nuntil = S.form.ntitle = S.form.nbody = S.form.npop = S.form.nprev = ''
    S.form.nimgs = []
    for (let i = 0; i < 4; i++) S.form[`nalt${i}`] = ''
    toast('공지를 걸었어요')
    reload()
  },
  aBoardNew: async () => {
    await POST('/api/admin/boards', { tag: S.form.btag || '', desc: S.form.bdesc || '', color: S.form.bcolor || undefined, from: S.form.bfrom || undefined, until: S.form.buntil || undefined })
    S.form.btag = S.form.bdesc = S.form.bfrom = S.form.buntil = ''
    toast('특별 게시판을 열었어요')
    reload()
  },
  aBoardDo: async (v) => {
    const [action, id] = v.split('|')
    await POST(`/api/admin/boards/${id}`, { action })
    toast(action === 'close' ? '게시판을 닫았어요 · 읽기만 남아요' : '게시판을 없앴어요', 'ok')
    reload()
  },
  aBoardUntil: async () => {
    await POST(`/api/admin/boards/${S.arg}`, { action: 'until', until: S.form.bnew || undefined })
    S.form.bnew = ''
    S.sheet = null
    toast('닫는 때를 정했어요')
    reload()
  },
}

// ── 붙이기: 이미 있는 동작에 덧대는 것 ──
// 되돌릴 수 없는 지우기는 모두 같은 판으로 한 번 더 물어요 (되살릴 수 있는 것은 '되돌리기'로)
const SURE = {
  delPost: ['이 글을 지울까요?', '댓글과 공감도 함께 사라지고 되돌릴 수 없어요'],
  delComment: ['이 댓글을 지울까요?', '되돌릴 수 없어요'],
  delAnswer: ['이 답을 지울까요?', '지우면 오늘 다시 답할 수 있어요'],
  chatDel: ['이 채팅을 지울까요?', '되돌릴 수 없어요'],
  reflDel: ['이날의 한 줄을 지울까요?', '되돌릴 수 없어요'],
  draftDel: ['이 초안을 지울까요?', '이 기기에서 사라지고 되돌릴 수 없어요'],
  meetEvDel: ['이 일정을 지울까요?', '모임 사람들의 일정에서도 사라져요'],
  lqDel: ['이 질문을 지울까요?', '답도 함께 사라지고 되돌릴 수 없어요'],
  lnDel: ['이 노트를 지울까요?', '이 기기에서 사라지고 되돌릴 수 없어요'],
  aNoticeDel: ['이 공지를 내릴까요?', '지난 공지로 옮겨 가요', '내리기'],
  aNoteDel: ['이 메모를 지울까요?', '되돌릴 수 없어요'],
  sessOutAll: ['다른 기기를 모두 로그아웃할까요?', '이 기기만 남아요', '로그아웃'],
  roomClose: ['이 방을 닫을까요?', '지금 공부하는 사람의 타이머도 멈춰요 · 되돌릴 수 없어요', '닫기'],
  roomLeave: ['이 방에서 나갈까요?', '다시 들어오려면 초대 코드가 있어야 해요', '나가기'],
  orgLeave: ['소속을 뺄까요?', '이름표 옆에서 사라져요 · 다시 붙이려면 초대 코드가 있어야 해요', '빼기'],
  wrongDel: ['이 문제를 오답 노트에서 뺄까요?', '이 기기에서 사라지고 되돌릴 수 없어요', '빼기'],
  aSeasonOff: ['시즌을 끝낼까요?', '오늘 띠에서 시즌 이름과 모두의 목표가 사라져요 · 다시 열면 0시간부터 세요', '끝내기'],
  aBoardDo: (v) => (String(v).startsWith('close') ? ['이 특별 게시판을 닫을까요?', '새 글은 쓸 수 없고 읽기만 남아요 · 닫는 때를 뒤로 정하면 다시 열려요', '닫기'] : ['이 특별 게시판을 없앨까요?', '글이 하나도 없는 게시판만 없앨 수 있어요', '없애기']),
}
function install() {
  // 운영실 낱말 규칙 화면을 열 때 욕설 · 비속어 사전 설정도 함께 받아요
  const words = SCREENS_ALL()['admin.words']
  if (words?.load) {
    const load0 = words.load
    words.load = async (...a) => {
      await Promise.all([load0(...a), api('/api/admin/prof').then((r) => (S.data.prof = r)).catch(() => (S.data.prof = null))])
    }
  }
  for (const [name, spec] of Object.entries(SURE)) {
    const orig = ACT[name]
    if (!orig) continue
    ACT[name] = async (v) => {
      if (S.sureOk !== `${name}|${v}`) {
        const [title, text, yes] = typeof spec === 'function' ? spec(v) : spec
        S.sure = { name, v, title, text, yes }
        S.sheet = 'sure'
        return render()
      }
      S.sureOk = null
      return orig(v)
    }
  }
  const wrap = (name, fn) => {
    const orig = ACT[name]
    if (orig) ACT[name] = (...a) => fn(orig, ...a)
  }
  // 댓글을 올리면 쓰다 만 댓글을 지워요 · 처음 사흘 안내에 표시
  wrap('comment', async (orig, ...a) => {
    const id = S.data.post?.post?.id
    const r = await orig(...a)
    if (!S.form.comment && id) {
      lsDel(cmKey(id))
      didMark('comment')
    }
    return r
  })
  wrap('post', async (orig, ...a) => {
    const before = S.route.name
    const r = await orig(...a)
    if (before === 'write' && !location.hash.startsWith('#/write')) didMark('post')
    return r
  })
  wrap('answer', async (orig, ...a) => {
    const had = !!(S.form.answer || '').trim()
    const r = await orig(...a)
    if (had && !S.form.answer) didMark('answer')
    return r
  })
  wrap('startStudy', async (orig, ...a) => {
    didMark('study')
    return orig(...a)
  })
  // D‑day 를 시험 기간 · 플래너에서 만들거나 지우면 그 화면도 새로
  for (const n of ['addDday', 'delDday']) wrap(n, async (orig, ...a) => {
    const r = await orig(...a)
    if (['exam', 'planner', 'calendar'].includes(S.route.name)) reload()
    return r
  })
  wrap('search', (orig, ...a) => {
    S.stopic = S.stag = ''
    return orig(...a)
  })
  // 목표 판을 닫으면 고치던 숫자는 버려요 (공지 팝업 '한 번만' 은 popCheck 에서)
  wrap('close', (orig, ...a) => {
    if (S.sheet === 'goal') S.form.gday = S.form.gweekh = undefined
    return orig(...a)
  })
  // 강의 쓰기: 고친 것이 있는지 기억해요
  for (const n of ['edAdd', 'edMove', 'edDel', 'edAns', 'edOptAdd', 'edOptDel']) wrap(n, (orig, ...a) => {
    S.edDirty = true
    return orig(...a)
  })
  wrap('edSave', async (orig, ...a) => {
    const r = await orig(...a)
    if (!S.ed) S.edDirty = false
    return r
  })
  document.addEventListener('change', (e) => {
    if (e.target.matches?.('[data-nupload]') && e.target.files?.length) noticeUpload(e.target)
  })
  document.addEventListener('input', (e) => {
    const t = e.target
    const b = t.dataset?.bind
    if (b?.startsWith('ed.')) S.edDirty = true
    if (b === 'form.comment' && S.data.post?.post) (t.value.trim() ? lsSet(cmKey(S.data.post.post.id), t.value.slice(0, 500)) : lsDel(cmKey(S.data.post.post.id)))
    if (t.matches?.(PW_SEL)) pwPaint(t)
    if (t.matches?.('[data-setq]')) setqApply()
    if (t.matches?.('[data-helpq]')) {
      S.form.helpq = t.value
      helpApply(t.value)
    }
    if (t.matches?.('[data-mq]')) {
      S.mq = t.value
      S.mshow = 0
      paintRes() // 칸은 그대로 · 개수와 카드만 (30개씩 나눠도 200개 모두에서 찾아요)
    }
  })
  // 키보드만으로: Ctrl · ⌘ + Enter 로 올리기, n 으로 새 글
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.isComposing) {
      const b = e.target.dataset?.bind || ''
      const act = b.startsWith('draft.') ? 'post' : b === 'form.comment' ? 'comment' : b === 'form.nrtext' ? 'nreplyDo' : b === 'form.answer' ? 'answer' : ''
      const btn = act && e.target.closest('.sheet, .pad, .apad, #main')?.querySelector(`[data-act="${act}"]`)
      if (btn) {
        e.preventDefault()
        e.target.dispatchEvent(new Event('change', { bubbles: true }))
        btn.click()
      }
      return
    }
    if (e.key === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.isComposing && !S.sheet && S.me && S.me.status !== 'suspended' && !e.target.closest?.('input, textarea, select, [contenteditable="true"]') && !S.route.name.startsWith('admin')) {
      e.preventDefault()
      location.hash = '#/write'
    }
  })
  addEventListener('afterprint', () => {
    if (!S.printBack) return
    S.printBack = false
    S.efocus = false
    render()
  })
  addEventListener('beforeunload', (e) => {
    if (S.edDirty && S.route.name === 'lecture') e.preventDefault()
  })
}
function boot() {
  if (S.offline && !S.me) addEventListener('online', () => location.reload(), { once: true })
  if (S.me) loadStudy().then(() => !S.loading && render()).catch(() => {})
  // 인터넷이 끊겨도 읽던 강의를 열 수 있게 (https 나 localhost 에서만 돼요)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) navigator.serviceWorker.register('/sw.js').catch(() => {})
  setInterval(() => {
    for (const el of document.querySelectorAll('[data-tick="today"]')) el.setAttribute('aria-label', `오늘 공부 ${hm(todaySec() / 60)}`)
  }, 60_000)
}
// 끊긴 채로 열었을 때: 에듀 쪽이면 기기에 남은 설정으로 손님처럼 열어요
function offlineConfig() {
  if (!/^#\/(edu|lesson|course|wrongs|wrongtest|lnotes|roadmap)\b/.test(location.hash)) return null
  try {
    return JSON.parse(lsGet('mb-config') || 'null')
  } catch {
    return null
  }
}
const SK = (n = 3, h = 86) => `<div class="pad"><div class="sk" style="height:30px;width:32%"></div>${Array.from({ length: n }, () => `<div class="sk mt12" style="height:${h}px"></div>`).join('')}</div>`
const SKR = (n, h) => `<div class="skrow n${n} mt12">${`<div class="sk" style="height:${h}px"></div>`.repeat(n)}</div>`
const SKA = `<div class="apad"><div class="sk" style="height:34px;width:26%"></div>${SKR(4, 84)}${SKR(2, 220)}</div>`
const SKCAL = '<div class="pad"><div class="sk" style="height:30px;width:32%"></div><div class="sk mt12" style="height:38px;width:48%;margin-inline:auto"></div><div class="sk mt12" style="height:300px"></div><div class="sk mt12" style="height:64px"></div></div>'

Object.assign(SCREENS, MORE2.screens)
Object.assign(SHEETS, MORE2.sheets)
Object.assign(ACTS, MORE2.act)
export const MORE = {
  x: MORE2,
  screens: SCREENS, sheets: SHEETS, act: ACTS,
  skels: { topics: SK(4, 150), answers: SK(6, 64), meet: SK(4, 96), rooms: SK(3, 84), room: SK(3, 150), studylog: SK(3, 170), settings: SK(5, 110), search: SK(5, 58), wrongs: SK(3, 130), teach: SK(4, 84), notices: SK(3, 92), planner: `<div class="pad"><div class="sk" style="height:30px;width:28%"></div><div class="sk mt12" style="height:54px"></div>${SKR(7, 220)}</div>`, exam: SK(3, 130), stats: SKCAL, mycomments: SK(5, 72), myanswers: SKCAL, calendar: SKCAL, myreports: SK(4, 88), month: SK(3, 140), roadmap: SK(5, 64), lnotes: SK(3, 120), admin: SKA, 'admin.stats': SKA, 'admin.boards': SKA },
  action: { prof: '욕설 · 비속어 사전 바꿈', 'room-close': '회원이 연 공부방 닫음', board: '특별 게시판 열기', 'board-close': '특별 게시판 닫기', 'board-until': '특별 게시판 닫는 때 바꿈', 'board-remove': '특별 게시판 없앰' },
  pub: ['notices', 'help', 'news', 'hello', 'roadmap', 'lnotes', 'wrongtest'],
  study: ['planner', 'exam', 'stats'],
  edu: ['roadmap', 'lnotes', 'wrongtest'],
  install: () => { install(); MORE2.install() }, boot: () => { boot(); MORE2.boot() }, offlineConfig,
}
Object.assign(MORE.action, MORE2.action)
MORE.pub.push(...MORE2.pub)
MORE.study.push(...MORE2.study)
MORE.edu.push(...MORE2.edu)
