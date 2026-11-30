import type { Ref } from "vue";

/** Native controls own manual playback; blocked requests and failures need supplementary UI. */
type ReelPlaybackState = "idle" | "playing" | "paused" | "blocked" | "failed";

/**
 * Own audible reel playback, native events, explicit recovery, and source cleanup.
 * @param video Conditional dialog-owned player; every new element starts at the beginning.
 * @param active False during closing/navigation; resuming eligibility never resumes sound automatically.
 * @returns Read-only recovery flags and explicit play/pause/retry actions.
 */
export function useReelPlayback(video: Ref<HTMLVideoElement | null>, active: Readonly<Ref<boolean>>) {
    const visibility = useDocumentVisibility();
    const state = shallowRef<ReelPlaybackState>("idle");

    const blocked = computed(() => state.value === "blocked");
    const failed = computed(() => state.value === "failed");

    let request = 0;
    let disposed = false;

    /** Stop sound synchronously and invalidate pending play results without scheduling an automatic resume. */
    function pause() {
        request++;
        video.value?.pause();
    }

    /** Attempt audible playback; stale rejections after dismissal or retry cannot replace current state. */
    async function play() {
        const media = video.value;
        if (!media || disposed || failed.value || !active.value || visibility.value !== "visible") return;
        const token = ++request;
        try {
            await media.play();
            if (disposed || !active.value || visibility.value !== "visible") media.pause();
        }
        catch (cause) {
            if (disposed || token !== request) return;
            const sourceFailure = media.error || (cause instanceof DOMException && !["NotAllowedError", "AbortError"].includes(cause.name));
            state.value = sourceFailure ? "failed" : "blocked";
        }
    }

    /** Retry the same retained source after a loading error, using an explicit visitor action. */
    function retry() {
        pause();
        state.value = "idle";
        video.value?.load();
        void play();
    }

    /** Release network/decoder resources after the dialog removes its player or Archive unmounts. */
    function release(media: HTMLVideoElement) {
        request++;
        media.pause();
        media.removeAttribute("src");
        media.load();
    }

    useEventListener(video, "play", () => {
        if (!active.value || visibility.value !== "visible") return pause();
        state.value = "playing";
    });
    useEventListener(video, "pause", () => {
        if (!failed.value && !blocked.value) state.value = "paused";
    });
    useEventListener(video, "ended", () => {
        state.value = "paused";
    });
    useEventListener(video, "error", () => {
        request++;
        state.value = "failed";
    });

    // Each opening creates a new native player. No canplay listener may restart a manually paused reel.
    watch(video, (media, previous) => {
        if (previous) release(previous);
        if (!media || disposed) return;
        state.value = "idle";
        media.muted = false;
        media.currentTime = 0;
        if (visibility.value === "visible") void play();
        else state.value = "blocked";
    }, { flush: "post" });

    watch(active, (allowed) => {
        if (!allowed) pause();
    }, { flush: "sync" });
    watch(visibility, (value) => {
        if (value !== "visible") {
            pause();
            if (!failed.value) state.value = "blocked";
        }
    }, { flush: "sync" });

    onBeforeUnmount(() => {
        disposed = true;
        if (video.value) release(video.value);
    });

    return { blocked, failed, play, pause, retry };
}
