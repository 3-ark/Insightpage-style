import { getD3, getLoadedD3 } from './charts/plotInstance';

// Performance optimization: Cache color alpha conversions in an O(1) Map
// to avoid redundant color parsing, color space conversions, and string allocations
// on repeated chart renderings and theme updates.
const innerColorCache = new Map<string, string>();

export async function generateInnerColors(colors: string[], alpha = 0.25): Promise<string[]> {
    if (typeof alpha !== 'number') throw new TypeError('Provided alpha value is not a number');
    const d3Inst = getLoadedD3() ?? await getD3();
    return colors.map((color: string) => {
        const trimmed = color.trim();
        const cacheKey = `${trimmed}_${alpha}`;
        let cached = innerColorCache.get(cacheKey);
        if (!cached) {
            const parsed = d3Inst.color(trimmed);
            cached = parsed ? parsed.copy({ opacity: alpha }).formatHex8() : trimmed;
            if (cached) innerColorCache.set(cacheKey, cached);
        }
        return cached ?? trimmed;
    });
}

export function renderError(error: unknown, el: HTMLElement) {
    console.error("Chart Rendering Error:", error);
    const errObj = error as { stack?: string; toString?: () => string } | null | undefined;
    const errText = errObj?.stack ?? (typeof errObj?.toString === 'function' ? errObj.toString() : String(error));

    if (typeof el.createDiv === 'function') {
        const errorEl = el.createDiv({ cls: "chart-error" });
        errorEl.createEl("b", { text: "Couldn't render Chart:" });
        errorEl.createEl("pre").createEl("code", { text: errText });
        errorEl.createEl("hr");
        const span = errorEl.createSpan();
        span.appendText("You might also want to look for further Errors in the Console: Press ");
        span.createEl("kbd", { text: "CTRL" });
        span.appendText(" + ");
        span.createEl("kbd", { text: "SHIFT" });
        span.appendText(" + ");
        span.createEl("kbd", { text: "I" });
        span.appendText(" to open it.");
    } else {
        const errorEl = createDiv();
        errorEl.className = "chart-error";
        const b = createEl("b");
        b.textContent = "Couldn't render Chart:";
        errorEl.appendChild(b);
        const pre = createEl("pre");
        const code = createEl("code");
        code.textContent = errText;
        pre.appendChild(code);
        errorEl.appendChild(pre);
        el.appendChild(errorEl);
    }
}

export function createChartContainer(
    yaml: { title?: unknown; chartTitle?: unknown; subtitle?: unknown },
    textColor: string
): HTMLDivElement {
    const container = createDiv({ cls: 'chart-relative-container' });
    const title = yaml.title ?? yaml.chartTitle;
    if (title) {
        const titleEl = createEl('h2', { cls: 'chart-heading-title' });
        titleEl.textContent = String(title);
        titleEl.style.color = textColor;
        container.appendChild(titleEl);
    }
    if (yaml.subtitle) {
        const subEl = createEl('h3', { cls: 'chart-heading-subtitle' });
        subEl.textContent = String(yaml.subtitle);
        subEl.style.color = textColor;
        container.appendChild(subEl);
    }
    return container;
}

export function appendChartCaption(
    container: HTMLElement,
    caption: unknown,
    textColor: string
): void {
    if (!caption) return;
    const capEl = createDiv({ cls: 'chart-caption-text' });
    capEl.textContent = String(caption);
    capEl.style.color = textColor;
    container.appendChild(capEl);
}

/**
 * Appends a chart legend container with color swatches and labels.
 */
export function appendChartLegend(
    container: HTMLElement,
    items: Array<{ label: string; color: string }>,
    textColor: string
): void {
    if (items.length === 0) return;
    const legendDiv = createDiv({ cls: 'chart-legend-container' });
    legendDiv.style.color = textColor;

    for (const item of items) {
        const itemDiv = createDiv({ cls: 'chart-legend-item' });
        const swatch = createSpan({ cls: 'chart-legend-swatch' });
        swatch.style.backgroundColor = item.color;
        const textSpan = createSpan();
        textSpan.textContent = item.label;

        itemDiv.appendChild(swatch);
        itemDiv.appendChild(textSpan);
        legendDiv.appendChild(itemDiv);
    }

    container.appendChild(legendDiv);
}
