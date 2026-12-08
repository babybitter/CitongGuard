/**
 * 路由工具函数
 *
 * 提供路由相关的工具函数
 *
 * @module utils/router
 */
import { RouteLocationNormalized, RouteRecordRaw, type Router } from 'vue-router'
import AppConfig from '@/config'
import { workspace } from '@/state/workspace'
import { pageTitles } from '@/domain/page-titles'
import NProgress from 'nprogress'
import 'nprogress/nprogress.css'
import i18n, { $t } from '@/locales'

/** 扩展的路由配置类型 */
export type AppRouteRecordRaw = RouteRecordRaw & {
  hidden?: boolean
}

/** 顶部进度条配置 */
export const configureNProgress = () => {
  NProgress.configure({
    easing: 'ease',
    speed: 600,
    showSpinner: false,
    parent: 'body'
  })
}

/**
 * 设置页面标题，根据路由元信息和系统信息拼接标题
 * @param to 当前路由对象
 */
export const setPageTitle = (to: RouteLocationNormalized): void => {
  const { title } = to.meta
  if (title) {
    setTimeout(() => {
      const separator = to.name === 'login' ? '-' : ' - '
      document.title = `${formatMenuTitle(String(title))}${separator}${AppConfig.systemInfo.name}`
    }, 150)
  }
}

/**
 * 格式化菜单标题
 * @param title 菜单标题，可以是 i18n 的 key，也可以是字符串
 * @returns 格式化后的菜单标题
 */
export const formatMenuTitle = (title: string): string => {
  if (title) {
    if (title.startsWith('menus.')) {
      // 使用 te() 方法检查翻译键值是否存在，避免控制台警告
      if (i18n.global.te(title)) {
        return $t(title)
      } else {
        // 如果翻译不存在，返回键值的最后部分作为fallback
        return title.split('.').pop() || title
      }
    }
    return title
  }
  return ''
}

/** 已打开的标签和搜索历史可能仍保存着旧的页面名称。 */
export function formatSavedPageTitle(router: Router, path: string, savedTitle: string): string {
  if (path?.startsWith('/')) {
    const route = router.resolve(path)
    const scope = workspace.state.capabilities
    if (route.name === 'project-models' && scope?.project.id === route.params.projectId) {
      return scope?.role_codes?.includes('PROJECT_MANAGER') ? pageTitles.models : pageTitles.modelInfo
    }
    if (route.name !== 'not-found' && typeof route.meta.title === 'string') {
      return formatMenuTitle(route.meta.title)
    }
  }
  return formatMenuTitle(savedTitle)
}
