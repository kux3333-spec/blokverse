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

// Połączenie z prawdziwą bazą PostgreSQL (Neon.tech / Render)
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

// Automatyczne tworzenie tabel w bazie danych przy starcie
async function initDB() {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username VARCHAR(32) UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            blurb TEXT DEFAULT 'Cześć! Gram na klasycznej platformie 2009!',
            avatar_data JSONB DEFAULT '{"head":"#f5cd30","torso":"#c4281c","leftArm":"#f5cd30","rightArm":"#f5cd30","leftLeg":"#1b2a35","rightLeg":"#1b2a35","hat":"red_cap"}',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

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
            description TEXT DEFAULT '',
            scene_data JSONB NOT NULL,
            is_published BOOLEAN DEFAULT FALSE,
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
    console.log('Baza danych PostgreSQL gotowa.');
}
initDB().catch(err => console.error('Błąd bazy danych:', err));

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const sessionMiddleware = session({
    store: new pgSession({ pool, tableName: 'session' }),
    secret: process.env.SESSION_SECRET || 'klucz_sesji_2009_zmien_w_env',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 30 * 24 * 60 * 60 * 1000 }
});

app.use(sessionMiddleware);
io.engine.use(sessionMiddleware);

// Śledzenie prawdziwych graczy ONLINE
const onlineUsers = new Map();

io.on('connection', (socket) => {
    const userId = socket.request.session?.userId;
    if (userId) {
        if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
        onlineUsers.get(userId).add(socket.id);
        io.emit('presence_update', { userId, online: true });

        socket.on('disconnect', () => {
            const set = onlineUsers.get(userId);
            if (set) {
                set.delete(socket.id);
                if (set.size === 0) {
                    onlineUsers.delete(userId);
                    io.emit('presence_update', { userId, online: false });
                }
            }
        });
    }
});

// Endpoint 24/7 dla UptimeRobot
app.get('/ping', (req, res) => res.status(200).send('PONG'));

// --- SYSTEM KONT ---
app.post('/api/register', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password || username.length < 3 || username.length > 20) {
        return res.status(400).json({ error: 'Nick musi mieć 3-20 znaków.' });
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return res.status(400).json({ error: 'Nick tylko z liter, cyfr i _' });
    }
    if (password.length < 5) {
        return res.status(400).json({ error: 'Hasło musi mieć min. 5 znaków.' });
    }

    try {
        const hash = await bcrypt.hash(password, 10);
        const result = await pool.query(
            'INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username',
            [username, hash]
        );
        req.session.userId = result.rows[0].id;
        req.session.username = result.rows[0].username;
        res.json({ success: true });
    } catch (err) {
        if (err.code === '23505') return res.status(400).json({ error: 'Ta nazwa użytkownika jest zajęta.' });
        res.status(500).json({ error: 'Błąd rejestracji.' });
    }
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    try {
        const result = await pool.query('SELECT * FROM users WHERE LOWER(username) = LOWER($1)', [username]);
        if (result.rows.length === 0) return res.status(400).json({ error: 'Nieprawidłowy login lub hasło.' });

        const user = result.rows[0];
        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) return res.status(400).json({ error: 'Nieprawidłowy login lub hasło.' });

        req.session.userId = user.id;
        req.session.username = user.username;
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Błąd logowania.' });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy(() => res.json({ success: true }));
});

app.get('/api/me', async (req, res) => {
    if (!req.session.userId) return res.json({ loggedIn: false });
    const result = await pool.query(
        'SELECT id, username, blurb, avatar_data, created_at FROM users WHERE id = $1',
        [req.session.userId]
    );
    if (result.rows.length === 0) return res.json({ loggedIn: false });
    res.json({ loggedIn: true, user: result.rows[0] });
});

app.post('/api/change-password', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Zaloguj się.' });
    const { oldPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 5) return res.status(400).json({ error: 'Nowe hasło min. 5 znaków.' });

    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.session.userId]);
    const valid = await bcrypt.compare(oldPassword, result.rows[0].password_hash);
    if (!valid) return res.status(400).json({ error: 'Stare hasło jest błędne.' });

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [newHash, req.session.userId]);
    res.json({ success: true, message: 'Hasło zostało zmienione.' });
});

// --- SYSTEM PRAWDZIWYCH ZNAJOMYCH ---
app.get('/api/users/search', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const q = (req.query.q || '').trim();
    if (!q) return res.json([]);

    const result = await pool.query(
        'SELECT id, username, blurb FROM users WHERE username ILIKE $1 AND id != $2 LIMIT 20',
        [`%${q}%`, req.session.userId]
    );
    const list = result.rows.map(u => ({ ...u, online: onlineUsers.has(u.id) }));
    res.json(list);
});

app.get('/api/friends', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const uid = req.session.userId;

    const friendsRes = await pool.query(`
        SELECT u.id, u.username, u.blurb FROM friendships f
        JOIN users u ON (u.id = CASE WHEN f.sender_id = $1 THEN f.receiver_id ELSE f.sender_id END)
        WHERE (f.sender_id = $1 OR f.receiver_id = $1) AND f.status = 'accepted'
    `, [uid]);

    const pendingRes = await pool.query(`
        SELECT f.id AS request_id, u.id AS user_id, u.username FROM friendships f
        JOIN users u ON u.id = f.sender_id
        WHERE f.receiver_id = $1 AND f.status = 'pending'
    `, [uid]);

    res.json({
        friends: friendsRes.rows.map(f => ({ ...f, online: onlineUsers.has(f.id) })),
        requests: pendingRes.rows
    });
});

app.post('/api/friends/request', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const targetId = parseInt(req.body.targetId, 10);
    if (targetId === req.session.userId) return res.status(400).json({ error: 'Nie możesz dodać siebie.' });

    const existing = await pool.query(
        'SELECT * FROM friendships WHERE (sender_id = $1 AND receiver_id = $2) OR (sender_id = $2 AND receiver_id = $1)',
        [req.session.userId, targetId]
    );
    if (existing.rows.length > 0) return res.status(400).json({ error: 'Zaproszenie już istnieje lub jesteście znajomymi.' });

    await pool.query('INSERT INTO friendships (sender_id, receiver_id, status) VALUES ($1, $2, $3)', [req.session.userId, targetId, 'pending']);
    res.json({ success: true });
});

app.post('/api/friends/respond', async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'Brak dostępu' });
    const { requestId, action } = req.body;

    if (action === 'accept') {
        await pool.query('UPDATE friendships SET status = $1 WHERE id = $2 AND receiver_id = $3', ['accepted', requestId, req.session.userId]);
    } else {
        await pool.query('DELETE FROM friendships WHERE id = $1 AND receiver_id = $2', [requestId, req.session.userId]);
    }
    res.json({ success: true });
});

server.listen(PORT, () => console.log(`Serwer działa na porcie ${PORT}`));
