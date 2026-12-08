<script setup lang="ts">
  import { computed, ref, watch } from 'vue'
  import { useTableColumns } from '@/hooks/core/useTableColumns'
  import { roleNames, statuses, type Member } from '@/services/project-business'

  const props = defineProps<{ members: Member[]; busy: boolean; failed: boolean; notice: string }>()
  defineEmits<{ select: [member: Member]; refresh: [] }>()
  type Filters = { name?: string; role?: Member['role_codes'][number]; status?: Member['status'] }
  const draft = ref<Filters>({})
  const filters = ref<Filters>({})
  const current = ref(1)
  const size = ref(20)
  const items = [
    {
      key: 'name',
      label: '成员姓名',
      type: 'input',
      props: { clearable: true, placeholder: '输入姓名' }
    },
    {
      key: 'role',
      label: '项目角色',
      type: 'select',
      props: {
        clearable: true,
        placeholder: '全部角色',
        options: Object.entries(roleNames).map(([value, label]) => ({ value, label }))
      }
    },
    {
      key: 'status',
      label: '访问状态',
      type: 'select',
      props: {
        clearable: true,
        placeholder: '全部状态',
        options: Object.entries(statuses).map(([value, label]) => ({ value, label }))
      }
    }
  ]
  const { columns, columnChecks } = useTableColumns(() => [
    { prop: 'display_name', label: '成员姓名', minWidth: 160, useSlot: true },
    { prop: 'role_codes', label: '项目角色', minWidth: 145, useSlot: true },
    { prop: 'status', label: '访问状态', minWidth: 108, useSlot: true },
    { prop: 'version', label: '版本', width: 80, useSlot: true },
    { prop: 'operation', label: '操作', width: 86, useSlot: true }
  ])
  const filtered = computed(() =>
    props.members.filter((member) => {
      const { name, role, status } = filters.value
      return (
        (!name ||
          member.display_name.toLocaleLowerCase().includes(name.trim().toLocaleLowerCase())) &&
        (!role || member.role_codes.includes(role)) &&
        (!status || member.status === status)
      )
    })
  )
  const pageRows = computed(() =>
    filtered.value.slice((current.value - 1) * size.value, current.value * size.value)
  )
  watch(
    () => filtered.value.length,
    (total) => {
      if (!props.busy)
        current.value = Math.min(current.value, Math.max(1, Math.ceil(total / size.value)))
    }
  )
  function search(values: Filters) {
    filters.value = { ...values }
    current.value = 1
  }
  function resize(value: number) {
    size.value = value
    current.value = 1
  }
</script>

<template>
  <ArtSearchBar
    v-model="draft"
    :items="items"
    :span="6"
    :is-expand="false"
    @search="search"
    @reset="search({})"
    @submit.prevent="search(draft)"
  />
  <ElCard class="art-table-card">
    <ArtTableHeader
      v-model:columns="columnChecks"
      :loading="busy"
      layout="refresh,size,fullscreen,columns,settings"
      @refresh="$emit('refresh')"
    >
      <template #left
        ><div class="flex items-center gap-3"
          ><h1 class="text-lg font-semibold">项目成员</h1
          ><ElButton class="sm:!hidden" :loading="busy" @click="$emit('refresh')"
            >刷新</ElButton
          ></div
        ></template
      >
    </ArtTableHeader>
    <ElAlert
      v-if="notice"
      :title="notice"
      :type="failed ? 'error' : 'success'"
      :closable="false"
      class="mb-3"
    />
    <ArtTable
      v-if="!failed || members.length"
      :columns="columns"
      :data="pageRows"
      :loading="busy"
      row-key="member_id"
      :empty-text="members.length ? '没有符合筛选条件的成员' : '暂无可查看的项目成员'"
      :pagination="{ current, size, total: filtered.length }"
      @pagination:current-change="current = $event"
      @pagination:size-change="resize"
    >
      <template #display_name="{ row }"
        ><span class="font-medium">{{ row.display_name }}</span></template
      >
      <template #role_codes="{ row }: { row: Member }">{{
        row.role_codes.map((r) => roleNames[r]).join('、')
      }}</template>
      <template #status="{ row }: { row: Member }">
        <ElTag
          :type="
            row.status === 'active' ? 'success' : row.status === 'suspended' ? 'warning' : 'info'
          "
          effect="light"
        >
          {{ statuses[row.status] }}
        </ElTag>
      </template>
      <template #version="{ row }">v{{ row.version }}</template>
      <template #operation="{ row }"
        ><ElButton link type="primary" :disabled="busy" @click="$emit('select', row)"
          >详情</ElButton
        ></template
      >
    </ArtTable>
  </ElCard>
</template>
