// === ORYGINALNY AVATAR 3D BLOKVERSE + OBRACAJĄCE SIĘ PODGLĄDY 3D NA RYNKU ===
let avScene, avCamera, avRenderer, avGroup, avInited = false;
let currentAvatar = {
    head: '#f2c98a', torso: '#2ecc71', leftArm: '#f2c98a',
    rightArm: '#f2c98a', leftLeg: '#2c3e50', rightLeg: '#2c3e50',
    hat: 'hat_green_cap', face: 'face_classic', shirt: 'shirt_none'
};
let activeAvCat = 'all';
let miniPreviews = [];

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

// Kanciasty blok ze ściętymi krawędziami (unikalny styl Blokverse)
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
    const matHead = new THREE.MeshLambertMaterial({ color: av.head || '#f2c98a' });
    const matLArm = new THREE.MeshLambertMaterial({ color: av.leftArm || '#f2c98a' });
    const matRArm = new THREE.MeshLambertMaterial({ color: av.rightArm || '#f2c98a' });
    const matLLeg = new THREE.MeshLambertMaterial({ color: av.leftLeg || '#2c3e50' });
    const matRLeg = new THREE.MeshLambertMaterial({ color: av.rightLeg || '#2c3e50' });
    const matTorso = new THREE.MeshLambertMaterial({ map: makeShirtTexture(av.shirt, av.torso || '#2ecc71') });

    const leftLeg = makeBeveledLimb(0.92, 2.0, 0.92, matLLeg); leftLeg.position.set(-0.5, 1.0, 0);
    const rightLeg = makeBeveledLimb(0.92, 2.0, 0.92, matRLeg); rightLeg.position.set(0.5, 1.0, 0);
    const torso = makeBeveledLimb(2.0, 2.0, 1.0, matTorso); torso.position.set(0, 3.0, 0);
    const leftArm = makeBeveledLimb(0.9, 2.0, 0.9, matLArm); leftArm.position.set(-1.5, 3.0, 0);
    const rightArm = makeBeveledLimb(0.9, 2.0, 0.9, matRArm); rightArm.position.set(1.5, 3.0, 0);

    // Charakterystyczna zaokrąglona głowa Blokverse z szyją i górnym czopem
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.25, 16), matHead);
    neck.position.set(0, 4.08, 0);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.95, 20), matHead);
    head.position.set(0, 4.62, 0);
    const headDome = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), matHead);
    headDome.position.set(0, 4.92, 0);

    const facePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.92, 0.92),
        new THREE.MeshBasicMaterial({ map: makeFaceTexture(av.face || 'face_classic'), transparent: true })
    );
    facePlane.position.set(0, 4.62, 0.65);

    group.add(leftLeg, rightLeg, torso, leftArm, rightArm, neck, head, headDome, facePlane);
    group.userData = { leftLeg, rightLeg, leftArm, rightArm };

    if (av.hat === 'hat_green_cap') {
        const capMat = new THREE.MeshLambertMaterial({ color: 0x00c853 });
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), capMat);
        dome.position.set(0, 4.95, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.78), capMat);
        visor.position.set(0, 5.05, 0.65);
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

// Obracający się podgląd 3D pojedynczego przedmiotu (Twarz, Koszulka, Czapka) na Rynku i w Szafie
function mountItem3DPreview(containerId, item) {
    const el = document.getElementById(containerId);
    if (!el || typeof THREE === 'undefined') return;
    const sc = new THREE.Scene();
    sc.background = new THREE.Color(0x141320);
    const cam = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    cam.position.set(0, 0.4, 3.3);
    cam.lookAt(0, 0.2, 0);

    const ren = new THREE.WebGLRenderer({ antialias: true });
    ren.setSize(120, 120);
    el.innerHTML = '';
    el.appendChild(ren.domElement);

    sc.add(new THREE.AmbientLight(0xffffff, 0.85));
    const dl = new THREE.DirectionalLight(0xffffff, 0.6);
    dl.position.set(3, 5, 4);
    sc.add(dl);

    const previewAv = { head: '#f2c98a', torso: '#2ecc71', leftArm: '#f2c98a', rightArm: '#f2c98a', leftLeg: '#2c3e50', rightLeg: '#2c3e50', hat: 'hat_none', face: 'face_classic', shirt: 'shirt_none' };
    if (item.type === 'face') { previewAv.face = item.id; cam.position.set(0, 4.6, 2.3); cam.lookAt(0, 4.6, 0); }
    if (item.type === 'hat') { previewAv.hat = item.id; cam.position.set(0, 5.1, 2.6); cam.lookAt(0, 4.9, 0); }
    if (item.type === 'shirt') { previewAv.shirt = item.id; cam.position.set(0, 3.0, 3.6); cam.lookAt(0, 3.0, 0); }

    const mesh = buildBlockyCharacter(previewAv);
    sc.add(mesh);
    miniPreviews.push({ sc, cam, ren, mesh });
}

function animateMiniPreviews() {
    requestAnimationFrame(animateMiniPreviews);
    miniPreviews.forEach(p => {
        p.mesh.rotation.y += 0.025;
        p.ren.render(p.sc, p.cam);
    });
}
animateMiniPreviews();

function initAvatarEditor() {
    if (me && me.avatar_data) currentAvatar = { ...currentAvatar, ...me.avatar_data };

    document.getElementById('col-head').value = currentAvatar.head;
    document.getElementById('col-torso').value = currentAvatar.torso;
    document.getElementById('col-larm').value = currentAvatar.leftArm;
    document.getElementById('col-rarm').value = currentAvatar.rightArm;
    document.getElementById('col-lleg').value = currentAvatar.leftLeg;
    document.getElementById('col-rleg').value = currentAvatar.rightLeg;

    if (!avInited && typeof THREE !== 'undefined') {
        avInited = true;
        const wrap = document.getElementById('avatar-3d-preview');
        avScene = new THREE.Scene();
        avScene.background = new THREE.Color(0x161522);
        avCamera = new THREE.PerspectiveCamera(45, 260 / 330, 0.1, 100);
        avCamera.position.set(0, 3.2, 8.2);
        avCamera.lookAt(0, 2.7, 0);

        avRenderer = new THREE.WebGLRenderer({ antialias: true });
        avRenderer.setSize(260, 330);
        wrap.innerHTML = '';
        wrap.appendChild(avRenderer.domElement);

        avScene.add(new THREE.AmbientLight(0xffffff, 0.85));
        const dl = new THREE.DirectionalLight(0xffffff, 0.65);
        dl.position.set(5, 10, 7);
        avScene.add(dl);

        function animAv() {
            requestAnimationFrame(animAv);
            if (avGroup) avGroup.rotation.y += 0.015;
            avRenderer.render(avScene, avCamera);
        }
        animAv();
    }
    refreshAvatarPreview();
    renderOwnedWardrobe('all');
}

function refreshAvatarPreview() {
    currentAvatar.head = document.getElementById('col-head').value;
    currentAvatar.torso = document.getElementById('col-torso').value;
    currentAvatar.leftArm = document.getElementById('col-larm').value;
    currentAvatar.rightArm = document.getElementById('col-rarm').value;
    currentAvatar.leftLeg = document.getElementById('col-lleg').value;
    currentAvatar.rightLeg = document.getElementById('col-rleg').value;

    if (!avScene) return;
    if (avGroup) avScene.remove(avGroup);
    avGroup = buildBlockyCharacter(currentAvatar);
    avScene.add(avGroup);
}

async function saveAvatarToDB() {
    refreshAvatarPreview();
    const res = await fetch('/api/avatar/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarData: currentAvatar })
    });
    const data = await res.json();
    if (data.success) {
        me.avatar_data = { ...currentAvatar };
        alert('Wygląd Avatara zapisany!');
    }
}

async function renderOwnedWardrobe(cat = activeAvCat) {
    activeAvCat = cat;
    miniPreviews = [];
    const res = await fetch('/api/market');
    const items = await res.json();
    const owned = me.owned_items || ['face_classic','shirt_none','hat_none','hat_green_cap'];
    const box = document.getElementById('wardrobe-items');

    let myItems = items.filter(i => owned.includes(i.id));
    if (cat !== 'all') myItems = myItems.filter(i => i.type === cat);

    box.innerHTML = '<div style="margin-bottom:12px;display:flex;gap:8px;">' +
        '<button class="btn ' + (cat==='all'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'all\')">All</button>' +
        '<button class="btn ' + (cat==='hat'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'hat\')">Accessories</button>' +
        '<button class="btn ' + (cat==='shirt'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'shirt\')">Clothing</button>' +
        '<button class="btn ' + (cat==='face'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'face\')">Faces</button>' +
        '</div><div class="grid-cards">' +
        myItems.map(item => {
            const isWearing = currentAvatar[item.type] === item.id;
            return '<div class="item-tile" style="text-align:center;">' +
                '<div id="ward-3d-' + item.id + '" style="width:120px;height:120px;margin:0 auto 8px auto;border-radius:6px;overflow:hidden;"></div>' +
                '<div style="font-weight:bold;margin-bottom:4px;">' + item.name + '</div>' +
                '<div style="color:#8e8ca8;font-size:11px;margin-bottom:8px;">Utworzono: ' + item.created + '</div>' +
                '<button class="btn ' + (isWearing ? '' : 'btn-green') + '" style="width:100%;" onclick="equipItem(\'' + item.type + '\', \'' + item.id + '\')">' +
                (isWearing ? 'Wearing' : 'Wear') + '</button></div>';
        }).join('') + '</div>';

    myItems.forEach(item => mountItem3DPreview('ward-3d-' + item.id, item));
}

function equipItem(type, id) {
    currentAvatar[type] = id;
    refreshAvatarPreview();
    renderOwnedWardrobe(activeAvCat);
}

async function loadMarket() {
    miniPreviews = [];
    const res = await fetch('/api/market');
    const items = await res.json();
    const owned = me.owned_items || [];
    const box = document.getElementById('market-list');

    box.innerHTML = '<div class="grid-cards">' + items.map(item => {
        const hasIt = owned.includes(item.id);
        return '<div class="item-tile" style="text-align:center;">' +
            '<div id="mkt-3d-' + item.id + '" style="width:120px;height:120px;margin:0 auto 8px auto;border-radius:6px;overflow:hidden;"></div>' +
            '<div style="font-weight:bold;font-size:14px;">' + item.name + '</div>' +
            '<div style="color:#00e676;font-size:11px;margin:4px 0;">Data powstania: ' + item.created + '</div>' +
            '<div style="color:#aaa;font-size:11px;margin-bottom:10px;">' + item.desc + '</div>' +
            (hasIt ? '<button class="btn" style="width:100%;" disabled>Posiadasz</button>' : '<button class="btn btn-green" style="width:100%;" onclick="buyMarketItem(\'' + item.id + '\')">Odbierz</button>') +
            '</div>';
    }).join('') + '</div>';

    items.forEach(item => mountItem3DPreview('mkt-3d-' + item.id, item));
}

async function buyMarketItem(itemId) {
    const res = await fetch('/api/market/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId })
    });
    const data = await res.json();
    if (data.success) {
        me.owned_items = data.owned;
        loadMarket();
    }
}

