"use client";

import { useId, useState } from "react";
import {
  previewContent,
  shouldCollapseContent,
  splitPostContent,
} from "@/features/feed/rules";
import { cn } from "@/lib/utils";

/**
 * Renders post text safely.
 *
 * The content is *never* interpreted as HTML: it is split into plain-text and
 * `https://` segments and rendered as React elements, so a post cannot inject
 * markup and a link cannot become a `javascript:` URL. Collapsing long posts is
 * a real `<button>` with `aria-expanded`, so the state is announced rather than
 * merely animated.
 */
export function PostContent({
  content,
  collapsible = true,
  className,
}: {
  content: string;
  collapsible?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const bodyId = useId();
  const canCollapse = collapsible && shouldCollapseContent(content);
  const visible = canCollapse && !expanded ? previewContent(content) : content;
  const segments = splitPostContent(visible);

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <p
        id={bodyId}
        className="whitespace-pre-line text-[15px] leading-relaxed break-words [overflow-wrap:anywhere] text-slate-700"
      >
        {segments.map((segment, index) =>
          segment.type === "link" ? (
            <a
              key={`link-${index}`}
              href={segment.value}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="font-medium text-brand-800 underline"
            >
              {segment.value}
            </a>
          ) : (
            <span key={`text-${index}`}>{segment.value}</span>
          ),
        )}
      </p>

      {canCollapse ? (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={bodyId}
          className="w-fit rounded text-sm font-medium text-brand-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      ) : null}
    </div>
  );
}
