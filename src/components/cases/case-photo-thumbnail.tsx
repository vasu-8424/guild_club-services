"use client";

import React, { useState } from "react";
import { ExternalLink, ImageOff } from "lucide-react";

interface CasePhotoThumbnailProps {
  src: string;
  alt: string;
  sizeClass?: string;
}

export function CasePhotoThumbnail({
  src,
  alt,
  sizeClass = "w-20 h-20",
}: CasePhotoThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={`${sizeClass} border border-stone-200 bg-stone-50 flex flex-col items-center justify-center text-stone-400 p-1.5 text-center rounded-none`}
        title="Photo unavailable"
      >
        <ImageOff className="w-4 h-4 mb-1 shrink-0" />
        <span className="text-[9px] leading-tight">Unavailable</span>
      </div>
    );
  }

  return (
    <a
      href={src}
      target="_blank"
      rel="noopener noreferrer"
      className={`${sizeClass} border border-stone-300 bg-stone-100 overflow-hidden group relative block aspect-square rounded-none`}
      title="View full photo"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setHasError(true)}
        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
      />
      <div className="absolute inset-0 bg-stone-900/30 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
        <ExternalLink className="w-4 h-4" />
      </div>
    </a>
  );
}
