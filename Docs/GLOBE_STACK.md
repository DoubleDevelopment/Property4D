# Property4D — Globe Stack

> How the globe view is put together, and where to look when changing it.
> Companion to `PROJECT_ROADMAP.md`.

## Two globes, one screen

The `/globe` route layers two renderers:

| Layer | Component | Library | Job |
|---|---|---|---|
| Planet | `shared/globe-3d/globe-3d.component.ts` | Three.js + OrbitControls | The photoreal sphere at far zoom — day texture, clouds, normals, specular. Falls back to a procedural blue sphere if textures are missing (see `src/assets/earth/README.md`). |
| Map | `features/globe/globe.component.ts` | MapLibre GL v5 (globe projection) | Everything with real coordinates — country dots, province polygons, property markers, fly-to cinematics. Deck.gl is available for heavier data layers later. |

The Three.js globe is the establishing shot; MapLibre takes over as the user zooms in. Both read from the same services so a marker means the same thing on either.

## Where the data lives

- `core/services/globe.service.ts` — the `COUNTRIES` registry (one entry per market, `live` / `coming-soon`), `SA_PROVINCES`, zoom-level state, fly-to helpers, and the drawing/measurement signals.
- `core/services/property.service.ts` — `MOCK_PROPERTIES` (28 SA listings) and the CRUD service layer. This is the seam for a real backend: swap the mock store for HTTP calls against `environment.apiUrl` and nothing above it needs to change.
- `core/utils/geo.utils.ts` — polygon area / perimeter / formatting used by the property-creation modal.
- `src/assets/geo/sa-provinces.geojson` — the nine province boundaries.

## Adding a market

One line in `COUNTRIES`, plus optionally a GeoJSON for regional zoom. Status drives the visual treatment automatically (gold pulsing dot for `live`, cool blue for `coming-soon`).

## Deep-linking into the globe

`/globe?focus=<propertyId>` runs the two-stage cinematic (country swoop at zoom 5, then a pitched street-level drop at zoom 16). Every card on `/properties` links here via its *View on Globe* action.

## Textures

Earth textures are not committed (size). Drop the files listed in `src/assets/earth/README.md` into that folder; the component detects them on reload. Solar System Scope (CC BY 4.0) or NASA Blue/Black Marble (public domain) are the recommended sources.

## Things not built yet

No backend exists in this repo. `environment.ts` points at `http://localhost:3000/api` for auth, but login/register will fail until something serves it. Everything else runs on mock data. See the roadmap for the rest.
