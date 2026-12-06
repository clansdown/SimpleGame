import type { GameObject } from "../gameclasses";
import type { InlineImageMap } from "../inline-images";

/** Lifecycle state of a tour. */
export type TourStatus =
    | "idle"
    | "active"
    | "finished"
    | "skipped"
    | "replaced"
    | "destroyed";

/** Coordinate space used by a target rectangle. */
export type TourSpace = "screen" | "board";

/** Bounds used when targeting a GameObject. */
export type TourTargetBoundsMode = "visual" | "hitbox";

/** Preferred card placement relative to the target. */
export type TourPlacement =
    | "auto"
    | "top"
    | "bottom"
    | "left"
    | "right"
    | "center";

/** How the overlay arbitrates input. */
export type TourInteractionMode =
    | "blocked"
    | "target"
    | "passthrough";

/** Shape used for the spotlight cutout and target ring. */
export type TourHighlightShape =
    | "roundedRect"
    | "rect"
    | "circle"
    | "ellipse";

/** Decorative pointer style. */
export type TourPointerStyle = "arrow" | "line" | "chevron";

/** Keyboard focus policy for a tour step. */
export type TourKeyboardMode =
    | "auto"
    | "tour"
    | "game"
    | "none";

/** Camera behavior for a step. */
export type TourCameraMode = "reveal" | "none";

/** What to do with the camera position when a tour ends. */
export type TourCameraExitPosition = "leave" | "restore";

/** What to do with camera follow mode when a tour ends. */
export type TourCameraExitFollow = "restore" | "leave";

/** Axis-aligned rectangle. */
export type TourRect = {
    x: number;
    y: number;
    width: number;
    height: number;
};

/** A point in either screen or board space. */
export type TourPoint = {
    x: number;
    y: number;
};

/** A width/height pair. */
export type TourSize = {
    width: number;
    height: number;
};

/** A target expressed as a rectangle in canvas pixels. */
export type TourScreenRectTarget = {
    kind: "screenRect";
    rect: TourRect;
};

/** A target expressed as a rectangle in board units. */
export type TourBoardRectTarget = {
    kind: "boardRect";
    rect: TourRect;
};

/** A developer-supplied target resolver. */
export type TourResolverTarget = {
    kind: "resolver";
    space: TourSpace;
    resolve: () => TourRect | null;
};

/** A target supported by the tour system. */
export type TourTarget =
    | GameObject
    | TourScreenRectTarget
    | TourBoardRectTarget
    | TourResolverTarget;

/** Source accepted by a tour graphic slot. */
export type TourGraphicSource =
    | string
    | HTMLImageElement
    | { asset: string };

/** Image or background graphic supplied by the game. */
export type TourGraphic = {
    source: TourGraphicSource;
    alt?: string;
    fit?: "cover" | "contain" | "fill";
    position?: string;
    opacity?: number;
    width?: number;
    height?: number;
};

/** Target highlight configuration. */
export type TourHighlightOptions = {
    shape?: TourHighlightShape;
    padding?: number;
    radius?: number;
    color?: string;
    width?: number;
    glow?: boolean;
    pulse?: boolean;
};

/** Target pointer configuration. */
export type TourPointerOptions = {
    style?: TourPointerStyle;
    color?: string;
    width?: number;
    size?: number;
};

/** Per-step camera options. */
export type TourStepCameraOptions = {
    mode?: TourCameraMode;
    margin?: number;
    animate?: boolean;
    durationMs?: number;
};

/** Tour-wide camera options. */
export type TourCameraOptions = TourStepCameraOptions & {
    exitPosition?: TourCameraExitPosition;
    exitFollow?: TourCameraExitFollow;
};

/** Visual defaults for a tour. */
export type TourTheme = {
    accentColor?: string;
    dimColor?: string;
    cardBackgroundColor?: string;
    cardTextColor?: string;
    cardMutedTextColor?: string;
    cardBorderColor?: string;
    cardRadius?: number;
    cardMaxWidth?: number;
    cardPadding?: number;
    cardShadow?: string;
    fontFamily?: string;
    headingFontFamily?: string;
    ringColor?: string;
    ringWidth?: number;
    pointerColor?: string;
    pointerSize?: number;
    motionDurationMs?: number;
    showProgress?: boolean;
    backdrop?: TourGraphic | null;
    cardBackground?: TourGraphic | null;
};

/** One developer-authored tour step. */
export type TourStep = {
    id?: string;
    target?: TourTarget;
    targetBounds?: TourTargetBoundsMode;

    markdown?: string;
    placement?: TourPlacement;
    interaction?: TourInteractionMode;
    advanceOnTargetPress?: boolean;
    advanceOnCameraSettled?: boolean;

    highlight?: false | TourHighlightOptions;
    pointer?: false | TourPointerOptions;
    dim?: boolean;
    showControls?: boolean;

    backdrop?: TourGraphic | false;
    cardBackground?: TourGraphic | false;
    media?: TourGraphic;

    camera?: TourStepCameraOptions;
    keyboard?: TourKeyboardMode;

    onEnter?: () => void;
    onLeave?: () => void;
};

/** Developer-facing tour configuration. */
export type TourOptions = {
    steps: TourStep[];
    assets?: InlineImageMap;
    theme?: TourTheme;
    pause?: boolean;
    camera?: TourCameraOptions;
    interaction?: TourInteractionMode;
    keyboard?: TourKeyboardMode;
    closeOnEscape?: boolean;

    onStart?: () => void;
    onStepEnter?: (step: TourStep, index: number) => void;
    onStepLeave?: (step: TourStep, index: number) => void;
    onTargetMissing?: (step: TourStep, index: number) => void;
    onFinish?: () => void;
    onSkip?: () => void;
};

/** A graphic after asset resolution. */
export type ResolvedTourGraphic = {
    src: string | null;
    alt: string;
    fit: "cover" | "contain" | "fill";
    position: string;
    opacity: number;
    width: number | null;
    height: number | null;
};

/** Resolved target highlight. */
export type ResolvedTourHighlight = {
    shape: TourHighlightShape;
    padding: number;
    radius: number;
    color: string;
    width: number;
    glow: boolean;
    pulse: boolean;
};

/** Resolved target pointer. */
export type ResolvedTourPointer = {
    style: TourPointerStyle;
    color: string;
    width: number;
    size: number;
};

/** Visual theme after defaults and normalization. */
export type ResolvedTourTheme = {
    accentColor: string;
    dimColor: string;
    cardBackgroundColor: string;
    cardTextColor: string;
    cardMutedTextColor: string;
    cardBorderColor: string;
    cardRadius: number;
    cardMaxWidth: number;
    cardPadding: number;
    cardShadow: string;
    fontFamily: string;
    headingFontFamily: string;
    ringColor: string;
    ringWidth: number;
    pointerColor: string;
    pointerSize: number;
    motionDurationMs: number;
    showProgress: boolean;
    backdrop: TourGraphic | null;
    cardBackground: TourGraphic | null;
};

/** Camera options after defaults. */
export type ResolvedTourCameraOptions = {
    mode: TourCameraMode;
    margin: number;
    animate: boolean;
    durationMs: number;
};

/** Camera exit options after defaults. */
export type ResolvedTourCameraExitOptions = {
    exitPosition: TourCameraExitPosition;
    exitFollow: TourCameraExitFollow;
};

/** A step with all defaults and content resolved. */
export type TourResolvedStep = {
    source: TourStep;
    id: string | null;
    target: TourTarget | null;
    targetBounds: TourTargetBoundsMode;
    markdown: string;
    markdownHtml: string | null;
    hasCard: boolean;
    placement: TourPlacement;
    interaction: TourInteractionMode;
    advanceOnTargetPress: boolean;
    advanceOnCameraSettled: boolean;
    dim: boolean;
    showControls: boolean;
    highlight: ResolvedTourHighlight | null;
    pointer: ResolvedTourPointer | null;
    backdrop: ResolvedTourGraphic | null;
    cardBackground: ResolvedTourGraphic | null;
    media: ResolvedTourGraphic | null;
    camera: ResolvedTourCameraOptions;
    keyboard: "tour" | "game" | "none";
    theme: ResolvedTourTheme;
};

/** State published to the overlay. */
export type TourViewState = {
    tourId: number;
    status: TourStatus;
    /** Authored step index, used for callbacks and diagnostics. */
    stepIndex: number;
    /** Zero-based position in the currently effective step list. */
    stepPosition: number;
    /** Authored step count, retained for API compatibility. */
    stepCount: number;
    /** Number of currently eligible, not-yet-skipped steps. */
    effectiveStepCount: number;
    /** Stable identity for the attached step, or an empty string. */
    stepKey: string;
    step: TourResolvedStep | null;
    targetScreenRect: TourRect | null;
    targetBoardRect: TourRect | null;
    canGoBack: boolean;
    canGoNext: boolean;
    progress: number;
    gameStarted: boolean;
    closeOnEscape: boolean;
};
