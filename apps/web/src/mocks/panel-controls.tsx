import { type ComponentProps, type ReactNode, useId } from "react";

const BUTTON_BASE =
  "inline-flex h-9 items-center justify-center whitespace-nowrap rounded-pill px-3.5 font-mono text-[11px] uppercase leading-none transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-45 pointer-coarse:h-11";

export function PanelButton({
  tone = "outline",
  className = "",
  ...props
}: ComponentProps<"button"> & { tone?: "outline" | "solid" }) {
  const palette =
    tone === "solid"
      ? "bg-cta text-pill-ink hover:bg-cta-hover"
      : "border border-line text-line hover:border-pill hover:bg-pill hover:text-pill-ink";
  return <button type="button" className={`${BUTTON_BASE} ${palette} ${className}`} {...props} />;
}

export type Choice<T extends string> = { value: T; label: string };

export function Segmented<T extends string>({
  label,
  code,
  value,
  choices,
  onChange,
}: {
  label: string;
  code?: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (next: T) => void;
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1 p-0 font-sans text-[13px] leading-5 text-ink">{label}</legend>
      {code ? <p className="mb-1.5 font-mono text-[11px] leading-4 text-ink-3">{code}</p> : null}
      <div className="flex flex-wrap gap-1.5">
        {choices.map((choice) => (
          <button
            key={choice.value}
            type="button"
            aria-pressed={choice.value === value}
            onClick={() => onChange(choice.value)}
            className={`${BUTTON_BASE} ${
              choice.value === value
                ? "bg-ink text-pill-ink"
                : "border border-line text-line hover:border-pill hover:bg-pill hover:text-pill-ink"
            }`}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function PanelSelect<T extends string>({
  label,
  code,
  value,
  choices,
  onChange,
}: {
  label: string;
  code?: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (next: T) => void;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-sans text-[13px] leading-5 text-ink">
        {label}
      </label>
      {code ? <p className="mb-1.5 font-mono text-[11px] leading-4 text-ink-3">{code}</p> : null}
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const match = choices.find((choice) => choice.value === event.target.value);
          if (match) {
            onChange(match.value);
          }
        }}
        className="h-9 w-full rounded-field border border-hairline-strong bg-surface-raised px-2.5 font-mono text-[12px] text-ink pointer-coarse:h-11"
      >
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function PanelNumber({
  label,
  code,
  value,
  onChange,
  suffix,
}: {
  label: string;
  code?: string;
  value: string;
  onChange: (next: string) => void;
  suffix?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-sans text-[13px] leading-5 text-ink">
        {label}
      </label>
      {code ? <p className="mb-1.5 font-mono text-[11px] leading-4 text-ink-3">{code}</p> : null}
      <div className="flex items-center gap-2">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-28 rounded-field border border-hairline-strong bg-surface-raised px-2.5 font-mono text-[12px] text-ink pointer-coarse:h-11"
        />
        {suffix ? <span className="font-mono text-[11px] text-ink-3">{suffix}</span> : null}
      </div>
    </div>
  );
}

export function PanelGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-hairline px-4 py-4" aria-label={title}>
      <h3 className="mb-3 font-serif text-[18px] leading-6 text-ink">{title}</h3>
      <div className="flex flex-col gap-4">{children}</div>
    </section>
  );
}
