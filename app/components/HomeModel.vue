<script setup lang="ts">
import type { createHomeScene } from "~/utils/home-model";
import { createAnimationScope } from "~/utils/motion/scope";
import { motionDurations, pageElementReveal } from "~/utils/motion/tokens";

const layer = useTemplateRef("layer");
const canvas = useTemplateRef("canvas");
const drawingCanvas = useTemplateRef("drawingCanvas");
const app = useNuxtApp();
const { t } = useI18n();
const loading = useLoading();
const { blockingOverlayOpen } = useOverlayState();
const { isNavigating } = usePageTransition();
const assetBase = useRuntimeConfig().app.baseURL;
const reduced = usePreferredReducedMotion();
const visibility = useDocumentVisibility();
const desktopPointer = useMediaQuery("(min-width: 43.8125rem) and (hover: hover) and (pointer: fine)");
const mobileView = useMediaQuery("(width < 43.8125rem), (pointer: coarse)");
const { point } = usePointerTracker();
const cursorAction = useCursorAction();
const canOrbit = computed(() => desktopPointer.value && !mobileView.value);
const pointer = computed(() => canOrbit.value && reduced.value !== "reduce" ? point.value : null);
const releaseEntry = import.meta.client ? loading.holdEntry() : undefined;
const entrance = createAnimationScope();
const entryModelTimeout = 8000;
const labels = computed(() => ({
    PowerKnob: t("pages.home.device.power"),
    PowerPlug: t("pages.home.device.plug"),
    Pencil: t("pages.home.device.pencil"),
    PrimaryButton: t("pages.home.device.primary"),
    SecondaryButton: t("pages.home.device.secondary"),
    MetaButton01: t("pages.home.device.meta1"),
    MetaButton02: t("pages.home.device.meta2"),
    MetaButton03: t("pages.home.device.meta3"),
    MetaButton04: t("pages.home.device.meta4"),
    Joystick: t("pages.home.device.joystick"),
    SliderKnob: t("pages.home.device.slider"),
    SoundKnob: t("pages.home.device.sound"),
    SpeedKnob: t("pages.home.device.speed"),
}));

let scene: Awaited<ReturnType<typeof createHomeScene>>;
let load: AbortController | undefined;
let entryTimeout: ReturnType<typeof setTimeout> | undefined;
let observer: ResizeObserver | undefined;
let unregister: (() => void) | undefined;
let revealMode: "waiting" | "animated" | "static" = "waiting";
const revealed = shallowRef(false);
const toggles = shallowReactive<Partial<Record<string, boolean>>>({ PowerKnob: false, PowerPlug: true, Pencil: true });
const interactive = computed(() => revealed.value && !loading.isLoading.value && !isNavigating.value
    && !blockingOverlayOpen.value && visibility.value !== "hidden");
let drag: { pointerId: number; x: number; y: number; control: boolean } | undefined;
let guidePoint: { x: number; y: number } | undefined;
const pickHoveredControl = useThrottleFn(() => {
    if (guidePoint && interactive.value && !drag) updateCursorAction(guidePoint.x, guidePoint.y);
}, 60, true);

function syncMotion() {
    if (!revealed.value || visibility.value === "hidden") scene?.setMotion("paused");
    else scene?.setMotion(reduced.value === "reduce" ? "still" : "floating");
}

function syncPointer() {
    if (!scene) return;

    const position = pointer.value;
    scene.setPointer(
        position ? (2 * position.x) / window.innerWidth - 1 : 0,
        position ? 1 - (2 * position.y) / window.innerHeight : 0,
    );
}

function resize() {
    if (!scene || !layer.value) return;

    if (drag) cancelInput();
    const { clientWidth, clientHeight } = layer.value;
    const heightRatio = Number(getComputedStyle(layer.value).getPropertyValue("--home-model-height"));
    scene.resize(clientWidth, clientHeight, heightRatio, mobileView.value);
    syncPointer();
}

function controlName(target: EventTarget | null) {
    return target instanceof HTMLButtonElement ? target.dataset.modelControl : undefined;
}

function updateCursorAction(x: number, y: number) {
    const name = scene?.pickControl(x, y);
    const tool = name ? scene?.toolAction(name) : undefined;
    if (!name) cursorAction.value = undefined;
    else if (tool) cursorAction.value = tool;
    else if (name === "PowerKnob") cursorAction.value = "toggle";
    else if (name === "SecondaryButton") cursorAction.value = "hold";
    else if (name === "SliderKnob") cursorAction.value = "drag";
    else if (name === "Joystick") cursorAction.value = "tilt";
    else if (name === "SoundKnob" || name === "SpeedKnob") cursorAction.value = "rotate";
    else cursorAction.value = "press";
}

function showGuide(event: PointerEvent) {
    if (!interactive.value || drag || event.pointerType !== "mouse") return;

    guidePoint = { x: event.clientX, y: event.clientY };
    void pickHoveredControl();
}

function hideGuide() {
    cursorAction.value = undefined;
    guidePoint = undefined;
}

function beginDrag(event: PointerEvent) {
    if (!interactive.value || !scene || drag || event.button !== 0 || !event.isPrimary) return;

    const mouseOrbit = event.pointerType === "mouse" && canOrbit.value;
    const name = controlName(event.target);
    if (!mouseOrbit && !name) return;

    const { pointerId, clientX, clientY } = event;
    const control = scene.beginControl(clientX, clientY, mouseOrbit ? undefined : name);
    if (!control && !mouseOrbit) return;

    hideGuide();
    drag = { pointerId, x: clientX, y: clientY, control };
    layer.value?.setPointerCapture(pointerId);
    event.preventDefault();
}

function moveDrag(event: PointerEvent) {
    if (!drag || drag.pointerId !== event.pointerId) return;

    if (drag.control) scene?.moveControl(event.clientX, event.clientY);
    else scene?.orbitBy(event.clientX - drag.x, event.clientY - drag.y);
    drag.x = event.clientX;
    drag.y = event.clientY;
}

function finishDrag(event?: PointerEvent) {
    if (!drag || (event && drag.pointerId !== event.pointerId)) return;

    const { pointerId } = drag;
    drag = undefined;
    const releasePoint = interactive.value && event?.type === "pointerup" ? { x: event.clientX, y: event.clientY } : undefined;
    scene?.endControl(releasePoint);
    if (layer.value?.hasPointerCapture(pointerId)) layer.value.releasePointerCapture(pointerId);

    if (releasePoint && event?.pointerType === "mouse" && controlName(document.elementFromPoint(releasePoint.x, releasePoint.y))) {
        updateCursorAction(releasePoint.x, releasePoint.y);
    }
}

function cancelInput() {
    hideGuide();
    finishDrag();
    scene?.releaseControls();
}

function useControlKey(event: KeyboardEvent) {
    const name = controlName(event.target);
    if (interactive.value && name && scene?.keyControl(name, event.key, event.type === "keydown")) event.preventDefault();
}

function activateFromButton(event: MouseEvent) {
    const name = controlName(event.target);
    if (interactive.value && event.detail === 0 && name) scene?.activateControl(name);
}

function releaseFocusedControl(event: FocusEvent) {
    const name = controlName(event.target);
    if (name) scene?.releaseControls(name);
}

/** Start once both the page handoff and the first rendered frame are ready. */
function reveal() {
    const target = canvas.value;
    if (!scene || !target || revealed.value || revealMode === "waiting") return;

    revealed.value = true;
    syncMotion();
    if (revealMode === "static" || reduced.value === "reduce") {
        target.style.opacity = "1";
        return;
    }

    void entrance.run(target, {
        opacity: [0, 1], y: [pageElementReveal.offset, 0],
        duration: motionDurations.reveal, ease: pageElementReveal.ease,
    });
}

watch([reduced, visibility], syncMotion);
watch(pointer, syncPointer);
watch(mobileView, () => {
    cancelInput();
    resize();
});
watch(interactive, (ready) => {
    if (!ready) cancelInput();
});
useEventListener("blur", cancelInput);

onMounted(async () => {
    const root = layer.value;
    const target = canvas.value;
    const paper = drawingCanvas.value;
    if (!root || !target || !paper) {
        releaseEntry?.();
        return;
    }

    const controller = new AbortController();
    load = controller;
    const { signal } = controller;
    if (releaseEntry) {
        entryTimeout = setTimeout(() => {
            controller.abort();
            releaseEntry();
        }, entryModelTimeout);
    }

    unregister = app.$reveals.register(root, {
        prepare(staticSwap) {
            revealMode = staticSwap ? "static" : "animated";
            reveal();
        },
        reset() {
            entrance.revert();
            // A canceled handoff may leave this page mounted. Keep artwork already prepared for it visible.
            if (revealMode !== "waiting") revealMode = "static";
            if (revealed.value) target.style.opacity = "1";
        },
    });

    try {
        const { createHomeScene } = await import("~/utils/home-model");
        if (signal.aborted) return;

        const loaded = await createHomeScene(
            target, paper, assetBase, signal, root.querySelectorAll<HTMLButtonElement>("[data-model-control]"),
            (name, on) => {
                toggles[name] = on;
            },
        );
        if (signal.aborted) {
            loaded?.dispose();
            return;
        }
        if (!loaded) return;

        scene = loaded;
        resize();
        observer = new ResizeObserver(resize);
        observer.observe(root);
        reveal();
    }
    catch (error) {
        observer?.disconnect();
        scene?.dispose();
        scene = undefined;
        if (import.meta.dev && !signal.aborted) console.debug("[home model] Artwork unavailable", error);
    }
    finally {
        clearTimeout(entryTimeout);
        releaseEntry?.();
    }
});

onBeforeUnmount(() => {
    clearTimeout(entryTimeout);
    load?.abort();
    releaseEntry?.();
    cancelInput();
    unregister?.();
    observer?.disconnect();
    scene?.dispose();
});
</script>

<template>
    <div
        ref="layer"
        class="pointer-events-none fixed inset-0 z-0 overflow-hidden [--home-model-height:0.575] md:[--home-model-height:0.76]"
        @pointerdown="beginDrag"
        @pointermove="moveDrag"
        @pointerup="finishDrag"
        @pointercancel="finishDrag"
        @lostpointercapture="finishDrag"
    >
        <canvas
            ref="drawingCanvas"
            class="absolute inset-0 block size-full"
            aria-hidden="true"
        />
        <canvas
            ref="canvas"
            class="relative block size-full opacity-0"
            aria-hidden="true"
            data-home-model
        />
        <div
            v-show="interactive && canOrbit"
            class="pointer-events-auto absolute inset-0 cursor-grab select-none active:cursor-grabbing"
            aria-hidden="true"
            data-model-orbit
        />
        <div
            v-show="interactive"
            class="absolute inset-0"
            role="group"
            :aria-label="t('pages.home.device.controls')"
            @click="activateFromButton"
            @keydown="useControlKey"
            @keyup="useControlKey"
            @focusout="releaseFocusedControl"
        >
            <button
                v-for="(label, name) in labels"
                :key="name"
                type="button"
                class="pointer-events-auto absolute top-0 left-0 touch-none rounded-sm focus-visible:outline-2 focus-visible:outline-ink"
                :aria-label="label"
                :aria-pressed="toggles[name]"
                :data-model-control="name"
                @pointerenter="showGuide"
                @pointermove="showGuide"
                @pointerleave="hideGuide"
            />
        </div>
    </div>
</template>
