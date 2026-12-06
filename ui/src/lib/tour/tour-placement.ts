import {
    clampTourRectToViewport,
    tourRectsIntersect,
} from "./tour-geometry";
import { buildTourPointerGeometry, type TourPointerGeometry } from "./tour-svg";
import type {
    TourPlacement,
    TourPointerStyle,
    TourRect,
    TourSize,
} from "./tour-types";

/** Resolved card position. */
export type TourCardLayout = {
    left: number;
    top: number;
    placement: "top" | "bottom" | "left" | "right" | "center";
    pointer: TourPointerGeometry | null;
};

/** Inputs for card placement. */
export type TourCardPlacementInput = {
    targetRect: TourRect | null;
    viewport: TourSize;
    cardSize: TourSize;
    preferred: TourPlacement;
    margin: number;
    gap: number;
    pointerStyle: TourPointerStyle | null;
    pointerSize: number;
};

function rectFits(rect: TourRect, viewport: TourSize, margin: number): boolean {
    return rect.x >= margin &&
        rect.y >= margin &&
        rect.x + rect.width <= viewport.width - margin &&
        rect.y + rect.height <= viewport.height - margin;
}

function overflowScore(rect: TourRect, viewport: TourSize, margin: number): number {
    const left = Math.max(0, margin - rect.x);
    const top = Math.max(0, margin - rect.y);
    const right = Math.max(0, rect.x + rect.width - (viewport.width - margin));
    const bottom = Math.max(0, rect.y + rect.height - (viewport.height - margin));
    return left + top + right + bottom;
}

/**
 * Returns the four non-centered card placement candidates.
 *
 * @param input - Placement inputs
 * @returns Candidate placements
 */
export function getTourPlacementCandidates(
    input: TourCardPlacementInput
): Array<{
    placement: "top" | "bottom" | "left" | "right";
    rect: TourRect;
}> {
    if (!input.targetRect) return [];

    const target = input.targetRect;
    const card = input.cardSize;
    const centerX = target.x + target.width / 2;
    const centerY = target.y + target.height / 2;

    return [
        {
            placement: "bottom",
            rect: {
                x: centerX - card.width / 2,
                y: target.y + target.height + input.gap,
                width: card.width,
                height: card.height,
            },
        },
        {
            placement: "top",
            rect: {
                x: centerX - card.width / 2,
                y: target.y - input.gap - card.height,
                width: card.width,
                height: card.height,
            },
        },
        {
            placement: "right",
            rect: {
                x: target.x + target.width + input.gap,
                y: centerY - card.height / 2,
                width: card.width,
                height: card.height,
            },
        },
        {
            placement: "left",
            rect: {
                x: target.x - input.gap - card.width,
                y: centerY - card.height / 2,
                width: card.width,
                height: card.height,
            },
        },
    ];
}

function centeredCard(
    viewport: TourSize,
    cardSize: TourSize,
    margin: number
): TourCardLayout {
    return {
        left: Math.max(margin, (viewport.width - cardSize.width) / 2),
        top: Math.max(margin, (viewport.height - cardSize.height) / 2),
        placement: "center",
        pointer: null,
    };
}

/**
 * Places a callout card relative to a target, avoiding viewport overflow.
 *
 * @param input - Placement inputs
 * @returns Card layout and optional pointer
 */
export function placeTourCard(input: TourCardPlacementInput): TourCardLayout {
    const { targetRect, viewport, cardSize, margin } = input;

    if (!targetRect || input.preferred === "center") {
        return centeredCard(viewport, cardSize, margin);
    }

    const targetIntersectsViewport =
        targetRect.x < viewport.width &&
        targetRect.x + targetRect.width > 0 &&
        targetRect.y < viewport.height &&
        targetRect.y + targetRect.height > 0;
    if (!targetIntersectsViewport) {
        return centeredCard(viewport, cardSize, margin);
    }

    const candidates = getTourPlacementCandidates(input);
    let chosen: { placement: "top" | "bottom" | "left" | "right"; rect: TourRect } | null = null;

    if (input.preferred !== "auto") {
        chosen = candidates.find(candidate => candidate.placement === input.preferred) ?? null;
    } else {
        chosen = candidates.find(candidate =>
            rectFits(candidate.rect, viewport, margin) &&
            !tourRectsIntersect(candidate.rect, targetRect)
        ) ?? null;
    }

    if (!chosen) {
        let bestScore = Infinity;
        for (const candidate of candidates) {
            const score =
                overflowScore(candidate.rect, viewport, margin) +
                (tourRectsIntersect(candidate.rect, targetRect) ? 1000 : 0);
            if (score < bestScore) {
                bestScore = score;
                chosen = candidate;
            }
        }
    }

    if (!chosen) {
        return centeredCard(viewport, cardSize, margin);
    }

    const clamped = clampTourRectToViewport(chosen.rect, viewport, margin);
    const pointer = input.pointerStyle
        ? buildTourPointerGeometry(
            clamped,
            targetRect,
            input.pointerStyle,
            input.pointerSize
        )
        : null;

    return {
        left: clamped.x,
        top: clamped.y,
        placement: chosen.placement,
        pointer,
    };
}
