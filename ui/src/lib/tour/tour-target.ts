import type { GameObject } from "../gameclasses";
import {
    getHudSize,
    getVisibleBoardBounds,
    isHud,
} from "../simplegame";
import type {
    TourPoint,
    TourRect,
    TourSpace,
    TourTarget,
    TourTargetBoundsMode,
} from "./tour-types";

/** A target resolved in its native coordinate space. */
export type TourTargetResolution = {
    space: TourSpace;
    rect: TourRect;
};

/** A target projected into both screen and board spaces. */
export type TourTargetProjection = {
    screenRect: TourRect;
    boardRect: TourRect | null;
};

/**
 * Returns whether a target is a direct GameObject reference.
 *
 * @param target - Tour target
 * @returns True when the target is a GameObject
 */
export function isGameObjectTarget(target: TourTarget): target is GameObject {
    if (!target || typeof target !== "object") return false;
    if ("kind" in target) return false;

    const candidate = target as Partial<GameObject>;
    return typeof candidate.getLayoutVisualWidth === "function" &&
        typeof candidate.getLayoutVisualHeight === "function" &&
        typeof candidate.destroyed === "boolean" &&
        typeof candidate.visible === "boolean";
}

/**
 * Returns whether an object is still alive and attached to the game.
 *
 * @param target - GameObject to inspect
 * @returns True when the object has not been destroyed
 */
export function isTourTargetAlive(target: GameObject): boolean {
    return !target.destroyed;
}

/**
 * Returns whether an object and every attached ancestor are visible.
 *
 * @param target - GameObject to inspect
 * @returns True when the full attachment chain is visible
 */
export function isTourObjectVisible(target: GameObject): boolean {
    let current: GameObject | null = target;
    while (current) {
        if (!current.visible) return false;
        current = current.attachedTo;
    }
    return true;
}

/**
 * Returns whether a target is a live object whose bounds are temporarily
 * unavailable because layout/measurement has not completed yet.
 *
 * @param target - Target to inspect
 * @returns True when the target should be retried before being skipped
 */
export function isTourTargetRetryable(target: TourTarget): boolean {
    if (!isGameObjectTarget(target)) return false;
    if (!isTourTargetAlive(target) || !isTourObjectVisible(target)) return false;
    return getTourObjectVisualBounds(target) === null;
}

/**
 * Normalizes a rectangle so dimensions are finite and non-negative.
 *
 * @param rect - Source rectangle
 * @returns Normalized rectangle
 */
export function normalizeTourRect(rect: TourRect): TourRect {
    const x = Number.isFinite(rect.x) ? rect.x : 0;
    const y = Number.isFinite(rect.y) ? rect.y : 0;
    const width = Number.isFinite(rect.width) ? Math.max(0, rect.width) : 0;
    const height = Number.isFinite(rect.height) ? Math.max(0, rect.height) : 0;
    return { x, y, width, height };
}

function isUsableRect(rect: TourRect): boolean {
    return rect.width > 0 && rect.height > 0;
}

/**
 * Returns the visual bounds of a GameObject in its native coordinate space.
 *
 * @param target - Object to measure
 * @returns Visual bounds, or null when unavailable
 */
export function getTourObjectVisualBounds(target: GameObject): TourRect | null {
    if (!isTourTargetAlive(target) || !isTourObjectVisible(target)) return null;

    const width = target.getLayoutVisualWidth();
    const height = target.getLayoutVisualHeight();
    if (!(width > 0) || !(height > 0)) return null;

    const centerX = target.x + target.getLayoutOffsetX();
    const centerY = target.y + target.getLayoutOffsetY();
    return normalizeTourRect({
        x: centerX - width / 2,
        y: centerY - height / 2,
        width,
        height,
    });
}

/**
 * Returns the hitbox bounds of a GameObject in its native coordinate space.
 *
 * @param target - Object to measure
 * @returns Hitbox bounds, or null when unavailable
 */
export function getTourObjectHitboxBounds(target: GameObject): TourRect | null {
    if (!isTourTargetAlive(target) || !isTourObjectVisible(target)) return null;
    if (!(target.hitboxWidth > 0) || !(target.hitboxHeight > 0)) {
        return getTourObjectVisualBounds(target);
    }

    const centerX = target.x + target.hitboxXOffset;
    const centerY = target.y + target.hitboxYOffset;
    return normalizeTourRect({
        x: centerX - target.hitboxWidth / 2,
        y: centerY - target.hitboxHeight / 2,
        width: target.hitboxWidth,
        height: target.hitboxHeight,
    });
}

/**
 * Resolves a tour target into a native-space rectangle.
 *
 * @param target - Target to resolve
 * @param boundsMode - Visual or hitbox bounds for object targets
 * @returns Native resolution, or null when the target is missing
 */
export function resolveTourTarget(
    target: TourTarget,
    boundsMode: TourTargetBoundsMode
): TourTargetResolution | null {
    if (isGameObjectTarget(target)) {
        const rect = boundsMode === "hitbox"
            ? getTourObjectHitboxBounds(target)
            : getTourObjectVisualBounds(target);
        if (!rect || !isUsableRect(rect)) return null;
        return {
            space: isHud(target) ? "screen" : "board",
            rect,
        };
    }

    if (target.kind === "resolver") {
        try {
            const resolved = target.resolve();
            if (!resolved) return null;
            const rect = normalizeTourRect(resolved);
            if (!isUsableRect(rect)) return null;
            return {
                space: target.space,
                rect,
            };
        } catch (error) {
            console.error("[Tour] Target resolver failed", error);
            return null;
        }
    }

    if (target.kind === "screenRect" || target.kind === "boardRect") {
        const rect = normalizeTourRect(target.rect);
        if (!isUsableRect(rect)) return null;
        return {
            space: target.kind === "screenRect" ? "screen" : "board",
            rect,
        };
    }

    console.warn("[Tour] Unsupported target value", target);
    return null;
}

function boardRectToScreen(rect: TourRect): TourRect | null {
    const visible = getVisibleBoardBounds();
    const hud = getHudSize();
    if (!(visible.width > 0) || !(visible.height > 0)) return null;

    const scaleX = hud.width / visible.width;
    const scaleY = hud.height / visible.height;
    return {
        x: (rect.x - visible.x) * scaleX,
        y: (rect.y - visible.y) * scaleY,
        width: rect.width * scaleX,
        height: rect.height * scaleY,
    };
}

/**
 * Projects a native target resolution into canvas-pixel and board-space
 * rectangles.
 *
 * @param resolution - Native target resolution
 * @returns Projection, or null when the viewport is invalid
 */
export function projectTourTarget(
    resolution: TourTargetResolution
): TourTargetProjection | null {
    if (resolution.space === "screen") {
        return {
            screenRect: resolution.rect,
            boardRect: null,
        };
    }

    const screenRect = boardRectToScreen(resolution.rect);
    if (!screenRect) return null;
    return {
        screenRect,
        boardRect: resolution.rect,
    };
}

/**
 * Returns a rectangle's center point.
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
