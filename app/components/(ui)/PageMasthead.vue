<!-- Collection/About display heading with optional introduction and a count aligned independently of text fitting. -->
<script setup lang="ts">
import type { VNode } from "vue";

const props = defineProps<{
    /** Localized display heading; fitting preserves one line where the masthead design requires it. */
    title: string;
    /** Optional upper introduction; its presence controls the heading's vertical spacing. */
    note?: string;
    /** Optional collection size; undefined hides the counter while zero remains meaningful. */
    count?: number;
}>();

defineSlots<{
    /** Optional action before the introduction on mobile, beside it on desktop. */
    leadingAction?: () => VNode[];
}>();

const titleElement = useTemplateRef<HTMLElement>("titleElement");

const { fit } = useFitText(titleElement);

watch(() => props.title, () => nextTick(fit));
</script>

<template>
    <div
        class="pt-11.25 md:pt-17"
        :class="note ? 'mb-22.5 md:mb-37.5' : 'mb-20 md:mb-37.5'"
    >
        <div
            v-if="$slots.leadingAction"
            class="flex flex-col items-start gap-5 md:flex-row md:justify-between md:gap-8"
        >
            <div class="min-w-0 md:flex-1">
                <slot name="leadingAction" />
            </div>
            <p
                v-if="note"
                data-reveal
                class="max-w-87.5 text-15 leading-relaxed md:w-87.5 md:shrink-0 md:text-base"
            >
                {{ note }}
            </p>
        </div>
        <p
            v-else-if="note"
            data-reveal
            class="ml-auto max-w-87.5 text-15 leading-relaxed md:text-base"
        >
            {{ note }}
        </p>
        <div
            class="relative"
            :class="note ? 'mt-12 md:mt-16' : ''"
        >
            <h1
                data-reveal
                class="masthead-title display-type min-w-0 text-[15.2vw]"
                :class="{ 'masthead-title--counted': count !== undefined }"
            >
                <span
                    ref="titleElement"
                    data-text-reveal
                    class="inline-block whitespace-nowrap"
                >{{ title }}</span>
            </h1>
            <span
                v-if="count !== undefined"
                data-reveal
                class="absolute top-[1.2em] right-0 mt-1 font-mono text-11 text-muted md:top-[2.4em]"
            >({{ String(count).padStart(2, '0') }})</span>
        </div>
    </div>
</template>

<style scoped>
@reference "../../assets/css/foundation.css";

.masthead-title--counted {
    width: calc(100% - 38px);
}
@variant md {
    .masthead-title {
        font-size: clamp(90px, 12.4vw, 194px);
    }
    .masthead-title--counted {
        width: calc(100% - 48px);
    }
}
</style>
