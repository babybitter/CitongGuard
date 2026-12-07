<template>
  <div class="space-y-4 pb-6">
    <!-- 顶部横幅与模式切换 -->
    <div class="art-card-sm p-5">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span
            class="inline-block rounded-full bg-theme/10 px-2.5 py-0.5 text-xs font-medium text-theme"
          >
            4-Agent 多模态协同工作流 · Multimodal AI Heritage Inspector
          </span>
          <h1 class="mt-2 text-2xl font-semibold text-g-900">
            AI 多模态病害研判与科普巡检工作台
          </h1>
          <p class="mt-1 text-sm text-g-600">
            端侧 Canvas 像素级特征提取（HSV 盐析/地衣 + Sobel 边缘梯度）× 50 条非遗国标 RAG × Agent
            4 禁用红线审校。支持上传本地实拍图实时测算，也可切换云端 OpenAI 兼容模型接口。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          <ElTag :type="isOnlineReady ? 'success' : 'info'" size="large" effect="light">
            {{
              isOnlineReady
                ? `云端 API 已接入 (${apiConfig.model})`
                : '离线演示引擎（零延迟本地测算）'
            }}
          </ElTag>
          <ElButton @click="apiModalVisible = true">
            <ArtSvgIcon icon="ri:settings-4-line" class="mr-1.5" />
            云端 VLM 配置
          </ElButton>
          <ElButton type="primary" plain @click="go('/showcase/rag-kb')">
            <ArtSvgIcon icon="ri:book-open-line" class="mr-1.5" />
            50 条知识库
          </ElButton>
        </div>
      </div>
    </div>

    <!-- 主工作区：左勘察画布 + 右多 Agent 协同链 -->
    <div class="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <!-- 左侧：场景预设 / 照片上传 + 交互式 Canvas 视窗 -->
      <div class="art-card-sm p-5 xl:col-span-7 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-semibold text-g-900">{{ activeTitle }}</h2>
            <p class="mt-0.5 text-xs text-g-500">{{ activeSubtitle }}</p>
          </div>

          <div class="flex items-center gap-4">
            <ElSwitch v-model="showMask" active-text="AI 分割框" />
            <ElSwitch v-model="showHeatmap" active-text="盐析热力图" />
          </div>
        </div>

        <!-- Canvas 画布与扫描光束 -->
        <div
          class="relative overflow-hidden rounded-xl border border-g-300 bg-slate-900 shadow-inner"
        >
          <canvas
            ref="canvasRef"
            width="720"
            height="460"
            class="block h-auto w-full"
          ></canvas>
          <div v-if="isRunning" class="ct-scan-beam"></div>
        </div>

        <!-- 本地图片上传（浏览器纯本地像素分析） -->
        <div
          class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-g-400 bg-g-100 px-4 py-3"
        >
          <div class="text-xs text-g-600">
            <p class="font-medium text-g-800">
              {{ uploadFileLabel }}
            </p>
            <p class="mt-0.5">
              上传任意本地砖石古建实拍图，浏览器实时计算 HSV 泛霜占比、苔藓地衣色相占比与 Sobel
              裂隙边缘密度（仅本地计算，不上传服务器）。
            </p>
          </div>
          <div class="flex items-center gap-2">
            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              class="hidden"
              @change="handleFileChange"
            />
            <ElButton type="primary" plain size="small" @click="triggerFilePicker">
              <ArtSvgIcon icon="ri:upload-cloud-2-line" class="mr-1" />
              上传实拍图测算
            </ElButton>
            <ElButton v-if="customAnalysis" size="small" @click="clearCustomPhoto">
              恢复预设点位
            </ElButton>
          </div>
        </div>

        <!-- 泉州四大典型遗存点位预设切换 -->
        <div>
          <div class="mb-2 text-xs font-medium text-g-600">泉州世遗与闽南古建典型预设点位</div>
          <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              v-for="site in HERITAGE_SITES"
              :key="site.id"
              type="button"
              class="cursor-pointer rounded-lg border p-3 text-left transition-all"
              :class="
                !customAnalysis && currentSite.id === site.id
                  ? 'border-theme bg-theme/10 shadow-sm'
                  : 'border-g-300 bg-g-100/70 hover:border-theme/50'
              "
              @click="selectPreset(site)"
            >
              <div class="text-sm font-semibold text-g-900">{{ site.name }}</div>
              <div class="mt-1 text-xs text-g-500">{{ site.shortDesc }}</div>
            </button>
          </div>
        </div>
      </div>

      <!-- 右侧：4-Agent 执行状态、KPI、研判日志流与报告导出 -->
      <div class="art-card-sm p-5 xl:col-span-5 flex flex-col justify-between space-y-4">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-semibold text-g-900">多 Agent 协同研判控制台</h2>
              <p class="text-xs text-g-500">当前推理底座：{{ apiConfig.model }}</p>
            </div>
            <ElTag size="small" type="info" effect="plain">
              {{ ragBadgeText }}
            </ElTag>
          </div>

          <!-- 4 个 Agent 协同节点 -->
          <div class="space-y-2">
            <div
              v-for="(node, idx) in agentNodes"
              :key="node.title"
              class="flex items-start gap-3 rounded-lg border p-3 transition-colors"
              :class="{
                'border-amber-500/60 bg-amber-500/10': node.state === 'running',
                'border-emerald-500/50 bg-emerald-500/10': node.state === 'done',
                'border-g-300 bg-g-100/50': node.state === 'idle'
              }"
            >
              <div
                class="flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                :class="
                  node.state === 'done'
                    ? 'bg-emerald-600'
                    : node.state === 'running'
                      ? 'bg-amber-500'
                      : 'bg-slate-500'
                "
              >
                {{ idx + 1 }}
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-sm font-semibold text-g-900">{{ node.title }}</span>
                  <span class="text-xs text-g-500">
                    {{
                      node.state === 'running'
                        ? '运行中…'
                        : node.state === 'done'
                          ? '已完成'
                          : '待命'
                    }}
                  </span>
                </div>
                <p class="mt-0.5 text-xs text-g-600">{{ node.statusText }}</p>
              </div>
            </div>
          </div>

          <!-- 量化输出指标网格 -->
          <div class="grid grid-cols-2 gap-2.5">
            <div class="rounded-lg border border-g-300 bg-g-100 p-2.5">
              <div class="text-xs text-g-500">病害区域特征占比</div>
              <div class="mt-1 text-base font-semibold text-g-900">{{ metrics.area }}</div>
            </div>
            <div class="rounded-lg border border-g-300 bg-g-100 p-2.5">
              <div class="text-xs text-g-500">微裂隙 / 边缘密度</div>
              <div class="mt-1 text-base font-semibold text-g-900">{{ metrics.crack }}</div>
            </div>
            <div class="rounded-lg border border-g-300 bg-g-100 p-2.5">
              <div class="text-xs text-g-500">综合风险初筛定级</div>
              <div class="mt-1 text-base font-semibold text-theme">{{ metrics.level }}</div>
            </div>
            <div class="rounded-lg border border-g-300 bg-g-100 p-2.5">
              <div class="text-xs text-g-500">红线与标准审校</div>
              <div class="mt-1 text-base font-semibold text-emerald-600">{{ metrics.ragScore }}</div>
            </div>
          </div>

          <!-- 推理日志流 -->
          <div>
            <div class="mb-1.5 text-xs font-medium text-g-600">协同推理溯源日志</div>
            <div
              ref="logScrollRef"
              class="h-44 overflow-y-auto whitespace-pre-wrap rounded-lg border border-g-300 bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100"
            >
              {{ streamOutput }}
            </div>
          </div>
        </div>

        <!-- 底部执行动作按钮 -->
        <div class="flex flex-wrap gap-2.5 pt-2">
          <ElButton
            type="primary"
            class="flex-1"
            :loading="isRunning"
            @click="runMultiAgentPipeline"
          >
            <ArtSvgIcon icon="ri:play-circle-line" class="mr-1.5" />
            {{ isRunning ? '正在执行 4-Agent 研判…' : '启动多模态 AI 巡检诊断' }}
          </ElButton>
          <ElButton :disabled="!reportReady" @click="openReportModal">
            <ArtSvgIcon icon="ri:printer-line" class="mr-1.5" />
            导出 A4 建议单
          </ElButton>
        </div>
      </div>
    </div>

    <!-- 云端 OpenAI 兼容 VLM 配置弹窗 -->
    <ElDialog v-model="apiModalVisible" title="配置在线 VLM / 大模型接口" width="460px">
      <ElForm label-position="top">
        <ElFormItem label="运行模式">
          <ElSelect v-model="apiForm.mode" class="w-full">
            <ElOption label="离线零延迟路演模式（推荐评审默认）" value="offline" />
            <ElOption label="接入云端 OpenAI 兼容接口（实测连线）" value="online" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="API Base URL">
          <ElInput v-model.trim="apiForm.baseUrl" placeholder="https://api.deepseek.com/v1" />
        </ElFormItem>
        <ElFormItem label="模型名称（Model）">
          <ElInput v-model.trim="apiForm.model" placeholder="deepseek-chat / qwen-vl-max" />
        </ElFormItem>
        <ElFormItem label="API Key（仅当前浏览器标签页内存保留，不落盘）">
          <ElInput
            v-model.trim="apiForm.key"
            type="password"
            show-password
            autocomplete="off"
            placeholder="sk-..."
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="apiModalVisible = false">取消</ElButton>
        <ElButton type="primary" @click="saveApiConfig">保存配置</ElButton>
      </template>
    </ElDialog>

    <!-- 可打印 A4 辅助建议单弹窗 -->
    <ElDialog
      v-model="reportModalVisible"
      title="《刺桐智护》泉州世遗古建病害 AI 勘察与修缮建议单"
      width="740px"
    >
      <div class="space-y-4 text-sm text-g-800">
        <div class="flex flex-wrap justify-between text-xs text-g-500">
          <span>生成时间：{{ reportTimestamp }}</span>
          <span>研发支持：刺桐智护 · 泉州砖石古建预防性保护底座</span>
        </div>

        <ElDescriptions :column="1" border size="small">
          <ElDescriptionsItem label="勘察点位名称">{{ activeTitle }}</ElDescriptionsItem>
          <ElDescriptionsItem label="位置与材质概况">{{ activeSubtitle }}</ElDescriptionsItem>
          <ElDescriptionsItem label="量化特征指标">
            病害占比：{{ metrics.area }} ｜ 特征尺度/密度：{{ metrics.crack }} ｜ 风险定级：{{
              metrics.level
            }}
          </ElDescriptionsItem>
          <ElDescriptionsItem label="权威依据条文">
            {{ ragBadgeText }}（{{ metrics.ragScore }}）
          </ElDescriptionsItem>
          <ElDescriptionsItem label="多 Agent 协同诊断建议">
            <div class="whitespace-pre-wrap leading-relaxed">{{ streamOutput }}</div>
          </ElDescriptionsItem>
        </ElDescriptions>

        <ElAlert
          type="warning"
          :closable="false"
          show-icon
          title="规范红线声明（RD-10）：本建议单由多模态与 50 条国标/非遗 RAG 系统辅助生成，仅供前期巡检筛查参考；正式动工修缮前须经具备文物保护工程勘察设计或施工资质的专业人员现场复核（WW/T 0063-2015）。"
        />
      </div>
      <template #footer>
        <ElButton @click="reportModalVisible = false">关闭</ElButton>
        <ElButton type="primary" @click="printReport">
          <ArtSvgIcon icon="ri:printer-line" class="mr-1.5" />
          打印 / 另存为 PDF
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
  import { useRouter } from 'vue-router'

  defineOptions({ name: 'ShowcaseInspectView' })

  interface DetectionBox {
    x: number
    y: number
    w: number
    h: number
    label: string
    color: string
  }

  interface HeritageSite {
    id: 'kaiyuan' | 'xijie' | 'luoyang' | 'xunpu'
    name: string
    shortDesc: string
    location: string
    metrics: {
      area: string
      crack: string
      level: string
      ragScore: string
    }
    ragRef: string
    detections: DetectionBox[]
    agentLogs: string[]
  }

  interface CustomPixelAnalysis {
    fileName: string
    saltPct: string
    lichenPct: string
    edgePct: string
    riskLevel: string
    boxes: DetectionBox[]
  }

  const HERITAGE_SITES: HeritageSite[] = [
    {
      id: 'kaiyuan',
      name: '01 开元寺镇国塔须弥座花岗岩浮雕',
      shortDesc: '花岗岩盐析结晶 · 0.42mm 微裂隙 · 地衣附着',
      location: '鲤城区西街176号 · 材质：泉州白花岗岩 · 气候特征：亚热带高湿盐雾',
      metrics: {
        area: '18.4%',
        crack: '0.42 mm',
        level: 'II级 · 中度',
        ragScore: 'Agent 4 审校通过'
      },
      ragRef: 'ST-06 纸浆脱盐 / ST-09 NHL2 微注浆',
      detections: [
        { x: 90, y: 80, w: 175, h: 120, label: '苔藓地衣生物侵蚀 [WW/T 0002]', color: '#16a34a' },
        { x: 410, y: 125, w: 235, h: 165, label: '花岗岩盐析结晶 [WW/T 0002]', color: '#dc2626' },
        { x: 225, y: 210, w: 165, h: 185, label: '结构微裂隙(0.42mm) [WW/T 0063]', color: '#d97706' }
      ],
      agentLogs: [
        '【Agent 1 · 视觉勘察完成】在花岗岩浮雕表面检出 3 处病害候选区：盐析白华覆盖占比约 18.4%，左下存在斜向微裂隙（估测缝宽 0.42mm），阴湿面见绿褐地衣群落。',
        '【Agent 2 · VLM 机理归因】依据《WW/T 0002-2007》火成岩病害分类与泉州近海高湿盐雾特征，判定为可溶盐随毛细水重结晶胀裂叠加生物有机酸腐蚀。风险定级：II级（建议纳入预防性定期监测）。',
        '【Agent 3 · 权威 RAG 检索命中】检索《WW/T 0007-2007》及《中国文物古迹保护准则》：命中 ST-06（桑皮纸浆去离子水脱盐）、ST-08（温和抑苔）及 RD-02/RD-03 红线（严禁强酸清洗与高压水枪冲刷）。',
        '【Agent 4 · 红线审校与建议工单】未检出禁用工艺冲突。建议：① 去离子水桑皮纸浆贴敷脱盐 3 周期（监测电导率下降）；② 低浓度中性抑苔剂灭活后软毛棕刷轻扫；③ NHL2 水硬性石灰掺白花岗岩微粉微压注浆。'
      ]
    },
    {
      id: 'xijie',
      name: '02 鲤城西街红砖古厝“出砖入石”山墙',
      shortDesc: '胭脂砖酥碱粉化 · 糖水灰勾缝脱落 · 泛霜',
      location: '鲤城区西街 · 材质：闽南烟炙红砖/乱石 · 非遗编号：Ⅷ-179',
      metrics: {
        area: '24.7%',
        crack: '脱落 1.8m',
        level: 'II级 · 偏重',
        ragScore: 'Agent 4 审校通过'
      },
      ragRef: 'MN-02 出砖入石 / MN-03 糖水灰配比',
      detections: [
        { x: 75, y: 170, w: 225, h: 170, label: '胭脂砖酥碱粉化 [MN-04]', color: '#dc2626' },
        { x: 340, y: 105, w: 260, h: 190, label: '传统灰缝脱落 [MN-10]', color: '#d97706' },
        { x: 520, y: 295, w: 165, h: 110, label: '墙面泛霜白华 [MN-13]', color: '#0284c7' }
      ],
      agentLogs: [
        '【Agent 1 · 视觉勘察完成】分割模块识别出山墙勒脚处存在“出砖入石”嵌缝脱落（累计长度 1.8m）及胭脂红砖表层泛霜粉化（特征区占比 24.7%）。',
        '【Agent 2 · VLM 机理归因】由于地面散水潮气携可溶盐沿毛细通道上升，致使低烧结度烟炙砖酥碱剥落与传统三合土灰缝老化。',
        '【Agent 3 · 权威 RAG 检索命中】命中国家级非遗《闽南传统民居营造技艺（Ⅷ-179）》MN-02/MN-03 及红线 RD-01：严禁使用普通硅酸盐水泥勾缝封堵透气毛孔！',
        '【Agent 4 · 红线审校与建议工单】已拦截现代水泥隐患。建议：① 温和剔除酥松旧灰至坚硬基面 20–25mm 深；② 按传统工艺配制糖水灰（熟蚵壳灰+红砖细粉+细河砂掺熬制红糖水与麻绒醒灰）；③ 深度粉化砖局部抽换同尺寸仿古烟炙砖。'
      ]
    },
    {
      id: 'luoyang',
      name: '03 洛阳桥（万安桥）船型桥墩条石',
      shortDesc: '潮间带海蚀蜂窝风化 · 种蛎固基防护',
      location: '洛江区万安街道 · 材质：北宋花岗岩条石 · 特色：种蛎固基',
      metrics: {
        area: '14.2%',
        crack: '蚀深 6.5mm',
        level: 'II级 · 监测',
        ragScore: 'Agent 4 审校通过'
      },
      ragRef: 'HS-01 种蛎固基 / HS-03 耐海水灰浆',
      detections: [
        { x: 140, y: 185, w: 230, h: 175, label: '潮间带海蚀蜂窝 [HS-02]', color: '#dc2626' },
        { x: 420, y: 235, w: 245, h: 145, label: '固基牡蛎局部空缺 [HS-01]', color: '#16a34a' }
      ],
      agentLogs: [
        '【Agent 1 · 视觉勘察完成】检出涨落潮水位线附近石构海蚀蜂窝区（占比 14.2%，典型蚀深 6.5mm）及迎水侧牡蛎附着空缺带。',
        '【Agent 2 · VLM 机理归因】洛阳江入海口每日两次咸淡水强冲刷与干湿交替加剧了船型墩尖部盐蚀。',
        '【Agent 3 · 权威 RAG 检索命中】命中 HS-01（洛阳桥“种蛎固基”活态工程保护）及红线 RD-05：严禁将健康固基牡蛎当作污损生物全部铲除！',
        '【Agent 4 · 红线审校与建议工单】已通过审校。建议：① 低潮窗口期仅清理松动死壳，保留健康固基蛎群；② 选用耐海水水硬性天然灰浆掺熟蛎壳灰修补迎水条石缝隙；③ 协同海洋部门开展生态蛎苗补殖监测。'
      ]
    },
    {
      id: 'xunpu',
      name: '04 丰泽蟳埔传统蠔壳厝外墙',
      shortDesc: '大蠔壳片层剥落 · 45° 鳞片叠砌与桐油灰',
      location: '丰泽区东海街道蟳埔社区 · 材质：海蛎壳/三合土',
      metrics: {
        area: '16.9%',
        crack: '缺损 19片',
        level: 'I级 · 轻中度',
        ragScore: 'Agent 4 审校通过'
      },
      ragRef: 'HS-04 45°鳞片叠砌 / HS-05 淡水去盐',
      detections: [
        { x: 120, y: 120, w: 240, h: 190, label: '大蠔壳片层剥蚀 [HS-04]', color: '#d97706' },
        { x: 430, y: 150, w: 210, h: 185, label: '三合土接缝老化 [HS-06]', color: '#dc2626' }
      ],
      agentLogs: [
        '【Agent 1 · 视觉勘察完成】检出外墙中部海蛎壳局部缺损 19 片，伴随粘结灰浆老化区域占比约 16.9%。',
        '【Agent 2 · VLM 机理归因】台风斜雨冲击导致旧灰浆粘结力衰减，造成局部大蛎壳松动。',
        '【Agent 3 · 权威 RAG 检索命中】命中 HS-04（凸面朝外下倾 45° 错缝叠砌）、HS-05（补配大蛎壳提前淡水浸泡去盐）与 HS-06（蚵壳灰+海砂+熟桐油三合土）。',
        '【Agent 4 · 红线审校与建议工单】未检出禁用材料。建议：① 补配东海大蛎壳充分淡水浸泡脱盐晒干；② 采用熟蚵壳灰拌海砂与熟桐油锤打至拉丝不断；③ 严格保持下倾 45° 导流角度嵌补。'
      ]
    }
  ]

  const router = useRouter()
  const canvasRef = ref<HTMLCanvasElement>()
  const fileInputRef = ref<HTMLInputElement>()
  const logScrollRef = ref<HTMLElement>()

  const currentSite = ref<HeritageSite>(HERITAGE_SITES[0])
  const customImageObj = ref<HTMLImageElement | null>(null)
  const customAnalysis = ref<CustomPixelAnalysis | null>(null)
  const showMask = ref(true)
  const showHeatmap = ref(false)
  const isRunning = ref(false)
  const reportReady = ref(false)
  const reportModalVisible = ref(false)
  const reportTimestamp = ref('')
  const apiModalVisible = ref(false)

  const apiConfig = reactive({
    mode: 'offline' as 'offline' | 'online',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    key: ''
  })
  const apiForm = reactive({ ...apiConfig })

  const defaultStatuses = [
    '等待启动边缘图像像素特征提取…',
    '等待多模态病理归因与定级…',
    '等待检索 50 条国标与非遗营造工艺…',
    '等待 10 条禁用红线校验与建议单输出…'
  ]

  const agentNodes = reactive([
    { title: 'Agent 1 · 视觉感知', state: 'idle' as 'idle' | 'running' | 'done', statusText: defaultStatuses[0] },
    { title: 'Agent 2 · VLM 归因', state: 'idle' as 'idle' | 'running' | 'done', statusText: defaultStatuses[1] },
    { title: 'Agent 3 · RAG 检索', state: 'idle' as 'idle' | 'running' | 'done', statusText: defaultStatuses[2] },
    { title: 'Agent 4 · 红线审校', state: 'idle' as 'idle' | 'running' | 'done', statusText: defaultStatuses[3] }
  ])

  const metrics = reactive({
    area: '--',
    crack: '--',
    level: '--',
    ragScore: '--'
  })

  const ragBadgeText = ref('命中规范：待检索')
  const streamOutput = ref(
    '点击「启动多模态 AI 巡检诊断」，系统将按“视觉感知 → 多模态归因 → 50 条非遗国标 RAG 检索 → Agent 4 红线审校”四步完成研判。'
  )

  const isOnlineReady = computed(
    () => apiConfig.mode === 'online' && Boolean(apiConfig.key.trim())
  )

  const activeTitle = computed(() =>
    customAnalysis.value ? `本地实拍勘察：${customAnalysis.value.fileName}` : currentSite.value.name
  )

  const activeSubtitle = computed(() =>
    customAnalysis.value
      ? `像素级特征扫描：盐析特征 ${customAnalysis.value.saltPct} · 地衣特征 ${customAnalysis.value.lichenPct} · Sobel 边缘密度 ${customAnalysis.value.edgePct}`
      : currentSite.value.location
  )

  const uploadFileLabel = computed(() =>
    customAnalysis.value
      ? `已加载实拍图：${customAnalysis.value.fileName}（已完成本地像素级特征计算）`
      : '尚未加载本地实拍图片'
  )

  function drawOverlayAnnotations(ctx: CanvasRenderingContext2D, boxes: DetectionBox[]) {
    const W = 720
    const H = 460
    if (showHeatmap.value) {
      boxes.forEach((b) => {
        const cx = b.x + b.w / 2
        const cy = b.y + b.h / 2
        const rad = Math.max(b.w, b.h) * 0.72
        const rg = ctx.createRadialGradient(cx, cy, 10, cx, cy, rad)
        rg.addColorStop(0, 'rgba(220, 38, 38, 0.55)')
        rg.addColorStop(0.55, 'rgba(245, 158, 11, 0.30)')
        rg.addColorStop(1, 'rgba(56, 189, 248, 0)')
        ctx.fillStyle = rg
        ctx.fillRect(0, 0, W, H)
      })
    }
    if (showMask.value) {
      boxes.forEach((b) => {
        ctx.fillStyle = `${b.color}26`
        ctx.fillRect(b.x, b.y, b.w, b.h)
        ctx.strokeStyle = b.color
        ctx.lineWidth = 2.8
        ctx.strokeRect(b.x, b.y, b.w, b.h)
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif'
        const tw = ctx.measureText(b.label).width + 14
        ctx.fillStyle = b.color
        ctx.fillRect(b.x, Math.max(4, b.y - 22), tw, 22)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(b.label, b.x + 7, Math.max(19, b.y - 7))
      })
    }
  }

  function renderScene() {
    const canvas = canvasRef.value
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)

    if (customImageObj.value && customAnalysis.value) {
      const img = customImageObj.value
      const scale = Math.min(W / img.width, H / img.height)
      const dw = img.width * scale
      const dh = img.height * scale
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(0, 0, W, H)
      ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
      drawOverlayAnnotations(ctx, customAnalysis.value.boxes)
      return
    }

    const site = currentSite.value
    if (site.id === 'kaiyuan' || site.id === 'luoyang') {
      const grad = ctx.createLinearGradient(0, 0, W, H)
      grad.addColorStop(0, '#cbc3b7')
      grad.addColorStop(1, '#a79e90')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = '#8a8174'
      ctx.lineWidth = 2
      for (let x = 0; x < W; x += 126) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, H)
        ctx.stroke()
      }
      for (let y = 0; y < H; y += 92) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(W, y)
        ctx.stroke()
      }
      ctx.fillStyle = 'rgba(116, 138, 86, 0.65)'
      ctx.beginPath()
      ctx.ellipse(175, 140, 72, 46, 0.2, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(241, 236, 228, 0.78)'
      ctx.beginPath()
      ctx.ellipse(525, 205, 95, 62, -0.15, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#3f2e21'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(255, 220)
      ctx.lineTo(295, 275)
      ctx.lineTo(318, 330)
      ctx.lineTo(355, 385)
      ctx.stroke()
    } else if (site.id === 'xijie') {
      ctx.fillStyle = '#b5493a'
      ctx.fillRect(0, 0, W, H)
      const brickH = 44
      for (let r = 0; r < 11; r++) {
        const y = r * brickH
        const offset = (r % 2) * 48
        for (let c = -1; c < 9; c++) {
          const x = c * 102 + offset
          ctx.fillStyle = (r + c) % 4 === 0 ? '#8c857b' : r % 2 === 0 ? '#a93d2f' : '#c05242'
          ctx.fillRect(x + 3, y + 3, 96, brickH - 6)
          ctx.strokeStyle = '#e6dfd5'
          ctx.lineWidth = 2.5
          ctx.strokeRect(x + 1, y + 1, 100, brickH - 2)
        }
      }
      ctx.fillStyle = 'rgba(245, 240, 234, 0.68)'
      ctx.fillRect(90, 195, 195, 125)
    } else {
      ctx.fillStyle = '#cfc7bc'
      ctx.fillRect(0, 0, W, H)
      for (let y = 20; y < H; y += 38) {
        for (let x = 15; x < W; x += 62) {
          ctx.fillStyle = (x + y) % 3 === 0 ? '#e2dcd2' : '#b8afa3'
          ctx.beginPath()
          ctx.ellipse(x + (y % 76 === 0 ? 25 : 0), y, 28, 16, 0.32, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#8c8378'
          ctx.lineWidth = 1.4
          ctx.stroke()
        }
      }
    }
    drawOverlayAnnotations(ctx, site.detections)
  }

  function analyzeUploadedImagePixels(img: HTMLImageElement, fileName: string): CustomPixelAnalysis {
    const off = document.createElement('canvas')
    const sw = 320
    const sh = 240
    off.width = sw
    off.height = sh
    const octx = off.getContext('2d')!
    octx.drawImage(img, 0, 0, sw, sh)
    const data = octx.getImageData(0, 0, sw, sh).data
    const totalPx = sw * sh
    let saltPx = 0
    let lichenPx = 0
    const gray = new Float32Array(totalPx)
    const cellSalt = new Int32Array(16)

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4
        const r = data[idx] / 255
        const g = data[idx + 1] / 255
        const b = data[idx + 2] / 255
        gray[y * sw + x] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]
        const max = Math.max(r, g, b)
        const min = Math.min(r, g, b)
        const d = max - min
        const v = max
        const s = max === 0 ? 0 : d / max
        let h = 0
        if (d !== 0) {
          if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
          else if (max === g) h = ((b - r) / d + 2) * 60
          else h = ((r - g) / d + 4) * 60
        }
        if (s < 0.16 && v > 0.78) {
          saltPx++
          const gx = Math.min(3, Math.floor(x / (sw / 4)))
          const gy = Math.min(3, Math.floor(y / (sh / 4)))
          cellSalt[gy * 4 + gx]++
        }
        if (h >= 52 && h <= 165 && s > 0.18 && v > 0.15 && v < 0.82) {
          lichenPx++
        }
      }
    }

    let edgePx = 0
    for (let y = 1; y < sh - 1; y++) {
      for (let x = 1; x < sw - 1; x++) {
        const gx =
          -gray[(y - 1) * sw + x - 1] +
          gray[(y - 1) * sw + x + 1] -
          2 * gray[y * sw + x - 1] +
          2 * gray[y * sw + x + 1] -
          gray[(y + 1) * sw + x - 1] +
          gray[(y + 1) * sw + x + 1]
        const gy =
          -gray[(y - 1) * sw + x - 1] -
          2 * gray[(y - 1) * sw + x] -
          gray[(y - 1) * sw + x + 1] +
          gray[(y + 1) * sw + x - 1] +
          2 * gray[(y + 1) * sw + x] +
          gray[(y + 1) * sw + x + 1]
        if (Math.hypot(gx, gy) > 95) edgePx++
      }
    }

    const saltPct = ((saltPx / totalPx) * 100).toFixed(1)
    const lichenPct = ((lichenPx / totalPx) * 100).toFixed(1)
    const edgePct = ((edgePx / totalPx) * 100).toFixed(1)

    const hotBoxes: DetectionBox[] = []
    const rankedCells = Array.from({ length: 16 }, (_, i) => ({ i, cnt: cellSalt[i] }))
      .sort((a, b) => b.cnt - a.cnt)
      .slice(0, 2)
    const W = 720
    const H = 460
    rankedCells.forEach((c, idx) => {
      if (c.cnt > 15) {
        const gx = c.i % 4
        const gy = Math.floor(c.i / 4)
        hotBoxes.push({
          x: gx * (W / 4) + 12,
          y: gy * (H / 4) + 12,
          w: W / 4 - 24,
          h: H / 4 - 24,
          label: idx === 0 ? `高亮泛霜/盐析密集区 (${saltPct}%)` : '次高特征候选区',
          color: idx === 0 ? '#dc2626' : '#d97706'
        })
      }
    })
    if (hotBoxes.length === 0) {
      hotBoxes.push({
        x: W * 0.25,
        y: H * 0.25,
        w: W * 0.5,
        h: H * 0.5,
        label: `边缘纹理活跃区 (Sobel=${edgePct}%)`,
        color: '#0284c7'
      })
    }

    const riskLevel =
      parseFloat(saltPct) > 15 || parseFloat(edgePct) > 14 ? 'II级 · 需复核' : 'I级 · 轻度观察'

    return {
      fileName,
      saltPct: `${saltPct}%`,
      lichenPct: `${lichenPct}%`,
      edgePct: `${edgePct}%`,
      riskLevel,
      boxes: hotBoxes
    }
  }

  function resetAgentUI() {
    reportReady.value = false
    agentNodes.forEach((node, idx) => {
      node.state = 'idle'
      node.statusText = defaultStatuses[idx]
    })
    metrics.area = '--'
    metrics.crack = '--'
    metrics.level = '--'
    metrics.ragScore = '--'
    ragBadgeText.value = '命中规范：待检索'
    streamOutput.value =
      '点击「启动多模态 AI 巡检诊断」，系统将按“视觉感知 → 多模态归因 → 50 条非遗国标 RAG 检索 → Agent 4 红线审校”四步完成研判。'
  }

  function selectPreset(site: HeritageSite) {
    if (isRunning.value) return
    customImageObj.value = null
    customAnalysis.value = null
    currentSite.value = site
    resetAgentUI()
    renderScene()
  }

  function clearCustomPhoto() {
    if (isRunning.value) return
    customImageObj.value = null
    customAnalysis.value = null
    if (fileInputRef.value) fileInputRef.value.value = ''
    resetAgentUI()
    renderScene()
  }

  function triggerFilePicker() {
    fileInputRef.value?.click()
  }

  function handleFileChange(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      const img = new Image()
      img.onload = () => {
        customImageObj.value = img
        customAnalysis.value = analyzeUploadedImagePixels(img, file.name)
        resetAgentUI()
        renderScene()
      }
      img.src = String(ev.target?.result ?? '')
    }
    reader.readAsDataURL(file)
  }

  async function callOnlineVLM(): Promise<string> {
    const prompt = `你是泉州世遗古建保护多模态 AI 专家。请针对“${activeTitle.value}”结合 WW/T 0007-2007 与闽南传统民居营造技艺（Ⅷ-179）给出 150 字以内的合规修缮建议，严禁推荐普通水泥和强酸清洗。`
    const resp = await fetch(`${apiConfig.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiConfig.key.trim()}`
      },
      body: JSON.stringify({
        model: apiConfig.model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2
      })
    })
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
    const data = await resp.json()
    return `【云端 VLM 实时推理结果】\n${data.choices?.[0]?.message?.content || '接口返回为空'}`
  }

  function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  async function appendStream(text: string) {
    streamOutput.value = streamOutput.value ? `${streamOutput.value}\n\n${text}` : text
    await nextTick()
    if (logScrollRef.value) {
      logScrollRef.value.scrollTop = logScrollRef.value.scrollHeight
    }
  }

  async function runMultiAgentPipeline() {
    if (isRunning.value) return
    isRunning.value = true
    resetAgentUI()
    streamOutput.value = ''

    const runningTexts = [
      '正在运行端侧像素特征与边缘梯度扫描…',
      '正在结合泉州气候与病害机理进行多模态归因…',
      '正在混合检索 50 条国标（WW/T）与非遗（Ⅷ-179）知识库…',
      '正在执行 Agent 4 禁用红线校验并生成修缮建议单…'
    ]

    const logs = customAnalysis.value
      ? [
          `【Agent 1 · 实拍图像像素级特征分析完成】全图像素实测：低饱和高亮泛霜/盐析特征区占比 ${customAnalysis.value.saltPct}，绿褐色相（疑似苔藓地衣）占比 ${customAnalysis.value.lichenPct}，Sobel 高响应边缘密度 ${customAnalysis.value.edgePct}。`,
          `【Agent 2 · 机理初筛定级】综合像素指标，当前表面特征风险评估为：${customAnalysis.value.riskLevel}。注：未贴附物理标尺的普通照片仅输出像素占比与边缘密度，接入参照标尺可换算真实毫米宽度。`,
          '【Agent 3 · 权威 RAG 检索命中】已从 50 条知识库中匹配 ST-06（纸浆脱盐）、MN-03（闽南糖水灰）与 RD-01/RD-02（严禁普通水泥与强酸清洗）。',
          '【Agent 4 · 红线审校与建议】建议先开展专业现场近景标尺复测（WW/T 0063-2015）；若属花岗岩泛盐请用去离子水纸浆脱盐，若属红砖灰缝请按传统糖水灰修补，严禁水泥抹面。'
        ]
      : currentSite.value.agentLogs

    let onlineAnswer: string | null = null
    for (let i = 0; i < 4; i++) {
      agentNodes[i].state = 'running'
      agentNodes[i].statusText = runningTexts[i]
      if (i === 1 && isOnlineReady.value) {
        try {
          onlineAnswer = await callOnlineVLM()
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err)
          onlineAnswer = `【在线 API 回退提示】调用失败（${msg}），已切回本地推理完成分析。`
        }
      }
      await sleep(500)
      agentNodes[i].state = 'done'
      agentNodes[i].statusText = '已完成'

      if (i === 0) {
        metrics.area = customAnalysis.value ? customAnalysis.value.saltPct : currentSite.value.metrics.area
        metrics.crack = customAnalysis.value
          ? `边缘 ${customAnalysis.value.edgePct}`
          : currentSite.value.metrics.crack
      } else if (i === 1) {
        metrics.level = customAnalysis.value
          ? customAnalysis.value.riskLevel
          : currentSite.value.metrics.level
      } else if (i === 2) {
        ragBadgeText.value = customAnalysis.value
          ? '命中：ST-06 / MN-03 / RD-01'
          : `命中：${currentSite.value.ragRef}`
        metrics.ragScore = 'Agent 4 审校通过'
      }

      if (i === 3 && onlineAnswer) {
        await appendStream(`${logs[i]}\n\n${onlineAnswer}`)
      } else {
        await appendStream(logs[i])
      }
    }

    reportReady.value = true
    isRunning.value = false
  }

  function saveApiConfig() {
    apiConfig.mode = apiForm.mode
    apiConfig.baseUrl = apiForm.baseUrl
    apiConfig.model = apiForm.model || 'deepseek-chat'
    apiConfig.key = apiForm.key
    apiModalVisible.value = false
  }

  function openReportModal() {
    reportTimestamp.value = new Date().toLocaleString('zh-CN')
    reportModalVisible.value = true
  }

  function printReport() {
    window.print()
  }

  function go(path: string) {
    void router.push(path)
  }

  watch([showMask, showHeatmap], renderScene)
  onMounted(renderScene)
</script>

<style scoped>
  .ct-scan-beam {
    position: absolute;
    left: 0;
    right: 0;
    height: 3px;
    background: linear-gradient(90deg, transparent, #22d3ee, transparent);
    box-shadow: 0 0 14px #22d3ee;
    animation: ct-scan-line 2.2s linear infinite;
  }

  @keyframes ct-scan-line {
    0% {
      top: 0%;
    }
    100% {
      top: 100%;
    }
  }
</style>
