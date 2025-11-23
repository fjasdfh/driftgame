const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Resize canvas to full screen
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// --- Input Handling ---
class InputHandler {
    constructor() {
        this.keys = {};
        window.addEventListener('keydown', (e) => this.keys[e.code] = true);
        window.addEventListener('keyup', (e) => this.keys[e.code] = false);
    }
}

// --- Utils ---
function lerp(start, end, t) {
    return start * (1 - t) + end * t;
}

function distSq(p1, p2) {
    return (p1.x - p2.x)**2 + (p1.y - p2.y)**2;
}

// Distance from point P to line segment AB
function distToSegmentSq(p, a, b) {
    const l2 = distSq(a, b);
    if (l2 == 0) return distSq(p, a);
    let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return distSq(p, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

// --- Particle System ---
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 0.5 + 0.2;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1.0;
        this.decay = Math.random() * 0.02 + 0.01;
        this.size = Math.random() * 3 + 2;
        this.color = color || '200, 200, 200';
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        this.size += 0.1;
    }

    draw(ctx) {
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.fillStyle = `rgb(${this.color})`;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

// --- Skid Marks ---
class SkidMark {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.life = 1.0;
        this.decay = 0.0005; // Last twice as long
    }

    update() {
        this.life -= this.decay;
    }
}

// --- Track System ---
class Track {
    constructor() {
        this.width = 400;
        // Define track layout (Center points)
        this.points = [
            {x: 0, y: 0},
            {x: 0, y: -600},
            {x: 600, y: -1000},
            {x: 1200, y: -600},
            {x: 1200, y: 0},
            {x: 600, y: 400},
            {x: 0, y: 0} // Close loop
        ];
        
        // Make it a smoother loop with more points (Subdivide)
        this.path = this.generateSmoothPath(this.points);
    }

    generateSmoothPath(points) {
        // Catmull-Rom or simple subdivision could work.
        // For simplicity, let's just add midpoints to smooth it slightly?
        // Or just use the raw points for the "Physics" path and draw it smoothly.
        // Let's just manually defined a dense set of points for a better track.
        const dense = [];
        // Simple Box-ish Loop for robustness
        dense.push({x: 0, y: 0}); // Start/Finish
        dense.push({x: 0, y: -800});
        dense.push({x: 400, y: -1200}); // Turn 1
        dense.push({x: 1000, y: -1200});
        dense.push({x: 1400, y: -800}); // Turn 2
        dense.push({x: 1400, y: 200});
        dense.push({x: 1000, y: 600}); // Turn 3
        dense.push({x: -400, y: 600}); // Long sweep
        dense.push({x: -800, y: 200});
        dense.push({x: -400, y: -200});
        dense.push({x: 0, y: 0}); // Finish
        return dense;
    }

    // Check if point is on track
    isOnTrack(x, y) {
        const p = {x, y};
        const radiusSq = (this.width / 2) ** 2;
        
        for (let i = 0; i < this.path.length - 1; i++) {
            const dSq = distToSegmentSq(p, this.path[i], this.path[i+1]);
            if (dSq < radiusSq) return true;
        }
        return false;
    }

    // Get progress (closest segment index)
    getClosestSegmentIndex(x, y) {
        let minD = Infinity;
        let index = -1;
        const p = {x, y};
        
        for (let i = 0; i < this.path.length - 1; i++) {
            const dSq = distToSegmentSq(p, this.path[i], this.path[i+1]);
            if (dSq < minD) {
                minD = dSq;
                index = i;
            }
        }
        return index;
    }

    draw(ctx) {
        // Draw Grass (Background is cleared to green/dark in main draw)
        
        // Draw Track (Asphalt)
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#2c3e50'; // Asphalt
        ctx.lineWidth = this.width;
        
        ctx.beginPath();
        ctx.moveTo(this.path[0].x, this.path[0].y);
        for (let i = 1; i < this.path.length; i++) {
            ctx.lineTo(this.path[i].x, this.path[i].y);
        }
        ctx.stroke();

        // Draw Border/Kerbs
        ctx.lineWidth = this.width + 40;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#e74c3c'; // Red kerb base
        
        // Create a "dashed" effect for kerbs is hard with simple stroke. 
        // Let's just make it a solid Red/White border by drawing twice?
        // Simpler: Just a solid distinct border for now to be visually clean.
        // We can use a pattern if we really want, but let's stick to a nice border.
        
        ctx.globalCompositeOperation = 'destination-over'; // Draw behind
        
        // Outer White
        ctx.strokeStyle = '#ecf0f1';
        ctx.lineWidth = this.width + 40;
        ctx.beginPath();
        ctx.moveTo(this.path[0].x, this.path[0].y);
        for (let i = 1; i < this.path.length; i++) {
            ctx.lineTo(this.path[i].x, this.path[i].y);
        }
        ctx.stroke();
        
        // Inner Red (Slightly thinner to create a stripe effect? No, that's complex)
        // Let's just do a Red border, then the track.
        ctx.strokeStyle = '#c0392b';
        ctx.lineWidth = this.width + 30;
        ctx.beginPath();
        ctx.moveTo(this.path[0].x, this.path[0].y);
        for (let i = 1; i < this.path.length; i++) {
            ctx.lineTo(this.path[i].x, this.path[i].y);
        }
        ctx.stroke();
        
        ctx.globalCompositeOperation = 'source-over';

        // Start Line
        ctx.save();
        ctx.translate(this.path[0].x, this.path[0].y);
        // Approximate direction of start line
        ctx.fillStyle = 'white';
        ctx.fillRect(-this.width/2, -10, this.width, 20); // Checkerboard simplified
        ctx.restore();
    }
}


// --- Car Physics & Rendering ---
class Car {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 24;
        this.height = 40;
        
        this.angle = 0; 
        this.velocity = { x: 0, y: 0 };
        this.speed = 0;
        
        // Config
        this.acceleration = 0.2;
        this.maxSpeed = 13;
        this.friction = 0.98; 
        this.turnSpeed = 0.05;
        
        this.driftFactor = 0; 
        this.lateralFriction = 0.92; // More grip to prevent spinning out
        this.slideFriction = 0.985; // Slide longer once started
        
        this.offRoadDrag = 0.85; // Heavy slow down

        this.color = '#e74c3c';
    }

    update(input, track) {
        const isOnTrack = track.isOnTrack(this.x, this.y);

        // 1. Input -> Acceleration
        let acc = this.acceleration;
        if (!isOnTrack) acc *= 0.5; // Less power offroad

        if (input.keys['ArrowUp'] || input.keys['KeyW']) {
            this.velocity.x += Math.sin(this.angle) * acc;
            this.velocity.y -= Math.cos(this.angle) * acc;
        }
        if (input.keys['ArrowDown'] || input.keys['KeyS']) {
            this.velocity.x -= Math.sin(this.angle) * acc;
            this.velocity.y += Math.cos(this.angle) * acc;
        }

        // 2. Input -> Steering
        const speedSq = this.velocity.x * this.velocity.x + this.velocity.y * this.velocity.y;
        if (speedSq > 0.1) {
            const dir = (input.keys['ArrowLeft'] || input.keys['KeyA']) ? -1 : 
                        (input.keys['ArrowRight'] || input.keys['KeyD']) ? 1 : 0;
            
            const forwardX = Math.sin(this.angle);
            const forwardY = -Math.cos(this.angle);
            const dot = this.velocity.x * forwardX + this.velocity.y * forwardY;
            const reverseFactor = dot < 0 ? -1 : 1;

            this.angle += dir * this.turnSpeed * reverseFactor;
        }

        // 3. Physics Integration (Drift Logic)
        const forwardX = Math.sin(this.angle);
        const forwardY = -Math.cos(this.angle);
        const rightX = Math.cos(this.angle);
        const rightY = Math.sin(this.angle);

        const forwardVelocity = this.velocity.x * forwardX + this.velocity.y * forwardY;
        const rightVelocity = this.velocity.x * rightX + this.velocity.y * rightY;

        // Drift Calculation
        this.driftFactor = Math.abs(rightVelocity) > 2.0 ? 1.0 : 0.0;
        
        // Apply Friction
        let fric = this.friction;
        if (!isOnTrack) fric = this.offRoadDrag; // Grass friction

        let newForwardVelocity = forwardVelocity * fric;
        
        let latFric = Math.abs(rightVelocity) > 3 ? this.slideFriction : this.lateralFriction;
        if (input.keys['Space']) {
            latFric = 0.99; 
            newForwardVelocity *= 0.95; 
        }
        
        let newRightVelocity = rightVelocity * latFric;

        this.velocity.x = newForwardVelocity * forwardX + newRightVelocity * rightX;
        this.velocity.y = newForwardVelocity * forwardY + newRightVelocity * rightY;

        this.x += this.velocity.x;
        this.y += this.velocity.y;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.fillRect(-this.width/2 + 5, -this.height/2 + 5, this.width, this.height);

        // Body
        ctx.fillStyle = this.color;
        ctx.fillRect(-this.width/2, -this.height/2, this.width, this.height);
        
        // Detail
        ctx.fillStyle = '#c0392b';
        ctx.fillRect(-this.width/2 + 2, -this.height/2 + 5, this.width - 4, this.height - 10);
        ctx.fillStyle = '#333'; 
        ctx.fillRect(-this.width/2 + 3, -this.height/2 + 8, this.width - 6, 6);
        ctx.fillRect(-this.width/2 + 3, -this.height/2 + 25, this.width - 6, 5); 

        // Lights
        ctx.fillStyle = '#f1c40f';
        ctx.fillRect(-this.width/2 + 2, -this.height/2, 6, 4);
        ctx.fillRect(this.width/2 - 8, -this.height/2, 6, 4);
        ctx.fillStyle = '#7f0000';
        ctx.fillRect(-this.width/2 + 2, this.height/2 - 4, 6, 4);
        ctx.fillRect(this.width/2 - 8, this.height/2 - 4, 6, 4);

        ctx.restore();
    }

    getRearWheels() {
        const cx = Math.cos(this.angle);
        const cy = Math.sin(this.angle);
        const offsetRear = this.height / 2 - 5;
        const offsetSide = this.width / 2;

        const rx = this.x - Math.sin(this.angle) * offsetRear;
        const ry = this.y + Math.cos(this.angle) * offsetRear;

        const lrx = rx - cx * offsetSide;
        const lry = ry - cy * offsetSide;
        const rrx = rx + cx * offsetSide;
        const rry = ry + cy * offsetSide;

        return { left: {x: lrx, y: lry}, right: {x: rrx, y: rry} };
    }
}

// --- Race Manager ---
class RaceManager {
    constructor(track) {
        this.state = 'COUNTDOWN'; // COUNTDOWN, RACING, FINISHED
        this.startTime = 0;
        this.countdownStart = Date.now();
        this.countdownTime = 3000; // 3 seconds
        
        this.track = track;
        this.totalLaps = 3;
        this.currentLap = 1;
        this.lastSegmentIndex = 0;
        this.finishedTime = 0;
        
        this.bestTime = localStorage.getItem('driftKingBestTime');
    }

    update(car) {
        if (this.state === 'COUNTDOWN') {
            if (Date.now() - this.countdownStart > this.countdownTime) {
                this.state = 'RACING';
                this.startTime = Date.now();
            }
            // Lock car
            car.velocity = {x: 0, y: 0};
        } else if (this.state === 'RACING') {
            // Check progress
            const currentSegment = this.track.getClosestSegmentIndex(car.x, car.y);
            
            // Simple lap logic: must go 0 -> 1 -> ... -> N -> 0
            // We just check if we moved forward in segments
            const diff = currentSegment - this.lastSegmentIndex;
            
            // Forward
            if (diff > 0 && diff < 5) {
                this.lastSegmentIndex = currentSegment;
            }
            // Lap complete (Wrap around)
            // If we were at end of array and now at 0
            if (this.lastSegmentIndex > this.track.path.length - 3 && currentSegment === 0) {
                this.lastSegmentIndex = 0;
                this.completeLap();
            }
        }
    }

    completeLap() {
        if (this.currentLap < this.totalLaps) {
            this.currentLap++;
        } else {
            this.finishRace();
        }
    }

    finishRace() {
        this.state = 'FINISHED';
        this.finishedTime = Date.now() - this.startTime;
        
        // Save high score
        if (!this.bestTime || this.finishedTime < this.bestTime) {
            this.bestTime = this.finishedTime;
            localStorage.setItem('driftKingBestTime', this.bestTime);
        }
    }

    formatTime(ms) {
        const min = Math.floor(ms / 60000);
        const sec = Math.floor((ms % 60000) / 1000);
        const mil = Math.floor((ms % 1000) / 10);
        return `${min}:${sec.toString().padStart(2, '0')}:${mil.toString().padStart(2, '0')}`;
    }

    drawUI(ctx) {
        ctx.fillStyle = 'white';
        ctx.shadowColor = 'black';
        ctx.shadowBlur = 4;
        
        if (this.state === 'COUNTDOWN') {
            const remaining = Math.ceil((this.countdownTime - (Date.now() - this.countdownStart)) / 1000);
            ctx.font = 'bold 100px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(remaining > 0 ? remaining : 'GO!', canvas.width/2, canvas.height/2);
        }
        
        // HUD
        ctx.font = '24px Arial';
        ctx.textAlign = 'left';
        ctx.fillText(`LAP: ${this.currentLap} / ${this.totalLaps}`, 20, 40);
        
        let time = 0;
        if (this.state === 'RACING') time = Date.now() - this.startTime;
        if (this.state === 'FINISHED') time = this.finishedTime;
        
        ctx.fillText(`TIME: ${this.formatTime(time)}`, 20, 70);
        
        if (this.bestTime) {
            ctx.fillStyle = '#f1c40f';
            ctx.fillText(`BEST: ${this.formatTime(this.bestTime)}`, 20, 100);
        }

        if (this.state === 'FINISHED') {
            ctx.fillStyle = 'white';
            ctx.font = 'bold 60px Arial';
            ctx.textAlign = 'center';
            ctx.fillText("FINISHED!", canvas.width/2, canvas.height/2);
            ctx.font = '30px Arial';
            ctx.fillText(`Final Time: ${this.formatTime(this.finishedTime)}`, canvas.width/2, canvas.height/2 + 50);
            ctx.font = '20px Arial';
            ctx.fillText("Refresh to restart", canvas.width/2, canvas.height/2 + 90);
        }
    }
}

// --- Game World ---
const input = new InputHandler();
const track = new Track();
// Start car at first point
const car = new Car(track.path[0].x, track.path[0].y);
// Face next point
car.angle = Math.PI; // Face down roughly

const raceManager = new RaceManager(track);

const particles = [];
const skidMarks = [];

// Camera
let cameraX = car.x;
let cameraY = car.y;


function update() {
    raceManager.update(car);
    car.update(input, track);

    // Update Camera (Smooth Follow)
    cameraX = lerp(cameraX, car.x, 0.1);
    cameraY = lerp(cameraY, car.y, 0.1);

    // Skid marks logic
    const forwardX = Math.sin(car.angle);
    const forwardY = -Math.cos(car.angle);
    const rightX = Math.cos(car.angle);
    const rightY = Math.sin(car.angle);
    const rightVel = car.velocity.x * rightX + car.velocity.y * rightY;
    const isSkidding = Math.abs(rightVel) > 3 || input.keys['Space'];

    if (isSkidding) {
        const wheels = car.getRearWheels();
        if (Math.random() > 0.1) {
            skidMarks.push(new SkidMark(wheels.left.x, wheels.left.y));
            skidMarks.push(new SkidMark(wheels.right.x, wheels.right.y));
        }
        
        // Smoke
        if (raceManager.state === 'RACING') {
             for(let i=0; i<2; i++) {
                particles.push(new Particle(wheels.left.x, wheels.left.y));
                particles.push(new Particle(wheels.right.x, wheels.right.y));
            }
        }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        if (particles[i].life <= 0) particles.splice(i, 1);
    }

    // Update skidmarks
    for (let i = skidMarks.length - 1; i >= 0; i--) {
        skidMarks[i].update();
        if (skidMarks[i].life <= 0) skidMarks.splice(i, 1);
    }
}

function draw() {
    // Background (Grass)
    ctx.fillStyle = '#27ae60'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    
    // Apply Camera
    ctx.translate(canvas.width / 2 - cameraX, canvas.height / 2 - cameraY);

    // Draw Track
    track.draw(ctx);

    // Draw Skid Marks
    for (const skid of skidMarks) {
        ctx.globalAlpha = skid.life * 0.4;
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(skid.x, skid.y, 4, 0, Math.PI*2);
        ctx.fill();
    }
    ctx.globalAlpha = 1.0;

    // Draw Car
    car.draw(ctx);

    // Draw Particles
    for (const p of particles) {
        p.draw(ctx);
    }

    ctx.restore();
    
    // Speedometer
    ctx.fillStyle = 'white';
    ctx.font = '20px Arial';
    ctx.textAlign = 'left';
    const speed = Math.sqrt(car.velocity.x**2 + car.velocity.y**2) * 10;
    ctx.fillText(`SPEED: ${Math.floor(speed)} km/h`, 20, canvas.height - 30);

    // Race UI
    raceManager.drawUI(ctx);
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

loop();
