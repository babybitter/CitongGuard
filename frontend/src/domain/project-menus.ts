import type { AppRouteRecord } from '@/types/router'
import type { Capabilities } from '../services/contracts'
import { pageTitles } from './page-titles'

type MenuKey = (typeof groups)[number]['keys'][number]
type RoleScope = Pick<Capabilities, 'role_codes'> | null

export function canReadIssues(scope: RoleScope): boolean {
  return !!scope?.role_codes?.some(
    (role) => role === 'PROJECT_MANAGER' || role === 'EXPERT' || role === 'INSPECTOR'
  )
}

export function canSeeCases(scope: Capabilities | null): boolean {
  return !!scope?.navigation_keys.includes('knowledge') && canReadIssues(scope)
}

const groups = [
  { id: 'home', title: '', icon: '', keys: ['home'] },
  { id: 'assets', title: '', icon: '', keys: ['assets'] },
  {
    id: 'inspection',
    title: '巡查与复核',
    icon: 'ri:clipboard-line',
    keys: ['inspections', 'reviews', 'reports']
  },
  { id: 'tracking', title: '问题跟踪', icon: 'ri:git-branch-line', keys: ['issues', 'followups'] },
  { id: 'resources', title: '知识与规范', icon: 'ri:book-open-line', keys: ['knowledge', 'sop'] },
  {
    id: 'management',
    title: '项目管理',
    icon: 'ri:settings-4-line',
    keys: ['members', 'config', 'models']
  }
] as const

const icons: Record<MenuKey, string> = {
  home: 'ri:dashboard-line',
  assets: 'ri:building-2-line',
  inspections: 'ri:camera-lens-line',
  reviews: 'ri:shield-check-line',
  reports: 'ri:file-text-line',
  issues: 'ri:git-branch-line',
  followups: 'ri:loop-left-line',
  knowledge: 'ri:book-open-line',
  sop: 'ri:flow-chart',
  members: 'ri:team-line',
  config: 'ri:settings-4-line',
  models: 'ri:cpu-line'
}

export function projectMenus(scope: Capabilities): AppRouteRecord[] {
  const base = '/projects/' + scope.project.id
  const visible = new Set(scope.navigation_keys)
  const menus: AppRouteRecord[] = []
  for (const group of groups) {
    const children: AppRouteRecord[] = []
    for (const key of group.keys) {
      if (!visible.has(key) || (key === 'issues' && !canReadIssues(scope))) continue
      const title =
        key === 'models' && !scope.role_codes?.includes('PROJECT_MANAGER')
          ? pageTitles.modelInfo
          : pageTitles[key]
      children.push({
        name: key === 'issues' ? 'project-conditions' : 'project-' + key,
        path: base + '/' + key,
        component: '/citong/' + key,
        meta: { title, icon: icons[key], fixedTab: key === 'home' }
      })
    }
    if (!children.length) continue
    if (children.length === 1 || (group.id === 'resources' && !visible.has('home'))) {
      menus.push(...children)
    } else {
      // Group indices belong to the menu only. Existing URLs remain on the leaf entries.
      menus.push({
        path: base + '/#' + group.id,
        meta: { title: group.title, icon: group.icon },
        children
      })
    }
  }
  return menus
}

export const showcaseTools: AppRouteRecord[] = [
  {
    path: '/showcase/inspect',
    name: 'showcase-inspect',
    component: '/showcase/ShowcaseInspectView',
    meta: { title: pageTitles.inspectDemo, icon: 'ri:scan-2-line' }
  },
  {
    path: '/showcase/rag-kb',
    name: 'showcase-rag',
    component: '/showcase/ShowcaseRagView',
    meta: { title: pageTitles.knowledgeLookup, icon: 'ri:database-2-line' }
  },
  {
    path: '/showcase/benchmarks',
    name: 'showcase-benchmarks',
    component: '/showcase/ShowcaseBenchmarksView',
    meta: { title: pageTitles.benchmarks, icon: 'ri:bar-chart-box-line' }
  }
]
