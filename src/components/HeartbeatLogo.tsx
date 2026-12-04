import React from 'react';

interface HeartbeatLogoProps {
  className?: string;
  size?: number;
}

export const HeartbeatLogo: React.FC<HeartbeatLogoProps> = ({
  className = '',
  size = 32,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="40" height="40" rx="11" className="fill-sky-600 dark:fill-sky-500" />
    <path
      d="M8 21H13.5L16.5 13L20.5 28L24.5 17L27 21H32"
      stroke="white"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
