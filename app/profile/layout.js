import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("My profile") };
}

export default function ProfileLayout({ children }) {
  return children;
}
