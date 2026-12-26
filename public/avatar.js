// === SYSTEM AVATARÓW 3D W STYLU KLASYCZNYM (Kafelki Wear/Wearing + Zakładki) ===
let avScene, avCamera, avRenderer, avGroup, avInited = false;
let currentAvatar = {
    head: '#f5cd30', torso: '#c4281c', leftArm: '#f5cd30',
    rightArm: '#f5cd30', leftLeg: '#1b2a35', rightLeg: '#1b2a35',
    hat: 'hat_red_cap', face: 'face_classic', shirt: 'shirt_none'
};
let activeAvCat = 'all';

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
        ctx.beginPath(); ctx.arc(64, 66, 24, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    } else if (faceId === 'face_epic') {
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(44, 44, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(84, 44, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(64, 65, 28, 0, Math.PI); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(42, 66, 44, 8);
    } else if (faceId === 'face_cool') {
        ctx.fillStyle = '#111';
        ctx.fillRect(26, 38, 34, 18); ctx.fillRect(68, 38, 34, 18); ctx.fillRect(58, 43, 12, 5);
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
        ctx.fillStyle = '#222'; ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#ff3b3b'; ctx.fillRect(28, 28, 72, 72);
        ctx.fillStyle = '#fff'; ctx.font = 'bold 20px Verdana'; ctx.fillText('BLOX', 34, 70);
    } else if (shirtId === 'shirt_noob') {
        ctx.fillStyle = '#0d69ac'; ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#f5cd30'; ctx.fillRect(14, 14, 24, 24);
    } else if (shirtId === 'shirt_admin') {
        ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#00ffcc'; ctx.lineWidth = 6; ctx.strokeRect(20, 20, 88, 88);
        ctx.fillStyle = '#00ffcc'; ctx.font = 'bold 16px Verdana'; ctx.fillText('DEV 09', 32, 70);
    }
    return new THREE.CanvasTexture(c);
}

function buildBlockyCharacter(av) {
    const group = new THREE.Group();
    const matHead = new THREE.MeshLambertMaterial({ color: av.head || '#f5cd30' });
    const matLArm = new THREE.MeshLambertMaterial({ color: av.leftArm || '#f5cd30' });
    const matRArm = new THREE.MeshLambertMaterial({ color: av.rightArm || '#f5cd30' });
    const matLLeg = new THREE.MeshLambertMaterial({ color: av.leftLeg || '#1b2a35' });
    const matRLeg = new THREE.MeshLambertMaterial({ color: av.rightLeg || '#1b2a35' });
    const matTorso = new THREE.MeshLambertMaterial({ map: makeShirtTexture(av.shirt, av.torso || '#c4281c') });

    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2, 0.95), matLLeg); leftLeg.position.set(-0.5, 1, 0);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2, 0.95), matRLeg); rightLeg.position.set(0.5, 1, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 1), matTorso); torso.position.set(0, 3, 0);
    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2, 0.95), matLArm); leftArm.position.set(-1.5, 3, 0);
    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2, 0.95), matRArm); rightArm.position.set(1.5, 3, 0);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 1.15, 16), matHead); head.position.set(0, 4.6, 0);

    const facePlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.9, 0.9),
        new THREE.MeshBasicMaterial({ map: makeFaceTexture(av.face || 'face_classic'), transparent: true })
    );
    facePlane.position.set(0, 4.6, 0.66);

    group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, facePlane);
    group.userData = { leftLeg, rightLeg, leftArm, rightArm };

    if (av.hat === 'hat_red_cap') {
        const capMat = new THREE.MeshLambertMaterial({ color: 0xcc1111 });
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.7, 0.45, 16), capMat); dome.position.set(0, 5.2, 0);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.75), capMat); visor.position.set(0, 5.02, 0.65);
        group.add(dome, visor);
    } else if (av.hat === 'hat_tophat') {
        const hatMat = new THREE.MeshLambertMaterial({ color: 0x181818 });
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 16), hatMat); brim.position.set(0, 5.18, 0);
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.65, 1.1, 16), hatMat); top.position.set(0, 5.7, 0);
        group.add(brim, top);
    } else if (av.hat === 'hat_crown') {
        const goldMat = new THREE.MeshLambertMaterial({ color: 0xffd700 });
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.45, 8), goldMat); ring.position.set(0, 5.25, 0);
        group.add(ring);
    }
    return group;
}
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
        avScene.background = new THREE.Color(0xeef3f8);
        avCamera = new THREE.PerspectiveCamera(45, 250 / 310, 0.1, 100);
        avCamera.position.set(0, 3.2, 8.2);
        avCamera.lookAt(0, 2.7, 0);

        avRenderer = new THREE.WebGLRenderer({ antialias: true });
        avRenderer.setSize(250, 310);
        wrap.innerHTML = '';
        wrap.appendChild(avRenderer.domElement);

        avScene.add(new THREE.AmbientLight(0xffffff, 0.8));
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
    const res = await fetch('/api/market');
    const items = await res.json();
    const owned = me.owned_items || ['face_classic','shirt_none','hat_none','hat_red_cap'];
    const box = document.getElementById('wardrobe-items');

    let myItems = items.filter(i => owned.includes(i.id));
    if (cat !== 'all') myItems = myItems.filter(i => i.type === cat);

    const icons = { face: '😀', shirt: '👕', hat: '🎩' };
    box.innerHTML = '<div style="margin-bottom:10px;display:flex;gap:5px;border-bottom:1px solid #ccc;padding-bottom:6px;">' +
        '<button class="btn ' + (cat==='all'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'all\')">All</button>' +
        '<button class="btn ' + (cat==='hat'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'hat\')">Accessories</button>' +
        '<button class="btn ' + (cat==='shirt'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'shirt\')">Clothing</button>' +
        '<button class="btn ' + (cat==='face'?'btn-green':'') + '" onclick="renderOwnedWardrobe(\'face\')">Faces</button>' +
        '</div><div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:8px;">' +
        myItems.map(item => {
            const isWearing = currentAvatar[item.type] === item.id;
            return '<div style="border:1px solid #bbb;background:#fff;padding:8px;text-align:center;">' +
                '<button class="btn ' + (isWearing ? '' : 'btn-green') + '" style="float:right;padding:2px 6px;font-size:10px;" onclick="equipItem(\'' + item.type + '\', \'' + item.id + '\')">' +
                (isWearing ? 'Wearing' : 'Wear') + '</button>' +
                '<div style="font-size:32px;margin:18px 0 8px 0;">' + (icons[item.type] || '📦') + '</div>' +
                '<div style="font-weight:bold;font-size:11px;">' + item.name + '</div>' +
                '<div style="color:#666;font-size:9px;">Powstało: ' + item.created + '</div></div>';
        }).join('') + '</div>';
}

function equipItem(type, id) {
    currentAvatar[type] = id;
    refreshAvatarPreview();
    renderOwnedWardrobe(activeAvCat);
}

async function loadMarket() {
    const res = await fetch('/api/market');
    const items = await res.json();
    const owned = me.owned_items || [];
    const box = document.getElementById('market-list');
    const icons = { face: '😀', shirt: '👕', hat: '🎩' };

    box.innerHTML = '<div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;">' + items.map(item => {
        const hasIt = owned.includes(item.id);
        return '<div style="border:1px solid #aaa;background:#fff;padding:10px;text-align:center;">' +
            '<div style="font-size:36px;">' + (icons[item.type] || '📦') + '</div>' +
            '<b>' + item.name + '</b><br>' +
            '<span style="background:#e1ecf7;padding:2px 5px;border:1px solid #9ab8db;font-size:10px;">Powstało: ' + item.created + '</span><br>' +
            '<small style="color:#555;display:block;margin:6px 0;">' + item.desc + '</small>' +
            (hasIt ? '<span style="color:#080;font-weight:bold;">✓ Posiadasz w Szafie</span>' : '<button class="btn btn-green" onclick="buyMarketItem(\'' + item.id + '\')">Odbierz (Za darmo)</button>') +
            '</div>';
    }).join('') + '</div>';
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
