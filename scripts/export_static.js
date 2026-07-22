const fs = require('fs')
const path = require('path')
const Papa = require('papaparse')

const DISTRICT_URLS = [
  'https://www2.myfloridalicense.com/sto/file_download/extracts/1fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/2fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/3fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/4fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/5fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/6fdinspi.csv',
  'https://www2.myfloridalicense.com/sto/file_download/extracts/7fdinspi.csv',
]

// The raw DBPR extracts include ~58 "Violation NN" columns we don't need for
// search/display, which bloats the payload ~5-10x. Only keep the fields the
// UI actually uses, under short, stable keys (see src/utils/fetchData.ts).
function normalizeRow(r) {
  const get = (...candidates) => {
    for (const c of candidates) {
      if (r[c] !== undefined && r[c] !== null && String(r[c]).trim() !== '') return String(r[c]).trim()
    }
    return ''
  }
  return {
    business: get('Business (DBA-Does Business As) Name', 'Business Name'),
    address: get('Location Address'),
    city: get('Location City'),
    zip: get('Location Zip Code', 'Location Zip'),
    county: get('County Name', 'County'),
    date: get('Inspection Date'),
    type: get('Inspection Type'),
    result: get('Inspection Disposition'),
    violations: get('Number of Total Violations'),
    violationsHigh: get('Number of High Priority Violations'),
    violationsIntermediate: get('Number of Intermediate Violations'),
    violationsBasic: get('Number of Basic Violations'),
  }
}

async function fetchText(url) {
  try {
    const res = await fetch(url)
    if (!res.ok) return ''
    return await res.text()
  } catch (e) {
    return ''
  }
}

async function build(outputDir = 'release') {
  const texts = await Promise.all(DISTRICT_URLS.map(u => fetchText(u)))
  const rows = []
  for (const t of texts) {
    if (!t) continue
    const parsed = Papa.parse(t, { header: true, skipEmptyLines: true })
    if (parsed && parsed.data) {
      for (const r of parsed.data) {
        // trim BOM/whitespace from header keys before normalizing
        const trimmed = {}
        for (const [k, v] of Object.entries(r)) {
          trimmed[String(k || '').replace(/\uFEFF/g, '').trim()] = v
        }
        rows.push(normalizeRow(trimmed))
      }
    }
  }

  // ensure output dir
  fs.mkdirSync(outputDir, { recursive: true })
  const apiDir = path.join(outputDir, 'api')
  fs.mkdirSync(apiDir, { recursive: true })

  // write inspections JSON (as single-line JSON to keep file small)
  const inspectionsPath = path.join(apiDir, 'inspections.json')
  fs.writeFileSync(inspectionsPath, JSON.stringify(rows))

  // derive counties (the DBPR extracts use the "County Name" column)
  const set = new Set()
  for (const r of rows) {
    if (r.county) set.add(r.county)
  }
  const counties = Array.from(set).sort((a,b)=>a.localeCompare(b))
  const countiesPath = path.join(apiDir, 'counties.json')
  fs.writeFileSync(countiesPath, JSON.stringify({ total: counties.length, counties }))

  console.log('Wrote', inspectionsPath, countiesPath, `(${rows.length} rows)`)
}

if (require.main === module) {
  const out = process.argv[2] || 'release'
  build(out).catch(err => { console.error(err); process.exit(1) })
}

