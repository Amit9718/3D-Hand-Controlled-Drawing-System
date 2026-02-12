class HandDrawingSystem {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.hands = null;
        this.videoElement = null;
        
        // CLEAN STATE - ALL FALSE
        this.isDrawing = false;
        this.isErasing = false;
        this.currentColor = 0x00ff00;
        this.lineWidth = 6;
        this.drawings = [];
        this.currentLine = null;
        this.lastPoint = null;
        this.handDetected = false;
        
        // Hand tracking
        this.indexFingerTip = null;
        this.lastTimestamp = null;
        
        // Smoothing - improved for stability
        this.positionHistory = [];
        this.maxHistory = 3;
        
        // Hand detection stability
        this.handLostFrames = 0;
        this.maxLostFrames = 5;
        this.handFoundFrames = 0;
        this.minFoundFrames = 3;
        
        // System state
        this.isInitialized = false;
        this.isLoading = true;
        this.pointerActive = false;
        this.loadingInterval = null;
        
        // Mode state
        this.drawMode = true;
        this.eraseMode = false;
        
        this.init();
    }
    
    async init() {
        try {
            this.animateLoading();
            this.setupScene();
            await this.setupHandTracking();
            this.setupEventListeners();
            this.isInitialized = true;
            this.updateStatus("Camera Ready - Show hand to start");
        } catch (error) {
            console.error("Error:", error);
            this.updateStatus("Error: " + error.message);
            this.hideLoading();
        }
    }
    
    setupScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);
        
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.camera.position.z = 5;
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x000000);
        document.getElementById('canvas-container').appendChild(this.renderer.domElement);
        
        const light = new THREE.AmbientLight(0x404040, 2);
        this.scene.add(light);
        
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
        
        this.initializePointer();
        this.animate();
    }
    
    initializePointer() {
        const indicator = document.getElementById('drawing-indicator');
        if (indicator) {
            indicator.style.opacity = '0';
            indicator.style.visibility = 'hidden';
            indicator.style.width = '30px';
            indicator.style.height = '30px';
            indicator.style.transition = 'none';
        }
    }
    
    showPointer() {
        const indicator = document.getElementById('drawing-indicator');
        if (indicator && !this.pointerActive) {
            this.pointerActive = true;
            indicator.style.visibility = 'visible';
            indicator.style.opacity = '0.9';
        }
    }
    
    hidePointer() {
        const indicator = document.getElementById('drawing-indicator');
        if (indicator && this.pointerActive) {
            this.pointerActive = false;
            indicator.style.opacity = '0';
            indicator.style.visibility = 'hidden';
        }
    }
    
    async setupHandTracking() {
        try {
            this.videoElement = document.getElementById('webcam-feed');
            
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { width: 640, height: 480, facingMode: 'user' } // SMALLER resolution for speed
            });
            
            this.videoElement.srcObject = stream;
            this.videoElement.style.display = 'block';
            
            // Hide loading when video starts
            await new Promise((resolve) => {
                const checkVideo = () => {
                    if (this.videoElement.readyState >= 3) {
                        this.hideLoading();
                        resolve();
                    } else {
                        setTimeout(checkVideo, 50);
                    }
                };
                checkVideo();
            });
            
            this.hands = new Hands({
                locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
            });
            
            this.hands.setOptions({
                maxNumHands: 1,
                modelComplexity: 1,
                minDetectionConfidence: 0.6,
                minTrackingConfidence: 0.6,
                selfieMode: true
            });
            
            this.hands.onResults((results) => {
                this.processHandResults(results);
            });
            
            this.startFastProcessing();
            
        } catch (error) {
            console.error('Setup error:', error);
            this.updateStatus('Camera error: ' + error.message);
        }
    }
    
    startFastProcessing() {
        const process = async () => {
            if (this.videoElement && this.videoElement.readyState === 4) {
                try {
                    await this.hands.send({ image: this.videoElement });
                } catch (error) {
                    console.warn("Processing error:", error);
                }
            }
            setTimeout(process, 33);
        };
        process();
    }
    
    processHandResults(results) {
        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];
            const confidence = results.multiHandedness[0].score;
            
            // Good confidence check for stable detection
            if (confidence < 0.4) {
                this.handLostFrames++;
                if (this.handLostFrames > this.maxLostFrames) {
                    this.noHandDetected();
                }
                return;
            }
            
            // Reset lost frames counter
            this.handLostFrames = 0;
            this.indexFingerTip = landmarks[8];
            
            // Hand detected - need consistent frames before activating
            if (!this.handDetected) {
                this.handFoundFrames++;
                if (this.handFoundFrames >= this.minFoundFrames) {
                    this.handDetected = true;
                    this.handFoundFrames = 0;
                    this.showPointer();
                    
                    if (this.drawMode) {
                        this.isDrawing = true;
                        this.updateStatus("Drawing Active");
                    } else if (this.eraseMode) {
                        this.isErasing = true;
                        this.updateStatus("Erasing Active");
                    }
                }
            } else {
                // Update pointer position smoothly
                this.updatePointer();
                
                // Update drawing/erasing
                if (this.isDrawing || this.isErasing) {
                    this.updateDrawing();
                }
            }
            
        } else {
            this.handLostFrames++;
            if (this.handLostFrames > this.maxLostFrames) {
                this.noHandDetected();
            }
        }
    }
    
    noHandDetected() {
        if (this.handDetected) {
            this.stopDrawing();
            this.handDetected = false;
            this.isDrawing = false;
            this.isErasing = false;
            this.hidePointer();
            this.positionHistory = [];
            this.handFoundFrames = 0;
            this.updateStatus("Show hand to start");
        }
        
        this.indexFingerTip = null;
        this.lastPoint = null;
        this.lastTimestamp = null;
    }
    
    updatePointer() {
        const indicator = document.getElementById('drawing-indicator');
        if (!indicator || !this.indexFingerTip || !this.handDetected) return;
        
        const pos = {
            x: this.indexFingerTip.x * window.innerWidth,
            y: this.indexFingerTip.y * window.innerHeight
        };
        
        // Add to history for smoothing
        this.positionHistory.push(pos);
        if (this.positionHistory.length > this.maxHistory) {
            this.positionHistory.shift();
        }
        
        // Weighted average for smooth movement
        let avgX = 0, avgY = 0, totalWeight = 0;
        this.positionHistory.forEach((p, i) => {
            const weight = i + 1;
            avgX += p.x * weight;
            avgY += p.y * weight;
            totalWeight += weight;
        });
        
        avgX /= totalWeight;
        avgY /= totalWeight;
        
        // Smooth position update
        indicator.style.left = (avgX - 15) + 'px';
        indicator.style.top = (avgY - 15) + 'px';
        
        // Update color based on mode
        if (this.eraseMode) {
            indicator.style.backgroundColor = '#ff0000';
            indicator.style.boxShadow = '0 0 20px #ff0000';
        } else {
            const colorHex = this.currentColor.toString(16).padStart(6, '0');
            indicator.style.backgroundColor = `#${colorHex}`;
            indicator.style.boxShadow = `0 0 20px #${colorHex}`;
        }
    }
    
    updateDrawing() {
        if ((!this.isDrawing && !this.isErasing) || !this.indexFingerTip || !this.handDetected) return;
        
        const currentPos = this.screenToWorld(
            this.indexFingerTip.x * window.innerWidth,
            this.indexFingerTip.y * window.innerHeight
        );
        
        const time = Date.now();
        
        if (!this.currentLine && !this.isErasing) {
            this.currentLine = new THREE.Group();
            if (this.scene) {
                this.scene.add(this.currentLine);
            }
        }
        
        if (this.lastPoint) {
            const dist = this.lastPoint.distanceTo(currentPos);
            const timeDiff = time - this.lastTimestamp;
            
            const MIN_DIST = 0.01;
            const MIN_TIME = 40;
            
            if (dist > MIN_DIST || timeDiff > MIN_TIME) {
                if (this.isErasing) {
                    this.erase(currentPos, 0.3);
                } else {
                    this.drawLine(this.lastPoint, currentPos);
                }
                
                this.lastPoint = currentPos.clone();
                this.lastTimestamp = time;
            }
        } else {
            this.lastPoint = currentPos.clone();
            this.lastTimestamp = time;
        }
    }
    
    drawLine(start, end) {
        const geom = new THREE.BufferGeometry().setFromPoints([start, end]);
        const mat = new THREE.LineBasicMaterial({
            color: this.currentColor,
            linewidth: this.lineWidth
        });
        
        const line = new THREE.Line(geom, mat);
        if (this.currentLine && this.scene) {
            this.currentLine.add(line);
            this.scene.add(this.currentLine);
        }
    }
    
    erase(pos, radius) {
        let erasedSomething = false;
        
        // Check current line being drawn
        if (this.currentLine && this.currentLine.children.length > 0) {
            const children = [...this.currentLine.children];
            for (let j = children.length - 1; j >= 0; j--) {
                const line = children[j];
                if (this.isLineNearPoint(line, pos, radius)) {
                    this.currentLine.remove(line);
                    line.geometry.dispose();
                    line.material.dispose();
                    erasedSomething = true;
                }
            }
        }
        
        // Check all saved drawings
        for (let i = this.drawings.length - 1; i >= 0; i--) {
            const drawing = this.drawings[i];
            const children = [...drawing.children];
            
            for (let j = children.length - 1; j >= 0; j--) {
                const line = children[j];
                if (this.isLineNearPoint(line, pos, radius)) {
                    drawing.remove(line);
                    line.geometry.dispose();
                    line.material.dispose();
                    erasedSomething = true;
                }
            }
            
            // Remove empty drawing groups
            if (drawing.children.length === 0) {
                this.scene.remove(drawing);
                this.drawings.splice(i, 1);
            }
        }
        
        return erasedSomething;
    }
    
    isLineNearPoint(line, pos, radius) {
        const geom = line.geometry;
        const positions = geom.attributes.position;
        
        if (!positions) return false;
        
        const verts = positions.array;
        for (let k = 0; k < verts.length; k += 3) {
            const x = verts[k];
            const y = verts[k + 1];
            const z = verts[k + 2];
            
            const dx = pos.x - x;
            const dy = pos.y - y;
            const dz = pos.z - z;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            
            if (dist < radius) {
                return true;
            }
        }
        
        return false;
    }
    
    stopDrawing() {
        if (this.isDrawing && this.currentLine && this.currentLine.children.length > 0) {
            this.drawings.push(this.currentLine);
        }
        this.currentLine = null;
        this.lastPoint = null;
        this.lastTimestamp = null;
    }
    
    screenToWorld(x, y) {
        const nx = ((x / window.innerWidth) * 2 - 1) * 1.2;
        const ny = (-(y / window.innerHeight) * 2 + 1) * 1.2;
        
        const vector = new THREE.Vector3(nx, ny, 0.5);
        vector.unproject(this.camera);
        
        const dir = vector.sub(this.camera.position).normalize();
        const distance = -this.camera.position.z / dir.z;
        return this.camera.position.clone().add(dir.multiplyScalar(distance));
    }
    
    setupEventListeners() {
        document.getElementById('draw-btn').addEventListener('click', () => this.setMode('draw'));
        document.getElementById('erase-btn').addEventListener('click', () => this.setMode('erase'));
        document.getElementById('clear-btn').addEventListener('click', () => this.clearCanvas());
        document.getElementById('color-btn').addEventListener('click', () => this.changeColor());
    }
    
    setMode(mode) {
        document.querySelectorAll('.control-btn').forEach(btn => btn.classList.remove('active'));
        
        if (mode === 'draw') {
            this.drawMode = true;
            this.eraseMode = false;
            document.getElementById('draw-btn').classList.add('active');
            
            // If hand is detected, switch to drawing immediately
            if (this.handDetected) {
                this.isDrawing = true;
                this.isErasing = false;
                this.updateStatus("Drawing Active");
            }
        } else if (mode === 'erase') {
            this.drawMode = false;
            this.eraseMode = true;
            document.getElementById('erase-btn').classList.add('active');
            
            // If hand is detected, switch to erasing immediately
            if (this.handDetected) {
                this.isDrawing = false;
                this.isErasing = true;
                this.updateStatus("Erasing Active");
            }
        }
    }
    
    clearCanvas() {
        this.drawings.forEach(drawing => this.scene.remove(drawing));
        this.drawings = [];
        if (this.currentLine) {
            this.scene.remove(this.currentLine);
            this.currentLine = null;
        }
    }
    
    changeColor() {
        const colors = [0x00ff00, 0xff0000, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff];
        const currentIndex = colors.indexOf(this.currentColor);
        this.currentColor = colors[(currentIndex + 1) % colors.length];
        
        const indicator = document.getElementById('drawing-indicator');
        if (indicator && this.pointerActive) {
            indicator.style.backgroundColor = `#${this.currentColor.toString(16).padStart(6, '0')}`;
            indicator.style.boxShadow = `0 0 20px #${this.currentColor.toString(16).padStart(6, '0')}`;
        }
    }
    
    animateLoading() {
        const dots = document.getElementById('loading-dots');
        if (!dots) return;
        
        let count = 0;
        this.loadingInterval = setInterval(() => {
            count = (count + 1) % 4;
            dots.textContent = '.'.repeat(count);
        }, 300);  // FASTER animation
    }
    
    hideLoading() {
        const loading = document.getElementById('loading');
        if (loading) {
            loading.classList.add('hidden');
        }
        
        if (this.loadingInterval) {
            clearInterval(this.loadingInterval);
            this.loadingInterval = null;
        }
        
        this.isLoading = false;
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }
    
    updateStatus(message) {
        document.getElementById('status').textContent = message;
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new HandDrawingSystem();
});