import type { RouteRecordRaw } from 'vue-router'

const AppLayout = () => import('@views/index/index.vue')

/**
 * 静态路由配置
 * 结合 Art Design Pro 布局外壳与刺桐智护项目作用域路由、科研演示路由
 */
export const staticRoutes: RouteRecordRaw[] = [
  {
    path: '/login',
    name: 'login',
    component: () => import('@views/auth/login/index.vue'),
    meta: { title: '登录工作空间', isHideTab: true }
  },
  {
    path: '/auth/login',
    redirect: { name: 'login' }
  },
  {
    path: '/403',
    name: 'Exception403',
    component: () => import('@views/exception/403/index.vue'),
    meta: { title: '403', isHideTab: true }
  },
  {
    path: '/500',
    name: 'Exception500',
    component: () => import('@views/exception/500/index.vue'),
    meta: { title: '500', isHideTab: true }
  },
  {
    path: '/showcase',
    component: AppLayout,
    redirect: '/showcase/inspect',
    meta: { title: 'AI 研判与科研基准', icon: 'ri:sparkling-2-line', isShowcase: true },
    children: [
      {
        path: 'inspect',
        name: 'showcase-inspect',
        component: () => import('@views/showcase/ShowcaseInspectView.vue'),
        meta: {
          title: 'AI 多模态巡检台',
          icon: 'ri:scan-2-line',
          keepAlive: true,
          isShowcase: true
        }
      },
      {
        path: 'rag-kb',
        name: 'showcase-rag',
        component: () => import('@views/showcase/ShowcaseRagView.vue'),
        meta: {
          title: '非遗国标 RAG 库',
          icon: 'ri:database-2-line',
          keepAlive: true,
          isShowcase: true
        }
      },
      {
        path: 'benchmarks',
        name: 'showcase-benchmarks',
        component: () => import('@views/showcase/ShowcaseBenchmarksView.vue'),
        meta: {
          title: '实测基准与溯源',
          icon: 'ri:bar-chart-box-line',
          keepAlive: true,
          isShowcase: true
        }
      }
    ]
  },
  {
    path: '/',
    component: AppLayout,
    meta: { title: '刺桐智护工作空间', requiresAuth: true },
    children: [
      {
        path: '',
        name: 'workspace',
        component: () => import('@views/citong/HomeView.vue'),
        meta: { title: '工作台', icon: 'ri:dashboard-line', requiresAuth: true, isHideTab: true }
      },
      {
        path: 'projects/:projectId/home',
        name: 'project-home',
        component: () => import('@views/citong/HomeView.vue'),
        meta: { title: '工作台', icon: 'ri:dashboard-line', requiresAuth: true, fixedTab: true }
      },
      {
        path: 'projects/:projectId/assets',
        name: 'project-assets',
        component: () => import('@views/citong/AssetsView.vue'),
        meta: { title: '古建档案', icon: 'ri:building-2-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/assets/:assetId',
        name: 'asset-detail',
        component: () => import('@views/citong/AssetsView.vue'),
        meta: { title: '古建档案详情', icon: 'ri:building-2-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/assets/:assetId/versions/:version',
        name: 'asset-version',
        component: () => import('@views/citong/AssetsView.vue'),
        meta: { title: '古建档案版本', icon: 'ri:building-2-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/inspections',
        name: 'project-inspections',
        component: () => import('@views/citong/InspectionsView.vue'),
        meta: { title: '我的巡检', icon: 'ri:camera-lens-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/inspections/:inspectionId',
        name: 'inspection-detail',
        component: () => import('@views/citong/InspectionsView.vue'),
        meta: { title: '巡检任务详情', icon: 'ri:camera-lens-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/issues',
        name: 'project-conditions',
        component: () => import('@views/citong/ConditionsView.vue'),
        meta: { title: '病害事项', icon: 'ri:git-branch-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/issues/components/:componentId',
        name: 'component-conditions',
        component: () => import('@views/citong/ConditionsView.vue'),
        meta: { title: '构件病害事项', icon: 'ri:git-branch-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/issues/:conditionId',
        name: 'condition-detail',
        component: () => import('@views/citong/ConditionsView.vue'),
        meta: { title: '病害事项详情', icon: 'ri:git-branch-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/issues/:conditionId/versions/:version',
        name: 'condition-version',
        component: () => import('@views/citong/ConditionsView.vue'),
        meta: { title: '病害事项版本', icon: 'ri:git-branch-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/reviews',
        name: 'project-reviews',
        component: () => import('@views/citong/ReviewsView.vue'),
        meta: { title: '专家复核', icon: 'ri:shield-check-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/reviews/:reviewId',
        name: 'review-detail',
        component: () => import('@views/citong/ReviewsView.vue'),
        meta: { title: '专家复核详情', icon: 'ri:shield-check-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/reviews/:reviewId/versions/:version',
        name: 'review-version',
        component: () => import('@views/citong/ReviewsView.vue'),
        meta: { title: '专家复核版本', icon: 'ri:shield-check-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/followups',
        name: 'project-followups',
        component: () => import('@views/citong/FollowupsView.vue'),
        meta: { title: '复查任务', icon: 'ri:loop-left-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/issues/:conditionId/followups',
        name: 'condition-followups',
        component: () => import('@views/citong/FollowupsView.vue'),
        meta: { title: '事项复查记录', icon: 'ri:loop-left-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/followups/:followupId',
        name: 'followup-detail',
        component: () => import('@views/citong/FollowupsView.vue'),
        meta: { title: '复查任务详情', icon: 'ri:loop-left-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/followups/:followupId/versions/:version',
        name: 'followup-version',
        component: () => import('@views/citong/FollowupsView.vue'),
        meta: { title: '复查任务版本', icon: 'ri:loop-left-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/knowledge',
        name: 'project-knowledge',
        component: () => import('@views/citong/KnowledgeView.vue'),
        meta: { title: '知识资料', icon: 'ri:book-open-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/knowledge/:documentId/versions/:version',
        name: 'knowledge-version',
        component: () => import('@views/citong/KnowledgeView.vue'),
        meta: { title: '知识资料版本', icon: 'ri:book-open-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/knowledge/:documentId/versions/:version/fragments/:ordinal',
        name: 'knowledge-citation',
        component: () => import('@views/citong/KnowledgeView.vue'),
        meta: { title: '知识引用片段', icon: 'ri:book-open-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/cases',
        name: 'project-cases',
        component: () => import('@views/citong/CaseLibraryView.vue'),
        meta: { title: '相似案例与样本', icon: 'ri:lightbulb-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/sop',
        name: 'project-sop',
        component: () => import('@views/citong/SopTemplatesView.vue'),
        meta: { title: 'SOP 模板', icon: 'ri:flow-chart', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/sop/:templateId',
        name: 'sop-detail',
        component: () => import('@views/citong/SopTemplatesView.vue'),
        meta: { title: 'SOP 模板详情', icon: 'ri:flow-chart', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/sop/:templateId/versions/:version',
        name: 'sop-version',
        component: () => import('@views/citong/SopTemplatesView.vue'),
        meta: { title: 'SOP 模板版本', icon: 'ri:flow-chart', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/sop/instances/:instanceId?',
        name: 'sop-instances',
        component: () => import('@views/citong/SopInstancesView.vue'),
        meta: { title: 'SOP 实例进度', icon: 'ri:task-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/reports',
        name: 'project-reports',
        component: () => import('@views/citong/ReportsView.vue'),
        meta: { title: '巡检报告', icon: 'ri:file-text-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/reports/:reportId',
        name: 'report-detail',
        component: () => import('@views/citong/ReportsView.vue'),
        meta: { title: '巡检报告详情', icon: 'ri:file-text-line', requiresAuth: true }
      },
      {
        path: 'projects/:projectId/reports/:reportId/versions/:version',
        name: 'report-version',
        component: () => import('@views/citong/ReportsView.vue'),
        meta: { title: '巡检报告版本', icon: 'ri:file-text-line', requiresAuth: true }
      },
      ...['members', 'config', 'models'].map((key) => ({
        path: `projects/:projectId/${key}`,
        name: `project-${key}`,
        component: () => import('@views/citong/AdministrationView.vue'),
        meta: {
          title: key === 'members' ? '项目成员' : key === 'models' ? '模型版本' : '项目配置',
          icon:
            key === 'members'
              ? 'ri:team-line'
              : key === 'models'
                ? 'ri:cpu-line'
                : 'ri:settings-4-line',
          requiresAuth: true
        }
      }))
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@views/citong/NotFoundView.vue'),
    meta: { title: '页面未找到', isHideTab: true }
  }
]
