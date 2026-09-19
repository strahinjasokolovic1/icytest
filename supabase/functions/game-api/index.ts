import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ACCESS_CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;
const VALID_AVATARS = new Set([
  "guarana-original",
  "guarana-nosugar",
  "guarana-asiana-kasa",
  "guarana-asiana-neko",
  "guarana-asiana-saiyan",
  "guarana-joker",
]);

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

function normalizeAccessCode(value: unknown) {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim().toUpperCase();
  return ACCESS_CODE_PATTERN.test(normalized) ? normalized : null;
}

function normalizeScoreValue(value: unknown, fallback: number | undefined, max: number) {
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
    avatar: row.avatar || "guarana-original",
    highScore: asNumber(row.high_score),
    maxFloor: asNumber(row.max_floor),
    maxCombo: asNumber(row.max_combo),
    createdAt: row.time_of_result,
  };
}

function adminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const key =
    JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}")["default"];
  if (!url || !key) {
    throw new Error("Missing Supabase service credentials");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function findByCode(accessCode: string) {
  const supabase = adminClient();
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
  const supabase = adminClient();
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
  const supabase = adminClient();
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
      const accessCode = normalizeAccessCode(body.userCode);
      if (!accessCode) {
        return json(400, { error: "Nevažeći format pristupnog koda." });
      }
      const row = await findByCode(accessCode);
      if (!row) {
        return json(404, { error: "Kod nije pronađen." });
      }
      const user = toUser(row);
      const rank = await getRank(user.highScore);
      const needsProfile = !row.username?.trim();
      return json(200, { success: true, isNew: needsProfile, needsProfile, user, rank });
    }

    if (action === "update-profile") {
      const accessCode = normalizeAccessCode(body.userCode);
      if (!accessCode) {
        return json(400, { error: "Nevažeći format pristupnog koda." });
      }
      const row = await findByCode(accessCode);
      if (!row) {
        return json(404, { error: "Korisnik nije pronađen." });
      }
      const updates: Record<string, string> = {};

      if (Object.prototype.hasOwnProperty.call(body, "username")) {
        if (typeof body.username !== "string") {
          return json(400, { error: "Nevažeći nadimak." });
        }
        const nextName = body.username.trim();
        if (!nextName || nextName.length > 20) {
          return json(400, { error: "Nadimak mora imati između 1 i 20 karaktera." });
        }
        const currentName = row.username?.trim() ?? "";
        if (nextName.toLowerCase() !== currentName.toLowerCase()) {
          const taken = await isUsernameTaken(nextName, row.id);
          if (taken) {
            return json(400, { error: "Taj nadimak je već zauzet." });
          }
        }
        updates.username = nextName;
      }

      if (Object.prototype.hasOwnProperty.call(body, "avatar")) {
        if (typeof body.avatar !== "string" || !VALID_AVATARS.has(body.avatar)) {
          return json(400, { error: "Nevažeći avatar." });
        }
        updates.avatar = body.avatar;
      }

      if (Object.keys(updates).length === 0) {
        return json(400, { error: "Nema validnih podataka za izmenu." });
      }

      const supabase = adminClient();
      const { data, error } = await supabase
        .from("Result")
        .update(updates)
        .eq("id", row.id)
        .select("*")
        .single();
      if (error || !data) {
        const errorText = `${error?.message ?? ""} ${error?.details ?? ""} ${error?.hint ?? ""}`;
        if (error?.code === "23505" && /username/i.test(errorText)) {
          return json(400, { error: "Taj nadimak je već zauzet." });
        }
        console.error("Profile update failed", error);
        return json(500, { error: "Greška pri čuvanju profila." });
      }
      const user = toUser(data as ResultRow);
      const rank = await getRank(user.highScore);
      return json(200, { success: true, user, rank });
    }

    if (action === "submit-score") {
      const { userCode, score, maxFloor, maxCombo } = body;
      const accessCode = normalizeAccessCode(userCode);
      if (!accessCode) {
        return json(400, { error: "Nevažeći format pristupnog koda." });
      }
      const normalizedScore = normalizeScoreValue(score, undefined, 250000);
      if (normalizedScore === null) {
        return json(400, { error: "Nevažeći rezultat." });
      }
      const normalizedFloor = normalizeScoreValue(maxFloor, 0, 600);
      if (normalizedFloor === null) {
        return json(400, { error: "Nevažeći sprat." });
      }
      const normalizedCombo = normalizeScoreValue(maxCombo, 0, 40);
      if (normalizedCombo === null) {
        return json(400, { error: "Nevažeći combo." });
      }

      const supabase = adminClient();
      const { data, error } = await supabase.rpc("submit_game_score", {
        p_access_code: accessCode,
        p_score: normalizedScore,
        p_floor: normalizedFloor,
        p_combo: normalizedCombo,
      });
      if (error) {
        console.error("Score RPC failed", error);
        return json(500, { error: "Greška pri slanju rezultata." });
      }

      const result = data as ScoreRpcResponse | null;
      if (!result || typeof result !== "object" || typeof result.ok !== "boolean") {
        console.error("Unexpected score RPC response");
        return json(500, { error: "Greška pri slanju rezultata." });
      }
      if (!result.ok) {
        switch (result.error) {
          case "invalid_access_code":
            return json(400, { error: "Nevažeći pristupni kod." });
          case "invalid_score":
            return json(400, { error: "Nevažeći rezultat." });
          case "invalid_floor":
            return json(400, { error: "Nevažeći sprat." });
          case "invalid_combo":
            return json(400, { error: "Nevažeći combo." });
        }
        console.error("Score RPC rejected request", result.error ?? "unknown");
        return json(500, { error: "Greška pri slanju rezultata." });
      }
      if (!isResultRow(result.row) || typeof result.isNewHighScore !== "boolean") {
        console.error("Incomplete score RPC response");
        return json(500, { error: "Greška pri slanju rezultata." });
      }

      const user = toUser(result.row);
      const rank = await getRank(user.highScore);
      return json(200, {
        success: true,
        isNewHighScore: result.isNewHighScore,
        user,
        rank,
      });
    }

    if (action === "leaderboard") {
      const supabase = adminClient();
      const { data, error, count } = await supabase
        .from("Result")
        .select("id, username, high_score, time_of_result, avatar, max_floor, max_combo", { count: "exact" })
        .not("username", "is", null)
        .neq("username", "")
        .order("high_score", { ascending: false })
        .order("time_of_result", { ascending: true })
        .order("id", { ascending: true })
        .limit(40);

      if (error) {
        console.error(error.message);
        return json(500, { error: "Greška pri učitavanju rang liste." });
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

      return json(200, {
        success: true,
        leaderboard,
        totalPlayers: count ?? leaderboard.length,
      });
    }

    return json(400, { error: "Nepoznata akcija." });
  } catch (err) {
    console.error(err);
    return json(500, { error: "Greška na serveru." });
  }
});
