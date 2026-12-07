// Tiny Pong for the 404 page. You are the left paddle, the CPU is the right.
// Controls: mouse / touch over the game, or arrow keys / W and S. First to 5 wins.
const pongCanvas = document.querySelector('#pong');
const pongStatus = document.querySelector('#pong-status');

if (pongCanvas) {
    const ctx = pongCanvas.getContext('2d');
    const W = pongCanvas.width;
    const H = pongCanvas.height;

    const colors = { ink: '#1a1a1a', paper: '#e7e8df', muted: '#8d968d', acid: '#da59af' };
    const font = (size) => `${size}px VT323, monospace`;

    const WIN_SCORE = 5;
    const PADDLE_W = 6;
    const PADDLE_H = 44;
    const BALL = 6;
    const PLAYER_SPEED = 300; // px per second, keyboard
    const CPU_SPEED = 185;
    const BALL_START_SPEED = 230;
    const BALL_MAX_SPEED = 520;
    const MAX_BOUNCE = Math.PI / 3; // 60 degrees

    const player = { x: 14, y: H / 2 - PADDLE_H / 2, score: 0 };
    const cpu = { x: W - 14 - PADDLE_W, y: H / 2 - PADDLE_H / 2, score: 0 };
    const ball = { x: 0, y: 0, vx: 0, vy: 0, speed: BALL_START_SPEED };
    const keys = { up: false, down: false };

    // ready -> playing -> (serve pause) -> playing ... -> over
    let state = 'ready';
    let serveTimer = 0;
    let pointerY = null;
    let lastTime = 0;
    let frame = null;

    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

    function serve(direction) {
        ball.x = W / 2 - BALL / 2;
        ball.y = H / 2 - BALL / 2;
        ball.speed = BALL_START_SPEED;
        const angle = (Math.random() * 2 - 1) * (Math.PI / 6);
        ball.vx = Math.cos(angle) * ball.speed * direction;
        ball.vy = Math.sin(angle) * ball.speed;
        serveTimer = 0.7;
    }

    function resetGame() {
        player.score = 0;
        cpu.score = 0;
        player.y = cpu.y = H / 2 - PADDLE_H / 2;
        serve(Math.random() < 0.5 ? -1 : 1);
        updateStatus();
    }

    function updateStatus() {
        if (pongStatus) {
            pongStatus.textContent = `you ${player.score} - ${cpu.score} cpu`;
        }
    }

    function bounceOff(paddle, direction) {
        // Where on the paddle the ball hit, from -1 (top) to 1 (bottom), sets the angle.
        const offset = (ball.y + BALL / 2 - (paddle.y + PADDLE_H / 2)) / (PADDLE_H / 2);
        const angle = clamp(offset, -1, 1) * MAX_BOUNCE;
        ball.speed = Math.min(ball.speed * 1.07, BALL_MAX_SPEED);
        ball.vx = Math.cos(angle) * ball.speed * direction;
        ball.vy = Math.sin(angle) * ball.speed;
    }

    function hits(paddle) {
        return ball.x < paddle.x + PADDLE_W && ball.x + BALL > paddle.x
            && ball.y < paddle.y + PADDLE_H && ball.y + BALL > paddle.y;
    }

    function point(scorer) {
        scorer.score += 1;
        updateStatus();

        if (scorer.score >= WIN_SCORE) {
            state = 'over';
            stopLoop();
            draw();
        } else {
            serve(scorer === player ? 1 : -1);
        }
    }

    function update(dt) {
        // Player
        if (pointerY !== null) {
            player.y = pointerY - PADDLE_H / 2;
        }
        if (keys.up) player.y -= PLAYER_SPEED * dt;
        if (keys.down) player.y += PLAYER_SPEED * dt;
        player.y = clamp(player.y, 0, H - PADDLE_H);

        // CPU follows the ball when it is coming its way, otherwise drifts to the middle.
        const cpuTarget = ball.vx > 0 ? ball.y + BALL / 2 : H / 2;
        const cpuCenter = cpu.y + PADDLE_H / 2;
        const step = CPU_SPEED * dt;
        if (Math.abs(cpuTarget - cpuCenter) > 4) {
            cpu.y += cpuTarget > cpuCenter ? step : -step;
        }
        cpu.y = clamp(cpu.y, 0, H - PADDLE_H);

        if (serveTimer > 0) {
            serveTimer -= dt;
            return;
        }

        // Ball
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        if (ball.y <= 0 || ball.y + BALL >= H) {
            ball.y = clamp(ball.y, 0, H - BALL);
            ball.vy *= -1;
        }

        if (ball.vx < 0 && hits(player)) {
            ball.x = player.x + PADDLE_W;
            bounceOff(player, 1);
        } else if (ball.vx > 0 && hits(cpu)) {
            ball.x = cpu.x - BALL;
            bounceOff(cpu, -1);
        }

        if (ball.x + BALL < 0) point(cpu);
        else if (ball.x > W) point(player);
    }

    function centerText(text, y, size, color) {
        ctx.fillStyle = color;
        ctx.font = font(size);
        ctx.textAlign = 'center';
        ctx.fillText(text, W / 2, y);
    }

    function draw() {
        ctx.fillStyle = colors.ink;
        ctx.fillRect(0, 0, W, H);

        // Dashed net
        ctx.fillStyle = colors.muted;
        for (let y = 4; y < H; y += 16) {
            ctx.fillRect(W / 2 - 1, y, 2, 8);
        }

        // Scores
        ctx.font = font(36);
        ctx.fillStyle = colors.paper;
        ctx.textAlign = 'right';
        ctx.fillText(player.score, W / 2 - 24, 36);
        ctx.textAlign = 'left';
        ctx.fillText(cpu.score, W / 2 + 24, 36);

        // Paddles and ball
        ctx.fillStyle = colors.paper;
        ctx.fillRect(player.x, Math.round(player.y), PADDLE_W, PADDLE_H);
        ctx.fillRect(cpu.x, Math.round(cpu.y), PADDLE_W, PADDLE_H);

        if (state !== 'ready') {
            ctx.fillStyle = colors.acid;
            ctx.fillRect(Math.round(ball.x), Math.round(ball.y), BALL, BALL);
        }

        // Overlays
        if (state === 'ready' || state === 'paused' || state === 'over') {
            ctx.fillStyle = 'rgba(26, 26, 26, .78)';
            ctx.fillRect(0, 0, W, H);
        }

        if (state === 'ready') {
            centerText('404 PONG', H / 2 - 8, 40, colors.acid);
            centerText('click or press space to play', H / 2 + 22, 22, colors.paper);
        } else if (state === 'paused') {
            centerText('paused', H / 2 - 4, 36, colors.acid);
            centerText('click or press space to keep going', H / 2 + 24, 22, colors.paper);
        } else if (state === 'over') {
            const won = player.score > cpu.score;
            centerText(won ? 'you win!' : 'cpu wins :(', H / 2 - 10, 40, colors.acid);
            centerText(won ? 'still a 404 though' : 'click or press space for a rematch', H / 2 + 20, 22, colors.paper);
            if (won) centerText('click or press space to play again', H / 2 + 44, 22, colors.muted);
        }
    }

    function loop(time) {
        const dt = Math.min((time - lastTime) / 1000, 1 / 30);
        lastTime = time;
        update(dt);
        draw();
        if (state === 'playing') {
            frame = requestAnimationFrame(loop);
        }
    }

    function startLoop() {
        stopLoop();
        lastTime = performance.now();
        frame = requestAnimationFrame(loop);
    }

    function stopLoop() {
        if (frame !== null) {
            cancelAnimationFrame(frame);
            frame = null;
        }
    }

    function play() {
        if (state === 'playing') return;
        if (state === 'ready' || state === 'over') resetGame();
        state = 'playing';
        pongCanvas.classList.add('is-playing');
        pongCanvas.focus({ preventScroll: true });
        startLoop();
    }

    function pause() {
        if (state !== 'playing') return;
        state = 'paused';
        pongCanvas.classList.remove('is-playing');
        keys.up = keys.down = false;
        stopLoop();
        draw();
    }

    // Mouse / touch: the paddle follows the pointer while it is over the game.
    function trackPointer(event) {
        const rect = pongCanvas.getBoundingClientRect();
        pointerY = ((event.clientY - rect.top) / rect.height) * H;
    }

    pongCanvas.addEventListener('pointerdown', (event) => {
        trackPointer(event);
        play();
    });
    pongCanvas.addEventListener('pointermove', trackPointer);
    pongCanvas.addEventListener('pointerleave', () => {
        pointerY = null;
    });

    // Keyboard works once the game has focus (click it or tab to it).
    const keyMap = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down' };

    pongCanvas.addEventListener('keydown', (event) => {
        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            if (state === 'playing') pause();
            else play();
            return;
        }
        if (event.key === 'Escape') {
            pause();
            return;
        }
        if (keyMap[event.key]) {
            event.preventDefault();
            pointerY = null;
            keys[keyMap[event.key]] = true;
        }
    });

    pongCanvas.addEventListener('keyup', (event) => {
        if (keyMap[event.key]) keys[keyMap[event.key]] = false;
    });

    // Pause when the player tabs away, clicks elsewhere or scrolls the game away.
    pongCanvas.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) pause();
    });
    new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) pause();
    }).observe(pongCanvas);

    // Draw the start screen once the pixel font is ready.
    document.fonts.ready.then(draw);
    draw();
}
