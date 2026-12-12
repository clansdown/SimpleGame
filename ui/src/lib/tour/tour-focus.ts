/** Keyboard focus policy for a tour step. */
export type TourFocusMode = "tour" | "game" | "none";

/**
 * Owns focus capture, per-step focus, and terminal focus restoration.
 *
 * Focus is identified by the pair of tour id and step key. Numeric step indices
 * are intentionally not used because a replacement tour may start at the same
 * index and a first step may be waiting for a target before it gets a key.
 */
export class TourFocusController {
    private readonly getCanvas: () => HTMLCanvasElement | undefined;
    private readonly getCard: () => HTMLElement | undefined;
    private readonly overlayContains: (target: EventTarget | null) => boolean;

    private activeTourId: number | null = null;
    private previousFocus: HTMLElement | null = null;
    private focusedStepKey: string | null = null;
    private pendingStepKey: string | null = null;
    private lastMode: TourFocusMode | null = null;
    private lastStepKey: string | null = null;
    private focusToken: number = 0;
    private focusHandle: number | null = null;

    /**
     * @param getCanvas - Returns the game canvas
     * @param getCard - Returns the current tour card
     * @param overlayContains - Returns whether a target is inside the overlay
     */
    constructor(
        getCanvas: () => HTMLCanvasElement | undefined,
        getCard: () => HTMLElement | undefined,
        overlayContains: (target: EventTarget | null) => boolean
    ) {
        this.getCanvas = getCanvas;
        this.getCard = getCard;
        this.overlayContains = overlayContains;
    }

    /**
     * Registers a new active tour, preserving the original pre-tour focus when
     * one tour replaces another.
     *
     * @param tourId - Session tour identity
     */
    beginTour(tourId: number): void {
        if (this.activeTourId === tourId) return;

        if (this.activeTourId === null) {
            const active = document.activeElement;
            this.previousFocus = active instanceof HTMLElement ? active : null;
        }

        this.cancelScheduledFocus();
        this.activeTourId = tourId;
        this.focusedStepKey = null;
        this.lastMode = null;
        this.lastStepKey = null;
    }

    /**
     * Applies focus for a step.
     *
     * @param tourId - Session tour identity
     * @param stepKey - Stable step identity
     * @param mode - Resolved focus mode
     * @param cardReady - Whether the card is measured and visible
     * @param force - Refocus even when the step key is unchanged
     */
    focusStep(
        tourId: number,
        stepKey: string,
        mode: TourFocusMode,
        cardReady: boolean,
        force: boolean = false
    ): void {
        if (this.activeTourId !== tourId || stepKey.length === 0) return;
        if (!force && this.focusedStepKey === stepKey) return;

        this.lastMode = mode;
        this.lastStepKey = stepKey;

        if (mode === "none") {
            this.focusedStepKey = stepKey;
            return;
        }

        if (mode === "game") {
            const canvas = this.getCanvas();
            if (!canvas) return;
            canvas.focus();
            this.focusedStepKey = stepKey;
            return;
        }

        if (!cardReady) {
            this.cancelScheduledFocus();
            return;
        }
        if (!force && this.pendingStepKey === stepKey) return;
        const card = this.getCard();
        if (!card) return;
        this.scheduleCardFocus(tourId, stepKey, card);
    }

    /**
     * Reapplies the current focus mode after a dimmer press.
     */
    refocusCurrent(): void {
        if (this.activeTourId === null ||
            this.lastMode === null ||
            this.lastStepKey === null) {
            return;
        }
        this.focusStep(
            this.activeTourId,
            this.lastStepKey,
            this.lastMode,
            this.getCard() !== undefined,
            true
        );
    }

    /**
     * Releases focus for tour suspension without clearing pre-tour focus.
     *
     * Keeps the tour identity, previous focus, and last step focus mode so a
     * later resume can reapply focus and a terminal restore can still return to
     * the original element.
     */
    suspend(): void {
        if (this.activeTourId === null) return;

        this.cancelScheduledFocus();
        this.focusedStepKey = null;

        const active = document.activeElement;
        if (
            active === null ||
            active === document.body ||
            active === document.documentElement ||
            this.overlayContains(active)
        ) {
            this.getCanvas()?.focus();
        }
    }

    /**
     * Restores focus when a tour ends.
     *
     * If another callback or host has already moved focus to an external
     * element, focus is left alone.
     */
    restore(): void {
        if (this.activeTourId === null) return;

        this.cancelScheduledFocus();
        const active = document.activeElement;
        const canvas = this.getCanvas();
        const focusStillNeutral = active === null ||
            active === document.body ||
            active === document.documentElement ||
            active === canvas ||
            this.overlayContains(active);

        if (!focusStillNeutral) {
            this.clearTour();
            return;
        }

        const previous = this.previousFocus;
        this.clearTour();

        if (previous &&
            previous.isConnected &&
            previous !== document.body &&
            previous !== document.documentElement &&
            !this.overlayContains(previous)) {
            previous.focus();
            if (document.activeElement !== previous) {
                canvas?.focus();
            }
            return;
        }

        canvas?.focus();
    }

    /**
     * Cancels pending focus work and restores focus if a tour is active.
     */
    destroy(): void {
        this.restore();
        this.cancelScheduledFocus();
        this.clearTour();
    }

    /**
     * Schedules focus for a card after the DOM has painted.
     *
     * @param tourId - Tour identity
     * @param stepKey - Step identity
     * @param card - Card element
     */
    private scheduleCardFocus(
        tourId: number,
        stepKey: string,
        card: HTMLElement
    ): void {
        this.cancelScheduledFocus();
        this.pendingStepKey = stepKey;
        const token = ++this.focusToken;
        this.focusHandle = requestAnimationFrame(() => {
            this.focusHandle = null;
            this.pendingStepKey = null;
            if (token !== this.focusToken ||
                this.activeTourId !== tourId ||
                this.lastStepKey !== stepKey) {
                return;
            }
            const currentCard = this.getCard();
            if (!currentCard) return;
            currentCard.focus();
            this.focusedStepKey = stepKey;
        });
    }

    /**
     * Cancels a scheduled card focus.
     */
    private cancelScheduledFocus(): void {
        this.focusToken++;
        this.pendingStepKey = null;
        if (this.focusHandle !== null) {
            cancelAnimationFrame(this.focusHandle);
            this.focusHandle = null;
        }
    }

    /**
     * Clears all tour focus state.
     */
    private clearTour(): void {
        this.cancelScheduledFocus();
        this.activeTourId = null;
        this.previousFocus = null;
        this.focusedStepKey = null;
        this.lastMode = null;
        this.lastStepKey = null;
    }
}
