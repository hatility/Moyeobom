// 욕설 · 비속어 찾기와 가리기 — 자료는 lib/badwords.mjs (Korcen · bad-word-filtering, 둘 다 MIT)
// 찾는 방식은 Korcen 을 따랐어요: 글을 소문자 · 비슷한 글자 바꿈 · 띄어쓰기와 기호 빼기로 접은 다음,
// 헷갈리기 쉬운 말(예: 다시 발표 → '시발')을 먼저 지우고 사전과 견줘요. 접은 글자마다 원문의 자리를 기억해 두었다가 그 낱말만 가려요.
import { BAD } from './badwords.mjs'

export const MASK = '▒'
const KEEP = /[a-z0-9ㄱ-ㅎㅏ-ㅣ가-힣@=\-_]/
const URL_RE = /https?:\/\/\S+|www\.\S+/gi
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const alt = (list) => (list.length ? new RegExp([...new Set(list)].sort((a, b) => b.length - a.length).map(escRe).join('|'), 'g') : null)
const MULTI = Object.entries(BAD.multi).sort((a, b) => b[0].length - a[0].length)
// 받은 자료에 없어서 더한 '헷갈리기 쉬운 말': 학교 · 공부 이야기에서 자주 나오는 것 (띄어쓰기를 빼고 견주기 때문에 생겨요)
const MORE_SAFE = ['다시발', '시발점', '시발역', '시발택시', '출시발', '역시발', '혹시발', '몹시발', '잠시발', '동시발', '수시발', '정시발', '임시발', '즉시발', '표시발', '게시발', '무시발', '감시발', '시시발', '반드시발', '도시발', '개시발표', '새끼손', '새끼발', '새끼줄', '고양이새끼', '강아지새끼', '새끼고양이', '새끼강아지', '병신년', '존나무', '지랄탄', '보지못', '보지않', '보지마', '보지말', '보지도', '보지는', '보지를', '해보지', '가보지', '써보지', '먹어보지', '들어보지', '읽어보지', '풀어보지', '자지않', '자지못', '자지마', '자지말', '자지는', '자지도', '놈팽이', '애자일', '닥쳐올', '닥쳐오', '닥쳐온', '닥쳐왔', '조까지', '개새', '씨발아']
const SAFE_DROP = ['개새', '씨발아'] // 위 목록에서 잘못 든 것을 빼요 (욕은 그대로 잡아요)
// 받은 자료에서 쓰지 않는 낱말: 욕이 아니거나(공지 · 영자 · 호모 · 게이 · 몸의 이름), 평범한 말에 너무 자주 걸리는 짧은 것(에 비해 · 번호로 · 성교육 · 공유방 · 졸라서 · 가족까지)
// ('졸라'는 2026-12-02 에 예외 목록(졸라서 · 졸라매 · 졸라맨 …)과 함께 다시 넣었어요)
const DROP = new Set(['공지', '영자', '씨방', '시방', '호모', '게이', '성교', '유방', '호로', '고환', '귀두', '유두', '오랄', '똥', '개똥', '개떡', '허접', '허덥', '허젚', '허졉', '허좁', '호졉', '호좁', '흐접', '흐젚', '흐졉', '쑤셔', '수셔', '실프', '쌔리', '노옴', '육갑', '점물', '좀물', '쪼다', '에미', '에비', '이년', '저년', '애자', '미튄', '미틴', '운영자', '마스터', '멜리스', '운디네', '거시기', '성폭행', '세끼', '동성애자'])
// 문장 자료(2runo/Curse-detection-data, MIT)로 재 보고 더한 낱말 · 헷갈리기 쉬운 말
const MORE_WORDS = ['틀딱', '찐따', '저능아', '개독', 'ㅈㄴ',
  // 2026-12-02 더함 — 변형된 욕(틀리게 쓴 꼴 · 비슷한 글자) · 성적 비속어 · 혐오 표현 · 험한 저주 (직접 적은 낱말)
  '조낸', '조가튼', '조가치', '씹덕', '씁생', '씁새', '색히', '새퀴', '개샛기', '벙신', '병쉰', '병싄', '비융신', '벼엉신', '븅', '싀발', '씻팔', '씹알', '씨벨', '씨뱅', '씹쌔', '시팍', '죶', '젼나', '쥰나', '졸라', '엿먹어', '엿먹으',
  '씨bal', '시bal', 'ㅆbal', '병sin', 'ㅅlㅂ', 'ㅆl발', 'lb놈', 'lb새끼', 'lb롬', '씨b', '시b',
  '따먹', '꼴리', '꼴린', '꼴림', '꼴려', '보빨', '육변기', '빨통', '젖통', '젖탱', '갈보', '떡치', '떡쳤', '화냥년',
  '조샌징', '쪽빠리', '똥남아', '맘충', '일베충', '메갈년', '메갈충', '된장녀', '김치남', '꼴페미', '페미년', '한녀', '좌빨', '우빨', '수꼴', '대깨문', '문재앙', '닥그네', '닭근혜', '쥐박이', '토착왜구',
  '쳐맞', '처맞', '쳐먹', '처먹', '뒈져', '뒈지', '뒈진', '뒈질', '뒤져라', '디져라', '나가뒤져', '나가죽어', '자살해라',
  '대가리', '대갈빡', '대갈통', '눈깔', '빨갱아', '씹아', '뇬', '센징', '똥양인', '조ㅈ만', '인간쓰레기', '쓰레기새끼', '쓰레기년', '쓰레기놈', '개돼지', '벌레새끼']
const MORE_SAFE2 = ['새까맣', '새까만', '새까매', '족까지', '개같이벌', '좀물어',
  '따먹기', '한녀석', '갈보리', '수꼴찌', '맘충분', '미처맞', '미처먹', '인색히', '궁색히', '졸라서', '졸라대', '졸라댔', '졸라도', '졸라야', '졸라매', '졸라맸', '졸라맨', '졸라봤', '졸라볼', '졸라달', '졸라보', '생선대가리', '콩나물대가리', '못대가리', '성냥대가리', '북어대가리', '명태대가리', '메갈로', '시벨리우스', '눈깔사탕', '라이센징']
// 띄어쓰기를 건너서는 잡지 않는 낱말: '우리 조 낸 보고서' · '착한 녀석' · '김씨 B조' 같은 말에 걸려요
const SOLID_ONLY = new Set(['조낸', '한녀', '씨b', '시b', '븅', '죶', '따먹', '졸라', '수꼴', '우빨', '맘충', '떡치', '떡쳤', '쳐맞', '처맞', '쳐먹', '처먹'])
// 자음 하나로 시작하는 줄임(ㅈ밥 · ㅈ도 모르네): 낱말이 거기서 시작할 때만 잡아요 ('ㅇㅈ도 안 함'은 그대로)
const LEAD_WORDS = ['ㅈ밥', 'ㅈ도', 'ㅈ됐', 'ㅈ됨', 'ㅈ된', 'ㅈ될', 'ㅈ되', 'ㅈ폐', 'ㅈ빠', 'ㅈ소', 'ㅈ만', 'ㅈ나']
// 영문으로 쓴 욕: 낱말 단위로만 잡아요 (boastful 안의 stfu · retardation 안의 retard · Bereshith 안의 shit 은 그대로)
const LATIN_RE = /(?<![a-z])(?:shibal|ssibbal|sibbal|byungsin|byeongsin|gaesaekki|gaesekki|jotgat|f[*x@#]{1,2}c?k|fuxk|sh[*x@#]t|b[*x@#]tch|shit|bullshit|asshole|stfu|bastard|nigger|nigga|retard)(?:s|es|ed|ty|ting|ing|er|ers|head)?(?![a-z])/gi
// 자음만으로 된 줄임 욕 (그 덩어리가 통째로 이런 줄임과 ㅋㅎㅠㅜ 로만 되어 있을 때)
const MORE_JAMO = ['ㅅㅃ', 'ㅈㄹㄴ', 'ㄱㅅㄲ', 'ㄱㅆㄲ', 'ㅁㅊㄴ', 'ㅁㅊㄴㅇ', 'ㅁㅊㅅㄲ', 'ㄲㅈ', 'ㄷㅊ', 'ㅈㄲ', 'ㅆㄹㄱ', 'ㅅㅂㄴ', 'ㅆㅂㄴ', 'ㅅㅂㄹㅁ', 'ㅆㄴ', 'ㅅㅂㅅㄲ', 'ㅆㅂㅅㄲ', 'ㅂㅅㅅㄲ']

// ── 숨긴 꼴 풀기 ──
// 낱말을 더 모으는 것보다, 욕을 숨기는 흔한 방법 네 가지를 풀어서 같은 사전과 한 번 더 견줘요:
//   사이에 끼운 글자(시1발 · 시*발 · 시ㅡ발) · 늘인 글자(씨이이발 · 병시인) · 풀어 쓴 자모(ㅅㅣ발 · 새ㄲㅣ) · 영어 자판으로 친 것(tlqkf · qudtls)
// 이렇게 푼 글에서는 띄어쓰기를 건너는 것을 잡지 않아요 ('오후 3시 1발' · '혹시 이발했어?'가 걸리지 않게).
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
const VV = { ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ' }
const syl = (c, v, j = 0) => String.fromCharCode(0xac00 + (c * 21 + v) * 28 + j)
const isSyl = (ch) => ch.length === 1 && ch >= '가' && ch <= '힣'
const sylParts = (ch) => {
  const n = ch.charCodeAt(0) - 0xac00
  return [Math.floor(n / 588), Math.floor((n % 588) / 28), n % 28]
}
// 낱자(자음 · 모음)를 글자로 모아요: it = [{ c, x, sp, from, to }] (x: 한글이 아닌 것 · sp: 앞에 띄어쓰기가 있었는지)
function compose(it) {
  const out = []
  let changed = false
  const jamo = (z) => z && !z.x && !z.sp
  for (let i = 0; i < it.length; i++) {
    const A = it[i]
    const ci = A.x || A.c.length !== 1 ? -1 : CHO.indexOf(A.c)
    const B = it[i + 1]
    if (ci >= 0 && jamo(B) && JUNG.includes(B.c)) {
      let v = B.c
      let k = i + 2
      if (jamo(it[k]) && VV[v + it[k].c]) v = VV[v + it[k++].c]
      let j = 0
      const D = it[k]
      const E = it[k + 1]
      if (jamo(D) && JONG.indexOf(D.c) > 0 && !(jamo(E) && JUNG.includes(E.c))) {
        j = JONG.indexOf(D.c)
        k++
      }
      out.push({ c: syl(ci, JUNG.indexOf(v), j), x: 0, sp: A.sp, from: A.from, to: it[k - 1].to })
      i = k - 1
      changed = true
    } else out.push(A)
  }
  return changed ? out : null
}
// 더 접은 모양 { s, a, b, ws } — 달라진 것이 없으면 null (대부분의 글)
export function tight(text) {
  const src = String(text ?? '')
  const skip = new Uint8Array(src.length)
  for (const m of src.matchAll(URL_RE)) skip.fill(1, m.index, m.index + m[0].length)
  let it = []
  let sp = 1
  for (let i = 0; i < src.length;) {
    const cp = String.fromCodePoint(src.codePointAt(i))
    const to = i + cp.length
    if (skip[i] || /\s/.test(cp)) sp = 1
    else {
      if (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(cp)) it.push({ c: cp, x: 0, sp, from: i, to })
      else it.push({ c: [...String(BAD.single[cp] ?? BAD.single[cp.toLowerCase()] ?? cp).toLowerCase()].filter((ch) => KEEP.test(ch)).join(''), x: 1, sp, from: i, to })
      sp = 0
    }
    i = to
  }
  let changed = false
  const c1 = compose(it)
  if (c1) {
    it = c1
    changed = true
  }
  // 한글 사이에 띄어쓰기 없이 끼운 것(다른 글자 3개까지 · 홀로 선 모음 · ㅇ)은 빼요
  const filler = (z) => z.x || (z.c.length === 1 && (JUNG.includes(z.c) || z.c === 'ㅇ'))
  const o2 = []
  for (let i = 0; i < it.length; i++) {
    const A = it[i]
    const prev = o2.at(-1)
    if (prev && !prev.x && !A.sp && filler(A)) {
      let k = i
      let len = 0
      while (k < it.length && !it[k].sp && filler(it[k]) && (len += it[k].to - it[k].from) <= 3) k++
      const N = it[k]
      if (N && !N.x && !N.sp && !filler(N) && len <= 3) {
        i = k - 1
        changed = true
        continue
      }
    }
    o2.push(A)
  }
  // 끼운 것을 뺀 뒤 다시 한 번 낱자를 모으고(시ㅂ1ㅏㄹ 같은 꼴), 늘인 글자를 줄여요: 씨+이 → 씨 · 시+인 → 신 · 조+온 → 존
  const o3 = []
  for (const A of compose(o2) || o2) {
    const p = o3.at(-1)
    if (p && !A.sp && isSyl(p.c) && isSyl(A.c)) {
      const [pc, pv, pj] = sylParts(p.c)
      const [ac, av, aj] = sylParts(A.c)
      if (pj === 0 && ac === 11 && av === pv) {
        o3[o3.length - 1] = { ...p, c: syl(pc, pv, aj), to: A.to }
        changed = true
        continue
      }
    }
    o3.push(A)
  }
  if (!changed) return null
  let s = ''
  const a = []
  const b = []
  const ws = [1]
  for (const z of o3) for (const ch of z.c) {
    ws[s.length] = ws[s.length] || (z.sp && ch === z.c[0] ? 1 : 0)
    s += ch
    a.push(z.from)
    b.push(z.to)
  }
  ws[0] = 1
  ws[s.length] = 1
  return { s, a, b, ws: Uint8Array.from({ length: s.length + 1 }, (_, i) => ws[i] || 0) }
}
// 영어 자판(두벌식)으로 친 한글: tlqkf → 시발 · qudtls → 병신. 글자로 다 모이지 않으면 '' (보통 영어 낱말)
const KEYS = { q: 'ㅂ', w: 'ㅈ', e: 'ㄷ', r: 'ㄱ', t: 'ㅅ', y: 'ㅛ', u: 'ㅕ', i: 'ㅑ', o: 'ㅐ', p: 'ㅔ', a: 'ㅁ', s: 'ㄴ', d: 'ㅇ', f: 'ㄹ', g: 'ㅎ', h: 'ㅗ', j: 'ㅓ', k: 'ㅏ', l: 'ㅣ', z: 'ㅋ', x: 'ㅌ', c: 'ㅊ', v: 'ㅍ', b: 'ㅠ', n: 'ㅜ', m: 'ㅡ', Q: 'ㅃ', W: 'ㅉ', E: 'ㄸ', R: 'ㄲ', T: 'ㅆ', O: 'ㅒ', P: 'ㅖ' }
// 영어 자판으로 친 것은 이 낱말들이 나올 때만 잡아요: 영어 낱말도 우연히 한글로 풀리는 일이 있어서요 (rotor → 개색)
const KEY_CORE = /시발|씨발|시팔|씨팔|씨바|병신|지랄|존나|졸라|좆|개새끼|새끼|미친놈|미친년|닥쳐|꺼져|느금마|니애미|엠창|씹/
export function fromKeys(word) {
  const w = word === word.toUpperCase() ? word.toLowerCase() : word // CAPS LOCK 으로 친 것
  const it = [...w].map((ch, i) => ({ c: KEYS[ch] ?? KEYS[ch.toLowerCase()] ?? '?', x: 0, sp: 0, from: i, to: i + 1 }))
  const out = compose(it)
  return out && out.every((z) => isSyl(z.c)) && out.length >= 2 ? out.map((z) => z.c).join('') : ''
}
const JAMO_ONLY = /^[ㄱ-ㅎ]{2,}$/ // 자음만으로 된 줄임 (ㅅㅂ · ㅈㄹ): 다른 줄임말에 섞인 것(ㅇㅈㄹㅇ = 인정 ㄹㅇ)은 잡지 않아요
const JAMO = /[ㄱ-ㅎㅏ-ㅣ]/
const VERBISH = new Set(['보지', '자지']) // 따로 쓴 '보지' · '자지'는 '이따 보지 뭐' · '먼저 자지 그래'일 때가 많아서 그대로 둬요 (보지가 · 자지를 처럼 붙으면 가려요)
// 낱말 끝이 우연히 겹치는 꼴: 남자지만 · 혼자지요 · 부자지간, 알아보지 · 물어보지 · 보지 않았어요
const SAFE_RE = [/자지(?:만|요|간|않|못|마|말)/g, /(?:과|남|여|혼|의|모|부|제|기|타|학|환|글|문|한|숫|효|손|승|패|상|독|저|피|액|탁|박|전|원|분|사|림)자지/g, /[아어여해와워봐러]보지/g, /보지(?:않|못|마|말|도않|도못|는않|는못|를않|를못)/g]

// 글을 사전과 견줄 모양으로 접어요: s = 접은 글자열, a[i] · b[i] = 접은 글자 i 가 원문의 어디서 어디까지였는지
export function fold(text) {
  const src = String(text ?? '')
  const skip = new Uint8Array(src.length)
  for (const m of src.matchAll(URL_RE)) skip.fill(1, m.index, m.index + m[0].length) // 주소는 빼요
  let s = ''
  const a = []
  const b = []
  const push = (str, from, to) => {
    for (const ch of str) for (const c of ch.toLowerCase()) if (KEEP.test(c)) {
      s += c
      a.push(from)
      b.push(to)
    }
  }
  for (let i = 0; i < src.length;) {
    if (skip[i]) {
      i++
      continue
    }
    const hit = MULTI.find(([k]) => src.startsWith(k, i))
    if (hit) {
      push(hit[1], i, i + hit[0].length)
      i += hit[0].length
      continue
    }
    const cp = String.fromCodePoint(src.codePointAt(i))
    push(BAD.single[cp] ?? BAD.single[cp.toLowerCase()] ?? cp, i, i + cp.length)
    i += cp.length
  }
  return { s, a, b }
}

// skip: 가리지 않을 말(운영진이 더한 예외) · extra: 더할 낱말(운영진이 더한 것)
export function makeProf({ skip = [], extra = [] } = {}) {
  const f = (w) => fold(w).s
  const skipSet = new Set(skip.map(f))
  const skipF = [...MORE_SAFE.filter((x) => !SAFE_DROP.includes(x)), ...MORE_SAFE2, ...skipSet].filter(Boolean)
  const sticky = (re) => re && new RegExp(re.source, 'y')
  const jamoWords = []
  const cats = [
    ['general', [...BAD.words.general, ...BAD.words.list, ...MORE_WORDS], BAD.safe.general],
    ['sexual', BAD.words.sexual, BAD.safe.sexual],
    ['belittle', BAD.words.belittle, BAD.safe.belittle],
    ['race', BAD.words.race, BAD.safe.race],
    ['parent', BAD.words.parent, BAD.safe.parent],
  ].map(([k, all, safe]) => {
    const words = all.filter((w) => !DROP.has(w))
    jamoWords.push(...words.filter((w) => JAMO_ONLY.test(w) && !skipSet.has(w)))
    const re = alt(words.filter((w) => !JAMO_ONLY.test(w)))
    return { k, n: words.length, re, reY: sticky(re), safe: alt([...safe, ...skipF]) }
  })
  jamoWords.push(...MORE_JAMO.filter((w) => !skipSet.has(w)))
  const leadF = LEAD_WORDS.filter((w) => !skipSet.has(w))
  cats.push({ k: 'lead', n: leadF.length + MORE_JAMO.length, re: alt(leadF), reY: sticky(alt(leadF)), safe: alt(skipF), lead: true })
  // 운영진이 더한 낱말은 받은 자료의 '헷갈리기 쉬운 말'에 지워지지 않게 따로 견줘요 (운영진이 적은 예외만 적용)
  const extraF = extra.map(f).filter((x) => x.length >= 2)
  if (extraF.length) cats.push({ k: 'extra', n: extraF.length, re: alt(extraF), reY: sticky(alt(extraF)), safe: alt([...skipSet].filter(Boolean)) })
  const emoji = alt(BAD.emoji)
  const jamoRe = alt(jamoWords)
  const jamoRun = jamoRe && new RegExp(`^(?:[ㅋㅎㅠㅜ]*(?:${jamoRe.source}))+[ㅋㅎㅠㅜ]*$`) // 줄임 욕과 웃음 · 울음 글자로만 된 덩어리
  // 접은 글 하나를 사전과 견줘요. solid: 띄어쓰기를 건너는 것은 잡지 않아요 (숨긴 꼴을 푼 글 · 영어 자판)
  function scan(src, { s, a, b }, ws, ranges, solid) {
    const blank = (m) => '\u0000'.repeat(m.length)
    const nextWs = (i) => {
      let k = i + 1
      while (!ws[k]) k++
      return k
    }
    for (const c of cats) {
      if (!c.re) continue
      let t = c.safe ? s.replace(c.safe, blank) : s
      if (c.k !== 'extra') for (const r of SAFE_RE) t = t.replace(r, blank)
      c.re.lastIndex = 0
      let m
      while ((m = c.re.exec(t))) {
        const i = m.index
        let j = i + m[0].length - 1
        if (c.lead && !ws[i]) continue
        // 띄어쓰기를 건너 이어 붙인 것은 '시 발'처럼 낱말째 띄운 것만 잡아요 ('다시 발표' · '작년에 비해' · '표시 방법'은 그대로 둬요)
        if (nextWs(i) <= j && (solid || c.lead || SOLID_ONLY.has(m[0]) || !(ws[i] && ws[j + 1]))) {
          c.reY.lastIndex = i
          const m2 = c.reY.exec(t.slice(0, nextWs(i))) // 띄어쓰기를 넘지 않는 짧은 낱말이 있는지 (씨발 놈아 → 씨발)
          if (!m2) {
            c.re.lastIndex = i + 1
            continue
          }
          j = i + m2[0].length - 1
          c.re.lastIndex = j + 1
        }
        if (VERBISH.has(t.slice(i, j + 1)) && ws[i] && ws[j + 1]) continue
        ranges.push([a[i], b[j]])
      }
    }
    if (jamoRun) for (let i = 0; i < s.length;) {
      if (!JAMO.test(s[i])) {
        i++
        continue
      }
      // 자모 덩어리를 통째로 보고('ㅅ ㅂ'), 아니면 띄어 쓴 조각마다 봐요('ㅇㅈ ㅅㅂ')
      let z = i + 1
      while (z < s.length && JAMO.test(s[z])) z++
      const parts = jamoRun.test(s.slice(i, z)) && !(solid && nextWs(i) < z) ? [[i, z]] : []
      if (!parts.length) for (let x = i; x < z;) {
        let y = x + 1
        while (y < z && !ws[y]) y++
        parts.push([x, y])
        x = y
      }
      for (const [x, y] of parts) {
        const run = s.slice(x, y)
        if (jamoRun.test(run)) for (const m of run.matchAll(jamoRe)) ranges.push([a[x + m.index], b[x + m.index + m[0].length - 1]])
      }
      i = z
    }
  }
  // 원문에서 가릴 자리들 [시작, 끝) — 겹치면 하나로 합쳐요
  function find(text) {
    const src = String(text ?? '')
    if (!src.trim()) return []
    const F = fold(src)
    const ranges = []
    // ws[i] = 접은 글자 i 앞에 원문에서는 띄어쓰기 · 줄바꿈이 있었는지 (낱말이 시작하는 자리)
    const ws = new Uint8Array(F.s.length + 1)
    ws[0] = ws[F.s.length] = 1
    for (let i = 1; i < F.s.length; i++) if (F.a[i] > F.b[i - 1] && /\s/.test(src.slice(F.b[i - 1], F.a[i]))) ws[i] = 1
    scan(src, F, ws, ranges, false)
    // 숨긴 꼴을 풀어서 한 번 더 (달라진 글만)
    const T = tight(src)
    if (T && T.s !== F.s) scan(src, T, T.ws, ranges, true)
    // 영어 자판으로 친 한글 (영문 4~40자 덩어리)
    for (const m of src.matchAll(/[A-Za-z]{4,40}/g)) if (KEY_CORE.test(fromKeys(m[0]))) ranges.push([m.index, m.index + m[0].length])
    // s발 · c발: 접은 글에서는 '('도 c 로 바뀌어서('(발이 닿게'), 원문의 글자로 봐요
    for (const m of src.matchAll(/(?<![A-Za-z0-9가-힣])[sScC]발/g)) ranges.push([m.index, m.index + 2])
    // 영문으로 쓴 욕 (주소 안의 것은 빼요)
    for (const m of src.replace(URL_RE, (u) => ' '.repeat(u.length)).matchAll(LATIN_RE)) ranges.push([m.index, m.index + m[0].length])
    if (emoji) for (const m of src.matchAll(emoji)) ranges.push([m.index, m.index + m[0].length])
    ranges.sort((x, y) => x[0] - y[0] || x[1] - y[1])
    const out = []
    for (const r of ranges) {
      const last = out.at(-1)
      if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
      else out.push([...r])
    }
    return out
  }
  // 그 낱말만 ▒ 로 가려요 (띄어쓰기 · 줄바꿈은 그대로) · words = 가린 낱말들 (운영진이 볼 것)
  function mask(text) {
    const src = String(text ?? '')
    const rs = find(src)
    if (!rs.length) return { text: src, words: [] }
    let out = ''
    let at = 0
    const words = []
    for (const [x, y] of rs) {
      out += src.slice(at, x) + [...src.slice(x, y)].map((ch) => (/\s/.test(ch) ? ch : MASK)).join('')
      words.push(src.slice(x, y).replace(/\s+/g, ' ').trim().slice(0, 20))
      at = y
    }
    return { text: out + src.slice(at), words: [...new Set(words)] }
  }
  return { find, mask, counts: Object.fromEntries(cats.map((c) => [c.k, c.n])) }
}

// node lib/prof.mjs → 스스로 점검 (욕은 가리고, 흔한 말은 그대로 두는지)
if (process.argv[1]?.endsWith('prof.mjs')) {
  const P = makeProf()
  const bad = ['아 씨발 진짜', '시.발 뭐야', 'ㅅㅂ 망했다', '병신 같네', '개새끼야', '존나 어렵다', '지랄하네', '좆같다', 'ㅂㅅ아', '아 시 발 진짜', 'ㅅㅂㅋㅋㅋ', 'ㅅ ㅂ', '아 ㅈㄴ 어렵네', '병 신 아', '찐따 같아', '씨발 놈아 뭐래', 'ㅇㅈ ㅅㅂ',
    // 숨긴 꼴: 사이에 끼운 글자 · 늘인 글자 · 풀어 쓴 자모 · 영어 자판 · 비슷한 글자 · 초성 줄임
    '시1발', '씨1발 진짜', '병1신아', '시@발', '시-발', '시_발', '시*발', '시/발', '시!발', '조센1징', '시ㅡ발', '씨ㅣ발',
    '씨이이이발', '병시인아', '조온나 어렵다', '지이랄하네', '미치인놈',
    'ㅅㅣ발', 'ㅆㅣ발', 'ㅅㅣㅂㅏㄹ', 'ㅈㅣ랄하네', '새ㄲㅣ야', 'ㅅㅐ끼야',
    'qudtls', 'whssk 어렵네', 'rotoRl', 'TLQKF', 'alclssha',
    'shibal', 'ssibbal', 'f*ck', 'fxxk you', 'shit', 'asshole', 'stfu',
    '씨bal', 's발', 'c발 진짜', '병sin', '18놈', '씻팔', '씹알', '젼나', '쥰나 웃겨', '븅아', '병쉰',
    'ㄱㅅㄲ', 'ㅁㅊㄴ', 'ㄲㅈ', 'ㄷㅊ', 'ㅆㄹㄱ', 'ㅅㅂㄴ', 'ㅈ밥이네', 'ㅈ도 모르네', 'ㅈ됐다',
    // 더한 낱말
    '따먹고 싶다', '쳐맞을래', '뒈져라', '보빨', '육변기', '좌빨', '대깨문', '맘충', '쪽빠리', '색히야', '조낸 웃겨', '씹덕 같아', '엿먹어', '자살해라', '돌대가리냐', '대가리 깨진다', '졸라 어렵다', '처먹어라', '빨갱아', '눈깔 똑바로 떠', '미친뇬']
  const good = ['공지 봤어요', '운영자님 감사합니다', '그렇게 이야기했는데', '어떻게 이렇게 됐지', '작년에 비해 성적이 올랐어요', '인성 교육 시간', '성교육 받았어요', '자료 공유방 만들었어요', '수험 번호로 확인해요', '게임에 미쳐서', '수업에 미리 가요', '표시 방법 알려 주세요', '도시 불빛', '잠시 불 끄고', '몇 개 년도 기출', '질병 신고', '병 신청', '새까맣게 탔어요', '좀 물어볼게', '가족까지 왔어요', '이 년 동안 준비했어요', '식물의 씨방과 밑씨', '호모 사피엔스', '엄마를 졸라서 샀어요', '머리가 쑤셔요', 'ㅇㅈ ㄹㅇ', 'ㅇㅈㄹㅇ', 'ㅇㅈ ㄴㄴ', 'ㄱㅅㅂ니다', '글씨 바르게 써요', '솜씨 발휘', '택시 불러', '응시 방법', '새 끼니', '개 색깔', '닥 쳐다보지 마', '하루 세 끼 다 먹었어요', '고환율 시대', '남자지만 괜찮아요', '혼자지만 열심히', '교사한테는 학생이 제자지만', '부자지간', '알아보지 않았어요', '물어보지 그랬어', '쳐다보지 마세요', '아직 보지도 않았어요', '마스터했어요', '거시기 뭐더라', '세끼 다 먹었다', '이따 보지 뭐', '영화 뭐 보지?', '먼저 자지 그래', '과자지 그게', '동성애자 인권','다시 발표해요', '수학의 시발점', '영화를 보지 못했어요', '아직 해 보지 않았어요', '잠을 자지 않았어요', '새끼 고양이가 귀여워요', '2018년 수능 18번 문제', '오늘 18쪽까지 풀었어요', '개발자가 되고 싶어요', '시험 범위가 너무 많아요', '수행평가 발표 순서 어떻게 정해요?', '역시 발표는 떨려요', '혹시 발표 자료 있어요?', '미국 여행 가고 싶다', '친구랑 떡볶이 먹었어요', '고르지 못한 날씨', '씨앗을 심었어요', '시발역에서 탔어요',
    // 숨긴 꼴을 풀다가 멀쩡한 말을 가리면 안 되는 것
    '오늘 1시 발표예요', '오후 3시 1발 장전', '다시 1번부터 풀어요', '병 1개 신청했어요', '3학년 1반', '8시 발표 준비', '2018년 18번', 'C 발음이 어려워요', 'abc 발표 순서', '김씨 B조예요',
    '투병 시인의 시', '시인이 되고 싶어요', '2인분 시켰어요', '기이한 일이에요', '미이라 영화 봤어요', '주우면 임자', '혹시 이발했어?', '아아 마이크 테스트',
    'ㅋㅋㅋㅋ', 'ㅇㅇ ㄱㅅ', 'ㅠㅠ 힘들다', 'ㄱㄱ', 'ㅇㅈ도 안 함', 'ㅇㅋ ㄱㄷ',
    'hello world', 'python print', 'dkssud', 'rkatkgkqslek', 'english class', 'push it', 'wash it', 'Mississippi', 'assignment', 'passion', 'grass', 'cocktail', 'sibling', 'class', 'title', 'think', 'qkrtn',
    '땅따먹기 했어요', '농담 따먹기', '가방을 뒤져 봤어요', '걸레로 닦았어요', '착한 녀석', '귀여운 한 녀석', '사재기 하지 마요', '청소년들', '소년들', '쉑쉑버거', '홍어 삼합', '꼴찌 했어요', '시벨리우스', '갈보리 교회', '점수 꼴찌', '내 맘 충분히', '미처 먹지 못했어요', '미처 맞추지 못했어요', '인색히 굴지 마', '우리 조 낸 보고서', '생선 대가리', '콩나물 대가리', '엄마를 졸라서 샀어요', '허리띠를 졸라매고', '졸라맨 그림', '떡 치는 소리', '엿 먹고 싶다', '메갈로돈', '한남동', '젖소', '주사를 맞았어요', '게임에서 보스를 죽여 버렸어', '서 있어요 (발이 창 테두리에 닿게)', 'iOS 발표 자료', '눈깔사탕 먹었어요', '라이센징 계약']
  let fail = 0
  for (const t of bad) if (!P.find(t).length) fail += console.log('못 잡음:', t) || 1
  for (const t of good) if (P.find(t).length) fail += console.log('잘못 가림:', t, '→', P.mask(t).text) || 1
  console.log(fail ? `문제 ${fail}개` : `욕 ${bad.length}개는 가리고, 흔한 말 ${good.length}개는 그대로 둬요`)
  process.exit(fail ? 1 : 0)
}
