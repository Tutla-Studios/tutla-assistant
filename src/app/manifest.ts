import type { MetadataRoute } from 'next'
import { SITE_NAME } from '@/lib/site/seo'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: 'Tutla',
    description: 'A free, open source Discord bot for your server, set up on a web dashboard.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0805',
    theme_color: '#cdb17f',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
      { src: '/logo.png', sizes: '1024x1024', type: 'image/png' },
    ],
  }
}
