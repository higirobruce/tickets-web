"use client";
import { useEffect, useState } from "react";
import { getSession, onSessionChange } from "../lib/session";

/** The logged-in account: undefined until the browser has been read, null when nobody is logged in. */
export default function useUser() {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    const read = () => setUser(getSession()?.user || null);
    read();
    return onSessionChange(read);
  }, []);
  return user;
}
