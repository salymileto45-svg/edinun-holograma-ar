/* ==========================================================================
   EDINUN · Motor de Realidad Aumentada Holográfica (Three.js + GLSL + jsQR)
   ========================================================================== */

(function () {
  'use strict';

  // -----------------------------
  // 1. Mensajes de Bienvenida EDINUN
  // -----------------------------
  const DIALOGUES = {
    welcome:
      '¡Hola! Bienvenido a EDINUN. Qué alegría recibirte hoy en nuestra empresa. Aquí impulsamos la educación con innovación, creatividad y pasión por el aprendizaje. ¡Disfruta tu visita!',
    about:
      'En EDINUN creamos textos escolares, literatura infantil y juvenil y soluciones pedagógicas que acompañan a miles de estudiantes y docentes. ¡Construimos juntos el futuro de la educación!',
    qrAnchored:
      '¡Código QR detectado! Ahora estoy proyectado directamente sobre el marcador de EDINUN. Mueve tu cámara suavemente para observar mi holograma desde distintos ángulos.'
  };

  const HOLO_PRESETS = [
    { name: 'AR Vivo', tintMix: 0.36, primary: [0.05, 0.92, 1.0], rim: [0.22, 0.98, 1.0], scanStrength: 0.24, opacity: 0.92 },
    { name: 'Cian Puro', tintMix: 0.78, primary: [0.0, 0.94, 1.0], rim: [0.55, 1.0, 1.0], scanStrength: 0.42, opacity: 0.84 },
    { name: 'Dorado EDINUN', tintMix: 0.44, primary: [0.98, 0.79, 0.34], rim: [0.25, 0.95, 1.0], scanStrength: 0.26, opacity: 0.92 }
  ];

  // -----------------------------
  // 2. Referencias DOM
  // -----------------------------
  const videoEl = document.getElementById('ar-video');
  const studioBg = document.getElementById('virtual-studio-bg');
  const canvasEl = document.getElementById('hologram-canvas');
  const portalEl = document.getElementById('welcome-portal');
  const hudEl = document.getElementById('ar-hud');
  const reticleEl = document.getElementById('ar-reticle');
  const qrGuideEl = document.getElementById('qr-scan-guide');
  const statusTextEl = document.getElementById('hud-status-text');
  const speechTextEl = document.getElementById('speech-text');
  const waveBarsEl = document.getElementById('wave-bars');
  const toastEl = document.getElementById('toast');

  const btnStartAR = document.getElementById('btn-start-ar');
  const btnStartPreview = document.getElementById('btn-start-preview');
  const btnMute = document.getElementById('btn-mute');
  const iconSoundOn = document.getElementById('icon-sound-on');
  const iconSoundOff = document.getElementById('icon-sound-off');
  const btnReplayWelcome = document.getElementById('btn-replay-welcome');
  const btnAboutEdinun = document.getElementById('btn-about-edinun');
  const btnHoloStyle = document.getElementById('btn-holo-style');
  const btnQrAnchor = document.getElementById('btn-qr-anchor');
  const btnRebeam = document.getElementById('btn-rebeam');
  const portalPreviewImg = document.getElementById('portal-preview-img');

  if (portalPreviewImg && window.EDINUN_CHARACTER_DATA_URI) {
    portalPreviewImg.onerror = () => {
      portalPreviewImg.src = window.EDINUN_CHARACTER_DATA_URI;
    };
  }

  // -----------------------------
  // 3. Estado Global de la App
  // -----------------------------
  const state = {
    started: false,
    cameraActive: false,
    muted: false,
    speaking: false,
    presetIndex: 0,
    revealProgress: 0,
    revealTarget: 1,
    qrAnchorEnabled: false,
    qrDetected: false,
    qrLastSeen: 0,
    qrAnnounced: false,
    // Transformaciones de usuario (gestos)
    userRotY: 0,
    targetRotY: 0,
    userScale: 1,
    targetScale: 1,
    // Posición anclada a QR o centrada (elevada sobre el HUD inferior)
    targetPosX: 0,
    targetPosY: 0.56,
    targetAnchorScale: 1,
    // Giroscopio
    gyroX: 0,
    gyroY: 0,
    toastTimer: null,
    typewriterTimer: null
  };

  // -----------------------------
  // 4. Utilidades de UI & Audio Synth
  // -----------------------------
  function showToast(msg, duration = 2600) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, duration);
  }

  let audioCtx = null;
  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function playBeamSound() {
    if (state.muted) return;
    ensureAudioCtx();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    // Barrido ascendente holográfico
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.65);
    osc.frequency.exponentialRampToValueAtTime(520, now + 1.15);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.25);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 1.28);

    // Acorde cristalino sci-fi
    [523.25, 659.25, 987.77].forEach((freq, idx) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, now + 0.25 + idx * 0.08);
      g.gain.setValueAtTime(0.0001, now + 0.25 + idx * 0.08);
      g.gain.linearRampToValueAtTime(0.032, now + 0.34 + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.35 + idx * 0.08);
      o.connect(g);
      g.connect(audioCtx.destination);
      o.start(now + 0.25 + idx * 0.08);
      o.stop(now + 1.4 + idx * 0.08);
    });
  }

  function playUiClick(freq = 680) {
    if (state.muted) return;
    ensureAudioCtx();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.07);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  function playQrLockSound() {
    if (state.muted) return;
    ensureAudioCtx();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    [740, 1110].forEach((f, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      gain.gain.setValueAtTime(0.045, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.08 + 0.14);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.15);
    });
  }

  // -----------------------------
  // 5. Voz de Bienvenida (Web Speech API) + Subtítulos Animados
  // -----------------------------
  let selectedVoice = null;

  function pickSpanishVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || !voices.length) return null;

    const esVoices = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith('es'));
    if (!esVoices.length) return null;

    const preferredKeywords = ['google español', 'dalia', 'sabina', 'alvaro', 'jorge', 'paulina', 'monica', 'helena', 'es-ec', 'es-mx', 'es-419', 'es-es'];
    for (const kw of preferredKeywords) {
      const found = esVoices.find(
        (v) => v.name.toLowerCase().includes(kw) || v.lang.toLowerCase().includes(kw)
      );
      if (found) return found;
    }
    return esVoices[0];
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {
      selectedVoice = pickSpanishVoice();
    };
    selectedVoice = pickSpanishVoice();
  }

  function setSpeakingUI(isSpeaking) {
    state.speaking = isSpeaking;
    waveBarsEl.classList.toggle('speaking', isSpeaking);
  }

  function animateSubtitles(text) {
    clearInterval(state.typewriterTimer);
    speechTextEl.textContent = '';
    let i = 0;
    const stepMs = Math.max(18, Math.min(34, Math.floor(4200 / Math.max(1, text.length))));
    state.typewriterTimer = setInterval(() => {
      i += 2;
      speechTextEl.textContent = text.slice(0, i);
      if (i >= text.length) {
        speechTextEl.textContent = text;
        clearInterval(state.typewriterTimer);
      }
    }, stepMs);
  }

  let fallbackSpeakTimeout = null;
  function speakMessage(text) {
    animateSubtitles(text);
    clearTimeout(fallbackSpeakTimeout);

    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {}
    }

    if (state.muted || !('speechSynthesis' in window)) {
      setSpeakingUI(true);
      fallbackSpeakTimeout = setTimeout(() => setSpeakingUI(false), Math.min(7500, Math.max(3200, text.length * 48)));
      return;
    }

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'es-419';
    utter.rate = 1.01;
    utter.pitch = 1.06;
    utter.volume = 1;

    if (!selectedVoice) selectedVoice = pickSpanishVoice();
    if (selectedVoice) {
      utter.voice = selectedVoice;
      utter.lang = selectedVoice.lang;
    }

    utter.onstart = () => setSpeakingUI(true);
    utter.onend = () => setSpeakingUI(false);
    utter.onerror = () => setSpeakingUI(false);

    setSpeakingUI(true);
    try {
      window.speechSynthesis.speak(utter);
    } catch (_) {
      fallbackSpeakTimeout = setTimeout(() => setSpeakingUI(false), 5000);
    }

    // Seguro anti-bloqueo en Safari/iOS si onend no dispara
    fallbackSpeakTimeout = setTimeout(() => {
      if (!window.speechSynthesis.speaking) {
        setSpeakingUI(false);
      }
    }, Math.max(6000, text.length * 85));
  }

  // -----------------------------
  // 6. Escena 3D Holográfica con Three.js y Shaders GLSL
  // -----------------------------
  let renderer, scene, camera;
  let hologramRoot, characterGroup, emitterGroup;
  let characterUniforms, echoUniforms, beamUniforms;
  let ringOuter, ringInner, ringGold, brandCylinder, voiceRing, particlesMesh;
  let clock;

  // Shader del Personaje Holográfico
  const HOLO_VERTEX = `
    varying vec2 vUv;
    uniform float uTime;
    uniform float uReveal;
    uniform float uSpeaking;

    void main() {
      vUv = uv;
      vec3 pos = position;

      // Micro-ondulación holográfica ocasional
      float glitchWave = sin(uTime * 2.1) * sin(uTime * 5.7);
      float glitchMask = smoothstep(0.92, 0.99, glitchWave);
      float slice = sin(uv.y * 42.0 + uTime * 24.0);
      pos.x += glitchMask * slice * 0.018;

      // Sutil respiración orgánica en el torso
      float breathe = sin(uTime * 2.4) * 0.008 * smoothstep(0.15, 0.7, uv.y);
      pos.x *= (1.0 + breathe);

      // Leve pulso al hablar
      pos.z += uSpeaking * sin(uTime * 16.0 + uv.y * 8.0) * 0.005;

      gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
    }
  `;

  const HOLO_FRAGMENT = `
    precision highp float;
    varying vec2 vUv;

    uniform sampler2D uMap;
    uniform float uTime;
    uniform float uReveal;
    uniform float uSpeaking;
    uniform float uTintMix;
    uniform float uScanStrength;
    uniform float uOpacity;
    uniform vec3 uPrimaryColor;
    uniform vec3 uRimColor;
    uniform vec2 uTexelSize;

    void main() {
      // Efecto de materialización vertical ("Beam-In")
      if (vUv.y > uReveal) discard;

      // Micro-glitch horizontal de coordenadas UV
      float glitchBurst = smoothstep(0.94, 0.995, sin(uTime * 1.9) * cos(uTime * 4.3));
      float lineNoise = sin(vUv.y * 95.0 + uTime * 30.0);
      vec2 sampleUv = vUv;
      sampleUv.x += glitchBurst * lineNoise * 0.008;

      vec4 tex = texture2D(uMap, sampleUv);
      if (tex.a < 0.04) discard;

      // Detección de borde sobre el canal alfa para generar un halo Fresnel holográfico
      float aUp    = texture2D(uMap, sampleUv + vec2(0.0, uTexelSize.y * 3.0)).a;
      float aDown  = texture2D(uMap, sampleUv - vec2(0.0, uTexelSize.y * 3.0)).a;
      float aLeft  = texture2D(uMap, sampleUv - vec2(uTexelSize.x * 3.0, 0.0)).a;
      float aRight = texture2D(uMap, sampleUv + vec2(uTexelSize.x * 3.0, 0.0)).a;
      float aDiag1 = texture2D(uMap, sampleUv + vec2(uTexelSize.x * 2.2, uTexelSize.y * 2.2)).a;
      float aDiag2 = texture2D(uMap, sampleUv - vec2(uTexelSize.x * 2.2, uTexelSize.y * 2.2)).a;
      float minNeighbor = min(min(min(aUp, aDown), min(aLeft, aRight)), min(aDiag1, aDiag2));
      float edgeGlow = clamp((tex.a - minNeighbor) * 1.75, 0.0, 1.0);

      // Luminancia para mezcla holográfica manteniendo nitidez facial
      float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
      vec3 holoTone = uPrimaryColor * (0.48 + lum * 1.08);

      // Combinación entre color real del personaje y tinte holográfico
      vec3 col = mix(tex.rgb * 1.06, holoTone, uTintMix);

      // Líneas de escaneo ascendentes (scanlines)
      float scanFine = 0.5 + 0.5 * sin(vUv.y * 210.0 - uTime * 7.5);
      float scanBroad = 0.5 + 0.5 * sin(vUv.y * 22.0 - uTime * 2.4);
      col += uPrimaryColor * scanFine * uScanStrength * 0.42;
      col += uPrimaryColor * pow(scanBroad, 4.0) * 0.18;

      // Brillo de borde Fresnel holográfico (se intensifica suavemente al hablar)
      float speakPulse = 1.0 + uSpeaking * (0.28 + 0.22 * sin(uTime * 14.0));
      col += uRimColor * edgeGlow * 0.95 * speakPulse;

      // Desvanecimiento suave en los pies hacia el emisor de luz
      float feetGlow = smoothstep(0.18, 0.0, vUv.y);
      col += uPrimaryColor * feetGlow * 0.35;

      // Láser brillante en el borde de materialización
      float revealEdge = smoothstep(0.08, 0.0, abs(vUv.y - uReveal)) * step(uReveal, 0.995);
      col += vec3(0.75, 1.0, 1.0) * revealEdge * 1.8;

      // Parpadeo sutil de proyección lumínica
      float flicker = 0.965 + 0.035 * sin(uTime * 32.0 + sin(uTime * 9.0));

      float alpha = tex.a * uOpacity * flicker;
      alpha = clamp(alpha + edgeGlow * 0.35 * tex.a + revealEdge * 0.6, 0.0, 1.0);

      // Ligera transparencia en bandas de scanline para aspecto etéreo
      alpha *= (1.0 - (1.0 - scanFine) * uScanStrength * 0.38);

      gl_FragColor = vec4(col, alpha);
    }
  `;

  // Shader para el Cono Volumétrico de Luz del Proyector
  const BEAM_VERTEX = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const BEAM_FRAGMENT = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uReveal;
    uniform vec3 uColor;

    void main() {
      float verticalFade = pow(1.0 - vUv.y, 1.85) * smoothstep(0.0, 0.12, vUv.y);
      float rays = 0.55 + 0.45 * sin(vUv.x * 37.699 + uTime * 1.6) * sin(vUv.x * 18.849 - uTime * 1.1);
      float pulse = 0.85 + 0.15 * sin(uTime * 4.5 - vUv.y * 8.0);
      float alpha = verticalFade * rays * pulse * 0.24 * clamp(uReveal * 1.4, 0.15, 1.0);
      gl_FragColor = vec4(uColor, alpha);
    }
  `;

  function createBrandArcTexture() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.font = '700 44px "Space Grotesk", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const label = '✦  BIENVENIDO A EDINUN  ✦  HOLOGRAMA AR  ';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#aaf9ff';
    ctx.fillText(label, 256, 64);
    ctx.fillText(label, 768, 64);

    // Líneas decorativas superior e inferior
    ctx.fillStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.fillRect(0, 14, 1024, 3);
    ctx.fillStyle = 'rgba(244, 197, 83, 0.65)';
    ctx.fillRect(0, 110, 1024, 3);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  function createEmitterDiscTexture() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const cx = 256;
    const cy = 256;

    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 248);
    grad.addColorStop(0.0, 'rgba(180, 255, 255, 0.95)');
    grad.addColorStop(0.22, 'rgba(0, 240, 255, 0.55)');
    grad.addColorStop(0.55, 'rgba(0, 180, 255, 0.16)');
    grad.addColorStop(0.82, 'rgba(0, 240, 255, 0.08)');
    grad.addColorStop(1.0, 'rgba(0, 240, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Anillos técnicos segmentados
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.85)';
    ctx.lineWidth = 4;
    ctx.setLineDash([28, 16]);
    ctx.beginPath();
    ctx.arc(cx, cy, 210, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(244, 197, 83, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.arc(cx, cy, 165, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(160, 250, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.stroke();

    return new THREE.CanvasTexture(c);
  }

  function loadCharacterTexture(onReady) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.needsUpdate = true;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      onReady(tex, img.naturalWidth || 227, img.naturalHeight || 576);
    };
    img.onerror = () => {
      if (window.EDINUN_CHARACTER_DATA_URI && img.src !== window.EDINUN_CHARACTER_DATA_URI) {
        img.src = window.EDINUN_CHARACTER_DATA_URI;
      }
    };
    // Si se abre por file:// usamos directamente el data URI para evitar CORS de WebGL
    if (window.location.protocol === 'file:' && window.EDINUN_CHARACTER_DATA_URI) {
      img.src = window.EDINUN_CHARACTER_DATA_URI;
    } else {
      img.src = 'assets/personaje-edinun.png';
    }
  }

  function initThreeScene() {
    if (typeof THREE === 'undefined') {
      showToast('Error al cargar Three.js. Verifica tu conexión a internet.', 5000);
      return;
    }

    clock = new THREE.Clock();
    scene = new THREE.Scene();

    const width = window.innerWidth;
    const height = window.innerHeight;
    camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const isPortrait = height > width;
    camera.position.set(0, 0.25, isPortrait ? 6.8 : 6.1);

    renderer = new THREE.WebGLRenderer({
      canvas: canvasEl,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);

    hologramRoot = new THREE.Group();
    state.targetPosY = isPortrait ? 0.52 : 0.62;
    hologramRoot.position.set(0, state.targetPosY, 0);
    scene.add(hologramRoot);

    // Grupo del emisor en la base (y = -1.25)
    emitterGroup = new THREE.Group();
    emitterGroup.position.set(0, -1.26, 0);
    hologramRoot.add(emitterGroup);

    // Disco brillante del emisor
    const discGeo = new THREE.PlaneGeometry(2.35, 2.35);
    const discMat = new THREE.MeshBasicMaterial({
      map: createEmitterDiscTexture(),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const discMesh = new THREE.Mesh(discGeo, discMat);
    discMesh.rotation.x = -Math.PI / 2;
    emitterGroup.add(discMesh);

    // Anillos 3D holográficos concéntricos
    ringOuter = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.015, 12, 72),
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending })
    );
    ringOuter.rotation.x = Math.PI / 2;
    ringOuter.position.y = 0.03;
    emitterGroup.add(ringOuter);

    ringInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.012, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x70fbff, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending })
    );
    ringInner.rotation.x = Math.PI / 2;
    ringInner.position.y = 0.08;
    emitterGroup.add(ringInner);

    ringGold = new THREE.Mesh(
      new THREE.TorusGeometry(0.82, 0.01, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xf4c553, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending })
    );
    ringGold.rotation.x = Math.PI / 2;
    ringGold.position.y = 0.13;
    emitterGroup.add(ringGold);

    // Anillo reactivo a la voz
    voiceRing = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 0.79, 64),
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    voiceRing.rotation.x = -Math.PI / 2;
    voiceRing.position.y = 0.04;
    emitterGroup.add(voiceRing);

    // Cinta circular flotante "BIENVENIDO A EDINUN"
    const brandGeo = new THREE.CylinderGeometry(0.98, 0.98, 0.2, 64, 1, true);
    const brandMat = new THREE.MeshBasicMaterial({
      map: createBrandArcTexture(),
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    brandCylinder = new THREE.Mesh(brandGeo, brandMat);
    brandCylinder.position.y = 0.18;
    emitterGroup.add(brandCylinder);

    // Cono volumétrico de luz proyectada hacia arriba
    beamUniforms = {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uColor: { value: new THREE.Color(0x00eaff) }
    };
    const beamGeo = new THREE.CylinderGeometry(1.12, 0.42, 2.85, 40, 1, true);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      uniforms: beamUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.y = 1.44;
    emitterGroup.add(beamMesh);

    // Partículas holográficas ascendentes
    const particleCount = 110;
    const positions = new Float32Array(particleCount * 3);
    const speeds = new Float32Array(particleCount);
    const colors = new Float32Array(particleCount * 3);
    const cCyan = new THREE.Color(0x00f0ff);
    const cGold = new THREE.Color(0xf4c553);

    for (let i = 0; i < particleCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 0.18 + Math.random() * 0.85;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.random() * 2.75;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
      speeds[i] = 0.32 + Math.random() * 0.55;

      const pick = Math.random() > 0.25 ? cCyan : cGold;
      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pGeo.userData.speeds = speeds;

    const pMat = new THREE.PointsMaterial({
      size: 0.045,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    particlesMesh = new THREE.Points(pGeo, pMat);
    emitterGroup.add(particlesMesh);

    // Grupo del Personaje Holográfico
    characterGroup = new THREE.Group();
    characterGroup.position.set(0, 0.28, 0);
    hologramRoot.add(characterGroup);

    loadCharacterTexture((texture, imgW, imgH) => {
      const aspect = imgW / imgH;
      const charHeight = 2.68;
      const charWidth = charHeight * aspect;
      const preset = HOLO_PRESETS[state.presetIndex];

      characterUniforms = {
        uMap: { value: texture },
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uSpeaking: { value: 0 },
        uTintMix: { value: preset.tintMix },
        uScanStrength: { value: preset.scanStrength },
        uOpacity: { value: preset.opacity },
        uPrimaryColor: { value: new THREE.Color(...preset.primary) },
        uRimColor: { value: new THREE.Color(...preset.rim) },
        uTexelSize: { value: new THREE.Vector2(1 / imgW, 1 / imgH) }
      };

      const charGeo = new THREE.PlaneGeometry(charWidth, charHeight, 12, 32);
      const charMat = new THREE.ShaderMaterial({
        vertexShader: HOLO_VERTEX,
        fragmentShader: HOLO_FRAGMENT,
        uniforms: characterUniforms,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false
      });

      const mainMesh = new THREE.Mesh(charGeo, charMat);
      characterGroup.add(mainMesh);

      // Capa de eco volumétrico trasera (para sensación de profundidad 3D al rotar)
      echoUniforms = {
        uMap: { value: texture },
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uSpeaking: { value: 0 },
        uTintMix: { value: 0.92 },
        uScanStrength: { value: 0.5 },
        uOpacity: { value: 0.24 },
        uPrimaryColor: { value: new THREE.Color(0x00f0ff) },
        uRimColor: { value: new THREE.Color(0x00f0ff) },
        uTexelSize: { value: new THREE.Vector2(1 / imgW, 1 / imgH) }
      };

      const echoMat = new THREE.ShaderMaterial({
        vertexShader: HOLO_VERTEX,
        fragmentShader: HOLO_FRAGMENT,
        uniforms: echoUniforms,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });

      const echoBack = new THREE.Mesh(charGeo, echoMat);
      echoBack.position.z = -0.075;
      echoBack.scale.set(1.015, 1.01, 1);
      characterGroup.add(echoBack);

      const echoFront = new THREE.Mesh(charGeo, echoMat);
      echoFront.position.z = 0.055;
      echoFront.scale.set(1.008, 1.005, 1);
      characterGroup.add(echoFront);
    });

    window.addEventListener('resize', onWindowResize);
    animate();
  }

  function onWindowResize() {
    if (!camera || !renderer) return;
    const isPortrait = window.innerHeight > window.innerWidth;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.position.z = isPortrait ? 6.8 : 6.1;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (!state.qrDetected) {
      state.targetPosY = isPortrait ? 0.52 : 0.62;
    }
  }

  function applyHoloPreset(index) {
    state.presetIndex = index % HOLO_PRESETS.length;
    const p = HOLO_PRESETS[state.presetIndex];
    btnHoloStyle.textContent = `💎 Estilo: ${p.name}`;

    if (characterUniforms) {
      characterUniforms.uTintMix.value = p.tintMix;
      characterUniforms.uScanStrength.value = p.scanStrength;
      characterUniforms.uOpacity.value = p.opacity;
      characterUniforms.uPrimaryColor.value.setRGB(...p.primary);
      characterUniforms.uRimColor.value.setRGB(...p.rim);
    }
    if (beamUniforms) {
      beamUniforms.uColor.value.setRGB(...p.primary);
    }
    showToast(`Estilo holográfico: ${p.name}`);
  }

  function triggerBeamIn() {
    state.revealProgress = 0.0;
    state.revealTarget = 1.0;
    playBeamSound();
  }

  // -----------------------------
  // 7. Bucle Principal de Renderizado (60 FPS)
  // -----------------------------
  function animate() {
    requestAnimationFrame(animate);
    if (!renderer || !scene || !camera) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.getElapsedTime();

    // Animación de materialización ("Beam-In")
    if (state.started && state.revealProgress < state.revealTarget) {
      state.revealProgress = Math.min(state.revealTarget, state.revealProgress + dt * 0.68);
    }

    // Suavizado del estado de habla
    const speakTarget = state.speaking ? 1.0 : 0.0;
    if (characterUniforms) {
      characterUniforms.uTime.value = elapsed;
      characterUniforms.uReveal.value = state.revealProgress;
      characterUniforms.uSpeaking.value += (speakTarget - characterUniforms.uSpeaking.value) * Math.min(1, dt * 8);
    }
    if (echoUniforms) {
      echoUniforms.uTime.value = elapsed;
      echoUniforms.uReveal.value = state.revealProgress;
      echoUniforms.uSpeaking.value = characterUniforms ? characterUniforms.uSpeaking.value : 0;
    }
    if (beamUniforms) {
      beamUniforms.uTime.value = elapsed;
      beamUniforms.uReveal.value = state.revealProgress;
    }

    // Animación orgánica de levitación y saludo suave del personaje
    if (characterGroup) {
      const hoverY = Math.sin(elapsed * 2.0) * 0.055;
      const talkBob = state.speaking ? Math.sin(elapsed * 11.0) * 0.012 : 0;
      characterGroup.position.y = 0.22 + hoverY + talkBob;
      characterGroup.rotation.z = Math.sin(elapsed * 1.25) * 0.022;
    }

    // Rotación de anillos y banda EDINUN del proyector
    if (ringOuter) ringOuter.rotation.z = elapsed * 0.65;
    if (ringInner) ringInner.rotation.z = -elapsed * 1.1;
    if (ringGold) ringGold.rotation.z = elapsed * 0.42;
    if (brandCylinder) brandCylinder.rotation.y = -elapsed * 0.36;

    // Anillo pulsante de voz
    if (voiceRing) {
      const sp = characterUniforms ? characterUniforms.uSpeaking.value : 0;
      const pulse = 1.0 + sp * (0.14 + 0.14 * Math.sin(elapsed * 10.0));
      voiceRing.scale.set(pulse, pulse, 1);
      voiceRing.material.opacity = sp * (0.35 + 0.25 * Math.sin(elapsed * 12.0));
    }

    // Partículas ascendentes
    if (particlesMesh) {
      const posAttr = particlesMesh.geometry.attributes.position;
      const speeds = particlesMesh.geometry.userData.speeds;
      for (let i = 0; i < speeds.length; i++) {
        let y = posAttr.getY(i) + speeds[i] * dt;
        if (y > 2.8) y = 0.04;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
      particlesMesh.rotation.y = elapsed * 0.18;
    }

    // Suavizado de gestos + giroscopio + anclaje QR
    state.userRotY += (state.targetRotY - state.userRotY) * Math.min(1, dt * 8);
    state.userScale += (state.targetScale - state.userScale) * Math.min(1, dt * 8);

    // Si pasó mucho tiempo sin ver el QR, regresa suavemente al centro en modo libre
    if (state.qrAnchorEnabled && state.qrDetected && performance.now() - state.qrLastSeen > 2600) {
      state.qrDetected = false;
      state.targetPosX = 0;
      state.targetPosY = window.innerHeight > window.innerWidth ? 0.52 : 0.62;
      state.targetAnchorScale = 1;
      qrGuideEl.classList.add('searching');
      statusTextEl.textContent = 'BUSCANDO QR...';
    }

    if (hologramRoot) {
      hologramRoot.position.x += (state.targetPosX - hologramRoot.position.x) * Math.min(1, dt * 7);
      hologramRoot.position.y += (state.targetPosY - hologramRoot.position.y) * Math.min(1, dt * 7);

      const desiredScale = state.userScale * state.targetAnchorScale;
      const nextScale = hologramRoot.scale.x + (desiredScale - hologramRoot.scale.x) * Math.min(1, dt * 7);
      hologramRoot.scale.setScalar(nextScale);

      // Giroscopio sutil para paralaje espacial real
      hologramRoot.rotation.y = state.userRotY + state.gyroY * 0.32;
      hologramRoot.rotation.x = state.gyroX * 0.16;
    }

    renderer.render(scene, camera);
  }

  // -----------------------------
  // 8. Cámara WebAR y Escáner QR en Tiempo Real (jsQR)
  // -----------------------------
  const qrCanvas = document.createElement('canvas');
  const qrCtx = qrCanvas.getContext('2d', { willReadFrequently: true });
  let lastQrScanTime = 0;

  function scanQrLoop(now) {
    if (!state.cameraActive) return;
    requestAnimationFrame(scanQrLoop);

    if (!state.qrAnchorEnabled || typeof jsQR !== 'function') return;
    if (now - lastQrScanTime < 90) return; // ~11 FPS para mantener 60 FPS en WebGL
    lastQrScanTime = now;

    if (videoEl.readyState < videoEl.HAVE_ENOUGH_DATA) return;
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (!vw || !vh) return;

    // Reducimos resolución de análisis para velocidad instantánea en celulares
    const targetW = 360;
    const targetH = Math.round((vh / vw) * targetW);
    if (qrCanvas.width !== targetW || qrCanvas.height !== targetH) {
      qrCanvas.width = targetW;
      qrCanvas.height = targetH;
    }

    qrCtx.drawImage(videoEl, 0, 0, targetW, targetH);
    const imgData = qrCtx.getImageData(0, 0, targetW, targetH);
    const code = jsQR(imgData.data, targetW, targetH, { inversionAttempts: 'dontInvert' });

    if (code && code.location) {
      const loc = code.location;
      const cx = (loc.topLeftCorner.x + loc.topRightCorner.x + loc.bottomRightCorner.x + loc.bottomLeftCorner.x) / 4;
      const cy = (loc.topLeftCorner.y + loc.topRightCorner.y + loc.bottomRightCorner.y + loc.bottomLeftCorner.y) / 4;

      const qrPxWidth = Math.hypot(
        loc.topRightCorner.x - loc.topLeftCorner.x,
        loc.topRightCorner.y - loc.topLeftCorner.y
      );

      // Coordenadas normalizadas (-1 a +1) ajustadas por el recorte object-fit: cover
      const nx = (cx / targetW) * 2 - 1;
      const ny = -((cy / targetH) * 2 - 1);

      // Proyección aproximada al plano z = 0 de la cámara 3D
      const vFovRad = (camera.fov * Math.PI) / 180;
      const visibleH = 2 * Math.tan(vFovRad / 2) * camera.position.z;
      const visibleW = visibleH * camera.aspect;

      const worldX = nx * (visibleW * 0.45);
      // Elevamos el centro del holograma para que los pies queden justo sobre el QR
      const qrScale = Math.max(0.45, Math.min(1.55, (qrPxWidth / targetW) * 3.2));
      const worldY = ny * (visibleH * 0.45) + 0.95 * qrScale;

      state.targetPosX = worldX;
      state.targetPosY = worldY;
      state.targetAnchorScale = qrScale;
      state.qrLastSeen = performance.now();

      if (!state.qrDetected) {
        state.qrDetected = true;
        qrGuideEl.classList.remove('searching');
        statusTextEl.textContent = 'QR ANCLADO ✓';
        playQrLockSound();
        showToast('¡Código QR detectado! Holograma anclado.');
        if (!state.qrAnnounced) {
          state.qrAnnounced = true;
          speakMessage(DIALOGUES.qrAnchored);
        }
      }
    }
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Cámara no disponible en este navegador. Usando Vista Previa.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      videoEl.srcObject = stream;
      await videoEl.play();
      videoEl.classList.add('active');
      studioBg.classList.add('hidden');
      state.cameraActive = true;
      statusTextEl.textContent = 'CÁMARA AR ACTIVA';
      requestAnimationFrame(scanQrLoop);
      return true;
    } catch (err) {
      console.warn('Error iniciando cámara:', err);
      showToast('Sin acceso a cámara. Activando estudio holográfico 3D.', 3400);
      statusTextEl.textContent = 'MODO VISTA PREVIA';
      return false;
    }
  }

  // -----------------------------
  // 9. Giroscopio y Gestos Táctiles / Mouse
  // -----------------------------
  function initGyroscope() {
    const bindOrientation = () => {
      window.addEventListener('deviceorientation', (e) => {
        if (e.gamma == null || e.beta == null) return;
        const g = Math.max(-35, Math.min(35, e.gamma));
        const b = Math.max(-25, Math.min(25, e.beta - 60));
        state.gyroY = g / 35;
        state.gyroX = b / 35;
      });
    };

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission()
        .then((res) => { if (res === 'granted') bindOrientation(); })
        .catch(() => {});
    } else {
      bindOrientation();
    }
  }

  function initGestures() {
    let isDragging = false;
    let lastX = 0;
    let pinchDist = 0;
    let lastTap = 0;

    canvasEl.addEventListener('pointerdown', (e) => {
      isDragging = true;
      lastX = e.clientX;

      const now = performance.now();
      if (now - lastTap < 300) {
        state.targetRotY = 0;
        state.targetScale = 1;
        state.targetPosX = 0;
        state.targetPosY = window.innerHeight > window.innerWidth ? 0.52 : 0.62;
        state.targetAnchorScale = 1;
        showToast('Holograma centrado');
      }
      lastTap = now;
    });

    window.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      state.targetRotY += dx * 0.011;
    });

    window.addEventListener('pointerup', () => {
      isDragging = false;
    });

    canvasEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      state.targetScale = Math.max(0.55, Math.min(1.85, state.targetScale - e.deltaY * 0.001));
    }, { passive: false });

    // Pinch-to-zoom táctil
    canvasEl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
      }
    }, { passive: true });

    canvasEl.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchDist > 0) {
        const d = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const factor = d / pinchDist;
        pinchDist = d;
        state.targetScale = Math.max(0.55, Math.min(1.85, state.targetScale * factor));
      }
    }, { passive: true });
  }

  // -----------------------------
  // 10. Flujo de Inicio y Botones del HUD
  // -----------------------------
  async function launchExperience(useCamera) {
    ensureAudioCtx();
    state.started = true;
    portalEl.classList.add('hidden');
    hudEl.classList.add('active');
    reticleEl.classList.add('visible');

    initGyroscope();

    if (useCamera) {
      await startCamera();
    } else {
      statusTextEl.textContent = 'MODO VISTA PREVIA';
    }

    // Materializar holograma y dar la bienvenida a EDINUN
    triggerBeamIn();
    setTimeout(() => {
      speakMessage(DIALOGUES.welcome);
    }, 650);
  }

  btnStartAR.addEventListener('click', () => launchExperience(true));
  btnStartPreview.addEventListener('click', () => launchExperience(false));

  btnMute.addEventListener('click', () => {
    state.muted = !state.muted;
    btnMute.classList.toggle('muted', state.muted);
    iconSoundOn.style.display = state.muted ? 'none' : 'block';
    iconSoundOff.style.display = state.muted ? 'block' : 'none';
    if (state.muted && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingUI(false);
    } else {
      playUiClick(780);
    }
    showToast(state.muted ? 'Audio silenciado' : 'Audio activado');
  });

  btnReplayWelcome.addEventListener('click', () => {
    playUiClick(640);
    speakMessage(DIALOGUES.welcome);
  });

  btnAboutEdinun.addEventListener('click', () => {
    playUiClick(720);
    speakMessage(DIALOGUES.about);
  });

  btnHoloStyle.addEventListener('click', () => {
    playUiClick(820);
    applyHoloPreset(state.presetIndex + 1);
  });

  btnRebeam.addEventListener('click', () => {
    state.targetRotY = 0;
    triggerBeamIn();
    showToast('Reproyectando holograma EDINUN...');
  });

  btnQrAnchor.addEventListener('click', () => {
    playUiClick(700);
    if (!state.cameraActive) {
      showToast('El anclaje a QR requiere la cámara activa (Modo AR).', 3000);
      return;
    }
    state.qrAnchorEnabled = !state.qrAnchorEnabled;
    btnQrAnchor.classList.toggle('active', state.qrAnchorEnabled);

    if (state.qrAnchorEnabled) {
      state.qrDetected = false;
      qrGuideEl.classList.add('searching');
      statusTextEl.textContent = 'BUSCANDO QR...';
      showToast('Apunta la cámara al código QR de EDINUN', 2800);
    } else {
      qrGuideEl.classList.remove('searching');
      state.qrDetected = false;
      state.targetPosX = 0;
      state.targetPosY = window.innerHeight > window.innerWidth ? 0.52 : 0.62;
      state.targetAnchorScale = 1;
      statusTextEl.textContent = 'CÁMARA AR ACTIVA';
      showToast('Modo holograma libre activado');
    }
  });

  // Inicializar escena 3D en segundo plano para arranque instantáneo
  initThreeScene();
  initGestures();
})();
