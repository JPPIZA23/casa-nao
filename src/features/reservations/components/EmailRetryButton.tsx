"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { AdminActionResult } from "../action-result";

export function EmailRetryButton({ action }: { action: () => Promise<AdminActionResult> }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const res = await action();
          if (res.ok) toast.success("Correo reenviado a la cola.");
          else toast.error(res.error);
        })
      }
      className="rounded-full border border-line px-3 py-1 tracking-label text-[10px] disabled:opacity-40"
    >
      {pending ? "Reintentando…" : "Reintentar"}
    </button>
  );
}
