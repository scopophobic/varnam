export const DEFAULT_REVIEW_URL = 'https://share.google/OKAMPWkslkBcfXUEj'

export interface SettlementDraft {
  customer: string
  date: string
  settlementDate: string
  address: string
  projectReference: string
  reviewUrl: string
  signatoryName: string
}

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

export function newSettlementDraft(): SettlementDraft {
  const date = getTodayIST()
  return {
    customer: '',
    date,
    settlementDate: date,
    address: '',
    projectReference: '',
    reviewUrl: DEFAULT_REVIEW_URL,
    signatoryName: '',
  }
}

export function formatLongDate(isoDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate
  const parsed = Date.parse(`${isoDate}T12:00:00`)
  if (!Number.isFinite(parsed)) return isoDate
  return new Date(parsed).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatSealDate(isoDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate
  const parsed = Date.parse(`${isoDate}T12:00:00`)
  if (!Number.isFinite(parsed)) return isoDate
  return new Date(parsed).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function normalizeReviewUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.toString()
  } catch {
    return null
  }
}

function isValidDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00`))
}

export function validateSettlement(draft: SettlementDraft): string | null {
  if (!draft.customer.trim()) return 'Enter the client name.'
  if (!isValidDate(draft.date)) return 'Choose a valid document date.'
  if (!isValidDate(draft.settlementDate)) return 'Choose a valid settlement date.'
  if (draft.reviewUrl.trim() && !normalizeReviewUrl(draft.reviewUrl)) {
    return 'Enter a valid Google review link starting with https:// or http://.'
  }
  return null
}
