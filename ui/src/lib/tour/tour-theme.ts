import type {
    ResolvedTourButtonStyle,
    ResolvedTourCameraExitOptions,
    ResolvedTourCameraOptions,
    ResolvedTourControlsTheme,
    ResolvedTourHighlight,
    ResolvedTourTheme,
    TourButtonStyle,
    TourButtonVariant,
    TourCameraOptions,
    TourControlsTheme,
    TourHighlightOptions,
    TourTheme,
} from "./tour-types";

type TourControlPalette = Pick<
    ResolvedTourTheme,
    "accentColor" | "cardTextColor" | "cardMutedTextColor" | "cardBorderColor"
>;

function finiteOrDefault(value: number | undefined, fallback: number): number {
    return Number.isFinite(value) ? value as number : fallback;
}

function nonNegative(value: number | undefined, fallback: number): number {
    return Math.max(0, finiteOrDefault(value, fallback));
}

function atLeast(value: number | undefined, fallback: number, minimum: number): number {
    return Math.max(minimum, finiteOrDefault(value, fallback));
}

function clampOpacity(value: number | undefined, fallback: number): number {
    return Math.max(0, Math.min(1, finiteOrDefault(value, fallback)));
}

/**
 * Resolves the default highlight used by read-only `blocked-target` steps.
 *
 * @param options - Optional theme overrides
 * @param mutedColor - Fallback color derived from the card palette
 * @returns Fully resolved read-only highlight
 */
function resolveTourReadOnlyHighlight(
    options: TourHighlightOptions | undefined,
    mutedColor: string
): ResolvedTourHighlight {
    return {
        shape: options?.shape ?? "roundedRect",
        padding: nonNegative(options?.padding, 8),
        radius: nonNegative(options?.radius, 12),
        color: options?.color ?? mutedColor,
        width: nonNegative(options?.width, 2),
        glow: options?.glow ?? false,
        pulse: options?.pulse ?? false,
    };
}

/**
 * Creates the built-in visual presets for tour control buttons.
 *
 * @param palette - Resolved colors used by the presets
 * @returns Button presets keyed by variant
 */
function createTourButtonPresets(
    palette: TourControlPalette
): Record<TourButtonVariant, ResolvedTourButtonStyle> {
    return {
        text: {
            variant: "text",
            color: palette.cardMutedTextColor,
            backgroundColor: "transparent",
            borderColor: "transparent",
            borderWidth: 0,
            borderRadius: 9,
            paddingX: 6,
            paddingY: 4,
            fontSize: 12,
            fontWeight: 500,
            opacity: 0.72,
            hoverColor: palette.cardTextColor,
            hoverBackgroundColor: "transparent",
            hoverBorderColor: "transparent",
        },
        ghost: {
            variant: "ghost",
            color: palette.cardMutedTextColor,
            backgroundColor: "transparent",
            borderColor: palette.cardBorderColor,
            borderWidth: 1,
            borderRadius: 9,
            paddingX: 12,
            paddingY: 7,
            fontSize: 13,
            fontWeight: 650,
            opacity: 1,
            hoverColor: palette.cardTextColor,
            hoverBackgroundColor: "rgba(255, 255, 255, 0.08)",
            hoverBorderColor: palette.cardBorderColor,
        },
        primary: {
            variant: "primary",
            color: "#08111f",
            backgroundColor: palette.accentColor,
            borderColor: "transparent",
            borderWidth: 1,
            borderRadius: 9,
            paddingX: 12,
            paddingY: 7,
            fontSize: 13,
            fontWeight: 650,
            opacity: 1,
            hoverColor: "#08111f",
            hoverBackgroundColor: palette.accentColor,
            hoverBorderColor: "transparent",
        },
    };
}

/**
 * Merges one button style over a resolved base style.
 *
 * A supplied variant selects its preset first; explicit fields then override
 * that preset or the provided base.
 *
 * @param presets - Built-in button presets
 * @param base - Current resolved style
 * @param override - Optional developer override
 * @returns Resolved button style
 */
function resolveTourButtonStyle(
    presets: Record<TourButtonVariant, ResolvedTourButtonStyle>,
    base: ResolvedTourButtonStyle,
    override?: TourButtonStyle
): ResolvedTourButtonStyle {
    if (!override) return base;

    const requestedPreset = override.variant
        ? presets[override.variant]
        : null;
    const variant = requestedPreset?.variant ?? base.variant;
    const source = requestedPreset ?? base;

    return {
        variant,
        color: override.color ?? source.color,
        backgroundColor:
            override.backgroundColor ?? source.backgroundColor,
        borderColor: override.borderColor ?? source.borderColor,
        borderWidth: nonNegative(override.borderWidth, source.borderWidth),
        borderRadius: nonNegative(override.borderRadius, source.borderRadius),
        paddingX: nonNegative(override.paddingX, source.paddingX),
        paddingY: nonNegative(override.paddingY, source.paddingY),
        fontSize: nonNegative(override.fontSize, source.fontSize),
        fontWeight: nonNegative(override.fontWeight, source.fontWeight),
        opacity: clampOpacity(override.opacity, source.opacity),
        hoverColor: override.hoverColor ?? source.hoverColor,
        hoverBackgroundColor:
            override.hoverBackgroundColor ?? source.hoverBackgroundColor,
        hoverBorderColor:
            override.hoverBorderColor ?? source.hoverBorderColor,
    };
}

/**
 * Resolves theme-level control styles over the built-in presets.
 *
 * @param palette - Resolved tour colors
 * @param overrides - Optional theme control overrides
 * @returns Fully resolved control button styles
 */
function resolveTourControlsTheme(
    palette: TourControlPalette,
    overrides?: TourControlsTheme
): ResolvedTourControlsTheme {
    const presets = createTourButtonPresets(palette);
    return {
        back: resolveTourButtonStyle(presets, presets.text, overrides?.back),
        skip: resolveTourButtonStyle(presets, presets.ghost, overrides?.skip),
        next: resolveTourButtonStyle(presets, presets.primary, overrides?.next),
    };
}

/**
 * Resolves per-step control styles over already-resolved theme styles.
 *
 * @param base - Theme-level resolved control styles
 * @param palette - Resolved tour colors
 * @param overrides - Optional per-step control overrides
 * @returns Control styles for one step
 */
export function resolveTourControlsStyle(
    base: ResolvedTourControlsTheme,
    palette: TourControlPalette,
    overrides?: TourControlsTheme
): ResolvedTourControlsTheme {
    if (!overrides) return base;
    const presets = createTourButtonPresets(palette);
    return {
        back: resolveTourButtonStyle(presets, base.back, overrides.back),
        skip: resolveTourButtonStyle(presets, base.skip, overrides.skip),
        next: resolveTourButtonStyle(presets, base.next, overrides.next),
    };
}

/**
 * Converts one resolved button style into CSS custom properties.
 *
 * @param button - Button identity used as the variable prefix
 * @param style - Resolved button style
 * @returns CSS custom-property declarations
 */
function buttonStyleToCssVariables(
    button: "back" | "skip" | "next",
    style: ResolvedTourButtonStyle
): string[] {
    return [
        `--tour-${button}-fg:${style.color}`,
        `--tour-${button}-bg:${style.backgroundColor}`,
        `--tour-${button}-border:${style.borderColor}`,
        `--tour-${button}-border-width:${style.borderWidth}px`,
        `--tour-${button}-radius:${style.borderRadius}px`,
        `--tour-${button}-padding-x:${style.paddingX}px`,
        `--tour-${button}-padding-y:${style.paddingY}px`,
        `--tour-${button}-font-size:${style.fontSize}px`,
        `--tour-${button}-font-weight:${style.fontWeight}`,
        `--tour-${button}-opacity:${style.opacity}`,
        `--tour-${button}-hover-fg:${style.hoverColor}`,
        `--tour-${button}-hover-bg:${style.hoverBackgroundColor}`,
        `--tour-${button}-hover-border:${style.hoverBorderColor}`,
    ];
}

/**
 * Converts resolved control button styles into CSS custom properties.
 *
 * @param controls - Resolved control styles
 * @returns Inline CSS custom-property declarations
 */
export function controlsToCssVariables(
    controls: ResolvedTourControlsTheme
): string {
    return [
        ...buttonStyleToCssVariables("back", controls.back),
        ...buttonStyleToCssVariables("skip", controls.skip),
        ...buttonStyleToCssVariables("next", controls.next),
    ].join(";");
}

const DEFAULT_TOUR_CONTROL_PALETTE: TourControlPalette = {
    accentColor: "#66aaff",
    cardTextColor: "#f4f6fb",
    cardMutedTextColor: "#b8c0cf",
    cardBorderColor: "rgba(255, 255, 255, 0.14)",
};

/** Built-in visual defaults for tours. */
export const DEFAULT_TOUR_THEME: ResolvedTourTheme = {
    accentColor: DEFAULT_TOUR_CONTROL_PALETTE.accentColor,
    dimColor: "rgba(0, 0, 0, 0.45)",
    cardBackgroundColor: "rgba(20, 24, 32, 0.96)",
    cardTextColor: DEFAULT_TOUR_CONTROL_PALETTE.cardTextColor,
    cardMutedTextColor: DEFAULT_TOUR_CONTROL_PALETTE.cardMutedTextColor,
    cardBorderColor: DEFAULT_TOUR_CONTROL_PALETTE.cardBorderColor,
    cardRadius: 16,
    cardMaxWidth: 400,
    cardPadding: 20,
    cardShadow: "0 18px 60px rgba(0, 0, 0, 0.5)",
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    headingFontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    ringColor: "#66aaff",
    ringWidth: 3,
    readOnlyHighlight: resolveTourReadOnlyHighlight(
        undefined,
        DEFAULT_TOUR_CONTROL_PALETTE.cardMutedTextColor
    ),
    pointerColor: "#66aaff",
    pointerSize: 14,
    pointerMotion: "bounce",
    pointerMotionDurationMs: 900,
    motionDurationMs: 180,
    controls: resolveTourControlsTheme(DEFAULT_TOUR_CONTROL_PALETTE),
    backdrop: null,
    cardBackground: null,
};

/** Built-in camera defaults. */
export const DEFAULT_TOUR_CAMERA_OPTIONS: ResolvedTourCameraOptions = {
    mode: "reveal",
    margin: 48,
    animate: true,
    durationMs: 320,
};

/** Built-in camera-exit defaults. */
export const DEFAULT_TOUR_CAMERA_EXIT_OPTIONS: ResolvedTourCameraExitOptions = {
    exitPosition: "leave",
    exitFollow: "restore",
};

/**
 * Merges and normalizes a tour theme with the built-in defaults.
 *
 * @param theme - Optional developer theme
 * @returns Fully resolved theme
 */
export function resolveTourTheme(theme?: TourTheme): ResolvedTourTheme {
    const accentColor = theme?.accentColor ?? DEFAULT_TOUR_THEME.accentColor;
    const cardTextColor =
        theme?.cardTextColor ?? DEFAULT_TOUR_THEME.cardTextColor;
    const cardMutedTextColor =
        theme?.cardMutedTextColor ?? DEFAULT_TOUR_THEME.cardMutedTextColor;
    const cardBorderColor =
        theme?.cardBorderColor ?? DEFAULT_TOUR_THEME.cardBorderColor;
    const palette: TourControlPalette = {
        accentColor,
        cardTextColor,
        cardMutedTextColor,
        cardBorderColor,
    };

    return {
        accentColor,
        dimColor: theme?.dimColor ?? DEFAULT_TOUR_THEME.dimColor,
        cardBackgroundColor:
            theme?.cardBackgroundColor ?? DEFAULT_TOUR_THEME.cardBackgroundColor,
        cardTextColor,
        cardMutedTextColor,
        cardBorderColor,
        cardRadius: nonNegative(theme?.cardRadius, DEFAULT_TOUR_THEME.cardRadius),
        cardMaxWidth: atLeast(
            theme?.cardMaxWidth,
            DEFAULT_TOUR_THEME.cardMaxWidth,
            240
        ),
        cardPadding: nonNegative(theme?.cardPadding, DEFAULT_TOUR_THEME.cardPadding),
        cardShadow: theme?.cardShadow ?? DEFAULT_TOUR_THEME.cardShadow,
        fontFamily: theme?.fontFamily ?? DEFAULT_TOUR_THEME.fontFamily,
        headingFontFamily:
            theme?.headingFontFamily ??
            theme?.fontFamily ??
            DEFAULT_TOUR_THEME.headingFontFamily,
        ringColor: theme?.ringColor ?? accentColor,
        ringWidth: nonNegative(theme?.ringWidth, DEFAULT_TOUR_THEME.ringWidth),
        readOnlyHighlight: resolveTourReadOnlyHighlight(
            theme?.readOnlyHighlight,
            cardMutedTextColor
        ),
        pointerColor: theme?.pointerColor ?? accentColor,
        pointerSize: nonNegative(theme?.pointerSize, DEFAULT_TOUR_THEME.pointerSize),
        pointerMotion: theme?.pointerMotion ?? DEFAULT_TOUR_THEME.pointerMotion,
        pointerMotionDurationMs: Math.max(
            1,
            nonNegative(
                theme?.pointerMotionDurationMs,
                DEFAULT_TOUR_THEME.pointerMotionDurationMs
            )
        ),
        motionDurationMs: Math.min(
            2000,
            nonNegative(theme?.motionDurationMs, DEFAULT_TOUR_THEME.motionDurationMs)
        ),
        controls: resolveTourControlsTheme(palette, theme?.controls),
        backdrop: theme?.backdrop ?? null,
        cardBackground: theme?.cardBackground ?? null,
    };
}

/**
 * Merges tour-level camera options with defaults.
 *
 * @param options - Optional camera options
 * @returns Resolved camera options
 */
export function resolveTourCameraOptions(
    options?: TourCameraOptions
): ResolvedTourCameraOptions {
    return {
        mode: options?.mode ?? DEFAULT_TOUR_CAMERA_OPTIONS.mode,
        margin: nonNegative(options?.margin, DEFAULT_TOUR_CAMERA_OPTIONS.margin),
        animate: options?.animate ?? DEFAULT_TOUR_CAMERA_OPTIONS.animate,
        durationMs: nonNegative(
            options?.durationMs,
            DEFAULT_TOUR_CAMERA_OPTIONS.durationMs
        ),
    };
}

/**
 * Merges camera-exit options with defaults.
 *
 * @param options - Optional camera options
 * @returns Resolved exit policy
 */
export function resolveTourCameraExitOptions(
    options?: TourCameraOptions
): ResolvedTourCameraExitOptions {
    return {
        exitPosition:
            options?.exitPosition ?? DEFAULT_TOUR_CAMERA_EXIT_OPTIONS.exitPosition,
        exitFollow:
            options?.exitFollow ?? DEFAULT_TOUR_CAMERA_EXIT_OPTIONS.exitFollow,
    };
}

/**
 * Returns whether the user prefers reduced motion.
 *
 * @returns True when the media query matches
 */
export function prefersReducedTourMotion(): boolean {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Converts a resolved theme into CSS custom properties.
 *
 * @param theme - Resolved theme
 * @param controls - Resolved control styles for the current step
 * @returns Inline CSS custom-property declarations
 */
export function themeToCssVariables(
    theme: ResolvedTourTheme,
    controls: ResolvedTourControlsTheme = theme.controls
): string {
    return [
        `--tour-accent:${theme.accentColor}`,
        `--tour-dim:${theme.dimColor}`,
        `--tour-card-bg:${theme.cardBackgroundColor}`,
        `--tour-card-fg:${theme.cardTextColor}`,
        `--tour-card-muted:${theme.cardMutedTextColor}`,
        `--tour-card-border:${theme.cardBorderColor}`,
        `--tour-card-radius:${theme.cardRadius}px`,
        `--tour-card-max-width:${theme.cardMaxWidth}px`,
        `--tour-card-padding:${theme.cardPadding}px`,
        `--tour-card-shadow:${theme.cardShadow}`,
        `--tour-font:${theme.fontFamily}`,
        `--tour-heading-font:${theme.headingFontFamily}`,
        `--tour-ring:${theme.ringColor}`,
        `--tour-ring-width:${theme.ringWidth}`,
        `--tour-pointer:${theme.pointerColor}`,
        `--tour-pointer-size:${theme.pointerSize}`,
        `--tour-motion:${theme.motionDurationMs}ms`,
        controlsToCssVariables(controls),
    ].join(";");
}
