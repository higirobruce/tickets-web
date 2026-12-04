"use client";
import AuthImage from "../AuthImage";

const initials = (name) => name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();

/** The person's photo in a circle, or their initials when there is none. A new `look` fetches the photo again. */
export default function BadgeFace({ badge, look = 0 }) {
  return (
    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-mist text-xs font-semibold text-ink-soft">
      <AuthImage path={badge.hasPhoto ? `/badges/${badge._id}/photo?v=${badge.reissuedAt || badge.createdAt}-${look}` : null} alt="" className="size-full object-cover" fallback={<span aria-hidden="true">{initials(badge.fullName)}</span>} />
    </span>
  );
}
