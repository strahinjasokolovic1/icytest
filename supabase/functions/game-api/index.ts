import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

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
      const row = await findByCode(body.userCode);
      if (!row) {
        return json(404, { error: "Kod nije pronađen." });
      }
      const user = toUser(row);
      const rank = await getRank(user.highScore);
      const needsProfile = !row.username?.trim();
      return json(200, { success: true, isNew: needsProfile, needsProfile, user, rank });
    }

    if (action === "update-profile") {
      const row = await findByCode(body.userCode);
      if (!row) {
        return json(404, { error: "Korisnik nije pronađen." });
      }
      const updates: Record<string, string> = {};
      if (typeof body.username === "string" && body.username.trim()) {
        const nextName = body.username.trim().substring(0, 20);
        const currentName = row.username?.trim() ?? "";
        if (nextName.toLowerCase() !== currentName.toLowerCase()) {
          const taken = await isUsernameTaken(nextName, row.id);
          if (taken) {
            return json(400, { error: "Taj nadimak je već zauzet." });
          }
        }
        updates.username = nextName;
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

    if (action === "submit-score") {
      const { userCode, score, maxFloor, maxCombo } = body;
      if (!userCode || typeof score !== "number" || score < 0) {
        return json(400, { error: "Nevažeći podaci o rezultatu" });
      }

      const row = await findByCode(userCode);
      if (!row) {
        return json(404, { error: "Korisnički kod nije pronađen" });
      }

      const nextScore = Math.round(score);
      const nextFloor = Math.round(typeof maxFloor === "number" ? maxFloor : 0);
      const nextCombo = Math.round(typeof maxCombo === "number" ? maxCombo : 0);
      const isNewHighScore = nextScore > asNumber(row.high_score);
      const updates: Record<string, number | string> = {};

      if (isNewHighScore) {
        updates.high_score = nextScore;
        updates.time_of_result = new Date().toISOString();
      }
      if (nextFloor > asNumber(row.max_floor)) {
        updates.max_floor = nextFloor;
      }
      if (nextCombo > asNumber(row.max_combo)) {
        updates.max_combo = nextCombo;
      }

      let saved: ResultRow = row;
      if (Object.keys(updates).length > 0) {
        const supabase = adminClient();
        const { data, error } = await supabase
          .from("Result")
          .update(updates)
          .eq("id", row.id)
          .select("*")
          .single();
        if (error || !data) {
          console.error(error?.message);
          return json(500, { error: "Greška pri slanju rezultata." });
        }
        saved = data as ResultRow;
      }

      const user = toUser(saved);
      const rank = await getRank(user.highScore);
      return json(200, {
        success: true,
        isNewHighScore,
        user,
        rank,
      });
    }

    if (action === "leaderboard") {
      const supabase = adminClient();
      const { data, error, count } = await supabase
        .from("Result")
        .select("id, username, high_score, time_of_result, avatar, max_floor, max_combo", { count: "exact" })
        .eq("year", 2026)
        .not("username", "is", null)
        .neq("username", "")
        .order("high_score", { ascending: false })
        .limit(40);

      if (error) {
        console.error(error.message);
        return json(500, { error: "Greška pri učitavanju rang liste." });
      }

      const leaderboard = (data ?? []).map((row, index) => {
        const entry = row as Omit<ResultRow, "access_code">;
        return {
          id: String(entry.id),
          userCode: "",
          username: entry.username?.trim() || "Igrač",
          avatar: entry.avatar || "guarana-original",
          highScore: asNumber(entry.high_score),
          maxFloor: asNumber(entry.max_floor),
          maxCombo: asNumber(entry.max_combo),
          createdAt: entry.time_of_result,
          rank: index + 1,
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
