/**
 * Share blocking-overlay policy without mixing the reel into menu navigation phases.
 * @returns Read-only flags and the reel owner's visibility action; state is isolated per SSR request.
 */
export function useOverlayState() {
    const { isOpen: menuOpen } = useMenu();
    const reelOpen = useState<boolean>("archive-reel-open", () => false);

    const blockingOverlayOpen = computed(() => menuOpen.value || reelOpen.value);

    /** Only ArchiveReelDialog changes this flag, retaining it throughout its closing animation. */
    function setReelOpen(open: boolean) {
        reelOpen.value = open;
    }

    return { reelOpen: readonly(reelOpen), blockingOverlayOpen, setReelOpen };
}
