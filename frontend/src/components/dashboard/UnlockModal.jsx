import { useState } from "react";
import { Eye, EyeOff, LockKeyhole, Loader2 } from "lucide-react";
import Modal from "../ui/Modal";
import { deriveAccountKeys, fromBase64, openPrivateKey } from "../../utils/crypto";

export default function UnlockModal({ user, onUnlocked, onClose }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    if (!password) return setError("Enter your password.");
    setBusy(true);
    setError("");
    try {
      if (!user?.kdfSalt || !user?.encryptedPrivateKey) throw new Error("This account has no encryption key. Create a new account.");
      const { wrapKey } = await deriveAccountKeys(password, fromBase64(user.kdfSalt), user.kdfParams);
      onUnlocked(openPrivateKey(user, wrapKey));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Unlock your vault" subtitle="Your password stays in this browser. It is used only to open your private key, which is then held in memory until you close the tab." onClose={busy ? undefined : onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="unlock-password" className="label">Password</label>
          <div className="field">
            <LockKeyhole size={17} className="text-bone-faint" />
            <input id="unlock-password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} disabled={busy} />
            <button type="button" onClick={() => setShow(!show)} className="text-bone-faint hover:text-bone" aria-label={show ? "Hide password" : "Show password"}>
              {show ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>
        {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="btn btn-quiet">Cancel</button>
          <button type="submit" disabled={busy} className="btn btn-brass">
            {busy ? <><Loader2 size={16} className="animate-spin" /> Deriving key…</> : "Unlock"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
