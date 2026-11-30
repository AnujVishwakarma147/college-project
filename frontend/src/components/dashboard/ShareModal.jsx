import { useCallback, useEffect, useState } from "react";
import { Loader2, Search, Trash2, UserCheck } from "lucide-react";
import Modal from "../ui/Modal";
import { fingerprint, importPublicKey, unwrapFileKey, wrapFileKey } from "../../utils/crypto";
import { json } from "../../lib/api";

export default function ShareModal({ file, user, call, ensureKey, onClose, onChanged }) {
  const [email, setEmail] = useState("");
  const [found, setFound] = useState(null);
  const [shares, setShares] = useState([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const loadShares = useCallback(async () => {
    const data = await (await call(`/api/files/${file.id}/shares`)).json();
    setShares(data.shares);
  }, [call, file.id]);

  useEffect(() => {
    loadShares().catch((e) => setError(e.message));
  }, [loadShares]);

  const find = async (e) => {
    e.preventDefault();
    setError("");
    setDone("");
    setFound(null);
    setBusy("find");
    try {
      const data = await (await call(`/api/users/lookup?email=${encodeURIComponent(email.trim())}`)).json();
      setFound(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const share = async () => {
    setError("");
    setBusy("share");
    try {
      const secretKey = await ensureKey();
      const fileKey = unwrapFileKey(file.encryptedFileKey, secretKey);
      const wrapped = wrapFileKey(fileKey, importPublicKey(found.publicKey));
      fileKey.fill(0);
      await call(`/api/files/${file.id}/shares`, { method: "POST", ...json({ recipientId: found.id, encryptedFileKey: wrapped }) });
      setDone(`Shared with ${found.name}.`);
      setFound(null);
      setEmail("");
      await loadShares();
      onChanged();
    } catch (err) {
      if (err.message !== "Unlock cancelled") setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const revoke = async (shareId) => {
    setError("");
    try {
      await call(`/api/files/${file.id}/shares/${shareId}`, { method: "DELETE" });
      await loadShares();
      onChanged();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal
      wide
      title="Share securely"
      subtitle={`“${file.name}” stays encrypted. Only its 32-byte key is wrapped again for the person you pick.`}
      onClose={onClose}
    >
      <form onSubmit={find} className="flex gap-2">
        <div className="field flex-1">
          <Search size={17} className="text-bone-faint" />
          <input type="email" aria-label="Recipient email" placeholder="Recipient's email" value={email} onChange={(e) => { setEmail(e.target.value); setError(""); }} />
        </div>
        <button className="btn btn-ghost" disabled={!email.trim() || busy === "find"}>
          {busy === "find" ? <Loader2 size={16} className="animate-spin" /> : "Find"}
        </button>
      </form>

      {error && <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="mt-4 rounded-lg border border-sage/30 bg-sage/10 px-3.5 py-3 text-sm text-sage">{done}</p>}

      {found && (
        <div className="well mt-4 p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-full bg-brass/15 text-brass"><UserCheck size={18} /></span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{found.name}</p>
              <p className="truncate text-sm text-bone-dim">{found.email}</p>
            </div>
          </div>
          <dl className="mono mt-4 grid gap-3 text-xs sm:grid-cols-2">
            <div><dt className="text-bone-faint">Their fingerprint</dt><dd className="mt-1 text-brass-soft">{fingerprint(found.publicKey)}</dd></div>
            <div><dt className="text-bone-faint">Your fingerprint</dt><dd className="mt-1 text-sage">{fingerprint(user.publicKey)}</dd></div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-bone-faint">Ask them to read their fingerprint to you. If it matches, you are sharing with the right person.</p>
          <button onClick={share} disabled={busy === "share"} className="btn btn-brass mt-4 w-full">
            {busy === "share" ? <><Loader2 size={16} className="animate-spin" /> Wrapping key…</> : `Share with ${found.name}`}
          </button>
        </div>
      )}

      <div className="mt-6">
        <h3 className="text-sm font-semibold">People with access</h3>
        {shares.length === 0 ? (
          <p className="mt-2 text-sm text-bone-faint">Only you can open this file.</p>
        ) : (
          <ul className="mt-2 divide-y divide-[var(--line)]">
            {shares.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm">{s.recipient.name} <span className="text-bone-faint">· {s.recipient.email}</span></p>
                  <p className="mono text-[0.7rem] text-bone-faint">{fingerprint(s.recipient.publicKey)}</p>
                </div>
                <button onClick={() => revoke(s.id)} className="btn btn-quiet !text-danger" aria-label={`Revoke access for ${s.recipient.name}`}>
                  <Trash2 size={15} /> Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
        {shares.length > 0 && <p className="mt-2 text-xs text-bone-faint">Revoking stops new downloads. A copy someone already saved stays with them.</p>}
      </div>
    </Modal>
  );
}
