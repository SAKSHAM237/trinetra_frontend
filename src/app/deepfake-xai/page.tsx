'use client'

import React, { useState, useEffect, useRef } from 'react'
import { TerminalCard } from '@/components/ui/terminal-card'
import { StatusBadge } from '@/components/ui/status-badge'
import { InfoExplain } from '@/components/ui/InfoExplain'
import { InteractiveMatrixGrid } from '@/components/deepfake-xai/InteractiveMatrixGrid'
import { FaithfulnessCurveChart } from '@/components/deepfake-xai/FaithfulnessCurveChart'
import {
  analyzeImageMultimodal,
  analyzeVideoMultimodal,
  HF_DEEPFAKE_ONNX_MODEL,
  type ModalityBreakdown,
  type VideoFrameAnalysis,
  type FacialZoneScores,
  /* LEGACY DEPRECATED:
  createDemoDeepfakeVideoUrl,
  runLiveAccuracyCheck,
  type AccuracyEvalSummary,
  */
} from '@/lib/multimodal-deepfake'
import type {
  PerGeneratorRow,
  PairwiseRow,
  GradcamSampleItem,
  TestSampleItem,
} from '@/lib/deepfake-xai'
import {
  ScanFace,
  Activity,
  Cpu,
  Layers,
  Play,
  Upload,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FileText,
  ZoomIn,
  X,
  BarChart3,
  BookOpen,
  ShieldCheck,
  Terminal,
  Eye,
  Video,
  Download,
  /* LEGACY DEPRECATED: Award, */
} from 'lucide-react'

interface ApiOverviewResponse {
  success: boolean
  backendConfigured?: boolean
  healthChecked?: boolean
  backendConnected?: boolean
  swinv2Loaded?: boolean
  smaugLoaded?: boolean
  backendDevice?: string | null
  xaiModel?: string | null
  verifierModel?: string | null
  backendError?: string | null
  pythonAvailable: boolean
  pythonVersion: string | null
  bharatcodeEnabled?: boolean
  bharatcodeModel?: string
  perGenerator: PerGeneratorRow[]
  pairwise: PairwiseRow[]
  summaryText: string
  generators: string[]
  gradcamSamples: GradcamSampleItem[]
  testSamples: TestSampleItem[]
  matrices: {
    cgfd: string | null
    fadi: string | null
  }
  sourceDir: 'engine_outputs' | 'public_static'
  lastUpdated: string
  error?: string
}

interface ModelVerdictEntry {
  prob_fake: number | null
  verdict: 'FAKE' | 'REAL' | null
  enabled?: boolean
}

interface SpatialRegionsBreakdown {
  top_eyes_band: number
  center_midface_band: number
  lower_mouth_band: number
  perimeter_background_band: number
  shares_pct?: {
    eyes: number
    midface: number
    mouth: number
    perimeter: number
  }
}

interface SingleImageAnalysis {
  mediaType?: 'image' | 'video'
  source_model?: string
  backbone?: string
  xai_attribution_model?: string
  img_size?: number
  trained_from_cache?: boolean
  verdict?: 'FAKE' | 'REAL'
  prediction: 'FAKE' | 'REAL'
  pred_class?: number
  prob_real: number
  prob_fake: number
  confidence: number
  models?: {
    openfake_swinv2: { prob_fake: number; verdict: 'FAKE' | 'REAL' }
    smaug_ai_detector: ModelVerdictEntry & { enabled: boolean }
  }
  disagreement_warning?: boolean
  spatial_regions?: SpatialRegionsBreakdown
  deletion_auc: number | null
  insertion_auc: number | null
  composite_faithfulness: number | null
  deletion_curve: number[]
  insertion_curve: number[]
  input_image: string
  heatmap_image: string
  overlay_image: string
  modalities?: ModalityBreakdown
  facialZones?: FacialZoneScores
  frames?: VideoFrameAnalysis[]
  durationMs?: number
  latency_ms?: number
  offlineBrowserOnly?: boolean
  fallback_reason?: string | null
  cam_stats?: {
    mean?: number
    peak?: number
    mean_activation?: number
    peak_activation?: number
    high_saliency_ratio?: number
  }
}

type ActiveTab = 'inspector' | 'overview' | 'runner' | 'methodology' /* LEGACY DEPRECATED: | 'accuracy' */

const GENERATOR_PROFILES = [
  {
    name: 'StyleGAN2',
    family: 'GAN Synthesis',
    signature: 'Checkerboard / spectral grid artifacts',
    samples: '150 Real + 150 Fake',
    badge: 'cyan' as const,
  },
  {
    name: 'FaceSwapAE',
    family: 'Autoencoder Face-Swap',
    signature: 'Boundary-ring blending seams',
    samples: '150 Real + 150 Fake',
    badge: 'amber' as const,
  },
  {
    name: 'StableDiffusion',
    family: 'Latent Diffusion',
    signature: 'Smooth-blur high-frequency suppression',
    samples: '150 Real + 150 Fake',
    badge: 'green' as const,
  },
]

const MAX_UPLOAD_RAW_BYTES = 2.5 * 1024 * 1024
const MAX_UPLOAD_DIMENSION = 1600
const DOWNSCALE_JPEG_QUALITY = 0.95

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('Failed to read uploaded image file'))
      }
    }
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read uploaded image file'))
    reader.readAsDataURL(file)
  })
}

async function prepareImageUploadDataUrl(file: File): Promise<string> {
  if (file.size <= MAX_UPLOAD_RAW_BYTES) {
    return readFileAsDataUrl(file)
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Browser could not decode image for downscaling'))
      el.src = objectUrl
    })

    const srcW = img.naturalWidth || img.width
    const srcH = img.naturalHeight || img.height
    if (!srcW || !srcH) {
      throw new Error('Uploaded image reported zero width or height')
    }

    const longest = Math.max(srcW, srcH)
    const scale = longest > MAX_UPLOAD_DIMENSION ? MAX_UPLOAD_DIMENSION / longest : 1
    const targetW = Math.max(1, Math.round(srcW * scale))
    const targetH = Math.max(1, Math.round(srcH * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for photo downscaling')
    }

    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, targetW, targetH)

    let dataUrl = canvas.toDataURL('image/jpeg', DOWNSCALE_JPEG_QUALITY)
    if (dataUrl.length > 4_000_000) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.9)
    }
    return dataUrl
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export default function DeepfakeXaiPage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('inspector')
  const [data, setData] = useState<ApiOverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Overview filters & modals
  const [sourceFilter, setSourceFilter] = useState<string>('ALL')
  const [selectedPair, setSelectedPair] = useState<PairwiseRow | null>(null)
  const [zoomImage, setZoomImage] = useState<{ title: string; url: string } | null>(null)

  // Live Cross-Generator Runner state
  const [studySource, setStudySource] = useState<string>('ALL')
  const [studyBackbone, setStudyBackbone] = useState<'simple' | 'efficientnet_b0'>('simple')
  const [studyEpochs, setStudyEpochs] = useState<number>(4)
  const [studyNEval, setStudyNEval] = useState<number>(15)
  const [studyImgSize, setStudyImgSize] = useState<number>(64)
  const [studyNoPretrained, setStudyNoPretrained] = useState<boolean>(true)
  const [studyFreeze, setStudyFreeze] = useState<boolean>(false)
  const [runningStudy, setRunningStudy] = useState<boolean>(false)
  const [studyLog, setStudyLog] = useState<string>('')
  const [studyError, setStudyError] = useState<string | null>(null)
  const [studyDurationMs, setStudyDurationMs] = useState<number | null>(null)

  // Live Single-Image Inspector state
  const [inspectSampleName, setInspectSampleName] = useState<string>('StyleGAN2_fake_0000.png')
  const [uploadedImageBase64, setUploadedImageBase64] = useState<string | null>(null)
  const [uploadedPreviewName, setUploadedPreviewName] = useState<string | null>(null)
  const [analyzingImage, setAnalyzingImage] = useState<boolean>(false)
  const [imageAnalysis, setImageAnalysis] = useState<SingleImageAnalysis | null>(null)
  const [imageError, setImageError] = useState<string | null>(null)
  const [analysisDurationMs, setAnalysisDurationMs] = useState<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null)
  /* LEGACY DEPRECATED:
  const [generatingDemo, setGeneratingDemo] = useState(false)
  const [evalRunning, setEvalRunning] = useState(false)
  const [evalProgress, setEvalProgress] = useState<{ done: number; total: number; id: string } | null>(null)
  const [evalSummary, setEvalSummary] = useState<AccuracyEvalSummary | null>(null)
  const [evalUseHf, setEvalUseHf] = useState(false)
  */
  const [useHfModel, setUseHfModel] = useState(false)
  const [hfStatusText, setHfStatusText] = useState<string | null>(null)
  const [preparingUpload, setPreparingUpload] = useState<boolean>(false)
  const [checkingEngine, setCheckingEngine] = useState(false)
  const [certMsg, setCertMsg] = useState<string | null>(null)

  // BharatCode AI Forensic Brief state
  const [explaining, setExplaining] = useState(false)
  const [aiBrief, setAiBrief] = useState<{
    brief: string
    provider: string
    model?: string
    note?: string
    requestId?: string
  } | null>(null)

  async function fetchOverview() {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await fetch('/api/deepfake-xai', { cache: 'no-store' })
      const json: ApiOverviewResponse = await res.json()
      if (!json.success) {
        throw new Error(json.error || 'Failed to load Deepfake XAI telemetry')
      }
      setData(json)
      if (json.pairwise.length > 0 && !selectedPair) {
        setSelectedPair(json.pairwise[0])
      }
      if (json.testSamples.length > 0 && !inspectSampleName) {
        setInspectSampleName(json.testSamples[0].filename)
      }
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to fetch data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOverview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleWakeCheckEngine() {
    setCheckingEngine(true)
    setLoadError(null)
    try {
      const res = await fetch('/api/deepfake-xai?checkHealth=1', { cache: 'no-store' })
      const json: ApiOverviewResponse = await res.json()
      if (!json.success) {
        throw new Error(json.error || 'Engine health check failed')
      }
      setData(json)
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach Deepfake XAI engine')
    } finally {
      setCheckingEngine(false)
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setImageError(null)
    if (file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name)) {
      const url = URL.createObjectURL(file)
      setUploadedVideoUrl(url)
      setUploadedImageBase64(null)
      setUploadedPreviewName(file.name)
      return
    }

    setPreparingUpload(true)
    try {
      const dataUrl = await prepareImageUploadDataUrl(file)
      setUploadedVideoUrl(null)
      setUploadedImageBase64(dataUrl)
      setUploadedPreviewName(file.name)
    } catch (err: unknown) {
      // Fallback to raw DataURL only if size stays safely under Vercel's 4.5MB JSON limit
      if (file.size <= 3.2 * 1024 * 1024) {
        try {
          const fallbackUrl = await readFileAsDataUrl(file)
          setUploadedVideoUrl(null)
          setUploadedImageBase64(fallbackUrl)
          setUploadedPreviewName(file.name)
          return
        } catch {
          // handled below
        }
      }
      const msg = err instanceof Error ? err.message : 'Unable to prepare uploaded photo'
      setUploadedImageBase64(null)
      setUploadedPreviewName(null)
      setImageError(`${msg} (file size ${(file.size / (1024 * 1024)).toFixed(1)} MB).`)
    } finally {
      setPreparingUpload(false)
    }
  }

  /* LEGACY DEPRECATED: Demo video synthesizer & broken 24-sample synthetic evaluator
  async function handleLoadDemoVideo() {
    setGeneratingDemo(true)
    setImageError(null)
    try {
      const demoUrl = await createDemoDeepfakeVideoUrl()
      setUploadedVideoUrl(demoUrl)
      setUploadedImageBase64(null)
      setUploadedPreviewName('demo_deepfake_faceswap_2.4s.webm')
    } catch (err: unknown) {
      setImageError(err instanceof Error ? err.message : 'Unable to generate demo video')
    } finally {
      setGeneratingDemo(false)
    }
  }

  async function handleRunAccuracyBenchmark() {
    setEvalRunning(true)
    setEvalProgress({ done: 0, total: 24, id: 'Initializing...' })
    try {
      const summary = await runLiveAccuracyCheck({
        useHfModel: evalUseHf,
        onProgress: (done, total, currentId) => setEvalProgress({ done, total, id: currentId }),
      })
      setEvalSummary(summary)
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Accuracy benchmark failed')
    } finally {
      setEvalRunning(false)
      setEvalProgress(null)
    }
  }
  */

  async function handleExportDeepfakeCert() {
    if (!imageAnalysis) return
    const confPct = typeof imageAnalysis.confidence === 'number' ? (imageAnalysis.confidence * 100).toFixed(1) : '0.0'
    const probFakePct = typeof imageAnalysis.prob_fake === 'number' ? (imageAnalysis.prob_fake * 100).toFixed(1) : '0.0'
    const modelLabel =
      imageAnalysis.xai_attribution_model ?? imageAnalysis.source_model ?? 'TRINETRA Deepfake Verifier'

    const flags: string[] = [`Ensemble Fake Probability: ${probFakePct}%`]
    if (imageAnalysis.models?.openfake_swinv2) {
      const sPct =
        typeof imageAnalysis.models.openfake_swinv2.prob_fake === 'number'
          ? (imageAnalysis.models.openfake_swinv2.prob_fake * 100).toFixed(1)
          : 'N/A'
      flags.push(`OpenFake-SwinV2: ${sPct}% (${imageAnalysis.models.openfake_swinv2.verdict ?? 'N/A'})`)
    }
    if (imageAnalysis.models?.smaug_ai_detector?.enabled && typeof imageAnalysis.models.smaug_ai_detector.prob_fake === 'number') {
      flags.push(
        `Smaug-AI-Image-Detector: ${(imageAnalysis.models.smaug_ai_detector.prob_fake * 100).toFixed(1)}% (${imageAnalysis.models.smaug_ai_detector.verdict ?? 'N/A'})`
      )
    }
    if (typeof imageAnalysis.composite_faithfulness === 'number') {
      flags.push(`SwinV2 Composite Faithfulness F(x): ${imageAnalysis.composite_faithfulness.toFixed(4)}`)
    }
    if (imageAnalysis.disagreement_warning) {
      flags.push('Disagreement Warning: Smaug and SwinV2 diverged by >45% (manual verification required)')
    }
    if (imageAnalysis.modalities) {
      flags.push(`Visual Score: ${(imageAnalysis.modalities.visualScore * 100).toFixed(1)}%`)
      flags.push(`Frequency Score: ${(imageAnalysis.modalities.frequencyScore * 100).toFixed(1)}%`)
      if (imageAnalysis.modalities.temporalScore !== null && imageAnalysis.modalities.temporalScore !== undefined) {
        flags.push(`Temporal Motion Score: ${(imageAnalysis.modalities.temporalScore * 100).toFixed(1)}%`)
      }
    }

    try {
      const res = await fetch('/api/certificate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourcePanel: 'Fake Photo & Deepfake Checker',
          payload: `Media: ${uploadedPreviewName || inspectSampleName} | Type: ${imageAnalysis.mediaType || 'image'} | XAI: ${modelLabel} | Mode: ${imageAnalysis.offlineBrowserOnly ? 'Offline Browser' : 'Remote SwinV2 XAI'}`,
          verdict: imageAnalysis.prediction,
          confidence: `${confPct}%`,
          category: 'DEEPFAKE_FORENSICS',
          flags,
          model: modelLabel,
        }),
      })
      const json = await res.json()
      if (json.success && json.certificate?.downloadUrl) {
        const a = document.createElement('a')
        a.href = json.certificate.downloadUrl
        a.download = `TRINETRA_DEEPFAKE_BSA63_${json.certificate.certId}.pdf`
        a.click()
        setCertMsg(`Issued BSA 2023 §63 Report (${json.certificate.certId})`)
      }
    } catch {
      // silent
    }
  }

  async function handleRunLiveStudy() {
    setRunningStudy(true)
    setStudyError(null)
    setStudyLog(
      `[TRINETRA-XAI] Dispatching cross-generator experiment...\n` +
        `  Source: ${studySource} | Backbone: ${studyBackbone} | Epochs: ${studyEpochs} | Eval/gen: ${studyNEval} | ImgSize: ${studyImgSize}\n`
    )
    setStudyDurationMs(null)

    try {
      const res = await fetch('/api/deepfake-xai/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'study',
          source: studySource,
          backbone: studyBackbone,
          epochs: studyEpochs,
          n_eval: studyNEval,
          img_size: studyImgSize,
          no_pretrained: studyNoPretrained,
          freeze_backbone: studyFreeze,
        }),
      })
      const json = await res.json()
      if (!json.success) {
        throw new Error(json.error || 'Pipeline execution failed')
      }
      setStudyLog(prev => `${prev}\n${json.stdout || '[DONE] Outputs refreshed.'}`)
      setStudyDurationMs(json.durationMs ?? null)
      if (json.results) {
        setData(prev => (prev ? { ...prev, ...json.results } : json.results))
      } else {
        await fetchOverview()
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Execution error'
      setStudyError(msg)
      setStudyLog(prev => `${prev}\n[ERROR] ${msg}`)
    } finally {
      setRunningStudy(false)
    }
  }

  async function handleAnalyzeSingleImage() {
    setAnalyzingImage(true)
    setImageError(null)
    setAnalysisDurationMs(null)
    setHfStatusText(null)
    setCertMsg(null)

    try {
      // 1. Video uploads run 6-Frame Browser Multimodal Video Pipeline (no server video route)
      if (uploadedVideoUrl) {
        const vidRes = await analyzeVideoMultimodal(uploadedVideoUrl, {
          useHfModel,
          onModelProgress: (pct, msg) => setHfStatusText(`${pct}% · ${msg}`),
        })
        setImageAnalysis({
          ...vidRes,
          img_size: 224,
          pred_class: vidRes.prediction === 'FAKE' ? 1 : 0,
          offlineBrowserOnly: true,
          fallback_reason: 'Video uploads bypass the remote image backend and run the 6-frame client browser scanner.',
        })
        setAnalysisDurationMs(vidRes.durationMs)
        setAiBrief(null)
        return
      }

      // 2. Primary Path: Remote OpenFake-SwinV2 + Smaug XAI Backend (Modal / Local :8011 / HF Space)
      // Trigger directly whenever DEEPFAKE_XAI_API_URL is configured (even if sleeping in standby).
      const shouldTryRemote = !useHfModel && Boolean(data?.backendConfigured)
      let bypassReason: string | null = null

      if (useHfModel) {
        bypassReason =
          'Remote OpenFake-SwinV2 + Smaug backend bypassed because "Force Offline Browser ONNX ViT" is checked.'
      } else if (!data) {
        bypassReason = loadError
          ? `Remote OpenFake-SwinV2 + Smaug backend bypassed because engine config failed to load (${loadError}).`
          : 'Remote OpenFake-SwinV2 + Smaug backend bypassed because engine config is still loading.'
      } else if (!data.backendConfigured) {
        bypassReason =
          'Remote OpenFake-SwinV2 + Smaug backend bypassed because DEEPFAKE_XAI_API_URL is not configured on the server.'
      }

      if (shouldTryRemote) {
        try {
          const payload = uploadedImageBase64
            ? { mode: 'analyze_image', imageBase64: uploadedImageBase64 }
            : { mode: 'analyze_image', sampleName: inspectSampleName }
          const res = await fetch('/api/deepfake-xai/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
          const rawText = await res.text()
          let json: Record<string, unknown> = {}
          try {
            json = JSON.parse(rawText) as Record<string, unknown>
          } catch {
            json = {}
          }

          if (res.ok && json.success && json.analysis) {
            const raw = json.analysis as Record<string, unknown>
            const probFake = typeof raw.prob_fake === 'number' ? raw.prob_fake : 0
            const verdict = (raw.verdict ?? raw.prediction ?? (probFake >= 0.5 ? 'FAKE' : 'REAL')) as
              | 'FAKE'
              | 'REAL'
            const models = raw.models as SingleImageAnalysis['models'] | undefined
            const smaugActive = Boolean(models?.smaug_ai_detector?.enabled)

            setData(prev =>
              prev
                ? {
                    ...prev,
                    backendConnected: true,
                    healthChecked: true,
                    swinv2Loaded: true,
                    smaugLoaded: smaugActive,
                    backendError: null,
                  }
                : prev
            )

            setImageAnalysis({
              mediaType: 'image',
              verdict,
              prediction: verdict,
              pred_class: verdict === 'FAKE' ? 1 : 0,
              prob_fake: probFake,
              prob_real:
                typeof raw.prob_real === 'number'
                  ? raw.prob_real
                  : Number((1 - probFake).toFixed(4)),
              confidence:
                typeof raw.confidence === 'number'
                  ? raw.confidence
                  : Number(Math.max(probFake, 1 - probFake).toFixed(4)),
              models,
              disagreement_warning: Boolean(raw.disagreement_warning),
              xai_attribution_model: String(
                raw.xai_attribution_model ?? 'bendavidsteel/openfake-swinv2-base'
              ),
              source_model: String(
                raw.xai_attribution_model ?? raw.source_model ?? 'bendavidsteel/openfake-swinv2-base'
              ),
              backbone: smaugActive
                ? 'OpenFake-SwinV2-Base + Smaug-AI-Image-Detector'
                : 'OpenFake-SwinV2-Base',
              input_image: String(raw.input_image ?? ''),
              heatmap_image: String(raw.heatmap_image ?? ''),
              overlay_image: String(raw.overlay_image ?? ''),
              spatial_regions: raw.spatial_regions as SpatialRegionsBreakdown | undefined,
              deletion_auc: typeof raw.deletion_auc === 'number' ? raw.deletion_auc : null,
              insertion_auc: typeof raw.insertion_auc === 'number' ? raw.insertion_auc : null,
              composite_faithfulness:
                typeof raw.composite_faithfulness === 'number' ? raw.composite_faithfulness : null,
              deletion_curve: Array.isArray(raw.deletion_curve) ? (raw.deletion_curve as number[]) : [],
              insertion_curve: Array.isArray(raw.insertion_curve) ? (raw.insertion_curve as number[]) : [],
              cam_stats: (raw.cam_stats as SingleImageAnalysis['cam_stats']) ?? undefined,
              latency_ms: typeof raw.latency_ms === 'number' ? raw.latency_ms : undefined,
              offlineBrowserOnly: false,
              fallback_reason: null,
            })
            setAnalysisDurationMs(
              typeof raw.latency_ms === 'number'
                ? raw.latency_ms
                : typeof json.durationMs === 'number'
                ? json.durationMs
                : null
            )
            setAiBrief(null)
            return
          }

          const backendMsg =
            (typeof json.error === 'string' && json.error) ||
            (typeof json.detail === 'string' && json.detail) ||
            rawText.slice(0, 220) ||
            res.statusText ||
            'Remote Deepfake XAI backend error'
          bypassReason = `Remote OpenFake-SwinV2 + Smaug backend bypassed (HTTP ${res.status}): ${backendMsg}`
          setImageError(`${bypassReason} — showing offline browser heuristic fallback.`)
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Remote Deepfake XAI backend unreachable'
          bypassReason = `Remote OpenFake-SwinV2 + Smaug backend bypassed (${msg})`
          setImageError(`${bypassReason} — showing offline browser heuristic fallback.`)
        }
      } else if (bypassReason) {
        setImageError(`${bypassReason} Showing offline browser heuristic fallback.`)
      }

      // 3. Offline Browser Fallback (HuggingFace ONNX ViT if enabled, or spatial/frequency heuristics; NO server Grad-CAM)
      const targetSrc = uploadedImageBase64 || `/deepfake-xai/test_samples/${encodeURIComponent(inspectSampleName)}`
      const imgRes = await analyzeImageMultimodal(targetSrc, {
        useHfModel,
        onModelProgress: (pct, msg) => setHfStatusText(`${pct}% · ${msg}`),
      })
      setImageAnalysis({
        ...imgRes,
        img_size: 224,
        pred_class: imgRes.prediction === 'FAKE' ? 1 : 0,
        offlineBrowserOnly: true,
        fallback_reason: bypassReason,
      })
      setAnalysisDurationMs(imgRes.durationMs)
      setAiBrief(null)
    } catch (err: unknown) {
      setImageError(err instanceof Error ? err.message : 'Failed to inspect media')
    } finally {
      setAnalyzingImage(false)
      setHfStatusText(null)
    }
  }

  async function handleGenerateBharatCodeBrief(kind: 'single_image' | 'shift_pair', payloadData: Record<string, unknown>) {
    setExplaining(true)
    try {
      const res = await fetch('/api/deepfake-xai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, data: payloadData }),
      })
      const json = await res.json()
      if (json.success) {
        setAiBrief({
          brief: json.brief,
          provider: json.provider,
          model: json.model,
          note: json.note,
          requestId: json.requestId,
        })
      }
    } catch {
      // handled silently
    } finally {
      setExplaining(false)
    }
  }

  const perGen = data?.perGenerator ?? []
  const pairwise = data?.pairwise ?? []
  const generators = data?.generators ?? ['FaceSwapAE', 'StableDiffusion', 'StyleGAN2']

  const filteredPerGen =
    sourceFilter === 'ALL' ? perGen : perGen.filter(r => r.source === sourceFilter)
  const filteredPairwise =
    sourceFilter === 'ALL' ? pairwise : pairwise.filter(r => r.source === sourceFilter)

  const idRows = perGen.filter(r => r.is_source)
  const oodRows = perGen.filter(r => !r.is_source)
  const avgIdAcc = idRows.length
    ? idRows.reduce((s, r) => s + r.accuracy, 0) / idRows.length
    : 0
  const avgOodAcc = oodRows.length
    ? oodRows.reduce((s, r) => s + r.accuracy, 0) / oodRows.length
    : 0
  const avgFaithfulness = perGen.length
    ? perGen.reduce((s, r) => s + r.faithfulness, 0) / perGen.length
    : 0
  const maxFadi = pairwise.length ? Math.max(...pairwise.map(p => p.FADI)) : 0

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="p-6 rounded-xl bg-white border border-[#E0DDD5] shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <h1 className="text-2xl font-bold text-[#1A1A1A] tracking-tight flex items-center gap-2.5">
              <ScanFace className="text-[#059669] shrink-0" size={24} />
              <span>Fake Photo &amp; Deepfake Checker</span>
            </h1>
            <p className="text-sm text-[#4B5563] leading-relaxed">
              Check any photo or video for AI manipulation, review legacy synthetic benchmark matrices, or inspect spatial attribution.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <InfoExplain
              title="Fake Video & Image Checker"
              whatIsIt="Checks suspicious photos for AI manipulation and highlights facial regions (eyes, mouth, jawline, hairline) that look edited."
              whoShouldUse="Anyone who received a shocking celebrity video, fake KYC selfie, or suspicious photo."
              whatResultMeans="Shows AI-assisted manipulation probability and heatmap highlights. This is a research tool and is not court-proof by itself."
            />
            <button
              type="button"
              onClick={handleWakeCheckEngine}
              disabled={checkingEngine || !data?.backendConfigured}
              title={
                data?.backendConfigured
                  ? 'Manually ping /health to wake or check the remote SwinV2 + Smaug engine'
                  : 'Set DEEPFAKE_XAI_API_URL to enable remote engine health checks'
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#065F46] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Cpu size={13} className={checkingEngine ? 'animate-pulse' : ''} />
              <span>{checkingEngine ? 'Waking Engine...' : 'Wake / Check Engine'}</span>
            </button>
            <button
              onClick={fetchOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#F8F9FA] hover:bg-[#F1F5F9] border border-[#E5E7EB] text-[#1A1A1A] transition-colors cursor-pointer"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              <span>Refresh</span>
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <StatusBadge
            label={
              !data?.backendConfigured
                ? 'Remote XAI Not Configured — Browser Fallback'
                : !data?.healthChecked
                ? 'Remote XAI Standby (Sleeping — Zero Idle Cost)'
                : data.backendConnected
                ? `Live XAI Backend · ${
                    data.swinv2Loaded && data.smaugLoaded
                      ? 'SwinV2 + Smaug Ensemble'
                      : 'OpenFake-SwinV2 Only'
                  }${data.backendDevice ? ` (${data.backendDevice})` : ''}`
                : 'Remote XAI Unreachable — Browser Fallback'
            }
            variant={
              !data?.backendConfigured
                ? 'warning'
                : !data?.healthChecked
                ? 'info'
                : data.backendConnected
                ? 'ok'
                : 'warning'
            }
            blink={Boolean(data?.healthChecked && data?.backendConnected)}
          />
          <StatusBadge
            label={
              !data?.backendConfigured
                ? 'Legacy Synthetic Archive · 3 Generators'
                : !data?.healthChecked
                ? 'Click "Wake / Check Engine" to probe /health'
                : `Verifier: ${data.smaugLoaded ? 'Smaug-AI Active' : 'Smaug Disabled'}`
            }
            variant="info"
          />
          <StatusBadge
            label={data?.bharatcodeEnabled ? `BharatCode AI · ${data.bharatcodeModel ?? 'qwen-3.8-27b'}` : 'BharatCode AI · Not Configured'}
            variant={data?.bharatcodeEnabled ? 'ok' : 'neutral'}
          />
        </div>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-white border border-[#E0DDD5]">
        {[
          { id: 'inspector', label: 'Photo & Video Check', Icon: Eye },
          /* LEGACY DEPRECATED: { id: 'accuracy', label: 'Accuracy Test (24)', Icon: Award }, */
          { id: 'overview', label: 'Benchmark Matrix', Icon: BarChart3 },
          { id: 'runner', label: 'Train Study', Icon: Play },
          { id: 'methodology', label: 'Guide', Icon: BookOpen },
        ].map(({ id, label, Icon }) => {
          const active = activeTab === id
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id as ActiveTab)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#059669] text-white font-semibold border border-[#059669]'
                  : 'text-[#5C645E] hover:text-[#1C201D] hover:bg-slate-50'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      <div className="p-3 sm:p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-amber-800 text-xs flex items-start sm:items-center gap-2.5">
        <AlertTriangle size={15} className="text-[#D97706] shrink-0 mt-0.5 sm:mt-0" />
        <span>
          {data?.healthChecked && data?.backendConnected ? (
            <>
              <strong>OpenFake-SwinV2 Spatial XAI{data.smaugLoaded ? ' + Smaug Ensemble' : ''} Active:</strong>{' '}
              Runs remote PyTorch Grad-CAM and batched Deletion/Insertion faithfulness curves on the server. Results are probabilistic indicators — verify manually before legal action.
            </>
          ) : data?.backendConfigured && !data?.healthChecked ? (
            <>
              <strong>Remote SwinV2 XAI Backend Standby:</strong>{' '}
              Page loads do not ping <code>/health</code> to keep Modal asleep. Click <strong>Wake / Check Engine</strong> to check readiness, or click <strong>Analyze Photo / Video Now</strong> to wake on demand.
            </>
          ) : (
            <>
              <strong>Remote SwinV2 Backend Offline:</strong>{' '}
              Using client-side browser classification fallback (enable the ONNX ViT toggle below for neural inference). Server Grad-CAM &amp; faithfulness curves are unavailable offline.
            </>
          )}
        </span>
      </div>

      {loading && !data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
          <div className="h-24 rounded-2xl bg-slate-50" />
          <div className="h-24 rounded-2xl bg-slate-50" />
          <div className="h-24 rounded-2xl bg-slate-50" />
          <div className="h-24 rounded-2xl bg-slate-50" />
        </div>
      )}

      {loadError && (
        <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs flex items-center gap-2">
          <AlertTriangle size={16} />
          <span>{loadError}</span>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl glass-card space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C645E]">
            In-Distribution Accuracy
          </div>
          <div className="text-2xl font-extrabold text-[#15803D] font-mono">
            {(avgIdAcc * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#5C645E]">Train & test on same generator</div>
        </div>
        <div className="p-4 rounded-2xl glass-card space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C645E]">
            Cross-Generator OOD Acc
          </div>
          <div className="text-2xl font-extrabold text-amber-700 font-mono">
            {(avgOodAcc * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#5C645E]">
            Mean drop: {((avgIdAcc - avgOodAcc) * 100).toFixed(1)}% on unseen fakes
          </div>
        </div>
        <div className="p-4 rounded-2xl glass-card space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C645E]">
            Mean Faithfulness F(x)
          </div>
          <div className="text-2xl font-extrabold text-[#047857] font-mono">
            {avgFaithfulness.toFixed(3)}
          </div>
          <div className="text-[11px] text-[#5C645E]">Composite Deletion + Insertion AUC</div>
        </div>
        <div className="p-4 rounded-2xl glass-card space-y-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#5C645E]">
            Peak FADI Decoupling
          </div>
          <div className="text-2xl font-extrabold text-rose-700 font-mono">
            {maxFadi >= 0 ? `+${maxFadi.toFixed(2)}` : maxFadi.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#5C645E]">Explanation vs Accuracy divergence</div>
        </div>
      </div>

      {/* TAB 1: OVERVIEW & STATIC BENCHMARKS */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Interactive CGFD & FADI Matrices */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <TerminalCard
              title="Cross-Generator Faithfulness Drop (CGFD)"
              label="F(src) − F(target)"
              labelColor="cyan"
            >
              <InteractiveMatrixGrid
                title="Interactive CGFD Heatmap"
                subtitle="Positive = faithfulness collapses on unseen generator; negative = explanation sharpness holds or rises."
                metric="CGFD"
                generators={generators}
                pairwise={pairwise}
                onSelectPair={setSelectedPair}
              />
            </TerminalCard>

            <TerminalCard
              title="Faithfulness-Accuracy Decoupling Index (FADI)"
              label="norm(CGFD) − norm(ΔAcc)"
              labelColor="amber"
            >
              <InteractiveMatrixGrid
                title="Interactive FADI Heatmap"
                subtitle="Highlights pairs where accuracy and Grad-CAM faithfulness diverge under distribution shift."
                metric="FADI"
                generators={generators}
                pairwise={pairwise}
                onSelectPair={setSelectedPair}
              />
            </TerminalCard>
          </div>

          {/* Selected Pair Telemetry Inspector */}
          {selectedPair && (
            <div className="p-5 rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#047857]">
                  Selected Shift Vector Inspection
                </div>
                <div className="text-base font-bold text-[#1C201D] font-mono">
                  {selectedPair.source} <span className="text-[#059669]">→</span> {selectedPair.target}
                </div>
                <p className="text-xs text-[#444B46]">
                  Accuracy shifted from{' '}
                  <strong className="text-[#1C201D]">{(selectedPair.src_accuracy * 100).toFixed(0)}%</strong> to{' '}
                  <strong className="text-amber-700">
                    {(selectedPair.target_accuracy * 100).toFixed(0)}%
                  </strong>
                  , while Composite Faithfulness moved from{' '}
                  <strong className="text-[#1C201D]">{selectedPair.src_faithfulness.toFixed(3)}</strong> to{' '}
                  <strong className="text-[#047857]">
                    {selectedPair.target_faithfulness.toFixed(3)}
                  </strong>
                  .
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0 font-mono text-xs">
                <div className="px-3.5 py-2 rounded-xl bg-slate-100 border border-[#E0DDD5] text-center">
                  <div className="text-[10px] text-[#5C645E]">CGFD</div>
                  <div className="text-sm font-bold text-[#047857]">
                    {selectedPair.CGFD >= 0 ? `+${selectedPair.CGFD.toFixed(4)}` : selectedPair.CGFD.toFixed(4)}
                  </div>
                </div>
                <div className="px-3.5 py-2 rounded-xl bg-slate-100 border border-[#E0DDD5] text-center">
                  <div className="text-[10px] text-[#5C645E]">FADI</div>
                  <div className="text-sm font-bold text-amber-700">
                    {selectedPair.FADI >= 0 ? `+${selectedPair.FADI.toFixed(2)}` : selectedPair.FADI.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Rendered Matplotlib Matrix PNGs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {data?.matrices.cgfd && (
              <TerminalCard
                title="Generated Matplotlib Matrix — CGFD"
                label="outputs/cgfd_matrix.png"
                labelColor="white"
              >
                <div
                  className="relative group rounded-xl overflow-hidden bg-white p-2 cursor-pointer"
                  onClick={() =>
                    setZoomImage({ title: 'CGFD Matrix Heatmap', url: data.matrices.cgfd! })
                  }
                >
                  <img
                    src={data.matrices.cgfd}
                    alt="CGFD Matrix"
                    className="w-full h-auto rounded-lg"
                  />
                  <div className="absolute top-4 right-4 p-1.5 rounded-lg bg-slate-100 text-[#1C201D] opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn size={16} />
                  </div>
                </div>
              </TerminalCard>
            )}
            {data?.matrices.fadi && (
              <TerminalCard
                title="Generated Matplotlib Matrix — FADI"
                label="outputs/fadi_matrix.png"
                labelColor="white"
              >
                <div
                  className="relative group rounded-xl overflow-hidden bg-white p-2 cursor-pointer"
                  onClick={() =>
                    setZoomImage({ title: 'FADI Matrix Heatmap', url: data.matrices.fadi! })
                  }
                >
                  <img
                    src={data.matrices.fadi}
                    alt="FADI Matrix"
                    className="w-full h-auto rounded-lg"
                  />
                  <div className="absolute top-4 right-4 p-1.5 rounded-lg bg-slate-100 text-[#1C201D] opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn size={16} />
                  </div>
                </div>
              </TerminalCard>
            )}
          </div>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-[#444B46]">
              FILTER BY TRAINING SOURCE GENERATOR:
            </div>
            <div className="flex flex-wrap gap-2">
              {['ALL', ...generators].map(g => (
                <button
                  key={g}
                  onClick={() => setSourceFilter(g)}
                  className={`px-3 py-1.5 rounded-full text-xs font-mono transition-all cursor-pointer ${
                    sourceFilter === g
                      ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-white font-semibold'
                      : 'bg-slate-50 border border-[#E0DDD5] text-[#5C645E] hover:text-[#1C201D]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          {/* Pairwise CGFD & FADI Table */}
          <TerminalCard
            title="Pairwise Cross-Generator Shift Metrics (CGFD & FADI)"
            label={`${filteredPairwise.length} PAIRS`}
            labelColor="green"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[#E0DDD5] text-[10px] text-[#5C645E] uppercase">
                    <th className="py-2.5 pr-4">Source (Train)</th>
                    <th className="py-2.5 pr-4">Target (Test)</th>
                    <th className="py-2.5 pr-4">Acc (Src → Tgt)</th>
                    <th className="py-2.5 pr-4">Acc Drop</th>
                    <th className="py-2.5 pr-4">Faithfulness (Src → Tgt)</th>
                    <th className="py-2.5 pr-4">CGFD</th>
                    <th className="py-2.5">FADI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0DDD5]">
                  {filteredPairwise.map((row, idx) => (
                    <tr
                      key={`${row.source}-${row.target}-${idx}`}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2.5 pr-4 text-[#1C201D] font-semibold">{row.source}</td>
                      <td className="py-2.5 pr-4 text-[#047857]">{row.target}</td>
                      <td className="py-2.5 pr-4 text-[#444B46]">
                        {(row.src_accuracy * 100).toFixed(0)}% → {(row.target_accuracy * 100).toFixed(0)}%
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] border ${
                            row.accuracy_drop >= 0.4
                              ? 'bg-[#FEF2F2] border-[#FECACA] text-rose-700'
                              : 'bg-[#ECFDF5] border-[#A7F3D0] text-emerald-700'
                          }`}
                        >
                          {row.accuracy_drop >= 0 ? `+${(row.accuracy_drop * 100).toFixed(0)}%` : `${(row.accuracy_drop * 100).toFixed(0)}%`}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-[#444B46]">
                        {row.src_faithfulness.toFixed(3)} → {row.target_faithfulness.toFixed(3)}
                      </td>
                      <td className="py-2.5 pr-4 font-bold text-[#047857]">
                        {row.CGFD >= 0 ? `+${row.CGFD.toFixed(4)}` : row.CGFD.toFixed(4)}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            row.FADI >= 0.5
                              ? 'bg-amber-500/15 border-[#FDE68A] text-amber-700'
                              : row.FADI <= -0.5
                              ? 'bg-[#F2F1EC] border-[#E0DDD5] text-[#047857]'
                              : 'bg-slate-50 border-[#E0DDD5] text-[#444B46]'
                          }`}
                        >
                          {row.FADI >= 0 ? `+${row.FADI.toFixed(2)}` : row.FADI.toFixed(2)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TerminalCard>

          {/* Per-Generator Accuracy vs Faithfulness Table */}
          <TerminalCard
            title="Per-Generator Evaluation Matrix"
            label={`${filteredPerGen.length} EVALUATIONS`}
            labelColor="cyan"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[#E0DDD5] text-[10px] text-[#5C645E] uppercase">
                    <th className="py-2.5 pr-4">Source</th>
                    <th className="py-2.5 pr-4">Evaluated On</th>
                    <th className="py-2.5 pr-4">Regime</th>
                    <th className="py-2.5 pr-4">Accuracy</th>
                    <th className="py-2.5 pr-4">Faithfulness F(x)</th>
                    <th className="py-2.5">Samples</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E0DDD5]">
                  {filteredPerGen.map((row, idx) => (
                    <tr key={`${row.source}-${row.evaluated_on}-${idx}`} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-4 text-[#1C201D] font-semibold">{row.source}</td>
                      <td className="py-2.5 pr-4 text-[#1C201D]">{row.evaluated_on}</td>
                      <td className="py-2.5 pr-4">
                        <StatusBadge
                          label={row.is_source ? 'IN-DISTRIBUTION' : 'OOD SHIFT'}
                          variant={row.is_source ? 'ok' : 'warning'}
                        />
                      </td>
                      <td className="py-2.5 pr-4 text-emerald-700 font-bold">
                        {(row.accuracy * 100).toFixed(1)}%
                      </td>
                      <td className="py-2.5 pr-4 text-[#047857] font-bold">
                        {row.faithfulness.toFixed(4)}
                      </td>
                      <td className="py-2.5 text-[#5C645E]">{row.n_eval}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </TerminalCard>

          {/* Grad-CAM Explanation Overlays Gallery */}
          <TerminalCard
            title="Grad-CAM Saliency Overlays (Legacy Synthetic Stress-Test Archive)"
            label={`${data?.gradcamSamples.length ?? 0} OVERLAYS`}
            labelColor="amber"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(data?.gradcamSamples ?? []).map(item => (
                <div
                  key={item.filename}
                  onClick={() => setZoomImage({ title: item.filename, url: item.url })}
                  className="group p-3 rounded-xl bg-slate-50 border border-[#E0DDD5] hover:border-[#A7F3D0] transition-all cursor-pointer space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#047857] font-semibold">{item.generator}</span>
                    <span className="text-[#5C645E] truncate max-w-[160px]">{item.filename}</span>
                  </div>
                  <div className="rounded-lg overflow-hidden bg-white p-1">
                    <img src={item.url} alt={item.filename} className="w-full h-auto rounded" />
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-[#5C645E]">
                    <span>Input vs Grad-CAM Jet Map</span>
                    <span className="flex items-center gap-1 text-[#047857] group-hover:underline">
                      <ZoomIn size={12} /> Inspect
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </TerminalCard>

          {/* Raw summary.txt Console */}
          {data?.summaryText && (
            <TerminalCard title="Pipeline Summary Report (summary.txt)" label="VERIFIED OUTPUT" labelColor="white">
              <pre className="p-4 rounded-xl bg-slate-50 border border-[#E0DDD5] text-[11px] font-mono text-emerald-700 overflow-x-auto leading-relaxed">
                {data.summaryText}
              </pre>
            </TerminalCard>
          )}
        </div>
      )}

      {/* TAB 2: LIVE SINGLE-IMAGE GRAD-CAM & FAITHFULNESS INSPECTOR */}
      {activeTab === 'inspector' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Configuration & Upload */}
            <div className="lg:col-span-5 space-y-5">
              <TerminalCard
                title="Live Image & XAI Pipeline Selection"
                label="SWINV2 + SMAUG"
                labelColor="cyan"
              >
                <div className="space-y-5">
                  <div className="p-3.5 rounded-xl bg-[#F2F1EC] border border-[#E0DDD5] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-mono text-[#444B46] uppercase font-semibold">
                        1. Active Forensic Architecture
                      </div>
                      <button
                        type="button"
                        onClick={handleWakeCheckEngine}
                        disabled={checkingEngine || !data?.backendConfigured}
                        className="px-2.5 py-1 rounded-md bg-white hover:bg-[#ECFDF5] border border-[#E0DDD5] text-[10px] font-mono font-semibold text-[#065F46] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {checkingEngine ? 'Waking...' : 'Wake / Check Engine'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 rounded-lg bg-white border border-[#E0DDD5]">
                        <div className="text-[10px] font-mono text-[#059669] uppercase">Primary Spatial XAI</div>
                        <div className="font-bold text-[#1C201D] truncate">OpenFake-SwinV2-Base</div>
                        <div className="text-[10px] text-[#5C645E]">
                          {!data?.backendConfigured
                            ? 'Not Configured · Browser Fallback'
                            : !data?.healthChecked
                            ? 'Standby · Ready on Analyze'
                            : data.swinv2Loaded
                            ? 'Loaded · Grad-CAM + AUC'
                            : 'Offline · Fallback Mode'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-white border border-[#E0DDD5]">
                        <div className="text-[10px] font-mono text-[#047857] uppercase">Ensemble Verifier (65%)</div>
                        <div className="font-bold text-[#1C201D] truncate">Smaug-AI-Image-Detector</div>
                        <div className="text-[10px] text-[#5C645E]">
                          {!data?.backendConfigured
                            ? 'Not Configured'
                            : !data?.healthChecked
                            ? 'Standby · Unchecked'
                            : data.smaugLoaded
                            ? 'Loaded · Ensemble Active'
                            : 'Disabled / Offline'}
                        </div>
                      </div>
                    </div>
                    {data?.backendError && !data.backendConnected && (
                      <div className="text-[10px] font-mono text-amber-700">
                        Backend status: {data.backendError}
                      </div>
                    )}
                  </div>

                  {/* Upload or Pick Sample */}
                  <div className="space-y-2.5">
                    <label className="text-[11px] font-mono text-[#444B46] uppercase">
                      2. Target Photo or Video (Upload or Bundled Sample)
                    </label>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,video/mp4,video/webm,video/quicktime"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="py-2.5 px-3 rounded-xl border border-dashed border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46] text-xs font-medium flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <Upload size={14} />
                        <span className="truncate">
                          {uploadedPreviewName
                            ? uploadedPreviewName
                            : 'Upload Photo / Video'}
                        </span>
                      </button>

                      {/* LEGACY DEPRECATED: Cartoon demo video synthesizer removed
                      <button
                        type="button"
                        onClick={handleLoadDemoVideo}
                        disabled={generatingDemo}
                        className="py-2.5 px-3 rounded-xl border border-[#FDE68A] bg-[#FEF3C7]/70 hover:bg-[#FEF3C7] text-[#92400E] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                      >
                        <Video size={14} />
                        <span>{generatingDemo ? 'Synthesizing...' : 'Load Demo Deepfake Video (2.4s)'}</span>
                      </button>
                      */}
                    </div>

                    {uploadedVideoUrl && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-2">
                        <video
                          src={uploadedVideoUrl}
                          controls
                          muted
                          playsInline
                          className="w-full max-h-44 rounded-lg bg-[#1A1A1A]"
                        />
                        <div className="flex items-center justify-between text-[11px] font-mono px-1 text-[#065F46]">
                          <span>Video ready for 6-frame M3+M4+M5 scan</span>
                          <button
                            type="button"
                            onClick={() => {
                              setUploadedVideoUrl(null)
                              setUploadedPreviewName(null)
                            }}
                            className="text-[#444B46] hover:text-[#1C201D] underline cursor-pointer"
                          >
                            Clear video
                          </button>
                        </div>
                      </div>
                    )}

                    {uploadedImageBase64 && (
                      <div className="flex items-center justify-between text-[11px] font-mono px-3 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-emerald-700">
                        <span>Custom upload active</span>
                        <button
                          onClick={() => {
                            setUploadedImageBase64(null)
                            setUploadedPreviewName(null)
                          }}
                          className="text-[#444B46] hover:text-[#1C201D] underline cursor-pointer"
                        >
                          Use sample instead
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {(data?.testSamples ?? []).map(sample => {
                        const selected = !uploadedImageBase64 && !uploadedVideoUrl && inspectSampleName === sample.filename
                        return (
                          <button
                            key={sample.filename}
                            type="button"
                            onClick={() => {
                              setUploadedVideoUrl(null)
                              setUploadedImageBase64(null)
                              setUploadedPreviewName(null)
                              setInspectSampleName(sample.filename)
                            }}
                            className={`p-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                              selected
                                ? 'bg-[#ECFDF5] border-[#059669] text-[#1A1A1A] ring-2 ring-[#059669]/20'
                                : 'bg-slate-50 border-[#E0DDD5] text-[#5C645E] hover:border-[#059669]'
                            }`}
                          >
                            <img
                              src={sample.url}
                              alt={sample.filename}
                              className="w-full h-14 object-cover rounded-lg mb-1"
                            />
                            <div className="text-[10px] font-mono truncate font-semibold text-[#1C201D]">
                              {sample.generator}
                            </div>
                            <div
                              className={`text-[9px] font-mono uppercase ${
                                sample.label === 'fake' ? 'text-rose-700' : 'text-emerald-700'
                              }`}
                            >
                              {sample.label}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {/* Open-Source HuggingFace ViT Model Toggle */}
                  <div className="p-3 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-1.5">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useHfModel}
                        onChange={(e) => setUseHfModel(e.target.checked)}
                        className="mt-0.5 rounded border-[#D1D5DB] text-[#059669] focus:ring-[#059669]"
                      />
                      <div className="space-y-0.5">
                        <div className="text-xs font-semibold text-[#1C201D]">
                          Force Offline Browser ONNX ViT (~54MB WASM)
                        </div>
                        <div className="text-[10px] font-mono text-[#5C645E]">
                          {HF_DEEPFAKE_ONNX_MODEL} · runs locally without server Grad-CAM / faithfulness curves
                        </div>
                      </div>
                    </label>
                    {hfStatusText && (
                      <div className="text-[10px] font-mono text-[#059669] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-2.5 py-1">
                        {hfStatusText}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleAnalyzeSingleImage}
                    disabled={analyzingImage || preparingUpload}
                    className="w-full py-3 px-4 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-bold tracking-wide flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                  >
                    {preparingUpload ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" />
                        <span>Optimizing Large Photo for Forensic Upload...</span>
                      </>
                    ) : analyzingImage ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" />
                        <span>Running Multimodal Detection (Visual + Temporal + FFT)...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={15} />
                        <span>Analyze Photo / Video Now</span>
                      </>
                    )}
                  </button>

                  {imageError && (
                    <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs">
                      {imageError}
                    </div>
                  )}
                </div>
              </TerminalCard>
            </div>

            {/* Right Results & Curves */}
            <div className="lg:col-span-7 space-y-5">
              <TerminalCard
                title="Live Grad-CAM & Faithfulness Diagnostic Output"
                label={
                  imageAnalysis
                    ? `${imageAnalysis.prediction} · ${
                        typeof imageAnalysis.confidence === 'number'
                          ? (imageAnalysis.confidence * 100).toFixed(1)
                          : '0.0'
                      }%`
                    : 'AWAITING RUN'
                }
                labelColor={
                  imageAnalysis
                    ? imageAnalysis.prediction === 'FAKE'
                      ? 'red'
                      : 'green'
                    : 'white'
                }
              >
                {!imageAnalysis ? (
                  <div className="py-16 text-center space-y-3">
                    <ScanFace size={40} className="mx-auto text-[#059669]/70" />
                    <div className="text-sm font-semibold text-[#1C201D]">
                      Upload an image or select a sample, then run Live XAI Inspection
                    </div>
                    <p className="text-xs text-[#5C645E] max-w-md mx-auto">
                      Computes real-time OpenFake-SwinV2 Grad-CAM saliency attribution, batched
                      Deletion/Insertion faithfulness curves, and Smaug-AI-Image-Detector ensemble verification.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Offline Browser Badge */}
                    {(imageAnalysis.offlineBrowserOnly || !imageAnalysis.xai_attribution_model) && (
                      <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-amber-900 text-xs space-y-1">
                        <div className="flex items-center gap-2 font-semibold">
                          <AlertTriangle size={15} className="text-[#D97706] shrink-0" />
                          <span>Offline Browser Classification Only — No Server Grad-CAM</span>
                        </div>
                        {imageAnalysis.fallback_reason && (
                          <div className="text-[11px] text-amber-800 pl-6">
                            {imageAnalysis.fallback_reason}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Disagreement Warning Banner (>45% divergence between Smaug & SwinV2) */}
                    {imageAnalysis.disagreement_warning && (
                      <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs flex items-start gap-2.5">
                        <AlertTriangle size={16} className="text-[#DC2626] shrink-0 mt-0.5" />
                        <div>
                          <strong>Model Disagreement Warning (&gt;45% divergence):</strong>{' '}
                          <code>Smaug-AI-Image-Detector</code> and <code>OpenFake-SwinV2</code> strongly disagree on this image.
                          This commonly happens on UI screenshots, compressed social-media crops, or text-heavy graphics — verify manually.
                        </div>
                      </div>
                    )}

                    {/* Verdict + Metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-xl bg-slate-50 border border-[#E0DDD5]">
                        <div className="text-[10px] font-mono text-[#5C645E]">
                          {imageAnalysis.offlineBrowserOnly || !imageAnalysis.xai_attribution_model
                            ? 'OFFLINE HEURISTIC (BACKEND BYPASSED)'
                            : 'ENSEMBLE VERDICT'}
                        </div>
                        <div
                          className={`text-lg font-extrabold font-mono ${
                            imageAnalysis.prediction === 'FAKE' ? 'text-[#DC2626]' : 'text-[#15803D]'
                          }`}
                        >
                          {imageAnalysis.prediction}
                        </div>
                        <div className="text-[10px] font-mono text-[#5C645E]">
                          P(fake)=
                          {typeof imageAnalysis.prob_fake === 'number'
                            ? (imageAnalysis.prob_fake * 100).toFixed(1)
                            : '0.0'}
                          %
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-[#E0DDD5]">
                        <div className="text-[10px] font-mono text-[#5C645E]">FAITHFULNESS F(x)</div>
                        <div className="text-lg font-extrabold font-mono text-[#047857]">
                          {typeof imageAnalysis.composite_faithfulness === 'number'
                            ? imageAnalysis.composite_faithfulness.toFixed(4)
                            : 'N/A'}
                        </div>
                        <div className="text-[10px] font-mono text-[#5C645E]">0.5·(1−Del)+0.5·Ins</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-[#E0DDD5]">
                        <div className="text-[10px] font-mono text-[#5C645E]">DELETION AUC</div>
                        <div className="text-lg font-extrabold font-mono text-rose-700">
                          {typeof imageAnalysis.deletion_auc === 'number'
                            ? imageAnalysis.deletion_auc.toFixed(4)
                            : 'N/A'}
                        </div>
                        <div className="text-[10px] font-mono text-[#5C645E]">Lower = sharper</div>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-[#E0DDD5]">
                        <div className="text-[10px] font-mono text-[#5C645E]">INSERTION AUC</div>
                        <div className="text-lg font-extrabold font-mono text-emerald-700">
                          {typeof imageAnalysis.insertion_auc === 'number'
                            ? imageAnalysis.insertion_auc.toFixed(4)
                            : 'N/A'}
                        </div>
                        <div className="text-[10px] font-mono text-[#5C645E]">Higher = sharper</div>
                      </div>
                    </div>

                    {/* Dual-Model Ensemble Breakdown (Smaug + OpenFake-SwinV2) */}
                    {imageAnalysis.models && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F2F1EC] border border-[#E0DDD5]">
                        <div className="p-3 rounded-lg bg-white border border-[#E0DDD5] space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono text-[#5C645E] uppercase">
                            <span>Smaug-AI-Image-Detector</span>
                            <span>{imageAnalysis.models.smaug_ai_detector.enabled ? '65% Weight' : 'Disabled'}</span>
                          </div>
                          <div className="flex items-baseline justify-between">
                            <span className="text-base font-bold font-mono text-[#1C201D]">
                              {imageAnalysis.models.smaug_ai_detector.enabled &&
                              typeof imageAnalysis.models.smaug_ai_detector.prob_fake === 'number'
                                ? `${(imageAnalysis.models.smaug_ai_detector.prob_fake * 100).toFixed(1)}% Fake`
                                : 'Not Loaded'}
                            </span>
                            {imageAnalysis.models.smaug_ai_detector.verdict && (
                              <StatusBadge
                                label={imageAnalysis.models.smaug_ai_detector.verdict}
                                variant={
                                  imageAnalysis.models.smaug_ai_detector.verdict === 'FAKE'
                                    ? 'critical'
                                    : 'ok'
                                }
                              />
                            )}
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-white border border-[#E0DDD5] space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono text-[#5C645E] uppercase">
                            <span>OpenFake-SwinV2-Base</span>
                            <span>
                              {imageAnalysis.models.smaug_ai_detector.enabled ? '35% Weight · XAI' : '100% Weight · XAI'}
                            </span>
                          </div>
                          <div className="flex items-baseline justify-between">
                            <span className="text-base font-bold font-mono text-[#1C201D]">
                              {typeof imageAnalysis.models.openfake_swinv2.prob_fake === 'number'
                                ? `${(imageAnalysis.models.openfake_swinv2.prob_fake * 100).toFixed(1)}% Fake`
                                : 'N/A'}
                            </span>
                            <StatusBadge
                              label={imageAnalysis.models.openfake_swinv2.verdict}
                              variant={
                                imageAnalysis.models.openfake_swinv2.verdict === 'FAKE'
                                  ? 'critical'
                                  : 'ok'
                              }
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* M3 Visual / M4 Temporal / M5 Frequency Modalities Breakdown */}
                    {imageAnalysis.modalities && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#F2F1EC] border border-[#E0DDD5]">
                        <div>
                          <div className="text-[10px] font-mono text-[#5C645E] uppercase">M3 Visual Detection</div>
                          <div className="text-sm font-bold text-[#1C201D] mt-0.5">
                            {(imageAnalysis.modalities.visualScore * 100).toFixed(1)}% Risk
                          </div>
                          <div className="text-[10px] text-[#5C645E]">
                            {imageAnalysis.modalities.hfModelUsed ? 'HF ViT + Seam' : 'Spatial Seam'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-mono text-[#5C645E] uppercase">M4 Temporal Motion</div>
                          <div className="text-sm font-bold text-[#1C201D] mt-0.5">
                            {imageAnalysis.modalities.temporalScore !== null
                              ? `${(imageAnalysis.modalities.temporalScore * 100).toFixed(1)}% Flicker`
                              : 'Single Image'}
                          </div>
                          <div className="text-[10px] text-[#5C645E]">
                            {imageAnalysis.modalities.temporalScore !== null ? '6-Frame Delta' : 'Upload video for temporal'}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-mono text-[#5C645E] uppercase">M5 Frequency / FFT</div>
                          <div className="text-sm font-bold text-[#1C201D] mt-0.5">
                            {(imageAnalysis.modalities.frequencyScore * 100).toFixed(1)}% Anomaly
                          </div>
                          <div className="text-[10px] text-[#059669] font-medium truncate">
                            {imageAnalysis.modalities.detectedArtifact}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Video Keyframe Timeline Strip (When Video Analyzed) */}
                    {imageAnalysis.frames && imageAnalysis.frames.length > 0 && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#1C201D]">
                            Video Frame-by-Frame Inspection ({imageAnalysis.frames.length} Sampled Frames)
                          </span>
                          <span className="text-[11px] font-medium text-[#DC2626]">
                            {imageAnalysis.frames.filter(f => f.flagged).length} Flagged Frames
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                          {imageAnalysis.frames.map(fr => (
                            <div
                              key={fr.frameIndex}
                              className={`p-1.5 rounded-lg border text-center space-y-1 ${
                                fr.flagged ? 'bg-[#FEF2F2] border-[#FECACA]' : 'bg-white border-[#E0DDD5]'
                              }`}
                            >
                              <img src={fr.overlayUrl} alt={`Frame ${fr.frameIndex}`} className="w-full h-16 object-cover rounded" />
                              <div className="text-[10px] font-mono text-[#1C201D]">t={fr.timestampSec}s</div>
                              <div className={`text-[10px] font-bold ${fr.flagged ? 'text-[#DC2626]' : 'text-[#15803D]'}`}>
                                {(fr.fakeProb * 100).toFixed(0)}% {fr.flagged ? 'FAKE' : 'OK'}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 3-Panel Visual Breakdown */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#1C201D]">
                          {imageAnalysis.offlineBrowserOnly
                            ? 'Client Spatial/Spectral Overlay (Offline — No Server Grad-CAM)'
                            : 'OpenFake-SwinV2 Spatial XAI'}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[10px] font-mono text-[#047857]">
                          {imageAnalysis.xai_attribution_model ?? 'Client Heuristic'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        {[
                          { label: 'Original Input', src: imageAnalysis.input_image },
                          { label: 'Grad-CAM Jet Map', src: imageAnalysis.heatmap_image },
                          { label: 'Saliency Overlay', src: imageAnalysis.overlay_image },
                        ].map(panel => (
                          <div
                            key={panel.label}
                            className="p-2 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-1.5"
                          >
                            <img
                              src={panel.src}
                              alt={panel.label}
                              className="w-full aspect-square object-cover rounded-lg"
                            />
                            <div className="text-[10px] font-mono text-center text-[#444B46]">
                              {panel.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Server OpenFake-SwinV2 Spatial Regions Attribution */}
                    {imageAnalysis.spatial_regions && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-[#1A1A1A] font-serif">
                              OpenFake-SwinV2 Spatial XAI — Region Activation
                            </div>
                            <div className="text-[11px] text-[#6B7280]">
                              Mean Grad-CAM activation across spatial image bands (`swinv2.layernorm`)
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-50 border border-[#A7F3D0] text-[10px] font-mono text-[#059669]">
                            OPENFAKE-SWINV2 SPATIAL XAI
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          {[
                            {
                              zone: 'Top / Eyes Band',
                              raw: imageAnalysis.spatial_regions.top_eyes_band,
                              share: imageAnalysis.spatial_regions.shares_pct?.eyes,
                              artifact: 'Upper facial / ocular region',
                            },
                            {
                              zone: 'Center / Midface Band',
                              raw: imageAnalysis.spatial_regions.center_midface_band,
                              share: imageAnalysis.spatial_regions.shares_pct?.midface,
                              artifact: 'Nose, cheeks & midface texture',
                            },
                            {
                              zone: 'Lower / Mouth Band',
                              raw: imageAnalysis.spatial_regions.lower_mouth_band,
                              share: imageAnalysis.spatial_regions.shares_pct?.mouth,
                              artifact: 'Oral, chin & jawline contour',
                            },
                            {
                              zone: 'Perimeter / Background',
                              raw: imageAnalysis.spatial_regions.perimeter_background_band,
                              share: imageAnalysis.spatial_regions.shares_pct?.perimeter,
                              artifact: 'Hair border & surrounding context',
                            },
                          ].map((item) => {
                            const pct =
                              typeof item.share === 'number'
                                ? item.share
                                : Math.round((typeof item.raw === 'number' ? item.raw : 0) * 100)
                            return (
                              <div key={item.zone} className="p-3 rounded-lg bg-white border border-[#E0DDD5] space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] font-mono">
                                  <span className="text-[#1A1A1A] font-semibold">{item.zone}</span>
                                  <span className="text-[#FF9F1C] font-bold">{pct}%</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-50 overflow-hidden">
                                  <div
                                    className="h-full bg-[#059669]"
                                    style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                                  />
                                </div>
                                <div className="text-[10px] text-[#6B7280]">
                                  Mean CAM: {typeof item.raw === 'number' ? item.raw.toFixed(3) : 'N/A'} · {item.artifact}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {/* Facial Zone Attribution Breakdown (rendered only when explicitly returned by analyzer; scalar fabrication removed) */}
                    {imageAnalysis.facialZones && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-bold text-[#1A1A1A] font-serif">
                              Facial Zone Saliency Attribution
                            </div>
                            <div className="text-[11px] text-[#6B7280]">
                              Spatial activation distribution across biometric regions
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-50 border border-[#A7F3D0] text-[10px] font-mono text-[#059669]">
                            SPATIAL REGION ATTRIBUTION
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          {[
                            {
                              zone: 'Periorbital / Eyes',
                              share: imageAnalysis.facialZones.eyes,
                              artifact: 'Corneal reflection & blink coherence',
                            },
                            {
                              zone: 'Oral / Mouth',
                              share: imageAnalysis.facialZones.mouth,
                              artifact: 'Lip-sync boundary & teeth texture',
                            },
                            {
                              zone: 'Mandibular Jawline',
                              share: imageAnalysis.facialZones.jawline,
                              artifact: 'Face-swap blending seam halo',
                            },
                            {
                              zone: 'Hairline & Fringe',
                              share: imageAnalysis.facialZones.hairline,
                              artifact: 'Background strand alpha-matting',
                            },
                          ].map((item) => (
                            <div key={item.zone} className="p-3 rounded-lg bg-white border border-[#E0DDD5] space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-mono">
                                <span className="text-[#1A1A1A] font-semibold">{item.zone}</span>
                                <span className="text-[#FF9F1C] font-bold">{item.share}%</span>
                              </div>
                              <div className="w-full h-1.5 rounded-full bg-slate-50 overflow-hidden">
                                <div
                                  className="h-full bg-[#059669]"
                                  style={{ width: `${Math.min(100, Math.max(5, item.share))}%` }}
                                />
                              </div>
                              <div className="text-[10px] text-[#6B7280]">{item.artifact}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {/* LEGACY DEPRECATED: Fabricated scalar facialZones formulas removed
                      eyes: Math.round(32 + imageAnalysis.composite_faithfulness * 8)
                      mouth: Math.round(28 + imageAnalysis.prob_fake * 10)
                      jawline: Math.round(22 + (1 - imageAnalysis.deletion_auc) * 8)
                    */}

                    {imageAnalysis.deletion_curve?.length > 0 &&
                    typeof imageAnalysis.deletion_auc === 'number' &&
                    typeof imageAnalysis.insertion_auc === 'number' ? (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#1C201D]">
                            OpenFake-SwinV2 Spatial XAI — Faithfulness Curves
                          </span>
                          <span className="text-[10px] font-mono text-[#5C645E]">
                            Batched patch perturbation ({Math.max(1, imageAnalysis.deletion_curve.length - 1)} steps)
                          </span>
                        </div>
                        <FaithfulnessCurveChart
                          deletionCurve={imageAnalysis.deletion_curve}
                          insertionCurve={imageAnalysis.insertion_curve}
                          deletionAuc={imageAnalysis.deletion_auc}
                          insertionAuc={imageAnalysis.insertion_auc}
                        />
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E0DDD5] text-xs font-mono text-[#5C645E]">
                        Perturbation Deletion/Insertion faithfulness curves require the live OpenFake-SwinV2 backend (synthetic browser curve fabrication disabled).
                      </div>
                    )}

                    {/* BharatCode AI Forensic Brief */}
                    <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-3 font-mono">
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="text-xs font-bold text-[#065F46] flex items-center gap-2">
                          <Sparkles size={14} className="text-[#059669]" />
                          <span>BHARATCODE AI FORENSIC TRIAGE (BNS 2023 §319(2) &amp; BSA 2023 §63(4))</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleGenerateBharatCodeBrief('single_image', {
                              source_model: imageAnalysis.xai_attribution_model ?? imageAnalysis.source_model,
                              backbone: imageAnalysis.backbone,
                              prediction: imageAnalysis.prediction,
                              confidence: imageAnalysis.confidence,
                              models: imageAnalysis.models,
                              disagreement_warning: imageAnalysis.disagreement_warning,
                              spatial_regions: imageAnalysis.spatial_regions,
                              composite_faithfulness: imageAnalysis.composite_faithfulness,
                              deletion_auc: imageAnalysis.deletion_auc,
                              insertion_auc: imageAnalysis.insertion_auc,
                              cam_stats: imageAnalysis.cam_stats,
                            })
                          }
                          disabled={explaining}
                          className="px-4 py-2 rounded-lg bg-[#059669] hover:bg-[#047857] text-xs font-bold text-white transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles size={13} className="text-[#059669] animate-pulse" />
                          <span>{explaining ? 'Synthesizing with BharatCode AI...' : 'Generate Legal Forensic Brief'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleExportDeepfakeCert}
                          className="px-3.5 py-2 rounded-lg bg-[#1E2420] hover:bg-[#2A332D] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download size={13} />
                          <span>Save BSA §63 PDF</span>
                        </button>
                      </div>
                      {certMsg && (
                        <div className="text-[11px] font-mono text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-3 py-1.5">
                          {certMsg}
                        </div>
                      )}
                      {aiBrief && (
                        <div className="space-y-2 pt-2 border-t border-[#E0DDD5]">
                          <div className="flex items-center justify-between text-[11px] text-[#5C645E]">
                            <span className="flex items-center gap-1.5 text-[#15803D] font-semibold">
                              <ShieldCheck size={13} className="text-[#15803D]" />
                              <span>COURT-ADMISSIBLE FORENSIC VERDICT (BSA §63)</span>
                            </span>
                            <span className="px-2 py-0.5 rounded bg-slate-50 text-[#059669] border border-[#A7F3D0]">
                              {aiBrief.model || 'qwen-3.8-27b'}
                            </span>
                          </div>
                          <pre className="whitespace-pre-wrap text-xs text-[#1C201D] font-sans leading-relaxed bg-slate-100 p-4 rounded-xl border border-[#E0DDD5] shadow-inner">
                            {aiBrief.brief}
                          </pre>
                          <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-500 pt-1">
                            <span>Engine: {aiBrief.provider} {aiBrief.model ? `(${aiBrief.model})` : ''}</span>
                            {aiBrief.requestId && <span>Ref: {aiBrief.requestId}</span>}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#5C645E] pt-1 border-t border-[#E0DDD5]">
                      <span>
                        XAI Attribution: {imageAnalysis.xai_attribution_model ?? imageAnalysis.source_model ?? 'Client Heuristic'}{' '}
                        {imageAnalysis.backbone ? `(${imageAnalysis.backbone})` : ''}
                      </span>
                      {analysisDurationMs !== null && <span>Latency: {(analysisDurationMs / 1000).toFixed(2)}s</span>}
                    </div>
                  </div>
                )}
              </TerminalCard>
            </div>
          </div>
        </div>
      )}

      {/* LEGACY DEPRECATED: 24-sample synthetic accuracy runner tab archived
      {activeTab === 'accuracy' && (
        <div className="space-y-6">
          <TerminalCard
            title="Live Detection Accuracy Benchmark (24 Labeled Samples)"
            label={evalSummary ? `Accuracy: ${evalSummary.accuracy}%` : 'Ready to Test'}
            labelColor={evalSummary && evalSummary.accuracy >= 80 ? 'green' : 'cyan'}
          >
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-[#F2F1EC] border border-[#E0DDD5]">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-[#1C201D]">
                    Measure Precision, Recall, F1 &amp; Confusion Matrix Live
                  </div>
                  <p className="text-xs text-[#5C645E]">
                    Runs the active detector on 24 real &amp; synthetic samples (StyleGAN2, FaceSwapAE, StableDiffusion) in real time and compares predictions against ground-truth labels.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-[#E0DDD5] text-xs font-medium text-[#1C201D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={evalUseHf}
                      onChange={(e) => setEvalUseHf(e.target.checked)}
                      className="accent-[#059669]"
                    />
                    <span>Include Open-Source HF ViT</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleRunAccuracyBenchmark}
                    disabled={evalRunning}
                    className="px-4 py-2.5 rounded-lg bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw size={14} className={evalRunning ? 'animate-spin' : ''} />
                    <span>{evalRunning ? 'Evaluating...' : 'Run Live Accuracy Check'}</span>
                  </button>
                </div>
              </div>

              {evalProgress && (
                <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-mono text-[#047857]">
                  Evaluating sample {evalProgress.done} / {evalProgress.total}: {evalProgress.id}
                </div>
              )}

              {evalSummary && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]">
                      <div className="text-[11px] text-[#047857] font-semibold">Overall Accuracy</div>
                      <div className="text-2xl font-bold text-[#065F46] mt-1">{evalSummary.accuracy}%</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-[#E0DDD5]">
                      <div className="text-[11px] text-[#5C645E]">Precision</div>
                      <div className="text-xl font-bold text-[#1C201D] mt-1">{evalSummary.precision}%</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-[#E0DDD5]">
                      <div className="text-[11px] text-[#5C645E]">Recall</div>
                      <div className="text-xl font-bold text-[#1C201D] mt-1">{evalSummary.recall}%</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-[#E0DDD5]">
                      <div className="text-[11px] text-[#5C645E]">F1 Score</div>
                      <div className="text-xl font-bold text-[#1C201D] mt-1">{evalSummary.f1}%</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-[#E0DDD5]">
                      <div className="text-[11px] text-[#5C645E]">Avg Latency</div>
                      <div className="text-xl font-bold text-[#059669] mt-1">{evalSummary.avgLatencyMs}ms</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-[#F2F1EC] border border-[#E0DDD5] space-y-2">
                      <div className="text-xs font-bold text-[#1C201D]">Confusion Matrix (n={evalSummary.total})</div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0]">
                          <div className="text-[11px] text-[#047857]">True Positive (Fake→Fake)</div>
                          <div className="text-lg font-bold text-[#065F46]">{evalSummary.tp}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA]">
                          <div className="text-[11px] text-[#B91C1C]">False Positive (Real→Fake)</div>
                          <div className="text-lg font-bold text-[#991B1B]">{evalSummary.fp}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA]">
                          <div className="text-[11px] text-[#B91C1C]">False Negative (Fake→Real)</div>
                          <div className="text-lg font-bold text-[#991B1B]">{evalSummary.fn}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0]">
                          <div className="text-[11px] text-[#047857]">True Negative (Real→Real)</div>
                          <div className="text-lg font-bold text-[#065F46]">{evalSummary.tn}</div>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-[#F2F1EC] border border-[#E0DDD5] space-y-3">
                      <div className="text-xs font-bold text-[#1C201D]">Accuracy by Generator</div>
                      {Object.entries(evalSummary.perGenerator).map(([gen, stat]) => (
                        <div key={gen} className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <span className="font-semibold text-[#1C201D]">{gen}</span>
                            <span className="font-mono font-bold text-[#059669]">
                              {stat.accuracy}% ({stat.correct}/{stat.total})
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-white overflow-hidden border border-[#E0DDD5]">
                            <div className="h-full bg-[#059669]" style={{ width: `${stat.accuracy}%` }} />
                          </div>
                        </div>
                      ))}
                      <div className="text-[11px] text-[#5C645E] pt-1">
                        Model evaluated: <strong>{evalSummary.modelUsed}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </TerminalCard>
        </div>
      )}
      */}

      {/* TAB 3: LIVE CROSS-GENERATOR STUDY RUNNER */}
      {activeTab === 'runner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5">
            <TerminalCard title="Experiment Hyperparameters (Legacy Deprecated)" label="LEGACY PYTORCH PIPELINE" labelColor="amber">
              <div className="space-y-4 text-xs">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-[#444B46] uppercase">Source Generator</label>
                  <select
                    value={studySource}
                    onChange={e => setStudySource(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-[#E0DDD5] text-[#1C201D] font-mono"
                  >
                    <option value="ALL">ALL (Full 3×3 Cross-Generator Matrix)</option>
                    {generators.map(g => (
                      <option key={g} value={g}>
                        {g} (Single Source → All Targets)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-[#444B46] uppercase">Detector Backbone</label>
                  <select
                    value={studyBackbone}
                    onChange={e => setStudyBackbone(e.target.value as 'simple' | 'efficientnet_b0')}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-[#E0DDD5] text-[#1C201D] font-mono"
                  >
                    <option value="simple">simple (3-Layer CNN — fast CPU demo)</option>
                    <option value="efficientnet_b0">efficientnet_b0 (Research Backbone)</option>
                  </select>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-[#5C645E]">EPOCHS</label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={studyEpochs}
                      onChange={e => setStudyEpochs(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-[#E0DDD5] text-[#1C201D] font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-[#5C645E]">EVAL / GEN</label>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={studyNEval}
                      onChange={e => setStudyNEval(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-[#E0DDD5] text-[#1C201D] font-mono"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-[#5C645E]">IMG SIZE</label>
                    <select
                      value={studyImgSize}
                      onChange={e => setStudyImgSize(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-[#E0DDD5] text-[#1C201D] font-mono"
                    >
                      <option value={64}>64×64</option>
                      <option value={128}>128×128</option>
                      <option value={224}>224×224</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-[#444B46] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={studyNoPretrained}
                      onChange={e => setStudyNoPretrained(e.target.checked)}
                      className="rounded accent-indigo-500"
                    />
                    <span className="font-mono text-[11px]">--no_pretrained (offline / deterministic)</span>
                  </label>
                  <label className="flex items-center gap-2 text-[#444B46] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={studyFreeze}
                      onChange={e => setStudyFreeze(e.target.checked)}
                      className="rounded accent-indigo-500"
                    />
                    <span className="font-mono text-[11px]">--freeze_backbone (head-only tuning)</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={handleRunLiveStudy}
                  disabled={runningStudy}
                  className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 disabled:opacity-50 text-[#1C201D] font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  {runningStudy ? (
                    <>
                      <RefreshCw size={15} className="animate-spin" />
                      <span>Executing Full Cross-Generator Study...</span>
                    </>
                  ) : (
                    <>
                      <Play size={15} />
                      <span>Execute Live Cross-Generator Study</span>
                    </>
                  )}
                </button>

                {studyError && (
                  <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-xs">
                    {studyError}
                  </div>
                )}
              </div>
            </TerminalCard>
          </div>

          <div className="lg:col-span-7">
            <TerminalCard
              title="Live Execution Telemetry & Stdout Stream"
              label={runningStudy ? 'RUNNING' : studyDurationMs ? `${(studyDurationMs / 1000).toFixed(1)}s` : 'READY'}
              labelColor={runningStudy ? 'amber' : 'green'}
            >
              <div className="space-y-4">
                <pre className="h-[360px] overflow-y-auto p-4 rounded-xl bg-slate-50 border border-[#E0DDD5] font-mono text-[11px] text-[#1C201D] whitespace-pre-wrap leading-relaxed">
                  {studyLog ||
                    '// Configure hyperparameters on the left and click "Execute Live Cross-Generator Study".\n' +
                      '// Once finished, CSVs, CGFD/FADI heatmaps, and Grad-CAM samples auto-refresh across Panel 11.'}
                </pre>
                {studyDurationMs !== null && !studyError && (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-xs">
                    <span className="flex items-center gap-2">
                      <CheckCircle2 size={15} />
                      Study complete — static matrices and tables updated with live results.
                    </span>
                    <button
                      onClick={() => setActiveTab('overview')}
                      className="underline font-semibold hover:text-[#1C201D] cursor-pointer"
                    >
                      View Updated Matrices →
                    </button>
                  </div>
                )}
              </div>
            </TerminalCard>
          </div>
        </div>
      )}

      {/* TAB 4: RESEARCH SPEC & METHODOLOGY */}
      {activeTab === 'methodology' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {GENERATOR_PROFILES.map(g => (
              <TerminalCard key={g.name} title={g.name} label={g.family} labelColor={g.badge}>
                <div className="space-y-2 text-xs">
                  <div className="text-[#444B46]">
                    <span className="text-slate-500 font-mono">ARTIFACT SIGNATURE: </span>
                    {g.signature}
                  </div>
                  <div className="text-[#5C645E] font-mono text-[11px]">{g.samples}</div>
                </div>
              </TerminalCard>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <TerminalCard title="Proposed Research Metrics" label="CGFD & FADI" labelColor="cyan">
              <div className="space-y-4 text-xs text-[#444B46] leading-relaxed">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-1">
                  <div className="font-bold text-[#1C201D] font-mono">
                    1. Composite Faithfulness F(x) ∈ [0, 1]
                  </div>
                  <div className="font-mono text-[#047857] text-[11px]">
                    F(x) = 0.5 · (1 − Deletion_AUC) + 0.5 · Insertion_AUC
                  </div>
                  <p className="text-[#5C645E]">
                    Tests whether removing top Grad-CAM pixels collapses confidence rapidly (low Deletion AUC)
                    and inserting them restores confidence rapidly (high Insertion AUC).
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-1">
                  <div className="font-bold text-[#1C201D] font-mono">
                    2. Cross-Generator Faithfulness Drop (CGFD)
                  </div>
                  <div className="font-mono text-amber-700 text-[11px]">
                    CGFD(src → target) = F_mean(src) − F_mean(target)
                  </div>
                  <p className="text-[#5C645E]">
                    Measures how much explanation faithfulness degrades when a detector trained on one
                    generator is tested on an unseen generator family.
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-[#E0DDD5] space-y-1">
                  <div className="font-bold text-[#1C201D] font-mono">
                    3. Faithfulness-Accuracy Decoupling Index (FADI)
                  </div>
                  <div className="font-mono text-rose-700 text-[11px]">
                    FADI = norm(CGFD) − norm(Accuracy_Drop)
                  </div>
                  <p className="text-[#5C645E]">
                    Captures whether accuracy and explanation faithfulness degrade together or decouple
                    independently under distribution shift.
                  </p>
                </div>
              </div>
            </TerminalCard>

            <TerminalCard title="Sovereign Defense & Forensic Context" label="BSA 2023 · CERT-IN" labelColor="green">
              <div className="space-y-3 text-xs text-[#444B46] leading-relaxed">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck size={16} className="text-[#15803D] shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-[#1C201D]">Synthetic Media & Disinformation Defense:</strong> Modern
                    influence operations combine GAN face-swaps with Diffusion media. Relying solely on
                    accuracy hides whether a detector is focusing on genuine manipulation artifacts or
                    background noise.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Cpu size={16} className="text-[#059669] shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-[#1C201D]">Court-Admissible Explainability (BSA 2023):</strong> When
                    submitting deepfake evidence alongside Section 63 BSA 2023 electronic certificates,
                    investigators need verifiable attribution maps backed by Deletion/Insertion faithfulness
                    scores rather than opaque confidence numbers.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Terminal size={16} className="text-[#059669] shrink-0 mt-0.5" />
                  <p>
                    <strong className="text-[#1C201D]">Bundled Engine Path:</strong> Legacy Python service &amp; reference modules live in{' '}
                    <code className="text-[#047857]">deepfake-xai-engine/</code> (<code className="text-[#047857]">server.py</code>,{' '}
                    <code className="text-[#047857]">src/*</code>).
                  </p>
                </div>
              </div>
            </TerminalCard>
          </div>
        </div>
      )}

      {/* Image Zoom Modal */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-100 backdrop-blur-md"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="relative max-w-3xl w-full rounded-2xl bg-white border border-white/15 p-4 space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-[#1C201D] font-bold">{zoomImage.title}</span>
              <button
                onClick={() => setZoomImage(null)}
                className="p-1.5 rounded-lg text-[#5C645E] hover:text-[#1C201D] hover:bg-[#E5E2DA] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="rounded-xl bg-white p-2">
              <img src={zoomImage.url} alt={zoomImage.title} className="w-full h-auto rounded-lg" />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
