import { Download, Lock } from "lucide-react";
import { FileIcon } from "./FilesTab";
import { formatSize } from "../../lib/api";

export default function SharedTab({ items, locked, onUnlock, onDownload, activeId }) {
  return (
    <section className="rise panel overflow-hidden">
      <div className="border-b border-[var(--line)] p-5">
        <h3 className="serif text-xl">Shared with you</h3>
        <p className="mt-1 text-sm text-bone-dim">Each file key was wrapped to your public key by the sender. Only your private key can open it.</p>
      </div>
      {locked && items.length > 0 && (
        <div className="flex flex-col gap-3 border-b border-[var(--line)] bg-brass/[0.06] px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-center gap-2 text-bone-dim"><Lock size={15} /> Unlock your vault to read names and download.</span>
          <button onClick={onUnlock} className="btn btn-brass !py-2">Unlock</button>
        </div>
      )}
      {items.length === 0 ? (
        <p className="px-5 py-14 text-center text-bone-dim">Nothing has been shared with you yet. Ask a friend to share a file using your email address.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)]">
          {items.map((f) => (
            <li key={f.id} className="flex items-center gap-4 px-5 py-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-ink-700 text-steel"><FileIcon name={f.name} /></span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{f.name || "Encrypted file"}</p>
                <p className="mt-0.5 truncate text-xs text-bone-faint">From {f.from.name} ({f.from.email}) · {formatSize(f.meta?.size ?? f.size)} · {f.date}</p>
              </div>
              <button onClick={() => onDownload(f)} disabled={activeId === f.id} className="btn btn-ghost" aria-label={`Download ${f.name || "file"}`}>
                <Download size={16} /> Open
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
