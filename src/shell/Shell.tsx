import { Link, Route, Routes } from 'react-router'
import { SignOut } from '../auth/SignOut.tsx'
import { usePlaces } from '../data/queries.ts'
import { SyncStatus } from './SyncStatus.tsx'

function AllPlaces() {
  return (
    <main>
      <ul>{usePlaces()?.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
      <Link to="/settings">Settings</Link>
    </main>
  )
}

export function Shell() {
  return (
    <>
      <SyncStatus />
      <Routes>
        <Route path="/settings" element={<SignOut />} />
        <Route path="*" element={<AllPlaces />} />
      </Routes>
    </>
  )
}
