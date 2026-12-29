// Talleo — Domain model types.
// Identifiers and type names in English; product copy lives in the UI in Spanish.

export type Role = "superadmin" | "owner" | "staff" | "mechanic";
export type PlanTier = "basico" | "pro" | "premium";

export interface Plan {
  id: string;
  name: string;
  tier: PlanTier;
  priceMonthly: number;
  limits: { maxOrders: number; maxUsers: number; maxPhotosPerOrder: number };
}

export interface Location {
  id: string;
  tenantId: string;
  name: string;
  address?: string;
  phone?: string;
}

/** Opening hours for a single weekday (index 0 = Monday … 6 = Sunday). */
export interface BusinessDay {
  open: boolean;
  from: string; // "09:00"
  to: string; // "18:00"
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  accentColor: string; // overrides --talleo-accent for this shop
  planId: string;
  status: "active" | "suspended";
  currency: string; // e.g. 'EUR'
  taxRate: number; // e.g. 0.21
  laborRate?: number; // labor price per hour, without IVA (e.g. 45)
  diagnosisPrice?: number; // diagnosis fee without IVA, added to every quote (0/empty = none)
  diagnosisWaived?: boolean; // the fee is not charged if the customer accepts the repair
  // What a mechanic may do with quotes (set in Equipo).
  mechanicCanAddLines?: boolean;
  mechanicCanSeePrices?: boolean;
  quoteValidityDays?: number; // how long a quote is valid (shown on every quote)
  locations: Location[];
  createdAt: string;
  // Configuration (set from /app/configuracion). All optional.
  legalName?: string; // razón social — used on invoices
  taxId?: string; // NIF / CIF / RFC — used on invoices
  email?: string;
  phone?: string;
  logoUrl?: string; // base64 image; falls back to the "Talleo" wordmark
  businessHours?: BusinessDay[]; // length 7, Monday → Sunday
  googleReviewUrl?: string; // public Google review link offered to happy customers
  // Optional modules enabled/disabled per shop (Configuración → Módulos).
  // Missing key = enabled by default. Core modules are always on.
  enabledModules?: Partial<Record<string, boolean>>;
}

export interface User {
  id: string;
  tenantId: string | null; // null = system superadmin
  name: string;
  email: string;
  role: Role;
  locationId?: string;
  active?: boolean; // default true; inactive users cannot log in or be assigned
}

export interface Customer {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  // Billing data (optional): needed when the customer wants an invoice in the
  // name of a company or self-employed person.
  taxId?: string; // NIF / CIF
  address?: string; // fiscal address
  dataConsentAt?: string; // when the customer accepted the data-protection terms
  createdAt: string;
}

export type FuelType =
  | "gasolina"
  | "diesel"
  | "electrico"
  | "hibrido"
  | "glp"
  | "otro";

export type Transmission = "manual" | "automatico";

export interface Vehicle {
  id: string;
  tenantId: string;
  customerId: string;
  accessCode: string; // stable 6-char public code for the permanent cartilla (/v/:code)
  plate: string;
  make: string;
  model: string;
  year: number;
  km: number;
  vin?: string;
  color?: string;
  notes?: string;
  // Extended technical sheet (all optional).
  fuelType?: FuelType;
  transmission?: Transmission;
  displacementCc?: number; // engine displacement in cc
  powerHp?: number; // power in horsepower
  // Vehicle-level photo gallery, independent from work-order photos.
  photos?: Photo[];
  coverPhotoId?: string; // id of the photo shown as the cartilla cover
  // Documents and expiry dates (ITV, insurance, road tax, …).
  documents?: VehicleDocument[];
}

export type VehicleDocumentType =
  | "itv"
  | "seguro"
  | "impuesto"
  | "permiso"
  | "ficha_tecnica"
  | "otro";

export interface VehicleDocument {
  id: string;
  tenantId: string;
  vehicleId: string;
  type: VehicleDocumentType;
  label?: string; // custom name when type === "otro"
  expiryDate?: string; // ISO date — drives the vigente/por vencer/vencido badge
  note?: string;
  fileBase64?: string; // compressed image of the document (optional)
  fileName?: string;
  notified?: boolean; // true once it emitted its expiry notification
  createdAt: string;
}

export type WorkOrderStatus =
  | "recibido"
  | "diagnostico"
  | "presupuesto_enviado"
  | "aprobado"
  | "en_reparacion"
  | "listo"
  | "entregado"
  | "cancelado";

export interface QuoteItem {
  id: string;
  type: "labor" | "part";
  description: string;
  qty: number;
  unitPrice: number;
  approval: "pending" | "approved" | "rejected";
  warrantyMonths?: number; // optional warranty in months for this line
  warrantyKm?: number; // optional warranty in kilometres for this line
  partId?: string; // links a "part" line to its catalog Part, to decrement stock
  diagnosis?: boolean; // the diagnosis fee line (always charged unless waived)
  needsPrice?: boolean; // added without a price (e.g. by a mechanic): someone must price it
}

export interface Photo {
  id: string;
  url: string; // base64
  label: "recepcion" | "antes" | "despues" | "detalle";
  note?: string;
  createdAt: string;
}

export interface BodyDamageMark {
  x: number;
  y: number;
  note?: string;
}

export interface CheckIn {
  km: number;
  fuelLevel: number; // 0-100
  bodyDamage: BodyDamageMark[];
  customerSignature?: string; // base64 signature
  // "No necesito presupuesto si no supera X €" (IVA incluido), signed with the same signature.
  waiverLimit?: number;
  createdAt: string;
}

export interface InspectionItem {
  id: string;
  name: string; // e.g. 'Pastillas de freno'
  status: "ok" | "atencion" | "critico";
  note?: string;
  photoId?: string;
}

export interface Inspection {
  items: InspectionItem[];
  createdAt: string;
  hidden?: boolean; // still being filled in: the customer doesn't see it
}

export type RepairPhase = "recepcion" | "diagnostico" | "reparacion" | "listo";

/** One entry of the repair diary: what was done, with photos. */
export interface OrderUpdate {
  id: string;
  phase: RepairPhase;
  text: string;
  photoIds: string[]; // photos of the order that belong to this entry
  visible: boolean; // false = internal note, never shown to the customer
  createdAt: string;
}

export interface OrderMessage {
  id: string;
  from: "shop" | "customer";
  text: string;
  createdAt: string;
  // Whether the recipient has read this message. In the shop inbox, "unread"
  // means customer messages (from: 'customer') with read falsy.
  read?: boolean;
  // True when this shop message was produced automatically by an Agent (the
  // simulated AI inbox assistant) rather than typed by a human.
  sentByAgent?: boolean;
}

/** Single intent rule for an Agent: a trigger phrase → canned response. */
export interface AgentReplyRule {
  id: string;
  trigger: string; // comma-separated keywords/phrases that fire this reply
  response: string;
}

// Weekly response schedule. day index 0 = Monday … 6 = Sunday.
export interface AgentResponseHour {
  day: number;
  enabled: boolean;
  from: string; // "HH:mm"
  to: string; // "HH:mm"
}

// Which tenant data the agent may read to answer (all simulated / local).
export interface AgentDataAccess {
  vehiculos: boolean;
  presupuestos: boolean;
  servicios: boolean;
  agenda: boolean;
  ordenes: boolean;
  facturas: boolean;
}

// A context document the agent can search by keyword. For .txt/.md we keep the
// full `text`; other types store only name/type (processed fully in production).
export interface AgentContextDoc {
  id: string;
  name: string;
  type: string;
  text?: string;
  createdAt: string;
}

/**
 * Agent — a simulated AI assistant that can attend the message inbox of a shop.
 * In production its behaviour would be driven by an LLM using `instructions`;
 * here it answers by local intent rules (`replies`). Everything is simulated.
 */
export interface Agent {
  id: string;
  tenantId: string;
  name: string;
  purpose: string; // role / purpose, e.g. "Recepción y primer contacto"
  tone: string; // "cercano" | "profesional" | "formal" | "directo"
  instructions: string; // free text — its behaviour in a real AI setup
  status: "active" | "paused";
  replies: AgentReplyRule[];
  handoffMessage: string; // sent when no intent matches, then hands off to human
  // Schedule & timezone (replaces the old simple `schedule`).
  timezone?: string; // IANA, e.g. "Europe/Madrid"
  available247?: boolean; // when true, responds at any hour
  responseHours?: AgentResponseHour[]; // weekly schedule (index 0 = Monday)
  offHoursMessage?: string; // optional message sent outside response hours
  // What data the agent may read to build smart replies.
  dataAccess?: AgentDataAccess;
  // Context documents searched by keyword when no intent matches.
  contextDocs?: AgentContextDoc[];
  createdAt: string;
}

export interface WorkOrder {
  id: string;
  tenantId: string;
  locationId: string;
  customerId: string;
  vehicleId: string;
  mechanicId?: string;
  status: WorkOrderStatus;
  problemDescription: string;
  internalNotes?: string; // NOT visible to the customer
  accessCode: string; // 6-char code for the guest view
  items: QuoteItem[];
  photos: Photo[];
  updates?: OrderUpdate[]; // repair diary (missing on older orders)
  checkIn?: CheckIn;
  inspection?: Inspection;
  messages: OrderMessage[];
  // Who currently attends this conversation: the Agent (auto-replies) or a
  // human. Defaults to 'agent' when an active agent exists, else 'human'.
  handledBy?: "agent" | "human";
  // Customer's signed decision on the quote (approval view).
  quoteApproval?: { signature: string; decidedAt: string };
  // When the quote was last sent to the customer (for "waiting X days").
  quoteSentAt?: string;
  // When the approved parts were taken out of stock (on "Listo"), so it only
  // happens once.
  stockUsedAt?: string;
  // How the customer paid, asked when the car is handed back.
  paymentMethod?: PaymentMethod;
  paidAt?: string;
  estimatedReadyAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id: string;
  tenantId: string;
  workOrderId: string;
  number: string;
  items: QuoteItem[];
  subtotal: number;
  tax: number;
  total: number;
  status: "pending" | "paid" | "partial"; // payment
  paymentMethod?: PaymentMethod;
  paidAmount?: number; // amount collected so far
  // EasyTaller doesn't issue invoices (Verifactu): it prepares the billing data
  // and the shop's gestoría / invoicing program makes the invoice.
  sentAt?: string; // when the data was sent to the gestoría
  externalNumber?: string; // invoice number in the shop's own program
  createdAt: string;
}

export type PaymentMethod = "efectivo" | "tarjeta" | "bizum" | "transferencia";

export type AppointmentStatus =
  | "pendiente" // online request, waiting for the shop to confirm
  | "programada"
  | "confirmada"
  | "en_taller"
  | "completada"
  | "no_show";

export interface Appointment {
  id: string;
  tenantId: string;
  locationId: string;
  customerId?: string;
  vehicleId?: string;
  serviceIds: string[];
  scheduledAt: string;
  status: AppointmentStatus;
  source: "manual" | "online";
  proposed?: boolean; // the shop proposed another time and waits for the customer
  notes?: string;
  // Set when the car is received and a work order is created from this appointment.
  workOrderId?: string;
}

export interface Service {
  id: string;
  tenantId: string;
  name: string;
  // Price shown on the website, IVA included. Computed from the labor hours ×
  // the shop's hourly rate + the parts it usually needs (see lib/catalog).
  basePrice: number;
  estimatedMinutes: number; // agenda duration
  laborHours?: number; // labor hours charged in a quote
  parts?: ServicePart[]; // parts it usually needs
}

export interface ServicePart {
  partId: string;
  qty: number;
}

export interface Part {
  id: string;
  tenantId: string;
  name: string;
  price: number; // sale price, without IVA
  sku?: string;
  cost?: number; // purchase price, without IVA
  supplier?: string; // who it's ordered from (name, phone, web… free text)
  // Inventory (Stock module). All optional so existing catalog data is valid.
  stockQty?: number; // current units on hand
  minStock?: number; // minimum desired units; at or below → "bajo stock"
  location?: string; // warehouse location, e.g. "Estante A-3"
  lowStockNotified?: boolean; // true once it emitted its low-stock notification
}

export interface AppNotification {
  id: string;
  tenantId: string;
  type: "cita" | "presupuesto" | "estado" | "recordatorio" | "resena";
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
  link?: string; // destination route, e.g. "/app/ordenes/abc"
}

export interface Review {
  id: string;
  tenantId: string;
  orderId: string;
  customerId: string;
  vehicleId: string;
  rating: number; // 1–5
  comment?: string;
  createdAt: string;
}

export interface MaintenanceReminder {
  id: string;
  tenantId: string;
  vehicleId: string;
  customerId: string;
  label: string; // e.g. "Cambio de aceite"
  dueDate?: string; // ISO date — due when reached
  dueKm?: number; // odometer target — due when vehicle.km >= dueKm
  note?: string;
  status: "pending" | "done" | "dismissed";
  notified?: boolean; // true once it emitted its overdue notification
  createdAt: string;
}
