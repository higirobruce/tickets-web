import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Merchants") };
}

export default function MerchantsLayout({ children }) {
  return children;
}
