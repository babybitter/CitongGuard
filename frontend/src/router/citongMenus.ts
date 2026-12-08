import { pageTitles } from '../domain/page-titles.ts'
import type { AppRouteRecord } from '@/types/router'
import { useMenuStore } from '@/store/modules/menu'
import { workspace } from '@/state/workspace.ts'

interface CitongMenuMetaItem {
  key: string
  pathSuffix: string
  name: string
  title: string
  icon: string
  fixedTab?: boolean
  extraChildren?: Array<{
    pathSuffix: string
    name: string
    title: string
    icon: string
  }>
}

const CITONG_MENU_ITEMS: CitongMenuMetaItem[] = [
  {
    key: 'home',
    pathSuffix: 'home',
    name: 'project-home',
    title: pageTitles.home,
    icon: 'ri:dashboard-line',
    fixedTab: true
  },
  {
    key: 'assets',
    pathSuffix: 'assets',
    name: 'project-assets',
    title: pageTitles.assets,
    icon: 'ri:building-2-line'
  },
  {
    key: 'inspections',
    pathSuffix: 'inspections',
    name: 'project-inspections',
    title: pageTitles.inspections,
    icon: 'ri:camera-lens-line'
  },
  {
    key: 'issues',
    pathSuffix: 'issues',
    name: 'project-conditions',
    title: pageTitles.issues,
    icon: 'ri:git-branch-line'
  },
  {
    key: 'reviews',
    pathSuffix: 'reviews',
    name: 'project-reviews',
    title: pageTitles.reviews,
    icon: 'ri:shield-check-line'
  },
  {
    key: 'followups',
    pathSuffix: 'followups',
    name: 'project-followups',
    title: pageTitles.followups,
    icon: 'ri:loop-left-line'
  },
  {
    key: 'knowledge',
    pathSuffix: 'knowledge',
    name: 'project-knowledge',
    title: pageTitles.knowledge,
    icon: 'ri:book-open-line',
    extraChildren: [
      {
        pathSuffix: 'cases',
        name: 'project-cases',
        title: pageTitles.cases,
        icon: 'ri:lightbulb-line'
      }
    ]
  },
  {
    key: 'sop',
    pathSuffix: 'sop',
    name: 'project-sop',
    title: pageTitles.sop,
    icon: 'ri:flow-chart',
    extraChildren: [
      {
        pathSuffix: 'sop/instances',
        name: 'sop-instances',
        title: pageTitles.instances,
        icon: 'ri:task-line'
      }
    ]
  },
  {
    key: 'reports',
    pathSuffix: 'reports',
    name: 'project-reports',
    title: pageTitles.reports,
    icon: 'ri:file-text-line'
  },
  {
    key: 'models',
    pathSuffix: 'models',
    name: 'project-models',
    title: pageTitles.models,
    icon: 'ri:cpu-line'
  },
  {
    key: 'members',
    pathSuffix: 'members',
    name: 'project-members',
    title: pageTitles.members,
    icon: 'ri:team-line'
  },
  {
    key: 'config',
    pathSuffix: 'config',
    name: 'project-config',
    title: pageTitles.config,
    icon: 'ri:settings-4-line'
  }
]

/**
 * 构建开放展示与科研基准菜单（支持离线演示与登录后协同切换）
 */
export function buildShowcaseMenuGroup(): AppRouteRecord {
  return {
    path: '/showcase',
    name: 'ShowcaseGroup',
    meta: {
      title: pageTitles.showcaseGroup,
      icon: 'ri:sparkling-2-line'
    },
    children: [
      {
        path: '/showcase/inspect',
        name: 'showcase-inspect',
        component: '/showcase/ShowcaseInspectView',
        meta: {
          title: pageTitles.inspectDemo,
          icon: 'ri:scan-2-line',
          keepAlive: true
        }
      },
      {
        path: '/showcase/rag-kb',
        name: 'showcase-rag',
        component: '/showcase/ShowcaseRagView',
        meta: {
          title: pageTitles.knowledgeLookup,
          icon: 'ri:database-2-line',
          keepAlive: true
        }
      },
      {
        path: '/showcase/benchmarks',
        name: 'showcase-benchmarks',
        component: '/showcase/ShowcaseBenchmarksView',
        meta: {
          title: pageTitles.benchmarks,
          icon: 'ri:bar-chart-box-line',
          keepAlive: true
        }
      }
    ]
  }
}

/**
 * 构建当前已授权项目的动态业务菜单
 */
export function buildProjectMenuGroup(
  projectId: string,
  navigationKeys: readonly string[]
): AppRouteRecord | null {
  const children: AppRouteRecord[] = []

  for (const item of CITONG_MENU_ITEMS) {
    if (!navigationKeys.includes(item.key)) continue
    children.push({
      path: `/projects/${projectId}/${item.pathSuffix}`,
      name: item.name,
      component: `/citong/${item.key}`,
      meta: {
        title: item.title,
        icon: item.icon,
        fixedTab: item.fixedTab
      }
    })
    if (item.extraChildren) {
      for (const extra of item.extraChildren) {
        children.push({
          path: `/projects/${projectId}/${extra.pathSuffix}`,
          name: extra.name,
          component: `/citong/${extra.name}`,
          meta: {
            title: extra.title,
            icon: extra.icon
          }
        })
      }
    }
  }

  if (!children.length) return null

  return {
    path: '/projects',
    name: 'ProjectWorkspaceGroup',
    meta: {
      title: pageTitles.projectGroup,
      icon: 'ri:ancient-pavilion-line'
    },
    children
  }
}

/**
 * 将当前 workspace 授权状态同步到 Art Design Pro 菜单 store
 */
export function syncCitongMenus(): void {
  const menuStore = useMenuStore()
  const menus: AppRouteRecord[] = []
  const { sessionState, context, capabilities } = workspace.state

  if (sessionState === 'authenticated' && context === 'ready' && capabilities) {
    const projectGroup = buildProjectMenuGroup(capabilities.project.id, capabilities.navigation_keys)
    if (projectGroup) {
      menus.push(projectGroup)
      menuStore.setHomePath(`/projects/${capabilities.project.id}/home`)
    }
  } else {
    menuStore.setHomePath('/showcase/inspect')
  }

  menus.push(buildShowcaseMenuGroup())
  menuStore.setMenuList(menus)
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
  if (name === 'project-cases') return `/projects/${pid}/cases`
  if (['project-sop', 'sop-detail', 'sop-version'].includes(name)) return `/projects/${pid}/sop`
  if (name === 'sop-instances') return `/projects/${pid}/sop/instances`
  if (['project-reports', 'report-detail', 'report-version'].includes(name)) return `/projects/${pid}/reports`
  if (name === 'project-models') return `/projects/${pid}/models`
  if (name === 'project-members') return `/projects/${pid}/members`
  if (name === 'project-config') return `/projects/${pid}/config`
  return currentPath
}
