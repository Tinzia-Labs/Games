import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptsDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(scriptsDir, '..')
const monitorScript = join(scriptsDir, 'games-disk-monitor.sh')
const bash = process.env.GAMES_TEST_BASH
  ?? (process.platform === 'win32' ? 'C:\\Program Files\\Git\\bin\\bash.exe' : 'bash')
let tempDir
let bashScript
let dfArgsPath
let loggerArgsPath
let dfArgsPathWindows
let loggerArgsPathWindows

const shellHarness = `
df() {
  printf '%s\\n' "$*" > "$GAMES_TEST_DF_ARGS"
  printf '%s\\n' "$GAMES_TEST_DF_OUTPUT"
}
logger() {
  printf '%s ' "$@" >> "$GAMES_TEST_LOGGER_ARGS"
  printf '\\n' >> "$GAMES_TEST_LOGGER_ARGS"
}
source "$1"
`

function toBashPath(path) {
  if (process.platform !== 'win32') return path
  const result = spawnSync(bash, ['-lc', 'cygpath -u -- "$1"', 'bash', path], { encoding: 'utf8' })
  if (result.status !== 0) throw new Error(`cygpath failed: ${result.stderr}`)
  return result.stdout.trim()
}

function runMonitor(dfOutput) {
  rmSync(dfArgsPathWindows, { force: true })
  rmSync(loggerArgsPathWindows, { force: true })
  return spawnSync(bash, ['-c', shellHarness, 'bash', bashScript], {
    cwd: repoRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      GAMES_TEST_DF_OUTPUT: dfOutput,
      GAMES_TEST_DF_ARGS: dfArgsPath,
      GAMES_TEST_LOGGER_ARGS: loggerArgsPath,
    },
  })
}

beforeAll(() => {
  tempDir = mkdtempSync(join(tmpdir(), 'games-disk-monitor-'))
  bashScript = toBashPath(monitorScript)
  dfArgsPathWindows = join(tempDir, 'df-args')
  loggerArgsPathWindows = join(tempDir, 'logger-args')
  dfArgsPath = toBashPath(dfArgsPathWindows)
  loggerArgsPath = toBashPath(loggerArgsPathWindows)
})

afterAll(() => {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true })
})

describe('Games disk monitor', () => {
  it('uses the explicit available and percent columns and reports a healthy disk', () => {
    const result = runMonitor('Avail Use%\n24000000 73%')

    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout).toContain('73% used, 23437 MiB available')
    expect(readFileSync(dfArgsPathWindows, 'utf8').trim()).toBe('-Pk --output=avail,pcent /')
    expect(readFileSync(loggerArgsPathWindows, 'utf8')).toContain('user.info')
  })

  it('emits a warning at the configured 80 percent threshold', () => {
    const result = runMonitor('Avail Use%\n20000000 80%')

    expect(result.status, result.stderr).toBe(0)
    expect(readFileSync(loggerArgsPathWindows, 'utf8')).toContain('user.notice')
    expect(readFileSync(loggerArgsPathWindows, 'utf8')).toContain('warning threshold reached')
  })

  it('emits a critical warning at the configured 90 percent threshold', () => {
    const result = runMonitor('Avail Use%\n24000000 90%')

    expect(result.status, result.stderr).toBe(0)
    expect(readFileSync(loggerArgsPathWindows, 'utf8')).toContain('user.warning')
    expect(readFileSync(loggerArgsPathWindows, 'utf8')).toContain('critical threshold reached')
  })

  it('emits a critical warning below the 8 GiB free-space threshold', () => {
    const result = runMonitor('Avail Use%\n4000000 78%')

    expect(result.status, result.stderr).toBe(0)
    expect(readFileSync(loggerArgsPathWindows, 'utf8')).toContain('user.warning')
    expect(readFileSync(loggerArgsPathWindows, 'utf8')).toContain('critical threshold reached')
  })

  it.each([
    ['non-numeric available space', 'Avail Use%\nNaN 40%', 'available-space'],
    ['non-numeric usage percentage', 'Avail Use%\n24000000 40percent', 'usage-percent'],
    ['usage percentage above 100', 'Avail Use%\n24000000 101%', 'usage-percent'],
    ['missing data row', 'Avail Use%\n', 'df-output'],
  ])('rejects %s without logging a misleading measurement', (_caseName, dfOutput, reason) => {
    const result = runMonitor(dfOutput)

    expect(result.status).toBe(2)
    expect(result.stderr).toContain(`Invalid disk usage data (${reason})`)
    expect(() => readFileSync(loggerArgsPathWindows, 'utf8')).toThrow()
  })
})
