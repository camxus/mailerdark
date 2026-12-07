"use client";

import { useEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Thumbnail that only loads its iframe once it scrolls into view. Each preview
 * is a full server-rendered page, so mounting one per row up front made the
 * campaigns list fire dozens of requests at once.
 */
export function LazyPreview({ src, title }: { src: string; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "80px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="relative h-full w-full">
      {!loaded && <Skeleton className="absolute inset-0 rounded-none" />}
      {visible && (
        <iframe
          title={title}
          src={src}
          onLoad={() => setLoaded(true)}
          className="h-full w-full scale-50"
          style={{ transformOrigin: "top left", pointerEvents: "none" }}
        />
      )}
    </div>
  );
}
