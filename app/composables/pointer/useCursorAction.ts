export type CursorAction = "press" | "hold" | "toggle" | "drag" | "tilt" | "rotate" | "unplug" | "detach" | "draw";

/** Share the action under the mouse with the persistent custom cursor. */
export const useCursorAction = createSharedComposable(() => shallowRef<CursorAction>());
