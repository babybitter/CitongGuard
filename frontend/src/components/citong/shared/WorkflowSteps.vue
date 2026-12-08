<script setup lang="ts">
import type { RunSnapshot } from '../../../domain/run-monitor.ts'
import StatusTag from './StatusTag.vue'
defineProps<{ run: RunSnapshot | null; pending?: boolean; errorMessage?: string }>()
defineEmits<{ refresh: []; stopReading: [] }>()
const labels = {
  queued: '等待执行',
  running: '正在执行',
  delayed: '执行延迟',
  awaiting_human: '等待人工处理',
  cancel_requested: '取消请求待确认',
  succeeded: '自动处理已完成',
  failed: '处理失败',
  cancelled: '后台已取消',
}
</script>
<template>
  <section class="ct-workflow" aria-label="任务进度" :aria-busy="pending">
    <div role="status" aria-live="polite">
      <p v-if="!run">点击下方按钮查看任务进度。</p>
      <template v-else
        ><StatusTag
          :label="labels[run.status]"
          :tone="
            run.status === 'failed'
              ? 'error'
              : run.status === 'succeeded'
                ? 'information'
                : 'pending'
          "
        />
        <p>运行编号：{{ run.run_id }}</p>
        <p>状态版本：{{ run.version }} · 读取时间：{{ run.evaluated_at }}</p>
        <p>
          {{
            run.progress === null ? '进度未知，以实际状态为准。' : `处理进度：${run.progress}%`
          }}
        </p>
        <p v-if="run.status === 'succeeded'">自动处理结束不代表专业意见已形成或复核已通过。</p>
      </template>
      <p v-if="errorMessage" class="ct-workflow__error">{{ errorMessage }}</p>
    </div>
    <div class="ct-button-row">
      <button type="button" :disabled="pending" @click="$emit('refresh')">重新查询状态</button
      ><button v-if="pending" type="button" @click="$emit('stopReading')">停止查询进度</button>
    </div>
    <p class="ct-workflow__hint">停止查询后，任务仍会继续运行。</p>
  </section>
</template>
<style scoped>
.ct-workflow {
  overflow-wrap: anywhere;
}
p {
  font-size: 14px;
  color: var(--ct-muted);
  margin: 10px 0;
}
.ct-workflow__error {
  color: var(--ct-error);
}
.ct-workflow__hint {
  font-size: 13px;
}
</style>
