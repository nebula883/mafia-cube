/* ==========================================================================
   MAFIA CUBE: CORE ROLE MECHANICS & CONTROLS
   Handles: Movement (Walk/Run), Camera Bob, Impostor (Kill/Vent), Sheriff
   ========================================================================== */

const RoleSystem = {
    // Input State
    keys: { w: false, a: false, s: false, d: false, shift: false },
    bobTimer: 0,
    isVenting: false,
    killTimer: 0,

    // --- INITIALIZATION ---
    init: function () {
        // Listen for Inputs
        window.addEventListener('keydown', e => this.onKey(e, true));
        window.addEventListener('keyup', e => this.onKey(e, false));
        document.addEventListener('mousemove', e => this.onLook(e));
        console.log("Role System Initialized");
    },

    // --- INPUT HANDLERS ---
    onKey: function (e, down) {
        const k = e.code;
        // Movement
        if (k === 'KeyW') this.keys.w = down;
        if (k === 'KeyA') this.keys.a = down;
        if (k === 'KeyS') this.keys.s = down;
        if (k === 'KeyD') this.keys.d = down;
        if (k === 'ShiftLeft') this.keys.shift = down;

        // Actions (Trigger on Press)
        if (down) {
            if (k === 'KeyF') this.tryKill();
            if (k === 'KeyQ') this.tryShoot(); // Sheriff
            if (k === 'KeyE') this.interact(); // Vent or Button
        }
    },

    onLook: function (e) {
        // Only look around if game is active, not venting, and mouse is locked
        if (State.mode === 'GAME' && !this.isVenting && !State.isDead && document.pointerLockElement) {
            // Rotate Body (Y-Axis)
            State.localPlayer.mesh.rotation.y -= e.movementX * 0.002;

            // Rotate Head (X-Axis / Pitch)
            State.localPlayer.head.rotation.x -= e.movementY * 0.002;

            // Clamp Head Pitch (Don't break neck)
            const pitch = State.localPlayer.head.rotation.x;
            State.localPlayer.head.rotation.x = Math.max(-1.5, Math.min(1.5, pitch));
        }
    },

    // --- MAIN LOOP (Call this from your Engine Animate Loop) ---
    update: function (dt) {
        if (!State.localPlayer || this.isVenting || State.isDead) return;

        // 1. CALCULATE MOVEMENT VECTORS
        const speed = this.keys.shift ? 15.0 : 8.0; // Run vs Walk Speed
        const mesh = State.localPlayer.mesh;

        // Get Forward/Right relative to player rotation
        const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(mesh.quaternion);
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(mesh.quaternion);

        const moveDir = new THREE.Vector3();
        if (this.keys.w) moveDir.add(fwd);
        if (this.keys.s) moveDir.add(fwd.negate());
        if (this.keys.a) moveDir.add(right.negate());
        if (this.keys.d) moveDir.add(right);

        // 2. APPLY MOVEMENT
        if (moveDir.lengthSq() > 0) {
            moveDir.normalize().multiplyScalar(speed * dt);

            // Basic Wall Collision Check
            const nextPos = mesh.position.clone().add(moveDir);
            if (!this.checkWallCollision(nextPos)) {
                mesh.position.add(moveDir);

                // 3. SMOOTH CAMERA BOB (Sine Wave)
                this.bobTimer += (this.keys.shift ? 15 : 10) * dt;
                // We apply bob to the camera offset in Engine, not directly here if Engine is driving camera
                // But for now let's just update a "bobOffset" in State if we want, or hack it.
                // Actually, if Engine.js is lerping camera position, modifying it here might be overridden.
                // Let's store bob value in State for Engine to use.
                State.bobOffset = Math.sin(this.bobTimer) * 0.15;
            }
        } else {
            // Reset Bob when stopped
            this.bobTimer = 0;
            State.bobOffset = THREE.MathUtils.lerp(State.bobOffset || 0, 0, 0.1);
        }

        // 4. UI CONTEXT
        this.updateUIContext();
    },

    checkWallCollision: function (pos) {
        // Iterate walls stored in Engine
        for (let w of Engine.walls) {
            const box = new THREE.Box3().setFromObject(w);
            // Simple point check (Can be improved with Box3 intersection)
            if (box.containsPoint(pos)) return true;
        }
        return false;
    },

    updateUIContext: function () {
        const dist = State.localPlayer.mesh.position.distanceTo(new THREE.Vector3(0, 0, 0)); // Distance to Meeting Button
        const btnUse = document.getElementById('btn-use');

        // Show "USE" button if near center table OR near a vent (if Impostor)
        let nearVent = false;
        if (State.role === 'IMPOSTOR') {
            // Check distance to any vent
            for (let v of Engine.vents) {
                if (State.localPlayer.mesh.position.distanceTo(v.position) < 3) nearVent = true;
            }
        }

        if (dist < 3 || nearVent) btnUse.classList.remove('hidden');
        else btnUse.classList.add('hidden');
    },

    // --- ABILITIES & INTERACTION ---

    interact: function () {
        const dist = State.localPlayer.mesh.position.distanceTo(new THREE.Vector3(0, 0, 0));

        if (dist < 3) {
            // Call Meeting
            if (State.isHost) { Game.startMeeting(); Net.broadcast({ t: 'meeting' }); }
            else Net.hostConn.send({ t: 'action', act: 'meeting' });
        } else if (State.role === 'IMPOSTOR') {
            // Vent
            this.toggleVent();
        }
    },

    toggleVent: function () {
        if (State.role !== 'IMPOSTOR') return;

        this.isVenting = !this.isVenting;
        State.localPlayer.mesh.visible = !this.isVenting; // Hide body

        if (this.isVenting) {
            document.exitPointerLock(); // Unlock mouse to click vents
            // Camera moves up in Engine loop
        } else {
            document.body.requestPointerLock();
            // Camera resets in Engine loop
        }
    },

    tryKill: function () {
        if (State.role !== 'IMPOSTOR' || this.killTimer > 0) return;

        const targetId = this.findTargetInFront();
        if (targetId) {
            // Send Action
            if (State.isHost) {
                Game.handleAction(State.id, { act: 'kill', target: targetId });
                Net.broadcast({ t: 'action', act: 'kill', target: targetId });
            } else {
                Net.hostConn.send({ t: 'action', act: 'kill', target: targetId });
            }
            this.triggerCooldown();
        }
    },

    tryShoot: function () {
        if (State.role !== 'SHERIFF') return;

        const targetId = this.findTargetInFront();
        if (targetId) {
            // Sheriff Logic handled by Host
            // We just send "I shot X"
            if (State.isHost) {
                // Host logic: Check if target is Impostor
                // If not, kill self AND target
                // (Simplified here, Host game logic handles the 'who dies')
                Game.handleAction(State.id, { act: 'shoot', target: targetId });
            } else {
                Net.hostConn.send({ t: 'action', act: 'shoot', target: targetId });
            }
        }
    },

    findTargetInFront: function () {
        let closeId = null;
        let minDist = 4.0; // Kill Distance

        for (let id in Engine.actors) {
            if (id !== State.id && !State.players[id].dead) {
                const dist = Engine.actors[id].mesh.position.distanceTo(State.localPlayer.mesh.position);
                if (dist < minDist) {
                    minDist = dist;
                    closeId = id;
                }
            }
        }
        return closeId;
    },

    triggerCooldown: function () {
        this.killTimer = 10;
        const overlay = document.getElementById('kill-cd');
        overlay.classList.remove('hidden');

        const interval = setInterval(() => {
            this.killTimer--;
            overlay.innerText = this.killTimer;
            if (this.killTimer <= 0) {
                clearInterval(interval);
                overlay.classList.add('hidden');
            }
        }, 1000);
    }
};

// Initialize listeners immediately upon load
RoleSystem.init();