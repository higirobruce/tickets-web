import { redirect } from "next/navigation";

/**
 * The short link in the ticket SMS: tikeventz.com/t/CODE opens that ticket, with its QR code.
 * Each ticket's link carries its own code, so no two buyers share one.
 */
export default async function ShortTicketLink({ params }) {
  const { code } = await params;
  redirect(`/tickets/${encodeURIComponent(code)}?showOnly=1`);
}
