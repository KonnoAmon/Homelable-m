import { useId } from 'react';
import { selectInterfaceIsLight, useThemeStore } from '@/stores/themeStore';

/**
 * The Homelable-m mark is an original M-shaped network: one stroke joining four
 * nodes. Dark is the default palette; on the Light interface the disc turns
 * pale and the accents deepen so the mark keeps contrast on white.
 */
const MARK = {
  dark: {
    disc: '#0d1117', discStroke: 'none', glow: '#00d4ff', glowOpacity: 0.1,
    stroke: '#00d4ff', base: '#39d353', peak: '#a855f7',
    house: '#161b22', outline: '#00d4ff',
  },
  light: {
    disc: '#e8f6fd', discStroke: 'rgba(2, 136, 209, 0.25)', glow: '#03a9f4', glowOpacity: 0.12,
    stroke: '#0288d1', base: '#2e9e44', peak: '#8e44ec',
    house: '#ffffff', outline: '#0288d1',
  },
} as const;

/** Canonical M path — kept in sync with `public/favicon.svg`. */
const MARK_PATH = 'M14 48 L24 20 L32 35 L40 20 L50 48';

/** A soft house-shaped halo keeps the homelab lineage behind the M network. */
const HALO_PATH = 'M32 11 L53 30 L48 30 L48 53 L16 53 L16 30 L11 30 Z';

interface LogoProps {
  size?: number;
  showText?: boolean;
  className?: string;
}

/**
 * Homelable-m mark — the M endpoints and peaks are network nodes.
 * Wordmark: "Homelable" in the foreground token, "-m" in the primary token.
 */
export function Logo({ size = 32, showText = true, className = '' }: LogoProps) {
  // Colons are legal in a URL fragment but confuse some tooling — strip them.
  const uid = useId().replace(/:/g, '');
  const bgGlow = `homelable-m-bg-glow-${uid}`;
  const houseHalo = `homelable-house-halo-${uid}`;
  const nodeGlow = `homelable-node-glow-${uid}`;
  const light = useThemeStore(selectInterfaceIsLight);
  const c = light ? MARK.light : MARK.dark;
  const glow = light ? undefined : `url(#${nodeGlow})`;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        data-testid="logo-mark"
        data-variant={light ? 'light' : 'dark'}
      >
        <defs>
          <radialGradient id={bgGlow} cx="50%" cy="35%" r="55%">
            <stop offset="0%" stopColor={c.glow} stopOpacity={c.glowOpacity} />
            <stop offset="100%" stopColor={c.disc} stopOpacity="0" />
          </radialGradient>
          <clipPath id={houseHalo}>
            <path d={HALO_PATH} fill={c.house} stroke={c.outline} />
          </clipPath>
          <filter id={nodeGlow}>
            <feGaussianBlur stdDeviation="1.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Background */}
        <circle cx="32" cy="32" r="31.5" fill={c.disc} stroke={c.discStroke} strokeWidth="1" />
        <circle
          cx="32"
          cy="32"
          r="32"
          fill={`url(#${bgGlow})`}
          clipPath={`url(#${houseHalo})`}
        />

        {/* M-shaped network stroke */}
        <path
          d={MARK_PATH}
          stroke={c.stroke}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          data-testid="logo-m"
        />

        {/* Four network nodes at the M's endpoints and peaks */}
        <circle data-node="base-left" cx="14" cy="48" r="3.8" fill={c.base} />
        <circle data-node="peak-left" cx="24" cy="20" r="3.2" fill={c.peak} filter={glow} />
        <circle data-node="peak-right" cx="40" cy="20" r="3.2" fill={c.peak} filter={glow} />
        <circle data-node="base-right" cx="50" cy="48" r="3.8" fill={c.base} />

        {/* Connector ring at the M's valley */}
        <circle cx="32" cy="35" r="4.5" fill="none" stroke={c.stroke} strokeWidth="1.2" opacity="0.35" />
      </svg>
      {showText && (
        <span
          data-testid="logo-wordmark"
          className="font-bold tracking-tight"
          style={{ fontSize: size * 0.55, fontFamily: 'Inter, sans-serif' }}
        >
          <span style={{ color: 'var(--foreground, #e6edf3)' }}>Homelable</span>
          <span style={{ color: 'var(--primary, #00d4ff)' }}>-m</span>
        </span>
      )}
    </div>
  );
}
