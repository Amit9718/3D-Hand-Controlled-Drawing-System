// Enhanced version with better error handling
class EnhancedHandDrawingSystem {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.hands = null;
        this.cameraUtils = null;
        this.videoElement = null;
        
        // Drawing state
        this.isDrawing = false;
        this.currentColor = 0x00ff00;
        this.lineWidth = 3;
        this.drawings = [];
        this.currentLine = null;
        this.lastPoint = null;
        this.lastTimestamp = null;
        
        // Hand tracking data
        this.indexFingerTip = null;
        this.thumbTip = null;
        this.palmCenter = null;
        this.middleFingerTip = null;
        
        // System state
        this.isInitialized = false;
        this.isLoading = true;
        this.isHandTrackingActive = false;
        
        this.init();
    }
    
    async init() {
        try {
            this.animateLoading();
            this.setupScene();
            await this.setupHandTracking();
            this.setupEventListeners();
            this.hideLoading();
            this.isInitialized = true;
            this.updateStatus("System Ready - Show your hand to camera");
        } catch (error) {
            console.error("Initialization failed:", error);
            this.updateStatus("Error: " + error.message);
            // Fallback to mouse mode
            this.setupMouseFallback();
        }
    }
    
    setupScene() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);
        
        this.camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.z = 5;
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x000000);
        document.getElementById('canvas-container').appendChild(this.renderer.domElement);
        
        const ambientLight = new THREE.AmbientLight(0x404040, 2);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(1, 1, 1);
        this.scene.add(directionalLight);
        
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
        
        this.animate();
    }
    
    async setupHandTracking() {
        try {
            this.videoElement = document.getElementById('webcam-feed');
            
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                } 
            });
            
            this.videoElement.srcObject = stream;
            this.videoElement.style.display = 'block';
            
            await new Promise((resolve) => {
                this.videoElement.onloadedmetadata = () => resolve();
            });
            
            // Try to load MediaPipe Hands
            if (typeof Hands !== 'undefined') {
                this.hands = new Hands({
                    locateFile: (file) => {
                        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
                    }
                });
                
                this.hands.setOptions({
                    maxNumHands: 1,
                    modelComplexity: 1,
                    minDetectionConfidence: 0.7,
                    minTrackingConfidence: 0.7
                });
                
                this.hands.onResults((results) => {
                    this.onHandResults(results);
                });
                
                this.cameraUtils = new CameraUtils({
                    onFrame: async () => {
                        if (this.videoElement && this.videoElement.readyState === 4) {
                            try {
                                await this.hands.send({ image: this.videoElement });
                            } catch (error) {
                                console.warn('Frame processing error:', error);
                            }
                        }
                    },
                    width: 1280,
                    height: 720
                });
                
                this.cameraUtils.start();
                this.isHandTrackingActive = true;
                this.updateStatus("Hand tracking active - Pinch to draw");
            } else {
                throw new Error("MediaPipe Hands library not loaded");
            }
            
        } catch (error) {
            console.error('Hand tracking setup failed:', error);
            throw error;
        }
    }
    
    setupMouseFallback() {
        this.updateStatus("Using mouse mode - Click and drag to draw");
        
        this.renderer.domElement.addEventListener('mousedown', (event) => {
            this.startDrawingMouse(event);
        });
        
        this.renderer.domElement.addEventListener('mousemove', (event) => {
            if (this.isDrawing) {
                this.updateDrawingMouse(event);
            }
        });
        
        this.renderer.domElement.addEventListener('mouseup', () => {
            this.stopDrawing();
        });
    }
    
    onHandResults(results) {
        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];
            const handedness = results.multiHandedness[0];
            
            this.indexFingerTip = landmarks[8];
            this.thumbTip = landmarks[4];
            this.palmCenter = landmarks[0];
            this.middleFingerTip = landmarks[12];
            
            const pinchDistance = this.calculateDistance(this.indexFingerTip, this.thumbTip);
            const confidence = handedness.score;
            
            // Hysteresis for better pinch detection
            const PINCH_THRESHOLD = 0.04;
            const RELEASE_THRESHOLD = 0.06;
            
            if (pinchDistance < PINCH_THRESHOLD && !this.isDrawing) {
                this.startDrawing();
            } else if (pinchDistance > RELEASE_THRESHOLD && this.isDrawing) {
                this.stopDrawing();
            }
            
            if (this.isDrawing) {
                this.updateDrawing();
            }
            
            this.updateStatus(`Hand detected (${(confidence * 100).toFixed(1)}%) - Pinch distance: ${pinchDistance.toFixed(3)}`);
        } else {
            this.indexFingerTip = null;
            this.thumbTip = null;
            this.palmCenter = null;
            this.middleFingerTip = null;
            
            if (this.isDrawing) {
                this.stopDrawing();
            }
            
            this.updateStatus("No hand detected - Show hand to camera");
        }
    }
    
    calculateDistance(point1, point2) {
        const dx = point1.x - point2.x;
        const dy = point1.y - point2.y;
        const dz = point1.z - point2.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    
    startDrawing() {
        this.isDrawing = true;
        this.currentLine = new THREE.Group();
        
        if (this.indexFingerTip) {
            const worldPos = this.screenToWorld(
                this.indexFingerTip.x * window.innerWidth,
                this.indexFingerTip.y * window.innerHeight
            );
            this.lastPoint = worldPos.clone();
            this.lastTimestamp = Date.now();
        }
        
        document.getElementById('drawing-indicator').classList.add('drawing');
        this.updateStatus("Drawing...");
    }
    
    updateDrawing() {
        if (!this.isDrawing || !this.indexFingerTip) return;
        
        const currentPos = this.screenToWorld(
            this.indexFingerTip.x * window.innerWidth,
            this.indexFingerTip.y * window.innerHeight
        );
        
        const currentTime = Date.now();
        
        if (this.lastPoint) {
            const distance = this.lastPoint.distanceTo(currentPos);
            const timeDiff = currentTime - this.lastTimestamp;
            
            const MIN_DISTANCE = 0.01;
            const MIN_TIME = 16;
            
            if (distance > MIN_DISTANCE || timeDiff > MIN_TIME) {
                const lineGeometry = new THREE.BufferGeometry().setFromPoints([
                    this.lastPoint,
                    currentPos
                ]);
                
                const lineMaterial = new THREE.LineBasicMaterial({
                    color: this.currentColor,
                    linewidth: this.lineWidth
                });
                
                const line = new THREE.Line(lineGeometry, lineMaterial);
                this.currentLine.add(line);
                this.scene.add(this.currentLine);
                
                this.lastPoint = currentPos.clone();
                this.lastTimestamp = currentTime;
            }
        } else {
            this.lastPoint = currentPos.clone();
            this.lastTimestamp = currentTime;
        }
    }
    
    // Mouse fallback methods
    startDrawingMouse(event) {
        this.isDrawing = true;
        this.currentLine = new THREE.Group();
        
        const mousePos = this.getMousePosition(event);
        const worldPos = this.screenToWorld(mousePos.x, mousePos.y);
        this.lastPoint = worldPos.clone();
        this.lastTimestamp = Date.now();
        
        document.getElementById('drawing-indicator').classList.add('drawing');
        this.updateStatus("Drawing with mouse...");
    }
    
    updateDrawingMouse(event) {
        if (!this.isDrawing) return;
        
        const mousePos = this.getMousePosition(event);
        const currentPos = this.screenToWorld(mousePos.x, mousePos.y);
        
        if (this.lastPoint) {
            const distance = this.lastPoint.distanceTo(currentPos);
            if (distance > 0.01) {
                const lineGeometry = new THREE.BufferGeometry().setFromPoints([
                    this.lastPoint,
                    currentPos
                ]);
                
                const lineMaterial = new THREE.LineBasicMaterial({
                    color: this.currentColor,
                    linewidth: this.lineWidth
                });
                
                const line = new THREE.Line(lineGeometry, lineMaterial);
                this.currentLine.add(line);
                this.scene.add(this.currentLine);
                
                this.lastPoint = currentPos.clone();
                this.lastTimestamp = Date.now();
            }
        } else {
            this.lastPoint = currentPos.clone();
            this.lastTimestamp = Date.now();
        }
    }
    
    getMousePosition(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        return {
            x: ((event.clientX - rect.left) / rect.width) * window.innerWidth,
            y: ((event.clientY - rect.top) / rect.height) * window.innerHeight
        };
    }
    
    stopDrawing() {
        if (this.isDrawing) {
            this.isDrawing = false;
            if (this.currentLine) {
                this.drawings.push(this.currentLine);
            }
            this.currentLine = null;
            this.lastPoint = null;
            this.lastTimestamp = null;
            
            document.getElementById('drawing-indicator').classList.remove('drawing');
            
            if (this.isHandTrackingActive) {
                this.updateStatus("Hand tracking ready");
            } else {
                this.updateStatus("Mouse mode ready");
            }
        }
    }
    
    screenToWorld(screenX, screenY) {
        const x = (screenX / window.innerWidth) * 2 - 1;
        const y = -(screenY / window.innerHeight) * 2 + 1;
        
        const vector = new THREE.Vector3(x, y, 0.5);
        vector.unproject(this.camera);
        
        const dir = vector.sub(this.camera.position).normalize();
        const distance = -this.camera.position.z / dir.z;
        const pos = this.camera.position.clone().add(dir.multiplyScalar(distance));
        
        return pos;
    }
    
    setupEventListeners() {
        document.getElementById('draw-btn').addEventListener('click', () => {
            this.setMode('draw');
        });
        
        document.getElementById('clear-btn').addEventListener('click', () => {
            this.clearCanvas();
        });
        
        document.getElementById('color-btn').addEventListener('click', () => {
            this.changeColor();
        });
        
        document.addEventListener('keydown', (event) => {
            switch(event.key.toLowerCase()) {
                case 'c':
                    this.clearCanvas();
                    break;
                case ' ':
                    event.preventDefault();
                    this.changeColor();
                    break;
            }
        });
    }
    
    setMode(mode) {
        document.querySelectorAll('.control-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        if (mode === 'draw') {
            document.getElementById('draw-btn').classList.add('active');
            this.updateStatus("Draw mode active");
        }
    }
    
    clearCanvas() {
        this.drawings.forEach(drawing => {
            this.scene.remove(drawing);
        });
        this.drawings = [];
        
        if (this.currentLine) {
            this.scene.remove(this.currentLine);
            this.currentLine = null;
        }
        
        this.updateStatus("Canvas cleared");
    }
    
    changeColor() {
        const colors = [
            0x00ff00, // Green
            0xff0000, // Red
            0x0000ff, // Blue
            0xffff00, // Yellow
            0xff00ff, // Magenta
            0x00ffff  // Cyan
        ];
        
        const currentIndex = colors.indexOf(this.currentColor);
        const nextIndex = (currentIndex + 1) % colors.length;
        this.currentColor = colors[nextIndex];
        
        this.updateStatus(`Color changed: ${this.colorToName(this.currentColor)}`);
    }
    
    colorToName(color) {
        const colorMap = {
            0x00ff00: 'Green',
            0xff0000: 'Red',
            0x0000ff: 'Blue',
            0xffff00: 'Yellow',
            0xff00ff: 'Magenta',
            0x00ffff: 'Cyan'
        };
        return colorMap[color] || 'Unknown';
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        if (this.camera) {
            this.camera.position.x = Math.sin(Date.now() * 0.0001) * 0.3;
            this.camera.lookAt(0, 0, 0);
        }
        
        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }
    
    animateLoading() {
        const dots = document.getElementById('loading-dots');
        let count = 0;
        
        const interval = setInterval(() => {
            count = (count + 1) % 4;
            dots.textContent = '.'.repeat(count);
        }, 500);
        
        setTimeout(() => {
            clearInterval(interval);
        }, 15000);
    }
    
    hideLoading() {
        document.getElementById('loading').classList.add('hidden');
        this.isLoading = false;
    }
    
    updateStatus(message) {
        document.getElementById('status').textContent = message;
    }
}

// Initialize the system
window.addEventListener('DOMContentLoaded', () => {
    new EnhancedHandDrawingSystem();
});