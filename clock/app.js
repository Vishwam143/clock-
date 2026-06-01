/* ==========================================================================
   AURA PREMIUM TIME SUITE CLIENT LOGIC
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // --- Global State ---
    const state = {
        activeTab: 'clock',
        timeFormat24h: true,
        alarms: [],
        ringingAlarm: null,
        stopwatch: {
            startTime: 0,
            elapsedTime: 0,
            animationFrameId: null,
            isRunning: false,
            laps: []
        },
        timer: {
            durationSeconds: 300, // 5 mins default
            remainingSeconds: 300,
            intervalId: null,
            isRunning: false,
            isPaused: false
        },
        settings: {
            theme: 'nebula',
            animateGlow: true,
            volume: 0.8
        }
    };

    // --- Audio Synthesizer Class (Web Audio API) ---
    class AuraAudioSynth {
        constructor() {
            this.ctx = null;
            this.activeOscillators = [];
            this.activeGains = [];
            this.isPlayingAlarm = false;
            this.alarmLoopIntervalId = null;
        }

        // Lazy initialize AudioContext on user action to satisfy browser policies
        init() {
            if (!this.ctx) {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            }
            if (this.ctx.state === 'suspended') {
                this.ctx.resume();
            }
        }

        stopAll() {
            // Stop any active oscillators
            this.activeOscillators.forEach(osc => {
                try { osc.stop(); } catch(e) {}
            });
            this.activeOscillators = [];
            this.activeGains = [];
            
            // Clear alarm intervals
            if (this.alarmLoopIntervalId) {
                clearInterval(this.alarmLoopIntervalId);
                this.alarmLoopIntervalId = null;
            }
            this.isPlayingAlarm = false;
        }

        // Short preview beep/tone
        playSnippet(toneType) {
            this.init();
            this.stopAll();
            
            const volume = state.settings.volume;
            if (volume === 0) return;

            if (toneType === 'chime') {
                this.triggerSynthChime(volume, this.ctx.currentTime, 1.2);
            } else if (toneType === 'digital') {
                this.triggerSynthDigital(volume, this.ctx.currentTime, 0.4);
            } else if (toneType === 'melodic') {
                this.triggerSynthMelodic(volume, this.ctx.currentTime, 1.5);
            }
        }

        // Trigger loop for continuous alarm ringing
        startAlarmLoop(toneType) {
            this.init();
            this.stopAll();
            this.isPlayingAlarm = true;

            const volume = state.settings.volume;
            if (volume === 0) return;

            const playTone = () => {
                if (!this.isPlayingAlarm) return;
                const now = this.ctx.currentTime;
                
                if (toneType === 'chime') {
                    this.triggerSynthChime(volume, now, 1.8);
                } else if (toneType === 'digital') {
                    // Quick double-beep sequence
                    this.triggerSynthDigital(volume, now, 0.15);
                    this.triggerSynthDigital(volume, now + 0.25, 0.15);
                } else if (toneType === 'melodic') {
                    this.triggerSynthMelodic(volume, now, 1.6);
                }
            };

            playTone();
            // Loop duration matches length of tones roughly
            const loopPeriodMs = toneType === 'chime' ? 2000 : (toneType === 'digital' ? 1000 : 2200);
            this.alarmLoopIntervalId = setInterval(playTone, loopPeriodMs);
        }

        // --- Core Audio Synthesis Patches ---

        // 1. Chime patch (sine wave with bell envelope)
        triggerSynthChime(volume, startTime, duration) {
            const ctx = this.ctx;
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();

            osc.type = 'sine';
            // Harmonious frequency (chime tone A5 = 880Hz or E5 = 659.25Hz)
            osc.frequency.setValueAtTime(659.25, startTime);
            osc.frequency.exponentialRampToValueAtTime(440, startTime + duration); // pitch drop

            // Exponential volume decay
            gainNode.gain.setValueAtTime(volume * 0.8, startTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

            osc.connect(gainNode);
            gainNode.connect(ctx.destination);

            osc.start(startTime);
            osc.stop(startTime + duration);

            this.activeOscillators.push(osc);
            this.activeGains.push(gainNode);
        }

        // 2. Classic Digital Beep (Square wave)
        triggerSynthDigital(volume, startTime, duration) {
            const ctx = this.ctx;
            const osc = ctx.createOscillator();
            const gainNode = ctx.createGain();

            osc.type = 'square';
            osc.frequency.setValueAtTime(2500, startTime); // piercing high pitch

            // Linear envelope
            gainNode.gain.setValueAtTime(volume * 0.5, startTime);
            gainNode.gain.setValueAtTime(volume * 0.5, startTime + duration - 0.02);
            gainNode.gain.linearRampToValueAtTime(0.001, startTime + duration);

            osc.connect(gainNode);
            gainNode.connect(ctx.destination);

            osc.start(startTime);
            osc.stop(startTime + duration);

            this.activeOscillators.push(osc);
            this.activeGains.push(gainNode);
        }

        // 3. Melodic Pulse (4-note arpeggio)
        triggerSynthMelodic(volume, startTime, duration) {
            const ctx = this.ctx;
            const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 arpeggio
            const step = duration / 4;

            notes.forEach((freq, idx) => {
                const noteTime = startTime + (idx * step);
                const osc = ctx.createOscillator();
                const gainNode = ctx.createGain();

                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, noteTime);

                gainNode.gain.setValueAtTime(0.001, noteTime);
                gainNode.gain.linearRampToValueAtTime(volume * 0.5, noteTime + 0.05);
                gainNode.gain.exponentialRampToValueAtTime(0.001, noteTime + step);

                osc.connect(gainNode);
                gainNode.connect(ctx.destination);

                osc.start(noteTime);
                osc.stop(noteTime + step);

                this.activeOscillators.push(osc);
                this.activeGains.push(gainNode);
            });
        }
    }

    const synth = new AuraAudioSynth();

    // --- DOM Elements Cache ---
    const els = {
        navBtns: document.querySelectorAll('.nav-btn'),
        tabPanels: document.querySelectorAll('.tab-panel'),
        ambientGlow: document.getElementById('ambient-glow'),
        
        // Digital Clock
        digitalTime: document.getElementById('digital-time'),
        digitalDate: document.getElementById('digital-date'),
        timezoneLabel: document.getElementById('timezone-label'),
        formatToggle: document.getElementById('format-toggle'),
        clockFormat: document.getElementById('clock-format'),
        
        // Analog Clock
        analogClockTicks: document.getElementById('clock-ticks'),
        hourHand: document.getElementById('hour-hand'),
        minuteHand: document.getElementById('minute-hand'),
        secondHand: document.getElementById('second-hand'),
        
        // Alarms Form
        alarmHour: document.getElementById('alarm-hour'),
        alarmMinute: document.getElementById('alarm-minute'),
        alarmSecond: document.getElementById('alarm-second'),
        alarmLabel: document.getElementById('alarm-label'),
        alarmTone: document.getElementById('alarm-tone'),
        btnSetAlarm: document.getElementById('btn-set-alarm'),
        alarmsList: document.getElementById('alarms-list'),
        alarmsEmptyState: document.getElementById('alarms-empty-state'),
        btnClearAllAlarms: document.getElementById('btn-clear-all-alarms'),
        activeAlarmsCount: document.getElementById('active-alarms-count'),
        
        // Stopwatch
        stopwatchTime: document.getElementById('stopwatch-time'),
        btnStopwatchStart: document.getElementById('btn-stopwatch-start'),
        btnStopwatchLap: document.getElementById('btn-stopwatch-lap'),
        btnStopwatchReset: document.getElementById('btn-stopwatch-reset'),
        btnClearLaps: document.getElementById('btn-clear-laps'),
        lapsTable: document.getElementById('laps-table'),
        lapsListBody: document.getElementById('laps-list-body'),
        lapsEmptyState: document.getElementById('laps-empty-state'),
        
        // Countdown Timer
        timerTime: document.getElementById('timer-time'),
        timerProgressCircle: document.getElementById('timer-progress-circle'),
        btnTimerStart: document.getElementById('btn-timer-start'),
        btnTimerPause: document.getElementById('btn-timer-pause'),
        btnTimerCancel: document.getElementById('btn-timer-cancel'),
        btnPresetList: document.querySelectorAll('.btn-preset'),
        timerH: document.getElementById('timer-h'),
        timerM: document.getElementById('timer-m'),
        timerS: document.getElementById('timer-s'),
        timerConfigPanel: document.getElementById('timer-config-panel'),
        
        // Settings
        themeOptions: document.querySelectorAll('.theme-option'),
        animateGlowToggle: document.getElementById('animate-glow-toggle'),
        masterVolume: document.getElementById('master-volume'),
        volumePercent: document.getElementById('volume-percent'),
        btnTestChime: document.getElementById('btn-test-chime'),
        btnTestDigital: document.getElementById('btn-test-digital'),
        btnTestMelodic: document.getElementById('btn-test-melodic'),
        
        // Alarm Ringing Modal
        alarmModal: document.getElementById('alarm-ring-modal'),
        alarmModalTime: document.getElementById('alarm-triggered-time'),
        alarmModalMessage: document.getElementById('alarm-triggered-message'),
        btnAlarmSnooze: document.getElementById('btn-alarm-snooze'),
        btnAlarmDismiss: document.getElementById('btn-alarm-dismiss'),
        
        // Mobile Sidebar Drawer
        mobileMenuTrigger: document.getElementById('mobile-menu-trigger'),
        sidebarNav: document.querySelector('.sidebar-nav'),
        navDrawerBackdrop: document.getElementById('nav-drawer-backdrop')
    };

    // ==========================================================================
    // INITIALIZATION & PRESETS
    // ==========================================================================

    function initSelectors() {
        // Populate alarm hours (24)
        for (let i = 0; i < 24; i++) {
            const hStr = i.toString().padStart(2, '0');
            els.alarmHour.add(new Option(hStr, hStr));
        }
        
        // Populate minutes and seconds (60)
        for (let i = 0; i < 60; i++) {
            const mStr = i.toString().padStart(2, '0');
            els.alarmMinute.add(new Option(mStr, mStr));
            els.alarmSecond.add(new Option(mStr, mStr));
        }

        // Set default values (e.g. 07:30:00)
        els.alarmHour.value = '07';
        els.alarmMinute.value = '30';
        els.alarmSecond.value = '00';

        // Populate Custom Countdown Timer selectors (24h limit)
        for (let i = 0; i < 24; i++) {
            els.timerH.add(new Option(i.toString().padStart(2, '0'), i));
        }
        for (let i = 0; i < 60; i++) {
            els.timerM.add(new Option(i.toString().padStart(2, '0'), i));
            els.timerS.add(new Option(i.toString().padStart(2, '0'), i));
        }
        els.timerH.value = 0;
        els.timerM.value = 5;
        els.timerS.value = 0;
    }

    function initAnalogTicks() {
        // Generate SVG ticks programmatically
        let ticksHTML = '';
        for (let i = 0; i < 60; i++) {
            const isMajor = i % 5 === 0;
            const angle = i * 6; // 360 / 60 = 6 deg per tick
            const rStart = isMajor ? 82 : 86;
            const rEnd = 90;
            
            // Polar coordinates formula
            const rad = (angle * Math.PI) / 180;
            const x1 = 100 + rStart * Math.sin(rad);
            const y1 = 100 - rStart * Math.cos(rad);
            const x2 = 100 + rEnd * Math.sin(rad);
            const y2 = 100 - rEnd * Math.cos(rad);
            
            ticksHTML += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="clock-tick ${isMajor ? 'major' : ''}" />`;
        }
        els.analogClockTicks.innerHTML = ticksHTML;
    }

    function loadPersistedData() {
        // 1. Alarms list
        const savedAlarms = localStorage.getItem('aura_alarms');
        if (savedAlarms) {
            state.alarms = JSON.parse(savedAlarms);
            renderAlarms();
        }

        // 2. Settings (Theme, Volume, Glow animation)
        const savedTheme = localStorage.getItem('aura_theme');
        if (savedTheme) {
            state.settings.theme = savedTheme;
            applyTheme(savedTheme);
        }

        const savedGlow = localStorage.getItem('aura_animate_glow');
        if (savedGlow !== null) {
            const animate = savedGlow === 'true';
            state.settings.animateGlow = animate;
            els.animateGlowToggle.checked = animate;
            els.ambientGlow.classList.toggle('animate', animate);
        }

        const savedVol = localStorage.getItem('aura_volume');
        if (savedVol !== null) {
            const vol = parseFloat(savedVol);
            state.settings.volume = vol;
            els.masterVolume.value = Math.round(vol * 100);
            els.volumePercent.innerText = `${Math.round(vol * 100)}%`;
        }

        // Time format preference
        const saved24h = localStorage.getItem('aura_24h');
        if (saved24h !== null) {
            const use24h = saved24h === 'true';
            state.timeFormat24h = use24h;
            els.formatToggle.checked = use24h;
            els.clockFormat.innerText = use24h ? '24-Hour' : '12-Hour';
        }
    }

    // ==========================================================================
    // NAVIGATION & TAB MANAGEMENT
    // ==========================================================================

    els.navBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.getAttribute('data-tab');
            switchTab(tabName);
        });
    });

    function switchTab(tabName) {
        // Satisfaction gesture for AudioContext initialization
        synth.init();

        state.activeTab = tabName;
        
        // Remove active class from buttons & panels
        els.navBtns.forEach(b => b.classList.remove('active'));
        els.tabPanels.forEach(p => p.classList.remove('active'));
        
        // Add active class to matched items
        const matchingBtn = document.querySelector(`.nav-btn[data-tab="${tabName}"]`);
        if (matchingBtn) matchingBtn.classList.add('active');
        
        const matchingPanel = document.getElementById(`tab-${tabName}`);
        if (matchingPanel) {
            matchingPanel.classList.add('active');
        }

        // Close mobile menu if active
        els.sidebarNav.classList.remove('active');
        els.navDrawerBackdrop.classList.remove('active');
    }

    // Mobile Menu Drawer Triggers
    els.mobileMenuTrigger.addEventListener('click', () => {
        els.sidebarNav.classList.add('active');
        els.navDrawerBackdrop.classList.add('active');
    });

    els.navDrawerBackdrop.addEventListener('click', () => {
        els.sidebarNav.classList.remove('active');
        els.navDrawerBackdrop.classList.remove('active');
    });

    // ==========================================================================
    // CLOCK ENGINE
    // ==========================================================================

    function updateClocks() {
        const now = new Date();
        
        // --- 1. Digital Clock Reading ---
        let hours = now.getHours();
        const minutes = now.getMinutes().toString().padStart(2, '0');
        const seconds = now.getSeconds().toString().padStart(2, '0');
        let ampm = '';

        if (!state.timeFormat24h) {
            ampm = hours >= 12 ? ' PM' : ' AM';
            hours = hours % 12;
            hours = hours ? hours : 12; // conversion 0 to 12
        }
        
        const hoursStr = hours.toString().padStart(2, '0');
        els.digitalTime.innerText = `${hoursStr}:${minutes}:${seconds}${ampm}`;

        // Date String Formatting
        const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        els.digitalDate.innerText = now.toLocaleDateString('en-US', dateOptions);

        // Timezone String Formatting
        const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const tzOffsetMin = -now.getTimezoneOffset();
        const tzSign = tzOffsetMin >= 0 ? '+' : '-';
        const tzHours = Math.floor(Math.abs(tzOffsetMin) / 60).toString().padStart(2, '0');
        const tzMins = (Math.abs(tzOffsetMin) % 60).toString().padStart(2, '0');
        els.timezoneLabel.innerText = `UTC ${tzSign}${tzHours}:${tzMins} (${tzName})`;

        // --- 2. Analog Clock sweeping ---
        const s = now.getSeconds();
        const m = now.getMinutes();
        const h = now.getHours();

        const sAngle = s * 6;
        const mAngle = m * 6 + s * 0.1;
        const hAngle = (h % 12) * 30 + m * 0.5;

        // Perform rotation updates
        els.secondHand.setAttribute('transform', `rotate(${sAngle} 100 100)`);
        els.minuteHand.setAttribute('transform', `rotate(${mAngle} 100 100)`);
        els.hourHand.setAttribute('transform', `rotate(${hAngle} 100 100)`);

        // --- 3. Alarm loop check ---
        checkActiveAlarms(h.toString().padStart(2, '0'), minutes, seconds);

        // Call again in next rendering frame
        requestAnimationFrame(updateClocks);
    }

    // Toggle between 12-hour and 24-hour modes
    els.formatToggle.addEventListener('change', (e) => {
        state.timeFormat24h = e.target.checked;
        els.clockFormat.innerText = state.timeFormat24h ? '24-Hour' : '12-Hour';
        localStorage.setItem('aura_24h', state.timeFormat24h);
    });

    // ==========================================================================
    // ALARMS ENGINE
    // ==========================================================================

    els.btnSetAlarm.addEventListener('click', () => {
        const hour = els.alarmHour.value;
        const minute = els.alarmMinute.value;
        const second = els.alarmSecond.value;
        const label = els.alarmLabel.value.trim() || 'Time\'s up!';
        const tone = els.alarmTone.value;

        // Make sure alarm does not already exist
        const duplicate = state.alarms.find(a => a.hour === hour && a.minute === minute && a.second === second);
        if (duplicate) {
            alert('An alarm is already scheduled for this exact time!');
            return;
        }

        const newAlarm = {
            id: Date.now().toString(),
            hour,
            minute,
            second,
            label,
            tone,
            active: true
        };

        state.alarms.push(newAlarm);
        state.alarms.sort((a, b) => `${a.hour}:${a.minute}:${a.second}`.localeCompare(`${b.hour}:${b.minute}:${b.second}`));
        
        // Reset message field
        els.alarmLabel.value = '';

        renderAlarms();
        saveAlarms();
        
        // Toast style visual confirmation
        showTemporaryToast(`Alarm set for ${hour}:${minute}:${second}`);
    });

    els.btnClearAllAlarms.addEventListener('click', () => {
        if (state.alarms.length === 0) return;
        if (confirm('Are you sure you want to clear all alarms?')) {
            state.alarms = [];
            renderAlarms();
            saveAlarms();
        }
    });

    function saveAlarms() {
        localStorage.setItem('aura_alarms', JSON.stringify(state.alarms));
    }

    function renderAlarms() {
        const listContainer = els.alarmsList;
        
        // Clean out list, reserving empty state template
        const items = listContainer.querySelectorAll('.alarm-card-item');
        items.forEach(el => el.remove());

        const activeCount = state.alarms.filter(a => a.active).length;
        if (activeCount > 0) {
            els.activeAlarmsCount.style.display = 'flex';
            els.activeAlarmsCount.innerText = activeCount;
        } else {
            els.activeAlarmsCount.style.display = 'none';
        }

        if (state.alarms.length === 0) {
            els.alarmsEmptyState.style.display = 'flex';
            return;
        }

        els.alarmsEmptyState.style.display = 'none';

        state.alarms.forEach(alarm => {
            const item = document.createElement('div');
            item.className = 'alarm-card-item';
            item.setAttribute('data-id', alarm.id);
            if (!alarm.active) {
                item.style.opacity = '0.65';
            }

            // Convert hour to display standard
            let displayHour = alarm.hour;
            let period = '';
            if (!state.timeFormat24h) {
                let hInt = parseInt(alarm.hour);
                period = hInt >= 12 ? ' PM' : ' AM';
                hInt = hInt % 12;
                hInt = hInt ? hInt : 12;
                displayHour = hInt.toString().padStart(2, '0');
            }

            const toneNames = {
                chime: 'Chime',
                digital: 'Beep',
                melodic: 'Melody'
            };

            item.innerHTML = `
                <div class="alarm-item-details">
                    <div class="alarm-item-time-row">
                        <span class="alarm-item-time">${displayHour}:${alarm.minute}:${alarm.second}</span>
                        ${period ? `<span class="alarm-item-period">${period}</span>` : ''}
                    </div>
                    <span class="alarm-item-label">${escapeHTML(alarm.label)}</span>
                    <div class="alarm-item-meta">
                        <span class="alarm-item-tone-badge">${toneNames[alarm.tone]}</span>
                    </div>
                </div>
                <div class="alarm-item-controls">
                    <div class="toggle-switch-wrapper">
                        <label class="switch">
                            <input type="checkbox" class="alarm-active-toggle" ${alarm.active ? 'checked' : ''}>
                            <span class="slider round"></span>
                        </label>
                    </div>
                    <button class="btn-delete-alarm" title="Delete Alarm">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                </div>
            `;

            // Active toggle listener
            item.querySelector('.alarm-active-toggle').addEventListener('change', (e) => {
                alarm.active = e.target.checked;
                item.style.opacity = alarm.active ? '1' : '0.65';
                saveAlarms();
                
                // Redraw nav badges
                const actCount = state.alarms.filter(a => a.active).length;
                els.activeAlarmsCount.style.display = actCount > 0 ? 'flex' : 'none';
                els.activeAlarmsCount.innerText = actCount;
            });

            // Delete alarm listener
            item.querySelector('.btn-delete-alarm').addEventListener('click', () => {
                state.alarms = state.alarms.filter(a => a.id !== alarm.id);
                renderAlarms();
                saveAlarms();
            });

            listContainer.appendChild(item);
        });
    }

    function checkActiveAlarms(hStr, mStr, sStr) {
        if (state.ringingAlarm) return; // Prevent double ringing

        const matched = state.alarms.find(a => a.active && a.hour === hStr && a.minute === mStr && a.second === sStr);
        if (matched) {
            triggerAlarm(matched);
        }
    }

    function triggerAlarm(alarm) {
        state.ringingAlarm = alarm;
        
        // Disable alarm so it doesn't immediately repeat
        alarm.active = false;
        renderAlarms();
        saveAlarms();

        // Update modal info
        let displayHour = alarm.hour;
        let period = '';
        const hInt = parseInt(alarm.hour);
        period = hInt >= 12 ? 'PM' : 'AM';
        const h12 = hInt % 12 ? hInt % 12 : 12;
        displayHour = h12.toString().padStart(2, '0');

        els.alarmModalTime.innerText = `${displayHour}:${alarm.minute} ${period}`;
        els.alarmModalMessage.innerText = alarm.label;

        // Display Modal
        els.alarmModal.classList.add('active');

        // Play continuous synthesized sound
        synth.startAlarmLoop(alarm.tone);
    }

    // Dismiss Alarm Ringing
    els.btnAlarmDismiss.addEventListener('click', () => {
        dismissAlarm();
    });

    function dismissAlarm() {
        synth.stopAll();
        els.alarmModal.classList.remove('active');
        state.ringingAlarm = null;
    }

    // Snooze Alarm Ringing (+5 Minutes)
    els.btnAlarmSnooze.addEventListener('click', () => {
        if (!state.ringingAlarm) return;

        const currentAlarm = state.ringingAlarm;
        dismissAlarm();

        // Calculate snooze time
        const snoozeDate = new Date();
        snoozeDate.setMinutes(snoozeDate.getMinutes() + 5);

        const sH = snoozeDate.getHours().toString().padStart(2, '0');
        const sM = snoozeDate.getMinutes().toString().padStart(2, '0');
        const sS = snoozeDate.getSeconds().toString().padStart(2, '0');

        const snoozedAlarm = {
            id: Date.now().toString(),
            hour: sH,
            minute: sM,
            second: sS,
            label: `Snoozed: ${currentAlarm.label}`,
            tone: currentAlarm.tone,
            active: true
        };

        state.alarms.push(snoozedAlarm);
        state.alarms.sort((a, b) => `${a.hour}:${a.minute}:${a.second}`.localeCompare(`${b.hour}:${b.minute}:${b.second}`));
        renderAlarms();
        saveAlarms();

        showTemporaryToast(`Alarm snoozed for 5 minutes (${sH}:${sM}:${sS})`);
    });

    // ==========================================================================
    // STOPWATCH ENGINE
    // ==========================================================================

    els.btnStopwatchStart.addEventListener('click', () => {
        synth.init();
        if (state.stopwatch.isRunning) {
            // Pause
            pauseStopwatch();
        } else {
            // Start
            startStopwatch();
        }
    });

    els.btnStopwatchLap.addEventListener('click', () => {
        recordLap();
    });

    els.btnStopwatchReset.addEventListener('click', () => {
        resetStopwatch();
    });

    els.btnClearLaps.addEventListener('click', () => {
        state.stopwatch.laps = [];
        renderLaps();
    });

    function startStopwatch() {
        state.stopwatch.isRunning = true;
        els.btnStopwatchStart.innerText = 'Pause';
        els.btnStopwatchStart.className = 'btn btn-primary btn-secondary'; // change visuals
        els.btnStopwatchReset.disabled = true;
        els.btnStopwatchLap.disabled = false;
        
        state.stopwatch.startTime = performance.now() - state.stopwatch.elapsedTime;
        
        // Loop frame calculation
        function updateFrame(timestamp) {
            state.stopwatch.elapsedTime = timestamp - state.stopwatch.startTime;
            els.stopwatchTime.innerHTML = formatStopwatchTime(state.stopwatch.elapsedTime);
            state.stopwatch.animationFrameId = requestAnimationFrame(updateFrame);
        }
        
        state.stopwatch.animationFrameId = requestAnimationFrame(updateFrame);
    }

    function pauseStopwatch() {
        state.stopwatch.isRunning = false;
        els.btnStopwatchStart.innerText = 'Resume';
        els.btnStopwatchStart.className = 'btn btn-primary btn-success';
        els.btnStopwatchReset.disabled = false;
        els.btnStopwatchLap.disabled = true;
        
        cancelAnimationFrame(state.stopwatch.animationFrameId);
    }

    function resetStopwatch() {
        state.stopwatch.isRunning = false;
        state.stopwatch.elapsedTime = 0;
        cancelAnimationFrame(state.stopwatch.animationFrameId);
        
        els.stopwatchTime.innerHTML = `00:00:00<span class="stopwatch-ms">.00</span>`;
        els.btnStopwatchStart.innerText = 'Start';
        els.btnStopwatchStart.className = 'btn btn-primary btn-success';
        els.btnStopwatchReset.disabled = true;
        els.btnStopwatchLap.disabled = true;
    }

    function recordLap() {
        const splitTime = state.stopwatch.elapsedTime;
        const totalLaps = state.stopwatch.laps.length;
        
        let delta = splitTime;
        if (totalLaps > 0) {
            const lastLap = state.stopwatch.laps[0]; // array is unshifted/descending
            delta = splitTime - lastLap.splitTime;
        }

        const newLap = {
            index: totalLaps + 1,
            splitTime,
            delta
        };

        state.stopwatch.laps.unshift(newLap); // insert at beginning of list
        renderLaps();
    }

    function renderLaps() {
        const body = els.lapsListBody;
        body.innerHTML = '';

        if (state.stopwatch.laps.length === 0) {
            els.lapsTable.style.display = 'none';
            els.lapsEmptyState.style.display = 'flex';
            els.btnClearLaps.disabled = true;
            return;
        }

        els.lapsEmptyState.style.display = 'none';
        els.lapsTable.style.display = 'table';
        els.btnClearLaps.disabled = false;

        state.stopwatch.laps.forEach(lap => {
            const row = document.createElement('tr');
            
            // Format delta display
            let deltaText = formatStopwatchTime(lap.delta, true);
            if (lap.index === 1) {
                deltaText = '--';
            }

            row.innerHTML = `
                <td class="lap-index-td">Lap ${lap.index}</td>
                <td class="lap-time-td">${formatStopwatchTime(lap.splitTime, true)}</td>
                <td class="lap-delta-td">+${deltaText}</td>
            `;
            body.appendChild(row);
        });
    }

    function formatStopwatchTime(ms, includeMsText = false) {
        if (ms < 0) ms = 0;
        
        const totalSecs = Math.floor(ms / 1000);
        const hours = Math.floor(totalSecs / 3600).toString().padStart(2, '0');
        const minutes = Math.floor((totalSecs % 3600) / 60).toString().padStart(2, '0');
        const seconds = Math.floor(totalSecs % 60).toString().padStart(2, '0');
        const milis = Math.floor((ms % 1000) / 10).toString().padStart(2, '0');

        if (includeMsText) {
            return `${hours}:${minutes}:${seconds}.${milis}`;
        }
        return `${hours}:${minutes}:${seconds}<span class="stopwatch-ms">.${milis}</span>`;
    }

    // ==========================================================================
    // COUNTDOWN TIMER ENGINE
    // ==========================================================================

    // Preset selectors
    els.btnPresetList.forEach(btn => {
        btn.addEventListener('click', () => {
            synth.init();
            const secs = parseInt(btn.getAttribute('data-seconds'));
            setTimerDuration(secs);
        });
    });

    // Custom pickers
    [els.timerH, els.timerM, els.timerS].forEach(sel => {
        sel.addEventListener('change', () => {
            const h = parseInt(els.timerH.value) || 0;
            const m = parseInt(els.timerM.value) || 0;
            const s = parseInt(els.timerS.value) || 0;
            const total = h * 3600 + m * 60 + s;
            setTimerDuration(total);
        });
    });

    function setTimerDuration(seconds) {
        if (state.timer.isRunning) return; // ignore during execution
        
        state.timer.durationSeconds = seconds;
        state.timer.remainingSeconds = seconds;
        state.timer.isPaused = false;
        
        updateTimerDisplay();
    }

    function updateTimerDisplay() {
        const total = state.timer.remainingSeconds;
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        
        let timeStr = '';
        if (h > 0) {
            timeStr = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        } else {
            timeStr = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        }
        
        els.timerTime.innerText = timeStr;

        // Update progress circle SVG stroke offset
        const circ = 597; // 2 * PI * r
        const ratio = state.timer.remainingSeconds / state.timer.durationSeconds;
        const offset = circ * (1 - ratio);
        els.timerProgressCircle.style.strokeDashoffset = isNaN(offset) ? 0 : offset;
    }

    els.btnTimerStart.addEventListener('click', () => {
        synth.init();
        if (state.timer.durationSeconds <= 0) return;
        
        if (state.timer.isPaused || !state.timer.isRunning) {
            startTimer();
        }
    });

    els.btnTimerPause.addEventListener('click', () => {
        pauseTimer();
    });

    els.btnTimerCancel.addEventListener('click', () => {
        cancelTimer();
    });

    function startTimer() {
        state.timer.isRunning = true;
        state.timer.isPaused = false;
        
        els.btnTimerStart.style.display = 'none';
        els.btnTimerPause.style.display = 'block';
        els.btnTimerCancel.style.display = 'block';
        els.timerConfigPanel.style.opacity = '0.4';
        els.timerConfigPanel.style.pointerEvents = 'none';

        els.timerProgressCircle.style.transition = 'stroke-dashoffset 1s linear';

        state.timer.intervalId = setInterval(() => {
            state.timer.remainingSeconds--;
            
            if (state.timer.remainingSeconds <= 0) {
                // Timer finished!
                state.timer.remainingSeconds = 0;
                updateTimerDisplay();
                triggerTimerFinished();
            } else {
                updateTimerDisplay();
            }
        }, 1000);
    }

    function pauseTimer() {
        state.timer.isPaused = true;
        clearInterval(state.timer.intervalId);
        
        els.btnTimerStart.innerText = 'Resume';
        els.btnTimerStart.style.display = 'block';
        els.btnTimerPause.style.display = 'none';
        els.timerProgressCircle.style.transition = 'stroke-dashoffset 0.2s ease';
    }

    function cancelTimer() {
        clearInterval(state.timer.intervalId);
        
        state.timer.isRunning = false;
        state.timer.isPaused = false;
        state.timer.remainingSeconds = state.timer.durationSeconds;
        
        els.btnTimerStart.innerText = 'Start';
        els.btnTimerStart.style.display = 'block';
        els.btnTimerPause.style.display = 'none';
        els.btnTimerCancel.style.display = 'none';
        els.timerConfigPanel.style.opacity = '1';
        els.timerConfigPanel.style.pointerEvents = 'auto';

        els.timerProgressCircle.style.transition = 'stroke-dashoffset 0.4s ease';
        updateTimerDisplay();
    }

    function triggerTimerFinished() {
        clearInterval(state.timer.intervalId);
        
        state.timer.isRunning = false;
        els.btnTimerStart.innerText = 'Start';
        els.btnTimerStart.style.display = 'block';
        els.btnTimerPause.style.display = 'none';
        els.btnTimerCancel.style.display = 'none';
        els.timerConfigPanel.style.opacity = '1';
        els.timerConfigPanel.style.pointerEvents = 'auto';

        // Sound alert
        synth.startAlarmLoop('digital');
        
        setTimeout(() => {
            alert('Timer finished!');
            synth.stopAll();
            cancelTimer();
        }, 100);
    }

    // ==========================================================================
    // SETTINGS & CANVAS CANVAS THEME CUSTOMIZATION
    // ==========================================================================

    els.themeOptions.forEach(opt => {
        opt.addEventListener('click', () => {
            els.themeOptions.forEach(o => o.classList.remove('active'));
            opt.classList.add('active');
            
            const theme = opt.getAttribute('data-theme');
            applyTheme(theme);
        });
    });

    function applyTheme(theme) {
        state.settings.theme = theme;
        
        // Replace theme class on body
        document.body.className = '';
        document.body.classList.add(`theme-${theme}`);
        
        // Save
        localStorage.setItem('aura_theme', theme);
    }

    els.animateGlowToggle.addEventListener('change', (e) => {
        const animate = e.target.checked;
        state.settings.animateGlow = animate;
        els.ambientGlow.classList.toggle('animate', animate);
        localStorage.setItem('aura_animate_glow', animate);
    });

    // Volume Slider Update
    els.masterVolume.addEventListener('input', (e) => {
        const percentage = e.target.value;
        els.volumePercent.innerText = `${percentage}%`;
        
        state.settings.volume = percentage / 100;
        localStorage.setItem('aura_volume', state.settings.volume);
    });

    // Auditions
    els.btnTestChime.addEventListener('click', () => synth.playSnippet('chime'));
    els.btnTestDigital.addEventListener('click', () => synth.playSnippet('digital'));
    els.btnTestMelodic.addEventListener('click', () => synth.playSnippet('melodic'));

    // ==========================================================================
    // HELPER UTILITIES
    // ==========================================================================

    function showTemporaryToast(message) {
        // Simple elegant screen toast
        const toast = document.createElement('div');
        toast.className = 'glass-card';
        toast.style.position = 'fixed';
        toast.style.bottom = '2rem';
        toast.style.right = '2rem';
        toast.style.zIndex = '1000';
        toast.style.padding = '1rem 2rem';
        toast.style.borderRadius = '12px';
        toast.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5)';
        toast.style.borderColor = 'var(--accent-color)';
        toast.style.transform = 'translateY(100px)';
        toast.style.opacity = '0';
        toast.style.transition = 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        
        toast.innerHTML = `<span style="font-weight: 600; color: #ffffff;">${message}</span>`;
        
        document.body.appendChild(toast);
        
        // Trigger reflow & slide-in
        setTimeout(() => {
            toast.style.transform = 'translateY(0)';
            toast.style.opacity = '1';
        }, 50);

        // Slide-out and remove
        setTimeout(() => {
            toast.style.transform = 'translateY(20px)';
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 400);
        }, 3000);
    }

    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g, 
            tag => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                "'": '&#39;',
                '"': '&quot;'
            }[tag] || tag)
        );
    }

    // ==========================================================================
    // LAUNCH APPLICATION
    // ==========================================================================
    initSelectors();
    initAnalogTicks();
    loadPersistedData();
    updateClocks(); // Starts animation rendering frame loops
    renderLaps();
});
