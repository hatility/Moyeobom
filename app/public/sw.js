// 모여봄 서비스 워커 — 인터넷이 끊겨도 읽던 강의를 열 수 있게 해요
// 늘 인터넷에서 먼저 받아요(새 버전이 바로 보이게). 끊겼을 때만 이 기기에 남은 것을 써요.
// 남기는 것: 화면 파일(HTML · CSS · JS · 글꼴 · 아이콘)과 누구나 읽는 에듀 응답(/api/edu · /api/courses/번호 · /api/lessons/번호)뿐이에요.
// 에듀 응답은 로그인 정보 없이 한 번 더 받아서(손님이 보는 모양) 남겨요 — 로그인한 사람의 정보는 기기에 남기지 않아요.
const CACHE = 'moyeobom-v1'
const EDU = /^\/api\/(edu|courses\/\d+|lessons\/\d+)$/

// 서버가 멈췄을 때 보여 줄 한 장(/down.html)을 미리 남겨 둬요
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add('/down.html')).catch(() => {}))
  self.skipWaiting()
})
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return
  const api = url.pathname.startsWith('/api/')
  if (url.pathname.startsWith('/media/') || url.pathname === '/healthz' || (api && !EDU.test(url.pathname))) return // 나머지 API · 사진은 건드리지 않아요
  e.respondWith((async () => {
    const cache = await caches.open(CACHE)
    try {
      const res = await fetch(req)
      // 앞단(프록시)이 '서버가 안 켜져 있어요'(502~504)라고 답하면 점검 안내 한 장을 보여 줘요
      if (req.mode === 'navigate' && res.status >= 502 && res.status <= 504) return (await cache.match('/down.html')) || res
      if (res.ok && res.type === 'basic') {
        if (api) e.waitUntil(fetch(url.pathname + url.search, { credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' } }).then((g) => (g.ok ? cache.put(url.pathname + url.search, g) : null)).catch(() => {}))
        else e.waitUntil(cache.put(req, res.clone()))
      }
      return res
    } catch (err) {
      const hit = (await cache.match(api ? url.pathname + url.search : req)) || (req.mode === 'navigate' ? await cache.match('/') : null)
      if (hit) return hit
      if (req.mode === 'navigate') { const d = await cache.match('/down.html'); if (d) return d }
      throw err
    }
  })())
})
