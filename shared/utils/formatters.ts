// ============================================================================
// Pure Utility Formatters (Pragmatic SOLID — Anti-Bloat Restraint, No Interfaces)
// ============================================================================

const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const

/**
 * Deterministic UU PDP personal name masking.
 *
 * Examples:
 * - maskPersonalName('Bpk.', 'Ahmad Rohim') => 'Bpk. A. R***'
 * - maskPersonalName('Ibu', 'Siti') => 'Ibu S***'
 * - maskPersonalName('Ust.', '  Muhammad   Fajar   Hidayat  ') => 'Ust. M. F. H***'
 */
export function maskPersonalName(honorific: string, fullName: string): string {
  const cleanHonorific = honorific.trim().replace(/\s+/g, ' ')
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter((segment) => segment.length > 0)

  if (parts.length === 0) {
    return cleanHonorific ? `${cleanHonorific} ***` : '***'
  }

  const maskedParts = parts.map((word, index) => {
    const initial = word.charAt(0).toUpperCase()
    const isLast = index === parts.length - 1
    return isLast ? `${initial}***` : `${initial}.`
  })

  const maskedCore = maskedParts.join(' ')
  return cleanHonorific ? `${cleanHonorific} ${maskedCore}` : maskedCore
}

/**
 * Formats a numeric amount into Indonesian Rupiah with regular spaces.
 * Example: formatRupiah(150000000) => 'Rp 150.000.000'
 */
export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0
  const isNegative = safe < 0
  const formatted = Math.abs(safe)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return isNegative ? `-Rp ${formatted}` : `Rp ${formatted}`
}

/**
 * Formats an integer with Indonesian dot thousand separators.
 * Example: formatNumberID(12450) => '12.450'
 */
export function formatNumberID(value: number): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0
  return safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/**
 * Formats raw user currency input with Indonesian dot thousand separators
 * and optional comma decimal separator (e.g. '90000000' -> '90.000.000', '12500,5' -> '12.500,5').
 */
export function formatIdrInput(raw: string): { display: string; numericValue: number } {
  const cleaned = raw.replace(/[^\d,]/g, '')
  if (!cleaned) {
    return { display: '', numericValue: 0 }
  }

  const hasComma = cleaned.includes(',')
  const [rawIntPart = '', ...rest] = cleaned.split(',')
  const rawDecPart = rest.join('').slice(0, 2)

  // Strip leading zeros while keeping a single zero if all zeros
  const normalizedInt = rawIntPart.replace(/^0+(?=\d)/, '') || (hasComma ? '0' : '')
  const formattedInt = normalizedInt.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const display = hasComma ? `${formattedInt},${rawDecPart}` : formattedInt

  const numericStr = hasComma && rawDecPart ? `${normalizedInt}.${rawDecPart}` : normalizedInt || '0'
  const parsed = Number(numericStr)
  const numericValue = Number.isFinite(parsed) ? Math.round(parsed) : 0

  return { display, numericValue }
}

const TERBILANG_SATUAN = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
] as const

function spellUnderThousand(n: number): string {
  if (n < 12) return TERBILANG_SATUAN[n] ?? ''
  if (n < 20) return `${TERBILANG_SATUAN[n - 10]} belas`
  if (n < 100) {
    const tens = Math.floor(n / 10)
    const rem = n % 10
    return rem > 0 ? `${TERBILANG_SATUAN[tens]} puluh ${spellUnderThousand(rem)}` : `${TERBILANG_SATUAN[tens]} puluh`
  }
  const hundreds = Math.floor(n / 100)
  const rem = n % 100
  const prefix = hundreds === 1 ? 'seratus' : `${TERBILANG_SATUAN[hundreds]} ratus`
  return rem > 0 ? `${prefix} ${spellUnderThousand(rem)}` : prefix
}

function spellIntegerID(n: number): string {
  if (n === 0) return 'nol'
  if (n < 1000) return spellUnderThousand(n)
  if (n < 2000) {
    const rem = n - 1000
    return rem > 0 ? `seribu ${spellIntegerID(rem)}` : 'seribu'
  }
  if (n < 1_000_000) {
    const thousands = Math.floor(n / 1000)
    const rem = n % 1000
    return rem > 0 ? `${spellIntegerID(thousands)} ribu ${spellIntegerID(rem)}` : `${spellIntegerID(thousands)} ribu`
  }
  if (n < 1_000_000_000) {
    const millions = Math.floor(n / 1_000_000)
    const rem = n % 1_000_000
    return rem > 0 ? `${spellIntegerID(millions)} juta ${spellIntegerID(rem)}` : `${spellIntegerID(millions)} juta`
  }
  if (n < 1_000_000_000_000) {
    const billions = Math.floor(n / 1_000_000_000)
    const rem = n % 1_000_000_000
    return rem > 0 ? `${spellIntegerID(billions)} miliar ${spellIntegerID(rem)}` : `${spellIntegerID(billions)} miliar`
  }
  const trillions = Math.floor(n / 1_000_000_000_000)
  const rem = n % 1_000_000_000_000
  return rem > 0 ? `${spellIntegerID(trillions)} triliun ${spellIntegerID(rem)}` : `${spellIntegerID(trillions)} triliun`
}

/**
 * Spells an IDR numeric amount in Indonesian words (terbilang).
 * Example: terbilangRupiah(90000000) => 'Sembilan puluh juta rupiah'
 */
export function terbilangRupiah(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return ''
  const safe = Math.min(Math.round(amount), 999_999_999_999_999)
  const words = `${spellIntegerID(safe)} rupiah`
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Formats an ISO date or datetime string into Indonesian long date.
 * Example: formatDateID('2026-03-15') => '15 Maret 2026'
 */
export function formatDateID(isoDate: string): string {
  if (!isoDate) return '-'
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim())
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1])
    const monthIndex = Number(dateOnlyMatch[2]) - 1
    const day = Number(dateOnlyMatch[3])
    const monthName = INDONESIAN_MONTHS[monthIndex]
    if (monthName && day >= 1 && day <= 31) {
      return `${day} ${monthName} ${year}`
    }
  }

  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return isoDate
  const day = parsed.getDate()
  const monthName = INDONESIAN_MONTHS[parsed.getMonth()] ?? ''
  const year = parsed.getFullYear()
  return `${day} ${monthName} ${year}`
}

/**
 * Formats an ISO datetime string into Indonesian date + WIB time.
 * Example: formatDateTimeID('2026-03-15T07:30:00Z') => '15 Maret 2026, 14.30 WIB'
 */
export function formatDateTimeID(isoDate: string): string {
  if (!isoDate) return '-'
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return isoDate

  // Convert to WIB (UTC+7) deterministically regardless of host timezone
  const wibMs = parsed.getTime() + 7 * 60 * 60 * 1000
  const wib = new Date(wibMs)
  const day = wib.getUTCDate()
  const monthName = INDONESIAN_MONTHS[wib.getUTCMonth()] ?? ''
  const year = wib.getUTCFullYear()
  const hours = String(wib.getUTCHours()).padStart(2, '0')
  const minutes = String(wib.getUTCMinutes()).padStart(2, '0')
  return `${day} ${monthName} ${year}, ${hours}.${minutes} WIB`
}

/**
 * Redacts the middle portion of an official LAZIS receipt reference for public transparency
 * while preserving institution prefix and trailing verification digits.
 *
 * Examples:
 * - redactReceiptRef('BAZNAS-2026-0098412') => 'BAZNAS-2026-****412'
 * - redactReceiptRef('REC987654321') => 'REC9****321'
 */
export function redactReceiptRef(ref: string): string {
  const clean = ref.trim()
  if (!clean) return '***'

  const dashParts = clean.split('-')
  if (dashParts.length >= 3) {
    const last = dashParts[dashParts.length - 1] ?? ''
    const prefix = dashParts.slice(0, -1).join('-')
    const suffix = last.length > 3 ? last.slice(-3) : last
    return `${prefix}-****${suffix}`
  }

  if (clean.length <= 6) {
    return `${clean.slice(0, 2)}***`
  }

  const prefix = clean.slice(0, 4)
  const suffix = clean.slice(-3)
  return `${prefix}****${suffix}`
}
