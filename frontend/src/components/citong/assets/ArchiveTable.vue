<script setup lang="ts">
  import { kindLabels, statusLabels, type Asset } from '@/services/assets'
  import { useTableColumns } from '@/hooks/core/useTableColumns'

  defineProps<{
    title: string
    rows: Asset[]
    pending: boolean
    more: boolean
    readonly: boolean
    emptyText: string
  }>()
  defineEmits<{ open: [id: string]; more: []; refresh: [] }>()
  const { columns, columnChecks } = useTableColumns(() => [
    { prop: 'name', label: '档案名称', minWidth: 156, useSlot: true },
    { prop: 'code', label: '档案编号', minWidth: 126 },
    { prop: 'kind', label: '对象类型', minWidth: 88, useSlot: true },
    { prop: 'status', label: '档案状态', minWidth: 100, useSlot: true },
    { prop: 'version', label: '版本', width: 72, useSlot: true }
  ])
</script>

<template>
  <ElCard class="art-card-xs min-w-0">
    <ArtTableHeader
      v-model:columns="columnChecks"
      layout="refresh,size,columns,settings"
      :loading="pending"
      @refresh="$emit('refresh')"
    >
      <template #left>
        <div class="flex items-center gap-3"
          ><h2 class="text-base font-semibold">{{ title }}</h2
          ><ElTag v-if="readonly" type="info" size="small">只读</ElTag></div
        >
      </template>
    </ArtTableHeader>
    <ArtTable
      :data="rows"
      :columns="columns"
      row-key="asset_id"
      :loading="pending"
      height="auto"
      empty-height="220px"
      :empty-text="emptyText"
    >
      <template #name="{ row }"
        ><ElButton link type="primary" @click="$emit('open', row.asset_id)">{{
          row.name
        }}</ElButton></template
      >
      <template #kind="{ row }: { row: Asset }">{{ kindLabels[row.kind] }}</template>
      <template #status="{ row }: { row: Asset }"
        ><ElTag
          :type="row.status === 'active' ? 'success' : row.status === 'draft' ? 'warning' : 'info'"
          >{{ statusLabels[row.status] }}</ElTag
        ></template
      >
      <template #version="{ row }">v{{ row.version }}</template>
    </ArtTable>
    <div v-if="more" class="mt-3 text-center"
      ><ElButton :loading="pending" @click="$emit('more')">加载更多档案</ElButton></div
    >
    <div v-if="$slots.footer" class="mt-3 border-t border-g-300"><slot name="footer" /></div>
  </ElCard>
</template>
