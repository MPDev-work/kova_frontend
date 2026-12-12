import { useState } from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}

export function ToggleSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: ToggleSwitchProps) {
  const [interacted, setInteracted] = useState(false);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      data-on={checked ? 'true' : 'false'}
      disabled={disabled}
      onClick={() => {
        setInteracted(true);
        onChange(!checked);
      }}
      className={`t-toggle ${
        interacted ? 'is-init' : ''
      } relative inline-flex h-[24px] w-[44px] shrink-0 items-center rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-[#ff6e20]' : 'bg-[#dddddd]'
      }`}
    >
      <span className="t-toggle-thumb inline-block h-[18px] w-[18px] ml-[3px] rounded-full bg-white shadow-sm" />
    </button>
  );
}
