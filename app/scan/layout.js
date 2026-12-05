import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Scan tickets") };
}

export default function ScanLayout({ children }) {
  return children;
}
