# Design: owl v3

Status: this is the design of the main page (`src/owl/page.ts`). `next.html` is a developer page for trying joint values from the address bar, built only with `NEXT=1`.

## Why v2 is being replaced

| Problem | Cause in v2 | v3 |
|---|---|---|
| Slow | Every feather re-posed in JavaScript each frame (about 15 ms on the build machine), then uploaded | Feathers bound once. The vertex shader poses them from about 20 numbers |
| Slow, limited detail | Barbs and markings recomputed for every pixel each frame | Each feather kind painted once into a texture at load, with mipmaps |
| Wing through body | Crossings only prevented inside a wing | Wing and tail vertices pushed out of a baked distance volume of the anatomy |
| Unnatural folding | Wing blended between a flat frame and a wrapped frame | Shoulder is a rotation: roll about the body axis, plus sweep and twist |
| Awkward bind pose | Body upright, wings out sideways | Glide: body level, wings open flat along the body axis |

## Spaces

- **Trunk space** (cm): origin between the feet, y up, z forward, x to the bird's left, trunk upright as when standing. Trunk skin, the distance volume and the shoulder are defined here. The trunk is rigid, so the space it is stored in does not affect binding.
- **Flat wing space** (cm): shoulder at the origin, wing tip towards -x, feathers towards -y, z out of the upper surface. Bones and feather roots are functions of `fold` (`src/owl/wing.ts`). Layer heights are solved here at 17 folds (`src/owl/resolve.ts`) and baked to `public/layers.bin`.
- **Face space**: carried rigidly by the skull.

## Bind pose

Glide. Trunk pitched forward 46 degrees from standing so the body axis is near level, head level, wings open (`fold` 0.06) and rolled 4 degrees up, tail half fanned, legs trailing. The neck is the only blended region; it is stored in the glide shape and skinned by the head's rotation relative to glide.

## Rig uniforms (`rig[]`, vec4 each)

0 head axis, angle (relative to bind) · 1 neck pivot, ruffle · 2 cos lean, sin lean, sink, breath · 3 hip, tail fan angle · 4 tail pitch, leg swing, air, neck method · 5 tail base · 6 tail axis
Wing L at 7, R at 13: +0 elbow.xy wrist.xy · +1 tip.xy fold flex · +2..4 shoulder matrix rows (flat to trunk space, left-hand convention, mirrored in x for the right) · +5 wrap

## Feather record (two vec4 arrays: 5 + 3 per feather)

Body kinds: `a` p0, kind · `b` p1, length · `c` p2, half width (negative on the bird's right) · `d` p3, seed · `e` barb angle, down, neck weight or tail fan share, tint · pose `a` root normal, cup · `b` tip normal, mode · `g` mid normal, width scale
Wing kinds: `a` wE wW wT kind · `b` off0.xy off1.x len0 · `c` off1.y ang0 half-width len1 · `d` ang1 ang2 layer-row seed · `e` barb, down, grey, tint · pose `b.w` mode
Modes: 0 trunk, 1 head, 2 leg, 3 tail, 4 wing.

## Sources for the bind pose

- Howard H.V. (2011). Group based rigging of realistically feathered wings. Texas A&M thesis. Bird modelled in a flying position, wing open by default, each feather turned 5 degrees about its shaft so neighbours overlap.
- Pixar (2026). SIGGRAPH Talk on the birds of Hoppers. A skin surface and a silhouette surface bound the feather volume; the rig moves the silhouette and feathers follow both.
- Creative Bloq, Watch the Birdy. Build the wing in a neutral position, neither raised nor lowered.
