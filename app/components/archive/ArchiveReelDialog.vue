<!-- Archive-only modal/player. Reka owns focus containment; motion and playback have separate lifetimes. -->
<script setup lang="ts">
import { DialogRoot, DialogTrigger, DialogPortal, DialogContent, DialogTitle, DialogDescription } from "reka-ui";
import { archiveReel } from "~/data/reel";
import { createAnimationScope } from "~/utils/motion/scope";
import { motionDurations } from "~/utils/motion/tokens";

const { t } = useI18n();
const { reelOpen, setReelOpen } = useOverlayState();
const { isNavigating } = usePageTransition();
const reduced = usePreferredReducedMotion();

const surface = useTemplateRef<HTMLElement>("surface");
const trigger = useTemplateRef<HTMLButtonElement>("trigger");
const closeButton = useTemplateRef<HTMLButtonElement>("closeButton");
const video = useTemplateRef<HTMLVideoElement>("video");
const closing = shallowRef(false);

const active = computed(() => reelOpen.value && !closing.value && !isNavigating.value);
const { blocked, failed, play, pause, retry } = useReelPlayback(video, active);
const effects = createAnimationScope();

let disposed = false;

/** Fade one modal surface; cancellation settles its waiter before another animation takes ownership. */
async function fade(opacity: number, duration: number) {
    effects.cancel();
    if (!surface.value) return true;
    return effects.run(surface.value, { opacity, duration: reduced.value === "reduce" ? 1 : duration, ease: "inOut(3)" });
}

/** Focus the persistent close control instead of the native player's browser-dependent first control. */
async function opened(event: Event) {
    event.preventDefault();
    await nextTick();
    if (disposed || closing.value) return;
    closeButton.value?.focus({ preventScroll: true });
    await fade(1, motionDurations.menuBackground);
}

/** Keep focus/scroll containment mounted through exit, pausing sound before any fade begins. */
async function requestOpen(open: boolean) {
    if (disposed) return;
    if (open) {
        if (isNavigating.value || reelOpen.value) return;
        effects.revert();
        closing.value = false;
        setReelOpen(true);
    }
    else if (reelOpen.value && !closing.value) {
        closing.value = true;
        pause();
        if (await fade(0, motionDurations.overlayExit) && !disposed) {
            setReelOpen(false);
            closing.value = false;
            effects.revert();
        }
    }
}

/** Restore keyboard focus without native focus scrolling; a departing trigger must not reclaim it. */
async function restoreFocus(event: Event) {
    event.preventDefault();
    await nextTick();
    if (!isNavigating.value && !disposed) trigger.value?.focus({ preventScroll: true });
}

onBeforeRouteLeave(() => pause());
onBeforeUnmount(() => {
    disposed = true;
    pause();
    effects.revert();
    setReelOpen(false);
});
</script>

<template>
    <DialogRoot
        :open="reelOpen"
        @update:open="requestOpen"
    >
        <DialogTrigger as-child>
            <button
                ref="trigger"
                type="button"
                class="action-link action-link--small"
                data-reveal
                data-reel-trigger
            >
                <span class="min-w-0">{{ t('pages.archive.reel.open') }}</span>
                <Icon
                    name="material-symbols:play-arrow-outline"
                    class="size-5 shrink-0"
                    aria-hidden="true"
                />
            </button>
        </DialogTrigger>
        <DialogPortal>
            <DialogContent
                v-if="reelOpen"
                force-mount
                as-child
                @open-auto-focus="opened"
                @close-auto-focus="restoreFocus"
            >
                <div
                    ref="surface"
                    class="reel-overlay fixed inset-0 z-media-overlay flex h-dvh items-center justify-center bg-paper"
                    data-reel-overlay
                    data-lenis-prevent
                    @click.self="requestOpen(false)"
                >
                    <DialogTitle class="sr-only">
                        {{ t('pages.archive.reel.title') }}
                    </DialogTitle>
                    <DialogDescription class="sr-only">
                        {{ t('pages.archive.reel.description') }}
                    </DialogDescription>
                    <button
                        ref="closeButton"
                        type="button"
                        class="reel-close absolute flex min-h-11 items-center gap-3 px-2 text-sm"
                        :aria-label="t('layouts.close')"
                        @click="requestOpen(false)"
                    >
                        {{ t('layouts.close') }}
                        <Icon
                            name="material-symbols:close"
                            class="size-6"
                            aria-hidden="true"
                        />
                    </button>
                    <div class="reel-frame relative w-full bg-surface">
                        <video
                            ref="video"
                            :src="archiveReel.src"
                            :width="archiveReel.width"
                            :height="archiveReel.height"
                            :aria-label="t('pages.archive.reel.title')"
                            controls
                            playsinline
                            preload="none"
                            class="aspect-video h-auto w-full object-contain"
                            :class="{ invisible: failed }"
                            data-archive-reel
                        />
                        <button
                            v-if="blocked && active"
                            type="button"
                            class="absolute top-1/2 left-1/2 flex min-h-11 -translate-1/2 items-center gap-3 rounded bg-paper px-5 py-3 text-sm"
                            :aria-label="t('components.media.playVideo')"
                            @click="play"
                        >
                            <Icon
                                name="material-symbols:play-arrow-outline"
                                class="size-6"
                                aria-hidden="true"
                            />
                            {{ t('components.media.play') }}
                        </button>
                        <div
                            v-if="failed"
                            class="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-surface p-5 text-center text-sm"
                            role="status"
                        >
                            <p>{{ t('components.media.unavailable') }}</p>
                            <button
                                type="button"
                                class="min-h-11 px-4 underline"
                                @click="retry"
                            >
                                {{ t('components.media.retry') }}
                            </button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>

<style scoped>
@reference "../../assets/css/foundation.css";

/* Reka merges root styles through asChild on updates. Keep initial opacity out of those
   bindings so playback/retry rendering cannot overwrite AnimeJS's live inline opacity. */
.reel-overlay {
    opacity: 0;
    --reel-height: calc(100dvh - 120px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
}

.reel-overlay {
    padding-inline: 1.25rem;
    padding-top: calc(76px + env(safe-area-inset-top, 0px));
    padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px));
}
.reel-close {
    top: calc(16px + env(safe-area-inset-top, 0px));
    right: max(20px, env(safe-area-inset-right, 0px));
}
.reel-frame {
    max-width: min(1440px, calc(var(--reel-height) * 16 / 9));
}
@variant md {
    .reel-overlay {
        padding-inline: var(--gutter);
    }
    .reel-close {
        right: var(--gutter);
    }
}
</style>
