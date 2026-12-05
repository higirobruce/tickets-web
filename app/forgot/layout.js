import { getT } from "@/app/lib/i18n/server";
export async function generateMetadata() {
  const t = await getT();
  return { title: t("Reset your password") };
}

export default function ForgotLayout({ children }) {
  return children;
}
