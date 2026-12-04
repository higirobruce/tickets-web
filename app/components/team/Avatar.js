import { initials } from "@/app/lib/account";

/** A person's initials in a circle, greyed when the account is off. */
export default function Avatar({ member }) {
  const off = member.status === "deactivated";
  return (
    <span aria-hidden="true" className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${off ? "bg-mist text-muted" : "bg-brand-soft text-brand"}`}>
      {initials(member)}
    </span>
  );
}
