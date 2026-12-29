// EasyTaller — Seguimiento de la reparación dentro de la ficha de orden. El
// taller va apuntando lo que hace, con fotos, y decide en cada entrada si la ve
// el cliente. La revisión de puntos vive en la fase de Diagnóstico.

import { useEffect, useState } from "react";
import { Eye, EyeOff, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { DataCard } from "@/components/base/DataCard";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { InspectionEditor } from "@/components/app/InspectionEditor";
import { PhotoPicker } from "@/components/app/PhotoPicker";
import {
  MAX_ORDER_PHOTOS,
  PHASE_LABELS,
  REPAIR_PHASES,
  addOrderUpdate,
  editOrderUpdate,
  orderUpdates,
  phaseForStatus,
  removeOrderUpdate,
  updatePhotos,
} from "@/lib/progress";
import { formatDateTime } from "@/lib/format";
import type { OrderUpdate, RepairPhase, Tenant, WorkOrder } from "@/types";
import { toast } from "sonner";

const PLACEHOLDER: Record<RepairPhase, string> = {
  recepcion: "Ej.: Llega con un golpe en la puerta derecha y un faro roto.",
  diagnostico: "Ej.: Hemos encontrado una fuga en la bomba de agua. Hay que cambiarla.",
  reparacion: "Ej.: Cambiadas las pastillas delanteras. Quedan los discos y probarlo.",
  listo: "Ej.: Terminado y probado en carretera.",
};

export function ProgressCard({
  order,
  tenant,
  onSaved,
  onNotify,
}: {
  order: WorkOrder;
  tenant: Tenant;
  onSaved: () => void;
  onNotify: () => void; // offer the "hay novedades" WhatsApp
}) {
  const current = phaseForStatus(order.status);
  const [phase, setPhase] = useState<RepairPhase>(current);
  const [text, setText] = useState("");
  const [urls, setUrls] = useState<string[]>([]);
  const [visible, setVisible] = useState(true);
  const [removing, setRemoving] = useState<OrderUpdate | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  // The phase follows the car's status; it can still be changed by hand.
  useEffect(() => setPhase(current), [current]);

  const updates = orderUpdates(order);
  const empty = !text.trim() && urls.length === 0;

  const publish = (notify: boolean) => {
    const ok = addOrderUpdate(tenant.id, order.id, { phase, text, photoUrls: urls, visible });
    if (!ok) {
      toast.error("No queda espacio para guardar. Borra alguna foto y vuelve a probar.");
      return;
    }
    setText("");
    setUrls([]);
    setVisible(true);
    onSaved();
    if (notify) onNotify();
    else toast.success(visible ? "Publicado. El cliente ya lo ve en su enlace." : "Nota interna guardada");
  };

  const groups = REPAIR_PHASES.map((p) => ({
    phase: p,
    entries: updates.filter((u) => u.phase === p),
  })).filter(
    (g) =>
      g.entries.length > 0 ||
      (g.phase === "diagnostico" && (order.status !== "recibido" || !!order.inspection)),
  );

  return (
    <DataCard title="Seguimiento">
      {/* New entry */}
      <div className="space-y-3 rounded-lg bg-background-subtle p-4">
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor="progress-text">¿Qué se ha hecho?</Label>
          <Select value={phase} onValueChange={(v) => setPhase(v as RepairPhase)}>
            <SelectTrigger className="h-8 w-36 bg-background text-xs" aria-label="Fase">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REPAIR_PHASES.map((p) => (
                <SelectItem key={p} value={p}>
                  {PHASE_LABELS[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Textarea
          id="progress-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={PLACEHOLDER[phase]}
          maxLength={600}
          className="bg-background"
        />
        <PhotoPicker urls={urls} onChange={setUrls} max={MAX_ORDER_PHOTOS - order.photos.length} />
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-foreground">
          <Switch checked={visible} onCheckedChange={setVisible} />
          {visible ? "Lo ve el cliente" : "Nota interna, solo para el taller"}
        </label>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={empty} onClick={() => publish(false)}>
            {visible ? "Publicar" : "Guardar nota"}
          </Button>
          {visible && (
            <Button size="sm" variant="outline" disabled={empty} onClick={() => publish(true)}>
              <MessageCircle strokeWidth={1.5} />
              Publicar y avisar por WhatsApp
            </Button>
          )}
        </div>
      </div>

      {/* Diary, by phase */}
      {groups.map((g) => (
        <section key={g.phase} className="mt-6">
          <h4 className="text-sm font-semibold text-foreground">{PHASE_LABELS[g.phase]}</h4>
          <ul className="mt-2 divide-y divide-border-subtle">
            {g.entries.map((u) => (
              <Entry
                key={u.id}
                update={u}
                order={order}
                onEdit={(patch) => {
                  editOrderUpdate(tenant.id, order.id, u.id, patch);
                  onSaved();
                }}
                onRemove={() => setRemoving(u)}
                onZoom={setZoom}
              />
            ))}
          </ul>
          {g.phase === "diagnostico" && (
            <div className="mt-3">
              <InspectionEditor order={order} tenant={tenant} onSaved={onSaved} />
            </div>
          )}
        </section>
      ))}

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>¿Borrar esta entrada?</DialogTitle>
            <DialogDescription>Se borran también sus fotos. No se puede deshacer.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="ghost" onClick={() => setRemoving(null)}>
              No
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (removing) removeOrderUpdate(tenant.id, order.id, removing.id);
                setRemoving(null);
                onSaved();
              }}
            >
              Sí, borrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!zoom} onOpenChange={(o) => !o && setZoom(null)}>
        <DialogContent className="max-w-lg overflow-hidden p-0">
          <DialogTitle className="sr-only">Foto</DialogTitle>
          {zoom && <img src={zoom} alt="Foto ampliada" className="max-h-[80vh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </DataCard>
  );
}

function Entry({
  update,
  order,
  onEdit,
  onRemove,
  onZoom,
}: {
  update: OrderUpdate;
  order: WorkOrder;
  onEdit: (patch: { text?: string; visible?: boolean }) => void;
  onRemove: () => void;
  onZoom: (url: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(update.text);
  const photos = updatePhotos(order, update);

  return (
    <li className="py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{formatDateTime(update.createdAt)}</p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit({ visible: !update.visible })}
            className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-background-muted hover:text-foreground"
            title={update.visible ? "Ocultar al cliente" : "Mostrar al cliente"}
          >
            {update.visible ? (
              <Eye strokeWidth={1.5} className="h-3.5 w-3.5" />
            ) : (
              <EyeOff strokeWidth={1.5} className="h-3.5 w-3.5" />
            )}
            {update.visible ? "Lo ve el cliente" : "Interna"}
          </button>
          <button
            type="button"
            onClick={() => {
              setDraft(update.text);
              setEditing(true);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-background-muted hover:text-foreground"
            aria-label="Editar texto"
          >
            <Pencil strokeWidth={1.5} className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-background-muted hover:text-[var(--destructive)]"
            aria-label="Borrar entrada"
          >
            <Trash2 strokeWidth={1.5} className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {editing ? (
        <div className="mt-1 space-y-2">
          <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={600} />
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={!draft.trim() && photos.length === 0}
              onClick={() => {
                onEdit({ text: draft.trim() });
                setEditing(false);
              }}
            >
              Guardar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        update.text && (
          <p className="mt-0.5 whitespace-pre-line text-sm text-foreground">{update.text}</p>
        )
      )}
      {photos.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {photos.map((p) => (
            <button key={p.id} type="button" onClick={() => onZoom(p.url)} aria-label="Ampliar foto">
              <img
                src={p.url}
                alt=""
                loading="lazy"
                className="h-20 w-20 rounded-lg border border-border object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
