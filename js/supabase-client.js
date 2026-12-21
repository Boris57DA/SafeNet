import { withStory } from "./feed.js";
import { config } from "./config.js";
export const isLive = Boolean(config.url && config.publicKey);
let client;
export async function getClient() {
  if (client) return client;
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.url) ||
    !config.publicKey.startsWith("sb_publishable_")
  )
    throw Error("Invalid configuration");
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.49.1");
  client = createClient(config.url, config.publicKey);
  return client;
}
function checked({ data, error }) {
  if (error) throw error;
  return data;
}
export async function rpc(name, args = {}) {
  const db = await getClient();
  return checked(await db.rpc("fm_" + name, args));
}
export async function getAccount() {
  const db = await getClient();
  const { session } = checked(await db.auth.getSession());
  if (!session) return null;
  const { data, error } = await db.auth.getUser();
  if (error && [401, 403, 404].includes(error.status)) {
    await signOut();
    return null;
  }
  if (error) throw error;
  return data.user?.is_anonymous ? null : data.user;
}
export async function authenticate(email, password, signup = false, name = "") {
  const db = await getClient();
  if (signup)
    return checked(await db.auth.signUp({ email, password, options: { data: { full_name: name } } }));
  return checked(await db.auth.signInWithPassword({ email, password }));
}
export async function changeAuth(fields) {
  const db = await getClient();
  return checked(await db.auth.updateUser(fields));
}
export async function signOut() {
  const db = await getClient();
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error && ![401, 403, 404].includes(error.status)) throw error;
}
export async function loadData() {
  const [profile, rows] = await Promise.all([rpc("profile"), rpc("catalog")]);
  if (rows?.length !== 30) throw Error("Missing episode");
  return {
    profile,
    scenarios: rows.map((r) => withStory(r.scenario)),
    choices: rows.flatMap((r) => r.options),
    attempts: profile.attempts,
  };
}
export const submitAnswer = (run, choice) => rpc("answer", { p_run: run, p_choice_id: choice.id });
export const screen = (run, clip, finish) =>
  rpc("screen", { p_run: run, p_clip: clip, p_finish: finish });
export const loadNewsroom = () => rpc("profile");
export const saveNewsroom = (state, revision) => rpc("news", { p_state: state, p_revision: revision });
export const adventureAction = (level, id, value, revision) =>
  rpc("move", { p_level: level, p_id: id, p_value: value, p_revision: revision });
export const loadCampaignHistory = () => rpc("history");
export const restartCampaign = (id) => rpc("restart", { p_last_attempt_id: id });
