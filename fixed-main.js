
class HandDrawingSystem {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.hands = null;
        this.cameraUtils = null;
        this.videoElement = null;
        
        // Drawing state
        this.isDrawing = true;  // Start drawing mode by default
        this.isErasing = false;
        this.eraseButton = null;  // Reference to erase button
        this.currentColor = 0x00ff00;
        this.lineWidth = 6;  // Thick line width
        this.drawings = [];
        this.currentLine = null;
        this.lastPoint = null;
        
        // Hand tracking data
        this.indexFingerTip = null;
        this.thumbTip = null;
        this.palmCenter = null;
        this.middleFingerTip = null;
        this.lastTimestamp = null;
        
        // Position smoothing
        this.positionHistory = [];
        this.maxHistory = 10;  // More history for better smoothing
        
        // System state
        this.isInitialized = false;
        this.isLoading = true;
        
        this.init();
    }
    
    async init() {
        try {
            // Animate loading dots
            this.animateLoading();
            
            // Setup Three.js
            this.setupScene();
            
            // Setup hand tracking
            await this.setupHandTracking();
            
            // Setup event listeners
            this.setupEventListeners();
            
            // Hide loading screen
            this.hideLoading();
            
            this.isInitialized = true;
            this.updateStatus("System Ready - Show your hand to camera");
            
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
        
        // Add ambient light
        const ambientLight = new THREE.AmbientLight(0x404040, 2);
        this.scene.add(ambientLight);
        
        // Add directional light
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(1, 1, 1);
        this.scene.add(directionalLight);
        
        // Handle window resize
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
        
        // Start animation loop
        this.animate();
    }
    
    async setupHandTracking() {
        try {
            // Get video element
            this.videoElement = document.getElementById('webcam-feed');
            
            // Request camera access
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: 'user'
                } 
            });
            
            this.videoElement.srcObject = stream;
            this.videoElement.style.display = 'block';
            
            // Wait for video to load
            await new Promise((resolve) => {
                this.videoElement.onloadedmetadata = () => resolve();
            });
            
            // Initialize MediaPipe Hands
            this.hands = new Hands({
                locateFile: (file) => {
                    return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
                }
            });
            
            this.hands.setOptions({
                maxNumHands: 1,
                modelComplexity: 0,  // Lower complexity for faster processing
                minDetectionConfidence: 0.1,  // Very low for maximum reliability
                minTrackingConfidence: 0.1,   // Very low for continuous tracking
                selfieMode: true
            });
            
            this.hands.onResults((results) => {
                this.onHandResults(results);
            });
            
            // Setup camera processing loop
            this.startCameraProcessing();
            
        } catch (error) {
            console.error('Hand tracking setup error:', error);
            this.updateStatus('Camera error: ' + error.message);
            throw error;
        }
    }
    
    onHandResults(results) {
        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            const landmarks = results.multiHandLandmarks[0];
            
            // Get key points
            this.indexFingerTip = landmarks[8];  // Index finger tip
            this.thumbTip = landmarks[4];        // Thumb tip
            this.palmCenter = landmarks[0];      // Wrist/palm center
            this.middleFingerTip = landmarks[12]; // Middle finger for reference
            
            // Continuous operation mode - drawing when hand detected, erasing when in erase mode
            if (this.isErasing) {
                // In erase mode, always update erasing
                this.updateDrawing();
            } else if (!this.isDrawing) {
                // Start drawing mode if not already in either mode
                this.startDrawing();
            } else {
                // Normal drawing mode
                this.updateDrawing();
            }
            
            // Show detailed status
            const confidence = results.multiHandedness[0].score;
            const modeText = this.isErasing ? "ERASING" : "DRAWING";
            this.updateStatus(`Hand: ${(confidence * 100).toFixed(1)}% | ${modeText} | Drawings: ${this.drawings.length}`);
            
            // Update pointer position
            this.updatePointerPosition();
            
        } else {
            // Stop drawing when hand is not detected
            if (this.isDrawing || this.isErasing) {
                this.stopDrawing();
            }
            
            this.indexFingerTip = null;
            this.thumbTip = null;
            this.palmCenter = null;
            this.middleFingerTip = null;
            
            this.updateStatus("Hand detection lost - Show hand to camera");
        }
    }
    
    startCameraProcessing() {
        const processFrame = async () => {
            if (this.videoElement && this.videoElement.readyState === 4) {
                try {
                    // Process every frame for maximum responsiveness
                    await this.hands.send({ image: this.videoElement });
                } catch (error) {
                    console.warn("Hand tracking frame error:", error);
                }
            }
            // Use setTimeout for consistent frame rate instead of requestAnimationFrame
            setTimeout(processFrame, 16); // ~60fps
        };
        
        processFrame();
    }
    
    updatePointerPosition() {
        if (this.indexFingerTip) {
            // Add current position to history
            const currentPos = {
                x: this.indexFingerTip.x * window.innerWidth,
                y: this.indexFingerTip.y * window.innerHeight
            };
            
            this.positionHistory.push(currentPos);
            if (this.positionHistory.length > this.maxHistory) {
                this.positionHistory.shift(); // Remove oldest
            }
            
            // Calculate weighted average (more weight to recent positions)
            let avgX = 0, avgY = 0;
            let totalWeight = 0;
            
            this.positionHistory.forEach((pos, index) => {
                const weight = index + 1; // More recent = higher weight
                avgX += pos.x * weight;
                avgY += pos.y * weight;
                totalWeight += weight;
            });
            
            avgX /= totalWeight;
            avgY /= totalWeight;
            
            // Update the drawing indicator position and appearance
            const indicator = document.getElementById('drawing-indicator');
            if (indicator) {
                // Ultra smooth movement
                indicator.style.transition = 'all 0.15s cubic-bezier(0.4, 0, 0.2, 1)';
                indicator.style.left = (avgX - 20) + 'px';  // Larger circle
                indicator.style.top = (avgY - 20) + 'px';   // Larger circle
                indicator.style.width = '40px';  // Even thicker
                indicator.style.height = '40px'; // Even thicker
                indicator.style.opacity = '0.98';  // Maximum visibility
                
                // Different appearance for erase mode
                if (this.isErasing) {
                    indicator.style.backgroundColor = '#ff0000'; // Red for erasing
                    indicator.style.boxShadow = '0 0 25px #ff0000'; // Red glow
                    indicator.style.border = '2px solid #ffffff'; // White border
                } else {
                    // Normal drawing appearance
                    indicator.style.backgroundColor = `#${this.currentColor.toString(16).padStart(6, '0')}`;
                    indicator.style.boxShadow = `0 0 25px #${this.currentColor.toString(16).padStart(6, '0')}`;
                    indicator.style.border = '2px solid #ffffff';
                }
            }
            
            // Check for button hover interactions
            this.checkButtonHover(avgX, avgY);
        }
    }
    
    showFingerMarkers() {
        // This would show visual markers for fingers on screen
        // For now, we'll just update the status with detailed info
    }
    
    calculateDistance(point1, point2) {
        const dx = point1.x - point2.x;
        const dy = point1.y - point2.y;
        const dz = point1.z - point2.z;
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    
    startDrawing() {
        if (this.isErasing) {
            // Don't start drawing in erase mode
            return;
        }
        
        this.isDrawing = true;
        this.currentLine = new THREE.Group();
        
        // Convert 2D screen coordinates to 3D world coordinates
        if (this.indexFingerTip) {
            const worldPos = this.screenToWorld(
                this.indexFingerTip.x * window.innerWidth,
                this.indexFingerTip.y * window.innerHeight
            );
            this.lastPoint = worldPos.clone();
            this.lastTimestamp = Date.now();
        }
        
        // Show visual indicator
        document.getElementById('drawing-indicator').classList.add('drawing');
        
        this.updateStatus("Drawing...");
    }
    
    updateDrawing() {
        if ((!this.isDrawing && !this.isErasing) || !this.indexFingerTip) return;
        
        const currentPos = this.screenToWorld(
            this.indexFingerTip.x * window.innerWidth,
            this.indexFingerTip.y * window.innerHeight
        );
        
        const currentTime = Date.now();
        
        // Initialize currentLine if it doesn't exist
        if (!this.currentLine) {
            this.currentLine = new THREE.Group();
            if (this.scene) {
                this.scene.add(this.currentLine);
            }
        }
        
        if (this.lastPoint) {
            // Calculate distance and time difference
            const distance = this.lastPoint.distanceTo(currentPos);
            const timeDiff = currentTime - this.lastTimestamp;
            
            // Settings for clean single-line drawing
            const MIN_DISTANCE = 0.01;   // Less sensitive for cleaner lines
            const MIN_TIME = 100; // Slower updates for smoother lines
            
            if (distance > MIN_DISTANCE || timeDiff > MIN_TIME) {
                if (this.isErasing) {
                    // Thick immediate erasing
                    this.eraseNearby(currentPos, 0.3);
                } else {
                    // Create SINGLE clean thick line segment
                    const lineGeometry = new THREE.BufferGeometry().setFromPoints([
                        this.lastPoint,
                        currentPos
                    ]);
                    
                    const lineMaterial = new THREE.LineBasicMaterial({
                        color: this.currentColor,
                        linewidth: 6  // Single thick line
                    });
                    
                    const line = new THREE.Line(lineGeometry, lineMaterial);
                    if (this.currentLine && this.scene) {
                        this.currentLine.add(line);
                        this.scene.add(this.currentLine);
                    }
                }
                
                this.lastPoint = currentPos.clone();
                this.lastTimestamp = currentTime;
            }
        } else {
            this.lastPoint = currentPos.clone();
            this.lastTimestamp = currentTime;
        }
    }
    
    eraseNearby(position, radius = 0.2) {
        // Find and remove lines that are close to the erase position
        const eraseRadius = radius; // Use passed radius parameter
        
        // Remove drawings that are near the erase position
        for (let i = this.drawings.length - 1; i >= 0; i--) {
            const drawing = this.drawings[i];
            
            // Check if any part of the drawing is within erase radius
            const children = drawing.children;
            let removedSegments = 0;
            
            for (let j = children.length - 1; j >= 0; j--) {
                const line = children[j];
                const geometry = line.geometry;
                const positions = geometry.attributes.position;
                
                if (positions) {
                    const vertices = positions.array;
                    for (let k = 0; k < vertices.length; k += 3) { // 3 components per vertex
                        const x = vertices[k];
                        const y = vertices[k + 1];
                        const z = vertices[k + 2];
                        
                        const dist = Math.sqrt(
                            Math.pow(position.x - x, 2) +
                            Math.pow(position.y - y, 2) +
                            Math.pow(position.z - z, 2)
                        );
                        
                        if (dist < eraseRadius) {
                            drawing.remove(line);
                            removedSegments++;
                            break; // Move to next child after removing one
                        }
                    }
                }
            }
            
            // Remove empty drawings
            if (drawing.children.length === 0) {
                this.scene.remove(drawing);
                this.drawings.splice(i, 1);
            }
        }
    }
    
    stopDrawing() {
        if (this.isDrawing || this.isErasing) {
            if (this.isDrawing && this.currentLine && this.currentLine.children.length > 0) {
                this.drawings.push(this.currentLine);
                console.log(`Saved drawing with ${this.currentLine.children.length} segments`);
            }
            this.currentLine = null;
            this.lastPoint = null;
            this.lastTimestamp = null;
            
            // Hide visual indicator
            document.getElementById('drawing-indicator').classList.remove('drawing');
            
            this.updateStatus(this.isErasing ? "Erase mode - Move hand to erase" : "Drawing stopped");
        }
    }
    
    screenToWorld(screenX, screenY) {
        // Convert screen coordinates to normalized device coordinates
        const x = (screenX / window.innerWidth) * 2 - 1;
        const y = -(screenY / window.innerHeight) * 2 + 1;
        
        // Create a ray from the camera through the screen point
        const vector = new THREE.Vector3(x, y, 0.5);
        vector.unproject(this.camera);
        
        // Create ray from camera position
        const dir = vector.sub(this.camera.position).normalize();
        const distance = -this.camera.position.z / dir.z;
        const pos = this.camera.position.clone().add(dir.multiplyScalar(distance));
        
        return pos;
    }
    
    setupEventListeners() {
        // Store references to buttons
        this.drawButton = document.getElementById('draw-btn');
        this.eraseButton = document.getElementById('erase-btn');
        this.clearButton = document.getElementById('clear-btn');
        this.colorButton = document.getElementById('color-btn');
        
        // Button click events - immediate mode switching
        this.drawButton.addEventListener('click', () => {
            this.setMode('draw');
        });
        
        this.eraseButton.addEventListener('click', () => {
            this.setMode('erase');
        });
        
        this.clearButton.addEventListener('click', () => {
            this.clearCanvas();
        });
        
        this.colorButton.addEventListener('click', () => {
            this.changeColor();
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
            }
        });
    }
    
    setMode(mode) {
        // Update UI buttons
        document.querySelectorAll('.control-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        if (mode === 'draw') {
            this.isDrawing = true;
            this.isErasing = false;
            this.drawButton.classList.add('active');
            this.updateStatus("Draw mode active");
        } else if (mode === 'erase') {
            this.isDrawing = false;
            this.isErasing = true;
            this.eraseButton.classList.add('active');
            this.updateStatus("Erase mode active - Move hand to erase");
        }
    }
    
    checkButtonHover(x, y) {
        // Disabled hover functionality - using mouse clicks instead
        // Keep button styling reset
        if (this.drawButton && this.eraseButton && this.clearButton && this.colorButton) {
            const buttons = [
                this.drawButton,
                this.eraseButton,
                this.clearButton,
                this.colorButton
            ];
            
            buttons.forEach(button => {
                button.style.transform = 'scale(1)';
                button.style.boxShadow = '2px solid #00ff00';
            });
        }
    }
    
    clearCanvas() {
        // Remove all drawings from scene
        this.drawings.forEach(drawing => {
            this.scene.remove(drawing);
        });
        this.drawings = [];
        
        // Remove current line if exists
        if (this.currentLine) {
            this.scene.remove(this.currentLine);
            this.currentLine = null;
        }
        
        this.updateStatus("Canvas cleared");
    }
    
    changeColor() {
        // Cycle through vibrant colors
        const colors = [
            0x00ff00, // Green
            0xff0000, // Red
            0x0000ff, // Blue
            0xffff00, // Yellow
            0xff00ff, // Magenta
            0x00ffff, // Cyan
            0xff7700, // Orange
            0xff0077  // Pink
        ];
        
        const currentIndex = colors.indexOf(this.currentColor);
        const nextIndex = (currentIndex + 1) % colors.length;
        this.currentColor = colors[nextIndex];
        
        // Update pointer color to match drawing color
        const indicator = document.getElementById('drawing-indicator');
        if (indicator) {
            indicator.style.backgroundColor = `#${this.currentColor.toString(16).padStart(6, '0')}`;
            indicator.style.boxShadow = `0 0 25px #${this.currentColor.toString(16).padStart(6, '0')}`;
        }
        
        this.updateStatus(`Color: ${this.colorToName(this.currentColor)} | Drawing Active`);
    }
    
    colorToName(color) {
        const colorMap = {
            0x00ff00: 'Green',
            0xff0000: 'Red',
            0x0000ff: 'Blue',
            0xffff00: 'Yellow',
            0xff00ff: 'Magenta',
            0x00ffff: 'Cyan',
            0xff7700: 'Orange',
            0xff0077: 'Pink'
        };
        return colorMap[color] || 'Unknown';
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        // Rotate camera slightly for 3D effect
        if (this.camera) {
            this.camera.position.x = Math.sin(Date.now() * 0.0001) * 0.5;
            this.camera.position.y = Math.cos(Date.now() * 0.0001) * 0.2;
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
        
        // Clear interval when loading is complete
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

// Initialize the system when page loads
window.addEventListener('DOMContentLoaded', () => {
    new HandDrawingSystem();
});