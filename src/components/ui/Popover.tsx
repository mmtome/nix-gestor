"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** Dropdown ancorado, com fechamento por clique fora e Esc. */
export function Popover({
  trigger,
  children,
  align = "left",
  width = "w-64",
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  children: (props: { close: () => void }) => React.ReactNode;
  align?: "left" | "right";
  width?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const caixa = useRef<HTMLDivElement>(null);

  // Em tela estreita, o menu não pode sair pela borda: desliza para dentro.
  useLayoutEffect(() => {
    const el = caixa.current;
    if (!open || !el) return;
    el.style.transform = "";
    const r = el.getBoundingClientRect();
    const margem = 8;
    const largura = window.innerWidth;
    let dx = 0;
    if (r.right > largura - margem) dx = largura - margem - r.right;
    if (r.left + dx < margem) dx = margem - r.left;
    if (dx) el.style.transform = `translateX(${Math.round(dx)}px)`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      {trigger({ open, toggle: () => setOpen((v) => !v) })}
      {open && (
        <div
          ref={caixa}
          className={`card absolute z-40 mt-1 ${width} max-w-[calc(100vw-1rem)] ${
            align === "right" ? "right-0" : "left-0"
          } overflow-hidden shadow-2xl animate-fade`}
        >
          {children({ close: () => setOpen(false) })}
        </div>
      )}
    </div>
  );
}
