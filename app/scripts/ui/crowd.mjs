// 사람이 많은 같이 공부하기 방: 300명쯤이 한 방에서 공부할 때 PC · 태블릿 세로 · 태블릿 가로 · 휴대폰 화면을 찍고 옆으로 넘침을 봐요
//   node scripts/ui/crowd.mjs [사진 폴더] [사람 수]   (빈 자료로 따로 띄운 서버만 써요 · 8084 는 건드리지 않아요)
import { join } from 'node:path'
import { chromium, startServer, browserKit, PWD, TEST } from './lib.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'crowd')
const N = Number(process.argv[3] || 300)
const SUBJ = ['국어', '영어', '수학', '과학', '사회', '코딩', '기타']
const SAY = ['같이 공부해요', '화이팅!', '오늘 목표 3시간', '수학 하는 중', '조금만 더 하자', '영어 단어 50개 끝', '10분만 쉬고 올게요']
const { BASE, stop, log } = await startServer({ TRUST_PROXY: '1', STAFF_2FA: 'off' })
const bad = []
const must = (ok, msg) => ok || bad.push(msg)

// 사람마다 다른 IP (한 IP 가입은 1시간에 60명까지라)
function person(i) {
  let jar = ''
  const ip = `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`
  const call = async (method, path, body) => {
    const r = await fetch(BASE + path, { method, headers: { 'content-type': 'application/json', 'x-moyeobom': '1', 'x-forwarded-for': ip, cookie: jar }, body: body ? JSON.stringify(body) : undefined })
    const set = r.headers.get('set-cookie')
    if (set) jar = set.split(';')[0]
    const data = await r.json()
    if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${JSON.stringify(data)}`)
    return data
  }
  call.jar = () => jar
  return call
}
const FAM = '김이박최정강조윤장임한오서신권황안송류홍'
const GIV = ['민수', '서연', '지훈', '하은', '도윤', '지우', '예준', '수아', '시우', '지민', '유진', '준서', '채원', '현우', '다인']
async function join1(i, room, subject) {
  const call = person(i + 1)
  const birth = `${new Date().getFullYear() - (14 + (i % 5))}-03`
  const login = `crowd${i}`
  for (let k = 0; ; k++) {
    // 같이 가입하는 사람이 같은 이름표를 먼저 가져가면(409) 다시 뽑아요
    const d = await call('GET', `/api/names/draw?kind=${i % 3 ? '동물' : '빵'}&birth=${birth}`)
    try {
      await call('POST', '/api/signup', { name: FAM[i % FAM.length] + GIV[(i * 7) % GIV.length], login, password: PWD(login), birth, ...d.tag, agree: true })
      break
    } catch (e) {
      if (k > 4 || !/tagtaken/.test(e.message)) throw e
    }
  }
  await call('POST', '/api/study/start', { subject, room })
  return call
}

const t0 = Date.now()
const crowd = []
for (let i = 0; i < N; i += 25) crowd.push(...(await Promise.all(Array.from({ length: Math.min(25, N - i) }, (_, k) => join1(i + k, (i + k) % 9 === 8 ? 'exam' : 'all', SUBJ[(i + k) * 5 % 7])))))
// 채팅은 넷 중 하나가 켜고, 몇 명은 한 마디씩
for (const [k, c] of crowd.entries()) if (k % 4 === 0) await c('POST', '/api/study/chat', { on: true })
for (let k = 0; k < 8; k++) await crowd[k * 4]('POST', '/api/study/room/all/chat', { body: SAY[k % SAY.length] })
// 모임이 많을 때(30개씩 나눠 보기 · 찾기): 열두 명이 세 개씩 36개 (대표는 3개까지)
for (let k = 0; k < 12; k++) for (let j = 0; j < 3; j++) await crowd[k]('POST', '/api/meets', { name: `스터디 ${k * 3 + j + 1}`, intro: '' })
const me = await join1(N + 1, 'all', '코딩')
await me('POST', '/api/study/chat', { on: true })
for (const text of ['수학 문제집 3쪽', '영어 단어 30개']) await me('POST', '/api/todos', { text, subject: text.startsWith('수학') ? '수학' : '영어' })
console.log(`${N + 1}명 만들고 공부 시작 · ${((Date.now() - t0) / 1000).toFixed(1)}초`)

const b = await chromium.launch({ channel: 'chrome' })
const { errs, open, visit, shot, wideOf } = browserKit(b, BASE, OUT)
const DEV = [['PC', '', { w: 1440, h: 900 }], ['태블릿 세로', 'm', { phone: true, w: 820, h: 1180 }], ['태블릿 가로', 'm', { phone: true, w: 1180, h: 820 }], ['휴대폰', 'm', { phone: true, w: 390, h: 844 }]]
// 기다리기: waitForFunction 은 CSP(eval 금지)에 막혀서 evaluate 로 물어봐요
const until = async (p, fn, arg, what) => {
  for (let i = 0; i < 80; i++) {
    if (await p.evaluate(fn, arg)) return
    await p.waitForTimeout(100)
  }
  throw new Error(`기다려도 안 돼요: ${what}`)
}
const wide = async (p, what) => {
  const w = await wideOf(p)
  must(!w, `${what}: 옆으로 넘쳐요 ${w}`)
}
const r0 = await me('GET', '/api/study/room/all')
const PAGES = Math.ceil(r0.total / 60)
const WORD = r0.people.find((x) => !x.me).name.split(' ').at(-1) // 동물 · 빵 이름 하나로 찾기
const WANT = (await me('GET', `/api/study/room/all?q=${encodeURIComponent(WORD)}`)).total
try {
  for (const [name, path, o] of DEV) {
    const p = await open({ who: me, ...o })
    await visit(p, `${path}#/room/all`, '.rseats')
    await p.waitForTimeout(400)
    const seats = await p.$$eval('.rseats .seat', (xs) => xs.length)
    must(seats === 60, `${name}: 첫 쪽 자리가 60개가 아니에요 (${seats})`)
    must((await p.$$('.rpages a')).length === PAGES, `${name}: 쪽이 ${PAGES}개가 아니에요`)
    must(await p.$('.rseats .seat.me'), `${name}: 내 자리(001)가 첫 쪽에 없어요`)
    await wide(p, `${name} 방`)
    await shot(p, `방 · ${name}`)
    if (name === 'PC') {
      await p.click('.rpages a >> nth=1')
      await until(p, () => document.querySelector('.rseats .sno')?.textContent === '061', null, '둘째 쪽 (061번부터)')
      await shot(p, '방 · PC · 61–120 쪽')
      await p.click('.rfc[data-v="수학"]')
      await until(p, () => document.querySelector('.rfc.on')?.dataset.v === '수학' && [...document.querySelectorAll('.rseats .ssub')].every((x) => x.textContent === '수학'), null, '수학만 거르기')
      must(await p.$eval('.rseats .sno', (x) => x.textContent !== '001'), '수학만 걸렀는데 자리 번호가 다시 001부터예요')
      await shot(p, '방 · PC · 수학만')
      await p.click('.rfc[data-v=""]')
      await until(p, () => document.querySelectorAll('.rseats .seat').length === 60, null, '전체로 되돌리기')
      await p.evaluate(() => { document.querySelector('[data-bind="form.rq"]').__keep = 1 }) // 찾는 동안 칸이 새로 생기면 한글 조합(ㅅ → 수 → 숙)이 끊겨요
      await p.click('[data-bind="form.rq"]')
      await p.keyboard.type(WORD, { delay: 60 })
      await until(p, (n) => document.querySelectorAll('.rseats .seat').length === n, Math.min(60, WANT), `이름표 찾기 '${WORD}' ${WANT}명`)
      const f = await p.evaluate(() => ({ b: document.activeElement?.dataset?.bind, v: document.activeElement?.value, k: document.activeElement?.__keep }))
      must(f.b === 'form.rq' && f.v === WORD && f.k === 1, `찾는 동안 찾기 칸이 새로 생기거나 초점 · 글이 사라져요 ${JSON.stringify(f)}`)
      must(await p.$eval('.rfind a', (x) => getComputedStyle(x).display !== 'none'), '찾는 글이 있는데 지우기(×)가 안 보여요')
      await shot(p, `방 · PC · 이름표 찾기`)
      await p.click('[data-act="roomQClear"]')
      await until(p, () => document.querySelectorAll('.rseats .seat').length === 60, null, '찾기 지우기')
      must(await p.$eval('.rfind a', (x) => getComputedStyle(x).display === 'none'), '찾기를 지웠는데 지우기(×)가 그대로예요')
      await p.click('.rvt [data-v="list"]')
      await p.waitForSelector('.rlist .prow')
      must((await p.$$('.rlist .prow')).length === 60, 'PC 목록이 60줄이 아니에요')
      await wide(p, 'PC 목록')
      await shot(p, '방 · PC · 목록')
      await p.click('.rvt [data-v="seat"]')
      await p.click('.rtabs [data-v="chat"]')
      await p.waitForSelector('.chatbox [data-chat] .chatl')
      await shot(p, '방 · PC · 채팅 탭')
      await p.click('.rtabs [data-v="people"]')
      await p.click('.rseats .seat:not(.me) .chr >> nth=3')
      await p.waitForSelector('.s-cheer .chwho')
      await shot(p, '방 · PC · 응원 보내기')
      await p.keyboard.press('Escape')
    }
    if (name === '태블릿 세로') {
      await p.click('.rtabs [data-v="todo"]')
      await p.waitForSelector('.rbody .rtodo .td')
      await shot(p, '방 · 태블릿 세로 · 할 일 탭')
      await p.click('.rtabs [data-v="chat"]')
      await p.waitForSelector('.chatbox [data-chat] .chatl')
      await wide(p, '태블릿 세로 채팅')
      await shot(p, '방 · 태블릿 세로 · 채팅 탭')
    }
    if (name !== 'PC' && name !== '태블릿 세로') {
      await p.click('.rvt [data-v="list"]')
      await p.waitForSelector('.rlist .prow')
      await wide(p, `${name} 목록`)
      await shot(p, `방 · ${name} · 목록`)
      await p.click('.rvt [data-v="seat"]')
    }
    if (name === '휴대폰') {
      await p.click('.rtabs [data-v="chat"]')
      await p.waitForSelector('.chatbox [data-chat] .chatl')
      await wide(p, '휴대폰 채팅')
      await shot(p, '방 · 휴대폰 · 채팅 탭')
    }
    await visit(p, `${path}#/study`, '.app')
    const wide2 = await wideOf(p)
    must(!wide2, `${name} 공부방: 옆으로 넘쳐요 ${wide2}`)
    const mates = await p.$('.mates')
    if (mates) await mates.scrollIntoViewIfNeeded()
    await shot(p, `공부방 · ${name} · 같이 공부 중`)
    // 모임 36개: 30개씩 · 더 보기 · 찾는 칸은 그대로 두고 카드만 바뀌어요
    await visit(p, `${path}#/meets`, '[data-mrest]')
    must((await p.$$('[data-mrest] .mcard')).length === 30, `${name} 모임: 처음에 30개가 아니에요`)
    must((await p.textContent('[data-act="meetMore"]').catch(() => '')).includes('30 / 36'), `${name} 모임: '모임 더 보기 · 30 / 36' 이 없어요`)
    await wide(p, `${name} 모임`)
    await shot(p, `모임 · ${name} · 30개씩`)
    if (name === '휴대폰' || name === 'PC') {
      await p.click('[data-act="meetMore"]')
      await until(p, () => document.querySelectorAll('[data-mrest] .mcard').length === 36, null, '모임 더 보기')
      must(!(await p.$('[data-act="meetMore"]')), `${name} 모임: 다 봤는데 더 보기가 남아요`)
      await p.evaluate(() => { document.querySelector('[data-mq]').__keep = 1 })
      await p.click('[data-mq]')
      await p.keyboard.type('스터디 3', { delay: 40 })
      await until(p, () => document.querySelectorAll('[data-mrest] .mcard').length === 8, null, "모임 찾기 '스터디 3' (3 · 30~36 여덟 개)")
      must(await p.evaluate(() => document.activeElement?.__keep === 1 && document.activeElement.value === '스터디 3'), `${name} 모임 찾기: 치는 동안 칸이 새로 생겨요(한글 조합이 끊겨요)`)
      must((await p.textContent('.mlh [data-res]')).startsWith('8개'), `${name} 모임 찾기: 개수가 8개로 안 바뀌어요`)
      await shot(p, `모임 · ${name} · 찾기`)
    }
    await p.context().close()
  }
} finally {
  await b.close()
  stop()
}
const all = [...bad, ...errs]
if (/\[모여봄\] (?:GET|POST)/.test(log())) all.push('서버 오류: ' + log().match(/\[모여봄\][^\n]*/)[0])
console.log(all.length ? `✗ ${all.join('\n✗ ')}` : `✓ 사람이 많은 방 · 네 기기 · 사진은 ${OUT}`)
process.exit(all.length ? 1 : 0)
