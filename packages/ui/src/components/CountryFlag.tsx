import { COUNTRIES, type CountryCode } from '@wcambios/domain';

interface CountryFlagProps {
  code: CountryCode;
  className?: string;
}

const IS_MOBILE_OS = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/** En móviles usa banderas emoji nativas (Android/iOS); en PC usa SVG inline porque Windows omite banderas emoji. */
export function CountryFlag({ code, className = '' }: CountryFlagProps) {
  if (IS_MOBILE_OS) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center text-[15px] leading-none ${className}`}
      >
        {COUNTRIES[code]?.flag || code}
      </span>
    );
  }

  const baseClass = `inline-block h-[14px] w-[21px] shrink-0 rounded-[2px] ring-1 ring-black/15 dark:ring-white/15 ${className}`;

  switch (code) {
    case 'CL':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="24" height="8" fill="#FFFFFF" />
          <rect y="8" width="24" height="8" fill="#D52B1E" />
          <rect width="9" height="8" fill="#0039A6" />
          <polygon
            points="4.5,1.8 5.1,3.5 6.9,3.5 5.4,4.5 6,6.2 4.5,5.1 3,6.2 3.6,4.5 2.1,3.5 3.9,3.5"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'VE':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="24" height="5.34" fill="#FFCC00" />
          <rect y="5.34" width="24" height="5.33" fill="#00247D" />
          <rect y="10.67" width="24" height="5.33" fill="#CF142B" />
          <g fill="#FFFFFF">
            <circle cx="8" cy="8.7" r="0.65" />
            <circle cx="9.8" cy="7.7" r="0.65" />
            <circle cx="12" cy="7.3" r="0.65" />
            <circle cx="14.2" cy="7.7" r="0.65" />
            <circle cx="16" cy="8.7" r="0.65" />
          </g>
        </svg>
      );
    case 'CO':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="24" height="8" fill="#FCD116" />
          <rect y="8" width="24" height="4" fill="#003893" />
          <rect y="12" width="24" height="4" fill="#CE1126" />
        </svg>
      );
    case 'PE':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="8" height="16" fill="#D91023" />
          <rect x="8" width="8" height="16" fill="#FFFFFF" />
          <rect x="16" width="8" height="16" fill="#D91023" />
        </svg>
      );
    case 'AR':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="24" height="5.34" fill="#74ACDF" />
          <rect y="5.34" width="24" height="5.33" fill="#FFFFFF" />
          <rect y="10.67" width="24" height="5.33" fill="#74ACDF" />
          <circle cx="12" cy="8" r="1.9" fill="#F6B40E" />
        </svg>
      );
    case 'EC':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="24" height="8" fill="#FFD100" />
          <rect y="8" width="24" height="4" fill="#0033A0" />
          <rect y="12" width="24" height="4" fill="#EF3340" />
          <ellipse cx="12" cy="8" rx="1.8" ry="2.2" fill="#8B6F47" stroke="#3B2F2F" strokeWidth="0.5" />
        </svg>
      );
    case 'US':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect y="0" width="24" height="2.3" fill="#B22234" />
          <rect y="4.5" width="24" height="2.3" fill="#B22234" />
          <rect y="9" width="24" height="2.3" fill="#B22234" />
          <rect y="13.5" width="24" height="2.5" fill="#B22234" />
          <rect width="11" height="8.5" fill="#3C3B6E" />
          <g fill="#FFFFFF">
            <circle cx="2.8" cy="2.3" r="0.6" />
            <circle cx="5.5" cy="2.3" r="0.6" />
            <circle cx="8.2" cy="2.3" r="0.6" />
            <circle cx="4.1" cy="4.3" r="0.6" />
            <circle cx="6.8" cy="4.3" r="0.6" />
            <circle cx="2.8" cy="6.3" r="0.6" />
            <circle cx="5.5" cy="6.3" r="0.6" />
            <circle cx="8.2" cy="6.3" r="0.6" />
          </g>
        </svg>
      );
    case 'PA':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="12" height="8" fill="#FFFFFF" />
          <rect x="12" width="12" height="8" fill="#D21034" />
          <rect y="8" width="12" height="8" fill="#005293" />
          <rect x="12" y="8" width="12" height="8" fill="#FFFFFF" />
          <polygon
            points="6,2.1 6.5,3.5 7.9,3.5 6.8,4.3 7.2,5.7 6,4.9 4.8,5.7 5.2,4.3 4.1,3.5 5.5,3.5"
            fill="#005293"
          />
          <polygon
            points="18,10.1 18.5,11.5 19.9,11.5 18.8,12.3 19.2,13.7 18,12.9 16.8,13.7 17.2,12.3 16.1,11.5 17.5,11.5"
            fill="#D21034"
          />
        </svg>
      );
    case 'ES':
      return (
        <svg viewBox="0 0 24 16" aria-hidden="true" className={baseClass}>
          <rect width="24" height="4" fill="#AA151B" />
          <rect y="4" width="24" height="8" fill="#F1BF00" />
          <rect y="12" width="24" height="4" fill="#AA151B" />
          <rect x="5" y="6" width="2.4" height="3.6" rx="0.6" fill="#AA151B" />
        </svg>
      );
  }
}
