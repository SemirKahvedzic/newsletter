"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Globe,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizeTypography } from "@/lib/text/typography";

type Image = { key: string; url: string };

function Lightbox({
  images,
  index,
  onIndexChange,
  onClose,
}: {
  images: Image[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
}) {
  const total = images.length;
  const safeIndex = Math.min(Math.max(index, 0), total - 1);
  const current = images[safeIndex];

  const goPrev = useCallback(() => {
    onIndexChange((safeIndex - 1 + total) % total);
  }, [safeIndex, total, onIndexChange]);
  const goNext = useCallback(() => {
    onIndexChange((safeIndex + 1) % total);
  }, [safeIndex, total, onIndexChange]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && total > 1) goPrev();
      else if (e.key === "ArrowRight" && total > 1) goNext();
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [goPrev, goNext, onClose, total]);

  if (!current) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
        aria-label="Close"
      >
        <X className="h-5 w-5" />
      </button>
      {total > 1 ? (
        <span className="absolute left-4 top-4 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white">
          {safeIndex + 1} / {total}
        </span>
      ) : null}
      {total > 1 ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          className="absolute left-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 md:left-6"
          aria-label="Previous image"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      ) : null}
      {total > 1 ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          className="absolute right-2 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 md:right-6"
          aria-label="Next image"
        >
          <ChevronRight className="h-6 w-6" />
        </button>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={current.url}
        alt=""
        className="max-h-[90vh] max-w-[90vw] object-contain"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}

type Props = {
  body: string;
  tags: string;
  images: Image[];
};

const BRAND_NAME = "Roarington";
const BRAND_HANDLE = "roarington";
const BRAND_TAGLINE = "Luxury automotive · Editorial";

const HANDLE_SPLIT_REGEX = /(@[A-Za-z0-9_.]+)/g;

// Matches full URLs (http/https) and bare "www." URLs in free text.
const URL_SPLIT_REGEX = /(https?:\/\/[^\s]+|www\.[^\s]+)/gi;

// Renders plain text with any embedded URLs turned into clickable links.
// Trailing punctuation (".", ",", ")", …) is kept out of the link target so
// sentences like "see https://x.com." don't swallow the period into the href.
function renderWithLinks(text: string, linkClassName: string) {
  if (!text) return null;
  const parts = text.split(URL_SPLIT_REGEX);
  return parts.map((part, i) => {
    if (!part) return null;
    if (!/^(https?:\/\/|www\.)/i.test(part)) {
      return <span key={i}>{part}</span>;
    }
    const trailingMatch = part.match(/[)\].,!?;:'"]+$/);
    const trailing = trailingMatch ? trailingMatch[0] : "";
    const url = trailing ? part.slice(0, -trailing.length) : part;
    const href = url.startsWith("http") ? url : `https://${url}`;
    return (
      <span key={i}>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={linkClassName}
        >
          {url}
        </a>
        {trailing}
      </span>
    );
  });
}

function renderWithMentions(text: string, className: string) {
  if (!text) return null;
  const parts = text.split(HANDLE_SPLIT_REGEX);
  return parts.map((part, i) =>
    part.startsWith("@") ? (
      <span key={i} className={className}>
        {part}
      </span>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

function Avatar({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const px = size === "lg" ? "h-12 w-12 text-base" : size === "sm" ? "h-7 w-7 text-[10px]" : "h-9 w-9 text-xs";
  return (
    <div
      className={cn(
        "shrink-0 rounded-full bg-gradient-to-br from-champagne to-amber-700 font-display font-semibold text-background",
        "grid place-items-center",
        px
      )}
    >
      R
    </div>
  );
}

function ImageTile({
  src,
  className,
  onClick,
  overlay,
}: {
  src: string;
  className?: string;
  onClick?: () => void;
  overlay?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("relative block h-full w-full bg-black", className)}
      aria-label="Open image"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />
      {overlay}
    </button>
  );
}

function ImagesGrid({
  images,
  platform,
  onImageClick,
}: {
  images: Image[];
  platform: "linkedin" | "instagram" | "facebook";
  onImageClick: (index: number) => void;
}) {
  if (images.length === 0) return null;
  const square = platform === "instagram";
  const aspect = square ? "aspect-square" : "aspect-[4/3]";

  if (images.length === 1) {
    return (
      <ImageTile
        src={images[0].url}
        className={cn("w-full", aspect)}
        onClick={() => onImageClick(0)}
      />
    );
  }

  if (images.length === 2) {
    return (
      <div className={cn("grid grid-cols-2 gap-0.5", aspect)}>
        {images.slice(0, 2).map((img, i) => (
          <ImageTile key={img.key} src={img.url} onClick={() => onImageClick(i)} />
        ))}
      </div>
    );
  }

  if (images.length === 3) {
    return (
      <div className={cn("grid grid-cols-2 gap-0.5", aspect)}>
        <ImageTile
          src={images[0].url}
          className="row-span-2"
          onClick={() => onImageClick(0)}
        />
        <ImageTile src={images[1].url} onClick={() => onImageClick(1)} />
        <ImageTile src={images[2].url} onClick={() => onImageClick(2)} />
      </div>
    );
  }

  const visible = images.slice(0, 4);
  const remaining = images.length - 4;
  return (
    <div className={cn("grid grid-cols-2 gap-0.5", aspect)}>
      {visible.map((img, i) => (
        <ImageTile
          key={img.key}
          src={img.url}
          onClick={() => onImageClick(i === 3 && remaining > 0 ? 4 : i)}
          overlay={
            i === 3 && remaining > 0 ? (
              <span className="absolute inset-0 grid place-items-center bg-black/55 text-2xl font-semibold text-white">
                +{remaining}
              </span>
            ) : null
          }
        />
      ))}
    </div>
  );
}

// ─── LinkedIn ─────────────────────────────────────────────────────────────

export function LinkedInPreview({ body, tags, images }: Props) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  return (
    <div className="overflow-hidden rounded-md border border-neutral-300 bg-white font-social text-neutral-900 shadow-sm">
      <div className="flex items-start gap-3 p-3">
        <Avatar size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{BRAND_NAME}</p>
          <p className="truncate text-xs text-neutral-600">{BRAND_TAGLINE}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-neutral-500">
            3h · <Globe className="h-3 w-3" />
          </p>
        </div>
        <MoreHorizontal className="h-4 w-4 text-neutral-500" />
      </div>
      <div className="px-3 pb-3 text-sm leading-snug">
        <p className="whitespace-pre-wrap break-words">
          {renderWithLinks(normalizeTypography(body), "text-[#0a66c2] hover:underline") || (
            <span className="italic text-neutral-400">Post body…</span>
          )}
        </p>
        {tags ? <p className="mt-2 break-words text-[#0a66c2]">{normalizeTypography(tags)}</p> : null}
      </div>
      <ImagesGrid images={images} platform="linkedin" onImageClick={setLightboxIndex} />
      {lightboxIndex !== null ? (
        <Lightbox
          images={images}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      ) : null}
      <div className="flex items-center justify-between border-t border-neutral-200 px-2 py-1 text-xs text-neutral-600">
        <div className="flex items-center gap-1">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[#0a66c2] text-[10px] text-white">
            <ThumbsUp className="h-2.5 w-2.5" />
          </span>
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[#df704d] text-[10px] text-white">
            <Heart className="h-2.5 w-2.5" />
          </span>
          <span className="ml-1">147</span>
        </div>
        <span>23 comments · 8 reposts</span>
      </div>
      <div className="grid grid-cols-4 border-t border-neutral-200 text-xs text-neutral-700">
        <ActionButton icon={<ThumbsUp className="h-4 w-4" />} label="Like" />
        <ActionButton icon={<MessageCircle className="h-4 w-4" />} label="Comment" />
        <ActionButton icon={<Repeat2 className="h-4 w-4" />} label="Repost" />
        <ActionButton icon={<Send className="h-4 w-4" />} label="Send" />
      </div>
    </div>
  );
}

// ─── Instagram ───────────────────────────────────────────────────────────

function InstagramCarousel({
  images,
  onImageClick,
}: {
  images: Image[];
  onImageClick: (index: number) => void;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (index > images.length - 1) setIndex(0);
  }, [images.length, index]);

  if (images.length === 0) {
    return (
      <div className="grid aspect-[4/5] w-full place-items-center bg-neutral-100 text-xs text-neutral-400">
        Image preview
      </div>
    );
  }

  const isMulti = images.length > 1;
  const safeIndex = Math.min(index, images.length - 1);
  const current = images[safeIndex];

  function prev() {
    setIndex((i) => (i - 1 + images.length) % images.length);
  }
  function next() {
    setIndex((i) => (i + 1) % images.length);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onImageClick(safeIndex)}
        className="block w-full"
        aria-label="Open image"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={current.url}
          alt=""
          className="aspect-[4/5] w-full bg-black object-cover"
          loading="lazy"
        />
      </button>
      {isMulti ? (
        <>
          <span className="absolute right-2 top-2 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white">
            {safeIndex + 1}/{images.length}
          </span>
          {safeIndex > 0 ? (
            <button
              type="button"
              onClick={prev}
              className="absolute left-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-neutral-900 shadow hover:bg-white [@media(hover:none)]:h-10 [@media(hover:none)]:w-10"
              aria-label="Previous image"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}
          {safeIndex < images.length - 1 ? (
            <button
              type="button"
              onClick={next}
              className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-neutral-900 shadow hover:bg-white [@media(hover:none)]:h-10 [@media(hover:none)]:w-10"
              aria-label="Next image"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : null}
          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
            {images.map((img, i) => (
              <button
                key={img.key}
                type="button"
                onClick={() => setIndex(i)}
                className="grid place-items-center p-1.5 [@media(hover:hover)]:p-0"
                aria-label={`Go to image ${i + 1}`}
              >
                <span
                  className={cn(
                    "block h-1.5 w-1.5 rounded-full transition-all",
                    i === safeIndex ? "bg-white" : "bg-white/55"
                  )}
                />
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function InstagramPreview({ body, tags, images }: Props) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  return (
    <div className="overflow-hidden rounded-md border border-neutral-300 bg-white font-social text-neutral-900 shadow-sm">
      <div className="flex items-center gap-2 px-3 py-2">
        <Avatar size="sm" />
        <span className="text-sm font-semibold">{BRAND_HANDLE}</span>
        <span className="text-neutral-400">·</span>
        <span className="text-xs text-neutral-500">20m</span>
        <MoreHorizontal className="ml-auto h-4 w-4 text-neutral-500" />
      </div>
      <InstagramCarousel images={images} onImageClick={setLightboxIndex} />
      {lightboxIndex !== null && images.length > 0 ? (
        <Lightbox
          images={images}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      ) : null}
      <div className="flex items-center gap-3 px-3 py-2">
        <Heart className="h-5 w-5" strokeWidth={1.8} />
        <MessageCircle className="h-5 w-5" strokeWidth={1.8} />
        <Send className="h-5 w-5" strokeWidth={1.8} />
        <Bookmark className="ml-auto h-5 w-5" strokeWidth={1.8} />
      </div>
      <div className="px-3 pb-3 text-sm leading-snug">
        <p className="font-semibold">2,184 likes</p>
        <p className="mt-1 whitespace-pre-wrap">
          <span className="font-semibold">{BRAND_HANDLE} </span>
          {body ? (
            renderWithMentions(normalizeTypography(body), "font-medium text-[#385898]")
          ) : (
            <span className="italic text-neutral-400">Caption…</span>
          )}
        </p>
        {tags ? <p className="mt-1 break-words text-sm text-[#385898]">{normalizeTypography(tags)}</p> : null}
        <p className="mt-2 text-xs uppercase tracking-wider text-neutral-500">View all 42 comments</p>
      </div>
    </div>
  );
}

// ─── Facebook ────────────────────────────────────────────────────────────

export function FacebookPreview({ body, tags, images }: Props) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  return (
    <div className="overflow-hidden rounded-md border border-neutral-300 bg-white font-social text-neutral-900 shadow-sm">
      <div className="flex items-start gap-2 p-3">
        <Avatar size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">{BRAND_NAME}</p>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-neutral-500">
            3h · <Globe className="h-3 w-3" />
          </p>
        </div>
        <MoreHorizontal className="h-4 w-4 text-neutral-500" />
      </div>
      <div className="px-3 pb-3 text-sm leading-snug">
        <p className="whitespace-pre-wrap break-words">
          {renderWithLinks(normalizeTypography(body), "text-[#1877f2] hover:underline") || (
            <span className="italic text-neutral-400">Post body…</span>
          )}
        </p>
        {tags ? <p className="mt-1 break-words text-[#1877f2]">{normalizeTypography(tags)}</p> : null}
      </div>
      <ImagesGrid images={images} platform="facebook" onImageClick={setLightboxIndex} />
      {lightboxIndex !== null ? (
        <Lightbox
          images={images}
          index={lightboxIndex}
          onIndexChange={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      ) : null}
      <div className="flex items-center justify-between border-t border-neutral-200 px-3 py-1.5 text-xs text-neutral-600">
        <div className="flex items-center gap-1">
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[#1877f2] text-[10px] text-white">
            <ThumbsUp className="h-2.5 w-2.5" />
          </span>
          <span className="grid h-4 w-4 place-items-center rounded-full bg-[#df704d] text-[10px] text-white">
            <Heart className="h-2.5 w-2.5" />
          </span>
          <span className="ml-1">312</span>
        </div>
        <span>54 comments · 12 shares</span>
      </div>
      <div className="grid grid-cols-3 border-t border-neutral-200 text-xs text-neutral-700">
        <ActionButton icon={<ThumbsUp className="h-4 w-4" />} label="Like" />
        <ActionButton icon={<MessageCircle className="h-4 w-4" />} label="Comment" />
        <ActionButton icon={<Share2 className="h-4 w-4" />} label="Share" />
      </div>
    </div>
  );
}

function ActionButton({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      className="flex items-center justify-center gap-1.5 py-2 font-medium text-neutral-600 hover:bg-neutral-100"
      tabIndex={-1}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
