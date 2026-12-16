/**
 * The user ids of Braiden's own accounts (the admin, and any email with
 * "braidenboone" in it),
 * to leave out of admin numbers and reports. Server only.
 */

import { ADMIN_EMAIL, OWN_EMAIL_MARK } from "@/lib/config";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/server";

export async function ownAccountIds(): Promise<string[]> {
  const { data } = await createSupabaseServiceRoleClient().from("profiles").select("id, email")
    .or(`email.ilike.${ADMIN_EMAIL},email.ilike.%${OWN_EMAIL_MARK}%`);
  return (data ?? []).map((p) => p.id as string);
}
