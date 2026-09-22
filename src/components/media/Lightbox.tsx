"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useRef, useState } from "react";

type Item = { src: string; alt: string; width: number; height: number };
type Group = { title: string; items: Item[] };

/**
 * Grouped thumbnail grid plus a modal viewer. The full image is requested
 * only when opened. Focus is trapped in the dialog and restored on close.
 */
export function Lightbox({ groups }: { groups: Group[] }) {
  const items = groups.flatMap((g) => g.items);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const titleId = useId();

  const close = useCallback(() => setOpenIndex(null), []);
  const prev = useCallback(
    () => setOpenIndex((i) => (i === null ? null : (i - 1 + items.length) % items.length)),
    [items.length],
  );
  const next = useCallback(
    () => setOpenIndex((i) => (i === null ? null : (i + 1) % items.length)),
    [items.length],
  );

  const isOpen = openIndex !== null;

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLElement>("[data-autofocus]")?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "Tab" && dialog) {
        const focusables = dialog.querySelectorAll<HTMLElement>("button");
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const opener = openerRef.current;
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, [isOpen, close, prev, next]);

  const open = (index: number, el: HTMLElement) => {
    openerRef.current = el;
    setOpenIndex(index);
  };

  const current = openIndex !== null ? items[openIndex] : null;
  let offset = 0;

  return (
    <>
      <div className="space-y-12">
        {groups.map((group) => {
          const start = offset;
          offset += group.items.length;
          return (
            <section key={group.title}>
              <h2 className="font-display text-2xl mb-4">{group.title}</h2>
              <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {group.items.map((it, i) => (
                  <li key={it.src} className="relative aspect-[4/5] overflow-hidden rounded-md">
                    <button
                      type="button"
                      onClick={(e) => open(start + i, e.currentTarget)}
                      className="block w-full h-full group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
                      aria-label={`Ampliar: ${it.alt}`}
                    >
                      <Image
                        src={it.src}
                        alt=""
                        fill
                        sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 48vw"
                        quality={60}
                        className="object-cover transition-transform duration-700 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      {current ? (
        <div
          ref={dialogRef}
          className="fixed inset-0 z-[100] bg-ink/95 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onClick={close}
        >
          <button
            type="button"
            data-autofocus
            onClick={close}
            className="absolute top-4 right-4 min-h-11 px-3 text-bg tracking-label text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
          >
            Cerrar ✕
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            className="absolute left-2 md:left-4 top-1/2 -translate-y-1/2 h-11 w-11 text-bg text-3xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
            aria-label="Imagen anterior"
          >
            ‹
          </button>
          <figure
            className="relative w-full max-w-5xl h-[75svh]"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              key={current.src}
              src={current.src}
              alt={current.alt}
              fill
              sizes="(min-width: 1024px) 1024px, 100vw"
              quality={75}
              className="object-contain"
            />
          </figure>
          <p id={titleId} className="mt-3 text-bg/80 text-sm text-center" aria-live="polite">
            {current.alt} · {openIndex! + 1} de {items.length}
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            className="absolute right-2 md:right-4 top-1/2 -translate-y-1/2 h-11 w-11 text-bg text-3xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-bg"
            aria-label="Imagen siguiente"
          >
            ›
          </button>
        </div>
      ) : null}
    </>
  );
}
