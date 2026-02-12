class HandTrackingDrawingSystem {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.videoElement = null;
        this.canvasOverlay = null;
        this.ctx = null;
        
        // Drawing state
        this.isDrawing = false;
        this.currentColor = 0x00ff00;
        this.lineWidth = 3;
        this.drawings = [];
        this.currentLine = null;
        this.lastPoint = null;
        this.lastTimestamp = null;
        
        // Hand tracking data
        this.handPosition = null;
        this.isHandDetected = false;
        this.palmPosition = null;
        this.fingerPositions = [];
        
        // System state
        this.isInitialized = false;
        this.isLoading = true;
        this.cameraStream = null;
        
        this.init();
    }
    
    async init() {
        try {
            this.animateLoading();
            this.setupScene();
            await this.setupCamera();
            this.setupHandTracking();
            this.setupEventListeners();
            this.hideLoading();
            this.isInitialized = true;
            this.updateStatus("System Ready - Show your hand to camera");
        } catch (error) {
            console.error("Initialization failed:", error);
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
        
        // Add lighting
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
            // Get camera access
            this.cameraStream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                    facingMode: 'user'
                } 
            });
            
            this.videoElement.srcObject = this.cameraStream;
            this.videoElement.style.display = 'block';
            
            // Wait for video to load
            await new Promise((resolve) => {
                this.videoElement.onloadedmetadata = () => resolve();
            });
            
            console.log("Camera initialized successfully");
            
        } catch (error) {
            console.error("Camera error:", error);
            throw new Error("Could not access camera: " + error.message);
        }
    }
    
    setupHandTracking() {
        // Create canvas overlay for hand detection visualization
        this.canvasOverlay = document.createElement('canvas');
        this.canvasOverlay.width = 640;
        this.canvasOverlay.height = 480;
        this.canvasOverlay.style.position = 'absolute';
        this.canvasOverlay.style.top = '10px';
        this.canvasOverlay.style.right = '10px';
        this.canvasOverlay.style.border = '2px solid #00ff00';
        this.canvasOverlay.style.borderRadius = '8px';
        this.canvasOverlay.style.display = 'none'; // Hidden by default
        document.getElementById('canvas-container').appendChild(this.canvasOverlay);
        
        // Optimize canvas for frequent read operations
        this.ctx = this.canvasOverlay.getContext('2d', { willReadFrequently: true });
        
        // Start hand tracking loop
        this.trackHands();
    }
    
    async trackHands() {
        if (!this.videoElement || this.videoElement.readyState !== 4) {
            requestAnimationFrame(() => this.trackHands());
            return;
        }
        
        try {
            // Draw current video frame to canvas
            this.ctx.drawImage(this.videoElement, 0, 0, 640, 480);
            
            // Get image data for processing (optimized with willReadFrequently)
            const imageData = this.ctx.getImageData(0, 0, 640, 480);
            const data = imageData.data;
            
            // Simple skin color detection (basic hand tracking)
            const handPoints = this.detectHandByColor(data, 640, 480);
            
            if (handPoints.length > 0) {
                // Find the highest (topmost) point as finger tip
                const fingerTip = this.findFingerTip(handPoints);
                this.handPosition = fingerTip;
                this.isHandDetected = true;
                
                // Draw detection visualization
                this.drawHandDetection(handPoints, fingerTip);
                
                // Handle drawing logic
                this.handleHandDrawing(fingerTip);
                
                this.updateStatus(`Hand detected at (${fingerTip.x}, ${fingerTip.y}) - Move to draw`);
            } else {
                this.isHandDetected = false;
                this.handPosition = null;
                
                if (this.isDrawing) {
                    this.stopDrawing();
                }
                
                this.updateStatus("No hand detected - Show your hand to camera");
            }
            
        } catch (error) {
            console.warn("Hand tracking frame error:", error);
        }
        
        // Continue tracking at 30fps for better performance
        setTimeout(() => {
            requestAnimationFrame(() => this.trackHands());
        }, 33); // ~30fps
    }
    
    detectHandByColor(data, width, height) {
        const handPoints = [];
        
        // Optimized skin color detection
        // Sample every 6th pixel for better performance
        for (let y = 0; y < height; y += 6) {
            for (let x = 0; x < width; x += 6) {
                const index = (y * width + x) * 4;
                const r = data[index];
                const g = data[index + 1];
                const b = data[index + 2];
                
                // Fast skin color check (approximate range)
                // This is a simplified but faster approach
                if (r > 90 && g > 60 && b > 40 && 
                    r < 250 && g < 210 && b < 190 &&
                    r > g && g > b && (r - b) > 20) {
                    
                    handPoints.push({ x, y });
                }
            }
        }
        
        return handPoints;
    }
    
    findFingerTip(handPoints) {
        if (handPoints.length === 0) return null;
        
        // Find the topmost point (likely finger tip)
        let highestPoint = handPoints[0];
        for (const point of handPoints) {
            if (point.y < highestPoint.y) {
                highestPoint = point;
            }
        }
        
        return highestPoint;
    }
    
    drawHandDetection(handPoints, fingerTip) {
        // Clear canvas
        this.ctx.clearRect(0, 0, 640, 480);
        
        // Draw video frame
        this.ctx.drawImage(this.videoElement, 0, 0, 640, 480);
        
        // Draw hand points
        this.ctx.fillStyle = 'rgba(0, 255, 0, 0.3)';
        handPoints.forEach(point => {
            this.ctx.beginPath();
            this.ctx.arc(point.x, point.y, 3, 0, 2 * Math.PI);
            this.ctx.fill();
        });
        
        // Draw finger tip
        if (fingerTip) {
            this.ctx.fillStyle = 'red';
            this.ctx.beginPath();
            this.ctx.arc(fingerTip.x, fingerTip.y, 8, 0, 2 * Math.PI);
            this.ctx.fill();
            
            // Draw crosshair
            this.ctx.strokeStyle = 'red';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.moveTo(fingerTip.x - 15, fingerTip.y);
            this.ctx.lineTo(fingerTip.x + 15, fingerTip.y);
            this.ctx.moveTo(fingerTip.x, fingerTip.y - 15);
            this.ctx.lineTo(fingerTip.x, fingerTip.y + 15);
            this.ctx.stroke();
        }
    }
    
    handleHandDrawing(fingerTip) {
        if (!fingerTip) return;
        
        // Convert to screen coordinates
        const screenX = (fingerTip.x / 640) * window.innerWidth;
        const screenY = (fingerTip.y / 480) * window.innerHeight;
        
        const currentPos = this.screenToWorld(screenX, screenY);
        
        // Always update drawing when hand is detected
        // This creates continuous drawing effect
        if (!this.isDrawing) {
            this.startDrawing(currentPos);
        }
        
        // Continuously update the drawing
        this.updateDrawing(currentPos);
    }
    
    startDrawing(position) {
        this.isDrawing = true;
        this.currentLine = new THREE.Group();
        this.lastPoint = position.clone();
        this.lastTimestamp = Date.now();
        
        // Add initial point to ensure smooth start
        const initialGeometry = new THREE.BufferGeometry().setFromPoints([
            position.clone(),
            position.clone()
        ]);
        
        const initialMaterial = new THREE.LineBasicMaterial({
            color: this.currentColor,
            linewidth: this.lineWidth
        });
        
        const initialLine = new THREE.Line(initialGeometry, initialMaterial);
        this.currentLine.add(initialLine);
        this.scene.add(this.currentLine);
        
        document.getElementById('drawing-indicator').classList.add('drawing');
        this.updateStatus("Drawing with hand...");
    }
    
    updateDrawing(position) {
        if (!this.isDrawing || !position || !this.lastPoint) return;
        
        const currentTime = Date.now();
        const distance = this.lastPoint.distanceTo(position);
        
        // More sensitive drawing thresholds for continuous drawing
        const MIN_DISTANCE = 0.005; // Much smaller threshold
        
        // Always draw if there's movement, ignore time threshold
        if (distance > MIN_DISTANCE) {
            const lineGeometry = new THREE.BufferGeometry().setFromPoints([
                this.lastPoint,
                position
            ]);
            
            const lineMaterial = new THREE.LineBasicMaterial({
                color: this.currentColor,
                linewidth: this.lineWidth
            });
            
            const line = new THREE.Line(lineGeometry, lineMaterial);
            this.currentLine.add(line);
            this.scene.add(this.currentLine);
            
            this.lastPoint = position.clone();
            this.lastTimestamp = currentTime;
        }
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
            this.updateStatus("Drawing stopped");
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
        // Control buttons
        document.getElementById('draw-btn').addEventListener('click', () => {
            this.setMode('draw');
        });
        
        document.getElementById('erase-btn').addEventListener('click', () => {
            this.setMode('erase');
        });
        
        document.getElementById('clear-btn').addEventListener('click', () => {
            this.clearCanvas();
        });
        
        document.getElementById('color-btn').addEventListener('click', () => {
            this.changeColor();
        });
        
        // Toggle detection visualization
        document.getElementById('webcam-feed').addEventListener('click', () => {
            this.toggleDetectionView();
        });
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (event) => {
            switch(event.key.toLowerCase()) {
                case 'd':
                    this.setMode('draw');
                    break;
                case 'e':
                    this.setMode('erase');
                    break;
                case 'c':
                    this.clearCanvas();
                    break;
                case ' ':
                    event.preventDefault();
                    this.changeColor();
                    break;
                case 'v':
                    this.toggleDetectionView();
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
            this.updateStatus("Draw mode - Move hand to draw");
        } else if (mode === 'erase') {
            document.getElementById('erase-btn').classList.add('active');
            this.updateStatus("Erase mode - Move hand to erase");
            // TODO: Implement erasing functionality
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
    
    toggleDetectionView() {
        if (this.canvasOverlay.style.display === 'none') {
            this.canvasOverlay.style.display = 'block';
            this.updateStatus("Detection view enabled");
        } else {
            this.canvasOverlay.style.display = 'none';
            this.updateStatus("Detection view disabled");
        }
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
        }, 10000);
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
    console.log("Initializing Hand Tracking Drawing System...");
    new HandTrackingDrawingSystem();
});