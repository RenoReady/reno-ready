/**
 * The user ids of Braiden's own accounts (the admin and his test accounts),
 * to leave out of admin numbers and reports. Server only.
 */

import { OWN_EMAILS } from "@/lib/config";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";

export async function ownAccountIds(): Promise<string[]> {
  const { data } = await createSupabaseServiceRoleClient().from("profiles").select("id, email")
    .or(OWN_EMAILS.map((e) => `email.ilike.${e}`).join(","));
  return (data ?? []).map((p) => p.id as string);
}
