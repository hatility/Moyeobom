// npm run check:ui → 브라우저 점검을 차례로 돌려요 (사진은 .ui/<이름>/)
//   npm run check:ui -- features docs   ← 고른 것만
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { TEST } from './lib.mjs'

const names = process.argv.slice(2).length ? process.argv.slice(2) : ['features', 'pages', 'extras', 'tidy', 'docs', 'room', 'tag', 'fourth', 'sixth', 'seventh', 'eighth', 'crowd', 'ops', 'share', 'sound']
const bad = []
for (const n of names) {
  console.log(`\n── ${n} ──`)
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(TEST, 'scripts/ui', `${n}.mjs`), join(TEST, '.ui', n)], { stdio: 'inherit', cwd: TEST })
  if (r.status) bad.push(n)
}
console.log(bad.length ? `\n✗ 실패: ${bad.join(' · ')}` : `\n브라우저 점검 ${names.length}개 모두 통과 · 사진은 .ui/ 에`)
process.exit(bad.length ? 1 : 0)
