"use client";

import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/zwa/utils";

type BrandLogoProps = {
  className?: string;
  imageClassName?: string;
  loading?: "eager" | "lazy";
};

export function BrandLogo({
  className,
  imageClassName,
  loading = "eager",
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        className={cn(
          "inline-flex items-center font-heading text-xl font-bold tracking-tight",
          className,
        )}
      >
        <span className="text-neon">3</span>
        <span className="text-ink">zwa</span>
      </span>
    );
  }

  return (
    <Image
      src="/zwa-logo.png"
      alt="3zwa"
      width={160}
      height={48}
      className={cn("h-9 w-auto md:h-10", imageClassName)}
      loading={loading}
      onError={() => setFailed(true)}
    />
  );
}
