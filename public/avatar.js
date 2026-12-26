let avScene, avCamera, avRenderer, avGroup, avInited = false;
let isDraggingAvatar = false, prevAvMouseX = 0;

let currentAvatar = {
    head: '#f2c98a', torso: '#2ecc71', leftArm: '#f2c98a',
    rightArm: '#f2c98a', leftLeg: '#2c3e50', rightLeg: '#2c3e50',
    hat: 'hat_green_cap', face: 'face_classic', shirt: 'shirt_none'
};
let activeAvCat = 'all';

const CLOTHING_PALETTE = [
    '#2ecc71', '#27ae60', '#1e88e5', '#1565c0', '#2c3e50', '#1a1a2e',
    '#e53935', '#8e24aa', '#fb8c00', '#fdd835', '#546e7a', '#37474f'
];

function makeFaceTexture(faceId) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    if (faceId === 'face_classic') {
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(44, 48, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(84, 48, 7, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = '#111'; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(64, 66, 23, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    } else if (faceId === 'face_epic') {
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(44, 44, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(84, 44, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(64, 65, 27, 0, Math.PI); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(42, 66, 44, 8);
    } else if (faceId === 'face_cool') {
        ctx.fillStyle = '#111';
        ctx.fillRect(24, 38, 36, 18); ctx.fillRect(68, 38, 36, 18); ctx.fillRect(58, 43, 12, 5);
        ctx.lineWidth = 5; ctx.strokeStyle = '#111';
        ctx.beginPath(); ctx.moveTo(46, 84); ctx.lineTo(82, 78); ctx.stroke();
    } else if (faceId === 'face_angry') {
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(44, 52, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(84, 52, 7, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = '#111';
        ctx.beginPath(); ctx.moveTo(30, 34); ctx.lineTo(56, 44); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(98, 34); ctx.lineTo(72, 44); ctx.stroke();
        ctx.beginPath(); ctx.arc(64, 92, 20, 1.2 * Math.PI, 1.8 * Math.PI); ctx.stroke();
    }
    return new THREE.CanvasTexture(c);
}

function makeShirtTexture(shirtId, baseColor) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 128, 128);
    if (shirtId === 'shirt_blox') {
        ctx.fillStyle = '#1b1a29'; ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#00c853'; ctx.fillRect(24, 24, 80, 80);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 46px Arial Black'; ctx.fillText('B', 46, 80);
    } else if (shirtId === 'shirt_cyber') {
        ctx.fillStyle = '#182338'; ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#00e676'; ctx.lineWidth = 6; ctx.strokeRect(18, 18, 92, 92);
        ctx.fillStyle = '#00e676'; ctx.fillRect(48, 30, 32, 68);
    } else if (shirtId === 'shirt_admin') {
        ctx.fillStyle = '#111019'; ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#00e600'; ctx.lineWidth = 8; ctx.strokeRect(14, 14, 100, 100);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 20px Arial'; ctx.fillText('CREATOR', 20, 72);
    }
    return new THREE.CanvasTexture(c);
}
function makeBeveledLimb(w, h, d, mat) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.16, d), mat);
    const capTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.08, d - 0.14), mat);
    capTop.position.y = (h - 0.08) / 2;
    const capBot = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.08, d - 0.14), mat);
    capBot.position.y = -(h - 0.08) / 2;
    g.add(core, capTop, capBot);
    return g;
}

function buildBlockyCharacter(av) {
    const group = new THREE.Group();
    const safeTorso = CLOTHING_PALETTE.includes(av.torso) ? av.torso : '#2ecc71';
    const safeLLeg = CLOTHING_PALETTE.includes(av.leftLeg) ? av.leftLeg : '#2c3e50';
    const safeRLeg = CLOTHING_PALETTE.includes(av.rightLeg) ? av.rightLeg : '#2c3e50';

    const matHead = new THREE.MeshLambertMaterial({ color: av.head || '#f2c98a' });
    const matLArm = new THREE.MeshLambertMaterial({ color: av.leftArm || '#f2c98a' });
    const matRArm = new THREE.MeshLambertMaterial({ color: av.rightArm || '#f2c98a' });
    const matLLeg = new THREE.MeshLambertMaterial({ color: safeLLeg });
    const matRLeg = new THREE.MeshLambertMaterial({ color: safeRLeg });
    const matTorso = new THREE.MeshLambertMaterial({ map: makeShirtTexture(av.shirt, safeTorso) });

    const leftLeg = makeBeveledLimb(0.92, 2.0, 0.92, matLLeg); leftLeg.position.set(-0.5, 1.0, 0);
    const rightLeg = makeBeveledLimb(0.92, 2.0, 0.92, matRLeg); rightLeg.position.set(0.5, 1.0, 0);
    const torso = makeBeveledLimb(2.0, 2.0, 1.0, matTorso); torso.position.set(0, 3.0, 0);
    const leftArm = makeBeveledLimb(0.9, 2.0, 0.9, matLArm); leftArm.position.set(-1.5, 3.0, 0);
    const rightArm = makeBeveledLimb(0.9, 2.0, 0.9, matRArm); rightArm.position.set(1.5, 3.0, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.25, 16), matHead); neck.position.set(0, 4.08, 0);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.95, 20), matHead); head.position.set(0, 4.62, 0);
    const headDome = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), matHead); headDome.position.set(0, 4.92, 0);

    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), new THREE.MeshBasicMaterial({ map: makeFaceTexture(av.face || 'face_classic'), transparent: true }));
    facePlane.position.set(0, 4.62, 0.65);

    group.add(leftLeg, rightLeg, torso, leftArm, rightArm, neck, head, headDome, facePlane);
    group.userData = { leftLeg, rightLeg, leftArm, rightArm };

    if (av.hat === 'hat_green_cap') {
        const capMat = new THREE.MeshLambertMaterial({ color: 0x00c853 });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat); dome.position.set(0, 4.95, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.78), capMat); visor.position.set(0, 5.05, 0.65);
        group.add(dome, visor);
    } else if (av.hat === 'hat_tophat') {
        const hatMat = new THREE.MeshLambertMaterial({ color: 0x181818 });
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 16), hatMat); brim.position.set(0, 5.22, 0);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.65, 1.05, 16), hatMat); top.position.set(0, 5.72, 0);
        group.add(brim, top);
    } else if (av.hat === 'hat_crown') {
        const goldMat = new THREE.MeshLambertMaterial({ color: 0x00e676 });
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.45, 8), goldMat); ring.position.set(0, 5.28, 0);
        group.add(ring);
    }
    return group;
}

function createItemPreviewCanvas(item) {
    const c = document.createElement('canvas');
    c.width = 110; c.height = 110;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#141320';
    ctx.fillRect(0, 0, 110, 110);
    if (item.type === 'face') {
        ctx.fillStyle = '#f2c98a';
        ctx.beginPath(); ctx.arc(55, 55, 36, 0, Math.PI * 2); ctx.fill();
        ctx.drawImage(makeFaceTexture(item.id).image, 15, 15, 80, 80);
    } else if (item.type === 'shirt') {
        ctx.drawImage(makeShirtTexture(item.id, '#2ecc71').image, 20, 15, 70, 80);
    } else if (item.type === 'hat') {
        ctx.fillStyle = item.id === 'hat_tophat' ? '#222' : '#00c853';
        ctx.fillRect(25, 45, 60, 22);
        ctx.fillRect(35, 25, 40, 25);
    }
    return c;
}
function renderClothingPalettes() {
    ['torso', 'leftLeg', 'rightLeg'].forEach(part => {
        const box = document.getElementById('palette-' + part);
        if (!box) return;
        box.innerHTML = '';
        CLOTHING_PALETTE.forEach(hex => {
            const sw = document.createElement('span');
            sw.style.cssText = 'display:inline-block;width:24px;height:24px;border-radius:4px;margin:2px;cursor:pointer;background:' + hex + ';border:' + (currentAvatar[part] === hex ? '2px solid #fff' : '1px solid #444');
            sw.onclick = () => {
                currentAvatar[part] = hex;
                refreshAvatarPreview();
                renderClothingPalettes();
            };
            box.appendChild(sw);
        });
    });
}

function initAvatarEditor() {
    if (me && me.avatar_data) currentAvatar = { ...currentAvatar, ...me.avatar_data };
    document.getElementById('col-head').value = currentAvatar.head;
    document.getElementById('col-larm').value = currentAvatar.leftArm;
    document.getElementById('col-rarm').value = currentAvatar.rightArm;
    renderClothingPalettes();

    const wrap = document.getElementById('avatar-3d-preview');
    if (!avInited && typeof THREE !== 'undefined') {
        avInited = true;
        avScene = new THREE.Scene();
        avScene.background = new THREE.Color(0x161522);
        avCamera = new THREE.PerspectiveCamera(45, 260 / 320, 0.1, 100);
        avCamera.position.set(0, 3.2, 8.2);
        avCamera.lookAt(0, 2.7, 0);

        avRenderer = new THREE.WebGLRenderer({ antialias: true });
        avRenderer.setSize(260, 320);
        avRenderer.domElement.style.cursor = 'grab';
        avRenderer.domElement.addEventListener('mousedown', e => { isDraggingAvatar = true; prevAvMouseX = e.clientX; });
        window.addEventListener('mousemove', e => {
            if (isDraggingAvatar && avGroup) {
                avGroup.rotation.y += (e.clientX - prevAvMouseX) * 0.02;
                prevAvMouseX = e.clientX;
            }
        });
        window.addEventListener('mouseup', () => { isDraggingAvatar = false; });

        avScene.add(new THREE.AmbientLight(0xffffff, 0.85));
        const dl = new THREE.DirectionalLight(0xffffff, 0.65); dl.position.set(5, 10, 7); avScene.add(dl);

        function animAv() {
            requestAnimationFrame(animAv);
            if (avGroup && !isDraggingAvatar) avGroup.rotation.y += 0.008;
            avRenderer.render(avScene, avCamera);
        }
        animAv();
    }
    if (wrap && avRenderer) {
        wrap.innerHTML = '';
        wrap.appendChild(avRenderer.domElement);
    }
    refreshAvatarPreview();
    renderOwnedWardrobe('all');
}

function refreshAvatarPreview() {
    currentAvatar.head = document.getElementById('col-head').value;
    currentAvatar.leftArm = document.getElementById('col-larm').value;
    currentAvatar.rightArm = document.getElementById('col-rarm').value;
    if (!avScene) return;
    if (avGroup) avScene.remove(avGroup);
    avGroup = buildBlockyCharacter(currentAvatar);
    avScene.add(avGroup);
}

async function saveAvatarToDB() {
    refreshAvatarPreview();
    const res = await fetch('/api/avatar/save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ avatarData: currentAvatar }) });
    const data = await res.json();
    if (data.success) {
        me.avatar_data = { ...currentAvatar };
        renderHomeMiniAvatar();
        alert('Wygląd Avatara zapisany!');
    }
}

async function renderOwnedWardrobe(cat = activeAvCat) {
    activeAvCat = cat;
    const res = await fetch('/api/market');
    const items = await res.json();
    const owned = me.owned_items || ['face_classic','shirt_none','hat_none','hat_green_cap'];
    const box = document.getElementById('wardrobe-items');
    box.innerHTML = '';

    const tabs = document.createElement('div');
    tabs.style.cssText = 'margin-bottom:12px;display:flex;gap:8px;';
    [['all','All'],['hat','Accessories'],['shirt','Clothing'],['face','Faces']].forEach(([c, label]) => {
        const b = document.createElement('button');
        b.className = 'btn ' + (cat === c ? 'btn-green' : '');
        b.textContent = label;
        b.onclick = () => renderOwnedWardrobe(c);
        tabs.appendChild(b);
    });
    box.appendChild(tabs);

    let myItems = items.filter(i => owned.includes(i.id));
    if (cat !== 'all') myItems = myItems.filter(i => i.type === cat);

    const grid = document.createElement('div');
    grid.className = 'grid-cards';
    myItems.forEach(item => {
        const isWearing = currentAvatar[item.type] === item.id;
        const tile = document.createElement('div');
        tile.className = 'item-tile';
        tile.style.textAlign = 'center';
        const prev = createItemPreviewCanvas(item); prev.style.borderRadius = '6px';
        const title = document.createElement('div'); title.style.fontWeight = 'bold'; title.textContent = item.name;
        const dt = document.createElement('div'); dt.style.cssText = 'color:#8e8ca8;font-size:11px;margin:4px 0 8px 0;'; dt.textContent = 'Utworzono: ' + item.created;
        const btn = document.createElement('button'); btn.className = 'btn ' + (isWearing ? '' : 'btn-green'); btn.style.width = '100%'; btn.textContent = isWearing ? 'Wearing' : 'Wear';
        btn.onclick = () => { currentAvatar[item.type] = item.id; refreshAvatarPreview(); renderOwnedWardrobe(activeAvCat); };
        tile.append(prev, title, dt, btn);
        grid.appendChild(tile);
    });
    box.appendChild(grid);
}

async function loadMarket() {
    const res = await fetch('/api/market');
    const items = await res.json();
    const owned = me.owned_items || [];
    const box = document.getElementById('market-list');
    box.innerHTML = '';

    const grid = document.createElement('div');
    grid.className = 'grid-cards';
    items.forEach(item => {
        const hasIt = owned.includes(item.id);
        const tile = document.createElement('div');
        tile.className = 'item-tile';
        tile.style.textAlign = 'center';
        const prev = createItemPreviewCanvas(item); prev.style.borderRadius = '6px';
        const title = document.createElement('div'); title.style.fontWeight = 'bold'; title.textContent = item.name;
        const dt = document.createElement('div'); dt.style.cssText = 'color:#00e676;font-size:11px;margin:4px 0;'; dt.textContent = 'Powstało: ' + item.created;
        const desc = document.createElement('div'); desc.style.cssText = 'color:#aaa;font-size:11px;margin-bottom:8px;'; desc.textContent = item.desc;
        const btn = document.createElement('button'); btn.className = 'btn ' + (hasIt ? '' : 'btn-green'); btn.style.width = '100%'; btn.disabled = hasIt; btn.textContent = hasIt ? 'Posiadasz' : 'Odbierz';
        btn.onclick = async () => {
            const r = await fetch('/api/market/buy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId: item.id }) });
            const d = await r.json();
            if (d.success) { me.owned_items = d.owned; loadMarket(); }
        };
        tile.append(prev, title, dt, desc, btn);
        grid.appendChild(tile);
    });
    box.appendChild(grid);
}
