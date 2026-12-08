<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
  import type { Inspection } from '@/services/inspections'
  import { readMembers, writeBusiness, type Member } from '@/services/project-business'
  import { failureFeedback } from '@/services/transport'
  import { workspace } from '@/state/workspace'

  const props = defineProps<{ task: Inspection; csrf: string }>()
  const emit = defineEmits<{ updated: [] }>()
  const reviewing = computed(() => props.task.state === 'submitted')
  const members = shallowRef<Member[]>([])
  const opened = ref(false)
  const loading = ref(false)
  const saving = ref(false)
  const assignee = ref('')
  const scope = ref('')
  const until = ref('')
  const reason = ref('')
  const error = ref('')
  const controller = new AbortController()
  let attempt: { body: string; key: string } | undefined
  const eligible = computed(() =>
    members.value.filter((m) => {
      if (m.status !== 'active') return false
      if (reviewing.value) return m.role_codes.includes('EXPERT')
      return (
        m.account_id !== props.task.assignee_account_id &&
        (m.role_codes.includes('INSPECTOR') ||
          (m.explicit_actions.includes('capture.execute') &&
            m.role_codes.some((role) => role === 'PROJECT_MANAGER' || role === 'EXPERT')))
      )
    })
  )
  const hasChanges = computed(
    () => saving.value || Boolean(assignee.value || reason.value || scope.value || until.value)
  )
  function allowLeave() {
    return (
      !saving.value && (!hasChanges.value || window.confirm('尚有未提交的分派内容，确定离开吗？'))
    )
  }
  defineExpose({ hasChanges, allowLeave })
  onBeforeUnmount(() => controller.abort())
  async function open() {
    opened.value = true
    loading.value = true
    error.value = ''
    try {
      members.value = await readMembers(props.task.project_id, null, controller.signal)
    } catch (e) {
      if (!controller.signal.aborted) error.value = failureFeedback(e).message
    } finally {
      loading.value = false
    }
  }
  async function submit() {
    if (
      !eligible.value.some((m) => m.account_id === assignee.value) ||
      saving.value ||
      workspace.state.revalidating ||
      !reason.value.trim()
    )
      return
    const task = props.task
    const body = reviewing.value
      ? {
          expected_execution_version: task.version,
          expert_account_id: assignee.value,
          professional_scope: scope.value.trim(),
          valid_until: new Date(until.value).toISOString(),
          reason: reason.value.trim()
        }
      : {
          expected_version: task.version,
          assignee_account_id: assignee.value,
          reason: reason.value.trim()
        }
    const fingerprint = JSON.stringify(body)
    if (attempt?.body !== fingerprint) attempt = { body: fingerprint, key: crypto.randomUUID() }
    saving.value = true
    error.value = ''
    try {
      await writeBusiness(
        task.project_id,
        '/inspections/' + task.id + (reviewing.value ? '/reviews' : '/assign'),
        body,
        props.csrf,
        attempt.key,
        controller.signal
      )
      if (controller.signal.aborted) return
      assignee.value = scope.value = until.value = reason.value = ''
      attempt = undefined
      opened.value = false
      emit('updated')
    } catch (e) {
      if (!controller.signal.aborted) error.value = failureFeedback(e).message
    } finally {
      saving.value = false
    }
  }
</script>
<template>
  <section>
    <button v-if="!opened" type="button" @click="open">{{
      reviewing ? '分派专家复核' : '分派巡查任务'
    }}</button>
    <form v-else @submit.prevent="submit">
      <fieldset :disabled="loading || saving || workspace.state.revalidating">
        <legend>{{ reviewing ? '分派专家复核' : '分派巡查任务' }}</legend>
        <label
          >接收人<select v-model="assignee" required>
            <option value="">选择项目成员</option>
            <option v-for="m in eligible" :key="m.account_id" :value="m.account_id">{{
              m.display_name
            }}</option>
          </select></label
        >
        <p v-if="!loading && !error && !eligible.length">当前没有可供分派的成员。</p>
        <template v-if="reviewing">
          <label
            >任命的专业范围代码<input
              v-model.trim="scope"
              required
              maxlength="128"
              pattern="[a-z][a-z0-9_.\-]{0,127}"
          /></label>
          <label>任命有效期至<input v-model="until" required type="datetime-local" /></label>
        </template>
        <label>分派理由<input v-model.trim="reason" required maxlength="2000" /></label>
        <button type="submit" :disabled="!assignee">确认分派</button>
        <button type="button" @click="opened = false">收起</button>
      </fieldset>
      <p v-if="error" role="alert"
        >{{ error }}
        <button type="button" :disabled="loading || saving" @click="open">刷新成员</button></p
      >
    </form>
  </section>
</template>
