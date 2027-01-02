# InsightPage Style

**InsightPage Style** is an Obsidian Markdown renderer that turns fenced code blocks into interactive charts, sheet music, timelines, maps, inline comments, and other visual components.

<p align="center">
  <img src="assets/demo-preview.gif" alt="InsightPage Style Live Interactive Features Demo" width="100%" />
</p>

> **Quick preview:** InsightPage Style turns Markdown code blocks into interactive sheet music, charts, plots, timelines, and maps, and adds inline popover comments.

---

## Examples

Try the [example notes](https://github.com/3-ark/Insightpage-style/tree/main/examples) in your vault to see each feature in action.

### Choose a block

| What you want | Use |
|---|---|
| Sheet music with playback | `abc` |
| A common chart from data | `chart` |
| A custom Observable Plot visualization | `plot` |
| A zoomable event timeline | `timeline` |
| An interactive map | `map` |
| An inline note or reminder | `::cmt[]` |
| Switchable note sections* | `tabs` |

Most features use a fenced code block with the feature name. Put the configuration or data inside the block, as shown in the examples below.
The default code block names are `abc`, `chart`, `plot`, `timeline`, and `map`. You can customize or add names in the plugin's **Code block languages** settings.

\*Tabs require a compatible tab-panels plugin.

---

## Tab Panels for Markdown Notes

Use a `tabs` code block and start each panel with `---` followed by its title:

````markdown
```tabs
--- Overview
Summary goes here.
--- Details
Specifications go here.
```
````

Recommended plugins for rendering tab panels:

- [**obsidian-tab-panels** by 3-ark](https://github.com/3-ark/obsidian-tab-panels)
- [**obsidian-tab-panels** by GnoxNahte](https://github.com/GnoxNahte/obsidian-tab-panels)

---

## Features & Usage

### 1. ABC Sheet Music Rendering (`abc` / `abcjs`)

Render musical notation directly in your notes using ABC notation. Includes interactive audio playback, playback progress bar, adjustable tempo and key transposition, MIDI export, and copy source controls.

<p align="center">
  <img src="assets/feature-abc-music.png" alt="ABC Sheet Music with Audio Player" width="100%" />
</p>

#### Syntax
Use code blocks tagged with `abc` or `abcjs`.

````markdown
```abc
X: 1
T: Ode to Joy
C: Ludwig van Beethoven
M: 4/4
L: 1/4
K: G
|: E E F G | G F E D | C C D E | E3/2 D/ D2 :|
|: D D E C | D E/F/ E C | D E/F/ E D | C D G,2 :|
```
````

**Key Features:**
- Interactive Play/Pause, Stop, and Restart controls.
- Real-time note highlighting during audio playback.
- Progress bar seek control.
- Adjust playback tempo in the BPM control. Use the minus/plus buttons for 5 BPM steps or enter a value directly (20-400 BPM). Click the `BPM` label to reset to the score tempo.
- Transpose the existing score with the `Key` control, up or down by semitone (range: -24 to +24). Click the key value or `Key` label to reset transposition to the original key.
- One-click MIDI file download (`.midi`) and ABC source copy.

---

### 2. Charts, Dashboards & Infographics (`chart`, `plot`, `observable`)

Turn data into interactive, responsive visualizations in your notes. Use the `chart` block for common chart types with a compact YAML configuration, or use `plot` / `observable` when you want to build a custom visualization with [Observable Plot](https://observablehq.com/@observablehq/plot) and [D3](https://d3js.org/).

Charts are useful on their own or as part of a larger note: combine multiple charts with headings, tables, and callouts to make a dashboard, report, or infographic.

<p align="center">
  <img src="assets/feature-chart.png" alt="Observable Plot and Charts Preview" width="100%" />
</p>

#### YAML Chart DSL (`chart`)

Supported chart types are `bar`, `line`, `scatter` (also `point`, `points`, or `scatterplot`), `pie`, `doughnut` (also `donut`), `radar`, `polararea` (also `polar_area`), and `sankey`. Type names are case-insensitive.

Use inline `labels` and `series` for most charts. Bar, line, pie, doughnut, radar, and polar-area charts can read a Markdown table by its block `id` or a CSV, TSV, or JSON file by its vault-relative `data` path. For tables, `file` can identify a different note; `layout: rows` transposes the table, and `select` can limit the series. Scatter charts also accept table/file columns or inline coordinate pairs. Sankey flows are supplied inline as `series`.

##### Shared Chart DSL Options

These are options implemented by the `chart` DSL. `plot` blocks are JavaScript and use Observable Plot's own API instead.

| Option | Supported In | Description |
|---|---|---|
| `title` / `chartTitle`, `subtitle`, `caption` | All chart types | Display a title, subtitle, and/or caption. |
| `width` | All chart types | Chart width, such as `80%` or `600px`. |
| `legend` | Chart types with a legend | Show or hide the legend (`false` hides it). |
| `labels`, `series` | All chart types | Category labels and series values. Scatter also accepts coordinate-pair data. |
| `data: path/to/file.csv` | Bar, line, pie, doughnut, radar, polararea, scatter | Load a vault-relative CSV, TSV, or JSON data file. For a Markdown table, use `id`; optionally pair it with `file: path/to/note.md`. Sankey flows are inline. |
| `layout: columns` / `layout: rows`, `select` | Bar, line, pie, doughnut, radar, polararea table/file data | Choose table orientation and optionally select series. |
| `markLine` / `markLines` | Bar, line, scatter | Add one or more reference rules. A rule can use `x` or `y` (or `axis` with `value`), plus `label`, `color`/`stroke`, `style` (`solid`, `dashed`, `dotted`), `strokeDasharray`, and `strokeWidth`/`width`. `markline`, `marklines`, `marks`, and `options.markLine(s)` are accepted aliases. |
| `xTitle` / `yTitle`; `x` / `y` axis settings | Bar, line, scatter | Set axis labels, domains, reverse direction, and visibility. `x`/`y` settings accept `label`, `domain`, `reverse`, and `display`/`visible`; bar/line also support `grid` here and under `scales.x` / `scales.y`. |
| `xMin` + `xMax`, `yMin` + `yMax` | Bar, line, scatter | Set both ends of an axis domain. A `domain: [min, max]` can instead be set on the corresponding axis. |
| `xLog` / `yLog`, `xScale: log` / `yScale: log` | Bar, line, scatter | Use a logarithmic axis. `x.type: log` / `y.type: log` and `scales.x.type` / `scales.y.type` are also supported. |
| `xTicks`, `ticks`, `x.ticks`, `scales.x.ticks` | Bar, line, scatter | Set X-axis ticks; otherwise the renderer chooses a tick count based on chart width. |
| `xDisplay` / `yDisplay`, `xReverse` / `yReverse`, `grid` | Bar, line, scatter | Hide or reverse an axis. `grid` toggles grid lines for bar/line charts; scatter charts always render grid marks. |
| `beginAtZero` | Bar, line, scatter, radar | Control whether the value scale includes zero. Bar/line default to zero on linear Y scales; scatter defaults to no zero baseline. |

##### Bar and Line Options

- `indexAxis: y` renders horizontal bars. `stacked: true` uses the shared category axis for multiple bar series; otherwise multiple series are rendered in separate category facets.
- `fill: true` (or `filled: true` / `area: true`) shades a line chart; `fillOpacity`, `transparency`, or `opacity` sets fill opacity from 0 to 1.
- `tension: true` uses a curved line. `pointRadius`, `radius`, or `r` sets line-chart point size; `points: false` or `dots: false` hides visible points. Dense lines hide points by default, but still retain tooltips.
- `textColor` sets chart text color for bar and line charts.
- `trendline: true` (also `trending` or `trend`) adds a linear trend line. An object can set `stroke`, `strokeWidth`, `strokeDasharray`, `ci`, and `fill`.
- `showLabels`, `dataLabels`, `labelFilter`, `pointLabels`, or `labelsConfig` can show value labels. Use `true`, a list, or a comma-separated string to filter by category or series; `fontSize` sets label size.

##### Scatter Options

- Inline `series` data can use `[x, y]` pairs or `{x, y}` objects. `data` can also be an array of pairs/objects; table rows can be selected with `id`/file or supplied as tabular data.
- For table rows, `x` and `y` (or `xField` and `yField`) select columns. `fill` or `color` selects a color column; `text` or `label` selects a text-label column; `r`, `radius`, or `size` can select a radius column. `category` and `group` are alternatives for the grouping/color column.
- Numeric fill columns use a continuous color scale. Configure it with `colorScale`/`colorType`, `colorScheme`, `colorDomain`, or `colorLog`; categorical fills use the plugin palette. `r` or `radius` can also be a number for one point size. `stroke`, `strokeWidth`, `transparency`, `fontSize`, and `dy` tune point/label appearance.
- `labels`, `showLabels`, or `labelFilter` can show table text labels, all labels (`true`), none (`false`), or selected labels (array or comma-separated string). `trendline`/`trending` accepts the same options as line charts.

##### Pie, Radar, Polar Area, and Sankey

- `pie` and `doughnut`/`donut` render one slice per data point. `legend: false` hides the legend.
- `radar` and `polararea`/`polar_area` use `labels` as their axes/categories; `rMax` can set the radial maximum.
- Sankey `series` data accepts `[source, target, value]`, `[source, value, target]`, or objects with `from`/`source`, `to`/`target`, and `flow`/`value`. `labels` can declare nodes. `priority` controls vertical ordering within a layer; `colorFrom` and `colorTo` map node names to colors for nodes and links.

##### Chart DSL with an external CSV

This example uses the countries dataset from the [examples folder](https://github.com/3-ark/Insightpage-style/tree/main/examples/5-Data/datasets). Put the data file in your vault and adjust the path to match its location.

````markdown
```chart
type: scatter
data: 5-Data/datasets/countries.csv
fill: Density
xScale: log
yScale: log
x:
  label: "Land Area (km²)"
y:
  label: "Population"
trending: true
```
````

##### Line Chart

````markdown
```chart
type: line
title: Quarterly Performance
subtitle: 2025 - 2026 Metrics
caption: Source: Finance Department
fill: true
transparency: 0.3
showLabels: true
yLog: true
labels: [Q1, Q2, Q3, Q4]
markLines:
  - y: 1000
    label: Budget Limit
    color: "#ef4444"
    style: dashed
series:
  - title: Revenue
    data: [250, 600, 1200, 2400]
```
````

##### Bar Chart with Mark Lines and Data Labels

````markdown
```chart
type: bar
title: Monthly Sales
showLabels: true
markLine:
  y: 50
  label: Monthly Target
  color: "#10b981"
  style: dotted
labels: [Jan, Feb, Mar, Apr, May]
series:
  - title: Sales
    data: [35, 62, 48, 80, 55]
```
````

##### Scatter Chart DSL (`chart` with `type: scatter`)

````markdown
```chart
type: scatter
xTitle: "Height (cm)"
yTitle: "Weight (kg)"
trendline:
  stroke: "#3b82f6"
  strokeWidth: 2
  ci: true
markLines:
  - axis: x
    value: 175
    label: Average Height
    color: "#10b981"
    style: dashed
series:
  - title: Athletes
    data:
      - [160, 55]
      - [170, 68]
      - [180, 75]
      - [185, 82]
```
````

##### Sankey Diagram
````markdown
```chart
type: sankey
labels: [Solar, Wind, Grid, Homes, Industry]
series:
  - data:
      - [Solar, Grid, 40]
      - [Wind, Grid, 60]
      - [Grid, Homes, 50]
      - [Grid, Industry, 50]
```
````

#### JavaScript Observable Plot Codeblocks (`plot`, `observable`, `observableplot`)

Execute custom Observable Plot JavaScript code with full access to `Plot`, `d3`, `el`, `app`, and vault `fetch()`.

````markdown
```plot
const data = [
  { year: 2020, value: 10, category: "A" },
  { year: 2021, value: 25, category: "A" },
  { year: 2022, value: 18, category: "B" },
  { year: 2023, value: 30, category: "B" }
];

Plot.plot({
  color: { legend: true },
  marks: [
    Plot.lineY(data, { x: "year", y: "value", stroke: "category", marker: "circle" }),
    Plot.tip(data, Plot.pointerX({ x: "year", y: "value" }))
  ]
})
```
````

**Vault File Fetching in JavaScript Plots:**
You can load CSV, JSON, or text files directly from your Obsidian vault using `fetch()`:

````markdown
```plot
const response = await fetch("data/sales.csv");
const text = await response.text();
const data = d3.csvParse(text, d3.autoType);

return Plot.plot({
  marks: [
    Plot.barY(data, { x: "Month", y: "Revenue", fill: "Category" })
  ]
});
```
````

#### Using Markdown Tables as Chart Data

Use a table in the same note as the data source for either chart style. In a `chart` block, set `id` to the table's block ID. In a `plot` block, refer to the table by its generated identifier or add a `// table: #my-table-id` comment to select it explicitly:

````markdown
| Location | Density | Population | Land area (km2) |
| --- | --- | --- | --- |
| Monaco | 19428 | 38857 | 2 |
| Singapore | 8290 | 6110200 | 737 |
| Gibraltar (UK) | 5800 | 39329 | 6.8 |
| Vatican City | 2205 | 882 | 0.44 |
| Bahrain | 2034 | 1607049 | 790 |
| Maldives | 1759 | 527799 | 298 |
| Malta | 1686 | 539607 | 320 |
| Bangladesh | 1333 | 173562364 | 130170 |
^tablecountries

```plot

Plot.plot({
  title: "Population vs. Land Area from Note Table",
  width: 700,
  height: 380,
  grid: true,
  x: { type: "log", label: "Land Area (km²) →" },
  y: { type: "log", label: "↑ Population" },
  marks: [
    Plot.dot(tablecountries, {
      x: "Land area (km2)",
      y: "Population",
      fill: "Density",
      r: 6,
      tip: true
    }),
    Plot.text(tablecountries, {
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

---

### 3. Inline Popover Comments (`::cmt[]` / `::cmt{}`)

Add compact, non-intrusive popover comment callouts directly inside your text paragraphs.

<p align="center">
  <img src="assets/feature-comment-callout.png" alt="Inline Popover Comments Callout Preview" width="100%" />
</p>

#### Syntax

Use `::cmt[Comment text]` or `::cmt{Comment text}` anywhere in markdown text:

```markdown
This is a key insight ::cmt[💡 Remember to review this section before the presentation!] that needs attention.

You can also include emojis or markdown formatting: ::cmt[🚀 Important: Launch date scheduled for Q3.]
```

**Key Features:**
- Displays as a clean, styled emoji trigger button in screen view.
- Hover or click to toggle a popover containing the comment text.
- Clean print formatting so comments appear inline when exporting to PDF or printing.
- Supports nested brackets `::cmt[Note [version 2.0] updated]` and formatting.

---

### 4. Zoomable Timeline (`timeline`)

Render interactive, zoomable event timelines with category filters, ongoing event tracking, collection badges, and SVG export.

<p align="center">
  <img src="assets/feature-timeline.png" alt="Zoomable Interactive Timeline" width="100%" />
</p>

#### Syntax
Use code blocks tagged with `timeline`. Supports JSON, JavaScript object literal, or YAML format.

````markdown
```timeline
[
  {
    "title": "Project Kickoff",
    "start": "2023-01-15",
    "end": "2023-03-01",
    "category": "Planning",
    "collection": ["Spec Doc", "Budget"]
  },
  {
    "title": "Beta Testing",
    "start": "2023-03-15",
    "end": "2023-06-30",
    "category": "Development"
  },
  {
    "title": "Production Deployment",
    "start": "2023-07-01",
    "ongoing": true,
    "category": "Operations"
  }
]
```
````

**Key Features:**
- **Zoom & Pan:** Smooth mouse wheel zooming and click-and-drag panning.
- **Category Filter:** Radio button toggles to filter timeline views by category.
- **Ongoing Events:** Shows dynamic "Today" indicator line for active/ongoing events.
- **Collection Badges:** Expandable collection item badges with interactive tooltips.
- **Export & Copy:** Quick action buttons to copy timeline source data or download as SVG.

---

### 5. Leaflet Map Rendering (`map` / `leaflet`)

Embed interactive maps with markers, popups, lines, polygons, circles, and GeoJSON support using Leaflet.

<p align="center">
  <img src="assets/feature-map.png" alt="Leaflet Map with Markers and Overlays" width="100%" />
</p>

#### Syntax
Use code blocks tagged with `map` or `leaflet`.

````markdown
```map
center: [37.7749, -122.4194]
zoom: 12
height: 400px
markers:
  - lat: 37.7749
    lng: -122.4194
    title: "San Francisco"
    popup: "Welcome to San Francisco!"
    color: "#ef4444"
circles:
  - lat: 37.7749
    lng: -122.4194
    radius: 1000
    color: "#3b82f6"
    popup: "1km Radius Zone"
```
````

#### Advanced Map Features
- **Custom Tile Servers:** Specify custom tile URLs via `tileServer`.
- **Fit Bounds:** Automatically fit map view to all elements with `fitBounds: true`.
- **Polylines & Polygons:** Draw routes or areas with customizable line weights, colors, and fill opacities.
- **GeoJSON Layers:** Render complex GeoJSON objects or FeatureCollections.

````markdown
```map
fitBounds: true
lines:
  - points: [[37.7749, -122.4194], [37.8044, -122.2712]]
    color: "#10b981"
    weight: 4
    popup: "Bay Bridge Route"
polygons:
  - points: [[37.77, -122.42], [37.78, -122.45], [37.75, -122.44]]
    fillColor: "#8b5cf6"
    fillOpacity: 0.5
    popup: "Custom Area"
```
````

---

## Development & Testing

### Installation & Build

```bash
# Install dependencies
pnpm install

# Run unit tests
npx tsx --test tests/*.test.ts

# Check TypeScript source and tests with ESLint
pnpm lint

# Build production bundle
pnpm run build
```

---

## Credits & Acknowledgments

Special thanks to the authors and maintainers of the open-source projects and libraries that make **InsightPage Style** possible:

- **[obsidian-charts](https://github.com/phibr0/obsidian-charts)** by [phibr0](https://github.com/phibr0): Special thanks! Some code in the simple chart rendering part and settings page are adapted from here.
- **[Leaflet.js](https://leafletjs.com/)**: For interactive map rendering engine and map features (`map` / `leaflet` blocks).
- **[abcjs](https://www.abcjs.net/)**: For ABC sheet music notation rendering and interactive audio player (`abc` / `abcjs` blocks).
- **[Observable Plot](https://observablehq.com/@observablehq/plot)**: For expressive visual plot rendering (`plot`, `observable` blocks).
- **[D3.js](https://d3js.org/)**: For data transformations, scales, and visualization utilities.
- **[Vanilla Picker](https://github.com/SavenokMaxim/vanilla-picker)**: For color picker interface in settings tab.
- **[Svelte](https://svelte.dev/)**: For reactive modal and section UI components.

---

## License

AGPL-3.0 License.
