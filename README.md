# 羽迹 · Shuttle Review

用一段手机视频复盘羽毛球正手高远球。逐次查看挥拍，点回对应画面，选一个动作再练一组。视频留在本机，无需注册或填写 API 密钥。

**[在线试用](https://huxinchen.github.io/shuttle-review/)**　·　[离线版 ZIP](https://github.com/huxinchen/shuttle-review/releases/latest/download/ShuttleReview-offline.zip)　·　[全部下载](https://github.com/huxinchen/shuttle-review/releases/latest)　·　[手机界面](docs/mobile.png)　·　[English](README.en.md)

[![羽迹的模拟示例。左侧为骨架回放和腕高曲线，右侧为准备、前挥、还原及下一组练习。](docs/preview.png)](https://huxinchen.github.io/shuttle-review/)

## 第一次使用

1. **先看示例。** 点击第 1 次和第 3 次，分别查看非持拍臂、肘部伸展的练习。示例是原创动画，关节数据由程序生成，与视频分析共用测量和建议逻辑。
2. **拍自己的练习。** 用固定机位从侧前方平视，画面中只留一位球员。让身体占画面高度的一半以上。举拍时手腕不要出画。建议连续做 3 次动作，前后各留 1 秒。
3. **导入视频。** 推荐 MP4（H.264），不超过 300 MB。可以从较长视频中选择 1–90 秒。选实际持拍手，画面已镜像时勾选镜像。分析时保持页面在前台。
4. **核对证据。** 绿色显示持拍侧。切换挥拍，点准备、前挥、还原跳到对应画面，或点腕高曲线自由定位。支持 0.25 倍慢放、单次循环、左右方向键逐采样帧查看。可给漏检的清晰画面加手动标记。跟错手时可重新选择持拍手，不必再次推理。
5. **再拍一组。** 先选一条练习，用同一机位再拍。导出 TXT 报告保留时间、测量和建议，刷新、替换或清空后页面不会保留本次记录。

## 检测范围

| 项目 | 如何理解 |
| --- | --- |
| 准备 | 观察非持拍手腕相对双肩中点的高度和回收，提示回看双臂配合。 |
| 前挥 | 回看持拍侧手腕上举，对比前挥窗口与候选帧附近的二维肘角中位数。面板上的腕高和肘角取自标记帧。 |
| 还原 | 观察持拍手腕是否回落，提示核对随挥与下一拍的衔接。不能据此判断步法或重心。 |
| 看不清的阶段 | 标明需要补拍。多人、人物过小或关键点被遮挡时跳过相应测量。 |

本版针对**单人正手高远球练习**，由使用者选择合适的动作视频。程序不会自动区分高远球、杀球和其他上举动作，不跟踪羽毛球或球拍。腕高候选用于辅助浏览，不能确定真实击球时刻。快速挥拍、剪辑、遮挡和错误的左右手设置都可能造成漏检或误检。建议来自可见关节和规则，未经教练标定，不给技术等级、伤病、发力或球速结论。

姿态模型为 [MediaPipe Pose Landmarker Lite](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker)。每秒采样 15 帧，关键点可见度至少为 0.6。腕高以肩中点为零，向上为正，用当前帧肩中点到髋中点的距离归一化。有效帧不足 8 帧或不足 20% 时不自动标记。腕高峰值及窗口规则见 [analysis.js](src/analysis.js)。这些参数用来检索画面，不能用作动作合格线。

## 离线与隐私

- 桌面端推荐新版 Chrome 或 Edge，需支持 WebAssembly SIMD、WebGL 2、OffscreenCanvas 和 DecompressionStream。请开启图形加速。手机可先试在线版，性能取决于设备与浏览器。
- **离线版**解压后直接打开 `羽迹.html`，模型已内置，首次使用也可以断网。
- **在线版**仅在分析时加载同站点的推理资源。站点托管方可能记录常规网络访问。视频帧、文件名和姿态结果不会上传。没有分析服务器、登录、广告或埋点。教学视频与代码仓库链接需联网。
- **自托管**解压 [网站包](https://github.com/huxinchen/shuttle-review/releases/latest/download/ShuttleReview-site.zip)，在静态网站目录保留 `index.html` 和 `assets/`。按原始二进制提供 `.bin` 文件，勿对其设置额外的 Content-Encoding。保留页面的内容安全策略并允许 Blob Worker。

## 开发与验证

Node.js 22.18+ 和 npm。浏览器测试需要系统安装 Chrome，设置 `BROWSER=msedge` 可改用 Edge。

~~~sh
npm ci
npm test
npm run build
npm run e2e
~~~

产物位于 `dist/`。构建会校验模型摘要，生成单文件 HTML、两个 ZIP 和 SHA256SUMS.txt。单元测试覆盖左右手、镜像、角度、遮挡、断帧、峰值、低覆盖率和导出。浏览器测试用自制示例和纯色 WebM 跑离线、静态站、实际模型、停止、错误处理与网络检查。它们不能证明教学准确率。

应用代码采用 [MIT](LICENSE)。模型、运行时和教学来源见 [第三方说明](THIRD_PARTY.md)。欢迎[反馈问题](https://github.com/huxinchen/shuttle-review/issues)，请先说明浏览器、拍摄角度、手别和定位时间，无需公开个人视频。
