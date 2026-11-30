<!-- Present selected projects in catalog order and the About/CV invitation. -->
<script setup lang="ts">
import { selectedProjects } from "#shared/data/projects";

const { t } = useI18n();
const localePath = useLocalePath();

usePageSeo(() => t("pages.work.title"), () => t("pages.work.note"));
</script>

<template>
    <main
        id="main"
        tabindex="-1"
        class="page-gutter"
    >
        <PageMasthead
            :title="t('pages.work.title')"
            :note="t('pages.work.note')"
            :count="selectedProjects.length"
        />
        <ProjectList
            :projects="selectedProjects"
            variant="work"
            :label="t('pages.work.listLabel')"
        />
        <section class="section-space flex flex-col justify-between gap-10 pb-20 md:flex-row md:items-end md:gap-12.5 md:pb-27.5">
            <h2
                data-reveal
                class="max-w-125 text-29 leading-tight font-semibold tracking-[-0.035em] md:text-38"
            >
                {{ t('pages.work.invitation') }}
            </h2>
            <ActionLink
                data-reveal
                :to="localePath('/about')"
            >
                {{ t('pages.work.aboutCv') }}
            </ActionLink>
        </section>
        <SiteFooter />
        <ScrollControl />
    </main>
</template>
