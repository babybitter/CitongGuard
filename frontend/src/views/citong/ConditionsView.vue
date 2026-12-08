<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { ArrowLeft, History } from '@lucide/vue'
import { useTableColumns } from '@/hooks/core/useTableColumns'
import { workspace } from '../../state/workspace.ts'
import { assetApi } from '../../services/assets.ts'
import {
  conditionApi,
  eventLabels,
  trackingLabels,
  trackingStates
} from '../../services/conditions.ts'
import type { Condition } from '../../services/conditions.ts'
import { ApiFailure, failureFeedback } from '../../services/transport.ts'
import { readEvidencePreview } from '../../services/evidence-preview.ts'
import { archiveScopeKey } from '../../domain/archive.ts'
import type { ArchiveScope } from '../../domain/archive.ts'
import { createCursorPager } from '../../domain/async-resource.ts'
import { createConditionController, observationKey, timeText } from '../../domain/conditions.ts'
import type { SourceRecord } from '../../domain/conditions.ts'
import { createConditionPreviews } from '../../domain/condition-preview.ts'
import CapabilityState from '../../components/citong/shared/CapabilityState.vue'
import StatusTag from '../../components/citong/shared/StatusTag.vue'
import ObservationPanel from '../../components/citong/conditions/ObservationPanel.vue'

const route = useRoute(),
  router = useRouter()
const scope = computed<ArchiveScope | null>(() => {
  const state = workspace.state
  return !state.revalidating &&
    state.sessionState === 'authenticated' &&
    state.context === 'ready' &&
    state.account &&
    state.capabilities
    ? {
        accountId: state.account.id,
        actorId: state.account.actor_subject_id,
        projectId: state.capabilities.project.id,
        authorizationVersion: state.capabilities.authorization_version
      }
    : null
})
const scopeKey = computed(() => (scope.value ? archiveScopeKey(scope.value) : ''))
const components = createCursorPager(
  (project, cursor, signal) => assetApi.list(project, { kind: 'component', cursor }, signal),
  (row) => row.asset_id
)
const previews = createConditionPreviews()
function restricted(error: ApiFailure) {
  previews.clear()
  components.reset('')
  if (error.status === 401) {
    workspace.invalidateSession()
    void router.replace({
      name: 'login',
      query: {
        returnToKey: 'issues',
        projectId: String(route.params.projectId),
        ...(typeof route.params.conditionId === 'string'
          ? { conditionId: route.params.conditionId }
          : {}),
        ...(typeof route.params.componentId === 'string'
          ? { componentId: route.params.componentId }
          : {}),
        ...(typeof route.params.version === 'string' ? { version: route.params.version } : {})
      }
    })
  }
}
const controller = createConditionController(conditionApi, assetApi, restricted)
const data = computed(() => controller.state.data)
const condition = computed(() => data.value?.condition)
const selectedComponent = ref(''),
  stateFilter = ref('all'),
  search = ref('')
const query = ref({ state: 'all', keyword: '' })
const searchItems = [
  { key: 'component', label: '构件范围' },
  {
    key: 'state',
    label: '跟踪状态',
    type: 'select',
    props: {
      options: [
        { value: 'all', label: '全部状态' },
        ...trackingStates.map((value) => ({ value, label: trackingLabels[value] }))
      ]
    }
  },
  {
    key: 'keyword',
    label: '关键词',
    type: 'input',
    props: { placeholder: '编号或标题', maxlength: 200, clearable: true }
  }
]
function applySearch() {
  stateFilter.value = query.value.state || 'all'
  search.value = query.value.keyword ?? ''
}
function resetSearch() {
  query.value = { state: 'all', keyword: '' }
  applySearch()
  if (selectedComponent.value) {
    selectedComponent.value = ''
    void chooseComponent()
  }
}
const { columns, columnChecks } = useTableColumns(() => [
  { prop: 'code', label: '问题编号', minWidth: 125 },
  { prop: 'title', label: '问题标题', minWidth: 180, useSlot: true },
  { prop: 'tracking_state', label: '跟踪状态', minWidth: 138, useSlot: true },
  { prop: 'version', label: '版本', width: 80, useSlot: true }
])
const firstComparison = ref(''),
  secondComparison = ref('')
const locked = computed(
  () => workspace.state.revalidating || controller.state.pending || !scope.value
)
const feedback = computed(() =>
  controller.state.error ? failureFeedback(controller.state.error) : null
)
const componentFeedback = computed(() =>
  components.state.error ? failureFeedback(components.state.error) : null
)
const visible = computed(
  () =>
    data.value?.page?.items.filter(
      (row) =>
        (stateFilter.value === 'all' || row.tracking_state === stateFilter.value) &&
        (!search.value.trim() ||
          `${row.code} ${row.title}`.toLowerCase().includes(search.value.trim().toLowerCase()))
    ) ?? []
)
const events = computed(() => data.value?.history?.items ?? [])
const comparisonSources = computed(() =>
  [
    ...new Map(
      (data.value?.comparisonSources ?? [])
        .filter((source) => source.observation)
        .map((source) => [observationKey(source), source])
    ).values()
  ].sort((a, b) => {
    const first = a.observation?.observed_at,
      second = b.observation?.observed_at
    return (
      (first ? Date.parse(first) : Number.MAX_SAFE_INTEGER) -
      (second ? Date.parse(second) : Number.MAX_SAFE_INTEGER)
    )
  })
)
const compared = computed(() =>
  [firstComparison.value, secondComparison.value].map((key) =>
    comparisonSources.value.find((source) => observationKey(source) === key)
  )
)
watch(comparisonSources, (sources) => {
  if (!sources.some((source) => observationKey(source) === firstComparison.value))
    firstComparison.value = sources[0] ? observationKey(sources[0]) : ''
  if (!sources.some((source) => observationKey(source) === secondComparison.value))
    secondComparison.value = sources[1] ? observationKey(sources[1]) : ''
})
function param(key: string) {
  return typeof route.params[key] === 'string' ? (route.params[key] as string) : undefined
}
watch(
  () => [scopeKey.value, param('componentId'), param('conditionId'), param('version')],
  () => {
    previews.clear(scopeKey.value)
    components.reset('')
    controller.clear()
    firstComparison.value = secondComparison.value = ''
    query.value = { state: 'all', keyword: '' }
    applySearch()
    const current = scope.value
    if (!current) return
    if (!workspace.state.capabilities?.navigation_keys.includes('issues')) {
      controller.state.status = 'denied'
      return
    }
    selectedComponent.value = param('componentId') ?? ''
    components.reset(current.projectId)
    void loadComponents()
    if (param('componentId') || param('conditionId'))
      void controller.open(current, param('componentId'), param('conditionId'), param('version'))
  },
  { immediate: true, flush: 'sync' }
)
watch(
  () => workspace.state.revalidating,
  (pending) => {
    if (pending) previews.clear()
    else previews.clear(scopeKey.value)
  },
  { flush: 'sync' }
)
async function loadComponents() {
  const key = scopeKey.value
  await components.next()
  if (key !== scopeKey.value) return
  if (
    components.state.error instanceof ApiFailure &&
    [401, 403, 404].includes(components.state.error.status)
  )
    controller.handleFailure(components.state.error)
}
function destination(id: string, version?: string) {
  return {
    name: version ? 'condition-version' : 'condition-detail',
    params: {
      projectId: scope.value?.projectId ?? String(route.params.projectId),
      conditionId: id,
      ...(version ? { version } : {})
    }
  }
}
async function chooseComponent() {
  if (!scope.value) return
  await router.push({
    name: selectedComponent.value ? 'component-conditions' : 'project-conditions',
    params: {
      projectId: scope.value.projectId,
      ...(selectedComponent.value ? { componentId: selectedComponent.value } : {})
    }
  })
}
async function refresh() {
  previews.clear(scopeKey.value)
  await controller.refresh()
}
async function inspectEvent(id: string) {
  previews.clear(scopeKey.value)
  await controller.inspectEvent(id, [firstComparison.value, secondComparison.value])
}
async function preview(source: SourceRecord, index: number) {
  const file = source.observation?.files[index],
    current = scope.value,
    csrf = workspace.state.csrf
  if (!file || !current || !csrf || locked.value) return
  await previews.load(
    scopeKey.value,
    `${file.file_id}:${file.capture_id}`,
    (signal) => readEvidencePreview(current.projectId, file, csrf, signal),
    (error) => controller.handleFailure(error)
  )
}
const tone = (state: Condition['tracking_state']) =>
  state === 'tracking' ? 'information' : state === 'draft' ? 'pending' : 'neutral'
onBeforeUnmount(() => {
  previews.clear()
  controller.dispose()
  components.dispose()
})
</script>

<template>
  <section class="conditions-view" :class="{ 'ct-ui': !!param('conditionId') }">
    <header v-if="param('conditionId')" class="page-heading">
      <div>
        <h1>{{ route.meta.title }}</h1>
        <p v-if="route.params.conditionId">查看问题的跟踪状态、关联的观察记录和历次变更。</p>
        <p v-else>选择构件，查看问题记录、现场照片和历次变更。</p>
      </div>
      <button v-if="data" type="button" :disabled="locked" @click="refresh">刷新记录</button>
    </header>

    <CapabilityState
      v-if="!['ready', 'empty', 'idle'].includes(controller.state.status)"
      :state="controller.state.status"
      :message="feedback?.message"
      :request-id="feedback?.requestId"
      :pending="controller.state.pending"
      :retryable="['failed', 'stale'].includes(controller.state.status)"
      @retry="refresh"
    />
    <template v-if="!param('conditionId')">
      <template v-if="scope && controller.state.status !== 'denied'">
        <ArtSearchBar
          v-model="query"
          :items="searchItems"
          :span="6"
          :is-expand="true"
          @search="applySearch"
          @reset="resetSearch"
        >
          <template #component>
            <ElSelect
              id="condition-component"
              v-model="selectedComponent"
              aria-label="构件范围"
              filterable
              clearable
              placeholder="请选择构件"
              :loading="components.state.pending"
              :disabled="locked"
              @change="chooseComponent"
            >
              <ElOption
                v-for="item in components.state.data?.items"
                :key="item.asset_id"
                :value="item.asset_id"
                :label="item.code + ' · ' + item.name"
              />
              <ElOption
                v-if="
                  data?.component &&
                  !components.state.data?.items.some(
                    (item) => item.asset_id === data?.component.asset_id
                  )
                "
                :value="data.component.asset_id"
                :label="data.component.code + ' · ' + data.component.name"
              />
            </ElSelect>
          </template>
        </ArtSearchBar>
        <div
          v-if="componentFeedback || components.state.data?.next_cursor"
          class="flex flex-wrap items-center gap-2"
        >
          <span v-if="componentFeedback" role="alert">{{ componentFeedback.message }}</span>
          <ElButton :loading="components.state.pending" @click="loadComponents">{{
            componentFeedback ? '重新加载构件' : '加载更多构件'
          }}</ElButton>
        </div>
        <ElCard v-if="data?.page || controller.state.status === 'idle'" class="art-card-xs">
          <ArtTableHeader
            v-model:columns="columnChecks"
            :layout="data?.page ? 'refresh,size,columns,settings' : 'size,columns,settings'"
            :loading="controller.state.pending"
            @refresh="refresh"
          >
            <template #left
              ><div class="flex flex-wrap items-center gap-3">
                <h1 class="text-lg font-semibold">建筑问题记录</h1>
                <RouterLink
                  v-if="data?.component"
                  class="text-theme"
                  :to="{
                    name: 'asset-detail',
                    params: { projectId: scope.projectId, assetId: data.component.asset_id }
                  }"
                  >查看构件档案</RouterLink
                >
                <ElButton v-if="data?.page" class="sm:!hidden" :disabled="locked" @click="refresh"
                  >刷新</ElButton
                >
              </div></template
            >
          </ArtTableHeader>
          <ArtTable
            :columns="columns"
            :data="visible"
            row-key="id"
            height="auto"
            empty-height="220px"
            :loading="controller.state.pending || (components.state.pending && !selectedComponent)"
            :empty-text="
              !selectedComponent
                ? components.state.status === 'empty'
                  ? '当前项目暂无可查看的构件'
                  : '请选择构件，查看对应的问题记录'
                : '已加载的问题中没有符合条件的记录'
            "
          >
            <template #title="{ row }"
              ><RouterLink class="text-theme" :to="destination(row.id)">{{
                row.title
              }}</RouterLink></template
            >
            <template
              #tracking_state="{ row }: { row: { tracking_state: Condition['tracking_state'] } }"
              ><ElTag
                :type="
                  row.tracking_state === 'tracking'
                    ? 'primary'
                    : row.tracking_state === 'draft'
                      ? 'warning'
                      : 'info'
                "
                >{{ trackingLabels[row.tracking_state] }}</ElTag
              ></template
            >
            <template #version="{ row }">v{{ row.version }}</template>
          </ArtTable>
          <div v-if="data?.page?.next_cursor" class="mt-3 flex items-center justify-center gap-3">
            <span class="meta">当前仅筛选已加载的 {{ data.page.items.length }} 项问题</span>
            <ElButton :loading="controller.state.pending" @click="controller.more('list')"
              >加载更多问题</ElButton
            >
          </div>
        </ElCard>
      </template>
    </template>
    <template v-if="condition && data">
      <nav class="back-links" aria-label="相关档案与记录">
        <RouterLink
          :to="{
            name: 'component-conditions',
            params: { projectId: scope?.projectId, componentId: condition.component_id }
          }"
          ><ArrowLeft :size="15" aria-hidden="true" /> 返回构件问题列表</RouterLink
        ><RouterLink
          :to="{
            name: 'asset-version',
            params: {
              projectId: scope?.projectId,
              assetId: condition.component_id,
              version: condition.component_version
            }
          }"
          >构件档案 v{{ condition.component_version }}</RouterLink
        >
      </nav>
      <ElCard class="art-card-xs">
        <p class="stable-code">
          {{ condition.code }} <span class="meta">· v{{ condition.version }}</span>
        </p>
        <h2>{{ condition.title }}</h2>
        <div class="section-title">
          <p>构件：{{ data.component.code }} · {{ data.component.name }}</p>
          <StatusTag
            :tone="tone(condition.tracking_state)"
            :label="trackingLabels[condition.tracking_state]"
          />
        </div>
        <p v-if="data.historical" class="scope-notice">
          这里显示当时的状态和依据。后续变化见下方的关联变更记录。<RouterLink
            :to="destination(condition.condition_id)"
            >查看当前版本 v{{ data.current?.version }}</RouterLink
          >
        </p>
        <p v-if="condition.tracking_state === 'superseded'" class="scope-notice">
          这条记录已合并或拆分。请在变更记录中查看接续跟踪的问题，旧编号仍可查阅。
        </p>
        <p class="meta">
          本版记录于 {{ timeText(condition.created_at) }} · 可在下方查看每次观察对应的专家意见。
        </p>
        <p class="meta">跟踪状态表示办理进度。判断构件是否安全，还需结合现场观察和专家意见。</p>
      </ElCard>
      <ElCard class="art-card-xs">
        <div class="section-title">
          <h2><History :size="20" aria-hidden="true" /> 关联变更记录</h2>
          <RouterLink
            v-if="workspace.state.capabilities?.navigation_keys.includes('followups')"
            :to="{
              name: 'condition-followups',
              params: { projectId: condition.project_id, conditionId: condition.condition_id }
            }"
            >查看此问题的复查记录</RouterLink
          >
          <span class="meta">最新记录在前 · 已载入 {{ events.length }} 条</span>
        </div>
        <ol class="timeline">
          <li
            v-for="event in events"
            :key="event.id"
            :class="{ selected: data.selectedEvent?.event.id === event.id }"
          >
            <time>{{ timeText(event.created_at) }}</time>
            <div>
              <strong>{{ eventLabels[event.event_kind] }}</strong>
              <p>{{ event.reason }}</p>
              <p class="meta identifier">操作账号 {{ event.author_account_id }}</p>
              <button
                type="button"
                :disabled="locked"
                :aria-pressed="data.selectedEvent?.event.id === event.id"
                @click="inspectEvent(event.id)"
              >
                查看本次变更及依据
              </button>
            </div>
          </li>
        </ol>
        <button
          v-if="data.history?.next_cursor"
          type="button"
          :disabled="locked"
          @click="controller.more('events')"
        >
          加载更早的变更
        </button>
        <section v-if="data.selectedEvent" class="event-detail">
          <h3>{{ eventLabels[data.selectedEvent.event.event_kind] }} · 变更明细</h3>
          <p>{{ data.selectedEvent.event.reason }}</p>
          <ul>
            <li
              v-for="participant in data.selectedEvent.participants"
              :key="participant.condition_id + participant.participant_role"
            >
              {{
                participant.participant_role === 'source' ? '原问题记录' : '接续跟踪的问题'
              }}：<RouterLink :to="destination(participant.condition_id, participant.after_version)"
                >{{ participant.condition_id }} / v{{ participant.after_version }}</RouterLink
              ><span v-if="participant.before_version"
                >（变更前
                <RouterLink :to="destination(participant.condition_id, participant.before_version)"
                  >v{{ participant.before_version }}</RouterLink
                >）</span
              >
            </li>
          </ul>
          <p
            v-for="change in data.selectedEvent.association_changes"
            :key="change.link_id + ':' + change.version"
            class="meta"
          >
            {{ change.relation_state === 'active' ? '建立/保留关联' : '解除关联' }} ·
            {{ change.scope_basis }} · 关系 v{{ change.version }}
          </p>
          <details v-if="data.selectedEvent.authority">
            <summary>本次变更采用的专家决定</summary>
            <p>{{ data.selectedEvent.authority.authority_reason }}</p>
            <p class="meta">
              范围：{{ data.selectedEvent.authority.professional_scope }} · 来源：{{
                data.selectedEvent.authority.source_reference
              }}
            </p>
            <p class="meta identifier">
              决定 {{ data.selectedEvent.authority.decision_id }} / v{{
                data.selectedEvent.authority.decision_version
              }}
              · 专家账号 {{ data.selectedEvent.authority.expert_account_id }}
            </p>
            <p class="meta">
              这项决定用于当时的关联变更。新的变更需另行授权；对现场观察的专业意见请在观察记录中查看。
            </p>
          </details>
        </section>
      </ElCard>
      <ElCard class="art-card-xs sources-section">
        <div class="section-title">
          <h2>{{ data.selectedEvent ? '所选事件涉及的观察' : '当前关联的观察' }}</h2>
          <button
            v-if="data.selectedEvent && !data.historical"
            type="button"
            :disabled="locked"
            @click="refresh"
          >
            返回当前关联
          </button>
        </div>
        <p class="meta">
          {{
            data.selectedEvent
              ? '这里只列出本次变更涉及的观察。其他当时有效的关联未列入。'
              : '以下是当前关联的观察及其对应版本。'
          }}
          原图按当前权限申请，预览过期后需刷新记录。
        </p>
        <CapabilityState
          v-if="!data.sources.length"
          state="empty"
          message="这里还没有关联的观察。可选择其他变更记录查看当时的依据。"
        />
        <div class="source-grid">
          <ObservationPanel
            v-for="source in data.sources"
            :key="source.link.link_id + ':' + source.link.version"
            :source="source"
            :previews="previews.state"
            :disabled="locked"
            :project-id="scope?.projectId ?? ''"
            :scope-key="scopeKey"
            @preview="preview"
            @restricted="controller.handleFailure"
          />
        </div>
      </ElCard>
      <ElCard class="art-card-xs">
        <h2>跨日期证据对照</h2>
        <p class="meta">
          请选择两份已加载的观察记录进行对照。照片受角度和光照影响，请结合现场情况判断变化。
        </p>
        <p v-if="comparisonSources.length < 2" class="meta">
          当前可对照来源不足两条；可从上方历史事件载入更多来源。
        </p>
        <p v-if="firstComparison && firstComparison === secondComparison" role="status">
          两侧是同一观察版本，请选择不同版本或日期进行对照。
        </p>
        <div class="comparison-grid">
          <div v-for="(source, index) in compared" :key="index" class="min-w-0">
            <ElSelect
              class="mb-3"
              :aria-label="index === 0 ? '左侧观察' : '右侧观察'"
              clearable
              :placeholder="index === 0 ? '选择左侧观察' : '选择右侧观察'"
              :model-value="index === 0 ? firstComparison : secondComparison"
              :disabled="locked"
              @update:model-value="
                (value) =>
                  index === 0 ? (firstComparison = value || '') : (secondComparison = value || '')
              "
            >
              <ElOption
                v-for="option in comparisonSources"
                :key="observationKey(option)"
                :value="observationKey(option)"
                :label="
                  timeText(option.observation!.observed_at, option.observation!.time_certainty) +
                  ' · ' +
                  option.observation!.code +
                  ' v' +
                  option.candidate.observation_version
                "
              />
            </ElSelect>
            <ObservationPanel
              v-if="source"
              :source="source"
              :previews="previews.state"
              :disabled="locked"
              :project-id="scope?.projectId ?? ''"
              :scope-key="scopeKey"
              @preview="preview"
              @restricted="controller.handleFailure"
            />
            <p v-else class="empty-side">尚未选择{{ index === 0 ? '左侧' : '右侧' }}观察</p>
          </div>
        </div>
      </ElCard>
    </template>
  </section>
</template>

<style scoped>
.conditions-view {
  display: grid;
  align-content: start;
  gap: 14px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.page-heading,
.section-title,
.back-links {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.section-title h2 {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.page-heading p,
h1,
h2,
h3 {
  margin: 0;
}
.page-heading p {
  color: var(--ct-muted);
}
h2 {
  font-size: 20px;
}
h2 svg {
  vertical-align: -3px;
}
h3 {
  font-size: 17px;
}
.scope-notice {
  border-left: 3px solid var(--ct-brand);
  background: var(--ct-surface);
  padding: 12px 16px;
  font-size: 14px;
}
.stable-code {
  color: var(--ct-brand);
  font-weight: 600;
  letter-spacing: 0.02em;
}
.meta {
  font-size: 13px;
  color: var(--ct-muted);
}
.identifier {
  font-family: ui-monospace, monospace;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.back-links {
  justify-content: flex-start;
}
.back-links a {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  min-height: 44px;
}
.timeline {
  list-style: none;
  padding: 0;
  margin: 20px 0;
}
.timeline li {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 18px;
  border-left: 2px solid var(--ct-border);
  padding: 16px 18px;
}
.timeline li.selected {
  border-color: var(--ct-brand);
  background: var(--ct-background);
}
.timeline time {
  color: var(--ct-muted);
  font-size: 13px;
}
.timeline p {
  margin: 6px 0;
  white-space: pre-wrap;
}
.event-detail {
  border-top: 1px solid var(--ct-border);
  margin-top: 16px;
  padding-top: 18px;
}
.event-detail li {
  margin: 8px 0;
}
summary {
  cursor: pointer;
  min-height: 44px;
  padding: 8px 0;
}
.source-grid,
.comparison-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.sources-section > .section-title {
  margin-bottom: 8px;
}
.comparison-grid > div {
  min-width: 0;
}
.empty-side {
  padding: 32px;
  border: 1px dashed var(--ct-border);
  border-radius: 12px;
  color: var(--ct-muted);
}
@media (max-width: 720px) {
  .source-grid,
  .comparison-grid {
    grid-template-columns: 1fr;
  }
  .timeline li {
    grid-template-columns: 1fr;
    gap: 6px;
    padding: 12px;
  }
}
</style>
