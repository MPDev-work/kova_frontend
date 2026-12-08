import {
  useEffect,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { FigmaIcon } from './FigmaIcon';

// eslint-disable-next-line react-refresh/only-export-components
export function useShakeAnimation(active: boolean, triggerKey: number): boolean {
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (!active || triggerKey <= 0) return;
    let rafId = 0;
    let timerId = 0;

    rafId = window.requestAnimationFrame(() => {
      setShaking(false);
      rafId = window.requestAnimationFrame(() => {
        setShaking(true);
        timerId = window.setTimeout(() => {
          setShaking(false);
        }, 420);
      });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [active, triggerKey]);

  return shaking;
}

export interface PasswordInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  labelRight?: ReactNode;
  error?: string | null;
  shakeKey?: number;
  containerClassName?: string;
  inputClassName?: string;
  mono?: boolean;
  variant?: 'default' | 'seller';
}

export function PasswordInput({
  label,
  labelRight,
  error,
  shakeKey = 0,
  containerClassName = '',
  inputClassName = '',
  mono = false,
  variant = 'default',
  className,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const hasError = Boolean(error && error.trim());
  const shaking = useShakeAnimation(hasError, shakeKey);
  const isSeller = variant === 'seller';

  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {(label || hasError || labelRight) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {hasError ? (
            <span
              role="alert"
              className="text-[12px] font-semibold text-[#e5322d]"
            >
              {error}
            </span>
          ) : label ? (
            <span
              className={`text-[12px] font-semibold ${
                isSeller ? 'text-[#111111]' : 'text-black'
              }`}
            >
              {label}
            </span>
          ) : (
            <span />
          )}
          {labelRight}
        </div>
      )}

      <div className={`relative ${shaking ? 'kova-input-shake' : ''}`}>
        <input
          {...rest}
          type={visible ? 'text' : 'password'}
          aria-invalid={hasError || undefined}
          className={
            isSeller
              ? `w-full h-[40px] border rounded-[10px] pl-3.5 pr-10 text-[13px] bg-white text-[#111111] outline-none transition-colors ${
                  mono ? 'font-mono text-[13px]' : ''
                } ${
                  hasError
                    ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                    : 'border-[#EAEAEA] focus:border-[#ff6e20]'
                } ${inputClassName} ${className || ''}`
              : `w-full h-[42px] border rounded-full pl-4 pr-11 text-[13.5px] outline-none transition-colors ${
                  mono ? 'font-mono text-[13px]' : ''
                } ${
                  hasError
                    ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                    : 'border-[#ececec] focus:border-[#ff6e20]'
                } ${inputClassName} ${className || ''}`
          }
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className={`absolute ${
            isSeller ? 'right-2.5 rounded-[8px]' : 'right-3 rounded-full'
          } top-1/2 -translate-y-1/2 p-1 text-[#767676] hover:text-black transition-colors cursor-pointer`}
        >
          {visible ? (
            <FigmaIcon name="eye-off" className="w-4 h-4" />
          ) : (
            <FigmaIcon name="eye" className="w-4 h-4" />
          )}
        </button>
      </div>
    </div>
  );
}
