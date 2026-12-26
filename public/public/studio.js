// === SILNIK 3D: STUDIO + STUDS + LUA + RPG + MULTIPLAYER + POBIERANIE ===
let scene, camera, renderer, raycaster, mouse;
let studioInited = false;
let parts = [];
let selectedPart = null;
let undoStack = [];
let isPlayMode = false;
let currentGameId = null;

// Fizyka i Multiplayer
let localPlayerMesh = null, playerVel = new THREE.Vector3(), onGround = false;
let camYaw = 0, camPitch = 0.35;
let keys = {};
let remotePlayers = new Map();
let rockets = [], debris = [];
let dragMode = null, isDraggingObj = false, dragPlane = new THREE.Plane();

function createStudTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}
const studTex = createStudTexture();

function initEngine3D(canvasContainerId) {
    const wrap = document.getElementById(canvasContainerId);
    if (!studioInited) {
        studioInited = true;
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87ceeb);
        camera = new THREE.PerspectiveCamera(60, 680 / 450, 0.1, 1000);
        camera.position.set(16, 14, 22);
        camera.lookAt(0, 2, 0);

        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(680, 450);

        scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.8));
        const dl = new THREE.DirectionalLight(0xffffff, 0.85);
        dl.position.set(25, 45, 20);
        scene.add(dl);

        raycaster = new THREE.Raycaster();
        mouse = new THREE.Vector2();

        renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
        renderer.domElement.addEventListener('mousedown', onMouseDown3D);
        window.addEventListener('mousemove', onMouseMove3D);
        window.addEventListener('mouseup', () => { isDraggingObj = false; isOrbiting = false; });
        window.addEventListener('keydown', e => keys[e.code] = true);
        window.addEventListener('keyup', e => keys[e.code] = false);

        loadDefaultMap();
        loop3D();
    }
    wrap.innerHTML = '';
    wrap.appendChild(renderer.domElement);
}

let isOrbiting = false, lastMX = 0, lastMY = 0;

function onMouseDown3D(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    if (e.button === 2) {
        isOrbiting = true; lastMX = e.clientX; lastMY = e.clientY;
        return;
    }

    if (isPlayMode) {
        shootRPG();
        return;
    }

    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(parts.map(p => p.mesh));
    if (hits.length > 0) {
        const found = parts.find(p => p.mesh === hits[0].object);
        selectPart(found);
        saveUndo();
        isDraggingObj = true;
        dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), found.mesh.position);
    } else {
        selectPart(null);
    }
}

function onMouseMove3D(e) {
    if (isOrbiting) {
        const dx = (e.clientX - lastMX) * 0.01;
        const dy = (e.clientY - lastMY) * 0.01;
        lastMX = e.clientX; lastMY = e.clientY;
        camYaw -= dx;
        camPitch = Math.max(0.1, Math.min(1.4, camPitch + dy));
        if (!isPlayMode) {
            const r = camera.position.length();
            camera.position.set(r * Math.sin(camPitch) * Math.sin(camYaw), r * Math.cos(camPitch), r * Math.sin(camPitch) * Math.cos(camYaw));
            camera.lookAt(0, 2, 0);
        }
        return;
    }

    if (isDraggingObj && selectedPart && !isPlayMode) {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(dragPlane, pt)) {
            selectedPart.x = Math.round(pt.x);
            selectedPart.z = Math.round(pt.z);
            updatePartMesh(selectedPart);
            syncInspector();
        }
    }
}

function makePartGeometry(shape) {
    if (shape === 'Cylinder') return new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
    if (shape === 'Sphere') return new THREE.SphereGeometry(0.5, 16, 16);
    if (shape === 'Wedge') {
        const geo = new THREE.BoxGeometry(1, 1, 1);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            if (pos.getY(i) > 0 && pos.getZ(i) > 0) pos.setY(i, -0.5);
        }
        geo.computeVertexNormals();
        return geo;
    }
    return new THREE.BoxGeometry(1, 1, 1);
}

function addPart(cfg = {}) {
    saveUndo();
    const data = {
        id: 'Part_' + (parts.length + 1),
        name: cfg.name || ('Klocek_' + (parts.length + 1)),
        shape: cfg.shape || 'Block',
        x: cfg.x ?? 0, y: cfg.y ?? 2, z: cfg.z ?? 0,
        sx: cfg.sx ?? 4, sy: cfg.sy ?? 2, sz: cfg.sz ?? 4,
        rx: cfg.rx ?? 0, ry: cfg.ry ?? 0, rz: cfg.rz ?? 0,
        color: cfg.color || '#c4281c',
        material: cfg.material || 'Plastic',
        studs: cfg.studs ?? true,
        anchored: cfg.anchored ?? false,
        destructible: cfg.destructible ?? true,
        transparency: cfg.transparency ?? 0
    };
    const mesh = new THREE.Mesh(makePartGeometry(data.shape), new THREE.MeshLambertMaterial());
    scene.add(mesh);
    data.mesh = mesh;
    parts.push(data);
    updatePartMesh(data);
    selectPart(data);
    refreshExplorer();
    return data;
}

function updatePartMesh(p) {
    p.mesh.geometry.dispose();
    p.mesh.geometry = makePartGeometry(p.shape);
    p.mesh.position.set(p.x, p.y, p.z);
    p.mesh.scale.set(p.sx, p.sy, p.sz);
    p.mesh.rotation.set(THREE.MathUtils.degToRad(p.rx), THREE.MathUtils.degToRad(p.ry), THREE.MathUtils.degToRad(p.rz));

    const tex = p.studs ? studTex.clone() : null;
    if (tex) {
        tex.needsUpdate = true;
        tex.repeat.set(Math.max(1, Math.round(p.sx / 2)), Math.max(1, Math.round(p.sz / 2)));
    }
    p.mesh.material = new THREE.MeshLambertMaterial({
        color: p.color,
        map: tex,
        transparent: p.transparency > 0,
        opacity: 1 - p.transparency
    });
}

function selectPart(p) {
    selectedPart = p;
    syncInspector();
    refreshExplorer();
}

function syncInspector() {
    const box = document.getElementById('inspector-fields');
    if (!box) return;
    if (!selectedPart) {
        box.innerHTML = '<i>Kliknij klocek na mapie, aby edytować.</i>';
        return;
    }
    const p = selectedPart;
    box.innerHTML = `
        <b>Nazwa:</b> <input type="text" value="${p.name}" onchange="editProp('name', this.value)" style="width:110px;"><br>
        <b>Kształt:</b> <select onchange="editProp('shape', this.value)">
            ${['Block','Cylinder','Sphere','Wedge'].map(s => `<option ${p.shape===s?'selected':''}>${s}</option>`).join('')}
        </select><br>
        <b>Poz X/Y/Z:</b>
        <input type="number" value="${p.x}" onchange="editProp('x', +this.value)" style="width:42px;">
        <input type="number" value="${p.y}" onchange="editProp('y', +this.value)" style="width:42px;">
        <input type="number" value="${p.z}" onchange="editProp('z', +this.value)" style="width:42px;"><br>
        <b>Rozmiar X/Y/Z:</b>
        <input type="number" value="${p.sx}" onchange="editProp('sx', +this.value)" style="width:42px;">
        <input type="number" value="${p.sy}" onchange="editProp('sy', +this.value)" style="width:42px;">
        <input type="number" value="${p.sz}" onchange="editProp('sz', +this.value)" style="width:42px;"><br>
        <b>Obrót Y:</b> <input type="number" value="${p.ry}" onchange="editProp('ry', +this.value)" style="width:55px;">
        <b>Kolor:</b> <input type="color" value="${p.color}" onchange="editProp('color', this.value)"><br>
        <label><input type="checkbox" ${p.studs?'checked':''} onchange="editProp('studs', this.checked)"> Wypustki STUDS</label><br>
        <label><input type="checkbox" ${p.anchored?'checked':''} onchange="editProp('anchored', this.checked)"> Anchored (Nieruchomy)</label><br>
        <label><input type="checkbox" ${p.destructible?'checked':''} onchange="editProp('destructible', this.checked)"> Zniszczalny przez RPG</label><br>
        <button class="btn" onclick="duplicateSelected()">Kopiuj</button>
        <button class="btn btn-red" onclick="deleteSelected()">Usuń</button>
    `;
}

function editProp(key, val) {
    if (!selectedPart) return;
    saveUndo();
    selectedPart[key] = val;
    updatePartMesh(selectedPart);
    refreshExplorer();
}

function duplicateSelected() {
    if (!selectedPart) return;
    const c = { ...selectedPart, mesh: undefined, x: selectedPart.x + 2, name: selectedPart.name + '_kopia' };
    addPart(c);
}

function deleteSelected() {
    if (!selectedPart) return;
    saveUndo();
    scene.remove(selectedPart.mesh);
    parts = parts.filter(p => p !== selectedPart);
    selectPart(null);
    refreshExplorer();
}

function saveUndo() {
    const snap = parts.map(({ mesh, ...rest }) => ({ ...rest }));
    undoStack.push(JSON.stringify(snap));
    if (undoStack.length > 20) undoStack.shift();
}

function undoStudio() {
    if (!undoStack.length) return;
    const snap = JSON.parse(undoStack.pop());
    loadSceneFromData({ parts: snap });
}

function refreshExplorer() {
    const list = document.getElementById('explorer-list');
    if (!list) return;
    list.innerHTML = parts.map((p, idx) => `
        <div onclick="selectPart(parts[${idx}])" style="padding:3px;cursor:pointer;background:${p===selectedPart?'#cde2ff':'transparent'};">
            🧱 ${p.name} (${p.shape})
        </div>
    `).join('');
}

function loadDefaultMap() {
    parts.forEach(p => scene.remove(p.mesh));
    parts = [];
    // Zielona płyta bazowa ze Studs
    addPart({ name: 'Baseplate', shape: 'Block', x: 0, y: -0.5, z: 0, sx: 60, sy: 1, sz: 60, color: '#287f47', studs: true, anchored: true, destructible: false });
    // Ściana z klocków do rozwalenia wyrzutnią RPG
    for (let row = 0; row < 4; row++) {
        for (let col = -2; col <= 2; col++) {
            addPart({ name: `Cegla_${row}_${col}`, shape: 'Block', x: col * 2.1, y: 1 + row * 2.1, z: -8, sx: 2, sy: 2, sz: 2, color: row % 2 === 0 ? '#c4281c' : '#f5cd30', studs: true, anchored: false, destructible: true });
        }
    }
    undoStack = [];
    selectPart(null);
}

function loadSceneFromData(sceneData) {
    parts.forEach(p => scene.remove(p.mesh));
    parts = [];
    (sceneData.parts || []).forEach(p => addPart(p));
    if (sceneData.luaCode && document.getElementById('lua-editor')) {
        document.getElementById('lua-editor').value = sceneData.luaCode;
    }
    undoStack = [];
    selectPart(null);
}

// === PRAWDZIWY SILNIK LUA (FENGARI) ===
function runLuaScript() {
    const logEl = document.getElementById('lua-console');
    const code = document.getElementById('lua-editor')?.value || '';
    if (!code.trim()) return;
    if (logEl) logEl.innerHTML = '<span style="color:#0a0;">[Lua] Uruchamianie skryptu...</span><br>';

    try {
        // Udostępniamy obiekt świata gry dla języka Lua
        window.LuaBridge = {
            log: (msg) => { if (logEl) logEl.innerHTML += `> ${msg}<br>`; },
            setColor: (partName, hex) => {
                const p = parts.find(x => x.name === partName);
                if (p) { p.color = hex; updatePartMesh(p); }
            },
            movePart: (partName, dx, dy, dz) => {
                const p = parts.find(x => x.name === partName);
                if (p) { p.x += dx; p.y += dy; p.z += dz; updatePartMesh(p); }
            },
            explodeAt: (x, y, z) => createExplosion(new THREE.Vector3(x, y, z))
        };

        const wrapper = `
            local js = require "js"
            local bridge = js.global.LuaBridge
            function print(msg) bridge:log(tostring(msg)) end
            function setColor(name, hex) bridge:setColor(name, hex) end
            function movePart(name, x, y, z) bridge:movePart(name, x, y, z) end
            function explode(x, y, z) bridge:explodeAt(x, y, z) end
            ${code}
        `;
        fengari.load(wrapper)();
    } catch (err) {
        if (logEl) logEl.innerHTML += `<span style="color:#f33;">[Błąd Lua]: ${err.message}</span><br>`;
    }
}

// === TRYB PLAY, MULTIPLAYER I FIZYKA WYBUCHÓW RPG ===
function enterPlayMode(isMultiplayerGame = false) {
    isPlayMode = true;
    if (localPlayerMesh) scene.remove(localPlayerMesh);
    localPlayerMesh = buildBlockyCharacter(me?.avatar_data || currentAvatar);
    localPlayerMesh.position.set(0, 1, 8);
    scene.add(localPlayerMesh);
    playerVel.set(0, 0, 0);

    if (!isMultiplayerGame) runLuaScript();
}

function stopPlayMode() {
    isPlayMode = false;
    if (localPlayerMesh) { scene.remove(localPlayerMesh); localPlayerMesh = null; }
    remotePlayers.forEach(m => scene.remove(m));
    remotePlayers.clear();
    if (socket) socket.emit('leave_game');
    camera.position.set(16, 14, 22);
    camera.lookAt(0, 2, 0);
}

function shootRPG() {
    if (!localPlayerMesh) return;
    const dir = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw)).normalize();
    const start = localPlayerMesh.position.clone().add(new THREE.Vector3(0, 3.2, 0)).addScaledVector(dir, 1.5);
    spawnRocketMesh(start, dir);
    if (socket && currentGameId) socket.emit('rpg_fired', { start, dir });
}

function spawnRocketMesh(start, dir) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 8), new THREE.MeshLambertMaterial({ color: 0x222222 }));
    mesh.position.copy(start);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    scene.add(mesh);
    rockets.push({ mesh, dir: dir.clone(), life: 120 });
}

function createExplosion(pos) {
    // Kula ognia
    const boom = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff6600, transparent: true, opacity: 0.85 }));
    boom.position.copy(pos);
    scene.add(boom);
    setTimeout(() => scene.remove(boom), 220);

    // Rozbijanie pobliskich zniszczalnych klocków na mniejsze odłamki z fizyką!
    const toBreak = parts.filter(p => p.destructible && p.mesh.position.distanceTo(pos) < 8);
    toBreak.forEach(p => {
        scene.remove(p.mesh);
        parts = parts.filter(x => x !== p);

        for (let i = 0; i < 6; i++) {
            const shard = new THREE.Mesh(new THREE.BoxGeometry(p.sx * 0.45, p.sy * 0.45, p.sz * 0.45), new THREE.MeshLambertMaterial({ color: p.color }));
            shard.position.copy(p.mesh.position).add(new THREE.Vector3((Math.random()-0.5)*1.5, Math.random()*1.5, (Math.random()-0.5)*1.5));
            scene.add(shard);
            const push = shard.position.clone().sub(pos).normalize().multiplyScalar(0.35 + Math.random() * 0.35);
            push.y += 0.35;
            debris.push({ mesh: shard, vel: push, rot: new THREE.Vector3(Math.random()*0.2, Math.random()*0.2, Math.random()*0.2), life: 180 });
        }
    });
    refreshExplorer();
}

let lastNetSend = 0;
function loop3D() {
    requestAnimationFrame(loop3D);

    // Ruch gracza (WSAD + Spacja)
    if (isPlayMode && localPlayerMesh) {
        const speed = 0.22;
        const forward = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
        const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
        let moving = false;

        if (keys['KeyW']) { localPlayerMesh.position.addScaledVector(forward, speed); moving = true; }
        if (keys['KeyS']) { localPlayerMesh.position.addScaledVector(forward, -speed); moving = true; }
        if (keys['KeyA']) { localPlayerMesh.position.addScaledVector(right, -speed); moving = true; }
        if (keys['KeyD']) { localPlayerMesh.position.addScaledVector(right, speed); moving = true; }
        if (keys['Space'] && onGround) { playerVel.y = 0.38; onGround = false; }

        playerVel.y -= 0.02;
        localPlayerMesh.position.y += playerVel.y;
        if (localPlayerMesh.position.y <= 0) { localPlayerMesh.position.y = 0; playerVel.y = 0; onGround = true; }

        localPlayerMesh.rotation.y = camYaw + Math.PI;
        if (moving) {
            const swing = Math.sin(Date.now() * 0.015) * 0.6;
            localPlayerMesh.userData.leftLeg.rotation.x = swing;
            localPlayerMesh.userData.rightLeg.rotation.x = -swing;
        }

        // Kamera za plecami
        const camOffset = new THREE.Vector3(Math.sin(camYaw) * 10, 6, Math.cos(camYaw) * 10);
        camera.position.copy(localPlayerMesh.position).add(camOffset);
        camera.lookAt(localPlayerMesh.position.clone().add(new THREE.Vector3(0, 3, 0)));

        // Wysyłanie pozycji do innych graczy w Multiplayerze
        if (socket && currentGameId && Date.now() - lastNetSend > 50) {
            lastNetSend = Date.now();
            socket.emit('player_move', { x: localPlayerMesh.position.x, y: localPlayerMesh.position.y, z: localPlayerMesh.position.z, rotY: localPlayerMesh.rotation.y });
        }
    }

    // Lot rakiet RPG
    for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.mesh.position.addScaledVector(r.dir, 0.7);
        r.life--;
        const hit = parts.find(p => p.name !== 'Baseplate' && p.mesh.position.distanceTo(r.mesh.position) < 2.2);
        if (hit || r.life <= 0) {
            createExplosion(r.mesh.position);
            scene.remove(r.mesh);
            rockets.splice(i, 1);
        }
    }

    // Fizyka odłamków po wybuchu
    for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.vel.y -= 0.018;
        d.mesh.position.add(d.vel);
        d.mesh.rotation.x += d.rot.x;
        d.mesh.rotation.y += d.rot.y;
        if (d.mesh.position.y < 0.3) {
            d.mesh.position.y = 0.3;
            d.vel.y *= -0.45;
            d.vel.x *= 0.7;
            d.vel.z *= 0.7;
        }
        d.life--;
        if (d.life <= 0) { scene.remove(d.mesh); debris.splice(i, 1); }
    }

    renderer.render(scene, camera);
}

// === ZAPIS GRY W BAZIE + POBIERANIE STUDIA NA KOMPUTER ===
async function publishGameToServer() {
    const title = document.getElementById('studio-game-title').value.trim();
    if (!title) return alert('Wpisz nazwę gry przed opublikowaniem!');
    const sceneData = {
        parts: parts.map(({ mesh, ...rest }) => rest),
        luaCode: document.getElementById('lua-editor').value
    };
    const res = await fetch('/api/games/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameId: currentGameId, title, sceneData })
    });
    const data = await res.json();
    if (data.success) {
        currentGameId = data.gameId;
        alert('Gra "' + title + '" została opublikowana! Każdy gracz widzi ją teraz w zakładce Games.');
    }
}

function downloadStudioDesktopFile() {
    const sceneJson = JSON.stringify({ parts: parts.map(({ mesh, ...rest }) => rest), luaCode: document.getElementById('lua-editor').value });
    const htmlContent = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>BlokVerse Studio 2009 (Offline)</title>
    <script src="https://cloudflare.com"><\/script>
    <script src="https://jsdelivr.net"><\/script></head>
    <body style="background:#2b4c7a;color:white;font-family:Verdana;">
    <h2>BLOKVERSE STUDIO 2009 (Wersja na Komputer)</h2>
    <p>Zapisany projekt: ${parts.length} obiektów. Otwórz ten plik w dowolnej przeglądarce nawet bez internetu!</p>
    <pre style="background:#111;padding:10px;">${sceneJson}</pre></body></html>`;

    const blob = new Blob([htmlContent], { type: 'text/html' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'BlokVerseStudio2009.html';
    a.click();
}

