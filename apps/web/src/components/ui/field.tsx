"use client";

import { createContext, useContext, useId, type ComponentProps, type ReactNode } from "react";
import { Label } from "radix-ui";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type FieldContextValue = {
  id: string;
  hintId: string;
  errorId: string;
  hasHint: boolean;
  hasError: boolean;
  required: boolean;
};

const FieldContext = createContext<FieldContextValue | null>(null);

export type FieldControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
};

export function useFieldControl(): FieldControlProps {
  const field = useContext(FieldContext);
  if (!field) return {};
  const describedBy = [field.hasHint ? field.hintId : null, field.hasError ? field.errorId : null]
    .filter((value): value is string => value !== null)
    .join(" ");
  return {
    id: field.id,
    "aria-describedby": describedBy || undefined,
    "aria-invalid": field.hasError ? true : undefined,
    "aria-required": field.required ? true : undefined,
  };
}

export type FieldProps = Omit<ComponentProps<"div">, "children"> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  optional?: boolean;
  labelHidden?: boolean;
  inline?: boolean;
  children: ReactNode;
};

export function Field({
  label,
  hint,
  error,
  required = false,
  optional = false,
  labelHidden = false,
  inline = false,
  className,
  children,
  ...props
}: FieldProps) {
  const id = useId();
  const value: FieldContextValue = {
    id,
    hintId: `${id}-hint`,
    errorId: `${id}-error`,
    hasHint: Boolean(hint),
    hasError: Boolean(error),
    required,
  };

  const labelNode = (
    <Label.Root
      htmlFor={id}
      className={cn(
        "text-control font-semibold text-ink",
        labelHidden && "sr-only",
        inline && "cursor-pointer font-medium",
      )}
    >
      {label}
      {required ? (
        <span aria-hidden="true" className="ml-1 text-ink-3">
          *
        </span>
      ) : null}
      {optional ? (
        <span className="ml-2 font-mono text-label font-normal uppercase tracking-wide text-ink-3">
          Optional
        </span>
      ) : null}
    </Label.Root>
  );

  return (
    <FieldContext.Provider value={value}>
      <div className={cn("flex flex-col gap-1.5", className)} {...props}>
        {inline ? (
          <div className="flex items-start gap-3">
            {children}
            {labelNode}
          </div>
        ) : (
          <>
            {labelNode}
            {children}
          </>
        )}
        {hint ? (
          <p id={value.hintId} className="text-control text-ink-3">
            {hint}
          </p>
        ) : null}
        {error ? (
          <p
            id={value.errorId}
            aria-live="polite"
            className="flex items-start gap-1.5 text-control font-medium text-bad"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
    </FieldContext.Provider>
  );
}
