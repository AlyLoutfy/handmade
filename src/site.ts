import type { Catalog } from '../shared/types'
import type { Theme } from './market'
export const publicPreview = import.meta.env.MODE === 'pages'
export const asset = (path: string) => import.meta.env.BASE_URL + path.replace(/^\//, '')
export const pathName = () =>
  publicPreview ? location.hash.slice(1) || '/' : location.pathname + location.search
export const sitePath = (route: string, design: Theme) =>
  publicPreview ? asset('') + '?design=' + design + (route === '/' ? '' : '#' + route) : route
export async function loadCatalog(): Promise<Catalog> {
  if (publicPreview) {
    const { seed } = await import('../server/seed')
    const prepare = <T extends { image: string }>(item: T) => ({ ...item, image: asset(item.image) })
    return {
      ...seed,
      products: seed.products.map(prepare),
      workshops: seed.workshops.map(prepare),
      demo: true,
      mode: 'disabled',
    }
  }
  const response = await fetch('/api/catalog')
  if (!response.ok) throw new Error('Catalog unavailable')
  return response.json()
}
