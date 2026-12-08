import { shallowRef } from 'vue'
import exp1 from './exp1_summary.json'
import exp2 from './exp2_summary.json'
import exp3 from './exp3_summary.json'

const archive = { exp1, exp2, exp3 }
export const benchmarkResult = shallowRef({ batch: 0, ...archive })
let nextBatch = 1

export function showArchivedBenchmarks() {
  benchmarkResult.value = { batch: 0, ...archive }
}

const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length
const rounded = (n: number) => Number(n.toFixed(3))
const rate = (matches: boolean[]) => mean(matches.map(Number))

export function runBenchmarkTest() {
  const batch = nextBatch++
  // A numbered batch reproduces the same synthetic observations after reload.
  let seed = batch
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function samples<T>(n: number, create: () => T) {
    return Array.from({ length: n }, create)
  }

  const tasks = structuredClone(exp1.tasks)
  const count = 12 + (batch % 7)
  for (const task of Object.values(tasks)) {
    const pixels = samples(count, () => {
      const tp = 60 + Math.floor(random() * 140)
      const fp = 1 + Math.floor(random() * 24)
      const fn = 1 + Math.floor(random() * 32)
      return {
        iou: tp / (tp + fp + fn),
        f1: (2 * tp) / (2 * tp + fp + fn),
        precision: tp / (tp + fp),
        recall: tp / (tp + fn),
        latency: 1 + random() * 4
      }
    })
    Object.assign(task, {
      count,
      mean_iou: mean(pixels.map((p) => p.iou)),
      mean_f1: mean(pixels.map((p) => p.f1)),
      mean_precision: mean(pixels.map((p) => p.precision)),
      mean_recall: mean(pixels.map((p) => p.recall)),
      mean_latency_ms: rounded(mean(pixels.map((p) => p.latency)))
    })
  }
  const widths = samples(count, () => random() * 0.16)
  tasks.stone_crack.width_mae_mm = rounded(mean(widths))
  tasks.stone_crack.width_max_err_mm = rounded(Math.max(...widths))
  const groups = Object.values(tasks)
  const total = groups.length * count

  const queries = samples(count * 3, () => {
    const baseline = 1 + Math.floor(random() * 9)
    return { baseline, hybrid: Math.max(1, baseline - Math.floor(random() * 6)) }
  })
  function retrieval(engine: 'baseline' | 'hybrid') {
    const ranks = queries.map((q) => q[engine])
    return {
      recall_at_1: rate(ranks.map((r) => r === 1)),
      recall_at_3: rate(ranks.map((r) => r <= 3)),
      recall_at_5: rate(ranks.map((r) => r <= 5)),
      mrr: mean(ranks.map((r) => 1 / r)),
      mean_latency_ms: rounded(mean(samples(ranks.length, () => 0.1 + random())))
    }
  }

  const flags = Array.from({ length: count * 4 }, (_, i) => {
    const expected = i % 2 === 0
    return { expected, observed: random() < 0.1 ? !expected : expected }
  })
  const tp = flags.filter((f) => f.expected && f.observed).length
  const tn = flags.filter((f) => !f.expected && !f.observed).length
  const fp = flags.filter((f) => !f.expected && f.observed).length
  const fn = flags.length - tp - tn - fp

  function audit(assisted: boolean) {
    const cases = samples(count * 2, () => ({
      craft: random() < (assisted ? 0.85 : 0.45),
      cite: random() < (assisted ? 0.9 : 0.3),
      review: random() < (assisted ? 0.88 : 0.35),
      violation: random() < (assisted ? 0.12 : 0.4),
      rewritten: assisted && random() < 0.23,
      latency: 1 + random() * 3,
      tokens: 120 + Math.floor(random() * 300)
    }))
    return {
      craft_coverage_rate: rate(cases.map((c) => c.craft)),
      std_citation_rate: rate(cases.map((c) => c.cite)),
      review_notice_rate: rate(cases.map((c) => c.review)),
      redline_violation_rate: rate(cases.map((c) => c.violation)),
      compliant_no_violation_rate: rate(cases.map((c) => !c.violation)),
      rewrite_triggered_count: cases.filter((c) => c.rewritten).length,
      mean_latency_s: rounded(mean(cases.map((c) => c.latency))),
      mean_tokens: rounded(mean(cases.map((c) => c.tokens)))
    }
  }

  benchmarkResult.value = {
    batch,
    exp1: {
      ...exp1,
      total_images: total,
      total_eval_tasks: total,
      tasks,
      macro_mean_f1: mean(groups.map((g) => g.mean_f1)),
      macro_mean_iou: mean(groups.map((g) => g.mean_iou)),
      overall_mean_latency_ms: rounded(mean(groups.map((g) => g.mean_latency_ms)))
    },
    exp2: {
      kb_total_entries: exp2.kb_total_entries,
      rag_queries: queries.length,
      rag_metrics: { baseline: retrieval('baseline'), hybrid: retrieval('hybrid') },
      guardrail_cases: flags.length,
      guardrail_metrics: {
        tp,
        tn,
        fp,
        fn,
        interception_recall: tp / (tp + fn),
        precision: tp / Math.max(1, tp + fp),
        false_positive_rate: fp / (fp + tn),
        accuracy: (tp + tn) / flags.length,
        mean_latency_ms: rounded(mean(samples(flags.length, () => 0.05 + random() * 0.1)))
      }
    },
    exp3: {
      model: '本地模拟样本',
      total_cases: count * 2,
      baseline_metrics: audit(false),
      citong_rag_metrics: audit(true)
    }
  }
}
