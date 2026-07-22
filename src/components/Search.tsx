import React, { useState, useEffect, useMemo } from 'react'
import type { InspectionRecord, SortDir, SortField } from '../utils/fetchData'
import {
  searchInspections,
  fetchCounties,
  getBusinessName,
  getAddress,
  getCity,
  getZip,
  getInspectionDate,
  getResult,
} from '../utils/fetchData'

const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: 'business', label: 'Business Name' },
  { value: 'county', label: 'County' },
  { value: 'zip', label: 'Zip Code' },
]

// Debounce a fast-changing value (e.g. keystrokes) so we don't re-filter on every character.
function useDebounced<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(t)
  }, [value, delayMs])
  return debounced
}

export default function Search() {
  const [query, setQuery] = useState('')
  const [county, setCounty] = useState('')
  const [zip, setZip] = useState('')
  const [sortField, setSortField] = useState<SortField>('business')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [page, setPage] = useState(1)
  const pageSize = 25

  const debouncedQuery = useDebounced(query)
  const debouncedZip = useDebounced(zip)

  const [counties, setCounties] = useState<string[]>([])
  const [results, setResults] = useState<InspectionRecord[]>([])
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    fetchCounties().then(list => { if (mounted) setCounties(list) }).catch(() => {})
    return () => { mounted = false }
  }, [])

  // Reset to page 1 whenever a filter or sort changes.
  useEffect(() => { setPage(1) }, [debouncedQuery, county, debouncedZip, sortField, sortDir])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    searchInspections({ query: debouncedQuery, county, zip: debouncedZip, sortField, sortDir, page, pageSize })
      .then(b => {
        if (cancelled) return
        setResults(b.results)
        setTotal(b.total)
        setPages(b.pages)
        setLoading(false)
      })
      .catch(() => {
        if (cancelled) return
        setResults([])
        setTotal(0)
        setPages(1)
        setLoading(false)
        setError('Could not load inspection data. Please try again shortly.')
      })
    return () => { cancelled = true }
  }, [debouncedQuery, county, debouncedZip, sortField, sortDir, page])

  const sortLabel = useMemo(() => SORT_OPTIONS.find(o => o.value === sortField)?.label ?? '', [sortField])

  function toggleSort(field: SortField) {
    if (field === sortField) {
      setSortDir(d => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDir('asc')
    }
  }

  return (
    <div className="max-w-4xl mx-auto p-4">
      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <input
          className="flex-1 p-2 border rounded"
          placeholder="Search by business name…"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        <select className="p-2 border rounded sm:w-56" value={county} onChange={e => setCounty(e.target.value)}>
          <option value="">All counties</option>
          {counties.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <input
          className="sm:w-32 p-2 border rounded"
          placeholder="ZIP"
          value={zip}
          onChange={e => setZip(e.target.value)}
        />
      </div>

      <div className="flex items-center gap-2 mb-4 text-sm">
        <span className="text-gray-600">Sort by:</span>
        {SORT_OPTIONS.map(opt => (
          <button
            key={opt.value}
            onClick={() => toggleSort(opt.value)}
            className={`px-2 py-1 rounded border ${sortField === opt.value ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700'}`}
          >
            {opt.label}{sortField === opt.value ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
          </button>
        ))}
      </div>

      <div className="text-sm text-gray-600 mb-2">
        {loading ? 'Loading…' : error ? error : `${total} results — sorted by ${sortLabel} (${sortDir === 'asc' ? 'A–Z' : 'Z–A'})`}
      </div>

      <div className="grid gap-2">
        {results.map((r, idx) => (
          <div key={idx} className="p-3 bg-white rounded shadow-sm">
            <div className="font-semibold">{getBusinessName(r) || 'Unknown business'}</div>
            <div className="text-sm text-gray-600">{getAddress(r)} — {getCity(r)} {getZip(r)}</div>
            <div className="text-xs text-gray-500">Date: {getInspectionDate(r)} — Result: {getResult(r)}</div>
          </div>
        ))}
        {!loading && !error && results.length === 0 && (
          <div className="text-sm text-gray-500 p-3">No inspections match your search.</div>
        )}
      </div>

      <div className="flex items-center justify-between mt-4">
        <div className="text-sm">Page {page} of {pages}</div>
        <div className="flex gap-2">
          <button className="px-3 py-1 bg-gray-200 rounded" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Prev</button>
          <button className="px-3 py-1 bg-gray-200 rounded" onClick={() => setPage(p => Math.min(pages, p + 1))} disabled={page === pages}>Next</button>
        </div>
      </div>
    </div>
  )
}
