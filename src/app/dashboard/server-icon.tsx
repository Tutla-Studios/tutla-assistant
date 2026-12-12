import { Avatar } from '@tutla/design'

/** A server's picture, or its initial. Rounded square, like Discord shows servers. */
export const ServerIcon = ({ name, src, size = 46 }: { name: string; src: string | null; size?: number }) => (
  <Avatar name={name} src={src} size={size} style={{ borderRadius: size * 0.28 }} />
)
