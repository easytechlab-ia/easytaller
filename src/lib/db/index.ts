// Talleo — data layer public API.
import { resetDemo as resetData, seedIfEmpty as seedData } from "./seed";
import { applyDemoBrand } from "./demoBrand";

export * from "./repos";
export { uid } from "./storage";

/** Seed the demo data if needed and give the demo shop its own identity. */
export function seedIfEmpty(): void {
  seedData();
  applyDemoBrand();
}

/** Wipe and reseed the demo, keeping the demo shop's identity. */
export function resetDemo(): void {
  resetData();
  applyDemoBrand();
}
