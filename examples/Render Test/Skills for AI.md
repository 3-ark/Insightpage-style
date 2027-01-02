---
source: ""
description: InsightPage extended Markdown syntax rules, DSL specifications, and examples tailored for AI assistants and LLMs.
title: Skills for AI
tags:
  - skills
  - ai
  - markdown
  - syntax
  - prompt
createdat: 1794280589329
lastupdatedat: 1794280589329
pinned: false
---

# InsightPage Markdown Syntax

Use these extensions in addition to standard Markdown and Mermaid.

Use different fence lengths for nested code fences.

## Choose a Feature

| Need | Syntax |
|---|---|
| Sheet music and playback | `abc` |
| Common chart from inline, table, or file data | `chart` |
| Custom JavaScript visualization | `plot` |
| Zoomable events over time | `timeline` |
| Geographic data and overlays | `map` |
| Inline comment or reminder | `::cmt[]` or `::cmt{}` |
| Switchable sections | `tabs` |

Use the simplest matching feature. Prefer `chart` for standard chart types and `plot` for custom visualizations. Keep configuration inside the fenced block; use different fence lengths when nesting examples.

## ABC Sheet Music

Use `abc` for ABC notation. Playback controls, tempo adjustment, transposition, MIDI download, and source copy are provided by the renderer.

````markdown
```abc
X: 1
T: Ode to Joy
M: 4/4
L: 1/4
K: G
|: E E F G | G F E D | C C D E | E3/2 D/ D2 :|
```
````

## Tabs

Use `tabs` for switchable sections with a compatible tab-panels plugin. Start each panel with `---` followed by its title.

````markdown
```tabs
--- Overview
Summary...
--- Details
Specifications...
```
````

## Map

InsightPage supports interactive maps rendered using **Leaflet.js** via ```map``` code blocks.

### 1. Interactive Map Example

````markdown
```map
center:
  lat: 51.505
  lng: -0.09
zoom: 13
height: 380px
markers:
  - lat: 51.505
    lng: -0.09
    title: "Central London"
    popup: "<b>Central London</b><br>Heart of the city."
    color: "#ef4444"
  - lat: 51.515
    lng: -0.1
    title: "British Museum"
    popup: "<b>British Museum</b><br>World-famous history and culture museum."
    color: "#3b82f6"
  - lat: 51.5007
    lng: -0.1246
    title: "Big Ben"
    popup: "<b>Big Ben & Houses of Parliament</b>"
    color: "#10b981"
lines:
  - coordinates:
      - [51.505, -0.09]
      - [51.515, -0.1]
      - [51.5007, -0.1246]
      - [51.505, -0.09]
    color: "#8b5cf6"
```
````
### 2. Configuration Reference

Use YAML or JSON inside a `map` block:

* **`center`**: Map center coordinates as `{ lat, lng }` or `[lat, lng]`.
* **`zoom`**: Initial zoom level (integer from 1 to 19, default 13).
* **`height` / `width`**: Map container dimensions (e.g., `380px`, `100%`).
* **`markers`**: List of marker objects or `[lat, lng, popup]` tuples.
  * `lat`, `lng`: Coordinates.
  * `title`: Tooltip text.
  * `popup`: HTML / text displayed on click.
  * `color`: Pin accent color (e.g., `#ef4444`, `#3b82f6`).
* **`lines` / `polylines`**: Array of lines with coordinates and color options.
* **`polygons`**: Polygon shapes with `coordinates`, `fillColor`, and stroke `color`.
* **`circles`**: Circle overlays with `lat`, `lng`, `radius` (in meters), and `popup`.
* **`geojson`**: Raw GeoJSON object or string to plot vector geographic layers.

## Timeline Charts

Use `timeline` code blocks for zoomable, interactive timelines with adaptive time axes, horizontal panning, collection tags, and automatic categorical color discovery.

### Supported Syntaxes & Formats
* **Standard YAML/JSON array of events**: `[{start, end, title, ...}]` or list `- start: ...`
* **Loose Double-Brace Object**: `{{start: 2020-01-01, title: Project Alpha, end: 2021-06-01}}`
* **External Dataset Files & Schema Mapping**: `data: path/to/file.csv` with `schemas: { title, start, end, collection, categories }` (requires granting a local folder as FS Vault, or using absolute `http(s)://` / `data:` URLs)
* **Markdown Table Sourcing**: `table: "#table-id"` or `id: my-table` linking directly to note tables (works directly without file system permissions)

### Event Fields & Configuration
* `start`: ISO date string (`YYYY-MM-DD`), timestamp, or BC/negative year number (e.g. `-3000-08-01`, `3000 BC`, `-2400`).
* `end`: End date or year (optional; omitted or `Date.now()` extends to present day). Using `Date.now()` renders the vertical "Today" indicator line.
* `title`: Event title label displayed above or on the event bar. Supports wikilinks (`[[Note Title]]`).
* `collection`: Array of related project or publication tags (`[Tag1, Tag2]`). Collapses into `+N` badges on tight zoom.
* `[customCategory]`: Any custom key (e.g., `type`, `institution`, `category`, `region`) is automatically discovered, colored, and mapped to interactive category selection controls.

````markdown
```timeline
- start: 2020-01-01
  end: 2021-06-30
  title: Research Phase
  category: R&D
  collection: [Survey, Paper]

- start: 2021-07-01
  end: Date.now()
  title: Product Rollout
  category: Operations
  collection: [V1, V2]
```
````

## Charts (Chart DSL)

Use `chart` with YAML configuration for interactive charts rendered via Observable Plot and D3.

### Unified Chart Configuration Reference

All Chart DSL charts share a consistent set of configuration keys:

| Category | Options & Syntax | Description | Supported Chart Types |
| --- | --- | --- | --- |
| **Chart Types** | `bar`, `line`, `scatter` (`point`, `points`, `scatterplot`), `pie`, `doughnut` (`donut`), `radar`, `polararea` (`polar_area`), `sankey` | Specify the visualization type. Names are case-insensitive. | All chart types |
| **Data** | `labels:` / `series:` <br> `data: path/to/file.csv` <br> `id: table-id` with optional `file: path/to/note.md` | Use inline series, a vault CSV/TSV/JSON file, or a Markdown table in this or another note. Sankey flows are inline. Table block IDs may include `#` or `^`. | Inline: all types; table/file: bar, line, scatter, pie, doughnut, radar, polar area |
| **Table / File Layout** | `layout: columns` / `layout: rows` <br> `select: [Series A, Series B]` | Set how table rows/columns become labels and series; optionally select series. | Bar, Line, Pie, Doughnut, Radar, Polar Area |
| **Titles & Width** | `title:` / `chartTitle:` <br> `subtitle:` / `caption:` <br> `width: 80%` / `width: 600px` | Set chart heading text, caption, and width. | All chart types |
| **Legend** | `legend: false` | Hide the legend; it is shown by default where applicable. | All chart types |
| **Axes** | `xTitle:` / `yTitle:` <br> `x: { label, domain, reverse, display }` <br> `xMin:` + `xMax:` / `yMin:` + `yMax:` | Set axis labels, bounds, direction, and visibility. The `y` axis accepts the same nested settings. Bar/line charts also support grid settings. | Bar, Line, Scatter |
| **Log Scales** | `xLog: true` / `yLog: true` <br> `xScale: log` / `yScale: log` <br> `scales: { x: { type: log } }` | Use logarithmic axes; axis `type: log` is also supported. | Bar, Line, Scatter |
| **Ticks & Grid** | `xTicks: 6` / `ticks: 6` <br> `x: { ticks: [...] }` <br> `grid: false` | Set X-axis tick count/values; tick density is otherwise chosen based on width. Toggle grid globally or under `x` / `y` on bar/line charts; scatter always renders grid marks. | Bar, Line, Scatter |
| **Mark Lines** | `markLines:` / `markLine:` <br> `- { y: 80, label: Target, style: dashed }` <br> `- { axis: x, value: 50, color: "#10b981" }` | Add horizontal or vertical reference lines. Supports numeric or categorical positions and `label`, `color`/`stroke`, `style`, `strokeDasharray`, and `strokeWidth`. | Bar, Line, Scatter |
| **Bar Layout** | `indexAxis: y` <br> `stacked: true` | Use horizontal bars or share the category axis across multiple series. Without stacking, multiple series are rendered in separate category facets. | Bar |
| **Line Options** | `fill: true` / `area: true` <br> `fillOpacity: 0.3` <br> `tension: true` <br> `pointRadius: 2` / `points: false` | Shade under lines, adjust curve and point size, or hide visible points. Dense lines hide points by default while retaining tooltips. | Line |
| **Trendline** | `trendline: true` / `trending: true` <br> `trendline: { stroke, strokeWidth, strokeDasharray, ci, fill }` | Add a linear trend line with optional style and confidence interval. | Line, Scatter |
| **Value / Text Labels** | `showLabels: true` / `dataLabels: true` <br> `labelFilter: [A, B]` <br> `fontSize: 11` | Show numeric labels for bars/lines, optionally filtered by category or series. Scatter labels use a text column and can be filtered by label. | Bar, Line, Scatter |
| **Scatter Columns** | `x: Column` / `y: Column` or `xField:` / `yField:` <br> `fill: Column` / `color: Column` <br> `text: Column` / `label: Column` <br> `r:` / `radius:` / `size:` column | Map table columns to coordinates, fill, text labels, or point radius. Inline scatter data also accepts `[x, y]` pairs and `{x, y}` objects. | Scatter |
| **Scatter Color & Point Style** | `colorScale: log` / `colorType: linear` <br> `colorScheme:` / `colorDomain:` / `colorLog: true` <br> `radius: 6` / `stroke:` / `transparency:` | Configure a numeric fill scale or point appearance. Categorical fill uses the plugin palette. | Scatter |
| **Radar / Polar Area** | `rMax: 100` | Set a radial maximum for radar and polar-area charts. Pie and doughnut show one slice per data point. | Radar, Polar Area |
| **Sankey Flows** | `series: [{ data: [...] }]` <br> `[source, target, value]` or `[source, value, target]` <br> `{ from, to, flow }` | Define links; object links also accept `source`, `target`, and `value`. `labels` can declare nodes. `priority`, `colorFrom`, and `colorTo` control node order and colors. | Sankey |

### Examples

#### 1. Bar Chart (with Markdown Table Binding, Transposition & Mark Line)

````markdown
|  | Test1 | Test2 | Test3 |
| --- | --- | --- | --- |
| Data1 | 1 | 2 | 3.33 |
| Data2 | 3 | 2 | 1 |
| Data3 | 4.5 | 4 | 2 |
^table-metrics

```chart
type: bar
id: table-metrics
layout: rows
x: "Metrics"
y: "Score"
showLabels: true
markLines:
  - y: 3.0
    label: "Target Benchmark"
    style: dashed
    color: "#f59e0b"
width: 80%
```
````

#### 2. Line Chart (with Log Scale & Mark Lines)

````markdown
```chart
type: line
x: "Quarter"
y: "Revenue ($K)"
yScale: log
showLabels: true
labels: ["Q1", "Q2", "Q3", "Q4"]
series:
  - title: "2024 Revenue"
    data: [120, 190, 300, 500]
  - title: "2025 Target"
    data: [150, 230, 340, 580]
markLines:
  - y: 250
    label: "Break-even Milestone"
    style: dotted
    color: "#10b981"
width: 550px
```
````

#### 2b. Shaded Area Chart (with Area Fill, Opacity & Selective Labels)

````markdown
```chart
type: line
title: "Monthly Bandwidth Usage"
subtitle: "Network Ingress (GB)"
area: true
fillOpacity: 0.3
beginAtZero: true
dataLabels: ["May", "Jul"]
labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul"]
series:
  - title: "Ingress"
    data: [120, 150, 180, 220, 310, 290, 420]
markLines:
  - x: "May"
    label: "Capacity Upgrade"
    style: dashed
    color: "#6366f1"
width: 550px
```
````

#### 3. Pie, Donut & Polar Area Charts

````markdown
```chart
type: donut
title: "Document Categories"
labels: ["Markdown Notes", "Web Clips", "PDF Extracts", "Code Snippets"]
series:
  - title: "Share"
    data: [45, 25, 18, 12]
width: 320px
```
````

#### 4. Sankey Flow Diagram (Tuples, Custom Node Colors & Priority)

````markdown
```chart
type: sankey
title: "Energy Source Distribution"
labels: ["Oil", "Natural Gas", "Coal", "Fossil Fuels", "Electricity", "Energy"]
series:
  - data:
      - ["Oil", 15, "Fossil Fuels"]
      - ["Natural Gas", 20, "Fossil Fuels"]
      - ["Coal", 25, "Fossil Fuels"]
      - ["Coal", 25, "Electricity"]
      - ["Fossil Fuels", 60, "Energy"]
      - ["Electricity", 25, "Energy"]
priority:
  Oil: 1
  Natural Gas: 2
  Coal: 3
  Fossil Fuels: 1
  Electricity: 2
  Energy: 1
colorFrom:
  Oil: "black"
  Coal: "gray"
  "Fossil Fuels": "slategray"
  Electricity: "blue"
  Energy: "orange"
colorTo:
  Oil: "black"
  Coal: "gray"
  "Fossil Fuels": "slategray"
  Electricity: "blue"
  Energy: "orange"
width: 650px
```
````

#### 5. Radar Chart

````markdown
```chart
type: radar
title: "Model Comparison"
labels: ["Speed", "Reliability", "Comfort", "Safety", "Efficiency"]
series:
  - title: "Model Alpha"
    data: [80, 90, 70, 85, 60]
  - title: "Model Beta"
    data: [60, 70, 90, 95, 80]
width: 450px
```
````

#### 6. Scatter Chart (Table Binding, Trending Line & 4D Bubble Size)

````markdown
| Location | Density | Population | Land area (km2) | GDP |
| --- | --- | --- | --- | --- |
| Monaco | 19428 | 38857 | 2 | 7180 |
| Singapore | 8290 | 6110200 | 737 | 397000 |
| Gibraltar (UK) | 5800 | 39329 | 6.8 | 2400 |
| Vatican City | 2205 | 882 | 0.44 | 21 |
| Bahrain | 2034 | 1607049 | 790 | 44000 |
| Maldives | 1759 | 527799 | 298 | 5400 |
| Malta | 1686 | 539607 | 320 | 17800 |
| Bangladesh | 1333 | 173562364 | 130170 | 460000 |
^table-countries

```chart
type: scatter
id: table-countries
xScale: log
yScale: log
trending: true
fill: Density
r: GDP
x:
  label: "Land Area (km²)"
y:
  label: "Population"
markLines:
  - y: 10000000
    label: "10M Population Threshold"
    style: dashed
    color: "#f59e0b"
  - x: 1000
    label: "1,000 km² Threshold"
    style: dotted
    color: "#10b981"
width: 700px
```
````

#### 7. External CSV / JSON Dataset Loading

````markdown
```chart
type: bar
data: 5-Data/datasets/sales_summary.csv
x: "Product Category"
y: "Units Sold"
width: 500px
```
````

## Observable Plot

Use `plot` for rich data visualizations using Observable Plot. You can write JavaScript expressions or declarative configuration options. Markdown tables with IDs (e.g. `^table-countries`) are preprocessed into accessible JavaScript identifiers (`table_countries`):

````markdown
```plot
Plot.plot({
  title: "Population vs. Land Area from Note Table",
  width: 700,
  height: 380,
  grid: true,
  x: { type: "log", label: "Land Area (km²) →" },
  y: { type: "log", label: "↑ Population" },
  marks: [
    Plot.dot(table_countries, {
      x: "Land area (km2)",
      y: "Population",
      fill: "Density",
      r: 6,
      tip: true
    }),
    Plot.text(table_countries, {
      x: "Land area (km2)",
      y: "Population",
      text: "Location",
      dy: -10,
      fontSize: 10
    })
  ]
})
```
````

## Inline Comment

Use `::cmt[Comment text]` or `::cmt{Comment text}` for an inline comment popover.

```markdown
This is a key insight ::cmt[🎯 Remember to review this before the presentation.].
```
