# Bramblepost: A relief postie's year
Seasonal map and route art direction | Baseline: private Playtest 264a5d6 | Standard pack only

## Problem and evidence

The browser game has three zoom levels: the seasonal journey/wheel and next-village teasers, the village SVG with route stops, and the playable tabletop route. The last is where the seasonal identity breaks most sharply. At the baseline, all 40 definitions were inventoried from the four standard level files. Their grids and twists differ, but `src/ui/board.ts` uses the same oak on every fixed tree tile; `drawGrass`, `drawFlecks`, `drawBed` and `drawWater` in `src/ui/draw.ts` draw green turf, spring flowers, and green lily pads independent of season. Season light tokens tint frames/sky; they do not alter those semantically distinct surfaces. The ice renderer already differentiates glass and active crossing; it looks isolated surrounded by spring-like land. Six-column late boards are five rows tall, not 6×6.

The season wheel presently uses the same wedge geometry in four colorways; current-season emphasis is wedge radius and opacity. Nearby labels already provide text. The villages are not interchangeable: `src/village/data.ts` and `src/village/map.ts` already give Thistledown a stump post office and water; Hollowmere a mere, reeds and sunflower/turn cues; Conker Corner a brook, windmill, pumpkin patch and gusts; Snowberry End firs, a glazed lake, boardwalk and lanterns. `src/village/look.ts` already shifts ground colors and flecks. However rounded deciduous geometry is shared, particularly conspicuous in autumn: its full orange silhouettes read like summer recolors. Existing village art is the geographic reference for route-level art, not a reason to replace paths, stop positions, fog, or the save/progression model. On the wheel preserve lock semantics and add seasonal identification in shape as well as color.

## One world at three scales

Use Bramblepost's hand-inked, rounded storybook shapes, small imperfect forms, gentle texture and paper-like dimensionality. No stock gradients-as-decoration, photo scenery, emoji motifs, excessive labels, or uniform confetti across every tile. Each season has (1) a primary material filling most of the visible land, (2) a characteristic tree silhouette, (3) distinct water and architecture dressing, (4) a real mechanic recognized by a unique consistent signal. Paint big shape first, mid-sized landmark next, sparse details last. With header hidden, the season should still read before someone notices an isolated prop.

- **Season overview:** Keep the existing wheel order and current-season emphasis. The Spring slice pairs a small bud/stream emblem with a scenic atlas stamp above the existing Spring summary card; bring the same treatment to later seasons with reed/sun disk, bare branch/wind, and snowcap/ice shard. Keep upcoming village details within existing fog and do not disclose anything new from locked game routes.
- **Village:** retain map footprint, route lines, stop IDs, signposts, post office, and the functional hit areas. Upgrade the atmosphere at full-village scale with connected land zones; give each route section a relationship to its village landmark. Land zones and passive decorations underneath existing route and marker layers, with no clipped or covered labels or paths.
- **Route:** fanned-out miniature scenes, not 40 disconnected icon reskins. Use the same materials and distinctive silhouettes as the village, then pick one dominant bespoke landmark/terrain accent keyed by route ID. Nonplayable scenery must be visibly different from an interactive tile; don't suggest new paths or puzzle objects in headings, borders, or beside the board. Once trees, rivers, roofs and soil share materials, vary arrangement and scale between routes.

| Season / village | Ground and vegetation | Water, architecture, landmarks | Readable rule language |
|---|---|---|---|
| Spring · Thistledown | Soft fresh moss (#a9bd79), celery soil light (#cfdb9e), deep moss rim (#65784f); young orchard crowns with pink/cream buds; reeds and a few small clumps of primrose, not wildflower confetti. | Rain-darkened earth, teal runoff (#599aa0), scalloped pond, pebble banks, moss capped stump PO, pale weathered footbridges, warm doors and roof edges. | Spring is the first school for turn/slide/order and the home of bridges/route planning. A bridge is wood planks with dark bracket ends, never painted to resemble a lawn lane; spring runoff belongs in real water cells. |
| Summer · Hollowmere | Toasted straw (#d3b777), warm meadow (#a5a45a), deep shaded reeds (#65723e); deeper, broader dense canopy than Spring, dry field edges, no pink orchard buds. | Broad deep mere (#548883), wide reed beds and jetties; shutters and sun-worn timber. Off-board sunflower pockets seen as stems/profile, not as knob icons. | Keep the real sun face and circular-arrow/teach cue for self-turning tiles; never use that silhouette inside scenery. Teach single then paired sunflowers before mixed rules. |
| Autumn · Conker Corner | Brown predominantly (#b39a75, #8c7356, #6d5542), leaf litter, dull stubble, exposed soil. At least two-thirds of tree silhouettes bare or mostly bare; remaining canopy broken with small rust clusters. No blooms, grass fields or fresh lily pads. | Muddy slate brook (#657f7b), dark windmill, low stone walls, pumpkins, beetroot/russet shutters. Allow a small amber pool around windows, not a bright orange wash across the ground. | Route gust remains actual row/column movement, not a blanket screen animation. Directional dashed line plus arrow and moves-to-gust count; ambient leaves never visually duplicate the gust arrow or imply another affected row. |
| Winter · Snowberry End | Snow/white dominant (#f6f5ef, #e4eef3), slate-blue shadows (#9aafba), dark fir trunks, crisp snow caps, wind-sculpted drifts and bare twigs. No green tile faces, green lily pads, or blooms. | Icy shore, indigo open water, glassy blue playable ice; warmer lanterns and snow-capped cottage roofs, fishing huts and jetty. | Bare snow = matte irregular grains; open water = dark, rippled, no bridgeable cues; ice = cyan with oblique glass etching, bank lips and aligned crossing sheen only when legally connected. Plank bridges stay wood. Later returning sunflower mechanic can use frost on its edge, never strip its turn identity. |

Example colors are art direction, not preapproved annotation contrasts. Keep the red control family, established gold active paths, satchel/parcel icons, selection focus, precise path junction outlines and next-stop badges legible; darken/reframe them as needed against pale winter whites rather than lowering detail visibility.

### Village geography sequence

- **Thistledown:** follow the real loop from the stump post office at bottom left. Around stops 1–2 use open young orchards and lush pond margins; emphasize the real bridge at stop 3; low ferns in the southeast hollow at 4; softer willow/shingle banks up the east side at 5–7; mark the second real crossing at 8; orchard/cottage clearings at 9–10 with an upper exit toward the existing fog. Do not attach new cottage entrances to route markers.
- **Hollowmere:** retain the round central mere and the post office southeast of it. Build shoreline, dry field, and shade as adjacent zones around its edge rather than spreading identical flowers throughout. Preserve instructional sunflower arrows at their current stops.
- **Conker Corner:** stage the sparse west bank as a windswept rise, preserve the bridge near stop 6, and warm the east bank only near the existing windmill and pumpkin patch. Let the autumn silhouette feel increasingly leafless toward Snowberry's current exit.
- **Snowberry End:** stage a first north-shore fir belt, existing out-and-back boardwalk toward the frozen lake, exposed white east shore and a warm south-shore cluster of lanterns; reserve playable-map ice markings for actual alignable crossings.

## Route art boards

Names in quotation where informal are working art-board names, not public route copy changes. Sizes are columns × rows; move budgets/solutions, route IDs, slots, house assignments, timeline, parcel gates/timers, and mechanics remain unchanged in the Spring preview. A landmark that suggests water but isn't in the grid is strictly illustrative, outside the tile area. Art rows below also distinguish repeated grid silhouettes between later routes.

### Spring · Thistledown (implement first)
| Existing route | Board / existing teaching | Art direction |
|---|---|---|
| Primrose Lane | 4×4 · par 2 · first turns | Open orchard entry and wide pastel foot verge; one small primrose clump in foreground, pale bud canopy at rear, simple moss walls. Most negative space of the season. |
| Mill Pond | 4×4 · par 2 · first slide, untimed pie | Put broad reed/reflection picture weight in the bottom-left near the real pond corner. Sedge tufts and mill-wheel silhouette on the passive shore. Teal stroke, not playable water outside grid. |
| Footbridge Row | 5×5 · par 3 · order; cat last; anchored planks that rotate | A shallow, passive ditch and slate pebbles frame the planks; there are no open-water cells. A soft orchard line frames the stop while the turning bridge and parcel cues stay clear. |
| Hollow Lane | 5×5 · par 4 · signed parcel/letter & cat | A sheltered hollow is split by the center brook, sparse early ferns on the dark bank, low hedgerows on the lower approach, unobstructed gate and bridge. |
| Willow Walk | 5×5 · par 6 · first timed pie | Two broad trailing willow silhouettes off the playable moves in this dense board. Moist moss, quiet bank-side curbs; empty cells and pie indicator remain emphatic. No fake river. |
| Brookside Rounds | 5×5 · par 7 · two timed pies | Cool blue shingle in the central intermittent runoff, stones kept to banks, fresh lime margins. Water, existing lane, and parcel order remain easy to distinguish. |
| Latch Lane | 5×5 · par 6 · signed/key then cat | Small clipped orchard beside a low stake fence, leafy corners and one gate accent well away from controls; crossing planks distinct from decorative fence. |
| Pie Tin Bridge | 6×5 · par 6 · pie timer + fixed bridge | Rain-bright broad banks and pale reed riffles on the real narrow brook; a quiet copper/timber edge off board nods to warm kitchens without adding competing timer signals. |
| Sealed Lane | 6×5 · par 5 · signed/timed/cat stack | Enclosed herb/seed-bed courtyards and pear-blossom boundary; no water motif in this dry route; existing selectable beds distinct from off-board plots. |
| Last Round | 6×5 · par 6 · two pies and signed order/cat | Spring watershed and comfortable warm windows, a compact green/pink/red echo of the village below the distant orchards; protect complex crossings and small phones. |

### Summer · Hollowmere (second private Playtest slice)
| ID / working art-board name | Board / existing teaching | Landmark and material |
|---|---|---|
| summer-1 · Mere Gate | 5×5 · 3 · one turner | Sunny stubble gate with reed shapes in distance; isolate the first rotating sunflower. |
| summer-2 · Reedwalk | 5×5 · 4 · predict next quarter-turn | Dry plank fence, half-shadow and wedge of tall grass; no extra sun figures on the board. |
| summer-3 · Two Fields | 5×5 · 4 · two staggered turners | Two contrasting stubble fields, unequal clump sizes, distinct dark hedgerow. |
| summer-4 · Baker's Yard | 5×5 · 4 · turner + timed pie | Awnings and clay crock silhouettes, warm dry dirt, shaded door; keep pie badge contrasted. |
| summer-5 · Mere Footbridge | 6×5 · 5 · bridge + turner + cat | Deep open channel with cut reeds, sun-aged planks and darker banks. |
| summer-6 · Shutter Lane | 5×5 · 5 · turner + signed/key | Olive tree shadows and weathered shutters, clearer door and lock foreground. |
| summer-7 · Twin Orchard | 6×5 · 5 · two turners + pie | Double rows of full dark orchard foliage, with warm straw foreground. |
| summer-8 · Field Loop | 6×5 · 6 · wrap turner + cat | Dry linked field edges with a single low boundary; no fake wrap arrows beyond controls. |
| summer-9 · Reed Bridge | 6×5 · 6 · bridge + turner + pie/cat | Blue-green channel nearly enclosed by tall reed groups, cream plank highlight. |
| summer-10 · Mere's End | 6×5 · 7 · bridge/turner + pie, key & cat | Wide dusk-colored mere, dark jetty and muted shutters, strongest postcard of Hollowmere. |

#### Summer preview acceptance

- Open Hollowmere through the private Playtest menu. Read the warm south fields, shaded west shore, and northern field margin as one connected village. The original mere, footpaths, route pins, two instructional arrows, and locked areas stay in place.
- Open all ten Summer routes. Seven still have no playable water; only routes 5, 9, and 10 show the real mere crossing. Distinguish them by cut reeds and sun-worn timber, taller reeds, and deeper water and dark jetty accents. The warm field textures and mature canopy replace Spring's flowers and young crowns.
- On route 3, select a movable path and take one turn; both existing sunflower tiles turn only when the move is committed. On route 5, quarter-turn the anchored bridge without moving its cell. Preserve the original movement controls and route records. Return from Playtest and verify the original save is unchanged.
- Run the unchanged rendered contrast proof and the new ten-route phone tour. Require fresh independent QA and judge review, exact GitHub checks and a standard-only leak check before updating the same owner-private Preview. Keep Autumn, Winter, story and Production unchanged.

### Autumn · Conker Corner (design only)
| ID / working art-board name | Board / existing teaching | Landmark and material |
|---|---|---|
| autumn-1 · First Gust | 5×5 · 4 · row pushes right every 2 | Bare chestnut at outer edge, taupe pasture, few dry leaves clustered away from gust rail. |
| autumn-2 · Backwind | 5×5 · 4 · row pushes left every 2 | Leaf drifts held by low stone wall, soil darker than prior route; real direction indicator leads. |
| autumn-3 · Mill Slope | 5×5 · 5 · down-column gust | Stubble hills and stubby windmill stacks, masonry at bottom; no fake up/down decals. |
| autumn-4 · Pie Yard | 5×5 · 5 · row gust and pie | Russet shutter, bare fruit trees, a hint of warm kitchen; brown courtyard, no blooms. |
| autumn-5 · Brook Crossing | 6×5 · 5 · up-column gust, bridge, cat | Damp dark slate channel, plain planks and thin brown reeds with dead stems. |
| autumn-6 · Last Seed Heads | 6×5 · 6 · left row every 3 and turner | Cut sunflower stalks only outside board, keep the lone working tile's icon and teach cue. |
| autumn-7 · Cider Yard | 6×5 · 6 · right row gust, key/cat | Cider crates and sparse chestnut clusters. This grid is shared with 8: distinguish with packed-earth and warm sienna walls. |
| autumn-8 · Pumpkin Drift | 6×5 · 6 · right row gust and pie | Pumpkin patch, very quiet muted orange at dry-stone margin; cool grey-brown yard differentiates 7. |
| autumn-9 · Millrace | 6×5 · 7 · gust, turner, bridge, pie/cat | Muddy millrace in the existing channel, lone mill silhouette across dark wood. |
| autumn-10 · Coldbank | 6×5 · 7 · gust, turner, bridge, signed/cat | Bare branching west bank, near-frost pale pebbles on east bank; no snow/ice yet. |

### Winter · Snowberry End (design only)
| ID / working art-board name | Board / existing teaching | Landmark and material |
|---|---|---|
| winter-1 · First Frost | 5×5 · 4 · single ice crossing | Snow-white banks and one clearly glassy patch flanked by visibly open water; keep image sparse to demonstrate alignment. |
| winter-2 · Lantern Bank | 5×5 · 5 · slide to align banks | Amber lamps outside both banks, flat shelf of snow; no lamps on playable alignment targets. |
| winter-3 · Long Glass | 6×5 · 5 · two consecutive ice cells | Wide frosted vista beyond long connected stretch; small fishing hut off board. |
| winter-4 · Hearth Shortcut | 6×5 · 5 · ice and short pie timer | Low warm cabin and colder open-water framing, longest arms readable beneath overhangs. |
| winter-5 · Planks and Ice | 6×5 · 6 · ice + bridge + cat | Snow-dusted wooden rail outside board; clearly contrast existing wood planks, cyan frozen ice, dark rippled water. |
| winter-6 · Whitewind | 6×5 · 6 · ice and every-third gust | Jagged fir line and narrow snowdrifts, breeze indicated only through existing row UI. |
| winter-7 · Sealed Shore | 6×5 · 6 · ice + signed/key + turner | Frosted seed head with familiar turn icon surrounded by restrained blue shadow and snowcaps. |
| winter-8 · Crossing Storm | 6×5 · 7 · a horizontal ice belt between north and south banks + gust and pie | Wind-exposed low land, heavy snow banks; ice/water is a horizontal band here, not a reused vertical set piece. |
| winter-9 · Jetty Bend | 6×5 · 7 · ice, wood bridge, turner and pie | Clay-red fishing hut by dark jetty; contrast crossing materials where they meet rather than by hue alone. |
| winter-10 · Lantern Shore | 6×5 · 7 · ice, bridge, turner, signed, gust | Long snowy shore capped by lanterns and firs; warm evening accent with snow still the largest color field. |

## Implementation contract and gates

1. Keep rendering assets authored as SVG/code-native data, with gradients/materials tucked into reusable render helpers. Choose a seasonal profile by stable route/season, not by DOM text. Keep local sprite IDs collision-free when switching routes in Playtest. Implement Spring first; avoid incidental palette/mechanics changes to the other three seasons before their pass. Blank new data should not silently render Spring for a later season once that season has been approved. Theme art can differ by pack-independent route identity; never open/modify or package secret story.
2. Choose scoped layers: far backdrop outside active tile area; cases/soil/water in the tile render; rooted scenery in existing tops layer with controlled overlap; existing interaction badges/control rings stay foremost. Passive motifs are noninteractive, decorative SVG hidden from assistive technology. Move/rotate/slide only the visual marks that belong with an existing moving tile. Seed any variation by route and stable ID, no noisy rerandomization on render. Avoid enlarging the viewBox in a way that shrinks hit targets or clips portrait/landscape controls. Use compact vectors and reused symbols, not a new request per tile.
3. Preserve keys, saved stamps/bests, existing Playtest scratch isolation, Help/Next progression, route scores, difficulty, and current touch turn UX. Art alone cannot turn passable into impassable or alter any grid or par. Future mechanic tuning is a separate, approved puzzle-change lane; prove puzzles and stored solutions with exhaustive solver, test accessible input and replay on desktop/touch, and flag old best records if behavior actually changes. Existing summer turner, autumn wind already used, and winter ice are season hooks; no extra complexity for a novelty quota.
4. Visual QA in order: compare pre/post at season wheel, full village and all 10 Spring routes; real implementation must show meaningful dominant-material/canopy/terrain changes, not just decorative icons. Make Spring 1/2/4/8/10 comparison views for opener, slide, hollow bridge, late/wide board, finale. Show proof of at least one real move and actuation of spring bridge/timed pie as eligible on each targeted route without destroying saves. Verify map paths, pins, locked overlays, progress, contrast (4.5:1 ordinary text, 3:1 large text or essential UI edges), focus, monochrome cues, reduced motion, iPhone 16 Pro sized portrait and landscape plus desktop, no viewport overflow or missing art, and no blocked controls. Simulated mobile is not physical iPhone testing.
5. Fresh design reviewer evaluates themed geography and whether board reads at first glance; separate fresh QA validates art boundaries, route mechanics, controls and the private save; independent fresh judge signs off on exact change set after fixes. Run green CI and standard-only artifact/leak checks through existing process. Never merge based on a prior SHA or on this design spec alone. For the first slice, ship only to the existing owner-private Playtest preview on exact verified output, with no production change and keep other seasons unchanged. Stop after Spring so Caroline can test and provide feedback before signing off remaining seasons or proceeding to any merge.
