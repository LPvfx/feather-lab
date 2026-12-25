# Feather Lab: a barn owl

One barn owl, built feather by feather in code and drawn on the GPU. It starts in its bind pose and moves into each pose the way a bird would.

**Live: https://feathers.thebigdayplan.com**

![A barn owl with a white heart-shaped face standing on a post](public/social.jpg)

*Rendered by the site's own WebGPU code.*

About 4,200 separate feathers of nineteen kinds: flight feathers, coverts, scapulars, tail, breast, crown, ruff, facial disc and legs. Two more pages show the parts on their own: [the wing](https://feathers.thebigdayplan.com/wing) and [the feather types](https://feathers.thebigdayplan.com/feathers), both WebGPU only.

## Controls

One finger or a drag turns the view. Two fingers or the wheel zoom and move. A double tap goes back to the start. Arrow keys and + and - also work.

The buttons choose a pose: bind, perch, ruffle, stretch, mantle or spread. The slider above them is the move from bind into that pose, and can be dragged by hand. The button at the top right shows the layers under the feathers and compares methods.

Address options: `?debug=1` shows frame rate, feather count and renderer. `?webgl2=1` forces the fallback. `?pose=spread`, `?t=0.5`, `?view=skin`, `?method=none` and `?skin=linear` set the start.

## Run it

```
npm install
npm run dev       # local server
npm run build     # type-check and build to dist/
npm test          # geometry and movement tests
```

There are no runtime dependencies and no downloaded assets. The site is a static-assets Cloudflare Worker (`wrangler.jsonc`).

## How it works

**A different surface for each job.** Nothing below is drawn except the last.

| Layer | What it is for | Where |
|---|---|---|
| Volumes | Trunk, thighs and skull as one smooth distance field. Thigh and belly are joined with a rounded minimum, so there is no crease to hide | `src/owl/anatomy.ts` |
| Skin | One clean quad mesh, laid on the volumes. It moves with the bones and keeps its volume. Used for binding only | `src/owl/body.ts` |
| Groom surface | The posed skin, smoothed. Feathers take their spacing, direction and the way they face from this, so they drape over a join | `src/owl/body.ts` |
| Wing space | The wing laid flat, where the order of overlapping feathers is solved, then bent onto the bird | `src/owl/resolve.ts`, `src/owl/coat.ts` |
| Face space | A dish round each eye with a ridge between, carried by the skull | `src/owl/coat.ts` |
| Feathers | Each rooted in one of the spaces above | `src/owl/coat.ts` |

**One rule for order.** Overlapping feathers are sorted out in a simple flat or shell space, then that whole space is bent onto the bird. A smooth bend cannot make two separate sheets pass through each other, so the order survives any pose. The body's shells are after Weber and Gornowicz [1].

**Joins.** Feathers over the shoulder and in the armpit are rooted on the trunk with their tips riding on the wing, so they follow both. Leg feathers start on the joined surface of belly and thigh.

**Bind pose and movement.** The bind pose is relaxed and in the middle of every joint's range: wings out and about 25 degrees down, elbow and wrist softly bent, trunk and head level. It sits exactly on one of the 17 folds the wing is solved at. Each pose is a set of keys for each joint, timed separately (`src/owl/motion.ts`): to fold away, elbow and wrist close while the wing is still held off the body, the shoulder lays it on the flank, and a shuffle seats it. Feather angles follow the fold in a straight line [4]. The timing is set by eye, not measured from footage.

**The vane.** Barbs are not geometry. The fragment shader works out which barb each pixel belongs to, and from that draws shading, loose fringes, splits, down, bars and pencilling (`src/shaders/plume.wgsl`). Sizes come from measurements of barn owl feathers where they exist [3], and `src/owl/catalogue.ts` says which are measured and which are estimated.

**Light.** One sheet holds two depth pictures, from the sun and from straight above. The second gives each point the share of sky it can see, which shades the armpits and under the tail. Soft plumage is lit by the groom surface, not by each feather.

**Fallback.** Without WebGPU the page uses WebGL2. The colouring code is the same source, translated to GLSL when the page loads.

## Methods compared

### Keeping wing feathers apart

Pairs of feathers that cross, counted on the triangles as drawn on the owl (`scripts/drawn.ts`):

| Method | Spread | At the bind fold | Folded | Stack volume, spread to folded |
|---|---|---|---|---|
| Nothing | 1,404 | 1,919 | 7,449 | 181 to 121 cm³ |
| Layers: offsets of one shared surface [1] | 266 | 288 | 569 | 146 to 100 cm³ |
| Push-out: bottom to top over a height field [6] | 0 | 0 | 3 | 292 to 421 cm³ |
| Contact: position based dynamics [7] | 159 | 283 | 2,554 | 166 to 104 cm³ |
| Combined: layers first, then contact | 3 | 1 | 8 | 160 to 121 cm³ |

About 7,700 pairs overlap when spread and 33,400 when folded. Push-out crosses least but swells the folded wing to about 3.5 times the volume of the combined method, which is the default. Its worst fold of the 17 has 8 crossings. Poses between folds are blended, and crossings there are not counted.

### Keeping the neck full as the head turns

| Method | Neck volume, head at 90° | at 135° |
|---|---|---|
| Plain blend | 75% | 58% |
| Dual quaternion [9] | 100% | 100% |
| Volume kept: plain blend, then each slice widened to its resting volume | 100% | 100% |

## Tests

- `npm test`: crossings as drawn, the figures quoted on the page, neck volume, feather count and stretch, that every move starts from the bind pose and no joint jumps, and that the skin has no folds
- `scripts/check.py [URL]`: taps, touch, pinch, rotation, the timeline, a full move through bind, fallback, error message and flicker. It fails if the page silently uses the wrong renderer
- `scripts/slider.py [URL]`: the wing page's slider under a real finger
- `scripts/soak.py [URL] [minutes]`: long use on the WebGL2 path

## Limits

- Built on a machine with no GPU. **The frame rate of this version on a phone has not been measured.**
- Crossings are counted within each wing. Wing against body, body feathers against each other, and the face are not counted.
- Bone lengths, body proportions, feather angles and the timing of every move are estimates.
- The middle of the face is drawn as felt on the mesh, with separate feathers only round the rim and the bill.
- Next to photographs, the upper wing is still plainer and its small coverts too regular.
- The underside of the wing has no coverts of its own.
- Feathers do not react to wind or touch, and there is no motion blur.

## Sources

1. Weber A.J., Gornowicz G. (2009). [Collision-free construction of animated feathers using implicit constraint surfaces](https://dblp.org/rec/journals/tog/WeberG09). *ACM Transactions on Graphics* 28(2). Read in abstract and in the related patent text.
2. [A surface-based appearance model for pennaceous feathers](https://zaguan.unizar.es/record/145695/files/texto_completo.pdf) (University of Zaragoza, 2024). Representing barbs and barbules on a surface instead of as curves.
3. Bachmann T. et al. (2007). [Morphometric characterisation of wing feathers of the barn owl and the pigeon](https://doi.org/10.1186/1742-9994-4-23). *Frontiers in Zoology* 4:23. Feather length, vane areas and asymmetry, barb density, fringes.
4. Matloff L.Y. et al. (2020). [How flight feathers stick together to form a continuous morphing wing](https://doi.org/10.1126/science.aaz3358). *Science* 367. Feather angle follows wrist angle. Read in abstract and summaries.
5. Photograph, ['Tutoke'](https://commons.wikimedia.org/wiki/File:%27Tutoke%27_-_geograph.org.uk_-_2532332.jpg), Wikimedia Commons. Barn owl proportions. Reference only.
6. Liu L. et al. (2015). [An efficient feathering system with collision control](https://diglib.eg.org/xmlui/handle/10.1111/cgf12766). *Computer Graphics Forum* 34. Growth order and height-field collision. Read in abstract.
7. Müller M. et al. (2007). Position based dynamics. *Journal of Visual Communication and Image Representation* 18(2). The general method behind the contact solver.
8. Photographs: [a barn owl primary, 158 mm](https://commons.wikimedia.org/wiki/File:Comparison_primary_secondary.jpg) and [a barn owl in flight](https://commons.wikimedia.org/wiki/File:Happy_the_Barn_Owl_on_flight_trials_(5658045444).jpg), Wikimedia Commons. Bars, white, grey tip and pale underside. Reference only.
9. Kavan L. et al. (2008). Geometric skinning with approximate dual quaternion blending. *ACM Transactions on Graphics* 27(4). For two bones sharing a pivot it reduces to one blended rotation, which is what is used here.

## Licence

MIT
