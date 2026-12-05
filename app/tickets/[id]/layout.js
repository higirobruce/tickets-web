import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Your ticket") };
}

export default function TicketLayout({ children }) {
  return children;
}
