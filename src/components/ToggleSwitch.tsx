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
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      data-on={checked ? 'true' : 'false'}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`t-toggle relative inline-flex h-[24px] w-[48px] p-[2px] shrink-0 items-center rounded-full cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-[#ff6e20]' : 'bg-[#dddddd]'
      }`}
    >
      <span className="t-toggle-thumb inline-block h-[20px] w-[28px] rounded-full bg-white" />
    </button>
  );
}
