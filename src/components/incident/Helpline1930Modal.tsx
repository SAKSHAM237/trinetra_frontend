'use client'

import React, { useState, useEffect } from 'react'
import {
  PhoneCall, Copy, Check, X,
  CheckCircle2, Clock, MessageSquareQuote,
  ShieldCheck, ExternalLink
} from 'lucide-react'

interface Helpline1930ModalProps {
  isOpen: boolean
  onClose: () => void
  prefill?: {
    lossAmount?: string
    victimBank?: string
    transactionId?: string
    incidentDate?: string
    incidentTime?: string
    attackType?: string
  }
}

export function Helpline1930Modal({ isOpen, onClose, prefill }: Helpline1930ModalProps) {
  const [copied, setCopied] = useState(false)

  // Handle escape key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown)
      // Prevent background scrolling while modal is open
      document.body.style.overflow = 'hidden'
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const amountStr = prefill?.lossAmount?.trim() || '[amount]'
  const channelStr = prefill?.attackType?.trim() || '[UPI/banking/wallet]'
  const dateStr = prefill?.incidentDate?.trim() || ''
  const timeStr = prefill?.incidentTime?.trim() || ''
  const datetimeStr = (dateStr ? `${dateStr}${timeStr ? ` ${timeStr}` : ''}` : '[date/time]')
  const txIdStr = prefill?.transactionId?.trim() || '[ID]'
  const bankStr = prefill?.victimBank?.trim() || '[bank name]'

  // Exact call script required by prompt
  const callScriptText = `Hello, I am calling to report an online financial fraud. I have lost ₹${amountStr} through ${channelStr}. The transaction took place on ${datetimeStr}. My transaction ID or UTR is ${txIdStr}. My bank is ${bankStr}. I want to report this fraud urgently and request assistance in initiating the process to hold or trace the fraudulent transaction and prevent further loss. Please guide me through the complaint registration process.`

  const handleCopyScript = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(callScriptText)
      } else {
        // Fallback for non-secure contexts
        const textArea = document.createElement('textarea')
        textArea.value = callScriptText
        document.body.appendChild(textArea)
        textArea.select()
        document.execCommand('copy')
        document.body.removeChild(textArea)
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // Fallback
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    }
  }

  return (
    <div
      className="fade-group fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-[#0B0F0C]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-emergency-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92svh] flex flex-col rounded-2xl bg-[#FFFFFF] border border-[#E0DDD5] shadow-tinted-forest overflow-hidden text-[#1E2420]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header with Urgent Text + Crimson/Amber Eased Gradient */}
        <div className="flex items-start justify-between px-5 sm:px-6 py-4 border-b border-[#FECACA] bg-ease-tint-emergency">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEE2E2] border border-[#FECACA] text-[11px] font-bold text-[#991B1B] uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" aria-hidden="true" />
              Immediate Emergency Response
            </div>
            <h2 id="modal-emergency-title" className="text-lg sm:text-xl font-extrabold text-[#991B1B] leading-tight">
              Lost Money to Cyber Fraud? Act Immediately!
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[#7F1D1D]">
              Quick action may help prevent further financial loss.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#991B1B] hover:text-[#7F1D1D] hover:bg-[#FEE2E2] transition-colors cursor-pointer shrink-0 ml-3"
            aria-label="Close instruction modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 bg-[#FAF9F5]">
          {/* Emergency Hero Callout Box */}
          <div className="rounded-xl bg-ease-tint-emergency border-2 border-[#FCA5A5] p-4 sm:p-5 shadow-tinted-soft flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4 text-center sm:text-left">
              <div className="w-14 h-14 rounded-2xl bg-ease-crimson flex items-center justify-center text-white shadow-tinted-crimson shrink-0">
                <PhoneCall className="w-7 h-7" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  National Cyber Crime Helpline
                </div>
                <div className="text-3xl sm:text-4xl font-extrabold font-mono text-[#DC2626] tracking-wide">
                  Dial 1930
                </div>
                <div className="text-[11px] text-[#7F1D1D] font-medium">
                  Citizen Financial Cyber Fraud Reporting System (CFCFRMS) • 24x7 Toll-Free
                </div>
              </div>
            </div>

            <a
              href="tel:1930"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-ease-crimson text-white font-bold text-sm whitespace-nowrap shadow-tinted-crimson transition-[transform,opacity] duration-150 active:scale-95 shrink-0"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call 1930 Now</span>
            </a>
          </div>

          {/* Golden Window Warning Note */}
          <div className="flex items-start gap-3 p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
            <Clock className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <div>
              <strong className="font-semibold text-[#78350F]">Golden Window Reminder:</strong> Reporting within the first 15–30 minutes allows law enforcement and nodal banks to freeze the money in transit before fraudsters withdraw it through ATM or mule account chains.
            </div>
          </div>

          {/* Step 1: Call 1930 Immediately */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] flex items-center justify-center font-bold text-xs shrink-0">
                1
              </span>
              <h3 className="text-sm font-bold text-[#1E2420]">
                Step 1 — Call 1930 Immediately
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#5C645E] leading-relaxed pl-9">
              Call the National Cyber Crime Helpline (1930) as soon as possible to report financial cyber fraud. Early reporting is important for initiating the process to help prevent or trace the movement of fraudulent funds.
            </p>
          </div>

          {/* Step 2: Keep These Details Ready */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] flex items-center justify-center font-bold text-xs shrink-0">
                2
              </span>
              <h3 className="text-sm font-bold text-[#1E2420]">
                Step 2 — Keep These Details Ready
              </h3>
            </div>
            <div className="pl-9">
              <p className="text-xs text-[#5C645E] mb-2.5">
                Have the following information on hand before placing your call:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB]">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="font-medium text-[#1E2420]">Your mobile number</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB]">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="font-medium text-[#1E2420]">Bank name</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB]">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="font-medium text-[#1E2420]">Transaction ID / UTR number</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB]">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="font-medium text-[#1E2420]">Fraud transaction date and time</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB]">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="font-medium text-[#1E2420]">Amount lost</span>
                </div>
                <div className="flex items-center gap-2 p-2 rounded-lg bg-[#F8F9FA] border border-[#E5E7EB]">
                  <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  <span className="font-medium text-[#1E2420]">Beneficiary details, if available</span>
                </div>
              </div>
            </div>
          </div>

          {/* Step 3: What to Say on the Call (Call Script) */}
          <div className="rounded-xl bg-[#FFFFFF] border-2 border-[#93C5FD] p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center font-bold text-xs shrink-0">
                  3
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#1E2420]">
                    Step 3 — What to Say on the Call
                  </h3>
                  <div className="text-[11px] text-[#5C645E]">
                    Read this script aloud to the 1930 officer:
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-xs font-bold text-[#047857] whitespace-nowrap transition-colors cursor-pointer shadow-2xs active:scale-95"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#059669]" />
                    <span className="text-[#059669]">Copied Call Script!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Call Script</span>
                  </>
                )}
              </button>
            </div>

            <div className="pl-9">
              <div className="fade-group p-4 pl-6 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] relative text-xs sm:text-sm text-[#14532D] leading-relaxed font-sans shadow-inner">
                <MessageSquareQuote className="w-6 h-6 text-[#16A34A] opacity-20 absolute top-2 right-2" aria-hidden="true" />
                <p className="italic quote-hang">
                  &ldquo;{callScriptText}&rdquo;
                </p>
              </div>
              <div className="mt-2 text-[11px] text-[#5C645E] flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-[#059669]" />
                <span>
                  Tip: The officer will provide a complaint acknowledgement ticket number. Note it down immediately.
                </span>
              </div>
            </div>
          </div>

          {/* Step 4: Contact Your Bank */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#059669] flex items-center justify-center font-bold text-xs shrink-0">
                4
              </span>
              <h3 className="text-sm font-bold text-[#1E2420]">
                Step 4 — Contact Your Bank
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#5C645E] leading-relaxed pl-9">
              Immediately contact your bank through its official helpline or app and report the fraudulent transaction. Request that they block or secure affected accounts, UPI services, cards or credentials, as applicable, and raise a fraud dispute.
            </p>
          </div>

          {/* Step 5: Preserve Your Evidence */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#FAF5FF] border border-[#E9D5FF] text-[#7E22CE] flex items-center justify-center font-bold text-xs shrink-0">
                5
              </span>
              <h3 className="text-sm font-bold text-[#1E2420]">
                Step 5 — Preserve Your Evidence
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#5C645E] leading-relaxed pl-9">
              Keep screenshots of the transaction, SMS alerts, bank statements, suspicious phone numbers, WhatsApp chats, payment links and any other evidence related to the fraud. Do not delete messages or transaction records.
            </p>
          </div>

          {/* Step 6: Submit Your Cybercrime Complaint */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-[#ECFEFF] border border-[#A5F3FC] text-[#0891B2] flex items-center justify-center font-bold text-xs shrink-0">
                6
              </span>
              <h3 className="text-sm font-bold text-[#1E2420]">
                Step 6 — Submit Your Cybercrime Complaint
              </h3>
            </div>
            <div className="pl-9 space-y-2">
              <p className="text-xs sm:text-sm text-[#5C645E] leading-relaxed">
                After calling 1930, proceed to file your complaint through the official National Cyber Crime Reporting Portal at{' '}
                <a
                  href="https://cybercrime.gov.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#0891B2] underline hover:text-[#0e7490] inline-flex items-center gap-0.5"
                >
                  https://cybercrime.gov.in
                  <ExternalLink className="w-3 h-3 inline" />
                </a>
                . Keep the acknowledgement or complaint reference number for tracking.
              </p>
            </div>
          </div>
        </div>

        {/* Modal Sticky Footer with Required Action Buttons */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[#E0DDD5] bg-[#F7F6F2] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <a
              href="tel:1930"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-ease-crimson text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-tinted-crimson transition-[transform,opacity] cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call 1930</span>
            </a>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#EEEDE6] border border-[#E0DDD5] text-xs font-semibold whitespace-nowrap text-[#1E2420] transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Script Copied' : 'Copy Script'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-ease-emerald text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-tinted-emerald transition-[transform,opacity] cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>I&apos;ve Called 1930</span>
          </button>
        </div>
      </div>
    </div>
  )
}
