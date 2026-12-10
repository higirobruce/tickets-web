"use client";
import Link from "next/link";
import Message from "./Message";
import { homeFor } from "../lib/session";
import { useT } from "../lib/i18n/client";

/** For a page a platform user, or an organiser's member, was not given. */
export default function NoAccess({ user, inline = false }) {
  const t = useT();
  const text = user?.role === "member" ? t("Ask your organiser if you need this.") : t("Ask a full admin if you need this.");
  if (inline) return <div className="card p-6 text-sm text-ink-soft">{t("You do not have access to this.")} {text}</div>;
  const home = homeFor(user);
  return (
    <Message title={t("You do not have access")} text={text}>
      <Link href={home} className="btn-primary">{home === "/profile" ? t("My profile") : t("Go to my start page")}</Link>
    </Message>
  );
}
