import { writable, type Readable } from "svelte/store";
import {
    INITIAL_TOUR_VIEW_STATE,
    TourController,
} from "./tour-controller";
import type { TourOptions, TourViewState } from "./tour-types";

const stateStore = writable<TourViewState>(INITIAL_TOUR_VIEW_STATE);
let activeTour: TourController | null = null;
let activeTourId: number = 0;
let nextTourId: number = 0;
let lifecycleRequestId: number = 0;

/** Read-only state consumed by the overlay. */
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

/** Advances the active tour. */
export function nextTourStep(): void {
    activeTour?.next();
}

/** Returns to the previous active tour step. */
export function previousTourStep(): void {
    activeTour?.previous();
}

/** Skips the active tour. */
export function skipTour(): void {
    activeTour?.skip();
}

/** Finishes the active tour normally. */
export function finishTour(): void {
    activeTour?.finish();
}

/**
 * Destroys the active tour and resets the published state.
 *
 * A tour started by a teardown callback wins; the state store is not reset over
 * that new tour.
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
