# CitongGuard 多端发布技术选型分析

- **分析日期：** 2026-12-09
- **目标平台：** Windows、macOS、Linux 桌面客户端
- **分析范围：** 项目现状、桌面封装方案、跨平台适配、原生能力、自动更新、签名、CI/CD、实施成本与风险
- **结论适用前提：** 产品继续采用联网工作平台模式，业务 API 和数据服务部署在服务端；本方案不把后端和数据库打包到每一台客户端。

## 一、结论摘要

建议采用 **Electron + electron-builder** 发布 Windows、macOS 和 Linux 桌面安装包。首期将 Electron 定位为受控的桌面壳，加载项目部署后的 HTTPS 前端站点；FastAPI、Worker、PostgreSQL、Redis 和 S3 兼容对象存储继续按现有方式集中部署。

首期建议的发行目标：

| 平台 | 首期目标 | 后续可增加 |
| --- | --- | --- |
| Windows | x64 NSIS 安装包 | ARM64、企业 MSI/MSIX |
| macOS | DMG，按用户设备发布 Intel、Apple Silicon 或 Universal 构建 | Mac App Store 分发（如有明确需求） |
| Linux | x64 AppImage | 按客户发行版增加 DEB、RPM 或应用商店渠道 |

选择 Electron 的主要原因是项目已有完整的 Vue/TypeScript 浏览器应用，当前浏览器 UI 与服务器部署方式已经成熟，而桌面端并没有大量必须直接访问操作系统的业务能力。Electron 可以复用现有前端，并在三个桌面平台使用随应用发布的 Chromium，降低系统 WebView 之间的渲染差异。当前认证设计又强依赖 HTTPS 同源部署；远程站点壳比本地静态资源壳更贴近现状。

本结论面向**需要安装包、但运行时保持联网访问服务端**的客户端。若要求无网络使用业务工作区、在用户电脑本地运行 API/数据库，或支持本地数据与云端同步，应另行立项设计离线/边缘架构。

## 二、项目现状与发布基础

### 2.1 技术栈和模块边界

- **前端：** Vue 3、TypeScript、Vite、Element Plus、Tailwind CSS、Pinia、Vue Router、ECharts 等，生产产物为静态站点。构建命令会执行契约运行时检查、Vue 类型检查、组件编译检查和 Vite 构建。[前端 package.json](../frontend/package.json) [Vite 配置](../frontend/vite.config.ts)
- **后端：** Python 3.12、FastAPI、SQLAlchemy、Alembic；外部依赖包括 PostgreSQL、Redis 和 S3/MinIO。API 与持久化 Worker 分开运行。[后端 pyproject.toml](../backend/pyproject.toml) [部署指南](deployment.md)
- **共享契约：** `packages/contracts/` 维护 OpenAPI 契约与 TypeScript 类型；前端构建前会校验生成的契约运行时文件。[项目 README](../README.md)
- **现有生产拓扑：** HTTPS 反向代理提供 `frontend/dist/`，并把 `/api` 转发至 FastAPI。数据库、队列、对象存储和 Worker 均属于服务端部署。[部署拓扑](deployment.md#部署拓扑)
- **现有交付包：** `infra/package_release.py` 收集后端源码、迁移、前端静态产物、运维目录和锁文件，生成服务器交付 ZIP；该脚本没有桌面安装包、签名或自动更新能力。[发布脚本](../infra/package_release.py)

仓库中没有发现 Electron/Tauri 桌面壳、桌面发行配置或现有 CI 发布工作流。因此，多端发布主要是新增桌面宿主和发行链路，业务页面本身不需要先重写。

### 2.2 当前前端的跨平台适配情况

前端主要运行在浏览器标准能力之上，Windows、macOS、Linux 均可运行 Vue/Vite 静态站点。当前代码涉及的关键浏览器能力包括：

- 文件选择、图片上传、下载和预览；Excel 导入/导出；打印。
- 摄像头与麦克风权限、`MediaRecorder`、`getUserMedia`。
- 浏览器本地存储、标签页状态、`beforeunload`、剪贴板和 WebSocket。
- `SpeechRecognition` 的本机中文识别能力检测。

大部分能力在桌面 WebView 中可沿用，但系统权限提示、媒体编码、文件下载位置、打印体验及浏览器能力差异需要逐平台验收。当前本机听写会在 API、本地语言服务或安全上下文不可用时提示用户手工填写，这是合适的回退路径；不应将本机语音识别作为所有操作系统都可用的承诺。[听写实现](../frontend/src/components/citong/inspections/LocalDictation.vue) [MDN：SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

路由使用 `createWebHistory()`，当前 Vite 生产基路径默认为 `/`。这适合当前站点部署，但本地内嵌资源若改用应用协议，需确认资源路径、刷新回退和服务地址。[前端路由](../frontend/src/router/index.ts) [Vite 配置](../frontend/vite.config.ts)

### 2.3 认证同源约束

这是桌面封装前必须优先保护的架构约束：

1. 前端 API 调用使用相对路径 `/api/...`，并将 `fetch` 凭据模式固定为 `same-origin`。[传输层](../frontend/src/services/transport.ts)
2. 生产会话 Cookie 使用 `HttpOnly`、`Secure`、`SameSite=Lax` 等属性；安全 Cookie 名称使用 `__Host-` 前缀。[认证实现](../backend/src/citong/api/authentication.py)
3. 服务端会检查请求的 `Origin`（或 `Referer`）是否与配置的 `auth_public_origin` 一致。[来源校验](../backend/src/citong/api/authentication.py)
4. 生产部署要求 HTTPS 反向代理同源提供前端与 `/api`。[生产部署说明](deployment.md)

因此，首期建议 Electron 直接打开经部署的 HTTPS 应用地址，使页面仍从正式站点源加载，并继续通过该站点的 `/api` 访问业务服务。若把前端打进安装包并从 `file://`、`app://` 或 `tauri://` 加载，再直接请求外部 API，来源、Cookie 和跨域行为都会改变；这不是简单把 API URL 改成配置项就能安全解决的问题。该路径需要单独设计 API 目标、CORS、Cookie 属性和 CSRF 来源策略，并完成安全审查。

## 三、方案评估

### 3.1 Web/PWA

**优点：** 无需桌面主进程；继续使用现有 HTTPS 同源认证；前端通过服务端部署快速更新；开发和运维成本最低。

**限制：** 需要增加 Web App Manifest、图标和安装体验配置；桌面安装、系统集成和更新能力受各系统浏览器支持影响；不会生成统一的原生安装包，也无法提供稳定一致的桌面运行时。

**适用场景：** 用户只需要“像桌面应用一样打开”的入口，能够接受浏览器安装方式。

**成本评估：** 低，约 3–7 人日，可作为试点或 Electron 之前的轻量入口；估算不包括离线业务工作区。

### 3.2 Electron

**优点：** 可复用现有 Vue/TypeScript 前端；Windows、macOS、Linux 使用随 Electron 发布的 Chromium；文件、下载、窗口、系统通知和更新等能力有成熟的桌面 API；electron-builder 支持 NSIS、DMG、AppImage、DEB、RPM 等发行目标。[electron-builder 自动更新说明](https://www.electron.build/v26/docs/features/auto-update/) [Linux 发行格式](https://www.electron.build/v26/docs/linux/)

**限制：** 安装包和内存占用通常高于系统 WebView 方案；需要持续更新 Electron/Chromium；远程网页不能获得任意 Node.js 或文件系统权限；Linux 的格式、系统依赖和更新授权需要分别规划。

**适用场景：** 现有产品已经是浏览器工作平台，要求在三大桌面平台提供安装包，并优先保证浏览器行为一致。

**成本评估：** 中。仅实现联网桌面壳的 MVP 约 1–2 周；如包含三端签名、更新、CI/CD、安装升级验证和权限梳理，粗估约 2–4 周。若改为本地内嵌前端并直连远端 API，另需承担认证/CORS 改造成本。

### 3.3 Tauri 2

**优点：** 应用资源占用和安装体积通常较小；可以通过 Rust 命令和插件调用原生能力；官方更新插件支持 Windows、macOS、Linux，并要求更新制品带签名。[Tauri Updater](https://v2.tauri.app/plugin/updater/)

**限制：** Windows 使用 WebView2、macOS 使用 WKWebView、Linux 使用 WebKitGTK，渲染与 Web API 能力会随系统引擎变化；Linux 构建需要 WebKitGTK 相关依赖，发行时也要明确兼容的系统基线。[Tauri 进程模型](https://v2.tauri.app/concept/process-model/) [Tauri 前置依赖](https://v2.tauri.app/start/prerequisites/) Tauri 会增加 Rust 壳层及插件维护面。

**适用场景：** 体积、启动资源和内存占用优先；Linux 支持范围明确；团队愿意维护 Rust，并且已经验证目标 WebView 对媒体与语音功能的支持。

**成本评估：** 中，约 2–4 周可完成联网壳的生产级首版，主要额外投入是 Rust 构建环境、跨 WebView 验收和平台依赖梳理。

### 3.4 原生或其他跨平台重写

Qt、Flutter、.NET MAUI 等方案可提供更深的原生集成，但要重建项目中的登录与权限流程、业务路由、复杂表单、工作台、数据表和状态交互。即使继续复用 OpenAPI 契约，UI 和业务状态逻辑仍需重新实现，并长期维护 Web 与桌面两套前端。

**适用场景：** 必须支持强离线、本地硬件集成、复杂后台任务或平台级体验，并且有足够预算建立长期桌面客户端团队。

**成本评估：** 高，通常是数月级别；就当前“将现有工作平台发布到桌面”这一目标而言，不建议作为首选。

## 四、方案对照与选择

| 评估项 | Web/PWA | Electron | Tauri 2 | 原生/跨平台重写 |
| --- | --- | --- | --- | --- |
| 复用现有 Vue 页面 | 高 | 高 | 高 | 低 |
| 生成 Windows/macOS/Linux 安装包 | 低/受浏览器影响 | 高 | 高 | 高 |
| 保持当前 HTTPS 同源认证 | 高 | 高（加载部署站点时） | 可行，但须验证远程 WebView 会话和权限 | 需重做客户端认证设计 |
| 渲染行为一致性 | 取决于浏览器 | 高，随包 Chromium | 中，各系统 WebView 不同 | 高，但需要重新实现 UI |
| 安装包体积/资源占用 | 最低 | 较高 | 较低 | 依实现而异 |
| 原生能力接入 | 低至中 | 高 | 高 | 最高 |
| 发布和更新复杂度 | 低 | 中 | 中 | 高 |
| 适合当前项目 | 可作轻量入口 | **最适合** | 备选 | 当前不适合 |

**选择 Electron 的关键依据：** 当前主要挑战是保留同源安全语义并可靠发行三端安装包，而不是大量本地硬件能力或极低运行占用。Electron 的 Chromium 一致性、现有 JS/TS 技术栈和成熟打包生态更符合这些优先级。Tauri 的安装体积和签名更新机制有优势，但目标 Linux WebKitGTK 基线与三个 WebView 的能力差异会增加本项目的媒体功能验收工作。

## 五、推荐架构

```mermaid
flowchart LR
  CI[CI/CD 多平台构建] --> WIN[Windows NSIS 安装包]
  CI --> MAC[macOS DMG 安装包]
  CI --> LINUX[Linux AppImage / 可选 DEB、RPM]
  WIN --> CLIENT[Electron 桌面客户端]
  MAC --> CLIENT
  LINUX --> CLIENT
  CLIENT -->|受控 HTTPS 应用源| WEB[部署中的 Vue 前端]
  WEB -->|同源 /api| API[FastAPI API]
  API --> DB[(PostgreSQL)]
  API --> REDIS[(Redis)]
  API --> S3[(S3 / MinIO)]
  WORKER[持久化 Worker] --> DB
  WORKER --> REDIS
  WORKER --> S3
```

首期桌面壳只加载配置的受信任 HTTPS 应用地址。对已部署到不同客户环境的实例，可通过发行配置或受控的首次启动服务器地址设置来选择站点；不要允许壳层任意加载网页并对其开放桌面 API。

远程站点方式下，业务前端仍由服务器发布；Electron 自动更新主要更新桌面壳、运行时、签名和桌面能力。应同时维护桌面壳版本与服务端前端兼容关系，避免服务器前端调用尚未部署到旧壳中的本地接口。

## 六、打包、原生权限、更新与签名设计

### 6.1 安装包和 Linux 范围

- **Windows：** 首发 x64 NSIS 安装器，明确单用户或全机安装策略；企业部署需要时再增加 MSI/MSIX。
- **macOS：** DMG。发布前确定 Intel、Apple Silicon 或 Universal 架构和最低 macOS 版本。
- **Linux：** 先发布 AppImage，减少首发需要维护的发行版包数量。若明确客户使用 Ubuntu/Debian、Fedora/RHEL，再补 DEB/RPM；Snap、Flatpak 或 Arch 包应按真实用户需求增补。
- 对每种格式记录最低系统库基线、架构、依赖项和升级策略。Linux 不是单一运行环境，不能只以“能生成 Linux 包”作为支持承诺。

### 6.2 原生能力与安全

现有的文件选择、文件上传下载、录音和打印先沿用浏览器接口；只有出现明确需求时才增加主进程桥接，例如系统托盘、桌面通知、原生保存对话框或自定义协议。

若加载远程页面，Electron 应做到：

1. 禁用 renderer 的 Node 集成；启用 `contextIsolation` 和进程沙箱，保持 `webSecurity`。
2. 限定可加载的正式 HTTPS 源，拒绝意外导航和未知新窗口；外部链接使用系统浏览器打开。
3. 仅对受信任的应用源处理摄像头/麦克风权限；不向页面暴露通用文件系统、进程启动或 shell 命令接口。
4. 对所有 IPC 调用校验发送方来源，且只暴露窄而明确的功能。
5. 持续更新 Electron 运行时及依赖，并在每次升级时做桌面安全配置检查。

Electron 官方安全清单明确建议禁用远程内容的 Node 集成、启用上下文隔离和沙箱、限制导航及窗口，并使用安全内容。[Electron 安全指南](https://www.electronjs.org/docs/latest/tutorial/security)

### 6.3 自动更新

- Windows/macOS 可使用 Electron 更新链路，并确保更新制品与应用签名匹配。
- Electron 内置 `autoUpdater` 支持 macOS 和 Windows；Linux 没有内置更新能力，官方建议通过系统包管理器更新。[Electron autoUpdater](https://www.electronjs.org/docs/latest/api/auto-updater)
- electron-builder/electron-updater 提供 NSIS、DMG、AppImage、DEB、RPM 等更新目标。AppImage 可采用应用内更新；DEB/RPM 安装更新涉及包管理器和提权提示，应优先考虑签名的软件源，而不是静默绕过用户授权。[electron-builder 自动更新说明](https://www.electron.build/v26/docs/features/auto-update/)
- 更新制品放在独立的 HTTPS 发布/CDN 存储中，不与业务证据对象桶混用。更新通道至少区分测试/预发布和正式版，保留已发布版本及可审计的校验信息。
- 选用的打包器和更新器版本需在实施时锁定，并核对该稳定版本支持的 manifest 签名、平台目标和降级策略；不要根据浮动的 `latest` 文档假定安全能力。

### 6.4 代码签名

- **Windows：** 对安装器和可执行文件使用 Authenticode 签名，并在 CI 中检查签名失败时构建必须失败，避免误发未签名产物。
- **macOS：** 使用 Developer ID 签名并完成 Apple 公证；安装时要正确配置 hardened runtime 和所需 entitlements。Electron 文档说明 macOS 签名/公证需 Apple 开发者账户及 macOS/Xcode 环境。[Electron 代码签名](https://www.electronjs.org/docs/latest/tutorial/code-signing)
- **Linux：** 按 AppImage、DEB、RPM 或仓库方式设计包签名和更新元数据校验。应用内下载校验、包签名、软件源签名是不同层次，应明确用户安装路径所信任的公钥。
- **更新密钥：** 将签名密钥置于 CI 的受保护密钥库或 HSM/KMS 工作流，不放在代码仓库和普通构建日志中；建立备份、轮换和泄漏应急流程。

## 七、CI/CD 发布流程建议

当前前端 `build` 命令已经串联契约检查、类型检查、组件检查和 Vite 生产构建，可将这些步骤作为桌面发行的前置门禁。[前端构建脚本](../frontend/package.json)

建议建立独立的桌面客户端流水线，与服务器 ZIP 发布分开：

1. **版本与依赖固定：** 以 `.node-version`、pnpm packageManager 字段和锁文件固定构建环境。README、`.node-version` 和 package `engines` 当前约束不同，实施时应明确 CI 的唯一 Node 版本。[README](../README.md) [package.json](../frontend/package.json) [.node-version](../.node-version)
2. **前端构建：** 使用冻结锁文件安装依赖，运行 OpenAPI/运行时契约检查、类型检查、组件编译检查和 Vite 生产构建。
3. **平台构建：** Windows runner 产出 Windows 安装包；macOS runner 完成 macOS 签名、公证和 DMG；Linux runner 产出选定 Linux 格式。首期先支持 x64；增加 ARM64 前应建立设备和安装升级验证环境。
4. **签名和核验：** CI 使用受保护的签名凭据；签名失败、notarization 失败或制品校验失败时终止发布。
5. **分阶段发布：** 先上传内部测试/预发布渠道，验证首次安装、覆盖升级、登录与 Cookie 持久化、媒体权限、文件导入导出和更新恢复，再推到正式频道。
6. **版本和回滚：** 版本号、更新通道、发行说明和各平台制品保持一致；保留可审计的制品哈希和前一稳定版本。桌面壳回滚与服务端前端回滚应分别设计。

若使用 GitHub Actions、GitLab CI 或其他平台，需要配置 Windows、macOS、Linux runner，以及签名证书、Apple 公证凭据和更新签名密钥的权限隔离。桌面流水线不应替代现有 `infra/package_release.py`；后者仍负责服务器交付 ZIP。

## 八、改造成本、风险与缓解

### 8.1 粗略成本

以下估算以 1 名熟悉 Vue/TypeScript 的工程师、先做联网客户端、首发 x64 为基线，不含证书采购和内部审批等待时间。

| 工作项 | 粗略投入 | 主要内容 |
| --- | --- | --- |
| Web/PWA 安装体验（可选） | 3–7 人日 | manifest、图标、安装体验、更新与缓存策略 |
| Electron 联网壳 MVP | 1–2 周 | 主进程、可信站点加载、权限处理、外链和下载 |
| 生产级三端发布 | 2–4 周 | 三平台打包签名、更新源、CI/CD、安装与升级验收 |
| 本地内嵌前端并跨源直连 API | 在 Electron 方案上增加约 2–4 周或更多 | API 配置、CORS、Cookie、CSRF、来源校验和安全验证 |
| 原生或离线全栈客户端 | 数月级，需单独评估 | UI 重写、本地后端、数据同步、数据库迁移和灾备 |

### 8.2 风险与缓解

| 风险 | 影响 | 建议 |
| --- | --- | --- |
| 桌面页脱离正式 HTTPS 源 | 登录 Cookie 不发送或来源校验拒绝请求 | 首期加载部署站点，保持同源 `/api`；本地内嵌路线必须先完成安全设计 |
| Electron 远程页面暴露桌面能力 | 页面漏洞扩大为本机系统访问风险 | 使用严格来源白名单、禁用 Node 集成、隔离上下文、沙箱和最小 IPC |
| 摄像头、麦克风、打印、下载体验跨平台不同 | 巡检采集和报告工作流受影响 | 对目标操作系统和 WebView 版本建立验收矩阵，保留手工录入和浏览器能力回退 |
| 本机语音识别不可用 | 语音辅助记录无法启动 | 将其标记为可选增强，不上传本地录音作识别前提，保留手工填写回退 |
| Linux 发行版和包格式过多 | 安装、依赖及升级工单增加 | 先定义支持发行版、版本与架构；首期 AppImage，按客户分布增加 DEB/RPM |
| 签名凭据泄漏或丢失 | 冒名发布或已安装客户端无法安全接收更新 | CI 限权、密钥离线备份、审计和轮换演练 |
| 服务端前端与旧桌面壳能力不兼容 | 老客户端出现功能错误 | 明确壳 API 兼容策略；远程网页不应依赖未发布的桌面接口 |
| 客户要求离线或本地服务器 | 现有联网部署模型不满足现场约束 | 单独评估边缘服务、数据加密、离线队列、同步冲突和升级回滚，不将开发 Compose 直接复制到客户端 |

## 九、推荐实施顺序

1. 明确最低支持的 Windows/macOS 版本、Linux 发行版与架构、客户环境地址形式、安装范围及是否要求离线。
2. 以 Electron 做联网桌面壳原型，确认正式 HTTPS 源下的登录、Cookie、刷新路由、媒体权限、文件上传下载和外链行为。
3. 选择 electron-builder 和更新方案，落实 Windows/macOS/Linux 首发包格式、代码签名和更新密钥存放策略。
4. 建立多平台 CI，先推内部测试频道；验证全新安装、版本升级、断网恢复、权限拒绝、退出登录和更新失败恢复。
5. 试点通过后发布正式安装包，按客户 Linux 发行版占比再决定 DEB、RPM、Flatpak 或 Snap 等额外渠道。

## 十、已落地的桌面构建与 CI/CD 方案

本项目的桌面工程按 CitongGuard 现有服务端边界实现，借鉴 `scenic-ai-guide` 的构建分层和多平台发布方式，但不把 CitongGuard 后端复制进安装包。

与第五节推荐的"加载已部署站点"相比，落地方案改为**安装包内置前端 + 本地回环代理**：交付要求安装包本身必须包含登录页，并且能在没有现成 HTTPS 部署站点的情况下完成登录验收，因此页面不依赖远程站点加载。

- 安装包内置 `frontend/dist`；Electron 启动后在 `127.0.0.1` 随机端口提供本地站点（含登录页），并把 `/api` 代理到服务器地址。
- 服务器地址优先级：用户保存的配置（`userData/desktop-config.json`）优先，其次是构建期通过 `CITONG_DESKTOP_DEFAULT_BACKEND` 写入的内置默认值；两者都没有时显示服务器设置页。设置页始终可从「文件 → 服务器设置」打开。地址仅接受 `https` 根地址，或限本机回环地址的 `http` 根地址，拒绝内嵌凭据、路径、查询参数与片段。
- 正式站点部署完成后，用站点根地址作为 `CITONG_DESKTOP_DEFAULT_BACKEND` 构建即可让安装包直接进入登录页；当前本机验收包内置 `http://127.0.0.1:8123`。
- 代理转发时把 `Origin`/`Referer` 改写为所配置的服务器地址，使后端的来源校验继续生效；会话 Cookie 原样透传（Electron 43 的 Chromium 接受回环 HTTP 上的 `Secure`/`__Host-` Cookie）。
- 渲染进程禁用 Node 集成，启用 `contextIsolation`、`sandbox` 与 `webSecurity`，不注入预加载桥；导航与窗口创建限制在本地回环源，外部 HTTPS 与邮件链接交由系统打开；媒体与剪贴板权限只授予本地回环源。
- 客户端不含服务端账号、CSRF 密钥、数据库连接、S3 凭据、Redis 密码或业务 Secret。所配置的服务器必须同源提供前端与 `/api`，后端 `CITONG_AUTH_PUBLIC_ORIGIN` 也必须指向该地址。

### 版本和打包目标

| 项目 | 采用版本/目标 |
| --- | --- |
| 桌面应用版本 | `0.1.0`，按用户要求与参考项目的发布基准对齐 |
| Electron | `43.4.0` |
| electron-builder | `26.15.3` |
| CI Node.js | 22.x；使用仓库前端指定的 pnpm `11.13.0` |
| Windows | 原生 `windows-2025` runner，x64 NSIS `.exe` |
| macOS | `macos-15-intel` 构建 x64 DMG；`macos-15` 构建 arm64 DMG |
| Linux | Ubuntu 22.04 runner，x64 AppImage、DEB、RPM |

这些 Electron/electron-builder/runner 版本参照 `scenic-ai-guide` 当前桌面构建配置；pnpm 采用 CitongGuard 自身锁文件所声明的 `11.13.0`，避免使用不同 pnpm 版本重写或误读锁文件。

### 工作流行为

新增 `.github/workflows/desktop-artifacts.yml`：

1. `workflow_dispatch` 可手动选分支；推送到 `main` 的桌面、前端、共享契约或本工作流相关变更会自动触发。
2. 所有构建只读仓库权限；同一分支的新构建会取消仍在运行的旧构建。
3. Ubuntu 24.04 上先安装锁定依赖，运行 `packages/contracts` 检查并执行前端生产构建。该构建是桌面包任务的前置门禁。
4. 通过 Windows、Intel macOS、Apple Silicon macOS、Linux 原生 runner 矩阵各自产生安装包，避免在 Windows 上交叉构建 macOS/Linux 包。
5. 每个平台对版本文件与 npm 锁文件进行一致性检查，使用 `npm ci` 安装桌面依赖；打包步骤读取可选仓库变量 `CITONG_DESKTOP_DEFAULT_BACKEND` 作为内置服务器地址（未设置则安装包首次启动要求填写）；Windows 额外对打包产物执行冒烟测试；生成 SHA-256 清单并上传 GitHub Actions Artifact，保留 30 天。
6. 该工作流用于内部构建和测试下载，不创建 GitHub Release、不自动更新客户端，也未配置生产签名。发布签名启用前须配置受保护的 Windows/macOS 签名环境；当前工作流不会注入业务 Secret。

### 构建链路的前置修复

干净检出无法直接执行 `pnpm --dir frontend build`，本次一并修复：

- `frontend/pnpm-workspace.yaml` 的 `allowBuilds` 原为占位值，pnpm 11 会直接终止安装；现显式声明 `esbuild`、`vue-demi`、`@parcel/watcher` 允许构建，`core-js`、`es5-ext` 拒绝构建。
- 自动导入声明（`src/types/import/*.d.ts`）被 git 忽略且不会在类型检查前生成；新增 `scripts/generate-import-types.mjs` 并在 `typecheck` 前执行，使 `vue-tsc` 在干净环境下可运行。

### 本地构建与验证

本地可在 Windows 上运行 `pnpm --dir packages/contracts check`、`pnpm --dir frontend build`，再进入 `desktop/` 执行 `npm ci` 和 `npm run dist:win`，产物位于 `desktop/dist/`。macOS 与 Linux 包须在对应 runner 构建；没有相应原生 runner 时，不应把 Windows 本地交叉构建结果当作最终平台安装包。

`desktop/` 提供 `--smoke-test` 模式：未配置服务器时验证设置页可加载；通过 `CITONG_DESKTOP_SMOKE_BACKEND`、`CITONG_DESKTOP_SMOKE_LOGIN_HANDLE`、`CITONG_DESKTOP_SMOKE_PASSWORD` 可在真实后端上验证"登录 → 进入项目工作台 → 退出登录"完整链路，并可用 `CITONG_DESKTOP_SMOKE_SCREENSHOT_DIR` 导出截图。详细说明见 [desktop/README.md](../desktop/README.md)。

## 十一、参考资料

- [Electron 安全指南](https://www.electronjs.org/docs/latest/tutorial/security)
- [Electron autoUpdater API](https://www.electronjs.org/docs/latest/api/auto-updater)
- [Electron 代码签名](https://www.electronjs.org/docs/latest/tutorial/code-signing)
- [electron-builder v26 自动更新](https://www.electron.build/v26/docs/features/auto-update/)
- [electron-builder v26 Linux 发行格式](https://www.electron.build/v26/docs/linux/)
- [Tauri 2 进程模型与 WebView](https://v2.tauri.app/concept/process-model/)
- [Tauri 2 系统前置依赖](https://v2.tauri.app/start/prerequisites/)
- [Tauri 2 更新插件与更新签名](https://v2.tauri.app/plugin/updater/)
- [MDN SpeechRecognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

