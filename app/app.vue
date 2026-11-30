<!-- Persistent document shell: one header, modal/cover accessibility boundaries, and one entry loader. -->
<script setup lang="ts">
import { TooltipProvider } from "reka-ui";

const { t } = useI18n();
const { isLoading, complete } = useLoading();
const { reelOpen, blockingOverlayOpen } = useOverlayState();
const { pageCovered } = usePageTransition();
const isFinePointer = useMediaQuery("(hover: hover) and (pointer: fine)");
const reduced = usePreferredReducedMotion();
const mounted = useMounted();

const entryPending = computed(() => mounted.value && isLoading.value);
const contentBlocked = computed(() => blockingOverlayOpen.value || entryPending.value || pageCovered.value);

useHead({ noscript: [{ innerHTML: "<style>[data-entry-loader]{display:none!important}</style>" }] });

// Setup runs after Nuxt i18n has loaded the active messages; later hooks resolve route and DOM milestones.
complete("locale");

const stopReadiness = useNuxtApp().hook("page:finish", () => complete("route"));

onBeforeUnmount(stopReadiness);
onMounted(() => complete("shell"));
</script>

<template>
    <TooltipProvider :delay-duration="250">
        <NuxtRouteAnnouncer />
        <a
            href="#main"
            :inert="contentBlocked || undefined"
            class="fixed top-2 left-2 z-90 -translate-y-24 bg-ink px-4 py-3 text-paper focus:translate-y-0"
        >{{ t('layouts.skipToContent') }}</a>
        <SiteHeader :blocked="entryPending || pageCovered || reelOpen" />
        <div
            :inert="contentBlocked || undefined"
            :aria-busy="entryPending || undefined"
        >
            <div class="min-h-svh pt-(--header-height)">
                <NuxtPage />
            </div>
        </div>
        <div
            v-if="pageCovered"
            class="fixed inset-0 z-page-cover bg-paper"
            style="opacity: 0"
            aria-hidden="true"
            data-page-cover
        />
        <ClientOnly>
            <AnimatedNoise />
            <CustomCursor v-if="isFinePointer && reduced !== 'reduce' && !reelOpen" />
        </ClientOnly>
        <LoadingView v-if="isLoading" />
    </TooltipProvider>
</template>
