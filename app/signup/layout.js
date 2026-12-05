import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Sell tickets") };
}

export default function SignupLayout({ children }) {
  return children;
}
