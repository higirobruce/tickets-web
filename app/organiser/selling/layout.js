import { getT } from "@/app/lib/i18n/server";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("Selling") };
}

export default function SellingLayout({ children }) {
  return children;
}
