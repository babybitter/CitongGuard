<script setup lang="ts">
  import { computed } from 'vue'
  import { useRoute } from 'vue-router'
  import { workspace } from '@/state/workspace'
  import { canSeeCases } from '@/domain/project-menus'
  import { pageTitles } from '@/domain/page-titles'

  const props = defineProps<{ section: 'knowledge' | 'sop' }>()
  const route = useRoute()
  const links = computed(() => {
    if (props.section === 'knowledge') {
      const documents = {
        name: 'project-knowledge',
        title: pageTitles.documents,
        active: route.name !== 'project-cases'
      }
      return canSeeCases(workspace.state.capabilities)
        ? [documents, { name: 'project-cases', title: pageTitles.cases, active: !documents.active }]
        : [documents]
    }
    const executing = route.name === 'sop-instances'
    return [
      { name: 'project-sop', title: '规范模板', active: !executing },
      { name: 'sop-instances', title: pageTitles.instances, active: executing }
    ]
  })
</script>
<template>
  <nav class="ct-section-nav" :aria-label="pageTitles[section]">
    <RouterLink
      v-for="link in links"
      :key="link.name"
      :to="{ name: link.name, params: { projectId: route.params.projectId } }"
      :aria-current="link.active ? 'page' : undefined"
      :class="{ selected: link.active }"
    >
      {{ link.title }}
    </RouterLink>
  </nav>
</template>
<style scoped>
  .ct-section-nav {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    margin-block: 0.5rem 1rem;
    border-bottom: 1px solid var(--ct-border);
  }
  .ct-section-nav a {
    padding: 0.5rem 0.2rem;
    border-bottom: 2px solid transparent;
    color: var(--ct-muted);
    text-decoration: none;
  }
  .ct-section-nav a.selected {
    border-color: var(--ct-brand);
    color: var(--ct-brand);
    font-weight: 600;
  }
</style>
