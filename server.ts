import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';

interface UserData {
  id: string;
  userCode: string;
  username: string;
  avatar: string;
  highScore: number;
  maxFloor: number;
  maxCombo: number;
  gamesPlayed: number;
  totalFloorsClimbed: number;
  createdAt: string;
}

interface DatabaseSchema {
  users: Record<string, UserData>; // userCode -> UserData
}

const DB_FILE = path.join(process.cwd(), 'data', 'db.json');

// Ensure database file directory exists and populate initial seed data if empty
function loadDatabase(): DatabaseSchema {
  try {
    const dir = path.dirname(DB_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!fs.existsSync(DB_FILE)) {
      const initialSeed: DatabaseSchema = {
        users: {
          'GUA-7777': {
            id: 'u-legend',
            userCode: 'GUA-7777',
            username: 'NoSleepKing 🦉',
            avatar: 'guarana-original',
            highScore: 28450,
            maxFloor: 168,
            maxCombo: 8,
            gamesPlayed: 142,
            totalFloorsClimbed: 4210,
            createdAt: new Date(Date.now() - 86400000 * 15).toISOString(),
          },
          'GUA-JOKER': {
            id: 'u-joker',
            userCode: 'GUA-JOKER',
            username: 'JokicMVP_15 🃏',
            avatar: 'guarana-joker',
            highScore: 24300,
            maxFloor: 148,
            maxCombo: 7,
            gamesPlayed: 96,
            totalFloorsClimbed: 3450,
            createdAt: new Date(Date.now() - 86400000 * 12).toISOString(),
          },
          'GUA-1001': {
            id: 'u-speedy',
            userCode: 'GUA-1001',
            username: 'AsianaNinja 🥷',
            avatar: 'guarana-asiana-saiyan',
            highScore: 21900,
            maxFloor: 134,
            maxCombo: 7,
            gamesPlayed: 88,
            totalFloorsClimbed: 2890,
            createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
          },
          'GUA-2020': {
            id: 'u-neko',
            userCode: 'GUA-2020',
            username: 'LuckyNeko 🐱',
            avatar: 'guarana-asiana-neko',
            highScore: 17600,
            maxFloor: 112,
            maxCombo: 6,
            gamesPlayed: 64,
            totalFloorsClimbed: 1980,
            createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
          },
          'GUA-3030': {
            id: 'u-samurai',
            userCode: 'GUA-3030',
            username: 'RoninKasa ⚔️',
            avatar: 'guarana-asiana-kasa',
            highScore: 14200,
            maxFloor: 94,
            maxCombo: 5,
            gamesPlayed: 51,
            totalFloorsClimbed: 1450,
            createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
          },
          'GUA-5050': {
            id: 'u-nosugar',
            userCode: 'GUA-5050',
            username: 'ZeroSugarPro ⚡',
            avatar: 'guarana-nosugar',
            highScore: 11800,
            maxFloor: 82,
            maxCombo: 5,
            gamesPlayed: 39,
            totalFloorsClimbed: 1120,
            createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
          },
        },
      };
      fs.writeFileSync(DB_FILE, JSON.stringify(initialSeed, null, 2), 'utf8');
      return initialSeed;
    }

    const data = fs.readFileSync(DB_FILE, 'utf8');
    return JSON.parse(data) as DatabaseSchema;
  } catch (err) {
    console.error('Error loading DB file:', err);
    return { users: {} };
  }
}

function saveDatabase(db: DatabaseSchema) {
  try {
    const dir = path.dirname(DB_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch (err) {
    console.error('Error saving DB file:', err);
  }
}

// Generate unique 6-character user code (e.g., GUA-8492)
function generateUniqueUserCode(db: DatabaseSchema): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  let attempts = 0;

  do {
    let randomPart = '';
    for (let i = 0; i < 4; i++) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    code = `GUA-${randomPart}`;
    attempts++;
  } while (db.users[code] && attempts < 1000);

  return code;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', brand: 'Guarana No Sleep', time: new Date().toISOString() });
  });

  // Generate suggested new code
  app.get('/api/auth/suggest-code', (_req, res) => {
    const db = loadDatabase();
    const code = generateUniqueUserCode(db);
    res.json({ success: true, suggestedCode: code });
  });

  // Check code existence (unified check)
  app.post('/api/auth/check-code', (req, res) => {
    const { userCode } = req.body;
    if (!userCode || typeof userCode !== 'string' || !userCode.trim()) {
      res.status(400).json({ error: 'Molimo unesite kod.' });
      return;
    }

    const cleanCode = userCode.trim().toUpperCase();
    const db = loadDatabase();
    const existing = db.users[cleanCode];

    if (existing) {
      res.json({
        success: true,
        exists: true,
        user: existing,
      });
    } else {
      res.json({
        success: true,
        exists: false,
        userCode: cleanCode,
      });
    }
  });

  // Unified Access Flow:
  // If userCode exists in db -> treat as login and return existing user
  // If userCode is first time used -> treat as sign up and create user with the chosen username & avatar
  app.post('/api/auth/access', (req, res) => {
    const { userCode, username, avatar } = req.body;

    if (!userCode || typeof userCode !== 'string' || !userCode.trim()) {
      res.status(400).json({ error: 'Molimo unesite pristupni kod.' });
      return;
    }

    const cleanCode = userCode.trim().toUpperCase();
    const db = loadDatabase();
    const existingUser = db.users[cleanCode];

    if (existingUser) {
      // User exists -> Log In & return user
      res.json({
        success: true,
        isNew: false,
        user: existingUser,
      });
      return;
    }

    // Code is new -> Must provide username to create new profile
    if (!username || typeof username !== 'string' || username.trim().length === 0) {
      res.json({
        success: true,
        isNew: true,
        requiresProfile: true,
        userCode: cleanCode,
        message: 'Ovaj kod je nov. Unesite vaš nadimak i izaberite Guarana sovu.',
      });
      return;
    }

    // Create new profile under this code
    const id = `u-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newUser: UserData = {
      id,
      userCode: cleanCode,
      username: username.trim().substring(0, 20),
      avatar: avatar || 'guarana-original',
      highScore: 0,
      maxFloor: 0,
      maxCombo: 0,
      gamesPlayed: 0,
      totalFloorsClimbed: 0,
      createdAt: new Date().toISOString(),
    };

    db.users[cleanCode] = newUser;
    saveDatabase(db);

    res.json({
      success: true,
      isNew: true,
      user: newUser,
    });
  });

  // Legacy Sign Up Route
  app.post('/api/auth/signup', (req, res) => {
    const { username, avatar } = req.body;

    if (!username || typeof username !== 'string' || username.trim().length === 0) {
      res.status(400).json({ error: 'Nevažeće korisničko ime / Invalid username' });
      return;
    }

    const db = loadDatabase();
    const userCode = generateUniqueUserCode(db);
    const id = `u-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

    const newUser: UserData = {
      id,
      userCode,
      username: username.trim().substring(0, 20),
      avatar: avatar || 'guarana-original',
      highScore: 0,
      maxFloor: 0,
      maxCombo: 0,
      gamesPlayed: 0,
      totalFloorsClimbed: 0,
      createdAt: new Date().toISOString(),
    };

    db.users[userCode] = newUser;
    saveDatabase(db);

    res.json({
      success: true,
      userCode,
      user: newUser,
    });
  });

  // Legacy Login Route
  app.post('/api/auth/login', (req, res) => {
    const { userCode } = req.body;

    if (!userCode || typeof userCode !== 'string') {
      res.status(400).json({ error: 'Molimo unesite vaš jedinstveni kod' });
      return;
    }

    const cleanCode = userCode.trim().toUpperCase();
    const db = loadDatabase();

    const user = db.users[cleanCode];
    if (!user) {
      res.status(404).json({ error: 'Korisnički kod nije pronađen.' });
      return;
    }

    res.json({
      success: true,
      user,
    });
  });

  // Fetch User Info
  app.get('/api/user/:code', (req, res) => {
    const cleanCode = req.params.code.trim().toUpperCase();
    const db = loadDatabase();

    const user = db.users[cleanCode];
    if (!user) {
      res.status(404).json({ error: 'Korisnik nije pronađen' });
      return;
    }

    // Calculate rank
    const sortedUsers = Object.values(db.users).sort((a, b) => b.highScore - a.highScore);
    const rank = sortedUsers.findIndex((u) => u.userCode === cleanCode) + 1;

    res.json({
      success: true,
      user,
      rank,
    });
  });

  // Update Profile (Username & Avatar)
  app.post('/api/user/update-profile', (req, res) => {
    const { userCode, username, avatar } = req.body;

    if (!userCode || typeof userCode !== 'string') {
      res.status(400).json({ error: 'Nevažeći korisnički kod.' });
      return;
    }

    const cleanCode = userCode.trim().toUpperCase();
    const db = loadDatabase();

    const user = db.users[cleanCode];
    if (!user) {
      res.status(404).json({ error: 'Korisnik nije pronađen.' });
      return;
    }

    if (username && typeof username === 'string' && username.trim().length > 0) {
      user.username = username.trim().substring(0, 20);
    }

    if (avatar && typeof avatar === 'string') {
      user.avatar = avatar;
    }

    db.users[cleanCode] = user;
    saveDatabase(db);

    const sortedUsers = Object.values(db.users).sort((a, b) => b.highScore - a.highScore);
    const rank = sortedUsers.findIndex((u) => u.userCode === cleanCode) + 1;

    res.json({
      success: true,
      user,
      rank,
    });
  });

  // Submit Game Score
  app.post('/api/scores', (req, res) => {
    const { userCode, score, maxFloor, maxCombo } = req.body;

    if (!userCode || typeof score !== 'number' || score < 0) {
      res.status(400).json({ error: 'Nevažeći podaci o rezultatu' });
      return;
    }

    const cleanCode = userCode.trim().toUpperCase();
    const db = loadDatabase();

    const user = db.users[cleanCode];
    if (!user) {
      res.status(404).json({ error: 'Korisnički kod nije pronađen' });
      return;
    }

    const isNewHighScore = score > user.highScore;
    user.gamesPlayed = (user.gamesPlayed || 0) + 1;
    user.totalFloorsClimbed = (user.totalFloorsClimbed || 0) + (maxFloor || 0);

    if (isNewHighScore) {
      user.highScore = Math.round(score);
    }
    if ((maxFloor || 0) > (user.maxFloor || 0)) {
      user.maxFloor = Math.round(maxFloor);
    }
    if ((maxCombo || 0) > (user.maxCombo || 0)) {
      user.maxCombo = Math.round(maxCombo);
    }

    db.users[cleanCode] = user;
    saveDatabase(db);

    // Calculate global rank
    const sortedUsers = Object.values(db.users).sort((a, b) => b.highScore - a.highScore);
    const rank = sortedUsers.findIndex((u) => u.userCode === cleanCode) + 1;

    res.json({
      success: true,
      isNewHighScore,
      user,
      rank,
    });
  });

  // Get Global Leaderboard
  app.get('/api/leaderboard', (_req, res) => {
    const db = loadDatabase();
    const sortedUsers = Object.values(db.users)
      .sort((a, b) => b.highScore - a.highScore)
      .slice(0, 40)
      .map((u, index) => ({
        id: u.id,
        userCode: u.userCode,
        username: u.username,
        avatar: u.avatar,
        highScore: u.highScore,
        maxFloor: u.maxFloor,
        maxCombo: u.maxCombo,
        gamesPlayed: u.gamesPlayed,
        createdAt: u.createdAt,
        rank: index + 1,
      }));

    res.json({
      success: true,
      leaderboard: sortedUsers,
      totalPlayers: Object.keys(db.users).length,
    });
  });

  // Vite middleware setup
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
