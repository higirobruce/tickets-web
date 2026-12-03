import OrganiserGuard from "../components/OrganiserGuard";

export const metadata = { title: "Events" };

export default function OrganiserLayout({ children }) {
  return <OrganiserGuard>{children}</OrganiserGuard>;
}
