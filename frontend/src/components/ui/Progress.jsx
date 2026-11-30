import { Check, Loader2 } from "lucide-react";

// Shows what the browser is doing during the (intentionally slow) Argon2id step.
export default function Progress({ steps, current }) {
  return (
    <ol className="well mt-5 space-y-2.5 p-4 text-sm" aria-live="polite">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className={`flex items-center gap-3 ${done || active ? "text-bone" : "text-bone-faint"}`}>
            <span className={`grid size-5 place-items-center rounded-full border ${done ? "border-sage bg-sage/15 text-sage" : active ? "border-brass text-brass" : "border-[var(--line-strong)]"}`}>
              {done ? <Check size={12} strokeWidth={3} /> : active ? <Loader2 size={12} className="animate-spin" /> : null}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
