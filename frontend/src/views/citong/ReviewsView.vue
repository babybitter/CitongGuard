<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useTableColumns } from '@/hooks/core/useTableColumns'
import { workspace } from '../../state/workspace.ts'
import { ApiFailure, failureFeedback, UUID } from '../../services/transport.ts'
import { assessmentLabels } from '../../services/risk-conclusions.ts'
import { reviewStateNames, reviewWorkbenchApi } from '../../services/review-workbench.ts'
import type { Review, Action } from '../../services/review-workbench.ts'
import { createCursorPager } from '../../domain/async-resource.ts'
import { registerNavigationGuard } from '../../domain/navigation-guard.ts'
import ReviewSourcePane from '../../components/citong/reviews/ReviewSourcePane.vue'
const route = useRoute(),
  router = useRouter(),
  state = workspace.state,
  api = reviewWorkbenchApi
const scope = computed(() =>
  state.sessionState === 'authenticated' &&
  state.context === 'ready' &&
  state.account &&
  state.capabilities?.navigation_keys.includes('reviews') &&
  state.capabilities.project.id === route.params.projectId
    ? [
        state.account.id,
        state.account.actor_subject_id,
        state.capabilities.project.id,
        state.capabilities.authorization_version,
      ].join(':')
    : '',
)
const project = computed(() => state.capabilities?.project.id ?? '')
const pager = createCursorPager(
  (p, cursor, signal) => api.list(p, cursor, signal),
  (v) => v.review_id,
)
const review = shallowRef<Review | null>(null),
  decision = shallowRef<Awaited<ReturnType<typeof api.decision>>>(null)
const query = ref<{ state?: Review['state']; kind?: Review['kind'] }>({})
const applied = ref({ ...query.value })
const searchItems = [
  {
    key: 'state',
    label: '复核状态',
    type: 'select',
    props: {
      clearable: true,
      placeholder: '全部状态',
      options: Object.entries(reviewStateNames).map(([value, label]) => ({ value, label }))
    }
  },
  {
    key: 'kind',
    label: '复核类型',
    type: 'select',
    props: {
      clearable: true,
      placeholder: '全部类型',
      options: [
        { value: 'inspection', label: '巡查复核' },
        { value: 'condition', label: '问题关联变更复核' }
      ]
    }
  }
]
const { columns, columnChecks } = useTableColumns(() => [
  { prop: 'review_id', label: '复核编号', minWidth: 180, showOverflowTooltip: true },
  { prop: 'kind', label: '复核类型', minWidth: 150, useSlot: true },
  { prop: 'state', label: '复核状态', minWidth: 126, useSlot: true },
  { prop: 'professional_scope', label: '专业范围', minWidth: 130, showOverflowTooltip: true },
  { prop: 'version', label: '版本', width: 72, useSlot: true },
  { prop: 'operation', label: '操作', width: 100, useSlot: true }
])
const sourceIndex = ref(0),
  readable = ref(false),
  pending = ref(false),
  notice = ref(''),
  error = shallowRef<unknown>(null)
const form = ref({
  outcome: 'confirmed',
  opinion: '',
  reason: '',
  point: '',
  requirement: '',
  expert: '',
  professionalScope: '',
  until: '',
})
const blank = () => ({
  outcome: 'confirmed',
  opinion: '',
  reason: '',
  point: '',
  requirement: '',
  expert: '',
  professionalScope: '',
  until: '',
})
const activeCandidate = ref('')
function appendVisualReference(value: string) {
  const next = [form.value.opinion.trim(), value].filter(Boolean).join('\n')
  if (next.length > 2000) {
    notice.value = '加入来源后会超过意见长度，请先缩短现有意见。'
    return
  }
  form.value.opinion = next
}
const risk = ref<{
  observation_id: string
  observation_version: string
  candidate_id: string | null
  assessment: string
  risk_opinion: string
  basis: string
  change_description: string
} | null>(null)
const coverage = ref<Record<string, { coverage: 'covered' | 'limited'; basis: string }>>({})
const dirty = computed(
  () =>
    !!risk.value ||
    Object.keys(coverage.value).length > 0 ||
    JSON.stringify(form.value) !== JSON.stringify(blank()),
)
const oldVersion = ref(''),
  uncertain = ref(false)
let commandRetry: { action: Action; body: object; key: string; record: Review } | null = null
let active: AbortController | null = null
const visible = computed(
  () =>
    pager.state.data?.items.filter(
      (item) => (!applied.value.state || item.state === applied.value.state) &&
        (!applied.value.kind || item.kind === applied.value.kind),
    ) ?? [],
)
const sources = computed(() => [
  ...new Map(
    (review.value?.sources ?? []).map((s) => [s.observation_id + ':' + s.observation_version, s]),
  ).values(),
])
const source = computed(() => sources.value[sourceIndex.value])
const historical = computed(() => route.name === 'review-version')
const own = computed(
  () =>
    review.value?.expert_account_id === state.account?.id &&
    review.value?.expert_actor_id === state.account?.actor_subject_id,
)
const editable = computed(
  () =>
    !!scope.value && !historical.value && !state.revalidating && !pending.value && !uncertain.value,
)
const manager = computed(() => state.capabilities?.navigation_keys.includes('members') ?? false)
function clearForm() {
  coverage.value = {}
  risk.value = null
  activeCandidate.value = ''
  form.value = blank()
  oldVersion.value = ''
  commandRetry = null
  uncertain.value = false
}
function deny(failure: ApiFailure) {
  active?.abort()
  review.value = decision.value = null
  pager.reset('')
  readable.value = false
  clearForm()
  error.value = failure
  if (failure.status === 401) workspace.invalidateSession()
}
function failed(failure: unknown) {
  if (failure instanceof ApiFailure && [401, 403, 404].includes(failure.status)) {
    deny(failure)
    return
  }
  error.value = failure
}
async function next() {
  if (await pager.next()) error.value = null
  else if (pager.state.error) failed(pager.state.error)
}
async function read(keep = false) {
  if (!scope.value) return
  const id = route.params.reviewId
  if (typeof id !== 'string') {
    error.value = null
    pager.reset(project.value)
    await next()
    return
  }
  active?.abort()
  const controller = new AbortController()
  active = controller
  pending.value = true
  const previous = review.value
  try {
    const item = await api.detail(
      project.value,
      id,
      historical.value ? String(route.params.version) : undefined,
      controller.signal,
    )
    const opinion = await api.decision(project.value, item, controller.signal)
    if (controller.signal.aborted) return
    if (!keep) clearForm()
    if (keep && previous && previous.version !== item.version && dirty.value)
      oldVersion.value = previous.version
    review.value = item
    decision.value = opinion
    sourceIndex.value = 0
    readable.value = false
    error.value = null
  } catch (failure) {
    if (!controller.signal.aborted) failed(failure)
  } finally {
    if (active === controller) {
      active = null
      pending.value = false
    }
  }
}
watch(
  () => [scope.value, route.name, route.params.reviewId, route.params.version],
  () => {
    active?.abort()
    active = null
    pending.value = false
    review.value = decision.value = null
    pager.reset('')
    clearForm()
    error.value = null
    notice.value = ''
    readable.value = false
    if (scope.value) void read()
  },
  { immediate: true, flush: 'sync' },
)
watch(
  () => state.revalidating,
  (checking) => {
    if (checking) readable.value = false
    else if (scope.value && !pending.value && !uncertain.value) void read(true)
  },
)
function link(id?: string, v?: string) {
  return {
    name: id ? (v ? 'review-version' : 'review-detail') : 'project-reviews',
    params: {
      projectId: project.value,
      ...(id ? { reviewId: id } : {}),
      ...(v ? { version: v } : {}),
    },
  }
}
const unregister = registerNavigationGuard(
  () =>
    !scope.value ||
    (!pending.value && (!dirty.value || window.confirm('复核意见尚未提交，确定离开吗？'))),
  () => dirty.value || pending.value,
)
onBeforeUnmount(() => {
  active?.abort()
  pager.dispose()
  unregister()
})
function sourceChange(index: number) {
  activeCandidate.value = ''
  sourceIndex.value = index
  readable.value = false
}
function addRisk() {
  if (!source.value) return
  risk.value = {
    observation_id: source.value.observation_id,
    observation_version: source.value.observation_version,
    candidate_id: activeCandidate.value || null,
    assessment: 'undetermined',
    risk_opinion: '',
    basis: '',
    change_description: '',
  }
}
function acknowledgeVersion() {
  oldVersion.value = ''
  notice.value = '已核对当前版本，原输入保留。'
}
async function execute(action: Action, retry = false) {
  const item = review.value,
    csrf = state.csrf
  if (
    !scope.value ||
    !item ||
    !csrf ||
    pending.value ||
    state.revalidating ||
    historical.value ||
    oldVersion.value
  )
    return
  const f = form.value
  if (!retry) {
    if (uncertain.value) return
    if (!f.reason.trim()) {
      notice.value = '请填写本次操作的理由。'
      return
    }
    const b: Record<string, unknown> = { expected_version: item.version, reason: f.reason.trim() }
    if (['decisions', 'request-evidence'].includes(action)) {
      if (!readable.value || !f.opinion.trim()) {
        notice.value = '请读取对应证据并填写复核意见。'
        return
      }
      b.opinion = f.opinion.trim()
      if (action === 'decisions') {
        b.outcome = f.outcome
        const statements = Object.entries(coverage.value).map(([point_id, s]) => ({
          point_id,
          coverage: s.coverage,
          basis: s.basis.trim(),
        }))
        if (statements.some((s) => !s.basis)) {
          notice.value = '请填写各点位的覆盖核对依据。'
          return
        }
        if (statements.length) b.coverage_statements = statements
        if (risk.value) {
          const h = risk.value
          if (
            !h.risk_opinion.trim() ||
            !h.basis.trim() ||
            (h.assessment === 'false_positive') !== (f.outcome === 'false_positive')
          ) {
            notice.value = '请填写人工风险意见和依据，并核对误报决定。'
            return
          }
          b.risk_opinions = [
            {
              ...h,
              risk_opinion: h.risk_opinion.trim(),
              basis: h.basis.trim(),
              change_description: h.change_description.trim() || null,
            },
          ]
        }
      } else {
        if (!f.point || !f.requirement.trim()) {
          notice.value = '请选择补拍点位并填写具体要求。'
          return
        }
        b.missing_items = [{ point_id: f.point, requirement: f.requirement.trim() }]
      }
    }
    if (action === 'second-opinion') {
      if (
        !UUID.test(f.expert) ||
        !f.professionalScope.trim() ||
        !f.until ||
        !Number.isFinite(Date.parse(f.until))
      ) {
        notice.value = '请填写接手专家的账号编号、专业范围与有效截止时间。'
        return
      }
      Object.assign(b, {
        expert_account_id: f.expert,
        professional_scope: f.professionalScope.trim(),
        valid_until: new Date(f.until).toISOString(),
      })
    }
    commandRetry = { action, body: b, key: crypto.randomUUID(), record: item }
  }
  const cmd = commandRetry
  if (!cmd) return
  const controller = new AbortController()
  active = controller
  pending.value = true
  error.value = null
  notice.value = ''
  try {
    const result = await api.command(
      project.value,
      cmd.record,
      cmd.action,
      cmd.body,
      csrf,
      cmd.key,
      controller.signal,
    )
    if (controller.signal.aborted) return
    clearForm()
    pending.value = false
    notice.value = '复核已保存 · ' + reviewStateNames[result.state]
    if (result.review_id !== item.review_id) await router.push(link(result.review_id))
    else await read()
  } catch (failure) {
    if (controller.signal.aborted) return
    if (
      failure instanceof ApiFailure &&
      (failure.status === 0 || failure.status >= 500 || failure.status === 429)
    ) {
      uncertain.value = true
      notice.value = '上次提交的结果还未确认，请核对上次提交。'
      error.value = failure
    } else if (failure instanceof ApiFailure && failure.status === 409) {
      uncertain.value = false
      commandRetry = null
      notice.value = '记录已更新。已保留本次填写，请核对最新版本。'
      oldVersion.value = item.version
      error.value = failure
      await read(true)
    } else {
      uncertain.value = false
      commandRetry = null
      failed(failure)
    }
  } finally {
    if (active === controller) {
      active = null
      pending.value = false
    }
  }
}
</script>
<template>
  <section class="reviews">
    <ElAlert v-if="!scope" title="当前项目未开放专家复核入口。" type="info" :closable="false" />
    <template v-else-if="!state.revalidating">
      <ElAlert v-if="notice" :title="notice" type="success" :closable="false" class="mb-3" />
      <ElAlert v-if="error" type="error" :closable="false" class="mb-3">
        {{ failureFeedback(error).message }}
        <ElButton link type="primary" :disabled="pending || uncertain" @click="read(true)">
          查看最新记录
        </ElButton>
      </ElAlert>
      <template v-if="!route.params.reviewId">
        <ArtSearchBar
          v-model="query"
          :items="searchItems"
          :span="8"
          @search="applied = { ...query }"
          @reset="applied = {}"
        />
        <ElCard class="art-card-xs mt-3">
          <ArtTableHeader
            v-model:columns="columnChecks"
            layout="refresh,size,columns,settings"
            :loading="pager.state.pending"
            @refresh="read()"
          >
            <template #left>
              <div class="flex flex-wrap items-center gap-3">
                <h1 class="text-lg font-semibold">专家复核</h1>
                <ElButton
                  v-if="state.capabilities?.role_codes?.includes('PROJECT_MANAGER')"
                  type="primary"
                  @click="
                    router.push({
                      name: 'project-inspections',
                      params: { projectId: project },
                      query: { state: 'submitted' }
                    })
                  "
                >
                  分派复核
                </ElButton>
                <ElButton class="sm:!hidden" :loading="pager.state.pending" @click="read()">
                  刷新
                </ElButton>
              </div>
            </template>
          </ArtTableHeader>
          <ArtTable
            v-if="!error || pager.state.data?.items.length"
            :data="visible"
            :columns="columns"
            :loading="pager.state.pending"
            row-key="review_id"
            height="auto"
            empty-height="240px"
            :empty-text="
              applied.state || applied.kind
                ? '已加载的记录中没有符合筛选条件的复核'
                : '暂无可查看的复核记录'
            "
          >
            <template #kind="{ row }">
              {{ row.kind === 'inspection' ? '巡查复核' : '问题关联变更复核' }}
            </template>
            <template #state="{ row }: { row: Review }">
              <ElTag
                :type="
                  row.state === 'disputed' || row.state === 'needs_evidence'
                    ? 'warning'
                    : row.state === 'assigned'
                      ? 'info'
                      : row.state === 'in_review'
                        ? 'primary'
                        : 'success'
                "
              >
                {{ reviewStateNames[row.state] }}
              </ElTag>
            </template>
            <template #version="{ row }">v{{ row.version }}</template>
            <template #operation="{ row }">
              <RouterLink class="text-theme" :to="link(row.review_id)">查看复核</RouterLink>
            </template>
          </ArtTable>
          <div
            v-if="pager.state.data?.next_cursor"
            class="py-3 flex items-center justify-center gap-3"
          >
            <span class="text-sm text-g-600">已加载 {{ pager.state.data.items.length }} 条</span>
            <ElButton :loading="pager.state.pending" @click="next">加载更多复核记录</ElButton>
          </div>
        </ElCard>
      </template>
      <template v-else>
        <RouterLink class="text-theme" :to="link()">返回复核列表</RouterLink>
        <p v-if="pending" role="status">正在核对复核记录…</p>
        <template v-if="review">
          <ElCard class="art-card-xs my-3">
            <div class="mb-3 flex flex-wrap items-center gap-3">
              <h1 class="text-xl font-semibold">
                {{ review.kind === 'inspection' ? '巡查复核' : '问题关联变更复核' }}
              </h1>
              <ElTag>{{ reviewStateNames[review.state] }}</ElTag>
              <ElTag type="info">
                {{ historical ? '历史版本' : '当前版本' }} v{{ review.version }}
              </ElTag>
            </div>
            <dl class="review-summary">
              <div>
                <dt>复核编号</dt>
                <dd>{{ review.review_id }}</dd>
              </div>
              <div>
                <dt>责任专家</dt>
                <dd>{{ review.expert_account_id }}</dd>
              </div>
              <div>
                <dt>专业范围</dt>
                <dd>{{ review.professional_scope }}</dd>
              </div>
              <div>
                <dt>办理事由</dt>
                <dd>{{ review.reason }}</dd>
              </div>
            </dl>
            <RouterLink
              class="text-theme mr-4"
              v-if="BigInt(review.version) > 1n"
              :to="link(review.review_id, String(BigInt(review.version) - 1n))"
            >
              查看上一版本
            </RouterLink>
            <RouterLink class="text-theme mr-4" v-if="historical" :to="link(review.review_id)">
              查看当前版本
            </RouterLink>
            <RouterLink
              class="text-theme mr-4"
              v-if="review.predecessor_review_id && review.predecessor_version"
              :to="link(review.predecessor_review_id, review.predecessor_version)"
            >
              查看争议前的复核和决定
            </RouterLink>
          </ElCard>
          <div class="review-workspace" :class="{ 'evidence-only': historical && !decision }">
            <ElCard class="art-card-xs evidence-card">
              <template #header><h2 class="font-semibold">现场证据</h2></template>
              <ElSelect aria-label="证据来源" :model-value="sourceIndex" @change="sourceChange">
                <ElOption
                  v-for="(item, index) in sources"
                  :key="item.observation_id + ':' + item.observation_version"
                  :value="index"
                  :label="
                    item.observation_id +
                    ' · v' +
                    item.observation_version +
                    ' · 点位 ' +
                    item.point_id
                  "
                />
              </ElSelect>
              <ReviewSourcePane
                class="ct-ui mt-3"
                v-if="source && state.csrf"
                :key="
                  [
                    scope,
                    review.review_id,
                    review.version,
                    source.observation_id,
                    source.observation_version
                  ].join(':')
                "
                :project="project"
                :review="review"
                :source="source"
                :csrf="state.csrf"
                :writable="editable && own && review.state === 'in_review'"
                :current="!historical"
                @adopt-visual="appendVisualReference"
                @denied="deny"
                @readable="readable = $event"
                @candidate="activeCandidate = $event"
              />
            </ElCard>
            <div v-if="decision || !historical" class="min-w-0 space-y-3">
              <ElCard v-if="decision" class="art-card-xs">
                <h3 class="mb-3 font-semibold">
                  已保存的专业意见 · {{ reviewStateNames[decision.outcome] }}
                </h3>
                <p>{{ decision.opinion }}</p>
                <p>理由：{{ decision.reason }}</p>
                <p>签认版本 v{{ decision.version }} · {{ decision.created_at }}</p>
                <ul>
                  <li v-for="m in decision.missing" :key="m.point_id">
                    {{ m.point_id }} · {{ m.requirement }}
                  </li>
                </ul>
              </ElCard>
              <ElCard v-if="!historical" class="art-card-xs decision">
                <template #header><h2 class="font-semibold">复核操作</h2></template>
                <p v-if="oldVersion">
                  本次输入基于 v{{ oldVersion }}，当前为 v{{ review.version }}。
                  <ElButton native-type="button" :disabled="pending" @click="acknowledgeVersion">
                    核对后保留输入
                  </ElButton>
                </p>
                <ElButton
                  v-if="uncertain"
                  native-type="button"
                  :disabled="pending"
                  @click="commandRetry && execute(commandRetry.action, true)"
                >
                  核对上次提交
                </ElButton>
                <ElForm label-position="top" :disabled="!editable || !!oldVersion" @submit.prevent>
                  <ElFormItem label="操作理由">
                    <ElInput type="textarea" :rows="3" v-model="form.reason" maxlength="2000" />
                  </ElFormItem>
                  <ElButton
                    v-if="own && review.state === 'assigned'"
                    native-type="button"
                    type="primary"
                    @click="execute('accept')"
                  >
                    受理这项复核
                  </ElButton>
                  <template v-if="own && review.state === 'in_review'">
                    <ElFormItem label="专业意见或纠正后的描述">
                      <ElInput type="textarea" :rows="3" v-model="form.opinion" maxlength="2000" />
                    </ElFormItem>
                    <ElFormItem label="决定">
                      <ElSelect v-model="form.outcome">
                        <ElOption value="confirmed" label="采纳" />
                        <ElOption
                          v-if="review.kind === 'inspection'"
                          value="corrected"
                          label="纠正描述"
                        />
                        <ElOption value="false_positive" label="驳回为误报" />
                      </ElSelect>
                    </ElFormItem>
                    <fieldset v-if="review.kind === 'inspection' && source">
                      <legend>核对点位是否已按计划巡查</legend>
                      <ElButton
                        native-type="button"
                        v-if="!coverage[source.point_id]"
                        :disabled="!readable"
                        @click="coverage[source.point_id] = { coverage: 'covered', basis: '' }"
                      >
                        记录点位覆盖
                      </ElButton>
                      <template v-else>
                        <ElFormItem label="覆盖情况">
                          <ElSelect v-model="coverage[source.point_id]!.coverage">
                            <ElOption value="covered" label="要求范围已完成" />
                            <ElOption value="limited" label="部分范围无法检查" />
                          </ElSelect>
                        </ElFormItem>
                        <ElFormItem label="核对依据">
                          <ElInput
                            type="textarea"
                            :rows="3"
                            v-model="coverage[source.point_id]!.basis"
                            maxlength="2000"
                          />
                        </ElFormItem>
                        <ElButton native-type="button" @click="delete coverage[source.point_id]">
                          取消本项核对
                        </ElButton>
                      </template>
                    </fieldset>
                    <ElButton
                      v-if="!risk"
                      native-type="button"
                      :disabled="!readable"
                      @click="addRisk"
                    >
                      为当前观察添加人工风险意见
                    </ElButton>
                    <section v-else aria-label="人工风险意见">
                      <p>
                        观察 {{ risk.observation_id }} · v{{ risk.observation_version }}
                        <span v-if="risk.candidate_id">· 疑点编号 {{ risk.candidate_id }}</span>
                      </p>
                      <ElFormItem label="人工判断">
                        <ElSelect v-model="risk.assessment">
                          <ElOption value="undetermined" :label="assessmentLabels.undetermined" />
                          <ElOption value="needs_retest" :label="assessmentLabels.needs_retest" />
                          <ElOption
                            value="confirmed_issue"
                            :label="assessmentLabels.confirmed_issue"
                          />
                          <ElOption
                            value="false_positive"
                            :label="assessmentLabels.false_positive"
                          />
                        </ElSelect>
                      </ElFormItem>
                      <ElFormItem label="人工风险意见">
                        <ElInput
                          type="textarea"
                          :rows="3"
                          v-model="risk.risk_opinion"
                          maxlength="2000"
                        />
                      </ElFormItem>
                      <ElFormItem label="专业依据">
                        <ElInput type="textarea" :rows="3" v-model="risk.basis" maxlength="2000" />
                      </ElFormItem>
                      <ElFormItem label="人工变化描述（可选）">
                        <ElInput
                          type="textarea"
                          :rows="3"
                          v-model="risk.change_description"
                          maxlength="2000"
                        />
                      </ElFormItem>
                      <ElButton native-type="button" @click="risk = null">
                        移除此条未签风险意见
                      </ElButton>
                    </section>
                    <ElButton
                      native-type="button"
                      :disabled="!readable"
                      type="primary"
                      @click="execute('decisions')"
                    >
                      签认并保存意见
                    </ElButton>
                    <template v-if="review.kind === 'inspection'">
                      <ElFormItem label="补拍点位">
                        <ElSelect v-model="form.point">
                          <ElOption value="" label="选择点位" />
                          <ElOption
                            v-for="p in [...new Set(sources.map((s) => s.point_id))]"
                            :key="p"
                            :value="p"
                            :label="p"
                          />
                        </ElSelect>
                      </ElFormItem>
                      <ElFormItem label="具体补证要求">
                        <ElInput v-model="form.requirement" maxlength="400" />
                      </ElFormItem>
                      <ElButton
                        native-type="button"
                        :disabled="!readable"
                        @click="execute('request-evidence')"
                      >
                        退回补证
                      </ElButton>
                    </template>
                  </template>
                  <ElButton
                    v-if="['confirmed', 'corrected', 'false_positive'].includes(review.state)"
                    native-type="button"
                    @click="execute('disputes')"
                  >
                    登记异议
                  </ElButton>
                  <template v-if="manager && review.state === 'disputed'">
                    <ElFormItem label="第二位专家的账号编号">
                      <ElInput v-model="form.expert" />
                    </ElFormItem>
                    <ElFormItem label="专业范围">
                      <ElInput v-model="form.professionalScope" maxlength="128" />
                    </ElFormItem>
                    <ElFormItem label="任命截止时间">
                      <ElInput v-model="form.until" type="datetime-local" />
                    </ElFormItem>
                    <ElButton
                      native-type="button"
                      type="primary"
                      @click="execute('second-opinion')"
                    >
                      请第二位专家复核
                    </ElButton>
                  </template>
                </ElForm>
              </ElCard>
            </div>
          </div>
        </template>
      </template>
    </template>
  </section>
</template>
<style scoped>
.reviews {
  min-width: 0;
  overflow-wrap: anywhere;
}
.review-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  gap: 12px;
}
.review-summary dt {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.review-summary dd {
  margin: 3px 0 6px;
}
.review-workspace {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(320px, 2fr);
  gap: 16px;
  align-items: start;
}
.review-workspace.evidence-only {
  grid-template-columns: minmax(0, 1fr);
}
.evidence-card {
  min-width: 0;
  container-type: inline-size;
}
@container (max-width: 700px) {
  .evidence-card :deep(.evidence-grid) {
    grid-template-columns: minmax(0, 1fr);
  }
}
.decision :deep(.el-form-item) {
  margin-bottom: 14px;
}
.decision :deep(.el-form-item__label) {
  line-height: 1.5;
}
.decision .el-form {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}
.decision fieldset {
  min-width: 0;
  border: 0;
  padding: 0;
}
.decision .el-button {
  align-self: flex-start;
  margin-left: 0;
}
@media (max-width: 1050px) {
  .review-workspace {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
