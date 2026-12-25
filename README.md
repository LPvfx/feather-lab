# Feather Lab

A bird you can groom with your finger. Every feather is separate, grown by code and simulated on the GPU.

**Live: https://feathers.thebigdayplan.com** (also https://feather-lab.laurie-priest.workers.dev)

![A starling on a branch, and its wing and breast feathers close up](docs/screenshot.jpg)

*Both images are rendered by the site's own WebGPU code.*

## In progress: one barn owl

The project is moving to a single, more realistic barn owl. The first stage is a [specimen sheet](https://feathers.thebigdayplan.com/feathers.html) of sixteen feather types at true relative size (`src/owl/catalogue.ts`, `src/shaders/plume.wgsl`). Each entry says which sizes were measured and which are estimated. The sheet needs WebGPU. The earlier four-bird version is at commit `a1e1657`.

The second stage is a [wing](https://feathers.thebigdayplan.com/wing): 10 primaries, 14 secondaries, the alula and every covert row on a three-bone rig, folding from one control. Each feather has its own height and roll at eight points along the shaft, so feathers can bend and can pass through each other. The page compares ways of stopping that (`src/owl/resolve.ts`), counted at 17 folds by `scripts/bake.ts`:

| Method | Crossing pairs, spread | half folded | folded | Stack volume, spread to folded |
|---|---|---|---|---|
| Nothing | 1,383 | 1,946 | 7,038 | 150 to 79 cm³ |
| Layers: offsets of one shared surface [1] | 222 | 266 | 501 | 120 to 52 cm³ |
| Push-out: bottom to top over a height field [14] | 0 | 0 | 0 | 215 to 291 cm³ |
| Contact: position based dynamics [15] | 165 | 462 | 1,808 | 139 to 67 cm³ |
| Combined: layers first, then contact | 0 | 2 | 0 | 132 to 78 cm³ |

About 7,400 pairs overlap when spread and 32,700 when folded. Push-out never crosses but swells the wing. Poses between the 17 folds are blended, and crossings in between are not counted. Bone lengths and most angles are estimates.

## Controls

| | Touch | Mouse |
|---|---|---|
| Stroke or groom | One finger | Left drag on the bird |
| Orbit | Two fingers | Right drag, or left drag off the bird |
| Zoom | Pinch | Wheel |
| Blow | Double tap | Double click |

The button at the bottom right opens species, stroke or groom, brush, wind, light, blow, sound, reset and share. A share link restores the species, the groom, the settings and the camera.

Address options: `?debug=1` shows frame rate, feather count and renderer. `?renderer=webgl2` forces the fallback. `?species=starling|owl|jay|macaw` and `?feathers=4000` set the start.

## Run it

```
npm install
npm run dev       # local server
npm run build     # type-check and build to dist/
npm test          # layering and skin tests
```

There are no runtime dependencies and no downloaded assets. Birds, branch, background and sound are all generated in code. The site is a static-assets Cloudflare Worker (`wrangler.jsonc`).

## How it works

**Skin.** The body, two folded wings and the tail are parametric surfaces, baked to 64 x 49 grids of position, normal and direction (`src/bird/shape.ts`).

**Placement.** About 2,600 body feathers grow in staggered rows, with size following the tract: small on the face, large on the flank. Wings carry lesser coverts, greater coverts, tertials, secondaries and primaries. The tail has twelve feathers (`src/bird/plumage.ts`).

**Layering.** Each feather lies on its own lofted surface whose height is a fixed slope times the distance from its root. Surfaces with different roots never meet, so resting feathers cannot cross. This is the constraint-surface idea of Weber and Gornowicz [1]. `npm test` samples every overlapping pair and fails on any crossing.

**Movement.** A compute shader steps every feather at 120 Hz: lift, sideways swing, tip lag, how far the vane has split, and growth. Forces are breeze, a gust front and the finger. Each feather is coupled to the two it rests on and the two that rest on it, and cannot sink below those beneath, so the coat settles in overlapping order.

**The vane.** Barbs are not geometry. The fragment shader works out which barb a pixel belongs to from the barb angle, using the relation between barb length, angle and vane width measured by Feo and Prum [2]. From that come barb-by-barb shading, loose hair-fine margins on body feathers, splits that open along barbs, and separate downy strands near the root. Detail fades with pixel size, so nothing pops as you zoom.

**Light.** Barbs scatter light like fibres. Iridescence is interference in a keratin film, evaluated at three wavelengths and shifting with view angle, following the structures described for starlings by Yu et al. [3] and the barbule approach of Huang et al. [4].

**Colour** comes from a pattern along each feather: base, middle, tip, bars, pencilling, fringes and spots (`src/bird/species.ts`).

**Speed.** The top layers are drawn first so hidden pixels are never shaded, shadows need no fragment work, and resolution eases in small steps when frames run late.

**WebGL2 fallback.** The same feather code is translated from WGSL to GLSL when the page loads. Feathers live in textures, and there are fewer of them.

### Checked against photographs

`scripts/plumage_stats.py` measures a crop of plumage: contrast at four scales, how streaky it is (0 blobs, 1 aligned lines), saturation and brightness. No photograph is used in the site.

| Breast crop | Streak | Saturation | Brightness |
|---|---|---|---|
| Starling, photograph [8] | 0.64 | 0.29 | 0.026 |
| Starling, first version | 0.35 | 0.46 | 0.142 |
| Starling, after rebuilding the feathers | 0.65 | 0.36 | 0.074 |
| Jay, photograph [9] | 0.51 | 0.26 | 0.122 |
| Jay, first version | 0.45 | 0.42 | 0.448 |
| Jay, after rebuilding the feathers | 0.62 | 0.41 | 0.285 |

The starling's streakiness now matches the photograph, though it is still brighter and a little more saturated. The jay is darker than it was, and still too bright and too saturated. Lighting differs between the photographs and the site, so brightness is only a rough guide.

### Tests

- `npm test`: no crossings, no skin folding back or turning inside out, shader and code agree on data layout
- `scripts/check.py [URL]`: touch, two-finger camera, species change, rotation, share link, fallback message, GPU loss, and flicker across nine consecutive 60 fps frames. It fails if the page silently uses the wrong renderer
- `scripts/groom_delay.py [URL]`: how many frames pass before feathers answer a grooming stroke
- `scripts/soak.py webgl2|webgpu [URL]`: ten minutes of use
- `scripts/cost.py [URL]`: relative drawing cost in software, for comparing versions only

## Limits

- Developed on a machine with no GPU. The only real-device frame rate so far is from an iPhone in Safari: 49 fps zoomed in, on an earlier version. **Later versions cost about a third as much to draw in software, but their frame rate on a phone has not been measured here.**
- Feathers cannot cross at rest. In motion, a strong ruffle can still push some through each other.
- Slow-motion footage was found but not measured, so the settling time is tuned by eye.
- Body and wing shapes are simplified. Wings stay folded, and the bird does not turn its head or blink.
- Iridescence uses a single film for each region and three wavelengths, not a full simulation of barbule structure.
- There is no motion blur.

## Sources

1. Weber A.J., Gornowicz G. (2009). [Collision-free construction of animated feathers using implicit constraint surfaces](https://dblp.org/rec/journals/tog/WeberG09). *ACM Transactions on Graphics* 28(2). Read in abstract and in the related patent text.
2. Feo T.J., Prum R.O. (2014). [Paper on vane asymmetry in parrot tail feathers](https://prumlab.yale.edu/sites/default/files/feo_prum_2014.pdf). Barb lengths and angles, and vane width = length x sin(angle).
3. Yu Y., Weidlich A., Walter B., d'Eon E. (2024). [Appearance modeling of iridescent feathers with diverse nanostructures](https://par.nsf.gov/servlets/purl/10592960). SIGGRAPH Asia.
4. Huang W. et al. (2022). [Rendering iridescent rock dove neck feathers](https://light.informatik.uni-bonn.de/?p=852). SIGGRAPH.
5. [A surface-based appearance model for pennaceous feathers](https://zaguan.unizar.es/record/145695/files/texto_completo.pdf) (University of Zaragoza, 2024). Representing barbs and barbules on a surface instead of as curves.
6. Baron J., Dhillon D.S., Patterson E. (2021). [Procedural shading for rendering the appearance of feathers](https://par.nsf.gov/servlets/purl/10410854). SIGGRAPH Posters.
7. Wetmore A. (1936). [The number of contour feathers in passeriform and related birds](https://sora.unm.edu/node/17064). *The Auk* 53(2).
8. Photograph, [Sturnus vulgaris, Toulouse](https://commons.wikimedia.org/wiki/File:Toulouse_-_Sturnus_vulgaris_-_2012-02-26_-_3.jpg), Wikimedia Commons. Reference only.
9. Photograph, [Garrulus glandarius](https://commons.wikimedia.org/wiki/File:Garrulus_glandarius_1_Luc_Viatour.jpg) by Luc Viatour, Wikimedia Commons. Reference only.
10. Photograph, [Ruffled nuthatch](https://commons.wikimedia.org/wiki/File:Ruffled_nuthatch_(26545310646).jpg), Wikimedia Commons. How plumage parts to show dark down. Reference only.

11. Bachmann T. et al. (2007). [Morphometric characterisation of wing feathers of the barn owl and the pigeon](https://doi.org/10.1186/1742-9994-4-23). *Frontiers in Zoology* 4:23. Feather length, vane areas and asymmetry, barb density, fringes.
12. Matloff L.Y. et al. (2020). [How flight feathers stick together to form a continuous morphing wing](https://doi.org/10.1126/science.aaz3358). *Science* 367. Feather angle follows wrist angle; for the wing, next. Read in abstract and summaries.
13. Photograph, ['Tutoke'](https://commons.wikimedia.org/wiki/File:%27Tutoke%27_-_geograph.org.uk_-_2532332.jpg), Wikimedia Commons. Barn owl proportions. Reference only.
14. Liu L. et al. (2015). [An efficient feathering system with collision control](https://diglib.eg.org/xmlui/handle/10.1111/cgf12766). *Computer Graphics Forum* 34. Growth order and height-field collision. Read in abstract.
15. Müller M. et al. (2007). Position based dynamics. *Journal of Visual Communication and Image Representation* 18(2). The general method behind the contact solver.
16. Photographs: [a barn owl primary, 158 mm](https://commons.wikimedia.org/wiki/File:Comparison_primary_secondary.jpg) and [a barn owl in flight](https://commons.wikimedia.org/wiki/File:Happy_the_Barn_Owl_on_flight_trials_(5658045444).jpg), Wikimedia Commons. Bars, white, grey tip and pale underside. Reference only.

## Licence

MIT
