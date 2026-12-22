// Customer side of the online payment, on the repair page (/c/:code). When the
// car is ready, the customer pays from their phone (card or Bizum) and picks it
// up without waiting at the counter. Demo: the payment is simulated and the
// screen says so; nothing is charged.

import { useState } from "react";
import { Check, CreditCard, Loader2, Lock, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { customersRepo } from "@/lib/db";
import { PAYMENT_METHOD_LABELS } from "@/lib/invoices";
import { amountDue, canPayOnline, isPaid, paidOnline, payOnline } from "@/lib/payments";
import { formatCurrencyCents, formatDateTime } from "@/lib/format";
import type { Tenant, WorkOrder } from "@/types";
import { toast } from "sonner";

type Method = "tarjeta" | "bizum";

export function PayOnline({
  order,
  tenant,
  onChanged,
}: {
  order: WorkOrder;
  tenant: Tenant;
  onChanged: () => void;
}) {
  const [method, setMethod] = useState<Method | null>(null);
  const [step, setStep] = useState<"form" | "paying" | "done">("form");

  const total = amountDue(tenant, order);
  const money = (n: number) => formatCurrencyCents(n, tenant.currency);

  // Already paid: a small receipt instead of the buttons.
  if (isPaid(order) && (order.status === "listo" || paidOnline(order))) {
    return (
      <section className="rounded-xl border border-border bg-card p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]">
            <Check strokeWidth={2.5} className="h-3.5 w-3.5" />
          </span>
          Pagado · {money(total)}
        </p>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {order.paymentMethod ? PAYMENT_METHOD_LABELS[order.paymentMethod] : ""}
          {order.paidAt ? ` · ${formatDateTime(order.paidAt)}` : ""}
          {order.status === "listo" ? ". Ya puedes pasar a recoger tu coche." : ""}
        </p>
      </section>
    );
  }

  if (!canPayOnline(tenant, order)) return null;

  const customer = customersRepo.getById(tenant.id, order.customerId);

  const open = (m: Method) => {
    setMethod(m);
    setStep("form");
  };

  const pay = () => {
    if (!method) return;
    setStep("paying");
    window.setTimeout(() => {
      payOnline(tenant, order, method);
      setStep("done");
    }, 1400);
  };

  const close = () => {
    const finished = step === "done";
    setMethod(null);
    setStep("form");
    if (finished) {
      toast.success("Pago completado. ¡Te esperamos!");
      onChanged();
    }
  };

  return (
    <section className="rounded-xl border-2 border-primary/30 bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">Paga ahora y recoge sin esperas</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Paga desde el móvil y, cuando vengas, solo tienes que recoger las llaves.
      </p>
      <div className="mt-4 flex items-baseline justify-between border-t border-border pt-3">
        <span className="text-sm text-muted-foreground">Total a pagar (IVA incluido)</span>
        <span className="font-display text-2xl font-bold tabular-nums text-foreground">
          {money(total)}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button className="h-12 text-base" onClick={() => open("tarjeta")}>
          <CreditCard strokeWidth={1.75} />
          Tarjeta
        </Button>
        <Button variant="outline" className="h-12 text-base" onClick={() => open("bizum")}>
          <Smartphone strokeWidth={1.75} />
          Bizum
        </Button>
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Lock strokeWidth={1.75} className="h-3.5 w-3.5" />
        Pago seguro. Si lo prefieres, también puedes pagar en el taller.
      </p>

      <Dialog open={!!method} onOpenChange={(o) => !o && step !== "paying" && close()}>
        <DialogContent className="max-w-sm">
          {step === "done" ? (
            <div className="py-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]">
                <Check strokeWidth={2.5} className="h-7 w-7" />
              </div>
              <h3 className="mt-4 font-display text-2xl font-bold text-foreground">Pago completado</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                {money(total)} pagados con {method ? PAYMENT_METHOD_LABELS[method].toLowerCase() : ""}.
                Hemos avisado a {tenant.name}: tu coche te espera.
              </p>
              <Button className="mt-5 h-11 w-full" onClick={close}>
                Cerrar
              </Button>
            </div>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Pagar {money(total)}</DialogTitle>
                <DialogDescription>
                  {tenant.name} · {method === "bizum" ? "Bizum" : "Tarjeta"}
                </DialogDescription>
              </DialogHeader>

              {method === "tarjeta" ? (
                <div className="space-y-3">
                  <FakeField label="Número de tarjeta" value="4242 4242 4242 4242" />
                  <div className="grid grid-cols-2 gap-3">
                    <FakeField label="Caducidad" value="12/29" />
                    <FakeField label="CVC" value="•••" />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <FakeField label="Teléfono" value={customer?.phone ?? "600 000 000"} />
                  <p className="text-sm text-muted-foreground">
                    Te llegará el aviso de Bizum en tu banco para confirmar el pago.
                  </p>
                </div>
              )}

              <p className="rounded-lg bg-background-subtle px-3 py-2 text-xs text-muted-foreground">
                Pago de demostración: no se cobra nada.
              </p>

              <Button className="h-12 w-full text-base" onClick={pay} disabled={step === "paying"}>
                {step === "paying" ? (
                  <>
                    <Loader2 strokeWidth={1.75} className="animate-spin" />
                    Procesando el pago…
                  </>
                ) : (
                  <>Pagar {money(total)}</>
                )}
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Read-only box that looks like a filled-in field (demo values). */
function FakeField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex h-11 items-center rounded-md border border-border bg-background px-3 font-mono text-sm text-foreground">
        {value}
      </div>
    </div>
  );
}
