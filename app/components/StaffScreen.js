"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getSession, onSessionChange } from "../lib/session";

/** The screens people work in once signed in. Everything else is the public site. */
const WORK = /^\/(organiser|agent|scan|profile|admin\/(platform|payments|merchants))(\/|$)/;

/**
 * Marks a signed-in work screen. The stylesheet gives marked screens their own design (colours, type,
 * width, no public footer) and leaves the public site as it is.
 */
export default function StaffScreen() {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    const read = () => setSignedIn(Boolean(getSession()?.user));
    read();
    return onSessionChange(read);
  }, []);

  return signedIn && WORK.test(pathname) ? <span className="staff-screen" hidden /> : null;
}
