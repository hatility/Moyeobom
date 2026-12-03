// 링크 나누기 · 나눔 주소: /post/12 처럼 # 없는 주소로 들어와도 그 화면이 열리고(PC 는 /#/…, 휴대폰은 /m#/…),
//   머리줄의 '링크 나누기' 단추는 # 없는 주소를 복사해요 (메신저 미리보기가 그 쪽 그림 · 제목으로 떠요)
//   node scripts/ui/share.mjs [사진 폴더]
import { join } from 'node:path'
import { TEST, browserKit, chromium, member, startServer } from './lib.mjs'

const OUT = process.argv[2] || join(TEST, '.ui', 'share')
const { BASE, stop, log } = await startServer({ STAFF_2FA: 'off' })
const bad = []
const must = (ok, msg) => (ok ? console.log(`  ✓ ${msg}`) : (bad.push(msg), console.log(`  ✗ ${msg}`)))
try {
  const me = await member(BASE, 'share01', '김나눔', 16)
  const pid = (await me('POST', '/api/posts', { topic: '#공부', tag: '질문', title: '나눔 주소로 여는 글', body: '메신저로 보내도 이 글이 열려요' })).id
  const meet = (await me('POST', '/api/meets', { name: '나눔 시험 모임', intro: '주소로 들어와요' })).id
  const course = (await me('GET', '/api/edu')).courses[0]
  const lesson = course.lessons[0].id
  const br = await chromium.launch()
  const { errs, open, shot } = browserKit(br, BASE, OUT)
  const settle = async (p, sel) => {
    await p.waitForSelector(sel, { timeout: 8000 })
    await p.waitForTimeout(400)
  }

  // PC: 나눔 주소 → /#/… 로 바뀌고 그 화면이 열려요
  const pc = await open({ who: me })
  await pc.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE })
  await pc.goto(`${BASE}/post/${pid}`, { waitUntil: 'networkidle' })
  await settle(pc, '.phead h1')
  must(pc.url() === `${BASE}/#/post/${pid}` && (await pc.textContent('.phead h1')).includes('나눔 주소로 여는 글'), `PC: /post/${pid} → /#/post/${pid} 로 글이 열려요`)
  const btn = pc.locator('#main [data-act="share"]').first()
  must((await btn.getAttribute('aria-label')) === '링크 나누기' && (await btn.getAttribute('data-v')) === `/post/${pid}`, '글 머리줄에 이름 있는 링크 나누기 단추')
  await btn.click()
  await pc.waitForTimeout(300)
  must((await pc.evaluate(() => navigator.clipboard.readText())) === `${BASE}/post/${pid}` && /링크를 복사했어요/.test(await pc.textContent('#toast')), 'PC 에서 누르면 # 없는 주소를 복사하고 알려 줘요')
  await shot(pc, '01 PC 글 · 링크 나누기 복사')
  await pc.goto(`${BASE}/lesson/${lesson}`, { waitUntil: 'networkidle' })
  await settle(pc, '#main [data-act="share"]')
  must(pc.url() === `${BASE}/#/lesson/${lesson}` && (await pc.getAttribute('#main [data-act="share"]', 'data-v')) === `/lesson/${lesson}`, '강의 읽기도 나눔 주소로 열리고 단추가 있어요')
  await pc.goto(`${BASE}/course/${course.id}`, { waitUntil: 'networkidle' })
  await settle(pc, '#main [data-act="share"]')
  must((await pc.getAttribute('#main [data-act="share"]', 'data-v')) === `/course/${course.id}`, '강의 쪽 단추')
  await pc.goto(`${BASE}/meet/${meet}`, { waitUntil: 'networkidle' })
  await settle(pc, '#main [data-act="share"]')
  must(pc.url() === `${BASE}/#/meet/${meet}` && (await pc.getAttribute('#main [data-act="share"]', 'data-v')) === `/meet/${meet}`, '모임 쪽 단추')
  await shot(pc, '02 PC 모임 · 링크 나누기')

  // 휴대폰: 나눔 주소 → /m#/… (손가락 기기는 휴대폰 화면으로)
  const ph = await open({ who: me, phone: true })
  await ph.goto(`${BASE}/post/${pid}`, { waitUntil: 'networkidle' })
  await settle(ph, '.phead h1')
  must(ph.url() === `${BASE}/m#/post/${pid}` && (await ph.textContent('.phead h1')).includes('나눔 주소로 여는 글'), `휴대폰: /post/${pid} → /m#/post/${pid}`)
  await shot(ph, '03 휴대폰 나눔 주소로 연 글')

  // 손님: 로그인 없이 나눔 주소로 읽어요 · 나눔 주소가 아닌 것은 없는 쪽
  const gs = await open({})
  await gs.goto(`${BASE}/post/${pid}`, { waitUntil: 'networkidle' })
  await settle(gs, '.phead h1')
  must(gs.url() === `${BASE}/#/post/${pid}` && (await gs.$('#main [data-act="share"]')) !== null, '손님도 나눔 주소로 글을 읽고 단추가 보여요')
  const nf = await gs.context().request.get(`${BASE}/settings`) // 탭으로 열면 404 가 콘솔에 남아서 요청으로만 봐요
  must(nf.status() === 404, '나눔 주소가 아닌 쪽(/settings)은 없는 쪽')
  await br.close()
  if (errs.length) for (const e of new Set(errs)) must(false, e)
  stop()
  if (bad.length) {
    console.log(`\n✗ ${bad.length}개 문제`)
    process.exit(1)
  }
  console.log('\n✓ 나눔 주소 · 링크 나누기 모두 통과')
} catch (e) {
  console.error('✗ 실패:', e.message)
  console.error('--- 서버 기록 ---\n' + log().slice(-1200))
  stop()
  process.exit(1)
}
