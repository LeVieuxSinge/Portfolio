import type { ProfileId } from "../../shared/types/portfolio.ts";

/** Canonical Archive sort query values. Ties always use stable slug order. */
export type ArchiveSort = "newest" | "oldest" | "title";

/** Normalized browsing context shared by Archive, project links, and neighbors. */
export interface ArchiveState {
    /** Empty string means all profiles; contribution-role aliases normalize here. */
    role: ProfileId | "";
    /** Missing/invalid query input resolves to `newest`. */
    sort: ArchiveSort;
}

/** A typed controlled-dropdown choice; only supplied values may be emitted. */
export interface SelectOption<T extends string> {
    /** Canonical URL/control value, independent of the translated label. */
    value: T;
    /** Current-language text displayed by both trigger and menu item. */
    label: string;
}
