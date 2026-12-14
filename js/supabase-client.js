import { config } from "./config.js";
import { gradeDemo, missionNumber } from "./game.js";
export const isLive = Boolean(config.url && config.publicKey);
const demoKey = "safenet.demo.attempts.v1";
let client;
export async function getClient() {
  if (client) return client;
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(config.url))
    throw Error("Invalid Supabase URL");
  if (config.publicKey.startsWith("sb_secret_"))
    throw Error("Secret keys must never be used in a browser");
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.49.1");
  client = createClient(config.url, config.publicKey);
  return client;
}
export async function loadData() {
  // Частично попълнени настройки са грешка, а не повод за тихо демо.
  if (Boolean(config.url) !== Boolean(config.publicKey))
    throw Error("Both URL and public key are required");
  if (!isLive) {
    const { scenarios, choices } = await import("./demo-data.js");
    return {
      scenarios,
      choices,
      attempts: JSON.parse(localStorage.getItem(demoKey) || "[]"),
    };
  }
  const db = await getClient();
  const [scenarios, choices, attempts] = await Promise.all([
    db.from("scenarios").select("*").order("id"),
    db.from("choices").select("id,scenario_id,position,text").order("position"),
    db.from("attempts").select("*").order("attempted_at"),
  ]);
  const ordered = checked(scenarios).sort((a,b) => missionNumber(a.id) - missionNumber(b.id));
  return { scenarios: ordered, choices: checked(choices), attempts: checked(attempts) };
}

function checked(result) {
  if (result.error) throw result.error;
  return result.data;
}

// Всички промени в играта минават през функции в Supabase.
async function callDatabase(name, parameters) {
  const db = await getClient();
  return checked(await db.rpc(name, parameters));
}

export async function submitAnswer(choice) {
  if (!isLive) {
    const attempts = JSON.parse(localStorage.getItem(demoKey) || "[]");
    const old = attempts.find((a) => a.scenario_id === choice.scenario_id);
    if (old) return old;
    const attempt = gradeDemo(choice);
    attempts.push(attempt);
    localStorage.setItem(demoKey, JSON.stringify(attempts));
    return attempt;
  }
  // Сървърът определя точките по номера на избрания отговор.
  return callDatabase("submit_answer", { p_choice_id: choice.id });
}
export async function getAccount() {
  if (!isLive) return null;
  const db = await getClient();
  const {
    data: { session },
    error,
  } = await db.auth.getSession();
  if (error) throw error;
  if (!session) return null;
  const { data, error: failure } = await db.auth.getUser();
  if (failure) throw failure;
  return data.user && !data.user.is_anonymous ? data.user : null;
}
export async function authenticate(email, password, signup = false) {
  const db = await getClient();
  // New accounts must not inherit the previous anonymous session.
  const {
    data: { session },
  } = await db.auth.getSession();
  if (session?.user.is_anonymous) await signOut();
  const { data, error } = await (signup
    ? db.auth.signUp({ email, password })
    : db.auth.signInWithPassword({ email, password }));
  if (error) throw error;
  return data;
}
export async function signOut() {
  const db = await getClient();
  const { error } = await db.auth.signOut({ scope: "local" });
  if (error) throw error;
}
export function resetProgress() {
  return callDatabase("reset_my_progress");
}
export async function loadNewsroom() {
  const db = await getClient();
  const { data, error } = await db
    .from("newsroom_progress")
    .select("state,revision,adventure")
    .maybeSingle();
  if (error) throw error;
  return data || { state: { decisions: {}, checks: {}, submitted: false }, revision: 0 };
}
export function saveNewsroom(state, revision) {
  return callDatabase("save_newsroom", { p_state: state, p_revision: revision });
}
export function adventureAction(level, id, value, revision) {
  return callDatabase("adventure_action", {
    p_level: level,
    p_id: id,
    p_value: value,
    p_revision: revision,
  });
}
export async function loadCampaignHistory() {
  const db = await getClient();
  const { data, error } = await db
    .from("campaign_runs")
    .select("id,completed_at,points,correct_count,mission_count")
    .order("completed_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data;
}
export function restartCampaign(lastAttemptId) {
  return callDatabase("restart_campaign", { p_last_attempt_id: lastAttemptId });
}
