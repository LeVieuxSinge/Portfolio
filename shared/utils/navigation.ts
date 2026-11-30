import type { Locale } from "../types/portfolio.ts";

/**
 * Remove only the French pathname prefix and trailing slashes.
 * @param path Pathname, not a URL containing a query or fragment.
 * @returns A locale-independent page key; root is always /.
 */
export function localizedPageKey(path: string) {
    return path.replace(/^\/fr(?=\/|$)/, "").replace(/\/+$/, "") || "/";
}

/**
 * Apply the requested locale to a pathname without duplicating /fr.
 * @param path English or French pathname.
 * @param locale Destination locale; English is the default.
 * @returns A pathname only; callers preserve query and fragment separately.
 */
export function localizedPath(path: string, locale: Locale = "en") {
    const page = localizedPageKey(path);

    return locale === "fr" ? "/fr" + (page === "/" ? "" : page) : page;
}
