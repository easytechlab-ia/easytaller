// EasyTaller — seguimiento de la reparación: un diario con texto y fotos,
// ordenado por fases. Cada entrada es visible para el cliente o interna. Las
// fotos viven en order.photos y cada entrada guarda sus ids.

import type { OrderUpdate, Photo, RepairPhase, WorkOrder, WorkOrderStatus } from "@/types";
import { uid, workOrdersRepo } from "@/lib/db";

export const REPAIR_PHASES: RepairPhase[] = ["recepcion", "diagnostico", "reparacion", "listo"];

export const PHASE_LABELS: Record<RepairPhase, string> = {
  recepcion: "Recepción",
  diagnostico: "Diagnóstico",
  reparacion: "Reparación",
  listo: "Listo",
};

/** Ceiling per order: photos are kept in the browser, where space is limited. */
export const MAX_ORDER_PHOTOS = 24;

const PHASE_BY_STATUS: Record<WorkOrderStatus, RepairPhase> = {
  recibido: "recepcion",
  diagnostico: "diagnostico",
  presupuesto_enviado: "diagnostico",
  aprobado: "reparacion",
  en_reparacion: "reparacion",
  listo: "listo",
  entregado: "listo",
  cancelado: "reparacion",
};

export function phaseForStatus(status: WorkOrderStatus): RepairPhase {
  return PHASE_BY_STATUS[status];
}

const PHASE_BY_LABEL: Record<Photo["label"], RepairPhase> = {
  recepcion: "recepcion",
  antes: "diagnostico",
  detalle: "reparacion",
  despues: "listo",
};

const LABEL_BY_PHASE: Record<RepairPhase, Photo["label"]> = {
  recepcion: "recepcion",
  diagnostico: "antes",
  reparacion: "detalle",
  listo: "despues",
};

/**
 * Entries of an order, oldest first. Orders from before the diary existed get
 * theirs from the old photos and internal notes.
 */
export function orderUpdates(order: WorkOrder): OrderUpdate[] {
  if (order.updates) {
    return [...order.updates].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  const inInspection = new Set((order.inspection?.items ?? []).map((i) => i.photoId));
  const list: OrderUpdate[] = order.photos
    .filter((p) => !inInspection.has(p.id))
    .map((p) => ({
      id: `old-${p.id}`,
      phase: PHASE_BY_LABEL[p.label],
      text: p.note ?? "",
      photoIds: [p.id],
      visible: true,
      createdAt: p.createdAt,
    }));
  if (order.internalNotes?.trim()) {
    list.push({
      id: "old-notes",
      phase: phaseForStatus(order.status),
      text: order.internalNotes.trim(),
      photoIds: [],
      visible: false,
      createdAt: order.createdAt,
    });
  }
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** What the customer can see. Internal notes never leave the shop. */
export function visibleUpdates(order: WorkOrder): OrderUpdate[] {
  return orderUpdates(order).filter((u) => u.visible);
}

export function updatePhotos(order: WorkOrder, update: OrderUpdate): Photo[] {
  return update.photoIds
    .map((id) => order.photos.find((p) => p.id === id))
    .filter((p): p is Photo => !!p);
}

function save(tenantId: string, orderId: string, updates: OrderUpdate[], photos: Photo[]) {
  workOrdersRepo.update(tenantId, orderId, {
    updates,
    photos,
    internalNotes: "", // already part of the diary
    updatedAt: new Date().toISOString(),
  });
}

/** Add an entry. Returns false when it couldn't be stored (no space left). */
export function addOrderUpdate(
  tenantId: string,
  orderId: string,
  input: { phase: RepairPhase; text: string; photoUrls: string[]; visible: boolean },
): boolean {
  const order = workOrdersRepo.getById(tenantId, orderId);
  if (!order) return false;
  const now = new Date().toISOString();
  const photos: Photo[] = input.photoUrls.map((url) => ({
    id: uid("ph"),
    url,
    label: LABEL_BY_PHASE[input.phase],
    createdAt: now,
  }));
  const entry: OrderUpdate = {
    id: uid("up"),
    phase: input.phase,
    text: input.text.trim(),
    photoIds: photos.map((p) => p.id),
    visible: input.visible,
    createdAt: now,
  };
  save(tenantId, orderId, [...orderUpdates(order), entry], [...order.photos, ...photos]);
  // A full browser storage fails silently: check it's really there.
  return !!workOrdersRepo.getById(tenantId, orderId)?.updates?.some((u) => u.id === entry.id);
}

export function editOrderUpdate(
  tenantId: string,
  orderId: string,
  updateId: string,
  patch: Partial<Pick<OrderUpdate, "text" | "visible">>,
): void {
  const order = workOrdersRepo.getById(tenantId, orderId);
  if (!order) return;
  save(
    tenantId,
    orderId,
    orderUpdates(order).map((u) => (u.id === updateId ? { ...u, ...patch } : u)),
    order.photos,
  );
}

/** Remove an entry together with its photos. */
export function removeOrderUpdate(tenantId: string, orderId: string, updateId: string): void {
  const order = workOrdersRepo.getById(tenantId, orderId);
  if (!order) return;
  const list = orderUpdates(order);
  const gone = new Set(list.find((u) => u.id === updateId)?.photoIds ?? []);
  save(
    tenantId,
    orderId,
    list.filter((u) => u.id !== updateId),
    order.photos.filter((p) => !gone.has(p.id)),
  );
}
