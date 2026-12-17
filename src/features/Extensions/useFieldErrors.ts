import { useState } from "react";

/** Inline error display rules: nothing on untouched fields, everything after a failed Save. */
export function useFieldErrors(errors: Map<string, string>, submitAttempt: number) {
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const touch = (id: string) => setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  const errorFor = (id: string) => (submitAttempt > 0 || touched.has(id) ? errors.get(id) : undefined);
  const aria = (id: string) => ({
    "aria-invalid": errorFor(id) ? true : undefined,
    "aria-describedby": errorFor(id) ? `${id}-error` : undefined,
  });
  /** True when a failed Save left an error under this id prefix, so a collapsed card must stay open. */
  const hasErrorIn = (prefix: string) =>
    submitAttempt > 0 && Array.from(errors.keys()).some((id) => id.startsWith(prefix));
  return { errorFor, aria, touch, hasErrorIn };
}

export type FieldErrors = ReturnType<typeof useFieldErrors>;
