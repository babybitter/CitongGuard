/**
 * 快速入口配置
 * 包含：应用列表、快速链接等配置
 */
import type { FastEnterConfig } from '@/types/config'

const fastEnterConfig: FastEnterConfig = {
  // 显示条件（屏幕宽度）
  minWidth: 1200,
  // 应用列表
  applications: [
    {
      name: 'AI 多模态巡检台',
      description: '端侧 HSV/Sobel 病害分析与四步协同诊断',
      icon: 'ri:scan-2-line',
      iconColor: '#176b61',
      enabled: true,
      order: 1,
      routeName: 'showcase-inspect'
    },
    {
      name: '非遗国标 RAG 库',
      description: '50 条 WW/T 与闽南传统营造技艺（Ⅷ-179）',
      icon: 'ri:database-2-line',
      iconColor: '#a6503e',
      enabled: true,
      order: 2,
      routeName: 'showcase-rag'
    },
    {
      name: '实测基准与溯源',
      description: 'CV、RAG 红线及消融实验客观评测看板',
      icon: 'ri:bar-chart-box-line',
      iconColor: '#2563eb',
      enabled: true,
      order: 3,
      routeName: 'showcase-benchmarks'
    },
    {
      name: '项目工作空间',
      description: '进入已授权古建项目的巡检与专家复核台',
      icon: 'ri:dashboard-line',
      iconColor: '#15803d',
      enabled: true,
      order: 4,
      routeName: 'workspace'
    },
    {
      name: '测试数据 / 一键测试',
      description: '生成一批模拟样本，查看指标与图表',
      icon: 'ri:flask-line',
      iconColor: '#176b61',
      enabled: true,
      order: 5,
      action: 'run-benchmark',
      routeName: 'showcase-benchmarks'
    }
  ],
  // 快速链接
  quickLinks: [
    {
      name: '工作台首页',
      enabled: true,
      order: 1,
      routeName: 'workspace'
    },
    {
      name: 'AI 巡检演示台',
      enabled: true,
      order: 2,
      routeName: 'showcase-inspect'
    },
    {
      name: '非遗国标知识库',
      enabled: true,
      order: 3,
      routeName: 'showcase-rag'
    },
    {
      name: '实验基准看板',
      enabled: true,
      order: 4,
      routeName: 'showcase-benchmarks'
    },
    {
      name: '切换/登录账号',
      enabled: true,
      order: 5,
      routeName: 'login'
    }
  ]
}

export default Object.freeze(fastEnterConfig)
