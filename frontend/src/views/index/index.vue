<!-- 布局容器 -->
<template>
  <div class="app-layout">
    <aside id="app-sidebar">
      <ArtSidebarMenu />
    </aside>

    <main id="app-main">
      <div id="app-header">
        <ArtHeaderBar />
      </div>
      <div id="app-content">
        <div
          v-if="!isShowcase && state.revalidating && state.context === 'ready'"
          class="ct-ui pt-3 pb-1"
        >
          <p class="ct-revalidating-banner" role="status">正在刷新登录状态和项目权限…</p>
        </div>

        <section
          v-if="!isShowcase && state.context !== 'ready'"
          class="ct-ui py-10 flex justify-center"
        >
          <div
            class="ct-state-box"
            :role="state.context === 'loading' ? 'status' : 'alert'"
            style="max-width: 560px; width: 100%"
          >
            <h2>{{ contextHeadline }}</h2>
            <p>{{ stateText }}</p>
            <div class="ct-button-row" style="margin-top: 12px">
              <button
                v-if="state.context === 'stale' || state.context === 'failed'"
                type="button"
                class="ct-primary-button"
                @click="retryContext"
              >
                重新获取
              </button>
              <button type="button" @click="goShowcase">进入 AI 科普与实测台</button>
            </div>
          </div>
        </section>

        <ArtPageContent v-else />
      </div>
    </main>

    <div id="app-global">
      <ArtGlobalComponent />
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { useRoute, useRouter } from 'vue-router'
  import { workspace } from '@/state/workspace'
  import { refreshWorkspace } from '@/router'

  defineOptions({ name: 'AppLayout' })

  const route = useRoute()
  const router = useRouter()
  const state = workspace.state

  const isShowcase = computed(() => Boolean(route.meta?.isShowcase))

  const contextHeadline = computed(
    () =>
      ({
        ready: '',
        loading: '正在加载工作空间',
        empty: '暂无已授权项目',
        stale: '项目权限已更新',
        failed: '项目状态加载失败',
        denied: '无权访问当前项目',
        unavailable: '工作空间暂不可用'
      })[state.context]
  )

  const stateText = computed(
    () =>
      ({
        ready: '',
        loading: '正在获取当前项目的访问权限…',
        empty: '当前没有可访问的项目。请联系项目负责人确认安排。',
        stale: '项目权限已变化，请重新获取当前访问范围。',
        failed: '暂时无法获取项目，请重试。',
        denied: '当前没有访问此项目的权限。请返回可访问的项目。',
        unavailable: '当前项目的工作页面暂未开放。请联系项目负责人确认工作安排。'
      })[state.context]
  )

  async function retryContext() {
    await refreshWorkspace()
  }

  async function goShowcase() {
    await router.push('/showcase/inspect')
  }
</script>

<style lang="scss" scoped>
  @use './style';
</style>
