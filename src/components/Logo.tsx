// Logo de Line-time: hexágono con el cabezal de la línea de tiempo recortado.
export function Logo({ size = 26, color = '#e8e8e8' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-label="Line-time">
      <mask id="lt-logo-m">
        <rect width="64" height="64" fill="#fff" />
        <path d="M23 18h19l5 24-11-12H17z" fill="#000" stroke="#000" strokeWidth="3.5" strokeLinejoin="round" />
      </mask>
      <path d="M20 10h24l13 22-13 22H20L7 32z" fill={color} stroke={color} strokeWidth="7" strokeLinejoin="round" mask="url(#lt-logo-m)" />
    </svg>
  )
}
