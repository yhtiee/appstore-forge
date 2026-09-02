# AppStore Forge

A local desktop app (Electron + React + canvas) for macOS and Windows that turns
raw app screenshots into store-ready App Store and Google Play assets.

Read `_context/` before changing anything:

- `_context/domain.md` — the vocabulary and the data model. Read first.
- `_context/rules.md` — the invariants. These are not style preferences; breaking
  them produces wrong exported pixels.
- `_context/workflows.md` — how to build, install, version, and verify.

## Build and install

The app is a **local personal build**. It is unsigned and not distributed, so
there is no notarization or auto-update step.

```bash
pnpm install          # once
pnpm install:app      # build → install → launch
```

`pnpm install:app` is the command you want almost every time. `scripts/install-app.mjs`
quits any running instance, builds unpacked for the host platform and architecture,
replaces the previous install, and opens it:

| Platform | Installs to                              | Also                |
| -------- | ---------------------------------------- | ------------------- |
| macOS    | `/Applications/AppStore Forge.app`       | —                   |
| Windows  | `%LOCALAPPDATA%\Programs\AppStore Forge` | Start Menu shortcut |

| Command                      | Use it when                                                  |
| ---------------------------- | ------------------------------------------------------------ |
| `pnpm install:app`           | You changed something and want the installed app updated now |
| `pnpm dist`                  | You want the installer for this platform in `release/`       |
| `pnpm dist:mac` / `dist:win` | You want to name the target explicitly                       |
| `pnpm app`                   | Unpacked build in `release/`, skips the installer — fastest  |
| `pnpm electron:dev`          | Iterating on the UI, with hot reload                         |
| `pnpm dev`                   | Plain browser version on :4324                               |
| `pnpm typecheck`             | Before any build                                             |
| `pnpm lint`                  | ESLint                                                       |
| `pnpm test`                  | Vitest — pure logic only, see `_context/workflows.md`        |
| `pnpm format`                | Prettier over the repo                                       |

macOS builds must be produced on macOS. Windows builds must be produced on
Windows — `--dir` packaging needs the platform's own toolchain for the icon and
executable metadata.

### Quit the app before repackaging

`electron-builder` deletes the unpacked output directory while building, and
Windows will not overwrite a running `.exe` at all. `pnpm install:app` handles
this itself (`pkill` / `taskkill` before the build). Doing it by hand:

```bash
pkill -f "AppStore Forge.app"                 # macOS
taskkill /IM "AppStore Forge.exe" /F /T       # Windows
```

On Windows anything else holding that directory blocks the rebuild the same way,
with `EBUSY: resource busy or locked, rmdir release\win-unpacked` — an Explorer
window showing it, or a shell whose working directory is inside it. Build from
the project root.

This also applies to automated UI verification — never repackage while an agent
is driving the app, or you will get phantom crash reports.

## Versioning

`package.json` `version` is the single source of truth. It reaches three places
automatically:

- the platform's own metadata — `CFBundleShortVersionString` in the macOS bundle,
  the file version of `AppStore Forge.exe` on Windows
- the installer filename (`AppStore Forge-<version>-arm64.dmg`,
  `AppStore Forge-<version>-x64-setup.exe`)
- the sidebar subtitle, via `__APP_VERSION__` injected by `define` in `vite.config.ts`

```bash
pnpm version patch --no-git-tag-version   # or minor / major
pnpm install:app
```

Never hardcode a version string anywhere else.

## Gatekeeper and SmartScreen

The build is unsigned on both platforms (`identity: null` on macOS, no
Authenticode certificate on Windows). Locally built, macOS does not quarantine it
and it opens normally; copied to another Mac it needs a right-click → Open once.
On Windows the unpacked build and the Start Menu shortcut run without a prompt,
but the NSIS installer from `pnpm dist` trips SmartScreen (More info → Run
anyway). Do not add signing config unless the app is actually going to be
distributed.

## Verifying a change

The preview is a `<canvas>`. The DOM tells you nothing about whether the drawing
is correct — a `describe` tree cannot see a wrong bezel, a clipped headline, or a
font that silently fell back. Visual changes must be checked from screenshots,
and pixel-level claims must be checked with `window.__renderExport`.

See `_context/workflows.md` for the automation hooks and the standard checks.
