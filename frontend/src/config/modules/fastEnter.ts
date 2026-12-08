/**
 * 快速入口配置
 * 包含：应用列表、快速链接等配置
 */
import { pageTitles } from '../../domain/page-titles.ts'
import type { FastEnterConfig } from '@/types/config'

const fastEnterConfig: FastEnterConfig = {
  // 显示条件（屏幕宽度）
  minWidth: 1200,
  // 应用列表
  applications: [
    {
      name: pageTitles.inspectDemo,
      description: '用示例或自己的照片查看疑似病害',
      icon: 'ri:scan-2-line',
      iconColor: '#176b61',
      enabled: true,
      order: 1,
      routeName: 'showcase-inspect'
    },
    {
      name: pageTitles.knowledgeLookup,
      description: '按关键词查找保护规范和传统工艺',
      icon: 'ri:database-2-line',
      iconColor: '#a6503e',
      enabled: true,
      order: 2,
      routeName: 'showcase-rag'
    },
    {
      name: pageTitles.benchmarks,
      description: '比较图片识别、资料检索和建议内容的评测结果',
      icon: 'ri:bar-chart-box-line',
      iconColor: '#2563eb',
      enabled: true,
      order: 3,
      routeName: 'showcase-benchmarks'
    },
    {
      name: '项目工作空间',
      description: '查看项目任务、现场记录和复核意见',
      icon: 'ri:dashboard-line',
      iconColor: '#15803d',
      enabled: true,
      order: 4,
      routeName: 'workspace'
    },
    {
      name: '运行模拟评测',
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
      name: pageTitles.inspectDemo,
      enabled: true,
      order: 2,
      routeName: 'showcase-inspect'
    },
    {
      name: pageTitles.knowledgeLookup,
      enabled: true,
      order: 3,
      routeName: 'showcase-rag'
    },
    {
      name: pageTitles.benchmarks,
      enabled: true,
      order: 4,
      routeName: 'showcase-benchmarks'
    },
    {
      name: '登录或切换账号',
      enabled: true,
      order: 5,
      routeName: 'login'
    }
  ]
}

export default Object.freeze(fastEnterConfig)
