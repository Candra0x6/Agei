import { cn } from "@/lib/utils/cn";

export type PillOption = { value: string; label: string };

export type PillChoiceProps = {
  label: string;
  options: readonly PillOption[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export function PillChoice({ label, options, value, onChange, disabled = false }: PillChoiceProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-control font-semibold text-ink">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={cn(
                "inline-flex h-8 items-center rounded-pill border px-3.5 font-mono text-[11px] uppercase leading-none transition-colors duration-200 pointer-coarse:h-11",
                "disabled:cursor-not-allowed disabled:opacity-45",
                selected
                  ? "border-ink bg-ink text-pill-ink"
                  : "border-hairline-strong bg-transparent text-ink-2 hover:border-ink hover:text-ink",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
