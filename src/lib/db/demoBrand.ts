// Demo shop identity: "Taller Turbo", a fictional garage with its own logo,
// so the demo reads as one shop's own app (built by EasyTech), not as a
// standard product. Applied after seeding, so visitors who already have the
// demo saved in their browser see the new name too. Only touches the demo
// shop while it still carries the old name, so changes made in the demo stay.
//
// It also sets which optional modules the demo shows, once per DEMO_SETUP
// version: what a 10-minute demo needs (online booking, quotes, maintenance
// reminders) on; team, reviews and billing off. They can still be switched on
// from Configuración, and that choice is kept until DEMO_SETUP changes.

import { tenantsRepo } from "./repos";
import { readRaw, writeRaw } from "./storage";
import { DEMO_TENANT_ID, IS_DEMO } from "@/lib/mode";

const OLD_NAME = "Taller EasyTech";

export const DEMO_BRAND = {
  name: "Taller Turbo",
  legalName: "Taller Turbo (demo)",
  email: "hola@tallerturbo.demo",
  logoUrl: "/brand/taller-turbo.svg",
} as const;

const DEMO_SETUP_KEY = "demo-setup";
const DEMO_SETUP = "2";
const DEMO_MODULES = {
  reserva_online: true,
  presupuestos: true,
  recordatorios: true,
  facturacion: false,
  equipo: false,
  resenas: false,
} as const;

export function applyDemoBrand(): void {
  if (!IS_DEMO) return;
  const tenant = tenantsRepo.getById(DEMO_TENANT_ID);
  if (!tenant) return;
  if (tenant.name === OLD_NAME) tenantsRepo.update(DEMO_TENANT_ID, { ...DEMO_BRAND });
  if (readRaw(DEMO_SETUP_KEY) !== DEMO_SETUP) {
    tenantsRepo.update(DEMO_TENANT_ID, {
      enabledModules: { ...(tenant.enabledModules ?? {}), ...DEMO_MODULES },
    });
    writeRaw(DEMO_SETUP_KEY, DEMO_SETUP);
  }
}
