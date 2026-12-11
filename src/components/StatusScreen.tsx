import { useState, type FormEvent } from 'react';

export interface StatusScreenAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary';
}

export interface StatusScreenReason {
  title: string;
  detail: string;
}

export interface StatusScreenProps {
  variant: '404' | 'error';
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

function StatusIllustration({ variant }: { variant: '404' | 'error' }) {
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
    ? 'w-full min-h-[60vh] bg-white text-[#171717] flex flex-col justify-center'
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
          <StatusIllustration variant={variant} />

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
                    onClick={action.onClick}
                    className={
                      action.variant === 'primary'
                        ? 'h-[38px] px-5 rounded-full bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-medium transition-colors'
                        : 'h-[38px] px-5 rounded-full bg-white border border-[#e5e5e5] hover:border-[#171717] text-[#171717] text-[13.5px] font-medium transition-colors'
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
