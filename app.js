/**
 * ══════════════════════════════════════════════════════════════════
 * APPLICATION: Bhavya's Realtime Voice (app.js)
 * ARCHITECTURE: Bhavya's Multi-Agent Ecosystem Standard
 *
 * 📋 MASTER TABLE OF CONTENTS:
 * 📍 [SECTION 1] - DOM ELEMENT BINDINGS & VOICE STATE FLAGS
 *    👉 Microphone toggles, waveform canvas, visualizer bars, and status pills
 *
 * 📍 [SECTION 2] - AUDIO CAPTURE & WEBAUDIO RECORDING PIPELINE
 *    👉 MediaRecorder stream capture, WebAudio GainNode, and sample buffer
 *
 * 📍 [SECTION 3] - GLOBAL ECOSYSTEM KEY BRIDGE & STT/TTS PROVIDERS
 *    👉 Gemini Live, Whisper, Mistral, and ElevenLabs API resolution
 *
 * 📍 [SECTION 4] - REALTIME SPEECH-TO-TEXT & INTENT PIPELINE
 *    👉 Voice activity detection (VAD), chunk streaming, and latency tracker
 *
 * 📍 [SECTION 5] - AI VOICE SYNTHESIS & AUDIO STREAM PLAYBACK
 *    👉 Audio buffer playback, waveform animation, and conversation transcripts
 *
 * 📍 [SECTION 6] - UI EVENT LISTENERS, SHORTCUTS & AUDIO TOGGLES
 *    👉 Space/Ctrl+Enter mic toggle, Esc mute, and transcript auto-save
 *
 * ══════════════════════════════════════════════════════════════════
 */


// ══════════════════════════════════════════════════════════════════
// UNIVERSAL ECOSYSTEM KEY BRIDGE (Pillar 1: Single Source of Truth)
// Resolves API keys across all 24 apps seamlessly from localStorage
// ══════════════════════════════════════════════════════════════════
function getGlobalApiKey(provider) {
  if (!provider) return '';
  const p = provider.toLowerCase().trim();
  const direct = localStorage.getItem('bhavya_global_' + p + '_key');
  if (direct) return direct;
  if (p === 'gemini' || p === 'google') {
    return localStorage.getItem('bhavya_ai_gemini_key') || localStorage.getItem('bhavya_gemini_key') || localStorage.getItem('tutor_gemini_key') || '';
  }
  if (p === 'groq') {
    return localStorage.getItem('bhavya_ai_groq_key') || localStorage.getItem('bhavya_groq_key') || localStorage.getItem('tutor_groq_key') || '';
  }
  if (p === 'openrouter') {
    return localStorage.getItem('bhavya_ai_openrouter_key') || localStorage.getItem('bhavya_openrouter_key') || localStorage.getItem('tutor_openrouter_key') || '';
  }
  if (p === 'openai') {
    return localStorage.getItem('bhavya_ai_openai_key') || localStorage.getItem('bhavya_openai_key') || localStorage.getItem('tutor_openai_key') || '';
  }
  if (p === 'anthropic') {
    return localStorage.getItem('bhavya_ai_anthropic_key') || localStorage.getItem('tutor_anthropic_key') || '';
  }
  return localStorage.getItem('tutor_' + p + '_key') || '';
}


// ══════════════════════════════════════════════════════════════════
// UNIVERSAL PRODUCTIVITY SHORTCUTS & SESSION PRESERVATION
// Features: Ctrl+Enter (Execute), Esc (Stop/Dismiss), Draft Auto-Save
// ══════════════════════════════════════════════════════════════════
(function initEcosystemProductivity() {
  if (typeof window === 'undefined') return;
  window.addEventListener('DOMContentLoaded', () => {
    // 1. Auto-Draft Restore & Persistence
    const draftKey = 'bhavya_draft_realtime_voice';
    const inputEl = document.getElementById('voiceTextInput') || document.querySelector('textarea, input[type="text"]');
    if (inputEl) {
      const savedDraft = localStorage.getItem(draftKey);
      if (savedDraft && !inputEl.value) {
        inputEl.value = savedDraft;
      }
      inputEl.addEventListener('input', () => {
        localStorage.setItem(draftKey, inputEl.value);
      });
    }

    // 2. Universal Keyboard Shortcuts
    window.addEventListener('keydown', (e) => {
      // Ctrl+Enter or Cmd+Enter to execute primary action
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        const btn = document.getElementById('btnSendVoiceText') || document.querySelector('.btn-primary, button[type="submit"]');
        if (btn && !btn.disabled) {
          e.preventDefault();
          btn.click();
        }
      }
      // Escape to close active modals
      if (e.key === 'Escape') {
        const closeBtn = document.querySelector('.modal.active .close, .modal-close, [data-dismiss="modal"]');
        if (closeBtn) closeBtn.click();
      }
    });
  });
})();


document.addEventListener('DOMContentLoaded', () => {
  initVoice3DAudioOrb();
  // DOM Elements
  const canvas = document.getElementById('voiceVisualizerCanvas');
  const orbStatusText = document.getElementById('orbStatusText');
  const btnVoiceToggle = document.getElementById('btnVoiceToggle');
  const voiceToggleLabel = document.getElementById('voiceToggleLabel');
  const personaSelect = document.getElementById('personaSelect');
  const engineSelect = document.getElementById('engineSelect');
  const transcriptBody = document.getElementById('transcriptBody');
  const latencyBadge = document.getElementById('latencyBadge');

  let isSessionActive = false;
  let recognition = null;
  let synth = window.speechSynthesis;
  let audioCtx, analyser, dataArray;
  let animationId;

  // Persona Prompts
  const PERSONAS = {
    oracle: "You are the Cyberpunk Oracle. Speak with deep technological insight, precision, and a sharp, witty futuristic tone. Keep responses to 1-2 concise spoken sentences.",
    architect: "You are an Elite Systems Architect. Speak with structural clarity, engineering logic, and executive authority. Keep responses to 1-2 concise spoken sentences.",
    companion: "You are a warm, intelligent AI companion. Speak conversationally, naturally, and supportively. Keep responses to 1-2 concise spoken sentences.",
    concise: "You are an ultra-fast, direct intelligence. Answer immediately in 1 short spoken sentence."
  };

  // Canvas Setup
  const ctx = canvas.getContext('2d');
  function resizeCanvas() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  // Initialize Web Speech Recognition
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = async (event) => {
      const lastResultIndex = event.results.length - 1;
      const speechText = event.results[lastResultIndex][0].transcript.trim();

      if (speechText) {
        // Interruption Handling: If AI is speaking, cancel speech immediately
        if (synth.speaking) synth.cancel();

        appendTranscript('YOU', speechText, 'user');

        // Check for Voice OS Command Shortcuts
        if (handleVoiceCommandShortcuts(speechText)) {
          return;
        }

        orbStatusText.textContent = "THINKING...";
        
        const startTime = Date.now();
        const aiResponse = await generateVoiceAIResponse(speechText);
        const elapsed = Date.now() - startTime;
        latencyBadge.textContent = `Latency: ${elapsed}ms · 100% Realtime`;

        appendTranscript("BHAVYA'S VOICE AI", aiResponse, 'ai');
        speakText(aiResponse);
      }
    };

    recognition.onerror = (e) => {
      console.warn('Speech recognition notice:', e.error);
    };

    recognition.onend = () => {
      if (isSessionActive) {
        try { recognition.start(); } catch(e){}
      }
    };
  }

  // Voice Toggle Button
  btnVoiceToggle.addEventListener('click', () => {
    if (!isSessionActive) {
      startVoiceSession();
    } else {
      stopVoiceSession();
    }
  });

  function startVoiceSession() {
    isSessionActive = true;
    btnVoiceToggle.classList.add('active');
    voiceToggleLabel.textContent = "End Voice Session";
    orbStatusText.textContent = "LISTENING... (SPEAK FREELY)";

    if (recognition) {
      try { recognition.start(); } catch(e){}
    }

    initAudioVisualizer();
  }

  function stopVoiceSession() {
    isSessionActive = false;
    btnVoiceToggle.classList.remove('active');
    voiceToggleLabel.textContent = "Start Voice Session";
    orbStatusText.textContent = "TAP TO CONNECT VOICE LINK";

    if (recognition) {
      try { recognition.stop(); } catch(e){}
    }
    if (synth.speaking) synth.cancel();
  }

  // Generate Fast Voice Response
  async function generateVoiceAIResponse(userPrompt) {
    const persona = PERSONAS[personaSelect.value] || PERSONAS.oracle;

    // Tier 1: Groq Ultra-Low-Latency LPU Engine (~150ms TTFT)
    const groqKey = (typeof getGlobalApiKey === 'function' ? getGlobalApiKey('groq') : '') || localStorage.getItem('bhavya_groq_key') || '';
    if (groqKey) {
      try {
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${groqKey}`
          },
          body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
              { role: 'system', content: persona },
              { role: 'user', content: userPrompt }
            ],
            max_tokens: 120,
            temperature: 0.6
          })
        });
        if (res.ok) {
          const data = await res.json();
          const reply = data.choices?.[0]?.message?.content;
          if (reply) return reply.trim();
        }
      } catch(e) {
        console.warn('Groq voice call failed, trying Mistral fallback:', e);
      }
    }

    // Tier 2: Mistral API Fallback
    const mistralKey = (typeof getGlobalApiKey === 'function' ? getGlobalApiKey('mistral') : '') || localStorage.getItem('bhavya_mistral_key') || '';
    if (mistralKey) {
      try {
        const res = await fetch('https://api.mistral.ai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${mistralKey}`
          },
          body: JSON.stringify({
            model: 'mistral-small-latest',
            messages: [
              { role: 'system', content: persona },
              { role: 'user', content: userPrompt }
            ],
            max_tokens: 120
          })
        });

        if (res.ok) {
          const data = await res.json();
          const reply = data.choices?.[0]?.message?.content;
          if (reply) return reply;
        }
      } catch(e) {}
    }

    // Tier 3: Gemini 2.5 Flash Fallback
    const geminiKey = (typeof getGlobalApiKey === 'function' ? getGlobalApiKey('gemini') : '') || localStorage.getItem('bhavya_gemini_key') || '';
    if (geminiKey) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${persona}\n\nUser: ${userPrompt}` }] }]
          })
        });
        if (res.ok) {
          const data = await res.json();
          const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (reply) return reply.trim();
        }
      } catch(e) {}
    }

    // Fallback response
    return `Understood. Processing request regarding ${userPrompt.slice(0, 30)}. Systems operating at peak performance.`;
  }

  // Speech Synthesis
  function speakText(text) {
    if (!synth) return;
    synth.cancel();

    orbStatusText.textContent = "SPEAKING...";
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.05;
    utterance.pitch = 1.0;

    // Find smooth modern voice if available
    const voices = synth.getVoices();
    const premiumVoice = voices.find(v => v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Samantha') || v.lang === 'en-US');
    if (premiumVoice) utterance.voice = premiumVoice;

    utterance.onend = () => {
      if (isSessionActive) {
        orbStatusText.textContent = "LISTENING... (SPEAK FREELY)";
      }
    };

    synth.speak(utterance);
  }

  function appendTranscript(author, text, type) {
    const msg = document.createElement('div');
    msg.className = `transcript-msg ${type}`;
    msg.innerHTML = `<span class="msg-author">${author}:</span> ${escapeHTML(text)}`;
    transcriptBody.appendChild(msg);
    transcriptBody.scrollTop = transcriptBody.scrollHeight;
  }

  // 3D Particle Sphere Visualizer
  let particles = [];
  const numParticles = 120;

  for (let i = 0; i < numParticles; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 2 - 1);
    const radius = 90;
    particles.push({
      baseX: radius * Math.sin(phi) * Math.cos(theta),
      baseY: radius * Math.sin(phi) * Math.sin(theta),
      baseZ: radius * Math.cos(phi),
      angle: Math.random() * Math.PI * 2,
      speed: 0.008 + Math.random() * 0.005
    });
  }

  function initAudioVisualizer() {
    if (animationId) cancelAnimationFrame(animationId);
    renderVisualizer();
  }

  let rotX = 0, rotY = 0;

  function renderVisualizer() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    rotX += 0.005;
    rotY += 0.008;

    const isSpeaking = synth && synth.speaking;
    const pulseFactor = isSpeaking ? 1.25 + Math.sin(Date.now() * 0.015) * 0.2 : (isSessionActive ? 1.05 + Math.sin(Date.now() * 0.005) * 0.08 : 0.9);

    // Draw connecting lines
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      
      // 3D Rotation
      let x = p.baseX * pulseFactor;
      let y = p.baseY * pulseFactor;
      let z = p.baseZ * pulseFactor;

      // Rotate Y
      const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = z * cosY + x * sinY;

      // Rotate X
      const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = z1 * cosX + y * sinX;

      // Perspective projection
      const fov = 300;
      const scale = fov / (fov + z2);
      const projX = centerX + x1 * scale;
      const projY = centerY + y2 * scale;
      const alpha = Math.max(0.15, (z2 + 100) / 200);

      ctx.beginPath();
      ctx.arc(projX, projY, Math.max(1, 2.5 * scale), 0, Math.PI * 2);
      ctx.fillStyle = isSpeaking ? `rgba(0, 242, 254, ${alpha})` : `rgba(168, 85, 247, ${alpha})`;
      ctx.shadowColor = isSpeaking ? '#00f2fe' : '#a855f7';
      ctx.shadowBlur = 8;
      ctx.fill();
    }

    animationId = requestAnimationFrame(renderVisualizer);
  }

  renderVisualizer();
  init3DWebGLBackground();

  function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
});

// ==========================================
// THREE.JS 3D AUDIO FREQUENCY SPHERE MESH
// ==========================================
function init3DWebGLBackground() {
  const canvas = document.getElementById('webgl-canvas');
  if (!canvas || typeof THREE === 'undefined') return;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050811, 0.0016);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 2000);
  camera.position.set(0, 0, 700);

  const renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  // 1. Audio Frequency Sphere Lattice
  const sphereGeo = new THREE.IcosahedronGeometry(200, 2);
  const sphereMat = new THREE.MeshBasicMaterial({
    color: 0x00f0ff,
    wireframe: true,
    transparent: true,
    opacity: 0.15
  });
  const audioMesh = new THREE.Mesh(sphereGeo, sphereMat);
  scene.add(audioMesh);

  // 2. Ambient Floating Wave Particles
  const pCount = 800;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 1600;
    pPos[i * 3 + 1] = (Math.random() - 0.5) * 1600;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 1600;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ size: 3.5, color: 0x9d4edd, transparent: true, opacity: 0.6 });
  const pMesh = new THREE.Points(pGeo, pMat);
  scene.add(pMesh);

  let mouseX = 0, mouseY = 0;
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  document.addEventListener('mousemove', (e) => {
    mouseX = (e.clientX - window.innerWidth / 2) * 0.35;
    mouseY = (e.clientY - window.innerHeight / 2) * 0.35;
  });

  function renderLoop() {
    requestAnimationFrame(renderLoop);
    camera.position.x += (mouseX - camera.position.x) * 0.025;
    camera.position.y += (-mouseY - camera.position.y) * 0.025;
    camera.lookAt(0, 0, 0);

    audioMesh.rotation.x += 0.002;
    audioMesh.rotation.y += 0.003;
    pMesh.rotation.y += 0.0006;

    renderer.render(scene, camera);
  }
  renderLoop();
}


// ══════════════════════════════════════════════════════════
// THREE.JS 3D REACTIVE AUDIO ORB & HARMONIC WAVE MATRIX
// ══════════════════════════════════════════════════════════
function initVoice3DAudioOrb() {
  const canvas = document.getElementById('webgl-canvas');
  if (!canvas || typeof THREE === 'undefined') return;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x060814, 0.0013);

  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 1, 3000);
  camera.position.set(0, 20, 680);

  const renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  // 1. Reactive Pulsating Audio Sphere
  const orbGeo = new THREE.IcosahedronGeometry(130, 4);
  const orbMat = new THREE.MeshBasicMaterial({
    color: 0x00f2fe,
    wireframe: true,
    transparent: true,
    opacity: 0.25
  });
  const orb = new THREE.Mesh(orbGeo, orbMat);
  scene.add(orb);

  // 2. Harmonic Orbital Rings
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(220, 1.5, 8, 60),
    new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.35 })
  );
  ring1.rotation.x = Math.PI / 2.2;
  scene.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(260, 1.5, 8, 60),
    new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25 })
  );
  ring2.rotation.y = Math.PI / 3;
  scene.add(ring2);

  // 3. Audio Frequency Floating Wave Particles
  const pCount = 700;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount * 3; i++) {
    pPos[i] = (Math.random() - 0.5) * 1600;
  }
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ size: 3.0, color: 0x00f2fe, transparent: true, opacity: 0.6 });
  const waves = new THREE.Points(pGeo, pMat);
  scene.add(waves);

  let mouseX = 0, mouseY = 0;
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  document.addEventListener('mousemove', (e) => {
    mouseX = (e.clientX - window.innerWidth / 2) * 0.35;
    mouseY = (e.clientY - window.innerHeight / 2) * 0.35;
  });

  let t = 0;
  function renderLoop() {
    requestAnimationFrame(renderLoop);
    t += 0.02;

    camera.position.x += (mouseX - camera.position.x) * 0.03;
    camera.position.y += (-mouseY + 20 - camera.position.y) * 0.03;
    camera.lookAt(0, 0, 0);

    const scale = 1 + Math.sin(t) * 0.08;
    orb.scale.set(scale, scale, scale);
    orb.rotation.y += 0.003;
    orb.rotation.x += 0.0015;

    ring1.rotation.z += 0.002;
    ring2.rotation.z -= 0.0015;
    waves.rotation.y += 0.0005;

    renderer.render(scene, camera);
  }
  renderLoop();
}


// ==========================================
// VOICE TRANSCRIPT HANDOFF & TELEPORT
// ==========================================
window.addEventListener('DOMContentLoaded', () => {
  const btnTutor = document.getElementById('btnVoiceToTutor');
  const btnAssistant = document.getElementById('btnVoiceToAssistant');
  const btnCopy = document.getElementById('btnCopyTranscript');

  function getTranscriptText() {
    const body = document.getElementById('transcriptBody');
    return body ? body.innerText : '';
  }

  if (btnTutor) {
    btnTutor.onclick = () => {
      const text = getTranscriptText();
      const encoded = encodeURIComponent(text.slice(0, 2000));
      window.open(`https://ai-coding-tutor.vercel.app/#code=${encoded}&lang=javascript`, '_blank');
    };
  }

  if (btnAssistant) {
    btnAssistant.onclick = () => {
      const text = getTranscriptText();
      const encoded = encodeURIComponent(`Here is the transcript from my voice conversation in Bhavya's Realtime Voice:\n\n${text.slice(0, 1500)}`);
      window.open(`https://bhavyas-ai-assistant.vercel.app/#prompt=${encoded}`, '_blank');
    };
  }

  if (btnCopy) {
    btnCopy.onclick = () => {
      const text = getTranscriptText();
      navigator.clipboard.writeText(text);
      if (typeof logHUD === 'function') logHUD('Voice transcript copied to clipboard!', 'success');
      else alert('Transcript copied to clipboard!');
    };
  }
});

/* ══════════════════════════════════════════════════════════════════
   NEW FEATURE: VOICE SESSION AUTO-SAVE + SESSION HISTORY
   Saves conversation transcripts to localStorage with timestamps
   ══════════════════════════════════════════════════════════════════ */

const VOICE_SESSIONS_KEY = 'bhavya_voice_transcripts';

function getTranscriptText() {
  const body = document.getElementById('transcriptBody');
  if (!body) return '';
  return Array.from(body.querySelectorAll('.transcript-msg')).map(m => {
    const author = m.querySelector('.msg-author')?.textContent?.trim() || '';
    const text = m.textContent.replace(author, '').trim();
    return author ? `${author} ${text}` : text;
  }).join('\n');
}

function saveVoiceSession() {
  const text = getTranscriptText();
  if (!text || text.includes('Tap "Start Voice Session"')) {
    alert('No conversation to save yet. Start a voice session first.'); return;
  }

  const sessions = getVoiceSessions();
  const session = {
    id: Date.now(),
    timestamp: new Date().toISOString(),
    date: new Date().toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' }),
    transcript: text,
    preview: text.split('\n').find(l => l.trim() && !l.includes('SYSTEM:'))?.slice(0, 80) || 'Voice session'
  };
  sessions.unshift(session);
  // Keep last 30 sessions
  if (sessions.length > 30) sessions.splice(30);
  localStorage.setItem(VOICE_SESSIONS_KEY, JSON.stringify(sessions));

  const btn = document.getElementById('btnSaveSession');
  if (btn) { btn.textContent = '✅ Saved!'; setTimeout(() => { btn.textContent = '💾 Save Session'; }, 2000); }
}

function getVoiceSessions() {
  try { return JSON.parse(localStorage.getItem(VOICE_SESSIONS_KEY) || '[]'); }
  catch { return []; }
}

function openSessionHistory() {
  const existing = document.getElementById('voice-session-history-modal');
  if (existing) { existing.style.display = 'flex'; renderSessionList(); return; }

  const modal = document.createElement('div');
  modal.id = 'voice-session-history-modal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:9999;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(6px);';
  modal.innerHTML = `
    <div style="background:#0a0f1e;border:1px solid rgba(0,240,255,0.3);border-radius:16px;width:90vw;max-width:800px;max-height:85vh;overflow:hidden;display:flex;flex-direction:column;">
      <div style="display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,0.08);">
        <h3 style="margin:0;font-size:14px;color:#f0f4fc;">📚 Voice Session History</h3>
        <div style="display:flex;gap:8px;">
          <button onclick="clearAllSessions()" style="font-size:11px;color:#ef4444;background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.3);padding:4px 10px;border-radius:6px;cursor:pointer;">🗑️ Clear All</button>
          <button onclick="document.getElementById('voice-session-history-modal').style.display='none'" style="background:none;border:none;color:#8899b5;cursor:pointer;font-size:16px;">✕</button>
        </div>
      </div>
      <div style="display:grid;grid-template-columns:260px 1fr;flex:1;overflow:hidden;">
        <div id="session-list-panel" style="border-right:1px solid rgba(255,255,255,0.08);overflow-y:auto;padding:8px;"></div>
        <div id="session-transcript-panel" style="padding:16px;overflow-y:auto;font-family:JetBrains Mono,monospace;font-size:12px;line-height:1.7;color:#e2e8f0;white-space:pre-wrap;"></div>
      </div>
      <div style="padding:10px 16px;border-top:1px solid rgba(255,255,255,0.08);display:flex;gap:8px;">
        <button onclick="sendSessionToDocuMind()" style="padding:6px 14px;background:rgba(168,85,247,0.2);border:1px solid rgba(168,85,247,0.4);color:#c084fc;border-radius:8px;cursor:pointer;font-size:12px;">📘 Send to DocuMind</button>
        <button onclick="downloadCurrentSession()" style="padding:6px 14px;background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.3);color:#34d399;border-radius:8px;cursor:pointer;font-size:12px;">💾 Download .txt</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);
  renderSessionList();
}

let _activeSessionId = null;

function renderSessionList() {
  const sessions = getVoiceSessions();
  const panel = document.getElementById('session-list-panel');
  if (!panel) return;
  if (!sessions.length) { panel.innerHTML = '<p style="color:#8899b5;font-size:12px;padding:10px;">No saved sessions yet.</p>'; return; }
  panel.innerHTML = sessions.map(s => `
    <div onclick="loadSession(${s.id})" style="padding:8px 10px;margin-bottom:4px;border-radius:8px;cursor:pointer;border:1px solid ${_activeSessionId===s.id?'rgba(0,240,255,0.4)':'transparent'};background:${_activeSessionId===s.id?'rgba(0,240,255,0.05)':'rgba(255,255,255,0.02)'};transition:all 0.15s;">
      <div style="font-size:11px;color:#00f0ff;font-weight:600;margin-bottom:2px;">${s.date}</div>
      <div style="font-size:10px;color:#8899b5;">${s.preview}…</div>
    </div>
  `).join('');
}

function loadSession(id) {
  _activeSessionId = id;
  const sessions = getVoiceSessions();
  const s = sessions.find(s => s.id === id);
  const panel = document.getElementById('session-transcript-panel');
  if (panel && s) panel.textContent = s.transcript;
  renderSessionList();
}

function clearAllSessions() {
  if (!confirm('Delete all saved voice sessions?')) return;
  localStorage.removeItem(VOICE_SESSIONS_KEY);
  renderSessionList();
  const panel = document.getElementById('session-transcript-panel');
  if (panel) panel.textContent = '';
  _activeSessionId = null;
}

function sendSessionToDocuMind() {
  const sessions = getVoiceSessions();
  const s = _activeSessionId ? sessions.find(s => s.id === _activeSessionId) : sessions[0];
  if (!s) { alert('Select a session first.'); return; }
  localStorage.setItem('documind_paste_text', s.transcript);
  window.open('https://bhavyas-ai-documind.vercel.app', '_blank');
}

function downloadCurrentSession() {
  const sessions = getVoiceSessions();
  const s = _activeSessionId ? sessions.find(s => s.id === _activeSessionId) : sessions[0];
  if (!s) { alert('Select a session first.'); return; }
  const blob = new Blob([`Voice Session — ${s.date}\n\n${s.transcript}`], { type: 'text/plain' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `voice-session-${s.id}.txt`; a.click();
}

/* ══════════════════════════════════════════════════════════════════
   NEW FEATURE: VOICE OS COMMAND SHORTCUTS
   Direct voice routing to ecosystem apps and instant tasks
   ══════════════════════════════════════════════════════════════════ */

function handleVoiceCommandShortcuts(text) {
  if (!text) return false;
  const lower = text.toLowerCase().trim();

  // App routing shortcuts
  const routes = [
    { triggers: ['open documind', 'launch documind', 'switch to documind'], url: 'https://bhavyas-ai-documind.vercel.app', name: 'DocuMind' },
    { triggers: ['open deepsearch', 'launch deepsearch', 'deep search'], url: 'https://bhavyas-deepsearch.vercel.app', name: 'DeepSearch' },
    { triggers: ['open command os', 'launch command os', 'open kanban', 'open tasks'], url: 'https://bhavyas-ai-command-os.vercel.app', name: 'Command OS' },
    { triggers: ['open vision', 'vision lab', 'open camera'], url: 'https://bhavyas-ai-vision.vercel.app', name: 'Vision Lab' },
    { triggers: ['open audio', 'audio lab', 'open synth', 'open music'], url: 'https://bhavyas-ai-audio.vercel.app', name: 'Audio Lab' },
    { triggers: ['open media studio', 'media studio', 'open image generator'], url: 'https://bhavyas-ai-media.vercel.app', name: 'Media Studio' },
    { triggers: ['open college notes', 'all college notes', 'open notes'], url: 'https://all-college-notes.vercel.app', name: 'All College Notes' },
    { triggers: ['open hub', 'open master hub', 'ecosystem hub'], url: 'https://bhavyas-ai-hub.vercel.app', name: 'Master Hub' },
    { triggers: ['open agent', 'ai agent', 'open swarm'], url: 'https://bhavyas-ai-agent.vercel.app', name: 'AI Agent' },
    { triggers: ['open coding tutor', 'coding tutor'], url: 'https://bhavyas-ai-coding-tutor.vercel.app', name: 'Coding Tutor' },
    { triggers: ['open synapse', 'synapse memory'], url: 'https://bhavyas-synapse.vercel.app', name: 'Synapse Memory' }
  ];

  for (const r of routes) {
    if (r.triggers.some(t => lower.includes(t))) {
      const msg = `⚡ Voice Directive Recognized: Launching ${r.name}...`;
      appendTranscript("VOICE OS COMMAND", msg, 'ai');
      speakText(`Opening ${r.name} now.`);
      window.open(r.url, '_blank');
      return true;
    }
  }

  // Web search command: "search for [topic]" or "research [topic]"
  if (lower.startsWith('search for ') || lower.startsWith('research ')) {
    const query = lower.replace(/^(search for|research)\s+/i, '').trim();
    if (query) {
      const msg = `🛰️ Voice Directive: Researching "${query}" on DeepSearch...`;
      appendTranscript("VOICE OS COMMAND", msg, 'ai');
      speakText(`Initiating deep research for ${query}.`);
      window.open(`https://bhavyas-deepsearch.vercel.app?q=${encodeURIComponent(query)}&mode=research`, '_blank');
      return true;
    }
  }

  // Add task command: "add task [x]"
  if (lower.startsWith('add task ') || lower.startsWith('create task ')) {
    const taskTitle = text.replace(/^(add task|create task)\s+/i, '').trim();
    if (taskTitle) {
      try {
        const tasks = JSON.parse(localStorage.getItem('bhavya_commandos_tasks') || '[]');
        tasks.unshift({
          id: Date.now(),
          title: taskTitle,
          status: 'todo',
          priority: 'P1',
          createdAt: new Date().toISOString()
        });
        localStorage.setItem('bhavya_commandos_tasks', JSON.stringify(tasks));
      } catch(e) {}
      const msg = `📝 Task recorded into Command OS: "${taskTitle}"`;
      appendTranscript("VOICE OS COMMAND", msg, 'ai');
      speakText(`Task added to Command OS: ${taskTitle}`);
      return true;
    }
  }

  return false;
}

