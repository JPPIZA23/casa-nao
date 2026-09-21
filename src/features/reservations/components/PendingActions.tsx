"use client";

import { useState, useTransition } from "react";
import { ActionPopup } from "./ActionPopup";
import { GENERIC_ADMIN_ERROR, type AdminActionResult } from "../action-result";

type Props = {
  confirmAction: () => Promise<AdminActionResult>;
  rejectAction: () => Promise<AdminActionResult>;
};

export function PendingActions({ confirmAction, rejectAction }: Props) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const run = (action: () => Promise<AdminActionResult>) => {
    startTransition(async () => {
      try {
        const res = await action();
        if (!res.ok) {
          setErrorMessage(res.error);
          return;
        }
      } catch (e) {
        setErrorMessage(toUserMessage(e));
      }
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirmOpen(true)}
          className="w-full sm:w-auto rounded-full bg-teal text-white tracking-label text-[11px] px-5 py-2 hover:bg-deep-ocean transition disabled:opacity-40"
        >
          {pending ? "Procesando…" : "Confirmar (depósito recibido)"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => setRejectOpen(true)}
          className="w-full sm:w-auto rounded-full bg-rose/70 text-ink tracking-label text-[11px] px-5 py-2 hover:bg-rose transition disabled:opacity-40"
        >
          {pending ? "Procesando…" : "Rechazar"}
        </button>
      </div>

      <ActionPopup
        open={confirmOpen}
        title="Confirmar reserva"
        description="Confirma solo después de verificar el depósito acordado. Se bloquearán sus fechas en el calendario y se enviará la confirmación al huésped."
        confirmLabel={pending ? "Confirmando…" : "Sí, confirmar"}
        cancelLabel="Volver"
        tone="teal"
        pending={pending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          run(confirmAction);
        }}
      />
      <ActionPopup
        open={rejectOpen}
        title="Rechazar solicitud"
        description="La solicitud pasará a estado rechazada y no bloqueará fechas."
        confirmLabel={pending ? "Procesando…" : "Sí, rechazar"}
        cancelLabel="Volver"
        tone="danger"
        pending={pending}
        onClose={() => setRejectOpen(false)}
        onConfirm={() => {
          setRejectOpen(false);
          run(rejectAction);
        }}
      />
      <ActionPopup
        open={Boolean(errorMessage)}
        title="No se pudo completar"
        description={errorMessage ?? ""}
        confirmLabel="Entendido"
        tone="default"
        onClose={() => setErrorMessage(null)}
        onConfirm={() => setErrorMessage(null)}
      />
    </div>
  );
}

function toUserMessage(error: unknown) {
  console.error(error);
  return GENERIC_ADMIN_ERROR;
}
