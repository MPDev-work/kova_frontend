import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useClientDrawer } from '../context/ClientDrawerContext';
import { useStore } from '../context/StoreContext';
import { FigmaIcon } from './FigmaIcon';
import { KovaLogo } from './KovaLogo';

export function Footer() {
  const { settings, showToast } = useStore();
  const { openWishlist, openMessages, openNotifications } = useClientDrawer();
  const [email, setEmail] = useState('');

  const socialEntries = (() => {
    const raw = settings.social_links;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
    return Object.entries(raw as Record<string, unknown>)
      .filter(([, v]) => typeof v === 'string' && v.trim().length > 0)
      .map(([platform, url]) => {
        const trimmed = String(url).trim();
        const href = /^https?:\/\//i.test(trimmed)
          ? trimmed
          : `https://${trimmed}`;
        return {
          platform: platform.charAt(0).toUpperCase() + platform.slice(1),
          href,
        };
      });
  })();

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    showToast(`Subscribed ${email.trim()} to Kova weekly deals!`);
    setEmail('');
  };

  return (
    <footer className="w-full bg-white border-t border-[#ececec] mt-8">
      <div className="kova-container px-4 md:px-5 pt-[40px] pb-[28px] flex flex-col gap-[40px]">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-start lg:justify-between gap-8">
          <div className="flex flex-col gap-[16px] lg:max-w-[340px] shrink-0">
            <KovaLogo />
            <p className="text-[14px] text-[#767676] leading-[1.4]">
              Kova Global Store &amp; Logistics — shop thousands of verified
              Cambodian and global stores, delivered to your door.
            </p>
            <div className="flex items-center gap-[10px] text-[13px] leading-[1.4] text-black">
              <FigmaIcon
                name="phone-filled"
                className="w-4 h-4 text-[#ff6e20] shrink-0"
              />
              <span>+855 88 337 4874</span>
            </div>
            <div className="flex items-center gap-[10px] text-[13px] leading-[1.4] text-black">
              <FigmaIcon
                name="mail-filled"
                className="w-4 h-4 text-[#ff6e20] shrink-0"
              />
              <span>kova.support.kh@gmail.com</span>
            </div>
            <div className="flex items-center gap-[10px] text-[13px] leading-[1.4] text-black">
              <FigmaIcon
                name="map-pin-filled"
                className="w-4 h-4 text-[#ff6e20] shrink-0"
              />
              <span>No. 21, St. 214, Boeung Raing, Daun Penh, Phnom Penh</span>
            </div>
            {socialEntries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {socialEntries.map((item) => (
                  <a
                    key={item.platform}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#f7f7f7] hover:bg-[#ffefe6] hover:text-[#ff6e20] text-[#555555] text-[12px] font-semibold px-3 py-1 rounded-full transition-colors"
                  >
                    {item.platform}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-[12px] shrink-0 whitespace-nowrap">
            <p className="text-[15px] font-semibold leading-[1.4] text-black">
              Shop
            </p>
            <Link
              to="/products"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              All products
            </Link>
            <Link
              to="/stores"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Verified store
            </Link>
            <Link
              to="/promotion"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Promotion
            </Link>
            <Link
              to="/free-delivery"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Free delivery
            </Link>
            <Link
              to="/products?sort=newest"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              New arrivals
            </Link>
          </div>

          <div className="flex flex-col gap-[12px] shrink-0 whitespace-nowrap">
            <p className="text-[15px] font-semibold leading-[1.4] text-black">
              Customer care
            </p>
            <Link
              to="/help"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Help center
            </Link>
            <Link
              to="/account/orders"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Track an order
            </Link>
            <Link
              to="/account/orders"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Returns &amp; refunds
            </Link>
            <button
              type="button"
              onClick={() => openMessages({ target: 'support' })}
              className="text-left text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Contact support
            </button>
            <Link
              to="/help#faq"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              FAQ
            </Link>
          </div>

          <div className="flex flex-col gap-[12px] shrink-0 whitespace-nowrap">
            <p className="text-[15px] font-semibold leading-[1.4] text-black">
              My Kova
            </p>
            <Link
              to="/account/profile"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              My account
            </Link>
            <Link
              to="/account/orders"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              My orders
            </Link>
            <button
              type="button"
              onClick={() => openWishlist()}
              className="text-left text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Wishlist
            </button>
            <button
              type="button"
              onClick={() => openNotifications()}
              className="text-left text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Notifications
            </button>
            <Link
              to="/account/security"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Account security
            </Link>
          </div>

          <div className="flex flex-col gap-[12px] shrink-0 whitespace-nowrap">
            <p className="text-[15px] font-semibold leading-[1.4] text-black">
              About Kova
            </p>
            <Link
              to="/about"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              About us
            </Link>
            <Link
              to="/become-a-seller"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Become a Seller
            </Link>
            <Link
              to="/about#logistics"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Kova Logistics
            </Link>
            <Link
              to="/about#careers"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Careers
            </Link>
            <Link
              to="/privacy"
              className="text-[14px] leading-[1.4] text-[#767676] hover:text-[#ff6e20] transition-colors"
            >
              Privacy policy
            </Link>
          </div>

          <div className="flex flex-col gap-[12px] sm:col-span-2 lg:w-[320px] xl:w-[377px] shrink-0">
            <p className="text-[15px] font-semibold leading-[1.4] text-black">
              Get deals first
            </p>
            <p className="text-[14px] leading-[1.4] text-[#767676]">
              Weekly drops, flash sales and price alerts.
            </p>
            <form
              onSubmit={handleSubscribe}
              className="flex items-center gap-[8px] bg-white border border-[#ff6e20] rounded-full pl-[16px] pr-[4px] py-[4px] w-full focus-within:ring-2 focus-within:ring-[#ff6e20]/20"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Your email address"
                className="flex-1 text-[14px] leading-[1.4] text-black placeholder:text-[#979797] bg-transparent outline-none min-w-0"
              />
              <button
                type="submit"
                className="bg-[#ff6e20] hover:bg-[#e85d12] transition-colors text-white text-[14px] font-medium leading-[1.4] px-[18px] py-[9px] rounded-full shrink-0"
              >
                Subscribe
              </button>
            </form>
          </div>
        </div>

        <div className="border-t border-[#ececec] pt-[20px] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <p className="text-[13px] leading-[1.4] text-[#767676]">
            © 2026 Kova Global Store &amp; Logistics Co., Ltd. &nbsp;·&nbsp;
            <Link
              to="/privacy"
              className="hover:text-[#ff6e20] transition-colors"
            >
              Privacy
            </Link>{' '}
            &nbsp;·&nbsp;{' '}
            <Link
              to="/privacy"
              className="hover:text-[#ff6e20] transition-colors"
            >
              Terms of use
            </Link>
          </p>
          <div className="flex flex-col items-start lg:items-end gap-[10px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              <span className="text-[13px] leading-[1.4] text-[#767676]">
                We accept
              </span>
              {[
                'KHQR',
                'Bakong',
                'VISA',
                'Mastercard',
                'Cash on delivery',
              ].map((m) => (
                <span
                  key={m}
                  className="bg-[#f7f7f7] text-[12px] font-medium leading-[1.4] text-black px-[10px] py-[4px] rounded-full whitespace-nowrap"
                >
                  {m}
                </span>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-[8px]">
              <span className="text-[13px] leading-[1.4] text-[#767676]">
                Delivery by
              </span>
              {[
                'Kova Logistics',
                'J&T Express',
                'Grab Express',
                'Virak Buntham',
              ].map((c) => (
                <span
                  key={c}
                  className="bg-[#f7f7f7] text-[12px] font-medium leading-[1.4] text-black px-[10px] py-[4px] rounded-full whitespace-nowrap"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
