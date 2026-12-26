let socket = null;
let me = null;

document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => openTab(btn.dataset.tab));
});

function quickSearchTop() {
    const val = document.getElementById('search-bar-top').value.trim();
    if (!val) return;
    openTab('friends');
    document.getElementById('search-user-input').value = val;
    searchUsers();
}

function openTab(tab) {
    if (!me) return;
    try { if (typeof stopPlayMode === 'function') stopPlayMode(); } catch(e) {}
    document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    document.querySelectorAll('.tab-content').forEach(v => v.classList.add('hidden'));

    const mainView = document.getElementById('main-view');
    if (tab === 'studio') mainView.classList.add('fullscreen-mode');
    else mainView.classList.remove('fullscreen-mode');

    const viewEl = document.getElementById('view-' + tab);
    if (viewEl) viewEl.classList.remove('hidden');

    if (tab === 'home') loadGamesCatalog('home-games-preview');
    if (tab === 'friends') loadFriends();
    if (tab === 'avatar') initAvatarEditor();
    if (tab === 'market') loadMarket();
    if (tab === 'studio') initEngine3D('studio-canvas-wrap');
    if (tab === 'games') {
        document.getElementById('games-list-panel').classList.remove('hidden');
        document.getElementById('active-game-box').classList.add('hidden');
        loadGamesCatalog('games-catalog');
    }
}

async function initSession() {
    const res = await fetch('/api/me');
    const data = await res.json();
    const bar = document.getElementById('account-bar');

    if (data.loggedIn) {
        me = data.user;
        bar.innerHTML = '<span>' + me.username + '</span> <button class="btn" style="padding:5px 10px;" onclick="doLogout()">Wyloguj</button>';
        document.getElementById('auth-box').classList.add('hidden');
        document.getElementById('logged-in-area').classList.remove('hidden');

        document.querySelectorAll('.u-name').forEach(e => e.textContent = me.username);
        document.getElementById('u-id').textContent = me.id;
        document.getElementById('u-date').textContent = new Date(me.created_at).toLocaleString();
        document.getElementById('u-blurb').textContent = me.blurb;

        if (!socket) {
            socket = io();
            socket.on('presence_update', () => {
                if (!document.getElementById('view-friends').classList.contains('hidden')) loadFriends();
            });
            socket.on('room_players', (list) => {
                list.forEach(p => { if (p.id !== socket.id) addRemotePlayer(p); });
            });
            socket.on('player_joined', (p) => { if (p.id !== socket.id) addRemotePlayer(p); });
            socket.on('player_moved', (d) => {
                const m = remotePlayers.get(d.id);
                if (m) { m.position.set(d.x, d.y, d.z); m.rotation.y = d.rotY; }
            });
            socket.on('player_left', (id) => {
                const m = remotePlayers.get(id);
                if (m) { scene.remove(m); remotePlayers.delete(id); }
            });
            socket.on('remote_rpg', (d) => {
                if (isPlayMode) spawnRocketMesh(new THREE.Vector3(d.start.x, d.start.y, d.start.z), new THREE.Vector3(d.dir.x, d.dir.y, d.dir.z));
            });
        }

        const params = new URLSearchParams(window.location.search);
        if (params.get('mode') === 'studio') openTab('studio');
        else if (params.get('mode') === 'client') {
            openTab('games');
            if (params.get('gameId')) joinMultiplayerGame(params.get('gameId'));
        } else {
            loadGamesCatalog('home-games-preview');
        }
    } else {
        me = null;
        bar.textContent = 'Gość';
        document.getElementById('auth-box').classList.remove('hidden');
        document.getElementById('logged-in-area').classList.add('hidden');
    }
}

function addRemotePlayer(p) {
    if (remotePlayers.has(p.id)) scene.remove(remotePlayers.get(p.id));
    const mesh = buildBlockyCharacter(p.avatar || currentAvatar);
    mesh.position.set(p.x, p.y, p.z);
    scene.add(mesh);
    remotePlayers.set(p.id, mesh);
}
async function loadGamesCatalog(targetId = 'games-catalog') {
    const res = await fetch('/api/games');
    const games = await res.json();
    const box = document.getElementById(targetId);
    if (!box) return;
    if (!games.length) {
        box.innerHTML = '<div style="color:#8e8ca8;">Brak opublikowanych gier. Wejdź w zakładkę Studio i opublikuj pierwszą grę!</div>';
        return;
    }
    box.innerHTML = '<div class="grid-cards">' + games.map(g =>
        '<div class="game-tile">' +
        '<div style="height:110px;background:linear-gradient(135deg,#2e7d32,#1b5e20);border-radius:6px;margin-bottom:10px;display:flex;align-items:center;justify-content:center;font-weight:bold;font-size:16px;">' + g.title + '</div>' +
        '<div style="font-weight:bold;font-size:14px;margin-bottom:4px;">' + g.title + '</div>' +
        '<div style="color:#8e8ca8;font-size:11px;margin-bottom:10px;">Autor: ' + g.creator_name + ' | Online: <b style="color:#00e676;">' + g.playersOnline + '</b></div>' +
        '<button class="btn btn-green" style="width:100%;margin-bottom:6px;" onclick="joinMultiplayerGame(' + g.id + ')">Graj teraz</button>' +
        '<a href="/download/client?gameId=' + g.id + '" class="btn" style="width:100%;text-align:center;">Otwórz w Aplikacji</a>' +
        '</div>'
    ).join('') + '</div>';
}

async function joinMultiplayerGame(gameId) {
    const res = await fetch('/api/games/' + gameId);
    const game = await res.json();
    if (game.error) return alert(game.error);

    openTab('games');
    currentGameId = game.id;
    document.getElementById('main-view').classList.add('fullscreen-mode');
    document.getElementById('games-list-panel').classList.add('hidden');
    document.getElementById('active-game-box').classList.remove('hidden');
    document.getElementById('playing-game-title').textContent = game.title + ' (Autor: ' + game.creator_name + ')';

    initEngine3D('game-canvas-wrap');
    loadSceneFromData(game.scene_data);
    enterPlayMode(true);
    runLuaScript();
    socket.emit('join_game', { gameId: game.id });
}

function exitMultiplayerGame() {
    stopPlayMode();
    currentGameId = null;
    document.getElementById('main-view').classList.remove('fullscreen-mode');
    document.getElementById('active-game-box').classList.add('hidden');
    document.getElementById('games-list-panel').classList.remove('hidden');
    loadGamesCatalog('games-catalog');
}

async function doRegister() {
    const username = document.getElementById('reg-username').value;
    const password = document.getElementById('reg-password').value;
    const res = await fetch('/api/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const data = await res.json();
    if (data.error) document.getElementById('reg-err').textContent = data.error; else initSession();
}

async function doLogin() {
    const username = document.getElementById('login-username').value;
    const password = document.getElementById('login-password').value;
    const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
    const data = await res.json();
    if (data.error) document.getElementById('login-err').textContent = data.error; else initSession();
}

async function doLogout() {
    await fetch('/api/logout', { method: 'POST' });
    if (socket) { socket.disconnect(); socket = null; }
    initSession();
}

async function changePass() {
    const oldPassword = document.getElementById('old-pass').value;
    const newPassword = document.getElementById('new-pass').value;
    const res = await fetch('/api/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ oldPassword, newPassword }) });
    const data = await res.json();
    const el = document.getElementById('pass-status');
    el.style.color = data.error ? '#ff5252' : '#00e676';
    el.textContent = data.error || data.message;
}

async function searchUsers() {
    const q = document.getElementById('search-user-input').value;
    const res = await fetch('/api/users/search?q=' + encodeURIComponent(q));
    const users = await res.json();
    const box = document.getElementById('search-results');
    box.innerHTML = !users.length ? '<div style="color:#8e8ca8;">Nie znaleziono graczy.</div>' : users.map(u =>
        '<div class="user-row"><div><span class="status-dot ' + (u.online ? 'online' : 'offline') + '"></span><b>' + u.username + '</b></div>' +
        '<button class="btn btn-green" onclick="sendFriendReq(' + u.id + ')">Dodaj do znajomych</button></div>'
    ).join('');
}

async function sendFriendReq(targetId) {
    const res = await fetch('/api/friends/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ targetId }) });
    const data = await res.json();
    alert(data.error || 'Zaproszenie wysłane!');
}

async function loadFriends() {
    const res = await fetch('/api/friends');
    const data = await res.json();
    document.getElementById('friend-requests-list').innerHTML = !data.requests.length ? '<div style="color:#8e8ca8;">Brak zaproszeń.</div>' : data.requests.map(r =>
        '<div class="user-row"><div><b>' + r.username + '</b> wysłał zaproszenie</div><div>' +
        '<button class="btn btn-green" onclick="respondReq(' + r.request_id + ', \'accept\')">Akceptuj</button> ' +
        '<button class="btn btn-red" onclick="respondReq(' + r.request_id + ', \'decline\')">Odrzuć</button></div></div>'
    ).join('');
    document.getElementById('friends-list').innerHTML = !data.friends.length ? '<div style="color:#8e8ca8;">Brak znajomych.</div>' : data.friends.map(f =>
        '<div class="user-row"><div><span class="status-dot ' + (f.online ? 'online' : 'offline') + '"></span><b>' + f.username + '</b> (' + (f.online ? 'Online' : 'Offline') + ')</div></div>'
    ).join('');
}

async function respondReq(requestId, action) {
    await fetch('/api/friends/respond', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requestId, action }) });
    loadFriends();
}

initSession();
