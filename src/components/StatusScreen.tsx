import { useState, type FormEvent } from 'react';

export interface StatusScreenAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
}

export interface StatusScreenReason {
  title: string;
  detail: string;
}

export interface StatusScreenProps {
  variant: '404' | 'error' | 'server-error' | 'maintenance';
  badgeText?: string;
  headline: string;
  reasons: StatusScreenReason[];
  embedded?: boolean;
  actions?: StatusScreenAction[];
  onNavigate?: (path: string) => void;
  role?: 'alert';
}

const BROWSE_LINKS = [
  { label: 'Kova Homepage', path: '/' },
  { label: 'My Kova', path: '/account/profile' },
  { label: 'Search products', path: '/products' },
  { label: 'Help center', path: '/help' },
] as const;

function StatusIllustration({
  variant,
  badgeText,
}: {
  variant: '404' | 'error' | 'server-error' | 'maintenance';
  badgeText?: string;
}) {
  if (variant === '404') {
    return (
      <svg
        viewBox="0 0 220 200"
        fill="none"
        aria-hidden="true"
        className="w-[176px] sm:w-[208px] h-auto shrink-0"
      >
        <circle cx="106" cy="104" r="76" fill="#FFEFE6" />
        <ellipse cx="108" cy="166" rx="64" ry="8" fill="#F3D6C4" />
        {/* Open Kova delivery parcel */}
        <path
          d="M58 92L108 72L158 92V146L108 164L58 146V92Z"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M58 92L108 112L158 92"
          stroke="#171717"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M108 112V164"
          stroke="#171717"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Open box flaps */}
        <path
          d="M58 92L42 74L92 56L108 72"
          fill="#FFF7F2"
          stroke="#171717"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M158 92L174 74L124 56L108 72"
          fill="#FFF7F2"
          stroke="#171717"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        {/* Floating 404 tag */}
        <rect
          x="130"
          y="36"
          width="54"
          height="26"
          rx="13"
          fill="#FF6E20"
        />
        <text
          x="157"
          y="53"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="12"
          fontWeight="700"
          fontFamily="Inter, sans-serif"
        >
          404
        </text>
        {/* Question bubble */}
        <circle
          cx="78"
          cy="44"
          r="17"
          fill="#FFFFFF"
          stroke="#FF6E20"
          strokeWidth="2.5"
        />
        <text
          x="78"
          y="50"
          textAnchor="middle"
          fill="#FF6E20"
          fontSize="17"
          fontWeight="700"
          fontFamily="Inter, sans-serif"
        >
          ?
        </text>
      </svg>
    );
  }

  if (variant === 'server-error') {
    const label = badgeText || '500';
    return (
      <svg
        viewBox="0 0 220 200"
        fill="none"
        aria-hidden="true"
        className="w-[176px] sm:w-[208px] h-auto shrink-0"
      >
        <circle cx="106" cy="104" r="76" fill="#FFEFE6" />
        <ellipse cx="108" cy="166" rx="64" ry="8" fill="#F3D6C4" />
        {/* Top server rack */}
        <rect
          x="46"
          y="64"
          width="124"
          height="40"
          rx="12"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="2.5"
        />
        <circle cx="68" cy="84" r="4" fill="#FF6E20" />
        <circle cx="82" cy="84" r="4" fill="#DCDCDC" />
        <path
          d="M104 84H122M134 84H150"
          stroke="#171717"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Bottom server rack */}
        <rect
          x="46"
          y="114"
          width="124"
          height="40"
          rx="12"
          fill="#FFF7F2"
          stroke="#171717"
          strokeWidth="2.5"
        />
        <circle cx="68" cy="134" r="4" fill="#FF6E20" />
        <circle cx="82" cy="134" r="4" fill="#DCDCDC" />
        {/* Disconnected cross */}
        <path
          d="M114 128L126 140M126 128L114 140"
          stroke="#FF6E20"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M136 134H150"
          stroke="#171717"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Floating status code pill */}
        <rect
          x="130"
          y="36"
          width="54"
          height="26"
          rx="13"
          fill="#FF6E20"
        />
        <text
          x="157"
          y="53"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="12"
          fontWeight="700"
          fontFamily="Inter, sans-serif"
        >
          {label}
        </text>
        {/* Alert bubble */}
        <circle
          cx="74"
          cy="44"
          r="17"
          fill="#FFFFFF"
          stroke="#FF6E20"
          strokeWidth="2.5"
        />
        <path
          d="M74 36V45.5"
          stroke="#FF6E20"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx="74" cy="51.5" r="1.6" fill="#FF6E20" />
      </svg>
    );
  }

  if (variant === 'maintenance') {
    const label = badgeText || '503';
    return (
      <svg
        viewBox="0 0 220 200"
        fill="none"
        aria-hidden="true"
        className="w-[176px] sm:w-[208px] h-auto shrink-0"
      >
        <circle cx="106" cy="104" r="76" fill="#FFEFE6" />
        <ellipse cx="108" cy="166" rx="64" ry="8" fill="#F3D6C4" />
        {/* Main dashboard/server card */}
        <rect
          x="44"
          y="62"
          width="128"
          height="92"
          rx="16"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="2.5"
        />
        <path d="M44 84H172" stroke="#ECECEC" strokeWidth="2" />
        <circle cx="60" cy="73" r="3" fill="#FF6E20" />
        <circle cx="71" cy="73" r="3" fill="#DCDCDC" />
        <circle cx="82" cy="73" r="3" fill="#DCDCDC" />
        {/* Soft inner accent panel */}
        <rect
          x="62"
          y="98"
          width="92"
          height="42"
          rx="10"
          fill="#FFF7F2"
          stroke="#F3D6C4"
          strokeWidth="1.5"
        />
        {/* Gear icon inside card */}
        <circle
          cx="108"
          cy="119"
          r="11"
          fill="#FFFFFF"
          stroke="#171717"
          strokeWidth="2.5"
        />
        <circle cx="108" cy="119" r="4" fill="#FF6E20" />
        <path
          d="M108 103V107M108 131V135M92 119H96M120 119H124M96.7 107.7L99.5 110.5M116.5 127.5L119.3 130.3M119.3 107.7L116.5 110.5M99.5 127.5L96.7 130.3"
          stroke="#171717"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        {/* Floating 503 tag */}
        <rect
          x="130"
          y="36"
          width="54"
          height="26"
          rx="13"
          fill="#FF6E20"
        />
        <text
          x="157"
          y="53"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="12"
          fontWeight="700"
          fontFamily="Inter, sans-serif"
        >
          {label}
        </text>
        {/* Wrench bubble */}
        <circle
          cx="74"
          cy="44"
          r="17"
          fill="#FFFFFF"
          stroke="#FF6E20"
          strokeWidth="2.5"
        />
        <path
          d="M80 39.5a5 5 0 0 0-6.6 6.6l-4.2 4.2a1.8 1.8 0 0 0 2.5 2.5l4.2-4.2A5 5 0 0 0 82.5 42l-2.8 2.8-2.5-2.5L80 39.5Z"
          stroke="#FF6E20"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 220 200"
      fill="none"
      aria-hidden="true"
      className="w-[176px] sm:w-[208px] h-auto shrink-0"
    >
      <circle cx="108" cy="102" r="76" fill="#FFEFE6" />
      <ellipse cx="108" cy="166" rx="64" ry="8" fill="#F3D6C4" />
      {/* Clean browser window card */}
      <rect
        x="42"
        y="52"
        width="132"
        height="98"
        rx="16"
        fill="#FFFFFF"
        stroke="#171717"
        strokeWidth="2.5"
      />
      <path
        d="M42 74H174"
        stroke="#ECECEC"
        strokeWidth="2"
      />
      <circle cx="58" cy="63" r="3" fill="#FF6E20" />
      <circle cx="69" cy="63" r="3" fill="#DCDCDC" />
      <circle cx="80" cy="63" r="3" fill="#DCDCDC" />
      {/* Broken connection line */}
      <path
        d="M72 114H96M120 114H144"
        stroke="#171717"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M102 106L114 122M114 106L102 122"
        stroke="#FF6E20"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Alert badge */}
      <circle cx="164" cy="52" r="18" fill="#FF6E20" />
      <path
        d="M164 43V53"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="164" cy="59.5" r="1.8" fill="#FFFFFF" />
    </svg>
  );
}

function KovaWordmark() {
  return (
    <span className="inline-flex items-center select-none font-kova-logo text-[30px] sm:text-[34px] text-[#ff6e20] tracking-[-2px] leading-none">
      <span>K</span>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        className="w-[22px] h-[22px] sm:w-[25px] sm:h-[25px] mx-[-1px] shrink-0"
      >
        <path d="M12.5 2C12.5 2 18 6.8 18 12.6C18 16.9 15.1 20.5 11.2 21.6C12.3 20.4 13 18.7 13 16.8C13 14.3 11.2 12.5 11.2 12.5C11.2 12.5 9.8 14.1 9.5 16.2C8.3 15.1 7.6 13.5 7.8 11.5C6.6 12.7 6 14.4 6 16.1C6 18.8 7.5 21 9.8 21.8C6.6 20.9 4.5 17.8 4.5 13.9C4.5 9.3 8.2 5.4 12.5 2Z" />
      </svg>
      <span>VA</span>
    </span>
  );
}

export function StatusScreen({
  variant,
  badgeText,
  headline,
  reasons,
  embedded = false,
  actions,
  onNavigate,
  role,
}: StatusScreenProps) {
  const [searchTerm, setSearchTerm] = useState('');

  const navigateTo = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.location.assign(path);
    }
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchTerm.trim();
    navigateTo(
      trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products',
    );
  };

  const outerClass = embedded
    ? 'w-full min-h-[calc(100dvh-67px)] bg-white text-[#171717] flex flex-col justify-center'
    : 'min-h-screen w-full bg-white text-[#171717] flex flex-col';

  return (
    <div className={outerClass} role={role}>
      {!embedded && (
        <header className="w-full border-b border-[#f0f0f0] bg-white">
          <div className="max-w-[1040px] w-full mx-auto px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4">
            <a
              href="/"
              aria-label="KOVA Home"
              onClick={(e) => {
                if (onNavigate) {
                  e.preventDefault();
                  navigateTo('/');
                }
              }}
              className="shrink-0"
            >
              <KovaWordmark />
            </a>

            <form
              onSubmit={handleSearch}
              className="hidden sm:flex items-center h-[38px] w-[260px] md:w-[340px] rounded-full border border-[#e5e5e5] focus-within:border-[#ff6e20] bg-white pl-4 pr-[3px] gap-2 transition-colors"
            >
              <input
                type="text"
                maxLength={120}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products on Kova..."
                className="flex-1 bg-transparent text-[13px] text-[#171717] placeholder:text-[#979797] outline-none min-w-0"
              />
              <button
                type="submit"
                className="h-[32px] px-4 rounded-full bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13px] font-medium transition-colors shrink-0"
              >
                Search
              </button>
            </form>
          </div>
        </header>
      )}

      <main className="flex-1 w-full flex items-center justify-center px-5 sm:px-8 py-12 sm:py-16">
        <div className="max-w-[820px] w-full mx-auto flex flex-col md:flex-row items-center md:items-start justify-center gap-8 md:gap-12">
          <StatusIllustration variant={variant} badgeText={badgeText} />

          <div className="flex-1 min-w-0 text-center md:text-left">
            <h1 className="text-[24px] sm:text-[30px] font-bold tracking-[-0.02em] text-[#171717] leading-snug">
              {headline}
            </h1>

            <p className="mt-4 text-[14px] text-[#767676]">Possibly because:</p>

            <ul className="mt-2.5 flex flex-col gap-2 text-[14px] leading-relaxed text-[#767676] text-left">
              {reasons.map((reason) => (
                <li key={reason.title} className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-2 w-1.5 h-1.5 rounded-full bg-[#979797] shrink-0"
                  />
                  <span>
                    <strong className="font-medium text-[#333333]">
                      {reason.title}
                    </strong>{' '}
                    {reason.detail}
                  </span>
                </li>
              ))}
            </ul>

            {actions && actions.length > 0 && (
              <div className="mt-6 flex flex-wrap items-center justify-center md:justify-start gap-2.5">
                {actions.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    disabled={action.disabled}
                    onClick={action.onClick}
                    className={
                      action.variant === 'primary'
                        ? 'h-[38px] px-5 rounded-full bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer'
                        : 'h-[38px] px-5 rounded-full bg-white border border-[#e5e5e5] hover:border-[#171717] text-[#171717] text-[13.5px] font-medium transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer'
                    }
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-[#f2f2f2] flex flex-wrap items-center justify-center md:justify-start gap-x-3 gap-y-1.5 text-[13.5px]">
              <span className="text-[#767676]">Or browse:</span>
              {BROWSE_LINKS.map((item, idx) => (
                <span
                  key={item.path}
                  className="inline-flex items-center gap-3"
                >
                  {idx > 0 && (
                    <span aria-hidden="true" className="text-[#dcdcdc]">
                      |
                    </span>
                  )}
                  <a
                    href={item.path}
                    onClick={(e) => {
                      if (onNavigate) {
                        e.preventDefault();
                        navigateTo(item.path);
                      }
                    }}
                    className="text-[#ff6e20] hover:underline font-medium"
                  >
                    {item.label}
                  </a>
                </span>
              ))}
            </div>
          </div>
        </div>
      </main>

      {!embedded && (
        <footer className="w-full py-5 px-5 text-center text-[12px] text-[#979797]">
          © 2026 Kova Global Store &amp; Logistics Co., Ltd.
        </footer>
      )}
    </div>
  );
}
