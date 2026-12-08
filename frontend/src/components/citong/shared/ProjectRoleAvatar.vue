<template>
  <img :src="image" alt="" class="shrink-0 rounded-full object-cover" />
</template>

<script setup lang="ts">
  import { computed } from 'vue'
  import { workspace } from '@/state/workspace'
  import { PROJECT_ROLES } from '@/services/contract-runtime'
  import brand from '@/assets/brand/ct-roof-avatar.webp'
  import manager from '@/assets/brand/roles/manager.webp'
  import inspector from '@/assets/brand/roles/inspector.webp'
  import expert from '@/assets/brand/roles/expert.webp'
  import knowledge from '@/assets/brand/roles/knowledge.webp'
  import viewer from '@/assets/brand/roles/viewer.webp'

  type ProjectRole = (typeof PROJECT_ROLES)[number]
  const portraits: Record<ProjectRole, string> = {
    PROJECT_MANAGER: manager,
    INSPECTOR: inspector,
    EXPERT: expert,
    KNOWLEDGE_MANAGER: knowledge,
    VIEWER: viewer
  }
  const image = computed(() => {
    const roles = workspace.state.capabilities?.role_codes
    const role = PROJECT_ROLES.find(candidate => roles?.includes(candidate))
    return role ? portraits[role] : brand
  })
</script>
