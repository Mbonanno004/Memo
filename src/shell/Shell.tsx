import { Navigate, Route, Routes, useLocation } from 'react-router'
import { usePlaces, useSettings } from '../data/queries.ts'
import { PlacePage } from '../places/PlacePage.tsx'
import { Settings } from '../settings/Settings.tsx'
import { AllPlaces } from './AllPlaces.tsx'
import { BottomBar } from './BottomBar.tsx'
import { openingHref, resolvePins } from './pins.ts'
import { Sidebar } from './Sidebar.tsx'
import { SyncStatus } from './SyncStatus.tsx'
import { ToastProvider } from './UndoToast.tsx'
import { useWide } from './useWide.ts'
import './shell.css'

export function Shell() {
  const settings = useSettings()
  const places = usePlaces()
  const wide = useWide()
  const { pathname } = useLocation()
  if (!settings || !places) return null
  const pins = resolvePins(settings, places)
  const home = openingHref(settings, places)
  return (
    <ToastProvider>
      <div className={wide ? 'app wide' : 'app'}>
        {wide && <Sidebar pins={pins} places={places} />}
        <div className="content">
          <SyncStatus />
          <Routes>
            <Route path="/" element={<Navigate to={home} replace />} />
            <Route path="/p/:placeId" element={<PlacePage key={pathname} />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<AllPlaces />} />
          </Routes>
        </div>
        {!wide && (
          <div className="bottom">
            <BottomBar pins={pins} />
          </div>
        )}
      </div>
    </ToastProvider>
  )
}
