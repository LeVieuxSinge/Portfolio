import type { Locale } from "../../shared/types/portfolio.ts";

/** Authored CV facts; translated titles are referenced rather than duplicated. */
export interface CvEntry {
    /** Stable identifier within its CV category. */
    id: string;
    /** Authored display range; kept as text rather than parsed or inferred. */
    dates: string;
    /** Canonical proper name of the institution/company/event. */
    organization: string;
    /** Explicit localized proper names where the existing content supplies them. */
    organizationLabels?: Partial<Record<Locale, string>>;
    /** Optional display location, with original spelling retained. */
    location?: string;
    /** Bilingual role/qualification/participation label. */
    titleKey: string;
}

/** One of the five ordered CV categories rendered by About. */
export interface CvGroup {
    /** Category key also used under `pages.about.cvSections`. */
    id: "experiences" | "education" | "awards" | "teaching" | "publicPresence";
    /** Authored display order; entries are not automatically date-sorted. */
    entries: readonly CvEntry[];
}
