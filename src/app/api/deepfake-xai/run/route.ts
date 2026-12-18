import { NextRequest, NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { getPublicXaiDir } from '@/lib/deepfake-xai'
import { env } from '@/lib/env'

/* LEGACY DEPRECATED: Local Python subprocess execution and public/ writeback
import { execFile } from 'child_process'
import { promisify } from 'util'
import os from 'os'
import {
  getEngineRoot,
  loadDeepfakeXaiResults,
  syncEngineOutputsToPublic,
} from '@/lib/deepfake-xai'
*/

const BACKEND_TIMEOUT_MS = 90_000

export async function POST(req: NextRequest) {
  const start = Date.now()
  try {
    const body = await req.json()
    const mode = body?.mode as string | undefined

    if (mode !== 'analyze_image') {
      return NextResponse.json(
        {
          success: false,
          error:
            'Legacy study runner mode is deprecated. Use mode="analyze_image" against the OpenFake-SwinV2 + Smaug backend.',
        },
        { status: 501 }
      )
    }

    const baseUrl = env.DEEPFAKE_XAI_API_URL.trim().replace(/\/+$/, '')
    if (!baseUrl) {
      return NextResponse.json(
        {
          success: false,
          error:
            'DEEPFAKE_XAI_API_URL is not configured. Deploy deepfake-xai-engine (Modal / local uvicorn :8011 / HF Space) or use offline browser classification.',
        },
        { status: 503 }
      )
    }

    const form = new FormData()
    if (typeof body.imageBase64 === 'string' && body.imageBase64.trim()) {
      const trimmed = body.imageBase64.trim()
      const dataUrlMatch = trimmed.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/)
      const mimeType = dataUrlMatch ? dataUrlMatch[1].toLowerCase() : 'image/jpeg'
      const base64Data = (dataUrlMatch ? dataUrlMatch[2] : trimmed).replace(/\s+/g, '')
      const buffer = Buffer.from(base64Data, 'base64')
      if (buffer.length === 0) {
        return NextResponse.json(
          { success: false, error: 'Uploaded image payload decoded to 0 bytes.' },
          { status: 400 }
        )
      }
      const extMap: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/bmp': 'bmp',
      }
      const ext = extMap[mimeType] ?? 'jpg'
      const blob = new Blob([new Uint8Array(buffer)], { type: mimeType })
      form.append('file', blob, ext === 'jpg' ? 'upload.jpg' : `upload.${ext}`)
    } else if (typeof body.sampleName === 'string' && body.sampleName.trim()) {
      const candidate = path.join(getPublicXaiDir(), 'test_samples', path.basename(body.sampleName.trim()))
      if (!fs.existsSync(candidate)) {
        return NextResponse.json({ success: false, error: 'Selected sample image not found.' }, { status: 404 })
      }
      const fileBuffer = fs.readFileSync(candidate)
      const sampleBlob = new Blob([new Uint8Array(fileBuffer)], { type: 'image/png' })
      form.append('file', sampleBlob, path.basename(candidate) || 'upload.png')
    } else {
      return NextResponse.json(
        { success: false, error: 'Provide either an uploaded imageBase64 or sampleName.' },
        { status: 400 }
      )
    }

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), BACKEND_TIMEOUT_MS)

    try {
      const remoteUrl = `${baseUrl}/analyze`
      const remoteRes = await fetch(remoteUrl, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      })

      const rawText = await remoteRes.text()
      let remoteJson: Record<string, unknown> | null = null
      try {
        remoteJson = JSON.parse(rawText) as Record<string, unknown>
      } catch {
        remoteJson = null
      }

      if (!remoteRes.ok || !remoteJson) {
        const detail =
          (remoteJson && (remoteJson.detail || remoteJson.error)) ||
          rawText.slice(0, 240) ||
          `Remote XAI service returned HTTP ${remoteRes.status}`
        return NextResponse.json(
          { success: false, error: String(detail) },
          { status: remoteRes.status >= 400 && remoteRes.status < 600 ? remoteRes.status : 502 }
        )
      }

      if (remoteJson.success === false) {
        return NextResponse.json(
          { success: false, error: String(remoteJson.detail || remoteJson.error || 'Remote analysis failed') },
          { status: 502 }
        )
      }

      const analysis = (remoteJson.analysis as Record<string, unknown> | undefined) ?? remoteJson

      return NextResponse.json({
        success: true,
        mode: 'analyze_image',
        durationMs: Date.now() - start,
        analysis,
      })
    } catch (fetchErr: unknown) {
      const isTimeout = fetchErr instanceof Error && fetchErr.name === 'AbortError'
      const msg = isTimeout
        ? 'Deepfake XAI backend timed out after 90s (cold start or large image). Please retry.'
        : fetchErr instanceof Error
        ? `Unable to reach Deepfake XAI backend: ${fetchErr.message}`
        : 'Unable to reach Deepfake XAI backend'
      return NextResponse.json({ success: false, error: msg }, { status: isTimeout ? 504 : 502 })
    } finally {
      clearTimeout(timer)
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Execution failed'
    return NextResponse.json(
      { success: false, error: message, durationMs: Date.now() - start },
      { status: 500 }
    )
  }
}
