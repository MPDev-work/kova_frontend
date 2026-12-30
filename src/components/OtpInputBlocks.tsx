import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

export interface OtpInputBlocksProps {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  disabled?: boolean;
  error?: boolean;
  ariaLabel?: string;
  className?: string;
  boxClassName?: string;
}

export function OtpInputBlocks({
  value,
  onChange,
  length = 6,
  disabled = false,
  error = false,
  ariaLabel = 'Verification code',
  className = '',
  boxClassName = '',
}: OtpInputBlocksProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const normalized = value.replace(/\D/g, '').slice(0, length);
  const digits = Array.from({ length }, (_, idx) => normalized[idx] ?? '');

  const updateDigit = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      onChange(next.join('').slice(0, length));
      return;
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      for (let i = 0; i < cleaned.length && index + i < length; i += 1) {
        next[index + i] = cleaned[i];
      }
      onChange(next.join(''));
      const focusIdx = Math.min(length - 1, index + cleaned.length);
      refs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    onChange(next.join(''));
    if (index < length - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        onChange(next.join(''));
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        onChange(next.join(''));
        refs.current[index - 1]?.focus();
      }
      e.preventDefault();
      return;
    }

    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      refs.current[index - 1]?.focus();
      return;
    }

    if (e.key === 'ArrowRight' && index < length - 1) {
      e.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData
      .getData('text')
      .replace(/\D/g, '')
      .slice(0, length);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(length - 1, pasted.length);
    refs.current[focusIdx]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex items-center gap-1.5 sm:gap-2 ${className}`}
    >
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            refs.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${idx + 1}`}
          aria-invalid={error || undefined}
          onChange={(e) => updateDigit(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className={`kova-otp-block w-10 h-11 sm:w-[42px] sm:h-[44px] rounded-[10px] text-center text-[17px] font-semibold tabular-nums outline-none border transition-colors bg-[#f7f7f7] focus:bg-white text-[#0a0a0a] disabled:opacity-50 ${
            error
              ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
              : 'border-[#ebebeb] focus:border-[#ff6e20]'
          } ${boxClassName}`}
        />
      ))}
    </div>
  );
}
