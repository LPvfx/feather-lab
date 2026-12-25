# Feather Lab: a barn owl

One barn owl, built feather by feather in code and drawn on the GPU. Turn it and the head keeps watching you.

**Live: https://feathers.thebigdayplan.com**

![A barn owl with a white heart-shaped face standing on a post](public/social.jpg)

*Rendered by the site's own WebGPU code.*

About 3,600 separate feathers of nineteen kinds: flight feathers, coverts, scapulars, tail, breast, crown, ruff, facial disc and legs. Two more pages show the parts on their own: [the wing](https://feathers.thebigdayplan.com/wing) and [the feather types](https://feathers.thebigdayplan.com/feathers), both WebGPU only.

## Controls

One finger or a drag turns the view. Two fingers or the wheel zoom and move. A double tap goes back to the start. Arrow keys and + and - also work.

The buttons choose a pose: perched, ruffled, half open, spread, or the bind pose the rig starts from. The button on the right compares methods.

Address options: `?debug=1` shows frame rate, feather count and renderer. `?webgl2=1` forces the fallback. `?pose=spread`, `?method=none` and `?skin=linear` set the start.

## Run it

```
npm install
npm run dev       # local server
npm run build     # type-check and build to dist/
npm test          # geometry tests
```

There are no runtime dependencies and no downloaded assets. The site is a static-assets Cloudflare Worker (`wrangler.jsonc`).

## How it works

**One rule for order.** Overlapping feathers are sorted out in a simple flat or shell space, then that whole space is bent onto the bird. A smooth bend cannot make two separate sheets pass through each other, so the order survives any pose.

**Wing.** Ten primaries, fourteen secondaries, the alula, every covert row and the scapulars sit on three bones (`src/owl/wing.ts`). Each feather angle follows the fold in a straight line [4]. The wing is solved flat, with height and roll at eight points along each feather, at 17 folds, in a worker (`src/owl/resolve.ts`). The vertex shader then wraps it round the flank.

**Body.** One lofted surface from tail to face (`src/owl/body.ts`). Each feather's height grows with distance from its root, so a feather nearer the head lies above the one behind it, after Weber and Gornowicz [1].

**Face.** A dish round each eye with a ridge between them. Fine open feathers stream away from the eyes, held in by a ruff of small stiff ones (`src/owl/coat.ts`).

**The vane.** Barbs are not geometry. The fragment shader works out which barb each pixel belongs to, and from that draws shading, loose fringes, splits, down and the bars and pencilling (`src/shaders/plume.wgsl`). Sizes come from measurements of barn owl feathers where they exist [3], and `src/owl/catalogue.ts` says which are measured and which are estimated.

**Fallback.** Without WebGPU the page uses WebGL2. The colouring code is the same source, translated to GLSL when the page loads.

## Methods compared

### Keeping wing feathers apart

Pairs of feathers that cross, counted on the triangles as drawn on the owl (`scripts/drawn.ts`):

| Method | Spread | Half folded | Folded | Stack volume, spread to folded |
|---|---|---|---|---|
| Nothing | 1,457 | 2,029 | 6,322 | 181 to 120 cm³ |
| Layers: offsets of one shared surface [1] | 256 | 333 | 548 | 146 to 95 cm³ |
| Push-out: bottom to top over a height field [6] | 0 | 0 | 3 | 293 to 411 cm³ |
| Contact: position based dynamics [7] | 165 | 438 | 2,574 | 166 to 102 cm³ |
| Combined: layers first, then contact | 0 | 23 | 9 | 161 to 119 cm³ |

About 7,900 pairs overlap when spread and 31,600 when folded. Push-out is the cleanest but swells the folded wing to about 3.5 times the volume of the combined method. The combined method is the default. Its worst fold of the 17 has 23 crossings. Poses between folds are blended, and crossings there are not counted.

### Keeping the neck full as the head turns

| Method | Neck volume, head at 90° | at 135° |
|---|---|---|
| Plain blend | 75% | 58% |
| Dual quaternion [9] | 100% | 100% |
| Volume kept: plain blend, then each slice widened to its resting volume | 100% | 100% |

## Tests

- `npm test`: crossings as drawn, the figures quoted on the page, neck volume, feather count and stretch
- `scripts/check.py [URL]`: taps, touch, pinch, rotation, fallback, error message and flicker. It fails if the page silently uses the wrong renderer
- `scripts/slider.py [URL]`: the wing page's slider under a real finger
- `scripts/soak.py [URL] [minutes]`: long use on the WebGL2 path

## Limits

- Built on a machine with no GPU. **The frame rate of this version on a phone has not been measured.**
- Crossings are counted within each wing. Wing against body, body feathers against each other, and the face are not counted.
- Bone lengths, body proportions and most feather angles are estimates from photographs.
- Next to photographs, the gold is still brighter, the small shoulder feathers are too even, and breast feathers read as separate leaves where real ones blend.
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
