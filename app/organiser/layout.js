import OrganiserGuard from "../components/OrganiserGuard";

export const metadata = { title: "My events" };

export default function OrganiserLayout({ children }) {
  return <OrganiserGuard>{children}</OrganiserGuard>;
}
