import type { ContributionRoleId, Locale, ProfileId, Project } from "../types/portfolio.ts";
import { contributionProfiles, profileOrder } from "../data/site.ts";
import { localizedPath } from "./navigation.ts";

/**
 * Map original roles to unique public profiles in canonical order.
 * @param roles Retained contribution IDs; input order does not set badge order.
 * @returns A new array; neither the input roles nor shared definitions are mutated.
 */
export function deriveProfiles(roles: readonly ContributionRoleId[]): ProfileId[] {
    return profileOrder.filter(profile => roles.some(role => contributionProfiles[role] === profile));
}

/**
 * Advance through the already ordered featured projects and wrap the last Work project to the first.
 * @returns Undefined for an unknown slug or a collection with fewer than two entries.
 */
export function nextSelectedProject(sequence: readonly Project[], slug: string) {
    const index = sequence.findIndex(project => project.slug === slug);

    return index >= 0 && sequence.length > 1 ? sequence[(index + 1) % sequence.length] : undefined;
}

/**
 * Build the detail pathname from a stable slug; query and fragment stay with the caller.
 * @returns English /project paths or their /fr equivalents.
 */
export function projectPath(slug: string, locale: Locale = "en") {
    return localizedPath(`/project/${slug}`, locale);
}
