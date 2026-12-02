import { Link } from 'react-router-dom';
import { FigmaIcon } from './FigmaIcon';

export function KovaHomeHeroBanner() {
  return (
    <Link
      to="/promotion"
      className="relative flex flex-col justify-between w-full h-[220px] sm:h-[280px] lg:h-[314px] rounded-[24px] overflow-hidden bg-gradient-to-br from-[#ff6e20] via-[#ff5500] to-[#d83a00] text-white p-5 sm:p-7 group"
    >
      <div className="absolute -right-14 -top-14 w-56 h-56 rounded-full bg-white/10 pointer-events-none" />
      <div className="absolute right-8 -bottom-20 w-64 h-64 rounded-full bg-black/10 pointer-events-none" />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-sm border border-white/25 rounded-full px-3 py-1 text-[11px] sm:text-[12px] font-bold tracking-wide uppercase">
          <FigmaIcon name="zap" className="w-3.5 h-3.5" />
          Kova Marketplace Deals
        </span>
        <span className="hidden sm:inline-flex items-center gap-1 text-[12px] font-semibold text-white/90">
          Official Cambodia Stores
        </span>
      </div>

      <div className="relative z-10 flex flex-col gap-1.5 sm:gap-2 max-w-[480px]">
        <h1 className="text-[22px] sm:text-[32px] lg:text-[36px] font-extrabold leading-[1.1] tracking-tight">
          Shop Official Brands. Pay Instantly with KHQR.
        </h1>
        <p className="text-[12.5px] sm:text-[14px] text-white/90 leading-snug line-clamp-2">
          Curated tech, fashion, and everyday essentials from official stores
          across all 25 provinces.
        </p>
      </div>

      <div className="relative z-10 flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 bg-white text-[#ff5500] group-hover:bg-[#ffefe6] text-[12.5px] sm:text-[13.5px] font-bold px-4 sm:px-5 py-2 rounded-full transition-colors">
          <span>Explore Promotions</span>
          <FigmaIcon name="arrow-up-right" className="w-3.5 h-3.5" />
        </span>
        <span className="text-[11.5px] sm:text-[12.5px] font-medium text-white/90">
          Direct Bakong Settlement
        </span>
      </div>
    </Link>
  );
}

export function KovaHomePromoDeck() {
  return (
    <div className="grid grid-cols-3 gap-2.5 h-[110px] sm:h-[136px]">
      <Link
        to="/promotion"
        className="relative rounded-[20px] sm:rounded-[24px] overflow-hidden bg-gradient-to-br from-[#1f1f23] to-[#111113] text-white p-3 sm:p-4 flex flex-col justify-between group"
      >
        <span className="self-start bg-[#ff6e20] text-white text-[9.5px] sm:text-[10.5px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
          Flash Sale
        </span>
        <div className="min-w-0">
          <p className="text-[13px] sm:text-[16px] font-bold leading-tight truncate group-hover:text-[#ff851f] transition-colors">
            Daily Drops
          </p>
          <p className="text-[10.5px] sm:text-[12px] text-white/75 truncate mt-0.5">
            Limited-time offers
          </p>
        </div>
      </Link>

      <Link
        to="/products"
        className="relative rounded-[20px] sm:rounded-[24px] overflow-hidden bg-gradient-to-br from-[#ff851f] to-[#ff4f00] text-white p-3 sm:p-4 flex flex-col justify-between group"
      >
        <span className="self-start bg-white/20 text-white text-[9.5px] sm:text-[10.5px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
          Vouchers
        </span>
        <div className="min-w-0">
          <p className="text-[13px] sm:text-[16px] font-bold leading-tight truncate">
            Store Deals
          </p>
          <p className="text-[10.5px] sm:text-[12px] text-white/90 truncate mt-0.5">
            Save at checkout
          </p>
        </div>
      </Link>

      <Link
        to="/free-delivery"
        className="relative rounded-[20px] sm:rounded-[24px] overflow-hidden bg-gradient-to-br from-[#0f5132] to-[#198754] text-white p-3 sm:p-4 flex flex-col justify-between group"
      >
        <span className="self-start bg-white/20 text-white text-[9.5px] sm:text-[10.5px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
          Free Ship
        </span>
        <div className="min-w-0">
          <p className="text-[13px] sm:text-[16px] font-bold leading-tight truncate">
            Free Delivery
          </p>
          <p className="text-[10.5px] sm:text-[12px] text-white/90 truncate mt-0.5">
            25 provinces covered
          </p>
        </div>
      </Link>
    </div>
  );
}

export function KovaPageHeroBanner({
  eyebrow,
  title,
  subtitle,
  ctaLabel,
  ctaTo,
  tone = 'orange',
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel?: string;
  ctaTo?: string;
  tone?: 'orange' | 'dark' | 'green';
}) {
  const bgClass =
    tone === 'dark'
      ? 'from-[#1a1a1f] via-[#26262e] to-[#121216]'
      : tone === 'green'
        ? 'from-[#0f5132] via-[#157347] to-[#198754]'
        : 'from-[#ff6e20] via-[#ff5714] to-[#d93d00]';

  const ctaTextClass = tone === 'green' ? 'text-[#0f5132]' : 'text-[#ff5500]';

  return (
    <div
      className={`relative w-full rounded-[24px] overflow-hidden bg-gradient-to-br ${bgClass} text-white px-5 py-6 sm:px-8 sm:py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5`}
    >
      <div className="absolute -right-12 -top-12 w-52 h-52 rounded-full bg-white/10 pointer-events-none" />
      <div className="relative z-10 flex flex-col gap-2 max-w-[680px]">
        <span className="self-start bg-white/20 border border-white/20 text-white text-[11px] font-bold uppercase tracking-wider px-3 py-1 rounded-full">
          {eyebrow}
        </span>
        <h1 className="text-[24px] sm:text-[32px] font-extrabold leading-[1.15] tracking-tight">
          {title}
        </h1>
        <p className="text-[13.5px] sm:text-[15px] text-white/90 leading-relaxed">
          {subtitle}
        </p>
      </div>
      {ctaLabel && ctaTo && (
        <Link
          to={ctaTo}
          className={`relative z-10 self-start sm:self-center inline-flex items-center gap-1.5 bg-white hover:bg-[#ffefe6] ${ctaTextClass} text-[13.5px] font-bold px-5 py-2.5 rounded-full transition-colors shrink-0`}
        >
          <span>{ctaLabel}</span>
          <FigmaIcon name="arrow-up-right" className="w-4 h-4" />
        </Link>
      )}
    </div>
  );
}
