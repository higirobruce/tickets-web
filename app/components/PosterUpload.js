"use client";
import { useEffect, useState } from "react";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import { api } from "@/app/lib/api";
import { useT } from "../lib/i18n/client";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 8 * 1024 * 1024;

/** The picture as cards show it: whole, on a blurred copy of itself. */
function Preview({ src, busy }) {
  const t = useT();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <div className="relative aspect-[16/10] w-full max-w-sm overflow-hidden rounded-[var(--radius-control)] bg-night">
      {failed ? (
        <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-white">{t("This picture cannot be shown. Choose another one.")}</p>
      ) : (
        <>
          <img src={src} alt="" aria-hidden="true" className="absolute inset-0 size-full scale-110 object-cover blur-xl brightness-75" />
          <img src={src} alt={t("Poster preview")} onError={() => setFailed(true)} className="absolute inset-0 size-full object-contain" />
        </>
      )}
      {busy && <div role="status" className="absolute inset-0 flex items-center justify-center bg-night/70 text-sm font-medium text-white">{t("Uploading…")}</div>}
    </div>
  );
}

/**
 * Picks the event's poster: a file uploaded as soon as it is chosen, or a link as a second option.
 * `onChange` receives the picture's address; `onBusy` says when the form should not be saved yet.
 */
export default function PosterUpload({ value, onChange, onBusy }) {
  const t = useT();
  const [local, setLocal] = useState(null); // the chosen file, shown while it uploads
  const [error, setError] = useState(null);
  const [linking, setLinking] = useState(false);
  const [dragging, setDragging] = useState(false);
  const busy = Boolean(local);

  useEffect(() => () => local && URL.revokeObjectURL(local), [local]);

  async function upload(file) {
    if (!file || busy) return;
    setError(null);
    if (file.type && !ACCEPTED.includes(file.type)) return setError(t("Use a JPG, PNG or WebP picture."));
    if (file.size > MAX_BYTES) return setError(t("Choose a picture under 8 MB."));
    setLocal(URL.createObjectURL(file));
    onBusy(true);
    try {
      const form = new FormData();
      form.append("poster", file);
      const { url } = await api.post("/uploads/posters", form);
      onChange(url);
      setLinking(false);
    } catch (err) {
      if (err.cause) setError(t("Upload failed. Check your connection and try again.")); // no answer at all
      else if (err.status === 413) setError(t("Choose a picture under 8 MB.")); // the proxy answers with a web page
      else setError(`${err.message || err}`);
    } finally {
      setLocal(null);
      onBusy(false);
    }
  }

  const carriesFile = (e) => e.dataTransfer.types.includes("Files"); // dragged text is left alone

  function drop(e) {
    if (!carriesFile(e)) return;
    e.preventDefault();
    setDragging(false);
    upload(e.dataTransfer.files?.[0]);
  }

  const shown = local || (/^https?:\/\//.test(value) ? value : null);

  return (
    <div
      className="space-y-3"
      onDragOver={(e) => { if (carriesFile(e)) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <span className="label !mb-0">{t("Poster")}</span>
      {shown && <Preview src={shown} busy={busy} />}
      <div className="flex flex-wrap items-center gap-3">
        <label
          className={`focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand ${
            shown
              ? "btn-ghost btn-sm"
              : `flex w-full cursor-pointer flex-col items-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed p-8 text-center hover:border-brand hover:bg-brand-soft ${dragging ? "border-brand bg-brand-soft" : "border-line"}`
          } ${busy ? "pointer-events-none opacity-50" : ""}`}
        >
          {!shown && <ArrowUpTrayIcon aria-hidden="true" className="size-7 text-brand" />}
          <span className={shown ? "" : "text-sm font-medium text-brand"}>{shown ? t("Replace picture") : t("Upload poster")}</span>
          {!shown && <span aria-hidden="true" className="text-xs text-ink-soft">{t("Choose a picture or drop it here")}</span>}
          <input
            type="file"
            accept={ACCEPTED.join(",")}
            aria-label={shown ? t("Replace picture") : t("Upload poster")}
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = ""; // so that choosing the same file again is noticed
            }}
          />
        </label>
        {value && !busy && (
          <button type="button" className="text-sm text-ink-soft underline hover:text-bad cursor-pointer" onClick={() => { onChange(""); setError(null); }}>
            {t("Remove picture")}
          </button>
        )}
      </div>
      <p className="text-xs text-ink-soft">{t("JPG, PNG or WebP, up to 8 MB. Tall and wide posters are both shown whole.")}</p>
      {error && <div role="alert" className="notice-bad">{error}</div>}
      {linking ? (
        <div>
          <label htmlFor="imageUrl" className="label">{t("Poster web link")}</label>
          <input id="imageUrl" type="url" className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://..." />
        </div>
      ) : (
        <button type="button" className="text-sm link cursor-pointer" onClick={() => setLinking(true)}>
          {t("Use a web link instead")}
        </button>
      )}
    </div>
  );
}
