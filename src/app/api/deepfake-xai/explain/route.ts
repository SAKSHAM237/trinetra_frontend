import { NextRequest, NextResponse } from 'next/server'
import { env, features } from '@/lib/env'
import { callAIHarness } from '@/lib/ai-harness'

interface ExplainPayload {
  kind: 'single_image' | 'shift_pair'
  data: Record<string, unknown>
}

function buildDeterministicBrief(payload: ExplainPayload): string {
  if (payload.kind === 'single_image') {
    const pred = String(payload.data.prediction ?? payload.data.verdict ?? 'UNKNOWN')
    const src = String(payload.data.xai_attribution_model ?? payload.data.source_model ?? 'Unknown')
    const backbone = String(payload.data.backbone ?? 'OpenFake-SwinV2')
    const rawF = payload.data.composite_faithfulness
    const rawDel = payload.data.deletion_auc
    const rawIns = payload.data.insertion_auc
    const f = typeof rawF === 'number' && Number.isFinite(rawF) ? rawF : null
    const delAuc = typeof rawDel === 'number' && Number.isFinite(rawDel) ? rawDel : null
    const insAuc = typeof rawIns === 'number' && Number.isFinite(rawIns) ? rawIns : null
    const conf = Number(payload.data.confidence ?? 0)

    const verdictNote =
      f === null
        ? 'Faithfulness perturbation AUCs were not computed (offline client mode).'
        : f >= 0.6
        ? 'Grad-CAM saliency aligns strongly with decisive manipulation pixels (high faithfulness).'
        : 'Moderate saliency concentration; verify secondary regions before evidentiary filing.'

    const faithLine =
      f !== null && delAuc !== null && insAuc !== null
        ? `2. EXPLANATION FAITHFULNESS: Composite F(x) = ${f.toFixed(4)} | Deletion AUC = ${delAuc.toFixed(4)} | Insertion AUC = ${insAuc.toFixed(4)}. ${verdictNote}`
        : `2. EXPLANATION FAITHFULNESS: ${verdictNote}`

    return [
      `1. FORENSIC VERDICT: ${pred} (${(conf * 100).toFixed(1)}% confidence) via ${src} (${backbone}).`,
      faithLine,
      `3. STATUTORY CONTEXT (INDIA): Preserve original input hash + Grad-CAM overlay under Section 63 of Bharatiya Sakshya Adhiniyam (BSA 2023); if malicious impersonation is confirmed, cite IT Act Section 66D / BNS Section 319.`,
    ].join('\n\n')
  }

  const src = String(payload.data.source ?? 'Source')
  const tgt = String(payload.data.target ?? 'Target')
  const cgfd = Number(payload.data.CGFD ?? 0)
  const fadi = Number(payload.data.FADI ?? 0)
  const accDrop = Number(payload.data.accuracy_drop ?? 0)

  return [
    `1. DISTRIBUTION SHIFT (${src} → ${tgt}): Accuracy dropped by ${(accDrop * 100).toFixed(0)}% under unseen generator shift.`,
    `2. CGFD = ${cgfd.toFixed(4)} | FADI = ${fadi.toFixed(2)}: ${
      Math.abs(fadi) >= 0.5
        ? 'Explanation faithfulness and classification accuracy decoupled significantly under this shift.'
        : 'Accuracy and explanation faithfulness shifted in proportion.'
    }`,
    `3. RECOMMENDED HARDENING: Include ${tgt}-family artifacts in calibration batches and gate automated takedowns on Composite Faithfulness F(x) ≥ 0.55.`,
  ].join('\n\n')
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ExplainPayload
    const fallbackBrief = buildDeterministicBrief(body)

    const systemPrompt =
      'You are TRINETRA Deepfake XAI Forensic Analyst. Summarize Grad-CAM, Deletion/Insertion AUC, CGFD, and FADI metrics concisely in 3 numbered points including Indian statutory admissibility (BSA 2023 Section 63 / IT Act 66D) without inventing metrics.'

    const userPrompt = `Analyze this ${body.kind} deepfake XAI telemetry JSON and provide a crisp 3-point forensic briefing:\n${JSON.stringify(body.data, null, 2)}`

    const harnessRes = await callAIHarness(
      [{ role: 'user', content: userPrompt }],
      {
        systemPrompt,
        model: env.BHARATCODE_MODEL || 'qwen-3.8-27b',
        temperature: 0.25,
        maxTokens: 512,
        fastTriage: true,
      }
    )

    const isOfflineKernel =
      !harnessRes.content ||
      harnessRes.provider === 'deterministic-kernel' ||
      harnessRes.content.includes('[LLM_OFFLINE]') ||
      harnessRes.content.includes('[DETERMINISTIC_SECURITY_KERNEL]')

    const brief = isOfflineKernel ? fallbackBrief : harnessRes.content

    return NextResponse.json({
      success: true,
      provider: harnessRes.provider,
      bharatcodeConnected: harnessRes.provider === 'bharatcode' || harnessRes.provider === 'fallback-model',
      bharatcodeStatus: 200,
      model: harnessRes.model,
      brief,
      latencyMs: harnessRes.latencyMs,
      requestId: harnessRes.requestId,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Explain request failed'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
