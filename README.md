# 🥊 Rage Room

**Slap it out. Breathe it out. Walk away lighter.**

An online rage room. Put a face on a punching dummy, let all the anger out with silly weapons, then go through a short cool-down so you leave calmer than you came in.

Two modes: **3D** (default) and **Classic 2D**.

## How a session flows

1. **Setup:** type who's bugging you (their name goes on the dummy's shirt), upload their photo and crop the face (or use the smug mystery dummy), and rate how angry you are (1–10). That rating sets how full the rage meter starts.
2. **The Room:** the dummy is bolted to a big wobbly spring. Every hit drains your rage meter.
   - 👋 Slap · 👊 Punch · 🔨 Bonk · 🐔 Rubber chicken · 🧸 Teddy
   - 🍅 Tomato · 🥧 Pie · 🥚 Egg (thrown from "your hand" into the room)
   - ✋ Fling: grab any limb and yeet it
   - 🎤 Scream: shout into your mic and the dummy gets blown back
   - Combos, comic "POW!" bursts, screen shake, hit-stop, dizzy stars, splats, and a trash-talking dummy
   - Empty the meter for a **K.O.** with slow-motion, confetti and a cheering crowd
3. **Cool down:** dissolve their face into drifting dust ("let it go"), take three guided breaths over a soft ambient pad, then rate your anger again. You get a session summary and an affirmation.

## 3D mode

- **First-person view:** you see your own hands, boxing gloves, squeaky hammer, rubber chicken and so on, swinging at the dummy.
- **Real ragdoll physics** (cannon-es): 11 jointed body parts on a wobbly floor spring that pulls the dummy back upright.
- **Face mesh from the photo:** on upload, on-device face detection (MediaPipe Face Landmarker) finds 478 landmarks. These build a 3D face mask in the shape of the person's own face: real jawline, nose and cheek depth, and an edge that blends into a head shaded with skin and hair colours sampled from the photo. The crop is lined up automatically.
- **The face reacts:** it blinks while idle, squeezes its eyes shut and frowns when hit, and drops its jaw on big hits and at the K.O.
- If no face is found (or for the mystery dummy), it falls back to a sculpted head with the photo projected onto the front, or a cartoon face.
- **Jelly dents:** every hit dents the head right where it lands, wobbling back into shape. Blush and handprints build up and fade.
- **Throwables are real projectiles:** tomatoes, pies and eggs fly in an arc and splat onto the face, the shirt or the walls.
- **Fling:** grab any part of the body and throw it around.

## Controls

| Input | Action |
| --- | --- |
| Tap / click | Hit (or throw) at that spot |
| Swipe through the dummy | Flurry of hits, faster swipes hit harder |
| Drag (Fling tool) | Grab and throw |
| `1`–`9` | Switch weapon |
| `0` | Toggle scream mic |
| `Space` | Quick hit |
| `R` / `M` | Reset dummy / mute |

## Privacy

Everything runs in your browser. The photo is never uploaded, stored or shared, and there's deliberately **no export or share button**: this is for private venting, not for sending to anyone.

## Run it

It's a static site with no build step:

```bash
cd rage-room
python3 -m http.server 8000
# open http://localhost:8000
```

The mic needs `localhost` or HTTPS. Deploy it anywhere static (GitHub Pages, Netlify, Vercel).

## Tech

- [MediaPipe Tasks Vision](https://developers.google.com/mediapipe) 0.10 Face Landmarker (vendored, runs in-browser via WebAssembly)
- [three.js](https://threejs.org/) r187 + [cannon-es](https://github.com/pmndrs/cannon-es) 0.20 (vendored, minified) for the 3D mode
- [Matter.js](https://brm.io/matter-js/) 0.20 (vendored) for the 2D mode
- Canvas 2D for all rendering. No image assets: the dummy, splats and effects are drawn in code
- Web Audio API for every sound effect, synthesized at runtime with no audio files
- Plain HTML/CSS/JS

## Roadmap ideas

- Head turned in the photo: handle yaw so side-on photos still look right
- Mouth interior and teeth when the jaw drops
- More arenas (office, kitchen, space), unlockable weapons
- Daily mood log to see your anger trend over time (stored locally)
