'use client'

import React, { useState, useEffect } from 'react'
import {
  Clock, PhoneCall, ExternalLink, Copy, Check, X,
  AlertTriangle, CheckCircle2, ShieldCheck,
  ListChecks, ArrowRight, Info
} from 'lucide-react'

interface GoldenHourModalProps {
  isOpen: boolean
  onClose: () => void
  countdownSeconds?: number
  formatDuration?: (secs: number) => string
}

const CHECKLIST_ITEMS = [
  'Called 1930 and reported the fraud',
  'Contacted my bank/payment provider',
  'Reported the incident on cybercrime.gov.in',
  'Saved the transaction ID / UTR',
  'Saved screenshots and other evidence',
  'Secured my compromised account/device',
  'Saved the complaint acknowledgement number',
]

export function GoldenHourModal({
  isOpen,
  onClose,
  countdownSeconds,
  formatDuration,
}: GoldenHourModalProps) {
  const [checked, setChecked] = useState<Record<number, boolean>>({})
  const [copiedChecklist, setCopiedChecklist] = useState(false)

  // Handle escape key & scroll locking
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, onClose])

  if (!isOpen) return null

  const toggleCheck = (idx: number) => {
    setChecked((prev) => ({
      ...prev,
      [idx]: !prev[idx],
    }))
  }

  const completedCount = Object.values(checked).filter(Boolean).length
  const progressPercent = Math.round((completedCount / CHECKLIST_ITEMS.length) * 100)

  const handleCopyChecklist = async () => {
    const lines = [
      '==================================================',
      'TRINETRA // GOLDEN HOUR EMERGENCY ACTION CHECKLIST',
      '==================================================',
      `Progress: ${completedCount} of ${CHECKLIST_ITEMS.length} actions completed (${progressPercent}%)`,
      '',
      ...CHECKLIST_ITEMS.map((item, i) => `${checked[i] ? '[✓]' : '[ ]'} ${item}`),
      '',
      'National Cybercrime Helpline: Dial 1930',
      'Official Portal: https://cybercrime.gov.in',
      '==================================================',
    ].join('\n')

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(lines)
      } else {
        const textArea = document.createElement('textarea')
        textArea.value = lines
        document.body.appendChild(textArea)
        textArea.select()
        document.execCommand('copy')
        document.body.removeChild(textArea)
      }
      setCopiedChecklist(true)
      setTimeout(() => setCopiedChecklist(false), 2500)
    } catch {
      setCopiedChecklist(true)
      setTimeout(() => setCopiedChecklist(false), 2500)
    }
  }

  return (
    <div
      className="fade-group fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-[#0B0F0C]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-golden-hour-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92svh] flex flex-col rounded-2xl bg-[#FFFFFF] border border-[#E0DDD5] shadow-tinted-forest overflow-hidden text-[#1E2420]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Amber Urgency Theme */}
        <div className="flex items-start justify-between px-5 sm:px-6 py-4 border-b border-[#FDE68A] bg-ease-tint-amber">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#FDE68A] text-[11px] font-bold text-[#92400E] uppercase tracking-wider">
              <Clock className="w-3 h-3 text-[#D97706]" />
              Critical Time Window — Act Now
            </div>
            <h2 id="modal-golden-hour-title" className="text-lg sm:text-xl font-extrabold text-[#92400E] leading-tight">
              The Golden Hour — Every Minute Matters
            </h2>
            <p className="text-xs sm:text-sm font-medium text-[#78350F] max-w-2xl leading-relaxed">
              The first moments after financial cyber fraud are critical. Acting quickly may help authorities and financial institutions intervene before the stolen money moves further.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#92400E] hover:text-[#78350F] hover:bg-[#FDE68A] transition-colors cursor-pointer shrink-0 ml-3"
            aria-label="Close Golden Hour modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Urgency Countdown Bar */}
        {countdownSeconds !== undefined && formatDuration && (
          <div className="px-5 sm:px-6 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[#92400E]">
              <span className="w-2 h-2 rounded-full bg-[#D97706]" aria-hidden="true" />
              <span className="font-semibold">Urgency Countdown Tracker:</span>
              <span className="font-mono font-bold text-sm bg-white px-2 py-0.5 rounded border border-[#FDE68A] text-[#1E2420] tabular-nums">
                {formatDuration(countdownSeconds)}
              </span>
            </div>
            <div className="text-[11px] text-[#78350F]">
              Informational reminder to encourage prompt reporting
            </div>
          </div>
        )}

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-[#FAF9F5]">

          {/* Quick Action Emergency Pill Bar */}
          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-white border border-[#E0DDD5] shadow-2xs">
            <span className="text-xs font-bold text-[#1E2420] mr-1">Immediate Actions:</span>
            <a
              href="tel:1930"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ease-crimson text-white text-xs font-bold whitespace-nowrap shadow-tinted-crimson transition-[transform,opacity]"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>Call 1930 Helpline</span>
            </a>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-ease-emerald text-white text-xs font-bold whitespace-nowrap shadow-tinted-emerald transition-[transform,opacity]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>cybercrime.gov.in</span>
            </a>
            <button
              type="button"
              onClick={handleCopyChecklist}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#EEEDE6] border border-[#E0DDD5] text-[#1E2420] text-xs font-semibold whitespace-nowrap shadow-2xs transition-colors cursor-pointer ml-auto"
            >
              {copiedChecklist ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5 text-[#64748B]" />}
              <span>{copiedChecklist ? 'Checklist Copied!' : 'Copy Checklist'}</span>
            </button>
          </div>

          {/* SECTION 1 — What is the Golden Hour? */}
          <div className="rounded-xl bg-white border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5 text-[#92400E]">
              <div className="w-8 h-8 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4 text-[#D97706]" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-[#1E2420]">
                Section 1 — What is the Golden Hour?
              </h3>
            </div>

            <div className="pl-0 sm:pl-10 space-y-3 text-xs sm:text-sm text-[#5C645E] leading-relaxed">
              <p>
                In cyber financial fraud, the <strong className="text-[#1E2420]">Golden Hour</strong> refers to the critical early period immediately after fraud is discovered, when prompt reporting may improve the possibility of tracing transactions and initiating action to hold or block fraudulent funds.
              </p>
              <p>
                Fraudsters may quickly transfer stolen money through multiple accounts. Reporting immediately through 1930 and your bank helps initiate the appropriate reporting and coordination process.
              </p>

              {/* Disclaimer callout */}
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="font-bold text-[#78350F]">Important disclaimer:</strong> TRINETRA&apos;s countdown is an urgency reminder. It is not an official guaranteed recovery deadline, and reporting within six hours does not guarantee that money will be recovered or frozen.
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2 — What Should You Do Immediately? */}
          <div className="rounded-xl bg-white border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2.5 text-[#059669]">
              <div className="w-8 h-8 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4 text-[#059669]" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-[#1E2420]">
                Section 2 — What Should You Do Immediately?
              </h3>
            </div>

            <div className="pl-0 sm:pl-10 space-y-3.5">
              {/* STEP 1 */}
              <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#991B1B] uppercase tracking-wide flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-[#DC2626] text-white flex items-center justify-center text-[10px] font-extrabold">1</span>
                    STEP 1 — Call 1930 Immediately
                  </div>
                  <a
                    href="tel:1930"
                    className="text-[11px] font-bold text-[#DC2626] hover:underline inline-flex items-center gap-1"
                  >
                    <PhoneCall className="w-3 h-3" /> Dial Now
                  </a>
                </div>
                <p className="text-xs text-[#7F1D1D] leading-relaxed">
                  Report the financial cyber fraud through the National Cyber Crime Helpline. Do not wait to complete every form on TRINETRA before reporting the fraud.
                </p>
              </div>

              {/* STEP 2 */}
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                <div className="text-xs font-bold text-[#1E293B] uppercase tracking-wide flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-[#475569] text-white flex items-center justify-center text-[10px] font-extrabold">2</span>
                  STEP 2 — Contact Your Bank
                </div>
                <p className="text-xs text-[#5C645E] leading-relaxed">
                  Contact your bank&apos;s official customer-care number or fraud helpline. Report the unauthorized transaction and request immediate action to secure your account and initiate the appropriate transaction dispute or fraud-reporting process.
                </p>
              </div>

              {/* STEP 3 */}
              <div className="p-3.5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#166534] uppercase tracking-wide flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-md bg-[#16A34A] text-white flex items-center justify-center text-[10px] font-extrabold">3</span>
                    STEP 3 — Report Online
                  </div>
                  <a
                    href="https://cybercrime.gov.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-bold text-[#166534] hover:underline inline-flex items-center gap-1"
                  >
                    cybercrime.gov.in <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <p className="text-xs text-[#14532D] leading-relaxed">
                  Visit <a href="https://cybercrime.gov.in" target="_blank" rel="noopener noreferrer" className="font-semibold underline">https://cybercrime.gov.in</a> and submit your financial cybercrime complaint. If you have already called 1930, follow the instructions given to complete the complaint online.
                </p>
              </div>

              {/* STEP 4 */}
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                <div className="text-xs font-bold text-[#1E293B] uppercase tracking-wide flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-[#475569] text-white flex items-center justify-center text-[10px] font-extrabold">4</span>
                  STEP 4 — Gather Your Transaction Details
                </div>
                <p className="text-xs text-[#5C645E]">
                  Keep the following ready:
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#334155]">
                  <li className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-[#CBD5E1]">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    <span>Transaction ID / UTR number</span>
                  </li>
                  <li className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-[#CBD5E1]">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    <span>Fraud transaction date &amp; time</span>
                  </li>
                  <li className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-[#CBD5E1]">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    <span>Amount lost</span>
                  </li>
                  <li className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-[#CBD5E1]">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    <span>Bank or UPI application used</span>
                  </li>
                  <li className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-[#CBD5E1]">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    <span>Beneficiary details, if available</span>
                  </li>
                  <li className="flex items-center gap-1.5 bg-white p-1.5 rounded border border-[#CBD5E1]">
                    <Check className="w-3.5 h-3.5 text-[#059669] shrink-0" />
                    <span>Your registered mobile number</span>
                  </li>
                </ul>
              </div>

              {/* STEP 5 */}
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                <div className="text-xs font-bold text-[#1E293B] uppercase tracking-wide flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-[#475569] text-white flex items-center justify-center text-[10px] font-extrabold">5</span>
                  STEP 5 — Preserve All Evidence
                </div>
                <p className="text-xs text-[#5C645E] leading-relaxed">
                  Save screenshots, bank SMS messages, payment receipts, scammer phone numbers, WhatsApp chats, suspicious links, emails and other relevant evidence. Do not delete anything.
                </p>
              </div>

              {/* STEP 6 */}
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] space-y-2">
                <div className="text-xs font-bold text-[#92400E] uppercase tracking-wide flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-md bg-[#D97706] text-white flex items-center justify-center text-[10px] font-extrabold">6</span>
                  STEP 6 — Secure Your Accounts
                </div>
                <ul className="space-y-1.5 text-xs text-[#78350F]">
                  <li className="flex items-start gap-1.5">
                    <span className="text-[#D97706]">•</span>
                    <span>Change compromised banking or email passwords from a trusted device.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-[#D97706]">•</span>
                    <span>Block compromised cards or banking access through official bank channels if required.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-[#D97706]">•</span>
                    <span>Disable or revoke suspicious access to accounts and devices.</span>
                  </li>
                  <li className="flex items-start gap-1.5">
                    <span className="text-[#D97706]">•</span>
                    <span>Uninstall remote-access applications if they were installed at the scammer&apos;s request, and contact your bank using a trusted device.</span>
                  </li>
                  <li className="flex items-start gap-1.5 font-semibold text-[#991B1B]">
                    <span className="text-[#DC2626]">•</span>
                    <span>Never share OTPs, PINs, passwords or screen-sharing access with anyone claiming they can recover your money.</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* SECTION 3 — Why Is Immediate Reporting Important? */}
          <div className="rounded-xl bg-white border border-[#E0DDD5] p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex items-center gap-2.5 text-[#2563EB]">
              <div className="w-8 h-8 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center shrink-0">
                <Info className="w-4 h-4 text-[#2563EB]" />
              </div>
              <h3 className="text-sm sm:text-base font-bold text-[#1E2420]">
                Section 3 — Why Is Immediate Reporting Important?
              </h3>
            </div>

            <div className="pl-0 sm:pl-10">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                  <span className="text-[#334155]">Fraudulent funds may move quickly between accounts.</span>
                </div>
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                  <span className="text-[#334155]">Early reporting can help initiate coordination between police, banks and financial intermediaries.</span>
                </div>
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                  <span className="text-[#334155]">Prompt reporting may increase the opportunity for suspicious funds to be traced or held before further movement.</span>
                </div>
                <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                  <span className="text-[#334155]">Quick action can help prevent additional unauthorized transactions.</span>
                </div>
                <div className="sm:col-span-2 flex items-start gap-2 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <ArrowRight className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                  <span className="text-[#334155]">Reporting creates an official record that can be used during investigation and follow-up.</span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 4 — Golden Hour Action Checklist (Interactive) */}
          <div className="rounded-xl bg-white border-2 border-[#10B981] p-4 sm:p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center shrink-0">
                  <ListChecks className="w-4 h-4 text-[#059669]" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#1E2420]">
                    Section 4 — Golden Hour Action Checklist
                  </h3>
                  <div className="text-[11px] text-[#5C645E]">
                    Tick off each action as you perform it to track your response progress:
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-bold text-[#059669]">
                  {completedCount} of {CHECKLIST_ITEMS.length} completed
                </span>
                <button
                  type="button"
                  onClick={handleCopyChecklist}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFFFF] hover:bg-[#F1F5F9] border border-[#CBD5E1] text-[11px] font-semibold text-[#1E2420] transition-colors cursor-pointer"
                >
                  {copiedChecklist ? <Check className="w-3 h-3 text-[#059669]" /> : <Copy className="w-3 h-3 text-[#64748B]" />}
                  <span>{copiedChecklist ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {/* Dynamic Progress Bar */}
            <div className="w-full bg-[#E0DDD5] h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-ease-emerald h-full transition-[width] duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Checkbox List */}
            <div className="space-y-2 pt-1">
              {CHECKLIST_ITEMS.map((item, idx) => {
                const isChecked = !!checked[idx]
                return (
                  <label
                    key={idx}
                    onClick={() => toggleCheck(idx)}
                    className={`flex items-start gap-3 p-3 rounded-xl border transition-all cursor-pointer select-none ${
                      isChecked
                        ? 'bg-[#F0FDF4] border-[#86EFAC] shadow-2xs'
                        : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}} // Handled by parent label
                      className="w-4 h-4 mt-0.5 rounded text-[#059669] focus:ring-[#059669] cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <span className={`text-xs sm:text-sm font-medium ${isChecked ? 'text-[#166534] line-through opacity-85' : 'text-[#1E293B]'}`}>
                        {item}
                      </span>
                    </div>
                    {isChecked && (
                      <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                    )}
                  </label>
                )
              })}
            </div>
          </div>
        </div>

        {/* Modal Sticky Footer with Required Action Buttons */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-[#E0DDD5] bg-[#FBFBF9] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <a
              href="tel:1930"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-ease-crimson text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-tinted-crimson transition-[transform,opacity] cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Call 1930</span>
            </a>
            <a
              href="https://cybercrime.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#EEEDE6] border border-[#E0DDD5] text-xs font-semibold whitespace-nowrap text-[#1E2420] transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#059669]" />
              <span>cybercrime.gov.in</span>
            </a>
            <button
              type="button"
              onClick={handleCopyChecklist}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#EEEDE6] border border-[#E0DDD5] text-xs font-semibold whitespace-nowrap text-[#1E2420] transition-colors cursor-pointer"
            >
              {copiedChecklist ? <Check className="w-3.5 h-3.5 text-[#059669]" /> : <Copy className="w-3.5 h-3.5 text-[#5C645E]" />}
              <span>{copiedChecklist ? 'Checklist Copied' : 'Copy Emergency Checklist'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-ease-emerald text-white text-xs sm:text-sm font-bold whitespace-nowrap shadow-tinted-emerald transition-[transform,opacity] cursor-pointer ml-auto"
          >
            <span>Close &amp; Return to Form</span>
          </button>
        </div>
      </div>
    </div>
  )
}
