// Acciones sobre una cita pendiente (confirmar o proponer otra hora por
// WhatsApp), compartidas entre la agenda y el inicio.

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { confirmAppointment, proposeAppointmentTime } from "@/lib/appointments";
import { appointmentConfirmedMessage, appointmentProposalMessage, whatsappUrl } from "@/lib/whatsapp";
import { formatTime } from "@/lib/format";
import type { Appointment, Customer, Tenant, Vehicle } from "@/types";
import { toast } from "sonner";

export function whenLabel(iso: string): string {
  const day = new Intl.DateTimeFormat("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(iso));
  return `${day} a las ${formatTime(iso)}`;
}

/** YYYY-MM-DD in local time. */
export function toDateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Confirm a pending request and open WhatsApp with the message for the customer. */
export function confirmByWhatsApp(
  tenant: Tenant,
  appt: Appointment,
  customer?: Customer,
  vehicle?: Vehicle,
): void {
  window.open(
    whatsappUrl(
      customer?.phone,
      appointmentConfirmedMessage({
        customerName: customer?.name,
        tenantName: tenant.name,
        when: whenLabel(appt.scheduledAt),
        plate: vehicle?.plate,
      }),
    ),
    "_blank",
  );
  confirmAppointment(tenant.id, appt);
  toast.success("Cita confirmada");
}

export function ProposeTimeDialog({
  tenant,
  appt,
  customer,
  onClose,
  onSent,
}: {
  tenant: Tenant;
  appt: Appointment | null;
  customer?: Customer;
  onClose: () => void;
  onSent: (dateKey: string) => void;
}) {
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  useEffect(() => {
    if (!appt) return;
    setDate(toDateKey(new Date(appt.scheduledAt)));
    setTime(formatTime(appt.scheduledAt));
  }, [appt]);

  const send = () => {
    if (!appt || !date || !time) return;
    const iso = new Date(`${date}T${time}`).toISOString();
    window.open(
      whatsappUrl(
        customer?.phone,
        appointmentProposalMessage({
          customerName: customer?.name,
          tenantName: tenant.name,
          when: whenLabel(iso),
        }),
      ),
      "_blank",
    );
    proposeAppointmentTime(tenant.id, appt, iso);
    toast.success("Propuesta enviada. Cuando el cliente diga que sí, pulsa Confirmar.");
    onClose();
    onSent(date);
  };

  return (
    <Dialog open={!!appt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Proponer otra hora</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Se abrirá WhatsApp con la propuesta para {customer?.name ?? "el cliente"}. La cita sigue
          pendiente hasta que te diga que sí.
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="p-date">Día</Label>
            <Input id="p-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="p-time">Hora</Label>
            <Input id="p-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={send} disabled={!date || !time}>
            <MessageCircle strokeWidth={1.5} />
            Enviar por WhatsApp
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
