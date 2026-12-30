import { AddButton, QuickAddProvider } from '../task/QuickAdd.tsx'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { usePlaces, useSettings } from '../data/queries.ts'
import { ArchivePrompt } from '../places/ArchivePrompt.tsx'
import { EditPlace } from '../places/EditPlace.tsx'
import { ListForm } from '../places/ListForm.tsx'
import { SemesterForm } from '../places/SemesterForm.tsx'
import '../places/places.css'
import { PlaceLayout } from '../places/PlacePage.tsx'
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
      <QuickAddProvider>
        <div className={wide ? 'app wide' : 'app'}>
          {wide && <Sidebar pins={pins} places={places} />}
          <div className="content">
            <SyncStatus />
            <ArchivePrompt places={places} settings={settings} />
            <Routes>
              <Route path="/" element={<Navigate to={home} replace />} />
              <Route element={<PlaceLayout />}>
                <Route path="/p/:placeId" />
                <Route path="/task/:taskId" />
              </Route>
              <Route path="/p/:placeId/edit" element={<EditPlace key={pathname} />} />
              <Route path="/new/semester" element={<SemesterForm />} />
              <Route path="/new/list" element={<ListForm />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="*" element={<AllPlaces />} />
            </Routes>
          </div>
          {!wide && (
            <div className="bottom">
              <BottomBar pins={pins} />
              <AddButton />
            </div>
          )}
        </div>
      </QuickAddProvider>
    </ToastProvider>
  )
}
