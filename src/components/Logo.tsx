import React, { useId } from 'react';

export type LogoSize = 'sm' | 'md' | 'lg';

const ICON_SIZE_CLASS: Record<LogoSize, string> = {
  sm: 'w-7 h-7',
  md: 'w-8 h-8',
  lg: 'w-9 h-9',
};

const TEXT_SIZE_CLASS: Record<LogoSize, string> = {
  sm: 'text-base',
  md: 'text-[19px]',
  lg: 'text-2xl',
};

const GAP_CLASS: Record<LogoSize, string> = {
  sm: 'gap-2',
  md: 'gap-2.5',
  lg: 'gap-3',
};

export function TaskEarnIcon({
  size = 'md',
  className = '',
}: {
  size?: LogoSize;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const lightGradId = `te-bg-light-${uid}`;
  const darkGradId = `te-bg-dark-${uid}`;
  const armGradId = `te-arm-${uid}`;

  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${ICON_SIZE_CLASS[size]} ${className}`}
    >
      <defs>
        <linearGradient id={lightGradId} x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={darkGradId} x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id={armGradId} x1="8" y1="18" x2="15" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#60A5FA" />
        </linearGradient>
      </defs>

      {/* Brand Squircle Container (Light / Dark mode aware) */}
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="9"
        fill={`url(#${lightGradId})`}
        className="dark:hidden"
      />
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="9"
        fill={`url(#${darkGradId})`}
        className="hidden dark:block"
      />
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="9"
        stroke="white"
        strokeOpacity="0.16"
        strokeWidth="1"
      />

      {/* Subtle Productivity & Earnings Step Bars */}
      <rect x="19.5" y="22.4" width="3" height="4.6" rx="1.2" fill="#93C5FD" fillOpacity="0.55" />
      <rect x="24.3" y="19.4" width="3" height="7.6" rx="1.2" fill="#93C5FD" fillOpacity="0.9" />

      {/* Left Task-Check Arm */}
      <path
        d="M8.6 18.2L14.2 23.8"
        stroke={`url(#${armGradId})`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />

      {/* Main Upward-Growth Checkmark Trajectory & Integrated Growth Apex */}
      <path
        d="M14.2 23.8L25.8 10.7"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21.0 10.5H26.0V15.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TaskEarnLogo({
  size = 'md',
  className = '',
}: {
  size?: LogoSize;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap shrink-0 select-none ${GAP_CLASS[size]} ${className}`}
    >
      <TaskEarnIcon size={size} />
      <span
        className={`font-display font-extrabold tracking-tight leading-none ${TEXT_SIZE_CLASS[size]}`}
      >
        <span className="text-[#0F172A] dark:text-white">Task</span>
        <span className="text-blue-600 dark:text-blue-400">Earn</span>
      </span>
    </span>
  );
}
