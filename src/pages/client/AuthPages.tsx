import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Loader2, Lock, Mail } from 'lucide-react';
import { useStore, type LoginChallenge } from '../../context/StoreContext';
import { ApiError, authApi, toFriendlyErrorMessage } from '../../services/api';
import { getUserDashboardPath } from '../../utils/authRedirect';
import { KovaLogo } from '../../components/KovaLogo';
import { isValidEmail, isValidPhoneNumber } from '../../utils/validation';
import {
  PasswordInput,
  useShakeAnimation,
} from '../../components/PasswordInput';
import authHeroImg from '../../assets/banners/kova-auth-hero.jpg';
import authHeroImg2 from '../../assets/banners/kova-auth-hero-2.jpg';
import authHeroImg3 from '../../assets/banners/kova-auth-hero-3.jpg';

const AUTH_HERO_SLIDES = [
  {
    image: authHeroImg,
    alt: 'KOVA Curated Flagship Collection',
    title: 'Curated Style,\nFlagship Tech.',
    subtitle:
      'Discover authentic collections from official brand stores, crafted for effortless everyday shopping.',
  },
  {
    image: authHeroImg2,
    alt: 'KOVA Official Verified Stores',
    title: 'Official Stores,\nVerified Quality.',
    subtitle:
      'Shop directly from trusted local and international brands with protected checkout on every order.',
  },
  {
    image: authHeroImg3,
    alt: 'KOVA Instant KHQR Checkout and Delivery',
    title: 'Instant KHQR,\nFast Delivery.',
    subtitle:
      'Pay seamlessly with Bakong KHQR and track your orders straight to your doorstep nationwide.',
  },
] as const;

function AuthHeroPanel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % AUTH_HERO_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [paused]);

  return (
    <aside
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="hidden lg:flex sticky top-0 w-full h-screen overflow-hidden bg-[#1a110d] text-white p-10 xl:p-14 flex-col justify-between select-none"
    >
      {AUTH_HERO_SLIDES.map((slide, idx) => (
        <img
          key={slide.title}
          src={slide.image}
          alt={slide.alt}
          loading={idx === 0 ? 'eager' : 'lazy'}
          aria-hidden={idx !== activeIndex}
          className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-700 ease-out ${
            idx === activeIndex ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        />
      ))}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-transparent pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent pointer-events-none"
      />

      <div className="relative z-10">
        <Link
          to="/"
          className="inline-flex items-center hover:opacity-90 transition-opacity"
        >
          <KovaLogo className="h-7 w-auto brightness-0 invert drop-shadow-[0_2px_10px_rgba(0,0,0,0.22)]" />
        </Link>
      </div>

      <div className="relative z-10 flex flex-col gap-5 max-w-[420px]">
        <div className="grid">
          {AUTH_HERO_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <div
                key={slide.title}
                aria-hidden={!active}
                className={`col-start-1 row-start-1 flex flex-col gap-3 transition-[opacity,transform] duration-500 ease-[var(--ease-smooth-out)] ${
                  active
                    ? 'opacity-100 translate-y-0'
                    : 'opacity-0 translate-y-2 pointer-events-none'
                }`}
              >
                <h2 className="text-[40px] xl:text-[46px] font-bold leading-[1.06] tracking-[-0.025em] whitespace-pre-line drop-shadow-[0_2px_16px_rgba(0,0,0,0.3)]">
                  {slide.title}
                </h2>
                <p className="text-[14.5px] xl:text-[15px] text-white/85 leading-[1.55] max-w-[350px] drop-shadow-[0_1px_8px_rgba(0,0,0,0.28)]">
                  {slide.subtitle}
                </p>
              </div>
            );
          })}
        </div>

        <div
          role="tablist"
          aria-label="Featured highlights"
          className="flex items-center gap-2 pt-1"
        >
          {AUTH_HERO_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={slide.title}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`Slide ${idx + 1}: ${slide.title.replace('\n', ' ')}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-[5px] rounded-full transition-all duration-300 cursor-pointer ${
                  active
                    ? 'w-8 bg-white'
                    : 'w-[5px] bg-white/40 hover:bg-white/75'
                }`}
              />
            );
          })}
        </div>
      </div>
    </aside>
  );
}

interface LoginLockoutState {
  identifier: string;
  reason: 'too_many_login_attempts' | 'rate_limited';
  maxAttempts: number;
  totalSeconds: number;
  lockedUntilMs: number;
}

const LOGIN_LOCKOUT_STORAGE_KEY = 'kova_login_lockout';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function readStoredLockout(): LoginLockoutState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(LOGIN_LOCKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LoginLockoutState>;
    if (
      typeof parsed.lockedUntilMs !== 'number' ||
      typeof parsed.totalSeconds !== 'number' ||
      parsed.lockedUntilMs <= Date.now()
    ) {
      window.sessionStorage.removeItem(LOGIN_LOCKOUT_STORAGE_KEY);
      return null;
    }
    return {
      identifier:
        typeof parsed.identifier === 'string' ? parsed.identifier : '',
      reason:
        parsed.reason === 'too_many_login_attempts'
          ? 'too_many_login_attempts'
          : 'rate_limited',
      maxAttempts:
        typeof parsed.maxAttempts === 'number' && parsed.maxAttempts > 0
          ? parsed.maxAttempts
          : 5,
      totalSeconds: Math.max(1, parsed.totalSeconds),
      lockedUntilMs: parsed.lockedUntilMs,
    };
  } catch {
    return null;
  }
}

function writeStoredLockout(state: LoginLockoutState | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!state) {
      window.sessionStorage.removeItem(LOGIN_LOCKOUT_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(
        LOGIN_LOCKOUT_STORAGE_KEY,
        JSON.stringify(state),
      );
    }
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export function LoginPage() {
  const { login, verifyLoginOtp, resendLoginOtp, showToast } = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [initialLockout] = useState<LoginLockoutState | null>(() =>
    readStoredLockout(),
  );
  const [identifier, setIdentifier] = useState(
    () => initialLockout?.identifier || '',
  );
  const [password, setPassword] = useState('');
  const rawOAuthError =
    searchParams.get('google_error') || searchParams.get('facebook_error');
  const [error, setError] = useState<string | null>(
    rawOAuthError ? toFriendlyErrorMessage(rawOAuthError, 0) : null,
  );
  const [credentialError, setCredentialError] = useState<string | null>(null);
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [loginShakeKey, setLoginShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const [lockout, setLockout] = useState<LoginLockoutState | null>(
    initialLockout,
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [challenge, setChallenge] = useState<LoginChallenge | null>(null);
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpShakeKey, setOtpShakeKey] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const digitRefs = useRef<Array<HTMLInputElement | null>>([]);
  const verifyingOtpRef = useRef(false);
  const identifierShaking = useShakeAnimation(
    Boolean(identifierError || credentialError),
    loginShakeKey,
  );
  const otpShaking = useShakeAnimation(Boolean(otpError), otpShakeKey);

  const remainingSeconds = lockout
    ? Math.max(0, Math.ceil((lockout.lockedUntilMs - nowMs) / 1000))
    : 0;
  const isLockedOut = Boolean(lockout && remainingSeconds > 0);

  useEffect(() => {
    if (!lockout) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockout.lockedUntilMs) {
        writeStoredLockout(null);
        setLockout(null);
        setPassword('');
        setCredentialError(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockout]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (challenge) {
      window.setTimeout(() => {
        digitRefs.current[0]?.focus();
      }, 40);
    }
  }, [challenge]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut) return;

    setError(null);
    setCredentialError(null);
    setIdentifierError(null);
    setPasswordError(null);

    const trimmedIdentifier = identifier.trim();
    let hasError = false;
    if (!trimmedIdentifier) {
      setIdentifierError('Please enter your email address or phone number.');
      hasError = true;
    }
    if (!password) {
      setPasswordError('Please enter your password.');
      hasError = true;
    }
    if (hasError) {
      setLoginShakeKey((k) => k + 1);
      return;
    }

    setSubmitting(true);
    try {
      const result = await login(trimmedIdentifier, password);
      writeStoredLockout(null);
      setLockout(null);
      if (result.requires_verification) {
        setChallenge(result);
        setDigits(['', '', '', '', '', '']);
        setOtpError(null);
        setResendCooldown(60);
        showToast(
          result.channel === 'email'
            ? `Verification code sent to ${result.masked_target}`
            : `SMS code sent to ${result.masked_target}`,
        );
      } else {
        navigate(getUserDashboardPath(result.user) ?? '/', { replace: true });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        const retrySeconds = Math.max(
          1,
          Number(err.data?.retry_after ?? err.retryAfter ?? 60),
        );
        const maxAttempts = Math.max(1, Number(err.data?.max_attempts ?? 5));
        const reason =
          err.data?.reason === 'too_many_login_attempts'
            ? 'too_many_login_attempts'
            : 'rate_limited';
        const now = Date.now();
        const nextLockout: LoginLockoutState = {
          identifier: trimmedIdentifier,
          reason,
          maxAttempts,
          totalSeconds: retrySeconds,
          lockedUntilMs: now + retrySeconds * 1000,
        };
        writeStoredLockout(nextLockout);
        setNowMs(now);
        setLockout(nextLockout);
        setPassword('');
        setCredentialError(null);
        setError(null);
        return;
      }

      const isFieldAuthError =
        err instanceof ApiError && (err.status === 422 || err.status === 401);
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Something went wrong. Please try again.';
      if (isFieldAuthError) {
        setCredentialError(msg);
        setLoginShakeKey((k) => k + 1);
      } else {
        setError(msg);
        setLoginShakeKey((k) => k + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSwitchAccountFromLockout = () => {
    writeStoredLockout(null);
    setLockout(null);
    setCredentialError(null);
    setError(null);
    setIdentifier('');
    setPassword('');
  };

  const otpCode = digits.join('');

  const submitOtpCode = async (code: string) => {
    if (!challenge || verifyingOtpRef.current) return;
    if (!/^\d{6}$/.test(code)) {
      setOtpError('Please enter all 6 digits of your verification code.');
      setOtpShakeKey((k) => k + 1);
      return;
    }
    verifyingOtpRef.current = true;
    setError(null);
    setOtpError(null);
    setSubmitting(true);
    try {
      const signedInUser = await verifyLoginOtp(
        challenge.challenge_token,
        code,
      );
      navigate(getUserDashboardPath(signedInUser) ?? '/', { replace: true });
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'That verification code is not correct.';
      setOtpError(msg);
      setOtpShakeKey((k) => k + 1);
    } finally {
      verifyingOtpRef.current = false;
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitOtpCode(otpCode);
  };

  const handleResend = async (nextChannel?: 'email' | 'phone') => {
    if (!challenge || resending) return;
    if (!nextChannel && resendCooldown > 0) return;
    setError(null);
    setOtpError(null);
    setResending(true);
    try {
      const updated = await resendLoginOtp(
        challenge.challenge_token,
        nextChannel,
      );
      setChallenge(updated);
      setDigits(['', '', '', '', '', '']);
      setResendCooldown(60);
      window.setTimeout(() => {
        digitRefs.current[0]?.focus();
      }, 40);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'We could not send a new verification code right now.';
      setError(msg);
    } finally {
      setResending(false);
    }
  };

  const handleDigitChange = (idx: number, raw: string) => {
    if (verifyingOtpRef.current) return;
    if (otpError) setOtpError(null);
    const clean = raw.replace(/\D/g, '');
    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && i < clean.length; i += 1) {
        next[i] = clean[i];
      }
      setDigits(next);
      const focusIdx = Math.min(clean.length, 5);
      digitRefs.current[focusIdx]?.focus();
      const nextCode = next.join('');
      if (/^\d{6}$/.test(nextCode)) {
        void submitOtpCode(nextCode);
      }
      return;
    }
    const next = [...digits];
    next[idx] = clean;
    setDigits(next);
    if (clean && idx < 5) {
      digitRefs.current[idx + 1]?.focus();
    }
    const nextCode = next.join('');
    if (clean && /^\d{6}$/.test(nextCode)) {
      void submitOtpCode(nextCode);
    }
  };

  const handleDigitKeyDown = (
    idx: number,
    e: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (e.key === 'Backspace') {
      if (!digits[idx] && idx > 0) {
        const next = [...digits];
        next[idx - 1] = '';
        setDigits(next);
        digitRefs.current[idx - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      digitRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      digitRefs.current[idx + 1]?.focus();
    }
  };

  const handleDigitPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (verifyingOtpRef.current) return;
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    if (otpError) setOtpError(null);
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i];
    }
    setDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    digitRefs.current[focusIdx]?.focus();
    if (pasted.length === 6) {
      void submitOtpCode(pasted);
    }
  };

  const markOAuthPending = (provider: 'google' | 'facebook') => {
    try {
      window.sessionStorage.setItem(
        'kova_oauth_pending',
        JSON.stringify({ provider, ts: Date.now() }),
      );
    } catch {}
  };

  const handleGoogleSignIn = () => {
    markOAuthPending('google');
    window.location.href = authApi.getGoogleRedirectUrl();
  };

  const handleFacebookSignIn = () => {
    markOAuthPending('facebook');
    window.location.href = authApi.getFacebookRedirectUrl();
  };

  const alternateChannel: 'email' | 'phone' | null =
    challenge && challenge.available_channels.length > 1
      ? challenge.channel === 'email'
        ? 'phone'
        : 'email'
      : null;

  return (
    <div className="h-screen w-full bg-white grid grid-cols-1 lg:grid-cols-2 overflow-hidden">
      <AuthHeroPanel />

      <div className="h-full overflow-y-auto flex justify-center px-5 sm:px-10 lg:px-14 xl:px-20 py-8 sm:py-12">
        {challenge ? (
          <form
            onSubmit={handleVerifyOtp}
            className="flex flex-col items-start gap-5 w-full max-w-[430px] my-auto"
          >
            <div className="flex flex-col gap-2 text-center w-full">
              <h1 className="text-[36px] sm:text-[42px] font-bold text-black tracking-tight leading-[1.12]">
                One more step.
              </h1>
              <p className="text-[15px] text-[#767676] leading-relaxed">
                Enter the 6-digit code sent to{' '}
                <span className="font-medium text-black">
                  {challenge.masked_target}
                </span>
                .
              </p>
            </div>

            {error && (
              <div className="w-full bg-[#fdecec] border border-[#e5322d]/30 text-[#e5322d] px-4 py-3 text-[13px] font-medium rounded-[14px]">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              {otpError && (
                <span
                  role="alert"
                  className="text-[12.5px] font-semibold text-[#e5322d]"
                >
                  {otpError}
                </span>
              )}
              <div
                className={`flex items-center gap-2.5 sm:gap-3 ${otpShaking ? 'kova-input-shake' : ''}`}
              >
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      digitRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    value={digit}
                    aria-label={`Digit ${idx + 1}`}
                    aria-invalid={Boolean(otpError) || undefined}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                    onPaste={handleDigitPaste}
                    className={`w-[46px] h-[58px] sm:w-[54px] sm:h-[66px] bg-[#f5f5f5] focus:bg-white border-2 rounded-[16px] text-center text-[22px] font-bold text-black outline-none transition-all tabular-nums ${
                      otpError
                        ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                        : 'border-transparent focus:border-[#ff6e20]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <p className="text-[13.5px] text-[#767676]">
              {resendCooldown > 0 ? (
                <>You can request a new code in {resendCooldown} seconds.</>
              ) : (
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResend()}
                  className="text-[#ff6e20] hover:underline font-medium cursor-pointer disabled:opacity-50"
                >
                  {resending
                    ? 'Sending a new code...'
                    : 'Resend verification code'}
                </button>
              )}
            </p>

            <button
              type="submit"
              disabled={submitting || otpCode.length !== 6}
              className="bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 text-white text-[15px] font-semibold px-8 py-3.5 rounded-full transition-colors cursor-pointer"
            >
              {submitting ? 'Verifying...' : 'Verify & sign in'}
            </button>

            <div className="flex flex-col items-start gap-3 pt-1">
              {alternateChannel && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResend(alternateChannel)}
                  className="text-[14.5px] font-medium text-[#ff6e20] hover:underline cursor-pointer disabled:opacity-50"
                >
                  {alternateChannel === 'email'
                    ? 'Verify with email instead'
                    : 'Verify with phone number instead'}
                </button>
              )}
            </div>

            <p className="text-[12.5px] text-[#8a8a8a] pt-2">
              Keep this code private. Kova will never ask you to share it.
            </p>
          </form>
        ) : isLockedOut && lockout ? (
          <div
            role="alert"
            aria-live="polite"
            className="flex flex-col items-center text-center gap-6 w-full max-w-[400px] my-auto"
          >
            <Link
              to="/"
              className="lg:hidden inline-flex items-center hover:opacity-85 transition-opacity"
            >
              <KovaLogo size="sm" />
            </Link>

            <div className="flex flex-col items-center gap-2">
              <div className="w-11 h-11 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center mb-1">
                <Lock size={20} strokeWidth={1.6} />
              </div>
              <h1 className="text-[30px] sm:text-[34px] font-bold text-[#0a0a0a] tracking-[-0.025em] leading-[1.12]">
                Sign-in paused
              </h1>
              <p className="text-[14.5px] text-[#737373] leading-relaxed max-w-[350px]">
                {lockout.reason === 'too_many_login_attempts' ? (
                  <>
                    Too many wrong passwords
                    {lockout.identifier ? (
                      <>
                        {' '}
                        for{' '}
                        <span className="font-semibold text-[#0a0a0a] break-all">
                          {lockout.identifier}
                        </span>
                      </>
                    ) : null}
                    . Please wait before trying again.
                  </>
                ) : (
                  'Too many sign-in attempts in a short time. Please wait before trying again.'
                )}
              </p>
            </div>

            {(() => {
              const radius = 56;
              const circumference = 2 * Math.PI * radius;
              const ratio = Math.max(
                0,
                Math.min(1, remainingSeconds / Math.max(1, lockout.totalSeconds)),
              );
              const dashOffset = circumference * (1 - ratio);

              return (
                <div className="flex flex-col items-center gap-3 py-1">
                  <div className="relative w-[136px] h-[136px] flex items-center justify-center">
                    <svg
                      viewBox="0 0 132 132"
                      className="w-full h-full -rotate-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx="66"
                        cy="66"
                        r={radius}
                        fill="none"
                        stroke="#ebebeb"
                        strokeWidth="6"
                      />
                      <circle
                        cx="66"
                        cy="66"
                        r={radius}
                        fill="none"
                        stroke="#ff6e20"
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                        className="transition-[stroke-dashoffset] duration-1000 ease-linear"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[28px] font-bold text-[#0a0a0a] tracking-[-0.03em] tabular-nums leading-none">
                        {formatCountdown(remainingSeconds)}
                      </span>
                      <span className="text-[11px] font-medium text-[#737373] mt-1">
                        remaining
                      </span>
                    </div>
                  </div>
                  <p className="text-[12.5px] text-[#737373]">
                    Unlocks automatically when the timer ends
                  </p>
                </div>
              );
            })()}

            <div className="flex flex-col gap-2.5 w-full">
              <Link
                to={`/forgot-password${
                  lockout.identifier.includes('@')
                    ? `?email=${encodeURIComponent(lockout.identifier)}`
                    : ''
                }`}
                className="w-full h-[46px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[14.5px] font-semibold rounded-full inline-flex items-center justify-center transition-colors"
              >
                Reset password
              </Link>

              <button
                type="button"
                onClick={handleSwitchAccountFromLockout}
                className="w-full h-[46px] bg-[#f7f7f7] hover:bg-[#ebebeb] text-[14.5px] font-semibold text-[#0a0a0a] rounded-full inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                Try another account
              </button>
            </div>

            <div className="w-full flex flex-col gap-3 pt-1">
              <div className="flex items-center gap-3 text-[12px] text-[#a1a1a1]">
                <span className="flex-1 h-px bg-[#ebebeb]" />
                <span>or continue with</span>
                <span className="flex-1 h-px bg-[#ebebeb]" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  className="h-[40px] rounded-full bg-white border border-[#ebebeb] hover:bg-[#f7f7f7] text-[13px] font-semibold text-[#0a0a0a] transition-colors cursor-pointer"
                >
                  Google
                </button>
                <button
                  type="button"
                  onClick={handleFacebookSignIn}
                  className="h-[40px] rounded-full bg-white border border-[#ebebeb] hover:bg-[#f7f7f7] text-[13px] font-semibold text-[#0a0a0a] transition-colors cursor-pointer"
                >
                  Facebook
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5 w-full max-w-[430px] my-auto">
            <div className="text-center">
              <h1 className="text-[34px] sm:text-[38px] font-bold text-black tracking-tight leading-[1.15]">
                Sign in
              </h1>
              <p className="text-[15px] text-[#767676] mt-1.5">
                Sign in with your email address or phone number.
              </p>
            </div>

            {error && (
              <div className="bg-[#fdecec] border border-[#e5322d]/30 text-[#e5322d] px-4 py-3 text-[13px] font-medium rounded-[14px]">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full bg-white border border-[#ececec] hover:border-[#ff6e20] text-[14px] font-semibold text-black py-3.5 rounded-full inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-[18px] h-[18px] shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <button
                type="button"
                onClick={handleFacebookSignIn}
                className="w-full bg-white border border-[#ececec] hover:border-[#ff6e20] text-[14px] font-semibold text-black py-3.5 rounded-full inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-[18px] h-[18px] shrink-0"
                  aria-hidden="true"
                >
                  <path
                    fill="#1877F2"
                    d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"
                  />
                </svg>
                <span>Continue with Facebook</span>
              </button>
            </div>

            <p className="text-[12px] text-[#767676] text-center">
              or continue with email or phone number
            </p>

            <form
              onSubmit={handleLogin}
              noValidate
              className="flex flex-col gap-4"
            >
              <label className="flex flex-col gap-1.5">
                <span
                  className={`text-[12px] font-semibold ${
                    identifierError || credentialError
                      ? 'text-[#e5322d]'
                      : 'text-black'
                  }`}
                >
                  {identifierError || 'Email or phone number'}
                </span>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  aria-invalid={
                    Boolean(identifierError || credentialError) || undefined
                  }
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (identifierError) setIdentifierError(null);
                    if (credentialError) setCredentialError(null);
                  }}
                  placeholder="you@example.com or 012 345 678"
                  className={`h-[42px] border rounded-full px-4 text-[14px] outline-none transition-colors ${
                    identifierError || credentialError
                      ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                      : 'border-[#ececec] focus:border-[#ff6e20]'
                  } ${identifierShaking ? 'kova-input-shake' : ''}`}
                />
              </label>

              <PasswordInput
                label="Password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError(null);
                  if (credentialError) setCredentialError(null);
                }}
                placeholder="Enter your password"
                error={passwordError || credentialError}
                shakeKey={loginShakeKey}
                inputClassName="text-[14px]"
              />

              <div className="flex items-center justify-end text-[13px]">
                <Link
                  to="/forgot-password"
                  className="text-[#ff6e20] font-medium hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[14.5px] font-semibold py-3.5 rounded-full transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Continue'}
              </button>
            </form>

            <Link
              to="/register"
              className="text-[14px] font-medium text-[#ff6e20] hover:underline"
            >
              New to Kova? Create an account
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register } = useStore();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const nameShaking = useShakeAnimation(Boolean(fieldErrors.name), shakeKey);
  const emailShaking = useShakeAnimation(Boolean(fieldErrors.email), shakeKey);
  const phoneShaking = useShakeAnimation(Boolean(fieldErrors.phone), shakeKey);

  const clearFieldError = (field: string) => {
    if (!fieldErrors[field]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      nextErrors.name = 'Please enter your full name.';
    } else if (trimmedName.length > 100) {
      nextErrors.name = 'Full name must be 100 characters or fewer.';
    }
    if (!trimmedEmail) {
      nextErrors.email = 'Please enter your email address.';
    } else if (!isValidEmail(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (trimmedPhone && !isValidPhoneNumber(trimmedPhone)) {
      nextErrors.phone =
        'Please enter a valid phone number (e.g. 012 345 678 or +855 12 345 678).';
    }
    if (password.length < 8) {
      nextErrors.password = 'Your password must be at least 8 characters.';
    }
    if (password !== passwordConfirmation) {
      nextErrors.password_confirmation = "Your passwords don't match.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setShakeKey((k) => k + 1);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        password_confirmation: passwordConfirmation,
      });
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        const mapped: Record<string, string> = {};
        Object.entries(err.errors).forEach(([key, msgs]) => {
          const first = msgs[0];
          if (first) mapped[key] = toFriendlyErrorMessage(first, err.status);
        });
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
          setShakeKey((k) => k + 1);
          return;
        }
      }
      const msg =
        err instanceof ApiError
          ? err.message
          : 'We could not create your account right now. Please try again.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-screen w-full bg-white grid grid-cols-1 lg:grid-cols-2 overflow-hidden">
      <AuthHeroPanel />

      <div className="h-full overflow-y-auto flex justify-center px-5 sm:px-10 lg:px-14 xl:px-20 py-8 sm:py-12">
        <div className="flex flex-col gap-5 w-full max-w-[430px] my-auto">
          <div className="text-center">
            <h1 className="text-[32px] font-bold text-black tracking-tight leading-[1.15]">
              Sign up
            </h1>
            <p className="text-[14.5px] text-[#767676] mt-1">
              Register as a customer to shop official brand stores.
            </p>
          </div>

          {error && (
            <div className="bg-[#fdecec] border border-[#e5322d]/30 text-[#e5322d] px-4 py-3 text-[13px] font-medium rounded-[14px]">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col gap-4"
          >
            <label className="flex flex-col gap-1.5">
              <span
                className={`text-[12px] font-semibold ${
                  fieldErrors.name ? 'text-[#e5322d]' : 'text-black'
                }`}
              >
                {fieldErrors.name || 'Full name'}
              </span>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  clearFieldError('name');
                }}
                placeholder="Your full name"
                className={`h-[42px] border rounded-full px-4 text-[14px] outline-none transition-colors ${
                  fieldErrors.name
                    ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                    : 'border-[#ececec] focus:border-[#ff6e20]'
                } ${nameShaking ? 'kova-input-shake' : ''}`}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span
                className={`text-[12px] font-semibold ${
                  fieldErrors.email ? 'text-[#e5322d]' : 'text-black'
                }`}
              >
                {fieldErrors.email || 'Email address'}
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                }}
                placeholder="you@example.com"
                className={`h-[42px] border rounded-full px-4 text-[14px] outline-none transition-colors ${
                  fieldErrors.email
                    ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                    : 'border-[#ececec] focus:border-[#ff6e20]'
                } ${emailShaking ? 'kova-input-shake' : ''}`}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span
                className={`text-[12px] font-semibold ${
                  fieldErrors.phone ? 'text-[#e5322d]' : 'text-black'
                }`}
              >
                {fieldErrors.phone || 'Phone number (optional)'}
              </span>
              <input
                type="text"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                placeholder="012 345 678 or +855 ..."
                className={`h-[42px] border rounded-full px-4 text-[14px] outline-none transition-colors ${
                  fieldErrors.phone
                    ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                    : 'border-[#ececec] focus:border-[#ff6e20]'
                } ${phoneShaking ? 'kova-input-shake' : ''}`}
              />
            </label>
            <PasswordInput
              label="Password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                clearFieldError('password');
              }}
              placeholder="At least 8 characters"
              error={fieldErrors.password}
              shakeKey={shakeKey}
              inputClassName="text-[14px]"
            />
            <PasswordInput
              label="Confirm password"
              required
              minLength={8}
              autoComplete="new-password"
              value={passwordConfirmation}
              onChange={(e) => {
                setPasswordConfirmation(e.target.value);
                clearFieldError('password_confirmation');
              }}
              placeholder="Re-enter your password"
              error={fieldErrors.password_confirmation}
              shakeKey={shakeKey}
              inputClassName="text-[14px]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[14.5px] font-semibold py-3.5 rounded-full transition-colors cursor-pointer"
            >
              {submitting ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <Link
            to="/login"
            className="text-[14px] font-medium text-[#ff6e20] hover:underline"
          >
            Already have an account? Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export function VerificationFlowPage({ mode }: { mode: 'forgot' | 'reset' }) {
  const { showToast, signOut } = useStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState(searchParams.get('email') || '');
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const emailShaking = useShakeAnimation(Boolean(fieldErrors.email), shakeKey);

  const clearFieldError = (field: string) => {
    if (!fieldErrors[field]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (mode === 'forgot') {
      if (!email.trim()) {
        setFieldErrors({ email: 'Please enter your email address.' });
        setShakeKey((k) => k + 1);
        return;
      }
    } else {
      if (!token || !email.trim()) {
        setFormError(
          'This reset link is invalid or incomplete. Please request a new one.',
        );
        return;
      }
      const nextErrors: Record<string, string> = {};
      if (password.length < 8) {
        nextErrors.password = 'Your password must be at least 8 characters.';
      }
      if (password !== passwordConfirmation) {
        nextErrors.password_confirmation = "Your passwords don't match.";
      }
      if (Object.keys(nextErrors).length > 0) {
        setFieldErrors(nextErrors);
        setShakeKey((k) => k + 1);
        return;
      }
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      if (mode === 'forgot') {
        const res = await authApi.forgotPassword(email.trim());
        showToast(
          res.message ||
            'We sent a password reset link to your email. Please check your inbox.',
        );
        navigate('/login');
      } else {
        const res = await authApi.resetPassword({
          token,
          email: email.trim(),
          password,
          password_confirmation: passwordConfirmation,
        });
        await signOut({ silent: true });
        showToast(
          res.message ||
            'Your password has been updated. Please sign in with your new password.',
        );
        navigate('/login', { replace: true });
      }
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Something went wrong. Please try again.';
      if (mode === 'forgot') {
        setFieldErrors({ email: msg });
        setShakeKey((k) => k + 1);
      } else if (err instanceof ApiError && err.errors?.password?.[0]) {
        setFieldErrors({
          password: toFriendlyErrorMessage(err.errors.password[0], err.status),
        });
        setShakeKey((k) => k + 1);
      } else {
        setFormError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-screen w-full bg-white grid grid-cols-1 lg:grid-cols-2 overflow-hidden">
      <AuthHeroPanel />

      <div className="h-full overflow-y-auto flex justify-center px-5 sm:px-10 lg:px-14 xl:px-20 py-8 sm:py-12">
        <div className="flex flex-col gap-6 w-full max-w-[400px] my-auto">
          <div className="flex items-center justify-between">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[#737373] hover:text-[#0a0a0a] transition-colors"
            >
              <ArrowLeft size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>Back to sign in</span>
            </Link>
            <Link
              to="/"
              className="lg:hidden inline-flex items-center hover:opacity-85 transition-opacity"
            >
              <KovaLogo size="sm" />
            </Link>
          </div>

          <div className="flex flex-col gap-2">
            <div className="w-11 h-11 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center mb-1">
              {mode === 'forgot' ? (
                <Mail size={20} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <KeyRound size={20} strokeWidth={1.6} aria-hidden="true" />
              )}
            </div>
            <h1 className="text-[30px] sm:text-[34px] font-bold text-[#0a0a0a] tracking-[-0.025em] leading-[1.12]">
              {mode === 'forgot' ? 'Forgot password?' : 'Set new password'}
            </h1>
            <p className="text-[14.5px] text-[#737373] leading-relaxed">
              {mode === 'forgot'
                ? 'Enter the email linked to your account and we’ll send you a secure reset link.'
                : email
                  ? `Create a strong new password for ${email}.`
                  : 'Create a strong new password for your Kova account.'}
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="bg-[#ffe2e2] text-[#e40014] px-4 py-3 text-[13px] font-medium rounded-[12px]"
            >
              {formError}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            noValidate
            className="flex flex-col gap-4"
          >
            {mode === 'forgot' ? (
              <label className="flex flex-col gap-1.5">
                <span
                  className={`text-[13px] font-semibold ${
                    fieldErrors.email ? 'text-[#e40014]' : 'text-[#0a0a0a]'
                  }`}
                >
                  {fieldErrors.email || 'Email address'}
                </span>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                  }}
                  placeholder="name@example.com"
                  className={`h-[46px] rounded-[12px] px-4 text-[14px] text-[#0a0a0a] placeholder:text-[#a1a1a1] outline-none border transition-colors ${
                    fieldErrors.email
                      ? 'kova-input-error bg-white border-[#fb2c36] focus:border-[#fb2c36]'
                      : 'bg-[#f7f7f7] border-[#ebebeb] focus:bg-white focus:border-[#ff6e20]'
                  } ${emailShaking ? 'kova-input-shake' : ''}`}
                />
              </label>
            ) : (
              <>
                <input type="hidden" name="email" value={email} />
                <input type="hidden" name="token" value={token} />
                <PasswordInput
                  label="New password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    clearFieldError('password');
                  }}
                  placeholder="Minimum 8 characters"
                  error={fieldErrors.password}
                  shakeKey={shakeKey}
                  inputClassName="text-[14px]"
                />
                <PasswordInput
                  label="Confirm new password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={passwordConfirmation}
                  onChange={(e) => {
                    setPasswordConfirmation(e.target.value);
                    clearFieldError('password_confirmation');
                  }}
                  placeholder="Re-enter your new password"
                  error={fieldErrors.password_confirmation}
                  shakeKey={shakeKey}
                  inputClassName="text-[14px]"
                />
              </>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-1 h-[46px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-65 text-white text-[14.5px] font-semibold rounded-full inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2
                    size={16}
                    className="animate-spin"
                    aria-hidden="true"
                  />
                  <span>
                    {mode === 'forgot' ? 'Sending link...' : 'Updating...'}
                  </span>
                </>
              ) : mode === 'forgot' ? (
                'Send reset link'
              ) : (
                'Reset password'
              )}
            </button>
          </form>

          {mode === 'forgot' && (
            <p className="text-[12.5px] text-[#737373] leading-relaxed">
              Remembered it?{' '}
              <Link
                to="/login"
                className="font-semibold text-[#0a0a0a] hover:text-[#ff6e20] transition-colors"
              >
                Sign in instead
              </Link>
              . Check your spam folder if the email doesn’t arrive within a
              minute.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
