/** One figure on an overview: what it is, the number, and a short note or a bar under it. */
export default function Tile({ label, value, hint, children, className = "" }) {
  return (
    <div role="group" aria-label={label} className={`card px-5 py-4 flex flex-col ${className}`}>
      <div className="text-[13px] text-ink-soft">{label}</div>
      <div className="my-1 font-semibold text-3xl tabular-nums break-words">{value}</div>
      {hint && <div className="text-xs text-muted">{hint}</div>}
      {children}
    </div>
  );
}
