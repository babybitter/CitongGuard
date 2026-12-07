import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { LanguageEnum } from '@/enums/appEnum'
import { router } from '@/router'
import { useSettingStore } from './setting'
import { useWorktabStore } from './worktab'
import { AppRouteRecord } from '@/types/router'
import { setPageTitle } from '@/utils/router'
import { useMenuStore } from './menu'
import { workspace } from '@/state/workspace.ts'

/**
 * 用户状态管理（与 CitongGuard 服务端会话保持同步，不本地持久化凭证）
 */
export const useUserStore = defineStore(
  'userStore',
  () => {
    const language = ref(LanguageEnum.ZH)
    const isLogin = ref(false)
    const isLock = ref(false)
    const lockPassword = ref('')
    const info = ref<Partial<Api.Auth.UserInfo>>({})
    const searchHistory = ref<AppRouteRecord[]>([])
    const accessToken = ref('')
    const refreshToken = ref('')

    const getUserInfo = computed(() => info.value)
    const getSettingState = computed(() => useSettingStore().$state)
    const getWorktabState = computed(() => useWorktabStore().$state)

    const syncFromWorkspace = () => {
      const authenticated =
        workspace.state.sessionState === 'authenticated' && !!workspace.state.account
      isLogin.value = authenticated
      if (authenticated && workspace.state.account) {
        info.value = {
          userId: Number.NaN,
          userName: workspace.state.account.display_name,
          email: workspace.state.capabilities?.project.name || '刺桐智护项目成员',
          roles: [],
          buttons: []
        }
      } else {
        info.value = {}
      }
    }

    const setUserInfo = (newInfo: Api.Auth.UserInfo) => {
      info.value = newInfo
    }

    const setLoginStatus = (status: boolean) => {
      isLogin.value = status
    }

    const setLanguage = (lang: LanguageEnum) => {
      setPageTitle(router.currentRoute.value)
      language.value = lang
    }

    const setSearchHistory = (list: AppRouteRecord[]) => {
      searchHistory.value = list
    }

    const setLockStatus = (status: boolean) => {
      isLock.value = status
    }

    const setLockPassword = (password: string) => {
      lockPassword.value = password
    }

    const setToken = (newAccessToken: string, newRefreshToken?: string) => {
      accessToken.value = newAccessToken
      if (newRefreshToken) {
        refreshToken.value = newRefreshToken
      }
    }

    const logOut = async () => {
      if (workspace.state.sessionState === 'authenticated') {
        await workspace.logout()
      } else {
        workspace.goToLogin()
      }
      info.value = {}
      isLogin.value = false
      isLock.value = false
      lockPassword.value = ''
      accessToken.value = ''
      refreshToken.value = ''
      useWorktabStore().clearAll()
      useMenuStore().setHomePath('')
      if (workspace.state.sessionState !== 'logout-unconfirmed') {
        await router.replace({ name: 'login' })
      }
    }

    const checkAndClearWorktabs = () => {
      // 由 CitongGuard 项目作用域切换及登出状态统一维护
    }

    return {
      language,
      isLogin,
      isLock,
      lockPassword,
      info,
      searchHistory,
      accessToken,
      refreshToken,
      getUserInfo,
      getSettingState,
      getWorktabState,
      syncFromWorkspace,
      setUserInfo,
      setLoginStatus,
      setLanguage,
      setSearchHistory,
      setLockStatus,
      setLockPassword,
      setToken,
      logOut,
      checkAndClearWorktabs
    }
  },
  {
    persist: {
      key: 'user',
      storage: localStorage,
      pick: ['language', 'searchHistory']
    }
  }
)
