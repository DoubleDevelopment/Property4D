# Property4D — Project Roadmap & Objectives

> **Last Updated:** September 15, 2026  
> **Status:** In Development  
> **Vision:** A worldwide, living digital Earth where real estate is the anchor — and weather systems, satellite constellations, and geospatial intelligence orbit around it.

---

## 🎯 Core Vision

Property4D is building a **Google-Earth-style round globe** where every market we operate in shows up as a dot on the planet. Real estate is the core product — everything else (weather, satellite feeds, neighborhood intelligence) is a layer on top of the same Earth.

Users explore properties on a photorealistic globe, zoom into countries → provinces → cities → individual listings, and can jump from any listing in the `/properties` page directly into a cinematic **virtual view** on the globe. South Africa is the flagship market, with additional countries already registered and visible as "coming soon" dots.

### Guiding principles

1. **Real estate is the core** — every feature ties back to property discovery and investment.
2. **The globe is the home** — all views of the world go through the same round Earth projection (MapLibre globe). No flat fallback, no 2D list-only browsing.
3. **Every listing is a globe node** — listing cards expose a *View on Globe* action that cinematic-flies the camera to the property, pitched and framed for a virtual visit.
4. **Extensible layers** — the globe is architected so new data layers (weather, Starlink / satellite tracks, climate, crime, transit) can bolt on without disturbing the real-estate core.
5. **Worldwide, staged rollout** — countries live on a single `COUNTRIES` registry. Status flags (`live` / `coming-soon`) drive the visual treatment so we can expand markets without code rewrites.

---

## 🌍 Worldwide Market Model

The globe is driven by a single source of truth in `src/app/core/services/globe.service.ts`:

```ts
export const COUNTRIES: CountryData[] = [
  { code: 'ZA', name: 'South Africa',  ...  status: 'live' },
  { code: 'NA', name: 'Namibia',       ...  status: 'coming-soon' },
  { code: 'BW', name: 'Botswana',      ...  status: 'coming-soon' },
  // ... Mozambique, Kenya, UAE, UK, US
];
```

Each country renders as:
- **Gold pulsing dot + label** when `status: 'live'` (currently ZA)
- **Cool-blue dot + muted label** when `status: 'coming-soon'` (teaser for expansion)

Clicking a live dot triggers a `flyToCountry()` cinematic. Clicking a coming-soon dot gives a gentle regional zoom so users can see what's on the roadmap.

Adding a new market is a **one-line change** in the `COUNTRIES` array plus (optionally) a province/region GeoJSON file for detailed zoom.

---

## 🛰️ Future Orbital Layers (Beyond Real Estate)

Real estate is the core, but the globe is built to host other Earth-scale data streams as opt-in layers:

| Layer                | Status   | Purpose |
|----------------------|----------|---------|
| 🌤 **Weather systems** | Planned | Live cloud cover, storm paths, temperature heatmaps overlaid on properties (climate-aware investment). |
| 🛰 **Satellite tracks** | Planned | Starlink constellation + earth-observation satellite positions, visible from globe zoom. |
| 🌱 **Climate risk**    | Planned | Flood / wildfire / drought risk shaded on property polygons. |
| 🛣 **Transit & infra** | Planned | Road networks, Gautrain, airports — proximity influences listing value. |
| 🔒 **Safety layer**    | Planned | Crime heatmaps for the listing's suburb. |

These are purposely kept on a roadmap — **real estate is the ship, everything else is cargo.**

---

## ✅ September 2026 update

Shipped since the April roadmap (all local-first until the API exists):

- **Globe**: real 3D buildings (OpenFreeMap vector tiles, `fill-extrusion`, height-ramped gold) and a key-free dark vector basemap at street zoom — the CARTO raster watermark is gone.
- **Landing**: the Three.js planet is the hero with live market + listing pins; stats are computed from real data, not invented.
- **Feasibility Calculator** `/tools/feasibility` — SARS 2025/26 transfer duty, bond amortisation, vacancy, levies/rates/insurance, yields, cash-on-cash, hold-period projection. Prefills from any listing via `?price=`.
- **Property detail**: ZAR formatting fixed, view counter, "View on Globe", market context (median / range / per m² from our own listings), and an **In the area** report from OpenStreetMap — hospitals, police, schools, shopping, transport, parks, places to visit — with distances.
- **Viewing requests**: booking form on every listing.
- **Agent portal** `/agent` — listings table with views + viewing counts, status changes, edit/delete, viewing-request inbox (confirm / decline / complete), and a listing form with client-side-resized photo upload, coordinates, and features.
- **Auth wiring**: `authGuard` now actually guards `/dashboard` and `/agent`; `/auth/*` and `/dashboard/*` child routes are live; `/login` and `/register` redirect; buyer/agent role at registration. `environment.localAuth` keeps accounts in localStorage until the backend exists.

Still open: SAPS precinct crime data (needs a feed — the UI says so rather than guessing), real valuation data, a backend, mobile pass.

## 📄 Pages & Features Overview

### 1. PUBLIC PAGES

#### 1.1 Landing Page `/`
**Status:** ✅ Basic structure complete  
**Objectives:**
- [x] Hero section with Vanta.js animated background
- [x] Value proposition sections
- [x] Call-to-action buttons
- [ ] Interactive mini-globe preview (teaser)
- [ ] Featured properties carousel
- [ ] Neighborhood spotlight section
- [ ] Testimonials/social proof
- [ ] How it works animation

#### 1.2 Globe Explorer `/globe`
**Status:** ✅ Core Complete  
**Objectives:**
- [x] **Futuristic Loader** — Animated loading screen with progress
- [x] **Globe UI Overlay** — Header, search, filters, nav controls
- [x] **Province Quick Nav** — Jump to GP, WC, KZN, etc.
- [x] **3D Earth Globe** (MapLibre GL JS with globe projection)
  - [x] Globe projection (MapLibre v5)
  - [x] CARTO dark raster tiles + sky atmosphere
  - [x] Free-roam navigation (no bounds restriction)
  - [x] Smooth flyTo animations between zoom levels
- [x] **Worldwide Country Dots** (NEW — driven by `COUNTRIES` registry)
  - [x] Gold pulsing dots for live markets (ZA)
  - [x] Blue dots for coming-soon markets (NA, BW, MZ, KE, AE, GB, US)
  - [x] Labels color-matched to each market's status
  - [x] Click live dot → cinematic fly-in; click coming-soon → regional preview
- [x] **South Africa Provinces** (live flagship market)
  - [x] Province boundaries (9 provinces) from accurate GeoJSON
  - [x] Gold border + fill with hover effects
  - [x] Province labels at country zoom
  - [x] Click province → fly to province zoom
- [x] **Property Markers** (MapLibre layer-based, scales with zoom)
  - [x] Gold dots with outer glow, type-based color coding
  - [x] Price labels at closer zoom (R2.1M format)
  - [x] 28 properties across all 9 SA provinces
  - [x] Click to zoom to property location
- [x] **Virtual View entry point** — `/globe?focus=<propertyId>`
  - [x] Reads query param in `GlobeComponent.handleFocusQueryParam`
  - [x] Two-stage fly: country swoop (zoom 5) → street-level drop (zoom 16, pitched 65°)
  - [x] Focused-property glass banner pinned to top-center while viewing
- [ ] **3D Building Models** (Future Phase)
  - [ ] Auto-generated from photos (AI pipeline)
  - [ ] LOD (Level of Detail) system for performance
  - [ ] Pop-up animation when property selected
- [x] **Multi-Level Zoom States**
  - [x] Globe → SA dot → Country → Province → City zoom
  - [x] UI adapts to zoom level (breadcrumbs, hints, indicators)
  - [x] Back navigation between levels
- [ ] **Filters Panel**
  - [ ] Price range slider
  - [ ] Property type (residential, commercial, land, luxury)
  - [ ] Bedrooms/bathrooms
  - [ ] Area size
  - [ ] Status (available, pending, sold)
- [ ] **Neighborhood Stats Overlay**
  - [ ] Crime statistics
  - [ ] Schools nearby
  - [ ] Amenities (shops, hospitals, parks)
  - [ ] Average property values
  - [ ] Population density

#### 1.3 Properties List `/properties`
**Status:** ✅ Redesigned — globe-linked  
**Objectives:**
- [x] Modern card grid with image, type/status badges, feature chips
- [x] Hero stats strip (total listings, markets, average price)
- [x] Live search (title / city / province / country)
- [x] Type filter chips (All, Residential, Luxury, Commercial, Land)
- [x] Filtered result count + empty/no-match states
- [x] **"View on Globe"** CTA on every card — navigates to `/globe?focus=<id>` and triggers a cinematic two-stage fly-in (country swoop → street-level drop)
- [x] Card → `/properties/:id` details link
- [ ] Sort options (price, date, popularity)
- [ ] Saved searches / favorites
- [ ] Price range slider
- [ ] Map view toggle (alternative to grid)
- [ ] Save to watchlist functionality
- [ ] Compare properties feature
- [ ] Pagination/infinite scroll

#### 1.4 Property Detail `/properties/:id`
**Status:** 🔄 In Progress  
**Objectives:**
- [ ] **Hero Section**
  - [ ] Image gallery with lightbox
  - [ ] 360° photo viewer
  - [ ] Video tour embed
- [ ] **3D Building Viewer**
  - [ ] Interactive 3D model of the property
  - [ ] Rotate, zoom, pan controls
  - [ ] Floor plan overlay option
  - [ ] Measurement tools
- [ ] **Live Walkthrough**
  - [ ] Virtual tour integration (Matterport-style)
  - [ ] Room-by-room navigation
  - [ ] Hotspots with info popups
- [ ] **Property Information**
  - [ ] Price and payment calculator
  - [ ] Property features list
  - [ ] Timeline history (Kintsukuroi visualization)
  - [ ] Documents (title deed preview, etc.)
- [ ] **Neighborhood Context**
  - [ ] Mini-map showing location
  - [ ] Nearby amenities
  - [ ] Schools with ratings
  - [ ] Transport links
  - [ ] Walk score / drive score
- [ ] **Agent Contact**
  - [ ] Agent profile card
  - [ ] Inquiry form
  - [ ] Schedule viewing button
  - [ ] WhatsApp/call integration
- [ ] **Similar Properties**
  - [ ] AI-recommended listings
  - [ ] Same area alternatives

#### 1.5 About Page `/about`
**Status:** ✅ Basic structure complete  
**Objectives:**
- [x] Company story
- [x] Kintsukuroi philosophy
- [ ] Team section
- [ ] Technology showcase
- [ ] Press/media mentions

#### 1.6 How It Works `/how-it-works`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Step-by-step guide for buyers
- [ ] Step-by-step guide for sellers
- [ ] Interactive demo/tutorial
- [ ] FAQ section
- [ ] Video explainers

#### 1.7 Help Center `/help`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Searchable knowledge base
- [ ] **Contextual Help Popups** (site-wide)
  - [ ] First-time user onboarding tour
  - [ ] Feature discovery tooltips
  - [ ] Keyboard shortcuts guide
- [ ] Video tutorials library
- [ ] Contact support form
- [ ] Live chat integration

---

### 2. AUTHENTICATION PAGES

#### 2.1 Login `/auth/login`
**Status:** ✅ Basic structure complete  
**Objectives:**
- [x] Email/password login
- [ ] Social login (Google, Facebook)
- [ ] Remember me functionality
- [ ] Forgot password link
- [ ] 2FA support

#### 2.2 Register `/auth/register`
**Status:** ✅ Basic structure complete  
**Objectives:**
- [x] User registration form
- [ ] Email verification flow
- [ ] Terms acceptance
- [ ] Role selection (buyer, seller, agent)
- [ ] Profile setup wizard

#### 2.3 Forgot Password `/auth/forgot-password`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Email input form
- [ ] Reset link email
- [ ] New password form
- [ ] Success confirmation

---

### 3. USER DASHBOARD

#### 3.1 Dashboard Home `/dashboard`
**Status:** 🔄 Basic structure exists  
**Objectives:**
- [ ] Welcome message with user stats
- [ ] Recent activity feed
- [ ] Saved properties quick view
- [ ] Upcoming viewings calendar
- [ ] Notifications center
- [ ] Quick actions menu

#### 3.2 Watchlist `/dashboard/watchlist`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Saved properties list
- [ ] Price change alerts
- [ ] Status change notifications
- [ ] Remove/organize functionality
- [ ] Share watchlist feature

#### 3.3 My Inquiries `/dashboard/inquiries`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] List of sent inquiries
- [ ] Response status tracking
- [ ] Message thread view
- [ ] Schedule management

#### 3.4 Profile Settings `/dashboard/profile`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Personal information edit
- [ ] Password change
- [ ] Notification preferences
- [ ] Privacy settings
- [ ] Account deletion

---

### 4. AGENT MANAGEMENT PORTAL

#### 4.1 Agent Dashboard `/agent`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Performance overview (views, inquiries, sales)
- [ ] Active listings summary
- [ ] Recent inquiries queue
- [ ] Calendar/schedule view
- [ ] Commission tracker
- [ ] Analytics charts

#### 4.2 Listings Management `/agent/listings`
**Status:** 🔄 Service layer ready, UI pending  
**Objectives:**
- [x] **CRUD Operations** (Service layer: `PropertyService`)
  - [x] `createProperty()` — generates ID, timestamps, adds to store
  - [x] `updateProperty(id, updates)` — partial update with immutable mock data
  - [x] `deleteProperty(id)` — removes from store, clears selection if active
  - [x] `getProperties(filter)` — read with type/price/location/status/search filters
  - [x] `getPropertyById(id)` — single property fetch
  - [x] `searchProperties(term)` — title/city/province search
  - [ ] UI: Create new listing form
  - [ ] UI: Edit listing form
  - [ ] UI: Delete/archive confirmation dialog
  - [ ] UI: Duplicate listing
- [ ] **Listing Form**
  - [ ] Property details (address, price, type, etc.)
  - [ ] Photo upload (multiple, drag-drop, reorder)
  - [ ] Video upload
  - [ ] 360° photo upload
  - [ ] Document upload (title deed, plans, etc.)
  - [ ] GPS coordinates (map picker)
  - [ ] Features checklist
  - [ ] Description editor (rich text)
- [ ] **3D Model Generation**
  - [ ] Upload photos for AI processing
  - [ ] Preview generated 3D model
  - [ ] Manual adjustments/corrections
  - [ ] Approve and publish
- [ ] **Listing Status**
  - [ ] Draft / Published / Pending / Sold
  - [ ] Featured toggle
  - [ ] Visibility settings

#### 4.3 Inquiries Management `/agent/inquiries`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Inbox of all inquiries
- [ ] Filter by listing, status, date
- [ ] Quick reply templates
- [ ] Mark as read/unread
- [ ] Assign to team member
- [ ] Convert to viewing appointment

#### 4.4 Client Management `/agent/clients`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Client database
- [ ] Contact history
- [ ] Preferences tracking
- [ ] Notes and tags
- [ ] Follow-up reminders

#### 4.5 Analytics `/agent/analytics`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Listing performance metrics
- [ ] View counts over time
- [ ] Inquiry conversion rates
- [ ] Geographic interest heatmap
- [ ] Competitor analysis

---

### 5. ADMIN PORTAL

#### 5.1 Admin Dashboard `/admin`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Platform-wide statistics
- [ ] User growth charts
- [ ] Listing volume metrics
- [ ] Revenue tracking
- [ ] System health monitoring

#### 5.2 User Management `/admin/users`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] User list with search/filter
- [ ] Role management (buyer, seller, agent, admin)
- [ ] Account verification
- [ ] Suspend/ban functionality
- [ ] Impersonation for support

#### 5.3 Listings Moderation `/admin/listings`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Pending listings queue
- [ ] Approve/reject workflow
- [ ] Flag inappropriate content
- [ ] Featured listings management
- [ ] Bulk actions

#### 5.4 Geographic Data `/admin/geo`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Province/district polygon management
- [ ] Boundary updates
- [ ] Neighborhood data import
- [ ] Stats data sources configuration

#### 5.5 System Settings `/admin/settings`
**Status:** ❌ Not Started  
**Objectives:**
- [ ] Site configuration
- [ ] Email templates
- [ ] API keys management
- [ ] Feature flags
- [ ] Maintenance mode

---

## 🔧 Technical Features & Systems

### 6. 3D MODEL GENERATION PIPELINE

**Status:** ❌ Not Started  
**Objectives:**
- [ ] **Photo Upload System**
  - [ ] Multi-angle photo requirements guide
  - [ ] Quality validation (resolution, lighting)
  - [ ] Automatic categorization (front, back, interior, etc.)
- [ ] **AI Processing Pipeline**
  - [ ] Integration with photogrammetry service (e.g., Meshroom, RealityCapture API)
  - [ ] Or custom ML model for building reconstruction
  - [ ] Texture mapping from photos
  - [ ] Optimization for web (polygon reduction)
- [ ] **3D Model Storage**
  - [ ] GLB/GLTF format storage
  - [ ] CDN delivery
  - [ ] Multiple LOD versions
- [ ] **Manual Editing Tools**
  - [ ] Basic 3D editor for corrections
  - [ ] Texture replacement
  - [ ] Scale adjustment

### 7. LIVE WALKTHROUGH SYSTEM

**Status:** ❌ Not Started  
**Objectives:**
- [ ] **Virtual Tour Creation**
  - [ ] 360° photo stitching
  - [ ] Hotspot placement tool
  - [ ] Room labeling
  - [ ] Navigation path definition
- [ ] **Viewer Component**
  - [ ] Smooth transitions between rooms
  - [ ] Info popups on hotspots
  - [ ] Floor plan mini-map
  - [ ] VR mode support (optional)
- [ ] **Live Viewing Sessions**
  - [ ] Agent-guided virtual tours
  - [ ] Video call integration
  - [ ] Screen sharing
  - [ ] Real-time annotations

### 8. NEIGHBORHOOD INTELLIGENCE

**Status:** ❌ Not Started  
**Objectives:**
- [ ] **Data Sources Integration**
  - [ ] Crime statistics API
  - [ ] School ratings data
  - [ ] Census/population data
  - [ ] Points of interest (OSM)
  - [ ] Property value trends
- [ ] **Visualization**
  - [ ] Heatmaps on globe
  - [ ] Stat cards overlay
  - [ ] Comparison tools
  - [ ] Historical trends charts

### 9. HELP & ONBOARDING SYSTEM

**Status:** ❌ Not Started  
**Objectives:**
- [ ] **First-Time User Tour**
  - [ ] Welcome modal
  - [ ] Step-by-step feature highlights
  - [ ] Skip/resume functionality
  - [ ] Progress tracking
- [ ] **Contextual Tooltips**
  - [ ] Hover hints on complex features
  - [ ] "What's this?" help icons
  - [ ] Keyboard shortcut hints
- [ ] **In-App Manual**
  - [ ] Searchable documentation
  - [ ] Video tutorials
  - [ ] Interactive demos
- [ ] **Smart Suggestions**
  - [ ] Feature discovery prompts
  - [ ] Usage tips based on behavior
  - [ ] "Did you know?" notifications

---

## 🗺️ Geographic Focus: South Africa First

> **Strategy:** Build the core experience for South Africa with full province/district coverage, then expand to other countries later. This allows us to perfect the UX before scaling.

### Province Polygons (9)
1. **Gauteng** — Economic hub, highest property density
2. **Western Cape** — Cape Town, tourism hotspot
3. **KwaZulu-Natal** — Durban, coastal properties
4. **Eastern Cape** — Port Elizabeth, emerging market
5. **Free State** — Bloemfontein, affordable housing
6. **Mpumalanga** — Kruger area, tourism/lodges
7. **Limpopo** — Northern region, development potential
8. **North West** — Sun City area, mixed use
9. **Northern Cape** — Largest province, sparse but unique

### District Municipalities
- 44 district municipalities
- 8 metropolitan municipalities (Joburg, Cape Town, Durban, Pretoria, etc.)
- Polygon data from official sources (Stats SA, Municipal Demarcation Board)

### Major Metro Focus (Phase 1)
1. **Johannesburg** — Sandton, Rosebank, Soweto, Midrand
2. **Cape Town** — CBD, Camps Bay, Stellenbosch, Somerset West
3. **Durban** — Umhlanga, Ballito, Hillcrest
4. **Pretoria** — Centurion, Menlyn, Hatfield

### Data Requirements
- [x] GeoJSON files for all boundaries (provinces, districts, suburbs)
  - [x] `sa-provinces.geojson` — 9 province polygons with accurate boundaries
  - [x] Province properties: name, code, capital, population
- [ ] Population data per area
- [ ] Average property prices per area
- [ ] Crime statistics per area (SAPS data)
- [ ] School locations and ratings
- [ ] Amenity data (hospitals, malls, parks)
- [ ] Transport routes (Gautrain, major highways)

### Future Expansion (Post-Launch)
- Namibia, Botswana, Zimbabwe (SADC region)
- Rest of Africa
- Global coverage

---

## 📊 Database Entities

### Core Entities
- **User** (id, email, role, profile, preferences)
- **Property** (id, title, price, location, type, status, agent_id, 3d_model_url, etc.)
- **PropertyImage** (id, property_id, url, type, order)
- **Property3DModel** (id, property_id, glb_url, lod_versions, status)
- **VirtualTour** (id, property_id, hotspots, navigation_path)
- **Agent** (id, user_id, agency, license, commission_rate)
- **Inquiry** (id, property_id, user_id, agent_id, message, status)
- **Viewing** (id, property_id, user_id, agent_id, datetime, status)
- **Watchlist** (id, user_id, property_id, alerts)
- **GeoRegion** (id, name, type, parent_id, polygon, stats)
- **NeighborhoodStats** (id, region_id, crime_index, avg_price, schools, amenities)

---

## 🚀 Development Phases

### Phase 1: Foundation (Current)
- [x] Project setup and architecture
- [x] Basic routing and layout
- [x] Theme system (light/dark)
- [x] Landing page
- [x] Authentication pages (basic)
- [ ] Properties list page
- [ ] Property detail page (basic)

### Phase 2: Globe & 3D (Mostly Complete)
- [x] 3D globe implementation (MapLibre globe projection, free roam)
- [x] South Africa polygons (accurate GeoJSON, hover effects)
- [x] Property markers on globe (layer-based, zoom-scaling, 28 properties)
- [x] Globe navigation (multi-level zoom, breadcrumbs, province quick nav)
- [ ] 3D building models (placeholder — future AI pipeline)
- [ ] Globe filters panel (UI pending)

### Phase 3: Agent Portal
- [ ] Agent dashboard
- [x] Listing CRUD operations (service layer complete)
- [ ] Photo/document upload
- [ ] Inquiry management
- [ ] Basic analytics

### Phase 4: 3D Models & Tours
- [ ] Photo-to-3D pipeline integration
- [ ] 3D model viewer component
- [ ] Virtual tour creator
- [ ] Live walkthrough viewer

### Phase 5: Intelligence & Polish
- [ ] Neighborhood stats integration
- [ ] Help system and onboarding
- [ ] Advanced search and filters
- [ ] Performance optimization
- [ ] Mobile responsiveness

### Phase 6: Launch Prep
- [ ] Security audit
- [ ] Load testing
- [ ] Documentation
- [ ] Beta testing
- [ ] Marketing site

---

## 📝 Notes & Decisions

### Technology Stack
- **Frontend:** Angular 18, Three.js, Deck.gl, MapLibre GL JS
- **Styling:** SCSS with CSS variables for theming
- **3D:** Three.js for globe and building rendering
- **Maps:** MapLibre GL JS for 2D fallback
- **Backend:** TBD (Node.js/NestJS recommended)
- **Database:** TBD (PostgreSQL with PostGIS for geo)
- **3D Processing:** TBD (Meshroom, RealityCapture, or custom)
- **Hosting:** Render (current), may need GPU instances for 3D processing

### Property Dummy Data
- **28 properties** across all 9 South African provinces
- **Real addresses & coordinates:** Sandton Skye, Camps Bay, Umhlanga Pearls, etc.
- **Property types:** residential, luxury, commercial, land
- **Price range:** R2.1M — R95M
- **Stored in:** `PropertyService` (`MOCK_PROPERTIES` array)
- **Images:** Unsplash placeholder URLs where applicable

### PropertyService API
```typescript
// READ
getProperties(filter?: PropertyFilter): Observable<Property[]>
getPropertyById(id: string): Observable<Property>
searchProperties(term: string): Observable<Property[]>

// WRITE
createProperty(data: Omit<Property, 'id' | 'createdAt' | 'updatedAt'>): Observable<Property>
updateProperty(id: string, updates: Partial<Property>): Observable<Property>
deleteProperty(id: string): Observable<void>

// Signals (reactive)
properties$: readonly Signal<Property[]>
selectedProperty$: readonly Signal<Property | null>
isLoading$: readonly Signal<boolean>
```
- **Dev mode:** All operations use in-memory `MOCK_PROPERTIES` with simulated delays (300-500ms)
- **Production:** Switches to HTTP calls against `${apiUrl}/properties`

### GlobeService Architecture
```
MapLibre GL JS v5 (globe projection)
├── CARTO dark raster tiles (basemap)
├── Sky atmosphere layer
├── South Africa dot (clickable, glow animation)
├── Province polygons (GeoJSON source)
│   ├── Fill layer (hover state)
│   ├── Border layer (gold outline)
│   └── Label layer (province names)
└── Property markers (GeoJSON source)
    ├── Glow layer (blurred circle)
    ├── Dot layer (type-colored circle)
    └── Label layer (price text)
```
- **Zoom levels:** `globe` (<4) → `country` (4-7) → `province` (7-11) → `city` (11+)
- **UI adapts:** Search/filters appear at country+, province nav at country/province, breadcrumbs always

### Design Principles
- **Kintsukuroi Philosophy:** Every change adds value, history is visible
- **Luxury & Calm:** Slow transitions, editorial quality, gold accents
- **4D Thinking:** Space, Time, Value, Experience

---

*This document will be updated as the project evolves. Each completed item should be checked off and dated.*
