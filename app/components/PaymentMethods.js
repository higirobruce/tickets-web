import Image from "next/image";
import { msg } from "../lib/i18n/core";
import { getT } from "../lib/i18n/server";

/** How tickets are paid for, on the website or at an agent's desk. The logos name themselves; each is drawn 40px high. */
const METHODS = [
  { src: "/images/lumicash-logo.png", width: 112, alt: "Lumicash", frame: "" },
  { src: "/images/enoti-logo.png", width: 108, alt: msg("TikMoney Merchant Codes, with Bancobu eNoti"), frame: "bg-white p-0.5 ring-1 ring-line" },
];

export default async function PaymentMethods() {
  const t = await getT();
  return (
    <ul className="mt-2 flex flex-wrap items-center gap-3">
      {METHODS.map((method) => (
        <li key={method.src}>
          <Image src={method.src} width={method.width} height={40} alt={t(method.alt)} className={`h-10 w-auto rounded-md ${method.frame}`} />
        </li>
      ))}
    </ul>
  );
}
