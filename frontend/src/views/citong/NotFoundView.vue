<script setup lang="ts">
import { RouterLink } from 'vue-router'
import BrandMark from '../../components/citong/shell/BrandMark.vue'
</script>
<template>
  <main class="ct-ui ct-standalone">
    <BrandMark />
    <h1>找不到这个页面</h1>
    <p>请检查地址是否完整，或返回工作台选择可访问的页面。</p>
    <RouterLink class="ct-primary-link" to="/">返回工作台</RouterLink>
  </main>
</template>
