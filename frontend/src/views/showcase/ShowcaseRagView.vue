<template>
  <div class="space-y-4 pb-6">
    <!-- 头部说明横幅 -->
    <div class="art-card-sm p-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span
            class="inline-block rounded-full bg-theme/10 px-2.5 py-0.5 text-xs font-medium text-theme"
          >
            公开资料
          </span>
          <h1 class="mt-2 text-2xl font-semibold text-g-900">
            保护知识查询
          </h1>
          <p class="mt-1 text-sm text-g-600">
            按关键词或类别查找石质文物保护规范、闽南传统工艺和禁用做法。每条资料都附有出处，方便现场核对。
          </p>
        </div>
        <div class="flex items-center gap-2">
          <ElButton type="primary" @click="goInspect">
            <ArtSvgIcon icon="ri:scan-2-line" class="mr-1.5" />
            体验 AI 辅助巡查
          </ElButton>
          <ElButton @click="goBenchmarks">
            <ArtSvgIcon icon="ri:bar-chart-box-line" class="mr-1.5" />
            查看 AI 效果评测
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
          placeholder="搜索关键词或条目编号，例如“盐析”“糖水灰”或“ST-06”"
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
          条资料
        </span>
      </div>
    </div>

    <!-- 空状态 -->
    <div v-if="filteredItems.length === 0" class="art-card-sm py-12 text-center">
      <ElEmpty description="没有找到相关资料。请换个关键词，或清除筛选。">
        <ElButton type="primary" plain @click="resetFilters">清除筛选</ElButton>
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
              {{ categoryLabels[item.category] ?? item.category }}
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
            <span class="font-medium text-g-600">资料出处：</span>{{ item.source }}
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

  const categoryLabels: Record<string, string> = {
    '海丝海洋防护': '沿海古建保护',
    '文保禁用红线': '保护中禁用的做法'
  }

  const categoryTabs = computed(() => {
    const categories = ['石质文物规范', '闽南古厝营造', '海丝海洋防护', '文保禁用红线']
    return [
      { value: 'all', label: '全部条文', count: kbItems.length },
      ...categories.map((cat) => ({
        value: cat,
        label: categoryLabels[cat] ?? cat,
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
