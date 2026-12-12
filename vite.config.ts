import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'storefront-preview-card',
      apply: (_, env) => env.mode === 'pages',
      transformIndexHtml() {
        const tags = {
          'og:type': 'website',
          'og:title': 'Kenzi · 10 storefront designs',
          'og:description':
            'Explore ten ways to shop handmade goods and workshops in Egypt. Pick a design and share your favorite.',
          'og:image': 'https://alyloutfy.github.io/handmade/previews/kenzi.jpg',
          'og:image:alt': 'All ten Kenzi homepage designs, from Atelier to Tide',
          'og:image:width': '1200',
          'og:image:height': '630',
        }
        return [
          { tag: 'meta', attrs: { name: 'robots', content: 'noindex' } },
          { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
          ...Object.entries(tags).map(([property, content]) => ({ tag: 'meta', attrs: { property, content } })),
        ]
      },
    },
  ],
  server: {
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || '3001') },
    fs: { deny: ['.env', '.env.*', '**/*.{crt,pem}', '**/.git/**', '**/.data/**', '**/server/**'] },
  },
})
