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

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, search]);

  if (dashboardPath) {
    return <Navigate to={dashboardPath} replace />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F5] text-black pb-[60px] md:pb-0">
      <Header />
      <main className="flex-1 w-full md:px-[46px] min-[1560px]:pr-0">
        <Suspense fallback={<StorefrontRouteSkeleton pathname={pathname} />}>
          <Outlet />
        </Suspense>
      </main>
      {!hideFooter && <Footer />}
      <FloatingSideDock />
    </div>
  );
}
