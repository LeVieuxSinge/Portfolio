<!-- Shared home link and four-color logo; desktop identity copy remains hidden at compact widths. -->
<script setup lang="ts">
import { site } from "#shared/data/site";

const { t } = useI18n();
const localePath = useLocalePath();
</script>

<template>
    <NuxtLink
        :to="localePath('/')"
        class="flex min-h-11 min-w-0 items-center gap-3 md:gap-3.5"
        :aria-label="t('layouts.homeLabel')"
    >
        <ProfileLogo class="size-5.75 shrink-0 md:size-7" />
        <span class="hidden min-w-0 flex-col gap-0.5 md:flex">
            <span class="text-11 leading-snug font-semibold md:text-13">{{ site.name }}</span>
            <span class="font-mono text-8 leading-normal text-muted md:text-10">{{ t('layouts.descriptor') }}</span>
        </span>
    </NuxtLink>
</template>
