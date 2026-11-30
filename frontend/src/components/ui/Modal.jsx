import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export default function Modal({ title, subtitle, onClose, children, wide = false }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Runs once: trap Escape, lock scroll, move focus into the dialog, restore focus on close.
  useEffect(() => {
    const previous = document.activeElement;
    const onKey = (e) => e.key === "Escape" && closeRef.current?.();
    document.addEventListener("keydown", onKey);
    (ref.current?.querySelector("input, textarea, select") || ref.current?.querySelector("button"))?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm" onClick={onClose} />
      <div ref={ref} className={`pop panel relative w-full ${wide ? "max-w-xl" : "max-w-md"} bg-ink-800 p-6 sm:p-7`} style={{ borderRadius: 22, background: "var(--color-ink-800)" }}>
        <button onClick={onClose} className="btn btn-quiet absolute right-3 top-3 !p-2" aria-label="Close">
          <X size={18} />
        </button>
        <h2 className="serif text-2xl">{title}</h2>
        {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-bone-dim">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
