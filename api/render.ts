import { profile } from '../src/model'
import { tex, rows } from '../src/render'
import { readFileSync } from 'node:fs'
try {
  const p = profile.parse(JSON.parse(readFileSync(0, 'utf8')))
  process.stdout.write(JSON.stringify({ tex: tex(p), rows: rows(p) }))
} catch {
  process.exitCode = 1
}
