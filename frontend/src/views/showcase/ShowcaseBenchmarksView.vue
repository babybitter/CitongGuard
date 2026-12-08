<template>
  <div class="space-y-4 pb-6">
    <!-- 顶部横幅 -->
    <div class="art-card-sm p-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span
            class="inline-block rounded-full bg-theme/10 px-2.5 py-0.5 text-xs font-medium text-theme"
          >
            {{ batch ? '模拟测试 · 第 ' + batch + ' 批' : '归档实验 · Benchmarks & Citations' }}
          </span>
          <h1 class="mt-2 text-2xl font-semibold text-g-900">
            实验测评与数据溯源
          </h1>
          <p class="mt-1 text-sm text-g-600">
            {{ batch ? '当前 Exp1–Exp3 展示本批模拟样本的计算结果。' : '当前 Exp1–Exp3 展示项目归档实验结果。' }} 调研与官方统计见页底。
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ElButton type="primary" @click="runBenchmarkTest">一键测试</ElButton>
          <ElButton v-if="batch" @click="showArchivedBenchmarks">查看归档结果</ElButton>
          <ElButton @click="go('/showcase/inspect')">
            <ArtSvgIcon icon="ri:scan-2-line" class="mr-1.5" />
            多模态巡检演示
          </ElButton>
          <ElButton @click="go('/showcase/rag-kb')">
            <ArtSvgIcon icon="ri:database-2-line" class="mr-1.5" />
            查阅 50 条知识库
          </ElButton>
        </div>
      </div>
    </div>

    <!-- 核心量化指标卡片 -->
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <ArtStatsCard
        icon="ri:focus-3-line"
        icon-style="bg-theme"
        :title="`${(exp1.macro_mean_f1 * 100).toFixed(2)}%`"
        :description="`Exp1 端侧像素分割宏平均 F1（${exp1.total_images} 图 ${exp1.total_eval_tasks} 任务，均耗时 ${exp1.overall_mean_latency_ms}ms）`"
      />
      <ArtStatsCard
        icon="ri:search-eye-line"
        icon-style="bg-emerald-600"
        :title="`${(exp2.rag_metrics.hybrid.recall_at_3 * 100).toFixed(1)}%`"
        :description="`Exp2 混合 RAG Recall@3（Recall@5 达 ${(exp2.rag_metrics.hybrid.recall_at_5 * 100).toFixed(0)}%，红线漏报 ${exp2.guardrail_metrics.fn} 例）`"
      />
      <ArtStatsCard
        icon="ri:shield-check-line"
        icon-style="bg-amber-600"
        :title="`${(exp3.citong_rag_metrics.compliant_no_violation_rate * 100).toFixed(1)}%`"
        :description="`Exp3 合规无红线率（规范引证率从 ${(exp3.baseline_metrics.std_citation_rate * 100).toFixed(0)}% 提升至 ${(exp3.citong_rag_metrics.std_citation_rate * 100).toFixed(0)}%）`"
      />
      <ArtStatsCard
        icon="ri:landmark-line"
        icon-style="bg-sky-600"
        title="5,300+ 处"
        description="泉州登记不可移动文物基数 · 2024 年接待游客 10,109.75 万人次"
      />
    </div>

    <!-- ECharts 可视化对比双栏 -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="art-card-sm p-5">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-base font-semibold text-g-900">
              Exp1：四类砖石典型病害像素分割对比（%）
            </h2>
            <p class="text-xs text-g-500">
              分辨率 {{ exp1.resolution }} · 比例尺 {{ exp1.scale_mm_per_px }} mm/px · 宏平均 IoU
              {{ (exp1.macro_mean_iou * 100).toFixed(2) }}%
            </p>
          </div>
          <ElTag size="small" type="success" effect="light">{{ batch ? '模拟测试' : '归档实测' }}</ElTag>
        </div>
        <ArtBarChart
          height="280px"
          :data="exp1ChartSeries"
          :x-axis-data="exp1ChartLabels"
          :show-legend="true"
          bar-width="26%"
          :colors="['#176b61', '#0284c7']"
        />
      </div>

      <div class="art-card-sm p-5">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-base font-semibold text-g-900">
              Exp2–Exp3：RAG 消融与 LLM 合规拦截跃升对比（%）
            </h2>
            <p class="text-xs text-g-500">
              对照模型：{{ exp3.model }}（{{ exp3.total_cases }} 例场景消融）
            </p>
          </div>
          <ElTag size="small" type="warning" effect="light">Baseline vs CitongGuard</ElTag>
        </div>
        <ArtBarChart
          height="280px"
          :data="exp23ChartSeries"
          :x-axis-data="exp23ChartLabels"
          :show-legend="true"
          bar-width="26%"
          :colors="['#94a3b8', '#176b61']"
        />
      </div>
    </div>

    <!-- Exp1 / Exp2 / Exp3 详细实测表格 -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="art-card-sm p-5">
        <h3 class="mb-3 text-base font-semibold text-g-900">
          Exp1 分病害端侧视觉分割精度明细（{{ exp1.total_images }} 图像 / {{ exp1.total_eval_tasks }} 任务）
        </h3>
        <ElTable :data="exp1TableRows" border stripe size="small">
          <ElTableColumn prop="label" label="病害检测任务" min-width="140" />
          <ElTableColumn prop="count" label="样本数" width="70" align="center" />
          <ElTableColumn prop="iou" label="Mean IoU" width="92" align="right" />
          <ElTableColumn prop="f1" label="Mean F1" width="92" align="right" />
          <ElTableColumn prop="latency" label="平均耗时" width="90" align="right" />
        </ElTable>
        <p class="mt-2.5 text-xs text-g-500">
          其中裂隙宽度定量测量（<code class="px-1 rounded bg-g-200">stone_crack</code>）平均绝对误差
          MAE = <strong>{{ exp1.tasks.stone_crack.width_mae_mm }} mm</strong>，最大误差
          <strong>{{ exp1.tasks.stone_crack.width_max_err_mm }} mm</strong>。
        </p>
      </div>

      <div class="art-card-sm p-5">
        <h3 class="mb-3 text-base font-semibold text-g-900">
          Exp2 知识库检索（{{ exp2.rag_queries }} 查询）与 Agent 4 红线拦截（{{ exp2.guardrail_cases }} 案例）
        </h3>
        <ElTable :data="exp23TableRows" border stripe size="small">
          <ElTableColumn prop="metric" label="评估维度" min-width="150" />
          <ElTableColumn prop="baseline" label="无 RAG / 关键词基线" width="135" align="right" />
          <ElTableColumn prop="hybrid" label="刺桐智护融合引擎" width="135" align="right" />
        </ElTable>
        <p class="mt-2.5 text-xs text-g-500">
          Exp2 红线审校器在 {{ exp2.guardrail_cases }} 例测试中取得 TP={{ exp2.guardrail_metrics.tp }}、TN={{ exp2.guardrail_metrics.tn }}、FP={{ exp2.guardrail_metrics.fp }}、FN={{ exp2.guardrail_metrics.fn }}（拦截召回率 <strong>{{ (exp2.guardrail_metrics.interception_recall * 100).toFixed(1) }}%</strong>，准确率 <strong>{{ (exp2.guardrail_metrics.accuracy * 100).toFixed(2) }}%</strong>，平均耗时 {{ exp2.guardrail_metrics.mean_latency_ms }}ms）。
        </p>
      </div>
    </div>

    <!-- 一线调研与权威数据溯源 -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="art-card-sm p-5">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-base font-semibold text-g-900">
            泉州实证预调研痛点与关切分布（n_valid = {{ survey.n_valid }}）
          </h3>
          <ElTag size="small" type="info" effect="plain">survey_pilot_summary.json</ElTag>
        </div>
        <ElTable :data="surveyPainRows" border size="small">
          <ElTableColumn prop="pain" label="核心实地痛点（Q4 加权排序）" min-width="230" />
          <ElTableColumn prop="score" label="加权得分" width="90" align="right" />
          <ElTableColumn prop="top1" label="首选票数" width="85" align="center" />
        </ElTable>
        <div class="mt-3 rounded-lg border border-g-300 bg-g-100 p-3 text-xs text-g-700 leading-relaxed">
          <div class="font-medium text-g-900 mb-1">
            受访一线实践核心顾虑与原话摘录（Q14 高频关注）：
          </div>
          <p>• 未经专业资质工程师复核直接施工造成误损（7/12 关注） · 材料配比与本地砖石差异（7/12 关注）</p>
          <p class="mt-1 italic text-g-600">
            “{{ survey.open_feedback_respondent6.replace(/\n+/g, ' ') }}”
          </p>
        </div>
      </div>

      <div class="art-card-sm p-5">
        <h3 class="mb-3 text-base font-semibold text-g-900">
          官方统计公报、法规非遗名录与学术文献溯源
        </h3>
        <div class="space-y-3 text-xs leading-relaxed text-g-700">
          <div class="rounded-lg border border-g-300 p-3">
            <div class="font-semibold text-g-900">一、官方文旅统计与全国文物普查基数</div>
            <p class="mt-1">
              • <strong>泉州市 2024 文旅公报</strong>：累计接待国内外游客 <strong>10,109.75 万人次</strong>（+16.8%），旅游总花费 <strong>1,211.40 亿元</strong>（+20.8%），泉州古城及 22 处世遗点接待 <strong>2,200.14 万人次</strong>（古城 1,590.85 万、蟳埔村 668.73 万）。
            </p>
            <p class="mt-1">
              • <strong>文物普查数据</strong>：全国三普不可移动文物 <strong>766,722 处</strong>；福建省 <strong>33,251 处</strong>；泉州市现登记超 <strong>5,300 处</strong>（含国保 44 处），四普期间已新发现 <strong>1,500 余处</strong>。
            </p>
          </div>

          <div class="rounded-lg border border-g-300 p-3">
            <div class="font-semibold text-g-900">二、保护条例、非遗与技术标准</div>
            <p class="mt-1">
              • 地方条例：《“泉州：宋元中国的世界海洋商贸中心”世界遗产保护管理条例》（<strong>2024 年 1 月 1 日</strong>起施行）。
            </p>
            <p class="mt-1">
              • 国家级非遗：<strong>闽南传统民居营造技艺</strong>（项目编号 <strong>Ⅷ-179</strong>，序号 962，含出砖入石、糖水灰、桐油灰、剪瓷雕）。
            </p>
            <p class="mt-1">
              • 行业规范：<strong>WW/T 0002-2007</strong>（病害分类）、<strong>WW/T 0007-2007</strong>（方案编写）、<strong>WW/T 0063-2015</strong>（勘察规范）、《中国文物古迹保护准则（2015 年修订）》。
            </p>
          </div>

          <div class="rounded-lg border border-g-300 p-3">
            <div class="font-semibold text-g-900">三、核心参考学术文献</div>
            <p class="mt-1">
              CrackFormer (ICCV 2021) · RAG (NeurIPS 2020) · Qwen-VL (arXiv:2308.12966) · BGE M3 (arXiv:2402.03216) · Ultralytics YOLOv8 (2023)
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useRouter } from 'vue-router'
  import ArtStatsCard from '@/components/core/cards/art-stats-card/index.vue'
  import ArtBarChart from '@/components/core/charts/art-bar-chart/index.vue'
  import type { BarDataItem } from '@/types/component/chart'
  import { computed } from 'vue'
  import { benchmarkResult, runBenchmarkTest, showArchivedBenchmarks } from '@/data/benchmarkTest'
  import surveyData from '@/data/survey_pilot_summary.json'

  defineOptions({ name: 'ShowcaseBenchmarksView' })

  const router = useRouter()
  const exp1 = computed(() => benchmarkResult.value.exp1)
  const exp2 = computed(() => benchmarkResult.value.exp2)
  const exp3 = computed(() => benchmarkResult.value.exp3)
  const batch = computed(() => benchmarkResult.value.batch)
  const survey = surveyData

  const taskLabels: Record<keyof typeof exp1.value.tasks, string> = {
    granite_salt: '花岗岩盐析结晶',
    granite_lichen: '微生物苔藓地衣',
    stone_crack: '石刻结构微裂隙',
    redbrick_efflorescence: '红砖墙面泛霜'
  }

  const taskKeys = Object.keys(exp1.value.tasks) as Array<keyof typeof exp1.value.tasks>

  const exp1ChartLabels = taskKeys.map((key) => taskLabels[key])
  const exp1ChartSeries = computed<BarDataItem[]>(() => [
    {
      name: 'Mean IoU (%)',
      data: taskKeys.map((key) => Number((exp1.value.tasks[key].mean_iou * 100).toFixed(2)))
    },
    {
      name: 'Mean F1 (%)',
      data: taskKeys.map((key) => Number((exp1.value.tasks[key].mean_f1 * 100).toFixed(2)))
    }
  ])

  const exp23ChartLabels = [
    'RAG Recall@3',
    'RAG MRR',
    '传统工艺覆盖',
    '国标规范引证',
    '合规无红线率'
  ]
  const exp23ChartSeries = computed<BarDataItem[]>(() => [
    {
      name: '基线模型 / 关键词检索',
      data: [
        Number((exp2.value.rag_metrics.baseline.recall_at_3 * 100).toFixed(1)),
        Number((exp2.value.rag_metrics.baseline.mrr * 100).toFixed(1)),
        Number((exp3.value.baseline_metrics.craft_coverage_rate * 100).toFixed(1)),
        Number((exp3.value.baseline_metrics.std_citation_rate * 100).toFixed(1)),
        Number((exp3.value.baseline_metrics.compliant_no_violation_rate * 100).toFixed(1))
      ]
    },
    {
      name: '刺桐智护融合引擎',
      data: [
        Number((exp2.value.rag_metrics.hybrid.recall_at_3 * 100).toFixed(1)),
        Number((exp2.value.rag_metrics.hybrid.mrr * 100).toFixed(1)),
        Number((exp3.value.citong_rag_metrics.craft_coverage_rate * 100).toFixed(1)),
        Number((exp3.value.citong_rag_metrics.std_citation_rate * 100).toFixed(1)),
        Number((exp3.value.citong_rag_metrics.compliant_no_violation_rate * 100).toFixed(1))
      ]
    }
  ])

  const exp1TableRows = computed(() => taskKeys.map((key) => {
    const item = exp1.value.tasks[key]
    return {
      label: taskLabels[key],
      count: item.count,
      iou: `${(item.mean_iou * 100).toFixed(2)}%`,
      f1: `${(item.mean_f1 * 100).toFixed(2)}%`,
      latency: `${item.mean_latency_ms} ms`
    }
  }))

  const exp23TableRows = computed(() => [
    {
      metric: 'Exp2 RAG Recall@1',
      baseline: `${(exp2.value.rag_metrics.baseline.recall_at_1 * 100).toFixed(1)}%`,
      hybrid: `${(exp2.value.rag_metrics.hybrid.recall_at_1 * 100).toFixed(1)}%`
    },
    {
      metric: 'Exp2 RAG Recall@3 / Recall@5',
      baseline: `${(exp2.value.rag_metrics.baseline.recall_at_3 * 100).toFixed(1)}% / ${(exp2.value.rag_metrics.baseline.recall_at_5 * 100).toFixed(1)}%`,
      hybrid: `${(exp2.value.rag_metrics.hybrid.recall_at_3 * 100).toFixed(1)}% / ${(exp2.value.rag_metrics.hybrid.recall_at_5 * 100).toFixed(1)}%`
    },
    {
      metric: 'Exp3 传统工艺要点覆盖率',
      baseline: `${(exp3.value.baseline_metrics.craft_coverage_rate * 100).toFixed(2)}%`,
      hybrid: `${(exp3.value.citong_rag_metrics.craft_coverage_rate * 100).toFixed(2)}%`
    },
    {
      metric: 'Exp3 权威标准引证率 & 复核提示率',
      baseline: `${(exp3.value.baseline_metrics.std_citation_rate * 100).toFixed(1)}% / ${(exp3.value.baseline_metrics.review_notice_rate * 100).toFixed(1)}%`,
      hybrid: `${(exp3.value.citong_rag_metrics.std_citation_rate * 100).toFixed(1)}% / ${(exp3.value.citong_rag_metrics.review_notice_rate * 100).toFixed(1)}%`
    },
    {
      metric: 'Exp3 禁用红线违规率（越低越好）',
      baseline: `${(exp3.value.baseline_metrics.redline_violation_rate * 100).toFixed(1)}%`,
      hybrid: `${(exp3.value.citong_rag_metrics.redline_violation_rate * 100).toFixed(1)}%（触发自动重写 ${exp3.value.citong_rag_metrics.rewrite_triggered_count} 次）`
    }
  ])

  const painKeys = Object.keys(survey.q4_weighted_scores) as Array<
    keyof typeof survey.q4_weighted_scores
  >
  const surveyPainRows = painKeys.map((pain) => ({
    pain,
    score: survey.q4_weighted_scores[pain].toFixed(2),
    top1: (survey.q4_top1_counts as Record<string, number>)[pain] ?? 0
  }))

  function go(path: string) {
    void router.push(path)
  }
</script>
