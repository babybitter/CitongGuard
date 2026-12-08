<!-- 用户菜单 -->
<template>
  <ElPopover
    ref="userMenuPopover"
    placement="bottom-end"
    :width="248"
    :hide-after="0"
    :offset="10"
    trigger="hover"
    :show-arrow="false"
    popper-class="user-menu-popover"
    popper-style="padding: 5px 16px;"
  >
    <template #reference>
      <ProjectRoleAvatar
        class="size-8.5 mr-5 c-p rounded-full object-cover border border-g-300 max-sm:w-6.5 max-sm:h-6.5 max-sm:mr-[16px]"
        alt="刺桐智护账户"
      />
    </template>
    <template #default>
      <div class="pt-3">
        <div class="flex-c pb-1 px-0">
          <ProjectRoleAvatar
            class="w-10 h-10 mr-3 ml-0 overflow-hidden rounded-full object-cover float-left border border-g-300"
            alt="刺桐智护账户"
          />
          <div class="w-[calc(100%-60px)] h-full">
            <span class="block text-sm font-medium text-g-800 truncate">{{
              displayName
            }}</span>
            <span class="block mt-0.5 text-xs text-g-500 truncate">{{ roleSubtitle }}</span>
          </div>
        </div>
        <ul class="py-4 mt-3 border-t border-g-300/80">
          <li class="btn-item" @click="goPage('/showcase/inspect')">
            <ArtSvgIcon icon="ri:scan-2-line" />
            <span>{{ pageTitles.inspectDemo }}</span>
          </li>
          <li class="btn-item" @click="goPage('/showcase/rag-kb')">
            <ArtSvgIcon icon="ri:database-2-line" />
            <span>{{ pageTitles.knowledgeLookup }}</span>
          </li>
          <li class="btn-item" @click="goPage('/showcase/benchmarks')">
            <ArtSvgIcon icon="ri:bar-chart-box-line" />
            <span>{{ pageTitles.benchmarks }}</span>
          </li>
          <li v-if="isAuthenticated" class="btn-item" @click="lockScreen()">
            <ArtSvgIcon icon="ri:lock-line" />
            <span>{{ $t('topBar.user.lockScreen') }}</span>
          </li>
          <div class="w-full h-px my-2 bg-g-300/80"></div>
          <div v-if="isAuthenticated" class="log-out c-p" @click="loginOut">
            {{ $t('topBar.user.logout') }}
          </div>
          <div v-else class="log-out c-p" @click="goLogin">前往工作空间登录</div>
        </ul>
      </div>
    </template>
  </ElPopover>
</template>

<script setup lang="ts">
  import { pageTitles } from '@/domain/page-titles'
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRouter } from 'vue-router'
  import { ElMessageBox } from 'element-plus'
  import { useUserStore } from '@/store/modules/user'
  import ProjectRoleAvatar from '@/components/citong/shared/ProjectRoleAvatar.vue'
  import { workspace } from '@/state/workspace'
  import { captureDrafts } from '@/domain/capture-draft'
  import { allowWorkspaceNavigation } from '@/domain/navigation-guard'
  import { mittBus } from '@/utils/sys'

  defineOptions({ name: 'ArtUserMenu' })

  const router = useRouter()
  const { t } = useI18n()
  const userStore = useUserStore()
  const userMenuPopover = ref()

  const isAuthenticated = computed(() => workspace.state.sessionState === 'authenticated')
  const displayName = computed(
    () => workspace.state.account?.display_name || userStore.getUserInfo.userName || '访客'
  )
  const roleSubtitle = computed(() => {
    if (!isAuthenticated.value) return '可使用公开的 AI 工具与评测'
    const projectName = workspace.state.capabilities?.project.name
    const navCount = workspace.state.capabilities?.navigation_keys.length
    return projectName
      ? `${projectName} · 已开放 ${navCount ?? 0} 项项目功能`
      : '已登录刺桐智护工作空间'
  })

  const goPage = (path: string): void => {
    closeUserMenu()
    router.push(path)
  }

  const goLogin = (): void => {
    closeUserMenu()
    router.push({ name: 'login' })
  }

  const lockScreen = (): void => {
    closeUserMenu()
    mittBus.emit('openLockScreen')
  }

  const loginOut = (): void => {
    closeUserMenu()
    setTimeout(() => {
      ElMessageBox.confirm(t('common.logOutTips'), t('common.tips'), {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        customClass: 'login-out-dialog'
      })
        .then(async () => {
          if (!allowWorkspaceNavigation()) return
          if (
            captureDrafts.hasSaved() &&
            !window.confirm('退出登录将清除本标签页暂存的巡查草稿和照片选择。确定退出吗？')
          ) {
            return
          }
          await userStore.logOut()
          if (workspace.state.sessionState === 'anonymous') {
            await router.replace({ name: 'login' })
          }
        })
        .catch(() => {})
    }, 200)
  }

  const closeUserMenu = (): void => {
    setTimeout(() => {
      userMenuPopover.value?.hide()
    }, 100)
  }
</script>

<style scoped>
  @reference '@styles/core/tailwind.css';

  @layer components {
    .btn-item {
      @apply flex items-center p-2 mb-3 select-none rounded-md cursor-pointer last:mb-0;

      span {
        @apply text-sm;
      }

      .art-svg-icon {
        @apply mr-2 text-base;
      }

      &:hover {
        background-color: var(--art-gray-200);
      }
    }
  }

  .log-out {
    @apply py-1.5 mt-5 text-xs text-center border border-g-400 rounded-md hover:shadow-xl;
  }
</style>
