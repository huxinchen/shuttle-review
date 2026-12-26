# Shuttle Review · 羽迹

Review your badminton forehand overhead clear from a single-player training video. The interface and exported notes are in Chinese. All video processing runs in the browser.

**[Try the app](https://huxinchen.github.io/shuttle-review/)** · [Offline ZIP](https://github.com/huxinchen/shuttle-review/releases/latest/download/ShuttleReview-offline.zip) · [Static site ZIP](https://github.com/huxinchen/shuttle-review/releases/latest/download/ShuttleReview-site.zip) · [中文](README.md)

![Swing review with synthetic example data](docs/preview.png)

1. Keep one player in view, including both wrists during the overhead motion. Film from a fixed oblique angle and leave a second before and after each swing.
2. Select **导入视频**. Choose a browser-decodable clip such as H.264 MP4, 300 MB maximum. Set a 1–90 second window. Choose **右手** for right-handed or **左手** for left-handed and check the mirror box if appropriate.
3. Select **开始本机分析**. Verify that the green arm matches your racket arm. Review the preparation, forward swing and recovery with slow playback, loop, arrow keys and a clickable wrist-height plot. Select **导出报告** for a text report. Replacing or refreshing clears the review.
4. For offline use, unzip the offline archive and open the HTML in recent desktop Chrome or Edge with graphics acceleration enabled. To self-host, serve the site archive over HTTP(S) with its assets directory intact. Serve the .bin files as raw binary.

The example is an original animated illustration with simulated landmarks. Imported videos use MediaPipe Pose Landmarker Lite in a Web Worker at 15 samples per second. The analysis uses projected joint angles and wrist height relative to the shoulder midpoint, normalized by torso length. The app calls out missing evidence and suggests drills using rules. These are uncalibrated review prompts. It cannot classify shots, track the racket or shuttle, identify actual contact, or assess technique or injury.

The hosted version requests static resources from the same site. It does not send video frames, filenames or pose results to a server. External links require a network connection.

Build with Node.js 22.18+ and npm. Run `npm ci`, `npm test`, `npm run build` and `npm run e2e` in order. Browser tests require Chrome or Edge. See [MIT](LICENSE) and [third-party notices](THIRD_PARTY.md).
