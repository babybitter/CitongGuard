<!-- 图标组件 -->
<template>
  <component v-if="localIcon" :is="localIcon" v-bind="bindAttrs" width="1em" height="1em"
    aria-hidden="true" class="art-svg-icon inline" />
  <Icon v-else-if="icon" :icon="icon" v-bind="bindAttrs" class="art-svg-icon inline" />
</template>

<script setup lang="ts">
  import { Icon } from '@iconify/vue'
  import {
    BookOpen, Building2, Camera, ChartColumn, ClipboardList, Cpu, Database, FileText,
    GitBranch, LayoutDashboard, ListTree, PanelLeft, RefreshCw, RotateCcw, ScanLine,
    Settings, ShieldCheck, Sparkles, Users, LockKeyhole,
  } from '@lucide/vue'

  // Bundle navigation icons so project and guest menus also render offline.
  const navigationIcons = {
    'ri:dashboard-line': LayoutDashboard, 'ri:building-2-line': Building2,
    'ri:clipboard-line': ClipboardList, 'ri:camera-lens-line': Camera,
    'ri:shield-check-line': ShieldCheck, 'ri:file-text-line': FileText,
    'ri:git-branch-line': GitBranch, 'ri:loop-left-line': RotateCcw,
    'ri:book-open-line': BookOpen, 'ri:flow-chart': ListTree, 'ri:team-line': Users,
    'ri:settings-4-line': Settings, 'ri:cpu-line': Cpu, 'ri:sparkling-2-line': Sparkles,
    'ri:scan-2-line': ScanLine, 'ri:database-2-line': Database, 'ri:bar-chart-box-line': ChartColumn,
    'ri:menu-2-fill': PanelLeft, 'ri:refresh-line': RefreshCw, 'ri:lock-line': LockKeyhole,
  }


  defineOptions({ name: 'ArtSvgIcon', inheritAttrs: false })

  interface Props {
    /** Iconify icon name */
    icon?: string
  }

  const props = defineProps<Props>()
  const localIcon = computed(() => navigationIcons[props.icon as keyof typeof navigationIcons])

  const attrs = useAttrs()

  const bindAttrs = computed<{ class: string; style: string }>(() => ({
    class: (attrs.class as string) || '',
    style: (attrs.style as string) || ''
  }))
</script>
