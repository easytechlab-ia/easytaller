// Demo shop identity: "Taller Turbo", a fictional garage with its own logo,
// so the demo reads as one shop's own app (built by EasyTech), not as a
// standard product. Applied after seeding, so visitors who already have the
// demo saved in their browser see the new name too. Only touches the demo
// shop while it still carries the old name, so changes made in the demo stay.

import { tenantsRepo } from "./repos";
import { DEMO_TENANT_ID, IS_DEMO } from "@/lib/mode";

const OLD_NAME = "Taller EasyTech";

export const DEMO_BRAND = {
  name: "Taller Turbo",
  legalName: "Taller Turbo (demo)",
  email: "hola@tallerturbo.demo",
  logoUrl: "/brand/taller-turbo.svg",
} as const;

export function applyDemoBrand(): void {
  if (!IS_DEMO) return;
  const tenant = tenantsRepo.getById(DEMO_TENANT_ID);
  if (!tenant || tenant.name !== OLD_NAME) return;
  tenantsRepo.update(DEMO_TENANT_ID, { ...DEMO_BRAND });
}
