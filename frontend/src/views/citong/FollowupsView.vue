<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useTableColumns } from '@/hooks/core/useTableColumns'
import { workspace } from '../../state/workspace.ts'
import { followupApi, type Followup, type Comparison } from '../../services/followups.ts'
import { canReadIssues } from '../../domain/project-menus'
import { assetApi, type Asset } from '../../services/assets.ts'
import { ApiFailure, failureFeedback } from '../../services/transport.ts'
import { createCursorPager } from '../../domain/async-resource.ts'
import { registerNavigationGuard } from '../../domain/navigation-guard.ts'
import FollowupEvidence from '../../components/citong/followups/FollowupEvidence.vue'
import FollowupFeedback from '../../components/citong/followups/FollowupFeedback.vue'
import FollowupClosure from '../../components/citong/followups/FollowupClosure.vue'

const route = useRoute()
const project = computed(() => workspace.state.capabilities?.project.id ?? '')
const visible = computed(
  () =>
    workspace.state.context === 'ready' &&
    workspace.state.sessionState === 'authenticated' &&
    workspace.state.capabilities?.navigation_keys.includes('followups') &&
    project.value === route.params.projectId
)
const scope = computed(() =>
  visible.value
    ? [
        project.value,
        workspace.state.account?.id,
        workspace.state.account?.actor_subject_id,
        workspace.state.capabilities?.authorization_version
      ].join(':')
    : ''
)
const target = computed(() =>
  typeof route.params.followupId === 'string' ? route.params.followupId : undefined
)
const revision = computed(() =>
  typeof route.params.version === 'string' ? route.params.version : undefined
)
const condition = computed(() =>
  typeof route.params.conditionId === 'string' ? route.params.conditionId : undefined
)
const overdue = ref(false),
  task = shallowRef<Followup | null>(null),
  point = shallowRef<Asset | null>(null),
  baseline = shallowRef<Comparison | null>(null),
  feedback = shallowRef<Comparison | null>(null)
const failure = shallowRef<unknown>(null),
  pending = ref(false),
  comparisonPending = ref(false)
const editor = ref<InstanceType<typeof FollowupFeedback> | null>(null)
const closure = ref<InstanceType<typeof FollowupClosure> | null>(null)
const canAct = computed(
  () =>
    !revision.value &&
    canReadIssues(workspace.state.capabilities) &&
    workspace.state.account?.id === task.value?.assignee_account_id &&
    workspace.state.account?.actor_subject_id === task.value?.assignee_actor_id &&
    ['unclaimed', 'in_progress'].includes(task.value?.state ?? '')
)
const states: Record<Followup['state'], string> = {
  unclaimed: '待执行',
  in_progress: '执行中',
  feedback_submitted: '已提交反馈',
  awaiting_acceptance: '待独立验收',
  professionally_checked: '已验收',
  closed: '已关闭',
  cancelled: '已取消'
}
const labels = { overall: '全景', context: '周边环境', detail: '细部' }
const pager = createCursorPager(
  (_scope, cursor, signal) =>
    followupApi.list(project.value, condition.value, overdue.value, cursor, signal),
  (t) => t.followup_id
)
const query = ref({ due: 'all', state: 'all' })
const stateFilter = ref('all')
const searchItems = [
  {
    key: 'due',
    label: '截止情况',
    type: 'select',
    props: {
      options: [
        { value: 'all', label: '全部任务' },
        { value: 'overdue', label: '仅看已逾期' }
      ]
    }
  },
  {
    key: 'state',
    label: '任务状态',
    type: 'select',
    props: {
      options: [
        { value: 'all', label: '全部状态' },
        ...Object.entries(states).map(([value, label]) => ({ value, label }))
      ]
    }
  }
]
function searchTasks() {
  stateFilter.value = query.value.state
  overdue.value = query.value.due === 'overdue'
}
function resetSearch() {
  query.value = { due: 'all', state: 'all' }
  searchTasks()
}
const rows = computed(
  () =>
    pager.state.data?.items.filter(
      (row) => stateFilter.value === 'all' || row.state === stateFilter.value
    ) ?? []
)
const { columns, columnChecks } = useTableColumns(() => [
  { prop: 'instructions', label: '复查要求', minWidth: 185, useSlot: true },
  { prop: 'purpose', label: '任务类型', minWidth: 95, useSlot: true },
  { prop: 'state', label: '办理状态', minWidth: 120, useSlot: true },
  { prop: 'due_at', label: '截止时间', minWidth: 175, useSlot: true },
  { prop: 'version', label: '版本', width: 80, useSlot: true }
])
function refreshList() {
  if (!scope.value || pager.state.pending) return
  failure.value = null
  pager.reset(scope.value)
  void more()
}
let request: AbortController | undefined, comparisonRequest: AbortController | undefined
const time = (v: string) => new Date(v).toLocaleString('zh-CN')
function clean() {
  request?.abort()
  comparisonRequest?.abort()
  task.value = null
  point.value = null
  baseline.value = null
  feedback.value = null
  failure.value = null
  pending.value = false
  comparisonPending.value = false
}
function restricted(error: unknown) {
  if (error instanceof ApiFailure && [401, 403, 404].includes(error.status)) {
    clean()
    pager.reset('')
    failure.value = error
    if (error.status === 401) workspace.invalidateSession()
  }
}
async function read() {
  clean()
  if (!scope.value || !target.value) return
  const active = new AbortController()
  request = active
  pending.value = true
  try {
    const value = await followupApi.detail(
      project.value,
      target.value,
      revision.value,
      active.signal
    )
    const asset = await assetApi.detail(
      project.value,
      value.point_id,
      value.point_version,
      active.signal
    )
    if (active.signal.aborted) return
    if (asset.kind !== 'point') throw new ApiFailure(0, 'invalid-response')
    task.value = value
    point.value = asset
  } catch (e) {
    if (!active.signal.aborted) {
      restricted(e)
      failure.value = e
    }
  } finally {
    if (!active.signal.aborted) pending.value = false
  }
}
async function more() {
  const own = scope.value
  await pager.next()
  if (own === scope.value) restricted(pager.state.error)
}
async function comparison() {
  const t = task.value
  if (!t || comparisonPending.value) return
  const active = new AbortController()
  comparisonRequest = active
  comparisonPending.value = true
  failure.value = null
  try {
    const [a, b] = await Promise.all([
      t.baseline ? followupApi.comparison(t, 'baseline', active.signal) : null,
      t.feedback ? followupApi.comparison(t, 'feedback', active.signal) : null
    ])
    if (!active.signal.aborted) {
      baseline.value = a
      feedback.value = b
    }
  } catch (e) {
    if (!active.signal.aborted) {
      restricted(e)
      failure.value = e
    }
  } finally {
    if (!active.signal.aborted) comparisonPending.value = false
  }
}
watch(
  () => [scope.value, target.value, revision.value, condition.value, overdue.value],
  () => {
    clean()
    pager.reset(scope.value)
    if (scope.value) {
      if (target.value) void read()
      else void more()
    }
  },
  { immediate: true, flush: 'sync' }
)
watch(
  () => workspace.state.revalidating,
  (waiting) => {
    if (waiting) {
      comparisonRequest?.abort()
      comparisonPending.value = false
      baseline.value = null
      feedback.value = null
    }
  }
)
const unregister = registerNavigationGuard(
  () =>
    !editor.value?.busy &&
    !closure.value?.busy &&
    (!(editor.value?.dirty || closure.value?.dirty) ||
      window.confirm('复查内容尚未保存，确定离开吗？')),
  () => !!(editor.value?.dirty || editor.value?.busy || closure.value?.dirty || closure.value?.busy)
)
onBeforeUnmount(() => {
  unregister()
  clean()
  pager.dispose()
})
</script>
<template>
  <section class="followups" :class="{ 'ct-ui': !!target }">
    <ElAlert v-if="!scope" type="info" title="当前项目的复查任务不可用。" :closable="false" />
    <template v-else>
      <ElAlert
        v-if="failure || pager.state.error"
        type="error"
        :title="failureFeedback(failure ?? pager.state.error).message"
        :closable="false"
      />
      <template v-if="!target">
        <RouterLink
          v-if="condition && canReadIssues(workspace.state.capabilities)"
          :to="{ name: 'condition-detail', params: { projectId: project, conditionId: condition } }"
          >返回建筑问题记录</RouterLink
        >
        <ArtSearchBar
          v-model="query"
          :items="searchItems"
          :span="8"
          @search="searchTasks"
          @reset="resetSearch"
        />
        <ElCard class="art-card-xs">
          <ArtTableHeader
            v-model:columns="columnChecks"
            :loading="pager.state.pending"
            layout="refresh,size,columns,settings"
            @refresh="refreshList"
          >
            <template #left
              ><div class="flex items-center gap-3">
                <h1 class="text-lg font-semibold">{{ route.meta.title }}</h1>
                <ElButton class="sm:!hidden" :loading="pager.state.pending" @click="refreshList"
                  >刷新</ElButton
                >
              </div></template
            >
          </ArtTableHeader>
          <ArtTable
            v-if="(!failure && !pager.state.error) || rows.length"
            :columns="columns"
            :data="rows"
            :loading="pager.state.pending"
            row-key="followup_id"
            height="auto"
            empty-height="220px"
            :empty-text="
              overdue ? '当前范围没有符合条件的逾期复查任务' : '当前范围没有符合条件的复查任务'
            "
          >
            <template #instructions="{ row }"
              ><RouterLink
                class="text-theme"
                :to="{
                  name: 'followup-detail',
                  params: { projectId: project, followupId: row.followup_id }
                }"
                >{{ row.instructions }}</RouterLink
              ></template
            >
            <template #purpose="{ row }">{{
              row.purpose === 'recapture' ? '复拍' : '复测'
            }}</template>
            <template #state="{ row }: { row: Followup }"
              ><ElTag
                :type="
                  row.state === 'closed' || row.state === 'professionally_checked'
                    ? 'success'
                    : row.state === 'cancelled'
                      ? 'info'
                      : 'primary'
                "
                >{{ states[row.state] }}</ElTag
              ></template
            >
            <template #due_at="{ row }"
              ><div>{{ time(row.due_at) }}</div
              ><ElTag v-if="row.overdue" type="danger" size="small">已逾期</ElTag></template
            >
            <template #version="{ row }">v{{ row.version }}</template>
          </ArtTable>
          <div
            v-if="pager.state.data?.next_cursor || pager.state.error || failure"
            class="flex items-center justify-center gap-3 mt-3"
          >
            <span v-if="pager.state.data?.next_cursor" class="text-sm text-g-600"
              >状态筛选作用于已加载的 {{ pager.state.data.items.length }} 项任务</span
            >
            <ElButton :loading="pager.state.pending" @click="failure ? refreshList() : more()">{{
              pager.state.error || failure ? '重新读取任务' : '加载更多复查任务'
            }}</ElButton>
          </div>
        </ElCard>
      </template>
      <template v-else>
        <RouterLink :to="{ name: 'project-followups', params: { projectId: project } }"
          >返回复查任务列表</RouterLink
        >
        <p v-if="pending" role="status">正在读取点位和复拍要求…</p>
        <button v-if="failure && !task" @click="read">重新读取任务</button>
        <template v-if="task && point">
          <ElCard class="art-card-xs">
            <template #header
              ><div class="flex items-center flex-wrap gap-3">
                <h1 class="text-xl font-semibold"
                  >{{ task.purpose === 'recapture' ? '复拍' : '复测' }} · {{ point.name }}</h1
                >
                <ElTag>{{ states[task.state] }}</ElTag>
                <ElTag v-if="task.overdue" type="danger">已逾期</ElTag>
                <ElTag type="info"
                  >{{ revision ? '历史版本' : '当前版本' }} v{{ task.version }}</ElTag
                >
              </div></template
            >
            <dl class="task-facts">
              <div
                ><dt>截止时间</dt><dd>{{ time(task.due_at) }}</dd></div
              >
              <div
                ><dt>观察点</dt><dd>{{ point.code }} · {{ point.location_description }}</dd></div
              >
              <div
                ><dt>复查要求</dt><dd>{{ task.instructions }}</dd></div
              >
              <div
                ><dt>原点位要求</dt><dd>{{ point.recapture_requirements }}</dd></div
              >
            </dl>
            <ul class="my-3 flex flex-wrap gap-3">
              <li v-for="r in task.requirements" :key="r.view">
                {{ r.view }} · {{ labels[r.role] }}
                <span v-if="task.missing_views.includes(r.view)">（待补充）</span>
              </li>
            </ul>
            <nav>
              <RouterLink
                :to="{
                  name: 'asset-version',
                  params: {
                    projectId: project,
                    assetId: task.point_id,
                    version: task.point_version
                  }
                }"
                >原观察点 v{{ task.point_version }}</RouterLink
              >
              <RouterLink
                v-if="canReadIssues(workspace.state.capabilities)"
                :to="{
                  name: 'condition-detail',
                  params: { projectId: project, conditionId: task.condition_id }
                }"
                >返回建筑问题记录</RouterLink
              >
              <RouterLink
                v-if="BigInt(task.version) > 1n"
                :to="{
                  name: 'followup-version',
                  params: {
                    projectId: project,
                    followupId: task.followup_id,
                    version: String(BigInt(task.version) - 1n)
                  }
                }"
                >上一任务版本</RouterLink
              >
              <RouterLink
                v-if="revision"
                :to="{
                  name: 'followup-detail',
                  params: { projectId: project, followupId: task.followup_id }
                }"
                >当前任务版本</RouterLink
              >
            </nav>
          </ElCard>
          <ElCard v-if="task.baseline || task.feedback" class="art-card-xs">
            <template #header><h2 class="font-semibold">两次现场记录对照</h2></template>
            <p v-if="task.feedback">
              本次反馈：{{ task.feedback.observation }}。视角与限制：{{ task.feedback.limitations }}
            </p>
            <p>
              按各自的原始视角查看。角度、光照和距离会改变图像外观，两张图尚未对齐，也未核准比例尺。
            </p>
            <p v-if="!task.baseline">任务没有绑定原观察影像。</p>
            <ElButton
              type="primary"
              plain
              class="my-3"
              :disabled="comparisonPending || workspace.state.revalidating"
              @click="comparison"
            >
              查看此版本证据
            </ElButton>
            <div class="comparison" v-if="!workspace.state.revalidating">
              <FollowupEvidence
                v-if="baseline"
                label="原观察"
                :value="baseline"
                :csrf="workspace.state.csrf"
                :scope="scope"
                @restricted="restricted"
              />
              <FollowupEvidence
                v-if="feedback"
                label="本次复查"
                :value="feedback"
                :csrf="workspace.state.csrf"
                :scope="scope"
                @restricted="restricted"
              />
            </div>
          </ElCard>
          <FollowupFeedback
            class="art-card p-4 md:p-6"
            v-if="canAct"
            v-show="!workspace.state.revalidating"
            ref="editor"
            :key="task.followup_id + task.version"
            :task="task"
            :csrf="workspace.state.csrf"
            @updated="read"
            @restricted="restricted"
          />
          <FollowupClosure
            class="art-card p-4 md:p-6"
            v-if="
              !revision &&
              workspace.state.account &&
              workspace.state.capabilities?.role_codes?.some(
                (role) => role === 'EXPERT' || role === 'PROJECT_MANAGER'
              )
            "
            v-show="!workspace.state.revalidating"
            ref="closure"
            :key="'closure' + task.followup_id + task.version"
            :task="task"
            :account="workspace.state.account.id"
            :csrf="workspace.state.csrf"
            @updated="read"
            @restricted="restricted"
          />
        </template>
      </template>
    </template>
  </section>
</template>
<style scoped>
.followups {
  display: grid;
  align-content: start;
  gap: 14px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.followups nav {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.task-facts,
.comparison {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.task-facts dt {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.task-facts dd {
  margin: 4px 0 0;
}
@media (max-width: 760px) {
  .task-facts,
  .comparison {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
