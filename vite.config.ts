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
          'og:title': 'Kenzi · 20 storefront designs',
          'og:description':
            'Explore twenty ways to shop handmade goods and workshops in Egypt. Pick a design and share your favorite.',
          'og:image': 'https://alyloutfy.github.io/handmade/previews/collection.jpg',
          'og:image:alt': 'A selection of the new Kenzi designs, from Room to Sculpt',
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
