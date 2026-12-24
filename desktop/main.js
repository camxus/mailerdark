const { app, BrowserWindow, shell } = require('electron')

// The app shows your deployed Mailerdark. Change the address here or set MAILERDARK_URL.
const URL_ = process.env.MAILERDARK_URL || 'https://mailerdark.vercel.app'
const origin = new URL(URL_).origin

function createWindow() {
  const win = new BrowserWindow({ width: 1280, height: 820, minWidth: 900, minHeight: 600, backgroundColor: '#f6f5f1' })
  const openOutside = (url) => /^(https?|mailto):/.test(url) && shell.openExternal(url)
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' } })
  win.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin === origin || url.startsWith('data:')) return
    event.preventDefault()
    openOutside(url)
  })
  win.webContents.on('did-fail-load', (_e, code, _d, _u, isMainFrame) => {
    if (!isMainFrame || code === -3) return
    const page = `<body style="font:15px -apple-system;background:#f6f5f1;color:#14171a;display:grid;place-content:center;height:100vh;margin:0;text-align:center"><h2>Can’t reach Mailerdark</h2><p>Check your connection, then try again.</p><p><a href="${URL_}" style="color:#14171a">Try again</a></p>`
    win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(page))
  })
  win.loadURL(URL_)
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow())
})
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit())
