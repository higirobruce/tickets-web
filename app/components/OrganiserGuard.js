"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Admin from "../admin/page";
import { getSession, onSessionChange } from "../lib/session";
import AuthShell from "./AuthShell";
import Message from "./Message";

/** Everything under /organiser needs an organiser or admin session. */
export default function OrganiserGuard({ children }) {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    const read = () => setUser(getSession()?.user || null);
    read();
    return onSessionChange(read);
  }, []);

  if (user === undefined) return null;
  if (!user) {
    return (
      <AuthShell>
        <Admin dashboard={false} onLogin={(u) => setUser(u)} />
      </AuthShell>
    );
  }
  if (user.role === "staff") {
    return (
      <Message title="Organisers only" text="Gate staff accounts do not manage events. Ask the platform admin to make you an organiser.">
        <Link href="/scan" className="btn-primary">Scan tickets</Link>
      </Message>
    );
  }
  return <>{children}</>;
}
