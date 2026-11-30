<!-- Choose the selected-project invitation/next action or looping Archive neighbors from preserved browsing context. -->
<script setup lang="ts">
import type { Project } from "#shared/types/portfolio";
import type { ArchiveState } from "~/types/archive";
import { projects, selectedProjects } from "#shared/data/projects";
import { nextSelectedProject, projectPath } from "#shared/utils/catalog";
import { archiveNeighbors, archiveQuery } from "~/utils/archive";

const props = defineProps<{
    /** Current catalog record; featuredOrder selects Work versus Archive closing behavior. */
    project: Project;
    /** Normalized Archive context used for looping previous/next links. */
    state: ArchiveState;
}>();

const { t } = useI18n();
const localePath = useLocalePath();

const neighbors = computed(() => archiveNeighbors(projects, props.project.slug, props.state));
const query = computed(() => archiveQuery(props.state));
const nextWork = computed(() => nextSelectedProject(selectedProjects, props.project.slug));
</script>

<template>
    <nav
        v-if="project.featuredOrder !== undefined"
        class="section-space flex flex-col justify-between gap-10 pb-20 md:flex-row md:items-center md:gap-20 md:pb-27.5"
        :aria-label="t('pages.project.selectedNavigation')"
    >
        <div class="min-w-0">
            <h2
                data-reveal
                class="mb-7.5 text-29 font-semibold tracking-[-0.025em] md:text-46"
            >
                {{ t('pages.project.more') }}
            </h2>
            <ActionLink
                data-reveal
                :to="localePath('/work')"
            >
                {{ t('pages.project.back') }}
            </ActionLink>
        </div>
        <div
            v-if="nextWork"
            class="min-w-0 self-end text-right md:ml-auto md:self-auto"
        >
            <p
                data-reveal
                class="eyebrow mb-4.5"
            >
                {{ t('pages.project.next') }}
            </p>
            <ActionLink
                data-reveal
                :to="localePath(projectPath(nextWork.slug))"
            >
                {{ nextWork.title }}
            </ActionLink>
        </div>
    </nav>
    <nav
        v-else
        class="section-space flex flex-col justify-between gap-10 pb-20 md:flex-row md:gap-20 md:pb-27.5"
        :aria-label="t('pages.project.neighbors')"
    >
        <div
            v-if="neighbors.previous"
            class="min-w-0"
        >
            <p
                data-reveal
                class="eyebrow mb-4.5"
            >
                {{ t('pages.project.previous') }}
            </p>
            <ActionLink
                data-reveal
                :to="{ path: localePath(projectPath(neighbors.previous.slug)), query }"
            >
                {{ neighbors.previous.title }}
            </ActionLink>
        </div>
        <div
            v-if="neighbors.next"
            class="min-w-0 self-end text-right md:ml-auto"
        >
            <p
                data-reveal
                class="eyebrow mb-4.5"
            >
                {{ t('pages.project.next') }}
            </p>
            <ActionLink
                data-reveal
                :to="{ path: localePath(projectPath(neighbors.next.slug)), query }"
            >
                {{ neighbors.next.title }}
            </ActionLink>
        </div>
    </nav>
</template>
