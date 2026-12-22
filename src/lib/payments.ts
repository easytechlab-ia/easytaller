// Online payment of a repair from the customer's tracking page (/c/:code).
// Demo: nothing is charged and no payment provider is called. Paying marks the
// job as paid (method + date), updates its billing record if there is one and
// tells the shop with a notification, exactly as a real payment would.

import type { PaymentMethod, Tenant, WorkOrder } from "@/types";
import { vehiclesRepo, workOrdersRepo } from "@/lib/db";
import { chosenLines, quoteBreakdown } from "@/lib/quotes";
import { PAYMENT_METHOD_LABELS, getInvoiceByWorkOrderId, updateBilling } from "@/lib/invoices";
import { notify } from "@/lib/notifications";
import { formatCurrencyCents } from "@/lib/format";

/** A work order may carry whether it was paid online (set by payOnline). */
export type PayableOrder = WorkOrder & { paidOnline?: boolean };

/** Amount the customer has to pay: the accepted lines, VAT included. */
export function amountDue(tenant: Tenant, order: WorkOrder): number {
  if (!order.items.some((i) => i.approval === "approved")) return 0;
  return quoteBreakdown(chosenLines(tenant, order.items, []), tenant.taxRate).total;
}

export function isPaid(order: WorkOrder): boolean {
  return !!order.paymentMethod && !!order.paidAt;
}

export function paidOnline(order: WorkOrder): boolean {
  return !!(order as PayableOrder).paidOnline;
}

/** The customer can pay from their phone once the car is ready. */
export function canPayOnline(tenant: Tenant, order: WorkOrder): boolean {
  return order.status === "listo" && !isPaid(order) && amountDue(tenant, order) > 0;
}

/** Simulated online payment: mark the job as paid and tell the shop. */
export function payOnline(tenant: Tenant, order: WorkOrder, method: PaymentMethod): void {
  const now = new Date().toISOString();
  const total = amountDue(tenant, order);
  workOrdersRepo.update(tenant.id, order.id, {
    paymentMethod: method,
    paidAt: now,
    paidOnline: true,
  } as Partial<WorkOrder>);

  const invoice = getInvoiceByWorkOrderId(tenant.id, order.id);
  if (invoice) {
    updateBilling(tenant.id, invoice.id, {
      status: "paid",
      paymentMethod: method,
      paidAmount: invoice.total,
    });
  }

  const v = vehiclesRepo.getById(tenant.id, order.vehicleId);
  const car = v ? `${v.make} ${v.model} · ${v.plate}` : "Un cliente";
  notify(tenant.id, {
    type: "presupuesto",
    title: "Pago recibido",
    body: `${car}: ${formatCurrencyCents(total, tenant.currency)} pagados con ${PAYMENT_METHOD_LABELS[method].toLowerCase()} desde el móvil.`,
    link: `/app/ordenes/${order.id}`,
  });
}
