import { useEffect, useRef } from "react";
import type { UiFieldError } from "./uiDraft";

export function focusField(id: string) {
  // Collapsed sections open on the next render; focus once they exist.
  const attempt = (triesLeft: number) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView?.({ block: "center" });
      element.focus();
    } else if (triesLeft > 0) {
      setTimeout(() => attempt(triesLeft - 1), 30);
    }
  };
  attempt(5);
}

interface FormErrorSummaryProps {
  messages: string[];
  fieldErrors?: UiFieldError[];
  /** Changes on every failed submit so the summary takes focus again. */
  attempt: number;
}

/** Error list after a failed Save. Entries tied to a control are links to it; focus moves to the
 * first such control, otherwise to the summary itself so screen readers announce the failure. */
export function FormErrorSummary({ messages, fieldErrors = [], attempt }: FormErrorSummaryProps) {
  const ref = useRef<HTMLDivElement>(null);
  const firstFieldId = fieldErrors[0]?.id;

  useEffect(() => {
    if (attempt === 0 || messages.length === 0) return;
    if (firstFieldId) focusField(firstFieldId);
    else ref.current?.focus();
  }, [attempt, messages.length, firstFieldId]);

  if (messages.length === 0) return null;
  const linked = new Map(fieldErrors.map((e) => [e.message, e.id]));
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      className="mx-6 mb-6 space-y-1 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
    >
      <p className="font-medium">
        {messages.length === 1 ? "1 problem to fix before saving:" : `${messages.length} problems to fix before saving:`}
      </p>
      <ul className="list-disc space-y-1 pl-5">
        {messages.map((message, i) => {
          const id = linked.get(message);
          return (
            <li key={i}>
              {id ? (
                <button type="button" className="text-left underline" onClick={() => focusField(id)}>
                  {message}
                </button>
              ) : (
                message
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
