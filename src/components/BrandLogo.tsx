import React, { useId } from 'react';
import { Lock } from 'lucide-react';

export interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  badge?: 'lock';
  className?: string;
}

const SIZE_PX: Record<NonNullable<BrandLogoProps['size']>, number> = {
  sm: 34,
  md: 46,
  lg: 54,
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  badge,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const px = SIZE_PX[size];
  const gradId = `fhb-bg-${uid}`;
  const glowId = `fhb-glow-${uid}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: px, height: px }}
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full drop-shadow-xs"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0284c7" />
            <stop offset="52%" stopColor="#0ea5e9" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>
          <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="55%" stopColor="#a5f3fc" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#a5f3fc" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Rounded-square gradient badge */}
        <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${gradId})`} />
        {/* Subtle inner highlight border */}
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="15"
          stroke="white"
          strokeOpacity="0.24"
          strokeWidth="1.5"
        />

        {/* Protective family heart-shield contour */}
        <path
          d="M32 50.5C32 50.5 14.5 41.2 13.5 26.8C12.9 18.8 18.6 13.8 25.1 14.2C28.4 14.4 30.8 16.2 32 18.4C33.2 16.2 35.6 14.4 38.9 14.2C45.4 13.8 51.1 18.8 50.5 26.8C49.5 41.2 32 50.5 32 50.5Z"
          fill="white"
          fillOpacity="0.14"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Crisp ECG heartbeat waveform */}
        <path
          d="M11 32.5H20.5L24.2 25L29.2 40.5L34.5 20.5L38.6 35.5L41.8 32.5H49"
          stroke="white"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Glowing terminal pulse dot */}
        <circle cx="50" cy="32.5" r="5" fill={`url(#${glowId})`} />
        <circle cx="50" cy="32.5" r="2.3" fill="white" />
      </svg>

      {badge === 'lock' && (
        <span className="absolute -bottom-1 -right-1 bg-amber-500 text-white rounded-full p-1 shadow ring-2 ring-white dark:ring-slate-900">
          <Lock className="w-3 h-3" />
        </span>
      )}
    </div>
  );
};
