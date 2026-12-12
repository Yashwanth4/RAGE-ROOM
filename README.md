# 🥊 Rage Room

**Slap it out. Breathe it out. Walk away lighter.**

An online rage room. Put a face on a cartoon punching dummy, let all the anger out with silly weapons, then go through a short cool-down so you leave calmer than you came in.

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

- [Matter.js](https://brm.io/matter-js/) 0.20 (vendored) for ragdoll physics
- Canvas 2D for all rendering. No image assets: the dummy, splats and effects are drawn in code
- Web Audio API for every sound effect, synthesized at runtime with no audio files
- Plain HTML/CSS/JS

## Roadmap ideas

- 3D version (three.js + a physics engine such as cannon-es or Rapier) with the face projected onto a 3D head
- Automatic face detection and cropping (MediaPipe)
- More arenas (office, kitchen, space), unlockable weapons
- Daily mood log to see your anger trend over time (stored locally)
