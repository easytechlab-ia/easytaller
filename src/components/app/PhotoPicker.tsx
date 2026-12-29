// Añadir varias fotos (cámara o galería) antes de guardar, con miniaturas.

import { useRef, useState } from "react";
import { Camera, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { compressImage } from "@/lib/image";
import { toast } from "sonner";

export function PhotoPicker({
  urls,
  onChange,
  max,
}: {
  urls: string[];
  onChange: (urls: string[]) => void;
  max: number; // photos that still fit in the order
}) {
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    const room = max - urls.length;
    if (files.length > room) {
      toast.error(
        room > 0
          ? `Solo caben ${room} fotos más en esta orden.`
          : "Esta orden ya tiene el máximo de fotos.",
      );
    }
    setBusy(true);
    const added: string[] = [];
    for (const file of files.slice(0, Math.max(room, 0))) {
      try {
        added.push(await compressImage(file));
      } catch {
        toast.error("No se pudo procesar una de las fotos.");
      }
    }
    setBusy(false);
    if (added.length > 0) onChange([...urls, ...added]);
  };

  return (
    <div className="space-y-3">
      {urls.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {urls.map((url, i) => (
            <li key={i} className="relative">
              <img
                src={url}
                alt={`Foto ${i + 1}`}
                className="h-20 w-20 rounded-lg border border-border object-cover"
              />
              <button
                type="button"
                onClick={() => onChange(urls.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-background text-foreground shadow-sm"
                aria-label={`Quitar foto ${i + 1}`}
              >
                <X strokeWidth={2} className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={pick}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? (
          <Loader2 strokeWidth={1.5} className="animate-spin" />
        ) : (
          <Camera strokeWidth={1.5} />
        )}
        Añadir fotos
      </Button>
    </div>
  );
}
