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
