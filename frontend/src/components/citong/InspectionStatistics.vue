<script setup lang="ts">
import { computed, ref, onBeforeUnmount } from 'vue'
import FollowupStatistics from './FollowupStatistics.vue'
import {
  readInspectionStatistics,
  reasons,
  reviewStates,
} from '../../services/inspection-statistics.ts'
import { createLatestResource } from '../../domain/async-resource.ts'
import { failureFeedback } from '../../services/transport.ts'
const props = defineProps<{ project: string }>()
const open = ref(false),
  filter = ref<
    'included' | 'excluded' | 'covered' | 'submitted' | 'unassessed' | 'overdue' | 'all'
  >('all')
const pendingOnly = ref(true)
const day = (offset: number) =>
  new Date(Date.now() + (8 + offset * 24) * 3600000).toISOString().slice(0, 10)
const start = ref(day(-29)),
  end = ref(day(1))
const stats = createLatestResource<Awaited<ReturnType<typeof readInspectionStatistics>>>()
const pointRows = computed(
  () =>
    stats.state.data?.rows.filter((row) => {
      switch (filter.value) {
        case 'included':
          return row.included
        case 'excluded':
          return !row.included
        case 'covered':
          return row.included && row.covered === true
        case 'submitted':
          return row.included && row.submitted
        case 'unassessed':
          return row.included && row.covered === null
        case 'overdue':
          return row.overdueUnsubmitted
        default:
          return true
      }
    }) ?? [],
)
const time = (v: string) =>
  new Date(v).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
function load() {
  stats.cancel(true)
  filter.value = 'all'
  pendingOnly.value = true
  return stats.load((s) => readInspectionStatistics(props.project, start.value, end.value, s))
}
function toggle() {
  open.value = !open.value
  if (open.value) void load()
  else stats.cancel(true)
}
onBeforeUnmount(() => stats.dispose())
</script>
<template>
  <section class="coverage-panel" aria-label="巡查统计">
    <button type="button" :aria-expanded="open" @click="toggle">
      {{ open ? '关闭巡查统计' : '巡查统计' }}
    </button>
    <template v-if="open"
      ><h3>计划点位的巡查进度</h3>
      <form @submit.prevent="load">
        <label>到期日期从<input type="date" v-model="start" required /></label>
        <label>结束日（不含）<input type="date" v-model="end" required /></label
        ><button :disabled="!start || !end || start >= end || stats.state.pending">查看统计</button>
      </form>
      <p v-if="stats.state.pending" role="status">正在读取统计…</p>
      <p v-if="stats.state.error" role="alert">{{ failureFeedback(stats.state.error).message }}</p>
      <template v-if="stats.state.data">
        <p>
          北京时间 {{ time(stats.state.data.start) }} 至
          {{ time(stats.state.data.end) }} 前，统计截至 {{ time(stats.state.data.asOf) }}。
        </p>
        <p v-if="stats.state.data.projectExcluded">此项目已从正式统计中排除。</p>
        <div class="coverage-bars">
          <button @click="filter = 'included'">
            到期计划点位 {{ stats.state.data.denominator }}
          </button>
          <button @click="filter = 'submitted'">
            已提交 {{ stats.state.data.submitted }} / {{ stats.state.data.denominator }}
          </button>
          <button @click="filter = 'covered'">
            已确认完成巡查 {{ stats.state.data.confirmed }}
          </button>
          <button @click="filter = 'unassessed'">待核实巡查范围 {{ stats.state.data.unassessed }}</button>
          <button v-if="stats.state.data.reviews" @click="filter = 'overdue'">
            逾期未提交 {{ stats.state.data.rows.filter((r) => r.overdueUnsubmitted).length }} /
            {{ stats.state.data.denominator }}
          </button>
        </div>
        <p>
          计划点位巡查覆盖率
          {{
            stats.state.data.numerator === null
              ? '暂无可核定比例'
              : Math.round((100 * stats.state.data.numerator) / stats.state.data.denominator) + '%'
          }}
          <button @click="filter = 'excluded'">排除演示点位 {{ stats.state.data.excluded }}</button>
        </p>
        <progress
          v-if="stats.state.data.numerator !== null"
          :max="stats.state.data.denominator"
          :value="stats.state.data.numerator"
          aria-label="计划点位巡查覆盖率"
        />
        <ul>
          <li v-for="r in pointRows" :key="r.plan + r.planVersion + r.point">
            <RouterLink
              :to="{
                name: 'inspection-detail',
                params: { projectId: project, inspectionId: r.execution },
              }"
              >{{ r.planName }} · {{ r.pointName }}</RouterLink
            >
            · {{ reasons[r.reason] || r.reason }} · 到期 {{ time(r.due) }}
          </li>
        </ul>
        <p v-if="!stats.state.data.rows.length">所选时段暂无可统计的计划点位。可调整日期再查看。</p>
        <p v-else-if="!pointRows.length">当前筛选没有点位。</p>
        <section v-if="stats.state.data.reviews">
          <h4>所选时段的巡查复核记录</h4>
          <button :aria-pressed="pendingOnly" @click="pendingOnly = true">
            待复核 {{ stats.state.data.reviews.pending }} /
            {{ stats.state.data.reviews.rows.length }}
          </button>
          <button :aria-pressed="!pendingOnly" @click="pendingOnly = false">全部复核记录</button>
          <ul>
            <li
              v-for="r in stats.state.data.reviews.rows.filter((r) => !pendingOnly || r.pending)"
              :key="r.review"
            >
              <RouterLink
                :to="{
                  name: 'review-version',
                  params: { projectId: project, reviewId: r.review, version: r.version },
                }"
              >
                {{ reviewStates[r.state] }} · {{ r.review }} · v{{ r.version }}
              </RouterLink>
            </li>
          </ul>
        </section>
        <details>
          <summary>统计方法和数据版本</summary>
          <p>
            按计划确定时的版本和观察点计数。多次提交取最近一次。有有效的复核意见和对应证据，才计入已确认完成的点位。
          </p>
          <code>{{ stats.state.data.queryVersion }} · {{ stats.state.data.digest }}</code>
        </details>
        <FollowupStatistics
          :key="stats.state.data.digest"
          :project="project"
          :start="stats.state.data.start"
          :end="stats.state.data.end"
        />
      </template>
    </template>
  </section>
</template>
<style scoped>
.coverage-panel {
  display: grid;
  gap: 0.6rem;
}
.coverage-panel form,
.coverage-bars {
  display: flex;
  gap: 0.7rem;
  flex-wrap: wrap;
}
.coverage-panel label {
  display: grid;
}
.coverage-panel button {
  justify-self: start;
}
.coverage-panel code {
  overflow-wrap: anywhere;
}
</style>
