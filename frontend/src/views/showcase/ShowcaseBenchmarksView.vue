<template>
  <div class="space-y-4 pb-6">
    <!-- 顶部横幅 -->
    <div class="art-card-sm p-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span
            class="inline-block rounded-full bg-theme/10 px-2.5 py-0.5 text-xs font-medium text-theme"
          >
            {{ batch ? '模拟测试 · 第 ' + batch + ' 批' : '已归档的实验' }}
          </span>
          <h1 class="mt-2 text-2xl font-semibold text-g-900">
            AI 效果评测
          </h1>
          <p class="mt-1 text-sm text-g-600">
            {{ batch ? '以下三项评测使用本批模拟样本，展示图片识别、资料检索和建议核查的结果。' : '查看图片识别、资料检索和建议核查的归档结果，也可运行一批模拟样本进行比较。' }} 调研与官方统计见页底。
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <ElButton type="primary" @click="runBenchmarkTest">运行模拟评测</ElButton>
          <ElButton v-if="batch" @click="showArchivedBenchmarks">查看归档结果</ElButton>
          <ElButton @click="go('/showcase/inspect')">
            <ArtSvgIcon icon="ri:scan-2-line" class="mr-1.5" />
            体验 AI 辅助巡查
          </ElButton>
          <ElButton @click="go('/showcase/rag-kb')">
            <ArtSvgIcon icon="ri:database-2-line" class="mr-1.5" />
            查询保护知识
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
        :description="`病害区域识别综合得分（宏平均 F1，${exp1.total_images} 张图、${exp1.total_eval_tasks} 项任务，平均 ${exp1.overall_mean_latency_ms}ms）`"
      />
      <ArtStatsCard
        icon="ri:search-eye-line"
        icon-style="bg-emerald-600"
        :title="`${(exp2.rag_metrics.hybrid.recall_at_3 * 100).toFixed(1)}%`"
        :description="`前三条搜索结果找到目标资料的比例（前五条为 ${(exp2.rag_metrics.hybrid.recall_at_5 * 100).toFixed(0)}%，漏报禁用做法 ${exp2.guardrail_metrics.fn} 例）`"
      />
      <ArtStatsCard
        icon="ri:shield-check-line"
        icon-style="bg-amber-600"
        :title="`${(exp3.citong_rag_metrics.compliant_no_violation_rate * 100).toFixed(1)}%`"
        :description="`未出现禁用建议的比例（对照组与辅助组的规范引用率分别为 ${(exp3.baseline_metrics.std_citation_rate * 100).toFixed(0)}% 和 ${(exp3.citong_rag_metrics.std_citation_rate * 100).toFixed(0)}%）`"
      />
      <ArtStatsCard
        icon="ri:landmark-line"
        icon-style="bg-sky-600"
        title="5,300+ 处"
        description="泉州登记的不可移动文物 · 2024 年接待游客 10,109.75 万人次"
      />
    </div>

    <!-- ECharts 可视化对比双栏 -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="art-card-sm p-5">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-base font-semibold text-g-900">
              四类砖石病害的区域识别效果（%）
            </h2>
            <p class="text-xs text-g-500">
              分辨率 {{ exp1.resolution }} · 比例尺 {{ exp1.scale_mm_per_px }} 毫米/像素 · 各类病害的平均区域重合度（IoU）
              {{ (exp1.macro_mean_iou * 100).toFixed(2) }}%
            </p>
          </div>
          <ElTag size="small" type="success" effect="light">{{ batch ? '模拟测试' : '归档实验（合成图像）' }}</ElTag>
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
              使用保护资料前后的检索和建议质量（%）
            </h2>
            <p class="text-xs text-g-500">
              对照模型：{{ exp3.model }}（{{ exp3.total_cases }} 个测试案例）
            </p>
          </div>
          <ElTag size="small" type="warning" effect="light">对照组与刺桐智护</ElTag>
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
          各类病害识别明细（{{ exp1.total_images }} 张图、{{ exp1.total_eval_tasks }} 项任务）
        </h3>
        <ElTable :data="exp1TableRows" border stripe size="small">
          <ElTableColumn prop="label" label="病害检测任务" min-width="140" />
          <ElTableColumn prop="count" label="样本数" width="70" align="center" />
          <ElTableColumn prop="iou" label="重合度 IoU" width="92" align="right" />
          <ElTableColumn prop="f1" label="综合分 F1" width="92" align="right" />
          <ElTableColumn prop="latency" label="平均耗时" width="90" align="right" />
        </ElTable>
        <p class="mt-2.5 text-xs text-g-500">
          IoU 表示识别区域与已知病害区域的重合程度。F1 综合考虑误报和漏报，两项得分越高越好。
          裂隙宽度测量的平均绝对误差
          （MAE）为 <strong>{{ exp1.tasks.stone_crack.width_mae_mm }} mm</strong>，最大误差
          <strong>{{ exp1.tasks.stone_crack.width_max_err_mm }} mm</strong>。
        </p>
      </div>

      <div class="art-card-sm p-5">
        <h3 class="mb-3 text-base font-semibold text-g-900">
          资料检索（{{ exp2.rag_queries }} 次查询）与建议质量（含 {{ exp2.guardrail_cases }} 例禁用做法检查）
        </h3>
        <ElTable :data="exp23TableRows" border stripe size="small">
          <ElTableColumn prop="metric" label="评测指标" min-width="150" />
          <ElTableColumn prop="baseline" label="对照组" width="135" align="right" />
          <ElTableColumn prop="hybrid" label="刺桐智护" width="135" align="right" />
        </ElTable>
        <p class="mt-2.5 text-xs text-g-500">
          检索评测看目标资料是否出现在前几条结果中。排名得分取首个相关结果名次的倒数，再计算平均值（MRR）。
          禁用做法检查在 {{ exp2.guardrail_cases }} 例测试中，正确拦截{{ exp2.guardrail_metrics.tp }}例，正确放行{{ exp2.guardrail_metrics.tn }}例，误拦{{ exp2.guardrail_metrics.fp }}例，漏拦{{ exp2.guardrail_metrics.fn }}例（应拦截案例中实际拦下的比例为 <strong>{{ (exp2.guardrail_metrics.interception_recall * 100).toFixed(1) }}%</strong>，准确率 <strong>{{ (exp2.guardrail_metrics.accuracy * 100).toFixed(2) }}%</strong>，平均耗时 {{ exp2.guardrail_metrics.mean_latency_ms }}ms）。
        </p>
      </div>
    </div>

    <!-- 一线调研与权威数据溯源 -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div class="art-card-sm p-5">
        <div class="mb-3 flex items-center justify-between">
          <h3 class="text-base font-semibold text-g-900">
            泉州一线人员调研（有效答卷 {{ survey.n_valid }} 份）
          </h3>
          <ElTag size="small" type="info" effect="plain">前期调研</ElTag>
        </div>
        <ElTable :data="surveyPainRows" border size="small">
          <ElTableColumn prop="pain" label="受访者遇到的困难（第 4 题）" min-width="230" />
          <ElTableColumn prop="score" label="加权得分" width="90" align="right" />
          <ElTableColumn prop="top1" label="首选票数" width="85" align="center" />
        </ElTable>
        <div class="mt-3 rounded-lg border border-g-300 bg-g-100 p-3 text-xs text-g-700 leading-relaxed">
          <div class="font-medium text-g-900 mb-1">
            受访者最关心的问题（第 14 题）
          </div>
          <p>• 未经专业资质工程师复核直接施工造成误损（7/12 关注） · 材料配比与本地砖石差异（7/12 关注）</p>
          <p class="mt-1 italic text-g-600">
            “{{ survey.open_feedback_respondent6.replace(/\n+/g, ' ') }}”
          </p>
        </div>
      </div>

      <div class="art-card-sm p-5">
        <h3 class="mb-3 text-base font-semibold text-g-900">
          数据与资料出处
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
              CrackFormer (ICCV 2021) · 检索增强生成（RAG，NeurIPS 2020） · Qwen-VL (arXiv:2308.12966) · BGE M3 (arXiv:2402.03216) · Ultralytics YOLOv8 (2023)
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
      name: '平均重合度（IoU）',
      data: taskKeys.map((key) => Number((exp1.value.tasks[key].mean_iou * 100).toFixed(2)))
    },
    {
      name: '平均综合分（F1）',
      data: taskKeys.map((key) => Number((exp1.value.tasks[key].mean_f1 * 100).toFixed(2)))
    }
  ])

  const exp23ChartLabels = [
    '前三条命中率',
    '首个命中排名得分',
    '传统工艺覆盖',
    '规范引用',
    '无禁用建议'
  ]
  const exp23ChartSeries = computed<BarDataItem[]>(() => [
    {
      name: '基础模型或关键词检索',
      data: [
        Number((exp2.value.rag_metrics.baseline.recall_at_3 * 100).toFixed(1)),
        Number((exp2.value.rag_metrics.baseline.mrr * 100).toFixed(1)),
        Number((exp3.value.baseline_metrics.craft_coverage_rate * 100).toFixed(1)),
        Number((exp3.value.baseline_metrics.std_citation_rate * 100).toFixed(1)),
        Number((exp3.value.baseline_metrics.compliant_no_violation_rate * 100).toFixed(1))
      ]
    },
    {
      name: '刺桐智护',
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
      metric: '首条结果命中率',
      baseline: `${(exp2.value.rag_metrics.baseline.recall_at_1 * 100).toFixed(1)}%`,
      hybrid: `${(exp2.value.rag_metrics.hybrid.recall_at_1 * 100).toFixed(1)}%`
    },
    {
      metric: '前三条 / 前五条结果命中率',
      baseline: `${(exp2.value.rag_metrics.baseline.recall_at_3 * 100).toFixed(1)}% / ${(exp2.value.rag_metrics.baseline.recall_at_5 * 100).toFixed(1)}%`,
      hybrid: `${(exp2.value.rag_metrics.hybrid.recall_at_3 * 100).toFixed(1)}% / ${(exp2.value.rag_metrics.hybrid.recall_at_5 * 100).toFixed(1)}%`
    },
    {
      metric: '传统工艺要点覆盖率',
      baseline: `${(exp3.value.baseline_metrics.craft_coverage_rate * 100).toFixed(2)}%`,
      hybrid: `${(exp3.value.citong_rag_metrics.craft_coverage_rate * 100).toFixed(2)}%`
    },
    {
      metric: '引用规范 / 提醒复核的比例',
      baseline: `${(exp3.value.baseline_metrics.std_citation_rate * 100).toFixed(1)}% / ${(exp3.value.baseline_metrics.review_notice_rate * 100).toFixed(1)}%`,
      hybrid: `${(exp3.value.citong_rag_metrics.std_citation_rate * 100).toFixed(1)}% / ${(exp3.value.citong_rag_metrics.review_notice_rate * 100).toFixed(1)}%`
    },
    {
      metric: '出现禁用建议的比例（越低越好）',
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
