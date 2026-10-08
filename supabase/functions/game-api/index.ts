import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
// The game engine itself, bundled from src/game by `npm run build:engine`. Scores are
// computed by replaying the player's recorded inputs with it, never taken from the client.
// @ts-types="./engine.d.ts"
import { ENGINE_VERSION, verifyRun } from "./engine.js";

const ALLOWED_ORIGINS = new Set([
  "http://127.0.0.1:3000",
  "http://localhost:3000",
  "https://test.fonis.rs",
  "https://icytest.vercel.app",
  "https://s2s.fonis.rs",
]);

function corsHeadersFor(origin: string | null): Record<string, string> | null {
  if (!origin || !ALLOWED_ORIGINS.has(origin)) {
    return null;
  }
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
}

const ACCESS_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
const VALID_AVATARS = new Set(["default", "s2s", "joker", "petar"]);
// Serbian Latin or Serbian Cyrillic letters plus digits, one script per name. A
// generic \p{L} would admit decorative letters from other scripts, and mixing
// scripts would allow look-alike names (Latin "a" vs Cyrillic "а").
const USERNAME_PATTERNS = [
  /^[A-Za-z0-9ČĆŠĐŽčćšđž]{1,20}$/,
  /^[0-9АБВГДЂЕЖЗИЈКЛЉМНЊОПРСТЋУФХЦЧЏШабвгдђежзијклљмнњопрстћуфхцчџш]{1,20}$/,
];
const SESSION_TTL_SECONDS = 12 * 60 * 60;

type ResultRow = {
  id: number;
  username: string | null;
  high_score: number | string;
  time_of_result: string;
  access_code: string;
  avatar: string | null;
  max_floor: number | string | null;
  max_combo: number | string | null;
};

type ScoreRpcResponse = {
  ok: boolean;
  isNewHighScore?: boolean;
  row?: ResultRow;
  error?: string;
};

type RateLimitResponse = {
  allowed: boolean;
  hits?: number;
  retry_after: number;
};

function isResultRow(value: unknown): value is ResultRow {
  if (!value || typeof value !== "object") {
    return false;
  }
  const row = value as Record<string, unknown>;
  const isNumericValue = (field: unknown) =>
    typeof field === "number" || typeof field === "string";
  const isOptionalNumericValue = (field: unknown) =>
    field === null || isNumericValue(field);

  return (
    typeof row.id === "number" &&
    (row.username === null || typeof row.username === "string") &&
    isNumericValue(row.high_score) &&
    typeof row.time_of_result === "string" &&
    typeof row.access_code === "string" &&
    (row.avatar === null || typeof row.avatar === "string") &&
    isOptionalNumericValue(row.max_floor) &&
    isOptionalNumericValue(row.max_combo)
  );
}

function json(
  status: number,
  body: Record<string, unknown>,
  cors: Record<string, string>,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

function rateLimited(retryAfter: number, cors: Record<string, string>) {
  return new Response(
    JSON.stringify({ error: "Previše pokušaja. Pokušajte ponovo kasnije." }),
    {
      status: 429,
      headers: {
        ...cors,
        "Content-Type": "application/json",
        "Retry-After": String(Math.max(1, Math.ceil(retryAfter))),
      },
    },
  );
}

function asNumber(value: number | string | null | undefined, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeAccessCode(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toUpperCase();
  return ACCESS_CODE_PATTERN.test(normalized) ? normalized : null;
}

function toUser(row: ResultRow) {
  return {
    id: String(row.id),
    userCode: row.access_code,
    username: row.username?.trim() || row.access_code,
    avatar: row.avatar || "default",
    highScore: asNumber(row.high_score),
    maxFloor: asNumber(row.max_floor),
    maxCombo: asNumber(row.max_combo),
    createdAt: row.time_of_result,
  };
}

function admin() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}")[
    "default"
  ];
  if (!url || !key) {
    throw new Error("Missing Supabase service credentials");
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// --- Session tokens -------------------------------------------------------
// Short-lived HMAC-signed token so `user` / `submit-score` / `update-profile`
// don't need to keep re-sending the raw access code. The raw access_code is
// accepted only by `login`; every other action requires this token (see
// resolveAccessCode), and the client re-logs in on a 401.

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  const padded = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(value.length + ((4 - (value.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

let sessionKeyPromise: Promise<CryptoKey> | null = null;

function getSessionKey(): Promise<CryptoKey> {
  if (!sessionKeyPromise) {
    const secret = Deno.env.get("GAME_API_SESSION_SECRET");
    if (!secret) {
      sessionKeyPromise = null;
      throw new Error("Missing GAME_API_SESSION_SECRET");
    }
    sessionKeyPromise = crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign", "verify"],
    );
  }
  return sessionKeyPromise;
}

async function createSessionToken(accessCode: string): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${accessCode}.${exp}`;
  const key = await getSessionKey();
  const payloadBytes = new TextEncoder().encode(payload);
  const sig = await crypto.subtle.sign("HMAC", key, payloadBytes);
  return `${base64UrlEncode(payloadBytes)}.${base64UrlEncode(new Uint8Array(sig))}`;
}

async function verifySessionToken(token: string): Promise<string | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  try {
    const payloadBytes = base64UrlDecode(payloadB64);
    const sigBytes = base64UrlDecode(sigB64);
    const key = await getSessionKey();
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      payloadBytes,
    );
    if (!valid) return null;
    const segments = new TextDecoder().decode(payloadBytes).split(".");
    if (segments.length !== 2) return null;
    const [accessCode, expRaw] = segments;
    const exp = Number(expRaw);
    if (!Number.isFinite(exp) || exp <= Math.floor(Date.now() / 1000))
      return null;
    return normalizeAccessCode(accessCode);
  } catch {
    return null;
  }
}

type Resolved = { accessCode: string };

/**
 * A log-safe correlation id for an access code: HMAC-SHA256 keyed on the same
 * session secret, truncated to 8 hex chars. Deliberately not a prefix/suffix
 * of the real code (an 8-char code from a 32-symbol alphabet only has 40 bits
 * of entropy — a partial prefix leaks real, brute-forceable bits of it). This
 * reveals nothing about the code itself; it only lets repeated log lines for
 * the "same" code be correlated.
 */
async function fingerprint(accessCode: string): Promise<string> {
  try {
    const key = await getSessionKey();
    const sig = await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(accessCode),
    );
    return Array.from(new Uint8Array(sig))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 8);
  } catch {
    return "unavailable";
  }
}

// --- Run tokens -------------------------------------------------------------
// Short-lived, per-run token. It fixes the run's start time (for the real-time
// check in verifyRun) and its platform seed, so the server replays the run on the
// same layout the player saw. Reuses the session HMAC key but is structurally a
// different, non-interchangeable token (a distinct "run2" tag and field count), so
// it can never be swapped for a session token or vice versa. Tokens from before
// replay ("run" tag, no seed) no longer verify.

const RUN_TOKEN_TTL_SECONDS = 30 * 60;
/** Longest recording a run token can carry: one step per 1/60 s for the token's lifetime. */
const MAX_RUN_STEPS = RUN_TOKEN_TTL_SECONDS * 60;

function newSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

async function createRunToken(
  accessCode: string,
): Promise<{ token: string; startedAtMs: number; seed: number }> {
  const startedAtMs = Date.now();
  const expMs = startedAtMs + RUN_TOKEN_TTL_SECONDS * 1000;
  const seed = newSeed();
  const payload = `run2.${accessCode}.${startedAtMs}.${expMs}.${seed}`;
  const key = await getSessionKey();
  const payloadBytes = new TextEncoder().encode(payload);
  const sig = await crypto.subtle.sign("HMAC", key, payloadBytes);
  const token = `${base64UrlEncode(payloadBytes)}.${base64UrlEncode(new Uint8Array(sig))}`;
  return { token, startedAtMs, seed };
}

/** Returns the run's start time (ms) and seed if `token` is valid, unexpired, and bound to `expectedAccessCode`. */
async function verifyRunToken(
  token: string,
  expectedAccessCode: string,
): Promise<{ startedAtMs: number; seed: number } | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  try {
    const payloadBytes = base64UrlDecode(parts[0]);
    const sigBytes = base64UrlDecode(parts[1]);
    const key = await getSessionKey();
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      payloadBytes,
    );
    if (!valid) return null;
    const segments = new TextDecoder().decode(payloadBytes).split(".");
    if (
      segments.length !== 5 ||
      segments[0] !== "run2" ||
      segments[1] !== expectedAccessCode
    ) {
      return null;
    }
    const startedAtMs = Number(segments[2]);
    const expMs = Number(segments[3]);
    const seed = Number(segments[4]);
    const now = Date.now();
    if (
      !Number.isFinite(startedAtMs) ||
      !Number.isFinite(expMs) ||
      startedAtMs > now ||
      expMs !== startedAtMs + RUN_TOKEN_TTL_SECONDS * 1000 ||
      now >= expMs ||
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff
    ) {
      return null;
    }
    return { startedAtMs, seed };
  } catch {
    return null;
  }
}

// Best-effort in-memory fast-path for immediate duplicate submissions on the
// same warm instance. This map does not survive cold starts and is not shared
// between instances, so it is not a security boundary. submit_game_score()
// atomically guarantees one-time redemption globally; this check only avoids
// an unnecessary DB call for an obvious duplicate on the same instance.
const consumedRunTokens = new Map<string, number>(); // token -> expiry (ms) of the cache entry

function isRunTokenConsumed(token: string): boolean {
  return consumedRunTokens.has(token);
}

function markRunTokenConsumed(token: string) {
  const now = Date.now();
  for (const [t, expMs] of consumedRunTokens) {
    if (expMs < now) consumedRunTokens.delete(t);
  }
  consumedRunTokens.set(token, now + RUN_TOKEN_TTL_SECONDS * 1000);
}

// One attempt per run. The first submit-score for a run token locks in the
// numbers its replay produced (game_run_attempt, keyed by the token's SHA-256).
// Resending the same recording is allowed, because the client retries an
// identical request on network errors / 429 / 5xx and from its offline queue; a
// different recording for the same token is rejected. Stored in the DB, not in memory: edge
// instances don't share state. Each row also records who sent it (result_id)
// and how it ended (outcome / first_outcome / reason), plus how many times the
// run was resent with different numbers (mismatches), so the leaderboard can be
// audited for probing before prizes. Rows are kept (no pruning) for that audit.

type AttemptPayload = { score: number; maxFloor: number; maxCombo: number };

async function runKey(runToken: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(runToken),
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * "ok" for a first attempt or an identical resend; "mismatch" if the run was
 * already used with other numbers. `key` identifies the row for recordOutcome.
 */
async function claimRunAttempt(
  runToken: string,
  resultId: number,
  payload: AttemptPayload,
): Promise<{ status: "ok" | "mismatch" | "error"; key: string }> {
  const supabase = admin();
  const key = await runKey(runToken);
  const { error } = await supabase.from("game_run_attempt").insert({
    run_key: key,
    result_id: resultId,
    score: payload.score,
    max_floor: payload.maxFloor,
    max_combo: payload.maxCombo,
  });
  if (!error) return { status: "ok", key };
  if (error.code !== "23505") {
    console.error("Run attempt insert failed", error.code, error.message);
    return { status: "error", key };
  }
  const { data, error: readError } = await supabase
    .from("game_run_attempt")
    .select("score, max_floor, max_combo, mismatches")
    .eq("run_key", key)
    .maybeSingle();
  if (readError || !data) {
    console.error("Run attempt read failed", readError?.code, readError?.message);
    return { status: "error", key };
  }
  if (
    data.score === payload.score &&
    data.max_floor === payload.maxFloor &&
    data.max_combo === payload.maxCombo
  ) {
    return { status: "ok", key };
  }
  // Audit trail only (a concurrent mismatch may be counted once instead of twice).
  const { error: countError } = await supabase
    .from("game_run_attempt")
    .update({ mismatches: (data.mismatches ?? 0) + 1 })
    .eq("run_key", key);
  if (countError) {
    console.error("Run attempt mismatch count failed", countError.message);
  }
  return { status: "mismatch", key };
}

/**
 * Records how an attempt ended. Best effort: it is an audit trail, so a failed
 * write is logged but never changes the response. `first_outcome` keeps the
 * first verdict, so a run rejected and later accepted (an identical resend
 * after waiting longer) still shows the rejection.
 */
async function recordOutcome(
  key: string,
  outcome: "accepted" | "rejected",
  reason: string | null,
) {
  const supabase = admin();
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("game_run_attempt")
    .update({ outcome, reason, updated_at: now })
    .eq("run_key", key);
  if (error) {
    console.error("Run attempt outcome write failed", error.message);
    return;
  }
  const { error: firstError } = await supabase
    .from("game_run_attempt")
    .update({ first_outcome: outcome })
    .eq("run_key", key)
    .is("first_outcome", null);
  if (firstError) {
    console.error("Run attempt first outcome write failed", firstError.message);
  }
}

// Score checks used to be physical upper bounds on client-sent numbers here. They
// could only reject impossible numbers, so a modified client (e.g. jumping in mid-air)
// produced plausible ones and passed. The server now replays the recorded inputs
// with the real engine instead (verifyRun in src/game/replay.ts).

/** Player-facing text for a verifyRun rejection. */
function rejectionMessage(reason: string): string {
  return reason === "engine_version"
    ? "Igra je ažurirana. Osvežite stranicu i odigrajte ponovo."
    : "Nevažeći rezultat.";
}

async function resolveAccessCode(
  body: Record<string, unknown>,
): Promise<Resolved | "invalid-token" | null> {
  if (typeof body.sessionToken === "string" && body.sessionToken) {
    const code = await verifySessionToken(body.sessionToken);
    if (code) return { accessCode: code };
    return "invalid-token";
  }
  return "invalid-token";
}

// --- Rate limiting ----------------------------------------------------------

async function limit(
  bucket: string,
  windowSeconds: number,
  max: number,
): Promise<RateLimitResponse> {
  // Only the bucket type goes to the log; the full bucket would leak an
  // access code or IP.
  const label = bucket.split(":")[0];
  try {
    const { data, error } = await admin().rpc("rate_limit_hit", {
      p_bucket: bucket,
      p_window_seconds: windowSeconds,
      p_max_hits: max,
    });
    if (error || !data) {
      console.error("Rate limit RPC failed (fail-closed)", {
        label,
        code: error?.code,
        message: error?.message,
      });
      return { allowed: false, retry_after: 30 };
    }
    return data as RateLimitResponse;
  } catch (err) {
    console.error("Unexpected rate limit error (fail-closed)", {
      label,
      error: err instanceof Error ? err.name : "UnknownError",
    });
    return { allowed: false, retry_after: 30 };
  }
}

function clientIp(req: Request): string {
  return (
    (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown"
  );
}

// --- Data access --------------------------------------------------------

async function findByCode(accessCode: string) {
  const supabase = admin();
  const { data, error } = await supabase
    .from("Result")
    .select("*")
    .eq("access_code", accessCode)
    .maybeSingle();
  if (error) {
    console.error(error.message);
    return null;
  }
  return (data as ResultRow | null) ?? null;
}

async function getRank(highScore: number) {
  const supabase = admin();
  const { count, error } = await supabase
    .from("Result")
    .select("id", { count: "exact", head: true })
    .not("username", "is", null)
    .neq("username", "")
    .gt("high_score", highScore);
  if (error) {
    console.error(error.message);
    return 1;
  }
  return (count ?? 0) + 1;
}

function escapeIlike(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

async function isUsernameTaken(username: string, exceptId: number) {
  const supabase = admin();
  const { count, error } = await supabase
    .from("Result")
    .select("id", { count: "exact", head: true })
    .ilike("username", escapeIlike(username))
    .neq("id", exceptId);
  if (error) {
    console.error(error.message);
    return true;
  }
  return (count ?? 0) > 0;
}

// --- Leaderboard cache ----------------------------------------------------
// 10s module-scope cache so bursts of leaderboard reads (multiple components,
// multiple tabs) don't need a rate limit of their own.

let leaderboardCache: {
  payload: Record<string, unknown>;
  expiresAt: number;
} | null = null;
const LEADERBOARD_CACHE_MS = 10_000;

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  const cors = corsHeadersFor(origin);
  if (!cors) {
    return new Response(JSON.stringify({ error: "Origin not allowed" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" }, cors);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "login") {
      const accessCode = normalizeAccessCode(body.userCode);
      // Intentional ordering trade-off: validate against the DB before charging
      // failure buckets, so successful logins neither consume nor inherit them.
      // Invalid attempts incur one lookup; the per-IP bucket bounds total volume.
      const row = accessCode ? await findByCode(accessCode) : null;

      if (!row) {
        const attemptedKey =
          (accessCode ?? String(body.userCode ?? "")).slice(0, 32) || "unknown";
        const [codeLimit, ipLimit] = await Promise.all([
          limit(`login:code:${attemptedKey}`, 3600, 5),
          limit(`login:ip:${clientIp(req)}`, 300, 60),
        ]);
        if (!codeLimit.allowed || !ipLimit.allowed) {
          return rateLimited(
            Math.max(codeLimit.retry_after, ipLimit.retry_after),
            cors,
          );
        }
        // Generic on purpose: don't reveal whether the code was malformed or
        // simply doesn't exist, so guessing can't be narrowed down.
        return json(400, { error: "Nevažeći kod." }, cors);
      }

      const user = toUser(row);
      const rank = await getRank(user.highScore);
      const needsProfile = !row.username?.trim();
      const sessionToken = await createSessionToken(row.access_code);
      return json(
        200,
        {
          success: true,
          isNew: needsProfile,
          needsProfile,
          user,
          rank,
          sessionToken,
        },
        cors,
      );
    }

    if (action === "user") {
      const resolved = await resolveAccessCode(body);
      if (resolved === "invalid-token") {
        return json(
          401,
          { error: "Sesija je istekla. Prijavite se ponovo." },
          cors,
        );
      }
      if (!resolved) {
        return json(400, { error: "Nevažeći format pristupnog koda." }, cors);
      }
      const { accessCode } = resolved;

      const rl = await limit(`user:${accessCode}`, 60, 60);
      if (!rl.allowed) return rateLimited(rl.retry_after, cors);

      const row = await findByCode(accessCode);
      if (!row) {
        return json(404, { error: "Kod nije pronađen." }, cors);
      }
      const user = toUser(row);
      const rank = await getRank(user.highScore);
      const needsProfile = !row.username?.trim();
      return json(
        200,
        { success: true, isNew: needsProfile, needsProfile, user, rank },
        cors,
      );
    }

    if (action === "update-profile") {
      const resolved = await resolveAccessCode(body);
      if (resolved === "invalid-token") {
        return json(
          401,
          { error: "Sesija je istekla. Prijavite se ponovo." },
          cors,
        );
      }
      if (!resolved) {
        return json(400, { error: "Nevažeći format pristupnog koda." }, cors);
      }
      const { accessCode } = resolved;

      const rl = await limit(`profile:${accessCode}`, 3600, 10);
      if (!rl.allowed) return rateLimited(rl.retry_after, cors);

      const row = await findByCode(accessCode);
      if (!row) {
        return json(404, { error: "Korisnik nije pronađen." }, cors);
      }
      const updates: Record<string, string> = {};

      if (Object.prototype.hasOwnProperty.call(body, "username")) {
        if (typeof body.username !== "string") {
          return json(400, { error: "Nevažeći nadimak." }, cors);
        }
        // NFC first, so a decomposed "č" (c + combining caron) still matches.
        const nextName = body.username.normalize("NFC").trim();
        const currentName = row.username?.trim() ?? "";
        // Only a changed name is checked against the pattern, so a player with an
        // older name that the current rule rejects can still change the avatar.
        if (
          !nextName ||
          (nextName !== currentName &&
            !USERNAME_PATTERNS.some((pattern) => pattern.test(nextName)))
        ) {
          return json(
            400,
            {
              error:
                "Nadimak može imati samo slova (latinica ili ćirilica, bez mešanja) i brojeve, do 20 karaktera.",
            },
            cors,
          );
        }
        if (nextName.toLowerCase() !== currentName.toLowerCase()) {
          const taken = await isUsernameTaken(nextName, row.id);
          if (taken) {
            return json(400, { error: "Taj nadimak je već zauzet." }, cors);
          }
        }
        updates.username = nextName;
      }

      if (Object.prototype.hasOwnProperty.call(body, "avatar")) {
        if (
          typeof body.avatar !== "string" ||
          !VALID_AVATARS.has(body.avatar)
        ) {
          return json(400, { error: "Nevažeći avatar." }, cors);
        }
        updates.avatar = body.avatar;
      }

      if (Object.keys(updates).length === 0) {
        return json(400, { error: "Nema validnih podataka za izmenu." }, cors);
      }

      const supabase = admin();
      const { data, error } = await supabase
        .from("Result")
        .update(updates)
        .eq("id", row.id)
        .select("*")
        .single();
      if (error || !data) {
        const errorText = `${error?.message ?? ""} ${error?.details ?? ""} ${error?.hint ?? ""}`;
        if (error?.code === "23505" && /username/i.test(errorText)) {
          return json(400, { error: "Taj nadimak je već zauzet." }, cors);
        }
        console.error("Profile update failed", error);
        return json(500, { error: "Greška pri čuvanju profila." }, cors);
      }
      const user = toUser(data as ResultRow);
      const rank = await getRank(user.highScore);
      return json(200, { success: true, user, rank }, cors);
    }

    if (action === "start-run") {
      const resolved = await resolveAccessCode(body);
      if (resolved === "invalid-token") {
        return json(
          401,
          { error: "Sesija je istekla. Prijavite se ponovo." },
          cors,
        );
      }
      if (!resolved) {
        return json(400, { error: "Nevažeći format pristupnog koda." }, cors);
      }
      const { accessCode } = resolved;

      const rl = await limit(`run:${accessCode}`, 120, 30);
      if (!rl.allowed) return rateLimited(rl.retry_after, cors);

      const row = await findByCode(accessCode);
      if (!row) {
        return json(404, { error: "Korisnik nije pronađen." }, cors);
      }

      const { token, seed } = await createRunToken(accessCode);
      return json(200, { success: true, runToken: token, seed }, cors);
    }

    if (action === "submit-score") {
      const resolved = await resolveAccessCode(body);
      if (resolved === "invalid-token") {
        return json(
          401,
          { error: "Sesija je istekla. Prijavite se ponovo." },
          cors,
        );
      }
      if (!resolved) {
        return json(400, { error: "Nevažeći format pristupnog koda." }, cors);
      }
      const { accessCode } = resolved;

      if (typeof body.runToken !== "string" || !body.runToken) {
        return json(400, { error: "Nedostaje token partije." }, cors);
      }
      const runToken = body.runToken;
      const run = await verifyRunToken(runToken, accessCode);
      if (run === null) {
        return json(
          400,
          { error: "Nevažeći ili istekao token partije." },
          cors,
        );
      }
      const { startedAtMs, seed } = run;
      if (isRunTokenConsumed(runToken)) {
        return json(
          400,
          { error: "Rezultat je već poslat za ovu partiju." },
          cors,
        );
      }
      // A client from before replay sends numbers instead of a recording.
      if (!body.header || !Array.isArray(body.inputs)) {
        return json(400, { error: rejectionMessage("engine_version") }, cors);
      }

      const player = await findByCode(accessCode);
      if (!player) {
        return json(404, { error: "Korisnik nije pronađen." }, cors);
      }

      // Replay the run with the real engine. The score, floor and combo below are
      // the replay's; the numbers the client claims are only logged.
      const elapsedMs = Date.now() - startedAtMs;
      const verdict = verifyRun({
        header: body.header,
        inputs: body.inputs,
        seed,
        elapsedMs,
        maxSteps: MAX_RUN_STEPS,
      });
      const replayed = verdict.result ?? { score: 0, maxFloor: 0, maxCombo: 0, steps: 0, diedAtStep: null };
      const claimed = body.claimed as { score?: unknown } | undefined;
      const claimedScore = typeof claimed?.score === "number" ? claimed.score : null;

      // Lock this run to its first recording before reporting any verdict, so a
      // rejected run can't be retried with another recording (see claimRunAttempt).
      // Fails closed: without the record, retries would be possible again.
      const attempt = await claimRunAttempt(runToken, player.id, {
        score: replayed.score,
        maxFloor: replayed.maxFloor,
        maxCombo: replayed.maxCombo,
      });
      if (attempt.status === "error") {
        return json(500, { error: "Greška pri slanju rezultata." }, cors);
      }
      if (attempt.status === "mismatch") {
        console.log(
          `game-api: submit-score rejected, run already used with another recording (fingerprint=${await fingerprint(accessCode)})`,
        );
        return json(
          400,
          { error: "Rezultat je već poslat za ovu partiju." },
          cors,
        );
      }

      if (!verdict.ok) {
        console.log(
          `game-api: submit-score rejected by replay (fingerprint=${await fingerprint(accessCode)}, ` +
            `reason=${verdict.reason}, elapsedMs=${elapsedMs}, claimed=${claimedScore}, replayed=${replayed.score}, ` +
            `steps=${replayed.steps}, diedAtStep=${replayed.diedAtStep})`,
        );
        await recordOutcome(attempt.key, "rejected", `replay:${verdict.reason}`);
        return json(400, { error: rejectionMessage(verdict.reason) }, cors);
      }
      if (claimedScore !== null && claimedScore !== replayed.score) {
        // Accepted with the replayed score. A difference means a modified client,
        // or a determinism bug in the engine: worth watching in the logs either way.
        console.log(
          `game-api: claimed score differs from replay (fingerprint=${await fingerprint(accessCode)}, ` +
            `claimed=${claimedScore}, replayed=${replayed.score})`,
        );
      }

      const normalizedScore = replayed.score;
      const normalizedFloor = replayed.maxFloor;
      const normalizedCombo = replayed.maxCombo;

      // Charge the per-user submit bucket only after the request has passed
      // token, value, and timing validation. A cheap malformed-request flood
      // must not exhaust a legitimate player's score quota.
      const rl = await limit(`score:${accessCode}`, 120, 30);
      if (!rl.allowed) return rateLimited(rl.retry_after, cors);

      const supabase = admin();
      const { data, error } = await supabase.rpc("submit_game_score", {
        p_access_code: accessCode,
        p_score: normalizedScore,
        p_floor: normalizedFloor,
        p_combo: normalizedCombo,
        p_run_started_at_ms: startedAtMs,
      });
      if (error) {
        console.error("Score RPC failed", error);
        return json(500, { error: "Greška pri slanju rezultata." }, cors);
      }

      const result = data as ScoreRpcResponse | null;
      if (
        !result ||
        typeof result !== "object" ||
        typeof result.ok !== "boolean"
      ) {
        console.error("Unexpected score RPC response");
        return json(500, { error: "Greška pri slanju rezultata." }, cors);
      }
      if (!result.ok) {
        // run_already_submitted means an earlier identical request already
        // stored this run (and recorded it as accepted), so it isn't a rejection.
        if (result.error !== "run_already_submitted") {
          await recordOutcome(
            attempt.key,
            "rejected",
            `rpc:${result.error ?? "unknown"}`,
          );
        }
        switch (result.error) {
          case "invalid_access_code":
            return json(400, { error: "Nevažeći pristupni kod." }, cors);
          case "invalid_score":
            return json(400, { error: "Nevažeći rezultat." }, cors);
          case "invalid_floor":
            return json(400, { error: "Nevažeći sprat." }, cors);
          case "invalid_combo":
            return json(400, { error: "Nevažeći combo." }, cors);
          case "run_token_required":
          case "invalid_run_token":
            return json(
              400,
              { error: "Nevažeći ili istekao token partije." },
              cors,
            );
          case "run_already_submitted":
            return json(
              400,
              { error: "Rezultat je već poslat za ovu partiju." },
              cors,
            );
        }
        console.error("Score RPC rejected request", result.error ?? "unknown");
        return json(500, { error: "Greška pri slanju rezultata." }, cors);
      }
      if (
        !isResultRow(result.row) ||
        typeof result.isNewHighScore !== "boolean"
      ) {
        console.error("Incomplete score RPC response");
        return json(500, { error: "Greška pri slanju rezultata." }, cors);
      }

      // Mark the token used only after a confirmed write, so a transient
      // failure above (RPC error, 500) can still be retried with the same
      // token instead of being falsely locked out.
      markRunTokenConsumed(runToken);
      await recordOutcome(attempt.key, "accepted", null);
      // Istorija partija za proveru rang liste pre nagrada, sa snimkom unosa
      // (seed + inputs), tako da se svaka partija može ponovo odigrati i pogledati.
      // Ne obara zahtev ako upis ne uspe: rezultat je već sačuvan iznad.
      const runLog = {
        result_id: result.row.id,
        started_at: new Date(startedAtMs).toISOString(),
        elapsed_ms: elapsedMs,
        score: normalizedScore,
        max_floor: normalizedFloor,
        max_combo: normalizedCombo,
      };
      let { error: runLogError } = await supabase.from("game_run").insert({
        ...runLog,
        engine_version: ENGINE_VERSION,
        seed,
        desktop_start: (body.header as { desktopStart?: unknown }).desktopStart === true,
        steps: replayed.steps,
        inputs: body.inputs,
        claimed_score: claimedScore,
      });
      if (runLogError && (runLogError.code === "42703" || runLogError.code === "PGRST204")) {
        // Recording columns missing (migration not applied yet): keep the basic log.
        console.error("game_run recording columns missing, apply the replay migration");
        ({ error: runLogError } = await supabase.from("game_run").insert(runLog));
      }
      if (runLogError) {
        console.error("game_run insert failed", runLogError.message);
      }

      const user = toUser(result.row);
      const rank = await getRank(user.highScore);
      return json(
        200,
        {
          success: true,
          isNewHighScore: result.isNewHighScore,
          user,
          rank,
        },
        cors,
      );
    }

    if (action === "leaderboard") {
      if (leaderboardCache && leaderboardCache.expiresAt > Date.now()) {
        return json(200, leaderboardCache.payload, cors);
      }

      const supabase = admin();
      const { data, error, count } = await supabase
        .from("Result")
        .select(
          "id, username, high_score, time_of_result, avatar, max_floor, max_combo",
          { count: "exact" },
        )
        .not("username", "is", null)
        .neq("username", "")
        .order("high_score", { ascending: false })
        .order("time_of_result", { ascending: true })
        .order("id", { ascending: true })
        .limit(40);

      if (error) {
        console.error(error.message);
        return json(500, { error: "Greška pri učitavanju rang liste." }, cors);
      }

      let previousScore: number | null = null;
      let competitionRank = 0;
      const leaderboard = (data ?? []).map((row, index) => {
        const entry = row as Omit<ResultRow, "access_code">;
        const highScore = asNumber(entry.high_score);
        if (previousScore === null || highScore !== previousScore) {
          competitionRank = index + 1;
          previousScore = highScore;
        }
        return {
          id: String(entry.id),
          userCode: "",
          username: entry.username?.trim() || "Igrač",
          avatar: entry.avatar || "default",
          highScore,
          maxFloor: asNumber(entry.max_floor),
          maxCombo: asNumber(entry.max_combo),
          createdAt: entry.time_of_result,
          rank: competitionRank,
        };
      });

      const payload = {
        success: true,
        leaderboard,
        totalPlayers: count ?? leaderboard.length,
      };
      leaderboardCache = {
        payload,
        expiresAt: Date.now() + LEADERBOARD_CACHE_MS,
      };
      return json(200, payload, cors);
    }

    return json(400, { error: "Nepoznata akcija." }, cors);
  } catch (err) {
    console.error(err);
    return json(500, { error: "Greška na serveru." }, cors);
  }
});
