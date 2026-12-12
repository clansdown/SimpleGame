import { cancelCanvasPointerState } from "../simplegame";

/**
 * Options for the tour input bridge.
 */
export type TourInputBridgeOptions = {
    getCanvas: () => HTMLCanvasElement | undefined;
    isTourActive: () => boolean;
};

/** Options for detaching the tour input bridge. */
export type TourInputBridgeDetachOptions = {
    /**
     * Whether to cancel a press that began on the canvas. Defaults to true.
     * Suspension passes false so a host action in progress is not canceled.
     */
    cancelActivePress?: boolean;
};

/**
 * Reconciles canvas pointer presses whose matching release is captured by DOM
 * above the canvas.
 *
 * The engine listens for mouse/touch release on the canvas. When a press begins
 * on the canvas and ends over the tour input shield or card, the canvas never
 * receives the release. This bridge detects that case and asks the engine to
 * cancel the press without synthesizing a click.
 */
export class TourInputBridge {
    private readonly getCanvas: () => HTMLCanvasElement | undefined;
    private readonly isTourActive: () => boolean;

    private attached: boolean = false;
    private pressedOnCanvas: boolean = false;
    private activePointerId: number | null = null;
    private pressedButton: number = 0;

    private readonly pointerDownListener = (event: PointerEvent): void => {
        this.handlePointerDownCapture(event);
    };

    private readonly pointerUpListener = (event: PointerEvent): void => {
        this.handlePointerUpCapture(event);
    };

    private readonly pointerCancelListener = (event: PointerEvent): void => {
        this.handlePointerCancel(event);
    };

    private readonly blurListener = (): void => {
        this.handleWindowBlur();
    };

    /**
     * @param options - Canvas and active-tour accessors
     */
    constructor(options: TourInputBridgeOptions) {
        this.getCanvas = options.getCanvas;
        this.isTourActive = options.isTourActive;
    }

    /**
     * Adds the window-level pointer listeners.
     */
    attach(): void {
        if (this.attached) return;
        this.attached = true;
        window.addEventListener("pointerdown", this.pointerDownListener, true);
        window.addEventListener("pointerup", this.pointerUpListener, true);
        window.addEventListener("pointercancel", this.pointerCancelListener, true);
        window.addEventListener("blur", this.blurListener);
    }

    /**
     * Removes listeners and optionally cancels an armed press.
     *
     * @param options - Detach options; cancellation defaults to true
     */
    detach(options: TourInputBridgeDetachOptions = {}): void {
        if (!this.attached) return;
        this.attached = false;
        if (options.cancelActivePress ?? true) {
            this.cancelActivePress();
        } else {
            this.clearPress();
        }
        window.removeEventListener("pointerdown", this.pointerDownListener, true);
        window.removeEventListener("pointerup", this.pointerUpListener, true);
        window.removeEventListener("pointercancel", this.pointerCancelListener, true);
        window.removeEventListener("blur", this.blurListener);
    }

    /**
     * Records a primary press that begins on the canvas.
     *
     * @param event - Pointer event
     */
    private handlePointerDownCapture(event: PointerEvent): void {
        if (!this.isTourActive() || !event.isPrimary) return;
        const canvas = this.getCanvas();
        if (!canvas || event.target !== canvas) return;

        this.pressedOnCanvas = true;
        this.activePointerId = event.pointerId;
        this.pressedButton = event.button;
    }

    /**
     * Cancels the engine press when the matching release is not on the canvas.
     *
     * @param event - Pointer event
     */
    private handlePointerUpCapture(event: PointerEvent): void {
        if (!this.pressedOnCanvas ||
            event.pointerId !== this.activePointerId) {
            return;
        }

        const canvas = this.getCanvas();
        const releasedOnCanvas = canvas !== undefined && event.target === canvas;
        const button = this.pressedButton;
        this.clearPress();

        if (!releasedOnCanvas) {
            cancelCanvasPointerState(button, event.clientX, event.clientY);
        }
    }

    /**
     * Cancels an interrupted press.
     *
     * @param event - Pointer event
     */
    private handlePointerCancel(event: PointerEvent): void {
        if (!this.pressedOnCanvas ||
            event.pointerId !== this.activePointerId) {
            return;
        }
        this.cancelActivePress(event.clientX, event.clientY);
    }

    /**
     * Cancels an armed press when the window loses focus.
     */
    private handleWindowBlur(): void {
        this.cancelActivePress();
    }

    /**
     * Cancels the engine press and clears local tracking.
     *
     * @param clientX - Optional release X coordinate
     * @param clientY - Optional release Y coordinate
     */
    private cancelActivePress(clientX?: number, clientY?: number): void {
        if (!this.pressedOnCanvas) return;
        const button = this.pressedButton;
        this.clearPress();
        cancelCanvasPointerState(button, clientX, clientY);
    }

    /**
     * Clears local press tracking.
     */
    private clearPress(): void {
        this.pressedOnCanvas = false;
        this.activePointerId = null;
        this.pressedButton = 0;
    }
}
