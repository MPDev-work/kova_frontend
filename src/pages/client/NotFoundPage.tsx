import { Link, useLocation } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { usePageMeta } from '../../utils/seo';

export function NotFoundPage() {
  const { pathname } = useLocation();

  usePageMeta({
    title: 'Page Not Found — KOVA',
    description:
      'The page you requested could not be found on KOVA Marketplace.',
    robots: 'noindex, nofollow',
  });

  return (
    <div className="kova-container px-4 py-16">
      <div className="bg-white border border-[#ececec] p-8 sm:p-12 text-center flex flex-col items-center gap-3 max-w-[540px] mx-auto rounded-[24px]">
        <span className="w-14 h-14 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
          <FigmaIcon name="search" className="w-7 h-7" />
        </span>
        <span className="text-[12px] font-bold uppercase tracking-widest text-[#ff6e20]">
          404 · Not Found
        </span>
        <h1 className="text-[26px] sm:text-[30px] font-bold text-black leading-tight">
          We couldn&apos;t find that page
        </h1>
        <p className="text-[14px] text-[#767676] leading-relaxed">
          The address{' '}
          <span className="font-medium text-black break-all">{pathname}</span>{' '}
          does not exist or may have moved.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            to="/"
            className="bg-[#ff6e20] hover:bg-[#e85d12] text-white font-semibold text-[14px] px-6 py-2.5 rounded-full transition-colors"
          >
            Go home
          </Link>
          <Link
            to="/products"
            className="bg-white border border-[#ececec] hover:border-[#ff6e20] text-black font-semibold text-[14px] px-6 py-2.5 rounded-full transition-colors"
          >
            Browse products
          </Link>
        </div>
      </div>
    </div>
  );
}
