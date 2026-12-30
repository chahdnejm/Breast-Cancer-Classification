import React from 'react';

interface LogoMarkProps {
  variant: 'light' | 'empty';
  size?: number;
}

/** Exact CellSense overlapping twin-ring logo mark */
export const LogoMark: React.FC<LogoMarkProps> = ({ variant, size = 40 }) => {
  const strokeColor = variant === 'light' ? '#FFFFFF' : '#145861';
  const strokeW = variant === 'light' ? 3.2 : 4.2;
  const h = size * 0.62;

  return (
    <svg
      width={size}
      height={h}
      viewBox="0 0 68 42"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="23" cy="21" r="16" stroke={strokeColor} strokeWidth={strokeW} />
      <circle cx="45" cy="21" r="16" stroke={strokeColor} strokeWidth={strokeW} />
      <circle cx="23" cy="21" r="6.8" fill="#63C5CF" />
      <circle cx="45" cy="21" r="6.8" fill="#DE4B7A" />
    </svg>
  );
};
