const fs = require('fs');
const path = require('path');

// 1. Create the 'public' folder if it doesn't exist
const publicDir = path.join(__dirname, 'public');
if (!fs.existsSync(publicDir)){
    fs.mkdirSync(publicDir);
    console.log("Created 'public' folder.");
}

// 2. The Game Client Code (Your HTML)
const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <title>Mafia 3D Customizer</title>
    <style>
        body { margin: 0; overflow: hidden; font-family: 'Segoe UI', sans-serif; background: #111; color: white; }
        #game-container { position: absolute; top:0; left:0; z-index: 1; }
        #ui-layer { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 10; }
        #name-labels { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 5; overflow: hidden; }
        .interactive { pointer-events: auto; }
        .icon-btn { position: absolute; top: 20px; right: 20px; width: 40px; height: 40px; background: #333; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; border: 2px solid #555; pointer-events: auto; }
        #settings-modal { display: none; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 300px; background: rgba(0,0,0,0.9); border: 1px solid #444; padding: 20px; border-radius: 10px; pointer-events: auto; }
        .customizer-box { margin-bottom: 20px; text-align: center; }
        input[type="text"] { padding: 10px; border-radius: 5px; border: none; width: 80%; text-align: center; font-weight: bold; }
        .color-row { display: flex; justify-content: center; gap: 10px; margin-top: 10px; }
        .swatch { width: 30px; height: 30px; border-radius: 50%; border: 2px solid #fff; cursor: pointer; transition: transform 0.2s; }
        .swatch:hover { transform: scale(1.2); }
        .name-tag { position: absolute; color: white; font-weight: bold; text-shadow: 0 0 4px black; font-size: 14px; transform: translate(-50%, -100%); white-space: nowrap; }
        #main-menu { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 100%; background: rgba(0,0,0,0.85); backdrop-filter: blur(10px); }
        .player-list { margin: 20px; width: 300px; background: #222; padding: 20px; border-radius: 8px; max-height: 200px; overflow-y: auto; }
        .p-item { display: flex; justify-content: space-between; padding: 5px; border-bottom: 1px solid #333; }
        #ready-btn { padding: 15px 40px; font-size: 1.5rem; background: #2ecc71; border: none; color: white; cursor: pointer; border-radius: 5px; }
        #emergency-btn { display: none; position: absolute; bottom: 20px; right: 20px; width: 100px; height: 100px; background: red; border: 5px solid white; border-radius: 50%; cursor: pointer; pointer-events: auto; font-weight: bold; text-align: center; line-height: 90px; }
        #meeting-ui { display: none; position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.95); flex-direction: column; align-items: center; justify-content: center; pointer-events: auto; }
        .vote-btn { width: 300px; padding: 15px; margin: 5px; background: #333; border: 1px solid #555; color: white; cursor: pointer; }
        .vote-btn:hover { background: red; }
    </style>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
    <script src="https://unpkg.com/peerjs@1.4.7/dist/peerjs.min.js"></script>
    <script src="/socket.io/socket.io.js"></script>
</head>
<body>
    <div id="game-container"></div>
    <div id="name-labels"></div>
    <div id="ui-layer">
        <div class="icon-btn" onclick="toggleSettings()">⚙️</div>
        <div id="emergency-btn" onclick="callMeeting()">REPORT</div>
        <div id="settings-modal">
            <h2>Settings</h2>
            <button onclick="toggleSettings()" style="width:100%; padding:10px;">Close</button>
        </div>
        <div id="meeting-ui">
            <h1 style="color:red">EMERGENCY MEETING</h1>
            <div id="vote-list"></div>
        </div>
        <div id="main-menu" class="interactive">
            <h1>Mafia 3D</h1>
            <div class="customizer-box">
                <input type="text" id="username-input" placeholder="Enter Name" maxlength="12" oninput="updateProfile()">
                <div class="color-row">
                    <div class="swatch" style="background:#3498db" onclick="pickColor('#3498db')"></div>
                    <div class="swatch" style="background:#2ecc71" onclick="pickColor('#2ecc71')"></div>
                    <div class="swatch" style="background:#f1c40f" onclick="pickColor('#f1c40f')"></div>
                    <div class="swatch" style="background:#9b59b6" onclick="pickColor('#9b59b6')"></div>
                    <div class="swatch" style="background:#e67e22" onclick="pickColor('#e67e22')"></div>
                    <div class="swatch" style="background:#ecf0f1" onclick="pickColor('#ecf0f1')"></div>
                </div>
            </div>
            <div class="player-list" id="lobby-list"></div>
            <button id="ready-btn" onclick="sendReady()">READY UP</button>
        </div>
        <div id="spectator-ui" class="interactive" style="display:none; position:absolute; bottom:50px; width:100%; text-align:center;">
            <h2 style="color:red;">YOU ARE DEAD</h2>
        </div>
    </div>
    <script>
        const socket = io();
        let myId=null, isGameRunning=false, amIDead=false;
        let myName = "Player" + Math.floor(Math.random()*100);
        let myColor = "#3498db";
        document.getElementById('username-input').value = myName;
        function pickColor(c) { myColor = c; updateProfile(); }
        function updateProfile() { myName = document.getElementById('username-input').value; socket.emit('updateProfile', { name: myName, color: myColor }); }
        socket.on('init', d => { myId=d.id; updateProfile(); });
        function sendReady() { socket.emit('ready'); document.getElementById('ready-btn').style.background="#555"; document.getElementById('ready-btn').innerText="WAITING..."; }
        function callMeeting() { socket.emit('callMeeting'); }
        function toggleSettings() { const m=document.getElementById('settings-modal'); m.style.display=(m.style.display==='block')?'none':'block'; }
        socket.on('lobbyUpdate', d => {
            const list = document.getElementById('lobby-list'); list.innerHTML='';
            for(let id in d.players) {
                const p = d.players[id];
                list.innerHTML += \`<div class="p-item"><span style="color:\${p.color}">\${p.username}</span><span>\${p.isReady?'READY':'WAIT'}</span></div>\`;
            }
        });
        socket.on('gameStart', () => { isGameRunning=true; document.getElementById('main-menu').style.display='none'; document.getElementById('emergency-btn').style.display='block'; });
        socket.on('meetingStarted', () => { document.getElementById('meeting-ui').style.display='flex'; document.getElementById('emergency-btn').style.display='none'; });
        socket.on('meetingEnded', d => {
            document.getElementById('meeting-ui').style.display='none';
            if(!amIDead) document.getElementById('emergency-btn').style.display='block';
            if(d.ejected === myId) { amIDead=true; document.getElementById('spectator-ui').style.display='block'; }
        });
        socket.on('playerDied', d => { if(d.id === myId) { amIDead=true; document.getElementById('spectator-ui').style.display='block'; document.getElementById('emergency-btn').style.display='none'; } });
        socket.on('state', players => {
            if(document.getElementById('meeting-ui').style.display === 'flex') {
                const list = document.getElementById('vote-list'); list.innerHTML='';
                for(let id in players) { if(!players[id].isDead) list.innerHTML+=\`<div class="vote-btn" onclick="socket.emit('vote','\${id}')">Vote \${players[id].username}</div>\`; }
            }
            update3D(players);
        });
        const scene = new THREE.Scene(); scene.background = new THREE.Color(0x111111);
        const camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 1000);
        const renderer = new THREE.WebGLRenderer({antialias:true}); renderer.setSize(window.innerWidth, window.innerHeight);
        document.getElementById('game-container').appendChild(renderer.domElement);
        scene.add(new THREE.AmbientLight(0x404040));
        const dl = new THREE.DirectionalLight(0xffffff, 0.8); dl.position.set(50,100,50); scene.add(dl);
        const gh = new THREE.GridHelper(800, 40, 0x444444, 0x222222); gh.position.set(400,0,400); scene.add(gh);
        let playerMeshes = {}; 
        function update3D(players) {
            if(!isGameRunning) return;
            for(let id in playerMeshes) { if(!players[id]) { scene.remove(playerMeshes[id].mesh); playerMeshes[id].label.remove(); delete playerMeshes[id]; } }
            for(let id in players) {
                const p = players[id];
                if(!playerMeshes[id]) {
                    const geo = new THREE.BoxGeometry(20,20,20); const mat = new THREE.MeshLambertMaterial({color: p.color});
                    const mesh = new THREE.Mesh(geo, mat); scene.add(mesh);
                    const label = document.createElement('div'); label.className = 'name-tag'; label.innerText = p.username;
                    document.getElementById('name-labels').appendChild(label);
                    playerMeshes[id] = { mesh: mesh, label: label };
                }
                const pm = playerMeshes[id]; pm.mesh.position.lerp(new THREE.Vector3(p.x, 10, p.y), 0.2);
                pm.mesh.material.color.set(p.color); 
                if(p.isDead) { pm.mesh.material.opacity = 0.3; pm.mesh.material.transparent = true; }
                updateLabelPosition(pm.mesh, pm.label);
            }
        }
        function updateLabelPosition(mesh, label) {
            const tempV = new THREE.Vector3(); tempV.copy(mesh.position); tempV.y += 20; 
            tempV.project(camera);
            const x = (tempV.x * .5 + .5) * window.innerWidth; const y = (tempV.y * -.5 + .5) * window.innerHeight;
            label.style.left = x + 'px'; label.style.top = y + 'px';
            if(Math.abs(tempV.z) > 1) label.style.display = 'none'; else label.style.display = 'block';
        }
        const inputs={up:false, down:false, left:false, right:false};
        window.addEventListener('keydown', e => updateInput(e.key, true));
        window.addEventListener('keyup', e => updateInput(e.key, false));
        function updateInput(k, p) { if(k==='w') inputs.up=p; if(k==='s') inputs.down=p; if(k==='a') inputs.left=p; if(k==='d') inputs.right=p; if(!amIDead && isGameRunning) socket.emit('input', inputs); }
        function animate() {
            requestAnimationFrame(animate);
            let tx=400, tz=400;
            if(isGameRunning && myId && playerMeshes[myId]) { tx = playerMeshes[myId].mesh.position.x; tz = playerMeshes[myId].mesh.position.z; }
            camera.position.lerp(new THREE.Vector3(tx, 300, tz+200), 0.05); camera.lookAt(tx, 0, tz);
            renderer.render(scene, camera);
        }
        animate();
    </script>
</body>
</html>`;