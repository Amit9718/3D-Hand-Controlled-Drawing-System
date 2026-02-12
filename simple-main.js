class SimpleHandDrawingSystem {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.videoElement = null;
        
        // Drawing state
        this.isDrawing = false;
        this.currentColor = 0x00ff00;
        this.drawings = [];
        this.currentLine = null;
        this.lastPoint = null;
        
        // Hand tracking simulation (using mouse for testing)
        this.isMouseMode = false;
        
        this.init();
    }
    
    async init() {
        try {
            this.setupScene();
            await this.setupCamera();
            this.setupEventListeners();
            this.hideLoading();
            this.updateStatus("System Ready - Use mouse to test, then enable camera");
        } catch (error) {
            console.error("Initialization error:", error);
            this.updateStatus("Error: " + error.message);
        }
    }
    
    setupScene() {
        // Create scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x000000);
        
        // Create camera
        this.camera = new THREE.PerspectiveCamera(
            75,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        this.camera.position.z = 5;
        
        // Create renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setClearColor(0x000000);
        document.getElementById('canvas-container').appendChild(this.renderer.domElement);
        
        // Add lights
        const ambientLight = new THREE.AmbientLight(0x404040, 2);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(1, 1, 1);
        this.scene.add(directionalLight);
        
        // Handle window resize
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
        
        this.animate();
    }
    
    async setupCamera() {
        this.videoElement = document.getElementById('webcam-feed');
        
        try {
            // Try to get camera access
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                } 
            });
            
            this.videoElement.srcObject = stream;
            this.videoElement.style.display = 'block';
            this.isMouseMode = false;
            
            // Wait for video to load
            await new Promise((resolve) => {
                this.videoElement.onloadedmetadata = () => resolve();
            });
            
            this.updateStatus("Camera connected - Show your hand");
            
        } catch (error) {
            console.warn("Camera not available, using mouse mode:", error);
            this.isMouseMode = true;
            this.updateStatus("Camera unavailable - Using mouse mode for testing");
        }
    }
    
    setupEventListeners() {
        // Mouse events for testing
        this.renderer.domElement.addEventListener('mousedown', (event) => {
            if (this.isMouseMode) {
                this.startDrawingMouse(event);
            }
        });
        
        this.renderer.domElement.addEventListener('mousemove', (event) => {
            if (this.isMouseMode && this.isDrawing) {
                this.updateDrawingMouse(event);
            }
        });
        
        this.renderer.domElement.addEventListener('mouseup', () => {
            if (this.isMouseMode) {
                this.stopDrawing();
            }
        });
        
        // Touch events for mobile
        this.renderer.domElement.addEventListener('touchstart', (event) => {
            event.preventDefault();
            if (this.isMouseMode) {
                this.startDrawingMouse(event.touches[0]);
            }
        });
        
        this.renderer.domElement.addEventListener('touchmove', (event) => {
            event.preventDefault();
            if (this.isMouseMode && this.isDrawing) {
                this.updateDrawingMouse(event.touches[0]);
            }
        });
        
        this.renderer.domElement.addEventListener('touchend', (event) => {
            event.preventDefault();
            if (this.isMouseMode) {
                this.stopDrawing();
            }
        });
        
        // Control buttons
        document.getElementById('draw-btn').addEventListener('click', () => {
            this.setMode('draw');
        });
        
        document.getElementById('clear-btn').addEventListener('click', () => {
            this.clearCanvas();
        });
        
        document.getElementById('color-btn').addEventListener('click', () => {
            this.changeColor();
        });
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (event) => {
            switch(event.key.toLowerCase()) {
                case 'c':
                    this.clearCanvas();
                    break;
                case ' ':
                    event.preventDefault();
                    this.changeColor();
                    break;
                case 'm':
                    this.toggleMouseMode();
                    break;
            }
        });
    }
    
    startDrawingMouse(event) {
        this.isDrawing = true;
        this.currentLine = new THREE.Group();
        
        const mousePos = this.getMousePosition(event);
        const worldPos = this.screenToWorld(mousePos.x, mousePos.y);
        this.lastPoint = worldPos.clone();
        
        // Show visual indicator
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
                    linewidth: 3
                });
                
                const line = new THREE.Line(lineGeometry, lineMaterial);
                this.currentLine.add(line);
                this.scene.add(this.currentLine);
                
                this.lastPoint = currentPos.clone();
            }
        } else {
            this.lastPoint = currentPos.clone();
        }
    }
    
    getMousePosition(event) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        return {
            x: ((event.clientX - rect.left) / rect.width) * window.innerWidth,
            y: ((event.clientY - rect.top) / rect.height) * window.innerHeight
        };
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
    
    stopDrawing() {
        if (this.isDrawing) {
            this.isDrawing = false;
            if (this.currentLine) {
                this.drawings.push(this.currentLine);
            }
            this.currentLine = null;
            this.lastPoint = null;
            
            // Hide visual indicator
            document.getElementById('drawing-indicator').classList.remove('drawing');
            this.updateStatus(this.isMouseMode ? "Mouse mode ready" : "Hand tracking ready");
        }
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
    
    toggleMouseMode() {
        this.isMouseMode = !this.isMouseMode;
        if (this.isMouseMode) {
            this.updateStatus("Mouse mode enabled - Click and drag to draw");
        } else {
            this.updateStatus("Hand tracking mode - Show your hand to camera");
        }
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        // Gentle camera movement
        if (this.camera) {
            this.camera.position.x = Math.sin(Date.now() * 0.0001) * 0.3;
            this.camera.lookAt(0, 0, 0);
        }
        
        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }
    
    hideLoading() {
        document.getElementById('loading').classList.add('hidden');
    }
    
    updateStatus(message) {
        document.getElementById('status').textContent = message;
    }
}

// Initialize when page loads
window.addEventListener('DOMContentLoaded', () => {
    new SimpleHandDrawingSystem();
});