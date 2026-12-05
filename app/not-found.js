import Link from "next/link";
import Message from "./components/Message";
import { getT } from "./lib/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <Message title={t("Page not found")} text={t("The event or ticket you are looking for does not exist or has been removed.")}>
      <Link href="/" className="btn-primary">
        {t("Back to events")}
      </Link>
    </Message>
  );
}
