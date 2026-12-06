import type { TourPoint, TourRect, TourSize } from "./tour-types";

/** Canvas pixel/CSS mapping for an overlay that exactly covers the canvas. */
export type TourCanvasMetrics = {
    pixelWidth: number;
    pixelHeight: number;
    cssWidth: number;
    cssHeight: number;
    scaleX: number;
    scaleY: number;
};

/**
 * Reads the current canvas pixel and CSS dimensions.
 *
 * @param canvas - Canvas element
 * @returns Pixel/CSS mapping
 */
export function getTourCanvasMetrics(
    canvas: HTMLCanvasElement
): TourCanvasMetrics {
    const pixelWidth = Math.max(1, canvas.width);
    const pixelHeight = Math.max(1, canvas.height);
    const cssWidth = Math.max(1, canvas.clientWidth);
    const cssHeight = Math.max(1, canvas.clientHeight);
    return {
        pixelWidth,
        pixelHeight,
        cssWidth,
        cssHeight,
        scaleX: cssWidth / pixelWidth,
        scaleY: cssHeight / pixelHeight,
    };
}

/**
 * Converts a rectangle from canvas pixels to overlay CSS pixels.
 *
 * @param rect - Canvas-pixel rectangle
 * @param metrics - Canvas mapping
 * @returns CSS-local rectangle
 */
export function screenRectToCssRect(
    rect: TourRect,
    metrics: TourCanvasMetrics
): TourRect {
    return {
        x: rect.x * metrics.scaleX,
        y: rect.y * metrics.scaleY,
        width: rect.width * metrics.scaleX,
        height: rect.height * metrics.scaleY,
    };
}

/**
 * Converts a point from canvas pixels to overlay CSS pixels.
 *
 * @param point - Canvas-pixel point
 * @param metrics - Canvas mapping
 * @returns CSS-local point
 */
export function screenPointToCssPoint(
    point: TourPoint,
    metrics: TourCanvasMetrics
): TourPoint {
    return {
        x: point.x * metrics.scaleX,
        y: point.y * metrics.scaleY,
    };
}

/**
 * Expands a rectangle on every side.
 *
 * @param rect - Source rectangle
 * @param padding - Padding in the same units
 * @returns Expanded rectangle
 */
export function expandTourRect(rect: TourRect, padding: number): TourRect {
    const amount = Math.max(0, padding);
    return {
        x: rect.x - amount,
        y: rect.y - amount,
        width: rect.width + amount * 2,
        height: rect.height + amount * 2,
    };
}

/**
 * Returns a rectangle's center.
 *
 * @param rect - Source rectangle
 * @returns Center point
 */
export function getTourRectCenter(rect: TourRect): TourPoint {
    return {
        x: rect.x + rect.width / 2,
        y: rect.y + rect.height / 2,
    };
}

/**
 * Returns whether a point is inside a rectangle.
 *
 * @param rect - Rectangle to test
 * @param point - Point to test
 * @returns True when the point is inside
 */
export function tourRectContainsPoint(rect: TourRect, point: TourPoint): boolean {
    return point.x >= rect.x &&
        point.x <= rect.x + rect.width &&
        point.y >= rect.y &&
        point.y <= rect.y + rect.height;
}

/**
 * Returns whether two rectangles overlap.
 *
 * @param a - First rectangle
 * @param b - Second rectangle
 * @returns True when the rectangles intersect
 */
export function tourRectsIntersect(a: TourRect, b: TourRect): boolean {
    return a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y;
}

/**
 * Clamps a rectangle into a viewport with a margin.
 *
 * @param rect - Rectangle to clamp
 * @param viewport - Viewport size
 * @param margin - Minimum distance from viewport edges
 * @returns Clamped rectangle
 */
export function clampTourRectToViewport(
    rect: TourRect,
    viewport: TourSize,
    margin: number
): TourRect {
    const safeMargin = Math.max(0, margin);
    const maxLeft = Math.max(safeMargin, viewport.width - safeMargin - rect.width);
    const maxTop = Math.max(safeMargin, viewport.height - safeMargin - rect.height);
    return {
        x: Math.max(safeMargin, Math.min(maxLeft, rect.x)),
        y: Math.max(safeMargin, Math.min(maxTop, rect.y)),
        width: rect.width,
        height: rect.height,
    };
}

/**
 * Returns ellipse radii for a target rectangle.
 *
 * @param rect - Target rectangle
 * @param padding - Padding around the target
 * @returns Center and radii
 */
export function getTourEllipseRadii(
    rect: TourRect,
    padding: number
): { cx: number; cy: number; rx: number; ry: number } {
    return {
        cx: rect.x + rect.width / 2,
        cy: rect.y + rect.height / 2,
        rx: rect.width / 2 + padding,
        ry: rect.height / 2 + padding,
    };
}
