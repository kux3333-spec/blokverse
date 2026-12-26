const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

const MARKET_ITEMS = [
    { id: 'face_classic', name: 'Klasyczny Uśmiech', type: 'face', created: '2026-01-10', desc: 'Podstawowy wyraz twarzy Blokverse' },
    { id: 'face_epic', name: 'Szeroki Uśmiech (:D)', type: 'face', created: '2026-02-14', desc: 'Radosna twarz odkrywcy' },
    { id: 'face_cool', name: 'Ciemne Okulary', type: 'face', created: '2026-03-05', desc: 'Stylowe okulary przeciwsłoneczne' },
    { id: 'face_angry', name: 'Bojowe Spojrzenie', type: 'face', created: '2026-04-12', desc: 'Gotowy na bitwę RPG' },
    { id: 'shirt_none', name: 'Standardowy Tors', type: 'shirt', created: '2026-01-01', desc: 'Czysty kolor torsu' },
    { id: 'shirt_blox', name: 'Koszulka Blokverse Green', type: 'shirt', created: '2026-01-20', desc: 'Oficjalna koszulka z logo B' },
    { id: 'shirt_cyber', name: 'Pancerz Neonowy', type: 'shirt', created: '2026-03-18', desc: 'Futurystyczny strój budowniczego' },
    { id: 'shirt_admin', name: 'Bluza Twórcy', type: 'shirt', created: '2026-05-01', desc: 'Czarna bluza z zielonym obrysem' },
    { id: 'hat_none', name: 'Brak Nakrycia Głowy', type: 'hat', created: '2026-01-01', desc: 'Odkryta głowa' },
    { id: 'hat_green_cap', name: 'Zielona Czapka Blokverse', type: 'hat', created: '2026-02-02', desc: 'Czapka z daszkiem w barwach platformy' },
    { id: 'hat_tophat', name: 'Czarny Cylinder', type: 'hat', created: '2026-03-22', desc: 'Elegancki wysoki cylinder' },
    { id: 'hat_crown', name: 'Szmaragdowa Korona', type: 'hat', created: '2026-06-15', desc: 'Korona dla najlepszych twórców' }
];

const DEFAULT_AVATAR = {
    head: '#f2c98a', torso: '#2ecc71', leftArm: '#f2c98a',
    rightArm: '#f2c98a', leftLeg: '#2c3e50', rightLeg: '#2c3e50',
    hat: 'hat_green_cap', face: 'face_classic', shirt: 'shirt_none'
};

async function initDB() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username VARCHAR(32) UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            blurb TEXT DEFAULT 'Gram na Blokverse!',
            avatar_data JSONB DEFAULT '${JSON.stringify(DEFAULT_AVATAR)}',
            owned_items JSONB DEFAULT '["face_classic","shirt_none","hat_none","hat_green_cap"]',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE users ADD COLUMN IF NOT EXISTS owned_items JSONB DEFAULT '["face_classic","shirt_none","hat_none","hat_green_cap"]';
        CREATE TABLE IF NOT EXISTS friendships (
            id SERIAL PRIMARY KEY,
            sender_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            receiver_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            status VARCHAR(16) DEFAULT 'pending',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(sender_id, receiver_id)
        );
        CREATE TABLE IF NOT EXISTS games (
            id SERIAL PRIMARY KEY,
            creator_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
            title VARCHAR(64) NOT NULL,
            scene_data JSONB NOT NULL,
            is_published BOOLEAN DEFAULT TRUE,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        CREATE TABLE IF NOT EXISTS "session" (
            "sid" varchar NOT NULL COLLATE "default",
            "sess" json NOT NULL,
            "expire" timestamp(6) NOT NULL
        ) WITH (OIDS=FALSE);
        ALTER TABLE "session" DROP CONSTRAINT IF EXISTS "session_pkey";
        ALTER TABLE "session" ADD CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE;
    `);
}
initDB().catch(err => console.error('Błąd bazy:', err));
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/libs', express.static(path.join(__dirname, 'node_modules')));

app.get('/download/studio', (req, res) => {
    const host = 'https://' + req.get('host');
    const bat = '@echo off\r\ntitle Blokverse Studio\r\n' +
        'reg add "HKCU\\Software\\Classes\\blokverse" /ve /d "URL:Blokverse Protocol" /f >nul 2>&1\r\n' +
        'reg add "HKCU\\Software\\Classes\\blokverse" /v "URL Protocol" /d "" /f >nul 2>&1\r\n' +
        'reg add "HKCU\\Software\\Classes\\blokverse\\shell\\open\\command" /ve /d "cmd /c start \\"\\" msedge --app=\\"' + host + '/?launch=%%1\\" --start-maximized" /f >nul 2>&1\r\n' +
        'start "" msedge --app="' + host + '/?mode=studio" --start-maximized 2>nul || start "" chrome --app="' + host + '/?mode=studio" --start-maximized 2>nul || start "" "' + host + '/?mode=studio"\r\nexit';
    res.setHeader('Content-Disposition', 'attachment; filename="BlokverseStudio.bat"');
    res.setHeader('Content-Type', 'application/bat');
    res.send(bat);
});

app.get('/download/client', (req, res) => {
    const host = 'https://' + req.get('host');
    const gameId = req.query.gameId || '';
    const bat = '@echo off\r\ntitle Blokverse Player\r\n' +
        'reg add "HKCU\\Software\\Classes\\blokverse" /ve /d "URL:Blokverse Protocol" /f >nul 2>&1\r\n' +
        'reg add "HKCU\\Software\\Classes\\blokverse" /v "URL Protocol" /d "" /f >nul 2>&1\r\n' +
        'reg add "HKCU\\Software\\Classes\\blokverse\\shell\\open\\command" /ve /d "cmd /c start \\"\\" msedge --app=\\"' + host + '/?launch=%%1\\" --start-maximized" /f >nul 2>&1\r\n' +
        'start "" msedge --app="' + host + '/?mode=client&gameId=' + gameId + '" --start-maximized 2>nul || start "" chrome --app="' + host + '/?mode=client&gameId=' + gameId + '" --start-maximized 2>nul || start "" "' + host + '/?mode=client&gameId=' + gameId + '"\r\nexit';
    res.setHeader('Content-Disposition', 'attachment; filename="BlokversePlayer.bat"');
    res.setHeader('Content-Type', 'application/bat');
    res.send(bat);
});

const sessionMiddleware = session({
    store: new pgSession({ pool, tableName: 'session' }),
    secret: process.env.SESSION_SECRET || 'blokverse_secret_key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 30 * 24 * 60 * 60 * 1000 }
});

app.use(sessionMiddleware);
io.engine.use(sessionMiddleware);

const onlineUsers = new Map();
const gameRooms = new Map();

io.on('connection', (socket) => {
    const userId = socket.request.session?.userId;
    const username = socket.request.session?.username;
    if (userId) {
        if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
        onlineUsers.get(userId).add(socket.id);
        io.emit('presence_update', { userId, online: true });
    }
    socket.on('join_game', async ({ gameId }) => {
        const roomName = 'game_' + gameId;
        socket.join(roomName);
        socket.currentGameRoom = roomName;
        socket.currentGameId = gameId;
        let avatar = { ...DEFAULT_AVATAR };
        if (userId) {
            const res = await pool.query('SELECT avatar_data FROM users WHERE id = $1', [userId]);
            if (res.rows.length && res.rows[0].avatar_data) avatar = res.rows[0].avatar_data;
        }
        if (!gameRooms.has(gameId)) gameRooms.set(gameId, new Map());
        const roomPlayers = gameRooms.get(gameId);
        const playerInfo = { id: socket.id, username: username || 'Gracz', x: 0, y: 2, z: 0, rotY: 0, avatar };
        roomPlayers.set(socket.id, playerInfo);
        socket.emit('room_players', Array.from(roomPlayers.values()));
        socket.to(roomName).emit('player_joined', playerInfo);
    });
    socket.on('player_move', (pos) => {
        if (!socket.currentGameId || !gameRooms.has(socket.currentGameId)) return;
        const p = gameRooms.get(socket.currentGameId).get(socket.id);
        if (p) {
            p.x = pos.x; p.y = pos.y; p.z = pos.z; p.rotY = pos.rotY;
            socket.to(socket.currentGameRoom).emit('player_moved', { id: socket.id, x: pos.x, y: pos.y, z: pos.z, rotY: pos.rotY });
        }
    });
    socket.on('rpg_fired', (data) => {
        if (socket.currentGameRoom) socket.to(socket.currentGameRoom).emit('remote_rpg', data);
    });
    socket.on('leave_game', () => {
        if (socket.currentGameId && gameRooms.has(socket.currentGameId)) {
            gameRooms.get(socket.currentGameId).delete(socket.id);
            socket.to(socket.currentGameRoom).emit('player_left', socket.id);
            socket.leave(socket.currentGameRoom);
            socket.currentGameId = null;
        }
    });
    socket.on('disconnect', () => {
        if (socket.currentGameId && gameRooms.has(socket.currentGameId)) {
            gameRooms.get(socket.currentGameId).delete(socket.id);
            socket.to(socket.currentGameRoom).emit('player_left', socket.id);
        }
        if (userId) {
            const set = onlineUsers.get(userId);
            if (set) {
                set.delete(socket.id);
                if (set.size === 0) {
                    onlineUsers.delete(userId);
                    io.emit('presence_update', { userId, online: false });
                }
            }
        }
    });
});
app.get('/ping', (req, res) => res.status(200).send('PONG'));

app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password || username.length < 3 || username.length > 20 || !/^[a-zA-Z0-9_]+$/.test(username) || password.length < 5) {
        return res.status(400).json({ error: 'Nick 3-20 znaków, hasło min. 5.' });
    }
    try {
        const hash = await bcrypt.hash(password, 10);
        const result = await pool.query('INSERT INTO users (username, password_hash, avatar_data) VALUES ($1, $2, $3) RETURNING id, username', [username, hash, JSON.stringify(DEFAULT_AVATAR)]);
        req.session.userId = result.rows[0].id;
        req.session.username = result.rows[0].username;
        res.json({ success: true });
    } catch (err) {
        res.status(400).json({ error: err.code === '23505' ? 'Nick zajęty.' : 'Błąd rejestracji.' });
    }
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const result = await pool.query('SELECT * FROM users WHERE LOWER(username) = LOWER($1)', [username]);
    if (!result.rows.length || !await bcrypt.compare(password, result.rows[0].password_hash)) {
        return res.status(400).json({ error: 'Zły login lub hasło.' });
    }
    req.session.userId = result.rows[0].id;
    req.session.username = result.rows[0].username;
    res.json({ success: true });
});

app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({ success: true })));

app.get('/api/me', async (req, res) => {
    if (!req.session.userId) return res.json({ loggedIn: false });
    const result = await pool.query('SELECT id, username, blurb, avatar_data, owned_items, created_at FROM users WHERE id = $1', [req.session.userId]);
    res.json(result.rows.length ? { loggedIn: true, user: result.rows[0] } : { loggedIn: false });
});

app.post('/api/profile/blurb', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Zaloguj się.' });
    const blurb = (req.body.blurb || '').slice(0, 200);
    await pool.query('UPDATE users SET blurb = $1 WHERE id = $2', [blurb, req.session.userId]);
    res.json({ success: true, blurb });
});

app.post('/api/change-password', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const { oldPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 5) return res.status(400).json({ error: 'Min. 5 znaków.' });
    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.session.userId]);
    if (!await bcrypt.compare(oldPassword, result.rows[0].password_hash)) return res.status(400).json({ error: 'Stare hasło błędne.' });
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await bcrypt.hash(newPassword, 10), req.session.userId]);
    res.json({ success: true, message: 'Hasło zmienione.' });
});

app.get('/api/market', (req, res) => res.json(MARKET_ITEMS));

app.post('/api/market/buy', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Zaloguj się.' });
    const { itemId } = req.body;
    const item = MARKET_ITEMS.find(i => i.id === itemId);
    if (!item) return res.status(404).json({ error: 'Nie ma takiego przedmiotu.' });
    const uRes = await pool.query('SELECT owned_items FROM users WHERE id = $1', [req.session.userId]);
    const owned = uRes.rows[0].owned_items || [];
    if (!owned.includes(itemId)) {
        owned.push(itemId);
        await pool.query('UPDATE users SET owned_items = $1 WHERE id = $2', [JSON.stringify(owned), req.session.userId]);
    }
    res.json({ success: true, owned });
});

app.post('/api/avatar/save', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Zaloguj się.' });
    await pool.query('UPDATE users SET avatar_data = $1 WHERE id = $2', [JSON.stringify(req.body.avatarData), req.session.userId]);
    res.json({ success: true });
});

app.get('/api/users/search', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const q = (req.query.q || '').trim();
    if (!q) return res.json([]);
    const result = await pool.query('SELECT id, username FROM users WHERE username ILIKE $1 AND id != $2 LIMIT 20', [`%${q}%`, req.session.userId]);
    res.json(result.rows.map(u => ({ ...u, online: onlineUsers.has(u.id) })));
});

app.get('/api/users/:id/profile', async (req, res) => {
    const result = await pool.query('SELECT id, username, blurb, avatar_data, owned_items, created_at FROM users WHERE id = $1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Nie znaleziono gracza.' });
    const u = result.rows[0];
    res.json({ ...u, online: onlineUsers.has(u.id), items: MARKET_ITEMS.filter(m => (u.owned_items || []).includes(m.id)) });
});
app.get('/api/friends', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const uid = req.session.userId;
    const friendsRes = await pool.query(`SELECT u.id, u.username FROM friendships f JOIN users u ON (u.id = CASE WHEN f.sender_id = $1 THEN f.receiver_id ELSE f.sender_id END) WHERE (f.sender_id = $1 OR f.receiver_id = $1) AND f.status = 'accepted'`, [uid]);
    const pendingRes = await pool.query(`SELECT f.id AS request_id, u.username FROM friendships f JOIN users u ON u.id = f.sender_id WHERE f.receiver_id = $1 AND f.status = 'pending'`, [uid]);
    res.json({ friends: friendsRes.rows.map(f => ({ ...f, online: onlineUsers.has(f.id) })), requests: pendingRes.rows });
});

app.post('/api/friends/request', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const targetId = parseInt(req.body.targetId, 10);
    const existing = await pool.query('SELECT id FROM friendships WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1)', [req.session.userId, targetId]);
    if (existing.rows.length) return res.status(400).json({ error: 'Już wysłano lub jesteście znajomymi.' });
    await pool.query('INSERT INTO friendships (sender_id, receiver_id, status) VALUES ($1, $2, $3)', [req.session.userId, targetId, 'pending']);
    res.json({ success: true });
});

app.post('/api/friends/respond', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const { requestId, action } = req.body;
    if (action === 'accept') await pool.query('UPDATE friendships SET status = $1 WHERE id = $2 AND receiver_id = $3', ['accepted', requestId, req.session.userId]);
    else await pool.query('DELETE FROM friendships WHERE id = $1 AND receiver_id = $2', [requestId, req.session.userId]);
    res.json({ success: true });
});

app.post('/api/games/save', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Zaloguj się.' });
    const { gameId, title, sceneData } = req.body;
    if (!title || !sceneData) return res.status(400).json({ error: 'Podaj tytuł gry.' });
    if (gameId) {
        await pool.query('UPDATE games SET title = $1, scene_data = $2, updated_at = CURRENT_TIMESTAMP WHERE id = $3 AND creator_id = $4', [title, JSON.stringify(sceneData), gameId, req.session.userId]);
        res.json({ success: true, gameId });
    } else {
        const result = await pool.query('INSERT INTO games (creator_id, title, scene_data, is_published) VALUES ($1, $2, $3, TRUE) RETURNING id', [req.session.userId, title, JSON.stringify(sceneData)]);
        res.json({ success: true, gameId: result.rows[0].id });
    }
});

app.get('/api/games', async (req, res) => {
    const result = await pool.query('SELECT g.id, g.title, g.updated_at, u.username AS creator_name FROM games g JOIN users u ON u.id = g.creator_id WHERE g.is_published = TRUE ORDER BY g.updated_at DESC');
    res.json(result.rows.map(g => ({ ...g, playersOnline: gameRooms.has(g.id) ? gameRooms.get(g.id).size : 0 })));
});

app.get('/api/games/:id', async (req, res) => {
    const result = await pool.query('SELECT g.*, u.username AS creator_name FROM games g JOIN users u ON u.id = g.creator_id WHERE g.id = $1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Nie znaleziono gry.' });
    res.json(result.rows[0]);
});

async function ensureDefaultObbyGame() {
    try {
        const gRes = await pool.query('SELECT id FROM games LIMIT 1');
        if (gRes.rows.length > 0) return;
        let uRes = await pool.query('SELECT id FROM users ORDER BY id ASC LIMIT 1');
        if (!uRes.rows.length) {
            const hash = await bcrypt.hash('admin12345', 10);
            uRes = await pool.query("INSERT INTO users (username, password_hash, blurb) VALUES ('BlokverseAdmin', $1, 'Oficjalny twórca map Blokverse!') RETURNING id", [hash]);
        }
        const obbyParts = [
            { name: 'StartPlatform', shape: 'Block', x: 0, y: 0, z: 0, sx: 16, sy: 1, sz: 16, color: '#2e7d32', studs: true, anchored: true, destructible: false },
            { name: 'SpawnLocation', shape: 'Block', x: 0, y: 0.75, z: 0, sx: 6, sy: 0.5, sz: 6, color: '#9aa0a6', studs: false, isSpawn: true, anchored: true, destructible: false },
            { name: 'ObbyStep1', shape: 'Block', x: 0, y: 1.5, z: -13, sx: 6, sy: 1, sz: 6, color: '#e53935', studs: true, anchored: true, destructible: false },
            { name: 'ObbyStep2', shape: 'Block', x: 4, y: 3.0, z: -22, sx: 5, sy: 1, sz: 5, color: '#fdd835', studs: true, anchored: true, destructible: false },
            { name: 'ObbyStep3', shape: 'Block', x: -3, y: 4.5, z: -31, sx: 5, sy: 1, sz: 5, color: '#1e88e5', studs: true, anchored: true, destructible: false },
            { name: 'ObbyStep4', shape: 'Block', x: 0, y: 6.0, z: -40, sx: 4, sy: 1, sz: 8, color: '#fb8c00', studs: true, anchored: true, destructible: false },
            { name: 'ObbyStep5', shape: 'Block', x: 0, y: 7.5, z: -51, sx: 5, sy: 1, sz: 5, color: '#8e24aa', studs: true, anchored: true, destructible: false },
            { name: 'FinishPlatform', shape: 'Block', x: 0, y: 8.5, z: -64, sx: 16, sy: 1, sz: 16, color: '#00e676', studs: true, anchored: true, destructible: false }
        ];
        await pool.query('INSERT INTO games (creator_id, title, scene_data, is_published) VALUES ($1, $2, $3, TRUE)', [uRes.rows[0].id, 'Blokverse Classic Obby (Studs)', JSON.stringify({ parts: obbyParts, luaCode: 'print("Witaj w Classic Obby! Skacz po klockach ze Studs!")' })]);
    } catch (e) { console.error('Obby init:', e.message); }
}
setTimeout(ensureDefaultObbyGame, 3000);

server.listen(PORT, () => console.log('Blokverse uruchomiony na porcie ' + PORT));
