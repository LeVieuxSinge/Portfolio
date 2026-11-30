<script setup lang="ts">
const canvas = useTemplateRef("canvas");
const { point } = usePointerTracker();
const reduced = usePreferredReducedMotion();
const visibility = useDocumentVisibility();
const cursor = computed(() => reduced.value === "reduce" ? null : point.value);

const spacing = 36;
const rowSpacing = spacing * Math.sqrt(3) / 2;
const reach = 150;
const radius = 1.5;

type Dot = { baseX: number; baseY: number; x: number; y: number; strength: number };
let context: CanvasRenderingContext2D | null = null;
let width = 0;
let height = 0;
let rows: Dot[][] = [];

function connect(context: CanvasRenderingContext2D, dot: Dot, neighbor?: Dot) {
    if (!neighbor) return;

    const strength = Math.min(dot.strength, neighbor.strength);
    if (strength < 0.025) return;

    context.globalAlpha = strength * 0.85;
    context.beginPath();
    context.moveTo(dot.x, dot.y);
    context.lineTo(neighbor.x, neighbor.y);
    context.stroke();
}

function draw() {
    if (!context) return;

    const mouse = cursor.value;
    context.clearRect(0, 0, width, height);
    for (const row of rows) {
        for (const dot of row) {
            const dx = mouse ? mouse.x - dot.baseX : 0;
            const dy = mouse ? mouse.y - dot.baseY : 0;
            const falloff = mouse ? Math.max(0, 1 - Math.hypot(dx, dy) / reach) : 0;
            dot.strength = falloff * falloff * (3 - 2 * falloff);
            dot.x = dot.baseX + dx * dot.strength * 0.24;
            dot.y = dot.baseY + dy * dot.strength * 0.24;
        }
    }

    if (mouse) {
        for (const [rowIndex, row] of rows.entries()) {
            const next = rows[rowIndex + 1];
            const shift = rowIndex % 2;
            for (const [column, dot] of row.entries()) {
                if (!dot.strength) continue;

                // Visit each pair of adjacent dots once on the staggered grid.
                connect(context, dot, row[column + 1]);
                connect(context, dot, next?.[column + shift - 1]);
                connect(context, dot, next?.[column + shift]);
            }
        }
    }

    context.globalAlpha = 1;
    context.beginPath();
    for (const row of rows) {
        for (const dot of row) {
            const size = radius + 1.1 * dot.strength;
            context.moveTo(dot.x + size, dot.y);
            context.arc(dot.x, dot.y, size, 0, Math.PI * 2);
        }
    }
    context.fill();
}

const { resume, pause } = useRafFn(draw, { immediate: false, once: true });

function resize() {
    const element = canvas.value;
    if (!element || !context) return;

    const { clientWidth, clientHeight } = element;
    if (!clientWidth || !clientHeight || (width === clientWidth && height === clientHeight)) return;

    width = clientWidth;
    height = clientHeight;
    const pixelRatio = Math.min(window.devicePixelRatio, 1.5);
    element.width = Math.round(width * pixelRatio);
    element.height = Math.round(height * pixelRatio);
    context.setTransform(element.width / width, 0, 0, element.height / height, 0, 0);
    const color = getComputedStyle(element).getPropertyValue("--color-line").trim();
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineWidth = 0.8;
    rows = Array.from({ length: Math.ceil(height / rowSpacing) + 1 }, (_, row) => {
        const y = (row - 0.5) * rowSpacing;
        const offset = (row % 2) * spacing / 2;
        return Array.from({ length: Math.ceil(width / spacing) + 2 }, (_, column) => {
            const x = (column - 0.5) * spacing + offset;
            return { baseX: x, baseY: y, x, y, strength: 0 };
        });
    });
    draw();
}

useResizeObserver(canvas, resize);
watch([cursor, visibility], () => {
    if (visibility.value === "hidden") pause();
    else if (context) resume();
});

onMounted(() => {
    context = canvas.value?.getContext("2d") ?? null;
    resize();
});
</script>

<template>
    <canvas
        ref="canvas"
        class="pointer-events-none fixed inset-0 -z-10 block size-full"
        aria-hidden="true"
    />
</template>
