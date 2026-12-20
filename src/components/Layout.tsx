import { Suspense, useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { getUserDashboardPath } from '../utils/authRedirect';
import { FloatingSideDock } from './FloatingSideDock';
import { Header } from './Header';
import { Footer } from './Footer';
import { StorefrontRouteSkeleton } from './Skeleton';

export function Layout() {
  const { isSignedIn, user } = useStore();
  const { pathname, search } = useLocation();
  const dashboardPath = isSignedIn ? getUserDashboardPath(user) : null;
  const hideFooter = pathname === '/products';
  const isProductDetailPage = pathname.startsWith('/product/');
  const hideFooterOnMobile =
    isProductDetailPage ||
    pathname === '/cart' ||
    pathname === '/wishlist' ||
    pathname === '/checkout';

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, search]);

  useEffect(() => {
    if (!isProductDetailPage) {
      document.body.style.backgroundColor = '';
      return;
    }
    document.body.style.backgroundColor = '#ffffff';
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, [isProductDetailPage]);

  if (dashboardPath) {
    return <Navigate to={dashboardPath} replace />;
  }

  return (
    <div
      // className={`min-h-screen flex flex-col text-black pb-[52px] md:pb-0
      //   ${isProductDetailPage ? 'bg-[#f5f5f5]' : 'bg-white'}
      //   `}
      className={`min-h-screen flex flex-col text-black ${
        isProductDetailPage ? 'pb-[68px]' : 'pb-[60px]'
      } md:pb-0
        bg-white
        `}
    >
      <Header />
      <main className="flex-1 w-full md:px-[42px] min-[1560px]:pr-0">
        <Suspense fallback={<StorefrontRouteSkeleton pathname={pathname} />}>
          <Outlet />
        </Suspense>
      </main>
      {!hideFooter &&
        (hideFooterOnMobile ? (
          <div className="hidden md:block">
            <Footer />
          </div>
        ) : (
          <Footer />
        ))}
      <FloatingSideDock />
    </div>
  );
}
