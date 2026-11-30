<!-- Understated shared identity/attribution; wording stays in the active locale and identity data stays in site.ts. -->
<script setup lang="ts">
import { site } from "#shared/data/site";

const { t } = useI18n();
</script>

<template>
    <footer
        data-reveal
        class="flex flex-wrap justify-between gap-x-5 gap-y-2 pt-10 pb-8.75 font-mono text-10 leading-relaxed text-muted max-md:pr-19"
    >
        <span>© {{ site.copyrightYear }} {{ site.name }}</span>
        <span>{{ t('layouts.madeWith') }}</span>
    </footer>
</template>
