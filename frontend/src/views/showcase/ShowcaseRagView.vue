<template>
  <div class="space-y-4 pb-6">
    <!-- 头部说明横幅 -->
    <div class="art-card-sm p-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span
            class="inline-block rounded-full bg-theme/10 px-2.5 py-0.5 text-xs font-medium text-theme"
          >
            权威合规检索知识库 · Minnan Heritage & WW/T RAG KB
          </span>
          <h1 class="mt-2 text-2xl font-semibold text-g-900">
            泉州石质文物国标与闽南古厝营造知识库（50 条）
          </h1>
          <p class="mt-1 text-sm text-g-600">
            完整收录 WW/T 0002-2007、WW/T 0007-2007、WW/T 0063-2015、国家级非遗名录（Ⅷ-179）及 10
            条文保禁用红线，供巡检引用与 AI 审校兜底校验。
          </p>
        </div>
        <div class="flex items-center gap-2">
          <ElButton type="primary" @click="goInspect">
            <ArtSvgIcon icon="ri:scan-2-line" class="mr-1.5" />
            前往多模态巡检台
          </ElButton>
          <ElButton @click="goBenchmarks">
            <ArtSvgIcon icon="ri:bar-chart-box-line" class="mr-1.5" />
            查看 RAG 评测指标
          </ElButton>
        </div>
      </div>
    </div>

    <!-- 检索与分类筛选条 -->
    <div class="art-card-sm p-4">
      <div class="flex flex-wrap items-center gap-3">
        <ElInput
          v-model="keyword"
          clearable
          placeholder="搜索条文编号、病害关键词（如：盐析、糖水灰、种蛎固基、水泥红线、Ⅷ-179）…"
          class="!w-full md:!w-96"
        >
          <template #prefix>
            <ArtSvgIcon icon="ri:search-line" class="text-g-500" />
          </template>
        </ElInput>

        <ElRadioGroup v-model="selectedCategory" size="default">
          <ElRadioButton v-for="cat in categoryTabs" :key="cat.value" :value="cat.value">
            {{ cat.label }} ({{ cat.count }})
          </ElRadioButton>
        </ElRadioGroup>

        <span class="ml-auto text-xs text-g-500">
          当前匹配 <strong class="text-g-900">{{ filteredItems.length }}</strong> / {{ kbItems.length }}
          条权威记录
        </span>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-if="filteredItems.length === 0" class="art-card-sm py-12 text-center">
      <ElEmpty description="未检索到匹配的文保标准或非遗条文">
        <ElButton type="primary" plain @click="resetFilters">重置筛选条件</ElButton>
      </ElEmpty>
    </div>

    <!-- 条文卡片网格 -->
    <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      <article
        v-for="item in filteredItems"
        :key="item.id"
        class="art-card-sm flex flex-col justify-between p-5 transition-shadow hover:shadow-md"
        :class="{
          '!border-danger/40 bg-danger/5': item.category === '文保禁用红线'
        }"
      >
        <div>
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-xs font-semibold text-g-700">{{ item.id }}</span>
            <ElTag :type="categoryTagType(item.category)" size="small" effect="light">
              {{ item.category }}
            </ElTag>
          </div>

          <h3 class="mt-2.5 text-base font-semibold leading-snug text-g-900">
            {{ item.title }}
          </h3>

          <p class="mt-2 text-sm leading-relaxed text-g-700">
            {{ item.content }}
          </p>
        </div>

        <div class="mt-4 pt-3 border-t border-g-300/60">
          <div class="flex flex-wrap gap-1.5 mb-2.5">
            <button
              v-for="kw in item.keywords"
              :key="kw"
              type="button"
              class="cursor-pointer rounded border border-g-300 bg-g-100 px-2 py-0.5 text-xs text-g-700 hover:border-theme hover:text-theme"
              @click="keyword = kw"
            >
              # {{ kw }}
            </button>
          </div>
          <p class="text-xs text-g-500">
            <span class="font-medium text-g-600">依据出处：</span>{{ item.source }}
          </p>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useRouter } from 'vue-router'
  import rawKnowledgeBase from '@/data/minnan_heritage_rag_kb.json'

  defineOptions({ name: 'ShowcaseRagView' })

  interface RagKnowledgeItem {
    id: string
    category: string
    title: string
    content: string
    keywords: string[]
    source: string
  }

  const router = useRouter()
  const kbItems = rawKnowledgeBase as RagKnowledgeItem[]
  const keyword = ref('')
  const selectedCategory = ref('all')

  const categoryTabs = computed(() => {
    const categories = ['石质文物规范', '闽南古厝营造', '海丝海洋防护', '文保禁用红线']
    return [
      { value: 'all', label: '全部条文', count: kbItems.length },
      ...categories.map((cat) => ({
        value: cat,
        label: cat,
        count: kbItems.filter((item) => item.category === cat).length
      }))
    ]
  })

  const filteredItems = computed(() => {
    const q = keyword.value.trim().toLowerCase()
    return kbItems.filter((item) => {
      const matchCat =
        selectedCategory.value === 'all' || item.category === selectedCategory.value
      const haystack = `${item.id} ${item.title} ${item.content} ${item.source} ${item.keywords.join(' ')}`.toLowerCase()
      return matchCat && (!q || haystack.includes(q))
    })
  })

  function categoryTagType(category: string): 'danger' | 'success' | 'warning' | 'info' {
    if (category === '文保禁用红线') return 'danger'
    if (category === '石质文物规范') return 'info'
    if (category === '闽南古厝营造') return 'warning'
    return 'success'
  }

  function resetFilters() {
    keyword.value = ''
    selectedCategory.value = 'all'
  }

  function goInspect() {
    void router.push('/showcase/inspect')
  }

  function goBenchmarks() {
    void router.push('/showcase/benchmarks')
  }
</script>
