import React from 'react'
import Search from './components/Search'

export default function App(){
  return (
    <div className="min-h-screen">
      <header className="bg-white shadow p-4">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-xl font-bold">Florida Restaurant Inspections</h1>
          <p className="text-sm text-gray-600">Search inspections by county or ZIP. Data from MyFloridaLicense public extracts.</p>
        </div>
      </header>
      <main className="py-6">
        <Search />
      </main>
    </div>
  )
}
