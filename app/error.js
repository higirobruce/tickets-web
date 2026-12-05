"use client";
import Link from "next/link";
import Message from "./components/Message";
import { useT } from "./lib/i18n/client";

export default function Error({ error, reset }) {
  const t = useT();
  // What the program itself says is in English, so only English readers are shown it.
  return (
    <Message title={t("Something went wrong")} text={(t.lang === "en" && error?.message) || t("Please try again.")}>
      <button type="button" onClick={reset} className="btn-primary">
        {t("Try again")}
      </button>
      <Link href="/" className="btn-ghost">
        {t("Back to events")}
      </Link>
    </Message>
  );
}
