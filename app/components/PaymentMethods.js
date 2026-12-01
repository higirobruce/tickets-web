"use client";
import useProviders from "@/app/hooks/useProviders";

/** The ways to pay that are switched on, each with who can use it. */
export default function PaymentMethods() {
  const { providers, loading, error } = useProviders();
  if (loading || error || providers.length === 0) return "Online payment";
  return providers.map((p) => (
    <span key={p.id} className="block">
      {p.label}
      {p.note && <span className="font-normal text-ink-soft"> ({p.note})</span>}
    </span>
  ));
}
