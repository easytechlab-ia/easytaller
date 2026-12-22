// Panel side of the payment, on the order page: paid or not, how and when.
// Works with the Facturación module switched off.

import { Check, Clock } from "lucide-react";
import { DataCard } from "@/components/base/DataCard";
import { PAYMENT_METHOD_LABELS } from "@/lib/invoices";
import { amountDue, isPaid, paidOnline } from "@/lib/payments";
import { formatCurrencyCents, formatDateTime } from "@/lib/format";
import type { Tenant, WorkOrder } from "@/types";

const SHOWN = new Set(["aprobado", "en_reparacion", "listo", "entregado"]);

export function PaymentCard({ order, tenant }: { order: WorkOrder; tenant: Tenant }) {
  const total = amountDue(tenant, order);
  if (total <= 0 || !SHOWN.has(order.status)) return null;
  const money = formatCurrencyCents(total, tenant.currency);

  if (isPaid(order)) {
    return (
      <DataCard title="Cobro">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)]">
            <Check strokeWidth={2.5} className="h-3.5 w-3.5" />
          </span>
          Cobrado · {money}
        </p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          {paidOnline(order) ? "Pagado online por el cliente" : "Pagado en el taller"}
          {order.paymentMethod ? ` · ${PAYMENT_METHOD_LABELS[order.paymentMethod]}` : ""}
          {order.paidAt ? ` · ${formatDateTime(order.paidAt)}` : ""}
        </p>
      </DataCard>
    );
  }

  return (
    <DataCard title="Cobro">
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Clock strokeWidth={1.75} className="h-4 w-4 text-[var(--warning)]" />
        Pendiente · {money}
      </p>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {order.status === "listo"
          ? "El cliente puede pagarlo ya desde su enlace de seguimiento, con tarjeta o Bizum."
          : "Cuando el coche esté listo, el cliente podrá pagarlo desde su enlace de seguimiento."}
      </p>
    </DataCard>
  );
}
