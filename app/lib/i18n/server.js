import { cookies } from "next/headers";
import { LANG_COOKIE } from "./language";
import { translator } from "./core";

/** The translator for server components and page titles. */
export async function getT() {
  const store = await cookies();
  return translator(store.get(LANG_COOKIE)?.value);
}
