import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Merchant payments") };
}

export default function AgentLayout({ children }) {
  return children;
}
