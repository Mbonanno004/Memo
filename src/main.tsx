import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App.tsx'
import type { Services } from './auth/services.ts'
import { reloadWhenIdle } from './shell/update.ts'
import './styles/tokens.css'
import './styles/base.css'

registerSW({ immediate: true, onNeedReload: () => reloadWhenIdle() })

async function services(): Promise<Services> {
  if (import.meta.env.MODE === 'test') {
    const { testServices } = await import('./data/testBackend.ts')
    return testServices('http://localhost:4174')
  }
  const { supabaseServices } = await import('./data/supabaseBackend.ts')
  return supabaseServices(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
}

const ready = await services()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App services={ready} />
  </StrictMode>,
)
