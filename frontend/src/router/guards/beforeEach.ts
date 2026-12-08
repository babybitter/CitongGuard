import type { Router } from 'vue-router'
import { pageTitles } from '../../domain/page-titles'
import NProgress from 'nprogress'
import { useSettingStore } from '@/store/modules/setting'
import { useUserStore } from '@/store/modules/user'
import { setWorktab } from '@/utils/navigation'
import { setPageTitle } from '@/utils/router'
import { workspace } from '@/state/workspace.ts'
import { returnQuery, safeReturn } from '@/domain/navigation.ts'
import { UUID, versionString } from '@/services/api.ts'
import { allowWorkspaceNavigation } from '@/domain/navigation-guard.ts'
import { projectMenus } from '../../domain/project-menus'
import { resolveActiveMenuPath, syncCitongMenus } from '../citongMenus'

let navigationRevision = 0
let pendingRoute: unknown

export function getNavigationRevision() {
  return navigationRevision
}

export function isNavigationPending() {
  return !!pendingRoute
}

export function clearPendingNavigation(route?: unknown) {
  if (!route || pendingRoute === route) {
    pendingRoute = undefined
  }
}

export function setupBeforeEachGuard(router: Router): void {
  router.onError(() => {
    pendingRoute = undefined
  })

  router.beforeEach(async (to, from) => {
    const settingStore = useSettingStore()
    if (settingStore.showNprogress) {
      NProgress.start()
    }

    if (!allowWorkspaceNavigation()) {
      return false
    }

    navigationRevision++
    pendingRoute = to

    if (['not-found', 'Exception403', 'Exception500'].includes(String(to.name))) {
      return true
    }

    // 科研演示与非遗 RAG 展示页面：支持离线无后端预览，同时在已登录状态下保留现有项目菜单
    if (to.meta?.isShowcase) {
      if (workspace.state.sessionState === 'checking') {
        await workspace.initialize()
        if ((workspace.state.sessionState as string) === 'authenticated' && !workspace.state.projects.length) {
          await workspace.loadProjects()
          if (workspace.state.projects.length && !workspace.state.capabilities) {
            await workspace.selectProject(workspace.state.projects[0]!.id)
          }
        }
      }
      useUserStore().syncFromWorkspace()
      syncCitongMenus()
      setWorktab(to)
      setPageTitle(to)
      return true
    }

    workspace.clearContext()
    await workspace.initialize()
    useUserStore().syncFromWorkspace()

    const sessionState = workspace.state.sessionState

    if (to.name === 'login') {
      const target = safeReturn(to.query)
      const safe = target ? returnQuery(target.params.projectId, target.name, target.params) : {}
      if (
        Object.keys(to.query).length !== Object.keys(safe).length ||
        Object.entries(safe).some(([key, value]) => to.query[key] !== value)
      ) {
        return { name: 'login', query: safe, replace: true }
      }
      if (sessionState === 'authenticated') {
        return target || { name: 'workspace' }
      }
      setPageTitle(to)
      return true
    }

    if (sessionState === 'anonymous') {
      return {
        name: 'login',
        query: returnQuery(to.params.projectId, to.name, to.params),
        replace: true
      }
    }

    if (sessionState !== 'authenticated') {
      syncCitongMenus()
      setPageTitle(to)
      return true
    }

    const query: Record<string, string> = {}
    if (['project-reports', 'report-detail', 'report-version'].includes(String(to.name))
      && to.query.published === '1') query.published = '1'
    if (to.name === 'project-inspections' && to.query.state === 'submitted') query.state = 'submitted'
    if (Object.keys(to.query).length !== Object.keys(query).length || to.hash) {
      return { name: to.name as string, params: to.params, query, replace: true }
    }

    const id = to.params.projectId
    if (
      to.name === 'sop-instances' &&
      to.params.instanceId &&
      !UUID.test(String(to.params.instanceId))
    ) {
      return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
    }

    if (
      ['sop-detail', 'sop-version'].includes(to.name as string) &&
      !safeReturn({ returnToKey: 'sop', ...to.params })
    ) {
      return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
    }

    if (to.name !== 'workspace' && (typeof id !== 'string' || !UUID.test(id))) {
      return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
    }

    if (['asset-detail', 'asset-version'].includes(to.name as string)) {
      if (typeof to.params.assetId !== 'string' || !UUID.test(to.params.assetId)) {
        return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
      }
      if (to.name === 'asset-version') {
        try {
          versionString(to.params.version)
        } catch {
          return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
        }
      }
    }

    if (
      ['report-detail', 'report-version'].includes(to.name as string) &&
      !safeReturn({ returnToKey: 'reports', ...to.params })
    ) {
      return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
    }

    if (['review-detail', 'review-version'].includes(to.name as string)) {
      if (typeof to.params.reviewId !== 'string' || !UUID.test(to.params.reviewId)) {
        return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
      }
      if (to.name === 'review-version') {
        try {
          versionString(to.params.version)
        } catch {
          return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
        }
      }
    }

    if (
      to.name === 'inspection-detail' &&
      (typeof to.params.inspectionId !== 'string' || !UUID.test(to.params.inspectionId))
    ) {
      return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
    }

    if (
      ['followup-detail', 'followup-version', 'condition-followups'].includes(to.name as string) &&
      !safeReturn({ returnToKey: 'followups', ...to.params })
    ) {
      return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
    }

    if (
      ['condition-detail', 'condition-version', 'component-conditions'].includes(to.name as string)
    ) {
      const parameter =
        to.name === 'component-conditions' ? to.params.componentId : to.params.conditionId
      if (typeof parameter !== 'string' || !UUID.test(parameter)) {
        return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
      }
      if (to.name === 'condition-version') {
        try {
          versionString(to.params.version)
        } catch {
          return { name: 'not-found', params: { pathMatch: ['unavailable'] }, replace: true }
        }
      }
    }

    const loaded = await workspace.loadProjects()
    useUserStore().syncFromWorkspace()
    if (workspace.state.sessionState === 'anonymous') {
      return { name: 'login', query: returnQuery(id, to.name, to.params), replace: true }
    }
    if (!loaded) {
      syncCitongMenus()
      return true
    }

    if (to.name === 'workspace') {
      if (workspace.state.projects.length) {
        return {
          name: 'project-home',
          params: { projectId: workspace.state.projects[0]!.id },
          replace: true
        }
      }
      syncCitongMenus()
      setPageTitle(to)
      return true
    }

    await workspace.selectProject((id as string).toLowerCase())
    useUserStore().syncFromWorkspace()
    if ((workspace.state.sessionState as string) === 'anonymous') {
      return { name: 'login', query: returnQuery(id, to.name, to.params), replace: true }
    }

    to.meta.activePath = resolveActiveMenuPath(to.name, id, to.path)
    syncCitongMenus()
    if (workspace.state.context === 'ready') {
      const scope = workspace.state.capabilities
      if (scope && (to.name === 'project-home' || (from.params.projectId && from.params.projectId !== id))) {
        const sections = projectMenus(scope)
        const leaves = sections.flatMap(section => section.children ?? [section])
        if (leaves[0] && !leaves.some(item => item.path === to.meta.activePath)) {
          return { path: leaves[0].path, replace: true }
        }
      }
      if (to.name === 'project-models' && !scope?.role_codes?.includes('PROJECT_MANAGER')) {
        to.meta.title = pageTitles.modelInfo
      }
      setWorktab(to)
    }
    setPageTitle(to)
    return true
  })
}
