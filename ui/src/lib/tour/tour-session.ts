import { writable, type Readable } from "svelte/store";
import {
    INITIAL_TOUR_VIEW_STATE,
    TourController,
} from "./tour-controller";
import type {
    TourEndOutcome,
    TourOptions,
    TourViewState,
} from "./tour-types";

const stateStore = writable<TourViewState>(INITIAL_TOUR_VIEW_STATE);
let activeTour: TourController | null = null;
let activeTourId: number = 0;
let nextTourId: number = 0;
let lifecycleRequestId: number = 0;

/**
 * Read-only state for the overlay and host UI.
 *
 * The store is `idle` before any tour starts and after `destroyTourSession()`
 * resets it. State from a replaced or destroyed controller is ignored, so the
 * latest session owns the published value.
 */
export const activeTourState: Readable<TourViewState> = {
    subscribe: stateStore.subscribe,
};

/**
 * Publishes state only when the controller still owns the session.
 *
 * @param tourId - Controller identity
 * @param state - State to publish
 */
function publishTourState(tourId: number, state: TourViewState): void {
    if (tourId !== activeTourId) return;
    stateStore.set(state);
}

/**
 * Starts a tour, replacing any currently active tour.
 *
 * Reentrant lifecycle calls use a last-request-wins rule: if a callback starts
 * or destroys another tour while this call is cleaning up the previous one, the
 * nested request owns the session and this call does not overwrite it.
 *
 * @param options - Tour configuration
 * @returns The controller that currently owns the session when this call
 *          returns, or the controller this call attempted to start.
 */
export function startTour(options: TourOptions): TourController {
    const requestId = ++lifecycleRequestId;
    const previous = activeTour;

    activeTour = null;
    activeTourId = 0;
    previous?.destroy("replaced");

    if (requestId !== lifecycleRequestId) {
        return activeTour ?? previous ?? new TourController(options, () => {}, 0);
    }

    const tourId = ++nextTourId;
    activeTourId = tourId;

    const controller = new TourController(
        options,
        state => publishTourState(tourId, state),
        tourId
    );
    activeTour = controller;
    controller.start();

    return activeTour ?? controller;
}

/**
 * Returns the active controller, if any.
 *
 * @returns Active controller or null
 */
export function getActiveTourController(): TourController | null {
    return activeTour;
}

/**
 * Advances the active tour to the next effective step.
 *
 * No-op when no tour is active or when the active controller is in a
 * transition.
 */
export function nextTourStep(): void {
    activeTour?.next();
}

/**
 * Returns the active tour to the previous effective step.
 *
 * No-op when no tour is active or when the active controller is in a
 * transition.
 */
export function previousTourStep(): void {
    activeTour?.previous();
}

/**
 * Suspends the active tour surface while leaving the tour active.
 *
 * While suspended the overlay is hidden, input and focus are released, and
 * automatic advancement is suppressed.
 *
 * @param freezeCamera - Whether camera updates are held until resume
 */
export function suspendTour(freezeCamera: boolean = false): void {
    activeTour?.suspend(freezeCamera);
}

/**
 * Resumes the active tour surface.
 *
 * No-op when no tour is active or when it is not suspended.
 */
export function resumeTour(): void {
    activeTour?.resume();
}

/**
 * Completes the active tour's current host-owned step.
 *
 * @param stepKey - Published step identity from `activeTourState.stepKey`
 * @returns True when the completion was accepted
 */
export function completeTourStep(stepKey: string): boolean {
    return activeTour?.completeHostStep(stepKey) ?? false;
}

/**
 * Ends the active tour with the requested terminal outcome.
 *
 * @param outcome - `"finished"` invokes `onFinish`; `"skipped"` invokes
 *                  `onSkip`
 */
export function endTour(outcome: TourEndOutcome): void {
    activeTour?.end(outcome);
}

/**
 * Ends the active tour through its skip path, invoking `onSkip`.
 *
 * No-op when no tour is active.
 */
export function skipTour(): void {
    endTour("skipped");
}

/**
 * Ends the active tour normally, invoking `onFinish`.
 *
 * No-op when no tour is active.
 */
export function finishTour(): void {
    endTour("finished");
}

/**
 * Destroys the active tour and resets the published state.
 *
 * Finish/skip callbacks are not invoked; step leave callbacks still run for the
 * attached step. A tour started by a teardown callback wins, so the state store
 * is not reset over that new tour.
 */
export function destroyTourSession(): void {
    const requestId = ++lifecycleRequestId;
    const controller = activeTour;

    activeTour = null;
    activeTourId = 0;
    controller?.destroy("destroyed");

    if (requestId === lifecycleRequestId) {
        stateStore.set(INITIAL_TOUR_VIEW_STATE);
    }
}
