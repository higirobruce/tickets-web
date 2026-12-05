"use client";
import AuthImage from "./AuthImage";
import { orgName, zonesShown } from "../lib/badges";
import { useT } from "../lib/i18n/client";

const HEX = "polygon(50% 0%, 93.3% 25%, 93.3% 75%, 50% 100%, 6.7% 75%, 6.7% 25%)";
const U = 4; // pixels to the millimetre: the card is 54 × 85.6 mm

/**
 * The badge as it will print, for looking at on screen. The PDF is the one to print; this follows its layout.
 */
export default function BadgeCard({ badge, event, qr, day, photoPath }) {
  const t = useT();
  const role = t(badge.roleLabel);
  const mm = (v) => v * U;
  const initials = badge.fullName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div role="img" aria-label={t("Badge of {name}, {role}", { name: badge.fullName, role })} className="relative mx-auto overflow-hidden rounded-[10px] shadow-md ring-1 ring-black/10 select-none" style={{ width: mm(54), height: mm(85.6), background: "#F4F1FA", fontFamily: "var(--font-display, Poppins, sans-serif)" }}>
      <div className="absolute inset-x-0 top-0" style={{ height: mm(25), background: "#2D0A3F" }} />
      <div className="absolute left-1/2 -translate-x-1/2 rounded-full" style={{ top: mm(3), width: mm(12), height: mm(2.2), background: "#F4F1FA" }} />
      <div className="absolute flex items-center rounded-[3px]" style={{ left: mm(4), top: mm(7.6), height: mm(4.8), padding: `0 ${mm(0.7)}px`, background: "#6B1B6B", fontSize: 8, fontWeight: 700, color: "#fff" }}>
        <span className="rounded-[2px] px-1" style={{ background: "#F5A623", color: "#2D0A3F" }}>Tik</span>
        <span className="pl-0.5 pr-1">Eventz</span>
      </div>
      <div className="absolute rounded-full text-center font-bold" style={{ right: mm(4), top: mm(7.6), height: mm(4.8), lineHeight: `${mm(4.8)}px`, padding: `0 ${mm(2)}px`, background: "#F5A623", color: "#2D0A3F", fontSize: 7 }}>{day}</div>
      <div className="absolute truncate font-bold text-white" style={{ left: mm(4), right: mm(4), top: mm(13.6), fontSize: 14 }}>{event.title}</div>
      <div className="absolute truncate" style={{ left: mm(4), right: mm(4), top: mm(20), fontSize: 7.5, color: "#CDB8E0" }}>{event.location}</div>

      <div className="absolute" style={{ left: mm(4.5), top: mm(27), width: mm(22), height: mm(22), background: badge.color, clipPath: HEX }} />
      <div className="absolute grid place-items-center overflow-hidden" style={{ left: mm(4.5) + mm(1.1), top: mm(27) + mm(1.1), width: mm(22) - mm(2.2), height: mm(22) - mm(2.2), background: "#E5E0F0", clipPath: HEX, color: "#7A6B8C", fontSize: 11, fontWeight: 600 }}>
        <AuthImage path={photoPath} alt="" className="size-full object-cover" fallback={<span>{badge.hasPhoto ? "" : t("PHOTO")}</span>} />
      </div>

      <div className="absolute rounded-[6px] bg-white ring-1" style={{ left: mm(32.5), top: mm(26.5), width: mm(17.5), height: mm(17.5), "--tw-ring-color": "#E3DCEE" }}>
        {qr && <img src={qr} alt="" className="size-full p-[5px]" />}
      </div>
      <div className="absolute text-center font-bold" style={{ left: mm(32.5), width: mm(17.5), top: mm(45), fontSize: 5, color: "#7A6B8C", letterSpacing: 0.4 }}>{t("SCAN TO VERIFY")}</div>

      <div className="absolute flex items-center justify-center text-center font-bold leading-tight" style={{ left: mm(3), width: mm(48), top: mm(49.5), height: mm(9), color: "#2D0A3F", fontSize: badge.fullName.length > 24 ? 11 : 15 }}>
        <span className="line-clamp-2">{badge.fullName}</span>
      </div>
      <div className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white ring-1" style={{ top: mm(59.4), height: mm(5), padding: `0 ${mm(2)}px`, maxWidth: mm(46), "--tw-ring-color": "#E3DCEE", fontSize: 7.5, fontWeight: 600, color: "#2D0A3F" }}>
        <span className="size-1.5 shrink-0 rounded-full" style={{ background: "#6B1B6B" }} />
        <span className="truncate">{orgName(badge.organisation, t)}</span>
      </div>
      <div className="absolute text-center" style={{ left: mm(3), width: mm(48), top: mm(66.4), fontSize: 6.5, color: "#7A6B8C" }}>{t("Access: {zones}", { zones: zonesShown(badge.zones, t) || t("none") })}</div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-center" style={{ height: mm(13.6), background: badge.color, color: badge.ink }}>
        <div className="font-bold uppercase tracking-wide" style={{ fontSize: role.length > 12 ? 13 : 17 }}>{role}</div>
        <div className="font-semibold opacity-85" style={{ fontSize: 7 }}>ID {badge.staffId}</div>
      </div>
    </div>
  );
}

/** A role as a coloured pill. */
export function RoleChip({ badge }) {
  const t = useT();
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap" style={{ background: badge.color, color: badge.ink }}>
      {t(badge.roleLabel)}
    </span>
  );
}
