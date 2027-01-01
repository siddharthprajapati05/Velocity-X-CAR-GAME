# Zero Gravity

For offline play, run `npm run build` and open **Zero Gravity.html** directly in a WebGL 2 laptop browser. All twelve GLBs, Three.js and the Draco and Meshopt decoders are included. The game includes [model credits and licenses](public/models/cars/SOURCES.md) in its offline notices.

## Deploy the web game

Run `npm ci --include=dev` and `npm run build:web` with Node.js 22.13 or newer. Use `npm run preview` to check the production site over HTTP. Publish only `dist/`. The standalone HTML is for offline play and is generated separately.

| Host | Setup | Build | Publish directory |
| --- | --- | --- | --- |
| Vercel | Import the repository root containing [vercel.json](vercel.json) | `npm run build:web` | `dist` |
| Render | Create a Blueprint from [render.yaml](render.yaml) or choose Static Site | `npm ci --include=dev && npm run build:web` | `dist` |

Include all source modules, images, GLBs, notices, lockfile and root configuration files in the repository. Keep the original GLBs in `public/models/cars/`. The build losslessly compresses them into individually versioned files. The garage starts with one car. Circuit code and textures load when a drive opens. The first visit to a circuit or car still requires a download and local WebGL work.

Both configurations cache content-hashed files under `/assets/` for a year. Leave `index.html` and `notices.txt` outside that rule so updates can reach returning players. Serve the generated `.bin` files as ordinary binary data. The game handles decompression. The static site needs no backend.

## Main menu

**Home** opens on the Lamborghini Aventador. Use the arrows to change cars, select **Garage** to customise your car or choose **Play** to see all modes. **Quick Play** and **Time Trial** both open the map picker. Press **Esc** to step back. Open **Controls** below Career on Home or from the top navigation for the key guide.

Drag the car on Home to rotate it and tilt the view. **Orbit** pauses or resumes the slow camera movement. The headlight button and **H** switch the lights, and the reset arrow restores the starting angle. Automatic motion starts paused if your device requests reduced motion. The main menu shows available cars and circuits, career progress and credits. Press **Enter** to open Game modes. The progress bar there shows how many events you have cleared.

Open **Maps** from Home or the top navigation to preview all ten locations. **Alpine Circuit** is selected each time the map picker opens. Switch between **Quick Play** and **Time Trial** without losing your selection. The six playable circuits show a route outline and starting point. London, Paris, Dubai and Rio de Janeiro are previews.

Select **Career** from Home or Game modes to start a six-event season. For a solo score challenge, choose **Game modes → Drift Rush**. All twelve cars remain available outside Career.

**Multiplayer** and **Speed Trap** are menu previews. Choose a lobby size or checkpoint count, then select **Choose map**. Choices last until you reload. Online matchmaking and gameplay for these two modes are unavailable.

## Starting a drive

Each drive or retry opens directly in the driving view. Hold **W** or **↑** to launch a solo run or start the race countdown. You can hold the key while the five opponents load. The countdown begins as soon as the grid is ready.

## Race graphics

Press **Esc** during a drive and adjust **Race graphics**. Resume to see the full view. Settings apply across all six circuits and save in the browser when local storage is available.

| Quality | Approximate race pixel cap | Effects |
| --- | ---: | --- |
| Low | 0.82 million | Lighter weather, lighting and colour grading. Disables bloom, extra mirror passes and motion blur |
| Medium | 1.28 million | Adds bloom, track mirrors where available and optional speed blur |
| High (default) | 1.92 million | Adds screen-space ambient occlusion, sun shafts, multisampling and live reflections |
| Ultra | 3.60 million | Highest resolution cap, more particles, stronger edge smoothing and more shading samples |

**Time of day** offers Daylight, Golden hour, Night or a 145-second cycle. **Weather** offers Clear, Storm or Dynamic, with weather fronts that build and fade. The cycle and dynamic weather are enabled by default. Clear keeps permanent scenery such as volcanic eruptions, cherry blossoms and existing puddles. Weather changes visibility and tyre spray without changing grip or race timing. Pause freezes the cycle. Restart resets its clock.

Try Night and Storm in Japan for lantern reflections on the lake road, or take a rainy run through Neon Harbor past the illuminated wheel. New York has lit windows and wet streets, Alpine has blowing snow, Desert Mirage has windblown sand and Caldera Run has airborne ash. Tunnel cover reduces exterior weather. **Motion blur** controls peripheral speed streaking and the crash camera blur. The initial setting respects the device's reduced motion preference.

The renderer uses a floating-point scene buffer where supported, with a standard colour buffer fallback. Live car and wet-road reflections sample a lower-resolution view of the previous frame. Offscreen scenery relies on the track's environment map and existing local mirrors.

## Starting and overtaking

In Quick Play, Career races and Elimination, hold **W** or **↑** to start the countdown. For a **perfect start**, tap **N** once when the marker reaches green in the final 0.4 seconds. Keep accelerating through GO for a 1.1-second boost. An early tap leaves you with a normal start.

To catch a rival, stay directly behind them within 36 m at about 80 km/h or faster. Blue air trails and the **Slipstream** meter appear. Follow the same car for one second. When the trails turn green and **PULL OUT** appears, steer into a clear lane while holding the throttle for a **Slingshot** boost. Watch for rivals changing lanes to pass slower cars.

Both boosts last up to 1.1 seconds and cost no nitro. Lifting off, braking or jumping ends the boost. Pressing **N** with charge available switches to regular nitro. Boosts do not stack.

In Quick Play, finish within 0.25 seconds of a rival to see a **Photo finish** shot. The display shows the closest rival and how far ahead or behind you crossed. Career races report the margin on the event results screen. Elimination still decides each round by distance.

## Elimination

Open **Game modes → Elimination**, pick a 15, 20, 25 or 30-second interval and select **Choose map → Neon Harbor → Start Elimination**. Hold **W** or **↑** through the countdown. The timer starts at GO. Each time it expires, the driver in last place drops out. Stay ahead for five rounds to win. Your position counts distance across all laps, so keep driving past the checkered line.

Watch the timer for a red last-place warning. All six circuits support Elimination.

## Drift Rush

Choose a bronze target of 30,000, 35,000, 45,000 or 55,000 points. Pick any of the six circuits and finish one lap. Silver requires 125% of the target and gold requires 150%.

At 30 km/h or faster, hold **Space** and steer into a turn. Keep **W** held to sustain speed. Each 700 base drift points in a chain raises the multiplier by one, up to ×5. Continue sliding or start another slide before the three-second bar empties. Hitting a barrier breaks your chain immediately. You keep the points already earned. The finish screen shows your medal, score, peak multiplier, lap time and personal best for the car and track.

## Career

Start with the 2021 BMW M3 (G80). Select **Start event**, then hold **W** to launch. Clear each objective to unlock the next event and earn credits (CR). Replaying a cleared event successfully pays 25% of its original reward. Open **Career cars** to buy and select a car or switch between cars you own. Win the Manhattan final to unlock the Koenigsegg Jesko.

| Event | Track | Goal | First clear |
| --- | --- | --- | ---: |
| First tracks | Alpine Circuit | 4th or better | 2,000 CR |
| Alpine slide | Alpine Circuit | 2,500 drift points | 3,000 CR |
| Midtown sprint | New York | 3rd or better | 4,000 CR |
| Skyway drift | New York | 10,000 drift points | 5,000 CR |
| Summit duel | Alpine Circuit | 2nd or better | 6,000 CR |
| Manhattan final | New York | 1st | 8,000 CR |

In Career, Drift Rush and Elimination, press **Enter** at the results screen to return to the event menu or select **Retry** or **Garage**. During a run, **Esc** then **Enter** leaves the event without awarding credits.

Career progress, credits, purchases, car selection and Drift Rush records save in local browser storage. Use the same browser profile and file location to keep your save. If browser storage is blocked, progress lasts for the session.

## Choose map

**London**, **Paris**, **Dubai** and **Rio de Janeiro** are visual previews. [Preview artwork and generation prompts](src/map-previews/README.md)

Select **Neon Harbor**, **Alpine Circuit**, **New York**, **Desert Mirage**, **Caldera Run** or **Japan** in Quick Play, Time Trial, Drift Rush or Elimination and click the start button. You can also press **Enter** when the map screen first opens. **Esc** returns to the previous screen.

## Japan

Choose **Time Trial → Japan → Start time trial** for a solo drive or **Quick Play → Japan → Start race** for five opponents. This fictional 12 km loop through the Fuji Five Lakes region has 16 turns, 14 jump ramps and 158 nitro pickups. Choose a side at each of six bridges. Both branches rejoin before the next bend. After the red suspension bridge at Lake Yamanaka, climb through the volcanic rock cuts to Fuji Pass, 185 m above the starting grid. Watch for red braking bands on the descent. [Scenery and texture sources](src/japan/ASSETS.md)

## Neon Harbor

Choose **Quick Play → Neon Harbor → Start race** to race along the beach. The 3.2 km loop has eight turns, 37 nitro pickups and a cable-stayed bridge over the ocean. Follow the white road markings past the Ferris wheel and the container cranes. Shallow puddles dot the asphalt without affecting grip. Look for families under striped umbrellas among the palms and evergreens. The harbour has 29 vessels, including motor yachts by the starting straight and a 269 m cruise ship off the long bridge. Five crane yards hold stacks of corrugated freight containers.

## Caldera Run

Choose **Quick Play → Caldera Run → Start race** for a 10 km race through eight turns with five rivals. The course is also available in Time Trial, Drift Rush and Elimination. Drive across three elevated bridges over the lava lake. Eruptions, flames and glowing cracks are visual effects and do not slow the car.

Steer left or right before the divider at 1.60, 2.82, 4.58 and 6.26 km. Both routes have nitro pickups and jumps. The roads rejoin at 2.42, 3.64, 5.70 and 7.94 km. The first and last forks cross suspension bridges. The second winds through the cliffs and the third crosses a cable-stayed bridge. Press **V** to see all four splits on the circuit map.

Build speed before each striped ramp. Above 57.6 km/h the car leaves the lip and lands automatically. The seven jumps are at 240, 1,930, 3,150, 4,940, 6,550, 7,440 and 8,590 m. Look for a red nitro pickup 105 m before each jump.

The first tunnel runs from 550 m to 1,180 m. The first car to reach the glass shatters it for everyone. Only that car loses 5 km/h, stopping at zero for slower approaches. Nitro stays active. If you break the glass, you’ll feel a brief camera jolt. If a rival breaks it first, you can drive through at full speed. Restarting from the pause menu resets the gate and the pickups.

Lava moves through branching cracks in the dark asphalt. Firelight plays across the cars as they pass the basalt cliffs. Inside the tunnel the lighting shifts to blue. Scattered wet patches cover about 30% of the road and reflect the cars and nearby lights. The remaining asphalt stays matte. Reflections fade on steep slopes and during jumps to avoid misalignment.

[Route and jump physics](src/caldera/route.ts) · [Road and bridges](src/caldera/road.ts) · [Volcanoes and lava](src/caldera/eruption.ts) · [Glass](src/caldera/glass.ts) · [Texture credits](src/caldera/ASSETS.md)

## Desert Mirage

Choose your line before each fork. Hold **A** or **←** to move left, or **D** or **→** to move right. The road guides you through the connecting curves as you steer within the selected carriageway. All four combinations share an 8,000 m lap measured along the 3D route. Your own driving distance varies with your line.

| Split | Left | Right | Merge |
| ---: | --- | --- | ---: |
| 250 m | Canyon bridge | Winding gorge under the bridge | 1,250 m |
| 3,550 m | Mountain ridge | Village and palm oasis | 4,550 m |

The sandstone tunnel runs from 1,730 m to 2,730 m. There are 13 nitro canisters inside the tunnel and six on each branch, with 95 across the map. Tap **N** after collecting charge to boost. In Quick Play the other five drivers compete for the same pickups. Carry speed over the striped ramps at 5,730 m and 6,250 m to jump.

[Route geometry](src/desert/route.ts) · [Scene](src/desert/scene.ts) · [Generated artwork and prompts](src/desert/ASSETS.md)

## Garage

Home, Garage and Career list cars from lowest to highest in-game top speed without nitro. Select a thumbnail or press the left and right arrow keys. Drag to orbit, scroll to zoom, or choose **Side view**.

**In-game specs** shows straight-line top speed without nitro, the 0–100 km/h time and the braking distance from 100 km/h. Cornering grip is the lateral acceleration used by the turn assist. The panel also shows the engine cylinder count, automatic gearbox, nitro speed limit and full-tank duration. These values describe the game’s driving and sound models.

Select **Paint** in the Garage. Choose **Body** for the main paint or **Accents** for the second color, such as the Chiron’s stripes and matching interior trim or the Aventador’s carbon panels. The Supra has body paint only. **Restore body** and **Restore accents** reset each area independently.

Choose one of eight colors or use the multicolor **+** to open your system color picker. Move **Shade** left to deepen the color or right to lighten it. The center gives the base shade. Choosing a new color centers the slider. Switch between **Gloss**, **Satin** and **Matte** to change the reflections while keeping your shade. Both finishes travel with your car into races and time trials. The Supra starts in gloss black and the Aventador in Solar orange. Saved paint choices take priority.

Each car has its own saved paint in browser storage. If storage is blocked, the selection lasts for the current session. Collection thumbnails remain monochrome. [Showroom background and generation prompt](src/SHOWROOM.md)

## New York

Drive an 8 km lap through a fictional Manhattan. Leave Times Square, head through Midtown Tunnel, follow the waterfront and loop back through Battery Tunnel. The sector signs and streets are inspired by New York. This is a racing layout, with ten bends and two tunnels.

| Fork | Choose a road | Merge |
| --- | ---: | ---: |
| 1 | 350 m | 950 m |
| 2 | 2,500 m | 3,100 m |
| 3 | 5,400 m | 6,000 m |

Use **A** or **←** to line up on the left for the elevated Skyway. Stay on the right with **D** or **→** for the shorter Lower Rd. Straighten before the split. The game follows the bridge crossover while you steer within the carriageway. Take the striped ramp at speed to jump on each bridge. Both routes count toward the same 8,000 m timing line.

Taxis, sedans and SUVs share the middle lanes in all playable modes. Watch for lane changes and steer around slower cars. Hitting traffic knocks the cars apart while you keep most of your speed and any active boost. The right curb lane still carries ambient traffic. Race opponents and traffic use both decks. The HUD shows distances to forks, ramps and merges. Blue dashes on the map mark the bridges and tunnels. Session bests are separate for each map, car and mode. The controls below work on all six maps.

[New York route](src/nyc/route.ts) · [Scenery](src/nyc/city.ts) · [Texture sources and prompts](src/nyc/ASSETS.md)

## Alpine Circuit

Race a 6 km lap past snow-covered firs, granite outcrops and a reservoir. Follow the amber chevrons around ten bends and cross the raised steel bridge.

The Atal Tunnel-inspired mountain passage runs from 940 m to 1,940 m. Look for green lane arrows above the entrance. Snow collects across the open road, and meltwater reflects nearby cars, firs and sky. The road stays dry inside the tunnel. Snow and water are visual effects and leave handling unchanged. Contact shadows follow every car, including up and down the bridge ramps.

Corner assistance uses the bend radius, car handling and available braking distance. Hold the turn key through a bend and release it as the road straightens. [Circuit and scenery credits](src/trial-assets/SOURCES.md)

- **Time Trial** or **T** opens the map picker for a solo timed lap.
- **Quick Play** or **Enter** from the garage or mode selector opens the map picker for a race against five opponents. After starting the race, hold **W** or **↑** through the three-second countdown. The clock starts at GO and your position locks when you cross the finish line.
- In Quick Play, Elimination and Career races, the five drivers normally aim for 272–300 km/h on clear straights. When more than 55 m behind you, they accelerate harder and can boost through bends at up to 350 km/h. They check gaps ahead and behind before changing lanes to pass, collect nitro or line up for a turn. Drivers save charge when comfortably ahead.
- Press **Esc** or click **Pause** to freeze the race. Choose **Resume**, **Restart**, **Return to Garage** or **Return to Home**. Career, Drift Rush and Elimination also offer a return to the event menu. Use the mouse or press **↑ / ↓** and **Enter** to select an option.
- While paused, press **R** to restart, **G** for the garage or **Home** to return home. These shortcuts are disabled while driving. Best times are tracked separately by car and mode until the page reloads.

| Laptop key | Action |
| --- | --- |
| W or ↑ | Accelerate |
| S or ↓ | Brake, then reverse after a brief stop if held |
| H | Switch headlights on or off in the showroom and on track |
| A / D or ← / → | Steer |
| Space | Drift while steering at speed, or use alone as a handbrake |
| N | Tap on green for a perfect start during the countdown. While racing, tap to boost, then tap in the purple window for Shockwave |
| Q / E | Queue a barrel roll / flat 360 on approach to a jump or early in the air |
| C / Shift + C | Next / previous camera |
| 1–5 | Chase, Offset, High, Hood, Bumper |
| 6–9 | Low Chase, Roof, Fender, Drone |
| B | Hold for rear view |
| V | Switch between GPS and the full circuit |
| M | Mute or unmute driving sounds |
| R | Restart while paused |
| Esc | Open the pause menu or resume |
| Home | Return to the home screen while paused |
| G | Return to the garage while paused |

The headlights start on and brighten inside the tunnel. Brake lights respond to braking, the handbrake and automatic corner slowdown. The foot brake applies up to 20% more braking force at speed and holds at zero for 0.18 seconds before reversing. A new reverse press while stopped responds immediately.

### Cameras and race map

Switch cameras while driving with **C**, **Shift + C** or the number keys. You can also click the camera name at the bottom of the screen. **6** sits close behind the car, **7** looks over the roof, **8** rides beside the left front wheel and **9** looks down on the pack. Release **B** to return to your selected view.

The top-right map shows the full circuit when you start an event. Press **V** or click the map footer to switch to close-up GPS, which rotates with your direction of travel. The arrow and distance above it show the next turn, then the finish on the final straight. Coloured lightning bolts mark available nitro and disappear when any racer collects them. Blue dashes mark tunnels and New York bridge sections.

Both maps show your car in yellow, opponents in red, a chequered finish line and the percentage of the lap completed. When a rival comes within 90 m, a separate radar shows nearby opponents and its current radius in metres.

### Nitro

Drive through floating lightning canisters in a time trial or race. The first yellow pickup is in the centre of the start straight at 50 m (65 m in Japan). Look for rows of canisters in the side lanes when a rival takes the centre one. The lower-left gauge starts empty and shows the charge you have collected. Tap **N** once to boost. The car accelerates automatically until the gauge runs out. Brake or use the handbrake to stop boosting and save the remaining charge.

| Pickup | Added charge | Boost time |
| --- | ---: | ---: |
| Yellow | 30% | 1.8 s |
| Blue | 50% | 3.0 s |
| Red | 75% | 4.5 s |

Blue exhaust flames follow the tailpipe positions on each car. Their length and brightness change with speed and boost, and wet patches reflect the flames.

A full gauge gives **6 seconds**. Pickups can extend an active boost up to the 100% limit. Solo pickups are single-use. In races, the first car with room in its tank takes the canister. It reappears once after 1.5 seconds if the car has moved clear. Rivals start empty and show blue exhaust flames while boosting. Restarting restores the pickups. Your nitro keeps accelerating through turns up to **350 km/h**. Steering assist stays on, and automatic corner braking resumes when the boost ends.

### Shockwave and stunts

Tap **N** to boost. When **TAP N NOW** appears, tap **N** again. The window opens 0.30 seconds after the first tap and closes at 0.70 seconds. You get one attempt per boost. Purple flames and speed trails signal Shockwave. It doubles the charge consumption for up to **1.6 seconds**, increases acceleration and makes knockdowns and smashing nearby props easier. The speed limit stays at 350 km/h. Any remaining charge continues as normal boost.

Try **Time Trial → Alpine**. Accelerate and steer toward the turquoise arrows on the left. The first ramp ends at 115 m. When the ramp prompt appears, press **Q** for a barrel roll or **E** for a flat 360. You can also trigger a move early in the air if there is enough time to finish. Choose one stunt per jump. Straighten up for the landing to earn an extra 10%.

| Action | Nitro earned |
| --- | ---: |
| Break a cone, crate, barricade or glass panel | 3% |
| Pass close to a rival or traffic without contact | 5% |
| Drift continuously | 5% per 25 m, up to 20% |
| Perfect landing | 10% |
| Flat 360 | 15% |
| Barrel roll | 20% |
| Knockdown | 25% |

Rewards fill the same gauge as pickups, up to 100%. A barrel roll with a perfect landing earns 30%. Racers share breakable props, so only the first hit counts. Restart to restore them.

### Knockdowns and wrecks

Close quickly on a rival, make a hard side hit, or tap **N** and strike while boosting. **KNOCKDOWN** follows the rival for about 1.2 seconds at 30% speed. Keep steering during the shot. The camera returns to your selected view. Light contact leaves scuffs and can unsettle the car.

A head-on collision, a severe hit, or landing upside down triggers **WRECKED**. After two seconds, your car returns to the same stretch of road facing forward. You have 1.5 seconds of protection while you accelerate. Pause freezes either sequence. **M** also mutes impacts.

### Drifting

Reach **30 km/h**, then hold **Space** and steer with **A** or **D**. Keep **W** down to maintain speed, or ease off the gas to slow the slide. Release **Space** and straighten the wheels as you exit the bend. For the first right turn, try **W + D + Space** around the 230 m mark.

The rear tyres leave two tracks and a smoke trail. The front wheels countersteer automatically. Forward distance and slide angle earn drift points in every mode. The total stays on the HUD until you restart and does not change the race standings.

Engine, tyre and wind sounds run locally in Web Audio. Accelerating brings out the intake growl, with a brief dip on each upshift. Braking adds tyre friction and a short rise in revs on downshifts. The tyre sound fades as you stop and cuts out during jumps. Press **M** to mute or unmute. Pausing silences the drive and returning to the garage stops it.

All twelve cars retain their source proportions in the showroom and on track. Each model uses one uniform scale to match its in-game length, including its wheels, lights and exhaust outlets.

The track uses fixed-step arcade motion with steering assist, drag, barrier contact and individual acceleration, braking and steering presets. Side swipes push cars apart while preserving speed along the contact surface. Rear-end impacts transfer speed to the car ahead. Times are simulated. In the game, the Porsche 911 GT3 RS measures 5.28 m, the BMW M3 measures 5.082 m, and the Audi R8 measures 5.06 m. The Ford Mustang and Nissan GT-R R35 each measure 4.62 m. The Bugatti Chiron measures 4.532 m. All other cars measure 4.4 m. Front wheels pivot with steering input, and all four wheels roll with the car's movement. The crash model uses estimated masses, normal impact speed, angular motion, gravity and a damped suspension. Panel dents and scratches are rendered on the car and clear on recovery or restart.

- [Car models, attribution and sources](public/models/cars/SOURCES.md)
- [Catalog and rotations](src/cars.json)
- The full artwork archive includes the monochrome comparison render `Cars.png`.
- [Race logic and opponents](src/race.ts)
- [Driving parameters](src/driving.ts) and [impact tuning](src/impact.ts)
- [Winter scenery](src/circuit-scenery.ts), [road geometry](src/alpine-road.ts) and [texture sources](src/trial-assets/WINTER.md)

## Development

Use Node.js 22.13+ and npm. On a drive without symbolic link support, install with `npm ci --no-bin-links`. The scripts call the local tool files directly.

- `npm run dev` starts Vite.
- `npm run build:web` checks TypeScript and builds the hosted edition in `dist/`.
- `npm run build` also regenerates the standalone HTML.
- `npm test` compares the embedded models with the GLBs, decodes geometry, simulates races and drift challenges, checks career progression and saves, and exercises the menus, track and input handlers. Build before testing. The Node tests use image header checks and a stand-in for the browser renderer.

[Third-party notices](THIRD_PARTY.txt) accompany this project. Check asset provenance and vehicle branding permissions before publishing.
