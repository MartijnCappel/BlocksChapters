// Owner-only user administration for Blocks & Chapters.
// Deploy: supabase functions deploy admin-users
// Secrets (SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are set by Supabase):
//   supabase secrets set LOGIN_DOMAIN=login.blocks-chapters.app
//
// Actions (POST JSON):
//   { action: "create_login",   person_id, username } -> { username, password }
//   { action: "reset_password", person_id }           -> { username, password }
//   { action: "remove_login",   person_id }           -> { ok: true }
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Readable temporary password: no look-alike characters, always upper, lower and digit
function tempPassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ", lower = "abcdefghijkmnopqrstuvwxyz", digits = "23456789";
  const all = upper + lower + digits;
  const pick = (set: string) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [pick(upper), pick(lower), pick(digits), ...Array.from({ length: 9 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const domain = Deno.env.get("LOGIN_DOMAIN") ?? "login.blocks-chapters.app";

  // Who is calling?
  const caller = createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
  const { data: { user } } = await caller.auth.getUser();
  if (!user) return json({ error: "Not logged in" }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: me, error: meErr } = await admin.from("people").select("id, app_roles").eq("user_id", user.id).maybeSingle();
  if (meErr) return json({ error: "Database error: " + meErr.message }, 500);
  if (!me?.app_roles?.includes("owner")) return json({ error: "Only owners can manage logins" }, 403);

  let body: { action?: string; person_id?: string; username?: string };
  try { body = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
  if (!body.person_id) return json({ error: "person_id is required" }, 400);

  const { data: person } = await admin.from("people").select("id, user_id, username, name").eq("id", body.person_id).maybeSingle();
  if (!person) return json({ error: "Person not found" }, 404);

  if (body.action === "create_login") {
    const username = String(body.username ?? "").trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(username))
      return json({ error: "Username: 3–32 characters, letters, digits, dot, dash or underscore" }, 400);
    if (person.user_id) return json({ error: "This person already has a login" }, 409);
    const { data: taken } = await admin.from("people").select("id").eq("username", username).neq("id", person.id).maybeSingle();
    if (taken) return json({ error: "That username is already taken" }, 409);

    const password = tempPassword();
    const { data: created, error } = await admin.auth.admin.createUser({
      email: `${username}@${domain}`, password, email_confirm: true, user_metadata: { name: person.name },
    });
    if (error || !created.user) return json({ error: error?.message ?? "Could not create login" }, 400);
    const { error: upErr } = await admin.from("people")
      .update({ user_id: created.user.id, username, must_change_password: true }).eq("id", person.id);
    if (upErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: upErr.message }, 400);
    }
    return json({ username, password });
  }

  if (body.action === "reset_password") {
    if (!person.user_id) return json({ error: "This person has no login yet" }, 409);
    const password = tempPassword();
    const { error } = await admin.auth.admin.updateUserById(person.user_id, { password });
    if (error) return json({ error: error.message }, 400);
    await admin.from("people").update({ must_change_password: true }).eq("id", person.id);
    return json({ username: person.username, password });
  }

  if (body.action === "remove_login") {
    if (!person.user_id) return json({ ok: true });
    if (person.id === me.id) return json({ error: "You cannot remove your own login" }, 400);
    const { error } = await admin.auth.admin.deleteUser(person.user_id);
    if (error) return json({ error: error.message }, 400);
    await admin.from("people").update({ user_id: null, must_change_password: false }).eq("id", person.id);
    return json({ ok: true });
  }

  return json({ error: "Unknown action" }, 400);
});
