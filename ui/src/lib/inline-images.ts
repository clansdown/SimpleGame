const TRANSPARENT_GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * Defines an inline image asset used by `Text` and by tour Markdown.
 *
 * `image` may be a URL still being loaded or an already-created image element.
 * `width` and `height` are the display dimensions used when the image is
 * embedded inline.
 */
export interface InlineImageDef {
    image: HTMLImageElement | string;
    width: number;
    height: number;
}

/** Named inline image definitions. */
export type InlineImageMap = Record<string, InlineImageDef>;

/**
 * Converts URL-backed inline image definitions into HTMLImageElements.
 *
 * The definitions are updated in place so existing callers that share a map
 * with `Text` continue to observe the loaded image element. Failed loads use a
 * transparent fallback image, matching the historical `Text` behavior.
 *
 * @param images - Named image definitions to prepare
 * @param onError - Optional callback invoked when an image fails to load
 */
export function loadInlineImageMap(
    images: InlineImageMap,
    onError?: (name: string, url: string) => void
): void {
    for (const name in images) {
        const def = images[name];
        if (typeof def.image !== "string") continue;

        const url = def.image;
        const img = new Image();
        img.onload = () => {
            def.image = img;
        };
        img.onerror = () => {
            if (onError) {
                onError(name, url);
            } else {
                console.error(`[InlineImage] Failed to load inline image "${url}"`);
            }
            img.src = TRANSPARENT_GIF;
            def.image = img;
        };
        img.src = url;
    }
}

/**
 * Returns a usable image source for a definition, or `null` when no source is
 * available yet.
 *
 * @param def - Inline image definition
 * @returns The current image URL, or `null`
 */
export function getInlineImageSource(def: InlineImageDef): string | null {
    if (typeof def.image === "string") {
        return def.image.length > 0 ? def.image : null;
    }
    return def.image.currentSrc || def.image.src || null;
}

/**
 * Returns the configured inline image dimensions.
 *
 * @param def - Inline image definition
 * @returns Display width and height
 */
export function getInlineImageDimensions(def: InlineImageDef): {
    width: number;
    height: number;
} {
    return {
        width: def.width,
        height: def.height,
    };
}
