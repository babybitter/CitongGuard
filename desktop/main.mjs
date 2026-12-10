import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow, Menu, session, shell } from 'electron'
import { startLocalServer } from './local-server.mjs'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const smokeTest = process.argv.includes('--smoke-test')
const ALLOWED_PERMISSIONS = new Set(['media', 'clipboard-sanitized-write'])
const EXTERNAL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:'])

let localServer = null
let localOrigin = ''
let mainWindow = null

const webRoot = app.isPackaged
  ? path.join(app.getAppPath(), 'web', 'dist')
  : path.resolve(currentDir, '..', 'frontend', 'dist')

function isLocalUrl(rawUrl) {
  try {
    return new URL(rawUrl).origin === localOrigin
  } catch {
    return false
  }
}

function openExternally(rawUrl) {
  try {
    const url = new URL(rawUrl)
    if (EXTERNAL_PROTOCOLS.has(url.protocol)) {
      void shell.openExternal(rawUrl)
    }
  } catch {
    // Malformed URLs are dropped instead of being handed to the OS.
  }
}

function secureWebPreferences() {
  return {
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
    spellcheck: false
  }
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    title: '刺桐智护',
    backgroundColor: '#ffffff',
    webPreferences: secureWebPreferences()
  })
  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isLocalUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: { webPreferences: secureWebPreferences() }
      }
    }
    openExternally(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (!isLocalUrl(url)) {
      event.preventDefault()
      openExternally(url)
    }
  })
  return window
}

function buildMenu() {
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    {
      label: '文件',
      submenu: [
        {
          label: '服务器设置',
          click: () => mainWindow?.loadURL(`${localOrigin}/__desktop/setup`)
        },
        { type: 'separator' },
        { role: 'quit', label: '退出' }
      ]
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '重新载入' },
        { role: 'toggleDevTools', label: '开发者工具' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function configureSessionPermissions() {
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => {
    callback(ALLOWED_PERMISSIONS.has(permission) && isLocalUrl(details.requestingUrl))
  })
  session.defaultSession.setPermissionCheckHandler((_contents, permission, requestingOrigin) =>
    ALLOWED_PERMISSIONS.has(permission) && isLocalUrl(requestingOrigin)
  )
}

const PAGE_STATE_SOURCE = `(() => ({
  ready: document.readyState === 'complete',
  path: location.pathname,
  title: document.title,
  hasPasswordField: Boolean(document.querySelector('input[type="password"]')),
  text: (document.body?.innerText ?? '').replace(/\\s+/g, ' ').slice(0, 160)
}))()`

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function readPageState(window) {
  try {
    return await window.webContents.executeJavaScript(PAGE_STATE_SOURCE, true)
  } catch {
    return null
  }
}

async function waitForSettledPage(window, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let previous = null
  while (Date.now() < deadline) {
    const state = await readPageState(window)
    if (state?.ready) {
      if (previous && previous.path === state.path && previous.hasPasswordField === state.hasPasswordField) {
        return state
      }
      previous = state
    } else {
      previous = null
    }
    await delay(500)
  }
  return null
}

function loginSource({ loginHandle, password }) {
  return `(async () => {
    const login = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ login_handle: ${JSON.stringify(loginHandle)}, password: ${JSON.stringify(password)} })
    })
    if (!login.ok) {
      return { ok: false, step: 'login', status: login.status }
    }
    const sessionResponse = await fetch('/api/auth/session', { credentials: 'same-origin' })
    const session = await sessionResponse.json()
    return {
      ok: sessionResponse.ok && Boolean(session.csrf_token) && Boolean(session.account),
      step: 'login',
      loginStatus: login.status,
      sessionStatus: sessionResponse.status,
      account: session.account ? { login_handle: session.account.login_handle, display_name: session.account.display_name } : null
    }
  })()`
}

function logoutSource() {
  return `(async () => {
    const sessionResponse = await fetch('/api/auth/session', { credentials: 'same-origin' })
    const session = await sessionResponse.json()
    const logout = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'X-CSRF-Token': session.csrf_token ?? '' }
    })
    const after = await fetch('/api/auth/session', { credentials: 'same-origin' })
    let afterBody = null
    try {
      afterBody = await after.json()
    } catch {
      afterBody = null
    }
    return {
      ok: logout.ok && !afterBody?.account,
      step: 'logout',
      logoutStatus: logout.status,
      afterSessionStatus: after.status,
      afterAuthenticated: Boolean(afterBody?.account)
    }
  })()`
}

async function captureScreenshot(window, directory, name) {
  if (!directory) {
    return
  }
  await mkdir(directory, { recursive: true })
  const image = await window.webContents.capturePage()
  await writeFile(path.join(directory, name), image.toPNG())
}

async function runSmokeTest(window) {
  const loginHandle = process.env.CITONG_DESKTOP_SMOKE_LOGIN_HANDLE
  const password = process.env.CITONG_DESKTOP_SMOKE_PASSWORD
  const screenshotDir = process.env.CITONG_DESKTOP_SMOKE_SCREENSHOT_DIR
  const report = { version: app.getVersion(), localOrigin, backend: localServer.origin }

  const initial = await waitForSettledPage(window, 30000)
  report.initial = initial
  await captureScreenshot(window, screenshotDir, '01-initial.png')
  let ok = Boolean(initial)

  if (loginHandle && password) {
    report.login = await window.webContents.executeJavaScript(loginSource({ loginHandle, password }), true)
    await window.loadURL(`${localOrigin}/`)
    report.workspace = await waitForSettledPage(window, 30000)
    await captureScreenshot(window, screenshotDir, '02-workspace.png')
    report.logout = await window.webContents.executeJavaScript(logoutSource(), true)
    await window.loadURL(`${localOrigin}/`)
    report.afterLogout = await waitForSettledPage(window, 30000)
    await captureScreenshot(window, screenshotDir, '03-after-logout.png')
    ok =
      ok &&
      report.login.ok &&
      Boolean(report.workspace) &&
      !report.workspace.hasPasswordField &&
      report.logout.ok &&
      Boolean(report.afterLogout?.hasPasswordField)
  }

  console.log(`CITONG_DESKTOP_SMOKE ${JSON.stringify(report)}`)
  return ok ? 0 : 1
}

async function readDefaultBackendOrigin() {
  try {
    const parsed = JSON.parse(await readFile(path.join(currentDir, 'generated', 'default-backend.json'), 'utf8'))
    return typeof parsed?.origin === 'string' ? parsed.origin : null
  } catch {
    return null
  }
}

async function start() {
  localServer = await startLocalServer({
    webRoot,
    setupRoot: path.join(currentDir, 'setup'),
    configPath: path.join(app.getPath('userData'), 'desktop-config.json'),
    appVersion: app.getVersion(),
    originOverride: smokeTest ? process.env.CITONG_DESKTOP_SMOKE_BACKEND : undefined,
    defaultOrigin: await readDefaultBackendOrigin()
  })
  localOrigin = `http://127.0.0.1:${localServer.port}`
  configureSessionPermissions()
  buildMenu()
  mainWindow = createWindow()
  const entry = localServer.origin ? `${localOrigin}/` : `${localOrigin}/__desktop/setup`
  await mainWindow.loadURL(entry)
  if (smokeTest) {
    const code = await runSmokeTest(mainWindow)
    await localServer.close()
    app.exit(code)
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) {
      return
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore()
    }
    mainWindow.focus()
  })

  app.whenReady().then(start).catch((error) => {
    console.error(error)
    app.exit(1)
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0 && localServer) {
      mainWindow = createWindow()
      void mainWindow.loadURL(localServer.origin ? `${localOrigin}/` : `${localOrigin}/__desktop/setup`)
    }
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  app.on('before-quit', () => {
    void localServer?.close()
  })
}
