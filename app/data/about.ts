import type { ProfileId } from "../../shared/types/portfolio.ts";
import type { CvGroup } from "../types/about.ts";

/** Authored stack names, grouped in canonical profile order; these are publication claims for the owner to review. */
export const capabilityStacks: readonly {
    /** Profile shared with badges and capability translations. */
    profile: ProfileId;
    /** Proper tool names, preserved without translating product branding. */
    tools: readonly string[];
}[] = [
    { profile: "frontend", tools: ["Vue (Nuxt)", "Tailwind CSS", "Three.js (WebGL / WebGPU)", "Node.js"] },
    { profile: "uiux", tools: ["Figma", "Adobe XD", "Miro", "Adobe Photoshop", "Adobe Illustrator"] },
    { profile: "art", tools: ["Blender", "Unreal Engine", "Substance Painter", "Houdini"] },
    { profile: "programming", tools: ["TypeScript", "C++", "Python", "PowerShell"] },
];

/** Authored CV facts in display order; dates remain text and are not inferred from the current year. */
export const cvGroups: readonly CvGroup[] = [
    { id: "experiences", entries: [
        { id: "pixistudio", dates: "2021 — 2026", organization: "Pixistudio", location: "Montréal", titleKey: "pages.about.cv.experiences.pixistudio.title" },
        { id: "retiredAssociation", dates: "2019 — 2021", organization: "Association des Retraité.es du Cégep de Saint-Hyacinthe", titleKey: "pages.about.cv.experiences.retiredAssociation.title" },
    ] },
    { id: "teaching", entries: [
        { id: "pixistudio", dates: "2025", organization: "Pixistudio", location: "Montréal", titleKey: "pages.about.cv.teaching.pixistudio.title" },
    ] },
    { id: "education", entries: [
        { id: "computationArts", dates: "2018 — 2021", organization: "Concordia University", organizationLabels: { fr: "Université Concordia" }, location: "Montréal", titleKey: "pages.about.cv.education.computationArts.title" },
        { id: "arts", dates: "2016 — 2018", organization: "Cégep de Saint-Hyacinthe", titleKey: "pages.about.cv.education.arts.title" },
    ] },
    { id: "awards", entries: [
        { id: "fofa", dates: "2018", organization: "Concordia University", organizationLabels: { fr: "Université Concordia" }, location: "Montréal", titleKey: "pages.about.cv.awards.fofa.title" },
        { id: "arts", dates: "2018", organization: "Cégep de Saint-Hyacinthe", titleKey: "pages.about.cv.awards.arts.title" },
    ] },
    { id: "publicPresence", entries: [
        { id: "forumLaval", dates: "2025", organization: "Forum in! de Laval Innov", titleKey: "pages.about.cv.publicPresence.forumLaval.title" },
        { id: "siggraph", dates: "2022", organization: "SIGGRAPH", location: "Vancouver", titleKey: "pages.about.cv.publicPresence.siggraph.title" },
        { id: "chinaCanadaVR", dates: "2020", organization: "China Canada VR Technology Summit", titleKey: "pages.about.cv.publicPresence.chinaCanadaVR.title" },
        { id: "nousTv", dates: "2018", organization: "NousTV Saint-Hyacinthe", titleKey: "pages.about.cv.publicPresence.nousTv.title" },
    ] },
];
