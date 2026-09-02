/**
 * Build the app for this machine and put it where the OS expects a real application, then
 * launch it. macOS: `/Applications`. Windows: `%LOCALAPPDATA%\Programs`, plus a Start Menu
 * shortcut. Both are unsigned local builds with no updater — rebuild to update.
 *
 * This replaced a chain of `rm -rf`/`cp -R`/`open`, none of which exist on Windows.
 */
import { spawnSync, spawn } from 'node:child_process'
import { cpSync, existsSync, rmSync } from 'node:fs'
import path from 'node:path'

const PRODUCT = 'AppStore Forge'
const root = path.resolve(import.meta.dirname, '..')
const isMac = process.platform === 'darwin'
const isWindows = process.platform === 'win32'

if (!isMac && !isWindows) {
  console.error(
    `install:app packages a desktop install for macOS or Windows only.\n` +
      `On ${process.platform}, run \`pnpm app\` for an unpacked build in release/, or \`pnpm dev\`.`,
  )
  process.exit(1)
}

function run(command, args, { optional = false, shell = false } = {}) {
  // A shell concatenates rather than escapes, so a command path with spaces needs quoting.
  const exe = shell && /\s/.test(command) ? `"${command}"` : command
  const result = spawnSync(exe, args, { cwd: root, stdio: 'inherit', shell })
  if (result.status !== 0 && !optional) {
    console.error(`\n${command} ${args.join(' ')} failed`)
    process.exit(result.status ?? 1)
  }
  return result.status === 0
}

/** Re-enter the package manager that invoked this script, whichever one that is. */
function runScript(script) {
  const cli = process.env.npm_execpath
  if (cli) return run(process.execPath, [cli, 'run', script])
  return run('pnpm', ['run', script], { shell: isWindows })
}

// electron-builder wipes the output directory as it builds, and Windows refuses to overwrite
// a running executable — a live instance breaks both steps, so it goes first.
if (isMac) run('pkill', ['-f', `${PRODUCT}.app`], { optional: true })
else run('taskkill', ['/IM', `${PRODUCT}.exe`, '/F', '/T'], { optional: true })

runScript('build')

const arch = process.arch === 'arm64' ? '--arm64' : '--x64'
// `.bin` holds a `.cmd` shim on Windows, which only a shell can execute.
run(
  path.join(root, 'node_modules', '.bin', isWindows ? 'electron-builder.cmd' : 'electron-builder'),
  ['--dir', arch],
  { shell: isWindows },
)

// Output folder naming varies with platform and arch (`mac`, `mac-arm64`, `win-unpacked`,
// `win-arm64-unpacked`), so take whichever one this build actually produced.
const candidates = (
  isMac ? [`mac-${process.arch}`, 'mac'] : [`win-${process.arch}-unpacked`, 'win-unpacked']
).map((name) => path.join(root, 'release', name))
const unpacked = candidates.find((dir) => existsSync(dir))
if (!unpacked) {
  console.error(`No unpacked build found. Looked in:\n  ${candidates.join('\n  ')}`)
  process.exit(1)
}

const source = isMac ? path.join(unpacked, `${PRODUCT}.app`) : unpacked
const dest = isMac
  ? path.join('/Applications', `${PRODUCT}.app`)
  : path.join(process.env.LOCALAPPDATA, 'Programs', PRODUCT)
const launcher = isMac ? dest : path.join(dest, `${PRODUCT}.exe`)

// Refuse to delete a directory that isn't a previous install of this app.
if (existsSync(dest) && !isMac && !existsSync(launcher)) {
  console.error(`${dest} exists but holds no ${PRODUCT}.exe — refusing to replace it.`)
  process.exit(1)
}

if (isMac) {
  rmSync(dest, { recursive: true, force: true })
  // `cp -R` rather than cpSync: an .app bundle is full of symlinks that must stay symlinks.
  run('cp', ['-R', source, dest])
  run('open', ['-a', PRODUCT])
} else {
  rmSync(dest, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  cpSync(source, dest, { recursive: true })
  const shortcut = path.join(
    process.env.APPDATA,
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    `${PRODUCT}.lnk`,
  )
  const ps = (value) => `'${value.replace(/'/g, "''")}'`
  run('powershell', [
    '-NoProfile',
    '-Command',
    `$s = (New-Object -ComObject WScript.Shell).CreateShortcut(${ps(shortcut)});` +
      `$s.TargetPath = ${ps(launcher)}; $s.WorkingDirectory = ${ps(dest)}; $s.Save()`,
  ])
  spawn(launcher, { detached: true, stdio: 'ignore' }).unref()
}

console.log(`\n${PRODUCT} installed to ${dest}`)
