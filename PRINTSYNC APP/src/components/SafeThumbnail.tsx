import React, { useState, useEffect, useRef } from "react";
import { renderPdfFileToDataUrl, renderPdfUrlToDataUrl } from "../utils/pdfRenderer";

interface SafeThumbnailProps {
  src?: string;
  fileName?: string;
  file?: File | null;
  className?: string;
  imgClassName?: string;
  fallbackText?: string;
  onClick?: (e: React.MouseEvent) => void;
  alt?: string;
  showPdfBadge?: boolean;
}

const isPdf = (url?: string, fileName?: string, file?: File | null): boolean => {
  if (file && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"))) {
    return true;
  }
  if (fileName && fileName.toLowerCase().endsWith(".pdf")) {
    return true;
  }
  if (url) {
    const clean = url.split("?")[0].toLowerCase();
    if (clean.endsWith(".pdf") || url.startsWith("data:application/pdf")) {
      return true;
    }
  }
  return false;
};

export default function SafeThumbnail({
  src,
  fileName,
  file,
  className = "w-full h-full rounded",
  imgClassName = "w-full h-full object-cover rounded",
  fallbackText = "IMG",
  onClick,
  alt = "preview",
  showPdfBadge = true,
}: SafeThumbnailProps) {
  const [renderedSrc, setRenderedSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [isInView, setIsInView] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isAssetPdf = isPdf(src, fileName, file);

  // Lazy load using IntersectionObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el) {
      setIsInView(true);
      return;
    }

    if (!window.IntersectionObserver) {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "150px" } // trigger load slightly before it scrolls in
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!isInView) return;

    let active = true;

    if (!isAssetPdf) {
      setRenderedSrc(src || null);
      setLoading(false);
      setError(false);
      return;
    }

    const loadPdfThumbnail = async () => {
      setLoading(true);
      setError(false);
      try {
        let dataUrl = "";
        if (file) {
          dataUrl = await renderPdfFileToDataUrl(file);
        } else if (src) {
          // If src is already a base64 from a previous render
          if (src.startsWith("data:image/")) {
            dataUrl = src;
          } else {
            dataUrl = await renderPdfUrlToDataUrl(src);
          }
        }

        if (active) {
          if (dataUrl) {
            setRenderedSrc(dataUrl);
            setError(false);
          } else {
            setError(true);
          }
        }
      } catch (err) {
        console.error("Error generating PDF thumbnail:", err);
        if (active) {
          setError(true);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadPdfThumbnail();

    return () => {
      active = false;
    };
  }, [src, fileName, file, isAssetPdf, isInView]);

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement, Event>) => {
    (e.target as HTMLImageElement).src = `https://placehold.co/150x150/131a30/7c4dff?text=${fallbackText}`;
  };

  if (!isInView) {
    return (
      <div
        ref={containerRef}
        className={`bg-slate-900/40 animate-pulse flex items-center justify-center border border-white/5 ${className}`}
      />
    );
  }

  if (isAssetPdf) {
    return (
      <div
        ref={containerRef}
        className={`relative overflow-hidden flex items-center justify-center bg-zinc-950 border border-red-500/15 ${className}`}
        onClick={onClick}
        style={{ cursor: onClick ? "pointer" : "default" }}
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center w-full h-full p-1 animate-pulse">
            <svg className="animate-spin h-3.5 w-3.5 text-rose-500 mb-0.5" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
            <span className="text-[7px] font-bold text-rose-400 uppercase tracking-widest leading-none">RENDERING</span>
          </div>
        ) : error || !renderedSrc ? (
          // Falling back to custom styled elegant vector warning card
          <div className="flex flex-col items-center justify-center w-full h-full text-center p-1 bg-[#200A10] border border-red-500/20 text-red-400">
            <svg className="w-4 h-4 text-rose-500 stroke-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <span className="text-[6.5px] font-black tracking-tighter mt-0.5 leading-none">PDF REQ</span>
          </div>
        ) : (
          <img
            src={renderedSrc}
            referrerPolicy="no-referrer"
            className={imgClassName}
            alt={alt}
            onError={handleImageError}
            decoding="async"
            loading="lazy"
          />
        )}

        {/* Floating miniature red badge for visual PDF signaling */}
        {showPdfBadge && (
          <div className="absolute top-0.5 right-0.5 bg-rose-600 border border-rose-500 text-white font-mono font-black text-[6px] md:text-[7.5px] px-1 rounded shadow select-none leading-none z-[2]">
            PDF
          </div>
        )}
      </div>
    );
  }

  // Normal image path
  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden ${className}`}
      onClick={onClick}
      style={{ cursor: onClick ? "pointer" : "default" }}
    >
      <img
        src={src || undefined}
        referrerPolicy="no-referrer"
        className={imgClassName}
        alt={alt}
        onError={handleImageError}
        decoding="async"
        loading="lazy"
      />
    </div>
  );
}
