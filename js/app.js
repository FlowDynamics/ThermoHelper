/**
 * ThermoHelper iPhone-First PWA Application
 * Vollständige Feature-Parität zur Android-App (WIB21-360 · htw saar):
 * Lernen (K0–K8, Einfach erklärt & Vollstoff), 29 zoombare Vektor-Diagramme,
 * Quiz/Klausur/Blitz/Leitner/Fehler-Labor, Gemeinsamer Firebase-Highscore-Server,
 * Team-Challenge (WIB21-TEAM), Raum-Codes, 1-Handy-Duell, Atlas & Formelsammlung,
 * Offline-Modus (Service Worker) & iOS Home-Bildschirm-Integration.
 */
(function () {
  'use strict';

  const { formatHtml, escapeHtml } = window.ThermoMath;
  const {
    javaStringHashCode,
    KotlinXorWowRandom,
    kotlinShuffle,
    getTodayKey,
    getTodayEpochDay,
    GamificationEngine,
    SpacedRepetitionEngine,
    ChallengeEngine,
    HighscoreServerClient,
    ProgressStore
  } = window.ThermoEngines;

  let DATA = null;
  let SERVER_URL = HighscoreServerClient.DEFAULT_BASE_URL;

  const initialProfile = ProgressStore.loadHighscoreProfile();

  const state = {
    progress: ProgressStore.loadProgress(),
    profile: initialProfile,
    registeredTeams: [],
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    swReady: false,

    currentTab: 'home',
    learnChapterId: null,
    quiz: null,
    lastQuizConfig: null,
    result: null,
    passAndPlay: null,
    challengeResult: null,

    // Auth / Team form state
    authUi: {
      editing: !ProgressStore.isProfileRegistered(initialProfile),
      firstName: initialProfile.firstName || '',
      lastName: initialProfile.lastName || '',
      teamMode: ProgressStore.profileHasTeam(initialProfile) ? 'JOIN' : 'NONE',
      teamName: initialProfile.teamName || '',
      teamKey: initialProfile.teamKey || '',
      busy: false,
      error: null,
      loadedTeams: false
    },

    // Challenge tab state
    challengeSubTab: 'TEAM_CHALLENGE',
    roomCodeInput: ChallengeEngine.generateRoomCode(),
    selectedTopic: 'ALL',
    selectedQuestionCount: 9,
    expandedTeamKey: null,
    localPlayers: [ProgressStore.profileFullName(initialProfile) || 'Spieler 1', 'Spieler 2'],
    teamBoard: { entries: [], status: 'IDLE', message: null },
    globalBoard: { entries: [], status: 'IDLE', message: null },
    roomBoard: { entries: [], status: 'IDLE', message: null },

    // Atlas tab state
    atlasFilter: 'ALL',
    atlasSearch: ''
  };

  function syncAuthUiFromProfile(editingOverride = null, teamModeOverride = null) {
    const p = state.profile;
    const isReg = ProgressStore.isProfileRegistered(p);
    const hasTeam = ProgressStore.profileHasTeam(p);
    state.authUi.firstName = p.firstName || '';
    state.authUi.lastName = p.lastName || '';
    state.authUi.teamName = p.teamName || '';
    state.authUi.teamKey = p.teamKey || '';
    state.authUi.teamMode = teamModeOverride || (hasTeam ? 'JOIN' : 'NONE');
    state.authUi.editing = editingOverride !== null ? editingOverride : !isReg;
    state.authUi.error = null;
    state.authUi.busy = false;
  }

  async function loadRegisteredTeams(force = false) {
    if (state.authUi.loadedTeams && !force) return;
    const res = await HighscoreServerClient.fetchRegisteredTeams(SERVER_URL);
    if (res.status === 'ONLINE') {
      state.registeredTeams = res.teams;
      state.authUi.loadedTeams = true;
      render();
    }
  }

  // --- Helpers ---
  function isIosSafariNotStandalone() {
    const ua = navigator.userAgent || '';
    const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    return isIos && !isStandalone && !ProgressStore.isIosTipDismissed();
  }

  function totalLessonCount() {
    if (!DATA) return 0;
    return Object.values(DATA.studyGuides).reduce((s, g) => s + (g.lessons ? g.lessons.length : 0), 0);
  }

  function questionsForChapter(chapterId) {
    return DATA.questions.filter((q) => q.chapterId === chapterId);
  }

  function basisQuestionsForChapter(chapterId) {
    const basis = DATA.questions.filter((q) => q.chapterId === chapterId && q.difficulty === 'BASIS');
    return basis.length > 0 ? basis : questionsForChapter(chapterId).slice(0, 4);
  }

  function diagramById(id) {
    return DATA.diagrams.find((d) => d.id === id);
  }

  function chapterById(id) {
    return DATA.chapters.find((c) => c.id === id);
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
  }

  function applyTheme() {
    const dark = !!state.progress.darkModeEnabled;
    document.body.classList.toggle('dark', dark);
    const meta = document.getElementById('theme-color-meta');
    if (meta) meta.setAttribute('content', dark ? '#09131F' : '#002B49');
  }

  function starsHtml(stars) {
    let out = '<span class="stars-row" aria-label="' + stars + ' von 3 Sternen">';
    for (let i = 1; i <= 3; i++) {
      out += `<span class="${i <= stars ? 'star-on' : 'star-off'}">★</span>`;
    }
    return out + '</span>';
  }

  function badgeIconEmoji(iconKey) {
    const map = {
      spark: '⚡', chain: '🔗', overdrive: '🔥', grundlagen: '🧪',
      prozesse: '⚙️', waerme: '🌡️', grade: '🎓', xp: '🏆',
      klausur: '🏅', mistake: '🛠️', study: '📚', spaced: '🧠'
    };
    return map[iconKey] || '🏅';
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m > 0 ? `${m}:${String(r).padStart(2, '0')} min` : `${r} s`;
  }

  function syncBadgeHtml(status) {
    if (status === 'LOADING') return '<span class="badge-pill" style="background:rgba(0,128,164,0.14);color:var(--accent)">⟳ Lädt…</span>';
    if (status === 'ONLINE') return '<span class="badge-pill" style="background:rgba(5,150,105,0.14);color:var(--emerald)">● Live-Server</span>';
    if (status === 'AUTH_REQUIRED') return '<span class="badge-pill" style="background:rgba(217,119,6,0.16);color:var(--amber)">Lokal (Freigabe)</span>';
    if (status === 'OFFLINE_LOCAL') return '<span class="badge-pill" style="background:rgba(232,119,34,0.15);color:var(--orange)">Offline · Lokal</span>';
    return '';
  }

  function diagramCardHtml(diagramId, allowZoom = true) {
    return `
      <div class="diagram-card" ${allowZoom ? `data-zoom-diagram="${escapeHtml(diagramId)}"` : ''}>
        <div class="diagram-canvas-box">
          <canvas data-diagram="${escapeHtml(diagramId)}" width="600" height="340"></canvas>
        </div>
        ${allowZoom ? '<div class="diagram-zoom-hint">🔍 Tippen für Vollbild, Einfach-Erklärung & Formeln</div>' : ''}
      </div>
    `;
  }

  // --- Server Loaders ---
  async function loadTeamChallengeBoard(silent = false) {
    state.teamBoard.status = 'LOADING';
    if (!silent) render();
    const local = ProgressStore.loadRawLocalEntriesForRoom('GLOBAL');
    const remote = await HighscoreServerClient.fetchTeamChallengeEntries(SERVER_URL);
    state.teamBoard = {
      entries: ChallengeEngine.deduplicateRawEntries([...remote.entries, ...local]),
      status: remote.status,
      message: remote.message
    };
    render();
  }

  async function loadGlobalLeaderboard(silent = false) {
    state.globalBoard.status = 'LOADING';
    if (!silent) render();
    const local = ProgressStore.loadRawLocalEntriesForRoom('GLOBAL');
    const remote = await HighscoreServerClient.fetchGlobalLeaderboard(SERVER_URL);
    const merged = ChallengeEngine.deduplicateRawEntries([...remote.entries, ...local]);
    state.globalBoard = {
      entries: ChallengeEngine.aggregatePlayerStandings(merged),
      status: remote.status,
      message: remote.message
    };
    render();
  }

  async function loadRoomLeaderboard(code) {
    const norm = ChallengeEngine.normalizeRoomCode(code);
    if (!norm) return;
    state.roomBoard.status = 'LOADING';
    render();
    const local = ProgressStore.loadRawLocalEntriesForRoom(norm);
    const remote = await HighscoreServerClient.fetchChallengeRoom(norm, SERVER_URL);
    const merged = ChallengeEngine.deduplicateRawEntries([...remote.entries, ...local]);
    state.roomBoard = {
      entries: ChallengeEngine.aggregatePlayerStandings(merged),
      status: remote.status,
      message: remote.message
    };
    render();
  }

  // --- Quiz & Session Launchers ---
  function getShuffledOptions(question, seed) {
    const rng = new KotlinXorWowRandom(javaStringHashCode(question.id) ^ (seed | 0));
    const indexed = question.options.map((text, originalIndex) => ({ originalIndex, text }));
    return kotlinShuffle(indexed, rng);
  }

  function launchQuiz(mode, title, chapterId, questions, onlineChallenge = null, isPassAndPlay = false, explicitSeed = null) {
    if (!questions || questions.length === 0) {
      showToast('Keine Aufgaben verfügbar.');
      return;
    }
    const seed = explicitSeed != null ? explicitSeed : ((Date.now() & 0x7fffffff) ^ javaStringHashCode(title));
    if (!isPassAndPlay && !onlineChallenge) {
      state.lastQuizConfig = { mode, title, chapterId, questions };
    }
    state.learnChapterId = null;
    state.result = null;
    state.challengeResult = null;
    state.quiz = {
      mode,
      title,
      chapterId,
      questions,
      seed,
      startedAtMillis: Date.now(),
      currentIndex: 0,
      selectedDisplayIdx: null,
      showHint: false,
      currentCombo: 0,
      maxCombo: 0,
      totalXp: 0,
      lastEarnedXp: 0,
      lastMasteryUpdate: null,
      hintsUsed: 0,
      attempts: [],
      onlineChallenge,
      isPassAndPlay,
      shuffledOptionsCache: {}
    };
    window.scrollTo(0, 0);
    render();
  }

  function startChapterQuiz(chapterId, basisOnly) {
    const ch = chapterById(chapterId);
    if (!ch) return;
    const qs = basisOnly ? basisQuestionsForChapter(chapterId) : questionsForChapter(chapterId);
    const mode = basisOnly ? 'CHAPTER_BASIS' : 'CHAPTER_FULL';
    const title = basisOnly ? `K${ch.chapterNumber} Basis-Quiz` : `Kapitel ${ch.chapterNumber} · ${ch.title}`;
    launchQuiz(mode, title, ch.id, qs);
  }

  function startSmartReview() {
    const qs = SpacedRepetitionEngine.selectSmartReviewQuestions(
      DATA.questions,
      state.progress.questionMastery || {},
      state.progress.wrongQuestionIds || [],
      getTodayEpochDay(),
      8
    );
    if (qs.length === 0) {
      showToast('Alle Aufgaben sind aktuell gut gefestigt!');
      return;
    }
    launchQuiz('SMART_REVIEW', 'Smart-Wiederholung', null, qs);
  }

  function startOpenTeamChallenge() {
    if (!ProgressStore.isProfileRegistered(state.profile) || !ProgressStore.profileHasTeam(state.profile)) {
      showToast('Bitte zuerst mit Vor- & Nachnamen anmelden und einem Team mit Team-Schlüssel beitreten.');
      return;
    }
    const cleanPlayer = ProgressStore.profileFullName(state.profile);
    const cleanTeam = ChallengeEngine.normalizeTeamName(state.profile.teamName);

    const qs = ChallengeEngine.selectChallengeQuestions(
      DATA.questions,
      ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE,
      state.selectedTopic,
      state.selectedQuestionCount
    );
    launchQuiz(
      'CHALLENGE',
      `Team-Challenge · ${cleanTeam}`,
      null,
      qs,
      {
        roomCode: ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE,
        isOpenTeamChallenge: true,
        playerName: cleanPlayer,
        teamName: cleanTeam,
        topicFilter: state.selectedTopic,
        startedAtMillis: Date.now()
      }
    );
  }

  function startOnlineRoomChallenge() {
    if (!ProgressStore.isProfileRegistered(state.profile)) {
      showToast('Bitte zuerst mit Vor- & Nachnamen anmelden.');
      return;
    }
    const cleanPlayer = ProgressStore.profileFullName(state.profile);
    const cleanTeam = ProgressStore.profileHasTeam(state.profile)
      ? ChallengeEngine.normalizeTeamName(state.profile.teamName)
      : '';
    const cleanCode = ChallengeEngine.normalizeRoomCode(state.roomCodeInput) || ChallengeEngine.generateRoomCode();
    state.roomCodeInput = cleanCode;
    ProgressStore.saveRecentRoomCode(cleanCode);

    const qs = ChallengeEngine.selectChallengeQuestions(DATA.questions, cleanCode, state.selectedTopic, state.selectedQuestionCount);
    launchQuiz(
      'CHALLENGE',
      `Raum ${cleanCode} · ${cleanPlayer}`,
      null,
      qs,
      {
        roomCode: cleanCode,
        isOpenTeamChallenge: false,
        playerName: cleanPlayer,
        teamName: cleanTeam,
        topicFilter: state.selectedTopic,
        startedAtMillis: Date.now()
      }
    );
  }

  function startPassAndPlay() {
    const cleanPlayers = state.localPlayers.map((raw, i) => ChallengeEngine.normalizePlayerName(raw) || `Spieler ${i + 1}`);
    const seedCode = ChallengeEngine.generateRoomCode();
    const qs = ChallengeEngine.selectChallengeQuestions(DATA.questions, seedCode, state.selectedTopic, state.selectedQuestionCount);
    state.passAndPlay = {
      players: cleanPlayers,
      topicFilter: state.selectedTopic,
      questions: qs,
      currentPlayerIndex: 0,
      awaitingHandoff: true,
      currentTurnStartedAtMillis: Date.now(),
      results: []
    };
    window.scrollTo(0, 0);
    render();
  }

  function handleAnswerSelection(displayIdx) {
    const qz = state.quiz;
    if (!qz || qz.selectedDisplayIdx !== null) return;
    const question = qz.questions[qz.currentIndex];
    const opts = qz.shuffledOptionsCache[question.id] || getShuffledOptions(question, qz.seed);
    const chosen = opts[displayIdx];
    if (!chosen) return;

    const isCorrect = chosen.originalIndex === question.correctIndex;
    qz.selectedDisplayIdx = displayIdx;

    if (isCorrect) {
      qz.currentCombo += 1;
      qz.maxCombo = Math.max(qz.maxCombo, qz.currentCombo);
    } else {
      qz.currentCombo = 0;
    }

    const earned = GamificationEngine.calculateQuestionXp(
      question.difficulty,
      isCorrect,
      qz.currentCombo,
      qz.showHint,
      qz.mode
    );
    qz.lastEarnedXp = earned;
    qz.totalXp += earned;

    const attempt = { questionId: question.id, isCorrect, usedHint: qz.showHint };
    qz.attempts.push(attempt);

    const prevMastery = (state.progress.questionMastery || {})[question.id];
    const { summary } = SpacedRepetitionEngine.updateMastery(prevMastery, attempt, getTodayEpochDay());
    qz.lastMasteryUpdate = summary;

    render();
  }

  async function finishCurrentQuiz() {
    const qz = state.quiz;
    if (!qz) return;

    // Pass-and-Play turn completion
    if (qz.isPassAndPlay && state.passAndPlay) {
      const pnp = state.passAndPlay;
      const activeName = pnp.players[pnp.currentPlayerIndex];
      const correct = qz.attempts.filter((a) => a.isCorrect).length;
      const total = qz.questions.length;
      const grade = GamificationEngine.calculateUniversityGrade(correct, total);
      const score = ChallengeEngine.calculateChallengeScore(correct, total, qz.maxCombo);

      pnp.results.push({
        playerName: activeName,
        correctCount: correct,
        totalQuestions: total,
        score,
        gradeText: grade.grade,
        durationSeconds: 0,
        timestampMillis: Date.now(),
        roomCode: 'LOCAL-DUELL',
        teamName: '',
        entryId: ChallengeEngine.generateEntryId(),
        gamesPlayed: 1,
        gameMode: 'PASS_AND_PLAY'
      });
      state.quiz = null;

      if (pnp.currentPlayerIndex + 1 < pnp.players.length) {
        pnp.currentPlayerIndex += 1;
        pnp.awaitingHandoff = true;
      } else {
        const ranked = ChallengeEngine.rankEntries(pnp.results, false);
        const tf = ChallengeEngine.TOPIC_FILTERS.find((t) => t.id === pnp.topicFilter) || ChallengeEngine.TOPIC_FILTERS[0];
        state.passAndPlay = null;
        state.challengeResult = {
          title: `Lernteam-Duell (${tf.shortLabel})`,
          roomCode: null,
          isOpenTeamChallenge: false,
          topicFilter: pnp.topicFilter,
          myEntry: ranked[0] || null,
          rankedEntries: ranked,
          rawTeamEntries: [],
          syncStatus: 'IDLE',
          syncMessage: null,
          expandedTeamKey: null
        };
      }
      window.scrollTo(0, 0);
      render();
      return;
    }

    // Normal or Online Challenge completion
    const total = qz.questions.length;
    const correct = qz.attempts.filter((a) => a.isCorrect).length;
    const uniGrade = (qz.mode === 'EXAM' || qz.mode === 'CHALLENGE')
      ? GamificationEngine.calculateUniversityGrade(correct, total)
      : null;

    const saved = ProgressStore.recordSessionResult(
      state.progress,
      {
        mode: qz.mode,
        chapterId: qz.chapterId,
        attempts: qz.attempts,
        xpEarned: qz.totalXp,
        maxComboInSession: qz.maxCombo,
        examPercent: qz.mode === 'EXAM' && uniGrade ? uniGrade.percentPoints : null
      },
      DATA.questions,
      DATA.chapters,
      DATA.badges
    );
    state.progress = saved.updatedProgress;
    state.quiz = null;

    const onlineCtx = qz.onlineChallenge;
    if (onlineCtx) {
      const score = ChallengeEngine.calculateChallengeScore(correct, total, qz.maxCombo);
      const cleanTeam = ChallengeEngine.normalizeTeamName(onlineCtx.teamName);
      const entryId = ChallengeEngine.generateEntryId();
      const nowMillis = Date.now();
      const globalEntry = {
        playerName: onlineCtx.playerName,
        correctCount: correct,
        totalQuestions: total,
        score,
        gradeText: uniGrade ? uniGrade.grade : '–',
        durationSeconds: 0,
        timestampMillis: nowMillis,
        roomCode: 'GLOBAL',
        teamName: cleanTeam,
        entryId,
        gamesPlayed: 1,
        gameMode: onlineCtx.isOpenTeamChallenge ? 'TEAM_CHALLENGE' : 'ONLINE_ROOM'
      };
      const roomEntry = { ...globalEntry, roomCode: onlineCtx.roomCode };

      ProgressStore.saveLocalChallengeEntry(globalEntry);
      if (!onlineCtx.isOpenTeamChallenge) {
        ProgressStore.saveLocalChallengeEntry(roomEntry);
      }

      const localKey = onlineCtx.isOpenTeamChallenge ? 'GLOBAL' : onlineCtx.roomCode;
      const initialLocalRaw = ProgressStore.loadRawLocalEntriesForRoom(localKey);
      const tf = ChallengeEngine.TOPIC_FILTERS.find((t) => t.id === onlineCtx.topicFilter) || ChallengeEngine.TOPIC_FILTERS[0];
      state.challengeResult = {
        title: onlineCtx.isOpenTeamChallenge
          ? `Offene Team-Challenge (${tf.shortLabel})`
          : `Lernteam-Challenge (${tf.shortLabel})`,
        roomCode: onlineCtx.roomCode,
        isOpenTeamChallenge: onlineCtx.isOpenTeamChallenge,
        topicFilter: onlineCtx.topicFilter,
        myEntry: roomEntry,
        rankedEntries: ChallengeEngine.aggregatePlayerStandings(initialLocalRaw),
        rawTeamEntries: initialLocalRaw,
        syncStatus: 'LOADING',
        syncMessage: null,
        expandedTeamKey: null
      };
      window.scrollTo(0, 0);
      render();

      // Sync to shared Firebase RTDB v2!
      const globalStatus = await HighscoreServerClient.postChallengeScore(globalEntry, SERVER_URL);
      const postStatus = !onlineCtx.isOpenTeamChallenge
        ? await HighscoreServerClient.postChallengeScore(roomEntry, SERVER_URL)
        : globalStatus;
      const remote = onlineCtx.isOpenTeamChallenge
        ? await HighscoreServerClient.fetchTeamChallengeEntries(SERVER_URL)
        : await HighscoreServerClient.fetchChallengeRoom(onlineCtx.roomCode, SERVER_URL);

      if (state.challengeResult) {
        const mergedRaw = ChallengeEngine.deduplicateRawEntries([...remote.entries, ...initialLocalRaw]);
        state.challengeResult.rankedEntries = ChallengeEngine.aggregatePlayerStandings(mergedRaw);
        state.challengeResult.rawTeamEntries = mergedRaw;
        state.challengeResult.syncStatus = postStatus === 'ONLINE' ? remote.status : postStatus;
        state.challengeResult.syncMessage = remote.message;
        render();
      }
      return;
    }

    const roundScore = correct > 0
      ? ChallengeEngine.calculateChallengeScore(correct, total, qz.maxCombo)
      : 0;
    const isReg = ProgressStore.isProfileRegistered(state.profile);
    let autoSubmitted = false;
    let syncStatus = 'IDLE';
    let entryId = '';

    if (correct > 0 && roundScore > 0 && isReg) {
      const gradeForBoard = uniGrade || GamificationEngine.calculateUniversityGrade(correct, total);
      const cleanTeam = ProgressStore.profileHasTeam(state.profile)
        ? ChallengeEngine.normalizeTeamName(state.profile.teamName)
        : '';
      entryId = ChallengeEngine.generateEntryId();
      const globalEntry = {
        playerName: ProgressStore.profileFullName(state.profile),
        correctCount: correct,
        totalQuestions: total,
        score: roundScore,
        gradeText: gradeForBoard.grade,
        durationSeconds: 0,
        timestampMillis: Date.now(),
        roomCode: 'GLOBAL',
        teamName: cleanTeam,
        entryId,
        gamesPlayed: 1,
        gameMode: qz.mode
      };
      ProgressStore.saveLocalChallengeEntry(globalEntry);
      autoSubmitted = true;
      syncStatus = 'LOADING';
      HighscoreServerClient.postChallengeScore(globalEntry, SERVER_URL).then((st) => {
        if (state.result && state.result.entryId === entryId) {
          state.result.syncStatus = st;
          render();
        }
      });
    }

    state.result = {
      mode: qz.mode,
      title: qz.title,
      chapterId: qz.chapterId,
      totalQuestions: total,
      correctAnswers: correct,
      xpEarned: qz.totalXp,
      maxComboInSession: qz.maxCombo,
      hintsUsed: qz.hintsUsed,
      newlyUnlockedBadges: saved.newBadges,
      universityGrade: uniGrade,
      leveledUpCount: saved.leveledUpCount,
      newExamReadinessPercent: saved.newReadinessPercent,
      readinessDeltaPercent: saved.newReadinessPercent - saved.oldReadinessPercent,
      roundScore,
      autoSubmitted,
      syncStatus,
      entryId
    };
    window.scrollTo(0, 0);
    render();
  }

  async function shareText(title, text) {
    if (navigator.share) {
      try {
        await navigator.share({ title, text });
        return;
      } catch (_) {}
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        showToast('Einladung in Zwischenablage kopiert!');
        return;
      } catch (_) {}
    }
    openInfoModal('Einladung kopieren', `<textarea class="text-input" rows="6" readonly>${escapeHtml(text)}</textarea>`);
  }

  // --- Modals ---
  let modalDiagramId = null;
  let modalSimpleMode = true;

  function openDiagramModal(diagramId) {
    const dg = diagramById(diagramId);
    if (!dg) return;
    modalDiagramId = diagramId;
    modalSimpleMode = !!state.progress.simpleModePreferred;
    renderDiagramModal();
    document.getElementById('diagram-modal').classList.remove('hidden');
  }

  function renderDiagramModal() {
    const dg = diagramById(modalDiagramId);
    if (!dg) return;
    const dom = DATA.domains.find((d) => d.id === dg.domain);
    const sheet = document.getElementById('diagram-modal-content');
    sheet.innerHTML = `
      <div class="row-between">
        <div class="grow">
          <div class="text-xs fw-extra" style="color:var(--accent);text-transform:uppercase;">KAPITEL ${dg.chapterNumber} · ${escapeHtml(dom ? dom.shortTitle : '')}</div>
          <div style="font-size:17px;font-weight:800;">${formatHtml(dg.title)}</div>
        </div>
        <button class="btn-icon" id="close-diagram-modal" aria-label="Schließen">✕</button>
      </div>
      <div class="diagram-card" style="cursor:default;">
        <div class="diagram-canvas-box" style="padding:6px;">
          <canvas id="modal-diagram-canvas" data-diagram="${escapeHtml(dg.id)}" width="600" height="340"></canvas>
        </div>
      </div>
      <div class="seg-row">
        <button class="chip ${modalSimpleMode ? 'active orange' : ''}" data-modal-mode="simple">💡 Einfach erklärt</button>
        <button class="chip ${!modalSimpleMode ? 'active' : ''}" data-modal-mode="detail">🎓 Klausur-Detail</button>
      </div>
      ${modalSimpleMode
        ? `<div class="callout callout-orange">
             <div class="callout-label">Einfach auf den Punkt gebracht</div>
             <div>${formatHtml(dg.simpleSummary)}</div>
           </div>`
        : `<div class="callout callout-neutral"><div>${formatHtml(dg.summary)}</div></div>`
      }
      <div>
        <div class="fw-extra" style="color:var(--accent);font-size:14px;margin-bottom:6px;">Klausur-Merkwissen (WIB21-360)</div>
        <div class="col" style="gap:6px;">
          ${dg.keyFacts.map((f) => `<div class="row" style="align-items:flex-start;"><span style="color:var(--accent);font-weight:900;">•</span><div class="text-sm">${formatHtml(f)}</div></div>`).join('')}
        </div>
      </div>
    `;
    sheet.querySelector('#close-diagram-modal').onclick = closeDiagramModal;
    sheet.querySelectorAll('[data-modal-mode]').forEach((btn) => {
      btn.onclick = () => {
        modalSimpleMode = btn.getAttribute('data-modal-mode') === 'simple';
        renderDiagramModal();
      };
    });
    requestAnimationFrame(() => {
      const cv = document.getElementById('modal-diagram-canvas');
      if (cv) window.ThermoDiagrams.renderDiagram(cv, dg.id, !!state.progress.darkModeEnabled);
    });
  }

  function closeDiagramModal() {
    document.getElementById('diagram-modal').classList.add('hidden');
  }

  function openInfoModal(title, bodyHtml, footerHtml = '') {
    const modal = document.getElementById('info-modal');
    const sheet = document.getElementById('info-modal-content');
    sheet.innerHTML = `
      <div class="row-between">
        <div style="font-size:17px;font-weight:800;">${escapeHtml(title)}</div>
        <button class="btn-icon" id="close-info-modal" aria-label="Schließen">✕</button>
      </div>
      <div>${bodyHtml}</div>
      ${footerHtml ? `<div class="row" style="justify-content:flex-end;margin-top:4px;">${footerHtml}</div>` : ''}
    `;
    sheet.querySelector('#close-info-modal').onclick = closeInfoModal;
    modal.classList.remove('hidden');
  }

  function closeInfoModal() {
    document.getElementById('info-modal').classList.add('hidden');
  }

  function showIosInstallGuideModal() {
    openInfoModal(
      'Als iPhone-App installieren (Offline)',
      `<div class="col" style="gap:10px;">
        <div class="text-sm">Installiere <b>ThermoHelper</b> in 3 Sekunden direkt auf deinem iPhone Home-Bildschirm – kostenlos, ohne App Store und <b>100 % offline nutzbar</b> im Hörsaal oder Zug:</div>
        <div class="callout callout-cyan">
          <div class="callout-label">Schritt 1 · In Safari öffnen</div>
          <div class="text-sm">Öffne diese Seite in <b>Apple Safari</b> auf dem iPhone oder iPad.</div>
        </div>
        <div class="callout callout-orange">
          <div class="callout-label">Schritt 2 · Teilen-Symbol antippen</div>
          <div class="text-sm">Tippe unten in der Safari-Leiste auf das <b>Teilen-Symbol (□↑)</b>.</div>
        </div>
        <div class="callout callout-emerald">
          <div class="callout-label">Schritt 3 · „Zum Home-Bildschirm“</div>
          <div class="text-sm">Scrolle kurz nach unten, tippe auf <b>„Zum Home-Bildschirm“</b> und dann oben rechts auf <b>„Hinzufügen“</b>. Fertig!</div>
        </div>
      </div>`,
      `<button class="btn btn-primary" onclick="document.getElementById('info-modal').classList.add('hidden')">Verstanden</button>`
    );
  }

  // ==================== SCREEN RENDERERS ====================

  function renderTopBar() {
    return `
      <header class="top-bar">
        <div class="top-brand">
          <img src="./icons/icon-192.png" alt="ThermoHelper">
          <div style="min-width:0;">
            <div class="top-brand-title">ThermoHelper</div>
            <div class="top-brand-sub">WIB21-360 · htw saar</div>
          </div>
        </div>
        <div class="status-pill ${state.isOnline ? 'online' : 'offline'}" title="Verbindungsstatus">
          <span class="status-dot"></span>
          ${state.isOnline ? 'Online' : 'Offline-Modus'}
        </div>
      </header>
    `;
  }

  function renderBottomNav() {
    const tabs = [
      { id: 'home', label: 'Lernen', svg: '<path fill="currentColor" d="M12 3L1 9l11 6 9-4.91V17h2V9L12 3zm0 14.18L4.74 13.2 4 13.6V17l8 4.36L20 17v-3.4l-.74-.4L12 17.18z"/>' },
      { id: 'challenge', label: 'Challenge', svg: '<path fill="currentColor" d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z"/>' },
      { id: 'atlas', label: 'Atlas', svg: '<path fill="currentColor" d="M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM9 4h2v5l-1-.75L9 9V4zm9 16H6V4h1v9l3-2.25L13 13V4h5v16z"/>' },
      { id: 'profile', label: 'Erfolg', svg: '<path fill="currentColor" d="M16 6l2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6h-6z"/>' }
    ];
    return `
      <nav class="bottom-nav" aria-label="Hauptnavigation">
        ${tabs.map((t) => `
          <button class="nav-item ${state.currentTab === t.id ? 'active' : ''}" data-tab="${t.id}">
            <svg viewBox="0 0 24 24" aria-hidden="true">${t.svg}</svg>
            <span class="nav-label">${t.label}</span>
          </button>
        `).join('')}
      </nav>
    `;
  }

  // --- TAB 1: HOME ---
  function renderHomeScreen() {
    const p = state.progress;
    const todayKey = getTodayKey();
    const todayEpoch = getTodayEpochDay();
    const rank = GamificationEngine.rankForXp(p.totalXp || 0, DATA.ranks);
    const levelFrac = Math.round(GamificationEngine.levelProgressFraction(p.totalXp || 0, DATA.ranks) * 100);
    const readiness = SpacedRepetitionEngine.computeExamReadinessPercent(DATA.questions, p.questionMastery || {});
    const dueCount = SpacedRepetitionEngine.countDueQuestions(DATA.questions, p.questionMastery || {}, todayEpoch);
    const smartPoolSize = SpacedRepetitionEngine.selectSmartReviewQuestions(DATA.questions, p.questionMastery || {}, p.wrongQuestionIds || [], todayEpoch).length;
    const dailyDone = p.dailyCompletedDay === todayKey;

    const bestGradeStr = p.bestExamPercent >= 0
      ? `Rekord: Note ${GamificationEngine.calculateUniversityGrade(p.bestExamPercent, 100).grade} (${p.bestExamPercent}%)`
      : '15 Aufgaben · Note 1,0–5,0';

    const iosTipHtml = isIosSafariNotStandalone() ? `
      <div class="ios-install-banner">
        <div class="ios-banner-head">
          <div class="ios-banner-title">📲 Als iPhone-App auf den Home-Bildschirm</div>
          <button class="btn-icon" style="width:28px;height:28px;font-size:13px;" id="dismiss-ios-tip" aria-label="Ausblenden">✕</button>
        </div>
        <div class="ios-steps">
          <span class="ios-step-chip">1. Unten <b>Teilen (□↑)</b></span>
          <span class="ios-step-chip">2. <b>„Zum Home-Bildschirm“</b></span>
          <span class="ios-step-chip">✓ 100 % Offline</span>
        </div>
      </div>
    ` : '';

    const domainMeta = [
      { id: 'GRUNDLAGEN_STOFFE', title: '1. Grundlagen & Stoffe (K0–K2)', sub: 'SI-Einheiten, Festkörper, Flüssigkeiten, Gase & 1. Hauptsatz', emoji: '🧪', color: '#0080A4' },
      { id: 'PROZESSE_MASCHINEN', title: '2. Prozesse & Maschinen (K3–K4)', sub: '5 Zustandsänderungen, Carnot, Otto, Diesel, Seiliger, Gasturbine & Wärmepumpe', emoji: '⚙️', color: '#E87722' },
      { id: 'WAERME_ENTROPIE_DAMPF', title: '3. Wärmeübertragung, Entropie & Dampf (K5–K8)', sub: 'Leitung, Konvektion, Strahlung, 2. HS, Exergie & Clausius-Rankine', emoji: '🔥', color: '#002B49' }
    ];

    let chaptersHtml = '';
    for (const dm of domainMeta) {
      const chs = DATA.chapters.filter((c) => c.domain === dm.id);
      chaptersHtml += `
        <div class="section-header">
          <div class="section-dot" style="background:${dm.color}22;color:${dm.color};">${dm.emoji}</div>
          <div>
            <div class="section-title">${dm.title}</div>
            <div class="section-sub">${dm.sub}</div>
          </div>
        </div>
      `;
      for (const ch of chs) {
        const chProg = (p.chapterProgress || {})[ch.id] || { bestAccuracyPercent: 0, solvedQuestionIds: [], completions: 0 };
        const stars = GamificationEngine.chapterStars(chProg.bestAccuracyPercent || 0);
        const chQs = questionsForChapter(ch.id);
        const masteryPct = SpacedRepetitionEngine.computeExamReadinessPercent(chQs, p.questionMastery || {});
        chaptersHtml += `
          <div class="chapter-card">
            <div class="chapter-head">
              <div class="grow">
                <span class="chapter-num-pill" style="background:${dm.color}1F;color:${dm.color};">KAPITEL ${ch.chapterNumber} · ${escapeHtml(ch.curriculumTag)}</span>
                <div class="chapter-title">${formatHtml(ch.title)}</div>
                <div class="chapter-sub">${formatHtml(ch.subtitle)}</div>
              </div>
              <div style="text-align:right;">
                ${starsHtml(stars)}
                <div class="text-xs fw-bold" style="color:var(--text-muted);margin-top:2px;">Fit: ${masteryPct}%</div>
              </div>
            </div>
            <div class="chapter-preview-wrap" data-zoom-diagram="${escapeHtml(ch.previewDiagram)}" title="Diagramm vergrößern">
              <canvas data-diagram="${escapeHtml(ch.previewDiagram)}" width="600" height="340"></canvas>
            </div>
            <div class="chapter-actions">
              <button class="btn btn-outline-cyan" data-open-learn="${ch.id}">📖 Lernen</button>
              <button class="btn btn-primary" data-start-chapter-quiz="${ch.id}">▶ Quiz (${chQs.length})</button>
            </div>
          </div>
        `;
      }
    }

    return `
      ${iosTipHtml}

      <section class="hero-card">
        <div class="hero-row">
          <div>
            <div class="hero-eyebrow">LEVEL ${rank.level} · WIB21-360</div>
            <div class="hero-title">${escapeHtml(rank.title)}</div>
          </div>
          <span class="badge-pill" style="background:rgba(253,224,71,0.22);color:#FDE047;font-size:13px;padding:6px 11px;">
            ${p.totalXp || 0} XP
          </span>
        </div>
        <div class="col" style="gap:4px;">
          <div class="progress-track"><div class="progress-fill" style="width:${levelFrac}%;"></div></div>
          <div class="row-between text-xs" style="color:rgba(255,255,255,0.84);">
            <span>Nächster Rang: ${rank.nextLevelXp != null ? rank.nextLevelXp + ' XP' : 'Maximalrang!'}</span>
            <span>${levelFrac}%</span>
          </div>
        </div>
        <div class="hero-pills">
          <div class="hero-stat">
            <div class="hero-stat-val">${readiness}%</div>
            <div class="hero-stat-lbl">Klausur-Fit</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-val">🔥 ${p.streakDays || 0}</div>
            <div class="hero-stat-lbl">Tage-Serie</div>
          </div>
          <div class="hero-stat">
            <div class="hero-stat-val">${(p.studiedLessonIds || []).length}/${totalLessonCount()}</div>
            <div class="hero-stat-lbl">Lektionen</div>
          </div>
        </div>
      </section>

      <section class="card col" style="gap:10px;">
        <div class="row-between">
          <div class="fw-extra" style="font-size:14px;">Lern-Tiefe wählen</div>
          <span class="text-xs fw-bold" style="color:var(--accent);">Jederzeit umschaltbar</span>
        </div>
        <div class="seg-row">
          <button class="chip ${p.simpleModePreferred ? 'active orange' : ''}" data-toggle-simple="1">💡 Einfach erklärt</button>
          <button class="chip ${!p.simpleModePreferred ? 'active' : ''}" data-toggle-simple="0">🎓 Vollstoff & Formeln</button>
        </div>
      </section>

      <div class="fw-extra" style="font-size:16px;padding-top:2px;">Spielmodi & Klausur-Training</div>

      <section class="action-grid">
        <button class="action-card" id="btn-daily">
          <div class="action-card-top">
            <div class="action-icon" style="background:${dailyDone ? 'rgba(5,150,105,0.14);color:var(--emerald)' : 'rgba(232,119,34,0.15);color:var(--orange)'};">${dailyDone ? '✓' : '⚡'}</div>
            <span class="badge-pill" style="background:${dailyDone ? 'rgba(5,150,105,0.14);color:var(--emerald)' : 'rgba(232,119,34,0.15);color:var(--orange)'};">${dailyDone ? '✓ Erledigt' : '2× XP'}</span>
          </div>
          <div class="action-title">Blitz-Challenge</div>
          <div class="action-sub">${dailyDone ? 'Heute gemeistert!' : '5 Tagesaufgaben · 2× XP'}</div>
        </button>

        <button class="action-card" id="btn-exam">
          <div class="action-card-top">
            <div class="action-icon" style="background:rgba(124,58,237,0.14);color:var(--violet);">📝</div>
            <span class="badge-pill" style="background:rgba(124,58,237,0.14);color:var(--violet);">WIB21-360</span>
          </div>
          <div class="action-title">WIB-Klausur</div>
          <div class="action-sub">${escapeHtml(bestGradeStr)}</div>
        </button>

        <button class="action-card" id="btn-team-ch">
          <div class="action-card-top">
            <div class="action-icon" style="background:rgba(0,128,164,0.14);color:var(--cyan);">👥</div>
            <span class="badge-pill" style="background:rgba(0,128,164,0.14);color:var(--cyan);">Teams</span>
          </div>
          <div class="action-title">Team-Challenge</div>
          <div class="action-sub">${ProgressStore.profileHasTeam(state.profile) ? 'Team: ' + escapeHtml(state.profile.teamName) : 'Mit Team-Schlüssel beitreten'}</div>
        </button>

        <button class="action-card" id="btn-highscores">
          <div class="action-card-top">
            <div class="action-icon" style="background:rgba(217,119,6,0.15);color:var(--amber);">🏆</div>
            <span class="badge-pill" style="background:rgba(217,119,6,0.15);color:var(--amber);">Live</span>
          </div>
          <div class="action-title">Highscoreliste</div>
          <div class="action-sub">${ProgressStore.isProfileRegistered(state.profile) ? 'Konto: ' + escapeHtml(ProgressStore.profileFullName(state.profile)) : 'Vor- & Nachname anmelden'}</div>
        </button>
      </section>

      ${smartPoolSize > 0 ? `
        <button class="banner-btn banner-smart" id="btn-smart-review">
          <div class="row">
            <span style="font-size:22px;">🧠</span>
            <div>
              <div class="fw-extra" style="font-size:14.5px;">Smart-Wiederholung (Leitner)</div>
              <div class="text-xs text-muted">${dueCount > 0 ? `${dueCount} fällige Aufgaben heute · ${smartPoolSize} im Mix` : `${smartPoolSize} Aufgaben zum Festigen bereit`}</div>
            </div>
          </div>
          <span class="fw-extra" style="color:var(--accent);">Start →</span>
        </button>
      ` : ''}

      ${(p.wrongQuestionIds || []).length > 0 ? `
        <button class="banner-btn banner-mistake" id="btn-mistakes">
          <div class="row">
            <span style="font-size:22px;">🛠️</span>
            <div>
              <div class="fw-extra" style="font-size:14.5px;color:var(--coral);">Fehler-Labor (${p.wrongQuestionIds.length} offen)</div>
              <div class="text-xs text-muted">Wiederhole gezielt deine offenen Aufgaben</div>
            </div>
          </div>
          <span class="fw-extra" style="color:var(--coral);">Üben →</span>
        </button>
      ` : ''}

      ${chaptersHtml}
    `;
  }

  // --- CHAPTER LEARN SCREEN ---
  function renderChapterLearnScreen() {
    const ch = chapterById(state.learnChapterId);
    const guide = DATA.studyGuides[state.learnChapterId];
    if (!ch || !guide) return '';

    const studiedSet = new Set(state.progress.studiedLessonIds || []);
    const simpleMode = !!state.progress.simpleModePreferred;
    const allQs = questionsForChapter(ch.id);
    const basisQs = basisQuestionsForChapter(ch.id);
    const studiedCount = guide.lessons.filter((l) => studiedSet.has(l.id)).length;

    return `
      <header class="top-bar">
        <button class="btn-icon" id="learn-back" aria-label="Zurück">←</button>
        <div class="grow" style="min-width:0;">
          <div class="text-xs fw-extra" style="color:var(--accent);">KAPITEL ${ch.chapterNumber} · LERNMODUS</div>
          <div class="fw-extra" style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${formatHtml(ch.title)}</div>
        </div>
        <span class="badge-pill" style="background:rgba(5,150,105,0.16);color:var(--emerald);">${studiedCount}/${guide.lessons.length} ✓</span>
      </header>

      <main class="screen-body no-tabs">
        <section class="hero-card">
          <div class="hero-eyebrow">Worum geht's in Kapitel ${ch.chapterNumber}?</div>
          <div style="font-size:14.5px;line-height:1.5;">${formatHtml(guide.tldrSimple)}</div>
          <div style="background:rgba(255,255,255,0.14);border-radius:14px;padding:11px 12px;">
            <div class="text-xs fw-extra" style="color:#FDBA74;margin-bottom:3px;">✨ Alltags-Vergleich</div>
            <div class="text-sm" style="color:rgba(255,255,255,0.94);">${formatHtml(guide.everydayAnalogy)}</div>
          </div>
        </section>

        <div class="card" style="padding:10px;">
          <div class="seg-row">
            <button class="chip ${simpleMode ? 'active orange' : ''}" data-toggle-simple="1">💡 Einfach erklärt</button>
            <button class="chip ${!simpleMode ? 'active' : ''}" data-toggle-simple="0">🎓 Vollstoff & Formeln</button>
          </div>
        </div>

        ${guide.lessons.map((lesson, idx) => {
          const isStudied = studiedSet.has(lesson.id);
          return `
            <article class="card col" style="gap:12px;${isStudied ? 'border-color:rgba(5,150,105,0.55);' : ''}">
              <div class="row">
                <div style="width:30px;height:30px;border-radius:50%;background:${isStudied ? 'var(--emerald)' : 'var(--cyan)'};color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;">${idx + 1}</div>
                <div class="fw-extra" style="font-size:16px;">${formatHtml(lesson.title)}</div>
              </div>

              ${diagramCardHtml(lesson.diagram, true)}

              ${simpleMode ? `
                <div>${formatHtml(lesson.simpleExplanation)}</div>
                <div class="callout callout-orange">
                  <div class="callout-label">💡 Merksatz in 1 Satz</div>
                  <div class="fw-bold">${formatHtml(lesson.simpleRule)}</div>
                </div>
                ${lesson.formulas && lesson.formulas[0] ? `
                  <div class="callout callout-neutral">
                    <div class="fw-extra text-sm" style="color:var(--primary);">Wichtigste Formel: ${formatHtml(lesson.formulas[0].formula)}</div>
                    <div class="text-xs text-muted">${formatHtml(lesson.formulas[0].meaning)} [${formatHtml(lesson.formulas[0].unit)}]</div>
                  </div>
                ` : ''}
              ` : `
                <div>${formatHtml(lesson.detailedExplanation)}</div>
                ${lesson.formulas && lesson.formulas.length > 0 ? `
                  <div class="callout callout-cyan" style="gap:8px;">
                    <div class="callout-label">Formeln (WIB21-360 Formelsammlung)</div>
                    ${lesson.formulas.map((f) => `
                      <div>
                        <div class="fw-extra" style="font-size:15px;">${formatHtml(f.formula)}</div>
                        <div class="text-xs text-muted">${formatHtml(f.meaning)} [${formatHtml(f.unit)}]</div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
                <div class="callout callout-emerald">
                  <div class="callout-label">🧮 Rechenbeispiel aus der Vorlesung</div>
                  <div class="text-sm">${formatHtml(lesson.workedExample)}</div>
                </div>
                <div class="callout callout-coral">
                  <div class="callout-label">⚠️ Typische Klausur-Falle!</div>
                  <div class="text-sm">${formatHtml(lesson.examPitfall)}</div>
                </div>
              `}

              ${isStudied
                ? `<div class="callout callout-emerald" style="text-align:center;padding:9px;"><span class="fw-extra text-sm" style="color:var(--emerald);">✓ Lektion gelernt (+15 XP erhalten)</span></div>`
                : `<button class="btn btn-outline btn-full" data-mark-studied="${lesson.id}">✓ Als verstanden abhaken (+15 XP)</button>`
              }
            </article>
          `;
        }).join('')}

        <section class="callout callout-orange" style="gap:10px;padding:16px;border-radius:20px;">
          <div class="fw-extra" style="font-size:16px;">Bereit für den Wissens-Check?</div>
          <div class="text-sm text-muted">Starte locker mit dem vereinfachten Basis-Quiz oder meistere direkt alle ${allQs.length} Aufgaben inkl. Rechen- & Klausurtraining!</div>
          <button class="btn btn-outline-emerald btn-full" id="learn-basis-quiz">💡 Basis-Quiz (Vereinfacht · ${basisQs.length} Fragen)</button>
          <button class="btn btn-orange btn-full" id="learn-full-quiz">▶ Komplettes Kapitel-Quiz (${allQs.length} Aufgaben)</button>
        </section>
      </main>
    `;
  }

  // --- QUIZ SCREEN ---
  function renderQuizScreen() {
    const qz = state.quiz;
    const question = qz.questions[qz.currentIndex];
    if (!qz.shuffledOptionsCache[question.id]) {
      qz.shuffledOptionsCache[question.id] = getShuffledOptions(question, qz.seed);
    }
    const opts = qz.shuffledOptionsCache[question.id];
    const answered = qz.selectedDisplayIdx !== null;
    const isCorrect = answered && opts[qz.selectedDisplayIdx].originalIndex === question.correctIndex;
    const existingMastery = (state.progress.questionMastery || {})[question.id];
    const currentBox = qz.lastMasteryUpdate ? qz.lastMasteryUpdate.newBox : (existingMastery ? existingMastery.box : 0);
    const pct = Math.round(((qz.currentIndex + (answered ? 1 : 0)) / qz.questions.length) * 100);
    const diff = DATA.difficulties.find((d) => d.id === question.difficulty);
    const diffColors = { BASIS: 'var(--emerald)', ANWENDUNG: 'var(--cyan)', TRANSFER: 'var(--violet)' };
    const dCol = diffColors[question.difficulty] || 'var(--cyan)';
    const letters = ['A', 'B', 'C', 'D'];

    return `
      <header class="top-bar">
        <button class="btn-icon" id="quiz-close" aria-label="Abbrechen">✕</button>
        <div class="grow" style="min-width:0;">
          <div class="row-between text-xs fw-bold" style="margin-bottom:4px;">
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(qz.title)}</span>
            <span style="flex-shrink:0;color:var(--text-muted);">${qz.currentIndex + 1} / ${qz.questions.length}</span>
          </div>
          <div class="progress-track surface-track"><div class="progress-fill cyan" style="width:${pct}%;"></div></div>
        </div>
        <span class="badge-pill" style="background:rgba(217,119,6,0.16);color:var(--amber);">
          ${qz.currentCombo >= 2 ? '🔥 ' : ''}+${qz.totalXp} XP
        </span>
      </header>

      <main class="screen-body no-tabs">
        <div class="row" style="flex-wrap:wrap;gap:6px;">
          <span class="badge-pill" style="background:rgba(0,128,164,0.13);color:${dCol};">${escapeHtml(diff ? diff.shortLabel : question.difficulty)}</span>
          <span class="badge-pill" style="background:var(--surface-alt);color:var(--text-muted);">${escapeHtml(question.categoryTag)}</span>
          <span class="badge-pill" style="background:rgba(0,43,73,0.10);color:var(--primary);margin-left:auto;">${SpacedRepetitionEngine.boxLabel(currentBox)}</span>
        </div>

        <div class="row-between">
          <div class="text-xs fw-bold text-muted">${formatHtml(question.examContext)}</div>
          ${qz.currentCombo >= 2 ? `<span class="badge-pill" style="background:rgba(232,119,34,0.16);color:var(--orange);">🔥 ${qz.currentCombo}× (${GamificationEngine.comboMultiplier(qz.currentCombo)}x XP)</span>` : ''}
        </div>

        ${diagramCardHtml(question.diagram, true)}

        <div class="card" style="font-size:16px;font-weight:700;line-height:1.45;">
          ${formatHtml(question.prompt)}
        </div>

        ${!answered && !qz.showHint && qz.mode !== 'EXAM' ? `
          <button class="btn btn-outline btn-full" id="quiz-show-hint">💡 Ingenieur-Tipp anzeigen (–25 % XP-Bonus)</button>
        ` : ''}

        ${qz.showHint ? `
          <div class="callout callout-orange">
            <div class="callout-label">💡 Ingenieur-Tipp</div>
            <div class="text-sm">${formatHtml(question.hint)}</div>
          </div>
        ` : ''}

        <div class="col" style="gap:9px;">
          ${opts.map((opt, idx) => {
            let cls = '';
            if (answered) {
              if (opt.originalIndex === question.correctIndex) cls = 'opt-correct';
              else if (idx === qz.selectedDisplayIdx) cls = 'opt-wrong';
              else cls = 'opt-dim';
            }
            return `
              <button class="option-btn ${cls}" data-opt-idx="${idx}" ${answered ? 'disabled' : ''}>
                <span class="option-letter">${letters[idx] || idx + 1}</span>
                <span class="grow" style="font-weight:600;line-height:1.4;">${formatHtml(opt.text)}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${answered ? `
          <div class="callout ${isCorrect ? 'callout-emerald' : 'callout-coral'}" style="gap:8px;">
            <div class="row-between">
              <div class="callout-label" style="font-size:13px;">${isCorrect ? '✓ Richtig gelöst!' : '✗ Leider nicht ganz richtig'}</div>
              ${isCorrect ? `<span class="badge-pill" style="background:rgba(5,150,105,0.20);color:var(--emerald);">+${qz.lastEarnedXp} XP</span>` : ''}
            </div>
            <div class="callout callout-orange" style="padding:9px 11px;">
              <div class="callout-label">💡 Einfach gemerkt</div>
              <div class="text-sm fw-bold">${formatHtml(question.simpleTakeaway)}</div>
            </div>
            <div class="text-sm">${formatHtml(question.explanation)}</div>
          </div>

          <button class="btn btn-orange btn-full" id="quiz-next" style="padding:14px;font-size:15px;">
            ${qz.currentIndex + 1 < qz.questions.length ? 'Nächste Aufgabe →' : 'Ergebnis anzeigen 🏆'}
          </button>
        ` : ''}
      </main>
    `;
  }

  function renderHighscoreAuthCardHtml(opts = {}) {
    const requireTeam = !!opts.requireTeam;
    const submitLabel = opts.submitLabel || null;
    const subtitleText = opts.subtitleText || null;
    const isReg = ProgressStore.isProfileRegistered(state.profile);
    const hasTeam = ProgressStore.profileHasTeam(state.profile);
    const fullName = ProgressStore.profileFullName(state.profile);
    const showForm = state.authUi.editing || !isReg || (requireTeam && !hasTeam);

    if (!showForm) {
      return `
        <section class="card col" style="gap:10px;border-color:rgba(5,150,105,0.45);background:rgba(5,150,105,0.06);">
          <div class="row-between">
            <div class="grow">
              <div class="text-xs fw-extra" style="color:var(--emerald);">✓ ANGEMELDET FÜR HIGHSCORELISTE</div>
              <div style="font-size:16px;font-weight:800;">${escapeHtml(fullName)}</div>
            </div>
            <button class="btn-icon" id="auth-edit" title="Bearbeiten">✏️</button>
          </div>
          ${hasTeam ? `
            <div class="callout callout-orange" style="padding:9px 11px;gap:2px;">
              <div class="fw-bold text-sm">🛡️ Team: ${escapeHtml(state.profile.teamName)}</div>
              <div class="text-xs text-muted">Team-Schlüssel: <b>${escapeHtml(state.profile.teamKey)}</b></div>
            </div>
          ` : `
            <div class="text-xs text-muted">Einzelspieler (ohne Team) – Punkte zählen persönlich für dich.</div>
          `}
          <div class="chapter-actions">
            <button class="btn btn-outline" id="auth-join-team-btn">${hasTeam ? '👥 Team ändern' : '👥 Team beitreten'}</button>
            <button class="btn btn-outline-danger" id="auth-logout">Abmelden</button>
          </div>
        </section>
      `;
    }

    const effectiveMode = (requireTeam && state.authUi.teamMode === 'NONE') ? 'JOIN' : state.authUi.teamMode;
    const btnText = submitLabel || (
      effectiveMode === 'CREATE'
        ? 'Team gründen & anmelden'
        : effectiveMode === 'JOIN'
          ? 'Anmelden & Team beitreten'
          : 'Anmelden & speichern'
    );

    return `
      <section class="card col" style="gap:10px;">
        <div class="fw-extra" style="font-size:15px;">👤 Anmeldung (Vor- & Nachname Pflicht)</div>
        <div class="text-sm text-muted">
          ${escapeHtml(subtitleText || 'Melde dich mit Vor- und Nachnamen an, damit deine Punkte über alle Spiele hinweg für dich und optional für dein Team gesammelt werden.')}
        </div>

        <div class="name-grid">
          <div class="field-group">
            <label class="field-label" for="auth-first">Vorname *</label>
            <input id="auth-first" class="text-input" maxlength="24" placeholder="Vorname" value="${escapeHtml(state.authUi.firstName)}">
          </div>
          <div class="field-group">
            <label class="field-label" for="auth-last">Nachname *</label>
            <input id="auth-last" class="text-input" maxlength="24" placeholder="Nachname" value="${escapeHtml(state.authUi.lastName)}">
          </div>
        </div>

        <div class="field-label">Team-Zugehörigkeit (mit Team-Schlüssel)</div>
        <div class="chips-scroll">
          ${!requireTeam ? `<button class="chip ${effectiveMode === 'NONE' ? 'active' : ''}" data-auth-mode="NONE">Ohne Team</button>` : ''}
          <button class="chip ${effectiveMode === 'JOIN' ? 'active' : ''}" data-auth-mode="JOIN">Team beitreten</button>
          <button class="chip ${effectiveMode === 'CREATE' ? 'active orange' : ''}" data-auth-mode="CREATE">Neues Team gründen</button>
        </div>

        ${effectiveMode === 'JOIN' ? `
          ${state.registeredTeams.length > 0 ? `
            <div class="text-xs text-muted">Vorhandene Teams (Tippen zum Auswählen):</div>
            <div class="chips-scroll">
              ${state.registeredTeams.map((rt) => `
                <button class="chip ${ChallengeEngine.teamSlug(state.authUi.teamName) === rt.slug ? 'active orange' : ''}" data-auth-pick-team="${escapeHtml(rt.name)}">${escapeHtml(rt.name)}</button>
              `).join('')}
            </div>
          ` : ''}
          <div class="field-group">
            <label class="field-label" for="auth-team-name">Teamname *</label>
            <input id="auth-team-name" class="text-input" maxlength="28" placeholder="z. B. Team Carnot" value="${escapeHtml(state.authUi.teamName)}">
          </div>
          <div class="field-group">
            <label class="field-label" for="auth-team-key">Team-Schlüssel * (z. B. WIB-4821)</label>
            <input id="auth-team-key" class="text-input" maxlength="16" placeholder="Team-Schlüssel eingeben" value="${escapeHtml(state.authUi.teamKey)}" style="text-transform:uppercase;font-weight:700;">
          </div>
        ` : effectiveMode === 'CREATE' ? `
          <div class="field-group">
            <label class="field-label" for="auth-team-name">Neuer Teamname *</label>
            <input id="auth-team-name" class="text-input" maxlength="28" placeholder="z. B. Team Carnot" value="${escapeHtml(state.authUi.teamName)}">
          </div>
          <div class="field-group">
            <label class="field-label" for="auth-team-key">Team-Schlüssel festlegen * (min. 4 Zeichen)</label>
            <div class="row">
              <input id="auth-team-key" class="text-input grow" maxlength="16" placeholder="z. B. WIB-4821" value="${escapeHtml(state.authUi.teamKey)}" style="text-transform:uppercase;font-weight:700;">
              <button class="btn-icon" id="auth-roll-key" title="Schlüssel würfeln" style="font-size:18px;">🎲</button>
            </div>
          </div>
          <div class="text-xs text-muted">Gib diesen Schlüssel an deine Teammitglieder weiter – nur damit kann man deinem Team beitreten.</div>
        ` : ''}

        ${state.authUi.error ? `<div class="field-error">${escapeHtml(state.authUi.error)}</div>` : ''}

        <div class="row">
          ${(isReg && (!requireTeam || hasTeam)) ? `<button class="btn btn-outline" id="auth-cancel">Abbrechen</button>` : ''}
          <button class="btn btn-orange grow" id="auth-submit" data-require-team="${requireTeam ? '1' : '0'}" ${state.authUi.busy ? 'disabled' : ''}>
            ${state.authUi.busy ? '⟳ Prüfe…' : escapeHtml(btnText)}
          </button>
        </div>
      </section>
    `;
  }

  // --- RESULT SCREEN ---
  function renderResultScreen() {
    const r = state.result;
    const acc = r.totalQuestions > 0 ? Math.round((r.correctAnswers / r.totalQuestions) * 100) : 0;
    const grade = r.universityGrade || GamificationEngine.calculateUniversityGrade(r.correctAnswers, r.totalQuestions);
    const fullName = ProgressStore.profileFullName(state.profile);
    const hasTeam = ProgressStore.profileHasTeam(state.profile);

    return `
      <header class="top-bar">
        <div class="fw-extra" style="font-size:16px;">Auswertung</div>
        <button class="btn-icon" id="res-home-x" aria-label="Schließen">✕</button>
      </header>
      <main class="screen-body no-tabs">
        <section class="hero-card">
          <div class="hero-eyebrow">${escapeHtml(r.title)}</div>
          <div class="hero-title">${r.correctAnswers} von ${r.totalQuestions} richtig (${acc} %)</div>
          <div class="hero-pills">
            <div class="hero-stat"><div class="hero-stat-val">+${r.xpEarned}</div><div class="hero-stat-lbl">Thermo-XP</div></div>
            <div class="hero-stat"><div class="hero-stat-val">🔥 ${r.maxComboInSession}×</div><div class="hero-stat-lbl">Max-Kombo</div></div>
            <div class="hero-stat"><div class="hero-stat-val">+${r.roundScore || 0}</div><div class="hero-stat-lbl">Highscore-Pkt</div></div>
          </div>
        </section>

        ${r.mode === 'EXAM' || r.universityGrade ? `
          <div class="grade-box">
            <div class="text-xs fw-extra" style="color:var(--accent);text-transform:uppercase;">WIB21-360 Klausurnote (htw saar)</div>
            <div class="grade-big">${grade.grade}</div>
            <div class="fw-extra" style="color:${grade.passed ? 'var(--emerald)' : 'var(--coral)'};">${grade.gradeText} · ${grade.percentPoints} %</div>
            <div class="text-sm text-muted mt-4">${escapeHtml(grade.comment)}</div>
          </div>
        ` : ''}

        ${r.newlyUnlockedBadges.length > 0 ? `
          <div class="callout callout-orange">
            <div class="callout-label">🏅 Neue Medaille freigeschaltet!</div>
            ${r.newlyUnlockedBadges.map((b) => `<div class="fw-bold">${badgeIconEmoji(b.iconKey)} ${escapeHtml(b.title)} – <span class="text-sm text-muted">${escapeHtml(b.description)}</span></div>`).join('')}
          </div>
        ` : ''}

        ${r.correctAnswers > 0 && r.roundScore > 0 ? (
          r.autoSubmitted ? `
            <section class="card col" style="gap:10px;border-color:rgba(5,150,105,0.45);background:rgba(5,150,105,0.06);">
              <div class="fw-extra" style="color:var(--emerald);">✓ +${r.roundScore} Punkte auf dein Highscore-Konto gebucht!</div>
              <div class="text-sm text-muted">
                ${hasTeam
                  ? `Spieler: <b>${escapeHtml(fullName)}</b> · Zählt gleichzeitig für dich und die Gesamtsumme von <b>${escapeHtml(state.profile.teamName)}</b>!`
                  : `Spieler: <b>${escapeHtml(fullName)}</b> · Alle deine Spiele werden automatisch aufsummiert.`}
              </div>
              ${r.syncStatus === 'OFFLINE_LOCAL' ? '<div class="text-xs" style="color:var(--amber);">Offline-Hinweis: Lokal gespeichert – auf diesem Gerät sofort sichtbar.</div>' : ''}
              <button class="btn btn-outline-cyan btn-full" id="res-open-lb">🏆 Highscoreliste öffnen</button>
            </section>
          ` : `
            <div class="col" style="gap:8px;">
              <div class="callout callout-orange">
                <div class="callout-label">🏆 +${r.roundScore} Punkte sichern (Anmeldung nötig)</div>
                <div class="text-sm">Melde dich einmalig mit Vor- und Nachnamen an, damit diese Punkte dir und optional deinem Team gutgeschrieben werden.</div>
              </div>
              ${renderHighscoreAuthCardHtml({
                requireTeam: false,
                submitLabel: `Anmelden & +${r.roundScore} Pkt gutschreiben`
              })}
            </div>
          `
        ) : ''}

        <div class="chapter-actions">
          <button class="btn btn-outline" id="res-retry">↻ Nochmal</button>
          <button class="btn btn-primary" id="res-home">Fertig</button>
        </div>
      </main>
    `;
  }

  // --- PASS AND PLAY HANDOFF ---
  function renderPassAndPlayHandoff() {
    const pnp = state.passAndPlay;
    const nextPlayer = pnp.players[pnp.currentPlayerIndex];
    return `
      <header class="top-bar">
        <div class="fw-extra">Lernteam-Duell</div>
        <button class="btn-icon" id="pnp-cancel">✕</button>
      </header>
      <main class="screen-body no-tabs" style="justify-content:center;align-items:center;text-align:center;">
        <div class="card col" style="width:100%;max-width:440px;padding:26px 20px;gap:14px;align-items:center;">
          <div style="font-size:48px;">📱</div>
          <div class="text-xs fw-extra" style="color:var(--accent);text-transform:uppercase;">SPIELER ${pnp.currentPlayerIndex + 1} VON ${pnp.players.length}</div>
          <div style="font-size:24px;font-weight:900;">${escapeHtml(nextPlayer)} ist dran!</div>
          <div class="text-sm text-muted">Gib das Smartphone an <b>${escapeHtml(nextPlayer)}</b> weiter. Es warten ${pnp.questions.length} identische Thermodynamik-Aufgaben.</div>
          <button class="btn btn-orange btn-full" id="pnp-start-turn" style="padding:14px;">▶ Runde für ${escapeHtml(nextPlayer)} starten</button>
        </div>
      </main>
    `;
  }

  // --- CHALLENGE RESULT SCREEN ---
  function renderChallengeResultScreen() {
    const cr = state.challengeResult;
    const standings = (cr.isOpenTeamChallenge || cr.rawTeamEntries.length > 0)
      ? ChallengeEngine.aggregateTeamStandings(cr.rawTeamEntries)
      : [];
    const myFullName = ProgressStore.profileFullName(state.profile);
    const myTeam = ProgressStore.profileHasTeam(state.profile) ? state.profile.teamName : '';

    return `
      <header class="top-bar">
        <div class="grow">
          <div class="text-xs fw-extra" style="color:var(--orange);">CHALLENGE-ERGEBNIS</div>
          <div class="fw-extra" style="font-size:15px;">${escapeHtml(cr.title)}</div>
        </div>
        ${syncBadgeHtml(cr.syncStatus)}
      </header>
      <main class="screen-body no-tabs">
        ${cr.myEntry ? `
          <section class="hero-card hero-challenge">
            <div class="hero-eyebrow">${cr.roomCode ? `CODE: ${escapeHtml(cr.roomCode)}` : 'LERNTEAM-DUELL'}</div>
            <div class="hero-title">${escapeHtml(cr.myEntry.playerName)}${cr.myEntry.teamName ? ` · ${escapeHtml(cr.myEntry.teamName)}` : ''}</div>
            <div class="hero-pills">
              <div class="hero-stat"><div class="hero-stat-val">+${cr.myEntry.score}</div><div class="hero-stat-lbl">Runden-Punkte</div></div>
              <div class="hero-stat"><div class="hero-stat-val">${cr.myEntry.correctCount}/${cr.myEntry.totalQuestions}</div><div class="hero-stat-lbl">Richtig</div></div>
              <div class="hero-stat"><div class="hero-stat-val">${escapeHtml(cr.myEntry.gradeText)}</div><div class="hero-stat-lbl">Note</div></div>
            </div>
          </section>
        ` : ''}

        ${cr.syncMessage ? `<div class="callout callout-orange text-sm">${escapeHtml(cr.syncMessage)}</div>` : ''}

        ${(cr.isOpenTeamChallenge || standings.length > 0) ? renderTeamStandingsCardHtml(
          'Live Team-Rangliste (Gesamtsumme)',
          standings,
          cr.syncStatus,
          cr.syncMessage,
          cr.myEntry ? cr.myEntry.teamName : myTeam,
          cr.myEntry ? cr.myEntry.playerName : myFullName,
          cr.expandedTeamKey,
          'cr-team'
        ) : ''}

        ${renderLeaderboardCardHtml(
          cr.isOpenTeamChallenge ? 'Einzel-Highscores (Alle Spiele gesamt)' : (cr.roomCode ? `Rangliste Raum ${cr.roomCode}` : 'Duell-Podium'),
          cr.rankedEntries,
          cr.syncStatus,
          cr.syncMessage,
          cr.myEntry ? cr.myEntry.playerName : myFullName,
          'cr-lb',
          25,
          !!cr.roomCode
        )}

        <div class="chapter-actions">
          ${cr.roomCode ? '<button class="btn btn-outline-cyan" id="cr-share">📤 Ergebnis teilen</button>' : ''}
          <button class="btn btn-primary ${cr.roomCode ? '' : 'btn-full'}" id="cr-back">Zur Challenge-Übersicht</button>
        </div>
      </main>
    `;
  }

  // --- REUSABLE LEADERBOARD & TEAM STANDINGS CARDS ---
  function renderLeaderboardCardHtml(title, entries, status, statusMsg, highlightName, prefix, maxRows = 25, showGamesCount = true) {
    const hl = String(highlightName || '').trim().toLowerCase();
    const medals = ['🥇', '🥈', '🥉'];
    const shown = (entries || []).slice(0, maxRows);
    return `
      <section class="card col" style="gap:10px;">
        <div class="row-between">
          <div class="fw-extra" style="font-size:15px;">${escapeHtml(title)}</div>
          <div class="row">
            ${syncBadgeHtml(status)}
            <button class="btn-icon" data-refresh-board="${prefix}" aria-label="Aktualisieren" title="Aktualisieren">↻</button>
          </div>
        </div>
        ${statusMsg ? `<div class="text-xs text-muted">${escapeHtml(statusMsg)}</div>` : ''}
        ${shown.length === 0 ? `
          <div class="callout callout-neutral text-sm text-muted" style="text-align:center;">
            ${status === 'LOADING' ? 'Lade Rangliste vom Server…' : 'Noch keine Einträge vorhanden. Starte die erste Runde und sichere dir Platz 1!'}
          </div>
        ` : `
          <div class="col" style="gap:7px;">
            ${shown.map((e, idx) => {
              const isMe = hl && e.playerName.trim().toLowerCase() === hl;
              const gamesPrefix = showGamesCount
                ? ((e.gamesPlayed || 1) === 1 ? '1 Spiel · ' : `${e.gamesPlayed} Spiele · `)
                : '';
              return `
                <div class="lb-row ${isMe ? 'highlight' : ''}">
                  <div class="lb-rank">${medals[idx] || (idx + 1)}</div>
                  <div class="lb-main">
                    <div class="lb-name">${escapeHtml(e.playerName)}${e.teamName ? ` <span style="color:var(--orange);font-size:12px;">· ${escapeHtml(e.teamName)}</span>` : ''}</div>
                    <div class="lb-meta">${gamesPrefix}${e.correctCount}/${e.totalQuestions} richtig (${ChallengeEngine.entryAccuracyPercent(e)}%)</div>
                  </div>
                  <div class="lb-score">
                    <div class="lb-pts">${e.score} Pkt.</div>
                    <div class="lb-grade">Note ${escapeHtml(e.gradeText)}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  }

  function renderTeamStandingsCardHtml(title, standings, status, statusMsg, highlightTeam, highlightPlayer, expandedKey, prefix) {
    const hlSlug = highlightTeam ? ChallengeEngine.teamSlug(highlightTeam) : '';
    const medals = ['🥇', '🥈', '🥉'];
    return `
      <section class="card col" style="gap:10px;">
        <div class="row-between">
          <div class="fw-extra" style="font-size:15px;">${escapeHtml(title)}</div>
          <div class="row">
            ${syncBadgeHtml(status)}
            <button class="btn-icon" data-refresh-board="${prefix}" aria-label="Aktualisieren">↻</button>
          </div>
        </div>
        ${statusMsg ? `<div class="text-xs text-muted">${escapeHtml(statusMsg)}</div>` : ''}
        ${standings.length === 0 ? `
          <div class="callout callout-neutral text-sm text-muted" style="text-align:center;">
            ${status === 'LOADING' ? 'Lade Team-Rangliste…' : 'Noch keine Team-Ergebnisse. Melde dich an, tritt einem Team mit Team-Schlüssel bei und punkte als Erster!'}
          </div>
        ` : `
          <div class="col" style="gap:8px;">
            ${standings.map((st, idx) => {
              const key = ChallengeEngine.teamSlug(st.teamName) || st.teamName.toLowerCase();
              const isMyTeam = hlSlug && key === hlSlug;
              const isOpen = expandedKey === key;
              const gamesText = (st.totalGamesPlayed || 0) === 1 ? '1 Spiel' : `${st.totalGamesPlayed || 0} Spiele`;
              return `
                <div class="col" style="gap:4px;">
                  <div class="lb-row ${isMyTeam ? 'highlight' : ''}" style="cursor:pointer;" data-toggle-team-expand="${prefix}:${escapeHtml(key)}">
                    <div class="lb-rank">${medals[idx] || (idx + 1)}</div>
                    <div class="lb-main">
                      <div class="lb-name">${escapeHtml(st.teamName)}</div>
                      <div class="lb-meta">${st.memberCount} ${st.memberCount === 1 ? 'Mitglied' : 'Mitglieder'} · ${gamesText} · ${st.averageAccuracyPercent}% richtig · Top: ${escapeHtml(st.bestMemberName)}</div>
                    </div>
                    <div class="lb-score">
                      <div class="lb-pts">${st.totalScore} Pkt.</div>
                      <div class="lb-grade">Gesamt ${isOpen ? '▲' : '▼'}</div>
                    </div>
                  </div>
                  ${isOpen ? `
                    <div style="padding-left:14px;" class="col">
                      ${st.members.map((m, mi) => `
                        <div class="row-between text-xs" style="padding:5px 10px;background:var(--surface-alt);border-radius:10px;">
                          <span class="fw-bold">${mi + 1}. ${escapeHtml(m.playerName)}</span>
                          <span>${(m.gamesPlayed || 1) === 1 ? '1 Spiel' : `${m.gamesPlayed} Spiele`} · ${m.correctCount}/${m.totalQuestions} · <b>${m.score} Pkt.</b></span>
                        </div>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;
  }

  // --- TAB 2: CHALLENGE ---
  function renderTopicAndCountSelectorHtml() {
    return `
      <div class="col" style="gap:8px;">
        <div class="field-label">Themenbereich</div>
        <div class="chips-scroll">
          ${ChallengeEngine.TOPIC_FILTERS.map((tf) => `
            <button class="chip ${state.selectedTopic === tf.id ? 'active' : ''}" data-sel-topic="${tf.id}">${escapeHtml(tf.shortLabel)}</button>
          `).join('')}
        </div>
        <div class="field-label">Aufgabenanzahl</div>
        <div class="chips-scroll">
          ${[6, 9, 12, 15].map((cnt) => `
            <button class="chip ${state.selectedQuestionCount === cnt ? 'active' : ''}" data-sel-count="${cnt}">${cnt} Fragen</button>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderChallengeScreen() {
    const subTabs = [
      { id: 'TEAM_CHALLENGE', label: 'Team-Challenge' },
      { id: 'GLOBAL_BOARD', label: 'Highscoreliste' },
      { id: 'ONLINE_ROOM', label: 'Raum-Code' },
      { id: 'PASS_AND_PLAY', label: '1-Handy-Duell' }
    ];

    const isReg = ProgressStore.isProfileRegistered(state.profile);
    const hasTeam = ProgressStore.profileHasTeam(state.profile);
    const fullName = ProgressStore.profileFullName(state.profile);
    const cleanTeam = hasTeam ? ChallengeEngine.normalizeTeamName(state.profile.teamName) : '';
    const cleanCode = ChallengeEngine.normalizeRoomCode(state.roomCodeInput);
    const recentRooms = ProgressStore.loadRecentRoomCodes();
    const teamStandings = ChallengeEngine.aggregateTeamStandings(state.teamBoard.entries);

    let bodyHtml = '';

    if (state.challengeSubTab === 'TEAM_CHALLENGE') {
      const readyForTeam = isReg && hasTeam;
      bodyHtml = `
        ${renderHighscoreAuthCardHtml({
          requireTeam: true,
          subtitleText: 'Melde dich mit Vor- und Nachnamen an und tritt einem Team mit Team-Schlüssel bei (oder gründe dein eigenes Team).'
        })}

        <section class="card col" style="gap:11px;">
          <div class="fw-extra" style="font-size:15.5px;">👥 Offene Team-Challenge für alle Teilnehmer</div>
          <div class="text-sm text-muted">Jeder Spieler sammelt Punkte für sich selbst UND gleichzeitig für die Gesamtsumme seines Teams. Alle Spiele zählen zusammen – ohne Zeitdruck!</div>

          ${renderTopicAndCountSelectorHtml()}

          <button class="btn btn-orange btn-full" id="btn-start-team-ch" style="padding:13px;" ${readyForTeam ? '' : 'disabled'}>
            ${readyForTeam ? `▶ Für ${escapeHtml(cleanTeam)} punkten!` : 'Zuerst oben anmelden & Team wählen'}
          </button>
          <div class="chapter-actions">
            <button class="btn btn-outline" id="btn-share-team">📤 Team einladen</button>
            <button class="btn btn-outline" id="btn-goto-global">🏆 Highscores</button>
          </div>
        </section>

        ${renderTeamStandingsCardHtml(
          'Live Team-Rangliste (Gesamtsumme)',
          teamStandings,
          state.teamBoard.status,
          state.teamBoard.message,
          cleanTeam,
          fullName,
          state.expandedTeamKey,
          'team'
        )}
      `;
    } else if (state.challengeSubTab === 'GLOBAL_BOARD') {
      bodyHtml = `
        ${renderHighscoreAuthCardHtml({ requireTeam: false })}

        <div class="callout callout-cyan" style="flex-direction:row;align-items:center;justify-content:space-between;gap:10px;">
          <div class="grow">
            <div class="fw-extra" style="color:var(--accent);">Jedes Spiel zählt!</div>
            <div class="text-xs text-muted">Alle Punkte aus Kapitel-Quiz, Klausur, Blitz- & Team-Challenge werden automatisch aufsummiert – ohne Zeitfaktor!</div>
          </div>
          <button class="btn btn-primary" id="btn-global-play">Spielen</button>
        </div>

        ${renderLeaderboardCardHtml(
          'Globale Highscoreliste (htw saar · WIB21-360)',
          state.globalBoard.entries,
          state.globalBoard.status,
          state.globalBoard.message,
          fullName,
          'global',
          25,
          true
        )}
      `;
    } else if (state.challengeSubTab === 'ONLINE_ROOM') {
      bodyHtml = `
        ${renderHighscoreAuthCardHtml({ requireTeam: false })}

        <section class="card col" style="gap:11px;">
          <div class="fw-extra">🎲 Privaten Challenge-Raum erstellen oder beitreten</div>
          <div class="text-sm text-muted">Alle Spieler (Android & iPhone!) mit demselben Code erhalten exakt dieselben Thermodynamik-Aufgaben – ohne Zeitdruck!</div>

          <div class="row">
            <input id="ch-room-code" class="text-input grow" maxlength="14" value="${escapeHtml(state.roomCodeInput)}" placeholder="z. B. THERM-482" style="text-transform:uppercase;font-weight:800;letter-spacing:0.05em;">
            <button class="btn-icon" id="btn-roll-code" title="Neuen Code würfeln" style="font-size:18px;">🎲</button>
          </div>

          ${recentRooms.length > 0 ? `
            <div class="chips-scroll" style="align-items:center;">
              <span class="text-xs text-muted">Zuletzt:</span>
              ${recentRooms.map((rc) => `<button class="chip ${state.roomCodeInput === rc ? 'active' : ''}" data-recent-room="${escapeHtml(rc)}">${escapeHtml(rc)}</button>`).join('')}
            </div>
          ` : ''}

          ${renderTopicAndCountSelectorHtml()}

          <button class="btn btn-primary btn-full" id="btn-start-room-ch" style="padding:13px;" ${isReg ? '' : 'disabled'}>
            ${isReg ? `▶ Raum-Challenge starten (${escapeHtml(cleanCode || 'NEU')})` : 'Zuerst oben mit Vor- & Nachnamen anmelden'}
          </button>
          <div class="chapter-actions">
            <button class="btn btn-outline" id="btn-share-room">📤 Code teilen</button>
            <button class="btn btn-outline" id="btn-load-room">↻ Rangliste laden</button>
          </div>
        </section>

        ${(state.roomBoard.status !== 'IDLE' || state.roomBoard.entries.length > 0)
          ? renderLeaderboardCardHtml(`Rangliste Raum ${cleanCode}`, state.roomBoard.entries, state.roomBoard.status, state.roomBoard.message, fullName, 'room', 25, true)
          : ''
        }
      `;
    } else {
      bodyHtml = `
        <section class="card col" style="gap:11px;">
          <div class="fw-extra">📱 Lernteam-Duell auf einem Smartphone (2–6 Spieler)</div>
          <div class="text-sm text-muted">Perfekt fürs Lernteam-Coaching oder die Vorlesungspause – komplett offline nutzbar!</div>

          <div class="col" style="gap:8px;">
            ${state.localPlayers.map((pl, idx) => `
              <div class="row">
                <input class="text-input grow" data-pnp-player="${idx}" maxlength="36" value="${escapeHtml(pl)}" placeholder="Spieler ${idx + 1}">
                ${state.localPlayers.length > 2 ? `<button class="btn-icon" data-pnp-remove="${idx}" style="color:var(--coral);">✕</button>` : ''}
              </div>
            `).join('')}
          </div>

          ${state.localPlayers.length < 6 ? `
            <button class="btn btn-outline btn-full" id="btn-pnp-add">+ Weiteren Kommilitonen hinzufügen (${state.localPlayers.length}/6)</button>
          ` : ''}

          ${renderTopicAndCountSelectorHtml()}

          <button class="btn btn-orange btn-full" id="btn-pnp-start" style="padding:13px;">▶ Lernteam-Duell starten (${state.localPlayers.length} Spieler)</button>
        </section>
      `;
    }

    return `
      <section class="hero-card hero-challenge">
        <div class="hero-row">
          <div class="hero-title">🏆 Team-Challenge & Highscores</div>
        </div>
        <div class="hero-sub">Alle Punkte aus jedem Spiel werden über alle Runden hinweg für dich persönlich UND für dein Team (per Team-Schlüssel geschützt) aufsummiert – ohne Zeitdruck!</div>
      </section>

      <div class="chips-scroll">
        ${subTabs.map((t) => `<button class="chip ${state.challengeSubTab === t.id ? 'active' : ''}" data-ch-subtab="${t.id}">${t.label}</button>`).join('')}
      </div>

      ${bodyHtml}
    `;
  }

  // --- TAB 3: ATLAS ---
  function renderAtlasScreen() {
    const q = state.atlasSearch.trim().toLowerCase();
    const gCnt = DATA.diagrams.filter((d) => d.domain === 'GRUNDLAGEN_STOFFE').length;
    const pCnt = DATA.diagrams.filter((d) => d.domain === 'PROZESSE_MASCHINEN').length;
    const wCnt = DATA.diagrams.filter((d) => d.domain === 'WAERME_ENTROPIE_DAMPF').length;
    const filters = [
      { id: 'ALL', label: `Alle Grafiken (${DATA.diagrams.length})` },
      { id: 'GRUNDLAGEN', label: `K0–K2 (${gCnt})` },
      { id: 'PROZESSE', label: `K3–K4 (${pCnt})` },
      { id: 'WAERME_DAMPF', label: `K5–K8 (${wCnt})` },
      { id: 'SPICKZETTEL', label: 'Einfach-Spickzettel' },
      { id: 'FORMELSAMMLUNG', label: `Formelsammlung (${DATA.formelsammlung.length})` }
    ];

    const simpleMode = !!state.progress.simpleModePreferred;
    let contentHtml = '';

    if (state.atlasFilter === 'SPICKZETTEL') {
      const chs = DATA.chapters.filter((ch) => {
        if (!q) return true;
        const g = DATA.studyGuides[ch.id];
        return (ch.title + ' ' + (g ? g.tldrSimple + ' ' + g.lessons.map((l) => l.simpleRule).join(' ') : '')).toLowerCase().includes(q);
      });
      contentHtml = `
        <div class="fw-extra" style="font-size:15.5px;">Thermodynamik einfach erklärt – Kompakt-Spickzettel (K0–K8)</div>
        ${chs.map((ch) => {
          const g = DATA.studyGuides[ch.id];
          if (!g) return '';
          return `
            <article class="card col" style="gap:9px;">
              <div class="text-xs fw-extra" style="color:var(--accent);">KAPITEL ${ch.chapterNumber} · ${formatHtml(ch.title)}</div>
              <div class="text-sm">${formatHtml(g.tldrSimple)}</div>
              <div class="callout callout-orange" style="gap:5px;">
                <div class="callout-label">Goldene Merksätze</div>
                ${g.lessons.map((l) => `<div class="text-sm fw-bold">• ${formatHtml(l.simpleRule)}</div>`).join('')}
              </div>
            </article>
          `;
        }).join('')}
      `;
    } else if (state.atlasFilter === 'FORMELSAMMLUNG') {
      const matching = DATA.formelsammlung.filter((f) => {
        if (!q) return true;
        return (`k${f.chapterNumber} kapitel ${f.chapterNumber} ${f.formula} ${f.meaning} ${f.unit}`).toLowerCase().includes(q);
      });
      const byChapter = new Map();
      for (const f of matching) {
        if (!byChapter.has(f.chapterNumber)) byChapter.set(f.chapterNumber, []);
        byChapter.get(f.chapterNumber).push(f);
      }
      const chNums = Array.from(byChapter.keys()).sort((a, b) => a - b);
      contentHtml = `
        <div class="fw-extra" style="font-size:15.5px;">Offizielle Formelsammlung (htw saar · WIB21-360)</div>
        ${chNums.length === 0 ? '<div class="card text-sm text-muted">Keine passenden Formeln gefunden.</div>' : ''}
        ${chNums.map((num) => {
          const ch = DATA.chapters.find((c) => c.chapterNumber === num);
          const list = byChapter.get(num);
          return `
            <div class="fw-extra" style="color:var(--accent);font-size:14px;padding-top:4px;">Kapitel ${num} · ${escapeHtml(ch ? ch.title : '')}</div>
            ${list.map((entry) => `
              <div class="formula-card">
                <div class="formula-top">
                  <div class="formula-meaning">${formatHtml(entry.meaning)}</div>
                  <span class="formula-unit">${formatHtml(entry.unit)}</span>
                </div>
                <div class="formula-expr">${formatHtml(entry.formula)}</div>
              </div>
            `).join('')}
          `;
        }).join('')}
      `;
    } else {
      let list = DATA.diagrams;
      if (state.atlasFilter === 'GRUNDLAGEN') list = list.filter((d) => d.domain === 'GRUNDLAGEN_STOFFE');
      else if (state.atlasFilter === 'PROZESSE') list = list.filter((d) => d.domain === 'PROZESSE_MASCHINEN');
      else if (state.atlasFilter === 'WAERME_DAMPF') list = list.filter((d) => d.domain === 'WAERME_ENTROPIE_DAMPF');
      if (q) {
        list = list.filter((d) => (`k${d.chapterNumber} ${d.title} ${d.subtitle} ${d.simpleSummary} ${d.summary}`).toLowerCase().includes(q));
      }
      contentHtml = `
        <div class="seg-row">
          <button class="chip ${simpleMode ? 'active orange' : ''}" data-toggle-simple="1">💡 Einfach erklärt</button>
          <button class="chip ${!simpleMode ? 'active' : ''}" data-toggle-simple="0">🎓 Klausur-Detail</button>
        </div>
        ${list.length === 0 ? '<div class="card text-sm text-muted">Keine passenden Grafiken gefunden.</div>' : ''}
        ${list.map((dg) => `
          <div class="col" style="gap:6px;">
            ${diagramCardHtml(dg.id, true)}
            <div class="text-sm text-muted" style="padding:0 4px;">
              ${simpleMode ? '💡 ' + formatHtml(dg.simpleSummary) : formatHtml(dg.summary)}
            </div>
          </div>
        `).join('')}
      `;
    }

    return `
      <div>
        <div style="font-size:21px;font-weight:900;">Grafik-Atlas & Formelsammlung</div>
        <div class="text-sm text-muted">Alle ${DATA.diagrams.length} Thermodynamik-Grafiken (zoombar), Einfach-Spickzettel & die offizielle WIB21-360 Formelsammlung.</div>
      </div>

      <input id="atlas-search" class="text-input" type="search" placeholder="🔍 Suchen (z. B. Carnot, LMTD, Mollier, Entropie)…" value="${escapeHtml(state.atlasSearch)}">

      <div class="chips-scroll">
        ${filters.map((f) => `<button class="chip ${state.atlasFilter === f.id ? 'active' : ''}" data-atlas-filter="${f.id}">${f.label}</button>`).join('')}
      </div>

      ${contentHtml}
    `;
  }

  // --- TAB 4: PROFILE / ERFOLG ---
  function renderProfileScreen() {
    const p = state.progress;
    const rank = GamificationEngine.rankForXp(p.totalXp || 0, DATA.ranks);
    const levelFrac = Math.round(GamificationEngine.levelProgressFraction(p.totalXp || 0, DATA.ranks) * 100);
    const accuracy = p.totalAnswered > 0 ? Math.round((p.totalCorrect / p.totalAnswered) * 100) : 0;
    const analytics = SpacedRepetitionEngine.buildAnalytics(DATA.questions, DATA.chapters, DATA.domains, DATA.difficulties, p, getTodayEpochDay());
    const bestGrade = p.bestExamPercent >= 0 ? GamificationEngine.calculateUniversityGrade(p.bestExamPercent, 100).grade : '–';
    const unlockedSet = new Set(p.unlockedBadgeIds || []);
    const totalQs = Math.max(1, DATA.questions.length);

    const boxMeta = [
      { b: 0, lbl: 'Neu', col: '#94A3B8' },
      { b: 1, lbl: 'Stufe 1', col: '#E87722' },
      { b: 2, lbl: 'Stufe 2', col: '#D97706' },
      { b: 3, lbl: 'Stufe 3', col: '#0080A4' },
      { b: 4, lbl: 'Meister', col: '#059669' }
    ];

    return `
      <div style="font-size:21px;font-weight:900;">Lernerfolg & Ingenieur-Profil</div>

      ${renderHighscoreAuthCardHtml({ requireTeam: false })}

      <section class="card col" style="gap:10px;">
        <div class="row-between">
          <div>
            <div class="text-xs fw-extra" style="color:var(--accent);">KLAUSUR-BEREITSCHAFT (WIB21-360)</div>
            <div style="font-size:26px;font-weight:900;color:var(--primary);">${analytics.examReadinessPercent} %</div>
          </div>
          ${analytics.trendDeltaPercent != null ? `
            <span class="badge-pill" style="background:${analytics.trendDeltaPercent >= 0 ? 'rgba(5,150,105,0.14);color:var(--emerald)' : 'rgba(220,38,38,0.13);color:var(--coral)'};">
              ${analytics.trendDeltaPercent >= 0 ? '↗ +' : '↘ '}${analytics.trendDeltaPercent}% Trend
            </span>
          ` : ''}
        </div>
        <div class="progress-track surface-track"><div class="progress-fill cyan" style="width:${analytics.examReadinessPercent}%;"></div></div>
        <div class="callout callout-cyan text-sm">${escapeHtml(analytics.recommendationText)}</div>
        <div class="chapter-actions">
          <button class="btn btn-outline-cyan" id="prof-smart-review">🧠 Smart-Review (${analytics.dueReviewCount})</button>
          ${analytics.weakestChapter ? `<button class="btn btn-primary" data-open-learn="${analytics.weakestChapter.id}">📖 K${analytics.weakestChapter.chapterNumber} üben</button>` : ''}
        </div>
      </section>

      <section class="card col" style="gap:8px;">
        <div class="fw-extra">5-Stufen-Leitner-Verteilung (${DATA.questions.length} Aufgaben)</div>
        <div class="leitner-bars">
          ${boxMeta.map((bm) => {
            const cnt = analytics.boxCounts[bm.b] || 0;
            const hPct = Math.max(8, Math.round((cnt / totalQs) * 100));
            return `
              <div class="leitner-col">
                <div class="leitner-cnt">${cnt}</div>
                <div class="leitner-bar" style="height:${hPct}%;background:${bm.col};"></div>
                <div class="leitner-lbl">${bm.lbl}</div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section class="card col" style="gap:10px;">
        <div class="fw-extra">Stärken & Themenbereiche</div>
        ${analytics.domainStats.map((ds) => `
          <div class="col" style="gap:4px;">
            <div class="row-between text-sm">
              <span class="fw-bold">${escapeHtml(ds.domain.title)}</span>
              <span class="fw-extra" style="color:var(--accent);">${ds.masteryPercent}% Fit</span>
            </div>
            <div class="progress-track surface-track"><div class="progress-fill cyan" style="width:${ds.masteryPercent}%;"></div></div>
          </div>
        `).join('')}
      </section>

      <section class="card col" style="gap:10px;">
        <div class="row-between">
          <div>
            <div class="text-xs fw-extra" style="color:var(--accent);">AKTUELLER RANG</div>
            <div class="fw-extra" style="font-size:16px;">Level ${rank.level} · ${escapeHtml(rank.title)}</div>
          </div>
          <span class="badge-pill" style="background:rgba(217,119,6,0.16);color:var(--amber);font-size:13px;">${p.totalXp || 0} XP</span>
        </div>
        <div class="progress-track surface-track"><div class="progress-fill navy" style="width:${levelFrac}%;"></div></div>
        <div class="hero-pills">
          <div style="text-align:center;"><div class="fw-extra" style="color:var(--emerald);font-size:17px;">${accuracy} %</div><div class="text-xs text-muted">Trefferquote</div></div>
          <div style="text-align:center;"><div class="fw-extra" style="color:var(--accent);font-size:17px;">${(p.studiedLessonIds || []).length}/${totalLessonCount()}</div><div class="text-xs text-muted">Lektionen</div></div>
          <div style="text-align:center;"><div class="fw-extra" style="color:var(--violet);font-size:17px;">${bestGrade}</div><div class="text-xs text-muted">Beste Note</div></div>
        </div>
      </section>

      <div class="fw-extra" style="font-size:16px;">Thermodynamik-Medaillen (${unlockedSet.size} / ${DATA.badges.length})</div>
      <section class="badges-grid">
        ${DATA.badges.map((b) => {
          const ok = unlockedSet.has(b.id);
          return `
            <div class="badge-card ${ok ? 'unlocked' : 'locked'}">
              <div class="row-between">
                <span style="font-size:22px;">${ok ? badgeIconEmoji(b.iconKey) : '🔒'}</span>
                ${ok ? '<span class="text-xs fw-extra" style="color:var(--emerald);">Freigeschaltet</span>' : ''}
              </div>
              <div class="fw-extra text-sm">${escapeHtml(b.title)}</div>
              <div class="text-xs text-muted">${escapeHtml(b.description)}</div>
            </div>
          `;
        }).join('')}
      </section>

      <div class="fw-extra" style="font-size:16px;padding-top:4px;">Einstellungen & iPhone-App</div>
      <section class="card" style="padding:4px 15px;">
        <div class="setting-row">
          <div>
            <div class="fw-bold">💡 Modus „Einfach erklärt“</div>
            <div class="text-xs text-muted">Zeigt zuerst Alltags-Analogien & vereinfachte Erklärungen</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="set-simple" ${p.simpleModePreferred ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
        <div class="setting-row">
          <div>
            <div class="fw-bold">🌙 Nacht-Modus (Dark Mode)</div>
            <div class="text-xs text-muted">Angenehm fürs Lernen am Abend vor der Klausur</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="set-dark" ${p.darkModeEnabled ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>
        <div class="setting-row">
          <div>
            <div class="fw-bold">📲 iPhone Home-Bildschirm & Offline</div>
            <div class="text-xs text-muted">${state.swReady ? 'Offline-Cache aktiv · App funktioniert ohne Netz!' : 'Anleitung zum Hinzufügen als iPhone-App'}</div>
          </div>
          <button class="btn btn-outline-cyan" id="btn-ios-guide" style="padding:7px 11px;font-size:12.5px;">Anleitung</button>
        </div>
      </section>

      <button class="btn btn-outline-danger btn-full" id="btn-reset-progress">🗑️ Lernfortschritt zurücksetzen</button>

      <div class="text-xs text-muted" style="text-align:center;padding:6px 0 12px;">
        ThermoHelper v${escapeHtml(DATA.meta.version)} · ${escapeHtml(DATA.meta.courseTitle)} (${escapeHtml(DATA.meta.moduleCode)})<br>
        ${escapeHtml(DATA.meta.institution)} · ${escapeHtml(DATA.meta.lecturer)}
      </div>
    `;
  }

  // ==================== MASTER RENDER & EVENT BINDING ====================
  function render() {
    if (!DATA) return;
    applyTheme();
    const root = document.getElementById('app');

    if (state.passAndPlay && state.passAndPlay.awaitingHandoff) {
      root.innerHTML = renderPassAndPlayHandoff();
    } else if (state.quiz) {
      root.innerHTML = renderQuizScreen();
    } else if (state.learnChapterId) {
      root.innerHTML = renderChapterLearnScreen();
    } else if (state.challengeResult) {
      root.innerHTML = renderChallengeResultScreen();
    } else if (state.result) {
      root.innerHTML = renderResultScreen();
    } else {
      let tabContent = '';
      if (state.currentTab === 'home') tabContent = renderHomeScreen();
      else if (state.currentTab === 'challenge') tabContent = renderChallengeScreen();
      else if (state.currentTab === 'atlas') tabContent = renderAtlasScreen();
      else tabContent = renderProfileScreen();

      root.innerHTML = `
        ${renderTopBar()}
        <main class="screen-body">${tabContent}</main>
        ${renderBottomNav()}
      `;
    }

    bindEvents(root);
    requestAnimationFrame(() => {
      window.ThermoDiagrams.renderAllVisibleCanvases(root, !!state.progress.darkModeEnabled);
    });
  }

  function bindEvents(root) {
    // Bottom Tabs
    root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.onclick = () => {
        const nextTab = btn.getAttribute('data-tab');
        state.currentTab = nextTab;
        window.scrollTo(0, 0);
        render();
        if (nextTab === 'challenge') {
          loadRegisteredTeams();
          if (state.challengeSubTab === 'TEAM_CHALLENGE' && state.teamBoard.status === 'IDLE') loadTeamChallengeBoard(true);
          if (state.challengeSubTab === 'GLOBAL_BOARD' && state.globalBoard.status === 'IDLE') loadGlobalLeaderboard(true);
        } else if (nextTab === 'profile') {
          loadRegisteredTeams();
        }
      };
    });

    // Diagram Zoom triggers
    root.querySelectorAll('[data-zoom-diagram]').forEach((el) => {
      el.onclick = () => openDiagramModal(el.getAttribute('data-zoom-diagram'));
    });

    // Simple Mode Toggle
    root.querySelectorAll('[data-toggle-simple]').forEach((btn) => {
      btn.onclick = () => {
        state.progress.simpleModePreferred = btn.getAttribute('data-toggle-simple') === '1';
        ProgressStore.saveProgress(state.progress);
        render();
      };
    });

    // iOS tip dismiss
    const dismissTip = root.querySelector('#dismiss-ios-tip');
    if (dismissTip) {
      dismissTip.onclick = () => { ProgressStore.dismissIosTip(); render(); };
    }

    // Home actions
    const btnDaily = root.querySelector('#btn-daily');
    if (btnDaily) {
      btnDaily.onclick = () => launchQuiz(
        'DAILY',
        'Tägliche Blitz-Challenge',
        null,
        GamificationEngine.selectDailyChallengeQuestions(DATA.questions, getTodayKey(), 5)
      );
    }
    const btnExam = root.querySelector('#btn-exam');
    if (btnExam) {
      btnExam.onclick = () => launchQuiz(
        'EXAM',
        'Klausur-Simulator (WIB21-360)',
        null,
        GamificationEngine.selectExamQuestions(DATA.questions, 15)
      );
    }
    const btnTeamCh = root.querySelector('#btn-team-ch');
    if (btnTeamCh) {
      btnTeamCh.onclick = () => {
        state.challengeSubTab = 'TEAM_CHALLENGE';
        state.currentTab = 'challenge';
        window.scrollTo(0, 0);
        render();
        if (state.teamBoard.status === 'IDLE') loadTeamChallengeBoard(true);
      };
    }
    const btnHighscores = root.querySelector('#btn-highscores');
    if (btnHighscores) {
      btnHighscores.onclick = () => {
        state.challengeSubTab = 'GLOBAL_BOARD';
        state.currentTab = 'challenge';
        window.scrollTo(0, 0);
        render();
        if (state.globalBoard.status === 'IDLE') loadGlobalLeaderboard(true);
      };
    }
    const btnSmart = root.querySelector('#btn-smart-review');
    if (btnSmart) btnSmart.onclick = startSmartReview;
    const btnMistakes = root.querySelector('#btn-mistakes');
    if (btnMistakes) {
      btnMistakes.onclick = () => {
        const wrongSet = new Set(state.progress.wrongQuestionIds || []);
        const qs = DATA.questions.filter((q) => wrongSet.has(q.id));
        launchQuiz('MISTAKES', 'Fehler-Labor', null, qs);
      };
    }

    // Chapter open learn / quiz
    root.querySelectorAll('[data-open-learn]').forEach((btn) => {
      btn.onclick = () => {
        state.learnChapterId = btn.getAttribute('data-open-learn');
        window.scrollTo(0, 0);
        render();
      };
    });
    root.querySelectorAll('[data-start-chapter-quiz]').forEach((btn) => {
      btn.onclick = () => startChapterQuiz(btn.getAttribute('data-start-chapter-quiz'), false);
    });

    // Learn screen events
    const learnBack = root.querySelector('#learn-back');
    if (learnBack) learnBack.onclick = () => { state.learnChapterId = null; window.scrollTo(0, 0); render(); };
    root.querySelectorAll('[data-mark-studied]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.getAttribute('data-mark-studied');
        state.progress = ProgressStore.markLessonStudied(state.progress, id, DATA.chapters, DATA.badges);
        showToast('+15 Thermo-XP erhalten!');
        render();
      };
    });
    const learnBasis = root.querySelector('#learn-basis-quiz');
    if (learnBasis) learnBasis.onclick = () => startChapterQuiz(state.learnChapterId, true);
    const learnFull = root.querySelector('#learn-full-quiz');
    if (learnFull) learnFull.onclick = () => startChapterQuiz(state.learnChapterId, false);

    // Quiz events
    const quizClose = root.querySelector('#quiz-close');
    if (quizClose) {
      quizClose.onclick = () => {
        state.quiz = null;
        if (state.passAndPlay) state.passAndPlay = null;
        render();
      };
    }
    const showHintBtn = root.querySelector('#quiz-show-hint');
    if (showHintBtn) {
      showHintBtn.onclick = () => {
        state.quiz.showHint = true;
        state.quiz.hintsUsed += 1;
        render();
      };
    }
    root.querySelectorAll('[data-opt-idx]').forEach((btn) => {
      btn.onclick = () => handleAnswerSelection(Number(btn.getAttribute('data-opt-idx')));
    });
    const quizNext = root.querySelector('#quiz-next');
    if (quizNext) {
      quizNext.onclick = () => {
        if (state.quiz.currentIndex + 1 < state.quiz.questions.length) {
          state.quiz.currentIndex += 1;
          state.quiz.selectedDisplayIdx = null;
          state.quiz.showHint = false;
          state.quiz.lastEarnedXp = 0;
          state.quiz.lastMasteryUpdate = null;
          window.scrollTo(0, 0);
          render();
        } else {
          finishCurrentQuiz();
        }
      };
    }

    // Pass and Play handoff
    const pnpCancel = root.querySelector('#pnp-cancel');
    if (pnpCancel) pnpCancel.onclick = () => { state.passAndPlay = null; render(); };
    const pnpStartTurn = root.querySelector('#pnp-start-turn');
    if (pnpStartTurn) {
      pnpStartTurn.onclick = () => {
        const pnp = state.passAndPlay;
        pnp.awaitingHandoff = false;
        pnp.currentTurnStartedAtMillis = Date.now();
        const activeName = pnp.players[pnp.currentPlayerIndex];
        launchQuiz(
          'CHALLENGE',
          `Duell · ${activeName}`,
          null,
          pnp.questions,
          null,
          true,
          pnp.currentPlayerIndex * 997 + 1337
        );
      };
    }

    // Result Screen events
    const resHomeX = root.querySelector('#res-home-x');
    const resHome = root.querySelector('#res-home');
    if (resHomeX) resHomeX.onclick = () => { state.result = null; render(); };
    if (resHome) resHome.onclick = () => { state.result = null; render(); };
    const resRetry = root.querySelector('#res-retry');
    if (resRetry) {
      resRetry.onclick = () => {
        const prev = state.lastQuizConfig;
        state.result = null;
        if (!prev) { render(); return; }
        let qs = prev.questions;
        if (prev.mode === 'EXAM') qs = GamificationEngine.selectExamQuestions(DATA.questions, 15);
        else if (prev.mode === 'MISTAKES') {
          const w = new Set(state.progress.wrongQuestionIds || []);
          qs = DATA.questions.filter((q) => w.has(q.id));
        } else if (prev.mode === 'SMART_REVIEW') {
          qs = SpacedRepetitionEngine.selectSmartReviewQuestions(DATA.questions, state.progress.questionMastery || {}, state.progress.wrongQuestionIds || [], getTodayEpochDay());
        }
        if (qs.length > 0) launchQuiz(prev.mode, prev.title, prev.chapterId, qs);
        else render();
      };
    }
    // Auth / Team Card events (shared across Challenge, Result & Profile)
    const authFirst = root.querySelector('#auth-first');
    if (authFirst) {
      authFirst.oninput = () => {
        state.authUi.firstName = authFirst.value.slice(0, 24);
        state.authUi.error = null;
      };
    }
    const authLast = root.querySelector('#auth-last');
    if (authLast) {
      authLast.oninput = () => {
        state.authUi.lastName = authLast.value.slice(0, 24);
        state.authUi.error = null;
      };
    }
    root.querySelectorAll('[data-auth-mode]').forEach((btn) => {
      btn.onclick = () => {
        const mode = btn.getAttribute('data-auth-mode');
        state.authUi.teamMode = mode;
        if (mode === 'CREATE' && !state.authUi.teamKey) {
          state.authUi.teamKey = ChallengeEngine.generateTeamKey();
        }
        state.authUi.error = null;
        render();
      };
    });
    root.querySelectorAll('[data-auth-pick-team]').forEach((btn) => {
      btn.onclick = () => {
        state.authUi.teamName = btn.getAttribute('data-auth-pick-team');
        state.authUi.error = null;
        render();
      };
    });
    const authTeamName = root.querySelector('#auth-team-name');
    if (authTeamName) {
      authTeamName.oninput = () => {
        state.authUi.teamName = authTeamName.value.slice(0, 28);
        state.authUi.error = null;
      };
    }
    const authTeamKey = root.querySelector('#auth-team-key');
    if (authTeamKey) {
      authTeamKey.oninput = () => {
        state.authUi.teamKey = ChallengeEngine.normalizeTeamKey(authTeamKey.value);
        authTeamKey.value = state.authUi.teamKey;
        state.authUi.error = null;
      };
    }
    const authRollKey = root.querySelector('#auth-roll-key');
    if (authRollKey) {
      authRollKey.onclick = () => {
        state.authUi.teamKey = ChallengeEngine.generateTeamKey();
        state.authUi.error = null;
        render();
      };
    }
    const authEdit = root.querySelector('#auth-edit');
    if (authEdit) {
      authEdit.onclick = () => {
        syncAuthUiFromProfile(true);
        loadRegisteredTeams();
        render();
      };
    }
    const authJoinTeamBtn = root.querySelector('#auth-join-team-btn');
    if (authJoinTeamBtn) {
      authJoinTeamBtn.onclick = () => {
        syncAuthUiFromProfile(true, 'JOIN');
        loadRegisteredTeams();
        render();
      };
    }
    const authLogout = root.querySelector('#auth-logout');
    if (authLogout) {
      authLogout.onclick = () => {
        state.profile = ProgressStore.clearHighscoreProfile();
        syncAuthUiFromProfile(true, 'NONE');
        showToast('Abgemeldet.');
        render();
      };
    }
    const authCancel = root.querySelector('#auth-cancel');
    if (authCancel) {
      authCancel.onclick = () => {
        syncAuthUiFromProfile(false);
        render();
      };
    }
    const authSubmit = root.querySelector('#auth-submit');
    if (authSubmit) {
      authSubmit.onclick = async () => {
        const requireTeam = authSubmit.getAttribute('data-require-team') === '1';
        const effectiveMode = (requireTeam && state.authUi.teamMode === 'NONE') ? 'JOIN' : state.authUi.teamMode;
        const cleanFirst = ChallengeEngine.normalizeNamePart(state.authUi.firstName);
        const cleanLast = ChallengeEngine.normalizeNamePart(state.authUi.lastName);
        if (!ChallengeEngine.isValidFullName(cleanFirst, cleanLast)) {
          state.authUi.error = 'Bitte gib deinen vollständigen Vornamen und Nachnamen ein (je mindestens 2 Buchstaben).';
          render();
          return;
        }

        let nextProfile = null;
        if (effectiveMode === 'NONE') {
          nextProfile = { firstName: cleanFirst, lastName: cleanLast, teamName: '', teamKey: '' };
        } else {
          const cleanTeam = ChallengeEngine.normalizeTeamName(state.authUi.teamName);
          const cleanKey = ChallengeEngine.normalizeTeamKey(state.authUi.teamKey);
          const slug = ChallengeEngine.teamSlug(cleanTeam);
          if (cleanTeam.length < 2 || !slug) {
            state.authUi.error = 'Bitte gib einen gültigen Teamnamen ein.';
            render();
            return;
          }
          if (!ChallengeEngine.isValidTeamKey(cleanKey)) {
            state.authUi.error = 'Der Team-Schlüssel muss mindestens 4 Zeichen (Buchstaben/Ziffern) lang sein.';
            render();
            return;
          }

          state.authUi.busy = true;
          state.authUi.error = null;
          render();

          const fullName = ChallengeEngine.buildFullName(cleanFirst, cleanLast);
          const authRes = effectiveMode === 'CREATE'
            ? await HighscoreServerClient.createTeam(cleanTeam, cleanKey, fullName, SERVER_URL)
            : await HighscoreServerClient.verifyAndJoinTeam(cleanTeam, cleanKey, SERVER_URL);
          state.authUi.busy = false;

          if (authRes.status === 'SUCCESS' && authRes.team) {
            ProgressStore.saveVerifiedTeam(authRes.team);
            if (!state.registeredTeams.some((t) => t.slug === authRes.team.slug)) {
              state.registeredTeams = [...state.registeredTeams, authRes.team]
                .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
            }
            nextProfile = { firstName: cleanFirst, lastName: cleanLast, teamName: authRes.team.name, teamKey: cleanKey };
          } else if (authRes.status === 'INVALID_KEY') {
            state.authUi.error = `Falscher Team-Schlüssel für „${cleanTeam}“! Bitte überprüfe den Schlüssel.`;
            render();
            return;
          } else if (authRes.status === 'NOT_FOUND') {
            state.authUi.error = `Team „${cleanTeam}“ wurde noch nicht gegründet. Wähle „Neues Team gründen“, um es mit deinem Schlüssel anzulegen.`;
            render();
            return;
          } else if (authRes.status === 'ALREADY_EXISTS') {
            state.authUi.error = `Ein Team mit dem Namen „${(authRes.team && authRes.team.name) || cleanTeam}“ existiert bereits. Wähle „Team beitreten“ und gib den passenden Schlüssel ein.`;
            render();
            return;
          } else if (authRes.status === 'OFFLINE') {
            const cached = effectiveMode === 'JOIN' ? ProgressStore.loadVerifiedTeam(slug) : null;
            if (cached && ChallengeEngine.hashTeamKey(slug, cleanKey) === cached.keyHash) {
              nextProfile = { firstName: cleanFirst, lastName: cleanLast, teamName: cached.name, teamKey: cleanKey };
            } else {
              state.authUi.error = 'Keine Verbindung zum Server – zum Gründen oder erstmaligen Beitreten eines Teams wird Internet benötigt.';
              render();
              return;
            }
          } else {
            state.authUi.error = 'Bitte prüfe Teamname und Team-Schlüssel (Server nicht erreichbar).';
            render();
            return;
          }
        }

        state.profile = ProgressStore.saveHighscoreProfile(nextProfile);
        syncAuthUiFromProfile(false);

        // If triggered from ResultScreen to claim points of the just-finished game:
        if (state.result && !state.result.autoSubmitted && state.result.correctAnswers > 0 && state.result.roundScore > 0) {
          const r = state.result;
          const grade = r.universityGrade || GamificationEngine.calculateUniversityGrade(r.correctAnswers, r.totalQuestions);
          const cleanTeam = ProgressStore.profileHasTeam(state.profile)
            ? ChallengeEngine.normalizeTeamName(state.profile.teamName)
            : '';
          const entryId = ChallengeEngine.generateEntryId();
          const globalEntry = {
            playerName: ProgressStore.profileFullName(state.profile),
            correctCount: r.correctAnswers,
            totalQuestions: r.totalQuestions,
            score: r.roundScore,
            gradeText: grade.grade,
            durationSeconds: 0,
            timestampMillis: Date.now(),
            roomCode: 'GLOBAL',
            teamName: cleanTeam,
            entryId,
            gamesPlayed: 1,
            gameMode: r.mode
          };
          ProgressStore.saveLocalChallengeEntry(globalEntry);
          r.autoSubmitted = true;
          r.entryId = entryId;
          r.syncStatus = 'LOADING';
          render();
          const st = await HighscoreServerClient.postChallengeScore(globalEntry, SERVER_URL);
          if (state.result && state.result.entryId === entryId) {
            state.result.syncStatus = st;
            render();
          }
          showToast(st === 'ONLINE' ? `+${r.roundScore} Punkte online gutgeschrieben! 🏆` : `+${r.roundScore} Punkte lokal gespeichert!`);
        } else {
          showToast('Anmeldung gespeichert!');
          render();
        }
      };
    }

    const resOpenLb = root.querySelector('#res-open-lb');
    if (resOpenLb) {
      resOpenLb.onclick = () => {
        state.result = null;
        state.challengeSubTab = 'GLOBAL_BOARD';
        state.currentTab = 'challenge';
        render();
        loadGlobalLeaderboard(true);
      };
    }

    // Challenge Result Screen events
    const crBack = root.querySelector('#cr-back');
    if (crBack) {
      crBack.onclick = () => {
        const wasTeam = state.challengeResult && state.challengeResult.isOpenTeamChallenge;
        state.challengeResult = null;
        state.challengeSubTab = wasTeam ? 'TEAM_CHALLENGE' : 'GLOBAL_BOARD';
        state.currentTab = 'challenge';
        render();
        if (wasTeam) loadTeamChallengeBoard(true);
        else loadGlobalLeaderboard(true);
      };
    }
    const crShare = root.querySelector('#cr-share');
    if (crShare) {
      crShare.onclick = () => {
        const cr = state.challengeResult;
        const e = cr.myEntry;
        const txt = ChallengeEngine.buildShareInviteText(
          cr.roomCode || ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE,
          cr.topicFilter,
          e ? e.totalQuestions : 9,
          e ? e.playerName : (ProgressStore.profileFullName(state.profile) || 'Dein Lernteam-Buddy'),
          e ? e.teamName : (ProgressStore.profileHasTeam(state.profile) ? state.profile.teamName : ''),
          e ? e.correctCount : null,
          e ? e.totalQuestions : null,
          ProgressStore.profileHasTeam(state.profile) ? state.profile.teamKey : ''
        );
        shareText('ThermoHelper Challenge-Ergebnis', txt);
      };
    }

    // Challenge Tab events
    root.querySelectorAll('[data-ch-subtab]').forEach((btn) => {
      btn.onclick = () => {
        state.challengeSubTab = btn.getAttribute('data-ch-subtab');
        render();
        loadRegisteredTeams();
        if (state.challengeSubTab === 'TEAM_CHALLENGE' && state.teamBoard.status === 'IDLE') loadTeamChallengeBoard(true);
        if (state.challengeSubTab === 'GLOBAL_BOARD' && state.globalBoard.status === 'IDLE') loadGlobalLeaderboard(true);
      };
    });
    const chRoom = root.querySelector('#ch-room-code');
    if (chRoom) {
      chRoom.oninput = () => {
        state.roomCodeInput = ChallengeEngine.normalizeRoomCode(chRoom.value);
        chRoom.value = state.roomCodeInput;
        const startBtn = root.querySelector('#btn-start-room-ch');
        if (startBtn) startBtn.textContent = `▶ Raum-Challenge starten (${state.roomCodeInput || 'NEU'})`;
      };
    }
    const rollCode = root.querySelector('#btn-roll-code');
    if (rollCode) rollCode.onclick = () => { state.roomCodeInput = ChallengeEngine.generateRoomCode(); render(); };
    root.querySelectorAll('[data-recent-room]').forEach((btn) => {
      btn.onclick = () => {
        state.roomCodeInput = btn.getAttribute('data-recent-room');
        loadRoomLeaderboard(state.roomCodeInput);
      };
    });
    root.querySelectorAll('[data-sel-topic]').forEach((btn) => {
      btn.onclick = () => { state.selectedTopic = btn.getAttribute('data-sel-topic'); render(); };
    });
    root.querySelectorAll('[data-sel-count]').forEach((btn) => {
      btn.onclick = () => { state.selectedQuestionCount = Number(btn.getAttribute('data-sel-count')); render(); };
    });

    const btnStartTeam = root.querySelector('#btn-start-team-ch');
    if (btnStartTeam) btnStartTeam.onclick = startOpenTeamChallenge;
    const btnShareTeam = root.querySelector('#btn-share-team');
    if (btnShareTeam) {
      btnShareTeam.onclick = () => {
        const txt = ChallengeEngine.buildShareInviteText(
          ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE,
          state.selectedTopic,
          state.selectedQuestionCount,
          ProgressStore.profileFullName(state.profile) || 'Dein Lernteam-Buddy',
          ProgressStore.profileHasTeam(state.profile) ? state.profile.teamName : '',
          null,
          null,
          ProgressStore.profileHasTeam(state.profile) ? state.profile.teamKey : ''
        );
        shareText('ThermoHelper Team-Challenge', txt);
      };
    }
    const btnGotoGlobal = root.querySelector('#btn-goto-global');
    if (btnGotoGlobal) {
      btnGotoGlobal.onclick = () => { state.challengeSubTab = 'GLOBAL_BOARD'; render(); loadGlobalLeaderboard(true); };
    }
    const btnGlobalPlay = root.querySelector('#btn-global-play');
    if (btnGlobalPlay) {
      btnGlobalPlay.onclick = () => { state.challengeSubTab = 'TEAM_CHALLENGE'; render(); };
    }
    const btnStartRoom = root.querySelector('#btn-start-room-ch');
    if (btnStartRoom) btnStartRoom.onclick = startOnlineRoomChallenge;
    const btnShareRoom = root.querySelector('#btn-share-room');
    if (btnShareRoom) {
      btnShareRoom.onclick = () => {
        const code = ChallengeEngine.normalizeRoomCode(state.roomCodeInput) || 'THERM-100';
        const txt = ChallengeEngine.buildShareInviteText(
          code,
          state.selectedTopic,
          state.selectedQuestionCount,
          ProgressStore.profileFullName(state.profile) || 'Dein Lernteam-Buddy',
          ProgressStore.profileHasTeam(state.profile) ? state.profile.teamName : ''
        );
        shareText(`ThermoHelper Raum ${code}`, txt);
      };
    }
    const btnLoadRoom = root.querySelector('#btn-load-room');
    if (btnLoadRoom) btnLoadRoom.onclick = () => loadRoomLeaderboard(state.roomCodeInput);

    // Refresh boards
    root.querySelectorAll('[data-refresh-board]').forEach((btn) => {
      btn.onclick = async () => {
        const which = btn.getAttribute('data-refresh-board');
        if (which === 'team') loadTeamChallengeBoard(false);
        else if (which === 'global') loadGlobalLeaderboard(false);
        else if (which === 'room') loadRoomLeaderboard(state.roomCodeInput);
        else if ((which === 'cr-team' || which === 'cr-lb') && state.challengeResult && state.challengeResult.roomCode) {
          const cr = state.challengeResult;
          cr.syncStatus = 'LOADING';
          render();
          const localKey = cr.isOpenTeamChallenge ? 'GLOBAL' : cr.roomCode;
          const local = ProgressStore.loadRawLocalEntriesForRoom(localKey);
          const remote = cr.isOpenTeamChallenge
            ? await HighscoreServerClient.fetchTeamChallengeEntries(SERVER_URL)
            : await HighscoreServerClient.fetchChallengeRoom(cr.roomCode, SERVER_URL);
          const merged = ChallengeEngine.deduplicateRawEntries([...remote.entries, ...local]);
          cr.rankedEntries = ChallengeEngine.aggregatePlayerStandings(merged);
          cr.rawTeamEntries = merged;
          cr.syncStatus = remote.status;
          cr.syncMessage = remote.message;
          render();
        }
      };
    });

    // Team expand
    root.querySelectorAll('[data-toggle-team-expand]').forEach((el) => {
      el.onclick = () => {
        const val = el.getAttribute('data-toggle-team-expand');
        const sep = val.indexOf(':');
        const prefix = val.slice(0, sep);
        const key = val.slice(sep + 1);
        if (prefix === 'cr-team' && state.challengeResult) {
          state.challengeResult.expandedTeamKey = state.challengeResult.expandedTeamKey === key ? null : key;
        } else {
          state.expandedTeamKey = state.expandedTeamKey === key ? null : key;
        }
        render();
      };
    });

    // Pass and Play setup
    root.querySelectorAll('[data-pnp-player]').forEach((inp) => {
      inp.oninput = () => {
        const idx = Number(inp.getAttribute('data-pnp-player'));
        state.localPlayers[idx] = inp.value.slice(0, 36);
      };
    });
    root.querySelectorAll('[data-pnp-remove]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.getAttribute('data-pnp-remove'));
        if (state.localPlayers.length > 2) {
          state.localPlayers.splice(idx, 1);
          render();
        }
      };
    });
    const pnpAdd = root.querySelector('#btn-pnp-add');
    if (pnpAdd) {
      pnpAdd.onclick = () => {
        if (state.localPlayers.length < 6) {
          state.localPlayers.push(`Spieler ${state.localPlayers.length + 1}`);
          render();
        }
      };
    }
    const pnpStart = root.querySelector('#btn-pnp-start');
    if (pnpStart) pnpStart.onclick = startPassAndPlay;

    // Atlas events
    root.querySelectorAll('[data-atlas-filter]').forEach((btn) => {
      btn.onclick = () => { state.atlasFilter = btn.getAttribute('data-atlas-filter'); render(); };
    });
    const atlasSearch = root.querySelector('#atlas-search');
    if (atlasSearch) {
      atlasSearch.oninput = () => {
        const pos = atlasSearch.selectionStart;
        const oldScroll = root.querySelector('.chips-scroll') ? root.querySelector('.chips-scroll').scrollLeft : 0;
        state.atlasSearch = atlasSearch.value;
        render();
        const fresh = document.getElementById('atlas-search');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(pos, pos); }
        const freshChips = document.querySelector('.chips-scroll');
        if (freshChips) freshChips.scrollLeft = oldScroll;
      };
    }

    // Profile events
    const profSmart = root.querySelector('#prof-smart-review');
    if (profSmart) profSmart.onclick = startSmartReview;
    const setSimple = root.querySelector('#set-simple');
    if (setSimple) {
      setSimple.onchange = () => {
        state.progress.simpleModePreferred = setSimple.checked;
        ProgressStore.saveProgress(state.progress);
        render();
      };
    }
    const setDark = root.querySelector('#set-dark');
    if (setDark) {
      setDark.onchange = () => {
        state.progress.darkModeEnabled = setDark.checked;
        ProgressStore.saveProgress(state.progress);
        render();
      };
    }
    const btnIosGuide = root.querySelector('#btn-ios-guide');
    if (btnIosGuide) btnIosGuide.onclick = showIosInstallGuideModal;
    const btnReset = root.querySelector('#btn-reset-progress');
    if (btnReset) {
      btnReset.onclick = () => {
        openInfoModal(
          'Fortschritt zurücksetzen?',
          '<div class="text-sm">Alle lokalen XP, Leitner-Stufen, Medaillen und abgehakten Lektionen werden auf 0 zurückgesetzt. Online-Highscores auf dem Server bleiben erhalten.</div>',
          `<button class="btn btn-outline" id="cancel-reset">Abbrechen</button>
           <button class="btn btn-outline-danger" id="confirm-reset">Zurücksetzen</button>`
        );
        document.getElementById('cancel-reset').onclick = closeInfoModal;
        document.getElementById('confirm-reset').onclick = () => {
          state.progress = ProgressStore.resetProgress();
          closeInfoModal();
          showToast('Lernfortschritt wurde zurückgesetzt.');
          render();
        };
      };
    }
  }

  // --- Bootstrap ---
  async function init() {
    applyTheme();

    // Modal backdrop close handlers
    document.getElementById('diagram-modal').addEventListener('click', (e) => {
      if (e.target.id === 'diagram-modal') closeDiagramModal();
    });
    document.getElementById('info-modal').addEventListener('click', (e) => {
      if (e.target.id === 'info-modal') closeInfoModal();
    });

    // Online / Offline listeners
    window.addEventListener('online', () => { state.isOnline = true; render(); });
    window.addEventListener('offline', () => { state.isOnline = false; render(); });

    // Responsive canvas re-render on orientation / resize
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        window.ThermoDiagrams.renderAllVisibleCanvases(document, !!state.progress.darkModeEnabled);
      }, 140);
    });

    // Register Offline Service Worker
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js')
        .then(() => { state.swReady = true; })
        .catch(() => {});
    }

    // Load exported curriculum JSON
    try {
      const res = await fetch('./data/thermo_data.json');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      DATA = await res.json();
      if (DATA.meta && DATA.meta.highscoreBaseUrl) {
        SERVER_URL = DATA.meta.highscoreBaseUrl;
      }

      // Optional URL deep links (?room=THERM-482 or ?tab=challenge)
      const params = new URLSearchParams(location.search);
      const roomParam = params.get('room');
      const tabParam = params.get('tab');
      if (roomParam) {
        state.roomCodeInput = ChallengeEngine.normalizeRoomCode(roomParam);
        state.challengeSubTab = 'ONLINE_ROOM';
        state.currentTab = 'challenge';
        render();
        loadRegisteredTeams();
        loadRoomLeaderboard(state.roomCodeInput);
      } else if (tabParam && ['home', 'challenge', 'atlas', 'profile'].includes(tabParam)) {
        state.currentTab = tabParam;
        render();
        if (tabParam === 'challenge') {
          loadRegisteredTeams();
          loadTeamChallengeBoard(true);
        } else if (tabParam === 'profile') {
          loadRegisteredTeams();
        }
      } else {
        render();
      }
    } catch (err) {
      const app = document.getElementById('app');
      app.innerHTML = `
        <div class="splash-loader">
          <div style="font-size:40px;">⚠️</div>
          <div class="splash-title">Daten konnten nicht geladen werden</div>
          <div class="splash-sub">${escapeHtml(err.message)}<br>Bitte starte die App über HTTPS oder einen lokalen Webserver.</div>
        </div>
      `;
    }
  }

  init();
})();
