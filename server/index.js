const express = require('express')
const Papa = require('papaparse')
const cors = require('cors')

const DISTRICT_URLS = [
  'https://www2.myfloridalicense.com/sto/file_download/extracts/1fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/2fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/3fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/4fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/5fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/6fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/7fdinspi.csv',
]

let cache = { rows: null, ts: 0, meta: {} }
const TTL = 1000 * 60 * 60 // 1 hour

// Polling settings: check headers every 15 minutes
const POLL_INTERVAL = 1000 * 60 * 15

async function fetchAndMerge() {
  if (cache.rows && (Date.now() - cache.ts) < TTL) return cache.rows
  const texts = await Promise.all(DISTRICT_URLS.map(u => fetch(u).then(r => r.text()).catch(() => '')))
  const rows = []
  for (const t of texts) {
    if (!t) continue
    const parsed = Papa.parse(t, { header: true, skipEmptyLines: true })
    if (parsed && parsed.data) {
      for (const r of parsed.data) {
        const norm = {}
        for (const [k, v] of Object.entries(r)) {
          // normalize header keys by trimming and removing BOM
          const nk = String(k || '').replace(/\uFEFF/g, '').trim()
          norm[nk] = v === null || v === undefined ? '' : String(v).trim()
        }
        rows.push(norm)
      }
    }
  }
  cache = { rows, ts: Date.now() }
  return rows
}

async function checkForUpdates() {
  try {
    const results = await Promise.all(DISTRICT_URLS.map(async (u) => {
      try {
        const res = await fetch(u, { method: 'HEAD' })
        return { url: u, ok: res.ok, etag: res.headers.get('etag'), lm: res.headers.get('last-modified') }
      } catch (e) {
        return { url: u, ok: false }
      }
    }))

    let changed = false
    for (const r of results) {
      const prev = cache.meta && cache.meta[r.url]
      if (!prev || prev.etag !== r.etag || prev.lm !== r.lm) {
        changed = true
        cache.meta = cache.meta || {}
        cache.meta[r.url] = { etag: r.etag, lm: r.lm }
      }
    }
    if (changed) {
      console.log('Change detected in source CSVs, refreshing cache...')
      await fetchAndMerge()
    }
  } catch (e) {
    console.warn('Error checking for updates', e)
  }
}

// start polling in background
setInterval(() => { checkForUpdates() }, POLL_INTERVAL)
// initial check
checkForUpdates().catch(()=>{})

function getField(record, candidates) {
  for (const k of candidates) {
    if (record[k] !== undefined && record[k] !== null && String(record[k]).trim() !== '') return String(record[k])
  }
  // try case-insensitive
  const keys = Object.keys(record)
  for (const c of candidates) {
    const found = keys.find(k => k.toLowerCase() === c.toLowerCase())
    if (found) return String(record[found])
  }
  return ''
}

const app = express()
app.use(cors())

// Serve frontend static build if present (production Docker image will place build in /app/dist)
const path = require('path')
const distPath = path.join(__dirname, '..', 'dist')
app.use(express.static(distPath))
app.get('*', (req, res, next) => {
  // if request starts with /api, pass to API handlers
  if (req.path.startsWith('/api')) return next()
  // otherwise serve index.html from dist if available
  res.sendFile(path.join(distPath, 'index.html'), err => {
    if (err) return next()
  })
})

app.get('/api/inspections', async (req, res) => {
  try {
    const all = req.query.all === 'true'
    const countyQ = (req.query.county || '').toString().toLowerCase()
    const zipQ = (req.query.zip || '').toString()
    const page = Math.max(1, parseInt(req.query.page || '1'))
    const pageSize = Math.max(1, parseInt(req.query.pageSize || '25'))

    const rows = await fetchAndMerge()
    let filtered = rows
    if (countyQ) {
      filtered = filtered.filter(r => getField(r, ['County Name','County','county','Location County']).toLowerCase().includes(countyQ))
    }
    if (zipQ) {
      filtered = filtered.filter(r => getField(r, ['Location Zip Code','Location Zip','Zip','ZIP']).startsWith(zipQ))
    }

    if (all) return res.json({ total: filtered.length, results: filtered })

    const total = filtered.length
    const pages = Math.max(1, Math.ceil(total / pageSize))
    const start = (page -1) * pageSize
    const results = filtered.slice(start, start + pageSize)
    res.json({ total, page, pageSize, pages, results })
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'failed' })
  }
})

app.get('/api/inspections/refresh', async (req, res) => {
  cache = { rows: null, ts: 0 }
  await fetchAndMerge()
  res.json({ ok: true })
})

app.get('/api/counties', async (req, res) => {
  try {
    const rows = await fetchAndMerge()
    const set = new Set()
    for (const r of rows) {
      const c = getField(r, ['County Name','County','county','Location County']).trim()
      if (c) set.add(c)
    }
    const counties = Array.from(set).sort((a,b)=>a.localeCompare(b))
    res.json({ total: counties.length, counties })
  } catch (e) {
    res.status(500).json({ error: 'failed' })
  }
})

const port = process.env.PORT || 4000
app.listen(port, ()=>console.log('Server listening on', port))
