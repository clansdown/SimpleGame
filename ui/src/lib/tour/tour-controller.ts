import type { GameObject } from "../gameclasses";
import {
    isGameStarted,
    onCanvasClick,
    onViewportResize,
    type CanvasClickInfo,
} from "../simplegame";
import { resolveTourGraphic } from "./tour-graphic";
import {
    escapeTourHtml,
    renderTourMarkdown,
} from "./tour-markdown";
import {
    isGameObjectTarget,
    isTourTargetRetryable,
    projectTourTarget,
    resolveTourTarget,
    type TourTargetResolution,
} from "./tour-target";
import {
    prefersReducedTourMotion,
    resolveTourCameraExitOptions,
    resolveTourCameraOptions,
    resolveTourControlsStyle,
    resolveTourTheme,
} from "./tour-theme";
import { TourCameraController } from "./tour-camera";
import { TourPauseController } from "./tour-pause";
import { tourRectContainsPoint } from "./tour-geometry";
import type {
    ResolvedTourCameraExitOptions,
    ResolvedTourCameraOptions,
    ResolvedTourControlLabels,
    ResolvedTourControls,
    ResolvedTourControlsTheme,
    ResolvedTourHighlight,
    ResolvedTourPointer,
    ResolvedTourTheme,
    TourCompletionPolicy,
    TourControlsOptions,
    TourEndOutcome,
    TourInteractionMode,
    TourOptions,
    TourResolvedStep,
    TourStatus,
    TourStep,
    TourTarget,
    TourViewState,
    TourRect,
} from "./tour-types";

/** Initial state before any tour has started. */
export const INITIAL_TOUR_VIEW_STATE: TourViewState = {
    tourId: 0,
    status: "idle",
    stepIndex: 0,
    stepPosition: -1,
    stepCount: 0,
    effectiveStepCount: 0,
    stepKey: "",
    step: null,
    targetScreenRect: null,
    targetBoardRect: null,
    canGoBack: false,
    canGoNext: false,
    progress: 0,
    gameStarted: false,
    suspended: false,
    targetLost: false,
    closeOnEscape: true,
};

type StepDirection = 1 | -1;
type StepDisposition = "candidate" | "skipped";
type PendingTargetWaitKind = "scan" | "refresh";

type PendingTargetWait = {
    kind: PendingTargetWaitKind;
    index: number;
    source: TourStep;
    resolved: TourResolvedStep;
    attempts: number;
    direction: StepDirection;
};

/**
 * Last known target state for a committed host-owned step.
 *
 * The anchor keeps the step's visual/input geometry independent of the live
 * target object. The weak reference does not keep the target alive; the
 * authored step remains the strong owner.
 */
type TourHostTargetAnchor = {
    weakTarget: WeakRef<GameObject> | null;
    resolution: TourTargetResolution;
    screenRect: TourRect | null;
    boardRect: TourRect | null;
};

type StepCandidate = {
    index: number;
    source: TourStep;
    resolved: TourResolvedStep;
    resolution: TourTargetResolution | null;
};

type LeftStep = {
    source: TourStep;
    index: number;
};

type CandidateResult =
    | { kind: "ready"; candidate: StepCandidate }
    | { kind: "wait"; candidate: StepCandidate }
    | { kind: "none" };

/**
 * Returns a finite non-negative value or the fallback.
 *
 * @param value - Candidate value
 * @param fallback - Fallback value
 * @returns Normalized value
 */
function nonNegative(value: number | undefined, fallback: number): number {
    return Number.isFinite(value)
        ? Math.max(0, value as number)
        : fallback;
}

/**
 * Invokes a developer callback without allowing an exception to break the tour.
 *
 * @param callback - Callback to invoke
 */
function safeCall(callback: (() => void) | undefined): void {
    if (!callback) return;
    try {
        callback();
    } catch (error) {
        console.error("[Tour] Callback failed", error);
    }
}

/**
 * Returns whether an interaction lets the game receive canvas input.
 *
 * @param interaction - Resolved interaction mode
 * @returns True for target and passthrough modes
 */
function tourInteractionPassesCanvasInput(
    interaction: TourInteractionMode
): boolean {
    return interaction === "target" || interaction === "passthrough";
}

const DEFAULT_TOUR_CONTROL_LABELS: ResolvedTourControlLabels = {
    back: "Back",
    next: "Next",
    finish: "Finish",
    skip: "Skip",
};

/**
 * Owns one tour's step state, target resolution, camera, pause policy, and
 * lifecycle.
 *
 * Use `startTour()` from `tour-session` rather than constructing this directly
 * in game code.
 */
export class TourController {
    private readonly options: TourOptions;
    private readonly publish: (state: TourViewState) => void;
    private readonly tourId: number;
    private readonly theme: ResolvedTourTheme;
    private readonly exitOptions: ResolvedTourCameraExitOptions;
    private readonly camera: TourCameraController;
    private readonly pause: TourPauseController;
    private readonly targetRetryLimit: number = 5;

    private preparedSteps: Array<TourResolvedStep | null> = [];
    private stepDispositions: StepDisposition[] = [];

    private state: TourViewState;
    private currentIndex: number = -1;
    private resolvedStep: TourResolvedStep | null = null;
    private targetResolution: TourTargetResolution | null = null;
    private targetScreenRect: TourRect | null = null;
    private targetBoardRect: TourRect | null = null;
    private status: TourStatus = "idle";
    private canvasClickUnsubscribe: (() => void) | null = null;
    private viewportResizeUnsubscribe: (() => void) | null = null;
    private frameHandle: number | null = null;
    private autoAdvanceToken: number = 0;
    private stepEpoch: number = 0;
    private advancing: boolean = false;
    private lastStateKey: string = "";
    private clickSubscriptionToken: number = 0;
    private pendingTargetWait: PendingTargetWait | null = null;
    private suspended: boolean = false;
    private suspendFreezeCamera: boolean = false;
    private resumeQueued: boolean = false;
    private resumeToken: number = 0;
    private hostCompletionQueued: boolean = false;
    private hostTargetAnchor: TourHostTargetAnchor | null = null;
    private targetLost: boolean = false;

    /**
     * @param options - Tour configuration
     * @param publish - State publisher
     * @param tourId - Session identity, or zero for direct use
     */
    constructor(
        options: TourOptions,
        publish: (state: TourViewState) => void,
        tourId: number = 0
    ) {
        this.options = {
            ...options,
            steps: [...options.steps],
        };
        this.publish = publish;
        this.tourId = tourId;
        this.theme = resolveTourTheme(options.theme);
        this.exitOptions = resolveTourCameraExitOptions(options.camera);
        this.camera = new TourCameraController();
        this.pause = new TourPauseController();
        this.state = {
            ...INITIAL_TOUR_VIEW_STATE,
            tourId,
            closeOnEscape: options.closeOnEscape ?? true,
        };
        this.prepareSteps();
        this.state = {
            ...this.state,
            effectiveStepCount: this.getEffectiveStepCount(),
        };
        this.frameCallback = (now: number) => {
            this.frameHandle = null;
            this.handleFrame(now);
        };
    }

    private readonly frameCallback: (now: number) => void;

    /**
     * Starts the tour.
     */
    start(): void {
        if (this.status !== "idle") return;

        this.status = "active";
        this.suspended = false;
        this.suspendFreezeCamera = false;
        this.resumeQueued = false;
        this.resumeToken++;
        this.hostCompletionQueued = false;
        this.hostTargetAnchor = null;
        this.targetLost = false;
        this.withAdvanceLock(() => {
            this.publishState();
            if (this.status !== "active") return;

            this.camera.beginTour();
            this.pause.begin(this.options.pause ?? false);
            if (this.status !== "active") return;

            this.subscribeCanvasClicksAfterCurrentTask();
            this.viewportResizeUnsubscribe = onViewportResize(() => {
                this.refreshCameraReveal();
            });

            safeCall(this.options.onStart);
            if (this.status !== "active") return;

            this.scheduleFrame();
            if (this.getEffectiveStepCount() === 0) {
                this.finishWithStatus("finished");
                return;
            }

            this.selectStep(0, 1);
        });
    }

    /**
     * Defers canvas-click observation until the task that may have started this
     * tour has completed.
     */
    private subscribeCanvasClicksAfterCurrentTask(): void {
        const token = ++this.clickSubscriptionToken;
        Promise.resolve().then(() => {
            if (this.status !== "active" || token !== this.clickSubscriptionToken) {
                return;
            }
            this.canvasClickUnsubscribe = onCanvasClick(info => {
                this.handleCanvasClick(info);
            });
        });
    }

    /**
     * Advances to the next effective step, or finishes after the last one.
     */
    next(): void {
        if (this.status !== "active" || this.advancing) return;

        this.withAdvanceLock(() => {
            this.cancelPendingTargetWait();
            if (this.currentIndex < 0) {
                this.selectStep(0, 1);
            } else {
                this.selectStep(this.currentIndex + 1, 1);
            }
        });
    }

    /**
     * Returns to the previous effective step.
     */
    previous(): void {
        if (this.status !== "active" || this.advancing) return;

        this.withAdvanceLock(() => {
            this.cancelPendingTargetWait();
            if (this.getStepPosition(this.currentIndex) <= 0) {
                this.publishState();
                this.resumeAutoAdvanceIfSettled();
                return;
            }
            this.selectStep(this.currentIndex - 1, -1);
        });
    }

    /**
     * Jumps to a zero-based authored step index, scanning in the direction of
     * travel until an effective step is found.
     *
     * @param index - Desired authored step index
     */
    goTo(index: number): void {
        if (this.status !== "active" || this.advancing) return;
        if (!Number.isFinite(index)) return;

        const targetIndex = Math.max(
            0,
            Math.min(this.options.steps.length - 1, Math.floor(index))
        );

        this.withAdvanceLock(() => {
            this.cancelPendingTargetWait();
            if (targetIndex === this.currentIndex) {
                this.refreshTargetGeometry();
                if (this.status === "active") {
                    this.publishState();
                    this.resumeAutoAdvanceIfSettled();
                }
                return;
            }
            const direction: StepDirection = targetIndex >= this.currentIndex
                ? 1
                : -1;
            this.selectStep(targetIndex, direction);
        });
    }

    /**
     * Ends the tour with the requested terminal outcome.
     *
     * No-op when the controller is not active, including after replacement,
     * destruction, or a previous terminal transition.
     *
     * @param outcome - Terminal outcome
     */
    end(outcome: TourEndOutcome): void {
        if (this.status !== "active") return;
        this.finishWithStatus(outcome);
    }

    /**
     * Skips the rest of the tour.
     */
    skip(): void {
        this.end("skipped");
    }

    /**
     * Finishes the tour normally.
     */
    finish(): void {
        this.end("finished");
    }

    /**
     * Tears down the tour without invoking finish/skip callbacks.
     *
     * Step leave callbacks still run for the attached step. Prefer
     * `destroyTourSession()` for host teardown.
     *
     * @param reason - Destruction reason
     */
    destroy(reason: "destroyed" | "replaced" = "destroyed"): void {
        if (this.status === "active") {
            this.finishWithStatus(reason);
            return;
        }
        this.status = reason;
    }

    /**
     * Re-resolves the current target and publishes the result.
     *
     * This is a no-op for terminal controllers and while a transition is being
     * committed. Use `getState()` inside entry callbacks. It may run while the
     * tour is suspended; a missing non-retryable target can still skip or
     * advance the step, and suspension is preserved.
     */
    refresh(): void {
        if (this.status !== "active" || this.advancing) return;
        this.refreshTargetGeometry();
        if (this.status !== "active") return;
        this.publishState();
    }

    /**
     * Suspends the tour surface while keeping the tour active.
     *
     * While suspended the overlay is hidden, input and focus are released, and
     * automatic advancement is suppressed. Step, target, and camera state are
     * preserved.
     *
     * @param freezeCamera - Whether camera updates are held until resume
     */
    suspend(freezeCamera: boolean = false): void {
        if (this.status !== "active") return;

        this.resumeToken++;
        this.resumeQueued = false;

        if (this.suspended) return;

        if (this.options.pause) {
            console.warn(
                "[Tour] Suspending a tour that owns a game pause; the game remains paused"
            );
        }

        this.suspended = true;
        this.suspendFreezeCamera = freezeCamera;
        if (freezeCamera && this.frameHandle !== null) {
            cancelAnimationFrame(this.frameHandle);
            this.frameHandle = null;
        } else if (!freezeCamera && !this.camera.isSettled()) {
            this.scheduleFrame();
        }
        this.publishState();
    }

    /**
     * Resumes a suspended tour surface and reattaches input/focus through the
     * published state.
     */
    resume(): void {
        if (this.status !== "active" || !this.suspended) return;

        if (this.advancing) {
            if (this.resumeQueued) return;
            this.resumeQueued = true;
            const token = this.resumeToken;
            Promise.resolve().then(() => {
                this.resumeQueued = false;
                if (token !== this.resumeToken) return;
                this.resume();
            });
            return;
        }

        const previousEpoch = this.stepEpoch;
        this.suspended = false;
        this.suspendFreezeCamera = false;
        this.refreshTargetGeometry();
        if (this.status !== "active" || this.suspended) return;
        this.publishState();
        this.resumeAfterSuspension(previousEpoch);
    }

    /**
     * Restores camera and frame work after the surface has been resumed.
     *
     * @param previousEpoch - Step epoch captured before target refresh
     */
    private resumeAfterSuspension(previousEpoch: number): void {
        if (this.status !== "active" || this.suspended) return;

        if (this.stepEpoch === previousEpoch) {
            this.refreshCameraReveal();
            if (this.status !== "active" || this.suspended) return;
        }

        this.resumeAutoAdvanceIfSettled();
        if (this.status !== "active" || this.suspended) return;

        this.scheduleFrame();
    }

    /**
     * Completes the current host-owned step.
     *
     * The call is validated against the published `stepKey` so a delayed or
     * duplicate completion cannot complete a later host step. A call made
     * during a step transition is queued once and retried after the transition.
     *
     * @param stepKey - Published step identity
     * @returns True when the completion was accepted
     */
    completeHostStep(stepKey: string): boolean {
        if (this.status !== "active" || stepKey.length === 0) return false;
        if (this.pendingTargetWait) return false;

        const step = this.resolvedStep;
        if (!step || step.completion !== "host") return false;
        if (stepKey !== this.state.stepKey) return false;

        if (this.advancing) {
            if (this.hostCompletionQueued) return true;
            this.hostCompletionQueued = true;
            Promise.resolve().then(() => {
                this.hostCompletionQueued = false;
                if (this.status === "active" && !this.advancing) {
                    this.completeHostStep(stepKey);
                }
            });
            return true;
        }

        this.next();
        return true;
    }

    /**
     * Returns the latest view state.
     *
     * @returns Current state
     */
    getState(): TourViewState {
        return this.state;
    }

    /**
     * Runs a controller transition under the advance lock.
     *
     * @param action - Transition body
     */
    private withAdvanceLock(action: () => void): void {
        const previous = this.advancing;
        this.advancing = true;
        try {
            action();
        } finally {
            this.advancing = previous;
        }
    }

    /**
     * Resolves all steps structurally, without resolving targets.
     */
    private prepareSteps(): void {
        this.preparedSteps = this.options.steps.map(step => {
            try {
                return this.resolveStep(step);
            } catch (error) {
                console.error("[Tour] Step resolution failed", error);
                return null;
            }
        });
        this.stepDispositions = this.preparedSteps.map(step =>
            step && this.isStepEffective(step) ? "candidate" : "skipped"
        );
    }

    /**
     * Advances the frame loop.
     *
     * @param now - Current animation-frame timestamp
     */
    private handleFrame(now: number): void {
        if (this.status !== "active") return;

        if (this.suspended) {
            if (!this.suspendFreezeCamera && !this.camera.isSettled()) {
                this.camera.update(now);
                this.scheduleFrame();
            }
            return;
        }

        this.pause.update();
        if (this.status !== "active") return;

        this.camera.update(now);
        if (this.status !== "active") return;

        this.tryPendingTargetWait();
        if (this.status !== "active") return;

        this.refreshTargetGeometry();
        if (this.status !== "active") return;

        this.publishState();
        this.scheduleFrame();
    }

    /**
     * Schedules the next frame while the tour is active.
     */
    private scheduleFrame(): void {
        if (this.frameHandle !== null) return;
        if (this.status !== "active") return;
        this.frameHandle = requestAnimationFrame(this.frameCallback);
    }

    /**
     * Scans for an effective step in a direction and transitions to it.
     *
     * @param startIndex - First authored index to inspect
     * @param direction - Scan direction
     * @param preservePendingWait - Whether an existing wait should be kept
     */
    private selectStep(
        startIndex: number,
        direction: StepDirection,
        preservePendingWait: boolean = false
    ): void {
        if (this.status !== "active") return;
        if (!preservePendingWait) this.cancelPendingTargetWait();

        const result = this.findCandidate(startIndex, direction);
        if (this.status !== "active") return;

        if (result.kind === "none") {
            if (direction === 1) {
                this.finishWithStatus("finished");
            } else {
                this.publishState();
                this.resumeAutoAdvanceIfSettled();
            }
            return;
        }

        if (result.kind === "wait") {
            this.setPendingTargetWait("scan", result.candidate, direction);
            this.publishState();
            return;
        }

        this.commitStep(result.candidate);
    }

    /**
     * Finds the next usable candidate in a direction.
     *
     * @param startIndex - First authored index
     * @param direction - Scan direction
     * @returns Ready/wait/none result
     */
    private findCandidate(
        startIndex: number,
        direction: StepDirection
    ): CandidateResult {
        let index = startIndex;

        while (index >= 0 && index < this.options.steps.length) {
            const resolved = this.preparedSteps[index];
            if (!resolved || this.stepDispositions[index] !== "candidate") {
                index += direction;
                continue;
            }

            const resolution = resolved.target
                ? resolveTourTarget(resolved.target, resolved.targetBounds)
                : null;

            if (resolved.target && !resolution) {
                if (isTourTargetRetryable(resolved.target)) {
                    return {
                        kind: "wait",
                        candidate: {
                            index,
                            source: resolved.source,
                            resolved,
                            resolution: null,
                        },
                    };
                }

                this.markStepSkipped(index);
                safeCall(() =>
                    this.options.onTargetMissing?.(resolved.source, index)
                );
                if (this.status !== "active") return { kind: "none" };
                index += direction;
                continue;
            }

            return {
                kind: "ready",
                candidate: {
                    index,
                    source: resolved.source,
                    resolved,
                    resolution,
                },
            };
        }

        return { kind: "none" };
    }

    /**
     * Commits a candidate as the current step.
     *
     * @param candidate - Step candidate
     */
    private commitStep(candidate: StepCandidate): void {
        const left = this.detachCurrentStep();
        if (left) this.notifyStepLeave(left);
        if (this.status !== "active") return;

        this.cancelPendingTargetWait();
        this.camera.cancelSettledCallback();
        this.camera.cancelTransition();

        this.currentIndex = candidate.index;
        this.resolvedStep = candidate.resolved;
        this.stepEpoch++;
        this.autoAdvanceToken++;
        const epoch = this.stepEpoch;
        const token = this.autoAdvanceToken;

        this.applyTargetResolution(candidate.resolution);
        this.targetLost = false;
        this.hostTargetAnchor = candidate.resolved.completion === "host"
            ? this.createHostTargetAnchor(
                candidate.resolved.target,
                candidate.resolution
            )
            : null;
        this.publishState();
        if (this.status !== "active" || this.stepEpoch !== epoch) return;

        const source = candidate.source;
        const cameraOptions = candidate.resolved.camera;
        const targetBoard = this.targetBoardRect;
        const advanceOnCameraSettled = candidate.resolved.advanceOnCameraSettled;

        safeCall(() => source.onEnter?.());
        if (this.status !== "active" || this.stepEpoch !== epoch) return;

        safeCall(() => this.options.onStepEnter?.(source, candidate.index));
        if (this.status !== "active" || this.stepEpoch !== epoch) return;

        if (this.suspended) {
            this.camera.cancelSettledCallback();
        } else if (targetBoard && cameraOptions.mode === "reveal") {
            this.camera.reveal(
                targetBoard,
                cameraOptions,
                () => this.completeAutoAdvance(token)
            );
        } else {
            this.camera.cancelSettledCallback();
            if (advanceOnCameraSettled) {
                this.completeAutoAdvance(token);
            }
        }
    }

    /**
     * Detaches the current step and invalidates its camera/auto work.
     *
     * @returns Captured leave data, or null
     */
    private detachCurrentStep(): LeftStep | null {
        const step = this.resolvedStep;
        if (!step) {
            this.hostTargetAnchor = null;
            this.targetLost = false;
            return null;
        }

        const left: LeftStep = {
            source: step.source,
            index: this.currentIndex,
        };

        this.camera.cancelSettledCallback();
        this.camera.cancelTransition();
        this.resolvedStep = null;
        this.targetResolution = null;
        this.targetScreenRect = null;
        this.targetBoardRect = null;
        this.hostTargetAnchor = null;
        this.targetLost = false;
        this.stepEpoch++;
        return left;
    }

    /**
     * Invokes leave callbacks for a detached step.
     *
     * @param left - Captured leave data
     */
    private notifyStepLeave(left: LeftStep): void {
        safeCall(() => left.source.onLeave?.());
        safeCall(() => this.options.onStepLeave?.(left.source, left.index));
    }

    /**
     * Marks an authored step as skipped.
     *
     * @param index - Authored step index
     */
    private markStepSkipped(index: number): void {
        if (index < 0 || index >= this.stepDispositions.length) return;
        this.stepDispositions[index] = "skipped";
    }

    /**
     * Returns the currently eligible authored step indices.
     *
     * @returns Effective indices
     */
    private getEffectiveIndices(): number[] {
        const indices: number[] = [];
        for (let index = 0; index < this.preparedSteps.length; index++) {
            if (this.preparedSteps[index] &&
                this.stepDispositions[index] === "candidate") {
                indices.push(index);
            }
        }
        return indices;
    }

    /**
     * Returns an authored step's position in the effective list.
     *
     * @param index - Authored index
     * @returns Zero-based effective position, or -1
     */
    private getStepPosition(index: number): number {
        if (index < 0) return -1;
        return this.getEffectiveIndices().indexOf(index);
    }

    /**
     * Returns the number of currently eligible steps.
     *
     * @returns Effective step count
     */
    private getEffectiveStepCount(): number {
        return this.getEffectiveIndices().length;
    }

    /**
     * Stores a pending target wait.
     *
     * @param kind - Scan or current-step refresh
     * @param candidate - Waiting candidate
     * @param direction - Scan direction
     */
    private setPendingTargetWait(
        kind: PendingTargetWaitKind,
        candidate: StepCandidate,
        direction: StepDirection
    ): void {
        this.pendingTargetWait = {
            kind,
            index: candidate.index,
            source: candidate.source,
            resolved: candidate.resolved,
            attempts: 0,
            direction,
        };
    }

    /**
     * Clears any pending target wait.
     */
    private cancelPendingTargetWait(): void {
        this.pendingTargetWait = null;
    }

    /**
     * Advances a pending target wait by one frame.
     */
    private tryPendingTargetWait(): void {
        const wait = this.pendingTargetWait;
        if (!wait || this.status !== "active" || !isGameStarted()) return;

        wait.attempts++;
        const resolution = wait.resolved.target
            ? resolveTourTarget(wait.resolved.target, wait.resolved.targetBounds)
            : null;

        if (resolution) {
            this.pendingTargetWait = null;

            if (wait.kind === "refresh") {
                this.applyTargetResolution(resolution);
                this.publishState();
                if (this.status !== "active") return;
                if (this.resolvedStep?.advanceOnCameraSettled &&
                    this.camera.isSettled()) {
                    this.completeAutoAdvance(this.autoAdvanceToken);
                }
                return;
            }

            this.withAdvanceLock(() => {
                this.commitStep({
                    index: wait.index,
                    source: wait.source,
                    resolved: wait.resolved,
                    resolution,
                });
            });
            return;
        }

        if (wait.attempts < this.targetRetryLimit) return;

        this.pendingTargetWait = null;
        this.withAdvanceLock(() => {
            this.markStepSkipped(wait.index);
            safeCall(() =>
                this.options.onTargetMissing?.(wait.source, wait.index)
            );
            if (this.status !== "active") return;

            if (wait.kind === "refresh") {
                const index = wait.index;
                const left = this.detachCurrentStep();
                if (left) this.notifyStepLeave(left);
                if (this.status !== "active") return;
                this.selectStep(index + 1, 1);
                return;
            }

            this.selectStep(wait.index + wait.direction, wait.direction);
        });
    }

    /**
     * Refreshes the current target geometry.
     */
    private refreshTargetGeometry(): void {
        const step = this.resolvedStep;
        if (!step || !step.target) {
            this.targetResolution = null;
            this.targetScreenRect = null;
            this.targetBoardRect = null;
            this.targetLost = false;
            return;
        }

        if (this.pendingTargetWait) return;

        if (step.completion === "host") {
            this.refreshHostTargetGeometry(step);
            return;
        }

        this.targetLost = false;
        const resolution = resolveTourTarget(step.target, step.targetBounds);
        if (!resolution) {
            this.targetResolution = null;
            this.targetScreenRect = null;
            this.targetBoardRect = null;

            if (isTourTargetRetryable(step.target)) {
                this.setPendingTargetWait(
                    "refresh",
                    {
                        index: this.currentIndex,
                        source: step.source,
                        resolved: step,
                        resolution: null,
                    },
                    1
                );
                this.publishState();
                return;
            }

            const index = this.currentIndex;
            this.withAdvanceLock(() => {
                this.markStepSkipped(index);
                safeCall(() =>
                    this.options.onTargetMissing?.(step.source, index)
                );
                if (this.status !== "active") return;

                const left = this.detachCurrentStep();
                if (left) this.notifyStepLeave(left);
                if (this.status !== "active") return;

                this.selectStep(index + 1, 1);
            });
            return;
        }

        this.applyTargetResolution(resolution);
    }

    /**
     * Refreshes a committed host step's target without allowing target loss to
     * skip or block the step.
     *
     * @param step - Active host step
     */
    private refreshHostTargetGeometry(step: TourResolvedStep): void {
        const resolution = this.resolveHostTarget(step);
        if (resolution) {
            this.applyTargetResolution(resolution);
            this.targetLost = false;
            this.hostTargetAnchor = this.createHostTargetAnchor(
                step.target,
                resolution
            );
            return;
        }

        const anchor = this.hostTargetAnchor;
        if (anchor) {
            this.targetResolution = anchor.resolution;
            const projection = projectTourTarget(anchor.resolution);
            this.targetScreenRect = projection?.screenRect ??
                anchor.screenRect;
            this.targetBoardRect = projection?.boardRect ?? anchor.boardRect;
            this.hostTargetAnchor = {
                ...anchor,
                screenRect: this.targetScreenRect,
                boardRect: this.targetBoardRect,
            };
        } else {
            this.targetResolution = null;
            this.targetScreenRect = null;
            this.targetBoardRect = null;
        }
        this.targetLost = true;
    }

    /**
     * Resolves a host step target through its weak anchor when available.
     *
     * @param step - Active host step
     * @returns Native target resolution, or null when unavailable
     */
    private resolveHostTarget(
        step: TourResolvedStep
    ): TourTargetResolution | null {
        const weakTarget = this.hostTargetAnchor?.weakTarget;
        if (weakTarget) {
            const target = weakTarget.deref();
            if (!target) return null;
            return resolveTourTarget(target, step.targetBounds);
        }

        if (!step.target) return null;
        return resolveTourTarget(step.target, step.targetBounds);
    }

    /**
     * Creates or refreshes the anchor for a committed host step.
     *
     * @param target - Authored host target
     * @param resolution - Current native resolution
     * @returns Host anchor, or null without a target/resolution
     */
    private createHostTargetAnchor(
        target: TourTarget | null,
        resolution: TourTargetResolution | null
    ): TourHostTargetAnchor | null {
        if (!target || !resolution) return null;

        return {
            weakTarget: this.getOrCreateHostWeakTarget(target),
            resolution,
            screenRect: this.targetScreenRect,
            boardRect: this.targetBoardRect,
        };
    }

    /**
     * Returns the anchor's weak target reference, creating it when possible.
     *
     * @param target - Authored host target
     * @returns Weak GameObject reference, or null
     */
    private getOrCreateHostWeakTarget(
        target: TourTarget
    ): WeakRef<GameObject> | null {
        const existing = this.hostTargetAnchor?.weakTarget;
        if (existing) return existing;
        if (!isGameObjectTarget(target)) return null;
        if (typeof WeakRef !== "function") return null;
        return new WeakRef(target);
    }

    /**
     * Applies a target resolution to the current geometry fields.
     *
     * @param resolution - Native target resolution
     */
    private applyTargetResolution(
        resolution: TourTargetResolution | null
    ): void {
        this.targetResolution = resolution;
        if (!resolution) {
            this.targetScreenRect = null;
            this.targetBoardRect = null;
            return;
        }

        const projection = projectTourTarget(resolution);
        this.targetScreenRect = projection?.screenRect ?? null;
        this.targetBoardRect = projection?.boardRect ??
            (resolution.space === "board" ? resolution.rect : null);
    }

    /**
     * Re-applies camera reveal after a viewport resize.
     */
    private refreshCameraReveal(): void {
        if (this.status !== "active" || this.advancing) return;
        if (this.suspended) return;
        const step = this.resolvedStep;
        if (!step || !this.targetBoardRect || step.camera.mode !== "reveal") {
            return;
        }

        const token = this.autoAdvanceToken;
        this.camera.reveal(
            this.targetBoardRect,
            step.camera,
            () => this.completeAutoAdvance(token)
        );
    }

    /**
     * Resumes a camera-settled auto-advance after a pending wait or no-op
     * backward navigation leaves the same step current.
     */
    private resumeAutoAdvanceIfSettled(): void {
        if (this.status !== "active" || this.suspended) return;
        if (this.pendingTargetWait) return;
        const step = this.resolvedStep;
        if (!step || step.completion === "host") return;
        if (!step.advanceOnCameraSettled) return;
        if (!this.camera.isSettled()) return;
        this.completeAutoAdvance(this.autoAdvanceToken);
    }

    /**
     * Advances when a camera-settled step has completed.
     *
     * @param token - Auto-advance token
     */
    private completeAutoAdvance(token: number): void {
        if (token !== this.autoAdvanceToken) return;
        if (this.status !== "active") return;
        if (this.suspended) return;

        const step = this.resolvedStep;
        if (!step || step.completion === "host") return;
        if (!step.advanceOnCameraSettled) return;
        if (this.pendingTargetWait) return;
        if (!this.camera.isSettled()) return;

        if (this.advancing) {
            Promise.resolve().then(() => this.completeAutoAdvance(token));
            return;
        }

        this.next();
    }

    /**
     * Handles a recognized canvas click for target-press advancement.
     *
     * @param info - Canvas click information
     */
    private handleCanvasClick(info: CanvasClickInfo): void {
        if (this.status !== "active" || this.advancing) return;
        if (this.suspended) return;
        if (this.pendingTargetWait) return;
        if (!isGameStarted()) return;
        if (info.button !== 0) return;

        const step = this.resolvedStep;
        if (!step || step.completion === "host") return;
        if (!step.target || !step.advanceOnTargetPress) return;
        if (!tourInteractionPassesCanvasInput(step.interaction)) return;
        if (!this.targetScreenRect) return;

        if (!tourRectContainsPoint(this.targetScreenRect, {
            x: info.screenX,
            y: info.screenY,
        })) {
            return;
        }

        this.next();
    }

    /**
     * Publishes the current view state.
     */
    private publishState(): void {
        const step = this.resolvedStep;
        const rect = this.targetScreenRect;
        const effectiveStepCount = this.getEffectiveStepCount();
        const stepPosition = step ? this.getStepPosition(this.currentIndex) : -1;
        const stepKey = step
            ? `${this.tourId}:${this.currentIndex}:${this.stepEpoch}`
            : "";

        const key = [
            this.tourId,
            this.status,
            this.currentIndex,
            stepPosition,
            effectiveStepCount,
            stepKey,
            step?.id ?? "",
            rect ? `${Math.round(rect.x * 10)}:${Math.round(rect.y * 10)}:${Math.round(rect.width * 10)}:${Math.round(rect.height * 10)}` : "",
            step?.markdownHtml ?? "",
            step?.hasCard ?? false,
            step?.controls.back ?? false,
            step?.controls.next ?? false,
            step?.controls.skip ?? false,
            step?.controls.progress ?? false,
            step?.keyboard ?? "",
            isGameStarted(),
            this.suspended,
            this.targetLost,
            this.options.closeOnEscape ?? true,
        ].join("|");

        if (key === this.lastStateKey && this.state.step === step) return;
        this.lastStateKey = key;

        this.state = {
            tourId: this.tourId,
            status: this.status,
            stepIndex: Math.max(0, this.currentIndex),
            stepPosition,
            stepCount: this.options.steps.length,
            effectiveStepCount,
            stepKey,
            step,
            targetScreenRect: this.targetScreenRect,
            targetBoardRect: this.targetBoardRect,
            canGoBack: stepPosition > 0,
            canGoNext: this.status === "active",
            progress: effectiveStepCount > 0 && stepPosition >= 0
                ? Math.min(1, (stepPosition + 1) / effectiveStepCount)
                : 0,
            gameStarted: isGameStarted(),
            suspended: this.suspended,
            targetLost: this.targetLost,
            closeOnEscape: this.options.closeOnEscape ?? true,
        };
        this.publish(this.state);
    }

    /**
     * Finishes or tears down the tour.
     *
     * @param status - Terminal status
     */
    private finishWithStatus(
        status: "finished" | "skipped" | "replaced" | "destroyed"
    ): void {
        this.suspended = false;
        this.suspendFreezeCamera = false;
        this.resumeQueued = false;
        this.resumeToken++;
        this.hostCompletionQueued = false;
        this.hostTargetAnchor = null;
        this.targetLost = false;

        if (this.status !== "active") {
            this.status = status;
            return;
        }

        this.status = status;
        this.clickSubscriptionToken++;
        this.cancelPendingTargetWait();

        if (this.frameHandle !== null) {
            cancelAnimationFrame(this.frameHandle);
            this.frameHandle = null;
        }
        this.canvasClickUnsubscribe?.();
        this.canvasClickUnsubscribe = null;
        this.viewportResizeUnsubscribe?.();
        this.viewportResizeUnsubscribe = null;

        const left = this.detachCurrentStep();
        this.camera.finish(this.exitOptions);
        this.publishState();
        this.pause.end();

        if (left) this.notifyStepLeave(left);

        if (status === "finished") {
            safeCall(this.options.onFinish);
        } else if (status === "skipped") {
            safeCall(this.options.onSkip);
        }
    }

    /**
     * Resolves a step's content and defaults without resolving its target.
     *
     * @param step - Authored step
     * @returns Resolved step or null
     */
    private resolveStep(step: TourStep): TourResolvedStep | null {
        const target = step.target ?? null;
        const markdown = typeof step.markdown === "string" ? step.markdown : "";
        const media = resolveTourGraphic(
            step.media,
            this.options.assets ?? {},
            "contain"
        );
        const hasCard = markdown.trim().length > 0 || media !== null;

        let markdownHtml: string | null = null;
        if (markdown.trim().length > 0) {
            try {
                markdownHtml = renderTourMarkdown(
                    markdown,
                    this.options.assets ?? {}
                );
            } catch (error) {
                console.error("[Tour] Markdown rendering failed", error);
                markdownHtml = `<p>${escapeTourHtml(markdown).replace(/\n/g, "<br>")}</p>`;
            }
        }

        const placement = step.placement ?? "auto";
        const dim = step.dim ?? (hasCard || target !== null);
        let interaction = step.interaction ??
            this.options.interaction ??
            (dim
                ? (target ? "target" : hasCard ? "blocked" : "passthrough")
                : "passthrough");
        if (
            (interaction === "target" || interaction === "blocked-target") &&
            !target
        ) {
            console.warn(
                "[Tour] Target interaction requires a target; using fallback"
            );
            interaction = hasCard ? "blocked" : "passthrough";
        }

        const completion: TourCompletionPolicy = step.completion ?? "auto";
        if (
            completion === "host" &&
            (step.advanceOnTargetPress === true ||
                step.advanceOnCameraSettled === true)
        ) {
            console.warn(
                "[Tour] Host-completed steps ignore automatic advance flags"
            );
        }

        let advanceOnTargetPress = completion === "host"
            ? false
            : (step.advanceOnTargetPress ??
                (target !== null && tourInteractionPassesCanvasInput(interaction)));
        if (!tourInteractionPassesCanvasInput(interaction) && advanceOnTargetPress) {
            console.warn("[Tour] Blocked interactions cannot receive target presses; disabling target advance");
            advanceOnTargetPress = false;
        }
        if (!target) advanceOnTargetPress = false;

        const advanceOnCameraSettled = completion === "host"
            ? false
            : (step.advanceOnCameraSettled ?? false);

        const controls = this.resolveStepControls(step);
        const controlsStyle = this.resolveStepControlsStyle(step);
        const camera = this.resolveStepCamera(step);
        const keyboard = this.resolveStepKeyboard(step, target, interaction);

        return {
            source: step,
            id: step.id ?? null,
            target,
            targetBounds: step.targetBounds ?? "visual",
            markdown,
            markdownHtml,
            hasCard,
            placement,
            interaction,
            advanceOnTargetPress,
            advanceOnCameraSettled,
            completion,
            dim,
            dimColor: step.dimColor ?? this.theme.dimColor,
            controls,
            controlsStyle,
            highlight: this.resolveHighlight(step, target !== null, interaction),
            pointer: this.resolvePointer(step, target !== null, hasCard, placement),
            backdrop: step.backdrop === false
                ? null
                : resolveTourGraphic(
                    step.backdrop !== undefined ? step.backdrop : this.theme.backdrop,
                    this.options.assets ?? {},
                    "cover"
                ),
            cardBackground: step.cardBackground === false
                ? null
                : resolveTourGraphic(
                    step.cardBackground !== undefined
                        ? step.cardBackground
                        : this.theme.cardBackground,
                    this.options.assets ?? {},
                    "cover"
                ),
            media,
            camera,
            keyboard,
            theme: this.theme,
        };
    }

    /**
     * Resolves control visibility and labels for a step.
     *
     * @param step - Authored step
     * @returns Resolved control options
     */
    private resolveStepControls(step: TourStep): ResolvedTourControls {
        const tourLabels = this.options.controls === false
            ? undefined
            : this.options.controls?.labels;
        const stepLabels = step.controls === false
            ? undefined
            : step.controls?.labels;
        const labels: ResolvedTourControlLabels = {
            ...DEFAULT_TOUR_CONTROL_LABELS,
            ...tourLabels,
            ...stepLabels,
        };

        if (this.options.controls === false || step.controls === false) {
            return {
                back: false,
                next: false,
                skip: false,
                progress: false,
                labels,
            };
        }

        const tourControls: TourControlsOptions = this.options.controls ?? {};
        const stepControls: TourControlsOptions = step.controls ?? {};

        return {
            back: stepControls.back ?? tourControls.back ?? true,
            next: stepControls.next ?? tourControls.next ?? true,
            skip: stepControls.skip ?? tourControls.skip ?? true,
            progress: stepControls.progress ?? tourControls.progress ?? true,
            labels,
        };
    }

    /**
     * Resolves control button styles for a step.
     *
     * @param step - Authored step
     * @returns Resolved control styles
     */
    private resolveStepControlsStyle(step: TourStep): ResolvedTourControlsTheme {
        return resolveTourControlsStyle(
            this.theme.controls,
            this.theme,
            step.controlsStyle
        );
    }

    /**
     * Resolves keyboard focus policy for a step.
     *
     * @param step - Authored step
     * @param target - Target, if any
     * @param interaction - Resolved interaction
     * @returns Focus mode
     */
    private resolveStepKeyboard(
        step: TourStep,
        target: TourStep["target"] | null,
        interaction: TourInteractionMode
    ): "tour" | "game" | "none" {
        const requested = step.keyboard ??
            this.options.keyboard ??
            "auto";
        if (requested !== "auto") {
            return requested;
        }
        return target && tourInteractionPassesCanvasInput(interaction)
            ? "game"
            : "tour";
    }

    /**
     * Resolves camera options for a step.
     *
     * @param step - Authored step
     * @returns Resolved camera options
     */
    private resolveStepCamera(step: TourStep): ResolvedTourCameraOptions {
        const base = this.resolveBaseCamera();
        const camera = {
            mode: step.camera?.mode ?? base.mode,
            margin: nonNegative(step.camera?.margin, base.margin),
            animate: step.camera?.animate ?? base.animate,
            durationMs: nonNegative(step.camera?.durationMs, base.durationMs),
        };
        if (prefersReducedTourMotion()) {
            return {
                ...camera,
                animate: false,
                durationMs: 0,
            };
        }
        return camera;
    }

    /**
     * Resolves tour-level camera defaults.
     *
     * @returns Camera options
     */
    private resolveBaseCamera(): ResolvedTourCameraOptions {
        return resolveTourCameraOptions(this.options.camera);
    }

    /**
     * Resolves a step's ring configuration.
     *
     * @param step - Authored step
     * @param hasTarget - Whether a target exists
     * @param interaction - Resolved interaction mode
     * @returns Ring options or null
     */
    private resolveHighlight(
        step: TourStep,
        hasTarget: boolean,
        interaction: TourInteractionMode
    ): ResolvedTourHighlight | null {
        if (!hasTarget || step.highlight === false) return null;
        const options = step.highlight ?? {};
        const base = interaction === "blocked-target"
            ? this.theme.readOnlyHighlight
            : null;
        return {
            shape: options.shape ?? base?.shape ?? "roundedRect",
            padding: nonNegative(options.padding, base?.padding ?? 8),
            radius: nonNegative(options.radius, base?.radius ?? 12),
            color: options.color ?? base?.color ?? this.theme.ringColor,
            width: nonNegative(options.width, base?.width ?? this.theme.ringWidth),
            glow: options.glow ?? base?.glow ?? true,
            pulse: options.pulse ?? base?.pulse ?? true,
        };
    }

    /**
     * Resolves a step's pointer configuration.
     *
     * @param step - Authored step
     * @param hasTarget - Whether a target exists
     * @param hasCard - Whether a card exists
     * @param placement - Card placement
     * @returns Pointer options, or null when disabled or unavailable
     */
    private resolvePointer(
        step: TourStep,
        hasTarget: boolean,
        hasCard: boolean,
        placement: TourStep["placement"]
    ): ResolvedTourPointer | null {
        if (step.pointer === undefined || step.pointer === false) {
            return null;
        }
        if (!hasTarget || !hasCard || placement === "center") {
            return null;
        }
        const options = step.pointer === true ? {} : step.pointer;
        return {
            style: options.style ?? "arrow",
            color: options.color ?? this.theme.pointerColor,
            width: nonNegative(options.width, 2),
            size: nonNegative(options.size, this.theme.pointerSize),
            motion: options.motion ?? this.theme.pointerMotion,
            motionDurationMs: Math.max(
                1,
                nonNegative(
                    options.motionDurationMs,
                    this.theme.pointerMotionDurationMs
                )
            ),
        };
    }

    /**
     * Returns whether a structurally resolved step can be presented.
     *
     * @param step - Resolved step
     * @returns True when the step has a usable advance path
     */
    private isStepEffective(step: TourResolvedStep): boolean {
        if (step.completion === "host") return true;

        if (step.target) {
            return step.hasCard &&
                (step.controls.next || step.keyboard === "tour") ||
                step.advanceOnTargetPress ||
                step.advanceOnCameraSettled;
        }
        return step.hasCard &&
            (step.controls.next || step.keyboard === "tour");
    }
}
