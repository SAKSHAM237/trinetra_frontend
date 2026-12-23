import { createSocialPreviewImage } from '@/lib/og-card'

export const alt = 'TRINETRA — Sovereign Cyber Safety & Scam Defense Console'
export const size = {
  width: 1200,
  height: 630,
}
export const contentType = 'image/png'

export default function OpenGraphImage() {
  return createSocialPreviewImage()
}
