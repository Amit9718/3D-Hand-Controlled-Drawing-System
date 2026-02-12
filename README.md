# 3D Hand Controlled Drawing System

A cutting-edge drawing application that lets you create 3D artwork using only your hand movements and gestures!

## 🌟 Features

- **Natural Hand Control**: Draw in 3D space using intuitive hand gestures
- **Pinch-to-Draw**: Simply pinch your index finger and thumb together to start drawing
- **Real-time 3D Rendering**: Beautiful Three.js powered 3D graphics
- **Multiple Drawing Modes**: Switch between drawing and erasing
- **Color Selection**: Cycle through 6 different colors
- **Black Interface**: Sleek dark theme for focused drawing
- **Webcam Integration**: See your hand movements in real-time

## 🎮 How to Use

### Basic Controls
1. **Show your hand** to the webcam
2. **Pinch your index finger and thumb** together to start drawing
3. **Move your hand** to create lines in 3D space
4. **Release the pinch** to stop drawing

### Interface Controls
- **Draw Mode**: Click the "Draw Mode" button or press `D`
- **Erase Mode**: Click the "Erase Mode" button or press `E`
- **Clear Canvas**: Click the "Clear Canvas" button or press `C`
- **Change Color**: Click the "Change Color" button or press `Space`

### Available Colors
1. Green (Default)
2. Red
3. Blue
4. Yellow
5. Magenta
6. Cyan

## 🛠️ Technical Requirements

- Modern web browser (Chrome, Firefox, Edge recommended)
- Webcam with at least 640x480 resolution
- Internet connection (for loading libraries)

## 🚀 Quick Start

1. Open `index.html` in your web browser
2. Allow camera access when prompted
3. Wait for the system to initialize (usually 5-10 seconds)
4. Start drawing with your hand gestures!

## 📋 System Status Indicators

- **"System Ready"**: Camera connected, waiting for hand detection
- **"Hand detected - Pinch to draw"**: Your hand is visible, ready to draw
- **"Drawing..."**: Currently creating a line
- **"Drawing stopped"**: Line completed
- **"No hand detected"**: Move your hand closer to camera
- **"Canvas cleared"**: All drawings removed

## ⚙️ Technical Details

### Libraries Used
- **Three.js**: 3D rendering engine
- **MediaPipe Hands**: Real-time hand tracking
- **WebGL**: Hardware-accelerated graphics

### Hand Landmarks Used
- **Index finger tip** (landmark 8): Drawing pointer
- **Thumb tip** (landmark 4): Pinch detection
- **Palm center** (landmark 0): Hand position reference

### Detection Threshold
- **Pinch distance**: 0.05 units (adjustable in code)

## 🔧 Customization

You can modify the following parameters in `main.js`:

```javascript
// Change line thickness
this.lineWidth = 3;

// Adjust pinch sensitivity
minDetectionConfidence: 0.5

// Add more colors
const colors = [0x00ff00, 0xff0000, 0x0000ff, ...];

// Modify camera settings
this.camera.position.z = 5; // Distance from drawing plane
```

## 📱 Browser Support

✅ **Fully Supported:**
- Chrome 90+
- Edge 90+
- Firefox 88+

⚠️ **Limited Support:**
- Safari (may require additional permissions)

## 🎯 Tips for Best Results

1. **Good Lighting**: Ensure adequate lighting on your hand
2. **Contrast Background**: Use a background that contrasts with your skin tone
3. **Steady Hand**: Keep your hand relatively steady for cleaner lines
4. **Proper Distance**: Keep your hand about 30-50cm from the camera
5. **Full Hand Visibility**: Make sure your entire hand is visible in the camera view

## 🐛 Troubleshooting

### "Camera not working"
- Check browser permissions
- Ensure no other application is using the camera
- Try refreshing the page

### "Hand not detected"
- Move closer to the camera
- Improve lighting conditions
- Remove obstructions from the camera view

### "Drawing is jittery"
- Hold your hand more steadily
- Reduce camera shake
- Lower the sensitivity threshold in the code

### "Performance issues"
- Close other browser tabs
- Reduce browser zoom level
- Use a more powerful device

## 📄 License

This project is open source and available under the MIT License.

## 🤝 Contributing

Feel free to submit issues and enhancement requests!

---

**Enjoy your 3D hand-controlled drawing experience! 🎨✋**