/**
 * Confirmed product requirements only.
 * No production credentials, counter seeds or document metadata.
 * Backend must independently validate authorization and upload policies.
 */
export const APP_NAME = 'ZISWAF Digital Office 2.0'
export const APP_TIME_ZONE = 'Asia/Jakarta'
export const MAX_UPLOAD_BYTES = 50_000_000

export const documentCategories = [
  { id: 'director', label: 'Surat Direktur', numberFamily: '02' },
  { id: 'outgoing', label: 'Surat Keluar', numberFamily: '03' },
  { id: 'incoming', label: 'Surat Masuk', numberFamily: 'SM' },
  { id: 'contract', label: 'Surat Kontraktual', numberFamily: '04' },
  { id: 'proposal', label: 'Proposal Bantuan', numberFamily: 'PR' },
] as const
export type DocumentCategoryId = typeof documentCategories[number]['id']

export function isUploadSizeWithinLimit(bytes: number): boolean {
  return Number.isSafeInteger(bytes) && bytes > 0 && bytes <= MAX_UPLOAD_BYTES
}

/** WIB calendar year for an already-validated registration/publication date. */
export function archiveYear(date: Date): number {
  if (!Number.isFinite(date.getTime())) throw new RangeError('Tanggal tidak valid')
  return Number(new Intl.DateTimeFormat('en', {timeZone: APP_TIME_ZONE, year: 'numeric'}).format(date))
}
