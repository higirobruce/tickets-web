"use client";
import Image from "next/image";
import { useState } from "react";
import { MusicalNoteIcon } from "@heroicons/react/24/outline";

/** A soft, darkened copy of a poster to sit behind it. The parent must clip its overflow. */
export function PosterBackdrop({ src, sizes, className = "" }) {
  const [failed, setFailed] = useState(null);
  if (failed === src) return null;
  return <Image src={src} alt="" aria-hidden="true" fill sizes={sizes} onError={() => setFailed(src)} className={`object-cover scale-110 blur-xl brightness-75 ${className}`} />;
}

/**
 * A whole poster inside its parent, whatever its shape, with a blurred copy filling what is left
 * (`backdrop={false}` when the parent draws its own). Organisers may also paste links, so a broken
 * picture gets a branded stand-in.
 */
export default function PosterImage({ src, alt = "", sizes, priority, backdrop = true, className = "" }) {
  const [failed, setFailed] = useState(null);
  if (!src || failed === src) {
    return (
      <div className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br from-brand to-night ${className}`}>
        <MusicalNoteIcon className="w-1/5 max-w-24 text-gold/80" />
      </div>
    );
  }
  return (
    <>
      {/* The same sizes as the poster, so the browser downloads one picture for both. */}
      {backdrop && <PosterBackdrop src={src} sizes={sizes} className={className} />}
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} onError={() => setFailed(src)} className={`object-contain ${className}`} />
    </>
  );
}
