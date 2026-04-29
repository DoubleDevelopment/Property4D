# CES NG GIS — Master Architecture Document

> **Version:** 1.0  
> **Last Updated:** April 2026  
> **Purpose:** Complete technical reference for setting up a new GIS project (e.g., Real Estate Globe)

---

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Folder Structure](#2-folder-structure)
3. [Core Services Architecture](#3-core-services-architecture)
4. [Map Rendering Pipeline](#4-map-rendering-pipeline)
5. [Data Flow and State Management](#5-data-flow-and-state-management)
6. [API Layer (CRUD Operations)](#6-api-layer-crud-operations)
7. [Styling and Theming System](#7-styling-and-theming-system)
8. [Real-Time Tile Invalidation](#8-real-time-tile-invalidation)
9. [Authentication and Session](#9-authentication-and-session)
10. [Setting Up a New Project](#10-setting-up-a-new-project)

---

## 1. System Overview

CES NG GIS is an Angular 17+ application that renders a 3D globe (similar to Google Earth) using:

- **MapLibre GL JS** — WebGL-based map rendering
- **Deck.gl** — High-performance geospatial visualization layers
- **MVT (Mapbox Vector Tiles)** — Efficient vector tile streaming
- **Angular Signals** — Reactive state management

### High-Level Architecture

```
FRONTEND (Angular)
├── SessionService         → Authentication, user session
├── GisClassesService      → Data orchestration, API calls
├── StylesService          → Feature styling, overrides
├── ThemeService           → Theme management
├── AppStateService        → UI state, modals, tools
└── MapViewportComponent   → MapLibre + Deck.gl rendering

BACKEND (GIS API - FastAPI)
├── /projects/*            → Project CRUD
├── /layers/*              → Layer metadata, data
├── /tiles/*               → MVT tile serving
├── /themes/*              → Theme CRUD
├── /edit/*                → Feature CRUD
├── /search                → Spatial search
├── /comments              → Feature comments
├── /attachments           → File attachments
└── /preferences           → User preferences

DATABASE (PostgreSQL + PostGIS)
├── Spatial tables         → Geometry data
├── Projects table         → Project metadata
├── Themes table           → Style definitions
└── Admin tables           → Users, permissions
```

---

## 2. Folder Structure

```
src/
├── app/
│   ├── gis/                          # GIS data services
│   │   ├── gis-classes.service.ts    # Main GIS data orchestrator
│   │   ├── tile-invalidation.service.ts  # WebSocket tile updates
│   │   ├── geolocation.service.ts    # Device GPS
│   │   └── undo-redo.service.ts      # Edit history
│   │
│   ├── map/                          # Map rendering
│   │   └── map-viewport/
│   │       ├── map-viewport.component.ts   # Main map component
│   │       ├── map-viewport.component.html
│   │       └── map-viewport.component.scss
│   │
│   ├── session/                      # Authentication
│   │   └── session.service.ts        # Login/logout, session state
│   │
│   ├── state/                        # App state management
│   │   └── app-state.service.ts      # UI state, active tools, modals
│   │
│   ├── styles/                       # Styling system
│   │   ├── styles.service.ts         # Style resolution, overrides
│   │   ├── theme.service.ts          # Theme CRUD, application
│   │   ├── preferences.service.ts    # User preferences
│   │   └── rule-expression.service.ts # Theme rule evaluation
│   │
│   ├── ui/                           # UI components
│   │   ├── user-panel/               # Left sidebar tools
│   │   ├── feature-sidebar/          # Feature details panel
│   │   ├── feature-edit-panel/       # Create/edit feature form
│   │   └── toast/                    # Notifications
│   │
│   └── workspace/                    # Main app shell
│
├── classes/                          # API client classes
│   ├── ClassesGIS.ts                 # GIS API wrapper
│   └── ClassesAuth.ts                # Auth API wrapper
│
├── styles/                           # Global SCSS
└── environments/                     # Environment configs
```

---

## 3. Core Services Architecture

### 3.1 GisClassesService

The **central orchestrator** for all GIS data operations.

**Key Signals:**
```typescript
// Data state
readonly projects = signal<GisProject[]>([]);
readonly layers = signal<GisLayer[]>([]);
readonly topographyLayers = signal<TopographyLayer[]>([]);
readonly selectedFeature = signal<SelectedFeature | null>(null);
readonly selectedProject = signal<GisProject | null>(null);

// Loading states
readonly loadingProjects = signal(false);
readonly loadingLayers = signal(false);
readonly bootstrapping = signal(false);

// Database context
readonly dbs = signal<GisDb[]>([]);
readonly currentDbGid = signal<string | null>(null);

// View state
readonly viewState = signal<ViewState>({ longitude: 0, latitude: 0, zoom: 2 });
readonly bounds = signal({ min_lat: -85, max_lat: 85, min_lng: -180, max_lng: 180 });

// Tile versioning (for cache busting)
readonly mvtSeq = signal(0);
```

**Key Methods:**
```typescript
// Bootstrap
async bootstrap(): Promise<void>           // Load all initial data
async loadProjects(force?: boolean)        // Fetch projects
async loadLayers(force?: boolean)          // Fetch layers
async loadTopographyLayers(force?: boolean)

// Layer visibility
async setLayerVisibility(layerId: string, visible: boolean)
async showAllLayers()
async hideAllLayers()

// Database switching
async setDb(db_gid: string)                // Switch database context

// Feature selection
setSelectedFeature(feature: SelectedFeature | null)
clearSelectedFeature()

// Tile URLs
layerTileUrlMultiProjects(layerId: string, projectIds: string[], rules?: any[]): string
layerTileUrlGlobal(layerId: string, rules?: any[]): string
```

### 3.2 StylesService

Manages feature styling, theme rules, and user overrides.

**Key Signals:**
```typescript
readonly qgisSymbology = signal<Map<string, QgisLayerSymbology>>(new Map());
readonly qgisOverrides = signal<Map<string, Map<string, FeatureStyle>>>(new Map());
readonly qgisOverridesSeq = signal(0);  // Triggers map re-render
readonly categoryPresets = signal<CategoryPreset[]>([]);
```

**Key Methods:**
```typescript
// Style resolution
resolveFeatureStyle(layerId: string, props: Record<string, any>): FeatureStyle
getQgisCategoryEntriesForLayer(layerId: string): CategoryEntry[]

// Style modification
updateQgisCategoryStyle(layerId: string, categoryValue: string, style: Partial<FeatureStyle>)
clearQgisCategoryOverride(layerId: string, categoryValue: string)

// Theme integration
applyThemeStyles(line: any[], polygon: any[], point: any[])
clearThemeStyles()
serializeOverridesByGeomType(): { line_styles, polygon_styles, point_styles }
```

### 3.3 ThemeService

Handles theme CRUD and application.

**Key Signals:**
```typescript
readonly themes = signal<GisTheme[]>([]);
readonly activeThemeGid = signal<string | null>(null);
readonly activeTheme = signal<GisTheme | null>(null);
readonly renderOrder = signal<string[]>([]);
readonly loading = signal(false);
readonly saving = signal(false);
```

**Key Methods:**
```typescript
async loadThemes(force?: boolean)
async applyTheme(theme_gid: string)
clearActiveTheme()
async createTheme(payload: CreateThemePayload)
async updateTheme(theme_gid: string, name: string, data: string)
async removeTheme(theme_gid: string)
```

### 3.4 AppStateService

Manages UI state, active tools, and modals.

**Key Signals:**
```typescript
readonly activeUserTool = signal<UserToolId | null>(null);
readonly activeMapTool = signal<MapToolId | null>(null);
readonly isStyleManagerOpen = signal(false);
readonly isFeatureEditOpen = signal(false);
readonly featureEditLayerId = signal<string | null>(null);
readonly featureEditGeom = signal<string | null>(null);
readonly featureEditPendingDraw = signal<'point' | 'line' | 'polygon' | null>(null);
```

---

## 4. Map Rendering Pipeline

### 4.1 MapViewportComponent

The main map component using MapLibre GL + Deck.gl overlay.

**Initialization Flow:**
```
1. ngAfterViewInit()
   └── Initialize MapLibre map
       └── Add Deck.gl overlay (MapboxOverlay)
           └── Register resize observer
               └── Start effects for reactive updates
```

**Layer Types:**
```typescript
// Base map tiles (raster)
TileLayer → CartoLight, CartoDBDark, OpenStreetMap, EsriImagery, GoogleSatellite

// Vector data layers (MVT)
MVTLayer → Design layers (cables, ducts, poles, etc.)
MVTLayer → Topography layers (boundaries, roads, etc.)

// GeoJSON overlays
GeoJsonLayer → Selected feature highlight
GeoJsonLayer → Draw mode preview
GeoJsonLayer → Edit mode vertices

// Labels
TextLayer → Feature labels
IconLayer → Point markers
```

**Reactive Update Flow:**
```
Signal changes (layers, styles, filters)
    │
    ▼
Angular effect() detects change
    │
    ▼
Build new Deck.gl layer array
    │
    ▼
deckOverlay.setProps({ layers })
    │
    ▼
Deck.gl diffs and re-renders only changed layers
```

### 4.2 MVT Tile Loading

```typescript
// Tile URL construction
const tileUrl = gis.layerTileUrlMultiProjects(
  layerId,
  Array.from(projectFilterIds),
  rules
);

// MVTLayer configuration
new MVTLayer({
  id: `mvt-${layerId}-${mvtSeq}-${layerSeq}`,
  data: tileUrl,
  minZoom: 0,
  maxZoom: 22,
  getFillColor: (f) => resolveColor(f, 'fill'),
  getLineColor: (f) => resolveColor(f, 'line'),
  getLineWidth: (f) => resolveWidth(f),
  pickable: true,
  onClick: (info) => handleFeatureClick(info),
  onHover: (info) => handleFeatureHover(info),
});
```

---

## 5. Data Flow and State Management

### 5.1 Bootstrap Sequence

```
User logs in
    │
    ▼
SessionService.session() emits
    │
    ▼
GisClassesService effect() triggers
    │
    ▼
bootstrap()
    ├── loadDbs()           → Fetch available databases
    ├── loadProjects()      → Fetch projects for current DB
    ├── loadLayers()        → Fetch layer metadata
    ├── loadTopographyLayers()
    ├── loadHeatmapLayers()
    ├── applyInitialVisibleLayers()  → Restore from localStorage
    └── ThemeService.loadThemes()    → Fetch themes
```

### 5.2 Layer Data Flow

```
Layer visibility toggled
    │
    ▼
setLayerVisibility(layerId, true)
    │
    ▼
layers signal updated
    │
    ▼
MapViewport effect() triggers
    │
    ▼
Build MVTLayer with tile URL
    │
    ▼
Deck.gl fetches tiles from API
    │
    ▼
Tiles rendered with styles from StylesService
```

### 5.3 Feature Selection Flow

```
User clicks feature on map
    │
    ▼
MVTLayer onClick callback
    │
    ▼
gis.setSelectedFeature({ layerId, featureGid, geometry, properties })
    │
    ▼
selectedFeature signal emits
    │
    ▼
FeatureSidebar component renders
    │
    ▼
Load attachments, comments, etc.
```

---

## 6. API Layer (CRUD Operations)

### 6.1 ClassesGIS.ts API Methods

All API calls go through the `GISService` class which handles:
- Session injection
- Database context (db_gid)
- Retry logic with exponential backoff
- Friendly error messages

**Projects:**
```typescript
createProject(project_name: string, description: string): Promise<any>
existingProjects(): Promise<any>                    // List projects
changeProject(project_gid: string): Promise<any>    // Activate project
changeProjectDescription(project_gid: string, description: string): Promise<any>
deleteProject(project_gid: string): Promise<any>
```

**Layers:**
```typescript
fetchAvailableLayers(): Promise<any>                // List layers
fetchTopographyLayers(): Promise<any>
fetchFields(layer_name: string): Promise<any>       // Layer schema
fetchFieldValues(layer_name: string, field: string): Promise<any>
fetchData(layer_name: string, bounds: object, rules: any[]): Promise<any>
fetchGlobalData(layer_name: string, bounds: object, rules: any[]): Promise<any>
fetchMultiProjectData(layer_name: string, project_list: string[], bounds: object, rules: any[]): Promise<any>
```

**Feature CRUD:**
```typescript
// Create
createFeature(layer: string, geom: string, attributes: Record<string, any>): Promise<any>

// Read
fetchEditingForm(layer: string): Promise<any>       // Get form schema

// Update
updateFeature(layer: string, global_id: string, attributes: Record<string, any>): Promise<any>
updateFeatureAttributes(layer: string, gid: string, attributes: Record<string, any>): Promise<any>
bulkUpdateFeatures(layer: string, items: Array<{ global_id: string; attributes: Record<string, any> }>): Promise<any>

// Delete
deleteFeature(layer: string, global_id: string): Promise<any>
bulkDeleteFeatures(layer: string, items: Array<{ global_id: string }>): Promise<any>
```

**Themes:**
```typescript
listThemes(): Promise<any>
fetchTheme(theme_gid: string): Promise<any>
createTheme(payload: { public: boolean; theme_name: string; line_styles: string; polygon_styles: string; point_styles: string }): Promise<any>
updateTheme(theme_gid: string, name: string, data: string, isPublic?: boolean): Promise<any>
removeTheme(theme_gid: string): Promise<any>
fetchThemeRenderOrder(theme_gid: string): Promise<any>
setThemeRenderOrder(theme_gid: string, render_order: string): Promise<any>
uploadThemeQgz(qgz_file: File, options?: { public?: boolean; theme_name?: string }): Promise<any>
```

**Attachments:**
```typescript
uploadAttachment(layer_name: string, gid: string, file: File | Blob): Promise<any>
listAttachments(layer: string, gid: string): Promise<any>
previewAttachment(attachment_id: string): Promise<string | null>
downloadAttachment(attachment_id: string, fallbackFilename?: string): Promise<void>
deleteAttachment(attachment_id: string): Promise<any>
```

**Comments:**
```typescript
addComment(payload: Record<string, any>): Promise<any>
fetchComments(payload: Record<string, any>): Promise<any>
deleteComment(comment_id: string): Promise<any>
```

**Search:**
```typescript
searchLayer(layer: string, field: string, value: string, projectIds?: string[]): Promise<any>
```

**Preferences:**
```typescript
fetchPreferences(): Promise<any>
updatePreferences(preference: string): Promise<any>
```

### 6.2 Tile URL Endpoints

```typescript
// Multi-project filtered tiles
GET /tiles/design/{layer_name}/multi/{z}/{x}/{y}
    ?session_gid={session_gid}
    &project_list={comma_separated_ids}
    &db_gid={db_gid}
    &rules={json_encoded_rules}

// Global (unfiltered) tiles
GET /tiles/design/{layer_name}/global/{z}/{x}/{y}
    ?session_gid={session_gid}
    &db_gid={db_gid}
    &rules={json_encoded_rules}

// Topography tiles
GET /tiles/topo/{layer_name}/{z}/{x}/{y}
    ?session_gid={session_gid}
```

---

## 7. Styling and Theming System

### 7.1 Style Resolution Priority

```
1. Theme rules (if active theme)
   └── Evaluate rule expressions against feature properties
       └── Return matched style

2. Local overrides (user customizations)
   └── Check qgisOverrides map
       └── Return override if exists

3. Base symbology (from QGIS XML)
   └── Check qgisSymbology map
       └── Return base style

4. Default fallback
   └── Return hardcoded default style
```

### 7.2 FeatureStyle Type

```typescript
type FeatureStyle = {
  type: 'line' | 'polygon' | 'point';
  label: string;
  color: string;           // Hex color
  opacity: number;         // 0-1
  weight: number;          // Line width in pixels
  outlineColor?: string;   // For polygons/points
  outlineOpacity?: number;
  outlineWidth?: number;
  size?: number;           // For points
};
```

### 7.3 Theme Rule Expressions

```
Supported operators:
- Equality:     "field" = 'value'
- IN clause:    field IN ('value1', 'value2')
- LIKE pattern: name like '%pattern%'
- NULL checks:  field IS NULL, field IS NOT NULL
- Compound:     "field1" = 'A' AND "field2" = 'B'
- Fallback:     ELSE or null (matches all)
```

### 7.4 Style Application Flow

```
Theme selected
    │
    ▼
ThemeService.applyTheme(theme_gid)
    │
    ▼
Fetch theme data from API
    │
    ▼
StylesService.applyThemeStyles(line, polygon, point)
    │
    ▼
Parse and normalize rules by layer
    │
    ▼
Store in themeRules signal
    │
    ▼
Bump qgisOverridesSeq
    │
    ▼
MapViewport effect() triggers
    │
    ▼
Rebuild layers with new styles
```

---

## 8. Real-Time Tile Invalidation

### 8.1 WebSocket Connection

```typescript
// Connect to tile changes WebSocket
ws://host/ws/tile-changes/{session_gid}

// Send viewport updates
{ type: 'viewport', bbox: [minLng, minLat, maxLng, maxLat] }

// Receive invalidations
{
  type: 'tile_invalidation',
  layer: 'design.cables',
  operation: 'UPDATE',
  bbox: [27.99, -26.01, 28.01, -25.99],
  version: 1709654400123,
  tiles: [{ z: 14, x: 9312, y: 9543 }, ...]
}
```

### 8.2 Invalidation Handling

```
WebSocket receives tile_invalidation
    │
    ▼
TileInvalidationService processes
    │
    ▼
Update version registry
    │
    ▼
Bump layer-specific mvtSeq
    │
    ▼
MVTLayer.reloadAll() or triggerRepaint()
    │
    ▼
Deck.gl re-fetches affected tiles
```

### 8.3 Offline Recovery

```
Client reconnects
    │
    ▼
GET /tile-invalidations?since={last_synced_at}&session_gid={session_gid}
    │
    ▼
Process missed invalidations
    │
    ▼
Update version registry
    │
    ▼
Re-fetch stale tiles
```

---

## 9. Authentication and Session

### 9.1 Session Flow

```
User enters credentials
    │
    ▼
SessionService.login(email, password)
    │
    ▼
Auth API returns session_gid
    │
    ▼
Store in cookies (session_gid, user_email)
    │
    ▼
SessionService.session signal emits
    │
    ▼
GisClassesService effect() triggers bootstrap
```

### 9.2 Session Signals

```typescript
readonly session = signal<SessionInfo | null>(null);
readonly loading = signal(false);
readonly error = signal<string | null>(null);

type SessionInfo = {
  session_gid: string;
  email: string;
  user_gid?: string;
  name?: string;
  role?: string;
};
```

---

## 10. Setting Up a New Project

### 10.1 Prerequisites

```bash
# Node.js 18+
node --version

# Angular CLI
npm install -g @angular/cli

# Clone the repository
git clone <repo-url>
cd CES_NG_GIS

# Install dependencies
npm install
```

### 10.2 Environment Configuration

Create `src/environments/environment.ts`:

```typescript
export const environment = {
  production: false,
  gisApiUrl: 'https://your-gis-api.com',
  authApiUrl: 'https://your-auth-api.com',
  imageApiUrl: 'https://your-file-storage-api.com/attachments'
};
```

### 10.3 Runtime Configuration

For dynamic API URLs, set in `index.html` or via server-side injection:

```html
<script>
  window.__GIS_API_URL__ = 'https://your-gis-api.com';
  window.__IMAGE_API_URL__ = 'https://your-file-storage-api.com/attachments';
</script>
```

### 10.4 Creating a New Layer Type

1. **Backend:** Add table to PostgreSQL with PostGIS geometry column
2. **Backend:** Register layer in GIS API layer registry
3. **Frontend:** Layer appears automatically via `fetchAvailableLayers()`
4. **Styling:** Add theme rules or use default styling

### 10.5 Adding a New UI Tool

```typescript
// 1. Add tool ID to AppStateService
export type UserToolId = 'projectManager' | 'layerManager' | 'yourNewTool';

// 2. Create component
@Component({
  selector: 'app-your-new-tool',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './your-new-tool.component.html',
  styleUrl: './your-new-tool.component.scss'
})
export class YourNewToolComponent {
  constructor(
    readonly gis: GisClassesService,
    readonly state: AppStateService
  ) {}
}

// 3. Add to UserPanelComponent template
@if (state.activeUserTool() === 'yourNewTool') {
  <app-your-new-tool />
}

// 4. Add button to rail
<button class="tool-btn" (click)="state.toggleUserTool('yourNewTool')">
  <span class="tool-icon">🔧</span>
</button>
```

### 10.6 Adding Feature CRUD

```typescript
// Create feature
const result = await gis.createFeature(
  'your_layer',
  'POINT(28.0 -26.0)',  // WKT geometry
  { name: 'New Feature', type: 'Type A' }
);

// Update feature
await gis.updateFeature(
  'your_layer',
  'feature-global-id',
  { name: 'Updated Name', status: 'Active' }
);

// Delete feature
await gis.deleteFeature('your_layer', 'feature-global-id');

// Refresh tiles after CRUD
gis.bumpLayerSeq('your_layer');
```

### 10.7 Development Commands

```bash
# Start dev server
npm start
# or
ng serve

# Build for production
npm run build
# or
ng build --configuration production

# Run tests
npm test

# Lint
npm run lint
```

---

## Appendix A: Key Dependencies

```json
{
  "@angular/core": "^17.x",
  "maplibre-gl": "^4.x",
  "@deck.gl/core": "^9.x",
  "@deck.gl/layers": "^9.x",
  "@deck.gl/geo-layers": "^9.x",
  "@deck.gl/mapbox": "^9.x",
  "@loaders.gl/core": "^4.x",
  "@loaders.gl/mvt": "^4.x",
  "axios": "^1.x",
  "supercluster": "^8.x"
}
```

---

## Appendix B: API Endpoint Reference

| Category | Method | Endpoint | Description |
|----------|--------|----------|-------------|
| Projects | POST | /projects | Create project |
| Projects | POST | /projects/list | List projects |
| Projects | POST | /projects/{id}/delete | Delete project |
| Layers | POST | /layers | List layers |
| Layers | POST | /layers/{name}/fields | Get layer fields |
| Layers | POST | /layers/{name}/data/multi-projects | Fetch layer data |
| Tiles | GET | /tiles/design/{layer}/multi/{z}/{x}/{y} | MVT tiles |
| Tiles | GET | /tiles/design/{layer}/global/{z}/{x}/{y} | Global MVT tiles |
| Edit | POST | /edit/create | Create feature |
| Edit | POST | /edit/update | Update feature |
| Edit | POST | /edit/delete | Delete feature |
| Edit | POST | /edit/editing-form | Get form schema |
| Themes | POST | /themes/list | List themes |
| Themes | POST | /themes/fetch | Get theme detail |
| Themes | POST | /themes/create | Create theme |
| Themes | POST | /themes/update | Update theme |
| Themes | POST | /themes/remove | Delete theme |
| Search | POST | /search | Search features |
| Attachments | POST | /upload-attachment | Upload file |
| Attachments | POST | /list-attachments | List files |
| Attachments | POST | /delete-attachment | Delete file |
| Comments | POST | /comments | Add comment |
| Comments | POST | /comments/list | List comments |
| Preferences | POST | /preferences/fetch | Get preferences |
| Preferences | POST | /preferences/update | Save preferences |

---

## Appendix C: Related Documentation

- [FRONTEND_MANUAL.md](./FRONTEND_MANUAL.md) — Real-time tile invalidation
- [THEME_SYSTEM.md](./THEME_SYSTEM.md) — Theme styling details
- [IMAGE_ATTACHMENT_SYSTEM.md](./IMAGE_ATTACHMENT_SYSTEM.md) — File attachments
- [PREFERENCES_SYSTEM_GUIDE.md](./PREFERENCES_SYSTEM_GUIDE.md) — User preferences
- [SECURITY_IMPLEMENTATION_BLUEPRINT.md](./SECURITY_IMPLEMENTATION_BLUEPRINT.md) — Security guide
