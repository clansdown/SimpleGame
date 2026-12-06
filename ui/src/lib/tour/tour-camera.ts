import {
    boardHeight,
    boardWidth,
    getCameraFollowsPlayer,
    getVisibleBoardBounds,
    isPaused,
    redraw,
    setCameraFollowsPlayer,
    setCameraPosition,
    type VisibleBoardBounds,
} from "../simplegame";
import type {
    ResolvedTourCameraExitOptions,
    ResolvedTourCameraOptions,
    TourCameraExitFollow,
    TourCameraExitPosition,
    TourRect,
    TourSize,
} from "./tour-types";

/** Saved camera state for optional restoration. */
export type TourCameraSnapshot = {
    bounds: VisibleBoardBounds;
    followsPlayer: boolean;
};

type TourCameraTransition = {
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    startedAt: number;
    durationMs: number;
    onSettled: (() => void) | null;
};

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function easeInOutCubic(value: number): number {
    return value < 0.5
        ? 4 * value * value * value
        : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

/**
 * Computes the camera window that reveals a target completely.
 *
 * If the target fits, it is centered. If it is too large, its top-left is
 * aligned with the viewport margin instead.
 *
 * @param targetRect - Board-space target
 * @param viewport - Current board-space viewport
 * @param boardSize - Board dimensions
 * @param margin - Comfortable margin
 * @returns Desired viewport window
 */
export function computeTourCameraWindow(
    targetRect: TourRect,
    viewport: TourRect,
    boardSize: TourSize,
    margin: number
): TourRect {
    const safeMargin = Math.max(0, margin);
    const availableWidth = Math.max(0, viewport.width - safeMargin * 2);
    const availableHeight = Math.max(0, viewport.height - safeMargin * 2);

    let x: number;
    if (targetRect.width > availableWidth) {
        x = targetRect.x - safeMargin;
    } else {
        x = targetRect.x + targetRect.width / 2 - viewport.width / 2;
    }

    let y: number;
    if (targetRect.height > availableHeight) {
        y = targetRect.y - safeMargin;
    } else {
        y = targetRect.y + targetRect.height / 2 - viewport.height / 2;
    }

    const maxX = Math.max(0, boardSize.width - viewport.width);
    const maxY = Math.max(0, boardSize.height - viewport.height);
    return {
        x: clamp(x, 0, maxX),
        y: clamp(y, 0, maxY),
        width: viewport.width,
        height: viewport.height,
    };
}

/**
 * Applies a board-space camera window by centering the existing camera API.
 *
 * @param window - Desired viewport window
 */
export function applyTourCameraWindow(window: TourRect): void {
    setCameraPosition(
        window.x + window.width / 2,
        window.y + window.height / 2
    );
    if (isPaused()) {
        redraw();
    }
}

/**
 * Captures the current camera bounds and follow state.
 *
 * @returns Camera snapshot
 */
export function captureTourCameraSnapshot(): TourCameraSnapshot {
    return {
        bounds: getVisibleBoardBounds(),
        followsPlayer: getCameraFollowsPlayer(),
    };
}

/**
 * Applies a saved camera snapshot according to the requested exit policy.
 *
 * @param snapshot - Saved camera state
 * @param exitPosition - Whether to restore bounds
 * @param exitFollow - Whether to restore follow mode
 */
export function restoreTourCameraSnapshot(
    snapshot: TourCameraSnapshot,
    exitPosition: TourCameraExitPosition,
    exitFollow: TourCameraExitFollow
): void {
    if (exitPosition === "restore") {
        applyTourCameraWindow(snapshot.bounds);
    }
    if (exitFollow === "restore") {
        setCameraFollowsPlayer(snapshot.followsPlayer);
    }
}

/**
 * Drives the tour's temporary camera override and animations.
 *
 * The controller's animation frame calls `update()`; this class does not own a
 * separate animation frame.
 */
export class TourCameraController {
    private snapshot: TourCameraSnapshot | null = null;
    private transition: TourCameraTransition | null = null;
    private overrideActive: boolean = false;
    private tourStarted: boolean = false;

    /**
     * Captures the camera once at tour start without disabling follow yet.
     *
     * The snapshot is kept until the tour actually overrides the camera. This
     * makes an exit restore return to the pre-tour view even when earlier steps
     * do not move the camera.
     */
    beginTour(): void {
        if (this.tourStarted) return;
        this.tourStarted = true;
        this.snapshot = captureTourCameraSnapshot();
        this.overrideActive = false;
    }

    /**
     * Activates the camera override and disables player-follow.
     *
     * This is called before checking whether a reveal is already framed, so a
     * target that happens to be centered still holds the camera for the step.
     */
    ensureOverride(): void {
        if (!this.snapshot) {
            this.snapshot = captureTourCameraSnapshot();
        }
        if (this.overrideActive) return;
        this.overrideActive = true;
        setCameraFollowsPlayer(false);
    }

    /**
     * Starts a camera reveal for a board target.
     *
     * @param targetBoardRect - Board-space target
     * @param options - Resolved camera options
     * @param onSettled - Callback invoked when no more camera movement remains
     */
    reveal(
        targetBoardRect: TourRect,
        options: ResolvedTourCameraOptions,
        onSettled: () => void
    ): void {
        this.cancelSettledCallback();
        this.cancelTransition();

        if (options.mode === "none") {
            onSettled();
            return;
        }

        const viewport = getVisibleBoardBounds();
        if (!(viewport.width > 0) || !(viewport.height > 0)) {
            onSettled();
            return;
        }

        this.ensureOverride();

        const desired = computeTourCameraWindow(
            targetBoardRect,
            viewport,
            { width: boardWidth, height: boardHeight },
            options.margin
        );

        const alreadyThere =
            Math.abs(viewport.x - desired.x) < 0.5 &&
            Math.abs(viewport.y - desired.y) < 0.5;
        if (alreadyThere) {
            onSettled();
            return;
        }

        if (!options.animate || options.durationMs <= 0) {
            applyTourCameraWindow(desired);
            onSettled();
            return;
        }

        this.transition = {
            fromX: viewport.x,
            fromY: viewport.y,
            toX: desired.x,
            toY: desired.y,
            startedAt: performance.now(),
            durationMs: options.durationMs,
            onSettled,
        };
    }

    /**
     * Updates the active camera transition.
     *
     * @param now - Current performance timestamp
     */
    update(now: number): void {
        const transition = this.transition;
        if (!transition) return;

        const progress = clamp(
            (now - transition.startedAt) / transition.durationMs,
            0,
            1
        );
        const eased = easeInOutCubic(progress);
        const viewport = getVisibleBoardBounds();
        applyTourCameraWindow({
            x: transition.fromX + (transition.toX - transition.fromX) * eased,
            y: transition.fromY + (transition.toY - transition.fromY) * eased,
            width: viewport.width,
            height: viewport.height,
        });

        if (progress >= 1) {
            this.transition = null;
            const callback = transition.onSettled;
            transition.onSettled = null;
            if (callback) callback();
        }
    }

    /**
     * Returns whether no camera animation is active.
     *
     * @returns True when settled
     */
    isSettled(): boolean {
        return this.transition === null;
    }

    /**
     * Clears the pending settled callback without stopping the transition.
     */
    cancelSettledCallback(): void {
        if (this.transition) {
            this.transition.onSettled = null;
        }
    }

    /**
     * Stops the current camera transition where it is.
     */
    cancelTransition(): void {
        this.transition = null;
    }

    /**
     * Applies the configured exit policy and releases the override.
     *
     * @param options - Resolved exit policy
     */
    finish(options: ResolvedTourCameraExitOptions): void {
        this.cancelTransition();
        const snapshot = this.snapshot;
        const overrideActive = this.overrideActive;
        this.snapshot = null;
        this.overrideActive = false;
        this.tourStarted = false;

        if (snapshot && overrideActive) {
            restoreTourCameraSnapshot(
                snapshot,
                options.exitPosition,
                options.exitFollow
            );
        }
    }
}
