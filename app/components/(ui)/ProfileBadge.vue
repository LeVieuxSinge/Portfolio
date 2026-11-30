<!-- Reusable canonical profile label and swatch; original contribution IDs remain catalog facts. -->
<script setup lang="ts">
import type { ProfileId } from "#shared/types/portfolio";

const props = defineProps<{
    /** Canonical profile ID resolving the shared swatch and role translation. */
    profile: ProfileId;
}>();

const { t } = useI18n();

const swatches: Record<ProfileId, string> = {
    frontend: "bg-frontend",
    uiux: "bg-uiux",
    art: "bg-art",
    programming: "bg-programming",
};
</script>

<template>
    <span class="badge-shell items-center gap-1.75 px-2.5 py-1.25 text-10 text-ink">
        <span
            class="size-1.75 shrink-0"
            :class="swatches[profile]"
            aria-hidden="true"
        />
        <span class="min-w-0 [overflow-wrap:anywhere]">{{ t(`role.${props.profile}`) }}</span>
    </span>
</template>
