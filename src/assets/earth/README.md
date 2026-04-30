# Earth Textures (CC BY / Public Domain)

The `<app-globe-3d>` component looks for texture maps in this folder. If
they are missing, the globe falls back to a procedural blue sphere so the
UI still works.

## Required / recommended files

| File                    | Role              | Required | Notes                                |
|-------------------------|-------------------|----------|--------------------------------------|
| `earth_day.jpg`         | Daytime colour    | Strongly recommended | The primary look of the planet |
| `earth_clouds.jpg`      | Cloud layer       | Optional | Drifts slightly faster than the surface |
| `earth_normal.jpg`      | Surface normals   | Optional | Adds relief / shading to terrain   |
| `earth_specular.jpg`    | Specular mask     | Optional | Oceans get specular highlights     |
| `earth_night.jpg`       | City-lights map   | Reserved for future night-side support |

## Recommended free source

[Solar System Scope — Free Textures](https://www.solarsystemscope.com/textures/)
(Licensed CC BY 4.0 — just credit them in the footer.)

Grab:

- `2k_earth_daymap.jpg`       → rename to `earth_day.jpg`
- `2k_earth_clouds.jpg`       → rename to `earth_clouds.jpg`
- `2k_earth_normal_map.tif`   → convert + rename to `earth_normal.jpg`
- `2k_earth_specular_map.tif` → convert + rename to `earth_specular.jpg`
- `2k_earth_nightmap.jpg`     → rename to `earth_night.jpg` (for later)

Place them in this folder. No code change required — the component picks
them up on next reload.

For higher quality, use the 8k versions (larger bundle, still free).

## NASA alternatives

- [NASA Visible Earth — Blue Marble](https://visibleearth.nasa.gov/collection/1484/blue-marble) (Public Domain)
- [NASA Black Marble](https://blackmarble.gsfc.nasa.gov/) (Public Domain) for night-side city lights

Both are public domain and can be used without attribution.
