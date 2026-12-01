"use client";
import Image from "next/image";
import { useState } from "react";
import { MusicalNoteIcon } from "@heroicons/react/24/outline";

/** An event poster that fills its parent. Organisers paste any link, so a broken one gets a branded stand-in. */
export default function PosterImage({ src, className = "", ...props }) {
  const [failed, setFailed] = useState(null);
  if (!src || failed === src) {
    return (
      <div className={`absolute inset-0 flex items-center justify-center bg-gradient-to-br from-brand to-night ${className}`}>
        <MusicalNoteIcon className="w-1/5 max-w-24 text-gold/80" />
      </div>
    );
  }
  return <Image src={src} alt="" fill onError={() => setFailed(src)} className={`object-cover ${className}`} {...props} />;
}
