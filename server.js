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
    { id: 'face_classic', name: 'Klasyczny Uśmiech', type: 'face', created: '2008-05-12', desc: 'Oryginalna buźka z 2008 roku' },
    { id: 'face_epic', name: 'Epicka Twarz (:D)', type: 'face', created: '2009-02-18', desc: 'Szeroki uśmiech weterana' },
    { id: 'face_cool', name: 'Okulary Przeciwsłoneczne', type: 'face', created: '2009-07-04', desc: 'Stylówa na lato 2009' },
    { id: 'face_angry', name: 'Groźny Wojownik', type: 'face', created: '2009-10-31', desc: 'Gotowy na bitwę RPG' },
    { id: 'shirt_none', name: 'Brak Koszulki (Goły Tors)', type: 'shirt', created: '2008-01-01', desc: 'Klasyczny kolorowy tors' },
    { id: 'shirt_blox', name: 'Koszulka BLOKVERSE 2009', type: 'shirt', created: '2009-01-15', desc: 'Oficjalny T-Shirt platformy' },
    { id: 'shirt_noob', name: 'Strój Klasycznego Nooba', type: 'shirt', created: '2008-08-20', desc: 'Niebieski tors z emblematem' },
    { id: 'shirt_admin', name: 'Bluza Buildera / Admina', type: 'shirt', created: '2009-04-01', desc: 'Czarna bluza twórcy gier' },
    { id: 'hat_none', name: 'Brak Czapki', type: 'hat', created: '2008-01-01', desc: 'Odkryta żółta głowa' },
    { id: 'hat_red_cap', name: 'Czerwona Czapka z Daszkiem', type: 'hat', created: '2008-06-10', desc: 'Legendarna czapka z daszkiem' },
    { id: 'hat_tophat', name: 'Czarny Cylinder Dżentelmena', type: 'hat', created: '2009-03-22', desc: 'Elegancki wysoki cylinder' },
    { id: 'hat_crown', name: 'Złota Korona Króla', type: 'hat', created: '2009-11-11', desc: 'Korona dla najlepszych budowniczych' }
];

async function initDB() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username VARCHAR(32) UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            blurb TEXT DEFAULT 'Cześć! Gram na klasycznej platformie 2009!',
            avatar_data JSONB DEFAULT '{"head":"#f5cd30","torso":"#c4281c","leftArm":"#f5cd30","rightArm":"#f5cd30","leftLeg":"#1b2a35","rightLeg":"#1b2a35","hat":"hat_red_cap","face":"face_classic","shirt":"shirt_none"}',
            owned_items JSONB DEFAULT '["face_classic","shirt_none","hat_none","hat_red_cap"]',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
        ALTER TABLE users ADD COLUMN IF NOT EXISTS owned_items JSONB DEFAULT '["face_classic","shirt_none","hat_none","hat_red_cap"]';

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
    const host = req.protocol + '://' + req.get('host');
    const hta = '<html><head><title>BlokVerse Studio 2009</title>' +
        '<HTA:APPLICATION ID="BVStudio" APPLICATIONNAME="BlokVerse Studio" BORDER="thick" CAPTION="yes" MAXIMIZEBUTTON="yes" MINIMIZEBUTTON="yes" SYSMENU="yes" WINDOWSTATE="maximize" />' +
        '</head><body style="margin:0;overflow:hidden;"><iframe src="' + host + '/?app=studio" style="width:100vw;height:100vh;border:none;"></iframe></body></html>';
    res.setHeader('Content-Disposition', 'attachment; filename="BlokVerseStudio2009.hta"');
    res.setHeader('Content-Type', 'application/hta');
    res.send(hta);
});

app.get('/download/client', (req, res) => {
    const host = req.protocol + '://' + req.get('host');
    const gameId = req.query.gameId || '';
    const hta = '<html><head><title>BlokVerse Player 2009</title>' +
        '<HTA:APPLICATION ID="BVPlayer" APPLICATIONNAME="BlokVerse Player" BORDER="thick" CAPTION="yes" MAXIMIZEBUTTON="yes" MINIMIZEBUTTON="yes" SYSMENU="yes" WINDOWSTATE="maximize" />' +
        '</head><body style="margin:0;overflow:hidden;"><iframe src="' + host + '/?app=client&gameId=' + gameId + '" style="width:100vw;height:100vh;border:none;"></iframe></body></html>';
    res.setHeader('Content-Disposition', 'attachment; filename="BlokVersePlayer2009.hta"');
    res.setHeader('Content-Type', 'application/hta');
    res.send(hta);
});

const sessionMiddleware = session({
    store: new pgSession({ pool, tableName: 'session' }),
    secret: process.env.SESSION_SECRET || 'klucz_sesji_2009',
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

        let avatar = { head: '#f5cd30', torso: '#c4281c', leftArm: '#f5cd30', rightArm: '#f5cd30', leftLeg: '#1b2a35', rightLeg: '#1b2a35', hat: 'hat_red_cap', face: 'face_classic', shirt: 'shirt_none' };
        if (userId) {
            const res = await pool.query('SELECT avatar_data FROM users WHERE id = $1', [userId]);
            if (res.rows.length && res.rows[0].avatar_data) avatar = res.rows[0].avatar_data;
        }

        if (!gameRooms.has(gameId)) gameRooms.set(gameId, new Map());
        const roomPlayers = gameRooms.get(gameId);
        const playerInfo = { id: socket.id, username: username || 'Gość', x: 0, y: 2, z: 0, rotY: 0, avatar };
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
        const result = await pool.query('INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username', [username, hash]);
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
    const gamesWithCount = result.rows.map(g => ({ ...g, playersOnline: gameRooms.has(g.id) ? gameRooms.get(g.id).size : 0 }));
    res.json(gamesWithCount);
});

app.get('/api/games/:id', async (req, res) => {
    const result = await pool.query('SELECT g.*, u.username AS creator_name FROM games g JOIN users u ON u.id = g.creator_id WHERE g.id = $1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Nie znaleziono gry.' });
    res.json(result.rows[0]);
});

server.listen(PORT, () => console.log('Serwer działa na porcie ' + PORT));
