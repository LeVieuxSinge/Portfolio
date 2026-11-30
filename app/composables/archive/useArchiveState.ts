import type { ProfileId } from "#shared/types/portfolio";
import type { ArchiveSort } from "~/types/archive";
import { archiveQuery, normalizeArchiveQuery } from "~/utils/archive";

/**
 * Own Archive-only URL updates and replacement normalization; project pages use the read-only context composable.
 * @returns Canonical state/query and update(role, sort); unknown query fields and hash are retained.
 */
export function useArchiveState() {
    const route = useRoute();
    const router = useRouter();
    const { state, query, queryReady } = useArchiveContext();

    function mergeQuery(normalized: Record<string, string>) {
        const next = { ...route.query, ...normalized };

        if (!normalized.role) delete next.role;
        return next;
    }

    /**
     * Validate selected control values and push a navigable query entry without replacing the page or resetting scroll.
     */
    function update(role: ProfileId | "", sort: ArchiveSort) {
        const next = { ...route.query, ...archiveQuery(normalizeArchiveQuery({ role, sort })) };

        if (!role) delete next.role;

        return router.push({ query: next, hash: route.hash });
    }

    watch([queryReady, () => route.fullPath], () => {
        if (import.meta.server || !queryReady.value) return;

        const normalized = query.value;

        if (route.query.role !== normalized.role || (route.query.sort !== undefined && route.query.sort !== normalized.sort)) {
            void router.replace({ query: mergeQuery(normalized), hash: route.hash });
        }
    }, { immediate: true });

    return { state, query, update };
}
