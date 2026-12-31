import type { ReactNode } from 'react'

// Drawn from the CORA mockup. All 24×24, stroked with the current text colour.
const PATHS: Record<string, ReactNode> = {
  food: <><path d="M4 12h16a8 8 0 0 1-16 0z" /><path d="M9 8c0-1.5 1-1.5 1-3M14 8c0-1.5 1-1.5 1-3" /></>,
  car: <><path d="M5 17v-6l2-4h10l2 4v6z" /><path d="M5 12h14" /><circle cx="8.5" cy="17" r="1.3" /><circle cx="15.5" cy="17" r="1.3" /></>,
  bag: <><path d="M6 8h12l1 12H5z" /><path d="M9 8a3 3 0 0 1 6 0" /></>,
  wifi: <><path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.5a8 8 0 0 1 11 0M9.5 15.5a4 4 0 0 1 5 0" /><circle cx="12" cy="19" r=".8" /></>,
  gift: <><rect x="4" y="9" width="16" height="11" rx="2" /><path d="M12 9v11M4 13h16M12 9c-2-4-6-3-5 0 .6 1.3 3 .6 5 0zm0 0c2-4 6-3 5 0-.6 1.3-3 .6-5 0z" /></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  cap: <><path d="M3 9l9-4 9 4-9 4z" /><path d="M7 11v4c0 1.5 2.2 3 5 3s5-1.5 5-3v-4" /></>,
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  home: <><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10M10 20v-6h4v6" /></>,
  phone: <><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M11 18h2" /></>,
  plane: <path d="M10 14l-6-2 1.5-1.5 6 .5L16 6.500c1-1 3-1.5 3.5-1s0 2.5-1 3.500L14 13.500l.5 6L13 21l-2-6-3 2.500V20l-1.5.500-1-3-3-1 .5-1.500h2.500z" />,
  star: <path d="M12 4l2.4 5 5.6.8-4 3.9.9 5.600L12 16.7 7.1 19.3 8 13.7 4 9.8 9.6 9z" />,
  coin: <><circle cx="12" cy="12" r="8.5" /><path d="M14.5 9.500c0-1-1-1.8-2.5-1.800S9.5 8.5 9.5 9.6 10.7 11.3 12 11.500s2.5.7 2.5 1.9-1 1.9-2.5 1.9-2.5-.9-2.5-1.800M12 6.500v1.200M12 15.300v1.2" /></>,
  cash: <><rect x="3" y="7" width="18" height="10" rx="2.5" /><circle cx="12" cy="12" r="2.5" /></>,
  up: <><path d="M4 17l6-6 4 4 6-7" /><path d="M15 8h5v5" /></>,
  swap: <path d="M4 8h14l-3-3M20 16H6l3 3" />,
  user: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></>,
  case: <><rect x="3" y="7" width="18" height="12" rx="2.5" /><path d="M9 7V5h6v2M3 12h18" /></>,
  bank: <><path d="M3 10l9-6 9 6" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" /></>,
  card: <><rect x="3" y="6" width="18" height="12" rx="3" /><path d="M3 10h18M7 15h4" /></>,
  piggy: <><path d="M5 12c0-3 3-5 7-5s7 2 7 5c0 1.7-.8 3-2 4v2.500h-3V17h-4v1.500H7V16c-1.2-1-2-2.3-2-4z" /><circle cx="15.5" cy="11" r=".6" /></>,
  dots: <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="2.6" />,
  // interface
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  down: <path d="M6 9l6 6 6-6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  arrowUp: <path d="M12 19V5M6 11l6-6 6 6" />,
  arrowDown: <path d="M12 5v14M6 13l6 6 6-6" />,
  check: <path d="M5 12.500l4.5 4.500L19 7.5" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  eye: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18" /><path d="M10.6 6.100A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 7.300C3.8 9 2 12 2 12s3.6 7 10 7c1.5 0 2.8-.3 4-.8" /></>,
  pencil: <path d="M4 20l1-4L16.5 4.500a2.1 2.1 0 0 1 3 3L8 19z" />,
  trash: <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5" />,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="3" /><path d="M4 10h16M9 3v4M15 3v4" /></>,
  backspace: <><path d="M9 6h11v12H9l-6-6z" /><path d="M12 10l4 4M16 10l-4 4" /></>,
  download: <path d="M12 4v11M7.5 11l4.5 4.500L16.5 11M5 20h14" />,
  ledger: <><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z" /><path d="M9 8h6M9 12h6" /></>,
  wallet: <><path d="M4 8a2 2 0 0 1 2-2h11v2" /><rect x="3" y="8" width="18" height="12" rx="3" /><circle cx="16.5" cy="14" r="1.2" /></>,
  charts: <><path d="M12 3v9h9" /><path d="M20.5 15A9 9 0 1 1 9 3.5" /></>,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3.6" />,
  tag: <><path d="M4 4h7l9 9-7 7-9-9z" /><circle cx="8.5" cy="8.5" r="1.2" /></>,
  sheet: <><rect x="4" y="3" width="16" height="18" rx="3" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  target: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 12l5-5" /></>,
  bell: <><path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z" /><path d="M10 21h4" /></>,
  lock: <><rect x="5" y="11" width="14" height="9" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  shield: <><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" /><path d="M9 12l2.2 2.200L15.5 10" /></>,
  out: <path d="M14 4H6v16h8M10 12h10M17 8.500l3.5 3.5-3.5 3.5" />,
}

export const WALLET_ICONS = ['bank', 'card', 'piggy', 'user', 'case', 'up', 'coin', 'cash']
export const CATEGORY_ICONS = ['heart', 'bag', 'gift', 'cap', 'star', 'coin', 'food', 'car', 'home', 'wifi', 'phone', 'receipt', 'card', 'cash', 'plane', 'up', 'swap', 'dots']

export function Icon({ name, size = 20, weight = 2 }: { name: string; size?: number; weight?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name] ?? PATHS.dots}
    </svg>
  )
}

export function Mascot({ size, ring = '#29104A' }: { size: number; ring?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="20" fill="#E3B8B1" stroke={ring} strokeWidth="3" />
      <circle cx="18" cy="22" r="2.4" fill="#150016" />
      <circle cx="30" cy="22" r="2.4" fill="#150016" />
      <path d="M19 29q5 4.5 10 0" fill="none" stroke="#150016" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="13.5" cy="28" r="2.6" fill="#845162" opacity="0.55" />
      <circle cx="34.5" cy="28" r="2.6" fill="#845162" opacity="0.55" />
    </svg>
  )
}
