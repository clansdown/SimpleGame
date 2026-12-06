import { getInlineImageSource, type InlineImageMap } from "../inline-images";

/**
 * Escapes text for safe insertion into HTML content.
 *
 * @param value - Untrusted text
 * @returns Escaped text
 */
export function escapeTourHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Escapes text for safe insertion into an HTML attribute.
 *
 * @param value - Untrusted text
 * @returns Escaped attribute text
 */
export function escapeTourAttribute(value: string): string {
    return escapeTourHtml(value);
}

/**
 * Validates and normalizes a Markdown URL.
 *
 * Relative URLs and anchors are allowed. Links allow only HTTP(S), mailto, and
 * tel. Images additionally allow safe image data URLs. Control characters are
 * stripped before scheme detection so encoded/whitespace variants cannot
 * bypass the allowlist.
 *
 * @param value - Raw URL
 * @param kind - Link or image URL
 * @returns Safe URL, or null when unsupported
 */
function safeTourUrl(value: string, kind: "link" | "image"): string | null {
    const cleaned = value
        .trim()
        .replace(/[\u0000-\u001f\u007f]/g, "");
    if (cleaned.length === 0) return null;

    if (cleaned.startsWith("#") ||
        cleaned.startsWith("/") ||
        cleaned.startsWith("./") ||
        cleaned.startsWith("../") ||
        cleaned.startsWith("?")) {
        return cleaned;
    }

    const schemeMatch = cleaned.match(/^([a-z][a-z0-9+.-]*):/i);
    if (!schemeMatch) {
        return cleaned;
    }

    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === "http" || scheme === "https") {
        return cleaned;
    }
    if (kind === "link" && (scheme === "mailto" || scheme === "tel")) {
        return cleaned;
    }
    if (kind === "image" &&
        scheme === "data" &&
        /^data:image\/(?:png|jpe?g|gif|webp|svg\+xml)(?:;[^,]*)?,/i.test(cleaned)) {
        return cleaned;
    }

    return null;
}

/**
 * Renders a `{img:name}` token as an inline image.
 *
 * @param name - Inline image asset name
 * @param assets - Named assets
 * @returns Safe HTML for the image or a fallback
 */
export function renderTourInlineImage(
    name: string,
    assets: InlineImageMap
): string {
    const def = assets[name];
    if (!def) {
        console.warn(`[Tour] Missing inline image "${name}"`);
        return `<span class="tour-inline-image-missing">[image: ${escapeTourHtml(name)}]</span>`;
    }

    const src = getInlineImageSource(def);
    if (!src) {
        return `<span class="tour-inline-image-missing">[image: ${escapeTourHtml(name)}]</span>`;
    }

    const hasDimensions =
        Number.isFinite(def.width) &&
        Number.isFinite(def.height) &&
        def.width > 0 &&
        def.height > 0;
    if (!hasDimensions) {
        return `<img class="tour-inline-image" src="${escapeTourAttribute(src)}" alt="${escapeTourAttribute(name)}" />`;
    }

    const width = Math.max(1, Math.round(def.width));
    const height = Math.max(1, Math.round(def.height));
    const style = [
        `width:${width}px`,
        "max-width:100%",
        `aspect-ratio:${width}/${height}`,
        "height:auto",
    ].join(";");
    return `<img class="tour-inline-image" src="${escapeTourAttribute(src)}" width="${width}" height="${height}" style="${style}" alt="${escapeTourAttribute(name)}" />`;
}

function renderMarkdownImage(
    alt: string,
    url: string,
    title: string | undefined
): string {
    const safeUrl = safeTourUrl(url, "image");
    if (!safeUrl) {
        return `<span class="tour-inline-image-missing">${escapeTourHtml(alt || "image")}</span>`;
    }
    const titleAttribute = title
        ? ` title="${escapeTourAttribute(title)}"`
        : "";
    return `<img class="tour-inline-url-image" src="${escapeTourAttribute(safeUrl)}" alt="${escapeTourAttribute(alt)}"${titleAttribute} />`;
}

function renderMarkdownLink(
    text: string,
    url: string,
    title: string | undefined
): string {
    const safeUrl = safeTourUrl(url, "link");
    if (!safeUrl) {
        return escapeTourHtml(text);
    }
    const titleAttribute = title
        ? ` title="${escapeTourAttribute(title)}"`
        : "";
    return `<a href="${escapeTourAttribute(safeUrl)}" target="_blank" rel="noopener noreferrer"${titleAttribute}>${escapeTourHtml(text)}</a>`;
}

function restoreTourPlaceholders(
    text: string,
    placeholders: string[]
): string {
    let result = text;
    for (let pass = 0; pass < 10; pass++) {
        const next = result.replace(
            /\u0000TOUR(\d+)\u0000/g,
            (_match, index: string) => placeholders[Number(index)] ?? ""
        );
        if (next === result) break;
        result = next;
    }
    return result;
}

function renderInline(text: string, assets: InlineImageMap): string {
    const placeholders: string[] = [];
    const stash = (html: string): string => {
        const token = `\u0000TOUR${placeholders.length}\u0000`;
        placeholders.push(html);
        return token;
    };

    // Code spans are protected before any other inline parsing.
    let working = text.replace(/`([^`\n]+)`/g, (_match, code: string) =>
        stash(`<code>${escapeTourHtml(code)}</code>`)
    );

    // Named inline image tokens, matching Text's {img:name} syntax.
    working = working.replace(
        /\{img:([a-zA-Z0-9_-]+)\}/g,
        (_match, name: string) => stash(renderTourInlineImage(name, assets))
    );

    // Standard Markdown images.
    working = working.replace(
        /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
        (_match, alt: string, url: string, title?: string) =>
            stash(renderMarkdownImage(alt, url, title))
    );

    // Links.
    working = working.replace(
        /\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g,
        (_match, label: string, url: string, title?: string) =>
            stash(renderMarkdownLink(label, url, title))
    );

    working = escapeTourHtml(working);

    working = working
        .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
        .replace(/__([^_\n]+)__/g, "<strong>$1</strong>")
        .replace(/~~([^~\n]+)~~/g, "<del>$1</del>")
        .replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>")
        .replace(/(^|[^_])_([^_\n]+)_/g, "$1<em>$2</em>");

    working = restoreTourPlaceholders(working, placeholders);

    return working.replace(/\n/g, "<br>");
}

interface ListMarker {
    ordered: boolean;
    content: string;
}

function parseListMarker(line: string): ListMarker | null {
    const unordered = line.match(/^[-*+]\s+(.*)$/);
    if (unordered) {
        return { ordered: false, content: unordered[1] };
    }
    const ordered = line.match(/^\d+[.)]\s+(.*)$/);
    if (ordered) {
        return { ordered: true, content: ordered[1] };
    }
    return null;
}

function isTableSeparator(line: string): boolean {
    const trimmed = line.trim();
    if (!trimmed.includes("-") || !trimmed.includes("|")) return false;
    const cells = trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|");
    return cells.length > 0 && cells.every(cell => /^\s*:?-{3,}:?\s*$/.test(cell));
}

function splitTableRow(line: string): string[] {
    return line
        .trim()
        .replace(/^\|/, "")
        .replace(/\|$/, "")
        .split("|")
        .map(cell => cell.trim());
}

function isHorizontalRule(line: string): boolean {
    return /^\s*(?:\*\s*){3,}$/.test(line) ||
        /^\s*(?:-\s*){3,}$/.test(line) ||
        /^\s*(?:_\s*){3,}$/.test(line);
}

function isFenceStart(line: string): RegExpMatchArray | null {
    return line.match(/^\s*(```|~~~)([a-zA-Z0-9_-]*)\s*$/);
}

function isBlockStart(lines: string[], index: number): boolean {
    const line = lines[index];
    if (!line || line.trim().length === 0) return true;
    if (/^\s*#{1,6}\s+/.test(line)) return true;
    if (isFenceStart(line)) return true;
    if (/^\s*>\s?/.test(line)) return true;
    if (parseListMarker(line)) return true;
    if (isHorizontalRule(line)) return true;
    if (line.includes("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
        return true;
    }
    return false;
}

function renderBlocks(lines: string[], assets: InlineImageMap): string {
    const output: string[] = [];
    let index = 0;

    while (index < lines.length) {
        const line = lines[index];
        if (!line || line.trim().length === 0) {
            index++;
            continue;
        }

        const fence = isFenceStart(line);
        if (fence) {
            const marker = fence[1];
            const language = fence[2];
            index++;
            const codeLines: string[] = [];
            while (index < lines.length) {
                const closing = lines[index].match(/^\s*(```|~~~)\s*$/);
                if (closing && closing[1] === marker) {
                    index++;
                    break;
                }
                codeLines.push(lines[index]);
                index++;
            }
            const languageClass = language
                ? ` class="language-${escapeTourAttribute(language)}"`
                : "";
            output.push(`<pre><code${languageClass}>${escapeTourHtml(codeLines.join("\n"))}</code></pre>`);
            continue;
        }

        const heading = line.match(/^\s*(#{1,6})\s+(.*)$/);
        if (heading) {
            const level = heading[1].length;
            output.push(`<h${level}>${renderInline(heading[2], assets)}</h${level}>`);
            index++;
            continue;
        }

        if (isHorizontalRule(line)) {
            output.push("<hr />");
            index++;
            continue;
        }

        if (/^\s*>\s?/.test(line)) {
            const quoteLines: string[] = [];
            while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
                quoteLines.push(lines[index].replace(/^\s*>\s?/, ""));
                index++;
            }
            output.push(`<blockquote>${renderBlocks(quoteLines, assets)}</blockquote>`);
            continue;
        }

        const marker = parseListMarker(line);
        if (marker) {
            const items: string[] = [];
            const ordered = marker.ordered;
            while (index < lines.length) {
                const current = parseListMarker(lines[index]);
                if (!current || current.ordered !== ordered) break;

                let itemText = current.content;
                index++;
                // Include indented continuation lines.
                while (index < lines.length) {
                    const continuation = lines[index];
                    if (!/^\s{2,}\S/.test(continuation)) break;
                    itemText += `\n${continuation.trim()}`;
                    index++;
                }
                items.push(`<li>${renderInline(itemText, assets)}</li>`);
            }
            const tag = ordered ? "ol" : "ul";
            output.push(`<${tag}>${items.join("")}</${tag}>`);
            continue;
        }

        if (line.includes("|") &&
            index + 1 < lines.length &&
            isTableSeparator(lines[index + 1])) {
            const headers = splitTableRow(line);
            index += 2;
            const rows: string[][] = [];
            while (index < lines.length && lines[index].includes("|") && lines[index].trim().length > 0) {
                rows.push(splitTableRow(lines[index]));
                index++;
            }
            const headerHtml = headers
                .map(cell => `<th>${renderInline(cell, assets)}</th>`)
                .join("");
            const bodyHtml = rows
                .map(row => {
                    const cells = headers.map((_header, cellIndex) =>
                        `<td>${renderInline(row[cellIndex] ?? "", assets)}</td>`
                    ).join("");
                    return `<tr>${cells}</tr>`;
                })
                .join("");
            output.push(`<div class="tour-table-wrap"><table><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table></div>`);
            continue;
        }

        const paragraphLines: string[] = [line];
        index++;
        while (index < lines.length) {
            const next = lines[index];
            if (!next || next.trim().length === 0) break;
            if (isBlockStart(lines, index)) break;
            paragraphLines.push(next);
            index++;
        }
        output.push(`<p>${renderInline(paragraphLines.join("\n"), assets)}</p>`);
    }

    return output.join("");
}

/**
 * Renders the trusted Markdown subset used by tour cards.
 *
 * Raw HTML is escaped. The supported block syntax includes headings,
 * paragraphs, line breaks, lists, blockquotes, fenced code, horizontal rules,
 * and simple GFM tables. Inline syntax includes emphasis, strikethrough,
 * links, code, standard Markdown images, and `{img:name}` tokens.
 *
 * @param markdown - Trusted developer-authored Markdown
 * @param assets - Named inline-image assets
 * @returns Safe HTML
 */
export function renderTourMarkdown(
    markdown: string,
    assets: InlineImageMap
): string {
    return renderBlocks(markdown.replace(/\r\n?/g, "\n").split("\n"), assets);
}
