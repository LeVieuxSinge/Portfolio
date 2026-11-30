<script setup lang="ts">
import { profileOrder, site } from "#shared/data/site";

const { t } = useI18n();
const localePath = useLocalePath();

usePageSeo(() => t("pages.home.title"), () => t("pages.home.introduction"));
</script>

<template>
    <main
        id="main"
        tabindex="-1"
        class="page-gutter isolate flex min-h-[calc(100svh-var(--header-height))] flex-col pb-7.5 md:pb-11.25"
    >
        <HomeGrid />
        <HomeModel />
        <h1
            data-reveal
            class="sr-only"
        >
            {{ site.name }} — {{ t('pages.home.title') }}
        </h1>
        <div
            class="min-h-20 flex-1 md:min-h-45"
            aria-hidden="true"
        />
        <div class="home-copy relative z-10 flex w-full flex-col gap-8.75 max-md:mx-auto max-md:max-w-160 md:flex-row md:items-end md:justify-between md:gap-15">
            <div class="min-w-0 md:max-w-150">
                <p
                    data-reveal
                    class="text-15 leading-[1.55] md:max-w-97.5 md:text-lg"
                >
                    {{ t('pages.home.introduction') }}
                </p>
                <ul class="mt-5.5 flex flex-wrap gap-1.75 md:mt-7 md:gap-2">
                    <li
                        v-for="profile in profileOrder"
                        :key="profile"
                        data-reveal
                        class="flex"
                    >
                        <ProfileBadge
                            :profile="profile"
                            class="max-md:px-2 max-md:py-1 max-md:text-9"
                        />
                    </li>
                </ul>
            </div>
            <nav
                :aria-label="t('pages.home.explore')"
                class="flex w-full flex-wrap gap-6 md:w-auto md:shrink-0 md:flex-nowrap md:gap-9"
            >
                <ActionLink
                    data-reveal
                    :to="localePath('/work')"
                    class="home-action max-md:min-w-0 max-md:justify-between max-md:gap-3 max-mobile-small:text-xl!"
                >
                    {{ t('layouts.navigation.work') }}
                </ActionLink>
                <ActionLink
                    data-reveal
                    :to="localePath('/about')"
                    class="home-action max-md:min-w-0 max-md:justify-between max-md:gap-3 max-mobile-small:text-xl!"
                >
                    {{ t('layouts.navigation.about') }}
                </ActionLink>
            </nav>
        </div>
    </main>
</template>

<style scoped>
@reference "../assets/css/foundation.css";

.home-copy {
    text-shadow:
        -1px -1px 1px var(--color-paper),
        1px -1px 1px var(--color-paper),
        -1px 1px 1px var(--color-paper),
        1px 1px 1px var(--color-paper);
}

@variant max-md {
    .home-action {
        flex: 1 1 calc(3.8em + 36px);
    }
}
</style>
