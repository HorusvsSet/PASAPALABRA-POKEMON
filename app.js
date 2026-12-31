/**
 * Rosco Pokémon - Aplicación principal MEJORADA
 * PWA completa: offline, estadísticas, modo diario, 5 roscos, partículas, compartir
 */

'use strict';

// ========================================
// ESTADO GLOBAL DEL JUEGO
// ========================================

const GameState = {
    allRoscas: [],           // Todos los roscos cargados
    rosco: null,             // Datos del rosco actual (array de 27 preguntas)
    roscoIndex: 0,           // Índice del rosco seleccionado
    roscoId: null,           // ID del rosco (para daily)
    currentIndex: 0,         // Índice de la letra actual (0-26)
    score: { correct: 0, wrong: 0, pending: 27, pasapalabra: 0 },
    answered: new Array(27).fill(null), // null, 'correct', 'wrong', 'pasapalabra'
    timer: null,
    timeLeft: 180,
    totalTime: 180,
    isPaused: false,
    isGameActive: false,
    voices: [],
    selectedVoice: null,
    voiceSettings: { rate: 1, pitch: 1, volume: 1, sfxVolume: 0.7 },
    recognition: null,
    isListening: false,
    audioContext: null,
    soundEnabled: true,
    pendingPasapalabra: [],
    currentRound: 0,
    maxRounds: 3,
    startTime: 0,
    usedHints: 0,
    stats: null,             // Estadísticas persistentes
    isDaily: false,
    dailyDate: null,
};

// ========================================
// ELEMENTOS DOM (CACHÉ)
// ========================================

const DOM = {};

function cacheDOM() {
    DOM.screens = {
        select: document.getElementById('screen-select'),
        game: document.getElementById('screen-game'),
        results: document.getElementById('screen-results'),
    };

    DOM.select = {
        modeTabs: document.querySelectorAll('.mode-tab'),
        roscoListNormal: document.getElementById('rosco-list-normal'),
        roscoListDaily: document.getElementById('rosco-list-daily'),
        dailyTitle: document.getElementById('daily-title'),
        dailyDesc: document.getElementById('daily-desc'),
        dailyDate: document.getElementById('daily-date'),
        dailyBest: document.getElementById('daily-best'),
        btnStart: document.getElementById('btn-start'),
        btnSettings: document.getElementById('btn-settings'),
        btnStats: document.getElementById('btn-stats'),
        statsPreview: document.getElementById('stats-preview'),
        statsGrid: document.getElementById('stats-grid'),
        btnClearStats: document.getElementById('btn-clear-stats'),
    };

    DOM.game = {
        btnBack: document.getElementById('btn-back'),
        btnPause: document.getElementById('btn-pause'),
        btnSound: document.getElementById('btn-sound'),
        pauseIcon: document.getElementById('pause-icon'),
        playIcon: document.getElementById('play-icon'),
        soundOn: document.getElementById('sound-on'),
        soundOff: document.getElementById('sound-off'),
        timer: document.getElementById('timer'),
        timerProgress: document.getElementById('timer-progress'),
        timerText: document.getElementById('timer-text'),
        rosco: document.getElementById('rosco'),
        particlesContainer: document.getElementById('particles-container'),
        letterDisplay: document.getElementById('letter-display'),
        letterMode: document.getElementById('letter-mode'),
        roundIndicator: document.getElementById('round-indicator'),
        gameLogo: document.getElementById('game-logo'),
        questionCounter: document.getElementById('question-counter'),
        scoreCorrect: document.getElementById('score-correct'),
        scoreWrong: document.getElementById('score-wrong'),
        scorePending: document.getElementById('score-pending'),
        scoreMini: document.getElementById('score-mini'),
        questionText: document.getElementById('question-text'),
        voiceTranscript: document.getElementById('voice-transcript'),
        answerFeedback: document.getElementById('answer-feedback'),
        heardText: document.getElementById('heard-text'),
        btnMic: document.getElementById('btn-mic'),
        micLabel: document.getElementById('mic-label'),
        btnCorrect: document.getElementById('btn-correct'),
        btnPasapalabra: document.getElementById('btn-pasapalabra'),
        btnWrong: document.getElementById('btn-wrong'),
        textAnswer: document.getElementById('text-answer'),
        btnSubmitText: document.getElementById('btn-submit-text'),
        btnRepeat: document.getElementById('btn-repeat'),
    };

    DOM.results = {
        resultBadge: document.getElementById('result-badge'),
        finalMessage: document.getElementById('final-message'),
        finalCorrect: document.getElementById('final-correct'),
        finalWrong: document.getElementById('final-wrong'),
        finalPending: document.getElementById('final-pending'),
        finalTime: document.getElementById('final-time'),
        finalStreak: document.getElementById('final-streak'),
        finalAccuracy: document.getElementById('final-accuracy'),
        btnReplay: document.getElementById('btn-replay'),
        btnChangeRosco: document.getElementById('btn-change-rosco'),
        btnShare: document.getElementById('btn-share'),
    };

    DOM.modalVoice = {
        modal: document.getElementById('modal-voice'),
        close: document.getElementById('btn-close-voice'),
        voiceSelect: document.getElementById('voice-select'),
        voiceRate: document.getElementById('voice-rate'),
        voicePitch: document.getElementById('voice-pitch'),
        voiceVolume: document.getElementById('voice-volume'),
        sfxVolume: document.getElementById('sfx-volume'),
        rateValue: document.getElementById('rate-value'),
        pitchValue: document.getElementById('pitch-value'),
        volumeValue: document.getElementById('volume-value'),
        sfxVolumeValue: document.getElementById('sfx-volume-value'),
        btnTest: document.getElementById('btn-test-voice'),
    };

    DOM.modalPause = {
        modal: document.getElementById('modal-pause'),
        resume: document.getElementById('btn-resume'),
        quit: document.getElementById('btn-quit'),
    };

    DOM.modalConfirm = {
        modal: document.getElementById('modal-confirm'),
        message: document.getElementById('confirm-message'),
        yes: document.getElementById('btn-confirm-yes'),
        no: document.getElementById('btn-confirm-no'),
    };

    DOM.modalStats = {
        modal: document.getElementById('modal-stats'),
        close: document.getElementById('btn-close-stats'),
        body: document.getElementById('modal-stats-body'),
    };

    DOM.toastContainer = document.getElementById('toast-container');
}

// ========================================
// UTILIDADES
// ========================================

function normalizeText(text) {
    if (!text) return '';
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[¿?¡!.,;:()"'-]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
}

function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    const matrix = new Array(b.length + 1).fill(null).map(() => new Array(a.length + 1).fill(0));

    for (let i = 0; i <= a.length; i++) matrix[0][i] = i;
    for (let j = 0; j <= b.length; j++) matrix[j][0] = j;

    for (let j = 1; j <= b.length; j++) {
        for (let i = 1; i <= a.length; i++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            matrix[j][i] = Math.min(
                matrix[j][i - 1] + 1,
                matrix[j - 1][i] + 1,
                matrix[j - 1][i - 1] + cost
            );
        }
    }

    return matrix[b.length][a.length];
}

function checkAnswer(userAnswer, questionData) {
    const normalizedUser = normalizeText(userAnswer);
    const normalizedCorrect = normalizeText(questionData.answer);

    if (normalizedUser === normalizedCorrect) return { match: true, type: 'exact' };

    if (questionData.aliases) {
        for (const alias of questionData.aliases) {
            if (normalizeText(alias) === normalizedUser) {
                return { match: true, type: 'alias', matched: alias };
            }
        }
    }

    const maxDist = Math.max(2, Math.floor(normalizedCorrect.length * 0.28));
    const dist = levenshtein(normalizedUser, normalizedCorrect);

    if (dist <= maxDist) {
        return { match: true, type: 'fuzzy', distance: dist };
    }

    const userWords = normalizedUser.split(' ');
    const correctWords = normalizedCorrect.split(' ');
    const keyWords = correctWords.filter(w => w.length > 2);
    const matchedKeyWords = keyWords.filter(kw => userWords.some(uw => uw.includes(kw) || kw.includes(uw)));

    if (matchedKeyWords.length >= keyWords.length * 0.65 && matchedKeyWords.length > 0) {
        return { match: true, type: 'keywords', matched: matchedKeyWords.join(' ') };
    }

    return { match: false, type: 'none' };
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
}

function formatDateKey(date = new Date()) {
    return date.toISOString().split('T')[0];
}

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }

// ========================================
// ALMACENAMIENTO LOCAL (STATS)
// ========================================

const STORAGE_KEY = 'rosco_pokemon_stats_v2';

function loadStats() {
    try {
        const data = localStorage.getItem(STORAGE_KEY);
        if (data) {
            const parsed = JSON.parse(data);
            // Migración de versión anterior
            if (!parsed.version) {
                parsed.version = 2;
                parsed.games = parsed.games || [];
                parsed.daily = parsed.daily || {};
                parsed.streak = parsed.streak || 0;
                parsed.lastPlayed = parsed.lastPlayed || null;
            }
            return parsed;
        }
    } catch (e) {
        console.warn('Error cargando stats:', e);
    }
    return {
        version: 2,
        games: [],
        daily: {},
        streak: 0,
        lastPlayed: null,
        totalCorrect: 0,
        totalWrong: 0,
        totalPasapalabra: 0,
        bestTime: null,
        perfectRoscas: 0,
    };
}

function saveStats(stats) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
    } catch (e) {
        console.warn('Error guardando stats:', e);
    }
}

function recordGame(result) {
    const stats = GameState.stats;
    const today = formatDateKey();

    stats.games.unshift({
        date: today,
        timestamp: Date.now(),
        roscoId: GameState.roscoId,
        roscoIndex: GameState.roscoIndex,
        isDaily: GameState.isDaily,
        correct: result.correct,
        wrong: result.wrong,
        pasapalabra: result.pasapalabra,
        timeUsed: result.timeUsed,
        rounds: GameState.currentRound + 1,
    });

    // Mantener solo últimos 100 juegos
    if (stats.games.length > 100) stats.games = stats.games.slice(0, 100);

    stats.totalCorrect += result.correct;
    stats.totalWrong += result.wrong;
    stats.totalPasapalabra += result.pasapalabra;

    if (result.correct === 27) {
        stats.perfectRoscas++;
        if (!stats.bestTime || result.timeUsed < stats.bestTime) {
            stats.bestTime = result.timeUsed;
        }
    }

    // Racha diaria
    if (GameState.isDaily) {
        const dailyKey = GameState.dailyDate;
        if (!stats.daily[dailyKey] || result.correct > stats.daily[dailyKey].bestScore) {
            stats.daily[dailyKey] = {
                bestScore: result.correct,
                bestTime: result.timeUsed,
                playedAt: Date.now(),
            };
        }

        // Actualizar racha
        const lastPlayed = stats.lastPlayed ? formatDateKey(new Date(stats.lastPlayed)) : null;
        const yesterday = formatDateKey(new Date(Date.now() - 86400000));

        if (lastPlayed === yesterday) {
            stats.streak++;
        } else if (lastPlayed !== today) {
            stats.streak = 1;
        }
        stats.lastPlayed = Date.now();
    }

    saveStats(stats);
    GameState.stats = stats;
}

function getDailyBest(dailyKey) {
    return GameState.stats.daily[dailyKey]?.bestScore ?? null;
}

// ========================================
// TOAST NOTIFICATIONS
// ========================================

function showToast(message, type = 'info', duration = 3000) {
    const container = DOM.toastContainer;
    if (!container) return;

    // Limitar toasts visibles (máximo 3)
    const existingToasts = container.querySelectorAll('.toast');
    if (existingToasts.length >= 3) {
        existingToasts[0].classList.add('out');
        existingToasts[0].addEventListener('transitionend', () => existingToasts[0].remove(), { once: true });
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'polite');
    toast.tabIndex = 0;

    toast.innerHTML = `
        <span class="toast-message">${message}</span>
        <button class="toast-close" aria-label="Cerrar" tabindex="-1">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
        </button>
    `;

    container.appendChild(toast);

    // Auto-dismiss
    let dismissTimer = null;
    const dismiss = () => {
        clearTimeout(dismissTimer);
        toast.classList.add('out');
        toast.addEventListener('transitionend', () => toast.remove(), { once: true });
    };

    // Click en toast o botón cerrar = dismiss
    toast.addEventListener('click', (e) => {
        if (e.target.closest('.toast-close') || e.target === toast) {
            dismiss();
        }
    });

    // Tecla Escape o Enter en el botón
    toast.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && e.target.closest('.toast-close'))) {
            dismiss();
        }
    });

    dismissTimer = setTimeout(dismiss, duration);

    // Pausar timer al hacer hover
    toast.addEventListener('mouseenter', () => clearTimeout(dismissTimer));
    toast.addEventListener('mouseleave', () => dismissTimer = setTimeout(dismiss, 2000));
}

// ========================================
// WEB AUDIO API - SONIDOS MEJORADOS
// ========================================

function initAudioContext() {
    if (!GameState.audioContext) {
        try {
            GameState.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.warn('Web Audio API no disponible:', e);
            return null;
        }
    }
    if (GameState.audioContext.state === 'suspended') {
        GameState.audioContext.resume();
    }
    return GameState.audioContext;
}

function playSound(type) {
    if (!GameState.soundEnabled) return;

    const ctx = initAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = GameState.voiceSettings.sfxVolume || 0.7;

    let osc, gain, filter;

    const connect = (node) => {
        const g = ctx.createGain();
        g.gain.value = vol;
        node.connect(g).connect(ctx.destination);
        return g;
    };

    switch (type) {
        case 'correct':
            // Arpegio mayor ascendente
            [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'sine';
                o.frequency.value = freq;
                g.gain.setValueAtTime(vol * 0.25, now + i * 0.06);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.25);
                o.connect(g).connect(ctx.destination);
                o.start(now + i * 0.06);
                o.stop(now + i * 0.06 + 0.25);
            });
            break;

        case 'wrong':
            // Glissando descendente
            osc = ctx.createOscillator();
            gain = connect(osc);
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(330, now);
            osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
            gain.gain.setValueAtTime(vol * 0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
            osc.start(now);
            osc.stop(now + 0.4);
            break;

        case 'pasapalabra':
            // Trino rápido
            [783.99, 880, 987.77].forEach((freq, i) => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'triangle';
                o.frequency.value = freq;
                g.gain.setValueAtTime(vol * 0.18, now + i * 0.05);
                g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.1);
                o.connect(g).connect(ctx.destination);
                o.start(now + i * 0.05);
                o.stop(now + i * 0.05 + 0.1);
            });
            break;

        case 'tick':
            osc = ctx.createOscillator();
            gain = connect(osc);
            osc.type = 'square';
            osc.frequency.value = 880;
            gain.gain.setValueAtTime(vol * 0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
            osc.start(now);
            osc.stop(now + 0.04);
            break;

        case 'complete':
            // Fanfarria victoria
            const melody = [
                {freq: 523.25, dur: 0.15}, {freq: 659.25, dur: 0.15},
                {freq: 783.99, dur: 0.15}, {freq: 1046.5, dur: 0.3},
                {freq: 783.99, dur: 0.15}, {freq: 1046.5, dur: 0.5}
            ];
            let t = now;
            melody.forEach(note => {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.type = 'triangle';
                o.frequency.value = note.freq;
                g.gain.setValueAtTime(vol * 0.3, t);
                g.gain.exponentialRampToValueAtTime(0.001, t + note.dur);
                o.connect(g).connect(ctx.destination);
                o.start(t);
                o.stop(t + note.dur);
                t += note.dur * 0.9;
            });
            break;

        case 'letter':
            // Sonido suave al cambiar letra
            osc = ctx.createOscillator();
            gain = connect(osc);
            osc.type = 'sine';
            osc.frequency.setValueAtTime(659.25, now);
            osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
            gain.gain.setValueAtTime(vol * 0.12, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
            osc.start(now);
            osc.stop(now + 0.12);
            break;
    }
}

// ========================================
// PARTÍCULAS
// ========================================

function createParticles(container, count, color, centerX, centerY) {
    if (!container) return;

    for (let i = 0; i < count; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle';

        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const distance = 60 + Math.random() * 80;
        const tx = Math.cos(angle) * distance;
        const ty = Math.sin(angle) * distance;

        particle.style.setProperty('--tx', `${tx}px`);
        particle.style.setProperty('--ty', `${ty}px`);
        particle.style.left = `${centerX}px`;
        particle.style.top = `${centerY}px`;
        particle.style.background = color;
        particle.style.boxShadow = `0 0 8px ${color}`;

        container.appendChild(particle);

        particle.addEventListener('animationend', () => particle.remove());
    }
}

function createBurst(container, color, centerX, centerY) {
    if (!container) return;

    for (let i = 0; i < 12; i++) {
        const particle = document.createElement('div');
        particle.className = 'particle particle-burst';

        const angle = (Math.PI * 2 * i) / 12;
        const distance = 40 + Math.random() * 60;
        const tx = Math.cos(angle) * distance;
        const ty = Math.sin(angle) * distance;

        particle.style.setProperty('--tx', `${tx}px`);
        particle.style.setProperty('--ty', `${ty}px`);
        particle.style.left = `${centerX}px`;
        particle.style.top = `${centerY}px`;
        particle.style.background = color;
        particle.style.width = '10px';
        particle.style.height = '10px';
        particle.style.boxShadow = `0 0 12px ${color}`;

        container.appendChild(particle);
        particle.addEventListener('animationend', () => particle.remove());
    }
}

function showAnswerParticles(result) {
    const container = DOM.game.particlesContainer;
    if (!container) return;

    const rosco = DOM.game.rosco;
    const rect = rosco.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2 - containerRect.left;
    const centerY = rect.top + rect.height / 2 - containerRect.top;

    switch (result) {
        case 'correct':
            createParticles(container, 16, '#22c55e', centerX, centerY);
            createBurst(container, '#22c55e', centerX, centerY);
            break;
        case 'wrong':
            createParticles(container, 12, '#ef4444', centerX, centerY);
            break;
        case 'pasapalabra':
            createParticles(container, 14, '#f59e0b', centerX, centerY);
            break;
        case 'complete':
            // Explosión grande multicolor
            ['#ffcb05', '#22c55e', '#3b82f6', '#a855f7', '#f472b6'].forEach((color, i) => {
                setTimeout(() => createBurst(container, color, centerX, centerY), i * 80);
            });
            break;
    }
}

// ========================================
// TTS - SPEECH SYNTHESIS MEJORADO
// ========================================

function loadVoices() {
    return new Promise((resolve) => {
        const synth = window.speechSynthesis;
        const tryLoad = () => {
            const voices = synth.getVoices();
            if (voices.length > 0) {
                GameState.voices = voices.filter(v => v.lang.startsWith('es'));
                populateVoiceSelect();
                selectBestVoice();
                resolve();
            } else {
                setTimeout(tryLoad, 100);
            }
        };

        if (synth.onvoiceschanged !== undefined) {
            synth.onvoiceschanged = tryLoad;
        }
        tryLoad();
    });
}

function selectBestVoice() {
    const priorityNames = [
        'google español', 'microsoft natural', 'mónica', 'jorge',
        'paulina', 'sabina', 'helena', 'carlota', 'lucia', 'pablo',
        'spanish (spain)', 'español (españa)', 'es-es', 'spanish'
    ];

    let bestVoice = null;
    let bestScore = -1;

    for (const voice of GameState.voices) {
        let score = 0;
        const name = voice.name.toLowerCase();

        for (let i = 0; i < priorityNames.length; i++) {
            if (name.includes(priorityNames[i])) {
                score = 1000 - i * 10;
                break;
            }
        }

        if (voice.lang === 'es-ES' || voice.lang === 'es-ES') score += 100;
        if (voice.localService) score += 50;
        if (name.includes('premium') || name.includes('enhanced') || name.includes('natural') || name.includes('neural') || name.includes('wavenet')) score += 200;
        if (name.includes('female') || name.includes('mujer') || name.includes('woman')) score += 10;

        if (score > bestScore) {
            bestScore = score;
            bestVoice = voice;
        }
    }

    GameState.selectedVoice = bestVoice || GameState.voices[0] || null;

    if (DOM.modalVoice.voiceSelect) {
        const idx = GameState.voices.indexOf(GameState.selectedVoice);
        DOM.modalVoice.voiceSelect.value = idx >= 0 ? idx : '';
    }
}

function populateVoiceSelect() {
    const select = DOM.modalVoice.voiceSelect;
    if (!select) return;

    select.innerHTML = '';

    if (GameState.voices.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'No hay voces en español disponibles';
        opt.disabled = true;
        select.appendChild(opt);
        return;
    }

    GameState.voices.forEach((voice, index) => {
        const opt = document.createElement('option');
        opt.value = index;
        const quality = voice.localService ? ' 🎙️ Local' : ' ☁️ Cloud';
        const premium = (voice.name.toLowerCase().includes('premium') ||
                        voice.name.toLowerCase().includes('natural') ||
                        voice.name.toLowerCase().includes('neural') ||
                        voice.name.toLowerCase().includes('wavenet')) ? ' ⭐ Premium' : '';
        opt.textContent = `${voice.name} (${voice.lang})${quality}${premium}`;
        if (voice === GameState.selectedVoice) opt.selected = true;
        select.appendChild(opt);
    });
}

function speak(text, options = {}) {
    return new Promise((resolve, reject) => {
        if (!window.speechSynthesis) {
            reject(new Error('SpeechSynthesis no soportado'));
            return;
        }

        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);

        if (GameState.selectedVoice) {
            utterance.voice = GameState.selectedVoice;
        }

        utterance.rate = GameState.voiceSettings.rate;
        utterance.pitch = GameState.voiceSettings.pitch;
        utterance.volume = GameState.voiceSettings.volume * (options.volumeMultiplier || 1);
        utterance.lang = 'es-ES';

        utterance.onend = () => resolve();
        utterance.onerror = (e) => {
            if (e.error !== 'interrupted') reject(e);
            else resolve();
        };

        window.speechSynthesis.speak(utterance);
    });
}

function repeatQuestion() {
    if (!GameState.rosco || !GameState.isGameActive) return;

    const q = GameState.rosco[GameState.currentIndex];
    const modeText = q.mode === 'empieza' ? 'Empieza por' : 'Contiene la';
    const text = `${modeText} la ${q.letter}. ${q.question}`;

    speak(text).catch(e => console.warn('Error TTS:', e));
}

// ========================================
// STT - SPEECH RECOGNITION
// ========================================

function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
        console.warn('SpeechRecognition no soportado');
        DOM.game.btnMic.disabled = true;
        DOM.game.btnMic.title = 'Reconocimiento de voz no disponible';
        DOM.game.micLabel.textContent = 'No disponible';
        showToast('Reconocimiento de voz no disponible en este navegador', 'warning', 5000);
        return null;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    let finalTranscript = '';

    recognition.onstart = () => {
        GameState.isListening = true;
        DOM.game.btnMic.classList.add('listening');
        DOM.game.btnMic.classList.remove('processing');
        DOM.game.micLabel.textContent = 'Escuchando...';
        DOM.game.heardText.hidden = true;
        DOM.game.heardText.textContent = '';
        DOM.game.heardText.className = 'heard-text';
        initAudioContext();
    };

    recognition.onresult = (event) => {
        let interimTranscript = '';
        finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }

        const displayText = finalTranscript || interimTranscript;
        if (displayText) {
            DOM.game.heardText.textContent = `🎤 "${displayText}"`;
            DOM.game.heardText.hidden = false;
        }
    };

    recognition.onend = () => {
        GameState.isListening = false;
        DOM.game.btnMic.classList.remove('listening');
        DOM.game.btnMic.classList.remove('processing');

        const result = finalTranscript.trim();
        if (result) {
            DOM.game.micLabel.textContent = 'Procesando...';
            DOM.game.btnMic.classList.add('processing');
            processVoiceAnswer(result);
        } else {
            DOM.game.micLabel.textContent = 'Pulsar para responder';
            showToast('No se detectó voz', 'warning');
        }
    };

    recognition.onerror = (event) => {
        GameState.isListening = false;
        DOM.game.btnMic.classList.remove('listening');
        DOM.game.btnMic.classList.remove('processing');
        DOM.game.micLabel.textContent = 'Pulsar para responder';

        let msg = 'Error de reconocimiento';
        switch (event.error) {
            case 'no-speech': msg = 'No se detectó voz'; break;
            case 'audio-capture': msg = 'Error de micrófono'; break;
            case 'not-allowed': msg = 'Permiso de micrófono denegado'; break;
            case 'network': msg = 'Error de red'; break;
        }
        showToast(msg, 'error');
    };

    return recognition;
}

function processVoiceAnswer(transcript) {
    const normalized = normalizeText(transcript);

    if (normalized === 'pasapalabra' || normalized === 'siguiente' || normalized === 'pasa palabra' || normalized === 'passapalabra') {
        handleAnswer('pasapalabra', transcript);
        return;
    }

    const q = GameState.rosco[GameState.currentIndex];
    const result = checkAnswer(transcript, q);

    if (result.match) {
        handleAnswer('correct', transcript, result);
    } else {
        handleAnswer('wrong', transcript, result);
    }
}

function startListening() {
    if (!GameState.recognition || GameState.isListening || !GameState.isGameActive || GameState.isPaused) return;

    window.speechSynthesis.cancel();

    try {
        GameState.recognition.start();
    } catch (e) {
        console.error('Error iniciando reconocimiento:', e);
        showToast('Error al iniciar micrófono', 'error');
        DOM.game.btnMic.classList.remove('listening');
        DOM.game.micLabel.textContent = 'Pulsar para responder';
    }
}

function stopListening() {
    if (GameState.recognition && GameState.isListening) {
        GameState.recognition.stop();
    }
}

// ========================================
// CARGA DE DATOS
// ========================================

async function loadRoscoData() {
    try {
        const response = await fetch('./rosco.json');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        return data.roscos || [];
    } catch (e) {
        console.error('Error cargando rosco.json:', e);
        showToast('Error cargando preguntas', 'error');
        return [];
    }
}

// Generar rosco diario determinista basado en fecha
function generateDailyRosco(baseRoscas, dateKey) {
    // Usar fecha como semilla para seleccionar preguntas de todos los roscos
    const seed = hashCode(dateKey);
    const allQuestions = baseRoscas.flatMap(r => r.preguntas);

    // Agrupar por letra
    const byLetter = {};
    allQuestions.forEach(q => {
        if (!byLetter[q.letter]) byLetter[q.letter] = [];
        byLetter[q.letter].push(q);
    });

    // Seleccionar una por letra usando seed determinista
    const letters = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');
    const dailyQuestions = letters.map((letter, i) => {
        const pool = byLetter[letter] || [];
        if (pool.length === 0) return null;
        const idx = Math.abs(hashCode(`${dateKey}-${letter}`)) % pool.length;
        return { ...pool[idx], letter };
    }).filter(Boolean);

    return {
        id: 'daily',
        nombre: 'Rosco Diario',
        descripcion: `Mezcla aleatoria del ${formatDateKey(new Date(dateKey))}`,
        dificultad: 'variable',
        preguntas: dailyQuestions
    };
}

function hashCode(str) {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash;
    }
    return hash;
}

// ========================================
// INICIALIZACIÓN DE JUEGO
// ========================================

function initGame(roscoIndex, isDaily = false) {
    GameState.isDaily = isDaily;
    GameState.roscoIndex = roscoIndex;

    let roscoData;
    if (isDaily) {
        GameState.dailyDate = formatDateKey();
        roscoData = generateDailyRosco(GameState.allRoscas, GameState.dailyDate);
        GameState.roscoId = `daily-${GameState.dailyDate}`;
    } else {
        roscoData = GameState.allRoscas[roscoIndex];
        GameState.roscoId = roscoData.id;
    }

    GameState.rosco = [...roscoData.preguntas];
    GameState.currentIndex = 0;
    GameState.score = { correct: 0, wrong: 0, pending: 27, pasapalabra: 0 };
    GameState.answered = new Array(27).fill(null);
    GameState.timeLeft = GameState.totalTime;
    GameState.isPaused = false;
    GameState.isGameActive = true;
    GameState.currentRound = 0;
    GameState.pendingPasapalabra = [];
    GameState.startTime = Date.now();
    GameState.usedHints = 0;

    // UI
    buildRoscoVisual();
    updateRoscoTitle(roscoData);
    showScreen('game');
    startTimer();
    loadCurrentQuestion();

    setTimeout(() => repeatQuestion(), 500);
}

function updateRoscoTitle(roscoData) {
    DOM.game.gameLogo.textContent = roscoData.nombre;
    if (GameState.isDaily) {
        DOM.game.roundIndicator.hidden = false;
    }
}

function buildRoscoVisual() {
    const container = DOM.game.rosco;
    container.innerHTML = '';

    const letters = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');

    letters.forEach((letter, i) => {
        const btn = document.createElement('button');
        btn.className = 'rosco-letter pending';
        btn.textContent = letter;
        btn.dataset.index = i;
        btn.setAttribute('aria-label', `Letra ${letter}, pendiente`);
        btn.setAttribute('role', 'listitem');
        btn.tabIndex = -1;
        container.appendChild(btn);
    });

    updateCenterLetter(0);
}

function updateCenterLetter(index) {
    if (!GameState.rosco || index >= GameState.rosco.length) return;

    const q = GameState.rosco[index];
    DOM.game.letterDisplay.textContent = q.letter;
    DOM.game.letterMode.textContent = q.mode === 'empieza' ? 'Empieza por' : 'Contiene la';
    DOM.game.letterMode.className = `letter-mode ${q.mode}`;
}

function updateRoscoLetter(index, state) {
    const letters = DOM.game.rosco.querySelectorAll('.rosco-letter');
    const letterEl = letters[index];
    if (!letterEl) return;

    letterEl.classList.remove('pending', 'current', 'correct', 'wrong', 'pasapalabra');
    letterEl.classList.add(state);

    const labels = {
        pending: `Letra ${GameState.rosco[index].letter}, pendiente`,
        current: `Letra ${GameState.rosco[index].letter}, actual`,
        correct: `Letra ${GameState.rosco[index].letter}, acertada`,
        wrong: `Letra ${GameState.rosco[index].letter}, fallada`,
        pasapalabra: `Letra ${GameState.rosco[index].letter}, pasapalabra`
    };
    letterEl.setAttribute('aria-label', labels[state]);
}

function loadCurrentQuestion() {
    if (!GameState.rosco || GameState.currentIndex >= GameState.rosco.length) {
        finishGame();
        return;
    }

    const q = GameState.rosco[GameState.currentIndex];

    updateCenterLetter(GameState.currentIndex);

    // Actualizar rosco visual
    const letters = DOM.game.rosco.querySelectorAll('.rosco-letter');
    letters.forEach((el, i) => {
        el.classList.remove('current');
        if (i === GameState.currentIndex && GameState.answered[i] === null) {
            el.classList.add('current');
        }
    });

    // Partícula suave al cambiar letra
    if (GameState.currentIndex > 0 || GameState.currentRound > 0) {
        playSound('letter');
    }

    // Pregunta
    const modeText = q.mode === 'empieza' ? 'Empieza por' : 'Contiene la';
    DOM.game.questionText.textContent = `${modeText} la ${q.letter}. ${q.question}`;

    // Contador
    const answeredCount = GameState.answered.filter(a => a !== null).length;
    DOM.game.questionCounter.textContent = `${answeredCount} / 27`;

    // Marcador
    DOM.game.scoreCorrect.textContent = GameState.score.correct;
    DOM.game.scoreWrong.textContent = GameState.score.wrong;
    DOM.game.scorePending.textContent = GameState.score.pending;

    // Ronda
    DOM.game.roundIndicator.innerHTML = `Vuelta <strong>${GameState.currentRound + 1}</strong> de <strong>${GameState.maxRounds}</strong>`;

    // Limpiar UI
    DOM.game.voiceTranscript.hidden = true;
    DOM.game.answerFeedback.hidden = true;
    DOM.game.heardText.hidden = true;
    DOM.game.heardText.textContent = '';
    DOM.game.heardText.className = 'heard-text';
    DOM.game.textAnswer.value = '';

    DOM.game.micLabel.textContent = 'Pulsar para responder';
    DOM.game.btnMic.classList.remove('listening', 'processing');
}

function handleAnswer(result, transcript, matchInfo = null) {
    if (!GameState.isGameActive) return;

    const q = GameState.rosco[GameState.currentIndex];
    const wasPending = GameState.answered[GameState.currentIndex] === null;

    switch (result) {
        case 'correct':
            if (wasPending) {
                GameState.score.correct++;
                GameState.score.pending--;
            }
            GameState.answered[GameState.currentIndex] = 'correct';
            updateRoscoLetter(GameState.currentIndex, 'correct');
            playSound('correct');
            showAnswerParticles('correct');
            showToast('¡Correcto!', 'success');

            DOM.game.answerFeedback.textContent = '✅ ¡Correcto!';
            DOM.game.answerFeedback.className = 'answer-feedback correct';
            DOM.game.answerFeedback.hidden = false;

            DOM.game.heardText.textContent = `✅ "${transcript}"`;
            DOM.game.heardText.className = 'heard-text correct';
            DOM.game.heardText.hidden = false;

            advanceToNext();
            break;

        case 'wrong':
            if (wasPending) {
                GameState.score.wrong++;
                GameState.score.pending--;
            }
            GameState.answered[GameState.currentIndex] = 'wrong';
            updateRoscoLetter(GameState.currentIndex, 'wrong');
            playSound('wrong');
            showAnswerParticles('wrong');

            const correctMsg = `Incorrecto. Era: ${q.answer}`;
            showToast(correctMsg, 'error', 4000);

            DOM.game.answerFeedback.innerHTML = `❌ Era: <strong>${q.answer}</strong>`;
            DOM.game.answerFeedback.className = 'answer-feedback wrong';
            DOM.game.answerFeedback.hidden = false;

            DOM.game.heardText.textContent = `❌ "${transcript}" → ${q.answer}`;
            DOM.game.heardText.className = 'heard-text wrong';
            DOM.game.heardText.hidden = false;

            advanceToNext();
            break;

        case 'pasapalabra':
            if (wasPending) {
                GameState.answered[GameState.currentIndex] = 'pasapalabra';
                GameState.score.pasapalabra++;
                GameState.pendingPasapalabra.push(GameState.currentIndex);
                updateRoscoLetter(GameState.currentIndex, 'pasapalabra');
                playSound('pasapalabra');
                showAnswerParticles('pasapalabra');
                showToast('Pasapalabra', 'warning');
            }

            DOM.game.answerFeedback.textContent = '🔄 Pasapalabra';
            DOM.game.answerFeedback.className = 'answer-feedback pasapalabra';
            DOM.game.answerFeedback.hidden = false;

            DOM.game.heardText.textContent = `🔄 Pasapalabra`;
            DOM.game.heardText.className = 'heard-text pasapalabra';
            DOM.game.heardText.hidden = false;

            advanceToNext();
            break;
    }

    // Actualizar marcador
    DOM.game.scoreCorrect.textContent = GameState.score.correct;
    DOM.game.scoreWrong.textContent = GameState.score.wrong;
    DOM.game.scorePending.textContent = GameState.score.pending;
}

function advanceToNext() {
    const total = GameState.rosco.length;
    let nextIndex = -1;

    for (let i = 1; i <= total; i++) {
        const idx = (GameState.currentIndex + i) % total;
        if (GameState.answered[idx] === null) {
            nextIndex = idx;
            break;
        }
    }

    if (nextIndex === -1) {
        // Todas respondidas en esta vuelta
        if (GameState.pendingPasapalabra.length > 0 && GameState.currentRound < GameState.maxRounds - 1) {
            GameState.currentRound++;
            showToast(`Vuelta ${GameState.currentRound + 1} - ${GameState.pendingPasapalabra.length} pendientes`, 'info', 3000);

            GameState.pendingPasapalabra.forEach(idx => {
                GameState.answered[idx] = null;
                updateRoscoLetter(idx, 'pending');
            });

            for (let i = 0; i < total; i++) {
                if (GameState.answered[i] === null) {
                    nextIndex = i;
                    break;
                }
            }
            GameState.pendingPasapalabra = [];
        } else {
            finishGame();
            return;
        }
    }

    GameState.currentIndex = nextIndex;
    loadCurrentQuestion();
    setTimeout(() => repeatQuestion(), 400);
}

function finishGame() {
    GameState.isGameActive = false;
    stopTimer();
    stopListening();
    window.speechSynthesis.cancel();

    const timeUsed = GameState.totalTime - GameState.timeLeft;
    const accuracy = Math.round((GameState.score.correct / 27) * 100);

    // Determinar badge
    let badgeClass = 'ok', badgeText = '¡Sigue entrenando!';
    if (GameState.score.correct === 27) {
        badgeClass = 'perfect';
        badgeText = '¡ROSCO COMPLETO! 🏆';
        playSound('complete');
        showAnswerParticles('complete');
    } else if (GameState.score.correct >= 22) {
        badgeClass = 'great';
        badgeText = '¡Excelente partida! ⭐';
    } else if (GameState.score.correct >= 16) {
        badgeClass = 'good';
        badgeText = '¡Buen resultado! 👏';
    } else {
        badgeClass = 'ok';
        badgeText = '¡Sigue entrenando! 💪';
    }

    DOM.results.resultBadge.className = `result-badge ${badgeClass}`;
    DOM.results.resultBadge.textContent = badgeText;
    DOM.results.finalMessage.textContent = GameState.score.correct === 27 ? '¡Has completado el rosco perfecto!' : `Has acertado ${GameState.score.correct} de 27 definiciones.`;
    DOM.results.finalCorrect.textContent = GameState.score.correct;
    DOM.results.finalWrong.textContent = GameState.score.wrong;
    DOM.results.finalPending.textContent = GameState.score.pasapalabra;
    DOM.results.finalTime.textContent = formatTime(timeUsed);
    DOM.results.finalStreak.textContent = GameState.stats.streak || 0;
    DOM.results.finalAccuracy.textContent = `${accuracy}%`;

    // Animar estadísticas
    animateStat(DOM.results.finalCorrect, GameState.score.correct);
    animateStat(DOM.results.finalWrong, GameState.score.wrong);
    animateStat(DOM.results.finalPending, GameState.score.pasapalabra);

    // Guardar stats
    recordGame({
        correct: GameState.score.correct,
        wrong: GameState.score.wrong,
        pasapalabra: GameState.score.pasapalabra,
        timeUsed,
    });

    showScreen('results');
}

function animateStat(element, target) {
    let current = 0;
    const duration = 800;
    const start = performance.now();

    function step(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        current = Math.round(target * eased);
        element.textContent = current;
        if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
}

// ========================================
// TEMPORIZADOR
// ========================================

function startTimer() {
    stopTimer();
    updateTimerDisplay();

    GameState.timer = setInterval(() => {
        if (GameState.isPaused || !GameState.isGameActive) return;

        GameState.timeLeft--;
        updateTimerDisplay();

        if (GameState.timeLeft <= 10 && GameState.timeLeft > 0) {
            playSound('tick');
        }

        if (GameState.timeLeft <= 0) {
            finishGame();
        }
    }, 1000);
}

function stopTimer() {
    if (GameState.timer) {
        clearInterval(GameState.timer);
        GameState.timer = null;
    }
}

function updateTimerDisplay() {
    DOM.game.timerText.textContent = formatTime(GameState.timeLeft);

    const progress = GameState.timeLeft / GameState.totalTime;
    const circumference = 2 * Math.PI * 22;
    const offset = circumference * (1 - progress);
    DOM.game.timerProgress.style.strokeDashoffset = offset;

    DOM.game.timer.classList.remove('warning', 'danger');
    if (GameState.timeLeft <= 30) DOM.game.timer.classList.add('warning');
    if (GameState.timeLeft <= 10) DOM.game.timer.classList.add('danger');
}

function togglePause() {
    GameState.isPaused = !GameState.isPaused;

    DOM.game.pauseIcon.hidden = !GameState.isPaused;
    DOM.game.playIcon.hidden = GameState.isPaused;
    DOM.game.btnPause.setAttribute('aria-pressed', GameState.isPaused);
    DOM.game.btnPause.setAttribute('aria-label', GameState.isPaused ? 'Reanudar temporizador' : 'Pausar temporizador');

    if (GameState.isPaused) {
        showModal('pause');
    } else {
        hideModal('pause');
    }
}

// ========================================
// NAVEGACIÓN DE PANTALLAS Y MODALES
// ========================================

function showScreen(screenName) {
    Object.values(DOM.screens).forEach(screen => {
        screen.classList.remove('active');
        screen.hidden = true;
    });

    const screen = DOM.screens[screenName];
    if (screen) {
        screen.hidden = false;
        requestAnimationFrame(() => screen.classList.add('active'));
    }
}

function showModal(modalName) {
    const modals = {
        voice: DOM.modalVoice.modal,
        pause: DOM.modalPause.modal,
        confirm: DOM.modalConfirm.modal,
        stats: DOM.modalStats.modal,
    };

    const modal = modals[modalName];
    if (modal) {
        modal.hidden = false;
        setTimeout(() => {
            if (modalName === 'voice') DOM.modalVoice.voiceSelect.focus();
            if (modalName === 'pause') DOM.modalPause.resume.focus();
            if (modalName === 'confirm') DOM.modalConfirm.no.focus();
            if (modalName === 'stats') DOM.modalStats.close.focus();
        }, 100);
    }
}

function hideModal(modalName) {
    const modals = {
        voice: DOM.modalVoice.modal,
        pause: DOM.modalPause.modal,
        confirm: DOM.modalConfirm.modal,
        stats: DOM.modalStats.modal,
    };

    const modal = modals[modalName];
    if (modal) {
        modal.hidden = true;
    }
}

// ========================================
// AJUSTES DE VOZ
// ========================================

function applyVoiceSettings() {
    if (DOM.modalVoice.voiceRate) {
        GameState.voiceSettings.rate = parseFloat(DOM.modalVoice.voiceRate.value);
        DOM.modalVoice.rateValue.textContent = GameState.voiceSettings.rate.toFixed(1);
    }
    if (DOM.modalVoice.voicePitch) {
        GameState.voiceSettings.pitch = parseFloat(DOM.modalVoice.voicePitch.value);
        DOM.modalVoice.pitchValue.textContent = GameState.voiceSettings.pitch.toFixed(1);
    }
    if (DOM.modalVoice.voiceVolume) {
        GameState.voiceSettings.volume = parseFloat(DOM.modalVoice.voiceVolume.value);
        DOM.modalVoice.volumeValue.textContent = Math.round(GameState.voiceSettings.volume * 100) + '%';
    }
    if (DOM.modalVoice.sfxVolume) {
        GameState.voiceSettings.sfxVolume = parseFloat(DOM.modalVoice.sfxVolume.value);
        DOM.modalVoice.sfxVolumeValue.textContent = Math.round(GameState.voiceSettings.sfxVolume * 100) + '%';
    }
}

function testVoice() {
    const testText = 'Hola, esta es una prueba de voz para el Rosco Pokémon.';
    speak(testText).catch(e => console.warn('Error probando voz:', e));
}

// ========================================
// COMPARTIR RESULTADO
// ========================================

async function shareResult() {
    const text = `🎮 Rosco Pokémon\n${GameState.score.correct}/27 ✅ ${GameState.score.wrong} ❌ ${GameState.score.pasapalabra} 🔄\n⏱️ ${formatTime(GameState.totalTime - GameState.timeLeft)} | 🎯 ${Math.round((GameState.score.correct/27)*100)}%\n#RoscoPokemon`;

    if (navigator.share) {
        try {
            await navigator.share({ title: 'Mi resultado en Rosco Pokémon', text });
            showToast('Compartido', 'success');
        } catch (e) {
            if (e.name !== 'AbortError') fallbackShare(text);
        }
    } else {
        fallbackShare(text);
    }
}

function fallbackShare(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast('Resultado copiado al portapapeles', 'success');
    }).catch(() => {
        showToast('No se pudo copiar', 'error');
    });
}

// ========================================
// ESTADÍSTICAS UI
// ========================================

function updateStatsPreview() {
    const stats = GameState.stats;
    const grid = DOM.select.statsGrid;
    if (!grid) return;

    const totalGames = stats.games.length;
    const avgScore = totalGames > 0 ? Math.round(stats.games.reduce((s, g) => s + g.correct, 0) / totalGames) : 0;
    const winRate = totalGames > 0 ? Math.round((stats.games.filter(g => g.correct === 27).length / totalGames) * 100) : 0;

    grid.innerHTML = `
        <div class="stat-card">
            <div class="stat-value">${totalGames}</div>
            <div class="stat-label">Partidas</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${stats.perfectRoscas}</div>
            <div class="stat-label">Roscas perfectas</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${avgScore}</div>
            <div class="stat-label">Media aciertos</div>
        </div>
        <div class="stat-card">
            <div class="stat-value">${stats.streak}</div>
            <div class="stat-label">Racha diaria</div>
        </div>
    `;
}

function showFullStats() {
    const stats = GameState.stats;
    const body = DOM.modalStats.body;

    const recentGames = stats.games.slice(0, 10);
    const totalGames = stats.games.length;
    const avgScore = totalGames > 0 ? (stats.games.reduce((s, g) => s + g.correct, 0) / totalGames).toFixed(1) : 0;
    const bestStreak = Math.max(...Object.values(stats.daily).map(d => d.bestScore || 0), 0);

    body.innerHTML = `
        <div class="stats-summary">
            <div class="stat-big">
                <span class="stat-big-value">${totalGames}</span>
                <span class="stat-big-label">Partidas jugadas</span>
            </div>
            <div class="stat-big">
                <span class="stat-big-value">${stats.perfectRoscas}</span>
                <span class="stat-big-label">Roscas perfectas</span>
            </div>
            <div class="stat-big">
                <span class="stat-big-value">${avgScore}</span>
                <span class="stat-big-label">Media aciertos</span>
            </div>
            <div class="stat-big">
                <span class="stat-big-value">${stats.streak}</span>
                <span class="stat-big-label">Racha actual</span>
            </div>
        </div>

        <h3 style="margin: 20px 0 12px; font-family: var(--font-main); font-size: 0.9rem; color: var(--text-secondary);">Últimas partidas</h3>
        <div class="games-list">
            ${recentGames.length === 0 ? '<p style="color: var(--text-muted); text-align: center; padding: 20px;">No hay partidas aún</p>' : recentGames.map(g => `
                <div class="game-row">
                    <div class="game-info">
                        <span class="game-date">${formatDateDisplay(g.date)}</span>
                        <span class="game-mode">${g.isDaily ? '📅 Diario' : '🏆 ' + (GameState.allRoscas[g.roscoIndex]?.nombre || 'Clásico')}</span>
                    </div>
                    <div class="game-score">
                        <span class="score-correct">${g.correct}✅</span>
                        <span class="score-wrong">${g.wrong}❌</span>
                        <span class="score-pasa">${g.pasapalabra}🔄</span>
                    </div>
                </div>
            `).join('')}
        </div>

        <h3 style="margin: 20px 0 12px; font-family: var(--font-main); font-size: 0.9rem; color: var(--text-secondary);">Récords diarios</h3>
        <div class="daily-records">
            ${Object.entries(stats.daily).sort((a, b) => b[1].playedAt - a[1].playedAt).slice(0, 5).map(([date, d]) => `
                <div class="daily-record">
                    <span>${formatDateDisplay(date)}</span>
                    <span><strong>${d.bestScore}/27</strong> en ${formatTime(d.bestTime)}</span>
                </div>
            `).join('') || '<p style="color: var(--text-muted); text-align: center; padding: 20px;">No hay récords diarios aún</p>'}
        </div>
    `;

    showModal('stats');
}

function formatDateDisplay(dateStr) {
    const [y, m, d] = dateStr.split('-');
    return `${d}/${m}/${y}`;
}

// ========================================
// EVENT LISTENERS
// ========================================

function bindEvents() {
    // Mode tabs
    DOM.select.modeTabs.forEach(tab => {
        tab.addEventListener('click', () => switchMode(tab.dataset.mode));
    });

    // Pantalla selección
    DOM.select.btnStart.addEventListener('click', () => {
        if (GameState.roscoIndex !== null) {
            initGame(GameState.roscoIndex, GameState.isDaily);
        }
    });
    DOM.select.btnSettings.addEventListener('click', () => showModal('voice'));
    DOM.select.btnStats.addEventListener('click', showFullStats);
    DOM.select.btnClearStats.addEventListener('click', clearStats);

    // Juego
    DOM.game.btnBack.addEventListener('click', () => confirmExit('¿Salir de la partida? Se perderá el progreso.'));
    DOM.game.btnPause.addEventListener('click', togglePause);
    DOM.game.btnSound.addEventListener('click', toggleSound);
    DOM.game.btnMic.addEventListener('click', handleMicClick);
    DOM.game.btnRepeat.addEventListener('click', repeatQuestion);

    // Botones fallback
    DOM.game.btnCorrect.addEventListener('click', () => handleAnswer('correct', 'Botón acierto'));
    DOM.game.btnPasapalabra.addEventListener('click', () => handleAnswer('pasapalabra', 'Botón pasapalabra'));
    DOM.game.btnWrong.addEventListener('click', () => handleAnswer('wrong', 'Botón fallo'));

    // Input texto
    DOM.game.btnSubmitText.addEventListener('click', handleTextAnswer);
    DOM.game.textAnswer.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleTextAnswer();
    });

    // Resultados
    DOM.results.btnReplay.addEventListener('click', () => initGame(GameState.roscoIndex, GameState.isDaily));
    DOM.results.btnChangeRosco.addEventListener('click', () => showScreen('select'));
    DOM.results.btnShare.addEventListener('click', shareResult);

    // Modal voz
    DOM.modalVoice.close.addEventListener('click', () => hideModal('voice'));
    DOM.modalVoice.voiceSelect.addEventListener('change', (e) => {
        const idx = parseInt(e.target.value);
        if (!isNaN(idx) && GameState.voices[idx]) {
            GameState.selectedVoice = GameState.voices[idx];
            testVoice();
        }
    });
    DOM.modalVoice.voiceRate.addEventListener('input', applyVoiceSettings);
    DOM.modalVoice.voicePitch.addEventListener('input', applyVoiceSettings);
    DOM.modalVoice.voiceVolume.addEventListener('input', applyVoiceSettings);
    DOM.modalVoice.sfxVolume.addEventListener('input', applyVoiceSettings);
    DOM.modalVoice.btnTest.addEventListener('click', testVoice);

    // Modal pausa
    DOM.modalPause.resume.addEventListener('click', () => { hideModal('pause'); togglePause(); });
    DOM.modalPause.quit.addEventListener('click', () => { hideModal('pause'); GameState.isPaused = false; togglePause(); confirmExit('¿Salir al menú? Se perderá el progreso.'); });

    // Modal confirm
    DOM.modalConfirm.yes.addEventListener('click', () => { hideModal('confirm'); exitGame(); });
    DOM.modalConfirm.no.addEventListener('click', () => hideModal('confirm'));

    // Modal stats
    DOM.modalStats.close.addEventListener('click', () => hideModal('stats'));

    // Cerrar modales con backdrop
    document.querySelectorAll('.modal-backdrop').forEach(bg => {
        bg.addEventListener('click', (e) => {
            if (e.target === bg) {
                hideModal('voice');
                hideModal('pause');
                hideModal('confirm');
                hideModal('stats');
            }
        });
    });

    // Teclas globales
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (!DOM.modalVoice.modal.hidden) hideModal('voice');
            else if (!DOM.modalPause.modal.hidden) hideModal('pause');
            else if (!DOM.modalConfirm.modal.hidden) hideModal('confirm');
            else if (!DOM.modalStats.modal.hidden) hideModal('stats');
            else if (!DOM.screens.game.hidden && GameState.isGameActive) confirmExit('¿Salir de la partida? Se perderá el progreso.');
        }
        if (e.key === ' ' && document.activeElement === document.body && GameState.isGameActive && !GameState.isPaused) {
            e.preventDefault();
            handleMicClick();
        }
        if (e.key === 'Enter' && !DOM.modalConfirm.modal.hidden && document.activeElement === DOM.modalConfirm.no) {
            DOM.modalConfirm.yes.click();
        }
    });

    // Visibilidad de página
    document.addEventListener('visibilitychange', () => {
        if (document.hidden && GameState.isGameActive && !GameState.isPaused) {
            togglePause();
        }
    });
}

function switchMode(mode) {
    GameState.isDaily = mode === 'daily';

    DOM.select.modeTabs.forEach(tab => {
        const active = tab.dataset.mode === mode;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', active);
    });

    DOM.select.roscoListNormal.hidden = GameState.isDaily;
    DOM.select.roscoListDaily.hidden = !GameState.isDaily;

    // Reset selection
    GameState.roscoIndex = null;
    DOM.select.btnStart.disabled = true;
    DOM.select.btnStart.querySelector('span').textContent = 'Selecciona un rosco';

    // Clear visual selection
    document.querySelectorAll('.rosco-option').forEach(opt => {
        opt.setAttribute('aria-checked', 'false');
        opt.classList.remove('selected');
    });

    // Update daily info
    if (GameState.isDaily) {
        updateDailyInfo();
    }
}

function updateDailyInfo() {
    const today = formatDateKey();
    DOM.select.dailyDate.textContent = formatDateDisplay(today);

    const best = getDailyBest(today);
    if (best !== null) {
        DOM.select.dailyBest.hidden = false;
        DOM.select.dailyBest.querySelector('strong').textContent = `${best}/27`;
    } else {
        DOM.select.dailyBest.hidden = true;
    }
}

function selectRosco(optionEl) {
    const index = parseInt(optionEl.dataset.rosco);
    if (isNaN(index)) return;

    GameState.roscoIndex = index;
    GameState.isDaily = false;

    document.querySelectorAll('.rosco-option').forEach(opt => {
        const selected = opt === optionEl;
        opt.setAttribute('aria-checked', selected);
        opt.classList.toggle('selected', selected);
    });

    DOM.select.btnStart.disabled = false;
    DOM.select.btnStart.querySelector('span').textContent = 'Comenzar';
}

function handleMicClick() {
    if (!GameState.isGameActive || GameState.isPaused) return;

    if (GameState.isListening) {
        stopListening();
    } else {
        startListening();
    }
}

function handleTextAnswer() {
    const answer = DOM.game.textAnswer.value.trim();
    if (!answer) {
        showToast('Escribe una respuesta', 'warning');
        DOM.game.textAnswer.focus();
        return;
    }

    const q = GameState.rosco[GameState.currentIndex];
    const result = checkAnswer(answer, q);

    if (result.match) {
        handleAnswer('correct', answer, result);
    } else {
        handleAnswer('wrong', answer, result);
    }

    DOM.game.textAnswer.value = '';
    DOM.game.textAnswer.blur();
}

function toggleSound() {
    GameState.soundEnabled = !GameState.soundEnabled;
    DOM.game.soundOn.hidden = !GameState.soundEnabled;
    DOM.game.soundOff.hidden = GameState.soundEnabled;
    DOM.game.btnSound.setAttribute('aria-pressed', !GameState.soundEnabled);
    DOM.game.btnSound.setAttribute('aria-label', GameState.soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos');
    showToast(GameState.soundEnabled ? 'Sonidos activados' : 'Sonidos desactivados', 'info', 1500);
}

function confirmExit(message) {
    DOM.modalConfirm.message.textContent = message;
    showModal('confirm');
}

function exitGame() {
    GameState.isGameActive = false;
    stopTimer();
    stopListening();
    window.speechSynthesis.cancel();
    showScreen('select');
}

function clearStats() {
    if (confirm('¿Borrar todas las estadísticas? Esta acción no se puede deshacer.')) {
        localStorage.removeItem(STORAGE_KEY);
        GameState.stats = loadStats();
        updateStatsPreview();
        showToast('Estadísticas borradas', 'info');
        hideModal('stats');
    }
}

// ========================================
// INICIALIZACIÓN
// ========================================

async function init() {
    cacheDOM();

    // FORZAR ocultar modales y preview de stats al inicio (seguridad)
    DOM.modalStats.modal.hidden = true;
    DOM.select.statsPreview.hidden = true;

    // Cargar stats
    GameState.stats = loadStats();
    updateStatsPreview();

    // Cargar datos
    GameState.allRoscas = await loadRoscoData();

    if (!GameState.allRoscas.length) {
        showToast('Error: no se pudieron cargar los roscos', 'error');
        return;
    }

    // Poblar lista de roscos normales
    const normalList = DOM.select.roscoListNormal;
    GameState.allRoscas.forEach((rosco, i) => {
        const btn = document.createElement('button');
        btn.className = 'rosco-option';
        btn.dataset.rosco = i;
        btn.setAttribute('role', 'radio');
        btn.setAttribute('aria-checked', 'false');
        btn.innerHTML = `
            <span class="rosco-badge">${i === 0 ? '🏆' : i === 1 ? '⚡' : i === 2 ? '🧠' : i === 3 ? '🎯' : '🌟'}</span>
            <div class="rosco-info">
                <h3>${rosco.nombre}</h3>
                <p>${rosco.descripcion}</p>
            </div>
            <span class="rosco-difficulty">${'★'.repeat(rosco.dificultad === 'baja' ? 2 : rosco.dificultad === 'media' ? 3 : 4)}${'☆'.repeat(5 - (rosco.dificultad === 'baja' ? 2 : rosco.dificultad === 'media' ? 3 : 4))}</span>
        `;
        btn.addEventListener('click', () => selectRosco(btn));
        normalList.appendChild(btn);
    });

    // Inicializar APIs de voz
    await loadVoices();
    GameState.recognition = initSpeechRecognition();

    // Inicializar audio context (requiere interacción usuario)
    const unlockAudio = () => {
        initAudioContext();
        document.removeEventListener('click', unlockAudio);
        document.removeEventListener('touchstart', unlockAudio);
    };
    document.addEventListener('click', unlockAudio, { once: true });
    document.addEventListener('touchstart', unlockAudio, { once: true });

    // Bind events
    bindEvents();

    // Pantalla inicial
    showScreen('select');

    // Precargar primera voz
    if (GameState.selectedVoice) {
        speak('Bienvenido al Rosco Pokémon').catch(() => {});
    }

    console.log('🎮 Rosco Pokémon v2 iniciado correctamente');
}

// Auto-inicio
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// Exponer para debugging
window.RoscoPokemon = {
    state: GameState,
    speak,
    playSound,
    normalizeText,
    levenshtein,
    checkAnswer,
    shareResult,
    showFullStats,
};