let scene, camera, renderer, raycaster, mouse;
let studioInited = false;
let parts = [];
let selectedPart = null;
let undoStack = [];
let isPlayMode = false;
let currentGameId = null;
let activeCanvasWrapId = null;

let localPlayerMesh = null, playerVel = new THREE.Vector3(), onGround = false;
let camYaw = 0, camPitch = 0.45;
let keys = {};
let remotePlayers = new Map();
let rockets = [], debris = [];
let isDraggingObj = false, dragPlane = new THREE.Plane();
let isOrbiting = false, lastMX = 0, lastMY = 0;

function createStudTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, 128, 128);
    ctx.beginPath();
    ctx.arc(64, 64, 34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.stroke();
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function createSpawnTexture() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#9aa0a6';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#5f6368';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 240);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(128, 36); ctx.lineTo(128, 220);
    ctx.moveTo(36, 128); ctx.lineTo(220, 128);
    ctx.stroke();
    return new THREE.CanvasTexture(c);
}

const studTex = createStudTexture();
const spawnTex = createSpawnTexture();

function resizeEngine3D() {
    if (!renderer || !camera || !activeCanvasWrapId) return;
    const wrap = document.getElementById(activeCanvasWrapId);
    if (!wrap) return;
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || (window.innerHeight - 60);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
}
window.addEventListener('resize', resizeEngine3D);

function initEngine3D(canvasContainerId) {
    activeCanvasWrapId = canvasContainerId;
    const wrap = document.getElementById(canvasContainerId);
    if (!wrap || typeof THREE === 'undefined') return;

    if (!studioInited) {
        studioInited = true;
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87ceeb);
        scene.fog = new THREE.Fog(0x87ceeb, 140, 380);

        camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
        camera.position.set(16, 14, 22);
        camera.lookAt(0, 1, 0);

        renderer = new THREE.WebGLRenderer({ antialias: true });
        scene.add(new THREE.HemisphereLight(0xffffff, 0x557755, 0.9));
        const dl = new THREE.DirectionalLight(0xffffff, 0.85);
        dl.position.set(30, 60, 25);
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
    setTimeout(resizeEngine3D, 40);
}
function onMouseDown3D(e) {
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    if (e.button === 2) { isOrbiting = true; lastMX = e.clientX; lastMY = e.clientY; return; }
    if (isPlayMode) { shootRPG(); return; }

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
            camera.lookAt(0, 1, 0);
        }
        return;
    }
    if (isDraggingObj && selectedPart && !isPlayMode && selectedPart.name !== 'Baseplate') {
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
        for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 0 && pos.getZ(i) > 0) pos.setY(i, -0.5);
        geo.computeVertexNormals();
        return geo;
    }
    return new THREE.BoxGeometry(1, 1, 1);
}

function addPart(cfg = {}) {
    saveUndo();
    const data = {
        id: 'Part_' + (parts.length + 1),
        name: cfg.name || ('Part_' + (parts.length + 1)),
        shape: cfg.shape || 'Block',
        x: cfg.x ?? 0, y: cfg.y ?? 1.5, z: cfg.z ?? 0,
        sx: cfg.sx ?? 4, sy: cfg.sy ?? 2, sz: cfg.sz ?? 4,
        rx: cfg.rx ?? 0, ry: cfg.ry ?? 0, rz: cfg.rz ?? 0,
        color: cfg.color || '#00c853',
        studs: cfg.studs ?? true,
        isSpawn: cfg.isSpawn ?? false,
        anchored: cfg.anchored ?? true,
        destructible: cfg.destructible ?? true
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
    let tex = null;
    if (p.isSpawn) tex = spawnTex;
    else if (p.studs) {
        tex = studTex.clone();
        tex.needsUpdate = true;
        tex.repeat.set(Math.max(1, Math.round(p.sx / 2)), Math.max(1, Math.round(p.sz / 2)));
    }
    p.mesh.material = new THREE.MeshLambertMaterial({ color: p.isSpawn ? '#ffffff' : p.color, map: tex });
}

function selectPart(p) { selectedPart = p; syncInspector(); refreshExplorer(); }

function syncInspector() {
    const box = document.getElementById('inspector-fields');
    if (!box) return;
    if (!selectedPart) { box.innerHTML = '<div style="color:#8e8ca8;">Kliknij obiekt na scenie, aby edytować.</div>'; return; }
    const p = selectedPart;
    box.innerHTML =
        '<div style="margin-bottom:6px;">Name: <input type="text" value="' + p.name + '" onchange="editProp(\'name\', this.value)" style="width:120px;padding:3px;"></div>' +
        '<div style="margin-bottom:6px;">Shape: <select onchange="editProp(\'shape\', this.value)" style="padding:3px;">' + ['Block','Cylinder','Sphere','Wedge'].map(s => '<option ' + (p.shape===s?'selected':'') + '>' + s + '</option>').join('') + '</select></div>' +
        '<div style="margin-bottom:6px;">Pos X/Y/Z: <input type="number" value="' + p.x + '" onchange="editProp(\'x\', +this.value)" style="width:45px;padding:3px;"> <input type="number" value="' + p.y + '" onchange="editProp(\'y\', +this.value)" style="width:45px;padding:3px;"> <input type="number" value="' + p.z + '" onchange="editProp(\'z\', +this.value)" style="width:45px;padding:3px;"></div>' +
        '<div style="margin-bottom:6px;">Size X/Y/Z: <input type="number" value="' + p.sx + '" onchange="editProp(\'sx\', +this.value)" style="width:45px;padding:3px;"> <input type="number" value="' + p.sy + '" onchange="editProp(\'sy\', +this.value)" style="width:45px;padding:3px;"> <input type="number" value="' + p.sz + '" onchange="editProp(\'sz\', +this.value)" style="width:45px;padding:3px;"></div>' +
        '<div style="margin-bottom:6px;">Rot Y: <input type="number" value="' + p.ry + '" onchange="editProp(\'ry\', +this.value)" style="width:55px;padding:3px;"> Color: <input type="color" value="' + p.color + '" onchange="editProp(\'color\', this.value)"></div>' +
        '<label style="display:block;margin-bottom:4px;"><input type="checkbox" ' + (p.studs?'checked':'') + ' onchange="editProp(\'studs\', this.checked)"> Studs (Wypustki)</label>' +
        '<label style="display:block;margin-bottom:8px;"><input type="checkbox" ' + (p.destructible?'checked':'') + ' onchange="editProp(\'destructible\', this.checked)"> Zniszczalny (RPG)</label>' +
        '<button class="btn" onclick="duplicateSelected()">Duplikuj</button> <button class="btn btn-red" onclick="deleteSelected()">Usuń</button>';
}

function editProp(key, val) { if (!selectedPart) return; saveUndo(); selectedPart[key] = val; updatePartMesh(selectedPart); refreshExplorer(); }
function duplicateSelected() { if (!selectedPart) return; addPart({ ...selectedPart, mesh: undefined, x: selectedPart.x + 2, name: selectedPart.name + '_Copy' }); }
function deleteSelected() { if (!selectedPart || selectedPart.name === 'Baseplate') return; saveUndo(); scene.remove(selectedPart.mesh); parts = parts.filter(p => p !== selectedPart); selectPart(null); refreshExplorer(); }
function saveUndo() { const snap = parts.map(({ mesh, ...rest }) => ({ ...rest })); undoStack.push(JSON.stringify(snap)); if (undoStack.length > 20) undoStack.shift(); }
function undoStudio() { if (!undoStack.length) return; loadSceneFromData({ parts: JSON.parse(undoStack.pop()) }); }
function refreshExplorer() {
    const list = document.getElementById('explorer-list');
    if (!list) return;
    list.innerHTML = '<div style="font-weight:bold;color:#00e676;margin-bottom:4px;">Workspace</div>' + parts.map((p, idx) =>
        '<div onclick="selectPart(parts[' + idx + '])" style="padding:4px 8px;cursor:pointer;border-radius:4px;background:' + (p===selectedPart?'#00c853':'transparent') + ';color:' + (p===selectedPart?'#000':'#ddd') + ';">' + p.name + ' <small style="opacity:0.7;">(' + p.shape + ')</small></div>'
    ).join('');
}

function loadDefaultMap() {
    parts.forEach(p => scene.remove(p.mesh));
    parts = [];
    addPart({ name: 'Baseplate', shape: 'Block', x: 0, y: -0.5, z: 0, sx: 100, sy: 1, sz: 100, color: '#2e7d32', studs: true, anchored: true, destructible: false });
    addPart({ name: 'SpawnLocation', shape: 'Block', x: 0, y: 0.25, z: 0, sx: 6, sy: 0.5, sz: 6, color: '#9aa0a6', studs: false, isSpawn: true, anchored: true, destructible: false });
    undoStack = [];
    selectPart(null);
}

function loadSceneFromData(sceneData) {
    parts.forEach(p => scene.remove(p.mesh));
    parts = [];
    (sceneData.parts || []).forEach(p => addPart(p));
    if (sceneData.luaCode && document.getElementById('lua-editor')) document.getElementById('lua-editor').value = sceneData.luaCode;
    undoStack = [];
    selectPart(null);
}

function runLuaScript() {
    const logEl = document.getElementById('lua-console');
    const code = document.getElementById('lua-editor')?.value || '';
    if (!code.trim()) return;
    if (logEl) logEl.innerHTML = '<div style="color:#00e676;">Uruchamianie Lua...</div>';
    try {
        window.LuaBridge = {
            log: (msg) => { if (logEl) logEl.innerHTML += '<div>&gt; ' + msg + '</div>'; },
            setColor: (partName, hex) => { const p = parts.find(x => x.name === partName); if (p) { p.color = hex; updatePartMesh(p); } },
            movePart: (partName, dx, dy, dz) => { const p = parts.find(x => x.name === partName); if (p) { p.x += dx; p.y += dy; p.z += dz; updatePartMesh(p); } },
            explodeAt: (x, y, z) => createExplosion(new THREE.Vector3(x, y, z))
        };
        const wrapper = 'local js = require "js"\nlocal bridge = js.global.LuaBridge\nfunction print(msg) bridge:log(tostring(msg)) end\nfunction setColor(name, hex) bridge:setColor(name, hex) end\nfunction movePart(name, x, y, z) bridge:movePart(name, x, y, z) end\nfunction explode(x, y, z) bridge:explodeAt(x, y, z) end\n' + code;
        fengari.load(wrapper)();
    } catch (err) {
        if (logEl) logEl.innerHTML += '<div style="color:#ff5252;">Błąd Lua: ' + err.message + '</div>';
    }
}

function enterPlayMode() {
    isPlayMode = true;
    const spawn = parts.find(p => p.isSpawn) || { x: 0, y: 0.5, z: 0 };
    if (localPlayerMesh) scene.remove(localPlayerMesh);
    localPlayerMesh = buildBlockyCharacter(me?.avatar_data || currentAvatar);
    localPlayerMesh.position.set(spawn.x, spawn.y + 0.5, spawn.z);
    scene.add(localPlayerMesh);
    playerVel.set(0, 0, 0);
}

function stopPlayMode() {
    isPlayMode = false;
    if (localPlayerMesh) { scene.remove(localPlayerMesh); localPlayerMesh = null; }
    remotePlayers.forEach(m => scene.remove(m));
    remotePlayers.clear();
    if (socket) socket.emit('leave_game');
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
    const boom = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff6600, transparent: true, opacity: 0.85 }));
    boom.position.copy(pos);
    scene.add(boom);
    setTimeout(() => scene.remove(boom), 220);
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
    if (isPlayMode && localPlayerMesh) {
        const speed = 0.22;
        const forward = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
        const right = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
        let moving = false;

        if (keys['KeyW']) { localPlayerMesh.position.addScaledVector(forward, speed); moving = true; }
        if (keys['KeyS']) { localPlayerMesh.position.addScaledVector(forward, -speed); moving = true; }
        if (keys['KeyA']) { localPlayerMesh.position.addScaledVector(right, -speed); moving = true; }
        if (keys['KeyD']) { localPlayerMesh.position.addScaledVector(right, speed); moving = true; }
        if (keys['Space'] && onGround) { playerVel.y = 0.42; onGround = false; }

        playerVel.y -= 0.02;
        localPlayerMesh.position.y += playerVel.y;

        let landedY = null;
        for (const p of parts) {
            const halfX = p.sx / 2 + 0.5, halfZ = p.sz / 2 + 0.5, topY = p.y + p.sy / 2;
            if (Math.abs(localPlayerMesh.position.x - p.x) <= halfX && Math.abs(localPlayerMesh.position.z - p.z) <= halfZ) {
                if (localPlayerMesh.position.y >= topY - 0.8 && localPlayerMesh.position.y + playerVel.y <= topY + 0.15 && playerVel.y <= 0) {
                    if (landedY === null || topY > landedY) landedY = topY;
                }
            }
        }
        if (landedY !== null) {
            localPlayerMesh.position.y = landedY;
            playerVel.y = 0;
            onGround = true;
        }
        if (localPlayerMesh.position.y < -25) {
            const spawn = parts.find(p => p.isSpawn) || { x: 0, y: 1, z: 0 };
            localPlayerMesh.position.set(spawn.x, spawn.y + 1, spawn.z);
            playerVel.set(0, 0, 0);
        }

        localPlayerMesh.rotation.y = camYaw + Math.PI;
        if (moving) {
            const swing = Math.sin(Date.now() * 0.015) * 0.6;
            localPlayerMesh.userData.leftLeg.rotation.x = swing;
            localPlayerMesh.userData.rightLeg.rotation.x = -swing;
        }

        const camOffset = new THREE.Vector3(Math.sin(camYaw) * 10, 6, Math.cos(camYaw) * 10);
        camera.position.copy(localPlayerMesh.position).add(camOffset);
        camera.lookAt(localPlayerMesh.position.clone().add(new THREE.Vector3(0, 3, 0)));

        if (socket && currentGameId && Date.now() - lastNetSend > 50) {
            lastNetSend = Date.now();
            socket.emit('player_move', { x: localPlayerMesh.position.x, y: localPlayerMesh.position.y, z: localPlayerMesh.position.z, rotY: localPlayerMesh.rotation.y });
        }
    }

    for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.mesh.position.addScaledVector(r.dir, 0.7);
        r.life--;
        const hit = parts.find(p => p.name !== 'Baseplate' && !p.isSpawn && p.mesh.position.distanceTo(r.mesh.position) < 2.2);
        if (hit || r.life <= 0) { createExplosion(r.mesh.position); scene.remove(r.mesh); rockets.splice(i, 1); }
    }

    for (let i = debris.length - 1; i >= 0; i--) {
        const d = debris[i];
        d.vel.y -= 0.018;
        d.mesh.position.add(d.vel);
        d.mesh.rotation.x += d.rot.x; d.mesh.rotation.y += d.rot.y;
        if (d.mesh.position.y < 0.3) { d.mesh.position.y = 0.3; d.vel.y *= -0.45; d.vel.x *= 0.7; d.vel.z *= 0.7; }
        d.life--;
        if (d.life <= 0) { scene.remove(d.mesh); debris.splice(i, 1); }
    }

    if (renderer && scene && camera) renderer.render(scene, camera);
}

async function publishGameToServer() {
    const title = document.getElementById('studio-game-title').value.trim();
    if (!title) return alert('Wpisz nazwę gry przed opublikowaniem!');
    const sceneData = { parts: parts.map(({ mesh, ...rest }) => rest), luaCode: document.getElementById('lua-editor').value };
    const res = await fetch('/api/games/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gameId: currentGameId, title, sceneData }) });
    const data = await res.json();
    if (data.success) { currentGameId = data.gameId; alert('Gra "' + title + '" została opublikowana na Blokverse!'); }
}
