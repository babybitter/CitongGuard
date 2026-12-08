<!-- 登录页面 -->
<template>
  <div class="login-page">
    <LoginLeftView />

    <div class="login-content">
      <AuthTopBar />

      <div class="auth-right-wrap">
        <div class="form">
          <h1 class="title">{{ $t('login.title') }}</h1>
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
            @submit.prevent="handleSubmit"
            style="margin-top: 24px"
          >
            <ElFormItem>
              <ElSelect
                v-model="selectedRole"
                :aria-label="$t('login.role')"
                :disabled="pending"
                @change="selectRole"
              >
                <ElOption
                  v-for="(_, role) in roleNames"
                  :key="role"
                  :value="role"
                  :label="$t('login.roles.' + role)"
                />
              </ElSelect>
            </ElFormItem>

            <ElFormItem
              prop="loginHandle"
              :error="fieldHasError('login_handle') ? '请检查账号输入' : ''"
            >
              <ElInput
                class="custom-height"
                :placeholder="$t('login.roleAccount', { role: $t('login.roles.' + selectedRole) })"
                v-model.trim="formData.loginHandle"
                name="username"
                autocomplete="username"
                autocapitalize="none"
                spellcheck="false"
                maxlength="64"
                :disabled="pending"
              />
            </ElFormItem>

            <ElFormItem prop="password" :error="fieldHasError('password') ? '请检查密码输入' : ''">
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

            <ArtDragVerify
              ref="dragVerify"
              v-model:value="verified"
              :text="$t('login.slide')"
              :success-text="$t('login.verified')"
              background="var(--art-gray-200)"
              text-color="var(--art-gray-700)"
              handler-bg="var(--default-box-color)"
              progress-bar-bg="var(--main-color)"
              completed-bg="var(--main-color)"
            />
            <p v-if="verifyRequested && !verified" class="mt-1 text-xs text-danger" role="alert">{{
              $t('login.slideRequired')
            }}</p>

            <div class="mt-5 flex items-center justify-between">
              <ElCheckbox v-model="remember" @change="toggleRemember">{{
                $t('login.rememberAccount')
              }}</ElCheckbox>
              <ElButton
                link
                type="primary"
                @click="showHelp = !showHelp"
                :aria-expanded="showHelp"
                >{{ $t('forgetPassword.title') }}</ElButton
              >
            </div>
            <p v-if="showHelp" class="mt-2 text-sm text-g-600">{{ $t('login.supportHint') }}</p>

            <div
              ref="errorRegion"
              tabindex="-1"
              aria-live="polite"
              v-if="errorMessage"
              class="mt-2 text-xs text-danger outline-none"
            >
              <p role="alert" class="leading-relaxed">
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
                native-type="submit"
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

            <p class="mt-5 text-sm text-g-600">
              {{ $t('login.guestHint') }}
              <ElButton link type="primary" @click="openShowcase">{{
                $t('login.guestEntry')
              }}</ElButton>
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
  import { roleNames } from '@/services/project-business'
  import { useStorage } from '@vueuse/core'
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

  const formData = reactive({
    loginHandle: '',
    password: ''
  })

  type LoginRole = keyof typeof roleNames
  type LoginPreset = { loginHandle: string; password: string }
  declare const __LOCAL_LOGIN_PRESETS__: Partial<Record<LoginRole, LoginPreset>>
  const remembered = useStorage<Partial<Record<LoginRole, string>>>('citong.login.accounts', {})
  const lastRole = useStorage<LoginRole>('citong.login.role', 'INSPECTOR')
  const selectedRole = ref<LoginRole>(
    Object.keys(roleNames).includes(lastRole.value) ? lastRole.value : 'INSPECTOR'
  )
  const remember = ref(false)
  const showHelp = ref(false)
  const verified = ref(false)
  const verifyRequested = ref(false)
  const dragVerify = ref<{ reset: () => void }>()
  watch(locale, () => {
    verified.value = false
    verifyRequested.value = false
    formKey.value++
  })

  function selectRole() {
    const preset = __LOCAL_LOGIN_PRESETS__[selectedRole.value]
    const savedHandle = remembered.value[selectedRole.value]
    formData.loginHandle = preset?.loginHandle ?? savedHandle ?? ''
    formData.password = preset?.password ?? ''
    remember.value = Boolean(savedHandle && savedHandle === formData.loginHandle)
    dragVerify.value?.reset()
    verifyRequested.value = false
    formRef.value?.clearValidate()
  }
  selectRole()

  function toggleRemember() {
    if (!remember.value) delete remembered.value[selectedRole.value]
  }

  const rules = computed<FormRules>(() => ({
    loginHandle: [{ required: true, message: t('login.placeholder.username'), trigger: 'blur' }],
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

      if (!verified.value) {
        verifyRequested.value = true
        return
      }
      const credentials = {
        login_handle: formData.loginHandle.trim().toLowerCase(),
        password: formData.password
      }
      formData.password = ''

      const success = await workspace.login(credentials)
      credentials.password = ''
      dragVerify.value?.reset()
      verifyRequested.value = false
      if (!success) {
        const preset = __LOCAL_LOGIN_PRESETS__[selectedRole.value]
        if (preset && preset.loginHandle === formData.loginHandle) formData.password = preset.password
        return
      }
      if (remember.value) {
        lastRole.value = selectedRole.value
        remembered.value[selectedRole.value] = credentials.login_handle
      }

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
