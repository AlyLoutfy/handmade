import { createContext, useContext } from 'react'
import type { Catalog, Product, Workshop } from '../shared/types'
export type Item = Product | Workshop
export type Panel = 'bag' | 'saved' | 'search' | 'menu' | 'gift' | null
export type Theme = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20
export const designs = [
  'Atelier',
  'Souk',
  'Objects',
  'Oasis',
  'Journal',
  'Mosaic',
  'Noir',
  'Postcard',
  'Bloom',
  'Tide',
  'Room',
  'Radio',
  'Viewfinder',
  'Arcade',
  'Cabinet',
  'Cosmos',
  'Loom',
  'Village',
  'Bureau',
  'Sculpt',
]
export const shopPath = (cat: string) => '/shop?category=' + encodeURIComponent(cat)
export const detailPath = (p: Item) => ('category' in p ? '/product/' : '/workshop/') + encodeURIComponent(p.id)
export const price = (n: number) => 'EGP ' + n.toLocaleString('en-US')
export const formatDate = (
  date: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
) => new Date(date).toLocaleString('en-GB', { timeZone: 'Africa/Cairo', ...options })
export const Market = createContext<{
  data: Catalog
  theme: Theme
  path: string
  categories: Product[]
  go: (path: string) => void
  panel: Panel
  open: (v: Panel) => void
  saved: string[]
  toggle: (id: string) => void
  bag: Record<string, number>
  change: (id: string, n: number) => void
  items: { item: Item; quantity: number }[]
}>(null!)
export function useMarket() {
  return useContext(Market)
}
export function Flower({ size = 40 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="flower"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <ellipse key={i} cx="20" cy="10.9" rx="4" ry="8.7" transform={'rotate(' + i * 45 + ' 20 20)'} />
      ))}
    </svg>
  )
}
export function Logo() {
  const { go } = useMarket()
  return (
    <button className="wordmark" onClick={() => go('/')} aria-label="Kenzi home">
      <Flower />
      Kenzi
    </button>
  )
}
