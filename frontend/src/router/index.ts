import type { App } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { staticRoutes } from './routes/staticRoutes'
import { configureNProgress } from '@/utils/router'
import {
  getNavigationRevision,
  isNavigationPending,
  setupBeforeEachGuard
} from './guards/beforeEach'
import { setupAfterEachGuard } from './guards/afterEach'
import { workspace } from '@/state/workspace.ts'
import { createWorkspaceRefresh } from '@/domain/refresh.ts'

export const router = createRouter({
  history: createWebHistory(),
  routes: staticRoutes,
  scrollBehavior() {
    return { top: 0 }
  }
})

export function initRouter(app: App<Element>): void {
  configureNProgress()
  setupBeforeEachGuard(router)
  setupAfterEachGuard(router)
  app.use(router)
}

export const refreshWorkspace = createWorkspaceRefresh({
  workspace,
  getRoute: () => router.currentRoute.value,
  getRevision: () => getNavigationRevision(),
  isNavigating: () => isNavigationPending(),
  replace: (target) => router.replace(target)
})

export const HOME_PAGE_PATH = ''
