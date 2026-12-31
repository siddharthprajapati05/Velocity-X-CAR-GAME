# Home and Garage

Home uses [light menu artwork](../ui/light-showroom-menu.png) based on the supplied [showroom artwork](../ui/Zero%20Gravity%20Supra%20Showroom.png). [Home styles](home.css) position the car selector and four menu buttons in the artwork’s 1672 × 941 coordinate system. Portrait layouts stack the buttons below the showroom. Home opens on the Lamborghini Aventador and renders the selected 3D car with its saved paint.

[The Home camera](showroom.ts) fits the projected outline of the selected car as the player rotates it. It reuses the driving mirror camera for the marble reflection, which is disabled on Low. The showroom window lights are captured once for paint and glass reflections. The Home orbit is independent of the Garage camera.

## Waterfront background

The built-in imagegen tool filled in the showroom hidden by the menu in the supplied artwork. [The clean background](../ui/waterfront-showroom.png) extends behind the car and all four buttons. The light menu illustration supplies the logo and button artwork. CSS draws the selector arrows.

### Prompt

Edit the supplied 1672 × 941 racing game screenshot into a seamless full-width clean background plate. Inpaint away ALL four large menu buttons on the right (Garage, Play, Maps and Career), including their cars, trophy, miniature map, words, borders and backgrounds. Continue the EXISTING left-hand luxury waterfront showroom architecture and its sunlit view naturally across the ENTIRE right side. No beige wall, no boards. One panoramic wall of clear floor-to-ceiling glass, slender mullions, sunlit marina and Italian hillside villas, a few yachts across blue water, same slatted warm wood ceiling continuing in perspective and the same polished light marble floor with window reflections across the bottom 44 percent. Remove the black Supra and its reflection, the ZG logo, the car selector arrows and lettering too. Leave an EMPTY photoreal showroom. Absolutely NO cars, signs, interface, graphics, lettering, text, symbols, people, furniture or other additions. Preserve the exact camera composition, existing left-side potted tree, windows, floor line at 56% from top, horizon, colors, daylight and lighting. Maintain the 16:9 landscape image with no cropping.

## Garage background

The built-in imagegen tool created the original background plate in `src/showroom.jpg`. The live car, lighting, shadows and controls are rendered separately.

## Prompt

Generate an ultra-wide photorealistic empty indoor automotive showroom background plate for a luxury racing car configurator, 2.6:1 panorama. NO cars in this image, no people, no typography. Symmetrical level horizon, camera at standing height inside a vast minimalist modern Alpine motorsport pavilion, architectural automotive photography, clean and luminous. The lower 47% of the picture is uninterrupted light, smooth, slightly reflective cool gray polished concrete floor with soft realistic window reflections, clean enough to place a 3D supercar on it later, NO platform, no strong floor lines or patterns. The leftmost 32% of the picture is a blank softly lit very pale cool gray white seamless matte wall with no details. Across the center and right, a long floor-to-ceiling panoramic glass wall with only a few slender dark vertical metal mullions reveals breathtaking crisp sunlit snow-capped Swiss alpine mountain peaks in the distance, pale misty blue sky and dark pine forest lower in the valley. Mountains prominent in UPPER THIRD of frame. Roof overhang of refined dark graphite steel with elegant narrow rows of integrated white strip lighting, dramatically receding in perspective from top right towards left, thin band along top edge. Stylish contemporary architectural detailing. Bright diffuse daylight, subtle atmospheric depth, restrained silvery white and ice blue palette, high-end editorial car photography, natural shadows. The room is completely EMPTY. No signs, no objects, no brand markings, no furniture, no rails, no car, no display, no frame, no dividing lines on the floor. Wide panoramic crop.

## Archived driver assets

The original [standing driver](home-driver-standing.webp) and [three-angle preview](../Driver%20preview.png) are archived artwork. Drives and retries start in the gameplay camera as soon as the track is ready.

### Standing driver prompt

Edit this original game driver into a full-length STANDING portrait on a transparent background. Keep the same adult man's face, hair, light stubble, subtle smile, charcoal black racing suit with ivory shoulder panels and red accents, and white racing shoes with red stripes. He is standing upright independently, arms folded naturally across his chest, feet shoulder-width apart on the same level, legs straight, looking at the camera with relaxed confidence. Slight three-quarter turn toward image left. Realistic anatomy and proportions. Match the soft bright showroom daylight and photorealistic detail of the reference. Tall portrait composition with the whole figure visible from hair to both shoe soles, centered with a small clear margin. True alpha cutout of the driver only. No floor, shadow, objects, car, seat, text, logos, or scenery.

### Original reference prompt

Create an original transparent-background game character cutout, full length from hair to shoe soles, 2:3 portrait format. The single subject is a handsome, confident and intelligent looking athletic 27-year-old male professional racing driver, warm medium tan skin, sharp jawline, neatly groomed dark stubble, expressive brown eyes, short dark wavy hair swept up and back with faded sides, subtle friendly smile, looking straight at camera. Uncovered head, no helmet, no hats or glasses. Immaculate modern fitted black and charcoal technical racing suit with bright ivory shoulder and sleeve panels and vivid racing red angular accents, reinforced knees, fitted zip collar, detailed seams, tapered legs, white racing trainers with red accents and dark rubber soles. Totally clean unbranded sportswear without any writing, logos, sponsor patches, badges or advertising. Relaxed bare hands, fingers loosely interlaced between his knees, forearms resting on his thighs.
Pose is vital: he is SITTING on the front edge of an invisible low ledge at knee height, as if perched on the front of a sports car. Natural seated weight, hips back to image LEFT, knees bent toward the RIGHT of the image, both feet planted on the same floor plane, slightly staggered, knees comfortably separated. Torso upright with a slight relaxed forward lean and turned toward camera. Three-quarter frontal view with legs pointing diagonally toward the viewer's right. All limbs naturally proportioned and clearly visible. Camera just slightly above his shoulders looking down 9 degrees with a 70mm portrait lens. Realistic high-end AAA racing game character render, natural skin detail, tactile matte fabric, soft daylight from high front left and cool rim light from behind. Frame the whole figure tightly, keep a small clear margin all around. Output ONLY the seated person on true transparent alpha, including transparency in the gaps between limbs. No seat, car, ledge, props, ground, reflections, cast shadow, scenery, letters, or watermark.

### Race intro portraits

The built-in imagegen tool generated the front view using the Home artwork as a reference and the side view using that front view. Both game textures are 1,254 × 1,254 JPEGs. The preview uses the actual mesh and portrait coordinates with approximate lighting.

#### Front view prompt

Use the attached original racing game driver as identity reference. Make a single high resolution reference photograph for texturing the 3D face of the VERY SAME male character, 27 year old adult. Square composition, extreme close-up, only his head and a little neck. EXACTLY FRONT VIEW, both ears equally visible. Eyes on same horizontal line, looking straight into camera, no head tilt, chin level, no perspective distortion, orthographic 160 mm portrait lens. Make the FULL head from top of hair to bottom of chin fill about 93 percent of image height. Entire ears and hair must fit. Natural human jaw and cheekbones, rich medium warm olive-tan skin, natural pores, real skin detail, realistic dark groomed stubble and faint moustache, full eyebrows, deep brown eyes with tiny lifelike catchlights, lips closed with a very subtle confident smile. Same short dark wavy swept hair with tapered sides and natural broken hairline. Preserve his identity. Flawlessly natural unretouched photographic skin, healthy, no cuts, no makeup, no scarring, no facial accessories. Very large soft diffuse frontal softbox with equal fill from every angle like photogrammetry cross-polarized albedo, even exposure from hairline to chin, no harsh highlights, no hard shadows or bright rim lighting. Flat solid warm brown background. No text, graphics, frame, props, etc. No illustration, no glossy or waxy finish.

#### Profile prompt

Photograph the exact same original 27-year-old racing driver character from the reference image from a perfectly side-on angle. True 90-degree profile view, his nose facing the LEFT edge of the picture, only ONE eye visible. His gaze is level, straight ahead to image left, chin level, head upright. Square image, very tight head and neck crop, full head fills 93 percent of frame height, tip of nose and back of head both fully inside the image. Preserve the precise identity, warm olive-tan skin, dark wavy swept hair and short tapered fade above ear, brown eyes, short groomed stubble and hint of a smile, healthy natural skin, in the reference. Hyper-real skin pores, stubble and ear detail. Same very soft diffuse even photogrammetry lighting with minimal shading, no highlights, no rim lighting, no specular glare. Orthographic long lens portrait photograph with no distortion. The exact same level of realistic detail. Plain light brown backdrop. No other views or text, no graphics, no injuries.


## Light menu artwork

The built-in imagegen tool produced [light-showroom-menu.png](../ui/light-showroom-menu.png) from the original showroom screenshot.

### Prompt

Make a LIGHT THEME recolor of the supplied Zero Gravity game menu screenshot. Exact output canvas 1672 by 941, same crop and content. This is a strict color-only edit of the FOUR existing button cards on the right. It is used as a sprite sheet, so all tile positions, boundaries, artwork positions, silhouettes, proportions and text MUST remain exactly fixed. The rest of the picture, entire left side including logo and black Supra, waterfront, floor and ceiling stay unchanged. Keep every car, the trophy and map illustration with realistic dark contact shadows and natural reflections. Specifically:
1. GARAGE, tall tile at x=725 to 1091 and y=74 to 894. Change the tan background to near-white pearl silver lit with pale cool daylight. Retain original bronze car and black italic GARAGE type.
2. PLAY, wide tile x=1091 to 1660, y=74 to 495. Change ALL black background including the black floor to pale clear glacial sky blue fading to icy silver blue towards floor. Retain the exact white hypercar and realistic tires grounded with shadows and soft reflection. Recolor the PLAY text and circular play symbol to very dark midnight navy on the light background. Strong high contrast.
3. MAPS, x=1091 to 1385 y=495 to 894. Retain the existing white background, dark typography and road illustration.
4. CAREER, x=1385 to 1660 y=495 to 894. Replace ALL dark brown background including the floor with soft luminous light silver-blue white. Retain the shiny silver trophy and make CAREER dark midnight navy.
ALL four backgrounds must be light, high-key, airy and elegant, with a pure white outline. The title words GARAGE, PLAY, MAPS, CAREER must appear precisely once each in the exact same typeface, location and size as input. No new decorations or extra text or cropping.
