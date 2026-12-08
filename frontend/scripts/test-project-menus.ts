import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Capabilities } from '../src/services/contracts'
import { canSeeCases, projectMenus, showcaseTools } from '../src/domain/project-menus'

type Role = NonNullable<Capabilities['role_codes']>[number]
type Key = Capabilities['navigation_keys'][number]
const base: Key[] = ['home', 'assets', 'inspections', 'issues', 'followups', 'reports', 'knowledge']
const id = '12121212-1212-4121-8121-121212121212'
function scope(roles: Role[], keys: Key[]): Capabilities {
  return {
    project: { id, name: '菜单测试' },
    role_codes: roles,
    navigation_keys: keys,
    authorization_version: '1',
    policy_version: 'test',
    capability_policy_version: 'test',
    evaluated_at: '2026-12-08T00:00:00Z',
    allowed_project_actions: ['project.read'],
    resource_action_evaluation: 'required'
  }
}

const menuCases: [Role, Key[], string[][], boolean][] = [
  [
    'PROJECT_MANAGER',
    [...base, 'sop', 'reviews', 'members', 'config', 'models'],
    [
      ['工作台'],
      ['古建筑档案'],
      ['巡查与复核', '日常巡查', '专家复核', '巡查报告'],
      ['问题跟踪', '建筑问题记录', '复查任务'],
      ['知识与规范', '保护知识', '工作规范'],
      ['项目管理', '项目成员', '项目设置', 'AI 模型设置']
    ],
    true
  ],
  [
    'INSPECTOR',
    [...base, 'sop'],
    [
      ['工作台'],
      ['古建筑档案'],
      ['巡查与复核', '日常巡查', '巡查报告'],
      ['问题跟踪', '建筑问题记录', '复查任务'],
      ['知识与规范', '保护知识', '工作规范']
    ],
    true
  ],
  [
    'EXPERT',
    [...base, 'sop', 'reviews', 'models'],
    [
      ['工作台'],
      ['古建筑档案'],
      ['巡查与复核', '日常巡查', '专家复核', '巡查报告'],
      ['问题跟踪', '建筑问题记录', '复查任务'],
      ['知识与规范', '保护知识', '工作规范'],
      ['AI 模型说明']
    ],
    true
  ],
  ['KNOWLEDGE_MANAGER', ['knowledge', 'sop'], [['保护知识'], ['工作规范']], false],
  [
    'VIEWER',
    base,
    [
      ['工作台'],
      ['古建筑档案'],
      ['巡查与复核', '日常巡查', '巡查报告'],
      ['复查任务'],
      ['保护知识']
    ],
    false
  ]
]

for (const [role, keys, expected, cases] of menuCases) {
  test(role, () => {
    const capabilities = scope([role], keys)
    const menus = projectMenus(capabilities)
    assert.deepEqual(
      menus.map((item) => [item.meta.title, ...(item.children ?? []).map((c) => c.meta.title)]),
      expected
    )
    assert.equal(canSeeCases(capabilities), cases)
    for (const leaf of menus.flatMap((item) => item.children ?? [item])) {
      assert.ok(leaf.path.startsWith('/projects/' + id + '/'))
      assert.ok(leaf.meta.icon)
    }
  })
}

test('combined roles still require the current project navigation key', () => {
  const caps = scope(['VIEWER', 'EXPERT', 'KNOWLEDGE_MANAGER'], ['issues', 'models'])
  assert.deepEqual(
    projectMenus(caps).map((i) => i.meta.title),
    ['建筑问题记录', 'AI 模型说明']
  )
  assert.equal(canSeeCases(caps), false)
  caps.navigation_keys.push('knowledge')
  assert.equal(canSeeCases(caps), true)
  assert.deepEqual(projectMenus(scope(['PROJECT_MANAGER'], [])), [])
})

test('all public tools use their existing showcase URLs', () => {
  assert.deepEqual(
    showcaseTools.map((i) => i.path),
    ['/showcase/inspect', '/showcase/rag-kb', '/showcase/benchmarks']
  )
})
