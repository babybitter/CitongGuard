<template>
  <ElConfigProvider
    size="default"
    :locale="locales[language]"
    :z-index="3000"
    :card="{
      shadow: 'never'
    }"
  >
    <RouterView v-if="isUtilityRoute" />
    <main v-else-if="state.sessionState === 'logout-unconfirmed'" class="ct-ui ct-standalone">
      <BrandMark />
      <h1>正在核对退出结果</h1>
      <p role="alert">{{ state.notice }}</p>
      <div class="ct-button-row">
        <button class="ct-primary-button" type="button" @click="logout(true)">再次退出登录</button>
        <button type="button" @click="returnLogin">返回登录</button>
      </div>
    </main>
    <RouterView v-else-if="isShowcaseRoute && state.sessionState !== 'logging-out'" />
    <main v-else-if="isBusyStandalone" class="ct-ui ct-standalone" aria-busy="true">
      <BrandMark />
      <h1>{{ progress }}</h1>
      <p role="status">请稍候。</p>
    </main>
    <main
      v-else-if="state.sessionState === 'unavailable' && route.name !== 'login'"
      class="ct-ui ct-standalone"
    >
      <BrandMark />
      <h1>暂时无法确认登录状态</h1>
      <p role="alert">请检查网络后重新连接。你也可以先体验 AI 辅助巡查。</p>
      <div class="ct-button-row">
        <button class="ct-primary-button" type="button" @click="retry">重新连接</button>
        <button type="button" @click="returnLogin">前往登录</button>
        <button type="button" @click="openShowcase">体验 AI 辅助巡查</button>
      </div>
    </main>
    <RouterView v-else />
  </ElConfigProvider>
</template>

<script setup lang="ts">
  import { computed, onBeforeMount, onBeforeUnmount, onMounted, watch } from 'vue'
  import { RouterView, useRoute } from 'vue-router'
  import zh from 'element-plus/es/locale/lang/zh-cn'
  import en from 'element-plus/es/locale/lang/en'
  import { useUserStore } from './store/modules/user'
  import { systemUpgrade } from './utils/sys'
  import { toggleTransition } from './utils/ui/animation'
  import { checkStorageCompatibility } from './utils/storage'
  import { initializeTheme } from './hooks/core/useTheme'
  import BrandMark from './components/citong/shell/BrandMark.vue'
  import { workspace } from './state/workspace'
  import { syncCitongMenus } from './router/citongMenus'
  import { refreshWorkspace, router } from './router'
  import { captureDrafts, captureScopeKey } from './domain/capture-draft'
  import { activeViewNeedsUnloadPrompt, allowWorkspaceNavigation } from './domain/navigation-guard'

  const route = useRoute()
  const userStore = useUserStore()
  const { language } = storeToRefs(userStore)
  const state = workspace.state

  const locales = {
    zh,
    en
  }

  const isUtilityRoute = computed(
    () =>
      route.name === 'not-found' || route.name === 'Exception403' || route.name === 'Exception500'
  )

  const isShowcaseRoute = computed(() => Boolean(route.meta?.isShowcase))

  const isBusyStandalone = computed(
    () =>
      state.sessionState === 'checking' ||
      state.sessionState === 'logging-out' ||
      (state.sessionState === 'authenticated' && route.name === 'login')
  )

  const progress = computed(() =>
    state.sessionState === 'checking'
      ? '正在确认登录状态…'
      : state.sessionState === 'authenticated'
        ? '正在打开工作空间…'
        : '正在退出工作空间…'
  )

  watch(
    () => [
      state.sessionState,
      state.account?.id,
      state.account?.actor_subject_id,
      state.account?.display_name,
      state.context,
      state.capabilities?.project.id,
      state.capabilities
    ],
    () => {
      userStore.syncFromWorkspace()
      syncCitongMenus()
      if (
        ['anonymous', 'logging-out', 'logout-unconfirmed'].includes(state.sessionState) ||
        state.context === 'denied'
      ) {
        captureDrafts.clear()
      } else if (
        state.sessionState === 'authenticated' &&
        state.account &&
        state.context === 'ready' &&
        state.capabilities
      ) {
        captureDrafts.bind(
          captureScopeKey({
            accountId: state.account.id,
            actorId: state.account.actor_subject_id,
            projectId: state.capabilities.project.id,
            authorizationVersion: state.capabilities.authorization_version
          })
        )
      }
    },
    { flush: 'sync', immediate: true }
  )

  async function logout(retryExit = false) {
    if (!retryExit && !allowWorkspaceNavigation()) return
    if (
      !retryExit &&
      captureDrafts.hasSaved() &&
      !window.confirm('退出登录将清除本标签页暂存的巡查草稿和照片选择。确定退出吗？')
    ) {
      return
    }
    await workspace.logout(retryExit)
    if (state.sessionState === 'anonymous') await router.replace({ name: 'login' })
  }

  async function retry() {
    await refreshWorkspace()
  }

  async function returnLogin() {
    workspace.goToLogin()
    await router.replace({ name: 'login' })
  }

  async function openShowcase() {
    await router.push('/showcase/inspect')
  }

  function regainFocus() {
    if (document.visibilityState === 'visible' && state.sessionState === 'authenticated') {
      void refreshWorkspace()
    }
  }

  function beforeUnload(event: BeforeUnloadEvent) {
    if (activeViewNeedsUnloadPrompt() || captureDrafts.hasSaved()) {
      event.preventDefault()
      event.returnValue = ''
    }
  }

  onBeforeMount(() => {
    toggleTransition(true)
    initializeTheme()
  })

  onMounted(() => {
    checkStorageCompatibility()
    toggleTransition(false)
    systemUpgrade()
    window.addEventListener('focus', regainFocus)
    window.addEventListener('beforeunload', beforeUnload)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('focus', regainFocus)
    window.removeEventListener('beforeunload', beforeUnload)
  })
</script>
