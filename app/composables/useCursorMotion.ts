import { createAnimatable } from "animejs";
import type { Ref } from "vue";
import { cursorGeometry } from "#shared/utils/preview";
import { motionDurations } from "~/utils/motion/tokens";

/**
 * Animate a component-owned cursor element from the shared pointer tracker.
 * @param element Mounted cursor span; no global ID lookup is used.
 * @returns No public state; the component lifecycle reverts its AnimeJS handle.
 */
export function useCursorMotion(element: Ref<HTMLElement | null>) {
    const { point, target, pressed } = usePointerTracker();
    const action = useCursorAction();

    let animation: ReturnType<typeof createAnimatable> | undefined;
    let scale: number = 1;

    /**
     * Follow the pointer and keep the scale animation on its original timeline during movement.
     */
    function update() {
        if (!animation) return;
        if (!point.value) return void animation.opacity!(0);

        const interactive = !!action.value || !!target.value?.closest("button, a");
        let nextScale = interactive ? cursorGeometry.hoverScale : 1;
        if (pressed.value) nextScale = cursorGeometry.pressScale;

        animation.x!(point.value.x);
        animation.y!(point.value.y);
        if (nextScale !== scale) {
            scale = nextScale;
            animation.scale!(scale);
        }
        animation.opacity!(interactive ? 1 : 0.6);
    }

    watch([point, target, pressed, action], update);

    onMounted(() => {
        if (!element.value) return;
        const duration = motionDurations.cursor;
        animation = createAnimatable(element.value, { x: duration, y: duration, scale: duration, opacity: duration, ease: "out(3)" });
        animation.scale!(scale);
        animation.opacity!(0);
        update();
    });
    onBeforeUnmount(() => animation?.revert());
}
