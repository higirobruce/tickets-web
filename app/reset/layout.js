import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Choose a new password") };
}

export default function ResetLayout({ children }) {
  return children;
}
