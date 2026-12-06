import { getInlineImageSource, type InlineImageMap } from "../inline-images";
import type {
    ResolvedTourGraphic,
    TourGraphic,
    TourGraphicSource,
} from "./tour-types";

/**
 * Returns whether a value looks like an image element.
 *
 * @param value - Candidate value
 * @returns True for image-like values
 */
function isImageLike(value: unknown): value is HTMLImageElement {
    if (!value || typeof value !== "object") return false;
    const candidate = value as Partial<HTMLImageElement> & {
        nodeName?: string;
    };
    return candidate.nodeName === "IMG" ||
        typeof candidate.src === "string" ||
        typeof candidate.currentSrc === "string";
}

/**
 * Resolves a graphic source to a URL.
 *
 * @param source - Graphic source
 * @param assets - Named assets
 * @returns URL, or null when unavailable
 */
function getSourceUrl(
    source: TourGraphicSource,
    assets: InlineImageMap
): string | null {
    if (!source) return null;

    if (typeof source === "string") {
        return source.length > 0 ? source : null;
    }

    if ("asset" in source) {
        const def = assets[source.asset];
        if (!def) {
            console.warn(`[Tour] Missing graphic asset "${source.asset}"`);
            return null;
        }
        return getInlineImageSource(def);
    }

    if (isImageLike(source)) {
        return source.currentSrc || source.src || null;
    }

    console.warn("[Tour] Unsupported graphic source", source);
    return null;
}

/**
 * Maps a resolved graphic to an SVG preserveAspectRatio value.
 *
 * @param graphic - Resolved graphic
 * @returns SVG preserveAspectRatio value
 */
export function graphicToPreserveAspectRatio(
    graphic: ResolvedTourGraphic
): string {
    if (graphic.fit === "fill") return "none";

    const position = graphic.position.toLowerCase();
    let xAlign = "xMid";
    if (position.includes("left")) xAlign = "xMin";
    else if (position.includes("right")) xAlign = "xMax";

    let yAlign = "YMid";
    if (position.includes("top")) yAlign = "YMin";
    else if (position.includes("bottom")) yAlign = "YMax";

    const fit = graphic.fit === "cover" ? "slice" : "meet";
    return `${xAlign}${yAlign} ${fit}`;
}

/**
 * Resolves a tour graphic against an inline-image asset map.
 *
 * @param graphic - Graphic supplied by the developer
 * @param assets - Named inline-image assets
 * @param defaultFit - Fit to use when the graphic does not specify one
 * @returns Resolved graphic, or null when no source is available
 */
export function resolveTourGraphic(
    graphic: TourGraphic | null | undefined,
    assets: InlineImageMap,
    defaultFit: "cover" | "contain" | "fill"
): ResolvedTourGraphic | null {
    if (!graphic) return null;

    const src = getSourceUrl(graphic.source, assets);
    if (!src) return null;

    return {
        src,
        alt: graphic.alt ?? "",
        fit: graphic.fit ?? defaultFit,
        position: graphic.position ?? "center",
        opacity: Number.isFinite(graphic.opacity)
            ? Math.max(0, Math.min(1, graphic.opacity as number))
            : 1,
        width: Number.isFinite(graphic.width)
            ? Math.max(0, graphic.width as number)
            : null,
        height: Number.isFinite(graphic.height)
            ? Math.max(0, graphic.height as number)
            : null,
    };
}
