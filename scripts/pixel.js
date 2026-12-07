// Pixel art editor for /pixel.
// The drawing is a flat array of size * size cells, each a colour string or null (see-through).
const pixelCanvas = document.querySelector('#pixel-canvas');

if (pixelCanvas) {
    const ctx = pixelCanvas.getContext('2d');
    const VIEW = pixelCanvas.width; // the canvas is drawn at 512 x 512 and scaled with CSS
    const STORAGE_KEY = 'pixel-editor-drawing';
    const HISTORY_LIMIT = 100;
    const EXPORT_SIZE = 512;

    const palette = [
        ['#1a1a1a', 'ink'], ['#4a4e4a', 'charcoal'], ['#8d968d', 'sage grey'],
        ['#e7e8df', 'paper'], ['#ffffff', 'white'], ['#f0c8a0', 'peach'],
        ['#da59af', 'pink'], ['#f2a5d4', 'light pink'], ['#8e2f6f', 'plum'],
        ['#e04848', 'red'], ['#f29a3e', 'orange'], ['#f5d75a', 'yellow'],
        ['#6cc46a', 'green'], ['#2f8f6f', 'teal'], ['#4fa3e0', 'sky blue'],
        ['#3048a8', 'blue'], ['#8a5bd6', 'purple'], ['#8b5a3c', 'brown']
    ];

    // A little heart so the page does not start empty.
    const starter = [
        '................',
        '................',
        '................',
        '...##.....##....',
        '..#**#...#**#...',
        '.#****#.#****#..',
        '.#*****#*****#..',
        '.#***********#..',
        '..#*********#...',
        '...#*******#....',
        '....#*****#.....',
        '.....#***#......',
        '......#*#.......',
        '.......#........',
        '................',
        '................'
    ];

    const el = {
        status: document.querySelector('#pixel-status'),
        palette: document.querySelector('#pixel-palette'),
        color: document.querySelector('#pixel-color'),
        tools: document.querySelectorAll('[data-tool]'),
        sizes: document.querySelectorAll('[data-size]'),
        mirror: document.querySelector('#mirror-toggle'),
        grid: document.querySelector('#grid-toggle'),
        undo: document.querySelector('#undo-button'),
        redo: document.querySelector('#redo-button'),
        clear: document.querySelector('#clear-button'),
        exportButton: document.querySelector('#export-button'),
        cursor: document.querySelector('.custom-cursor')
    };

    let size = 16;
    let pixels = [];
    let tool = 'pencil';
    let color = '#da59af';
    let mirror = false;
    let showGrid = true;
    let hover = null; // { x, y } cell under the pointer or keyboard cursor
    let stroke = null; // { erase, last } while drawing
    const undoStack = [];
    const redoStack = [];

    // ---------- state ----------

    const snapshot = () => ({ size, pixels: pixels.slice() });

    function restore(state) {
        size = state.size;
        pixels = state.pixels.slice();
        hover = null;
        syncButtons();
        render();
        save();
    }

    function remember() {
        undoStack.push(snapshot());
        if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
        redoStack.length = 0;
        syncButtons();
    }

    function undo() {
        if (!undoStack.length) return;
        redoStack.push(snapshot());
        restore(undoStack.pop());
    }

    function redo() {
        if (!redoStack.length) return;
        undoStack.push(snapshot());
        restore(redoStack.pop());
    }

    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({ size, pixels }));
        } catch {
            // Storage full or blocked: the drawing just will not be kept.
        }
    }

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (saved && (saved.size === 16 || saved.size === 32) && saved.pixels.length === saved.size * saved.size) {
                size = saved.size;
                pixels = saved.pixels;
                return;
            }
        } catch {
            // Nothing saved, or it could not be read: fall through to the starter.
        }
        size = 16;
        pixels = starter.join('').split('').map((c) => (c === '#' ? '#1a1a1a' : c === '*' ? '#da59af' : null));
    }

    // ---------- drawing ----------

    const index = (x, y) => y * size + x;
    const inside = (x, y) => x >= 0 && y >= 0 && x < size && y < size;

    function setPixel(x, y, value) {
        pixels[index(x, y)] = value;
        if (mirror) pixels[index(size - 1 - x, y)] = value;
    }

    // Paint every cell on the line between two cells, so fast strokes have no gaps.
    function paintLine(from, to, value) {
        let { x, y } = from;
        const dx = Math.abs(to.x - x);
        const dy = -Math.abs(to.y - y);
        const sx = x < to.x ? 1 : -1;
        const sy = y < to.y ? 1 : -1;
        let err = dx + dy;

        while (true) {
            setPixel(x, y, value);
            if (x === to.x && y === to.y) break;
            const e2 = 2 * err;
            if (e2 >= dy) { err += dy; x += sx; }
            if (e2 <= dx) { err += dx; y += sy; }
        }
    }

    function floodFill(startX, startY, value) {
        const target = pixels[index(startX, startY)];
        if (target === value) return;

        const stack = [[startX, startY]];
        while (stack.length) {
            const [x, y] = stack.pop();
            if (!inside(x, y) || pixels[index(x, y)] !== target) continue;
            pixels[index(x, y)] = value;
            stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
        }
    }

    // Start using the current tool on a cell. Returns true if a stroke continues (pencil / eraser).
    function applyTool(cell, erase) {
        if (tool === 'picker' && !erase) {
            const picked = pixels[index(cell.x, cell.y)];
            if (picked) setColor(picked);
            setTool('pencil');
            return false;
        }

        remember();

        if (tool === 'fill' && !erase) {
            floodFill(cell.x, cell.y, color);
            if (mirror) floodFill(size - 1 - cell.x, cell.y, color);
            finishEdit();
            return false;
        }

        setPixel(cell.x, cell.y, erase || tool === 'eraser' ? null : color);
        render();
        return true;
    }

    function finishEdit() {
        render();
        save();
    }

    // ---------- rendering ----------

    function render() {
        const cell = VIEW / size;
        ctx.clearRect(0, 0, VIEW, VIEW);

        // Checkerboard for see-through cells
        for (let y = 0; y < size; y += 1) {
            for (let x = 0; x < size; x += 1) {
                const value = pixels[index(x, y)];
                ctx.fillStyle = value || ((x + y) % 2 ? '#222322' : '#1d1e1d');
                ctx.fillRect(x * cell, y * cell, cell, cell);
            }
        }

        if (showGrid) {
            ctx.fillStyle = 'rgba(231, 232, 223, .08)';
            for (let i = 1; i < size; i += 1) {
                ctx.fillRect(Math.round(i * cell), 0, 1, VIEW);
                ctx.fillRect(0, Math.round(i * cell), VIEW, 1);
            }
        }

        if (mirror) {
            ctx.fillStyle = 'rgba(218, 89, 175, .6)';
            ctx.fillRect(VIEW / 2 - 1, 0, 2, VIEW);
        }

        if (hover) {
            ctx.strokeStyle = '#da59af';
            ctx.lineWidth = 2;
            ctx.strokeRect(hover.x * cell + 1, hover.y * cell + 1, cell - 2, cell - 2);
            if (mirror && size - 1 - hover.x !== hover.x) {
                ctx.strokeStyle = 'rgba(218, 89, 175, .45)';
                ctx.strokeRect((size - 1 - hover.x) * cell + 1, hover.y * cell + 1, cell - 2, cell - 2);
            }
        }

        updateStatus();
    }

    function updateStatus() {
        if (!el.status) return;
        const pad = (n) => String(n).padStart(2, '0');
        const position = hover ? `x ${pad(hover.x)} y ${pad(hover.y)}` : 'x -- y --';
        el.status.textContent = `${position} // ${size}x${size} // ${tool === 'picker' ? 'pick colour' : tool}${mirror ? ' // mirror on' : ''}`;
    }

    // ---------- controls ----------

    function setTool(next) {
        tool = next;
        el.tools.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.tool === tool)));
        updateStatus();
    }

    function setColor(next) {
        color = next.toLowerCase();
        el.color.value = color;
        el.palette.querySelectorAll('button').forEach((button) => {
            button.setAttribute('aria-pressed', String(button.dataset.color === color));
        });
        if (tool === 'eraser') setTool('pencil');
    }

    function setSize(next) {
        if (next === size) return;
        remember();
        // Keep the drawing: copy it into the top-left of the new canvas, cropping if it shrinks.
        const resized = new Array(next * next).fill(null);
        for (let y = 0; y < Math.min(size, next); y += 1) {
            for (let x = 0; x < Math.min(size, next); x += 1) {
                resized[y * next + x] = pixels[index(x, y)];
            }
        }
        size = next;
        pixels = resized;
        hover = null;
        syncButtons();
        finishEdit();
    }

    function toggleMirror() {
        mirror = !mirror;
        el.mirror.setAttribute('aria-pressed', String(mirror));
        render();
    }

    function toggleGrid() {
        showGrid = !showGrid;
        el.grid.setAttribute('aria-pressed', String(showGrid));
        render();
    }

    function clearCanvas() {
        if (pixels.every((value) => value === null)) return;
        remember();
        pixels = new Array(size * size).fill(null);
        finishEdit();
    }

    function syncButtons() {
        el.sizes.forEach((button) => button.setAttribute('aria-pressed', String(Number(button.dataset.size) === size)));
        el.undo.disabled = !undoStack.length;
        el.redo.disabled = !redoStack.length;
    }

    function exportPng() {
        const out = document.createElement('canvas');
        out.width = EXPORT_SIZE;
        out.height = EXPORT_SIZE;
        const outCtx = out.getContext('2d');
        const cell = EXPORT_SIZE / size;

        pixels.forEach((value, i) => {
            if (!value) return;
            outCtx.fillStyle = value;
            outCtx.fillRect((i % size) * cell, Math.floor(i / size) * cell, cell, cell);
        });

        out.toBlob((blob) => {
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = 'pixel-art.png';
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }, 'image/png');
    }

    // Palette buttons
    palette.forEach(([value, name]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'pixel-swatch';
        button.dataset.color = value;
        button.style.setProperty('--swatch', value);
        button.setAttribute('aria-label', name);
        button.setAttribute('aria-pressed', 'false');
        button.addEventListener('click', () => setColor(value));
        el.palette.append(button);
    });

    el.color.addEventListener('input', () => setColor(el.color.value));
    el.tools.forEach((button) => button.addEventListener('click', () => setTool(button.dataset.tool)));
    el.sizes.forEach((button) => button.addEventListener('click', () => setSize(Number(button.dataset.size))));
    el.mirror.addEventListener('click', toggleMirror);
    el.grid.addEventListener('click', toggleGrid);
    el.undo.addEventListener('click', undo);
    el.redo.addEventListener('click', redo);
    el.clear.addEventListener('click', clearCanvas);
    el.exportButton.addEventListener('click', exportPng);

    // ---------- pointer drawing ----------

    function cellAt(event) {
        const rect = pixelCanvas.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * size);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * size);
        return inside(x, y) ? { x, y } : null;
    }

    pixelCanvas.addEventListener('pointerdown', (event) => {
        const cell = cellAt(event);
        if (!cell || event.button > 2) return;
        event.preventDefault();
        hover = cell;
        pixelCanvas.focus({ preventScroll: true });
        const erase = event.button === 2; // right click erases
        if (applyTool(cell, erase)) {
            stroke = { erase: erase || tool === 'eraser', last: cell };
            pixelCanvas.setPointerCapture(event.pointerId);
        }
    });

    pixelCanvas.addEventListener('pointermove', (event) => {
        const cell = cellAt(event);
        const moved = !hover || !cell || cell.x !== hover.x || cell.y !== hover.y;
        hover = cell;

        if (stroke && cell) {
            paintLine(stroke.last, cell, stroke.erase ? null : color);
            stroke.last = cell;
        }
        if (moved) render();
    });

    function endStroke() {
        if (!stroke) return;
        stroke = null;
        save();
    }

    pixelCanvas.addEventListener('pointerup', endStroke);
    pixelCanvas.addEventListener('pointercancel', endStroke);
    pixelCanvas.addEventListener('contextmenu', (event) => event.preventDefault());

    // The heart cursor is too big to aim with, so swap it for a crosshair over the canvas.
    pixelCanvas.addEventListener('pointerenter', () => el.cursor?.classList.add('is-hidden'));
    pixelCanvas.addEventListener('pointerleave', () => {
        el.cursor?.classList.remove('is-hidden');
        if (!stroke) {
            hover = null;
            render();
        }
    });

    // ---------- keyboard ----------

    // Drawing with the keyboard: arrows move the highlighted cell, space or enter uses the tool.
    pixelCanvas.addEventListener('keydown', (event) => {
        const moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

        if (moves[event.key]) {
            event.preventDefault();
            const [dx, dy] = moves[event.key];
            const from = hover || { x: Math.floor(size / 2), y: Math.floor(size / 2) };
            hover = { x: Math.min(size - 1, Math.max(0, from.x + dx)), y: Math.min(size - 1, Math.max(0, from.y + dy)) };
            render();
        } else if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            if (!hover) hover = { x: Math.floor(size / 2), y: Math.floor(size / 2) };
            if (applyTool(hover, false)) save();
            render();
        }
    });

    pixelCanvas.addEventListener('focus', () => {
        if (!hover) {
            hover = { x: Math.floor(size / 2), y: Math.floor(size / 2) };
            render();
        }
    });

    // Shortcuts, except while typing in a field
    document.addEventListener('keydown', (event) => {
        if (event.target.closest('input, textarea, select')) return;
        const key = event.key.toLowerCase();
        const mod = event.metaKey || event.ctrlKey;

        if (mod && key === 'z') {
            event.preventDefault();
            if (event.shiftKey) redo();
            else undo();
            return;
        }
        if (mod && key === 'y') {
            event.preventDefault();
            redo();
            return;
        }
        if (mod || event.altKey) return;

        const shortcuts = {
            b: () => setTool('pencil'),
            e: () => setTool('eraser'),
            f: () => setTool('fill'),
            i: () => setTool('picker'),
            m: toggleMirror,
            g: toggleGrid
        };
        if (shortcuts[key]) shortcuts[key]();
    });

    // ---------- start ----------

    load();
    setColor(color);
    syncButtons();
    render();
}
