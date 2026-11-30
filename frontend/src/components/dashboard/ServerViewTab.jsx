import { useEffect, useState } from "react";
import { Eye, Lock, Server } from "lucide-react";
import { FILE_OVERHEAD, fromBase64, unwrapFileKey, decryptMeta } from "../../utils/crypto";
import { formatSize } from "../../lib/api";

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0"));
const short = (text, n = 44) => (text && text.length > n ? `${text.slice(0, n)}…` : text || "…");

function Row({ label, children, mono }) {
  return (
    <div className="border-b border-[var(--line)] py-3 last:border-0">
      <dt className="text-xs text-bone-faint">{label}</dt>
      <dd className={`mt-1 break-all text-sm ${mono ? "mono text-[0.78rem] text-steel" : ""}`}>{children}</dd>
    </div>
  );
}

// Colours for the first 64 bytes of a stored file: header, nonce, ciphertext.
const byteTone = (i) => (i < 4 ? "text-bone-faint" : i < 28 ? "text-brass-soft" : "text-bone");

export default function ServerViewTab({ items, call, secretKey, onUnlock }) {
  const [selected, setSelected] = useState(null);
  const current = items.find((f) => f.id === selected) || items[0];
  const currentId = current?.id;
  const [server, setServer] = useState(null);

  useEffect(() => {
    if (!currentId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const meta = (await (await call(`/api/files/${currentId}/metadata`)).json()).file;
        const blob = await (await call(`/api/files/${currentId}/content`)).blob();
        const head = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
        if (!cancelled) setServer({ id: currentId, meta, head });
      } catch (err) {
        if (!cancelled) setServer({ id: currentId, error: err.message });
      }
    })();
    return () => { cancelled = true; };
  }, [currentId, call]);

  if (!current) {
    return <section className="rise panel p-12 text-center text-bone-dim">Upload a file first, then come back to compare what you see with what the server stores.</section>;
  }

  const data = server?.id === currentId ? server : null;
  const wrapped = data?.meta ? fromBase64(data.meta.encryptedFileKey) : null;
  const plain = (() => {
    if (!secretKey || !data?.meta) return null;
    try {
      const key = unwrapFileKey(data.meta.encryptedFileKey, secretKey);
      return decryptMeta(data.meta.encryptedMeta, key);
    } catch {
      return null;
    }
  })();
  const bytes = data?.head ? hex(data.head) : [];

  return (
    <section className="rise space-y-6">
      <div className="panel flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="serif text-xl">Server view</h3>
          <p className="mt-1 text-sm text-bone-dim">The same file from two points of view. Only one of them can read it.</p>
        </div>
        <select value={currentId} onChange={(e) => setSelected(e.target.value)} aria-label="Choose a file" className="field !py-2.5 text-sm [&>option]:bg-ink-800">
          {items.map((f, i) => <option key={f.id} value={f.id}>{f.name || `Encrypted file ${items.length - i}`}</option>)}
        </select>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel p-6" style={{ borderColor: "rgba(127,200,160,0.28)" }}>
          <div className="mb-2 flex items-center gap-2 font-semibold text-sage"><Eye size={19} /> What you see in your browser</div>
          {plain ? (
            <dl>
              <Row label="File name">{plain.name}</Row>
              <Row label="File type">{plain.type}</Row>
              <Row label="Original size">{formatSize(plain.size)}</Row>
              <Row label="Uploaded">{current.date}</Row>
            </dl>
          ) : (
            <div className="flex min-h-52 flex-col items-center justify-center gap-3 text-center text-bone-dim">
              <Lock size={30} className="text-bone-faint" />
              <p className="text-sm">Your vault is locked, so this looks like random data to you too.</p>
              <button onClick={onUnlock} className="btn btn-brass !py-2">Unlock</button>
            </div>
          )}
        </div>

        <div className="panel p-6" style={{ borderColor: "rgba(143,169,208,0.28)" }}>
          <div className="mb-2 flex items-center gap-2 font-semibold text-steel"><Server size={19} /> What the server stores</div>
          {data?.error ? (
            <p className="py-6 text-sm text-danger">{data.error}</p>
          ) : (
            <dl>
              <Row label="Encrypted name, type and size" mono>{short(data?.meta?.encryptedMeta)}</Row>
              <Row label="Wrapped file key (X25519 + HKDF)" mono>
                {wrapped ? (
                  <>
                    <span className="text-sage">{short(hex(wrapped.slice(0, 32)).join(""), 20)}</span>{" "}
                    <span className="text-brass-soft">{short(hex(wrapped.slice(32, 56)).join(""), 20)}</span>{" "}
                    <span className="text-bone-dim">{short(hex(wrapped.slice(56)).join(""), 20)}</span>
                  </>
                ) : "…"}
                <span className="mt-1 block font-sans text-xs text-bone-faint">Ephemeral public key, nonce, sealed key</span>
              </Row>
              <Row label="Algorithm">{data?.meta?.algorithm || "…"}</Row>
              <Row label="Stored size">{formatSize(current.size)} (ciphertext plus {FILE_OVERHEAD} bytes of header, nonce and tag)</Row>
            </dl>
          )}
        </div>
      </div>

      <div className="panel p-6">
        <h4 className="serif text-xl">First 64 bytes of the stored file</h4>
        <p className="mt-1 text-sm text-bone-dim">
          <span className="text-bone-faint">Grey</span> is the format header, <span className="text-brass-soft">brass</span> is the 24-byte nonce, and the rest is ciphertext with no readable content.
        </p>
        <div className="well mono mt-4 overflow-x-auto p-4 text-[0.82rem] leading-7">
          {bytes.length ? [0, 16, 32, 48].map((start) => (
            <div key={start} className="whitespace-nowrap">
              <span className="mr-4 text-bone-faint/60">{start.toString(16).padStart(4, "0")}</span>
              {bytes.slice(start, start + 16).map((b, i) => <span key={start + i} className={`mr-2 ${byteTone(start + i)}`}>{b}</span>)}
            </div>
          )) : <span className="text-bone-faint">{data?.error || "Loading from the server…"}</span>}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-bone-dim">
          With full access to the database and the storage bucket, an attacker gets exactly this. The file key is locked to your public key, and only your private key, protected by your password, can unlock it.
        </p>
      </div>
    </section>
  );
}
