<script lang="ts">
    import { onDestroy, onMount } from "svelte";
    import { onViewportResize } from "../simplegame";
    import { TourFocusController } from "./tour-focus";
    import { TourInputBridge } from "./tour-input-bridge";
    import {
        activeTourState,
        destroyTourSession,
        endTour,
        nextTourStep,
        previousTourStep,
    } from "./tour-session";
    import { graphicToPreserveAspectRatio } from "./tour-graphic";
    import {
        getTourCanvasMetrics,
        screenRectToCssRect,
        type TourCanvasMetrics,
    } from "./tour-geometry";
    import {
        buildTourCutout,
        buildTourInputShieldPath,
        buildTourPointerGeometry,
        buildTourRingGeometry,
        buildTourSpotlightPath,
        type TourCutout,
        type TourPointerGeometry,
        type TourRingGeometry,
    } from "./tour-svg";
    import {
        placeTourCard,
        type TourCardLayout,
    } from "./tour-placement";
    import { themeToCssVariables } from "./tour-theme";
    import type {
        ResolvedTourGraphic,
        ResolvedTourPointer,
        TourPointerMotion,
        TourRect,
        TourSize,
        TourViewState,
    } from "./tour-types";

    export let canvas: HTMLCanvasElement | undefined;

    let state: TourViewState = $activeTourState;
    let active: boolean = false;
    $: state = $activeTourState;
    $: active = state.status === "active";

    const backdropMaskId = `tour-backdrop-mask-${Math.random().toString(36).slice(2)}`;

    let overlayRoot: HTMLDivElement | undefined;
    let cardElement: HTMLDivElement | undefined;
    let metrics: TourCanvasMetrics | null = null;
    let cardSize: TourSize = { width: 0, height: 0 };
    let observedCanvas: HTMLCanvasElement | null = null;
    let observedCard: HTMLDivElement | null = null;
    let canvasResizeObserver: ResizeObserver | null = null;
    let cardResizeObserver: ResizeObserver | null = null;
    let canvasAttributeObserver: MutationObserver | null = null;
    let viewportResizeUnsubscribe: (() => void) | null = null;
    let lastCardStepKey = "";
    let themeVariables: string = "";
    let targetCssRect: TourRect | null = null;
    let interactionCutout: TourCutout | null = null;
    let ringCutout: TourCutout | null = null;
    let spotlightCutout: TourCutout | null = null;
    let backdropCutout: TourCutout | null = null;
    let inputShieldPath: string | null = null;
    let preStart = false;
    let spotlightPath: string | null = null;
    let ring: TourRingGeometry | null = null;
    let cardLayout: TourCardLayout | null = null;
    let progressItems: number[] = [];

    const focusController = new TourFocusController(
        () => canvas,
        () => cardElement,
        target => overlayRoot !== undefined &&
            target instanceof Node &&
            overlayRoot.contains(target)
    );

    const inputBridge = new TourInputBridge({
        getCanvas: () => canvas,
        isTourActive: () => active && !state.suspended,
    });

    function measureCanvas(): void {
        if (!canvas) {
            metrics = null;
            return;
        }
        const next = getTourCanvasMetrics(canvas);
        if (
            !metrics ||
            metrics.pixelWidth !== next.pixelWidth ||
            metrics.pixelHeight !== next.pixelHeight ||
            metrics.cssWidth !== next.cssWidth ||
            metrics.cssHeight !== next.cssHeight
        ) {
            metrics = next;
        }
    }

    function handleCanvasAttributeMutation(): void {
        measureCanvas();
    }

    function measureCard(): void {
        if (!cardElement) {
            cardSize = { width: 0, height: 0 };
            return;
        }
        cardSize = {
            width: cardElement.offsetWidth,
            height: cardElement.offsetHeight,
        };
    }

    $: if (canvas && canvas !== observedCanvas) {
        canvasResizeObserver?.disconnect();
        canvasAttributeObserver?.disconnect();
        observedCanvas = canvas;
        canvasResizeObserver = new ResizeObserver(() => measureCanvas());
        canvasResizeObserver.observe(canvas);
        canvasAttributeObserver = new MutationObserver(() => {
            handleCanvasAttributeMutation();
        });
        canvasAttributeObserver.observe(canvas, {
            attributes: true,
            attributeFilter: ["width", "height"],
        });
        measureCanvas();
    } else if (!canvas && observedCanvas) {
        canvasResizeObserver?.disconnect();
        canvasAttributeObserver?.disconnect();
        canvasResizeObserver = null;
        canvasAttributeObserver = null;
        observedCanvas = null;
        metrics = null;
    }

    $: if (cardElement && cardElement !== observedCard) {
        cardResizeObserver?.disconnect();
        observedCard = cardElement;
        cardResizeObserver = new ResizeObserver(() => measureCard());
        cardResizeObserver.observe(cardElement);
        measureCard();
    } else if (!cardElement && observedCard) {
        cardResizeObserver?.disconnect();
        cardResizeObserver = null;
        observedCard = null;
        cardSize = { width: 0, height: 0 };
    }

    onMount(() => {
        viewportResizeUnsubscribe = onViewportResize(() => measureCanvas());
        window.addEventListener("keydown", handleEscapeCapture, true);
    });

    onDestroy(() => {
        window.removeEventListener("keydown", handleEscapeCapture, true);
        inputBridge.detach();
        focusController.destroy();
        destroyTourSession();
        viewportResizeUnsubscribe?.();
        viewportResizeUnsubscribe = null;
        canvasResizeObserver?.disconnect();
        canvasAttributeObserver?.disconnect();
        cardResizeObserver?.disconnect();
    });

    $: preStart = !state.gameStarted;

    $: if (active && !state.suspended) {
        focusController.beginTour(state.tourId);
        inputBridge.attach();
    } else if (active) {
        inputBridge.detach({ cancelActivePress: false });
        focusController.suspend();
    } else {
        inputBridge.detach();
        focusController.restore();
    }

    $: if (!active || state.suspended) {
        lastCardStepKey = "";
        cardSize = { width: 0, height: 0 };
    } else if (state.stepKey !== lastCardStepKey) {
        lastCardStepKey = state.stepKey;
        cardSize = { width: 0, height: 0 };
    }

    $: if (active &&
        !state.suspended &&
        state.gameStarted &&
        state.step &&
        state.stepKey.length > 0) {
        focusController.focusStep(
            state.tourId,
            state.stepKey,
            state.step.keyboard,
            cardLayout !== null
        );
    }

    $: themeVariables = state.step
        ? themeToCssVariables(state.step.theme, state.step.controlsStyle)
        : "";

    $: targetCssRect = metrics && state.targetScreenRect
        ? screenRectToCssRect(state.targetScreenRect, metrics)
        : null;

    $: interactionCutout = targetCssRect
        ? buildTourCutout(targetCssRect, "rect", 0, 0)
        : null;

    $: ringCutout = state.step?.highlight && targetCssRect
        ? buildTourCutout(
            targetCssRect,
            state.step.highlight.shape,
            state.step.highlight.padding,
            state.step.highlight.radius
        )
        : null;

    $: spotlightCutout = state.step &&
        state.step.dim &&
        state.gameStarted &&
        state.step.interaction !== "blocked"
        ? interactionCutout
        : null;

    $: spotlightPath = state.step?.dim && metrics && state.gameStarted
        ? buildTourSpotlightPath(
            metrics.cssWidth,
            metrics.cssHeight,
            spotlightCutout
        )
        : null;

    $: inputShieldPath = state.step && metrics && state.gameStarted
        ? buildTourInputShieldPath(
            metrics.cssWidth,
            metrics.cssHeight,
            state.step.interaction,
            interactionCutout
        )
        : null;

    $: ring = ringCutout
        ? buildTourRingGeometry(ringCutout)
        : null;

    $: backdropCutout = state.step &&
        state.step.interaction !== "blocked"
        ? interactionCutout
        : null;

    $: cardLayout = state.step?.hasCard && metrics && cardSize.width > 0
        ? placeTourCard({
            targetRect: targetCssRect,
            viewport: {
                width: metrics.cssWidth,
                height: metrics.cssHeight,
            },
            cardSize,
            preferred: state.step.placement,
            margin: 16,
            gap: 16,
            pointerStyle: state.step.pointer?.style ?? null,
            pointerSize: state.step.pointer?.size ?? 14,
        })
        : null;

    $: progressItems = Array.from(
        { length: Math.max(0, state.effectiveStepCount) },
        (_value, index) => index
    );

    $: hasForwardStep = state.stepPosition >= 0 &&
        state.effectiveStepCount > state.stepPosition + 1;

    $: isFinalStep = state.effectiveStepCount > 0 &&
        state.stepPosition + 1 >= state.effectiveStepCount;

    $: hasVisibleControls = state.step !== null &&
        state.step.hasCard && (
            (state.step.controls.back && state.canGoBack) ||
            state.step.controls.next ||
            (state.step.controls.skip && hasForwardStep) ||
            (state.step.controls.progress && state.effectiveStepCount > 1)
        );

    function graphicStyle(graphic: ResolvedTourGraphic): string {
        return `object-fit:${graphic.fit};object-position:${graphic.position};opacity:${graphic.opacity};`;
    }

    function mediaStyle(graphic: ResolvedTourGraphic): string {
        const width = graphic.width !== null ? `width:${graphic.width}px;` : "";
        const height = graphic.height !== null ? `height:${graphic.height}px;` : "";
        return `${graphicStyle(graphic)}${width}${height}`;
    }

    /**
     * Returns the CSS class for a pointer motion mode.
     *
     * @param motion - Resolved pointer motion
     * @returns Motion class name
     */
    function getPointerMotionClass(motion: TourPointerMotion): string {
        return `motion-${motion}`;
    }

    /**
     * Builds inline animation variables for a pointer.
     *
     * @param pointer - Resolved pointer options
     * @param geometry - Current pointer geometry
     * @returns Inline CSS declarations
     */
    function getPointerMotionStyle(
        pointer: ResolvedTourPointer,
        geometry: TourPointerGeometry
    ): string {
        const dx = geometry.end.x - geometry.start.x;
        const dy = geometry.end.y - geometry.start.y;
        const distance = Math.hypot(dx, dy) || 1;
        const bounceDistance = Math.max(3, pointer.size * 0.5);
        const bounceX = (dx / distance) * bounceDistance;
        const bounceY = (dy / distance) * bounceDistance;
        return [
            `--tour-pointer-motion:${pointer.motionDurationMs}ms`,
            `--tour-pointer-bounce-x:${bounceX}px`,
            `--tour-pointer-bounce-y:${bounceY}px`,
            `--tour-pointer-travel-x:${dx}px`,
            `--tour-pointer-travel-y:${dy}px`,
        ].join(";");
    }

    function handleNext(): void {
        if (state.canGoNext) nextTourStep();
    }

    function handleBack(): void {
        if (state.canGoBack) previousTourStep();
    }

    function handleSkip(): void {
        endTour("skipped");
    }

    function handleEscapeCapture(event: KeyboardEvent): void {
        if (!active || state.suspended || !state.closeOnEscape ||
            event.key !== "Escape") {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        endTour("skipped");
    }

    function handleInputShieldPointerDown(event: PointerEvent): void {
        if (!active || state.suspended || event.button !== 0) return;
        event.preventDefault();
        focusController.refocusCurrent();
    }

    function handleKeyDown(event: KeyboardEvent): void {
        if (!active || state.suspended) return;

        const target = event.target;
        const focusInsideOverlay = overlayRoot !== undefined &&
            target instanceof Node &&
            overlayRoot.contains(target);
        if (!focusInsideOverlay) return;

        const interactiveTarget = target instanceof HTMLElement &&
            (target.closest("button, a, input, textarea, select") !== null ||
                target.isContentEditable);
        if (interactiveTarget && (event.key === "Enter" || event.key === " ")) {
            return;
        }

        if (event.key === "ArrowRight" || event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            handleNext();
        } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            event.stopPropagation();
            handleBack();
        }
    }
</script>

<svelte:window on:keydown={handleKeyDown} />

{#if active && !state.suspended && state.step && metrics}
    <div
        class="tour-root"
        class:pre-start={preStart}
        bind:this={overlayRoot}
        style={themeVariables}
    >
        <svg
            class="tour-svg"
            width={metrics.cssWidth}
            height={metrics.cssHeight}
            viewBox={`0 0 ${metrics.cssWidth} ${metrics.cssHeight}`}
            aria-hidden="true"
        >
            <defs>
                <mask id={backdropMaskId} maskUnits="userSpaceOnUse">
                    <rect
                        x="0"
                        y="0"
                        width={metrics.cssWidth}
                        height={metrics.cssHeight}
                        fill="white"
                    />
                    {#if backdropCutout}
                        <path d={backdropCutout.path} fill="black" />
                    {/if}
                </mask>
            </defs>

            {#if state.step.backdrop?.src}
                <image
                    href={state.step.backdrop.src}
                    x="0"
                    y="0"
                    width={metrics.cssWidth}
                    height={metrics.cssHeight}
                    preserveAspectRatio={graphicToPreserveAspectRatio(state.step.backdrop)}
                    opacity={state.step.backdrop.opacity}
                    mask={`url(#${backdropMaskId})`}
                />
            {/if}

            {#if spotlightPath}
                <path
                    class="tour-dimmer"
                    d={spotlightPath}
                    fill-rule="evenodd"
                    style={`fill:${state.step.dimColor};`}
                />
            {/if}

            {#if inputShieldPath}
                <path
                    class="tour-input-shield"
                    d={inputShieldPath}
                    fill="transparent"
                    fill-rule="evenodd"
                    on:pointerdown={handleInputShieldPointerDown}
                />
            {/if}

            {#if ring && state.step.highlight}
                {#if ring.kind === "rect"}
                    <rect
                        class={`tour-ring${state.step.highlight.pulse ? " pulse" : ""}${state.step.highlight.glow ? " glow" : ""}`}
                        x={ring.x}
                        y={ring.y}
                        width={ring.width}
                        height={ring.height}
                        rx={ring.radius}
                        ry={ring.radius}
                        style={`--tour-step-ring:${state.step.highlight.color};stroke:${state.step.highlight.color};stroke-width:${state.step.highlight.width};`}
                    />
                {:else}
                    <ellipse
                        class={`tour-ring${state.step.highlight.pulse ? " pulse" : ""}${state.step.highlight.glow ? " glow" : ""}`}
                        cx={ring.cx}
                        cy={ring.cy}
                        rx={ring.rx}
                        ry={ring.ry}
                        style={`--tour-step-ring:${state.step.highlight.color};stroke:${state.step.highlight.color};stroke-width:${state.step.highlight.width};`}
                    />
                {/if}
            {/if}

            {#if cardLayout?.pointer && state.step.pointer}
                <path
                    class={`tour-pointer ${getPointerMotionClass(state.step.pointer.motion)}`}
                    d={cardLayout.pointer.path}
                    style={`stroke:${state.step.pointer.color};stroke-width:${state.step.pointer.width};${getPointerMotionStyle(state.step.pointer, cardLayout.pointer)}`}
                />
                {#if state.step.pointer.motion === "travel"}
                    <circle
                        class="tour-pointer-travel-dot"
                        cx={cardLayout.pointer.start.x}
                        cy={cardLayout.pointer.start.y}
                        r={Math.max(2.5, state.step.pointer.size * 0.25)}
                        fill={state.step.pointer.color}
                        style={getPointerMotionStyle(state.step.pointer, cardLayout.pointer)}
                    />
                {/if}
            {/if}
        </svg>

        {#if state.step.hasCard}
            {#key state.stepKey}
            <div
                class="tour-card"
                class:measuring={!cardLayout}
                bind:this={cardElement}
                tabindex="-1"
                role="dialog"
                aria-modal="false"
                aria-label={`Tutorial step ${Math.max(1, state.stepPosition + 1)} of ${Math.max(1, state.effectiveStepCount)}`}
                style={cardLayout
                    ? `left:${cardLayout.left}px;top:${cardLayout.top}px;`
                    : "left:0;top:0;visibility:hidden;"}
            >
                {#if state.step.cardBackground?.src}
                    <img
                        class="tour-card-bg"
                        src={state.step.cardBackground.src}
                        alt={state.step.cardBackground.alt}
                        aria-hidden="true"
                        style={graphicStyle(state.step.cardBackground)}
                    />
                {/if}

                {#if state.step.media?.src}
                    <img
                        class="tour-card-media"
                        src={state.step.media.src}
                        alt={state.step.media.alt}
                        style={mediaStyle(state.step.media)}
                    />
                {/if}

                <div class="tour-card-body">
                    {#if state.step.markdownHtml}
                        <div class="tour-markdown">
                            {@html state.step.markdownHtml}
                        </div>
                    {/if}
                </div>

                {#if hasVisibleControls}
                    <div class="tour-controls">
                        {#if state.step.controls.back && state.canGoBack}
                            <button
                                type="button"
                                class="tour-button tour-button-back tour-button-{state.step.controlsStyle.back.variant}"
                                on:click={handleBack}
                            >{state.step.controls.labels.back}</button>
                        {/if}

                        {#if state.step.controls.progress && state.effectiveStepCount > 1}
                            <div
                                class="tour-progress"
                                role="status"
                                aria-live="polite"
                                aria-label={`Step ${state.stepPosition + 1} of ${state.effectiveStepCount}`}
                            >
                                {#if state.effectiveStepCount <= 7}
                                    {#each progressItems as item}
                                        <span
                                            class="tour-progress-dot"
                                            class:active={item === state.stepPosition}
                                            aria-current={item === state.stepPosition ? "step" : undefined}
                                        ></span>
                                    {/each}
                                {:else}
                                    <span>Step {state.stepPosition + 1} of {state.effectiveStepCount}</span>
                                {/if}
                            </div>
                        {/if}

                        {#if state.step.controls.skip && hasForwardStep}
                            <button
                                type="button"
                                class="tour-button tour-button-skip tour-button-{state.step.controlsStyle.skip.variant}"
                                on:click={handleSkip}
                            >{state.step.controls.labels.skip}</button>
                        {/if}

                        {#if state.step.controls.next}
                            <button
                                type="button"
                                class="tour-button tour-button-next tour-button-{state.step.controlsStyle.next.variant}"
                                on:click={handleNext}
                            >{isFinalStep ? state.step.controls.labels.finish : state.step.controls.labels.next}</button>
                        {/if}
                    </div>
                {/if}
            </div>
            {/key}
        {/if}
    </div>
{/if}

<style>
    .tour-root {
        position: absolute;
        inset: 0;
        z-index: 1000;
        overflow: hidden;
        pointer-events: none;
        font-family: var(--tour-font);
        color: var(--tour-card-fg);
    }

    .tour-root.pre-start .tour-dimmer,
    .tour-root.pre-start .tour-input-shield,
    .tour-root.pre-start .tour-card,
    .tour-root.pre-start .tour-controls,
    .tour-root.pre-start .tour-button,
    .tour-root.pre-start .tour-pointer {
        pointer-events: none;
    }

    .tour-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        overflow: visible;
        pointer-events: none;
    }

    .tour-dimmer {
        fill: var(--tour-dim);
        pointer-events: none;
    }

    .tour-input-shield {
        pointer-events: all;
    }

    .tour-ring {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
        pointer-events: none;
        transform-box: fill-box;
        transform-origin: center;
    }

    .tour-ring.glow {
        filter: drop-shadow(0 0 6px var(--tour-step-ring, var(--tour-ring)));
    }

    .tour-ring.pulse {
        animation: tour-ring-pulse 1.8s ease-in-out infinite;
    }

    .tour-pointer {
        fill: none;
        stroke-linecap: round;
        stroke-linejoin: round;
        pointer-events: none;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
    }

    .tour-pointer.motion-bounce {
        animation: tour-pointer-bounce var(--tour-pointer-motion) ease-in-out infinite;
    }

    .tour-pointer.motion-pulse {
        animation: tour-pointer-pulse var(--tour-pointer-motion) ease-in-out infinite;
    }

    .tour-pointer-travel-dot {
        pointer-events: none;
        animation: tour-pointer-travel var(--tour-pointer-motion) ease-in-out infinite;
        filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.45));
    }

    .tour-card {
        position: absolute;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        width: max-content;
        min-width: min(240px, calc(100% - 32px));
        max-width: min(var(--tour-card-max-width), calc(100% - 32px));
        max-height: min(72vh, calc(100% - 32px));
        padding: var(--tour-card-padding);
        border: 1px solid var(--tour-card-border);
        border-radius: var(--tour-card-radius);
        background: var(--tour-card-bg);
        box-shadow: var(--tour-card-shadow);
        color: var(--tour-card-fg);
        overflow: hidden;
        pointer-events: auto;
    }

    .tour-card:not(.measuring) {
        animation: tour-card-in var(--tour-motion) ease-out;
    }

    .tour-card:focus-visible {
        outline: 2px solid var(--tour-accent);
        outline-offset: 2px;
    }

    .tour-card.measuring {
        pointer-events: none;
    }

    .tour-card-bg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        border-radius: inherit;
        pointer-events: none;
    }

    .tour-card-media {
        position: relative;
        z-index: 1;
        display: block;
        flex: 0 0 auto;
        width: 100%;
        max-height: 180px;
        object-fit: cover;
        border-radius: max(0px, calc(var(--tour-card-radius) - 4px));
        margin-bottom: 12px;
    }

    .tour-card-body {
        position: relative;
        z-index: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
    }

    .tour-controls {
        position: relative;
        z-index: 1;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        flex: 0 0 auto;
        padding-top: 14px;
    }

    .tour-progress {
        display: flex;
        align-items: center;
        gap: 5px;
        margin-right: auto;
        color: var(--tour-card-muted);
        font-size: 12px;
        white-space: nowrap;
    }

    .tour-progress-dot {
        width: 6px;
        height: 6px;
        border-radius: 999px;
        background: var(--tour-card-muted);
        opacity: 0.35;
    }

    .tour-progress-dot.active {
        width: 16px;
        background: var(--tour-accent);
        opacity: 1;
    }

    .tour-button {
        appearance: none;
        border: 1px solid transparent;
        border-radius: 9px;
        padding: 7px 12px;
        min-height: 28px;
        font: inherit;
        font-size: 13px;
        font-weight: 650;
        line-height: 1.2;
        cursor: pointer;
        transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease, transform 120ms ease;
    }

    .tour-button-back {
        color: var(--tour-back-fg);
        background-color: var(--tour-back-bg);
        border-color: var(--tour-back-border);
        border-width: var(--tour-back-border-width);
        border-radius: var(--tour-back-radius);
        padding: var(--tour-back-padding-y) var(--tour-back-padding-x);
        font-size: var(--tour-back-font-size);
        font-weight: var(--tour-back-font-weight);
        opacity: var(--tour-back-opacity);
    }

    .tour-button-skip {
        color: var(--tour-skip-fg);
        background-color: var(--tour-skip-bg);
        border-color: var(--tour-skip-border);
        border-width: var(--tour-skip-border-width);
        border-radius: var(--tour-skip-radius);
        padding: var(--tour-skip-padding-y) var(--tour-skip-padding-x);
        font-size: var(--tour-skip-font-size);
        font-weight: var(--tour-skip-font-weight);
        opacity: var(--tour-skip-opacity);
    }

    .tour-button-next {
        margin-left: auto;
        color: var(--tour-next-fg);
        background-color: var(--tour-next-bg);
        border-color: var(--tour-next-border);
        border-width: var(--tour-next-border-width);
        border-radius: var(--tour-next-radius);
        padding: var(--tour-next-padding-y) var(--tour-next-padding-x);
        font-size: var(--tour-next-font-size);
        font-weight: var(--tour-next-font-weight);
        opacity: var(--tour-next-opacity);
    }

    .tour-button-back:hover {
        color: var(--tour-back-hover-fg);
        background-color: var(--tour-back-hover-bg);
        border-color: var(--tour-back-hover-border);
    }

    .tour-button-skip:hover {
        color: var(--tour-skip-hover-fg);
        background-color: var(--tour-skip-hover-bg);
        border-color: var(--tour-skip-hover-border);
    }

    .tour-button-next:hover {
        color: var(--tour-next-hover-fg);
        background-color: var(--tour-next-hover-bg);
        border-color: var(--tour-next-hover-border);
    }

    .tour-button-primary:hover {
        filter: brightness(1.08);
    }

    .tour-button:active {
        transform: translateY(1px);
    }

    .tour-button:focus-visible {
        outline: 2px solid var(--tour-accent);
        outline-offset: 2px;
    }

    .tour-markdown {
        font-size: 14px;
        line-height: 1.5;
        color: var(--tour-card-fg);
        overflow-wrap: anywhere;
    }

    .tour-markdown :global(p) {
        margin: 0 0 0.72em;
    }

    .tour-markdown :global(p:last-child) {
        margin-bottom: 0;
    }

    .tour-markdown :global(h1),
    .tour-markdown :global(h2),
    .tour-markdown :global(h3),
    .tour-markdown :global(h4),
    .tour-markdown :global(h5),
    .tour-markdown :global(h6) {
        margin: 0 0 0.45em;
        font-family: var(--tour-heading-font);
        line-height: 1.2;
        letter-spacing: -0.015em;
    }

    .tour-markdown :global(h1) { font-size: 1.55em; }
    .tour-markdown :global(h2) { font-size: 1.32em; }
    .tour-markdown :global(h3) { font-size: 1.16em; }
    .tour-markdown :global(h4),
    .tour-markdown :global(h5),
    .tour-markdown :global(h6) { font-size: 1em; }

    .tour-markdown :global(ul),
    .tour-markdown :global(ol) {
        margin: 0 0 0.72em;
        padding-left: 1.35em;
    }

    .tour-markdown :global(li) {
        margin: 0.18em 0;
    }

    .tour-markdown :global(a) {
        color: var(--tour-accent);
        text-decoration: underline;
        text-underline-offset: 2px;
    }

    .tour-markdown :global(strong) {
        font-weight: 700;
    }

    .tour-markdown :global(code) {
        padding: 0.12em 0.32em;
        border-radius: 5px;
        background: rgba(255, 255, 255, 0.1);
        font-size: 0.92em;
    }

    .tour-markdown :global(pre) {
        margin: 0 0 0.72em;
        padding: 10px 12px;
        border-radius: 8px;
        background: rgba(0, 0, 0, 0.35);
        overflow-x: auto;
    }

    .tour-markdown :global(pre code) {
        padding: 0;
        background: transparent;
        white-space: pre;
    }

    .tour-markdown :global(blockquote) {
        margin: 0 0 0.72em;
        padding-left: 0.8em;
        border-left: 3px solid var(--tour-accent);
        color: var(--tour-card-muted);
    }

    .tour-markdown :global(hr) {
        border: 0;
        border-top: 1px solid var(--tour-card-border);
        margin: 0.9em 0;
    }

    .tour-markdown :global(.tour-table-wrap) {
        margin: 0 0 0.72em;
        overflow-x: auto;
    }

    .tour-markdown :global(table) {
        border-collapse: collapse;
        font-size: 0.94em;
    }

    .tour-markdown :global(th),
    .tour-markdown :global(td) {
        padding: 5px 8px;
        border: 1px solid var(--tour-card-border);
        text-align: left;
    }

    .tour-markdown :global(th) {
        background: rgba(255, 255, 255, 0.07);
    }

    .tour-markdown :global(.tour-inline-image),
    .tour-markdown :global(.tour-inline-url-image) {
        display: inline-block;
        max-width: 100%;
        height: auto;
        vertical-align: middle;
    }

    .tour-markdown :global(.tour-inline-image-missing) {
        color: var(--tour-card-muted);
        font-style: italic;
    }

    @keyframes tour-card-in {
        from {
            opacity: 0;
            transform: translateY(6px) scale(0.985);
        }
        to {
            opacity: 1;
            transform: translateY(0) scale(1);
        }
    }

    @keyframes tour-ring-pulse {
        0%, 100% { opacity: 0.72; }
        50% { opacity: 1; }
    }

    @keyframes tour-pointer-bounce {
        0%, 100% {
            transform: translate(0, 0);
        }
        50% {
            transform: translate(
                var(--tour-pointer-bounce-x),
                var(--tour-pointer-bounce-y)
            );
        }
    }

    @keyframes tour-pointer-pulse {
        0%, 100% {
            opacity: 1;
        }
        50% {
            opacity: 0.45;
        }
    }

    @keyframes tour-pointer-travel {
        0% {
            transform: translate(0, 0);
            opacity: 0;
        }
        15%, 85% {
            opacity: 1;
        }
        100% {
            transform: translate(
                var(--tour-pointer-travel-x),
                var(--tour-pointer-travel-y)
            );
            opacity: 0;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .tour-card:not(.measuring) {
            animation: none;
        }
        .tour-ring.pulse {
            animation: none;
        }
        .tour-pointer,
        .tour-pointer-travel-dot {
            animation: none;
        }
        .tour-pointer-travel-dot {
            display: none;
        }
        .tour-button {
            transition: none;
        }
    }
</style>
