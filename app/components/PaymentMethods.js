import Image from "next/image";
import { msg } from "../lib/i18n/core";
import { getT } from "../lib/i18n/server";

/** How tickets are paid for, on the website or at an agent's desk. The logos name themselves; each is drawn 28px high,
    small enough to sit side by side in a third of the row. */
const METHODS = [
  { src: "/images/lumicash-logo.png", width: 78, alt: "Lumicash", frame: "" },
  { src: "/images/enoti-logo.png", width: 69, alt: msg("TikMoney Merchant Codes, with Bancobu eNoti"), frame: "bg-white p-0.5 ring-1 ring-line" },
];

export default async function PaymentMethods() {
  const t = await getT();
  return (
    <>
      <ul className="mt-2 flex flex-wrap items-center gap-2">
        {METHODS.map((method) => (
          <li key={method.src}>
            <Image src={method.src} width={method.width} height={28} alt={t(method.alt)} className={`h-7 w-auto rounded ${method.frame}`} />
          </li>
        ))}
      </ul>
      {/* TikMoney owns the platform. Its logo is a credit, not a way to pay, so it sits apart and smaller. */}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 border-t border-hair pt-2 text-xs font-normal text-muted">
        <span className="py-1">{t("Payments powered by")}</span>
        <a href="https://tikmoney.africa/" target="_blank" rel="noopener noreferrer" className="inline-block py-[3px]">
          <Image src="/images/tikmoney-logo.png" width={91} height={18} alt="TikMoney" className="h-[18px] w-auto" />
        </a>
      </p>
    </>
  );
}
