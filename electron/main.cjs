const { app, BrowserWindow, dialog, ipcMain, screen, shell } = require('electron')
const fs = require('node:fs/promises')
const path = require('node:path')

const isMac = process.platform === 'darwin'

// A `VAR=value cmd` prefix is not portable to Windows shells, so dev mode is a flag and
// the env var stays available as an override for a non-default port. The address is
// 127.0.0.1, not localhost: on Windows that name resolves to ::1 first, and `electron:dev`
// pins Vite to IPv4 so the wait-on check and this URL agree.
const DEV_SERVER =
  process.env.VITE_DEV_SERVER_URL || (process.argv.includes('--dev') ? 'http://127.0.0.1:4324' : null)

/** @type {BrowserWindow | null} */
let win = null

function createWindow() {
  // Windows laptops routinely have a work area shorter than the preferred size once display
  // scaling is applied; an unclamped window would open taller than the screen.
  const { width: maxW, height: maxH } = screen.getPrimaryDisplay().workAreaSize

  win = new BrowserWindow({
    width: Math.min(1440, maxW),
    height: Math.min(940, maxH),
    minWidth: Math.min(1080, maxW),
    minHeight: Math.min(720, maxH),
    show: false,
    backgroundColor: '#f6f6f7',
    // macOS hides the title bar and the rail head clears the traffic lights. Everywhere else
    // keeps the native frame — that is where those platforms put their window controls — but
    // hides the menu bar until Alt, since the app's own navigation is the rail.
    ...(isMac
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 18 } }
      : { autoHideMenuBar: true }),
    // Packaged builds take the window icon from the executable; an unpackaged run has none.
    ...(!isMac && !app.isPackaged ? { icon: path.join(__dirname, '..', 'build', 'icon.png') } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  win.once('ready-to-show', () => win?.show())

  if (DEV_SERVER) {
    win.loadURL(DEV_SERVER)
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  }

  // Anything that isn't the app itself belongs in the user's real browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })
}

ipcMain.handle('choose-folder', async () => {
  if (!win) return null
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Choose where to save the screenshots',
    buttonLabel: 'Save here',
    properties: ['openDirectory', 'createDirectory'],
  })
  return canceled || !filePaths.length ? null : filePaths[0]
})

/**
 * Write a batch of rendered screenshots into `<dir>/<folder>/`, replacing any previous
 * run of the same export so re-exports don't pile up stale numbering.
 *
 * The folder is emptied rather than removed: after an export it is open in Explorer, which
 * holds a handle on the directory itself on Windows, so deleting the directory would fail
 * while deleting its contents succeeds.
 */
ipcMain.handle('write-files', async (_event, dir, folder, files) => {
  const target = path.join(dir, folder)
  await fs.mkdir(target, { recursive: true })
  for (const entry of await fs.readdir(target)) {
    await fs.rm(path.join(target, entry), {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    })
  }
  for (const file of files) {
    await fs.writeFile(path.join(target, file.name), Buffer.from(file.data))
  }
  return target
})

ipcMain.handle('reveal-path', async (_event, target) => {
  shell.openPath(target)
})

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
