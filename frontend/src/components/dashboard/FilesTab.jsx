import { useRef, useState } from "react";
import { Download, File, FileImage, FileText, Lock, Search, Share2, Trash2, UploadCloud } from "lucide-react";
import { formatSize } from "../../lib/api";

export function FileIcon({ name, size = 20 }) {
  if (!name) return <Lock size={size} />;
  if (/\.(png|jpe?g|gif|webp|svg)$/i.test(name)) return <FileImage size={size} />;
  if (/\.(pdf|docx?|txt|md)$/i.test(name)) return <FileText size={size} />;
  return <File size={size} />;
}

export default function FilesTab({ items, locked, onUnlock, onUpload, busy, onDownload, onDelete, onShare, activeId }) {
  const [query, setQuery] = useState("");
  const [drag, setDrag] = useState(false);
  const picker = useRef(null);
  const visible = items.filter((f) => !query || (f.name || "").toLowerCase().includes(query.toLowerCase()));

  const drop = (e) => {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onUpload(file);
  };

  return (
    <section className="rise space-y-5">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={drop}
        className={`flex flex-col items-center gap-3 rounded-[18px] border border-dashed px-6 py-8 text-center transition ${drag ? "border-brass bg-brass/10" : "border-[var(--line-strong)] bg-ink-800/40"}`}
      >
        <UploadCloud size={28} className="text-brass" />
        <div>
          <p className="font-semibold">{busy ? "Encrypting and uploading…" : "Drop a file to encrypt it"}</p>
          <p className="mt-1 text-sm text-bone-dim">Up to 20 MB. It is sealed in this browser before anything is sent.</p>
        </div>
        <input ref={picker} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); e.target.value = ""; }} />
        <button onClick={() => picker.current?.click()} disabled={busy} className="btn btn-ghost">Choose a file</button>
      </div>

      <div className="panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--line)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="serif text-xl">Your files</h3>
          <div className="field !py-0 sm:w-64">
            <Search size={16} className="text-bone-faint" />
            <input aria-label="Search files" placeholder="Search by name" value={query} onChange={(e) => setQuery(e.target.value)} disabled={locked} />
          </div>
        </div>

        {locked && items.length > 0 && (
          <div className="flex flex-col gap-3 border-b border-[var(--line)] bg-brass/[0.06] px-5 py-4 text-sm sm:flex-row sm:items-center sm:justify-between">
            <span className="text-bone-dim">File names are encrypted. Unlock your vault to read them.</span>
            <button onClick={onUnlock} className="btn btn-brass !py-2">Unlock</button>
          </div>
        )}

        {visible.length === 0 ? (
          <p className="px-5 py-14 text-center text-bone-dim">{items.length ? "No file matches that name." : "Your vault is empty. Drop a file above to start."}</p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {visible.map((f, index) => (
              <li key={f.id} className="flex flex-col gap-3 px-5 py-4 transition hover:bg-white/[0.025] sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-ink-700 text-brass"><FileIcon name={f.name} /></span>
                  <div className="min-w-0">
                    <p className="truncate font-medium">{f.name || `Encrypted file ${items.length - index}`}</p>
                    <p className="mt-0.5 text-xs text-bone-faint">
                      {formatSize(f.meta?.size ?? f.size)} · {f.date}
                      {f.sharedWith > 0 && <span className="text-steel"> · shared with {f.sharedWith}</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => onShare(f)} disabled={!f.name} title={f.name ? "Share" : "Unlock to share"} aria-label="Share" className="btn btn-quiet"><Share2 size={17} /></button>
                  <button onClick={() => onDownload(f)} disabled={activeId === f.id} title="Decrypt and download" aria-label="Download" className="btn btn-quiet"><Download size={17} /></button>
                  <button onClick={() => onDelete(f)} title="Delete" aria-label="Delete" className="btn btn-quiet hover:!text-danger"><Trash2 size={17} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
