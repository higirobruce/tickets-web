import { getT } from "@/app/lib/i18n/server";
import OrganiserGuard from "../components/OrganiserGuard";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("Events") };
}

export default function OrganiserLayout({ children }) {
  return <OrganiserGuard>{children}</OrganiserGuard>;
}
