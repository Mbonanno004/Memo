import type { ReactNode } from 'react'

const icon = (paths: ReactNode) =>
  function Icon({ size = 22 }: { size?: number }) {
    return (
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={{ flex: 'none', display: 'block' }}
      >
        {paths}
      </svg>
    )
  }

export const SemesterIcon = icon(
  <>
    <rect x="3" y="4" width="5" height="16" rx="1" />
    <rect x="10" y="4" width="5" height="10" rx="1" />
    <rect x="17" y="4" width="4" height="13" rx="1" />
  </>,
)
export const ListIcon = icon(<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />)
export const InboxIcon = icon(<path d="M4 13l3-8h10l3 8v6H4zM4 13h5l1.500 2.500h3L15 13h5" />)
export const MenuIcon = icon(<path d="M4 7h16M4 12h16M4 17h10" />)
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />)
export const CheckIcon = icon(<path d="M5 12l5 5 9-10" />)
export const ChevronIcon = icon(<path d="M6 9l6 6 6-6" />)
export const UpIcon = icon(<path d="M6 15l6-6 6 6" />)
export const CloseIcon = icon(<path d="M6 6l12 12M18 6L6 18" />)
export const EditIcon = icon(<path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3" />)
export const SettingsIcon = icon(<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5" />)
export const ByDateIcon = icon(<path d="M4 6h16M4 11h10M4 16h7M17 13v7M14 17l3 3 3-3" />)
export const MoveIcon = icon(<path d="M12 5h.01M12 12h.01M12 19h.01" />)
export const ByClassIcon = SemesterIcon
