# node-red-contrib-ffprobe-z

A robust [Node-RED](https://nodered.org) node that uses **ffprobe** (from FFmpeg) to extract detailed technical information from media files (video, audio, subtitles, chapters, container, etc.).

---

## Features

- Cross-platform (Windows, Linux, macOS)
- Supports local paths and Windows UNC paths
- Automatic fallback to bundled ffprobe or system ffprobe
- Full override of ffprobe arguments via `msg.payload.args`
- Detailed error handling and status reporting
- Clean and informative status on the node

---

## Pre-requisites

- [Node-RED](https://nodered.org)
- FFmpeg / ffprobe installed (or use the bundled version via `ffprobe-static`)

---

## Installation

```bash
npm install node-red-contrib-ffprobe-z