import Link from "next/link";
import Logo from "./Logo";

const heading = "text-xs font-semibold uppercase tracking-wide text-navy";

/** Laid out like the parent company's footer: link columns on white, then a navy bar. */
export default function Footer() {
  return (
    <footer id="contact" className="mt-16 border-t border-mist bg-surface">
      <div className="page py-12 grid gap-10 sm:grid-cols-[1.4fr_1fr_1fr] text-sm text-ink-soft">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs">Tickets for concerts and events in Rwanda, paid with MTN MoMo and checked at the gate by QR code.</p>
        </div>
        <div className="space-y-3">
          <div className={heading}>Contact</div>
          <a href="mailto:info@shapeherd.rw" className="block hover:text-brand">info@shapeherd.rw</a>
          <a href="tel:+250788317413" className="block hover:text-brand">+250 788 317 413</a>
        </div>
        <div className="space-y-3">
          <div className={heading}>Organisers</div>
          <Link href="/signup" className="block hover:text-brand">Sell tickets for your event</Link>
          <Link href="/admin" className="block hover:text-brand">Log in</Link>
          <Link href="/scan" className="block hover:text-brand">Scan tickets at the gate</Link>
        </div>
      </div>
      <div className="bg-footer text-white/80 text-xs">
        <div className="page py-4 flex flex-wrap items-center justify-between gap-2">
          <span>Copyright TikEventz – {new Date().getFullYear()}</span>
          <a href="https://shapeherd.rw/about/index.html" className="hover:text-white">A Shapeherd product</a>
        </div>
      </div>
    </footer>
  );
}
