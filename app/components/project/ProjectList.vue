<!-- Render ordered rows, register exclusive list-motion ownership, and portal decorative previews outside normal flow. -->
<script setup lang="ts">
import type { Project } from "#shared/types/portfolio";
import { projectPath } from "#shared/utils/catalog";

const props = defineProps<{
    /** Already ordered collection; the list never re-sorts authored membership. */
    projects: readonly Project[];
    /** Work/Archive row density and whether filter updates use layout animation. */
    variant: "work" | "archive";
    /** Canonical browsing context forwarded to project links; locale changes preserve it. */
    query?: Record<string, string>;
    /** Localized accessible name for the complete collection section. */
    label: string;
}>();

const { t } = useI18n();
const localePath = useLocalePath();

const list = useTemplateRef<HTMLOListElement>("list");

const { project, image, position, show, focus, leave, clear } = useProjectPreview(() => props.projects, list);

useProjectListMotion(list, () => props.projects, props.variant);

watch(() => props.projects, clear);
</script>

<template>
    <section :aria-label="label">
        <div
            class="project-row project-row--heading px-0.75 font-mono text-10 text-muted md:px-3"
            data-reveal
        >
            <span>#</span><span>{{ t('pages.project.label') }}</span>
            <span class="hidden md:block">{{ t('pages.project.role') }}</span>
            <span class="hidden md:block">{{ t('pages.project.tags') }}</span>
            <span class="text-right">{{ t('pages.project.year') }}</span>
        </div>
        <ol
            ref="list"
            data-reveal-scope="project-list"
        >
            <li
                v-for="(item, index) in projects"
                :key="item.slug"
                data-reveal
                :data-layout-id="`project-${item.slug}`"
                data-layout-row
            >
                <NuxtLink
                    :to="{ path: localePath(projectPath(item.slug)), query }"
                    class="project-row border-t border-line px-0.75 py-6 hover:bg-surface focus-visible:bg-surface md:px-3"
                    :class="variant === 'work' ? 'project-row--work' : 'project-row--archive'"
                    :data-project-slug="item.slug"
                    @pointerenter="show(item, $event)"
                    @pointermove="show(item, $event)"
                    @pointerleave="leave"
                    @focus="focus(item, $event)"
                    @blur="clear"
                >
                    <span class="font-mono text-10 text-muted">{{ String(index + 1).padStart(2, '0') }}</span>
                    <h2
                        data-reveal
                        class="project-name min-w-0"
                    >{{ item.title }}</h2>
                    <span class="hidden flex-wrap items-start gap-1.75 md:flex">
                        <ProfileBadge
                            v-for="profile in item.profiles"
                            :key="profile"
                            :profile="profile"
                        />
                    </span>
                    <span class="hidden flex-wrap items-start gap-1.75 md:flex">
                        <TagBadge
                            v-for="tag in item.tags"
                            :key="tag"
                            :tag="tag"
                            :label="item.tagLabels?.[tag]"
                        />
                    </span>
                    <span class="text-right font-mono text-10 text-muted md:text-xs">{{ item.year }}</span>
                </NuxtLink>
            </li>
        </ol>
    </section>
    <ClientOnly>
        <Teleport to="body">
            <div
                v-if="project"
                aria-hidden="true"
                class="pointer-events-none fixed inset-0 z-project-preview overflow-hidden"
            >
                <div
                    class="absolute top-0 left-0 origin-left will-change-transform"
                    data-project-preview
                    :style="{ width: `${position.width}px`, transform: `translate3d(${position.x}px,${position.y}px,0) rotate(${position.rotation}deg)` }"
                >
                    <img
                        :src="image"
                        alt=""
                        class="w-full object-contain"
                        :style="{ maxHeight: `${position.maxHeight}px` }"
                        decoding="async"
                        @error="clear"
                    >
                </div>
            </div>
        </Teleport>
    </ClientOnly>
</template>

<style scoped>
@layer components {
    /* Work/Archive share columns. Mobile removes role/tool cells from layout and the accessibility tree. */
    .project-row {
        display: grid;
        grid-template-columns: 32px minmax(0, 1.2fr) minmax(0, 1.1fr) minmax(0, 1.25fr) 50px;
        gap: 28px;
        align-items: center;
        min-width: 0;
    }
    .project-row--work {
        min-height: 230px;
    }
    .project-row--archive {
        min-height: 130px;
    }
    .project-row--heading {
        min-height: 50px;
    }
    .project-name {
        font-size: 49px;
        font-weight: 650;
        letter-spacing: -0.035em;
        line-height: 1.15;
    }
    .project-row--archive .project-name {
        font-size: 24px;
        letter-spacing: -0.02em;
        line-height: 1.3;
    }
    @media (min-width: 701px) and (max-width: 1000px) {
        .project-row {
            grid-template-columns: 28px minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1fr) 42px;
            gap: 16px;
        }
        .project-name {
            font-size: 35px;
        }
    }
    @media (max-width: 700px) {
        .project-row {
            grid-template-columns: 25px minmax(0, 1fr) 43px;
            gap: 12px;
        }
        .project-row--work, .project-row--archive {
            min-height: 115px;
        }
        .project-row--heading {
            min-height: 44px;
        }
        .project-name {
            font-size: 27px;
            overflow-wrap: anywhere;
        }
        .project-row--archive .project-name {
            font-size: 21px;
        }
    }

    @media (max-width: 360px) {
        .project-name {
            font-size: 24px;
        }
    }
}
</style>
