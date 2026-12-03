// 공부할 때 소리 — 같이 공부하기 방의 '소리' 단추 (more3.js 가 판 · 단추를 그려요)
//   잔잔한 소리: 빗소리 · 파도 · 백색소음 · 갈색소음을 브라우저가 그 자리에서 만들어요 (파일 · 바깥 요청 없음 · 저작권 걱정 없음)
//   유튜브 플리: 운영진이 고른 공식 채널 라이브만 — 목록은 서버(server.mjs 의 YT_DEFAULT · 운영실 시스템에서 운영 책임자가 고쳐요)가 사이트 설정(ytList)으로 줘요
//     누를 때만 youtube-nocookie 플레이어를 불러와요 — 그 전에는 Google 에 아무것도 가지 않아요
//     유튜브 정책: 플레이어는 늘 보이게(200×200 넘게) · 안 보이는 재생(백그라운드) 금지 → 방을 나가면 꺼요 · 접으면 멈춰요 · '크게 보기' 위에 떠요 · 작은 창이 200 아래면 멈춰요
//     리퍼러: 사이트는 no-referrer 지만 플레이어만 strict-origin-when-cross-origin (유튜브가 요구 · 없으면 오류 153)
export const NOISES = [['rain', '빗소리', 'cloud-rain'], ['waves', '파도', 'waves'], ['white', '백색소음', 'radio'], ['brown', '갈색소음', 'wind']]
const now = { noise: '', yt: '', fold: false, vol: 0.5 }
try { const v = localStorage.getItem('mb-svol'); if (v !== null && Number(v) >= 0 && Number(v) <= 1) now.vol = Number(v) } catch {}
export const soundNow = () => ({ ...now, pip: !!pip })

let ac = null
let live = null // { src, out, lfo }
const bufs = {}
// 12초짜리 소리를 한 번 만들어 되풀이해요 (양 끝을 30ms 줄여 이음매에서 '틱' 소리가 나지 않게)
function makeBuffer(kind) {
  const sr = ac.sampleRate
  const n = sr * 12
  const b = ac.createBuffer(2, n, sr)
  const edge = Math.floor(sr * 0.03)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let l = 0, p0 = 0, p1 = 0, p2 = 0
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1
      if (kind === 'white') d[i] = w * 0.22
      else if (kind === 'brown' || kind === 'waves') {
        l = (l + 0.02 * w) / 1.02
        d[i] = l * 3.2
      } else { // 빗소리 바탕: 분홍 소음 (높은 소리가 덜 따가운 소음)
        p0 = 0.99765 * p0 + w * 0.099046
        p1 = 0.963 * p1 + w * 0.2965164
        p2 = 0.57 * p2 + w * 1.0526913
        d[i] = (p0 + p1 + p2 + w * 0.1848) * 0.055
      }
    }
    if (kind === 'rain') { // 빗방울: 짧게 사그라드는 '톡'
      for (let k = 0; k < 1100; k++) {
        const at = Math.floor(Math.random() * (n - 700))
        const amp = 0.03 + Math.random() * 0.1
        for (let j = 0; j < 700; j++) d[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / 80)
      }
    }
    for (let i = 0; i < edge; i++) {
      d[i] *= i / edge
      d[n - 1 - i] *= i / edge
    }
  }
  return b
}
export async function playNoise(kind) {
  if (!NOISES.some(([k]) => k === kind)) return
  ac ||= new (window.AudioContext || window.webkitAudioContext)()
  await ac.resume()
  stopNoise(true)
  const src = ac.createBufferSource()
  src.buffer = bufs[kind] ||= makeBuffer(kind)
  src.loop = true
  const f = ac.createBiquadFilter()
  f.type = kind === 'rain' ? 'highpass' : 'lowpass'
  f.frequency.value = { rain: 380, waves: 650, white: 9000, brown: 1800 }[kind]
  const out = ac.createGain()
  out.gain.value = 0
  let tail = src.connect(f)
  let lfo = null
  if (kind === 'waves') { // 파도: 10초쯤에 한 번 밀려왔다 빠지게
    const swell = ac.createGain()
    swell.gain.value = 0.55
    lfo = ac.createOscillator()
    lfo.frequency.value = 0.09
    const depth = ac.createGain()
    depth.gain.value = 0.45
    lfo.connect(depth).connect(swell.gain)
    lfo.start()
    tail = tail.connect(swell)
  }
  tail.connect(out).connect(ac.destination)
  src.start()
  out.gain.setTargetAtTime(now.vol, ac.currentTime, 0.35) // 부드럽게 켜요
  live = { src, out, lfo }
  now.noise = kind
}
export function stopNoise(at = false) {
  if (!live) return
  const { src, out, lfo } = live
  live = null
  now.noise = ''
  const end = () => { try { src.stop(); lfo?.stop() } catch {} }
  if (at) return end()
  out.gain.setTargetAtTime(0, ac.currentTime, 0.2) // 부드럽게 꺼요
  setTimeout(end, 900)
}
export function setVol(v) {
  now.vol = Math.min(1, Math.max(0, v))
  if (live) live.out.gain.setTargetAtTime(now.vol, ac.currentTime, 0.08)
  try { localStorage.setItem('mb-svol', String(now.vol)) } catch {}
}

// 유튜브 플레이어 자리 두 가지 (2026-12-03 사용자 결정: PC 는 작은 창 · 휴대폰은 방 안 한 칸)
//   작은 창 — PC 크롬 · 엣지 · 웨일(Document Picture-in-Picture): 플레이어만 따로 떠 있는 창에 · 방 화면엔 플레이어가 없어요
//     창을 닫으면(크롬의 '탭으로 돌아가기' · ✕) 끄지 않고 방 안 한 칸으로 옮겨 계속 들어요 — 2026-12-03 사용자: '크게 하려니 꺼진다'
//     (탭으로 돌아가기 단추가 '크게'처럼 보여요 · 작은 창 안에서는 전체 화면이 안 돼서 유튜브 전체 화면 단추도 숨겨요 — 크게 보려면 방 안에서)
//   방 안 한 칸 — 그 밖(휴대폰 · 태블릿 · 사파리 · 파이어폭스): body 의 #ytdock 이 타이머 아래 자리(.ytslot · more3.js 가 넣어요)에 붙어 따라가요
//     방 화면(#main)을 다시 그려도 iframe 은 그대로 (iframe 은 옮기면 처음부터 다시 불러와요) · 자리 높이는 플레이어 높이를 따라가요(--ytslot-h)
//   제목 줄을 누르면 접고 펴요 — 접으면 제목 줄만 남기고 플레이어를 내려요(멈춤 · 유튜브는 안 보이는 재생을 금지해요) · 펴면 다시 불러와요(라이브라 지금 방송으로)
const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
const PIP = !!window.documentPictureInPicture?.requestWindow
const ANCHOR = !!globalThis.CSS?.supports?.('anchor-name: --a')
let cur = null // 지금 켠 것 [id, 제목, 채널]
let foldT = 0
let pip = null // 작은 창 (Window)
let opening = false
let pipBad = false // 이 브라우저에서 작은 창이 한 번 안 열렸으면 그 뒤로는 바로 방 안 한 칸
export const pipOk = () => PIP && !pipBad // 소리 판 안내 글 (more3.js)
let ro = null
const said = (what) => dispatchEvent(new CustomEvent('ytchange', { detail: what })) // more3.js 가 듣고 다시 그려요
function frame([id, t, c], doc = document, full = true) {
  const f = doc.createElement('iframe')
  f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&rel=0`
  f.title = `${t} — ${c} (YouTube)`
  f.dataset.id = id
  f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture')
  f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
  if (full) f.setAttribute('allowfullscreen', '') // 작은 창 안에서는 전체 화면이 안 돼요(크롬이 거절) → 그 단추를 숨겨요
  return f
}
export function ytOpen(id, list = []) {
  const it = list.find(([k]) => k === id)
  if (!it || !/^[A-Za-z0-9_-]{11}$/.test(id)) return ''
  stopNoise()
  clearTimeout(foldT)
  cur = it
  Object.assign(now, { yt: id, fold: false })
  if (pip) pipPlay() // 이미 연 작은 창이면 그 안에서 바꿔요
  else if (PIP && !pipBad) {
    dockClose() // 작은 창을 닫아 방 안으로 옮겨 왔던 플레이어는 치워요 (두 곳에서 소리 나지 않게)
    if (!opening) pipOpen()
  } else {
    dockOpen()
    return 'dock'
  }
  return 'pip'
}
// 작은 창: 누른 그 순간에 열어요(브라우저가 사용자 동작 안에서만 열어 줘요) · 못 열거나 2초 안에 안 열리면 방 안 한 칸으로
//   (기능은 있다고 하면서 창을 끝내 안 여는 브라우저가 있어요 — 늦게 열린 창은 닫아요)
async function pipOpen() {
  opening = true
  let late = false
  const slow = setTimeout(() => {
    late = true
    opening = false
    pipBad = true
    if (cur && !pip) {
      dockOpen()
      said('dock')
    }
  }, 2000)
  try {
    const w = await documentPictureInPicture.requestWindow({ width: 400, height: 225 })
    clearTimeout(slow)
    if (late || !cur) return w.close() // 늦게 열렸거나 여는 사이에 껐으면
    // 작은 창은 about:blank 라 유튜브에 사이트 주소(리퍼러)가 안 가요(오류 153) → 이 쪽에서 문서를 새로 열면 그 주소가 이 쪽 주소가 돼요
    w.document.open()
    w.document.write('<!doctype html><html lang="ko"><meta charset="utf-8"><title>모여봄 · 공부할 때 소리</title><style>html,body{margin:0;height:100%;background:#000;color:#D4D5DB;font:600 13px/1.5 system-ui,sans-serif;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}p{margin:0;height:100%;display:grid;place-items:center;padding:12px;text-align:center}</style><body></body></html>')
    w.document.close()
    pip = w
    w.addEventListener('pagehide', () => {
      if (pip !== w) return // 우리가 닫은 것 (ytClose)
      pip = null
      if (!cur) return
      // 작은 창을 닫으면(탭으로 돌아가기 · ✕) 끄지 않고 방 안 한 칸으로 옮겨 계속 들어요 — 끄려면 거기서 ✕
      //   본 창이 안 보이는 때(최소화 등)면 접은 채(멈춤)로 옮겨요 — 안 보이는 재생 금지
      dockOpen(document.visibilityState !== 'visible')
      said('pipback')
    })
    w.addEventListener('resize', pipPlay)
    pipPlay()
    said('pip')
  } catch {
    clearTimeout(slow)
    pipBad = true
    if (cur && !late) {
      dockOpen()
      said('dock')
    }
  } finally {
    if (!late) opening = false
  }
}
// 작은 창 안 플레이어: 창이 200×200 아래로 줄면 내려요(유튜브 규칙) · 다시 키우면 다시 불러요
function pipPlay() {
  if (!pip || !cur) return
  const d = pip.document
  if (pip.innerWidth < 200 || pip.innerHeight < 200) {
    if (!d.querySelector('p')) {
      const p = d.createElement('p')
      p.textContent = '창을 조금 키우면 다시 나와요 · 유튜브 규칙(200×200 넘게)'
      d.body.replaceChildren(p)
    }
    return
  }
  if (d.querySelector('iframe')?.dataset.id !== cur[0]) d.body.replaceChildren(frame(cur, d, false))
}
// 방 안 한 칸: 플레이어는 body 에 두고(다시 그려도 그대로) 자리에 붙여요 — 붙이는 것은 CSS 앵커(more2.css), 모르는 브라우저는 ytSync
function dockOpen(fold = false) {
  let d = document.getElementById('ytdock')
  if (!d) {
    d = document.createElement('div')
    d.id = 'ytdock'
    d.setAttribute('role', 'region')
    d.setAttribute('aria-label', '유튜브 플레이어')
    document.body.append(d)
  }
  d.classList.toggle('fold', fold)
  d.innerHTML = `<div class="ydh"><button type="button" class="ydt" data-act="ytFold" aria-expanded="${!fold}" aria-controls="ydv" title="${fold ? '펴기 · 다시 틀어요' : '접기 · 접으면 멈춰요'}"><em>멈춤</em><span></span>${svg('m6 9 6 6 6-6')}</button><button type="button" class="ydx" data-act="ytClose" aria-label="유튜브 끄기" title="유튜브 끄기">${svg('M18 6 6 18M6 6l12 12')}</button></div><div class="ydv" id="ydv"></div>`
  d.querySelector('.ydt span').textContent = `${cur[1]} · ${cur[2]}`
  if (!fold) d.querySelector('.ydv').append(frame(cur))
  now.fold = fold
  ro ||= new ResizeObserver(() => document.documentElement.style.setProperty('--ytslot-h', `${document.getElementById('ytdock')?.offsetHeight || 0}px`))
  ro.observe(d)
}
function dockClose() {
  clearTimeout(foldT)
  document.getElementById('ytdock')?.remove()
  ro?.disconnect()
}
// 앵커(CSS anchor positioning)를 모르는 브라우저(예: iOS 18 아래 사파리): 자리가 움직일 때마다 플레이어를 옮겨요
export function ytSync() {
  const d = document.getElementById('ytdock')
  const s = document.querySelector('.ytslot')
  if (ANCHOR || !d || !s) return
  const r = s.getBoundingClientRect()
  d.style.setProperty('--ytx', `${r.left}px`)
  d.style.setProperty('--yty', `${r.top}px`)
  d.style.setProperty('--ytw', `${r.width}px`)
}
if (!ANCHOR) {
  document.addEventListener('scroll', ytSync, { capture: true, passive: true })
  addEventListener('resize', ytSync)
}
// 접기 ↔ 펴기: 내려가는 0.24초가 끝나면 플레이어를 치워요 (그 전에 다시 펴면 끊기지 않고 그대로)
export function ytFold() {
  const d = document.getElementById('ytdock')
  const v = d?.querySelector('.ydv')
  if (!v || !cur) return
  const fold = d.classList.toggle('fold')
  clearTimeout(foldT)
  if (fold) foldT = setTimeout(() => v.replaceChildren(), 260)
  else if (!v.firstChild) v.append(frame(cur))
  const t = d.querySelector('.ydt')
  t.setAttribute('aria-expanded', String(!fold))
  t.title = fold ? '펴기 · 다시 틀어요' : '접기 · 접으면 멈춰요'
  now.fold = fold
}
export function ytClose() {
  dockClose()
  const w = pip
  pip = null // pagehide 가 '사용자가 닫았다'로 알지 않게 먼저 비워요
  w?.close()
  cur = null
  Object.assign(now, { yt: '', fold: false })
}
