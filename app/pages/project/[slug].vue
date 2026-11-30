<!-- Use one template for all projects, preserving leading media, ordered galleries, and browsing context. -->
<script setup lang="ts">
import { projects } from "#shared/data/projects";
import { site } from "#shared/data/site";

// A different slug mounts a fresh media/reveal lifecycle; query-only Archive context keeps this page instance.
definePageMeta({ key: route => route.path });

const route = useRoute();
const { t } = useI18n();
const { state } = useArchiveContext();

const project = computed(() => projects.find(item => item.slug === route.params.slug));

// Validate before rendering facts/media; unknown slugs enter Nuxt’s localized error boundary.
if (!project.value) throw createError({ statusCode: 404, statusMessage: "Project not found" });
usePageSeo(() => project.value?.title || t("pages.error.title"), () => project.value ? t(`${project.value.contentKey}.summary`) : t("pages.error.description"), () => project.value?.hero || site.portrait.src);
</script>

<template>
    <main
        v-if="project"
        id="main"
        tabindex="-1"
        class="page-gutter"
    >
        <div class="pt-11.25 md:pt-17">
            <p
                data-reveal
                class="eyebrow mb-6"
            >
                {{ t(project.featuredOrder !== undefined ? 'pages.project.selected' : 'pages.project.archived') }}
            </p>
            <h1
                data-reveal
                class="display-type project-title text-[10.8vw] wrap-anywhere"
            >
                <span
                    data-text-reveal
                    class="whitespace-normal"
                >{{ project.title }}</span>
            </h1>
            <ProjectFacts :project="project" />
        </div>
        <ul
            v-if="project.links.length"
            class="mt-8 mb-10 flex flex-wrap gap-x-8 gap-y-3 md:mt-10 md:mb-15"
        >
            <li
                v-for="link in project.links"
                :key="link.url"
                data-reveal
            >
                <ActionLink
                    data-reveal
                    :to="link.url"
                    external
                    size="small"
                >
                    {{ t(link.labelKey) }}
                </ActionLink>
            </li>
        </ul>
        <div :class="project.links.length ? '' : 'mt-10 md:mt-15'">
            <ProjectMedia
                v-if="project.media[0]"
                :media="project.media[0]"
                eager
            />
        </div>
        <div class="section-space mb-20 flex flex-col gap-12.5 md:mb-40 md:flex-row md:gap-25">
            <section class="min-w-0 flex-1">
                <h2
                    data-reveal
                    class="section-label"
                >
                    {{ t('pages.project.context') }}
                </h2>
                <p
                    data-reveal
                    class="max-w-[65ch] text-15 leading-[1.8] md:text-lg"
                >
                    {{ t(`${project.contentKey}.context`) }}
                </p>
            </section>
            <section class="min-w-0 flex-1">
                <h2
                    data-reveal
                    class="section-label"
                >
                    {{ t('pages.project.contribution') }}
                </h2>
                <p
                    data-reveal
                    class="max-w-[65ch] text-15 leading-[1.8] md:text-lg"
                >
                    {{ t(`${project.contentKey}.contribution`) }}
                </p>
                <p
                    v-if="project.creditsKey"
                    data-reveal
                    class="mt-6 max-w-[65ch] text-xs leading-relaxed text-muted"
                >
                    {{ t(project.creditsKey) }}
                </p>
            </section>
        </div>
        <div class="flex flex-col gap-20 md:gap-40">
            <ProjectMedia
                v-for="media in project.media.slice(1)"
                :key="media.src"
                :media="media"
            />
        </div>
        <ProjectEnding
            :project="project"
            :state="state"
        />
        <SiteFooter />
        <ScrollControl />
    </main>
</template>

<style scoped>
@reference "../../assets/css/foundation.css";

@variant md {
    .project-title {
        font-size: clamp(70px, 10.8vw, 170px);
    }
}
</style>
