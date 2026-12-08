<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import MemberDirectory from '@/components/citong/members/MemberDirectory.vue'
import { pageTitles } from '@/domain/page-titles'
import { workspace } from '../../state/workspace.ts'
import { ApiFailure, failureFeedback } from '../../services/transport.ts'
import {
  models,
  templates,
  roleNames,
  statuses,
  readMembers,
  readSettings,
  readRegistry,
  writeBusiness,
  type Member,
} from '../../services/project-business.ts'
const route = useRoute(),
  ws = workspace.state
const pane = computed(() =>
  route.name === 'project-members'
    ? 'members'
    : route.name === 'project-models'
      ? 'models'
      : 'config',
)
const project = computed(() =>
  ws.context === 'ready' &&
  ws.capabilities?.project.id === route.params.projectId &&
  ws.capabilities.navigation_keys.includes(pane.value)
    ? ws.capabilities.project.id
    : '',
)
const canConfigureModel = computed(() => ws.capabilities?.role_codes?.includes('PROJECT_MANAGER'))
const members = shallowRef<Member[]>([]),
  history = shallowRef<Member[]>([]),
  selected = shallowRef<Member | null>(null)
const config = shallowRef<Awaited<ReturnType<typeof readSettings>> | null>(null),
  registry = shallowRef<Awaited<ReturnType<typeof readRegistry>> | null>(null)
const model = ref<keyof typeof models>('manual'),
  template = ref<keyof typeof templates>('inspection-reading-template-v1')
const roles = ref<Member['role_codes']>([]),
  status = ref<Member['status']>('active'),
  reason = ref(''),
  notice = ref(''),
  busy = ref(false)
const failed = ref(false)
const availableRoles = (Object.keys(roleNames) as (keyof typeof roleNames)[]).filter(
  (k) => k !== 'PROJECT_MANAGER',
)
let controller: AbortController | undefined
function clear() {
  controller?.abort()
  members.value = []
  history.value = []
  selected.value = null
  config.value = null
  registry.value = null
  reason.value = ''
  notice.value = ''
  busy.value = false
}
async function run(work: (s: AbortSignal) => Promise<void>) {
  if (!project.value || ws.revalidating) return
  controller?.abort()
  const c = new AbortController()
  controller = c
  busy.value = true
  failed.value = false
  notice.value = ''
  try {
    await work(c.signal)
  } catch (e) {
    if (!c.signal.aborted) {
      if (e instanceof ApiFailure && [401, 403, 404].includes(e.status)) {
        clear()
        if (e.status === 401) workspace.invalidateSession()
      }
      failed.value = true
      notice.value = failureFeedback(e).message
    }
  } finally {
    if (!c.signal.aborted) busy.value = false
  }
}
async function load() {
  clear()
  await run(async (s) => {
    if (pane.value === 'members') {
      const r = await readMembers(project.value, null, s)
      if (!s.aborted) members.value = r
    } else if (pane.value === 'config') {
      const r = await readSettings(project.value, s)
      if (!s.aborted) {
        config.value = r
        template.value = r.selected
      }
    } else {
      const r = await readRegistry(project.value, s)
      if (!s.aborted) {
        registry.value = r
        model.value = r.current.selected
      }
    }
  })
}
watch([project, pane, () => ws.account?.id, () => ws.capabilities?.authorization_version], load, {
  immediate: true,
  flush: 'sync',
})
onBeforeUnmount(clear)
async function edit(m: Member) {
  selected.value = m
  status.value = m.status
  roles.value = [...m.role_codes]
  history.value = []
  reason.value = ''
  await run(async (s) => {
    const r = await readMembers(project.value, m.member_id, s)
    if (!s.aborted) history.value = r
  })
}
function restoreMember(row: Member) {
  roles.value = [...row.role_codes]
  status.value = row.status
}
const modelKeys = ref(new Map<string, string>())
async function save() {
  if (!reason.value.trim() || !ws.csrf) return
  const csrf = ws.csrf,
    p = project.value
  let path = '',
    body: object
  if (pane.value === 'members' && selected.value?.editable) {
    if (
      status.value !== selected.value.status &&
      status.value !== 'active' &&
      !window.confirm(
        `确认将“${selected.value.display_name}”在本项目的成员状态改为“${statuses[status.value]}”？\n变更理由：${reason.value.trim()}`,
      )
    )
      return
    path = '/administration/members/' + selected.value.member_id
    body = {
      expected_version: selected.value.version,
      status: status.value,
      roles: roles.value,
      reason: reason.value.trim(),
    }
  } else if (pane.value === 'config' && config.value) {
    path = '/administration/settings'
    body = {
      expected_version: config.value.version,
      selected: template.value,
      reason: reason.value.trim(),
    }
  } else if (pane.value === 'models' && canConfigureModel.value && registry.value) {
    path = '/vision/models/select'
    body = {
      expected_version: registry.value.current.version,
      selected: model.value,
      reason: reason.value.trim(),
    }
  } else return
  const fingerprint = JSON.stringify([ws.account?.id, p, path, body])
  const key = modelKeys.value.get(fingerprint) || crypto.randomUUID()
  modelKeys.value.set(fingerprint, key)
  let ok = false
  await run(async (s) => {
    await writeBusiness(p, path, body, csrf, key, s)
    if (!s.aborted) {
      modelKeys.value.delete(fingerprint)
      ok = true
    }
  })
  if (ok) {
    await load()
    notice.value = '项目变更已保存。'
  }
}
const changed = computed(() =>
  pane.value === 'members'
    ? !!selected.value?.editable &&
      roles.value.length > 0 &&
      (status.value !== selected.value.status ||
        [...roles.value].sort().join() !== [...selected.value.role_codes].sort().join())
    : pane.value === 'models'
      ? !!registry.value && model.value !== registry.value.current.selected
      : !!config.value && template.value !== config.value.selected,
)
</script>
<template>
  <main v-if="project" :class="pane === 'members' ? 'art-full-height' : 'ct-ui'">
    <template v-if="pane === 'members'">
      <MemberDirectory
        :key="project + ':' + ws.account?.id + ':' + ws.capabilities?.authorization_version"
        :members="members"
        :busy="busy"
        :failed="failed"
        :notice="notice"
        @select="edit"
        @refresh="load"
      />
      <ElDrawer
        :model-value="!!selected"
        :title="selected?.display_name"
        size="min(520px, 100%)"
        :before-close="(done: () => void) => { if (!busy) { selected = null; done() } }"
      >
        <template v-if="selected">
          <ElAlert v-if="failed" :title="notice" type="error" :closable="false" />
          <ElDescriptions :column="1" border>
            <ElDescriptionsItem label="项目角色">
              {{ selected.role_codes.map((r) => roleNames[r]).join('、') }}
            </ElDescriptionsItem>
            <ElDescriptionsItem label="访问状态">{{ statuses[selected.status] }}</ElDescriptionsItem>
            <ElDescriptionsItem label="当前版本">v{{ selected.version }}</ElDescriptionsItem>
          </ElDescriptions>
          <ElForm v-if="selected.editable" label-position="top" class="mt-5" @submit.prevent="save">
            <ElFormItem label="调整项目角色">
              <ElCheckboxGroup v-model="roles" :disabled="busy">
                <ElCheckbox v-for="r in availableRoles" :key="r" :value="r">
                  {{ roleNames[r] }}
                </ElCheckbox>
              </ElCheckboxGroup>
            </ElFormItem>
            <ElFormItem label="成员状态">
              <ElSelect v-model="status" :disabled="busy">
                <ElOption v-for="(label, key) in statuses" :key="key" :label="label" :value="key" />
              </ElSelect>
            </ElFormItem>
            <p class="text-sm text-g-600">
              保存后，新角色在成员下次操作时生效。专家签认还需核对资质和任命。
            </p>
            <template v-if="changed">
              <ElFormItem label="变更理由" required class="mt-4">
                <ElInput
                  v-model="reason"
                  type="textarea"
                  :rows="3"
                  maxlength="2000"
                  :disabled="busy"
                />
              </ElFormItem>
              <ElButton
                type="primary"
                native-type="submit"
                :loading="busy"
                :disabled="!reason.trim()"
              >
                保存本次变更
              </ElButton>
            </template>
          </ElForm>
          <h3 class="my-5 font-medium">变更记录</h3>
          <ElTimeline v-if="history.length" class="pl-2">
            <ElTimelineItem v-for="v in history" :key="v.version" :timestamp="v.created_at">
              <strong>v{{ v.version }} · {{ statuses[v.status] }}</strong>
              <p>{{ v.role_codes.map((r) => roleNames[r]).join('、') }}</p>
              <p class="text-sm text-g-600">{{ v.reason }}</p>
              <ElButton
                v-if="
                  selected.editable &&
                  v.version !== selected.version &&
                  !v.role_codes.includes('PROJECT_MANAGER')
                "
                link
                type="primary"
                :disabled="busy"
                @click="restoreMember(v)"
              >
                使用此版成员设置
              </ElButton>
            </ElTimelineItem>
          </ElTimeline>
          <p v-else-if="busy" role="status">正在读取变更记录…</p>
          <ElEmpty v-else-if="!failed" description="暂无变更记录" :image-size="56" />
        </template>
      </ElDrawer>
    </template>
    <template v-else>
      <h1>{{ pane === 'models' ? (canConfigureModel ? pageTitles.models : pageTitles.modelInfo) : route.meta.title }}</h1>
      <p v-if="pane === 'models'">查看模型的适用范围、测试结果和当前项目选用的分析方式。</p>
      <p v-else>选择核对现场资料时使用的模板，并查看历次设置。</p>
      <button type="button" :disabled="busy" @click="load">刷新当前页面</button>
      <p role="status">{{ busy ? '正在处理…' : notice }}</p>
      <section v-if="pane === 'config' && config">
        <h2>知识辅助模板</h2>
        <p>
          当前 {{ templates[config.selected] }} · v{{
            config.version
          }}。新模板用于之后的资料核对。已有记录保留当时的模板。
        </p>
        <label
          >选用模板<select v-model="template">
            <option v-for="(label, k) in templates" :key="k" :value="k">{{ label }}</option>
          </select></label
        >
        <p>量测模板增加比例尺、单位与误差核对要求。人工复核要求对两种模板均生效。</p>
        <ol>
          <li v-for="h in config.history" :key="h.version">
            v{{ h.version }} · {{ templates[h.previous] }} → {{ templates[h.selected] }} ·
            {{ h.reason }} · {{ h.created_at }} · {{ h.actor_id }}
            <button @click="template = h.previous">使用上次设置</button>
          </li>
        </ol>
        <RouterLink
          v-if="ws.capabilities?.navigation_keys.includes('sop')"
          :to="{ name: 'project-sop', params: { projectId: project } }"
          >查看工作规范</RouterLink
        >
      </section>
      <section v-if="pane === 'models' && registry">
        <article v-for="card in registry.cards" :key="card.version">
          <h2>{{ models[card.version] }}</h2>
          <p>{{ card.scope }}</p>
          <p>
            独立测试样本判断正确的比例 {{ (card.accuracy * 100).toFixed(1) }}%，实际有问题的样本中被找出的比例（召回率）
            {{ (card.recall * 100).toFixed(1) }}%，模型标为有问题的样本中判断正确的比例（精确率） {{ (card.precision * 100).toFixed(1) }}%。
          </p>
          <p>
            得分低于 {{ card.thresholds[0]?.toFixed(3) }} 为未检出，达到
            {{ card.thresholds[1]?.toFixed(3) }} 标记为疑点，两者之间需复测。该分数针对整张照片。
          </p>
          <details>
            <summary>数据、评估与权重摘要</summary>
            <p>数据 {{ card.data }}</p>
            <p>评估 {{ card.evaluation }}</p>
            <p>权重 {{ card.weights }}</p>
          </details>
        </article>
        <p>
          当前 {{ models[registry.current.selected] }} · v{{
            registry.current.version
          }}。新选择只用于后续提交任务。
        </p>
        <label v-if="canConfigureModel"
          >选用模型或人工复核<select v-model="model">
            <option
              v-for="(label, k) in models"
              :key="k"
              :value="k"
              :disabled="k !== 'manual' && !registry.research"
            >
              {{ label }}
            </option>
          </select></label
        >
        <ol>
          <li v-for="h in registry.history" :key="h.version">
            v{{ h.version }} · {{ models[h.prior] }} → {{ models[h.selected] }} · {{ h.reason }} ·
            {{ h.created_at }} {{ h.actor }} <button v-if="canConfigureModel" @click="model = h.prior">使用上次设置</button>
          </li>
        </ol>
      </section>
      <form v-if="changed" @submit.prevent="save">
        <label>变更理由<textarea v-model="reason" required maxlength="2000" /></label
        ><button :disabled="busy || !reason.trim()">保存本次变更</button>
      </form>
    </template>
  </main>
</template>
