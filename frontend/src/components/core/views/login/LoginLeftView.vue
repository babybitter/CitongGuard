<template>
  <aside class="heritage-panel" :aria-label="AppConfig.systemInfo.name">
    <div class="brand"><ArtLogo size="60" />{{ AppConfig.systemInfo.name }}</div>
    <div v-if="!hideContent" class="caption">
      <h2>{{ $t('login.leftView.title') }}</h2>
      <p class="description">{{ $t('login.leftView.subTitle') }}</p>
    </div>
  </aside>
</template>

<script setup lang="ts">
  import AppConfig from '@/config'
  defineProps<{ hideContent?: boolean }>()
</script>

<style scoped>
  .heritage-panel {
    position: relative;
    flex: 1 1 65%;
    background:
      linear-gradient(
        180deg,
        rgb(245 246 233 / 35%),
        transparent 25%,
        transparent 54%,
        rgb(10 34 32 / 88%)
      ),
      url('@/assets/brand/quanzhou-rooftops.webp') center 48% / cover;
  }
  .brand {
    position: absolute;
    left: 20px;
    top: 20px;
    display: flex;
    align-items: center;
    gap: 12px;
    color: #193e38;
    font-size: 26px;
    font-weight: 400;
  }
  .caption {
    position: absolute;
    inset-inline: clamp(16px, 4vw, 80px);
    bottom: 8%;
    text-align: center;
    color: white;
  }
  h2 {
    margin: 12px 0;
    font-size: clamp(26px, 2.6vw, 48px);
    line-height: 1.24;
    font-weight: 400;
  }
  .description {
    font-weight: 400;
    font-size: 14px;
    line-height: 1.7;
  }
  @media (max-width: 1180px) {
    .heritage-panel {
      flex: none;
      height: clamp(105px, 22vh, 185px);
      background-position: center 49%;
    }
    .brand {
      display: none;
    }
    .caption {
      bottom: 12px;
    }
    h2 {
      margin: 0 0 4px;
      font-size: clamp(18px, 3.2vw, 26px);
    }
    .description {
      font-size: 12px;
      line-height: 1.5;
    }
  }
</style>
