# CitongGuard · 刺桐智护

面向泉州砖石古建与闽南传统民居的预防性保护多模态工作平台。本项目将原 **CitongGuard (`citong-ai-heritage`)** 的 FastAPI 全栈业务体系、契约校验体系、权威科研基准与科普原型，统一整合至基于 **Art Design Pro** 的现代化 Vue 3 + TypeScript + Element Plus + Tailwind CSS v4 前端工作空间底座中。

---

## 核心架构与模块总览

| 目录 / 模块 | 定位与职责 | 核心内容说明 |
| --- | --- | --- |
| `frontend/` | **统一前端工作空间与 AI 演示底座**（基于 Art Design Pro） | 保留全部 `citong` 业务域视图（`HomeView` / `AssetsView` / `InspectionsView` / `ConditionsView` / `ReviewsView` / `FollowupsView` / `KnowledgeView` / `CaseLibraryView` / `ReportsView` / `SopTemplatesView` / `SopInstancesView` / `AdministrationView`）、Cookie 会话与 CSRF 状态机，并新增 3 个原生 Vue 3 演示模块：多模态 AI 巡检台（`/showcase/inspect`）、50 条非遗国标 RAG 库（`/showcase/rag-kb`）、Exp1–Exp3 与调研实测看板（`/showcase/benchmarks`） |
| `backend/` | **FastAPI 预防性保护业务后端** (`citong-backend`) | Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL + Redis + 对象存储（S3/MinIO）；包含 `identity`、`assets`、`inspections`、`evidence`、`jobs`、`review`、`issues`、`knowledge`、`sop`、`reports`、`notifications` 共 11 个领域分组、18 个 API/领域模块，暴露 `/api` 与 `/api/openapi.json` |
| `packages/contracts/` | **前后端共享 OpenAPI 契约与运行时校验** (`@citong/contracts`) | 锁定 OpenAPI 3.1 Schema（`openapi.json`、`src/openapi.d.ts`）与结构化契约验证脚本（`pnpm check`），保障前端工作空间响应格式与领域枚举零漂移 |
| `benchmarks/` | **原始实验脚本、量化结果与权威数据溯源文档** | 保留完整评测数据与源码：`exp1_cv_benchmark.py` / `exp1_summary.json`、`exp2_rag_guardrail_benchmark.py` / `exp2_summary.json`、`exp3_deepseek_ablation_benchmark.py` / `exp3_summary.json`、`survey_pilot_summary.json`、`minnan_heritage_rag_kb.json`、`official_data_sources.md` 及调研问卷原件 |
| `docs/` | **部署与生产运维手册** | `deployment.md`、`operations.md`、`production-configuration.example.json` |
| `infra/` | **基础设施、预检与发布打包工具链** | `compose.yaml`、环境预检脚本 `preflight.py`、开发服务编排 `dev_services.py`、原生校验 `verify_native.py` 与交付归档工具 `package_release.py` |
| `prototype/` | **原始独立网页科普原型备份** | 完整保留原始单页纯静态原型（`index.html`、`app.js`、`styles.css`），与重构后的 Vue 3 `showcase` 模块并行留档 |

---

## 安全与双模式边界设计

1. **受保护业务工作空间（`/projects/:projectId/*`）**：
   - 严格沿用 FastAPI `HttpOnly` Cookie 会话（`GET /api/auth/session`）、`X-CSRF-Token` 校验、基于项目的 `capabilities.navigation_keys` 与 `authorization_version` 动态权限收敛，以及标签页草稿绑定（`captureDrafts`）与离开/退出提示（`beforeunload`）。
   - 不提供客户端自助注册或伪造登录态；未认证访问业务路由会自动收敛至 `/login`。
2. **开放式科研与 AI 科普工作台（`/showcase/*`）**：
   - `/showcase/inspect`（浏览器纯本地 Canvas HSV 盐析/地衣检测 + Sobel 边缘梯度测算 + 4-Agent 研判流程与可打印 A4 建议单，可选接入 OpenAI 兼容在线 VLM 接口）、`/showcase/rag-kb` 与 `/showcase/benchmarks` 支持在登录后或离线访客模式下独立体验，无需后端鉴权即可核验实验数据与科普流程。

---

## 环境要求与快速启动

- **Node.js**：>= 22.14.0（推荐与 `.node-version` 保持一致）与 **pnpm**：10+ / 11.x
- **Python**：3.12.x（详见 `.python-version`）与 **uv**

### 1. 安装契约包与前端依赖并构建

```bash
# 安装并校验 @citong/contracts 契约类型
pnpm --dir packages/contracts install --frozen-lockfile
pnpm --dir packages/contracts check

# 安装前端依赖、执行契约检查、类型检查、组件编译校验及 Vite 生产打包
pnpm --dir frontend install
pnpm --dir frontend build
```

仅启动前端开发服务器（默认监听 `http://127.0.0.1:5173`，可通过 `CITONG_API_TARGET` 指定后端代理地址）：

```bash
pnpm --dir frontend dev
```

### 2. 启动 Python 后端与本地基础设施（可选全栈运行）

```bash
# 同步后端依赖
uv sync --project backend

# 复制配置并按需调整（开发模式可参阅 backend/.env.example）
# 使用 infra 工具或 uvicorn 启动 FastAPI：
uv run --project backend uvicorn citong.main:app --host 127.0.0.1 --port 8000 --reload
```

生产环境部署配置、反向代理 `/api` 转发、数据库迁移及发布归档说明请查阅 [docs/deployment.md](docs/deployment.md)、[docs/operations.md](docs/operations.md) 与 [infra/README.md](infra/README.md)。

---

## 常用校验命令

| 范围 | 命令 | 作用 |
| --- | --- | --- |
| OpenAPI 契约 | `pnpm --dir packages/contracts check` | 校验 `openapi.json` 与 `openapi.d.ts` 一致性 |
| 前端契约运行态 | `pnpm --dir frontend contracts:check` | 校验 `src/services/contracts.generated.ts` 同步状态 |
| 前端类型检查 | `pnpm --dir frontend typecheck` | 执行 `vue-tsc --noEmit` 全量类型检查 |
| 前端 SFC 校验 | `pnpm --dir frontend components:check` | 编译校验 `src/**/*.vue` 全部单文件组件模板 |
| 前端生产构建 | `pnpm --dir frontend build` | 串联执行 `typecheck && components:check && vite build` |
| 后端代码检查 | `uv run --project backend ruff check src` | 运行 Ruff 静态检查（遵循根目录 `ruff.toml`） |

---

## 数据与开源许可说明

- 本项目引用的文物普查基数、泉州文旅统计公报、地方保护条例（2024 年 1 月 1 日施行）、国家级非遗名录（Ⅷ-179）及行业技术标准（`WW/T 0002-2007`、`WW/T 0007-2007`、`WW/T 0063-2015`）均在 [benchmarks/official_data_sources.md](benchmarks/official_data_sources.md) 完整溯源。
- 前端底座沿用 **Art Design Pro**（MIT License）与 Lucide 等开源组件，第三方许可声明统一保存于 `frontend/LICENSES/`。
- 遵守红线准则 `RD-10`：AI 多模态诊断与 RAG 输出方案仅作为前期预防性巡检辅助参考，正式工程处置前须经具备文物保护工程勘察设计或施工资质的专业人员现场复核。
