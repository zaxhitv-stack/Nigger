import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordInputProps {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete?: string;
  error?: string;
  ariaLabelToggleShow?: string;
  ariaLabelToggleHide?: string;
  disabled?: boolean;
  visible?: boolean;
  onToggleVisible?: () => void;
}

export function PasswordInput({
  id,
  name,
  value,
  onChange,
  placeholder,
  autoComplete,
  error,
  ariaLabelToggleShow = 'Show password',
  ariaLabelToggleHide = 'Hide password',
  disabled = false,
  visible: controlledVisible,
  onToggleVisible,
}: PasswordInputProps) {
  const [internalVisible, setInternalVisible] = useState(false);
  const isShown = controlledVisible ?? internalVisible;

  const handleToggle = () => {
    if (onToggleVisible) {
      onToggleVisible();
    } else {
      setInternalVisible((prev) => !prev);
    }
  };

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={isShown ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`h-11 w-full rounded-md border bg-zinc-50 pr-11 pl-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors focus-visible:outline-none focus-visible:ring-1 dark:bg-[#111113] dark:text-zinc-100 dark:placeholder:text-zinc-500 ${
          error
            ? 'border-red-500/80 focus-visible:border-red-400 focus-visible:ring-red-400/50'
            : 'border-zinc-300 focus-visible:border-zinc-500 focus-visible:ring-[#e5c16c]/30 dark:border-zinc-800'
        } disabled:cursor-not-allowed disabled:opacity-60`}
      />
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isShown ? ariaLabelToggleHide : ariaLabelToggleShow}
        aria-pressed={isShown}
        disabled={disabled}
        className="absolute top-1/2 right-2.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-zinc-500 transition-colors hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-[#e5c16c] cursor-pointer disabled:cursor-not-allowed dark:text-zinc-400 dark:hover:text-zinc-200"
      >
        {isShown ? (
          <EyeOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Eye className="h-4 w-4" aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
