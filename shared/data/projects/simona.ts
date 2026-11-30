import type { ProjectRecord } from "../../types/portfolio.ts";

/** Authored facts and source-ordered media; derived profiles are added by the catalog aggregator. */
export default {
    slug: "simona",
    title: "Simona Configurator",
    client: "Simona American Group",
    preview: "/images/projects/simona/0.webp",
    year: 2022,

    contributions: [
        "frontenddeveloper",
        "uiuxdesigner",
    ],

    tags: [
        "sketchfab",
        "typescript",
        "nuxt",
    ],

    featuredOrder: 3,

    hero: "/images/projects/simona/4.webp",

    media: [
        {
            type: "video",
            src: "/images/projects/simona/showcase.webm",
            width: 1920,
            height: 1080,
            altKey: "pages.project.items.simona.media.0",
            poster: "/images/projects/simona/4.webp",
        },
        {
            type: "image",
            src: "/images/projects/simona/0.webp",
            width: 1920,
            height: 1080,
            altKey: "pages.project.items.simona.media.1",
        },
        {
            type: "image",
            src: "/images/projects/simona/1.webp",
            width: 1920,
            height: 1080,
            altKey: "pages.project.items.simona.media.2",
        },
        {
            type: "image",
            src: "/images/projects/simona/2.webp",
            width: 1920,
            height: 1080,
            altKey: "pages.project.items.simona.media.3",
        },
        {
            type: "image",
            src: "/images/projects/simona/3.webp",
            width: 828,
            height: 1792,
            altKey: "pages.project.items.simona.media.4",
        },
        {
            type: "image",
            src: "/images/projects/simona/4.webp",
            width: 828,
            height: 1792,
            altKey: "pages.project.items.simona.media.5",
        },
        {
            type: "image",
            src: "/images/projects/simona/5.webp",
            width: 828,
            height: 1792,
            altKey: "pages.project.items.simona.media.6",
        },
        {
            type: "image",
            src: "/images/projects/simona/6.webp",
            width: 828,
            height: 1792,
            altKey: "pages.project.items.simona.media.7",
        },
    ],

    links: [
        {
            labelKey: "pages.project.items.simona.links.0",
            url: "https://boltaron.com/configurators/simona/holster/index.html/",
        },
        {
            labelKey: "pages.project.items.simona.links.1",
            url: "https://boltaron.com/configurators/simona/aircraft_seat/index.html/",
        },
    ],

    contentKey: "pages.project.items.simona",
    creditsKey: "pages.project.items.simona.credits",
} satisfies ProjectRecord;
