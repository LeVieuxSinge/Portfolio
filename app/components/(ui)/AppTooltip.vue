<!-- Reka tooltip wrapper using its child's control as trigger; tooltip text is supplementary, not its sole accessible name. -->
<script setup lang="ts">
import { TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from "reka-ui";

defineProps<{
    /** Supplementary localized help; the wrapped control still needs its own accessible name. */
    text: string;
}>();
</script>

<template>
    <TooltipRoot>
        <TooltipTrigger as-child>
            <slot />
        </TooltipTrigger>
        <TooltipPortal>
            <TooltipContent
                class="tooltip-content"
                :side-offset="12"
                :collision-padding="20"
                side="top"
                align="end"
            >
                {{ text }}
            </TooltipContent>
        </TooltipPortal>
    </TooltipRoot>
</template>

<style>
@layer components {
    .tooltip-content {
        z-index: 80;
        border: 1px solid var(--color-line);
        border-radius: 4px;
        background: var(--color-paper);
        color: var(--color-ink);
        padding: 7px 10px;
        font: 400 11px/1.5 var(--font-sans);
        max-width: min(250px, calc(100vw - 40px));
    }
}
</style>
