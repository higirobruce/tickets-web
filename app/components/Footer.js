import Link from "next/link";
import Logo from "./Logo";
import { getT } from "../lib/i18n/server";

const heading = "text-xs font-semibold uppercase tracking-wide text-navy";

/** Laid out like the parent company's footer: link columns on white, then a navy bar. */
export default async function Footer() {
  const t = await getT();
  return (
    <footer id="contact" className="mt-16 border-t border-mist bg-surface">
      <div className="page py-12 grid gap-10 sm:grid-cols-[1.4fr_1fr_1fr] text-sm text-ink-soft">
        <div className="space-y-4">
          <Logo />
          <p className="max-w-xs">{t("Tickets for concerts and events, sent by SMS and checked at the gate by QR code.")}</p>
        </div>
        <div className="space-y-3">
          <div className={heading}>{t("Contact")}</div>
          <a href="mailto:timowen@tikmoney.africa" className="block hover:text-brand">timowen@tikmoney.africa</a>
          <a href="tel:+25762008888" className="block hover:text-brand">+257 62 008 888</a>
        </div>
        <div className="space-y-3">
          <div className={heading}>{t("Organisers")}</div>
          <Link href="/signup" className="block hover:text-brand">{t("Sell tickets for your event")}</Link>
          <Link href="/admin" className="block hover:text-brand">{t("Log in")}</Link>
          <Link href="/scan" className="block hover:text-brand">{t("Scan tickets at the gate")}</Link>
        </div>
      </div>
      <div className="bg-footer text-white/80 text-xs">
        <div className="page py-4 flex flex-wrap items-center justify-between gap-2">
          <span>{t("Copyright TikEventz – {year}", { year: new Date().getFullYear() })}</span>
          <a href="https://zanoflow.com/" target="_blank" rel="noopener noreferrer" className="hover:text-white">{t("Powered by Zano Technologies Ltd")}</a>
        </div>
      </div>
    </footer>
  );
}
