import type {
    ResolvedTourCameraExitOptions,
    ResolvedTourCameraOptions,
    ResolvedTourTheme,
    TourCameraOptions,
    TourTheme,
} from "./tour-types";

function finiteOrDefault(value: number | undefined, fallback: number): number {
    return Number.isFinite(value) ? value as number : fallback;
}

function nonNegative(value: number | undefined, fallback: number): number {
    return Math.max(0, finiteOrDefault(value, fallback));
}

function atLeast(value: number | undefined, fallback: number, minimum: number): number {
    return Math.max(minimum, finiteOrDefault(value, fallback));
}

/** Built-in visual defaults for tours. */
export const DEFAULT_TOUR_THEME: ResolvedTourTheme = {
    accentColor: "#66aaff",
    dimColor: "rgba(0, 0, 0, 0.64)",
    cardBackgroundColor: "rgba(20, 24, 32, 0.96)",
    cardTextColor: "#f4f6fb",
    cardMutedTextColor: "#b8c0cf",
    cardBorderColor: "rgba(255, 255, 255, 0.14)",
    cardRadius: 16,
    cardMaxWidth: 400,
    cardPadding: 20,
    cardShadow: "0 18px 60px rgba(0, 0, 0, 0.5)",
    fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    headingFontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
    ringColor: "#66aaff",
    ringWidth: 3,
    pointerColor: "#66aaff",
    pointerSize: 14,
    motionDurationMs: 180,
    showProgress: true,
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
    return {
        accentColor,
        dimColor: theme?.dimColor ?? DEFAULT_TOUR_THEME.dimColor,
        cardBackgroundColor:
            theme?.cardBackgroundColor ?? DEFAULT_TOUR_THEME.cardBackgroundColor,
        cardTextColor: theme?.cardTextColor ?? DEFAULT_TOUR_THEME.cardTextColor,
        cardMutedTextColor:
            theme?.cardMutedTextColor ?? DEFAULT_TOUR_THEME.cardMutedTextColor,
        cardBorderColor:
            theme?.cardBorderColor ?? DEFAULT_TOUR_THEME.cardBorderColor,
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
        pointerColor: theme?.pointerColor ?? accentColor,
        pointerSize: nonNegative(theme?.pointerSize, DEFAULT_TOUR_THEME.pointerSize),
        motionDurationMs: Math.min(
            2000,
            nonNegative(theme?.motionDurationMs, DEFAULT_TOUR_THEME.motionDurationMs)
        ),
        showProgress: theme?.showProgress ?? DEFAULT_TOUR_THEME.showProgress,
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
 * @returns Inline CSS custom-property declarations
 */
export function themeToCssVariables(theme: ResolvedTourTheme): string {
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
    ].join(";");
}
