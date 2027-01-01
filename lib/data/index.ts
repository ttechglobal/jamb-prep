import { withDevice } from "@/lib/offline/source";
import { supabaseSource } from "./supabase-source";
import type { DataSource } from "./source";

export const data: DataSource = withDevice(supabaseSource);

export { AccountRequiredError, PremiumRequiredError, SessionClosedError } from "./source";
export type { DataSource } from "./source";
