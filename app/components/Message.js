/** A whole page that has one thing to say: not found, not allowed, or failed. */
export default function Message({ title, text, children }) {
  return (
    <main className="page py-16 sm:py-24 flex justify-center">
      <div className="card w-full max-w-lg p-8 sm:p-10 text-center space-y-3">
        <h1 className="font-display font-medium text-2xl">{title}</h1>
        {text && <p className="text-sm text-ink-soft">{text}</p>}
        {children && <div className="flex flex-wrap justify-center gap-3 pt-3">{children}</div>}
      </div>
    </main>
  );
}
