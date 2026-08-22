import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const RUN_TTL_MS = 20 * 60 * 1000;
const START_COOLDOWN_MS = 3000;

type ResultRow = {
  id: number;
  username: string | null;
  high_score: number | string;
  time_of_result: string;
  access_code: string;
  avatar: string | null;
  max_floor: number | string | null;
  max_combo: number | string | null;
  year?: number | string | null;
};

type GameRunRow = {
  id: number;
  result_id: number;
  token_hash: string;
  started_at: string;
  expires_at: string;
  used_at: string | null;
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function asNumber(value: number | string | null | undefined, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toUser(row: ResultRow) {
  return {
    id: String(row.id),
    userCode: row.access_code,
    username: row.username?.trim() || row.access_code,
    avatar: row.avatar || "guarana-original",
    highScore: asNumber(row.high_score),
    maxFloor: asNumber(row.max_floor),
    maxCombo: asNumber(row.max_combo),
    createdAt: row.time_of_result,
  };
}

function adminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    throw new Error("Missing Supabase service credentials");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function findByCode(userCode: unknown) {
  if (!userCode || typeof userCode !== "string" || !userCode.trim()) {
    return null;
  }
  const supabase = adminClient();
  const { data, error } = await supabase
    .from("Result")
    .select("*")
    .ilike("access_code", userCode.trim().toUpperCase())
    .maybeSingle();
  if (error) {
    console.error(error.message);
    return null;
  }
  return (data as ResultRow | null) ?? null;
}

async function getRank(highScore: number) {
  const supabase = adminClient();
  const { count, error } = await supabase
    .from("Result")
    .select("id", { count: "exact", head: true })
    .eq("year", 2026)
    .gt("high_score", highScore);
  if (error) {
    console.error(error.message);
    return 1;
  }
  return (count ?? 0) + 1;
}

function plausibilityError(score: number, maxFloor: number, maxCombo: number, startedAt: string) {
  if (maxFloor < 0 || maxFloor > 600 || maxCombo < 0 || maxCombo > 40 || maxCombo > maxFloor) {
    return "Nevažeći podaci o partiji.";
  }
  const elapsedSec = (Date.now() - new Date(startedAt).getTime()) / 1000;
  if (elapsedSec < maxFloor * 0.35) {
    return "Partija je prekratka za taj sprat.";
  }
  const maxScore = maxFloor * 3500 + 8000;
  if (score < 0 || score > maxScore) {
    return "Skor nije u granicama partije.";
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action : "";

    if (action === "login" || action === "user") {
      const row = await findByCode(body.userCode);
      if (!row) {
        return json(404, { error: "Kod nije pronađen." });
      }
      const user = toUser(row);
      const rank = await getRank(user.highScore);
      return json(200, { success: true, isNew: false, user, rank });
    }

    if (action === "update-profile") {
      const row = await findByCode(body.userCode);
      if (!row) {
        return json(404, { error: "Korisnik nije pronađen." });
      }
      const updates: Record<string, string> = {};
      if (typeof body.username === "string" && body.username.trim()) {
        updates.username = body.username.trim().substring(0, 20);
      }
      if (typeof body.avatar === "string") {
        updates.avatar = body.avatar;
      }
      const supabase = adminClient();
      const { data, error } = await supabase
        .from("Result")
        .update(updates)
        .eq("id", row.id)
        .select("*")
        .single();
      if (error || !data) {
        return json(500, { error: "Greška pri čuvanju profila." });
      }
      const user = toUser(data as ResultRow);
      const rank = await getRank(user.highScore);
      return json(200, { success: true, user, rank });
    }

    if (action === "start-run") {
      const row = await findByCode(body.userCode);
      if (!row) {
        return json(404, { error: "Kod nije pronađen." });
      }

      const supabase = adminClient();
      const { data: recent } = await supabase
        .from("game_run")
        .select("id, started_at")
        .eq("result_id", row.id)
        .order("started_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (recent?.started_at && Date.now() - new Date(recent.started_at).getTime() < START_COOLDOWN_MS) {
        return json(429, { error: "Sačekaj trenutak pre nove partije." });
      }

      const runToken = randomToken();
      const tokenHash = await sha256Hex(runToken);
      const now = Date.now();
      const { error } = await supabase.from("game_run").insert({
        result_id: row.id,
        token_hash: tokenHash,
        started_at: new Date(now).toISOString(),
        expires_at: new Date(now + RUN_TTL_MS).toISOString(),
        year: asNumber(row.year, 2026),
      });

      if (error) {
        console.error(error.message);
        return json(500, { error: "Greška pri startu partije." });
      }

      return json(200, { success: true, runToken });
    }

    if (action === "submit-score") {
      const { userCode, runToken, score, maxFloor, maxCombo } = body;
      if (!userCode || typeof runToken !== "string" || !runToken || typeof score !== "number") {
        return json(400, { error: "Nedostaje token partije." });
      }

      const row = await findByCode(userCode);
      if (!row) {
        return json(404, { error: "Korisnički kod nije pronađen" });
      }

      const supabase = adminClient();
      const tokenHash = await sha256Hex(runToken);
      const { data: run, error: runError } = await supabase
        .from("game_run")
        .select("id, result_id, token_hash, started_at, expires_at, used_at")
        .eq("token_hash", tokenHash)
        .maybeSingle();

      if (runError || !run) {
        return json(400, { error: "Partija nije važeća." });
      }

      const gameRun = run as GameRunRow;
      if (gameRun.result_id !== row.id) {
        return json(400, { error: "Partija nije važeća." });
      }

      const consumeUnused = async () => {
        const { data: consumed } = await supabase
          .from("game_run")
          .update({ used_at: new Date().toISOString() })
          .eq("id", gameRun.id)
          .is("used_at", null)
          .select("id")
          .maybeSingle();
        return Boolean(consumed);
      };

      if (gameRun.used_at) {
        return json(400, { error: "Partija je već predana." });
      }
      if (new Date(gameRun.expires_at).getTime() < Date.now()) {
        await consumeUnused();
        return json(400, { error: "Partija je istekla." });
      }

      const roundedScore = Math.round(score);
      const roundedFloor = Math.round(typeof maxFloor === "number" ? maxFloor : 0);
      const roundedCombo = Math.round(typeof maxCombo === "number" ? maxCombo : 0);
      const reason = plausibilityError(roundedScore, roundedFloor, roundedCombo, gameRun.started_at);
      if (!(await consumeUnused())) {
        return json(400, { error: "Partija je već predana." });
      }
      if (reason) {
        return json(400, { error: reason });
      }

      const { data, error } = await supabase.rpc("submit_game_score", {
        p_access_code: String(userCode),
        p_score: roundedScore,
        p_floor: roundedFloor,
        p_combo: roundedCombo,
      });
      if (error) {
        console.error(error.message);
        return json(500, { error: "Greška pri slanju rezultata." });
      }
      const payload = data as { ok?: boolean; error?: string; isNewHighScore?: boolean; row?: ResultRow };
      if (!payload?.ok || !payload.row) {
        return json(404, { error: "Korisnički kod nije pronađen" });
      }
      const user = toUser(payload.row);
      const rank = await getRank(user.highScore);
      return json(200, {
        success: true,
        isNewHighScore: Boolean(payload.isNewHighScore),
        user,
        rank,
      });
    }

    return json(400, { error: "Nepoznata akcija." });
  } catch (err) {
    console.error(err);
    return json(500, { error: "Greška na serveru." });
  }
});
