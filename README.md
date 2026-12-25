# Feather Lab: a barn owl

One barn owl, built feather by feather in code and drawn on the GPU. It glides in, lands on a post and folds its wings.

**Live: https://feathers.thebigdayplan.com**

![A barn owl with a white heart-shaped face standing on a post](public/social.jpg)

*Rendered by the site's own WebGPU code.*

About 3,100 separate feathers: flight feathers, coverts, scapulars, tail, breast, crown, ruff and legs. Two more pages show the parts on their own: [the wing](https://feathers.thebigdayplan.com/wing), which compares ways of keeping feathers apart, and [the feather types](https://feathers.thebigdayplan.com/feathers). Both are WebGPU only.

## Controls

One finger or a drag turns the view. Two fingers or the wheel zoom and move. A double tap goes back to the start. Arrow keys and + and - also work.

The buttons choose a pose: bind, perch, ruffle, stretch, mantle or spread. The slider above them is the move from bind into that pose, and can be dragged by hand. The button at the top right shows the layers under the feathers and compares ways of turning the neck.

Address options: `?debug=1` shows frame rate, feather count and renderer. `?webgl2=1` forces the fallback. `?pose=spread`, `?t=0.5`, `?view=skin` and `?skin=linear` set the start.

## Run it

```
npm install
npm run dev       # local server
npm run build     # type-check and build to dist/
npm test          # geometry and movement tests
```

There are no runtime dependencies and no downloaded assets. The site is a static-assets Cloudflare Worker (`wrangler.jsonc`). Two small files are baked from the code and kept in `public/`: run `node --experimental-strip-types scripts/bakevol.ts` after changing the body or the wing.

## How it works

`docs/design.md` has the layouts. In short:

**Built once, posed on the graphics card.** Every feather and solid is uploaded when the page loads. Each frame sends the camera and a rig of 96 numbers, and the vertex shader does the posing (`src/shaders/rig.wgsl`). The page's own code takes well under a millisecond a frame.

**Bind pose.** The bird is built gliding, wings open and level, head level, tail half fanned [10, 11]. Every pose is reached from there.

**A different space for each job.**

| Space | What it is for | Where |
|---|---|---|
| Volumes | Trunk, thighs and skull as one smooth distance field. Baked to a small 3D texture | `src/owl/anatomy.ts`, `scripts/bakevol.ts` |
| Skin | One clean quad mesh laid on the volumes, for binding | `src/owl/body.ts` |
| Groom surface | The skin, smoothed. Body feathers take their spacing, direction and facing from it [12] | `src/owl/body.ts` |
| Wing space | The wing laid flat. Each feather rides on elbow, wrist and tip with fixed weights, at a layer height solved for 17 folds | `src/owl/wing.ts`, `src/owl/resolve.ts` |
| Face space | A dish round each eye with a ridge between, carried by the skull | `src/owl/coat.ts`, `src/owl/props.ts` |

**The shoulder.** The flat wing is carried by a real shoulder: roll about the body's axis, sweep and twist. To fold away, elbow and wrist close, the shoulder rolls the wing down, and the wing then wraps round the body as a cylinder. Anything still inside the body volume is pushed out along the volume's slope, after the height-field idea in [6].

**Movement.** Each joint has its own keys (`src/owl/moves.ts`). The owl starts 1.3 m short of the post and below it, swoops up, pitches up sharply to brake, swings its legs forward, plants its feet and lets the knees give [13]. The wings close while still raised and are then lowered onto the flank. One standing pose goes straight to another with the joints in order: a wing lifts off the body before it opens, and folds before it seats. Going back to bind plays the landing backwards. Feather angles follow the fold [4]. Wing feathers trail behind a moving wing on a spring.

**The vane.** Barbs are not geometry. The fragment shader works out which barb each pixel belongs to, and from that draws shading, loose fringes, down, bars, mottle and spots (`src/shaders/plume.wgsl`). Sizes come from measurements of barn owl feathers where they exist [3], and `src/owl/catalogue.ts` says which are measured and which are estimated.

**Light and colour.** Soft daylight under trees: a weak sun, a pale sky and green from the ground. One sheet holds two depth pictures, from the sun and from straight above; the second gives each point the share of sky it can see. Colours were set against patches measured in a photograph [5]. On the folded wing the photograph reads 168, 140, 94 and the page 183, 141, 74.

**Cost.** The backdrop is painted once into a picture of all directions and looked up after that. Body feathers are drawn outermost first so hidden pixels can be skipped. Phones take fewer shadow samples.

**Fallback.** Without WebGPU the page uses WebGL2. Posing and colouring are the same source, translated to GLSL when the page loads. Feather data is read from float textures.

## Keeping the neck full as the head turns

Cross-section of the neck half way up, with the head turned a quarter turn, by the same sums as the shader (`npm test`):

| Method | Cross-section kept |
|---|---|
| Plain blend | 44% |
| Part turn: each point turns its share of the way. For two bones on one pivot this is what dual quaternion blending [9] reduces to | 100% |
| Volume kept: plain blend, then put back at its distance from the axis | 100% |

The wing page keeps the earlier comparison of five ways to stop wing feathers crossing, with counts.

## Tests

- `npm test`: the wing fit, that everything is finite, that the baked files match the code, the neck, that every move starts from the bind pose with no jump and lands before it folds, and that the skin has no folds
- `scripts/check.py [URL]`: taps, touch, pinch, rotation, the timeline, moves between poses, fallback, a lost graphics context, reduced motion, the debug read-out, the error message and flicker. It fails if the page silently uses the wrong renderer
- `scripts/slider.py [URL]`: the wing page's slider under a real finger
- `scripts/soak.py [URL] [minutes]`: long use on the WebGL2 path

## Limits

- Built on a machine with no GPU. **The frame rate on a phone has not been measured.** Posing no longer costs page time, but every feather pixel is still worked out in the fragment shader, which is the likely cost on a phone.
- Wing against body is handled by the wrap and the push-out and is not counted. Crossings are counted only on the wing page.
- Bone lengths, body proportions, feather angles and the timing of every move are estimates. No move was timed against footage.
- Each wing has an arm inside it but is otherwise a thin sheet, and nothing stops a stretched wing crossing the tail.
- The face is felt drawn on a mesh, not separate feathers, and is flatter than a real one.
- Next to the photograph, coverts are larger and fewer, their edges harder, and the mottle coarser.
- The legs are shorter than a real barn owl's. The underside of the wing has no coverts of its own.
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
10. Howard H.V. (2011). [Group based rigging of realistically feathered wings](https://core.ac.uk/download/4315201.pdf). Texas A&M University thesis. The bird is modelled flying, with the wing open by default. This is why the bind pose is a glide.
11. [Watch the Birdy](https://www.creativebloq.com/animation/watch-birdy-8079486), Creative Bloq. A bird rigging tutorial: build the wing in a neutral position, neither raised nor lowered.
12. Pixar (2026). [SIGGRAPH Talk on the birds of Hoppers](https://research.pixar.com/docs/2026.SiggraphTalks.PCB.pdf). A skin surface and a silhouette surface bound the feather volume. The groom surface here plays the part of the second.
13. KleinHeerenbrink M. et al. (2022). [Optimization of avian perching manoeuvres](https://link.springer.com/10.1038/s41586-022-04861-4). *Nature* 607. Larger birds swoop up to a perch and pitch up rapidly at the end. Read in abstract.

## Licence

MIT
