import { cached } from '@/lib/database/redis'
import { fetchJson } from '@/bot/helpers/http'

const RATES_TTL = 6 * 60 * 60
const COMMON = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'CNY', 'CHF', 'AED', 'SGD', 'BRL', 'KRW', 'MXN', 'ZAR']

const names = new Intl.DisplayNames('en', { type: 'currency', fallback: 'none' })

/** How much of each currency one US dollar buys. Updated daily, cached for six hours. */
export function dollarRates(): Promise<Record<string, number>> {
  return cached('rates:usd', RATES_TTL, async () => {
    const { rates } = await fetchJson<{ rates: Record<string, number> }>('https://open.er-api.com/v6/latest/USD', {
      signal: AbortSignal.timeout(2500),
    })
    return rates
  })
}

export const currencyName = (code: string) => names.of(code) ?? code

/** Suggestions for a half-typed code or name ("rup" finds INR, PKR, IDR...). */
export function searchCurrencies(codes: string[], typed: string): string[] {
  const query = typed.trim().toLowerCase()
  const rest = codes.filter((c) => !COMMON.includes(c)).sort()
  const ordered = [...COMMON.filter((c) => codes.includes(c)), ...rest]
  if (!query) return ordered
  const rank = (code: string) => {
    const name = currencyName(code).toLowerCase()
    if (code.toLowerCase() === query) return 0
    if (code.toLowerCase().startsWith(query)) return 1
    if (name.split(' ').some((w) => w.startsWith(query))) return 2
    return name.includes(query) ? 3 : 4
  }
  return ordered
    .map((code) => ({ code, rank: rank(code) }))
    .filter((x) => x.rank < 4)
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.code)
}

/** Accepts "usd", "US Dollar" and "US Dollar (USD)". */
export function findCurrency(codes: string[], typed: string): string | undefined {
  const query = typed.trim().toLowerCase()
  const inBrackets = /\(([a-z]{3})\)$/.exec(query)?.[1]
  return codes.find((c) => [query, inBrackets].includes(c.toLowerCase())) ?? codes.find((c) => currencyName(c).toLowerCase() === query)
}
