<!-- Render the five authored CV categories and explicit localized organization names without sorting or rewording facts. -->
<script setup lang="ts">
import { cvGroups } from "~/data/about";

const { t, locale } = useI18n();
</script>

<template>
    <section
        class="section-space"
        aria-labelledby="cv-heading"
    >
        <h2
            id="cv-heading"
            data-reveal
            class="section-label"
        >
            {{ t('pages.about.cvTitle') }}
        </h2>
        <div class="space-y-12">
            <section
                v-for="group in cvGroups"
                :key="group.id"
            >
                <h3
                    data-reveal
                    class="mb-3 text-sm font-semibold md:text-base"
                >
                    {{ t(`pages.about.cvSections.${group.id}`) }}
                </h3>
                <dl>
                    <div
                        v-for="entry in group.entries"
                        :key="entry.id"
                        data-reveal
                        class="cv-entry grid gap-x-4 gap-y-2.25 border-b border-line py-5 [overflow-wrap:anywhere] md:gap-8.75 md:py-6"
                    >
                        <dt class="font-mono text-10 leading-relaxed text-muted md:text-xs">
                            {{ entry.dates }}
                        </dt>
                        <dd class="text-sm leading-relaxed md:text-base">
                            {{ t(entry.titleKey) }}
                        </dd>
                        <dd class="col-start-2 text-xs leading-relaxed text-muted max-cv-single-column:col-start-1 md:col-start-auto md:text-sm">
                            {{ entry.organizationLabels?.[locale] || entry.organization }}<template v-if="entry.location">
                                · {{ entry.location }}
                            </template>
                        </dd>
                    </div>
                </dl>
            </section>
        </div>
    </section>
</template>

<style scoped>
@reference "../../assets/css/foundation.css";

.cv-entry {
    grid-template-columns: 85px minmax(0, 1fr);
}
@variant max-cv-single-column {
    .cv-entry {
        grid-template-columns: minmax(0, 1fr);
    }
}
@variant md {
    .cv-entry {
        grid-template-columns: 130px minmax(0, 1fr) minmax(0, 1.4fr);
    }
}
</style>
