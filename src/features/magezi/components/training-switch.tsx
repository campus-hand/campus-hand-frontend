'use client';

import { useId } from 'react';
import { mageziCopy as copy } from '../content/magezi-copy';

/** "Help improve Campus Hand's AI": on unless the student turns it off. */
export function TrainingSwitch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-[16px] font-bold">
          {copy.training.label}
        </p>
        <p id={`${id}-body`} className="text-ink-2 text-[15px]">
          {copy.training.body}
        </p>
      </div>
      <label className="relative inline-flex flex-none">
        <input
          type="checkbox"
          role="switch"
          aria-labelledby={`${id}-label`}
          aria-describedby={`${id}-body`}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="bg-sunken peer-checked:bg-forest h-10 w-[68px] rounded-full shadow-[inset_0_0_0_2px_var(--edge)] peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--focus)] peer-disabled:opacity-60"
        />
        <span
          aria-hidden="true"
          className="bg-surface absolute top-1.5 left-1.5 size-7 rounded-full shadow-[inset_0_0_0_2px_var(--edge)] transition-transform peer-checked:translate-x-7"
        />
      </label>
    </div>
  );
}
