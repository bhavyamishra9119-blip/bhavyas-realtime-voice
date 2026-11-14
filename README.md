# 🗣️ Bhavya's Realtime Voice

Low-latency bidirectional conversational voice engine using streaming audio worklets, voice activity detection (VAD), and neural text-to-speech.

---

## 📂 File & Folder Structure — Direct Edit Guide

| File / Folder | What It Does | When to Edit |
| :--- | :--- | :--- |
| `index.html` | Voice orb interface & conversation log | Edit microphone activation button and audio waveform visualizer |
| `style.css` | Pulsing neural orb animation & clean layout | Adjust voice state colors (listening, thinking, speaking) |
| `app.js` | AudioWorklet, silence detection & stream relay | Tune latency thresholds, sample rates, and WebSocket streaming |
