<!-- Fine-pointer decoration bound to this span ref; dimensions are shared with project-preview alignment. -->
<script setup lang="ts">
import { cursorGeometry } from "#shared/utils/preview";

const icon = useTemplateRef<HTMLElement>("icon");
const { t, locale } = useI18n();
const { point, pressed } = usePointerTracker();
const action = useCursorAction();
const pathId = useId();
const textRadius = cursorGeometry.diameter / 2 + 5;
const ringSize = 2 * (textRadius + 10);
const fontSize = 7.5;
const letterSpacing = 0.7;
const textPath = `M 0 ${-textRadius} A ${textRadius} ${textRadius} 0 1 1 0 ${textRadius} A ${textRadius} ${textRadius} 0 1 1 0 ${-textRadius}`;

const actionLabels = computed(() => ({
    press: t("pages.home.device.pressGuide"),
    hold: t("pages.home.device.holdGuide"),
    toggle: t("pages.home.device.toggleGuide"),
    drag: t("pages.home.device.dragGuide"),
    tilt: t("pages.home.device.tiltGuide"),
    rotate: t("pages.home.device.rotateGuide"),
    unplug: t("pages.home.device.unplugGuide"),
    detach: t("pages.home.device.detachGuide"),
    draw: t("pages.home.device.drawGuide"),
}));
const label = computed(() => action.value ? actionLabels.value[action.value].toLocaleUpperCase(locale.value) : "");
// Keep the last word in the SVG while its opacity falls on leave or press.
const displayedLabel = computed<string>(previous => label.value || previous || "");
const showLabel = computed(() => !!label.value && !!point.value && !pressed.value);
const labelCount = computed(() => {
    const wordWidth = displayedLabel.value.length * (fontSize * 0.6 + letterSpacing);
    const circumference = 2 * Math.PI * textRadius;
    return [4, 2].find(count => (wordWidth + 8) * count <= circumference) ?? 1;
});

useCursorMotion(icon);
</script>

<template>
    <div
        class="fixed top-0 left-0 w-dvw h-dvh z-custom-cursor pointer-events-none"
    >
        <span
            ref="icon"
            :style="{ width: `${cursorGeometry.diameter}px`, height: `${cursorGeometry.diameter}px` }"
            aria-hidden="true"
            class="absolute border border-ink -translate-x-1/2 -translate-y-1/2 rounded-full"
        >
            <svg
                class="cursor-label"
                :class="{ 'cursor-label--visible': showLabel }"
                :width="ringSize"
                :height="ringSize"
                :viewBox="`${-ringSize / 2} ${-ringSize / 2} ${ringSize} ${ringSize}`"
                focusable="false"
            >
                <defs>
                    <path
                        :id="pathId"
                        :d="textPath"
                    />
                </defs>
                <text
                    v-for="index in labelCount"
                    :key="index"
                    :font-size="fontSize"
                    :letter-spacing="letterSpacing"
                    text-anchor="middle"
                >
                    <textPath
                        :href="`#${pathId}`"
                        :startOffset="`${(index - 0.5) * 100 / labelCount}%`"
                    >{{ displayedLabel }}</textPath>
                </text>
            </svg>
        </span>
    </div>
</template>

<style scoped>
.cursor-label {
    position: absolute;
    top: 50%;
    left: 50%;
    translate: -50% -50%;
    transform-origin: center;
    opacity: 0;
    transition: opacity 120ms ease-out;
    animation: cursor-label-spin 18s linear infinite paused;
}

.cursor-label--visible {
    opacity: 1;
    animation-play-state: running;
}

.cursor-label text {
    font-family: var(--font-mono);
    fill: var(--color-ink);
    stroke: var(--color-paper);
    stroke-width: 1px;
    stroke-linejoin: round;
    paint-order: stroke;
}

@keyframes cursor-label-spin {
    to { rotate: 1turn; }
}
</style>
