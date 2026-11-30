"use client";

import { useEffect, useRef, useState } from "react";

const GRADIENTS = [
  "from-emerald-600 to-teal-700",
  "from-teal-600 to-cyan-700",
  "from-emerald-700 to-green-800",
  "from-cyan-600 to-emerald-700",
  "from-slate-700 to-emerald-800",
];

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function pickGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return GRADIENTS[hash % GRADIENTS.length];
}

export default function TutorAvatar({
  src,
  name,
  className = "w-16 h-16 rounded-2xl border-2 border-slate-100 shadow-sm",
  textClassName = "text-lg",
}: {
  src?: string | null;
  name: string;
  className?: string;
  textClassName?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const normalizedSrc = src?.trim() || "";
  const showImage = Boolean(normalizedSrc) && failedSrc !== normalizedSrc;

  // Catch images that already failed to load during SSR before React hydrated.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0 && normalizedSrc) {
      setFailedSrc(normalizedSrc);
    }
  }, [normalizedSrc]);

  if (!showImage) {
    return (
      <div
        role="img"
        aria-label={name}
        className={`bg-gradient-to-br ${pickGradient(name)} text-white font-bold flex items-center justify-center select-none ${className}`}
      >
        <span className={textClassName}>{getInitials(name)}</span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imgRef}
      src={normalizedSrc}
      alt={name}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(normalizedSrc)}
      className={`object-cover ${className}`}
    />
  );
}
