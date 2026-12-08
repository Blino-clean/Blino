// Shared BlinoLogo component — used across all pages
// Props:
//   light  — white text/icon (for dark navy backgrounds)
//   size   — 'sm' | 'md' (default) | 'lg'

type BlinoLogoProps = {
  light?: boolean;
  size?: 'sm' | 'md' | 'lg';
};

const SIZES = {
  sm:  { w: 160, h: 41 },
  md:  { w: 220, h: 56 },
  lg:  { w: 280, h: 72 },
};

export function BlinoLogo({ light = false, size = 'md' }: BlinoLogoProps) {
  const { w, h } = SIZES[size];
  return (
    <svg viewBox="0 0 280 72" width={w} height={h} xmlns="http://www.w3.org/2000/svg">
      <rect x="0" y="0" width="56" height="56" rx="14"
        fill={light ? 'rgba(255,255,255,0.15)' : '#13274F'} />
      <rect x="11" y="8" width="11" height="40" rx="3.5" fill="#FFFFFF" />
      <path d="M22 8 Q42 8 42 19 Q42 28 22 28 Z" fill="#FFFFFF" />
      <path d="M22 28 Q44 28 44 39 Q44 48 22 48 Z" fill="#0E9E7A" />
      <text
        x="66" y="39"
        fontFamily="system-ui,-apple-system,Helvetica Neue,Arial,sans-serif"
        fontSize="30" fontWeight="600" letterSpacing="-0.5"
        fill={light ? '#FFFFFF' : '#13274F'}
      >
        blino
      </text>
    </svg>
  );
}
