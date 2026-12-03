// 글꼴(IBM Plex Sans KR)과 아이콘(Lucide)을 public/vendor 로 옮겨요. 바깥 사이트를 부르지 않으려고 사이트 안에서 직접 보내요.
//   npm install && npm run vendor
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
const out = 'public/vendor'
rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'plex/files'), { recursive: true })
cpSync('node_modules/lucide/dist/umd/lucide.min.js', join(out, 'lucide.min.js'))
const font = 'node_modules/@fontsource/ibm-plex-sans-kr'
for (const w of [400, 500, 600, 700]) cpSync(join(font, `${w}.css`), join(out, `plex/${w}.css`))
// 쓰는 굵기(400~700)의 woff2 만 옮겨요
const files = readdirSync(join(font, 'files')).filter((f) => /-(400|500|600|700)-normal\.woff2$/.test(f))
for (const f of files) cpSync(join(font, 'files', f), join(out, 'plex/files', f))
console.log(`vendor: lucide 1개 · 글꼴 css 4개 · woff2 ${files.length}개`)
