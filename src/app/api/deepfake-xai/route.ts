import { NextRequest, NextResponse } from 'next/server'
import { loadDeepfakeXaiResults } from '@/lib/deepfake-xai'
import { env, features } from '@/lib/env'

interface HealthCheckResult {
  backendConfigured: boolean
  healthChecked: boolean
  backendConnected: boolean
  swinv2Loaded: boolean
  smaugLoaded: boolean
  device: string | null
  xaiModel: string | null
  verifierModel: string | null
  backendError: string | null
}

async function pingDeepfakeBackend(): Promise<HealthCheckResult> {
  const baseUrl = env.DEEPFAKE_XAI_API_URL.trim().replace(/\/+$/, '')
  if (!baseUrl) {
    return {
      backendConfigured: false,
      healthChecked: true,
      backendConnected: false,
      swinv2Loaded: false,
      smaugLoaded: false,
      device: null,
      xaiModel: null,
      verifierModel: null,
      backendError: 'DEEPFAKE_XAI_API_URL not configured',
    }
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 35_000)

  try {
    const res = await fetch(`${baseUrl}/health`, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    })

    if (!res.ok) {
      return {
        backendConfigured: true,
        healthChecked: true,
        backendConnected: false,
        swinv2Loaded: false,
        smaugLoaded: false,
        device: null,
        xaiModel: null,
        verifierModel: null,
        backendError: `Backend returned HTTP ${res.status}`,
      }
    }

    const json = (await res.json()) as {
      status?: string
      device?: string
      swinv2_loaded?: boolean
      smaug_loaded?: boolean
      xai_model?: string
      verifier_model?: string
    }

    const swinv2Loaded = Boolean(json.swinv2_loaded)
    const smaugLoaded = Boolean(json.smaug_loaded)

    return {
      backendConfigured: true,
      healthChecked: true,
      backendConnected: json.status === 'ok' && swinv2Loaded,
      swinv2Loaded,
      smaugLoaded,
      device: json.device ?? null,
      xaiModel: json.xai_model ?? null,
      verifierModel: json.verifier_model ?? null,
      backendError: swinv2Loaded ? null : 'SwinV2 model is still loading or failed startup',
    }
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'Health check timed out after 35s'
        : err instanceof Error
        ? err.message
        : 'Unable to reach Deepfake XAI backend'

    return {
      backendConfigured: true,
      healthChecked: true,
      backendConnected: false,
      swinv2Loaded: false,
      smaugLoaded: false,
      device: null,
      xaiModel: null,
      verifierModel: null,
      backendError: message,
    }
  } finally {
    clearTimeout(timer)
  }
}

function buildStandbyStatus(): HealthCheckResult {
  const configured = Boolean(env.DEEPFAKE_XAI_API_URL.trim())
  return {
    backendConfigured: configured,
    healthChecked: false,
    backendConnected: false,
    swinv2Loaded: false,
    smaugLoaded: false,
    device: null,
    xaiModel: null,
    verifierModel: null,
    backendError: null,
  }
}

export async function GET(req: NextRequest) {
  try {
    const data = loadDeepfakeXaiResults()
    const checkParam = req.nextUrl.searchParams.get('checkHealth')
    const shouldPing = checkParam === '1' || checkParam === 'true'

    // Never ping DEEPFAKE_XAI_API_URL/health automatically on page load so cold
    // serverless containers (Modal) stay asleep until explicitly woken on demand.
    const health = shouldPing ? await pingDeepfakeBackend() : buildStandbyStatus()

    return NextResponse.json({
      success: true,
      backendConfigured: health.backendConfigured,
      healthChecked: health.healthChecked,
      backendConnected: health.backendConnected,
      swinv2Loaded: health.swinv2Loaded,
      smaugLoaded: health.smaugLoaded,
      backendDevice: health.device,
      xaiModel: health.xaiModel,
      verifierModel: health.verifierModel,
      backendError: health.backendError,
      pythonAvailable: health.backendConnected || (!health.healthChecked && health.backendConfigured),
      pythonVersion: health.backendConnected
        ? `OpenFake-SwinV2${health.smaugLoaded ? ' + Smaug' : ''} (${health.device ?? 'remote'})`
        : health.backendConfigured && !health.healthChecked
        ? 'Configured (Standby)'
        : null,
      bharatcodeEnabled: features.bharatcodeEnabled,
      bharatcodeModel: env.BHARATCODE_MODEL,
      ...data,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load XAI results'
    return NextResponse.json({ success: false, error: message }, { status: 500 })
  }
}
