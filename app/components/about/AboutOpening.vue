<!-- Compose the shared portrait, activity/motivation lists, and three localized personal chapters. -->
<script setup lang="ts">
import { site } from "#shared/data/site";

const { t } = useI18n();

const activities = ["web", "graphics", "design", "games", "tools"];
const statements = ["artAndTechnology", "problemSolving", "continuousLearning"];
const motivations = ["procedural", "automation", "simulation", "optimization", "aesthetics", "organization"];
</script>

<template>
    <div class="about-opening grid min-w-0 gap-16.25 md:gap-25">
        <aside class="grid min-w-0 grid-cols-2 gap-8 md:block">
            <img
                data-reveal
                :src="site.portrait.src"
                :alt="site.name"
                class="col-span-2 mb-1 w-full grayscale md:mb-10"
                :width="site.portrait.width"
                :height="site.portrait.height"
            >
            <div class="min-w-0 md:mb-9">
                <h2
                    data-reveal
                    class="eyebrow mb-3.5"
                >
                    {{ t('pages.about.whatIDoHeading') }}
                </h2>
                <ul class="space-y-1 text-sm leading-relaxed">
                    <li
                        v-for="key in activities"
                        :key="key"
                        data-reveal
                    >
                        {{ t(`pages.about.activities.${key}`) }}
                    </li>
                </ul>
            </div>
            <div class="min-w-0">
                <h2
                    data-reveal
                    class="eyebrow mb-3.5"
                >
                    {{ t('pages.about.whatMotivates') }}
                </h2>
                <ul class="space-y-1 text-sm leading-relaxed">
                    <li
                        v-for="key in motivations"
                        :key="key"
                        data-reveal
                    >
                        {{ t(`pages.about.motivations.${key}`) }}
                    </li>
                </ul>
            </div>
        </aside>
        <section
            class="min-w-0 space-y-25 md:space-y-40"
            :aria-label="t('pages.about.chapter')"
        >
            <article
                v-for="(statement, index) in statements"
                :key="statement"
            >
                <p
                    data-reveal
                    class="eyebrow mb-8"
                >
                    0{{ index + 1 }} / {{ t('pages.about.chapter') }}
                </p>
                <h2
                    data-reveal
                    class="about-statement display-type mb-8 text-29 [overflow-wrap:anywhere] max-mobile-small:text-25 md:mb-10"
                >
                    {{ t(`pages.about.statements.${statement}.title`) }}
                </h2>
                <p
                    data-reveal
                    class="max-w-[65ch] text-15 leading-[1.75] md:text-17"
                >
                    {{ t(`pages.about.statements.${statement}.body`) }}
                </p>
            </article>
        </section>
    </div>
</template>

<style scoped>
@reference "../../assets/css/foundation.css";

@variant md {
    .about-opening {
        grid-template-columns: minmax(200px, 1fr) minmax(0, 3.15fr);
    }
    .about-statement {
        font-size: clamp(34px, 3.25vw, 52px);
    }
}
</style>
