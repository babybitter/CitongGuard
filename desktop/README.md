# 刺桐智护桌面客户端

Electron 桌面壳：安装包内置 `frontend/dist`（含登录页），启动后在 `127.0.0.1` 随机端口提供本地站点，并把 `/api` 代理到服务器地址。客户端不包含后端、数据库或任何业务密钥。

## 目录

| 路径 | 作用 |
| --- | --- |
| `main.mjs` | 主进程：窗口、导航与权限限制、菜单、冒烟测试 |
| `local-server.mjs` | 本地回环服务：静态资源、`/api` 反向代理、服务器地址配置接口 |
| `setup/index.html` | 服务器设置页（文件 → 服务器设置） |
| `electron-builder.yml` | Windows NSIS、macOS DMG、Linux AppImage/DEB/RPM 打包配置 |
| `scripts/ensure-web-build.mjs` | 打包前确认前端产物存在 |
| `scripts/write-default-backend.mjs` | 按 `CITONG_DESKTOP_DEFAULT_BACKEND` 生成内置默认服务器地址 |
| `scripts/create-checksums.mjs` | 生成 `SHA256SUMS.txt` |

## 服务器地址

地址优先级：冒烟测试覆盖（仅 `--smoke-test`） > 用户保存的配置 > 构建期内置默认值。

```bash
CITONG_DESKTOP_DEFAULT_BACKEND=https://heritage.example.org npm run dist:win
```

设置该变量后，安装后直接进入登录页，不再出现服务器设置页；未设置时首次启动要求填写地址。两种情况下都可以通过「文件 → 服务器设置」查看或改写地址，用户保存的配置优先于内置默认值。

## 本地构建

```bash
pnpm --dir packages/contracts check
pnpm --dir frontend build
cd desktop
npm ci
npm run dist:win      # 产物位于 desktop/dist/
```

macOS 与 Linux 安装包必须在对应平台的原生环境构建，不要在 Windows 上交叉构建。

## 运行与验证

```bash
npm start                     # 启动客户端
npm run start:smoke           # 冒烟测试：仅验证窗口与设置页可加载
```

带后端的完整登录验证（登录 → 进入工作台 → 退出）：

```bash
CITONG_DESKTOP_SMOKE_BACKEND=http://127.0.0.1:8123 \
CITONG_DESKTOP_SMOKE_LOGIN_HANDLE=<账号> \
CITONG_DESKTOP_SMOKE_PASSWORD=<密码> \
CITONG_DESKTOP_SMOKE_SCREENSHOT_DIR=<截图目录> \
npm run start:smoke
```

`CITONG_DESKTOP_SMOKE_BACKEND` 只在 `--smoke-test` 模式下生效，不会写入用户配置。

## 安全边界

- 渲染进程禁用 Node 集成，启用 `contextIsolation`、`sandbox` 与 `webSecurity`；不注入预加载桥，页面无法访问任何桌面 API。
- 仅允许导航到本地回环源；其他地址由系统浏览器打开。
- 摄像头、麦克风与剪贴板写入权限只授予本地回环源。
- 本地服务只监听 `127.0.0.1`；代理 `/api` 时把 `Origin`/`Referer` 改写为所配置的服务器地址，使后端的来源校验继续生效；Cookie 原样透传。
- 服务器地址仅接受 `http`（限本机回环地址）或 `https` 根地址，拒绝内嵌凭据、路径、参数与片段。

## 现状限制

- 未配置代码签名、公证与自动更新，也不创建 GitHub Release；CI 产物仅上传 Actions Artifact。
- 客户端必须连接可访问的后端；不支持离线业务操作。
- 所配置的服务器需同源提供前端与 `/api`，且后端 `CITONG_AUTH_PUBLIC_ORIGIN` 指向该地址。
