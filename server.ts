import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getSupabase, RESULT_TABLE, type ResultRow } from './src/lib/supabase';

interface UserData {
  id: string;
  userCode: string;
  username: string;
  avatar: string;
  highScore: number;
  maxFloor: number;
  maxCombo: number;
  createdAt: string;
}

function asNumber(value: number | string | null | undefined, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toUser(row: ResultRow): UserData {
  return {
    id: String(row.id),
    userCode: row.access_code,
    username: row.username?.trim() || row.access_code,
    avatar: row.avatar || 'guarana-original',
    highScore: asNumber(row.high_score),
    maxFloor: asNumber(row.max_floor),
    maxCombo: asNumber(row.max_combo),
    createdAt: row.time_of_result,
  };
}

async function findResultByCode(rawCode: unknown): Promise<ResultRow | null> {
  if (!rawCode || typeof rawCode !== 'string' || !rawCode.trim()) {
    return null;
  }

  const cleanCode = rawCode.trim().toUpperCase();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from(RESULT_TABLE)
    .select('*')
    .ilike('access_code', cleanCode)
    .maybeSingle();

  if (error) {
    console.error('Supabase lookup error:', error.message);
    return null;
  }

  return (data as ResultRow | null) ?? null;
}

async function getRank(highScore: number): Promise<number> {
  const supabase = getSupabase();
  const { count, error } = await supabase
    .from(RESULT_TABLE)
    .select('id', { count: 'exact', head: true })
    .gt('high_score', highScore);

  if (error) {
    console.error('Supabase rank error:', error.message);
    return 1;
  }

  return (count ?? 0) + 1;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', brand: 'Guarana No Sleep', time: new Date().toISOString() });
  });

  app.post('/api/auth/check-code', async (req, res) => {
    try {
      const row = await findResultByCode(req.body?.userCode);
      if (row) {
        res.json({ success: true, exists: true, user: toUser(row) });
        return;
      }
      res.json({ success: true, exists: false });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Greška pri proveri koda.' });
    }
  });

  app.post('/api/auth/access', async (req, res) => {
    try {
      const { userCode } = req.body;
      if (!userCode || typeof userCode !== 'string' || !userCode.trim()) {
        res.status(400).json({ error: 'Molimo unesite pristupni kod.' });
        return;
      }

      const row = await findResultByCode(userCode);
      if (!row) {
        res.status(404).json({ error: 'Kod nije pronađen.' });
        return;
      }

      res.json({
        success: true,
        isNew: false,
        user: toUser(row),
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Greška pri prijavi.' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const row = await findResultByCode(req.body?.userCode);
      if (!row) {
        res.status(404).json({ error: 'Korisnički kod nije pronađen.' });
        return;
      }
      res.json({ success: true, user: toUser(row) });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Greška pri prijavi.' });
    }
  });

  app.get('/api/user/:code', async (req, res) => {
    try {
      const row = await findResultByCode(req.params.code);
      if (!row) {
        res.status(404).json({ error: 'Korisnik nije pronađen' });
        return;
      }

      const user = toUser(row);
      const rank = await getRank(user.highScore);
      res.json({ success: true, user, rank });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Greška pri učitavanju korisnika.' });
    }
  });

  app.post('/api/user/update-profile', async (req, res) => {
    try {
      const { userCode, username, avatar } = req.body;
      const row = await findResultByCode(userCode);
      if (!row) {
        res.status(404).json({ error: 'Korisnik nije pronađen.' });
        return;
      }

      const updates: Record<string, string> = {};
      if (username && typeof username === 'string' && username.trim().length > 0) {
        updates.username = username.trim().substring(0, 20);
      }
      if (avatar && typeof avatar === 'string') {
        updates.avatar = avatar;
      }

      const supabase = getSupabase();
      const { data, error } = await supabase
        .from(RESULT_TABLE)
        .update(updates)
        .eq('id', row.id)
        .select('*')
        .single();

      if (error || !data) {
        console.error(error);
        res.status(500).json({ error: 'Greška pri čuvanju profila.' });
        return;
      }

      const user = toUser(data as ResultRow);
      const rank = await getRank(user.highScore);
      res.json({ success: true, user, rank });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Greška pri čuvanju profila.' });
    }
  });

  app.post('/api/scores', async (req, res) => {
    try {
      const { userCode, score, maxFloor, maxCombo } = req.body;
      if (!userCode || typeof score !== 'number' || score < 0) {
        res.status(400).json({ error: 'Nevažeći podaci o rezultatu' });
        return;
      }

      const row = await findResultByCode(userCode);
      if (!row) {
        res.status(404).json({ error: 'Korisnički kod nije pronađen' });
        return;
      }

      const roundedScore = Math.round(score);
      const roundedFloor = Math.round(maxFloor || 0);
      const roundedCombo = Math.round(maxCombo || 0);
      const current = toUser(row);
      const isNewHighScore = roundedScore > current.highScore;

      const supabase = getSupabase();
      const { data, error } = await supabase
        .from(RESULT_TABLE)
        .update({
          high_score: isNewHighScore ? roundedScore : current.highScore,
          time_of_result: new Date().toISOString(),
          max_floor: Math.max(current.maxFloor, roundedFloor),
          max_combo: Math.max(current.maxCombo, roundedCombo),
        })
        .eq('id', row.id)
        .select('*')
        .single();

      if (error || !data) {
        console.error(error);
        res.status(500).json({ error: 'Greška pri slanju rezultata.' });
        return;
      }

      const user = toUser(data as ResultRow);
      const rank = await getRank(user.highScore);
      res.json({ success: true, isNewHighScore, user, rank });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Greška pri slanju rezultata.' });
    }
  });

  app.get('/api/leaderboard', async (_req, res) => {
    try {
      const supabase = getSupabase();
      const { data, error, count } = await supabase
        .from(RESULT_TABLE)
        .select('*', { count: 'exact' })
        .order('high_score', { ascending: false })
        .limit(40);

      if (error) {
        console.error(error);
        res.status(500).json({ error: 'Greška pri učitavanju rang liste.' });
        return;
      }

      const leaderboard = ((data as ResultRow[]) || []).map((row, index) => {
        const user = toUser(row);
        return {
          id: user.id,
          userCode: user.userCode,
          username: user.username,
          avatar: user.avatar,
          highScore: user.highScore,
          maxFloor: user.maxFloor,
          maxCombo: user.maxCombo,
          createdAt: user.createdAt,
          rank: index + 1,
        };
      });

      res.json({
        success: true,
        leaderboard,
        totalPlayers: count ?? leaderboard.length,
      });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Greška pri učitavanju rang liste.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
