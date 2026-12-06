import {
    getPauseSequence,
    isGameStarted,
    isPaused,
    pauseGame,
    resumeGame,
} from "../simplegame";

/**
 * Owns an optional tour-level pause request.
 *
 * The controller never resumes a game that was already paused before the tour
 * started. If the pause request arrives before the engine has started, it is
 * applied from the tour frame loop once the engine is ready.
 */
export class TourPauseController {
    private pauseRequested: boolean = false;
    private pausePending: boolean = false;
    private pausedByTour: boolean = false;
    private ownedPauseSequence: number = -1;

    /**
     * Applies a pause request, or defers it until the engine has started.
     *
     * @param pauseRequested - Whether the tour wants the game paused
     */
    begin(pauseRequested: boolean): void {
        this.pauseRequested = pauseRequested;
        this.pausePending = false;
        this.pausedByTour = false;

        if (!pauseRequested) return;

        if (!isGameStarted()) {
            this.pausePending = true;
            return;
        }

        if (!isPaused()) {
            pauseGame();
            this.pausedByTour = true;
            this.ownedPauseSequence = getPauseSequence();
        }
    }

    /**
     * Applies a pending pause request once the engine is running.
     */
    update(): void {
        if (!this.pauseRequested || !this.pausePending) return;
        if (!isGameStarted()) return;

        this.pausePending = false;
        if (!isPaused()) {
            pauseGame();
            this.pausedByTour = true;
            this.ownedPauseSequence = getPauseSequence();
        }
    }

    /**
     * Releases a pause owned by the tour.
     */
    end(): void {
        this.pauseRequested = false;
        this.pausePending = false;
        if (
            this.pausedByTour &&
            isPaused() &&
            getPauseSequence() === this.ownedPauseSequence
        ) {
            resumeGame();
        }
        this.pausedByTour = false;
        this.ownedPauseSequence = -1;
    }
}
