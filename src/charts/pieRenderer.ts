import { bindPlotStyleTooltip } from './tooltip';

export interface ChartDataPoint {
  x: unknown;
  y: number;
  series: string;
  index: number;
  seriesIndex: number;
}

export interface PieChartConfig {
  type?: string;
  title?: string | number;
  chartTitle?: string | number;
  subtitle?: string | number;
  caption?: string | number;
  legend?: boolean;
}

export async function renderPieChart(
  yaml: PieChartConfig,
  dataPoints: ChartDataPoint[],
  labels: unknown[],
  baseColors: string[],
  gridColor: string,
  textColor: string,
  widthStr: string,
  getD3: () => Promise<typeof import('d3')>
) {
  const type = String(yaml.type ?? 'bar').trim().toLowerCase();
  const container = createDiv({ cls: 'chart-relative-container' });

  // Unified Title, Subtitle, Caption support matching figure[class*="plot"] styling
  const title = yaml.title ?? yaml.chartTitle;
  const subtitle = yaml.subtitle;
  const caption = yaml.caption;

  if (title) {
    const titleEl = createEl('h2', { cls: 'chart-heading-title' });
    titleEl.textContent = String(title);
    titleEl.style.color = textColor;
    container.appendChild(titleEl);
  }

  if (subtitle) {
    const subEl = createEl('h3', { cls: 'chart-heading-subtitle' });
    subEl.textContent = String(subtitle);
    subEl.style.color = textColor;
    container.appendChild(subEl);
  }

  const svgNs = 'http://www.w3.org/2000/svg';
  const size = 300;
  const radius = size / 2 - 20;
  const isDoughnut = type === 'doughnut' || type === 'donut';

  const pieData = dataPoints.length
    ? dataPoints
    : labels.map((l, i) => ({
        x: l,
        y: 1,
        series: 'Series 1',
        index: i,
        seriesIndex: 0,
      }));

  const d3Inst = await getD3();
  const pie = d3Inst.pie<ChartDataPoint>()
    .value((d) => Math.max(0, d.y))
    .sort(null);

  const arcs = pie(pieData);
  const arcGen = d3Inst
    .arc<d3.PieArcDatum<ChartDataPoint>>()
    .innerRadius(isDoughnut ? radius * 0.5 : 0)
    .outerRadius(radius);

  const svg = activeDocument.createElementNS(svgNs, 'svg');
  svg.setAttribute('class', 'chart-interactive-svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', `${size}`);
  svg.setAttribute('height', `${size}`);

  const g = activeDocument.createElementNS(svgNs, 'g');
  g.setAttribute('transform', `translate(${size / 2}, ${size / 2})`);

  arcs.forEach((slice, idx) => {
    const path = activeDocument.createElementNS(svgNs, 'path');
    const dStr = arcGen(slice);
    if (dStr) path.setAttribute('d', dStr);
    const color = baseColors[idx % baseColors.length];
    path.setAttribute('fill', color);
    path.setAttribute('stroke', gridColor);
    path.setAttribute('stroke-width', '1');
    path.setAttribute('class', 'chart-interactive-path');

    const tooltipText = slice.data.series && slice.data.series !== 'Series 1'
      ? `${slice.data.series}\n${String(slice.data.x)}: ${slice.data.y}`
      : `${String(slice.data.x)}: ${slice.data.y}`;

    bindPlotStyleTooltip(path, container, () => tooltipText);
    g.appendChild(path);
  });

  svg.appendChild(g);
  container.appendChild(svg);

  // Legend
  if (yaml.legend !== false) {
    const legendDiv = createDiv({ cls: 'chart-legend-container' });
    legendDiv.style.color = textColor;

    const legendItems = dataPoints.length ? dataPoints : labels.map((l) => ({ x: l, series: '' }));
    const hasMultipleSeries = dataPoints.some((d) => d.seriesIndex > 0);

    legendItems.forEach((item, idx) => {
      const itemDiv = createDiv({ cls: 'chart-legend-item' });

      const swatch = createSpan({ cls: 'chart-legend-swatch' });
      swatch.style.backgroundColor = baseColors[idx % baseColors.length];

      const textSpan = createSpan();
      textSpan.textContent = hasMultipleSeries && item.series ? `${String(item.x)} (${item.series})` : String(item.x);

      itemDiv.appendChild(swatch);
      itemDiv.appendChild(textSpan);
      legendDiv.appendChild(itemDiv);
    });
    container.appendChild(legendDiv);
  }

  if (caption) {
    const capEl = createDiv({ cls: 'chart-caption-text' });
    capEl.textContent = String(caption);
    capEl.style.color = textColor;
    container.appendChild(capEl);
  }

  return { plotOptions: null, customElement: container, width: widthStr };
}
