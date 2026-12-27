let scene = null, camera = null, renderer = null, raycaster = null, mouse = null;
let studioInited = false;
let parts = [];
let studioScripts = [{ id: 'Script_1', name: 'MainScript', parent: 'ServerScriptService', code: 'print("Blokverse Studio uruchomione!")' }];
let selectedItem = null;
let undoStack = [];
let isPlayMode = false;
let currentGameId = null;
let activeCanvasWrapId = null;

let localPlayerMesh = null, playerVel = null, onGround = false;
let camYaw = 0, camPitch = 0.35;
let keys = {};
let remotePlayers = new Map();
let rockets = [], debris = [];
let isDraggingObj = false, dragPlane = null;
let isOrbiting = false, lastMX = 0, lastMY = 0;
let studTex = null, spawnTex = null;

function initTextures() {
    if (studTex) return;
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 4; ctx.strokeRect(0, 0, 128, 128);
    ctx.beginPath(); ctx.arc(64, 64, 34, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
    studTex = new THREE.CanvasTexture(c);
    studTex.wrapS = THREE.RepeatWrapping; studTex.wrapT = THREE.RepeatWrapping;

    const sc = document.createElement('canvas'); sc.width = 256; sc.height = 256;
    const sctx = sc.getContext('2d');
    sctx.fillStyle = '#9aa0a6'; sctx.fillRect(0, 0, 256, 256);
    sctx.strokeStyle = '#5f6368'; sctx.lineWidth = 10; sctx.strokeRect(8, 8, 240, 240);
    sctx.strokeStyle = '#ffffff'; sctx.lineWidth = 14;
    sctx.beginPath(); sctx.arc(128, 128, 72, 0, Math.PI * 2); sctx.stroke();
    sctx.beginPath(); sctx.moveTo(128, 36); sctx.lineTo(128, 220); sctx.moveTo(36, 128); sctx.lineTo(220, 128); sctx.stroke();
    spawnTex = new THREE.CanvasTexture(sc);
}
function resizeEngine3D() {
    if (!renderer || !camera) return;
    const wrap = activeCanvasWrapId ? document.getElementById(activeCanvasWrapId) : null;
    const w = (wrap && wrap.clientWidth > 50) ? wrap.clientWidth : window.innerWidth;
    const h = (wrap && wrap.clientHeight > 50) ? wrap.clientHeight : (window.innerHeight - 46);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.domElement.style.display = 'block';
}
window.addEventListener('resize', resizeEngine3D);

function initEngine3D(canvasContainerId) {
    activeCanvasWrapId = canvasContainerId;
    const wrap = document.getElementById(canvasContainerId);
    if (!wrap || typeof THREE === 'undefined') return;

    if (!studioInited) {
        studioInited = true;
        initTextures();
        playerVel = new THREE.Vector3();
        dragPlane = new THREE.Plane();
        raycaster = new THREE.Raycaster();
        mouse = new THREE.Vector2();

        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x87ceeb);
        scene.fog = new THREE.Fog(0x87ceeb, 160, 420);

        camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 1000);
        camera.position.set(16, 14, 24);
        camera.rotation.order = 'YXZ';
        camera.lookAt(0, 1, 0);

        renderer = new THREE.WebGLRenderer({ antialias: true });
        scene.add(new THREE.HemisphereLight(0xffffff, 0x557755, 0.95));
        const dl = new THREE.DirectionalLight(0xffffff, 0.85);
        dl.position.set(30, 60, 25);
        scene.add(dl);

        renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
        renderer.domElement.addEventListener('mousedown', onMouseDown3D);
        window.addEventListener('mousemove', onMouseMove3D);
        window.addEventListener('mouseup', () => { isDraggingObj = false; isOrbiting = false; });
        window.addEventListener('keydown', e => {
            if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
            keys[e.code] = true;
        });
        window.addEventListener('keyup', e => keys[e.code] = false);

        loadDefaultMap();
        loop3D();
    }
    wrap.innerHTML = '';
    wrap.appendChild(renderer.domElement);
    resizeEngine3D();
    setTimeout(resizeEngine3D, 80);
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
        selectObject({ kind: 'part', ref: found });
        saveUndo();
        isDraggingObj = true;
        dragPlane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), found.mesh.position);
    }
}

function onMouseMove3D(e) {
    if (isOrbiting) {
        const dx = (e.clientX - lastMX) * 0.008;
        const dy = (e.clientY - lastMY) * 0.008;
        lastMX = e.clientX; lastMY = e.clientY;
        camYaw -= dx;
        camPitch = Math.max(-1.3, Math.min(1.3, camPitch - dy));
        if (!isPlayMode && camera) {
            camera.rotation.y = camYaw;
            camera.rotation.x = camPitch;
        }
        return;
    }
    if (isDraggingObj && selectedItem && selectedItem.kind === 'part' && !isPlayMode && selectedItem.ref.name !== 'Baseplate') {
        const p = selectedItem.ref;
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const pt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(dragPlane, pt)) {
            p.x = Math.round(pt.x);
            p.z = Math.round(pt.z);
            updatePartMesh(p);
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
    selectObject({ kind: 'part', ref: data });
    return data;
}

function addNewScript() {
    const idx = studioScripts.length + 1;
    const sc = { id: 'Script_' + idx, name: 'Script_' + idx, parent: 'ServerScriptService', code: 'print("Nowy skrypt #' + idx + ' działa!")' };
    studioScripts.push(sc);
    selectObject({ kind: 'script', ref: sc });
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
        tex = studTex.clone(); tex.needsUpdate = true;
        tex.repeat.set(Math.max(1, Math.round(p.sx / 2)), Math.max(1, Math.round(p.sz / 2)));
    }
    p.mesh.material = new THREE.MeshLambertMaterial({ color: p.isSpawn ? '#ffffff' : p.color, map: tex });
}
function selectObject(item) {
    selectedItem = item;
    if (item && item.kind === 'script' && document.getElementById('lua-editor')) {
        document.getElementById('lua-editor').value = item.ref.code;
    }
    syncInspector();
    refreshExplorer();
}

function syncInspector() {
    const box = document.getElementById('inspector-fields');
    if (!box) return;
    if (!selectedItem) { box.innerHTML = '<div style="color:#8e8ca8;">Wybierz obiekt z drzewka Explorer.</div>'; return; }

    if (selectedItem.kind === 'service' && selectedItem.name === 'Lighting') {
        box.innerHTML =
            '<div style="font-weight:bold;margin-bottom:8px;">Properties - Lighting</div>' +
            '<div style="margin-bottom:8px;">Sky Color: <select onchange="setSkyColor(this.value)" style="padding:3px;">' +
            '<option value="#87ceeb">Day (14:30)</option><option value="#ff9e6d">Sunset (18:00)</option><option value="#0b1026">Night (00:00)</option></select></div>';
        return;
    }
    if (selectedItem.kind === 'script') {
        const sc = selectedItem.ref;
        box.innerHTML =
            '<div style="font-weight:bold;margin-bottom:8px;">Properties - Script</div>' +
            '<div style="margin-bottom:8px;">Name: <input type="text" value="' + sc.name + '" onchange="selectedItem.ref.name=this.value;refreshExplorer()" style="width:120px;padding:3px;"></div>' +
            '<div style="color:#aaa;font-size:11px;margin-bottom:8px;">Edytuj kod w oknie Lua na dole i kliknij Uruchom.</div>' +
            '<button class="btn btn-red" onclick="deleteSelected()">Usuń Script</button>';
        return;
    }
    if (selectedItem.kind === 'part') {
        const p = selectedItem.ref;
        box.innerHTML =
            '<div style="font-weight:bold;margin-bottom:6px;">Properties - ' + p.shape + '</div>' +
            '<div style="margin-bottom:6px;">Name: <input type="text" value="' + p.name + '" onchange="editProp(\'name\', this.value)" style="width:120px;padding:3px;"></div>' +
            '<div style="margin-bottom:6px;">Pos X/Y/Z: <input type="number" value="' + p.x + '" onchange="editProp(\'x\', +this.value)" style="width:44px;padding:2px;"> <input type="number" value="' + p.y + '" onchange="editProp(\'y\', +this.value)" style="width:44px;padding:2px;"> <input type="number" value="' + p.z + '" onchange="editProp(\'z\', +this.value)" style="width:44px;padding:2px;"></div>' +
            '<div style="margin-bottom:6px;">Size X/Y/Z: <input type="number" value="' + p.sx + '" onchange="editProp(\'sx\', +this.value)" style="width:44px;padding:2px;"> <input type="number" value="' + p.sy + '" onchange="editProp(\'sy\', +this.value)" style="width:44px;padding:2px;"> <input type="number" value="' + p.sz + '" onchange="editProp(\'sz\', +this.value)" style="width:44px;padding:2px;"></div>' +
            '<div style="margin-bottom:6px;">Color: <input type="color" value="' + p.color + '" onchange="editProp(\'color\', this.value)"></div>' +
            '<label style="display:block;margin-bottom:4px;"><input type="checkbox" ' + (p.studs ? 'checked' : '') + ' onchange="editProp(\'studs\', this.checked)"> Studs</label>' +
            '<label style="display:block;margin-bottom:8px;"><input type="checkbox" ' + (p.destructible ? 'checked' : '') + ' onchange="editProp(\'destructible\', this.checked)"> Zniszczalny</label>' +
            '<button class="btn" onclick="duplicateSelected()">Duplikuj</button> <button class="btn btn-red" onclick="deleteSelected()">Usuń</button>';
    }
}

function setSkyColor(hex) { if (scene) { scene.background = new THREE.Color(hex); scene.fog.color = new THREE.Color(hex); } }
function editProp(key, val) { if (!selectedItem || selectedItem.kind !== 'part') return; saveUndo(); selectedItem.ref[key] = val; updatePartMesh(selectedItem.ref); refreshExplorer(); }
function duplicateSelected() { if (!selectedItem || selectedItem.kind !== 'part') return; addPart({ ...selectedItem.ref, mesh: undefined, x: selectedItem.ref.x + 2, name: selectedItem.ref.name + '_Copy' }); }
function deleteSelected() {
    if (!selectedItem) return;
    if (selectedItem.kind === 'script') { studioScripts = studioScripts.filter(s => s !== selectedItem.ref); selectObject(null); return; }
    if (selectedItem.kind === 'part' && selectedItem.ref.name !== 'Baseplate') {
        saveUndo(); scene.remove(selectedItem.ref.mesh); parts = parts.filter(p => p !== selectedItem.ref); selectObject(null);
    }
}
function saveUndo() { const snap = parts.map(({ mesh, ...rest }) => ({ ...rest })); undoStack.push(JSON.stringify(snap)); if (undoStack.length > 20) undoStack.shift(); }
function undoStudio() { if (!undoStack.length) return; loadSceneFromData({ parts: JSON.parse(undoStack.pop()) }); }
function refreshExplorer() {
    const list = document.getElementById('explorer-list');
    if (!list) return;
    const isSel = (k, id) => selectedItem && selectedItem.kind === k && (selectedItem.name === id || selectedItem.ref?.id === id);

    let html = '<div style="font-weight:bold;color:#00e676;margin-bottom:4px;">▼ Workspace</div>';
    parts.forEach((p, idx) => {
        html += '<div onclick="selectObject({kind:\'part\',ref:parts[' + idx + ']})" style="padding:3px 8px 3px 18px;cursor:pointer;border-radius:4px;background:' + (isSel('part', p.id) ? '#00c853' : 'transparent') + ';color:' + (isSel('part', p.id) ? '#000' : '#ddd') + ';">' + p.name + '</div>';
    });
    ['Players', 'Lighting', 'MaterialService', 'ReplicatedStorage', 'ServerScriptService', 'StarterGui', 'StarterPack', 'StarterPlayer'].forEach(srv => {
        html += '<div onclick="selectObject({kind:\'service\',name:\'' + srv + '\'})" style="padding:3px 8px;cursor:pointer;border-radius:4px;background:' + (isSel('service', srv) ? '#1e88e5' : 'transparent') + ';color:#fff;">▸ ' + srv + '</div>';
        if (srv === 'ServerScriptService') {
            studioScripts.forEach((sc, idx) => {
                html += '<div onclick="selectObject({kind:\'script\',ref:studioScripts[' + idx + ']})" style="padding:3px 8px 3px 22px;cursor:pointer;border-radius:4px;background:' + (isSel('script', sc.id) ? '#00c853' : 'transparent') + ';color:' + (isSel('script', sc.id) ? '#000' : '#80cbc4') + ';">📜 ' + sc.name + '</div>';
            });
        }
    });
    list.innerHTML = html;
}

function loadDefaultMap() {
    parts.forEach(p => scene.remove(p.mesh));
    parts = [];
    addPart({ name: 'Baseplate', shape: 'Block', x: 0, y: -0.5, z: 0, sx: 100, sy: 1, sz: 100, color: '#2e7d32', studs: true, anchored: true, destructible: false });
    addPart({ name: 'SpawnLocation', shape: 'Block', x: 0, y: 0.25, z: 0, sx: 6, sy: 0.5, sz: 6, color: '#9aa0a6', studs: false, isSpawn: true, anchored: true, destructible: false });
    undoStack = [];
    selectObject(null);
}

function loadSceneFromData(sceneData) {
    parts.forEach(p => scene.remove(p.mesh));
    parts = [];
    const list = (sceneData && Array.isArray(sceneData.parts) && sceneData.parts.length > 0) ? sceneData.parts : [
        { name: 'Baseplate', shape: 'Block', x: 0, y: -0.5, z: 0, sx: 100, sy: 1, sz: 100, color: '#2e7d32', studs: true, anchored: true, destructible: false },
        { name: 'SpawnLocation', shape: 'Block', x: 0, y: 0.25, z: 0, sx: 6, sy: 0.5, sz: 6, color: '#9aa0a6', studs: false, isSpawn: true, anchored: true, destructible: false },
        { name: 'ObbyStep1', shape: 'Block', x: 0, y: 1.5, z: -13, sx: 6, sy: 1, sz: 6, color: '#e53935', studs: true, anchored: true, destructible: false },
        { name: 'ObbyStep2', shape: 'Block', x: 4, y: 3.0, z: -22, sx: 5, sy: 1, sz: 5, color: '#fdd835', studs: true, anchored: true, destructible: false },
        { name: 'ObbyStep3', shape: 'Block', x: -3, y: 4.5, z: -31, sx: 5, sy: 1, sz: 5, color: '#1e88e5', studs: true, anchored: true, destructible: false },
        { name: 'FinishPlatform', shape: 'Block', x: 0, y: 6.0, z: -42, sx: 14, sy: 1, sz: 14, color: '#00e676', studs: true, anchored: true, destructible: false }
    ];
    list.forEach(p => addPart(p));
    if (sceneData && sceneData.scripts) studioScripts = sceneData.scripts;
    if (sceneData && sceneData.luaCode && document.getElementById('lua-editor')) document.getElementById('lua-editor').value = sceneData.luaCode;
    undoStack = [];
    selectObject(null);
    resizeEngine3D();
}
function runLuaScript() {
    const logEl = document.getElementById('lua-console');
    const editorVal = document.getElementById('lua-editor')?.value || '';
    if (selectedItem && selectedItem.kind === 'script') selectedItem.ref.code = editorVal;
    const allCode = studioScripts.map(s => s.code).join('\n') + '\n' + editorVal;

    if (logEl) logEl.innerHTML = '<div>Uruchamianie skryptów Lua...</div>';
    try {
        window.LuaBridge = {
            log: (msg) => { if (logEl) logEl.innerHTML += '<div>&gt; ' + msg + '</div>'; },
            setColor: (partName, hex) => { const p = parts.find(x => x.name === partName); if (p) { p.color = hex; updatePartMesh(p); } },
            movePart: (partName, dx, dy, dz) => { const p = parts.find(x => x.name === partName); if (p) { p.x += dx; p.y += dy; p.z += dz; updatePartMesh(p); } },
            explodeAt: (x, y, z) => createExplosion(new THREE.Vector3(x, y, z))
        };
        const wrapper = 'local js = require "js"\nlocal bridge = js.global.LuaBridge\nfunction print(msg) bridge:log(tostring(msg)) end\nfunction setColor(name, hex) bridge:setColor(name, hex) end\nfunction movePart(name, x, y, z) bridge:movePart(name, x, y, z) end\nfunction explode(x, y, z) bridge:explodeAt(x, y, z) end\n' + allCode;
        fengari.load(wrapper)();
    } catch (err) {
        if (logEl) logEl.innerHTML += '<div style="color:#ff5252;">Błąd Lua: ' + err.message + '</div>';
    }
}

function enterPlayMode() {
    isPlayMode = true;
    resizeEngine3D();
    const spawn = parts.find(p => p.isSpawn) || { x: 0, y: 0.5, z: 0 };
    if (localPlayerMesh) scene.remove(localPlayerMesh);
    localPlayerMesh = buildBlockyCharacter(me?.avatar_data || currentAvatar);
    localPlayerMesh.position.set(spawn.x, spawn.y + 0.5, spawn.z);
    scene.add(localPlayerMesh);
    playerVel.set(0, 0, 0);
}

function stopPlayMode() {
    isPlayMode = false;
    if (localPlayerMesh && scene) { scene.remove(localPlayerMesh); localPlayerMesh = null; }
    remotePlayers.forEach(m => { if (scene) scene.remove(m); });
    remotePlayers.clear();
    if (socket) socket.emit('leave_game');
    if (camera) { camera.position.set(16, 14, 24); camera.lookAt(0, 1, 0); }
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
            shard.position.copy(p.mesh.position).add(new THREE.Vector3((Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5));
            scene.add(shard);
            const push = shard.position.clone().sub(pos).normalize().multiplyScalar(0.35 + Math.random() * 0.35);
            push.y += 0.35;
            debris.push({ mesh: shard, vel: push, rot: new THREE.Vector3(Math.random() * 0.2, Math.random() * 0.2, Math.random() * 0.2), life: 180 });
        }
    });
    refreshExplorer();
}

let lastNetSend = 0;
function loop3D() {
    requestAnimationFrame(loop3D);
    if (!isPlayMode && camera) {
        const flySpeed = 0.45;
        const fwd = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
        const rgt = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
        if (keys['KeyW']) camera.position.addScaledVector(fwd, flySpeed);
        if (keys['KeyS']) camera.position.addScaledVector(fwd, -flySpeed);
        if (keys['KeyA']) camera.position.addScaledVector(rgt, -flySpeed);
        if (keys['KeyD']) camera.position.addScaledVector(rgt, flySpeed);
        if (keys['KeyE']) camera.position.y += flySpeed;
        if (keys['KeyQ']) camera.position.y -= flySpeed;
    }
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
        if (landedY !== null) { localPlayerMesh.position.y = landedY; playerVel.y = 0; onGround = true; }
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
    const sceneData = { parts: parts.map(({ mesh, ...rest }) => rest), scripts: studioScripts, luaCode: document.getElementById('lua-editor').value };
    const res = await fetch('/api/games/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gameId: currentGameId, title, sceneData }) });
    const data = await res.json();
    if (data.success) { currentGameId = data.gameId; alert('Gra "' + title + '" została opublikowana na Blokverse!'); }
}
