import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Car,
  Calendar,
  FileText,
  Banknote,
  BellRing,
  Star,
  Activity,
  Boxes,
  MessageCircle,
  CalendarClock,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/base/PageHeader";
import { StatCard } from "@/components/base/StatCard";
import { DataCard } from "@/components/base/DataCard";
import { StatusBadge } from "@/components/base/StatusBadge";
import { averageRating } from "@/lib/reviews";
import { useAuth } from "@/lib/auth/AuthContext";
import {
  appointmentsRepo,
  customersRepo,
  invoicesRepo,
  vehiclesRepo,
  workOrdersRepo,
} from "@/lib/db";
import { dueReminders } from "@/lib/reminders";
import { lowStockCount } from "@/lib/stock";
import { listNotifications, relativeTime } from "@/lib/notifications";
import { formatCurrency, formatTime, isToday } from "@/lib/format";
import { isModuleEnabled } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { createOrderFromAppointment } from "@/lib/appointments";
import { confirmByWhatsApp, ProposeTimeDialog, whenLabel } from "@/components/app/appointmentActions";
import { toast } from "sonner";
import type { Appointment, AppNotification } from "@/types";

export const Route = createFileRoute("/app/")({
  component: AppDashboard,
});

const IN_SHOP = new Set([
  "recibido",
  "diagnostico",
  "presupuesto_enviado",
  "aprobado",
  "en_reparacion",
  "listo",
]);

const NOTIF_ICON: Record<AppNotification["type"], LucideIcon> = {
  cita: Calendar,
  presupuesto: FileText,
  estado: Activity,
  recordatorio: BellRing,
  resena: Star,
};

function AppDashboard() {
  const { ready, tenant } = useAuth();
  const [stats, setStats] = useState({
    inShop: 0,
    todayAppointments: 0,
    pendingQuotes: 0,
    monthRevenue: 0,
    overdueReminders: 0,
    avgRating: 0,
    lowStock: 0,
  });
  const [agenda, setAgenda] = useState<Appointment[]>([]);
  const [activity, setActivity] = useState<AppNotification[]>([]);
  const [pending, setPending] = useState<Appointment[]>([]);
  const [proposing, setProposing] = useState<Appointment | null>(null);
  const [version, setVersion] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (!ready || !tenant) return;
    const orders = workOrdersRepo.list(tenant.id);
    const appts = appointmentsRepo.list(tenant.id);
    const invoices = invoicesRepo.list(tenant.id);
    setStats({
      inShop: orders.filter((o) => IN_SHOP.has(o.status)).length,
      todayAppointments: appts.filter((a) => isToday(a.scheduledAt)).length,
      pendingQuotes: orders.filter((o) => o.status === "presupuesto_enviado")
        .length,
      monthRevenue: invoices
        .filter((i) => {
          if (i.status !== "paid") return false;
          const d = new Date(i.createdAt);
          const now = new Date();
          return (
            d.getFullYear() === now.getFullYear() &&
            d.getMonth() === now.getMonth()
          );
        })
        .reduce((s, i) => s + i.total, 0),
      overdueReminders: dueReminders(tenant.id).length,
      avgRating: averageRating(tenant.id),
      lowStock: lowStockCount(tenant.id),
    });
    setAgenda(
      appts
        .filter((a) => isToday(a.scheduledAt))
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
    );
    setPending(
      appts
        .filter((a) => a.status === "pendiente")
        .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
    );
    setActivity(listNotifications(tenant.id).slice(0, 6));
  }, [ready, tenant, version]);

  const refresh = () => setVersion((v) => v + 1);
  const customerOf = (a: Appointment) =>
    tenant && a.customerId ? customersRepo.getById(tenant.id, a.customerId) : undefined;
  const vehicleOf = (a: Appointment) =>
    tenant && a.vehicleId ? vehiclesRepo.getById(tenant.id, a.vehicleId) : undefined;

  // The car is at the door: open its order straight on the reception form.
  const arrived = (a: Appointment) => {
    if (!tenant) return;
    const order = createOrderFromAppointment(tenant, a);
    if (!order) {
      toast.error("La cita necesita cliente y vehículo. Complétala en Citas.");
      return;
    }
    navigate({ to: "/app/ordenes/$id", params: { id: order.id }, search: { recepcion: true } });
  };

  const labelFor = (a: Appointment) => {
    if (!tenant) return { customer: "—", vehicle: "—" };
    const customer = a.customerId
      ? customersRepo.getById(tenant.id, a.customerId)
      : undefined;
    const vehicle = a.vehicleId
      ? vehiclesRepo.getById(tenant.id, a.vehicleId)
      : undefined;
    return {
      customer: customer?.name ?? "Cita sin cliente",
      vehicle: vehicle ? `${vehicle.make} ${vehicle.model} · ${vehicle.plate}` : "—",
    };
  };

  return (
    <div>
      <PageHeader
        title="Inicio"
        description={tenant ? `Resumen de ${tenant.name}.` : "Resumen del taller."}
      />
      {tenant && pending.length > 0 && (
        <DataCard title={`Citas por confirmar (${pending.length})`} className="mb-4">
          <ul className="-my-1 divide-y divide-border-subtle">
            {pending.map((a) => {
              const { customer, vehicle } = labelFor(a);
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">{customer}</p>
                    <p className="text-xs text-muted-foreground">{vehicle}</p>
                    <p className="text-xs text-foreground first-letter:uppercase">
                      {whenLabel(a.scheduledAt)}
                      {a.proposed && " · esperando su respuesta"}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      className="h-8 bg-[#25D366] text-white hover:bg-[#1ebe5b]"
                      onClick={() => {
                        confirmByWhatsApp(tenant, a, customerOf(a), vehicleOf(a));
                        refresh();
                      }}
                    >
                      <MessageCircle strokeWidth={1.75} className="h-3.5 w-3.5" />
                      Confirmar
                    </Button>
                    <Button size="sm" variant="outline" className="h-8" onClick={() => setProposing(a)}>
                      <CalendarClock strokeWidth={1.5} className="h-3.5 w-3.5" />
                      Otra hora
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </DataCard>
      )}
      {(() => {
        // Only show the figures of the modules this shop has switched on.
        const on = (m: string) => isModuleEnabled(tenant, m);
        const cards: Array<{ key: string; to?: string; node: React.ReactNode }> = [
          {
            key: "inShop",
            to: "/app/ordenes",
            node: <StatCard label="Coches en taller" value={stats.inShop} icon={Car} />,
          },
          {
            key: "today",
            to: "/app/citas",
            node: <StatCard label="Citas de hoy" value={stats.todayAppointments} icon={Calendar} />,
          },
        ];
        if (on("recordatorios"))
          cards.push({
            key: "reminders",
            to: "/app/recordatorios",
            node: <StatCard label="Avisos vencidos" value={stats.overdueReminders} icon={BellRing} />,
          });
        if (on("presupuestos"))
          cards.push({
            key: "quotes",
            to: "/app/presupuestos",
            node: <StatCard label="Presupuestos pendientes" value={stats.pendingQuotes} icon={FileText} />,
          });
        if (on("facturacion"))
          cards.push({
            key: "revenue",
            to: "/app/facturacion",
            node: (
              <StatCard
                label="Ingresos del mes"
                value={formatCurrency(stats.monthRevenue, tenant?.currency)}
                icon={Banknote}
              />
            ),
          });
        if (on("resenas"))
          cards.push({
            key: "rating",
            to: "/app/resenas",
            node: (
              <StatCard
                label="Valoración media"
                value={stats.avgRating > 0 ? `${stats.avgRating.toFixed(1)} / 5` : "—"}
                icon={Star}
              />
            ),
          });
        if (on("stock"))
          cards.push({
            key: "stock",
            to: "/app/stock",
            node: <StatCard label="Recambios por pedir" value={stats.lowStock} icon={Boxes} />,
          });
        return (
          <div
            className={cn(
              "grid grid-cols-2 gap-4",
              cards.length === 3 ? "sm:grid-cols-3" : "lg:grid-cols-4",
            )}
          >
            {cards.map((c, i) => (
              <Link
                key={c.key}
                to={c.to as "/app"}
                className={cn(
                  "rounded-xl",
                  // An odd card count on mobile: let the last one span the row.
                  cards.length % 2 === 1 && i === cards.length - 1 && "col-span-2 sm:col-span-1",
                )}
              >
                {c.node}
              </Link>
            ))}
          </div>
        );
      })()}

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <DataCard title="Hoy llegan">
          {agenda.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay citas para hoy.
            </p>
          ) : (
            <ul className="-my-1 divide-y divide-border-subtle">
              {agenda.map((a) => {
                const { customer, vehicle } = labelFor(a);
                return (
                  <li key={a.id} className="flex items-center gap-3 py-3">
                    <Link
                      to="/app/citas"
                      className="flex min-w-0 flex-1 items-center gap-3 rounded-lg hover:bg-background-muted"
                    >
                      <span className="shrink-0 font-mono text-sm tabular-nums text-foreground">
                        {formatTime(a.scheduledAt)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{customer}</p>
                        <p className="truncate text-xs text-muted-foreground">{vehicle}</p>
                      </div>
                    </Link>
                    {a.workOrderId ? (
                      <Button asChild size="sm" variant="outline" className="h-8">
                        <Link to="/app/ordenes/$id" params={{ id: a.workOrderId }}>
                          Ver orden
                        </Link>
                      </Button>
                    ) : a.status === "programada" || a.status === "confirmada" ? (
                      <Button size="sm" className="h-8" onClick={() => arrived(a)}>
                        <Car strokeWidth={1.5} className="h-3.5 w-3.5" />
                        Ha llegado
                      </Button>
                    ) : (
                      <StatusBadge status={a.status} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </DataCard>
        <DataCard title="Actividad reciente">
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay actividad reciente todavía.
            </p>
          ) : (
            <ul className="-my-1 divide-y divide-border-subtle">
              {activity.map((n) => {
                const Icon = NOTIF_ICON[n.type] ?? Activity;
                const row = (
                  <div className="flex items-start gap-3 py-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background-subtle text-muted-foreground">
                      <Icon strokeWidth={1.5} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {n.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {relativeTime(n.createdAt)}
                      </p>
                    </div>
                  </div>
                );
                return (
                  <li key={n.id}>
                    {n.link ? (
                      <Link
                        to={n.link as "/app"}
                        className="block rounded-lg transition-colors hover:bg-background-muted"
                      >
                        {row}
                      </Link>
                    ) : (
                      row
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </DataCard>
      </div>
      {tenant && (
        <ProposeTimeDialog
          tenant={tenant}
          appt={proposing}
          customer={proposing ? customerOf(proposing) : undefined}
          onClose={() => setProposing(null)}
          onSent={refresh}
        />
      )}
    </div>
  );
}
