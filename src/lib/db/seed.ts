// EasyTaller — demo seed data. Everything is local and simulated.

import type {
  Appointment,
  AppNotification,
  Customer,
  Invoice,
  MaintenanceReminder,
  OrderUpdate,
  Part,
  Photo,
  Plan,
  QuoteItem,
  RepairPhase,
  Review,
  Service,
  Tenant,
  User,
  Vehicle,
  VehicleDocument,
  WorkOrder,
  WorkOrderStatus,
  Agent,
} from "@/types";
import {
  agentsRepo,
  appointmentsRepo,
  customersRepo,
  invoicesRepo,
  notificationsRepo,
  partsRepo,
  plansRepo,
  remindersRepo,
  reviewsRepo,
  servicesRepo,
  tenantsRepo,
  usersRepo,
  vehiclesRepo,
  workOrdersRepo,
} from "./repos";
import { clearAll, readRaw, uid, writeRaw } from "./storage";
import { quoteTotals } from "@/lib/orders";
import { DEMO_TENANT_ID, DEMO_TENANT_SLUG, IS_DEMO } from "@/lib/mode";

const SEED_FLAG = "seeded";
// Bump when the seed shape changes to force a clean reseed of the demo. The mode
// is part of the version so switching demo ⇄ saas reseeds too.
const SEED_VERSION = `18-${IS_DEMO ? "demo" : "saas"}`;

// Tiny base64 placeholder images (kept small to respect the ~5MB quota).
const demoPhoto = (caption: string) =>
  "data:image/svg+xml;base64," +
  btoaSafe(
    `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><rect width='240' height='240' fill='#dbe4ef'/><g fill='none' stroke='#5d6e83' stroke-width='5' stroke-linejoin='round'><path d='M72 84h22l10-14h32l10 14h22v62H72z'/><circle cx='120' cy='114' r='18'/></g><text x='120' y='186' font-family='sans-serif' font-size='17' fill='#3d4c60' text-anchor='middle'>${caption.replace(/[^\x20-\x7e]/g, (c) => `&#${c.charCodeAt(0)};`)}</text></svg>`,
  );
// Vehicle-level cover/gallery placeholders (replaced by real photos later).
const PHOTO_COVER =
  "data:image/svg+xml;base64," +
  btoaSafe(
    `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='180'><rect width='100%' height='100%' fill='#cbd5e1'/><text x='50%' y='52%' font-family='sans-serif' font-size='18' fill='#475569' text-anchor='middle'>Portada</text></svg>`,
  );
const PHOTO_GALLERY =
  "data:image/svg+xml;base64," +
  btoaSafe(
    `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><rect width='100%' height='100%' fill='#e2e8f0'/><text x='50%' y='52%' font-family='sans-serif' font-size='14' fill='#64748b' text-anchor='middle'>Foto</text></svg>`,
  );
// Tiny placeholder "signature" (a small scribble) kept as light base64.
const SIGNATURE =
  "data:image/svg+xml;base64," +
  btoaSafe(
    `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='60'><path d='M8 44 C28 8, 44 52, 62 28 S92 8, 110 40 S150 18, 172 34' fill='none' stroke='#101010' stroke-width='2'/></svg>`,
  );

function btoaSafe(s: string): string {
  if (typeof window !== "undefined" && window.btoa) return window.btoa(s);
  return "";
}

function code6(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function daysFromNow(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

// Like daysFromNow, but a date that falls on Sunday (shop closed) moves to Monday.
function businessDayFromNow(days: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600_000).toISOString();
}

function daysAgo(d: number): string {
  return new Date(Date.now() - d * 24 * 3600_000).toISOString();
}

// ---- Plans -----------------------------------------------------------------

const PLANS: Plan[] = [
  {
    id: "plan_basico",
    name: "Básico",
    tier: "basico",
    priceMonthly: 29,
    limits: { maxOrders: 50, maxUsers: 3, maxPhotosPerOrder: 6 },
  },
  {
    id: "plan_pro",
    name: "Pro",
    tier: "pro",
    priceMonthly: 79,
    limits: { maxOrders: 300, maxUsers: 10, maxPhotosPerOrder: 15 },
  },
  {
    id: "plan_premium",
    name: "Premium",
    tier: "premium",
    priceMonthly: 149,
    limits: { maxOrders: 2000, maxUsers: 50, maxPhotosPerOrder: 40 },
  },
];

// ---- Catalog (prices are scaled by the tenant currency factor) -------------

// [name, labor hours, parts it usually needs: [part name, qty]]. The website
// price is computed: hours × the shop's hourly rate + parts, IVA included.
const SERVICE_NAMES: Array<[string, number, Array<[string, number]>]> = [
  ["Cambio de aceite y filtro", 0.5, [["Aceite sintético 5W30 (1L)", 4], ["Filtro de aceite", 1]]],
  ["Revisión de frenos", 1, []],
  ["Cambio de embrague", 4, [["Kit de embrague", 1]]],
  ["Diagnóstico electrónico", 1, []],
  ["Alineación y equilibrado", 1, []],
  ["Cambio de batería", 0.5, [["Batería 70Ah", 1]]],
  ["Distribución (correa)", 3, [["Kit de distribución", 1]]],
  ["Cambio de pastillas delanteras", 1, [["Pastillas de freno delanteras", 1]]],
];

// [name, sale price, purchase price, sku, stockQty, minStock, location,
// supplier]. Some parts are at or below their minimum so "Por pedir" shows.
// Suppliers are fictional.
const PART_NAMES: Array<
  [string, number, number, string, number, number, string, string]
> = [
  ["Filtro de aceite", 12.5, 6.2, "FO-1024", 24, 8, "Estante A-1", "Recambios Poblenou"],
  ["Pastillas de freno delanteras", 48.0, 27.5, "PF-2048", 3, 6, "Estante B-2", "Recambios Poblenou"],
  ["Discos de freno delanteros", 65.0, 38.0, "DF-2050", 4, 2, "Estante B-3", "Recambios Poblenou"],
  ["Aceite sintético 5W30 (1L)", 9.9, 4.8, "AC-5W30", 40, 12, "Estante A-3", "Lubricantes Llobregat"],
  ["Batería 70Ah", 95.0, 58.0, "BAT-70", 2, 3, "Estante C-1", "Distribuciones Motor BCN"],
  ["Neumático 205/55 R16", 78.0, 49.0, "NE-2055", 10, 4, "Almacén exterior", "Neumáticos Sants"],
  ["Kit de embrague", 210.0, 132.0, "EMB-KIT", 1, 2, "Estante C-4", "Distribuciones Motor BCN"],
  ["Kit de distribución", 180.0, 112.0, "DIS-KIT", 2, 1, "Estante C-5", "Distribuciones Motor BCN"],
];

// ---- Per-tenant seed shapes ------------------------------------------------

interface CustomerSeed {
  name: string;
  phone: string;
  email: string;
  taxId?: string; // company / self-employed customers
  address?: string;
}

interface VehicleSeed {
  make: string;
  model: string;
  year: number;
  plate: string;
  km: number;
  color: string;
  customerIdx: number;
}

interface QuoteLineSeed {
  type: "labor" | "part";
  description: string;
  qty: number;
  unitPrice: number; // in base EUR; scaled by the tenant factor
  rejected?: boolean; // becomes "rejected" once the customer decides
  warrantyMonths?: number;
  warrantyKm?: number;
}

interface OrderSeed {
  vehicleIdx: number;
  status: WorkOrderStatus;
  problem: string;
  lines?: QuoteLineSeed[];
  inspection?: Array<["ok" | "atencion" | "critico", string, string?]>;
  checkin?: { km: number; fuel: number; damage?: boolean };
  invoiceStatus?: Invoice["status"]; // delivered orders only
  quoteSentDaysAgo?: number; // when the quote was sent (default: just before the answer)
  // Where its billing data is: still to send to the gestoría, already sent, or
  // invoiced in the shop's own program (default for seeded history).
  billing?: "to_send" | "sent" | "invoiced";
  paymentMethod?: Invoice["paymentMethod"];
  ageDays?: number; // delivered orders: how long ago (default spreads them over years)
  review?: { rating: number; comment?: string };
  customerMessage?: string;
  // Repair diary: [phase, text, hours ago, photo captions, internal?].
  // By default, only how the car arrived.
  updates?: Array<[RepairPhase, string, number, string[], boolean?]>;
  // Optional richer chat thread (overrides the default messages). hAgo = hours
  // ago for createdAt; read=false on customer messages keeps them unread.
  thread?: Array<{
    from: "shop" | "customer";
    text: string;
    hAgo: number;
    read?: boolean;
  }>;
}

interface ReminderSeed {
  vehicleIdx: number;
  label: string;
  dueInDays?: number; // negative = overdue
  dueKmDelta?: number; // negative = already past (overdue)
  note?: string;
}

interface TenantSeed {
  tenant: Tenant;
  accent: string;
  ownerName: string;
  customers: CustomerSeed[];
  vehicles: VehicleSeed[];
  orders: OrderSeed[];
  reminders: ReminderSeed[];
  priceFactor: number; // 1 for EUR, ~20 for MXN
  // Optional agenda: [daysFromToday, hour, minute, status, source, serviceIdx].
  // Sundays are moved to Monday. Defaults to a small generic agenda.
  appointments?: Array<
    [number, number, number, Appointment["status"], "online" | "manual", number]
  >;
}

// Shared inspection presets reused across orders.
const INSP_MIXED: Array<["ok" | "atencion" | "critico", string, string?]> = [
  ["ok", "Niveles de líquidos"],
  ["atencion", "Pastillas de freno traseras", "Al 30%, vigilar"],
  ["critico", "Pastillas de freno delanteras", "Sustitución urgente"],
  ["ok", "Neumáticos"],
  ["atencion", "Batería", "Carga baja"],
];

const INSP_OK: Array<["ok" | "atencion" | "critico", string, string?]> = [
  ["ok", "Niveles de líquidos"],
  ["ok", "Frenos"],
  ["atencion", "Filtro de aire", "Recomendado cambio próxima revisión"],
  ["ok", "Iluminación"],
];

// Showcase history applied to each tenant's vehicle 0: delivered orders spread
// across past years (each with its own invoice + check-in) so the public
// cartilla shows multi-year spend and a clearly rising odometer. kmRatio is the
// fraction of the vehicle's current km recorded at that point in time.
const SHOWCASE_ORDERS: Array<{
  yearsAgo: number;
  kmRatio: number;
  problem: string;
  lines: QuoteLineSeed[];
}> = [
  {
    yearsAgo: 4,
    kmRatio: 0.62,
    problem: "Revisión general y cambio de aceite",
    lines: [
      { type: "labor", description: "Mano de obra — revisión", qty: 2, unitPrice: 45 },
      { type: "part", description: "Aceite sintético 5W30 (4L)", qty: 4, unitPrice: 10 },
      { type: "part", description: "Filtro de aceite", qty: 1, unitPrice: 12 },
    ],
  },
  {
    yearsAgo: 3,
    kmRatio: 0.74,
    problem: "Distribución y bomba de agua",
    lines: [
      { type: "labor", description: "Mano de obra — distribución", qty: 3, unitPrice: 45 },
      { type: "part", description: "Kit de distribución", qty: 1, unitPrice: 180, warrantyMonths: 24, warrantyKm: 60000 },
    ],
  },
  {
    yearsAgo: 2,
    kmRatio: 0.86,
    problem: "Frenos delanteros y traseros",
    lines: [
      { type: "labor", description: "Mano de obra — frenos", qty: 2, unitPrice: 45 },
      { type: "part", description: "Pastillas de freno delanteras", qty: 1, unitPrice: 48, warrantyMonths: 12 },
      { type: "part", description: "Discos de freno delanteros", qty: 2, unitPrice: 65 },
    ],
  },
];

// ---- Builders --------------------------------------------------------------

function quoteApproved(status: WorkOrderStatus): boolean {
  return (
    status === "aprobado" ||
    status === "en_reparacion" ||
    status === "listo" ||
    status === "entregado"
  );
}

function buildItems(
  lines: QuoteLineSeed[] | undefined,
  status: WorkOrderStatus,
  f: number,
  partIdByName?: Map<string, string>,
): QuoteItem[] {
  if (!lines) return [];
  const decided = quoteApproved(status);
  return lines.map((l) => ({
    id: uid("qi"),
    type: l.type,
    description: l.description,
    qty: l.qty,
    unitPrice: Math.round(l.unitPrice * f),
    approval: l.rejected
      ? ("rejected" as const)
      : decided
        ? ("approved" as const)
        : ("pending" as const),
    ...(l.warrantyMonths ? { warrantyMonths: l.warrantyMonths } : {}),
    ...(l.warrantyKm ? { warrantyKm: l.warrantyKm } : {}),
    // Part lines that match a catalog part take it out of stock on "Listo".
    ...(l.type === "part" && partIdByName?.get(l.description)
      ? { partId: partIdByName.get(l.description) }
      : {}),
  }));
}

/**
 * Example documents for the first vehicles of each tenant, with a mix of
 * vigente / por vencer (≤30 días) / vencido statuses so the cartilla and the
 * notification sweep have something meaningful to show.
 */
function buildVehicleDocs(
  tenantId: string,
  vehicleId: string,
  vi: number,
): VehicleDocument[] {
  const make = (
    type: VehicleDocument["type"],
    expiryIso: string,
    note?: string,
  ): VehicleDocument => ({
    id: uid("vdoc"),
    tenantId,
    vehicleId,
    type,
    expiryDate: expiryIso,
    note,
    notified: false,
    createdAt: daysAgo(40 + vi),
  });

  if (vi === 0) {
    return [
      make("itv", daysFromNow(-18), "Pendiente de pasar la ITV."),
      make("seguro", daysFromNow(210)),
    ];
  }
  if (vi === 1) {
    return [
      make("itv", daysFromNow(14), "Próxima cita en el centro ITV."),
      make("impuesto", daysFromNow(160)),
    ];
  }
  if (vi === 2) {
    return [
      make("seguro", daysFromNow(22), "Renovación de la póliza próxima."),
      make("itv", daysFromNow(320)),
    ];
  }
  return [];
}



function seedTenant(ts: TenantSeed): void {
  const { tenant, f } = { tenant: ts.tenant, f: ts.priceFactor };
  tenantsRepo.create(tenant);
  const t = tenant.id;
  const locationId = tenant.locations[0].id;

  // Users — owner (full access), staff (reception), mechanic.
  usersRepo.create({
    tenantId: t,
    name: ts.ownerName,
    email: `owner@${tenant.slug}.app`,
    role: "owner",
    locationId,
    active: true,
  } as Omit<User, "id">);
  usersRepo.create({
    tenantId: t,
    name: "Recepción",
    email: `recepcion@${tenant.slug}.app`,
    role: "staff",
    locationId,
    active: true,
  } as Omit<User, "id">);
  const mechanic = usersRepo.create({
    tenantId: t,
    name: "Taller",
    email: `taller@${tenant.slug}.app`,
    role: "mechanic",
    locationId,
    active: true,
  } as Omit<User, "id">);

  // Parts first (services reference them), then services. Prices scaled by
  // the currency factor; the hourly rate too.
  const parts: Part[] = PART_NAMES.map(
    ([name, price, cost, sku, stockQty, minStock, location, supplier]) =>
      partsRepo.create(t, {
        tenantId: t,
        name,
        price: Math.round(price * f * 100) / 100,
        cost: Math.round(cost * f * 100) / 100,
        sku,
        stockQty,
        minStock,
        location,
        supplier,
        lowStockNotified: false,
      } as Omit<Part, "id">),
  );
  const partByName = new Map(parts.map((p) => [p.name, p]));
  const rate = tenant.laborRate ?? 45 * f;
  const services: Service[] = SERVICE_NAMES.map(([name, hours, needs]) => {
    const used = needs
      .map(([partName, qty]) => {
        const part = partByName.get(partName);
        return part ? { partId: part.id, qty, price: part.price } : null;
      })
      .filter((x): x is { partId: string; qty: number; price: number } => x !== null);
    const net = hours * rate + used.reduce((sum, u) => sum + u.price * u.qty, 0);
    return servicesRepo.create(t, {
      tenantId: t,
      name,
      laborHours: hours,
      parts: used.map(({ partId, qty }) => ({ partId, qty })),
      basePrice: Math.round(net * (1 + tenant.taxRate) * 100) / 100,
      estimatedMinutes: Math.max(30, Math.round(hours * 60)),
    } as Omit<Service, "id">);
  });

  // Customers
  const customers: Customer[] = ts.customers.map((c, i) =>
    customersRepo.create(t, {
      tenantId: t,
      name: c.name,
      phone: c.phone,
      email: c.email,
      taxId: c.taxId,
      address: c.address,
      createdAt: daysAgo(40 + i * 9),
    } as Omit<Customer, "id">),
  );

  // Vehicles
  const FUELS = ["gasolina", "diesel", "hibrido", "gasolina", "diesel", "glp"] as const;
  const TRANS = ["manual", "automatico", "manual", "automatico"] as const;
  const CCS = [1598, 1968, 1497, 1995, 999, 1796];
  const HPS = [115, 150, 130, 190, 95, 140];
  const vehicles: Vehicle[] = ts.vehicles.map((v, vi) => {
    const coverId = uid("vph");
    const galId = uid("vph");
    const created = vehiclesRepo.create(t, {
      tenantId: t,
      customerId: customers[v.customerIdx % customers.length].id,
      accessCode: code6(),
      plate: v.plate,
      make: v.make,
      model: v.model,
      year: v.year,
      km: v.km,
      color: v.color,
      fuelType: FUELS[vi % FUELS.length],
      transmission: TRANS[vi % TRANS.length],
      displacementCc: CCS[vi % CCS.length],
      powerHp: HPS[vi % HPS.length],
      coverPhotoId: coverId,
      photos: [
        { id: coverId, url: PHOTO_COVER, label: "detalle", createdAt: daysAgo(60 + vi) },
        { id: galId, url: PHOTO_GALLERY, label: "detalle", createdAt: daysAgo(50 + vi) },
      ],
    } as Omit<Vehicle, "id">);
    // Example documents on the first three vehicles: a mix of vigente /
    // por vencer (≤30 días) / vencido so the cartilla shows the value.
    const docs = buildVehicleDocs(t, created.id, vi);
    if (docs.length > 0) {
      return vehiclesRepo.update(t, created.id, { documents: docs }) ?? created;
    }
    return created;
  });


  // Work orders
  ts.orders.forEach((spec, i) => {
    const v = vehicles[spec.vehicleIdx % vehicles.length];
    const items = buildItems(
      spec.lines,
      spec.status,
      f,
      new Map(parts.map((p) => [p.name, p.id])),
    );
    const decided = quoteApproved(spec.status);
    // Delivered orders are spread across past months/years so the km trend and
    // the per-year spend breakdown show history; active orders stay recent.
    const delivered = spec.status === "entregado";
    const ageDays = delivered ? spec.ageDays ?? 120 + i * 95 : 0;
    const baseIso = delivered ? daysAgo(ageDays) : hoursAgo(50 - i * 2);
    const checkInIso = delivered ? daysAgo(ageDays) : hoursAgo(47 - i);
    // Delivery/invoice happen a few days after intake for delivered orders.
    const deliveredIso = delivered ? daysAgo(Math.max(ageDays - 3, 0)) : hoursAgo(2 + i);

    const photos: Photo[] = [];
    const diary: NonNullable<OrderSeed["updates"]> = spec.updates ?? [
      ["recepcion", "Así ha llegado el coche.", 0, ["Recepción"]],
    ];
    const updates: OrderUpdate[] = diary.map(([phase, text, hAgo, captions, internal]) => {
      const createdAt = hAgo ? hoursAgo(hAgo) : checkInIso;
      const added: Photo[] = captions.map((c) => ({
        id: uid("ph"),
        url: demoPhoto(c),
        label: "detalle",
        createdAt,
      }));
      photos.push(...added);
      return {
        id: uid("up"),
        phase,
        text,
        photoIds: added.map((p) => p.id),
        visible: !internal,
        createdAt,
      };
    });

    const order = workOrdersRepo.create(t, {
      tenantId: t,
      locationId,
      customerId: v.customerId,
      vehicleId: v.id,
      mechanicId: mechanic.id,
      status: spec.status,
      problemDescription: spec.problem,
      accessCode: code6(),
      items,
      photos,
      updates,
      checkIn: spec.checkin
        ? {
            km: spec.checkin.km,
            fuelLevel: spec.checkin.fuel,
            bodyDamage: spec.checkin.damage
              ? [{ x: 0.32, y: 0.45, note: "Rayón en puerta delantera" }]
              : [],
            customerSignature: SIGNATURE,
            createdAt: checkInIso,
          }
        : undefined,
      inspection: spec.inspection
        ? {
            items: spec.inspection.map(([status, name, note]) => ({
              id: uid("ins"),
              name,
              status,
              note,
            })),
            createdAt: hoursAgo(44 - i),
          }
        : undefined,
      messages: spec.thread
        ? spec.thread.map((m) => ({
            id: uid("m"),
            from: m.from,
            text: m.text,
            createdAt: hoursAgo(m.hAgo),
            // Shop messages are always "read" by the customer side; customer
            // messages keep the seeded read flag (default unread).
            read: m.from === "shop" ? true : m.read ?? false,
          }))
        : [
            {
              id: uid("m"),
              from: "shop" as const,
              text: "Hemos recibido su vehículo, le mantendremos informado.",
              createdAt: hoursAgo(46 - i),
              read: true,
            },
            ...(spec.customerMessage
              ? [
                  {
                    id: uid("m"),
                    from: "customer" as const,
                    text: spec.customerMessage,
                    createdAt: hoursAgo(20),
                    read: false,
                  },
                ]
              : []),
          ],
      quoteApproval: decided
        ? { signature: SIGNATURE, decidedAt: hoursAgo(30 - i) }
        : undefined,
      quoteSentAt:
        spec.quoteSentDaysAgo != null
          ? daysAgo(spec.quoteSentDaysAgo)
          : decided && items.length
            ? hoursAgo(34 - i)
            : undefined,
      // Seeded cars already ready / delivered: their parts are already out.
      stockUsedAt:
        spec.status === "listo" || spec.status === "entregado" ? deliveredIso : undefined,
      estimatedReadyAt: daysFromNow((i % 3) + 1, 18),
      createdAt: baseIso,
      updatedAt: deliveredIso,
    } as Omit<WorkOrder, "id">);

    // Invoice for delivered orders (mix of paid/pending).
    if (spec.status === "entregado" && spec.invoiceStatus) {
      const approved = order.items.filter((it) => it.approval === "approved");
      if (approved.length) {
        const { subtotal, tax, total } = quoteTotals(approved, tenant.taxRate);
        invoicesRepo.create(t, {
          tenantId: t,
          workOrderId: order.id,
          number: nextNumber(t),
          items: approved.map((it) => ({ ...it })),
          subtotal,
          tax,
          total,
          status: spec.invoiceStatus,
          paymentMethod: spec.paymentMethod ?? "tarjeta",
          paidAmount: spec.invoiceStatus === "paid" ? total : undefined,
          ...billingSeed(spec.billing ?? "invoiced", deliveredIso),
          createdAt: deliveredIso,
        } as Omit<Invoice, "id">);
      }
    }

    // Review for delivered orders that left feedback.
    if (spec.status === "entregado" && spec.review) {
      reviewsRepo.create(t, {
        tenantId: t,
        orderId: order.id,
        customerId: order.customerId,
        vehicleId: order.vehicleId,
        rating: spec.review.rating,
        comment: spec.review.comment,
        createdAt: hoursAgo(12 - i),
      } as Omit<Review, "id">);
    }
  });

  // Showcase vehicle (vehicle 0): multi-year delivered history so its public
  // cartilla shows spend across several years and a clearly rising odometer.
  const showcase = vehicles[0];
  if (showcase) {
    SHOWCASE_ORDERS.forEach((s, si) => {
      const items = buildItems(s.lines, "entregado", f);
      const createdIso = daysAgo(s.yearsAgo * 365 + 20 - si * 3);
      const deliveredIso = daysAgo(s.yearsAgo * 365 + 16 - si * 3);
      const km = Math.max(1000, Math.round(showcase.km * s.kmRatio));
      const order = workOrdersRepo.create(t, {
        tenantId: t,
        locationId,
        customerId: showcase.customerId,
        vehicleId: showcase.id,
        mechanicId: mechanic.id,
        status: "entregado",
        problemDescription: s.problem,
        internalNotes: "",
        accessCode: code6(),
        items,
        photos: [],
        checkIn: {
          km,
          fuelLevel: 50,
          bodyDamage: [],
          customerSignature: SIGNATURE,
          createdAt: createdIso,
        },
        messages: [],
        quoteApproval: { signature: SIGNATURE, decidedAt: createdIso },
        createdAt: createdIso,
        updatedAt: deliveredIso,
      } as Omit<WorkOrder, "id">);

      const { subtotal, tax, total } = quoteTotals(order.items, tenant.taxRate);
      invoicesRepo.create(t, {
        tenantId: t,
        workOrderId: order.id,
        number: nextNumber(t),
        items: order.items.map((it) => ({ ...it })),
        subtotal,
        tax,
        total,
        status: "paid",
        paymentMethod: "tarjeta",
        paidAmount: total,
        ...billingSeed("invoiced", deliveredIso),
        createdAt: deliveredIso,
      } as Omit<Invoice, "id">);
    });
  }

  // Appointments — today and upcoming, including online bookings.
  const appts =
    ts.appointments ??
    ([
      [0, 9, 0, "confirmada", "online", 0],
      [0, 12, 0, "programada", "manual", 3],
      [0, 16, 0, "en_taller", "online", 1],
      [1, 10, 0, "programada", "online", 4],
      [2, 11, 0, "confirmada", "manual", 5],
    ] as NonNullable<TenantSeed["appointments"]>);
  appts.forEach(([d, h, m, status, source, si], i) => {
    const v = vehicles[i % vehicles.length];
    appointmentsRepo.create(t, {
      tenantId: t,
      locationId,
      customerId: v.customerId,
      vehicleId: v.id,
      serviceIds: services[si] ? [services[si].id] : [],
      scheduledAt: businessDayFromNow(d, h, m),
      status,
      source,
    } as Omit<Appointment, "id">);
  });

  // Reminders — a mix of overdue and upcoming (drive dashboard + bell activity).
  ts.reminders.forEach((r) => {
    const v = vehicles[r.vehicleIdx % vehicles.length];
    remindersRepo.create(t, {
      tenantId: t,
      vehicleId: v.id,
      customerId: v.customerId,
      label: r.label,
      dueDate: r.dueInDays != null ? daysFromNow(r.dueInDays, 9) : undefined,
      dueKm: r.dueKmDelta != null ? v.km + r.dueKmDelta : undefined,
      note: r.note,
      status: "pending",
      notified: false,
      createdAt: daysAgo(15),
    } as Omit<MaintenanceReminder, "id">);
  });

  // Notifications — several unread so the bell shows activity.
  const notifs: Array<[AppNotification["type"], string, string, boolean]> = [
    ["cita", "Nueva cita online", "Se ha reservado una cita para hoy.", false],
    ["presupuesto", "Presupuesto pendiente", "Un cliente no ha respondido al presupuesto.", false],
    ["resena", "Nueva reseña", "Has recibido una nueva valoración.", false],
    ["estado", "Vehículo listo", "Un vehículo está listo para entrega.", true],
  ];
  notifs.forEach(([type, title, body, read], i) =>
    notificationsRepo.create(t, {
      tenantId: t,
      type,
      title,
      body,
      read,
      createdAt: hoursAgo(i * 5 + 1),
    } as Omit<AppNotification, "id">),
  );

  // Agent — a simulated "Recepción IA" that attends the inbox with manual
  // intents, smart data-access intents and a context document.
  const isMx = tenant.currency === "MXN";
  agentsRepo.create(t, {
    tenantId: t,
    name: "Recepción IA",
    purpose: "Recepción y primer contacto con el cliente",
    tone: "cercano",
    instructions:
      "Atiende el inbox de WhatsApp. Responde dudas frecuentes sobre estado, horarios, precios y citas leyendo los datos del taller. Si no sabes algo, deriva a una persona del taller.",
    status: "active",
    replies: [
      {
        id: uid("rule"),
        trigger: "horario, hora, abierto, abren, cierran",
        response:
          "Nuestro horario es de lunes a viernes y sábados por la mañana. ¿En qué te puedo ayudar?",
      },
      {
        id: uid("rule"),
        trigger: "garantía, garantia, devolución, devolucion",
        response:
          "Nuestras reparaciones incluyen garantía. Cuéntame qué pieza o servicio y te doy los detalles.",
      },
    ],
    handoffMessage:
      "Gracias por tu mensaje. Un compañero del taller te atenderá enseguida para ayudarte mejor.",
    timezone: isMx ? "America/Mexico_City" : "Europe/Madrid",
    available247: false,
    responseHours: [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      day,
      enabled: day < 5,
      from: day === 5 ? "10:00" : "09:00",
      to: day === 5 ? "14:00" : "18:00",
    })),
    offHoursMessage:
      "Ahora mismo estamos fuera de horario. Te responderemos en cuanto abramos. ¡Gracias por escribirnos!",
    dataAccess: {
      vehiculos: true,
      presupuestos: true,
      servicios: true,
      agenda: true,
      ordenes: true,
      facturas: false,
    },
    contextDocs: [
      {
        id: uid("doc"),
        name: "faq-garantias.md",
        type: "text/markdown",
        text: [
          "# Preguntas frecuentes",
          "",
          "## Garantía",
          "Todas nuestras reparaciones tienen garantía de 12 meses o 20.000 km.",
          "Las piezas instaladas mantienen la garantía del fabricante.",
          "",
          "## Formas de pago",
          "Aceptamos efectivo, tarjeta y transferencia. Pago al recoger el vehículo.",
          "",
          "## Vehículo de sustitución",
          "Disponemos de vehículo de cortesía sujeto a disponibilidad para reparaciones largas.",
        ].join("\n"),
        createdAt: daysAgo(20),
      },
    ],
    createdAt: daysAgo(20),
  } as Omit<Agent, "id">);
}


// Per-tenant sequential invoice number, scoped to the current year.
let externalSeq = 140;

/** Seeded billing state: sent to the gestoría and/or invoiced in their program. */
function billingSeed(
  stage: "to_send" | "sent" | "invoiced",
  deliveredIso: string,
): Partial<Invoice> {
  if (stage === "to_send") return {};
  const sentAt = new Date(new Date(deliveredIso).getTime() + 6 * 3_600_000).toISOString();
  if (stage === "sent") return { sentAt };
  externalSeq += 1;
  return {
    sentAt,
    externalNumber: `${new Date(deliveredIso).getFullYear()}/${String(externalSeq).padStart(4, "0")}`,
  };
}

function nextNumber(tenantId: string): string {
  const year = new Date().getFullYear();
  const prefix = `R-${year}-`;
  const existing = invoicesRepo.list(tenantId).filter((i) => i.number.startsWith(prefix));
  let max = 0;
  for (const inv of existing) {
    const n = parseInt(inv.number.slice(prefix.length), 10);
    if (!Number.isNaN(n) && n > max) max = n;
  }
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

// ---- Tenant datasets -------------------------------------------------------

const BRAKE_WARRANTY = { warrantyMonths: 12, warrantyKm: 20000 };

// Taller EasyTech — Barcelona (EUR, IVA 21%), Pro. The single shop of the demo.
// Fictional business: name, address, phone and people are invented.
const EASYTECH: TenantSeed = {
  priceFactor: 1,
  accent: "#1877D6",
  ownerName: "Xavi Domènech",
  tenant: {
    id: DEMO_TENANT_ID,
    name: "Taller EasyTech",
    slug: DEMO_TENANT_SLUG,
    accentColor: "#1877D6",
    planId: "plan_pro",
    status: "active",
    currency: "EUR",
    taxRate: 0.21,
    laborRate: 45,
    legalName: "Taller EasyTech (demo)",
    taxId: "B-00000000",
    email: "hola@tallereasytech.demo",
    phone: "930 00 00 00",
    businessHours: weekHours("08:00", "19:00", "09:00", "13:30"),
    // Demo mode: only the modules of the 5-minute pitch are on. The rest stay
    // available and can be switched on from Configuración → Módulos.
    enabledModules: {
      recordatorios: true,
      reserva_online: true,
      presupuestos: false,
      facturacion: false,
      servicios: false,
      equipo: false,
      stock: false,
      mensajes: false,
      agentes: false,
      resenas: false,
    },
    locations: [
      {
        id: "loc_easytech_1",
        tenantId: DEMO_TENANT_ID,
        name: "Barcelona",
        address: "C/ del Motor 12, 08005 Barcelona",
        phone: "930 00 00 00",
      },
    ],
    createdAt: daysAgo(420),
  },
  customers: [
    { name: "Laia Ferrer", phone: "612 345 678", email: "laia.ferrer@email.demo" },
    { name: "Jordi Puig", phone: "672 065 092", email: "jordi.puig@email.demo" },
    { name: "Núria Vidal", phone: "699 112 233", email: "nuria.vidal@email.demo" },
    { name: "Marc Soler", phone: "627 445 889", email: "marc.soler@email.demo" },
    {
      name: "Anna Martí",
      phone: "605 322 426",
      email: "anna.marti@email.demo",
      // Self-employed: wants the invoice with her NIF (fictional data).
      taxId: "00000000T",
      address: "C/ de Pujades 77, 08005 Barcelona",
    },
    { name: "Pau Roca", phone: "644 210 365", email: "pau.roca@email.demo" },
    { name: "Carla Serra", phone: "655 908 412", email: "carla.serra@email.demo" },
  ],
  vehicles: [
    { make: "Seat", model: "León", year: 2019, plate: "1234 KLM", km: 78400, color: "Gris", customerIdx: 0 },
    { make: "Volkswagen", model: "Golf", year: 2017, plate: "5678 BNP", km: 112300, color: "Blanco", customerIdx: 1 },
    { make: "Renault", model: "Clio", year: 2020, plate: "9012 LRT", km: 54100, color: "Azul", customerIdx: 2 },
    { make: "Citroën", model: "C4", year: 2018, plate: "3456 KDG", km: 89600, color: "Negro", customerIdx: 3 },
    { make: "Toyota", model: "Corolla", year: 2021, plate: "7890 LJK", km: 32000, color: "Gris", customerIdx: 4 },
    { make: "Seat", model: "Ibiza", year: 2016, plate: "2345 JMB", km: 121700, color: "Rojo", customerIdx: 5 },
    { make: "Cupra", model: "Formentor", year: 2022, plate: "6789 MCF", km: 21500, color: "Gris", customerIdx: 6 },
    { make: "Dacia", model: "Sandero", year: 2019, plate: "4567 KZX", km: 69800, color: "Blanco", customerIdx: 0 },
  ],
  orders: [
    {
      vehicleIdx: 0,
      status: "recibido",
      problem: "Ruido al frenar y vibración en el volante",
      updates: [
        ["recepcion", "Llega con un rayón en la puerta delantera. Lo dejamos registrado.", 47, ["Rayón en la puerta", "Frontal"]],
      ],
      checkin: { km: 78400, fuel: 60, damage: true },
    },
    {
      vehicleIdx: 1,
      status: "diagnostico",
      problem: "Testigo de motor encendido",
      updates: [
        ["recepcion", "Así ha llegado el coche.", 46, ["Frontal"]],
        ["diagnostico", "Leemos la centralita: el fallo viene de la sonda lambda, que mide mal los gases del escape. El resto del motor está bien.", 20, ["Lectura de averías", "Sonda lambda"]],
        ["diagnostico", "Pedir precio de la sonda a dos proveedores antes de enviar el presupuesto.", 19, [], true],
      ],
      checkin: { km: 112300, fuel: 35 },
      inspection: INSP_OK,
      // Quote prepared but not sent yet ("Por enviar").
      lines: [
        { type: "labor", description: "Diagnosis electrónica", qty: 1, unitPrice: 45 },
        { type: "part", description: "Sonda lambda", qty: 1, unitPrice: 85, warrantyMonths: 12 },
        { type: "labor", description: "Mano de obra — sustitución sonda", qty: 1, unitPrice: 45 },
      ],
    },
    {
      vehicleIdx: 2,
      status: "presupuesto_enviado",
      problem: "Revisión de frenos completa",
      updates: [
        ["recepcion", "Así ha llegado el coche.", 45, ["Frontal"]],
        ["diagnostico", "Las pastillas delanteras están al límite y los discos marcados. Recomendamos cambiar las dos cosas.", 40, ["Pastillas", "Disco marcado"]],
      ],
      quoteSentDaysAgo: 3, // waiting 3 days → "conviene recordarlo"
      checkin: { km: 54100, fuel: 80 },
      inspection: INSP_MIXED,
      thread: [
        { from: "shop", text: "Hemos recibido tu coche, te mantenemos informada.", hAgo: 46 },
        { from: "shop", text: "Ya tenemos el diagnóstico: hay que cambiar pastillas y discos delanteros. Te enviamos el presupuesto.", hAgo: 30 },
        { from: "customer", text: "Gracias. ¿El precio incluye IVA?", hAgo: 26 },
        { from: "shop", text: "Sí: en el presupuesto ves cada línea sin IVA y abajo el total con el IVA ya sumado.", hAgo: 25 },
        { from: "customer", text: "Perfecto. ¿Para cuándo estaría si lo apruebo hoy?", hAgo: 3, read: false },
      ],
      lines: [
        { type: "labor", description: "Mano de obra — frenos", qty: 2, unitPrice: 45 },
        { type: "part", description: "Pastillas de freno delanteras", qty: 1, unitPrice: 48, ...BRAKE_WARRANTY },
        { type: "part", description: "Discos de freno delanteros", qty: 2, unitPrice: 65, ...BRAKE_WARRANTY },
      ],
    },
    {
      vehicleIdx: 3,
      status: "aprobado",
      problem: "Cambio de embrague por patinamiento",
      updates: [
        ["recepcion", "Así ha llegado el coche.", 44, ["Frontal"]],
        ["diagnostico", "Probado en carretera: el embrague patina en marchas largas. Hay que cambiar el kit completo.", 38, []],
      ],
      checkin: { km: 89600, fuel: 50 },
      inspection: INSP_MIXED,
      lines: [
        { type: "labor", description: "Mano de obra — embrague", qty: 4, unitPrice: 45 },
        { type: "part", description: "Kit de embrague", qty: 1, unitPrice: 210, warrantyMonths: 24 },
      ],
    },
    {
      vehicleIdx: 4,
      status: "en_reparacion",
      problem: "Cambio de la correa de distribución",
      updates: [
        ["recepcion", "Así ha llegado el coche.", 43, ["Frontal", "Lateral"]],
        ["diagnostico", "Le toca cambio de correa por años. Aprovechamos para revisar la bomba de agua.", 36, []],
        ["reparacion", "Desmontada la correa vieja. La bomba de agua está bien, no hace falta cambiarla.", 26, ["Correa vieja", "Bomba de agua"]],
        ["reparacion", "Montado el kit nuevo. Queda ajustar la tensión, cerrar y probarlo.", 4, ["Kit nuevo"]],
      ],
      checkin: { km: 32000, fuel: 70 },
      thread: [
        { from: "shop", text: "Hemos recibido tu coche, te mantenemos informada.", hAgo: 48 },
        { from: "customer", text: "Buenos días, ¿habéis podido empezar con la distribución?", hAgo: 28 },
        { from: "shop", text: "Sí, estamos con ello. Aprovechamos para revisar la bomba de agua.", hAgo: 27 },
        { from: "customer", text: "¿Creéis que estará para el viernes?", hAgo: 1, read: false },
      ],
      lines: [
        { type: "labor", description: "Mano de obra — distribución", qty: 3, unitPrice: 45 },
        { type: "part", description: "Kit de distribución", qty: 1, unitPrice: 180, warrantyMonths: 24, warrantyKm: 60000 },
      ],
    },
    {
      vehicleIdx: 5,
      status: "en_reparacion",
      problem: "Revisión de los 120.000 km",
      updates: [
        ["recepcion", "Así ha llegado el coche.", 42, ["Frontal"]],
        ["reparacion", "Cambiados el aceite y el filtro. Queda revisar niveles.", 5, ["Filtro nuevo"]],
      ],
      checkin: { km: 121700, fuel: 40 },
      lines: [
        { type: "labor", description: "Mano de obra — revisión", qty: 2, unitPrice: 45 },
        { type: "part", description: "Aceite sintético 5W30 (1L)", qty: 4, unitPrice: 10 },
        { type: "part", description: "Filtro de aceite", qty: 1, unitPrice: 12 },
        // Customer said no to this one → "Aceptado en parte".
        { type: "part", description: "Escobillas limpiaparabrisas", qty: 1, unitPrice: 25, rejected: true },
      ],
    },
    {
      vehicleIdx: 6,
      status: "listo",
      problem: "Cambio de aceite y filtros",
      updates: [
        ["recepcion", "Así ha llegado el coche.", 20, ["Frontal"]],
        ["reparacion", "Aceite y filtro cambiados.", 6, ["Filtro nuevo"]],
        ["listo", "Terminado y probado. Listo para recoger.", 2, ["Coche listo"]],
      ],
      checkin: { km: 21500, fuel: 45 },
      thread: [
        { from: "shop", text: "Hemos recibido tu coche, te mantenemos informada.", hAgo: 20 },
        { from: "shop", text: "Tu coche ya está listo para recoger. ¡Te esperamos!", hAgo: 2 },
        { from: "customer", text: "Perfecto, paso esta tarde. ¡Gracias!", hAgo: 1 },
      ],
      lines: [
        { type: "labor", description: "Mano de obra — mantenimiento", qty: 1, unitPrice: 45 },
        { type: "part", description: "Aceite sintético 5W30 (1L)", qty: 4, unitPrice: 10 },
        { type: "part", description: "Filtro de aceite", qty: 1, unitPrice: 12 },
      ],
    },
    {
      vehicleIdx: 0,
      status: "entregado",
      problem: "Sustitución de pastillas y discos",
      checkin: { km: 76000, fuel: 55 },
      inspection: INSP_OK,
      invoiceStatus: "paid",
      review: { rating: 5, comment: "Rápidos y muy claros con el precio. Repetiré." },
      lines: [
        { type: "labor", description: "Mano de obra — frenos", qty: 2, unitPrice: 45, ...BRAKE_WARRANTY },
        { type: "part", description: "Pastillas de freno delanteras", qty: 1, unitPrice: 48, ...BRAKE_WARRANTY },
      ],
    },
    {
      vehicleIdx: 2,
      status: "entregado",
      problem: "Cambio de batería",
      invoiceStatus: "paid",
      review: { rating: 5, comment: "Me avisaron por WhatsApp cuando estaba listo. Muy cómodo." },
      lines: [
        { type: "labor", description: "Mano de obra", qty: 1, unitPrice: 30 },
        { type: "part", description: "Batería 70Ah", qty: 1, unitPrice: 95, warrantyMonths: 24 },
      ],
    },
    {
      vehicleIdx: 7,
      status: "entregado",
      problem: "Alineación y equilibrado",
      invoiceStatus: "paid",
      review: { rating: 4, comment: "Buen trato y sin esperas." },
      lines: [{ type: "labor", description: "Alineación y equilibrado", qty: 1, unitPrice: 70 }],
    },
    {
      // Delivered yesterday: billing data still to send to the gestoría.
      vehicleIdx: 4,
      status: "entregado",
      problem: "Cambio de neumáticos delanteros",
      ageDays: 1,
      invoiceStatus: "paid",
      paymentMethod: "bizum",
      billing: "to_send",
      lines: [
        { type: "part", description: "Neumático 205/55 R16", qty: 2, unitPrice: 78, warrantyMonths: 24 },
        { type: "labor", description: "Montaje y equilibrado", qty: 2, unitPrice: 15 },
      ],
    },
    {
      // Delivered 4 days ago: sent to the gestoría, not invoiced yet.
      vehicleIdx: 5,
      status: "entregado",
      problem: "Cambio de batería",
      ageDays: 4,
      invoiceStatus: "paid",
      paymentMethod: "efectivo",
      billing: "sent",
      lines: [
        { type: "part", description: "Batería 70Ah", qty: 1, unitPrice: 115, warrantyMonths: 24 },
        { type: "labor", description: "Mano de obra — batería", qty: 1, unitPrice: 20 },
      ],
    },
    {
      // Quote the customer turned down: car returned without the repair.
      vehicleIdx: 7,
      status: "entregado",
      problem: "Ruido en la suspensión trasera",
      ageDays: 6,
      checkin: { km: 64200, fuel: 50 },
      lines: [
        { type: "labor", description: "Mano de obra — suspensión", qty: 2, unitPrice: 45, rejected: true },
        { type: "part", description: "Amortiguadores traseros (par)", qty: 1, unitPrice: 190, rejected: true, warrantyMonths: 24 },
      ],
    },
  ],
  reminders: [
    { vehicleIdx: 0, label: "Cambio de aceite", dueInDays: -8, note: "Cada 15.000 km" },
    { vehicleIdx: 1, label: "Revisión de los 120.000 km", dueKmDelta: -3000 },
    { vehicleIdx: 4, label: "Próxima ITV", dueInDays: 12 },
    { vehicleIdx: 5, label: "Próxima ITV", dueInDays: 25 },
    { vehicleIdx: 7, label: "Revisión anual", dueInDays: 18 },
    { vehicleIdx: 2, label: "Rotación de neumáticos", dueInDays: 40 },
  ],
  // A lively week: today, tomorrow and the rest of the week (Sundays → Monday).
  // Service index: 0 aceite · 1 frenos · 2 embrague · 3 diagnóstico ·
  // 4 alineación · 5 batería · 6 distribución.
  appointments: [
    [0, 8, 30, "en_taller", "manual", 0],
    [0, 10, 0, "confirmada", "online", 3],
    [0, 12, 30, "programada", "manual", 1],
    [0, 16, 0, "confirmada", "online", 4],
    [0, 17, 30, "programada", "online", 5],
    [1, 9, 0, "confirmada", "manual", 0],
    [1, 11, 30, "programada", "online", 1],
    [1, 15, 0, "programada", "online", 3],
    [2, 9, 30, "confirmada", "manual", 6],
    [2, 12, 0, "programada", "online", 0],
    [3, 10, 0, "programada", "online", 4],
    [3, 16, 30, "programada", "manual", 2],
    [4, 9, 0, "programada", "online", 5],
    [5, 10, 30, "programada", "online", 0],
  ],
};

// AutoNorte — A Coruña (EUR, IVA 21%), Básico.
const AUTONORTE: TenantSeed = {
  priceFactor: 1,
  accent: "#0F766E",
  ownerName: "Manuel Rilo",
  tenant: {
    id: "tnt_autonorte",
    name: "AutoNorte",
    slug: "autonorte",
    accentColor: "#0F766E",
    planId: "plan_basico",
    status: "active",
    currency: "EUR",
    taxRate: 0.21,
    laborRate: 40,
    legalName: "AutoNorte Reparaciones S.L.U.",
    taxId: "B-15123456",
    email: "contacto@autonorte.es",
    phone: "981 456 789",
    googleReviewUrl: "https://g.page/r/autonorte-coruna/review",
    businessHours: weekHours("09:00", "18:30", "10:00", "13:30"),
    enabledModules: { stock: true, mensajes: false, recordatorios: true, resenas: true, reserva_online: true },
    locations: [
      {
        id: "loc_autonorte_1",
        tenantId: "tnt_autonorte",
        name: "A Coruña",
        address: "Av. Finisterre 45, 15004 A Coruña",
        phone: "981 456 789",
      },
    ],
    createdAt: daysAgo(640),
  },
  customers: [
    { name: "Brais Castro", phone: "636 101 202", email: "brais.castro@email.es" },
    { name: "Antía Souto", phone: "639 303 404", email: "antia.souto@email.es" },
    { name: "Noa Pérez", phone: "688 505 606", email: "noa.perez@email.es" },
    { name: "Iago Ferreiro", phone: "655 707 808", email: "iago.ferreiro@email.es" },
  ],
  vehicles: [
    { make: "Citroën", model: "C4", year: 2018, plate: "4521 HBV", km: 95200, color: "Gris", customerIdx: 0 },
    { make: "Ford", model: "Focus", year: 2016, plate: "8834 GLC", km: 134800, color: "Azul", customerIdx: 1 },
    { make: "Dacia", model: "Sandero", year: 2020, plate: "1290 JTR", km: 41300, color: "Blanco", customerIdx: 2 },
    { make: "Opel", model: "Corsa", year: 2019, plate: "6677 KDP", km: 58900, color: "Rojo", customerIdx: 3 },
  ],
  orders: [
    {
      vehicleIdx: 0,
      status: "recibido",
      problem: "Mantenimiento general y revisión",
      checkin: { km: 95200, fuel: 40 },
    },
    {
      vehicleIdx: 1,
      status: "presupuesto_enviado",
      problem: "Ruido en suspensión delantera",
      checkin: { km: 134800, fuel: 25, damage: true },
      inspection: INSP_MIXED,
      lines: [
        { type: "labor", description: "Mano de obra — suspensión", qty: 2, unitPrice: 40 },
        { type: "part", description: "Amortiguadores delanteros (par)", qty: 1, unitPrice: 140, warrantyMonths: 12 },
      ],
    },
    {
      vehicleIdx: 2,
      status: "en_reparacion",
      problem: "Cambio de aceite y filtros",
      checkin: { km: 41300, fuel: 65 },
      lines: [
        { type: "labor", description: "Mano de obra", qty: 1, unitPrice: 40 },
        { type: "part", description: "Aceite sintético 5W30 (4L)", qty: 4, unitPrice: 10 },
        { type: "part", description: "Filtro de aceite", qty: 1, unitPrice: 12 },
      ],
    },
    {
      vehicleIdx: 3,
      status: "entregado",
      problem: "Revisión de frenos y pastillas",
      checkin: { km: 58000, fuel: 50 },
      inspection: INSP_OK,
      invoiceStatus: "paid",
      review: { rating: 5, comment: "Trato cercano y precio justo." },
      lines: [
        { type: "labor", description: "Mano de obra — frenos", qty: 2, unitPrice: 40, ...BRAKE_WARRANTY },
        { type: "part", description: "Pastillas de freno delanteras", qty: 1, unitPrice: 48, ...BRAKE_WARRANTY },
      ],
    },
    {
      vehicleIdx: 0,
      status: "entregado",
      problem: "Cambio de batería",
      invoiceStatus: "pending",
      review: { rating: 3, comment: "Bien, aunque tardaron más de lo previsto." },
      lines: [
        { type: "labor", description: "Mano de obra", qty: 1, unitPrice: 25 },
        { type: "part", description: "Batería 70Ah", qty: 1, unitPrice: 95, warrantyMonths: 24 },
      ],
    },
  ],
  reminders: [
    { vehicleIdx: 1, label: "Revisión de los 135.000 km", dueKmDelta: -200 },
    { vehicleIdx: 0, label: "Cambio de aceite", dueInDays: -3 },
    { vehicleIdx: 2, label: "Próxima ITV", dueInDays: 30 },
  ],
};

// Taller Reyes — CDMX (MXN, IVA 16%), Premium. Prices scaled ~x20.
const REYES: TenantSeed = {
  priceFactor: 20,
  accent: "#B45309",
  ownerName: "Ricardo Reyes",
  tenant: {
    id: "tnt_reyes",
    name: "Taller Reyes",
    slug: "reyes",
    accentColor: "#B45309",
    planId: "plan_premium",
    status: "active",
    currency: "MXN",
    taxRate: 0.16,
    laborRate: 900,
    legalName: "Servicio Automotriz Reyes S.A. de C.V.",
    taxId: "SAR240115AB9",
    email: "contacto@tallerreyes.mx",
    phone: "55 1234 5678",
    googleReviewUrl: "https://g.page/r/taller-reyes-cdmx/review",
    businessHours: weekHours("08:00", "19:00", "09:00", "15:00"),
    locations: [
      {
        id: "loc_reyes_1",
        tenantId: "tnt_reyes",
        name: "Ciudad de México",
        address: "Av. Insurgentes Sur 1234, Col. Del Valle, 03100 CDMX",
        phone: "55 1234 5678",
      },
    ],
    createdAt: daysAgo(300),
    enabledModules: { stock: true, mensajes: true, recordatorios: true, resenas: true, reserva_online: true },
  },
  customers: [
    { name: "José Luis Hernández", phone: "55 8123 4567", email: "joseluis.hernandez@email.mx" },
    { name: "María Fernanda Cruz", phone: "55 8234 5678", email: "mariafernanda.cruz@email.mx" },
    { name: "Ricardo Mendoza", phone: "55 8345 6789", email: "ricardo.mendoza@email.mx" },
    { name: "Alejandra Ramírez", phone: "55 8456 7890", email: "alejandra.ramirez@email.mx" },
  ],
  vehicles: [
    { make: "Nissan", model: "Versa", year: 2020, plate: "NXP-12-34", km: 62500, color: "Gris", customerIdx: 0 },
    { make: "Chevrolet", model: "Aveo", year: 2019, plate: "MVR-78-90", km: 88200, color: "Blanco", customerIdx: 1 },
    { make: "Volkswagen", model: "Jetta", year: 2021, plate: "PKL-45-67", km: 35400, color: "Negro", customerIdx: 2 },
    { make: "Toyota", model: "Hilux", year: 2018, plate: "NCT-23-45", km: 110600, color: "Plata", customerIdx: 3 },
    { make: "Kia", model: "Rio", year: 2022, plate: "RST-89-01", km: 21800, color: "Rojo", customerIdx: 0 },
  ],
  orders: [
    {
      vehicleIdx: 0,
      status: "recibido",
      problem: "Servicio mayor de los 60.000 km",
      checkin: { km: 62500, fuel: 50 },
    },
    {
      vehicleIdx: 1,
      status: "presupuesto_enviado",
      problem: "Frenos rechinando al frenar",
      customerMessage: "¿Tienen garantía las balatas?",
      checkin: { km: 88200, fuel: 30 },
      inspection: INSP_MIXED,
      lines: [
        { type: "labor", description: "Mano de obra — frenos", qty: 2, unitPrice: 45 },
        { type: "part", description: "Balatas delanteras", qty: 1, unitPrice: 48, ...BRAKE_WARRANTY },
      ],
    },
    {
      vehicleIdx: 2,
      status: "aprobado",
      problem: "Cambio de clutch por desgaste",
      checkin: { km: 35400, fuel: 70, damage: true },
      inspection: INSP_OK,
      lines: [
        { type: "labor", description: "Mano de obra — clutch", qty: 4, unitPrice: 45 },
        { type: "part", description: "Kit de clutch", qty: 1, unitPrice: 210, warrantyMonths: 24 },
      ],
    },
    {
      vehicleIdx: 3,
      status: "en_reparacion",
      problem: "Afinación mayor y cambio de aceite",
      checkin: { km: 110600, fuel: 45 },
      lines: [
        { type: "labor", description: "Mano de obra — afinación", qty: 2, unitPrice: 45 },
        { type: "part", description: "Aceite sintético 5W30 (5L)", qty: 5, unitPrice: 10 },
        { type: "part", description: "Bujías (juego x4)", qty: 1, unitPrice: 32 },
      ],
    },
    {
      vehicleIdx: 4,
      status: "entregado",
      problem: "Cambio de balatas delanteras",
      checkin: { km: 21000, fuel: 60 },
      inspection: INSP_OK,
      invoiceStatus: "paid",
      review: { rating: 5, comment: "Excelente servicio, muy profesionales." },
      lines: [
        { type: "labor", description: "Mano de obra — frenos", qty: 2, unitPrice: 45, ...BRAKE_WARRANTY },
        { type: "part", description: "Balatas delanteras", qty: 1, unitPrice: 48, ...BRAKE_WARRANTY },
      ],
    },
    {
      vehicleIdx: 0,
      status: "entregado",
      problem: "Servicio menor",
      invoiceStatus: "pending",
      review: { rating: 4, comment: "Todo bien." },
      lines: [
        { type: "labor", description: "Mano de obra", qty: 1, unitPrice: 45 },
        { type: "part", description: "Filtro de aceite", qty: 1, unitPrice: 12 },
      ],
    },
  ],
  reminders: [
    { vehicleIdx: 3, label: "Afinación mayor", dueInDays: -10, note: "Cada 20.000 km" },
    { vehicleIdx: 0, label: "Servicio de los 65.000 km", dueKmDelta: -1500 },
    { vehicleIdx: 2, label: "Verificación vehicular", dueInDays: 20 },
  ],
};

// Build a 7-day business-hours array (Mon–Sun). Saturday uses the short range,
// Sunday is closed.
function weekHours(
  open: string,
  close: string,
  satOpen: string,
  satClose: string,
) {
  return [
    { open: true, from: open, to: close }, // Mon
    { open: true, from: open, to: close }, // Tue
    { open: true, from: open, to: close }, // Wed
    { open: true, from: open, to: close }, // Thu
    { open: true, from: open, to: close }, // Fri
    { open: true, from: satOpen, to: satClose }, // Sat
    { open: false, from: "00:00", to: "00:00" }, // Sun
  ];
}

// ---- Entry points ----------------------------------------------------------

export function seedIfEmpty(): void {
  if (typeof window === "undefined") return;
  // Version-aware: when the seed shape changes we wipe & reseed so the demo
  // always reflects the latest data.
  if (readRaw(SEED_FLAG) === SEED_VERSION) return;
  clearAll();
  doSeed();
}

function doSeed(): void {
  PLANS.forEach((p) => plansRepo.create(p));

  // System superadmin (global users collection).
  usersRepo.create({
    tenantId: null,
    name: "Superadmin",
    email: "admin@easytaller.app",
    role: "superadmin",
  } as Omit<User, "id">);

  seedTenant(EASYTECH);
  // SaaS mode shows several shops; the demo is a single shop.
  if (!IS_DEMO) {
    seedTenant(AUTONORTE);
    seedTenant(REYES);
  }

  writeRaw(SEED_FLAG, SEED_VERSION);
}

export function resetDemo(): void {
  clearAll();
  doSeed();
}
