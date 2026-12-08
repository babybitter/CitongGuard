import { useMenuStore } from '@/store/modules/menu'
import { workspace } from '@/state/workspace'
import { projectMenus, showcaseTools } from '@/domain/project-menus'

export function syncCitongMenus(): void {
  const { sessionState, context, capabilities } = workspace.state
  const menus = sessionState === 'authenticated' && context === 'ready' && capabilities
    ? projectMenus(capabilities)
    : showcaseTools
  useMenuStore().setMenuList(menus)
}

/**
 * 为详情/版本子路由推导侧边栏高亮的父级菜单路径
 */
export function resolveActiveMenuPath(routeName: unknown, projectId: unknown, currentPath: string): string {
  if (typeof projectId !== 'string' || !projectId) {
    return currentPath
  }
  const pid = projectId.toLowerCase()
  const name = String(routeName || '')

  if (['project-home', 'workspace'].includes(name)) return `/projects/${pid}/home`
  if (['project-assets', 'asset-detail', 'asset-version'].includes(name)) return `/projects/${pid}/assets`
  if (['project-inspections', 'inspection-detail'].includes(name)) return `/projects/${pid}/inspections`
  if (
    ['project-conditions', 'component-conditions', 'condition-detail', 'condition-version'].includes(name)
  ) {
    return `/projects/${pid}/issues`
  }
  if (['project-reviews', 'review-detail', 'review-version'].includes(name)) return `/projects/${pid}/reviews`
  if (
    ['project-followups', 'condition-followups', 'followup-detail', 'followup-version'].includes(name)
  ) {
    return `/projects/${pid}/followups`
  }
  if (['project-knowledge', 'knowledge-version', 'knowledge-citation'].includes(name)) {
    return `/projects/${pid}/knowledge`
  }
  if (name === 'project-cases') return `/projects/${pid}/knowledge`
  if (['project-sop', 'sop-detail', 'sop-version'].includes(name)) return `/projects/${pid}/sop`
  if (name === 'sop-instances') return `/projects/${pid}/sop`
  if (['project-reports', 'report-detail', 'report-version'].includes(name)) return `/projects/${pid}/reports`
  if (name === 'project-models') return `/projects/${pid}/models`
  if (name === 'project-members') return `/projects/${pid}/members`
  if (name === 'project-config') return `/projects/${pid}/config`
  return currentPath
}
