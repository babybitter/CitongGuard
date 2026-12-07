import type { Router } from 'vue-router'
import NProgress from 'nprogress'
import { useSettingStore } from '@/store/modules/setting'
import { clearPendingNavigation } from './beforeEach'

export function setupAfterEachGuard(router: Router) {
  router.afterEach((to) => {
    clearPendingNavigation(to)
    const { showNprogress } = useSettingStore()
    if (showNprogress) {
      NProgress.done()
    }
  })
}
