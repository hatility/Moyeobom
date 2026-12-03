// 잠근 백업(.db.enc) 풀기 — 서버와 같은 열쇠(BACKUP_KEY, 없으면 IP_KEY)를 써요
//   node --env-file=.env scripts/restore.mjs <백업.db.enc> [풀어 둘 곳.db]
//   도커: docker compose exec web node scripts/restore.mjs /data/backups/<백업.db.enc> /data/restored.db
//   되돌릴 때: 서버를 멈추고 → DATA_DIR 의 moyeobom.db 를 풀어 둔 파일로 바꾸고(-wal · -shm 은 지워요) → 다시 띄워요
import { existsSync } from 'node:fs'
import { backupKey, backupSecret, openFile } from '../lib/core.mjs'

const [src, dst = String(src || '').replace(/\.enc$/, '')] = process.argv.slice(2)
const stop = (msg) => {
  console.error(msg)
  process.exit(1)
}
if (!src || !src.endsWith('.enc')) stop('쓰는 법: node --env-file=.env scripts/restore.mjs <백업.db.enc> [풀어 둘 곳.db]')
const secret = backupSecret(process.env)
if (!secret) stop('BACKUP_KEY 나 IP_KEY 가 필요해요 (서버의 .env 와 같은 값)')
if (existsSync(dst)) stop(`${dst} 가 이미 있어요. 다른 이름을 주세요`)
try {
  openFile(backupKey(secret), src, dst) // 1MB 씩 풀어요 (도커 안에서 큰 백업을 풀어도 메모리 한도를 넘지 않게)
} catch (e) {
  stop(`풀지 못했어요: ${e.message.includes('auth') ? '열쇠가 서버와 달라요' : e.message}`)
}
console.log(`풀었어요 → ${dst}`)
