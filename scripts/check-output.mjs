import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { contentRoutes, projects, selectedProjects } from "../shared/data/projects.ts";
import { site } from "../shared/data/site.ts";
import { nextSelectedProject, projectPath } from "../shared/utils/catalog.ts";
import { archiveReel } from "../app/data/reel.ts";

/** Decode the escaped text/attribute forms emitted by Vue SSR without executing generated markup. */
function decode(value) {
    return value.replaceAll("&amp;", "&").replaceAll("&quot;", "\"").replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">");
}

/** Read a generated meta value regardless of attribute order; absent tags fail the calling assertion. */
function metaContent(html, property) {
    const tag = [...html.matchAll(/<meta\b[^>]*>/g)].find(([tag]) => tag.includes(`property="${property}"`) || tag.includes(`name="${property}"`));
    return decode(tag?.[0].match(/\bcontent="([^"]*)"/)?.[1] || "");
}

// Inspect generated files directly, including readable content before hydration and source gallery order.
const output = path.resolve(".output/public");

for (const route of contentRoutes) {
    const file = path.join(output, route, "index.html");
    assert.ok(existsSync(file), `Missing generated route: ${route}`);
    const html = readFileSync(file, "utf8");
    assert.match(html, /<main\b[^>]*\bid="main"[^>]*\btabindex="-1"/, `Missing focusable main: ${route}`);
    const skipLink = html.match(/<a\b[^>]*\bhref="#main"[^>]*>/);
    assert.ok(skipLink && skipLink.index < html.indexOf("<header"), `Skip link must precede the header: ${route}`);
    assert.match(html, /<h1\b/, `Missing rendered heading: ${route}`);
    assert.match(html, /data-entry-loader/, `Missing initial loading surface: ${route}`);
    assert.match(html.slice(html.indexOf("data-entry-loader")), /<ol\b[^>]*>[\s\S]*?<li\b/, `Missing first-paint loading sentence: ${route}`);
    assert.match(html, /<noscript><style>\[data-entry-loader\]\{display:none!important\}<\/style><\/noscript>/, `Missing no-JavaScript loading fallback: ${route}`);
    assert.match(html, route.startsWith("/fr") ? /<html[^>]*lang="fr"/ : /<html[^>]*lang="en"/);
    assert.match(html, /rel="canonical"/);
    assert.match(html, /hreflang="fr-CA"/);
    assert.match(html, /property="og:image"/);
    assert.ok(metaContent(html, "description").trim(), `Empty description: ${route}`);
    assert.ok(html.includes(`href="${site.origin}${route}"`), `Incorrect canonical URL: ${route}`);
    assert.ok(!html.includes("fonts.googleapis.com"), `Runtime font request: ${route}`);
    assert.ok(!html.includes("api.iconify.design"), `Runtime icon request: ${route}`);
    assert.ok(!/\b(?:pages|layouts|components)\.[a-zA-Z]+\.[a-zA-Z]+/.test(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")), `Untranslated key in rendered HTML: ${route}`);
    // Check actual generated references too, including Nuxt's hashed scripts, styles, and local font output.
    for (const [, reference] of html.matchAll(/\b(?:src|href|poster)="(\/(?!\/)[^"]+)"/g)) {
        const pathname = decodeURIComponent(new URL(decode(reference), site.origin).pathname);
        if (/\.(?:js|mjs|css|json|webp|jpg|png|svg|ico|woff2|webm|mp4)$/.test(pathname)) {
            assert.ok(existsSync(path.join(output, pathname)), `Missing generated asset: ${route}: ${pathname}`);
        }
    }
    if (route === "/" || route === "/fr") {
        assert.ok(!html.includes("components.scroll"));
        assert.doesNotMatch(html, /<link\b[^>]*\/draco_(?:decoder|wasm_wrapper)\./, `Draco must load on demand: ${route}`);
    }
    if (route === "/archive" || route === "/fr/archive") {
        assert.match(html, /data-reel-trigger/, `Missing rendered reel action: ${route}`);
        assert.ok(html.includes(route.startsWith("/fr") ? "Voir la bande démo 2020" : "Watch the 2020 reel"));
        assert.ok(!html.includes(archiveReel.src) && !/<video\b/.test(html), `Reel must not preload before opening: ${route}`);
    }
    const slug = route.split("/project/")[1];
    if (!slug) {
        for (const property of ["og:image", "twitter:image"]) {
            assert.equal(metaContent(html, property), site.origin + site.portrait.src, `Incorrect ${property}: ${route}`);
        }
        if (route.endsWith("/about")) assert.ok(html.includes(`src="${site.portrait.src}"`), `Missing About portrait: ${route}`);
    }
    if (slug) {
        const project = projects.find(item => item.slug === slug);
        assert.match(html, /<dt\b[^>]*>\s*Client\s*<\/dt>/, `Missing Client fact: ${route}`);
        const heading = decode(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<[^>]*>/g, "").trim() || "");
        assert.equal(heading, project.title, `Incorrect project heading: ${route}`);
        const client = decode(html.match(/<dt\b[^>]*>\s*Client\s*<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/)?.[1].replace(/<[^>]*>/g, "").trim() || "");
        assert.equal(client, project.client, `Incorrect client fact: ${route}`);
        assert.equal(metaContent(html, "og:image"), site.origin + project.hero, `Incorrect project social image: ${route}`);
        let previousIndex = -1;
        for (const media of project.media) {
            const index = html.indexOf(`data-media-src="${media.src}"`);
            assert.ok(index > previousIndex, `Media order mismatch: ${route}: ${media.src}`);
            previousIndex = index;
        }
        assert.ok(!/<video[^>]*\scontrols(?:\s|=|>)/.test(html), `Unexpected video controls: ${route}`);
        if (project.featuredOrder !== undefined) {
            const next = nextSelectedProject(selectedProjects, slug);
            assert.ok(html.includes(`href="${projectPath(next.slug, route.startsWith("/fr") ? "fr" : "en")}"`), `Missing next selected project: ${route}`);
        }
    }
}
for (const route of ["projects", "fr/projects"]) {
    const html = readFileSync(path.join(output, route, "index.html"), "utf8");
    assert.match(html, /http-equiv="refresh"/);
}

const sitemap = readFileSync(path.join(output, "sitemap.xml"), "utf8");

assert.ok(existsSync(path.join(output, archiveReel.src)), "Missing retained reel in generated output");
assert.ok(existsSync(path.join(output, site.portrait.src)), "Missing relocated portrait in generated output");

assert.equal((sitemap.match(/<loc>/g) || []).length, 40);
assert.equal(readFileSync(path.join(output, "CNAME"), "utf8").trim(), "xavierchampoux.com");
assert.ok(existsSync(path.join(output, "404.html")));
assert.ok(existsSync(path.join(output, ".nojekyll")), "Missing GitHub Pages .nojekyll marker");

const fallback = readFileSync(path.join(output, "404.html"), "utf8");

assert.match(fallback, /<noscript><main/);
assert.match(fallback, /lang="fr"/);
console.log("Verified 40 rendered content routes, project facts, ordered media, locale metadata, generated asset references, redirects, sitemap, custom domain, and 404 output.");
