/** The wordmark, set like the parent company's: a plum box with the first part picked out in amber. */
export default function Logo({ className = "" }) {
  return (
    <span className={`inline-flex items-center rounded-[4px] bg-logo px-2.5 py-1.5 font-display font-semibold text-lg leading-none ${className}`}>
      <span className="rounded-[2px] bg-gold px-1 py-0.5 text-logo">Tik</span>
      <span className="pl-0.5 text-white">Eventz</span>
    </span>
  );
}
