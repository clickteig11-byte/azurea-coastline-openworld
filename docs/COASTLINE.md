# Azurea Coastline development checklist

- [x] Review live Free Roam and existing protagonists
- [x] Compress both lead outfits for browser delivery
- [x] Real-time title, hero selection and loading transition
- [ ] Playtest marina rentals and the full water race
- [x] Coastal street details and resort landmarks
- [x] Sky, water, lighting, materials and weather
- [ ] Test pedestrian routines, traffic and cab travel end to end
- [ ] Verify property, shops and waterfront activities in play
- [ ] Cross-system smoke tests, screenshots and performance measurements
- [ ] Review remaining districts, vehicles and progression against concept goals

All screen visuals must be authored in code or rendered from scene geometry. Keep work local.

## Central Avenue first

The Downtown launch starts on the Grand Hotel sidewalk. Follow the avenue toward the bridge, press U on foot to call a Cybercab, or choose Marina Bay from Warp. The full mode launcher remains available via Game modes & garage. The opening scene uses the existing lead rigs, procedural animation, a seeded canvas skyline and a water shader. No generated illustrations are used.

## Asset provenance

- Poly Haven CC0 scans from https://polyhaven.com/textures are baked by scripts/bake-materials.mjs using Node, curl and ImageMagick. The script lists all nine source IDs. See public/environment/CREDITS.md for sky and water sources.
- Furniture in public/models/villa.glb uses Poly Haven CC0 models sofa_03, modern_coffee_table_01, mid_century_lounge_chair, potted_plant_01, ceramic_vase_03 and modern_ceiling_lamp_01. Source pages use https://polyhaven.com/a/ followed by the model ID.
- Service vehicles under public/models/traffic are from the CC0 Kenney Car Kit, https://kenney.nl/assets/car-kit.
- Anton, Yellowtail and DM Sans are provided locally by Fontsource under the SIL Open Font License.

## Street and harbor pass

- The 12 storefronts have center entrances and public ground floors. Use N or tap the prompt inside. Volt has a sequenced dance floor and Nova has piano music. Palma switches the lead outfit, Eden changes the sports kit color, Orbit starts EV test drives, and the Grand Hotel connects to Marina Bay. Tides starts a jet ski ride. Other counters offer refreshments and spa services for chips.
- Use Warp for Marina Bay, the two fishing jetties or downtown venues. U requests a Cybercab on the boulevard. At the marina use E to rent, then E again while stopped to race. Cross the gold gates. Face the dock and stop near the berth to return the ski. V cycles models in the current vehicle class.
- At a fishing dock use N to cast, then N again after a bite. The two catch windows at each dock unlock different fish.
- Fixed wings use W/S for pitch, A/D for roll, I/K for throttle, and Space for climb. The instruments include vertical speed.
- The electric fleet and both new launches use original procedural geometry. Steering nodes and wheel hubs are separate from body shells. The club and shop crew load only near the player. The wake texture is updated at most once per 60 ms while the boat is moving or foam is fading.

Automated checks cover handling, route completion, casting, rewards, the buoy sequence and generated vehicle geometry. Manual checks still needed include mobile frame times, aircraft landings, full cab travel in traffic and entry from every sidewalk.

## Bay Sprint handoff

From Tides downtown, take the jet ski transfer. From the hotel, use the transfer and rent with E. At the berth, face open water and press E to race. Cross the checkered pylons in order. The first line starts timing. The HUD compares each split against the fastest completed run in this session. E restarts a missed gate from the berth. After a finish or cancellation, E offers a 15-second retry away from the rental counter. Stop facing the dock to return and service a damaged craft. A wreck offers recovery.

Coverage includes forward gate crossings, sub-frame timing, route clearance, dock contact, rental, retries and the recovery event. Captures use staged in-engine cameras. Next, drive a continuous lap on hardware and check the return ramp, touch prompts and camera clearance. Check repeated downtown-to-dock transfers and tuning of damage on larger craft. Hull wear currently changes paint and roughness on the jet ski. Large production chunks still need attention.

## Downtown driving handoff

- The five drivable EVs have higher detail than traffic models. World and car impacts can deform their bodywork. H or the repair button restores paint and panels. Vehicle HUD speed uses km/h. Service signs are curbside to clear the chase camera.
- Reproduction in /workspace/work/street3.py uses a separate instrumented source copy and the local capture server. From x=10, z=52 heading toward decreasing z, hold W for 75 updates. Integrity was 87% before and 100% in both subsequent trials with live traffic. Matched front view used 470 then 467 draw calls. Software rendering cannot establish hardware FPS.
- Next run should check Grand Prix starts and corner contact in play. Rival bounds are approximated. Check real-time hardware performance, aircraft landings and one continuous lap at the marina. Only the downtown drive and close views were rendered this pass. Keep the local commits. Refresh the capture copy from current source before testing, preserving its camera harness.

### Downtown lighting and pedestrians
Balanced and High use depth contact shading and soft glow where supported. Performance skips the extra passes. Look for wet pavement light pools, planted medians and nearby rigged pedestrians around the hotel. Walk toward groups and check glances, greetings and passing. Verify frame pacing on mobile hardware and watch model transitions when driving past crowds. Expand outfit variety and bring the same treatment to marina and interior crowds next.

### Bay Sprint precision pass
- Local 515a1a5 and GitHub squash 610a51e had identical trees before this pass. Preserve both histories.
- After renting, interact again to race. Cross cyan centers within 4 m for 25 extra chips each, paid on finish only. Arrows show the exit turn. Matched start and fourth gate captures in /workspace/work/buoyA and buoyC used 241 → 242 and 548 → 550 draw calls. Run buoyC.py against the instrumented capture copy on port 5273 with an empty capture directory.
- Tested scripted gate crossings, payout, retry and two staged race cameras. Next check a continuous manual lap, mobile readability, and the downtown traffic queue near x=10 z=45. The 75-update downtown run held 100% integrity behind a slower vehicle. Grand Prix corner contact remains unverified.

### Downtown Grand Prix launch
- Stationary red car, Grand Prix start, capture harness in /workspace/work/gridD.py and capture/src/Capture.tsx. Previously at update 112 the white rival had shoved the player 12.1 m and reduced integrity to 91%. Rechecks held z=143 with 100%. Grid uses three one-second reds. Restarts send damaged cars through the normal repair path. Test a wrecked restart in a live session next.
- Rivals stay in their assigned lanes. Test safe passing around a slow or stopped player before adding lane changes again. Blocked first bend covered at 20 and 60 simulation steps per second. Free roam drive still follows slower traffic near z=45 without damage. Continuous marina lap and hardware performance remain open.

### Grand Prix passing
- At x=-4.5 z=119 heading north, stationary player, the GT3 used to stop 5.1 m behind. At 3.61 s it now clears by 16.27 m with 100% player integrity. Compare /workspace/work/passA and passC. Refresh capture/src/game/grandPrix.ts before rerunning passC.py to include the final closing-speed merge check.
- Passes target slow players on straights only. Test a moving cut-in mid-pass and wrecked restart live next. Wheel pivots and brake lens shading depend on the three shipped GLBs. Hardware FPS and a continuous marina lap still unverified.

### Hand placement and south waterfront
- Third-person grips use two-bone reach and separate targets for five weapon profiles, harvesting tools and ski handlebars. Check the downtown side view during a sprint to aim to holster transition. Wrist-only characters use a mesh curl approximation. Check heavy weapons across outfits next, then tackle the separate first-person arms.
- South Promenade spans x=46–84 near z=202. From the marina rental, ride south to the higher western ramp at x=72, z=366 or follow the original sprint line. Check a full-speed landing and a continuous timed lap on hardware. Software renders verify camera views only.
- Twelve traffic models by [Polyfork](https://polyfork.dev/) under CC BY 4.0. Asset links and attribution are in public/models/polyfork/CREDITS.txt. Test frame times with a full intersection on a mobile GPU.
- Blood effects default on for new settings. Saved opt-outs persist. Shield-only hits should never spawn blood.

### First-person aiming and tools
- At x=18 z=26 facing +Z the M4 stock obscured the target when aiming. The camera now offsets each weapon by its grounded model height. Check the sightline again if the GLBs or view scale change.
- First-person gloves share the five third-person grip profiles. The tool uses its own shaft angle. Gloves are fixed curled poses. Next check reloads, weapon swaps and the swing at ultrawide and portrait aspect ratios. Measure frame time on hardware before increasing detail.
- Reproduce with /workspace/work/fp.json and gripRun using cameraView=1 in the capture harness. Compare fpsA and fpsC. The normal game camera runs when the view entry is null.

### Magazine handling and draw transitions
- L reloads a partial magazine. Empty weapons reload automatically in 1.08–1.65 simulation seconds. Q lowers the outgoing item before switching models halfway through a 260 ms draw. A swap interrupts the reload and keeps each slot's rounds. R still spins roulette or rotates a build piece.
- Check Downtown at x=18 z=26 and the rental dock at x=110 z=324. Compare /workspace/work/reloadA and reloadC. Fire the last round, wait for the counter to reach full, then press Q. Use simulation time when replaying on a software renderer.
- The support hand reaches toward the receiver in first person. Separate detachable magazines and individual finger movement remain open. Test mobile controls and third-person reload poses across outfits next.

### Vehicle service and damage effects
- H services only the occupied vehicle. Healthy vehicles and players on foot receive no service effects. Airborne repairs retain attitude and velocity unless recovering a wreck. A damaged wing alone qualifies for service.
- Reproduce at 17% integrity using /workspace/work/dmg.json and the damage capture harness. Check STATE for 57 health and 26 shield after both repairs. Use SkiDamage2 after the rental initializes the new hull. The first SkiDamage frame can be healthy.
- The new smoke is a camera-facing effect, with heat on cars and steam on the Manta. Check the chase camera in reverse and close cockpit views on hardware. Larger boats still use their existing damage visuals.

### Marina dock clearance
- Launch the powerboat from x=110 z=340 heading toward decreasing Z at 27 m/s. Compare /workspace/work/pierA and pierC with pier.json. The old center-only check allowed the bow to cross the pier end by about 4.4 m. Contact now targets z=337.325 before rebound.
- The nine rectangular waterline footprints in marina.ts are indexed by BOAT_NAMES. Recheck them and the exhaust anchors when replacing models. Rotation into a dock is blocked. A fleet switch that starts inside a pier can still steer out.
- Check close diagonal entries between finger piers, especially after changing boats at the jet ski berth. Terrain and world props still use separate collision tests. Verify frame times on hardware.

### Downtown pedestrian clearance
- Reproduce at x=21.02 z=3 yaw 0, starting at 14 m/s. Compare /workspace/work/dodgeA and dodgeC with dodgeCapture.tsx. At z=16.4 the car now follows pavement at y=3.465. The old curb impulse put it at y=4.60. Both people at z=15.28 and 16.72 step to x=18.97 clear of the palm and car.
- Pedestrians predict straight-line travel for the player car and occupied cab. Test a drifting approach and crowded crosswalk next. They can still be struck with too little warning or both exits blocked. Check hardware performance near a crowd.

### Pose transitions and coastal rendering
- Walk slowly, ease into a strafe, then release a wave. Check the wrist through the fade and watch for sliding at a walking pace. Regression coverage samples gait at 30, 60 and 120 Hz.
- Compare street shadows in Quality and Performance. The close contact pass uses screen depth, so offscreen objects cannot cast that extra detail. Check GPU frame time at 1080p and glints at grazing angles over the marina on hardware.

### Grand Prix corner guidance
- Race-only chevrons follow the course through sharp turns in one instanced mesh. Teal indicates headroom, amber warns at 77% of the suggested speed and red indicates braking. The colors assume dry pavement and do not control the vehicle.
- Compare the boosted launch from (-4.5, 143) and a slower approach at z=101. Check the crosswalk from chase view. The first version sank beneath the pavement. Verify the other tight turns, night contrast, and wet braking next.

### Two-handed fishing
- From Marina Bay (96, 328) or Solis Jetty (502, 339), press N to cast. Watch the tip and ripple, then press N on the bite. A catch pulls the float back over 450 ms. Leaving the site cancels the cast. The existing four-species reward rules still apply.
- Tested with fixed-clock captures and the default avatar. Check first-person hand visibility and alternate avatar arm lengths next. The rod returns to the post by interpolation, without a walk-to-post animation.

### First-person jetty checks
- Cast with N in first person at Marina Bay (96,328) and Solis (502,339). Repeat from z=324.1 and x=499.1 respectively. Check that the marker clears the pier and the two gloves follow the rod. Recheck the downtown gun grip after leaving.
- Fixed-clock captures in work/film/handsA and handsF. The float is composited after transparent water for readability. The tip can leave frame during the backswing. Next check switching cameras mid-cast and returning the rod to distant posts.

### Imported car collisions
- Reproduce by boosting from (-4.5,112) toward z=66 in Grand Prix, then press H. Compare work/film/crashA and crashFinal. Repeat with the limo at x=5.5. Both should show damage at 62 HP and clean bodywork at 100.
- High-density panels use four shader slots, one per face. A second impact on the same face moves the dent. Lower-density bodies clone affected geometry on demand. Check repeated side strikes on hardware, especially the limo's first mesh update. Pedestrian sweep dimensions still need separate tuning.

### Pedestrian clearance for long cars and drifting
- Reproduce with a parked limo at x=20.95, yaw 0, first z=11.38 and then z=20.6. Compare work/film/longA and longC. Watch the two walkers by the palm step outside the front and rear bumpers.
- Pedestrians now use the same dimensions as traffic and anticipate lateral travel. The sweep uses the heading at the end of the frame. Check rotating corners in tight turns and crowded exits next. Reverse and lateral contacts have tests at 20, 60 and 120 Hz.

### Bay Sprint personal best
- Finish once, reload, then rent the Manta and restart. The start panel shows the best time. A non-colliding cyan hull follows that run after the start line and fades within two metres. Saves use browser storage, with an in-memory fallback.
- Compared work/film/ghostA and ghostC using a scripted 23.35 s reference lap, page reload and live throttle on the third leg. The ghost follows recorded height over jumps and current waves on water. Check ramp takeoff and landing with a full manual lap next. At that stage the ghost was an empty hull.
- Replay rider pass (work/film/riderBefore and riderAfter). Repeat the reload and leg-three throttle test above. An independent tourist rig now leans with the hull. Gate poses survive repeated sample thinning in a ten-minute regression. Older saves still load but lost poses cannot be reconstructed. Next check tight turns and ramp landings by hand, then profile on GPU before adding a separate ghost wake.

### Third-person reloads
- Compare work/film/closeA and closeC with close.json. Downtown uses the carbine, the dock uses the sniper. The capture sets the reload clock partway through and advances the game at 50 ms per frame. The support wrist follows the receiver and the carbine magazine uses the same pull curve.
- The carbine has a moving magazine in both views. Check hand clearance on other character sizes, especially at steep pitch. The other four slots share a reach and return with different offsets. Individual shell, bolt and belt animations remain open.

### First-person carbine
- Compare work/film/magA and magB (mag.json, scripted on foot, 50 ms steps). Downtown and dock shots start a reload and follow the same magazine travel as third person. Frame 002 shows extraction. The view rolls left to expose the magazine.
- Contact is tested at six poses and timing at 30, 60 and 120 Hz. Check narrow mobile views and repeated camera changes while running next. The same magazine is reseated, with no inventory prop swap.

### Grand Central pedestrian and shelter pass
- Compare work/film/shadeA and shadeC with shade.json. At the east shelter near z=35 check the walkers' shoulder and wrist height. The calibrated arm swing replaces raised arms from imported walking clips and yields to emotes. The raised-arm regression fails on 877be7e.
- The six shelter panels list actual Cybercab stops in street order. The supported benches and kiosks share one geometry batch per shelter. Contact shading under shelters, avenue trees and the dock booth uses flat decals. Next check tree edges, tilted shelters and night sign contrast on a hardware GPU. Software captures have shadow maps disabled.

### Night lighting
- Compare work/film/darkA and darkC with dark.json at Grand Central, the rental window and the pier. Four nearby traffic light pools run outside Performance mode. Parked player lights remain off on foot. The pier uses one projected 256 × 512 light texture tied to the fixture layout. Both fade with the forecast.
- Check the fifth vehicle entering a busy junction for abrupt light changes and profile wet roads on a hardware GPU. The dock lighting covers fixed surfaces, not visiting characters. Verify light placement on imported vans at close range.

### Night character lighting and rental staff
- Compare work/film/actorA and actorE using actor.json and actorWalk.json. The second route approaches the counter via the pier. The new fill follows skinned vertices under the shelter, counter, string lights and player headlights. It has no occlusion test and fades from 42 to 60 m.
- The detailed counter rigs stream within 42 m (20 m on Performance) with 10 m hysteresis. Check cold fast travel again on mobile. An early direct jump showed an empty counter while assets loaded. The final approach test loaded both before the first counter frame. Check greeting poses, hand clearance and hardware frame time next.

### Imported character alignment
- Compare work/film/arms2A and arms2C with arms2.json at Grand Central, the rental counter and the pier. Unmounted downtown and counter models now use the same shoulder-axis correction as the player before joint calibration.
- Four imported skeletons showed 11–19 degrees of lateral forearm spread at idle after yaw alignment alone, then 6–7 degrees with the relaxed elbow correction. Segment lengths are unchanged. Check finger curl, hip clearance on heavier jackets and transitions between distant and close pedestrians next.

### Wrist-only locomotion
- Compare work/film/palmsA and palmsC (palms.json). Downtown idle and pier movement use a forearm-relative wrist and a shared curl morph with separate weights per actor. GunCheck is the aiming control.
- The Chloe GLB test checks curl and wrist convergence at 30 and 120 Hz and independent grip and release. Next inspect close NPC detail swaps on hardware and the support thumb during reload. Wrist-only meshes still lack individual finger joints.

### Third-person support hand
- Compare work/film/gripsA and gripsC with grips.json. Check the downtown carbine from the side and front, then the shotgun. The support wrist now trails the contact point and rolls toward the magazine. Player weapons retain their exported material finishes.
- The 1.72 m Chloe rig test checks three long guns through 60 reload steps each. Next inspect the trigger hand and thumb clearance with other body sizes, particularly at steep aim angles. Individual finger placement is still approximate.

### Trigger wrist
- Compare work/film/triggerA and triggerC with trigger.json. In the Chloe test at 0.12 radians pitch, the right forearm angle to the barrel went from 88.4° to 55.3–57.8°. Keep the previous support reach check. Pushing the mount farther forward in triggerB left the carbine support wrist about 6 cm short.
- Next check stock clearance against clothing and steep angles on other rigs. Finger curl is still shared across digits. Heavy weapon poses were left unchanged.

### Hull wakes
- Compare work/film/surfA and surfD using surf.json. The 832×468 Pace_002 sunset capture went from 46% to 15% of the bottom 76 rows above 65% grayscale brightness. This measures image coverage, not performance. The daylight Chase view checks the wake from the side.
- Sync foam to the rendered hull after physics. Negative vertical velocity also occurs on ordinary waves. Keep the ramp and height checks when refining airborne contact. Next check high-speed turns, large hulls and frame time on hardware.

### Marine steering and chase framing
- Compare work/film/helmA and helmC using helm.json. Full throttle and left steering from 12 m/s for 0.8 s changed the liner from 98.2 km/h and 110° of turn to 45.2 km/h and 10.5°. The helm calculation agreed at 20, 60 and 120 Hz.
- The jet ski camera follows horizontal displacement while damping wave motion. Check rapid slalom reversals and switching from first person near the rental docks on hardware next. Captures use fixed simulation steps in software rendering.

### Fleet damage
- Reproduce with work/film/panel.json and captures panelA and panelB. Two scripted 44 m/s front impacts leave the downtown car at 24 HP. Selecting the jet ski previously restored it to 100. It now retains the dent and fire until service.
- Damage is per model for the current session. Use the director's previous index because the lobby updates the requested index before sending the event. Check aircraft switching after a wreck and marina recovery on hardware next.

### Repair feedback
- Compare work/film/weldA (weld.json) and weldC (weldClose.json, closer ski camera). Both set the active vehicle to 18 HP and trigger the normal repair event on frame 1. Check the hood and ski exhaust just after service.
- Smoke and service share local engine mounts. Keep particles in the existing pool. The service origin uses yaw only. Check banked boats, vehicle-specific hood heights and aircraft placement next.

### Flight effects
- Compare work/film/aeroA and aeroC using aero.json. The capture harness sets a burning left engine at 26 hull HP, banks over the waterfront and triggers repair at frame 1. Engine offsets in airflow.ts use the scaled, grounded GLBs. Recheck them after model changes.
- Both wingtip ribbons share one mesh. The helicopter has no wing trails. Retest heavy aircraft and sustained dual-engine smoke on hardware next. The software capture checks placement only.

### Grand Central pedestrians
- In work/film, compare socialA and socialC with wardrobe.json. Shelter and North check glass clearance, Hotel checks jacket detail, compare Counter to Clerk_002 for the rental uniform. Counter still shows occasional low-detail model pop-in after teleport. Check torso masks again if replacing the four close models.
- The curved lane covers ordinary travel and passing. Test emergency dodges around the benches and crowded oncoming groups next. Measure on hardware before increasing crowd density.

### Marina rental approach
- Compare work/film/pierA and pierC with pierRecord.py and pier.json. After Grand Central, approach from 75 m out and inspect the first Counter frame. The two detailed rigs now preload 60 m before the display threshold. Direct teleports can still show stand-ins on cold caches.
- Test the full service window, then finish Bay Sprint and return to check the chart against the saved best. Check frame times on hardware and test direct fast travel on a slow connection next.

### Marina ramp contact
- Compare work/film/wakeA and wakeC with wake.json. Ramp frames sample the flat entry at z 350.9, 355.1 and 359.6. Expect hull y 0.59 and on-ramp true. Flight is a separate freestyle launch in wakeC only.
- Both marina decks share MARINA_RUN_IN. Keep the island car approaches separate. The rail sweep now covers side entry and the seaward face.

### Ramp fenders
- Compare work/film/railA and railC with rail.json. Side and Back should stay in the water, Ramp should hold 0.59 m, and Flight should clear the seaward edge. Pass hull height to dockContact and overlapsDock to include ramp barriers.
- Test high tide and large vessels on hardware next. The rails use a hull-center height estimate. Hull swaps already overlapping a rail can still move out.

### Night navigation
- Compare work/film/beaconA and beaconD for Launch, Ramp and Harbor. The latter uses beaconFast.json to skip the extra walking shots. Check the headlamp patch ahead of the bow, the two red stern lights, and wave reflections from the end pilings.
- Water and both slipways share a directional beam. The lamp geometry remains batched with the Manta. Lamp reflections use approximate positions and ignore occlusion. Check high-tide clipping and GPU time on a phone before adding more sources.

### Air and movement
- Air particles use one transparent draw on Balanced and High, fade in rain and wrap outside the visible radius. The camera grade shares the existing depth, color and glow passes. Verify GPU time and contrast on hardware.
- Compare work/film/airA and airB for Town and Launch. The rig test covers 30 and 120 Hz. Check reversing on stairs and the transition from sprint to aim next.
- Bay Sprint now shows a temporary precision streak and recognizes a full perfect run. Retry clears streaks. The finish payout remains unchanged.

### Downtown crossings
- The crossing display follows trafficClock. WALK admits new pedestrians for 1.5 seconds. CLEAR reserves the rest of red for people already crossing. WAIT counts down to the next release.
- Test the slowest walker over 36 m if changing cycle times or curb positions. Watch for player and NPC overlap at the curb and check display legibility at low resolution.
- Each junction uses four batched meshes for traffic heads and pedestrian panels combined. Check actual GPU time with shadows enabled on hardware.

### Pedestrian clearance
- Reproduce at Midtown, x 18 and z 10.25. Stand on the eastern waiting spot through WALK. The walker should step sideways while facing the crossing, pass and ease back toward the route.
- footClearance takes route-relative distances. strideSide uses the visible torso heading. Tests cover stationary and moving walkers at 20–120 Hz.
- Check congested shelter entrances next. The walker cancels a blocked step and may still clip if boxed in. High-speed player contact needs a separate swept test.

### Resident arrival and greetings
- Compare work/film/localsA and localsC at Midtown and North Quay. Wave toward the waiting resident from x 15, z 10.25. One visible listener can respond after 0.32 seconds. WALK takes priority.
- ResidentQueue keeps the existing two requests per frame and preloads close rigs within nine metres of the switch. Direct travel can still expose loading delays. Profile on mobile before extending that radius.
- Close looks are chosen when the rig loads. A later player outfit change can still match an already loaded resident. Check the transition at 26–32 m and crowded service windows next.

### Sound and close-up foot placement
- The original 100 BPM Web Audio cue wraps after 38.4 s. Music volume is independent of effects. Check the transition on foot, at speed, in VOLT and near the piano. Probe mute during an active note and after returning from a background tab. The gain envelope must start at zero to prevent a transient on the first render block.
- Compare work/film/localsC and soundTown at Quay, Pier and Wave. Close pedestrians use the player leg solver, fading between 6 and 10 m. Profile crowds on hardware and inspect steep curbs, rapid turns and stair descents next.
- The city lawn and meadow use a warmer grass palette, softer grain and lower grazing sheen. Inspect sunset and rain before adjusting saturation further.

### Foot contacts
- Compare work/film/solesA and solesC with soles.json and shortSoles.json at Midtown and North Quay. The two sole patches share the body shadow mesh. The street height correction applies to pedestrians only.
- Player step audio follows half-cycle crossings. At 9.6 m/s the cadence is about 4.24 steps/s. Verify reversing and stair descents on hardware. The contact plane still approximates both feet with one surface height on steps.
- Keep the stance distance bounded when adjusting stride length. Inspect the last few metres before the next sidewalk section at the north bridge.

### Manta rider and shader clocks
- Compare work/film/mantaA with mantaE using manta.json. RideSide, RideTurn and RideBack follow the hull. Verify uTime against the simulation after rendering. Keep liveUniforms on animated ShaderMaterial instances so numeric updates reach the renderer.
- The Manta solver targets the tops of the tread ribs. Boot clearance, bank and landing compression are tested with Chloe. Check other body types and the translucent replay rider next. The replay still uses its original pose.
- Test both ramps on hardware. In particular inspect frame pacing in rain, wet deck reflections, and the height of the spray at speed. Run the mute check against elapsed audio time when the software renderer is under load.

### Bay Sprint replay contacts
- Compare work/film/rivalA and rivalC. RideSide, RideTurn and RideBack use a scripted ghost offset (+5 m X, +2 m Z) and a hull-relative camera. Pace uses the course recorder and chase camera. Check cold asset loading separately. The replay hull can appear before the visitor model loads.
- Live and replay riders share poseSkiRider. The shorter visitor sits 7 cm farther forward. Keep both wrist and ankle assertions when tuning. The replay track does not store landing forces.
- Sprint gates now answer centered hits with a rising ping up to streak five. Check on phone speakers and test the next avatar on both ramps. The contour shader depends on Three's normal fragment output, so inspect it after Three upgrades.

### Downtown grip and finish pass
- Compare work/film/sightsA with sightsB (GunCheck, GunRear, FPaim) and sightsC (GunPump and GunCycle). The camera follows a scripted on-foot shot at x=18, z=26. Reload and stroke clocks also drive short mechanical audio cues.
- The support point is 14.1 cm forward of the shotgun origin. Moving it farther forward stretched Chloe's arm at rest. Retest other rigs and steep pitch angles. The final round goes directly to the existing reload animation.
- The weapon finish shader uses the original palette IDs. Review them if replacing GLBs. Next inspect the fingertip silhouette near the trigger and the first-person sleeve mismatch on sleeveless outfits.

### First-person arms and jetty timing
- Compare work/film/cuffsA and cuffsD with cuffs.json. At the jetty, press N on arrival. The capture harness steps the fishing clock through launch and touchdown to keep the bite window open on software rendering.
- Keep the hand geometry in the mesh constructor. Setting it as a later prop skips Three's morph initialization. Check the six bare-arm outfits against their baked skin textures, especially at night. The first-person tint uses the Studio skin swatch.
- Verify the other weapons at steep aim angles and check sleeve changes on hardware. Cast audio follows the same .42 s release and .98 s touchdown as the float. Check reel level on phone speakers.

### Street light and ground contacts
- Compare work/film/gradeA with gradeC using grade.json. Walk, Town, Center and Dock use the same camera paths. Software rendering and fixed capture resolution do not establish hardware FPS.
- Layer 28 is for static casters only. Invalidate the depth cache after moving or removing any such geometry. Keep animated people and cars out. Performance mode skips the full-screen compositor.
- Check real mobile and desktop shadow bias, fast transitions into vehicles, steps and curb edges. Flat limb and chassis projections can cross changes in elevation. Review long shadows on sunset drives and shadow refresh cost during changing weather.

### Pier 01 rental window
- Compare work/film/pierOneA and pierOneC using pierOne.json (Dock, Service and Dusk). The additional Clerk shot in pierCheck.json looks straight across the counter. Check a cold fast-travel arrival on a throttled connection. Compact residents can still appear before their detailed replacements.
- The inner counter edge is at z 316.505, top y 2.46. Keep the wrist anchors in counterPose aligned if the shelf moves. Tests cover both imported skeletons and a full 60 Hz greeting. Check extreme torso turns and finger clearance on hardware.
- Recheck contact shadows along the dock edges in Performance mode. Next focus on continuity of face, costume and gestures during level-of-detail changes.

### Release-quality review — downtown to Pier 01
- Starting point 9aef808. Visual sample 4/10 against a shipped high-budget open world. Compare work/film/detailA and detailB with detail.json. Downtown had oversized aggregate, the pier changed faces at close range and the clerk lost facial detail in the canopy shade.
- Walk_001 at 704 × 396, unpainted 68 × 55 px patch at (630,260). Grayscale standard deviation fell from 16.27 to 8.91 on an 8-bit scale. This measures texture contrast only. Check grain and specular aliasing during rain and high-speed driving on hardware.
- Preloading the detailed hosts can fetch about 8.9 MiB before the pier is visited. Data Saver and reported 3G or slower skip idle loading. Check cold travel under throttling, especially when the browser omits connection hints. Test genuine low-detail versions of these same two rigs before reducing their range.
- Regrade of sampled visuals 5/10. Both full rigs were present in Dock and Service. Remaining gaps include stiff fingers, vacant shop windows, repeated towers and the thin horizon. Next compare the avenue on foot in both directions at midday and dusk. Driving feel, audio and hardware frame pacing were not graded in this visual pass.

### Boulevard glazing and palm contact
- From efe1cfd, sampled visuals 5 → 6/10. Art and density 4 → 5, materials and light 5 → 6, character fidelity and motion 5 → 5. Resting fingers improved, wider motion still stiff. Unscored driving, sound and hardware pacing. Software captures in work/film/windowA and windowB with windows.json, frame 001 of Walk, HotelEye, PalmaEye, ShopEye and Clerk. Use two frames per view. Crowd positions vary.
- The modeled rooms now show through the boulevard windows. The display and board batches add two draw calls when visible. Check oblique transparency and mobile overdraw. Vary repeated displays, reduce daytime glow upstairs and clear the Grand Hotel sign sightline. Next test walking inside from both directions and listen for the indoor ambience transition.
- Counter tests sample skinned vertices on both hands at three yaw angles. Open palm orientation is separate from weapon grips. Check individual finger poses during the return from a wave and test on other models before reuse.

### Grand Hotel and Palma entrance pass
- Baseline 03e09e8. See work/film/lobby.json and lobbyA, lobbyB at frame 001. Walk starts downtown. HotelEye, PalmaEye and ShopEye check glazing and the center sightline. Lobby and Surf use forward input. Desk and Clerk compare rotated shop and marina counter poses.
- Room mix uses real venue bounds on both sides. Chromium roomAudio.py measured the air filter settling near 295 Hz indoors from about 700 Hz at 20 km/h on foot. Meter reached zero on mute and resumed. Score index crossed 255 to 3 in a forced boundary check. Check perceived loop seams, volume balance and mobile performance on hardware.
- Sample grades before → after. World detail 5 → 6, lighting/materials 6 → 6, character motion and fidelity 5 → 6. The new concierge uses one shared appearance across venues. Vary uniforms and replace generic shelf blocks. Inspect the hotel beam across the rear sign, staff loading on cold arrivals and visitor pathing. Next rotate to vehicle collision and repair feedback. Driving and hardware performance ungraded.

### Downtown crash and repair
- Baseline 1205033. Reproduce with work/film/metal.json (metalA), metalCheck.json (metalB) and metalFinal.json (metalC). Drive uses W from the avenue. Wall uses W toward the hotel. Hit and Double invoke the game's impact handler at 36 m/s at chassis x -0.61 and +0.65, y .59, z 2.15. Repair dispatches repair-vehicle. Keep the probe in the capture harness only.
- Check both shallow scrapes and side drift on a hardware GPU. The shader holds two impact zones per face for dense imports. A stronger third contact can replace the weaker zone. Lighter models retain CPU deformation. Watch for aliasing of scraped paint and bumper clipping near posts. First trial had regular silver bands and was rejected.
- Chromium metalAudio.py checked left/right impact balance and centered repair with OfflineAudioContext. roomAudio.py checked mute, resume, volume and a forced loop wrap. Speaker quality, mobile pacing and true driving latency need hardware tests.
- Regrade for the sampled downtown drive. Crash presentation 4 → 6/10, materials and lighting 6 → 6, world detail 6 → 6. Two hits and repair gave 100 → 68 → 36 → 100 HP. Next separate lamp and glass damage from paint, then revisit marina collisions. Character motion and audio quality ungraded in this pass.

### Downtown lenses and marina fenders
- Baseline c197937. With work/film/cuffShot.py compare lensA (lensOriginal.json) against lensC (lensC.json, car) and lensB (lens.json, berth). Same impact positions as above. Drive B hit traffic at 83 HP, so reset before staged hits. For berth use slot 6 at (110,.2,341), heading π, speed 13, W. Both stop at z 333.765. Light and wave phase vary. Compare the rider to the bars, not world height.
- Glancing stops retain approach travel to 15 mm clearance. Signed rider compression peaks at 85 ms then settles by 500 ms. First stern pose exceeded arm reach. Retest both imported rigs under bank and stern load if changing seat offsets. hullAudio offline RMS .026 light and .038 hard. roomAudio verified volume, mute, resume and forced score wrap.
- Sample only. Downtown detail 6 → 6/10, berth character motion 5 → 5 (hands stay attached, stiff shoulders). No hardware frame pacing, speaker or handling grade. Next check dusk brake lamps, damage on smaller CPU meshes, shoulder follow-through and glancing dock contacts at hardware frame rates.
- Damage materials 5 → 6/10. Rejected lensB bumper cracks. LensC limits frosting near the air dam. Paint streaks still too parallel, and low fog lamps may miss cracks.

### Downtown and pier aim
- Baseline d50ee30. Reproduce with work/film/cuffShot.py and facepass.json (faceA → faceB). Enter downtown cold, W on foot, aim slot 0, portrait, pier slot 2 at sunset. Moving traffic, pedestrians and sailboats differ. Sampled world 6 → 6, character materials 5 → 6, pose 4 → 5. No handling, speaker or hardware pacing grade.
- Retained the character atlas roughness with a clamp. Check warm fabric and dark interiors next for excess fill. Initial high lift put the trigger forearm beyond 90° on two slots. Lower lift plus elbow tuck brings the three test poses under 60°. Check steep downward aim, scope still low at the pier, cupped palm and cheek contact across outfits. Avoid changes to fishing or handlebar targets.
- 154 tests passed. Chromium faceMix.py measured 36 windows each, music .15/.70 RMS .0026/.0168, silent 0, resume .0058 and forced wrap index 3. Check audible seams on speakers.

### Shoulder and midnight lighting
- Baseline dd4ac38. work/film/cuffShot.py with sightpass.json for sightA and B (cold downtown W, scoped profile, midnight portrait, sunset pier). sightfinal.json repeats the two profiles for sightC. Traffic, boats and moonlight vary. B placed the face too close to the eyepiece. C eased neck pitch and added 29 mm to scoped reach. Default rig head joint moved from z −.335 to −.374 m in rifle space. This is a clearance proxy, not a measured pupil position.
- Tests exercise 30/120 Hz aim and release on Chloe. Check downward pitch, other body sizes, finger curl, scope camera and dark interiors next. Chromium sightAudio.py checked both reload clicks. faceMix.py observed RMS .0026/.0154 at .15/.70, wrap to 3, mute 0 and resume .0065. No speaker, driving or physical GPU grade.
- Sample scores only. Downtown detail 6 → 6/10, midnight character light 5 → 6, scoped pose 4 → 6. Scope closer to eye height, hand still mitten-like. 155 tests passed.

### Third-person grip detail
- Baseline 694bf66. work/film/cuffShot.py palmcheck.json for A/B (cold W and scoped profiles), palmfinal.json C with FPaim service and palmdetail.json D for final close-ups. B had grey fingers, C exposed old skin. D uses the wrist taper and underside grip. Scope hand articulation 3 → 5/10, arm shading 4 → 4, downtown density 6 → 6. Traffic and boats vary.
- Six bare-arm outfits eligible on wrist-only rigs, slots 0–2. Check the switch above .90 aim weight on other bodies, especially extreme pitch. Watch oversized palms, wrist seams, thumb clipping and shadow cost from two meshes. Next investigate arm bands separately. Reducing normal-map strength did not solve them and was reverted.
- 156 tests. Actual Chloe rig checked for wrist distance, release, pump and stow. Chromium faceMix.py showed volume RMS .0025/.0115, mute 0, wrap index 3 and resume .0077. Speaker quality, handling, hardware pacing ungraded.

### Running and standing jumps
- Baseline d226094. Cold Sprint and side views in work/film/cuffShot.py leapA leap.json then leapB/C leappass.json. At 50 ms steps press Space on frames −4, 11 and 26 of Chain while holding W down the boulevard from (18,26). Both runs paid 2500 → 2540 once. Three jumps of 3 m or more with .45 s between landing and the next launch earn 40 chips and 4 s speed in Free Roam and World Tour. Miss and start again immediately.
- Sampled jumps only. Pose 3 → 6/10, landing response 4 → 6, shadows 4 → 5, world detail 6 → 6. A snapped down from 1.75 cm while descending. B retained the last integration step, C added stationary tuck and stronger contact fade. Shadows remain subtle at the apex. Moving pedestrians and boats vary.
- 159 tests. Chromium faceMix.py checked volume, mute, resume and forced loop. No driving, speakers or hardware frame grade. Next test mobile retries and edge drops, improve landing recovery at low FPS and revisit arm shading and the wrist seams.

### Grip and contact shadow review after 7cb31a4
- Chromium SwiftShader, cuffShot.py wristpass.json at 704×396. Cold downtown walk (18,26), slot 2 both sides, sunset pier (110,324). A to C world detail 6→6, arm material/light 4→5, hand articulation 4→5. These scores cover the samples only. Traffic and the passing sailboat vary.
- B reduced palm size and corrected the Chloe arm atlas but left blocky elbow shadows and a sharp wrist. C widened the heel and scaled contact ray travel and depth bias together near the lens. 160 tests including trigger wrist distance. faceMix checked output levels, mute/resume and loop wrap. Driving, listening quality and hardware pacing ungraded.
- Next address visible wrist seams, rigid support fingers, shirt shading and check close contact shadows in vehicle interiors. Recheck mobile landings and retries.

### Shoulder clearance review after 173c6c2
- SwiftShader 704×396, cuffShot.py knuckle.json, A/B/C. Cold walk (18,26), GunScope and GunPump, sunset GunBay (110,324). World detail 6→6, character materials 5→5, weapon poses 4→5 in these samples. Traffic and sailboat vary.
- B cleared the chest but missed scoped alignment by 49 mm. C leaned the torso, advanced the support grip and narrowed finger spread. Pump elbow moved from 72 to 175 mm off center at .12 rad in the rotated Chloe test. 160 tests passed, including six pitches across three slots and 30/120 Hz optic recovery. Audio signal responded to gain, mute, resume and forced loop wraps. Listening quality, driving and hardware pacing ungraded.
- Wrist seam and stiff support fingertips remain. Check first-person pump travel visually next, then NPC clearance on downtown sidewalks and vehicle interior shadows.

### First-person support arm after cb7990a
- Chromium SwiftShader 704×396, cuffShot.py flow.json A/B/C. Cold walk and slot 1 at (18,26) then sunset (110,324), yaw 0. Set 5/8, fire after frame zero, sample every five 50 ms steps. Street detail 6→6, first-person materials 4→5, support pose 3→5. Traffic varies.
- B bent the elbow and added the gauge. C aligned the dial and scattergun hand to the sloped handle. 161 tests. dial.py checked texture revisions and low, reload and filled colors. faceMix.py checked gain, mute, resume and three forced loop wraps.
- Still simplified fingers and forearm shading. Check clipping in heavy reloads, controller aiming, NPC sidewalk clearance and vehicle interior shadows next. Driving, listening quality and hardware frame pacing ungraded.

### First-person vehicle review after bf331e2
- Chromium SwiftShader 704×396, cuffShot.py wheel.json A/B and helm.json C, downtown approach and turn, coastal sunset and pier ramp. Select camera 1 after ski rental for helmSki.json. Traffic varied enough to change the downtown path and collision outcome. Cockpit materials 2→5, driver animation 1→4, street detail 6→6. Driving feel, hardware pacing and listening quality ungraded.
- B exposed thumb occlusion, C split the displays. Lowered the ski bar after a first-person check. 164 tests including steering convergence, finite geometry and bar clearance. verifyWheel.py checked reverse, damage and texture caching. faceMix.py checked volume, silence, resume and three forced wraps.
- Next check gauge timing (ski capture showed 85 km/h vs 88 at frame end), edge clipping under sharp helm input, cabinet proportions on narrow displays and NPC sidewalk clearance. Cabins still shared across vehicle variants. Aircraft unchanged.

### Instrument timing and jet ski review after a6ce705
- SwiftShader 704×396, cuffShot.py dashpass.json A/B/C. Cold walk, downtown night acceleration, sunset coast and jet ski ramp. Select first person after ski rental. Compare speed text at paint with rounded vehicle km/h. Sampled feedback 4→6, ski dashboard 3→5, glove visibility 4→5, street detail 6→6. Traffic differs. Handling feel, hardware pacing and listening quality ungraded.
- Seven readings lagged 3–5 km/h in A, all matched in B and C after ordering the driver update between physics and rendering. C moved trim clear and added bow and boost meter. 165 tests, verifyBoost.py checked the dial with simulated boost durations, faceMix.py checked gain, mute, resume and forced wraps.
- Next verify boost pickup on course and visibility at full lock on narrow screens. Gloves still rigid. Revisit pedestrian clearance and repetitive building fronts downtown.

### Grand Central entrance review after 3f611af
- SwiftShader 704×396, cuffShot.py avenue.json A/C. Cold walk from (18,26) toward the shelter, HotelEye, PalmaEye, Stop and Clerk. Street detail 5→6, storefront materials 4→5, marina clerk pose 5→5. Driving, listening quality and hardware pacing ungraded.
- B partly covered the hotel sign. C shortened the canopy and replaced duplicate signs with brass trim. passage.py measured 2.15 m hotel and 2.04 m Palma opening widths. 166 tests including head-on shelter encounters at 20/60/120 Hz. faceMix.py covered volume, silence, resume and forced loop wraps.
- Next inspect clerk wrist contact and idle response, the remaining repeated retail shelves and crowded sidewalk encounters. Shelter dodge checks cover near-center approaches, not all crowd paths. Monitor the larger sign texture on mobile.

### Rental desk after e62d5ff
- SwiftShader 704×396, cuffShot.py desk.json A/C. Cold walk (18,26) with W, then kiosk from (115.3,2.96,318.5), wrist profile (114.7,2.74,317.22) and greeting from the right. Downtown detail 6→6, rental counter materials 3→4, server hand pose 3→5. Driving, hardware pacing and subjective audio ungraded.
- B over-rotated the left forearm and sank the palm 7 mm. C limits each arm separately. 166 tests passed including palm contact, wrist rotation and wave continuity. faceMix verified level changes, mute, resume and one forced wrap.
- Next check the wave crossing the face from off-axis, rigid fingers and glossy forearms. Inspect downtown counter staff at oblique angles and test pier arrival on mobile.

### Host greeting after da77dac
- SwiftShader 704×396, cuffShot.py desk.json helloA/C. Cold downtown W walk (18,26) street detail 6→6. Marina greeting from visitor (117.5,318) 3→5, skin surface 3→4. B looked flat. C restores some highlights and delays the wrist beat by 51 ms.
- 166 tests including >16 cm horizontal head-to-wrist clearance during raised waves at .33 rad on both server rigs. faceMix verified volume, mute/resume and one forced wrap. Driving, listening quality and hardware pacing ungraded.
- Next check warm clothing and darker complexions under night lighting. Test the rotated downtown hosts from both sides and replace rigid open fingers with articulated motion.

### Grand Central counters after 1ca8e7a
- SwiftShader 704×396, cuffShot.py host.json A/C. Cold W walk (18,26) street detail 6→6. Hotel (28,5.04,25.3) close and Palma (-28,5.04,26.7) sunset interiors 2→4, host presentation 3→5. Marina clerk checked. Driving, listening quality and hardware pacing ungraded.
- B still clipped hotel lettering. C moved the sign below the beam and added pendant fill and a nod. 167 tests passed. faceMix covered level, forced wrap, mute and resume.
- Next trace the gold beam, reduce Palma counter glare, check the stiff wave from behind the shoulder and vary host faces. Remaining shops still repeat generic shelving.

### Bay Sprint rider after 1ef5e05
- SwiftShader 704×396, cuffShot.py skiView.json A/C. Downtown chase (-4.5,143) detail 6→6. Ski launch (114.4,326), ramp (114.4,339) and side camera (2.5,1.55,1.2). Ski finish 4→5 and rider presentation 4→5. Three ramp samples matched position and speed. Handling, hardware pacing and listening quality ungraded.
- B showed shirt clipping. C adds chest volume. 167 tests including hip and shoulder alignment through 42 pose cases. faceMix level, mute, resume and forced wrap passed. Capture worker logged a closed target on shutdown after saving all images.
- Next check fit on larger outfits, grip curl and ramp landings. Vest is third-person player only, one extra mesh. Revisit the downtown gold beam and Palma glare.

### Marina wake after 2ae25ea
- SwiftShader 704×396, cuffShot.py foam.json A/D. Cold chase (-4.5,143) street detail 6→6. Launch (114.4,326), boosted left (178,495), side and sunset. Water 4→5, rider presentation 5→5. Same turn XZ and speed samples, different wave phases. Handling, listening quality and hardware pacing ungraded.
- B left dotted spray. D distributes mist and droplets across the cycle. 168 tests and build passed. faceMix covered gain, mute/resume and forced wrap. Baseline capture reported browser shutdown after all frames saved.
- Check underwater horizon, reverse spray and transition from airborne to afloat on hardware. Remaining issues include broad foam at speed, stiff grips and occasional downtown traffic overlap.
