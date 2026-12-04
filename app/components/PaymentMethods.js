import Image from "next/image";

/** How tickets are paid for, on the website or at an agent's desk. Each logo is drawn 40px high. */
const METHODS = [
  { name: "Lumicash", src: "/images/lumicash-logo.png", width: 112, alt: "", frame: "" },
  { name: "TikMoney Merchant Codes", src: "/images/enoti-logo.png", width: 108, alt: "Bancobu eNoti", frame: "bg-white p-0.5 ring-1 ring-line" },
];

export default function PaymentMethods() {
  return (
    <ul className="mt-2 space-y-3">
      {METHODS.map((method) => (
        <li key={method.name} className="space-y-1">
          <Image src={method.src} width={method.width} height={40} alt={method.alt} className={`h-10 w-auto rounded-md ${method.frame}`} />
          <span className="block">{method.name}</span>
        </li>
      ))}
    </ul>
  );
}
