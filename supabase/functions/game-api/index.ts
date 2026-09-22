import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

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

function normalizeScoreValue(
  value: unknown,
  fallback: number | undefined,
  max: number,
) {
  const candidate = value === undefined ? fallback : value;
  if (typeof candidate !== "number" || !Number.isFinite(candidate)) {
    return null;
  }
  const normalized = Math.round(candidate);
  return normalized >= 0 && normalized <= max ? normalized : null;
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
// don't need to keep re-sending the raw access code. A raw access_code is
// still accepted as a fallback (see resolveAccessCode) while clients migrate.

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array {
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
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000))
      return null;
    return normalizeAccessCode(accessCode);
  } catch {
    return null;
  }
}

type Resolved = { accessCode: string; viaFallback: boolean };

/**
 * A log-safe correlation id for an access code: HMAC-SHA256 keyed on the same
 * session secret, truncated to 8 hex chars. Deliberately not a prefix/suffix
 * of the real code (an 8-char code from a 32-symbol alphabet only has 40 bits
 * of entropy — a partial prefix leaks real, brute-forceable bits of it). This
 * reveals nothing about the code itself; it only lets repeated fallback usage
 * for the "same" code be spotted across log lines.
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
// Short-lived, per-run token used to bound submit-score's time-plausibility
// check (see minPlausibleMs below). Reuses the session HMAC key but is
// structurally a different, non-interchangeable token (a distinct "run" tag
// and field count), so it can never be swapped for a session token or vice
// versa.

const RUN_TOKEN_TTL_SECONDS = 30 * 60;

async function createRunToken(
  accessCode: string,
): Promise<{ token: string; startedAtMs: number }> {
  const startedAtMs = Date.now();
  const expMs = startedAtMs + RUN_TOKEN_TTL_SECONDS * 1000;
  const payload = `run.${accessCode}.${startedAtMs}.${expMs}`;
  const key = await getSessionKey();
  const payloadBytes = new TextEncoder().encode(payload);
  const sig = await crypto.subtle.sign("HMAC", key, payloadBytes);
  const token = `${base64UrlEncode(payloadBytes)}.${base64UrlEncode(new Uint8Array(sig))}`;
  return { token, startedAtMs };
}

/** Returns the run's start time (ms) if `token` is valid, unexpired, and bound to `expectedAccessCode`. */
async function verifyRunToken(
  token: string,
  expectedAccessCode: string,
): Promise<number | null> {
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
      segments.length !== 4 ||
      segments[0] !== "run" ||
      segments[1] !== expectedAccessCode
    ) {
      return null;
    }
    const startedAtMs = Number(segments[2]);
    const expMs = Number(segments[3]);
    if (
      !Number.isFinite(startedAtMs) ||
      !Number.isFinite(expMs) ||
      Date.now() > expMs
    ) {
      return null;
    }
    return startedAtMs;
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

// Conservative lower bounds on how fast a floor/combo point can be earned,
// each a true theoretical minimum (not an "average player" estimate), then
// divided by a generous safety factor so a genuinely great run is never
// flagged. Derivations, from src/game/config.ts and src/game/player.ts /
// collision.ts (see the anti-cheat plan for the full walkthrough):
//
// MIN_MS_PER_FLOOR: the smallest real platform gap is
// GAME.PLATFORM.minVerticalGap = 92px. The launch speed feeding that jump is
// NOT the base GAME.PLAYER.jumpVelocity (-738px/s) — applyJump() (player.ts)
// passes the player's current horizontal speed into jumpImpulse(), which
// grows the vertical launch speed with it, and wall bounces can drive that
// horizontal speed up to the hard cap GAME.PLAYER.speedCap = 960px/s
// (collision.ts). At that cap: jumpImpulse(960) = jumpVelocity -
// (jumpBoostK*960 + jumpSuperK*960^2) = -738 - (480 + 768) = -1986px/s.
// Solving 92 = 1986t - 900t^2 (gravity = GAME.PLAYER.gravity = 1800px/s^2)
// for the first root gives t ~= 47ms — the true fastest-possible floor, not
// the ~153ms an unboosted-launch estimate would give (that number undersold
// how fast a sustained-speed run can go, which would have made the check too
// strict and risked flagging a real great run).
//
// MIN_MS_PER_COMBO: GAME.WALL.hitCooldown = 0.14s is a hard, speed-independent
// timer (player.wallHitCooldown is set to it on every wall touch and gates
// the next one, unconditionally) — no boost formula touches it, so this one
// doesn't have the same failure mode as the floor bound. It's also not even
// the tightest real constraint: a combo point requires alternating walls, and
// the simulated play width is fixed (canvas.width = CANVAS_WIDTH = 480,
// scaled visually but never resized), so the wall-to-wall span is ~396px;
// crossing it even at the 960px/s speed cap takes ~412ms, far more than the
// 140ms cooldown. So 140ms is a true (if loose) lower bound either way.
const MIN_MS_PER_FLOOR = 47;
const MIN_MS_PER_COMBO = 140;
const PLAUSIBILITY_SAFETY_DIVISOR = 3;

function minPlausibleMs(floor: number, combo: number): number {
  return (
    Math.max(floor * MIN_MS_PER_FLOOR, combo * MIN_MS_PER_COMBO) /
    PLAUSIBILITY_SAFETY_DIVISOR
  );
}

async function resolveAccessCode(
  body: Record<string, unknown>,
): Promise<Resolved | "invalid-token" | null> {
  if (typeof body.sessionToken === "string" && body.sessionToken) {
    const code = await verifySessionToken(body.sessionToken);
    if (code) return { accessCode: code, viaFallback: false };
    return "invalid-token";
  }
  const fallback = normalizeAccessCode(body.userCode);
  if (fallback) {
    // TODO(session-migration): drop this raw access_code fallback once all
    // clients reliably send sessionToken, then require sessionToken here.
    console.log(
      `game-api: raw access_code fallback used (fingerprint=${await fingerprint(fallback)})`,
    );
    return { accessCode: fallback, viaFallback: true };
  }
  return null;
}

// --- Rate limiting ----------------------------------------------------------

async function limit(
  bucket: string,
  windowSeconds: number,
  max: number,
): Promise<RateLimitResponse> {
  try {
    const { data, error } = await admin().rpc("rate_limit_hit", {
      p_bucket: bucket,
      p_window_seconds: windowSeconds,
      p_max_hits: max,
    });
    if (error || !data) {
      return { allowed: true, retry_after: 0 };
    }
    return data as RateLimitResponse;
  } catch {
    return { allowed: true, retry_after: 0 }; // fail-open: never let the limiter itself take the game down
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
        const nextName = body.username.trim();
        if (!nextName || nextName.length > 20) {
          return json(
            400,
            { error: "Nadimak mora imati između 1 i 20 karaktera." },
            cors,
          );
        }
        const currentName = row.username?.trim() ?? "";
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

      const rl = await limit(`run:${accessCode}`, 600, 30);
      if (!rl.allowed) return rateLimited(rl.retry_after, cors);

      const { token } = await createRunToken(accessCode);
      return json(200, { success: true, runToken: token }, cors);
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

      const rl = await limit(`score:${accessCode}`, 600, 30);
      if (!rl.allowed) return rateLimited(rl.retry_after, cors);

      if (typeof body.runToken !== "string" || !body.runToken) {
        return json(400, { error: "Nedostaje token partije." }, cors);
      }
      const runToken = body.runToken;
      const startedAtMs = await verifyRunToken(runToken, accessCode);
      if (startedAtMs === null) {
        return json(
          400,
          { error: "Nevažeći ili istekao token partije." },
          cors,
        );
      }
      if (isRunTokenConsumed(runToken)) {
        return json(
          400,
          { error: "Rezultat je već poslat za ovu partiju." },
          cors,
        );
      }

      const { score, maxFloor, maxCombo } = body;
      const normalizedScore = normalizeScoreValue(score, undefined, 250000);
      if (normalizedScore === null) {
        return json(400, { error: "Nevažeći rezultat." }, cors);
      }
      const normalizedFloor = normalizeScoreValue(maxFloor, 0, 600);
      if (normalizedFloor === null) {
        return json(400, { error: "Nevažeći sprat." }, cors);
      }
      const normalizedCombo = normalizeScoreValue(maxCombo, 0, 300);
      if (normalizedCombo === null) {
        return json(400, { error: "Nevažeći combo." }, cors);
      }

      const elapsedMs = Date.now() - startedAtMs;
      const requiredMs = minPlausibleMs(normalizedFloor, normalizedCombo);
      if (elapsedMs < requiredMs) {
        console.log(
          `game-api: submit-score rejected as implausible (fingerprint=${await fingerprint(accessCode)}, ` +
            `elapsedMs=${elapsedMs}, requiredMs=${Math.round(requiredMs)})`,
        );
        return json(400, { error: "Nevažeći rezultat." }, cors);
      }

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
        switch (result.error) {
          case "invalid_access_code":
            return json(400, { error: "Nevažeći pristupni kod." }, cors);
          case "invalid_score":
            return json(400, { error: "Nevažeći rezultat." }, cors);
          case "invalid_floor":
            return json(400, { error: "Nevažeći sprat." }, cors);
          case "invalid_combo":
            return json(400, { error: "Nevažeći combo." }, cors);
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
          avatar: entry.avatar || "guarana-original",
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
