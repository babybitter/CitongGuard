<!-- 登录页面 -->
<template>
  <div class="flex w-full h-screen">
    <LoginLeftView />

    <div class="relative flex-1">
      <AuthTopBar />

      <div class="auth-right-wrap">
        <div class="form">
          <div class="mb-4 flex items-center gap-3 md:hidden">
            <ArtLogo :size="38" />
            <span class="text-lg font-semibold text-g-900">{{ systemName }}</span>
          </div>

          <h3 class="title">{{ $t('login.title') }}</h3>
          <p class="sub-title">{{ $t('login.subTitle') }}</p>

          <ElAlert
            v-if="workspace.state.notice"
            class="mt-4"
            type="info"
            :title="workspace.state.notice"
            :closable="false"
            show-icon
          />

          <ElForm
            ref="formRef"
            :model="formData"
            :rules="rules"
            :key="formKey"
            @keyup.enter="handleSubmit"
            style="margin-top: 24px"
          >
            <ElFormItem
              prop="loginHandle"
              :error="fieldHasError('login_handle') ? '请检查账号输入' : ''"
            >
              <ElInput
                class="custom-height"
                :placeholder="$t('login.placeholder.username')"
                v-model.trim="formData.loginHandle"
                name="username"
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                maxlength="64"
                :disabled="pending"
              />
            </ElFormItem>

            <ElFormItem
              prop="password"
              :error="fieldHasError('password') ? '请检查密码输入' : ''"
            >
              <ElInput
                class="custom-height"
                :placeholder="$t('login.placeholder.password')"
                v-model="formData.password"
                name="password"
                type="password"
                autocomplete="current-password"
                maxlength="128"
                show-password
                :disabled="pending"
              />
            </ElFormItem>

            <div
              ref="errorRegion"
              tabindex="-1"
              aria-live="polite"
              class="min-h-6 text-xs text-danger outline-none"
            >
              <p v-if="errorMessage" role="alert" class="leading-relaxed">
                {{ errorMessage }}
                <span v-if="feedbackRequestId" class="ml-1 text-g-500">
                  （请求编号：{{ feedbackRequestId }}）
                </span>
              </p>
            </div>

            <div class="mt-4 space-y-3">
              <ElButton
                class="w-full custom-height"
                type="primary"
                @click="handleSubmit"
                :loading="pending"
                v-ripple
              >
                {{ pending ? '正在验证…' : $t('login.btnText') }}
              </ElButton>

              <ElButton
                v-if="canRetryConnection"
                class="w-full custom-height !ml-0"
                @click="retryConnection"
              >
                重新连接登录服务
              </ElButton>
            </div>

            <div class="my-5 flex items-center gap-3">
              <div class="h-px flex-1 bg-g-300"></div>
              <span class="text-xs text-g-500">或先体验科普与 AI 研判底座</span>
              <div class="h-px flex-1 bg-g-300"></div>
            </div>

            <ElButton
              class="w-full custom-height !ml-0"
              plain
              type="success"
              @click="openShowcase"
            >
              <ArtSvgIcon icon="ri:sparkling-2-line" class="mr-1.5" />
              {{ $t('login.showcaseBtnText') }}
            </ElButton>

            <p class="mt-5 text-xs leading-relaxed text-g-500">
              {{ $t('login.supportHint') }}
            </p>
          </ElForm>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, reactive, ref, watch } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { useRoute, useRouter } from 'vue-router'
  import { ElNotification, type FormInstance, type FormRules } from 'element-plus'
  import AppConfig from '@/config'
  import { workspace } from '@/state/workspace'
  import { safeReturn } from '@/domain/navigation'
  import { refreshWorkspace } from '@/router'

  defineOptions({ name: 'Login' })

  const { t, locale } = useI18n()
  const router = useRouter()
  const route = useRoute()

  const systemName = AppConfig.systemInfo.name
  const formKey = ref(0)
  const formRef = ref<FormInstance>()
  const errorRegion = ref<HTMLElement>()

  watch(locale, () => {
    formKey.value++
  })

  const formData = reactive({
    loginHandle: '',
    password: ''
  })

  const rules = computed<FormRules>(() => ({
    loginHandle: [
      { required: true, message: t('login.placeholder.username'), trigger: 'blur' }
    ],
    password: [{ required: true, message: t('login.placeholder.password'), trigger: 'blur' }]
  }))

  const pending = computed(() => workspace.state.loginPending)
  const canRetryConnection = computed(() => workspace.state.sessionState === 'unavailable')

  const failureMessages = {
    'invalid-credentials': '账号或密码不正确，请核对后重试。',
    'rate-limited': '尝试次数较多，请稍后再试。',
    unavailable: '登录服务暂时不可用，请稍后重试。',
    network: '暂时无法连接，请检查网络后重试。',
    validation: '请检查账号和密码的填写格式。'
  } as const

  const activeFailure = computed(() =>
    workspace.state.sessionState === 'unavailable'
      ? {
          kind: 'unavailable' as const,
          fields: undefined,
          feedback: undefined
        }
      : workspace.state.loginFailure
        ? {
            kind: workspace.state.loginFailure,
            fields: workspace.state.loginErrorFields,
            feedback: workspace.state.loginFeedback ?? undefined
          }
        : undefined
  )

  const errorMessage = computed(() =>
    activeFailure.value
      ? activeFailure.value.feedback?.message || failureMessages[activeFailure.value.kind]
      : ''
  )

  const feedbackRequestId = computed(() => activeFailure.value?.feedback?.requestId)

  function fieldHasError(field: 'login_handle' | 'password') {
    return Boolean(activeFailure.value?.fields?.includes(field))
  }

  watch(activeFailure, async (failure) => {
    if (failure) {
      await nextTick()
      errorRegion.value?.focus()
    }
  })

  const handleSubmit = async () => {
    if (!formRef.value || pending.value) return
    try {
      const valid = await formRef.value.validate()
      if (!valid) return

      const credentials = {
        login_handle: formData.loginHandle.trim().toLowerCase(),
        password: formData.password
      }
      formData.password = ''

      const success = await workspace.login(credentials)
      credentials.password = ''
      if (!success) return

      ElNotification({
        title: t('login.success.title'),
        type: 'success',
        duration: 2500,
        zIndex: 10000,
        message: `${t('login.success.message')}，${systemName}`
      })

      await router.replace(safeReturn(route.query) || { name: 'workspace' })
    } catch {
      // Element Plus 表单校验失败时停留在表单内
    }
  }

  const retryConnection = async () => {
    await refreshWorkspace()
  }

  const openShowcase = async () => {
    await router.push('/showcase/inspect')
  }
</script>

<style scoped>
  @import './style.css';
</style>
