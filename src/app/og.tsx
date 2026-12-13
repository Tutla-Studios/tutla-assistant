/** The picture that goes along when somebody shares a link. */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

export const OG_SIZE = { width: 1200, height: 630 }

const font = (file: string) => readFile(join(process.cwd(), 'src/bot/assets/fonts', file))

export async function ogImage(title: string, text: string) {
  const [bold, regular] = await Promise.all([font('Roboto-Bold.ttf'), font('roboto.ttf')])
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, color: '#9c9183', background: 'linear-gradient(160deg, #332217 0%, #0a0805 55%)', fontFamily: 'Roboto' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', fontSize: 36 }}>
          <span style={{ fontWeight: 700, color: '#f4efe0' }}>tutla</span>
          <span>.assistant</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: title.length > 24 ? 76 : 96, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2, color: '#ffffff' }}>{title}</div>
          <div style={{ display: 'flex', marginTop: 26, fontSize: 36, lineHeight: 1.4 }}>{text.length > 150 ? `${text.slice(0, 149).trimEnd()}…` : text}</div>
        </div>
        <div style={{ display: 'flex', height: 8, width: 160, borderRadius: 4, background: '#cdb17f' }} />
      </div>
    ),
    { ...OG_SIZE, fonts: [{ name: 'Roboto', data: bold, weight: 700, style: 'normal' }, { name: 'Roboto', data: regular, weight: 400, style: 'normal' }] },
  )
}
