import { useEffect, useMemo, useRef, useState } from "react";
import { sealText } from "../utils/crypto";

const SAMPLE = "Meet at six. Bring the signed forms.";
const group = (hex) => hex.match(/.{1,2}/g)?.join(" ") ?? "";

// Runs the real cipher (XChaCha20-Poly1305) on whatever is typed. Every keystroke
// gets a fresh key and nonce, so the same text never produces the same ciphertext.
export default function LiveCipher() {
  const [text, setText] = useState("");
  const typed = useRef(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setText(SAMPLE);
      return undefined;
    }
    let i = 0;
    const timer = setInterval(() => {
      if (typed.current || i >= SAMPLE.length) return clearInterval(timer);
      i += 1;
      setText(SAMPLE.slice(0, i));
    }, 55);
    return () => clearInterval(timer);
  }, []);

  const sealed = useMemo(() => sealText(text), [text]);
  const shown = group(sealed.ciphertext);

  return (
    <div className="panel overflow-hidden" style={{ background: "var(--color-ink-800)" }}>
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex items-center gap-2 text-sm text-sage">
          <span className="size-2 rounded-full bg-sage" /> Typed in your browser
        </div>
        <div className="field !items-start">
          <textarea
            aria-label="Text to encrypt"
            rows={2}
            maxLength={96}
            value={text}
            placeholder="Type anything here"
            onChange={(e) => {
              typed.current = true;
              setText(e.target.value);
            }}
            className="resize-none !text-[1.05rem]"
          />
        </div>
      </div>

      <div className="border-t border-dashed border-[var(--line-strong)] bg-ink-950/60 p-5 sm:p-6">
        <div className="mb-3 flex items-center gap-2 text-sm text-steel">
          <span className="size-2 rounded-full bg-steel" /> What the server receives
        </div>
        <dl className="mono space-y-3 text-[0.78rem] leading-relaxed">
          <div>
            <dt className="text-bone-faint">nonce, 24 bytes</dt>
            <dd className="break-words text-brass-soft">{group(sealed.nonce)}</dd>
          </div>
          <div>
            <dt className="text-bone-faint">ciphertext, {sealed.ciphertext.length / 2} bytes</dt>
            <dd className={`min-h-[1.6em] break-words text-bone ${text ? "" : "text-bone-faint"}`}>
              {text ? shown : "waiting for input"}
            </dd>
          </div>
          <div>
            <dt className="text-bone-faint">Poly1305 tag, 16 bytes</dt>
            <dd className="break-words text-sage">{group(sealed.tag)}</dd>
          </div>
        </dl>
        <p className="mt-4 text-xs leading-relaxed text-bone-faint">
          The 256-bit key (<span className="mono text-bone-dim">{sealed.key.slice(0, 8)}…</span>) stays here. Change one letter and the whole ciphertext changes.
        </p>
      </div>
    </div>
  );
}
