import { getTourEllipseRadii } from "./tour-geometry";
import type {
    TourHighlightShape,
    TourInteractionMode,
    TourPoint,
    TourPointerStyle,
    TourRect,
} from "./tour-types";

/** A spotlight hole. */
export type TourCutout = {
    path: string;
    rect: TourRect;
    shape: TourHighlightShape;
    radius: number;
};

/** Ring geometry for the SVG overlay. */
export type TourRingGeometry =
    | {
        kind: "rect";
        x: number;
        y: number;
        width: number;
        height: number;
        radius: number;
    }
    | {
        kind: "ellipse";
        cx: number;
        cy: number;
        rx: number;
        ry: number;
    };

/** A decorative pointer path. */
export type TourPointerGeometry = {
    start: TourPoint;
    end: TourPoint;
    path: string;
};

function formatNumber(value: number): string {
    return Number.isFinite(value) ? String(Math.round(value * 100) / 100) : "0";
}

function rectPath(rect: TourRect): string {
    const x = formatNumber(rect.x);
    const y = formatNumber(rect.y);
    const x2 = formatNumber(rect.x + rect.width);
    const y2 = formatNumber(rect.y + rect.height);
    return `M ${x} ${y} H ${x2} V ${y2} H ${x} Z`;
}

function roundedRectPath(rect: TourRect, radius: number): string {
    const r = Math.max(0, Math.min(radius, Math.min(rect.width, rect.height) / 2));
    if (r <= 0) return rectPath(rect);

    const x = rect.x;
    const y = rect.y;
    const x2 = x + rect.width;
    const y2 = y + rect.height;
    return [
        `M ${formatNumber(x + r)} ${formatNumber(y)}`,
        `H ${formatNumber(x2 - r)}`,
        `A ${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x2)} ${formatNumber(y + r)}`,
        `V ${formatNumber(y2 - r)}`,
        `A ${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x2 - r)} ${formatNumber(y2)}`,
        `H ${formatNumber(x + r)}`,
        `A ${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x)} ${formatNumber(y2 - r)}`,
        `V ${formatNumber(y + r)}`,
        `A ${formatNumber(r)} ${formatNumber(r)} 0 0 1 ${formatNumber(x + r)} ${formatNumber(y)}`,
        "Z",
    ].join(" ");
}

function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
    const safeRx = Math.max(0, rx);
    const safeRy = Math.max(0, ry);
    if (safeRx <= 0 || safeRy <= 0) return "";
    return [
        `M ${formatNumber(cx - safeRx)} ${formatNumber(cy)}`,
        `A ${formatNumber(safeRx)} ${formatNumber(safeRy)} 0 1 0 ${formatNumber(cx + safeRx)} ${formatNumber(cy)}`,
        `A ${formatNumber(safeRx)} ${formatNumber(safeRy)} 0 1 0 ${formatNumber(cx - safeRx)} ${formatNumber(cy)}`,
        "Z",
    ].join(" ");
}

/**
 * Builds the spotlight cutout for a target.
 *
 * @param targetRect - Target bounds in CSS pixels
 * @param shape - Cutout shape
 * @param padding - Padding around the target
 * @param radius - Corner radius for rounded rectangles
 * @returns Cutout geometry, or null for invalid bounds
 */
export function buildTourCutout(
    targetRect: TourRect,
    shape: TourHighlightShape,
    padding: number,
    radius: number
): TourCutout | null {
    if (!(targetRect.width > 0) || !(targetRect.height > 0)) return null;

    const amount = Math.max(0, padding);
    const rect: TourRect = {
        x: targetRect.x - amount,
        y: targetRect.y - amount,
        width: targetRect.width + amount * 2,
        height: targetRect.height + amount * 2,
    };

    if (shape === "circle" || shape === "ellipse") {
        const radii = getTourEllipseRadii(targetRect, amount);
        const rx = shape === "circle"
            ? Math.max(radii.rx, radii.ry)
            : radii.rx;
        const ry = shape === "circle"
            ? Math.max(radii.rx, radii.ry)
            : radii.ry;
        const path = ellipsePath(radii.cx, radii.cy, rx, ry);
        if (!path) return null;
        return { path, rect, shape, radius: 0 };
    }

    const safeRadius = shape === "roundedRect" ? Math.max(0, radius) : 0;
    return {
        path: safeRadius > 0 ? roundedRectPath(rect, safeRadius) : rectPath(rect),
        rect,
        shape,
        radius: safeRadius,
    };
}

/**
 * Builds a full-screen spotlight path with an optional even-odd hole.
 *
 * @param width - Overlay CSS width
 * @param height - Overlay CSS height
 * @param cutout - Hole geometry, or null for a solid dimmer
 * @returns SVG path data
 */
export function buildTourSpotlightPath(
    width: number,
    height: number,
    cutout: TourCutout | null
): string {
    const outer = `M 0 0 H ${formatNumber(width)} V ${formatNumber(height)} H 0 Z`;
    return cutout ? `${outer} ${cutout.path}` : outer;
}

/**
 * Builds the transparent input shield used to block canvas interaction.
 *
 * The shield is independent of the dimmer: `blocked` and `blocked-target`
 * cover the whole canvas, while `target` leaves the target hole clickable.
 *
 * @param cssWidth - Overlay CSS width
 * @param cssHeight - Overlay CSS height
 * @param interaction - Resolved interaction mode
 * @param targetCutout - Target hole geometry
 * @returns SVG path data, or null when input passes through
 */
export function buildTourInputShieldPath(
    cssWidth: number,
    cssHeight: number,
    interaction: TourInteractionMode,
    targetCutout: TourCutout | null
): string | null {
    if (interaction === "passthrough") return null;
    const cutout = interaction === "target" ? targetCutout : null;
    return buildTourSpotlightPath(cssWidth, cssHeight, cutout);
}

/**
 * Converts a cutout into ring geometry.
 *
 * @param cutout - Spotlight cutout
 * @returns Ring geometry
 */
export function buildTourRingGeometry(cutout: TourCutout): TourRingGeometry {
    if (cutout.shape === "circle" || cutout.shape === "ellipse") {
        const radii = getTourEllipseRadii(cutout.rect, 0);
        const rx = cutout.shape === "circle"
            ? Math.max(radii.rx, radii.ry)
            : radii.rx;
        const ry = cutout.shape === "circle"
            ? Math.max(radii.rx, radii.ry)
            : radii.ry;
        return {
            kind: "ellipse",
            cx: radii.cx,
            cy: radii.cy,
            rx,
            ry,
        };
    }

    return {
        kind: "rect",
        x: cutout.rect.x,
        y: cutout.rect.y,
        width: cutout.rect.width,
        height: cutout.rect.height,
        radius: cutout.radius,
    };
}

function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

function nearestPointOnRect(rect: TourRect, point: TourPoint): TourPoint {
    return {
        x: clamp(point.x, rect.x, rect.x + rect.width),
        y: clamp(point.y, rect.y, rect.y + rect.height),
    };
}

/**
 * Builds a decorative line, arrow, or chevron between the card and target.
 *
 * @param cardRect - Card rectangle in CSS pixels
 * @param targetRect - Target rectangle in CSS pixels
 * @param style - Pointer style
 * @param size - Arrowhead size
 * @returns Pointer geometry, or null when no useful line exists
 */
export function buildTourPointerGeometry(
    cardRect: TourRect,
    targetRect: TourRect,
    style: TourPointerStyle,
    size: number
): TourPointerGeometry | null {
    const cardCenter = {
        x: cardRect.x + cardRect.width / 2,
        y: cardRect.y + cardRect.height / 2,
    };
    const targetCenter = {
        x: targetRect.x + targetRect.width / 2,
        y: targetRect.y + targetRect.height / 2,
    };

    const start = nearestPointOnRect(cardRect, targetCenter);
    const end = nearestPointOnRect(targetRect, cardCenter);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return null;

    const angle = Math.atan2(dy, dx);
    const line = `M ${formatNumber(start.x)} ${formatNumber(start.y)} L ${formatNumber(end.x)} ${formatNumber(end.y)}`;
    if (style === "line") {
        return { start, end, path: line };
    }

    const headSize = Math.max(4, size);
    const leftAngle = angle + Math.PI * 0.82;
    const rightAngle = angle - Math.PI * 0.82;
    const left = {
        x: end.x + Math.cos(leftAngle) * headSize,
        y: end.y + Math.sin(leftAngle) * headSize,
    };
    const right = {
        x: end.x + Math.cos(rightAngle) * headSize,
        y: end.y + Math.sin(rightAngle) * headSize,
    };
    const head = `M ${formatNumber(left.x)} ${formatNumber(left.y)} L ${formatNumber(end.x)} ${formatNumber(end.y)} L ${formatNumber(right.x)} ${formatNumber(right.y)}`;

    return {
        start,
        end,
        path: style === "arrow" ? `${line} ${head}` : head,
    };
}
