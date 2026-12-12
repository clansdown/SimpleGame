import type { GameObject } from "../gameclasses";
import type { InlineImageMap } from "../inline-images";

/**
 * Lifecycle state of a tour.
 *
 * `finished` and `skipped` are terminal states. `replaced` and `destroyed` are
 * teardown states.
 */
export type TourStatus =
    | "idle"
    | "active"
    | "finished"
    | "skipped"
    | "replaced"
    | "destroyed";

/** Explicit terminal outcome requested by the developer. */
export type TourEndOutcome = "finished" | "skipped";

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

/** How the overlay arbitrates input and target spotlighting. */
export type TourInteractionMode =
    | "blocked"
    | "blocked-target"
    | "target"
    | "passthrough";

/** Who may complete a tour step. */
export type TourCompletionPolicy = "auto" | "host";

/** Shape used for the spotlight cutout and target ring. */
export type TourHighlightShape =
    | "roundedRect"
    | "rect"
    | "circle"
    | "ellipse";

/** Decorative pointer style. */
export type TourPointerStyle = "arrow" | "line" | "chevron";

/** Animation applied to an enabled target pointer. */
export type TourPointerMotion =
    | "none"
    | "pulse"
    | "travel"
    | "bounce";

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
    /** URL, image element, or named inline asset. */
    source: TourGraphicSource;
    /** Accessible alternative text. */
    alt?: string;
    /** How the image fills its slot. Defaults to the slot's fit. */
    fit?: "cover" | "contain" | "fill";
    /** CSS object-position value for cropping. */
    position?: string;
    /** Opacity in the range 0..1. */
    opacity?: number;
    /** Explicit display width in CSS pixels. */
    width?: number;
    /** Explicit display height in CSS pixels. */
    height?: number;
};

/** Target highlight configuration. */
export type TourHighlightOptions = {
    /** Decorative ring shape. Defaults to `"roundedRect"`. */
    shape?: TourHighlightShape;
    /** Ring padding; does not change the spotlight/input hole. */
    padding?: number;
    /** Rounded-rectangle radius. */
    radius?: number;
    /** Ring stroke color. Defaults to the theme ring color. */
    color?: string;
    /** Ring stroke width. Defaults to the theme ring width. */
    width?: number;
    /** Add a glow effect. Defaults to `true`. */
    glow?: boolean;
    /** Animate the ring; suppressed by reduced motion. Defaults to `true`. */
    pulse?: boolean;
};

/** Target pointer configuration. */
export type TourPointerOptions = {
    /** Pointer shape. Defaults to `"arrow"`. */
    style?: TourPointerStyle;
    /** Pointer color. Defaults to the theme pointer color. */
    color?: string;
    /** Stroke width. */
    width?: number;
    /** Pointer size. Defaults to the theme pointer size. */
    size?: number;
    /** Motion mode. Defaults to the theme motion, then `"bounce"`. */
    motion?: TourPointerMotion;
    /** Motion duration in milliseconds; defaults to the theme duration, then 900. */
    motionDurationMs?: number;
};

/** Per-step camera options. */
export type TourStepCameraOptions = {
    /** Camera mode. Defaults to the tour camera mode, then `"reveal"`. */
    mode?: TourCameraMode;
    /** Board-space margin around the target. Defaults to `48`. */
    margin?: number;
    /** Animate the reveal. Defaults to `true`; reduced motion forces false. */
    animate?: boolean;
    /** Reveal duration in milliseconds. Defaults to `320`; reduced motion forces 0. */
    durationMs?: number;
};

/** Tour-wide camera options. */
export type TourCameraOptions = TourStepCameraOptions & {
    /** Camera position policy at exit. Defaults to `"leave"`. */
    exitPosition?: TourCameraExitPosition;
    /** Player-follow policy at exit. Defaults to `"restore"`. */
    exitFollow?: TourCameraExitFollow;
};

/** Preset visual treatment for a tour control button. */
export type TourButtonVariant = "primary" | "ghost" | "text";

/** Visible text for each tour control button. */
export type TourControlLabels = {
    /** Back button text. */
    back?: string;
    /** Next button text when more effective steps remain. */
    next?: string;
    /** Next button text on the final effective step. */
    finish?: string;
    /** Skip button text. */
    skip?: string;
};

/** Per-tour or per-step control visibility and labels. */
export type TourControlsOptions = {
    /** Show the Back button when a previous effective step exists. */
    back?: boolean;
    /** Show the Next/Finish button. */
    next?: boolean;
    /** Show the Skip button when a forward effective step exists. */
    skip?: boolean;
    /** Show effective-step progress. */
    progress?: boolean;
    /** Visible button labels. */
    labels?: TourControlLabels;
};

/** Visual overrides for one tour control button. */
export type TourButtonStyle = {
    /** Preset to start from before applying explicit fields. */
    variant?: TourButtonVariant;
    /** Text color. */
    color?: string;
    /** Background color. */
    backgroundColor?: string;
    /** Border color. */
    borderColor?: string;
    /** Border width in CSS pixels. */
    borderWidth?: number;
    /** Corner radius in CSS pixels. */
    borderRadius?: number;
    /** Horizontal padding in CSS pixels. */
    paddingX?: number;
    /** Vertical padding in CSS pixels. */
    paddingY?: number;
    /** Font size in CSS pixels. */
    fontSize?: number;
    /** Font weight. */
    fontWeight?: number;
    /** Opacity in the range 0..1. */
    opacity?: number;
    /** Text color on hover. */
    hoverColor?: string;
    /** Background color on hover. */
    hoverBackgroundColor?: string;
    /** Border color on hover. */
    hoverBorderColor?: string;
};

/** Tour-wide or per-step control button styles. */
export type TourControlsTheme = {
    /** Back button style. */
    back?: TourButtonStyle;
    /** Skip button style. */
    skip?: TourButtonStyle;
    /** Next/Finish button style. */
    next?: TourButtonStyle;
};

/** Visual defaults for a tour. */
export type TourTheme = {
    /** Accent used by ring/pointer defaults. */
    accentColor?: string;
    /** Backdrop dim layer. Defaults to `rgba(0, 0, 0, 0.45)`. */
    dimColor?: string;
    /** Card surface when no card background image is set. */
    cardBackgroundColor?: string;
    /** Primary card text. */
    cardTextColor?: string;
    /** Secondary/muted card text. */
    cardMutedTextColor?: string;
    /** Card border color. */
    cardBorderColor?: string;
    /** Card corner radius. */
    cardRadius?: number;
    /** Maximum card width; clamped to at least 240. */
    cardMaxWidth?: number;
    /** Card inner padding. */
    cardPadding?: number;
    /** Card box shadow. */
    cardShadow?: string;
    /** Card body font. */
    fontFamily?: string;
    /** Card heading font; defaults to `fontFamily` when that is set. */
    headingFontFamily?: string;
    /** Decorative target ring color. */
    ringColor?: string;
    /** Decorative target ring width. */
    ringWidth?: number;
    /** Base ring styling for read-only `blocked-target` steps. */
    readOnlyHighlight?: TourHighlightOptions;
    /** Card pointer color. */
    pointerColor?: string;
    /** Card pointer size. */
    pointerSize?: number;
    /** Default motion for enabled pointers. Defaults to `"bounce"`. */
    pointerMotion?: TourPointerMotion;
    /** Default pointer motion duration in milliseconds. Defaults to `900`. */
    pointerMotionDurationMs?: number;
    /** Card/ring motion duration in milliseconds; capped at 2000. */
    motionDurationMs?: number;
    /** Default button styling for Back, Skip, and Next/Finish. */
    controls?: TourControlsTheme;
    /** Default full-screen backdrop graphic. */
    backdrop?: TourGraphic | null;
    /** Default card background graphic. */
    cardBackground?: TourGraphic | null;
};

/** One developer-authored tour step. */
export type TourStep = {
    /** Author-chosen stable identity. Runtime identity is `TourViewState.stepKey`. */
    id?: string;
    /** GameObject, rectangle, or resolver. Omit only for a card-only step. */
    target?: TourTarget;
    /** Bounds used for objects. Defaults to `"visual"`. */
    targetBounds?: TourTargetBoundsMode;

    /** Trusted card Markdown. A non-empty value or media creates a card. */
    markdown?: string;
    /** Preferred card placement. Defaults to `"auto"`. */
    placement?: TourPlacement;
    /** Input arbitration. Overrides the tour default, then infers from content. */
    interaction?: TourInteractionMode;
    /** Advance after a click inside the target. Defaults to true for target/passthrough steps. */
    advanceOnTargetPress?: boolean;
    /** Advance when the step's camera reveal settles. Defaults to false. */
    advanceOnCameraSettled?: boolean;
    /**
     * Completion owner. `"auto"` uses target press, camera settling, and
     * controls. `"host"` disables automatic advancement and waits for
     * `completeTourStep()`.
     */
    completion?: TourCompletionPolicy;

    /** Decorative ring options, or false to disable. */
    highlight?: false | TourHighlightOptions;
    /**
     * Card pointer. Disabled when omitted or false; true uses defaults,
     * and an options object enables and configures it.
     */
    pointer?: boolean | TourPointerOptions;
    /**
     * Show the dimmer behind the overlay. Visual only; does not change input
     * blocking. Defaults to true for target/card steps.
     */
    dim?: boolean;
    /** Dim color override; ignored when `dim` is false. */
    dimColor?: string;
    /** Control visibility and labels. Overrides the tour defaults. */
    controls?: false | TourControlsOptions;
    /** Per-step control button style overrides. */
    controlsStyle?: TourControlsTheme;

    /** Full-screen backdrop graphic, or false to disable the theme default. */
    backdrop?: TourGraphic | false;
    /** Card background graphic, or false to disable the theme default. */
    cardBackground?: TourGraphic | false;
    /** Illustration above the Markdown. */
    media?: TourGraphic;

    /** Per-step camera overrides. */
    camera?: TourStepCameraOptions;
    /** Keyboard focus policy. Defaults to the tour default, then `"auto"`. */
    keyboard?: TourKeyboardMode;

    /** Step entry callback; runs before `TourOptions.onStepEnter`. */
    onEnter?: () => void;
    /** Step leave callback; runs before `TourOptions.onStepLeave`. */
    onLeave?: () => void;
};

/** Developer-facing tour configuration. */
export type TourOptions = {
    /** Ordered authored steps. */
    steps: TourStep[];
    /** Assets used by Markdown inline images and `{ asset }` graphics. */
    assets?: InlineImageMap;
    /** Visual defaults. */
    theme?: TourTheme;
    /** Pause the game for the whole tour. Defaults to false. */
    pause?: boolean;
    /** Tour-wide camera defaults and exit policy. */
    camera?: TourCameraOptions;
    /** Default control visibility and labels for every step. */
    controls?: false | TourControlsOptions;
    /** Default interaction for steps that do not set one. */
    interaction?: TourInteractionMode;
    /** Default keyboard policy for steps that do not set one. */
    keyboard?: TourKeyboardMode;
    /** Capture Escape before the canvas and skip. Defaults to true. */
    closeOnEscape?: boolean;

    /** Tour started, before the first step is selected. */
    onStart?: () => void;
    /** Step entered; `index` is the authored step index. */
    onStepEnter?: (step: TourStep, index: number) => void;
    /** Step left; `index` is the authored step index. */
    onStepLeave?: (step: TourStep, index: number) => void;
    /** Target missing and step marked skipped; `index` is authored. */
    onTargetMissing?: (step: TourStep, index: number) => void;
    /** Finished normally. */
    onFinish?: () => void;
    /** Skipped through Skip, Escape when enabled, or `endTour("skipped")`. */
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
    motion: TourPointerMotion;
    motionDurationMs: number;
};

/** Control labels after defaults. */
export type ResolvedTourControlLabels = {
    back: string;
    next: string;
    finish: string;
    skip: string;
};

/** Control visibility and labels after defaults. */
export type ResolvedTourControls = {
    back: boolean;
    next: boolean;
    skip: boolean;
    progress: boolean;
    labels: ResolvedTourControlLabels;
};

/** One control button style after presets and overrides. */
export type ResolvedTourButtonStyle = {
    variant: TourButtonVariant;
    color: string;
    backgroundColor: string;
    borderColor: string;
    borderWidth: number;
    borderRadius: number;
    paddingX: number;
    paddingY: number;
    fontSize: number;
    fontWeight: number;
    opacity: number;
    hoverColor: string;
    hoverBackgroundColor: string;
    hoverBorderColor: string;
};

/** Control button styles after defaults and overrides. */
export type ResolvedTourControlsTheme = {
    back: ResolvedTourButtonStyle;
    skip: ResolvedTourButtonStyle;
    next: ResolvedTourButtonStyle;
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
    readOnlyHighlight: ResolvedTourHighlight;
    pointerColor: string;
    pointerSize: number;
    pointerMotion: TourPointerMotion;
    pointerMotionDurationMs: number;
    motionDurationMs: number;
    controls: ResolvedTourControlsTheme;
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
    completion: TourCompletionPolicy;
    dim: boolean;
    dimColor: string;
    controls: ResolvedTourControls;
    controlsStyle: ResolvedTourControlsTheme;
    highlight: ResolvedTourHighlight | null;
    pointer: ResolvedTourPointer | null;
    backdrop: ResolvedTourGraphic | null;
    cardBackground: ResolvedTourGraphic | null;
    media: ResolvedTourGraphic | null;
    camera: ResolvedTourCameraOptions;
    keyboard: "tour" | "game" | "none";
    theme: ResolvedTourTheme;
};

/** State published to the overlay and host subscriptions. */
export type TourViewState = {
    /** Session identity; changes when a new tour starts. */
    tourId: number;
    /** Current lifecycle status. */
    status: TourStatus;
    /** Zero-based authored step index; last index when no step is attached. */
    stepIndex: number;
    /** Zero-based effective position, or -1 when no step is attached. */
    stepPosition: number;
    /** Authored step count, retained for API compatibility. */
    stepCount: number;
    /** Currently eligible, not-yet-skipped step count. */
    effectiveStepCount: number;
    /** Stable identity for the attached entry; empty when no step is attached. */
    stepKey: string;
    /** Resolved step snapshot. Treat as read-only. */
    step: TourResolvedStep | null;
    /** Current target rectangle in canvas pixels. */
    targetScreenRect: TourRect | null;
    /** Current target rectangle in board units. */
    targetBoardRect: TourRect | null;
    /** Whether Back has an effective previous step. */
    canGoBack: boolean;
    /**
     * Whether the controller is active. Next/Finish uses effectiveStepCount.
     * This does not imply the surface is visible; check `suspended`.
     */
    canGoNext: boolean;
    /** Effective progress in 0..1, or 0 without a step. */
    progress: number;
    /** Whether the engine's click-to-begin/loading phase has completed. */
    gameStarted: boolean;
    /** Whether the tour surface is suspended while the tour stays active. */
    suspended: boolean;
    /**
     * Whether the current host step's target is currently unresolved. The
     * published target rectangles retain the last known anchor while true.
     */
    targetLost: boolean;
    /** Resolved close-on-Escape policy. */
    closeOnEscape: boolean;
};
