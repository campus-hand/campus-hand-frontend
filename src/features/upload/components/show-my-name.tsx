import { SharedBy } from '@/lib/shared-by';

/**
 * "Show my name on this upload": off by default, remembered from the last
 * upload. Shows how the name would read; points and badges do not change.
 */
export function ShowMyName({
  checked,
  onChange,
  shownAs,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** "Sarah N., BSc Computer Science, Year 2"; null until known. */
  shownAs: string | null;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex cursor-pointer items-start gap-3 text-[16.5px]">
        <input
          id="showName"
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-describedby="showName-hint"
          className="accent-cobalt mt-0.5 size-6 flex-none"
        />
        Show my name on this upload
      </label>
      <p id="showName-hint" className="text-ink-2 pl-9 text-[14.5px]">
        {shownAs ? (
          <>
            Shown as: <span className="text-ink font-semibold">{shownAs}</span>.{' '}
          </>
        ) : null}
        {/* TODO(content): the line under the box. */}
        Left unticked, it says &ldquo;{SharedBy.ANONYMOUS}&rdquo;. Points and badges are the same
        either way.
      </p>
    </div>
  );
}
