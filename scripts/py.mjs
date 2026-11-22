// Run Python with the interpreter this machine actually has.
// PYTHON_BIN wins; otherwise `py` on Windows (the `python` alias there is often
// the Microsoft Store stub) and `python3` elsewhere.
import { spawnSync } from 'node:child_process'

const bin = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'py' : 'python3')
const result = spawnSync(bin, process.argv.slice(2), { stdio: 'inherit' })
if (result.error) {
  console.error(`Could not start ${bin}: ${result.error.message}. Set PYTHON_BIN in .env or your shell.`)
  process.exit(1)
}
process.exit(result.status ?? 1)
