// Compact record shape written by scripts/export_static.js — see that file for
// the mapping from the raw DBPR CSV columns (which vary in header punctuation
// but are consistent in meaning across all 7 district extracts).
export type InspectionRecord = {
  business: string
  address: string
  city: string
  zip: string
  county: string
  date: string
  type: string
  result: string
  violations: string
}

export const getBusinessName = (r: InspectionRecord) => r.business
export const getAddress = (r: InspectionRecord) => r.address
export const getCity = (r: InspectionRecord) => r.city
export const getZip = (r: InspectionRecord) => r.zip
export const getCounty = (r: InspectionRecord) => r.county
export const getInspectionDate = (r: InspectionRecord) => r.date
export const getResult = (r: InspectionRecord) => r.result
export const getViolationCount = (r: InspectionRecord) => r.violations


// The data is fetched once as a static JSON file (generated at build/refresh time
// by scripts/export_static.js) and cached in memory for the lifetime of the page.
// All filtering, sorting, and pagination happens client-side since the whole
// dataset is only a few MB (small enough to search instantly in the browser).
let cachedRows: InspectionRecord[] | null = null
let cachedAt = 0
let inFlight: Promise<InspectionRecord[]> | null = null
const CACHE_TTL = 1000 * 60 * 30 // 30 minutes

export async function loadAllInspections(): Promise<InspectionRecord[]> {
  if (cachedRows && Date.now() - cachedAt < CACHE_TTL) return cachedRows
  if (inFlight) return inFlight
  inFlight = fetch('/api/inspections.json', { cache: 'no-cache' })
    .then(resp => {
      if (!resp.ok) throw new Error('Failed to load inspection data')
      return resp.json()
    })
    .then((data: InspectionRecord[]) => {
      cachedRows = Array.isArray(data) ? data : []
      cachedAt = Date.now()
      inFlight = null
      return cachedRows
    })
    .catch(err => {
      inFlight = null
      throw err
    })
  return inFlight
}

export async function fetchCounties(): Promise<string[]> {
  const rows = await loadAllInspections()
  const set = new Set<string>()
  for (const r of rows) {
    const c = getCounty(r)
    if (c) set.add(c)
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b))
}

export type SortField = 'business' | 'county' | 'zip'
export type SortDir = 'asc' | 'desc'

export type SearchParams = {
  query?: string
  county?: string
  zip?: string
  sortField?: SortField
  sortDir?: SortDir
  page?: number
  pageSize?: number
}

export type InspectionsResponse = {
  total: number
  page: number
  pageSize: number
  pages: number
  results: InspectionRecord[]
}

const SORT_GETTERS: Record<SortField, (r: InspectionRecord) => string> = {
  business: getBusinessName,
  county: getCounty,
  zip: getZip,
}

export async function searchInspections(params: SearchParams = {}): Promise<InspectionsResponse> {
  const rows = await loadAllInspections()
  const {
    query = '',
    county = '',
    zip = '',
    sortField,
    sortDir = 'asc',
    page = 1,
    pageSize = 25,
  } = params

  const q = query.trim().toLowerCase()
  const countyQ = county.trim().toLowerCase()
  const zipQ = zip.trim()

  let filtered = rows
  if (q) filtered = filtered.filter(r => getBusinessName(r).toLowerCase().includes(q))
  if (countyQ) filtered = filtered.filter(r => getCounty(r).toLowerCase() === countyQ)
  if (zipQ) filtered = filtered.filter(r => getZip(r).startsWith(zipQ))

  if (sortField) {
    const getter = SORT_GETTERS[sortField]
    filtered = [...filtered].sort((a, b) => {
      const cmp = getter(a).localeCompare(getter(b), undefined, { numeric: true, sensitivity: 'base' })
      return sortDir === 'asc' ? cmp : -cmp
    })
  }

  const total = filtered.length
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const clampedPage = Math.min(Math.max(1, page), pages)
  const start = (clampedPage - 1) * pageSize
  const results = filtered.slice(start, start + pageSize)

  return { total, page: clampedPage, pageSize, pages, results }
}
