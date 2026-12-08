<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import type { TreeInstance } from 'element-plus'
import { useRoute, useRouter } from 'vue-router'
import { registerNavigationGuard } from '../../domain/navigation-guard.ts'
import {
  Building2,
  MapPin,
  Plus,
  History,
  ArrowLeft,
  FileText,
} from '@lucide/vue'
import { workspace } from '../../state/workspace.ts'
import { assetApi, kindLabels, statusLabels, allowedChildren } from '../../services/assets.ts'
import type {
  Asset,
  AssetCommand,
  AssetImport,
  CreateAsset,
  ReviseAsset,
  ImportAssets,
} from '../../services/assets.ts'
import { ApiFailure, failureFeedback } from '../../services/transport.ts'
import { createArchiveController, archiveScopeKey } from '../../domain/archive.ts'
import type { ArchiveScope } from '../../domain/archive.ts'
import { createSubmitController } from '../../domain/submit-intent.ts'
import { createAssetPayload, reviseAssetPayload } from '../../domain/archive-forms.ts'
import type { AssetForm } from '../../domain/archive-forms.ts'
import CapabilityState from '../../components/citong/shared/CapabilityState.vue'
import StatusTag from '../../components/citong/shared/StatusTag.vue'
import ArchiveTable from '../../components/citong/assets/ArchiveTable.vue'
import AssetEditor from '../../components/citong/assets/AssetEditor.vue'
import AssetImportForm from '../../components/citong/assets/AssetImportForm.vue'
import { canReadIssues } from '../../domain/project-menus'
import SpatialDirectory from '../../components/citong/assets/SpatialDirectory.vue'
import { extensions } from '../../domain/optional-extensions.ts'
import ArchiveSpatialReference from '../../components/citong/assets/ArchiveSpatialReference.vue'

const route = useRoute()
const router = useRouter()
const scope = computed<ArchiveScope | null>(() => {
  const state = workspace.state
  if (
    state.sessionState !== 'authenticated' ||
    state.context !== 'ready' ||
    !state.account ||
    !state.capabilities
  )
    return null
  return {
    accountId: state.account.id,
    actorId: state.account.actor_subject_id,
    projectId: state.capabilities.project.id,
    authorizationVersion: state.capabilities.authorization_version,
  }
})
const scopeKey = computed(() => (scope.value ? archiveScopeKey(scope.value) : ''))
const controller = createArchiveController(assetApi, (error) => {
  clearEditor()
  if (error.status === 401) {
    workspace.invalidateSession()
    void router.replace({
      name: 'login',
      query: { returnToKey: 'assets', projectId: String(route.params.projectId) },
    })
  }
})
const data = computed(() => controller.state.data)
const selected = computed(() => data.value?.selected ?? null)
interface DirectoryNode {
  id: string
  label: string
  children: DirectoryNode[]
}
const directory = ref<TreeInstance>()
async function openNode(node: DirectoryNode) {
  await navigate(node.id === 'root' ? undefined : node.id)
  directory.value?.setCurrentKey(selected.value?.asset_id ?? 'root')
}
const tree = computed<DirectoryNode[]>(() => {
  const bundle = data.value
  if (!bundle) return []
  const roots = new Map<string, DirectoryNode>()
  const makeNode = (asset: Asset): DirectoryNode => ({
    id: asset.asset_id,
    label: asset.name,
    children: []
  })
  for (const site of bundle.roots.items) roots.set(site.asset_id, makeNode(site))
  if (bundle.selected) {
    const path = [...bundle.ancestors, bundle.selected]
    const first = path[0]!
    let node = roots.get(first.asset_id) ?? makeNode(first)
    roots.set(first.asset_id, node)
    for (const asset of path.slice(1)) {
      const child = makeNode(asset)
      node.children.push(child)
      node = child
    }
    node.children = (bundle.children?.items ?? []).map(makeNode)
  }
  return [{ id: 'root', label: '全部古建筑', children: [...roots.values()] }]
})
const submission = shallowRef(createSubmitController<AssetCommand | AssetImport>(undefined, 262144))
const submitState = computed(() => submission.value.state)
const locked = computed(() =>
  ['uncertain', 'conflict', 'submitting'].includes(submitState.value.status),
)
const canWrite = computed(
  () =>
    !!data.value?.canMaintain &&
    !data.value.historical &&
    ['ready', 'empty'].includes(controller.state.status) &&
    !controller.state.pending &&
    !workspace.state.revalidating &&
    !locked.value,
)
const canCreateBelow = computed(
  () =>
    !selected.value ||
    (allowedChildren[selected.value.kind].length > 0 &&
      !['inactive', 'archived'].includes(selected.value.status)),
)
const panel = ref<'create' | 'edit' | 'import' | null>(null)
const panelKey = ref(0)
const formAsset = shallowRef<Asset | null>(null)
const formParent = shallowRef<Asset | null>(null)
const initialStatus = ref<'inactive' | undefined>()
const editorPending = ref(false)
const notice = ref('')
const error = shallowRef<unknown>(null)
const tab = ref<'detail' | 'history'>('detail')
const editorHeading = ref<HTMLElement>()
let editorRequest: AbortController | null = null
type Write =
  | { kind: 'create'; input: CreateAsset }
  | { kind: 'edit'; target: string; input: ReviseAsset }
  | { kind: 'import'; input: ImportAssets }
let pendingWrite: Write | null = null
const feedback = computed(() => (error.value ? failureFeedback(error.value) : null))
const resourceFeedback = computed(() =>
  controller.state.error ? failureFeedback(controller.state.error) : null,
)
const serverFields = computed(() => (error.value instanceof ApiFailure ? error.value.fields : []))
const imported = computed(() =>
  submitState.value.result && 'rows' in submitState.value.result ? submitState.value.result : null,
)
const statusTone = (status: Asset['status']) =>
  status === 'draft' ? 'pending' : status === 'active' ? 'information' : 'neutral'
function clearEditor() {
  editorRequest?.abort()
  editorRequest = null
  submission.value.dispose()
  submission.value = createSubmitController<AssetCommand | AssetImport>(undefined, 262144)
  panel.value = null
  pendingWrite = null
  formAsset.value = null
  formParent.value = null
  editorPending.value = false
  error.value = null
}
watch(
  () => [scopeKey.value, route.params.assetId, route.params.version] as const,
  () => {
    clearEditor()
    tab.value = 'detail'
    notice.value = ''
    const current = scope.value
    if (!current) {
      controller.clear()
      return
    }
    if (!workspace.state.capabilities?.navigation_keys.includes('assets')) {
      controller.clear()
      controller.state.status = 'denied'
      return
    }
    void controller.open(
      current,
      typeof route.params.assetId === 'string' ? route.params.assetId : undefined,
      typeof route.params.version === 'string' ? route.params.version : undefined,
    )
  },
  { immediate: true, flush: 'sync' },
)
watch(
  () => data.value?.canMaintain,
  (allowed) => {
    if (allowed === false) clearEditor()
  },
)
function destination(assetId?: string, version?: string) {
  return {
    name: version ? 'asset-version' : assetId ? 'asset-detail' : 'project-assets',
    params: {
      projectId: scope.value?.projectId ?? String(route.params.projectId),
      ...(assetId ? { assetId } : {}),
      ...(version ? { version } : {}),
    },
  }
}
async function navigate(assetId?: string, version?: string) {
  await router.push(destination(assetId, version))
}
function guardNavigation() {
  if (!scope.value) return true
  if (locked.value) {
    notice.value = '请先核对上次提交的结果，再离开档案。'
    return false
  }
  return !panel.value || window.confirm('当前填写尚未保存。确定离开并舍弃填写内容吗？')
}
const unregisterGuard = registerNavigationGuard(
  guardNavigation,
  () => !!panel.value || locked.value,
)
onBeforeUnmount(() => {
  unregisterGuard()
  clearEditor()
  controller.dispose()
})
async function showEditor(kind: 'create' | 'edit' | 'import', inactive = false) {
  if (!canWrite.value || (kind !== 'edit' && !canCreateBelow.value) || !scope.value) return
  clearEditor()
  notice.value = ''
  const current = scope.value
  const key = scopeKey.value
  const asset = selected.value
  const request = new AbortController()
  editorRequest = request
  editorPending.value = true
  try {
    const parent =
      kind === 'edit' && asset?.parent_id
        ? await assetApi.detail(current.projectId, asset.parent_id, undefined, request.signal)
        : kind === 'edit'
          ? null
          : asset
    if (key !== scopeKey.value || request.signal.aborted || !canWrite.value) return
    formParent.value = parent
    formAsset.value = kind === 'edit' ? asset : null
    initialStatus.value = inactive ? 'inactive' : undefined
    panelKey.value++
    panel.value = kind
    await Promise.resolve()
    editorHeading.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  } catch (failure) {
    error.value = failure
    controller.handleFailure(failure)
  } finally {
    if (key === scopeKey.value) editorPending.value = false
  }
}
async function send(write: Write, retry = false) {
  const current = scope.value
  if (!current || workspace.state.revalidating || (!retry && !canWrite.value)) return
  const own = scopeKey.value
  const submitter = submission.value
  error.value = null
  notice.value = ''
  try {
    if (!retry) {
      const size = new TextEncoder().encode(JSON.stringify(write.input)).length
      if (size > (write.kind === 'import' ? 262144 : 16384)) {
        notice.value = '填写内容较多，请精简说明或减少本批行数后再提交。'
        return
      }
      submitter.prepare(
        `${own}:${write.kind}:${write.kind === 'edit' ? write.target : 'collection'}`,
        write.input,
      )
      pendingWrite = write
    }
    const result = await submitter.submit((intent, signal) => {
      const input = JSON.parse(intent.body)
      const csrf = workspace.state.csrf
      return write.kind === 'create'
        ? assetApi.create(current.projectId, input, csrf, intent.key, signal)
        : write.kind === 'edit'
          ? assetApi.revise(current.projectId, write.target, input, csrf, intent.key, signal)
          : assetApi.import(current.projectId, input, csrf, intent.key, signal)
    })
    if (own !== scopeKey.value || submitter !== submission.value) return
    if ('rows' in result) {
      notice.value = '本批结果已确认，请查看每行的处理结果。'
      return
    }
    clearEditor()
    notice.value = '档案已保存，旧版本继续保留。'
    if (route.params.assetId === result.result.asset_id && !route.params.version)
      await controller.refresh()
    else await navigate(result.result.asset_id)
  } catch (failure) {
    if (own !== scopeKey.value || submitter !== submission.value) return
    error.value = failure
    controller.handleFailure(failure)
  }
}
function submitForm(form: AssetForm) {
  if (panel.value === 'edit' && formAsset.value)
    void send({
      kind: 'edit',
      target: formAsset.value.asset_id,
      input: reviseAssetPayload(form, formParent.value, formAsset.value.version),
    })
  else void send({ kind: 'create', input: createAssetPayload(form, formParent.value) })
}
async function reconcile() {
  if (
    !scope.value ||
    !pendingWrite ||
    submitState.value.status !== 'conflict' ||
    (error.value instanceof ApiFailure && error.value.code === 'ASSET_IDEMPOTENCY_CONFLICT')
  )
    return
  const current = scope.value
  const own = scopeKey.value
  const request = new AbortController()
  editorRequest?.abort()
  editorRequest = request
  editorPending.value = true
  try {
    const page = await assetApi.list(current.projectId, { kind: 'site' }, request.signal)
    if (!page.can_maintain) throw new ApiFailure(403)
    const fresh =
      pendingWrite.kind === 'edit'
        ? await assetApi.detail(current.projectId, pendingWrite.target, undefined, request.signal)
        : null
    const parent = fresh?.parent_id
      ? await assetApi.detail(current.projectId, fresh.parent_id, undefined, request.signal)
      : formParent.value
        ? await assetApi.detail(
            current.projectId,
            formParent.value.asset_id,
            undefined,
            request.signal,
          )
        : null
    if (own !== scopeKey.value || request.signal.aborted) return
    submission.value.resetAfterReconcile()
    pendingWrite = null
    if (fresh) {
      formAsset.value = fresh
      panelKey.value++
    }
    formParent.value = parent
    error.value = null
    notice.value = fresh
      ? '已读取最新版本，请重新填写并确认修改。'
      : '已核对当前目录，请更正编码或所属对象后重新提交。'
  } catch (failure) {
    if (own === scopeKey.value) {
      error.value = failure
      controller.handleFailure(failure)
    }
  } finally {
    if (own === scopeKey.value) editorPending.value = false
  }
}
async function closeEditor() {
  if (locked.value) {
    notice.value = '上次提交的结果还未确认，请先核对。'
    return
  }
  clearEditor()
  await controller.refresh()
}
async function history() {
  tab.value = 'history'
  await controller.loadHistory()
}
</script>

<template>
  <div class="ct-archives">
    <header class="ct-archive-heading">
      <div>
        <h1 class="text-xl font-semibold">{{ route.meta.title }}</h1>
        <p>从目录中选择古建筑，查看所属建筑、构件和观察点的位置、照片拍摄要求及历史记录。</p>
      </div>
      <div v-if="data && !panel" class="ct-button-row">
        <ElButton v-if="canWrite && canCreateBelow" @click="showEditor('import')">批量建档</ElButton>
        <ElButton v-if="canWrite && canCreateBelow" type="primary" @click="showEditor('create')">
          <Plus :size="16" class="mr-1" />{{ selected ? '新增下级档案' : '建立古建筑档案' }}
        </ElButton>
      </div>
    </header>
    <p v-if="notice" class="ct-archive-notice" role="status">{{ notice }}</p>
    <CapabilityState
      v-if="!data"
      :state="controller.state.status"
      :message="resourceFeedback?.message"
      :request-id="resourceFeedback?.requestId"
      :retryable="!!scope"
      :pending="controller.state.pending"
      @retry="
        controller.open(
          scope!,
          typeof route.params.assetId === 'string' ? route.params.assetId : undefined,
          typeof route.params.version === 'string' ? route.params.version : undefined,
        )
      "
    />
    <template v-else>
      <div v-if="controller.state.status === 'stale'" class="ct-archive-warning" role="alert">
        {{ resourceFeedback?.message || '内容正在更新，请稍候再操作。' }}
        <button v-if="!controller.state.pending" type="button" @click="controller.refresh()">
          刷新档案
        </button>
      </div>
      <div class="ct-archive-layout">
        <aside aria-label="古建筑档案目录">
          <ElCard class="art-card-xs">
            <template #header><h2 class="text-base font-semibold">档案目录</h2></template>
            <ElTree ref="directory" :data="tree" node-key="id" highlight-current default-expand-all
              :current-node-key="selected?.asset_id ?? 'root'" :expand-on-click-node="false"
              @node-click="openNode">
              <template #default="{ data: node }"><span class="truncate" :title="node.label">{{ node.label }}</span></template>
            </ElTree>
            <ElButton v-if="data.roots.next_cursor" link type="primary" :loading="controller.state.pending"
              class="mt-3" @click="controller.more('roots')">加载更多古建筑</ElButton>
          </ElCard>
        </aside>
        <main class="ct-archive-main">
          <nav v-if="selected" class="mb-3" aria-label="档案位置">
            <ElBreadcrumb separator="/">
              <ElBreadcrumbItem :to="destination()">全部古建筑</ElBreadcrumbItem>
              <ElBreadcrumbItem v-for="asset in [...data.ancestors, selected]" :key="asset.asset_id" :to="destination(asset.asset_id)">
                {{ asset.name }}
              </ElBreadcrumbItem>
            </ElBreadcrumb>
          </nav>
          <section v-if="panel" ref="editorHeading" class="ct-ui art-card p-5">
            <div v-if="feedback" class="ct-archive-error" role="alert">
              <p>{{ feedback.message }}</p>
              <p v-if="feedback.requestId" class="ct-meta">请求编号：{{ feedback.requestId }}</p>
            </div>
            <div v-if="submitState.status === 'uncertain'" class="ct-archive-warning">
              <p>结果尚未确认。请保留本次填写，重试将继续确认同一次提交。</p>
              <button
                type="button"
                :disabled="workspace.state.revalidating"
                @click="pendingWrite && send(pendingWrite, true)"
              >
                核对上次提交
              </button>
            </div>
            <div v-if="submitState.status === 'conflict'" class="ct-archive-warning">
              <p>请核对当前档案后，再确认新的修改。未确认前不会重复创建。</p>
              <button
                v-if="!(error instanceof ApiFailure && error.code === 'ASSET_IDEMPOTENCY_CONFLICT')"
                type="button"
                :disabled="editorPending"
                @click="reconcile"
              >
                读取最新内容并继续修改
              </button>
              <p v-else>请保留请求编号并联系项目管理员核对本次提交。</p>
            </div>
            <AssetImportForm
              v-if="panel === 'import'"
              :key="panelKey"
              :parent="formParent"
              :pending="submitState.status === 'submitting'"
              :locked="locked || workspace.state.revalidating || editorPending"
              :result="imported"
              @submit="send({ kind: 'import', input: $event })"
              @cancel="closeEditor"
            />
            <AssetEditor
              v-else
              :key="panelKey"
              :asset="formAsset"
              :parent="formParent"
              :initial-status="initialStatus"
              :pending="submitState.status === 'submitting'"
              :locked="locked || workspace.state.revalidating || editorPending"
              :server-fields="serverFields"
              :server-message="feedback?.message"
              @submit="submitForm"
              @cancel="closeEditor"
            />
          </section>
          <template v-else-if="selected">
            <section class="ct-ui art-card p-5 mb-4">
              <div class="ct-detail-title">
                <div class="ct-detail-symbol">
                  <MapPin
                    v-if="selected.kind === 'point'"
                    :size="28"
                    aria-hidden="true"
                  /><Building2 v-else :size="28" aria-hidden="true" />
                </div>
                <div class="ct-detail-title-body">
                  <p class="ct-meta">{{ kindLabels[selected.kind] }} · {{ selected.code }}</p>
                  <h2>{{ selected.name }}</h2>
                  <div class="ct-detail-tags">
                    <StatusTag
                      :label="statusLabels[selected.status]"
                      :tone="statusTone(selected.status)"
                    /><span>版本 {{ selected.version }}</span
                    ><span v-if="data.historical">历史版本（只读）</span>
                  </div>
                </div>
                <div v-if="canWrite" class="ct-button-row">
                  <button type="button" :disabled="editorPending" @click="showEditor('edit')">
                    编辑档案</button
                  ><button
                    v-if="!['inactive', 'archived'].includes(selected.status)"
                    type="button"
                    :disabled="editorPending"
                    @click="showEditor('edit', true)"
                  >
                    停用
                  </button>
                </div>
              </div>
              <p v-if="data.historical" class="ct-archive-notice">
                正在查看已保存的历史版本。当前位置与复拍要求按当时记录展示。<button
                  type="button"
                  @click="navigate(selected.asset_id)"
                >
                  返回当前档案
                </button>
              </p>
              <p
                v-else-if="['inactive', 'archived'].includes(selected.status)"
                class="ct-archive-warning"
              >
                此档案已停用或归档，不能继续在其下新增对象。旧版本与原关联仍可查阅。
              </p>
              <p v-if="!data.canMaintain" class="ct-readonly">当前为只读访问，可查看获准内容。</p>
              <ArchiveSpatialReference
                v-if="
                  extensions.spatial && scope && tab === 'detail' && !workspace.state.revalidating
                "
                :key="scopeKey + selected.asset_id + selected.version"
                :project="scope.projectId"
                :asset="selected.asset_id"
                :version="selected.version"
              />
              <div class="ct-detail-tabs" role="tablist" aria-label="档案内容">
                <button
                  type="button"
                  role="tab"
                  :aria-selected="tab === 'detail'"
                  @click="tab = 'detail'"
                >
                  <FileText :size="16" aria-hidden="true" />档案详情</button
                ><button
                  type="button"
                  role="tab"
                  :aria-selected="tab === 'history'"
                  @click="history"
                >
                  <History :size="16" aria-hidden="true" />历史记录
                </button>
              </div>
              <dl v-if="tab === 'detail'" class="ct-archive-facts">
                <div>
                  <dt>档案编号</dt>
                  <dd>{{ selected.code }}</dd>
                </div>
                <div>
                  <dt>对象类型</dt>
                  <dd>{{ kindLabels[selected.kind] }}</dd>
                </div>
                <div class="ct-fact-wide">
                  <dt>位置说明</dt>
                  <dd>{{ selected.location_description || '尚未填写位置说明' }}</dd>
                </div>
                <div class="ct-fact-wide ct-recapture">
                  <dt>复拍要求</dt>
                  <dd>{{ selected.recapture_requirements || '尚未填写复拍要求' }}</dd>
                </div>
                <div>
                  <dt>位置核验</dt>
                  <dd>
                    {{
                      { unknown: '尚未核验', draft: '待核验', confirmed: '已核实' }[
                        selected.location_verification
                      ]
                    }}
                  </dd>
                </div>
                <div>
                  <dt>资料性质</dt>
                  <dd>
                    {{
                      {
                        user_provided: '提供的资料',
                        design_fixture: '设计样例',
                        field_verified: '现场核验资料',
                      }[selected.source_kind]
                    }}
                  </dd>
                </div>
                <div class="ct-fact-wide">
                  <dt>资料来源</dt>
                  <dd>{{ selected.source_reference }}</dd>
                </div>
                <div class="ct-fact-wide">
                  <dt>本版说明</dt>
                  <dd>{{ selected.reason }}</dd>
                </div>
                <div>
                  <dt>记录时间</dt>
                  <dd>{{ new Date(selected.changed_at).toLocaleString('zh-CN') }}</dd>
                </div>
              </dl>
              <div v-else class="ct-history">
                <CapabilityState
                  v-if="!controller.history.data"
                  :state="controller.history.status"
                  :pending="controller.history.pending"
                  :retryable="true"
                  @retry="controller.loadHistory()"
                />
                <ol v-else>
                  <li v-for="version in controller.history.data.items" :key="version.version">
                    <div>
                      <strong>版本 {{ version.version }} · {{ version.name }}</strong>
                      <p>{{ version.reason }}</p>
                      <small
                        >{{ new Date(version.changed_at).toLocaleString('zh-CN') }} ·
                        {{ statusLabels[version.status] }}</small
                      >
                    </div>
                    <button type="button" @click="navigate(version.asset_id, version.version)">
                      查看此版本
                    </button>
                  </li>
                </ol>
                <button
                  v-if="controller.history.data?.next_cursor"
                  type="button"
                  :disabled="controller.history.pending"
                  @click="controller.loadHistory(true)"
                >
                  加载更早记录
                </button>
              </div>
            </section>
            <ArchiveTable v-if="data.children" title="下级档案" :rows="data.children.items"
              :pending="controller.state.pending" :more="!!data.children.next_cursor"
              :readonly="!data.canMaintain" empty-text="当前对象没有下级档案"
              @open="navigate" @more="controller.more('children')" @refresh="controller.refresh()" />
            <ElButton
              class="ct-return-button"
              @click="navigate(data.ancestors.at(-1)?.asset_id)"
            >
              <ArrowLeft :size="16" aria-hidden="true" />{{
                data.ancestors.length ? '返回所属对象' : '返回古建目录'
              }}
            </ElButton>
          </template>
          <ArchiveTable v-else title="项目古建筑" :rows="data.roots.items" :pending="controller.state.pending"
            :more="!!data.roots.next_cursor" :readonly="!data.canMaintain" empty-text="当前项目暂无古建筑档案"
            @open="navigate" @more="controller.more('roots')" @refresh="controller.refresh()" >
            <template v-if="extensions.spatial && scope && !workspace.state.revalidating" #footer>
              <SpatialDirectory class="ct-ui" :key="scopeKey" :project="scope.projectId"
                :show-issues="canReadIssues(workspace.state.capabilities)" />
            </template>
          </ArchiveTable>
        </main>
      </div>

    </template>
  </div>
</template>

<style scoped>
.ct-archive-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
}
.ct-archive-heading h1 {
  margin: 4px 0 8px;
}
.ct-archive-heading p {
  margin: 0;
  color: var(--ct-muted);
  font-size: 14px;
}
.ct-archive-layout {
  display: grid;
  grid-template-columns: clamp(200px, 21%, 270px) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.ct-archive-layout aside { min-width: 0; }
.ct-archive-layout :deep(.el-tree-node__content) { height: 34px; }
.ct-archive-layout :deep(.el-breadcrumb) { line-height: 1.8; }
.ct-archive-main {
  min-width: 0;
}
.ct-detail-title {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}
.ct-detail-symbol {
  padding: 14px;
  border-radius: 12px;
  color: var(--ct-brand);
  background: var(--el-color-primary-light-9);
  display: flex;
}
.ct-detail-title-body {
  flex: 1;
  min-width: 180px;
  overflow-wrap: anywhere;
}
.ct-detail-title h2 {
  font-size: 24px;
  margin: 4px 0 10px;
}
.ct-detail-tags {
  display: flex;
  gap: 12px;
  align-items: center;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--ct-muted);
}
.ct-meta {
  color: var(--ct-muted);
  font-size: 13px;
  margin: 0;
}
.ct-detail-tabs {
  display: flex;
  gap: 24px;
  border-bottom: 1px solid var(--ct-border);
  margin-top: 24px;
}
.ct-detail-tabs button {
  display: flex;
  gap: 7px;
  align-items: center;
  border: 0;
  border-bottom: 3px solid transparent;
  border-radius: 0;
  padding: 12px 0;
  color: var(--ct-muted);
  background: transparent;
}
.ct-detail-tabs [aria-selected='true'] {
  border-bottom-color: var(--ct-brand);
  color: var(--ct-brand);
  font-weight: 600;
}
.ct-archive-facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 22px;
  margin: 24px 0 4px;
}
.ct-archive-facts dt {
  color: var(--ct-muted);
  font-size: 13px;
  margin-bottom: 6px;
}
.ct-archive-facts dd {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.ct-fact-wide {
  grid-column: 1/-1;
}
.ct-recapture {
  padding: 16px;
  background: var(--ct-background);
  border-left: 3px solid var(--ct-accent);
  border-radius: 6px;
}
.ct-archive-notice,
.ct-archive-warning,
.ct-archive-error {
  padding: 14px 18px;
  border-radius: 8px;
  font-size: 14px;
  margin: 16px 0;
}
.ct-archive-notice {
  color: var(--ct-brand);
  background: var(--el-color-primary-light-9);
}
.ct-archive-warning {
  color: var(--ct-pending);
  background: #fff8e7;
  border: 1px solid #e6d7ae;
}
.ct-archive-error {
  color: var(--ct-error);
  background: #fef2f2;
  border: 1px solid #f0c6c6;
}
.ct-archive-notice button {
  margin-left: 12px;
}
.ct-archive-error p {
  margin: 4px 0;
}
.ct-readonly {
  color: var(--ct-muted);
  font-size: 13px;
}
.ct-return-button {
  display: flex;
  gap: 8px;
  align-items: center;
}
.ct-history ol {
  padding: 0;
  margin: 0;
  list-style: none;
}
.ct-history li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding: 20px 0;
  border-bottom: 1px solid var(--ct-border);
}
.ct-history p {
  margin: 6px 0;
  overflow-wrap: anywhere;
}
.ct-history small {
  color: var(--ct-muted);
}
.ct-history li > div {
  min-width: 0;
}
@media (max-width: 800px) {
  .ct-archive-layout, .ct-archive-facts { grid-template-columns: 1fr; }
  .ct-archive-layout aside :deep(.el-tree) { max-height: 210px; overflow: auto; }
  .ct-archive-heading, .ct-history li { flex-wrap: wrap; }
}
</style>
