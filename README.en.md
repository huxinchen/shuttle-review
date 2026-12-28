# Shuttle Review 2.1 · 羽迹

[![Star on GitHub](docs/star.svg)](https://github.com/huxinchen/shuttle-review)　If this tool helped, you can star it at the top right of the repository. Downloads are always available.


Review badminton practice videos in your browser, compare your motion to an animated example and find one drill for your next set. Use **EN** or **中文** in the top bar to switch languages.

**[Open the app](https://huxinchen.github.io/shuttle-review/?lang=en)** · [Offline ZIP](https://github.com/huxinchen/shuttle-review/releases/latest/download/ShuttleReview-offline.zip) · [Static site ZIP](https://github.com/huxinchen/shuttle-review/releases/latest/download/ShuttleReview-site.zip) · [中文](README.md)

![Side-by-side review using the built-in simulated examples](docs/compare.png)

1. Film from a fixed oblique angle. Include the shoulders, elbows, wrists, hips and feet with a second before and after each swing. Import an H.264 MP4 or another playable video up to 300 MB. Select a 1–90 second interval.
2. Auto estimates each shot separately from wrist and shoulder motion, preparation, follow-through and projected outgoing flight. It supports forehand clear, smash, drop, backhand clear and backhand short serve. Check tentative results. Use Correct shot to change a single estimate or restore it. You can also choose one profile for the whole set. Set your racket hand and mirror option. In a group, drag a fixed crop around one player's movement area. Split the clip if players overlap or change sides.
3. Check the green racket arm. Select a phase, click the wrist-height plot or scrub the player. Compare with an animated sequence aligned to your marker. Use Space for playback and arrow keys to step through sampled frames. Static frames can be bookmarked without generating coaching.
4. The optional orange shuttle path is experimental. It uses motion and contrast to locate bright objects on a fixed background. A possible contact is estimated from where adjacent flight segments meet near the wrist. The displayed interval spans the two observations around the turn. Similar straight segments are checked for continuity, and close audio pulses are merged to reduce echoes. A sound with visible motion but no matching track is marked as weak evidence. Review it in slow motion and confirm or undo manually. Noise, white clothing, camera motion and low visibility can cause false detections.
5. In History, save a set before recording another. Mixed sets are saved by selected shot type. Confirm ambiguous overheads first. Compare sets with matching shot, hand and source. Export a PNG containing the current picture or a text report with all markers. Check privacy before sharing.

MediaPipe Pose Landmarker Lite runs on the device at 15 samples/s, or 10 in fast mode. Rule-based feedback uses visible joints, projected angles and wrist height in torso lengths. The animation and its joint data are synthetic. Neither the prompts nor the reference poses have been calibrated as coaching standards. Shot classification uses local rules and can confuse similar overheads, particularly in shadow practice or when the shuttle is obscured. No physical speed, exact contact, service legality or skill grade is inferred.

No videos, frames, audio or poses are sent to a server. Only explicitly saved aggregate data is kept in local browser storage, up to 40 sets. Other results are lost on refresh or replacement. The hosted version requests static assets from its own origin. For offline use, unzip and open the HTML in recent desktop Chrome or Edge with hardware acceleration enabled. To self-host, serve the website archive over HTTPS with its assets directory intact and the .bin files as raw binary.

Build with Node.js 22.18+ and npm. Run `npm ci`, `npm test`, `npm run build` and `npm run e2e` in order. The last step requires Chrome or Edge. See [MIT](LICENSE) and [third-party notices](THIRD_PARTY.md).
