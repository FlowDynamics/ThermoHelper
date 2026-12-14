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
    AntiCheatEngine,
    HighscoreServerClient,
    ProgressStore
  } = window.ThermoEngines;

  let DATA = null;
  let SERVER_URL = HighscoreServerClient.DEFAULT_BASE_URL;

  const initialAccount = ProgressStore.loadUserAccount();

  const state = {
    progress: ProgressStore.loadProgress(),
    account: initialAccount,
    registeredTeams: [],
    showSuperAdmin: false,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    swReady: false,

    currentTab: 'home',
    learnChapterId: null,
    quiz: null,
    lastQuizConfig: null,
    result: null,
    passAndPlay: null,
    challengeResult: null,

    // Account Auth / Edit / Reset UI state
    authUi: {
      mode: 'LOGIN', // LOGIN | REGISTER | FORGOT
      editingProfile: false,
      loginInput: initialAccount.username || '',
      loginPassword: '',
      firstName: initialAccount.firstName || '',
      lastName: initialAccount.lastName || '',
      email: initialAccount.email || '',
      matriculationNumber: initialAccount.matriculationNumber || '',
      password: '',
      avatarBase64: initialAccount.avatarBase64 || '',
      teamMode: ProgressStore.accountHasTeam(initialAccount) ? 'JOIN' : 'NONE',
      teamName: initialAccount.teamName || '',
      teamKey: initialAccount.teamKey || '',
      resetLoginInput: '',
      resetEmail: '',
      resetCode: '',
      resetNewPassword: '',
      resetStep: 'REQUEST', // REQUEST | CODE
      regHumanVerified: false,
      busy: false,
      error: null,
      info: null,
      loadedTeams: false
    },

    // Super-User Admin Console state (Frank.Rueckert)
    adminUi: {
      users: [],
      loading: false,
      search: '',
      webhookUrl: '',
      webhookSavedMsg: '',
      scoreInputs: {},
      passInputs: {},
      generatedCodes: {},
      error: null
    },

    // Challenge tab state
    challengeSubTab: 'TEAM_CHALLENGE',
    roomCodeInput: ChallengeEngine.generateRoomCode(),
    selectedTopic: 'ALL',
    selectedQuestionCount: 9,
    expandedTeamKey: null,
    localPlayers: [ProgressStore.accountFullName(initialAccount) || 'Spieler 1', 'Spieler 2'],
    allUsers: [],
    allUsersStatus: 'IDLE',
    duelSearch: '',
    selectedOpponentKey: '',
    useManualOpponent: false,
    manualOpponentName: '',
    teamBoard: { entries: [], standings: [], status: 'IDLE', message: null },
    globalBoard: { entries: [], status: 'IDLE', message: null },
    roomBoard: { entries: [], status: 'IDLE', message: null },

    // Atlas tab state
    atlasFilter: 'ALL',
    atlasSearch: ''
  };

  function syncAuthUiFromAccount(editingOverride = null, teamModeOverride = null) {
    const acc = state.account;
    const isReg = ProgressStore.isAccountRegistered(acc);
    const hasTeam = ProgressStore.accountHasTeam(acc);
    state.authUi.firstName = acc.firstName || '';
    state.authUi.lastName = acc.lastName || '';
    state.authUi.email = acc.email || '';
    state.authUi.matriculationNumber = acc.matriculationNumber || '';
    state.authUi.avatarBase64 = acc.avatarBase64 || '';
    state.authUi.teamName = acc.teamName || '';
    state.authUi.teamKey = acc.teamKey || '';
    state.authUi.teamMode = teamModeOverride || (hasTeam ? 'JOIN' : 'NONE');
    if (editingOverride !== null) state.authUi.editingProfile = editingOverride;
    if (!isReg) state.authUi.editingProfile = false;
    state.authUi.regHumanVerified = false;
    state.authUi.error = null;
    state.authUi.info = null;
    state.authUi.busy = false;
  }

  function setSavedAccount(nextAccount) {
    state.account = ProgressStore.saveUserAccount(nextAccount);
    const fullName = ProgressStore.accountFullName(state.account);
    if (fullName && state.localPlayers && state.localPlayers.length > 0 && state.localPlayers[0] === 'Spieler 1') {
      state.localPlayers[0] = fullName;
    }
    syncAuthUiFromAccount(false);
  }

  function renderAvatarHtml(name, avatarBase64, sizeClass = 'user-avatar-sm') {
    const cleanB64 = String(avatarBase64 || '').trim();
    if (cleanB64.startsWith('data:image')) {
      return `<div class="user-avatar ${sizeClass}"><img src="${cleanB64}" alt=""></div>`;
    }
    const parts = String(name || '').trim().split(/[\s.]+/).filter(Boolean);
    const initials = parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : (parts[0] ? parts[0].slice(0, 2).toUpperCase() : '?');
    return `<div class="user-avatar ${sizeClass}">${escapeHtml(initials)}</div>`;
  }

  function compressAvatarFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) { reject(new Error('Keine Datei')); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Ungültiges Bildformat'));
        img.onload = () => {
          const size = 128;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          const minSide = Math.min(img.width, img.height);
          const sx = Math.max(0, Math.floor((img.width - minSide) / 2));
          const sy = Math.max(0, Math.floor((img.height - minSide) / 2));
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function loadAdminData(silent = false) {
    state.adminUi.loading = true;
    state.adminUi.error = null;
    if (!silent) render();
    const [usersRes, webhook] = await Promise.all([
      HighscoreServerClient.fetchAllUsers(SERVER_URL),
      HighscoreServerClient.fetchResetWebhookUrl(SERVER_URL)
    ]);
    state.adminUi.loading = false;
    state.adminUi.webhookUrl = webhook || '';
    if (usersRes.status === 'ONLINE') {
      state.adminUi.users = usersRes.users.slice().sort((a, b) => {
        const aPending = (a.resetRequestedAt > 0 && a.resetCodeExpiresAt > Date.now()) ? 1 : 0;
        const bPending = (b.resetRequestedAt > 0 && b.resetCodeExpiresAt > Date.now()) ? 1 : 0;
        if (bPending !== aPending) return bPending - aPending;
        return (b.totalScore || 0) - (a.totalScore || 0);
      });
    } else {
      state.adminUi.error = 'Nutzer konnten nicht vom Server geladen werden.';
    }
    render();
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
  function sortUsersList(users) {
    return (users || []).slice().sort((a, b) => {
      if ((b.totalScore || 0) !== (a.totalScore || 0)) return (b.totalScore || 0) - (a.totalScore || 0);
      return ProgressStore.accountFullName(a).toLowerCase().localeCompare(ProgressStore.accountFullName(b).toLowerCase());
    });
  }

  async function loadAllUsersForDuel(silent = false) {
    state.allUsersStatus = 'LOADING';
    if (!silent) render();
    const usersRes = await HighscoreServerClient.fetchAllUsers(SERVER_URL);
    if (usersRes.status === 'ONLINE') {
      state.allUsers = sortUsersList(usersRes.users);
    }
    state.allUsersStatus = usersRes.status;
    render();
  }

  async function loadTeamChallengeBoard(silent = false) {
    state.teamBoard.status = 'LOADING';
    if (!silent) render();
    const usersRes = await HighscoreServerClient.fetchAllUsers(SERVER_URL);
    if (usersRes.status === 'ONLINE') {
      state.allUsers = sortUsersList(usersRes.users);
      state.allUsersStatus = 'ONLINE';
      state.teamBoard = {
        entries: ChallengeEngine.buildLeaderboardFromUsers(usersRes.users),
        standings: ChallengeEngine.buildTeamStandingsFromUsers(usersRes.users),
        status: 'ONLINE',
        message: null
      };
      render();
      return;
    }
    const local = ProgressStore.loadRawLocalEntriesForRoom('GLOBAL');
    const remote = await HighscoreServerClient.fetchTeamChallengeEntries(SERVER_URL);
    const combined = ChallengeEngine.deduplicateRawEntries([...remote.entries, ...local]);
    state.teamBoard = {
      entries: combined,
      standings: ChallengeEngine.aggregateTeamStandings(combined),
      status: remote.status,
      message: remote.message
    };
    render();
  }

  async function loadGlobalLeaderboard(silent = false) {
    state.globalBoard.status = 'LOADING';
    if (!silent) render();
    const usersRes = await HighscoreServerClient.fetchAllUsers(SERVER_URL);
    if (usersRes.status === 'ONLINE') {
      state.allUsers = sortUsersList(usersRes.users);
      state.allUsersStatus = 'ONLINE';
      state.globalBoard = {
        entries: ChallengeEngine.buildLeaderboardFromUsers(usersRes.users),
        status: 'ONLINE',
        message: null
      };
      render();
      return;
    }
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
      questionShownAtMillis: Date.now(),
      speedTracker: AntiCheatEngine.createSpeedTracker(),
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
    if (!ProgressStore.isAccountRegistered(state.account) || !ProgressStore.accountHasTeam(state.account)) {
      showToast('Bitte zuerst mit deinem Account anmelden und einem Team mit Team-Schlüssel beitreten.');
      return;
    }
    const cleanPlayer = ProgressStore.accountFullName(state.account);
    const cleanTeam = ChallengeEngine.normalizeTeamName(state.account.teamName);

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
        userKey: state.account.userKey || '',
        avatarBase64: state.account.avatarBase64 || '',
        topicFilter: state.selectedTopic,
        startedAtMillis: Date.now()
      }
    );
  }

  function startOnlineRoomChallenge() {
    if (!ProgressStore.isAccountRegistered(state.account)) {
      showToast('Bitte zuerst mit deinem Account anmelden.');
      return;
    }
    const cleanPlayer = ProgressStore.accountFullName(state.account);
    const cleanTeam = ProgressStore.accountHasTeam(state.account)
      ? ChallengeEngine.normalizeTeamName(state.account.teamName)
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
        userKey: state.account.userKey || '',
        avatarBase64: state.account.avatarBase64 || '',
        topicFilter: state.selectedTopic,
        startedAtMillis: Date.now()
      }
    );
  }

  function startPassAndPlay() {
    const myName = ProgressStore.accountFullName(state.account) || 'Spieler 1 (Du)';
    const myAvatar = state.account.avatarBase64 || '';
    const oppUser = state.allUsers.find((u) => u.userKey === state.selectedOpponentKey);
    const opponentName = state.useManualOpponent
      ? ChallengeEngine.normalizePlayerName(state.manualOpponentName)
      : (oppUser ? ProgressStore.accountFullName(oppUser) : '');
    const opponentAvatar = state.useManualOpponent ? '' : ((oppUser && oppUser.avatarBase64) || '');
    if (!opponentName) {
      showToast('Bitte zuerst einen Gegner aus der Liste auswählen (oder Gast-Name eingeben).');
      return;
    }
    const seedCode = ChallengeEngine.generateRoomCode();
    const qs = ChallengeEngine.selectChallengeQuestions(DATA.questions, seedCode, state.selectedTopic, state.selectedQuestionCount);
    state.passAndPlay = {
      players: [myName, opponentName],
      playerAvatars: [myAvatar, opponentAvatar],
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

    const responseTimeMs = Date.now() - (qz.questionShownAtMillis || Date.now());
    const speedDecision = AntiCheatEngine.recordAnswerTiming(qz.speedTracker, responseTimeMs, isCorrect, qz.currentIndex);
    qz.speedTracker = speedDecision.updatedTracker;
    render();

    if (speedDecision.shouldTriggerCheck) {
      openHumanVerificationModal({
        title: 'Mensch-oder-Maschine-Prüfung',
        reason: speedDecision.reason,
        onVerified: () => {
          if (state.quiz && state.quiz.speedTracker) {
            state.quiz.speedTracker.verificationsPassed += 1;
          }
          showToast('Bestätigt! Du kannst weiterspielen ✓');
        },
        onFailed: () => {
          if (state.quiz && state.quiz.speedTracker) {
            state.quiz.speedTracker.blockedByAntiCheat = true;
          }
          showToast('Mensch-Prüfung nicht bestanden – Highscore für diese Runde ausgesetzt.');
          render();
        }
      });
    }
  }

  async function finishCurrentQuiz() {
    const qz = state.quiz;
    if (!qz) return;
    const tracker = qz.speedTracker || AntiCheatEngine.createSpeedTracker();
    const antiCheatBlocked = !!tracker.blockedByAntiCheat;
    const antiCheatTriggers = Number(tracker.triggersCount) || 0;
    const humanVerifiedInSession = (Number(tracker.verificationsPassed) || 0) > 0;

    // Pass-and-Play turn completion
    if (qz.isPassAndPlay && state.passAndPlay) {
      const pnp = state.passAndPlay;
      const activeName = pnp.players[pnp.currentPlayerIndex];
      const activeAvatar = (pnp.playerAvatars && pnp.playerAvatars[pnp.currentPlayerIndex]) || '';
      const correct = qz.attempts.filter((a) => a.isCorrect).length;
      const total = qz.questions.length;
      const grade = GamificationEngine.calculateUniversityGrade(correct, total);
      const score = antiCheatBlocked ? 0 : ChallengeEngine.calculateChallengeScore(correct, total, qz.maxCombo);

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
        gameMode: 'PASS_AND_PLAY',
        userKey: (pnp.currentPlayerIndex === 0 && ProgressStore.isAccountRegistered(state.account)) ? state.account.userKey : '',
        avatarBase64: activeAvatar
      });

      if (pnp.currentPlayerIndex === 0 && ProgressStore.isAccountRegistered(state.account)) {
        if (!antiCheatBlocked && score > 0) {
          HighscoreServerClient.creditUserScore(state.account.userKey, score, correct, total, SERVER_URL).then((res) => {
            if (res.status === 'ONLINE' && res.account) {
              setSavedAccount(res.account);
              render();
            }
          }).catch(() => {});
        }
        if (antiCheatBlocked || antiCheatTriggers > 0) {
          HighscoreServerClient.recordAntiCheatEvent(
            state.account.userKey,
            true,
            (humanVerifiedInSession && !antiCheatBlocked) ? Date.now() : 0,
            SERVER_URL
          ).then((res) => {
            if (res.status === 'ONLINE' && res.account) {
              setSavedAccount(res.account);
              render();
            }
          }).catch(() => {});
        }
      }

      state.quiz = null;

      if (pnp.currentPlayerIndex + 1 < pnp.players.length) {
        pnp.currentPlayerIndex += 1;
        pnp.awaitingHandoff = true;
      } else {
        const ranked = ChallengeEngine.rankEntries(pnp.results, false);
        const tf = ChallengeEngine.TOPIC_FILTERS.find((t) => t.id === pnp.topicFilter) || ChallengeEngine.TOPIC_FILTERS[0];
        state.passAndPlay = null;
        state.challengeResult = {
          title: `1:1 Handy-Duell (${tf.shortLabel})`,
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
      const score = antiCheatBlocked ? 0 : ChallengeEngine.calculateChallengeScore(correct, total, qz.maxCombo);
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
        gameMode: onlineCtx.isOpenTeamChallenge ? 'TEAM_CHALLENGE' : 'ONLINE_ROOM',
        userKey: onlineCtx.userKey || state.account.userKey || '',
        avatarBase64: onlineCtx.avatarBase64 || state.account.avatarBase64 || ''
      };
      const roomEntry = { ...globalEntry, roomCode: onlineCtx.roomCode };

      if (!antiCheatBlocked) {
        ProgressStore.saveLocalChallengeEntry(globalEntry);
        if (!onlineCtx.isOpenTeamChallenge) {
          ProgressStore.saveLocalChallengeEntry(roomEntry);
        }
      }

      const localKey = onlineCtx.isOpenTeamChallenge ? 'GLOBAL' : onlineCtx.roomCode;
      const initialLocalRaw = ProgressStore.loadRawLocalEntriesForRoom(localKey);
      const tf = ChallengeEngine.TOPIC_FILTERS.find((t) => t.id === onlineCtx.topicFilter) || ChallengeEngine.TOPIC_FILTERS[0];
      const blockedNotice = antiCheatBlocked
        ? 'Anti-Cheat: Highscore-Wertung für diese Runde ausgesetzt (Mensch-Prüfung nicht bestanden).'
        : null;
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
        teamStandingsOverride: null,
        syncStatus: 'LOADING',
        syncMessage: blockedNotice,
        expandedTeamKey: null
      };
      window.scrollTo(0, 0);
      render();

      const accKey = onlineCtx.userKey || state.account.userKey;
      const creditRes = (!antiCheatBlocked && accKey && score > 0)
        ? await HighscoreServerClient.creditUserScore(accKey, score, correct, total, SERVER_URL)
        : { account: null, status: 'IDLE' };
      if (creditRes.account && creditRes.account.userKey === state.account.userKey) {
        setSavedAccount(creditRes.account);
      }

      if ((antiCheatBlocked || antiCheatTriggers > 0) && accKey) {
        const flagRes = await HighscoreServerClient.recordAntiCheatEvent(
          accKey,
          true,
          (humanVerifiedInSession && !antiCheatBlocked) ? Date.now() : 0,
          SERVER_URL
        );
        if (flagRes.account && flagRes.account.userKey === state.account.userKey) {
          setSavedAccount(flagRes.account);
        }
      }

      const globalStatus = antiCheatBlocked ? 'ONLINE' : await HighscoreServerClient.postChallengeScore(globalEntry, SERVER_URL);
      const postStatus = (!antiCheatBlocked && !onlineCtx.isOpenTeamChallenge)
        ? await HighscoreServerClient.postChallengeScore(roomEntry, SERVER_URL)
        : globalStatus;

      if (onlineCtx.isOpenTeamChallenge && state.challengeResult) {
        const usersRes = await HighscoreServerClient.fetchAllUsers(SERVER_URL);
        if (usersRes.status === 'ONLINE') {
          state.challengeResult.rankedEntries = ChallengeEngine.buildLeaderboardFromUsers(usersRes.users);
          state.challengeResult.teamStandingsOverride = ChallengeEngine.buildTeamStandingsFromUsers(usersRes.users);
          state.challengeResult.syncStatus = (creditRes.status === 'ONLINE' || postStatus === 'ONLINE') ? 'ONLINE' : usersRes.status;
          state.challengeResult.syncMessage = blockedNotice;
          render();
          return;
        }
      }

      const remote = onlineCtx.isOpenTeamChallenge
        ? await HighscoreServerClient.fetchTeamChallengeEntries(SERVER_URL)
        : await HighscoreServerClient.fetchChallengeRoom(onlineCtx.roomCode, SERVER_URL);

      if (state.challengeResult) {
        const mergedRaw = ChallengeEngine.deduplicateRawEntries([...remote.entries, ...initialLocalRaw]);
        state.challengeResult.rankedEntries = ChallengeEngine.aggregatePlayerStandings(mergedRaw);
        state.challengeResult.rawTeamEntries = mergedRaw;
        state.challengeResult.syncStatus = postStatus === 'ONLINE' ? remote.status : postStatus;
        state.challengeResult.syncMessage = blockedNotice || remote.message;
        render();
      }
      return;
    }

    const roundScore = (correct > 0 && !antiCheatBlocked)
      ? ChallengeEngine.calculateChallengeScore(correct, total, qz.maxCombo)
      : 0;
    const isReg = ProgressStore.isAccountRegistered(state.account);
    let autoSubmitted = false;
    let syncStatus = 'IDLE';
    let entryId = '';

    if (!antiCheatBlocked && correct > 0 && roundScore > 0 && isReg) {
      const gradeForBoard = uniGrade || GamificationEngine.calculateUniversityGrade(correct, total);
      const cleanTeam = ProgressStore.accountHasTeam(state.account)
        ? ChallengeEngine.normalizeTeamName(state.account.teamName)
        : '';
      entryId = ChallengeEngine.generateEntryId();
      const globalEntry = {
        playerName: ProgressStore.accountFullName(state.account),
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
        gameMode: qz.mode,
        userKey: state.account.userKey || '',
        avatarBase64: state.account.avatarBase64 || ''
      };
      ProgressStore.saveLocalChallengeEntry(globalEntry);
      autoSubmitted = true;
      syncStatus = 'LOADING';
      Promise.all([
        HighscoreServerClient.creditUserScore(state.account.userKey, roundScore, correct, total, SERVER_URL),
        HighscoreServerClient.postChallengeScore(globalEntry, SERVER_URL),
        antiCheatTriggers > 0
          ? HighscoreServerClient.recordAntiCheatEvent(state.account.userKey, true, humanVerifiedInSession ? Date.now() : 0, SERVER_URL)
          : Promise.resolve({ account: null })
      ]).then(([creditRes, legacySt, flagRes]) => {
        if (flagRes && flagRes.account) setSavedAccount(flagRes.account);
        else if (creditRes.account) setSavedAccount(creditRes.account);
        if (state.result && state.result.entryId === entryId) {
          state.result.syncStatus = creditRes.status === 'ONLINE' ? 'ONLINE' : legacySt;
          render();
        }
      });
    } else if (antiCheatBlocked && isReg) {
      HighscoreServerClient.recordAntiCheatEvent(state.account.userKey, true, 0, SERVER_URL).then((res) => {
        if (res.account) setSavedAccount(res.account);
      }).catch(() => {});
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
      entryId,
      antiCheatBlocked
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
    const modal = document.getElementById('info-modal');
    if (modal) {
      delete modal.dataset.locked;
      modal.classList.add('hidden');
    }
  }

  function openHumanVerificationModal({ title = 'Mensch-Überprüfung', reason = '', onVerified, onFailed }) {
    const modal = document.getElementById('info-modal');
    const sheet = document.getElementById('info-modal-content');
    modal.dataset.locked = '1';
    let challenge = AntiCheatEngine.generateChallenge();
    let failedAttempts = 0;
    let dragStartMs = 0;
    let dragDurationMs = 0;
    let moveSteps = 0;

    function drawDistortedCaptchaCanvas(canvasEl, ch) {
      if (!canvasEl) return;
      const ctx = canvasEl.getContext('2d');
      const w = canvasEl.width;
      const h = canvasEl.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, w, h);

      let s = ch.seed | 0;
      const rand = () => {
        s = (s * 1664525 + 1013904223) | 0;
        return ((s >>> 0) / 4294967296);
      };

      const lineColors = ['rgba(148,163,184,0.65)', 'rgba(56,189,248,0.6)', 'rgba(251,146,60,0.55)'];
      for (let i = 0; i < 6; i++) {
        ctx.strokeStyle = lineColors[i % lineColors.length];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rand() * w, rand() * h);
        ctx.lineTo(rand() * w, rand() * h);
        ctx.stroke();
      }
      for (let i = 0; i < 36; i++) {
        ctx.fillStyle = 'rgba(100,116,139,0.38)';
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 1.4 + rand() * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      const charColors = ['#002B49', '#0080A4', '#B45309', '#1E293B'];
      const stepX = w / (ch.code.length + 1);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 30px monospace';
      for (let idx = 0; idx < ch.code.length; idx++) {
        ctx.save();
        const cx = stepX * (idx + 1) + (rand() - 0.5) * 6;
        const cy = h * 0.52 + (rand() - 0.5) * 10;
        const angle = (rand() * 34 - 17) * (Math.PI / 180);
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = charColors[Math.floor(rand() * charColors.length)];
        ctx.fillText(ch.code[idx], 0, 0);
        ctx.restore();
      }
    }

    function renderCheckContent(errorText = '') {
      dragStartMs = 0;
      dragDurationMs = 0;
      moveSteps = 0;
      sheet.innerHTML = `
        <div class="row-between">
          <div style="font-size:17px;font-weight:800;">🛡️ ${escapeHtml(title)}</div>
        </div>
        <div class="text-sm text-muted">${escapeHtml(reason)}</div>

        <div class="captcha-wrap">
          <canvas id="human-captcha-canvas" class="captcha-canvas" width="280" height="72"></canvas>
          <button class="btn-icon" id="human-refresh-btn" title="Neues Bild">↻</button>
        </div>

        <div class="field-group">
          <label class="field-label" for="human-code-input">Sicherheitscode (5 Zeichen) *</label>
          <input id="human-code-input" class="text-input" maxlength="5" placeholder="z. B. K7P3M" style="text-transform:uppercase;font-weight:800;letter-spacing:0.15em;">
        </div>

        <div>
          <div class="row-between text-xs fw-bold" style="margin-bottom:5px;">
            <span>Regler in grünen Bereich ziehen (${challenge.sliderTargetMin}–${challenge.sliderTargetMax} %):</span>
            <span id="human-slider-pct" style="color:var(--cyan);">10 %</span>
          </div>
          <div class="slider-zone-bar">
            <div class="slider-target-zone" style="left:${challenge.sliderTargetMin}%;width:${challenge.sliderTargetMax - challenge.sliderTargetMin}%;"></div>
          </div>
          <input id="human-slider" type="range" min="0" max="100" value="10" class="human-range">
        </div>

        ${errorText ? `<div class="field-error">${escapeHtml(errorText)}</div>` : ''}

        <div class="row" style="justify-content:flex-end;gap:8px;margin-top:4px;">
          <button class="btn btn-outline" id="human-cancel-btn">Abbrechen</button>
          <button class="btn btn-orange" id="human-verify-btn">Ich bin ein Mensch ✓</button>
        </div>
      `;

      drawDistortedCaptchaCanvas(document.getElementById('human-captcha-canvas'), challenge);

      document.getElementById('human-refresh-btn').onclick = () => {
        challenge = AntiCheatEngine.generateChallenge();
        renderCheckContent('');
      };

      const sliderEl = document.getElementById('human-slider');
      const pctEl = document.getElementById('human-slider-pct');
      sliderEl.oninput = () => {
        const now = Date.now();
        if (dragStartMs === 0) dragStartMs = now;
        dragDurationMs = now - dragStartMs;
        moveSteps += 1;
        const val = Number(sliderEl.value);
        const okZone = AntiCheatEngine.verifySliderGesture(val, challenge.sliderTargetMin, challenge.sliderTargetMax, dragDurationMs, moveSteps);
        pctEl.textContent = okZone ? `${val} % ✓` : `${val} %`;
        pctEl.style.color = okZone ? 'var(--emerald)' : 'var(--cyan)';
      };

      document.getElementById('human-cancel-btn').onclick = () => {
        closeInfoModal();
        if (onFailed) onFailed();
      };

      document.getElementById('human-verify-btn').onclick = () => {
        const codeVal = (document.getElementById('human-code-input') || {}).value || '';
        const sliderVal = Number((document.getElementById('human-slider') || {}).value || 0);
        const codeOk = AntiCheatEngine.verifyCodeInput(challenge.code, codeVal);
        const gestureOk = AntiCheatEngine.verifySliderGesture(
          sliderVal,
          challenge.sliderTargetMin,
          challenge.sliderTargetMax,
          dragDurationMs,
          moveSteps
        );
        if (codeOk && gestureOk) {
          closeInfoModal();
          if (onVerified) onVerified();
        } else {
          failedAttempts += 1;
          if (failedAttempts >= AntiCheatEngine.MAX_ATTEMPTS) {
            closeInfoModal();
            if (onFailed) onFailed();
          } else {
            const msg = !codeOk
              ? `Code falsch – neuer Code erzeugt (Versuch ${failedAttempts}/${AntiCheatEngine.MAX_ATTEMPTS}).`
              : `Bitte Regler langsam & natürlich in den grünen Zielbereich ziehen (${failedAttempts}/${AntiCheatEngine.MAX_ATTEMPTS}).`;
            challenge = AntiCheatEngine.generateChallenge();
            renderCheckContent(msg);
          }
        }
      };
    }

    renderCheckContent('');
    modal.classList.remove('hidden');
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
          <div class="action-sub">${ProgressStore.accountHasTeam(state.account) ? 'Team: ' + escapeHtml(state.account.teamName) : 'Mit Team-Schlüssel beitreten'}</div>
        </button>

        <button class="action-card" id="btn-highscores">
          <div class="action-card-top">
            <div class="action-icon" style="background:rgba(217,119,6,0.15);color:var(--amber);">🏆</div>
            <span class="badge-pill" style="background:rgba(217,119,6,0.15);color:var(--amber);">Live</span>
          </div>
          <div class="action-title">Highscoreliste</div>
          <div class="action-sub">${ProgressStore.isAccountRegistered(state.account) ? 'Login: ' + escapeHtml(state.account.username) : 'Account anmelden'}</div>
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
        ${(qz.speedTracker && qz.speedTracker.blockedByAntiCheat) ? `
          <div class="callout callout-coral">
            <div class="text-xs fw-bold" style="color:var(--coral);">⚠️ Mensch-Überprüfung nicht bestanden: Highscore-Punkte für diese Runde ausgesetzt.</div>
          </div>
        ` : ''}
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

  function renderTeamSelectorFragmentHtml(effectiveMode, requireTeam) {
    return `
      <div class="field-label">Team-Zugehörigkeit (mit Team-Schlüssel)</div>
      <div class="chips-scroll">
        ${!requireTeam ? `<button class="chip ${effectiveMode === 'NONE' ? 'active' : ''}" data-auth-mode="NONE">Ohne Team / Verlassen</button>` : ''}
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
    `;
  }

  function renderHighscoreAuthCardHtml(opts = {}) {
    const requireTeam = !!opts.requireTeam;
    const submitLabel = opts.submitLabel || null;
    const subtitleText = opts.subtitleText || null;
    const acc = state.account;
    const isReg = ProgressStore.isAccountRegistered(acc);
    const hasTeam = ProgressStore.accountHasTeam(acc);
    const isSuper = ProgressStore.accountIsSuperAdmin(acc);
    const fullName = ProgressStore.accountFullName(acc);

    if (isReg && !state.authUi.editingProfile && !(requireTeam && !hasTeam)) {
      return `
        <section class="card col" style="gap:10px;border-color:rgba(5,150,105,0.45);background:rgba(5,150,105,0.06);">
          <div class="row" style="align-items:center;">
            ${renderAvatarHtml(fullName || acc.username, acc.avatarBase64, 'user-avatar-md')}
            <div class="grow">
              <div class="row" style="gap:6px;flex-wrap:wrap;">
                <span class="text-xs fw-extra" style="color:var(--emerald);">✓ ANGEMELDET</span>
                ${isSuper ? '<span class="badge-super">SUPER-USER</span>' : ''}
              </div>
              <div style="font-size:16px;font-weight:900;">${escapeHtml(acc.username || fullName)}</div>
              <div class="text-xs text-muted">${escapeHtml(fullName)}${acc.matriculationNumber ? ` · Matr.: ${escapeHtml(acc.matriculationNumber)}` : ''}</div>
              ${acc.email ? `<div class="text-xs text-muted">${escapeHtml(acc.email)}</div>` : ''}
            </div>
            <button class="btn-icon" id="auth-edit" title="Profil bearbeiten">✏️</button>
          </div>

          <div class="row" style="gap:8px;">
            <div class="callout callout-cyan grow" style="padding:8px 10px;gap:2px;">
              <div class="text-xs text-muted">Gesamt-Highscore</div>
              <div style="font-size:18px;font-weight:900;color:var(--primary);">${acc.totalScore || 0} Pkt.</div>
              <div class="text-xs text-muted">${acc.gamesPlayed || 0} Spiele · ${acc.totalCorrect || 0}/${acc.totalQuestions || 0}</div>
            </div>
            ${hasTeam ? `
              <div class="callout callout-orange grow" style="padding:8px 10px;gap:2px;">
                <div class="text-xs text-muted">🛡️ ${escapeHtml(acc.teamName)}</div>
                <div style="font-size:18px;font-weight:900;color:var(--orange);">${acc.teamScore || 0} Pkt.</div>
                <div class="text-xs text-muted">Schlüssel: <b>${escapeHtml(acc.teamKey)}</b></div>
              </div>
            ` : ''}
          </div>

          <div class="chapter-actions">
            <button class="btn btn-outline" id="auth-join-team-btn">${hasTeam ? '👥 Team wechseln' : '👥 Wunsch-Team beitreten (Code)'}</button>
            ${hasTeam ? `<button class="btn btn-outline-danger" id="auth-leave-team">🚪 Team verlassen</button>` : `<button class="btn btn-outline-danger" id="auth-reset-score">↺ Punkte = 0</button>`}
          </div>

          <div class="chapter-actions">
            ${hasTeam ? `<button class="btn btn-outline-danger" id="auth-reset-score">↺ Punkte = 0</button>` : ''}
            ${isSuper ? `<button class="btn btn-orange" id="auth-open-admin">🛡️ Super-User Verwaltung</button>` : ''}
            <button class="btn btn-outline ${(!hasTeam && !isSuper) ? 'btn-full' : ''}" id="auth-logout">Abmelden</button>
          </div>
        </section>
      `;
    }

    if (isReg) {
      const effectiveMode = (requireTeam && state.authUi.teamMode === 'NONE') ? 'JOIN' : state.authUi.teamMode;
      return `
        <section class="card col" style="gap:10px;">
          <div class="row-between">
            <div class="fw-extra" style="font-size:15px;">✏️ Account bearbeiten · ${escapeHtml(acc.username)}</div>
            <button class="btn-icon" id="auth-cancel" aria-label="Schließen">✕</button>
          </div>

          <div class="avatar-picker-row">
            ${renderAvatarHtml(fullName || acc.username, state.authUi.avatarBase64, 'user-avatar-md')}
            <div class="grow col" style="gap:4px;">
              <div class="fw-bold text-sm">Profilbild (optional)</div>
              <div class="row" style="flex-wrap:wrap;">
                <label class="chip" for="auth-avatar-file" style="cursor:pointer;">📷 Bild wählen</label>
                <input type="file" id="auth-avatar-file" accept="image/*" class="hidden">
                ${state.authUi.avatarBase64 ? `<button class="chip" id="auth-avatar-remove">Entfernen</button>` : ''}
              </div>
            </div>
          </div>

          <div class="field-group">
            <label class="field-label" for="auth-email">E-Mail (für Passwort-Reset) *</label>
            <input id="auth-email" type="email" class="text-input" maxlength="80" placeholder="vorname.nachname@htwsaar.de" value="${escapeHtml(state.authUi.email)}">
          </div>
          <div class="field-group">
            <label class="field-label" for="auth-matrikel">Matrikelnummer *</label>
            <input id="auth-matrikel" class="text-input" maxlength="20" placeholder="z. B. 3812345" value="${escapeHtml(state.authUi.matriculationNumber)}">
          </div>

          ${renderTeamSelectorFragmentHtml(effectiveMode, requireTeam)}

          ${state.authUi.error ? `<div class="field-error">${escapeHtml(state.authUi.error)}</div>` : ''}

          <div class="row">
            ${(!requireTeam || hasTeam) ? `<button class="btn btn-outline" id="auth-cancel-btn">Abbrechen</button>` : ''}
            <button class="btn btn-orange grow" id="auth-save-profile" data-require-team="${requireTeam ? '1' : '0'}" ${state.authUi.busy ? 'disabled' : ''}>
              ${state.authUi.busy ? '⟳ Speichere…' : 'Änderungen speichern'}
            </button>
          </div>
        </section>
      `;
    }

    const mode = state.authUi.mode || 'LOGIN';
    const previewUsername = ChallengeEngine.buildUsername(state.authUi.firstName, state.authUi.lastName);
    const previewSuper = previewUsername && ChallengeEngine.isSuperUser(previewUsername);
    const effectiveTeamMode = (requireTeam && state.authUi.teamMode === 'NONE') ? 'JOIN' : state.authUi.teamMode;

    return `
      <section class="card col" style="gap:10px;">
        <div class="fw-extra" style="font-size:15px;">👤 ThermoHelper Account (Vorname.Nachname)</div>
        <div class="text-sm text-muted">
          ${escapeHtml(subtitleText || 'Melde dich mit deinem Account (Vorname.Nachname & Passwort) an oder registriere dich neu – deine Punkte bleiben dauerhaft unter deinem Account gespeichert.')}
        </div>

        <div class="auth-mode-tabs">
          <button class="auth-mode-tab ${mode === 'LOGIN' ? 'active' : ''}" data-auth-screen="LOGIN">Anmelden</button>
          <button class="auth-mode-tab ${mode === 'REGISTER' ? 'active' : ''}" data-auth-screen="REGISTER">Registrieren</button>
          <button class="auth-mode-tab ${mode === 'FORGOT' ? 'active' : ''}" data-auth-screen="FORGOT">Passwort?</button>
        </div>

        ${mode === 'LOGIN' ? `
          <div class="field-group">
            <label class="field-label" for="auth-login-input">Benutzername (Vorname.Nachname) oder E-Mail *</label>
            <input id="auth-login-input" class="text-input" maxlength="80" placeholder="z. B. Anna.Mueller oder E-Mail" value="${escapeHtml(state.authUi.loginInput)}">
          </div>
          <div class="field-group">
            <label class="field-label" for="auth-login-pass">Passwort *</label>
            <input id="auth-login-pass" type="password" class="text-input" maxlength="64" placeholder="Passwort" value="${escapeHtml(state.authUi.loginPassword)}">
          </div>
          ${state.authUi.error ? `<div class="field-error">${escapeHtml(state.authUi.error)}</div>` : ''}
          ${state.authUi.info ? `<div class="callout callout-cyan text-sm">${escapeHtml(state.authUi.info)}</div>` : ''}
          <button class="btn btn-orange btn-full" id="auth-login-submit" ${state.authUi.busy ? 'disabled' : ''}>
            ${state.authUi.busy ? '⟳ Melde an…' : (submitLabel || 'Anmelden')}
          </button>
          <div class="text-xs text-muted">Neu hier oder Passwort vergessen? Tippe oben auf „Registrieren“ oder „Passwort?“.</div>
        ` : mode === 'REGISTER' ? `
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
          ${previewUsername ? `
            <div class="callout ${previewSuper ? 'callout-orange' : 'callout-cyan'}" style="padding:7px 10px;">
              <div class="text-xs fw-bold">Dein Login: <b>${escapeHtml(previewUsername)}</b>${previewSuper ? ' · 🛡️ Super-User (Admin-Konsole aktiv)' : ''}</div>
            </div>
          ` : ''}
          <div class="field-group">
            <label class="field-label" for="auth-email">E-Mail (für Passwort-Reset) *</label>
            <input id="auth-email" type="email" class="text-input" maxlength="80" placeholder="vorname.nachname@htwsaar.de" value="${escapeHtml(state.authUi.email)}">
          </div>
          <div class="field-group">
            <label class="field-label" for="auth-matrikel">Matrikelnummer *</label>
            <input id="auth-matrikel" class="text-input" maxlength="20" placeholder="z. B. 3812345 (Dozent: z. B. DOZENT)" value="${escapeHtml(state.authUi.matriculationNumber)}">
          </div>
          <div class="field-group">
            <label class="field-label" for="auth-reg-pass">Passwort festlegen * (min. 6 Zeichen)</label>
            <input id="auth-reg-pass" type="password" class="text-input" maxlength="64" placeholder="Sicheres Passwort" value="${escapeHtml(state.authUi.password)}">
          </div>

          <div class="avatar-picker-row">
            ${renderAvatarHtml(previewUsername || 'TH', state.authUi.avatarBase64, 'user-avatar-sm')}
            <div class="grow row" style="justify-content:space-between;">
              <span class="text-xs text-muted">Profilbild (optional)</span>
              <div class="row">
                <label class="chip" for="auth-avatar-file" style="cursor:pointer;">📷 Wählen</label>
                <input type="file" id="auth-avatar-file" accept="image/*" class="hidden">
                ${state.authUi.avatarBase64 ? `<button class="chip" id="auth-avatar-remove">✕</button>` : ''}
              </div>
            </div>
          </div>

          ${renderTeamSelectorFragmentHtml(effectiveTeamMode, requireTeam)}

          ${state.authUi.regHumanVerified ? `
            <div class="human-verified-pill">✓ Als Mensch bestätigt (Anti-Bot-Schutz)</div>
          ` : `
            <button class="btn btn-outline btn-full" id="auth-reg-human-btn">🛡️ Ich bin ein Mensch (Überprüfung starten) *</button>
          `}

          ${state.authUi.error ? `<div class="field-error">${escapeHtml(state.authUi.error)}</div>` : ''}
          <button class="btn btn-orange btn-full" id="auth-register-submit" data-require-team="${requireTeam ? '1' : '0'}" ${state.authUi.busy ? 'disabled' : ''}>
            ${state.authUi.busy ? '⟳ Erstelle Account…' : (submitLabel || 'Account erstellen & anmelden')}
          </button>
        ` : `
          <div class="field-group">
            <label class="field-label" for="auth-reset-login">Benutzername (Vorname.Nachname) oder E-Mail *</label>
            <input id="auth-reset-login" class="text-input" maxlength="80" placeholder="z. B. Anna.Mueller" value="${escapeHtml(state.authUi.resetLoginInput)}">
          </div>
          ${state.authUi.resetStep === 'REQUEST' ? `
            <div class="field-group">
              <label class="field-label" for="auth-reset-email">Hinterlegte E-Mail-Adresse *</label>
              <input id="auth-reset-email" type="email" class="text-input" maxlength="80" placeholder="vorname.nachname@htwsaar.de" value="${escapeHtml(state.authUi.resetEmail)}">
            </div>
            ${state.authUi.error ? `<div class="field-error">${escapeHtml(state.authUi.error)}</div>` : ''}
            ${state.authUi.info ? `<div class="callout callout-cyan text-sm">${escapeHtml(state.authUi.info)}</div>` : ''}
            <button class="btn btn-primary btn-full" id="auth-reset-request" ${state.authUi.busy ? 'disabled' : ''}>
              ${state.authUi.busy ? '⟳ Sende Code…' : '6-stelligen Reset-Code per E-Mail anfordern'}
            </button>
            <button class="btn btn-outline btn-full" id="auth-reset-have-code">Ich habe bereits einen Reset-Code →</button>
          ` : `
            <div class="field-group">
              <label class="field-label" for="auth-reset-code">6-stelliger Reset-Code *</label>
              <input id="auth-reset-code" class="text-input" maxlength="6" placeholder="123456" value="${escapeHtml(state.authUi.resetCode)}">
            </div>
            <div class="field-group">
              <label class="field-label" for="auth-reset-newpass">Neues Passwort * (min. 6 Zeichen)</label>
              <input id="auth-reset-newpass" type="password" class="text-input" maxlength="64" placeholder="Neues Passwort" value="${escapeHtml(state.authUi.resetNewPassword)}">
            </div>
            ${state.authUi.error ? `<div class="field-error">${escapeHtml(state.authUi.error)}</div>` : ''}
            ${state.authUi.info ? `<div class="callout callout-cyan text-sm">${escapeHtml(state.authUi.info)}</div>` : ''}
            <button class="btn btn-orange btn-full" id="auth-reset-complete" ${state.authUi.busy ? 'disabled' : ''}>
              ${state.authUi.busy ? '⟳ Setze zurück…' : 'Passwort ändern & anmelden'}
            </button>
            <button class="btn btn-outline btn-full" id="auth-reset-back-req">← Neuen Code anfordern</button>
          `}
        `}
      </section>
    `;
  }

  // --- RESULT SCREEN ---
  function renderResultScreen() {
    const r = state.result;
    const acc = r.totalQuestions > 0 ? Math.round((r.correctAnswers / r.totalQuestions) * 100) : 0;
    const grade = r.universityGrade || GamificationEngine.calculateUniversityGrade(r.correctAnswers, r.totalQuestions);
    const fullName = ProgressStore.accountFullName(state.account);
    const hasTeam = ProgressStore.accountHasTeam(state.account);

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

        ${r.antiCheatBlocked ? `
          <div class="callout callout-coral">
            <div class="callout-label">⚠️ Highscore-Wertung ausgesetzt</div>
            <div class="text-sm">Die Mensch-oder-Maschine-Überprüfung wurde nicht bestanden (zu schnelle Antworten / abgebrochen). Für diese Runde werden keine Highscore-Punkte gutgeschrieben.</div>
          </div>
        ` : (r.correctAnswers > 0 && r.roundScore > 0 ? (
          r.autoSubmitted ? `
            <section class="card col" style="gap:10px;border-color:rgba(5,150,105,0.45);background:rgba(5,150,105,0.06);">
              <div class="fw-extra" style="color:var(--emerald);">✓ +${r.roundScore} Punkte auf dein Highscore-Konto gebucht!</div>
              <div class="text-sm text-muted">
                ${hasTeam
                  ? `Spieler: <b>${escapeHtml(fullName)}</b> · Zählt gleichzeitig für dich und die Gesamtsumme von <b>${escapeHtml(state.account.teamName)}</b>!`
                  : `Spieler: <b>${escapeHtml(fullName)}</b> · Alle deine Spiele werden automatisch unter deinem Account aufsummiert.`}
              </div>
              ${r.syncStatus === 'OFFLINE_LOCAL' ? '<div class="text-xs" style="color:var(--amber);">Offline-Hinweis: Lokal gespeichert – auf diesem Gerät sofort sichtbar.</div>' : ''}
              <button class="btn btn-outline-cyan btn-full" id="res-open-lb">🏆 Highscoreliste öffnen</button>
            </section>
          ` : `
            <div class="col" style="gap:8px;">
              <div class="callout callout-orange">
                <div class="callout-label">🏆 +${r.roundScore} Punkte sichern (Account nötig)</div>
                <div class="text-sm">Melde dich mit deinem Account (Vorname.Nachname) an oder registriere dich, damit diese Punkte dauerhaft unter deinem Account gespeichert werden.</div>
              </div>
              ${renderHighscoreAuthCardHtml({
                requireTeam: false,
                submitLabel: `Anmelden & +${r.roundScore} Pkt gutschreiben`
              })}
            </div>
          `
        ) : '')}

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
    const standings = cr.teamStandingsOverride
      ? cr.teamStandingsOverride
      : ((cr.isOpenTeamChallenge || cr.rawTeamEntries.length > 0)
        ? ChallengeEngine.aggregateTeamStandings(cr.rawTeamEntries)
        : []);
    const myFullName = ProgressStore.accountFullName(state.account);
    const myTeam = ProgressStore.accountHasTeam(state.account) ? state.account.teamName : '';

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
                  ${renderAvatarHtml(e.playerName, e.avatarBase64, 'user-avatar-sm')}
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
      { id: 'PASS_AND_PLAY', label: '1:1 Handy-Duell' }
    ];

    const isReg = ProgressStore.isAccountRegistered(state.account);
    const hasTeam = ProgressStore.accountHasTeam(state.account);
    const fullName = ProgressStore.accountFullName(state.account);
    const cleanTeam = hasTeam ? ChallengeEngine.normalizeTeamName(state.account.teamName) : '';
    const cleanCode = ChallengeEngine.normalizeRoomCode(state.roomCodeInput);
    const recentRooms = ProgressStore.loadRecentRoomCodes();
    const teamStandings = (state.teamBoard.standings && state.teamBoard.standings.length > 0)
      ? state.teamBoard.standings
      : ChallengeEngine.aggregateTeamStandings(state.teamBoard.entries);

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
      const myName = ProgressStore.accountFullName(state.account) || 'Spieler 1 (Du)';
      const myKey = state.account.userKey || '';
      const otherUsers = state.allUsers.filter((u) => u.userKey !== myKey);
      const dq = String(state.duelSearch || '').trim().toLowerCase();
      const filteredOpponents = otherUsers.filter((u) => {
        if (!dq) return true;
        return `${u.username} ${u.firstName} ${u.lastName} ${u.teamName}`.toLowerCase().includes(dq);
      });
      const oppUser = state.allUsers.find((u) => u.userKey === state.selectedOpponentKey);
      const opponentName = state.useManualOpponent
        ? ChallengeEngine.normalizePlayerName(state.manualOpponentName)
        : (oppUser ? ProgressStore.accountFullName(oppUser) : '');
      const opponentAvatar = state.useManualOpponent ? '' : ((oppUser && oppUser.avatarBase64) || '');
      const readyToDuel = !!opponentName;

      bodyHtml = `
        <section class="card col" style="gap:11px;">
          <div class="row-between">
            <div class="fw-extra">📱 1:1 Handy-Duell (Gegner wählen)</div>
            <button class="btn-icon" id="btn-duel-refresh" title="User-Liste aktualisieren">↻</button>
          </div>
          <div class="text-sm text-muted">Wähle einen registrierten User aus der Liste als Gegner und löst nacheinander auf einem Gerät exakt dieselben Aufgaben!</div>

          <div class="duel-vs-banner">
            ${renderAvatarHtml(myName, state.account.avatarBase64, 'user-avatar-sm')}
            <div class="grow" style="min-width:0;">
              <div class="fw-bold text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(myName)}</div>
              <div class="text-xs" style="color:var(--accent);">Du (Spieler 1)</div>
            </div>
            <div class="fw-extra" style="color:var(--orange);font-size:16px;">VS</div>
            <div class="grow" style="min-width:0;text-align:right;">
              <div class="fw-bold text-sm" style="color:${readyToDuel ? 'var(--orange)' : 'var(--text-muted)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                ${readyToDuel ? escapeHtml(opponentName) : 'Gegner wählen ↓'}
              </div>
              <div class="text-xs text-muted">Gegner</div>
            </div>
            ${readyToDuel ? renderAvatarHtml(opponentName, opponentAvatar, 'user-avatar-sm') : ''}
          </div>

          <div class="chips-scroll">
            <button class="chip ${!state.useManualOpponent ? 'active' : ''}" data-duel-mode="LIST">Registrierte User (${otherUsers.length})</button>
            <button class="chip ${state.useManualOpponent ? 'active orange' : ''}" data-duel-mode="MANUAL">Gast manuell</button>
          </div>

          ${!state.useManualOpponent ? `
            <input id="duel-search" class="text-input" type="search" placeholder="🔍 Gegner suchen (Name, Login, Team)…" value="${escapeHtml(state.duelSearch)}">
            ${state.allUsersStatus === 'LOADING' ? `
              <div class="text-sm text-muted" style="text-align:center;padding:10px;">Lade registrierte User…</div>
            ` : filteredOpponents.length === 0 ? `
              <div class="callout callout-neutral text-sm text-muted">
                ${state.allUsersStatus !== 'ONLINE'
                  ? 'Offline – User-Liste nicht erreichbar. Wähle oben „Gast manuell“.'
                  : 'Keine passenden anderen registrierten User gefunden.'}
              </div>
            ` : `
              <div class="duel-user-list">
                ${filteredOpponents.map((opp) => {
                  const sel = opp.userKey === state.selectedOpponentKey;
                  const oppFull = ProgressStore.accountFullName(opp);
                  return `
                    <div class="duel-user-row ${sel ? 'selected' : ''}" data-pick-opponent="${escapeHtml(opp.userKey)}">
                      ${renderAvatarHtml(oppFull, opp.avatarBase64, 'user-avatar-sm')}
                      <div class="grow" style="min-width:0;">
                        <div class="fw-bold text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(oppFull)}</div>
                        <div class="text-xs text-muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(opp.username)}${opp.teamName ? ` · ${escapeHtml(opp.teamName)}` : ''}</div>
                      </div>
                      <div class="text-xs fw-extra" style="color:${sel ? 'var(--orange)' : 'var(--primary)'};">${opp.totalScore || 0} Pkt.</div>
                      ${sel ? '<span style="color:var(--orange);font-weight:900;">✓</span>' : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            `}
          ` : `
            <div class="field-group">
              <label class="field-label" for="duel-manual-opp">Name des Gast-Gegners *</label>
              <input id="duel-manual-opp" class="text-input" maxlength="36" placeholder="Name eingeben" value="${escapeHtml(state.manualOpponentName)}">
            </div>
          `}

          ${renderTopicAndCountSelectorHtml()}

          <button class="btn btn-orange btn-full" id="btn-pnp-start" style="padding:13px;" ${readyToDuel ? '' : 'disabled'}>
            ${readyToDuel ? `▶ 1:1 Duell gegen ${escapeHtml(opponentName)} starten` : 'Zuerst Gegner aus Liste wählen'}
          </button>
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

  // --- SUPER-USER ADMIN CONSOLE (Frank.Rueckert) ---
  function renderSuperUserAdminScreen() {
    const au = state.adminUi;
    const q = String(au.search || '').trim().toLowerCase();
    const filtered = (au.users || []).filter((u) => {
      if (!q) return true;
      return `${u.username} ${u.firstName} ${u.lastName} ${u.email} ${u.matriculationNumber} ${u.teamName}`.toLowerCase().includes(q);
    });
    const pendingCount = (au.users || []).filter((u) => u.resetRequestedAt > 0 && u.resetCodeExpiresAt > Date.now()).length;

    return `
      <header class="top-bar">
        <button class="btn-icon" id="admin-back" aria-label="Zurück">←</button>
        <div class="grow">
          <div class="text-xs fw-extra" style="color:var(--orange);">SUPER-USER KONSOLE</div>
          <div class="fw-extra" style="font-size:15px;">Nutzer-Verwaltung (${escapeHtml(state.account.username || 'Frank.Rueckert')})</div>
        </div>
        <button class="btn-icon" id="admin-refresh" aria-label="Aktualisieren" title="Aktualisieren">↻</button>
      </header>
      <main class="screen-body no-tabs">
        <section class="card col" style="gap:8px;">
          <div class="row-between">
            <div class="fw-extra" style="font-size:14.5px;">📧 E-Mail-Reset-Webhook (Google Apps Script)</div>
          </div>
          <div class="text-xs text-muted">
            Optional: Tragen Sie hier die Web-App-URL Ihres Google Apps Scripts (<code>scripts/password_reset_webhook.gs</code>) ein, damit Reset-Codes automatisch per E-Mail an Studierende versendet werden.
          </div>
          <input id="admin-webhook-url" class="text-input" placeholder="https://script.google.com/macros/s/.../exec" value="${escapeHtml(au.webhookUrl || '')}">
          <div class="row-between">
            <span class="text-xs" style="color:var(--emerald);">${escapeHtml(au.webhookSavedMsg || '')}</span>
            <button class="btn btn-primary" id="admin-webhook-save">Webhook speichern</button>
          </div>
        </section>

        <section class="card col" style="gap:8px;">
          <div class="row-between">
            <div class="fw-extra">👥 Alle Accounts (${au.users.length})</div>
            ${pendingCount > 0 ? `<span class="badge-warn">${pendingCount} Passwort-Reset offen</span>` : ''}
          </div>
          <input id="admin-search" class="text-input" type="search" placeholder="🔍 Name, Vorname.Nachname, Matrikelnummer, E-Mail oder Team…" value="${escapeHtml(au.search || '')}">
          ${au.error ? `<div class="field-error">${escapeHtml(au.error)}</div>` : ''}
        </section>

        ${au.loading ? `
          <div class="card text-sm text-muted" style="text-align:center;">Lade alle Nutzerkonten…</div>
        ` : filtered.length === 0 ? `
          <div class="card text-sm text-muted" style="text-align:center;">Keine passenden Nutzer gefunden.</div>
        ` : filtered.map((u) => {
          const isPending = u.resetRequestedAt > 0 && u.resetCodeExpiresAt > Date.now();
          const full = ProgressStore.accountFullName(u);
          const scoreVal = au.scoreInputs[u.userKey] !== undefined ? au.scoreInputs[u.userKey] : String(u.totalScore || 0);
          const passVal = au.passInputs[u.userKey] || '';
          const genCode = au.generatedCodes[u.userKey] || '';
          return `
            <article class="admin-user-card ${isPending ? 'pending-reset' : ''}">
              <div class="row" style="align-items:center;">
                ${renderAvatarHtml(full || u.username, u.avatarBase64, 'user-avatar-sm')}
                <div class="grow">
                  <div class="row" style="gap:6px;flex-wrap:wrap;">
                    <span class="fw-extra">${escapeHtml(u.username)}</span>
                    ${u.role === 'superadmin' ? '<span class="badge-super">SUPER-USER</span>' : ''}
                    ${(u.antiCheatFlags || 0) > 0 ? `<span class="badge-cheat">⚠️ ${u.antiCheatFlags} Anti-Cheat</span>` : ''}
                    ${isPending ? '<span class="badge-warn">Passwort-Reset angefordert</span>' : ''}
                  </div>
                  <div class="text-xs text-muted">${escapeHtml(full)} · Matr.: <b>${escapeHtml(u.matriculationNumber || '–')}</b></div>
                  <div class="text-xs text-muted">${escapeHtml(u.email || 'Keine E-Mail')}${u.teamName ? ` · 🛡️ ${escapeHtml(u.teamName)}` : ''}</div>
                </div>
                <div class="lb-score">
                  <div class="lb-pts">${u.totalScore || 0} Pkt.</div>
                  <div class="lb-grade">${u.gamesPlayed || 0} Spiele</div>
                </div>
              </div>

              <div class="row" style="gap:6px;">
                <input class="text-input grow" type="number" min="0" data-admin-score-inp="${escapeHtml(u.userKey)}" value="${escapeHtml(scoreVal)}" placeholder="Punkte">
                <button class="btn btn-primary" data-admin-score-save="${escapeHtml(u.userKey)}">Punkte setzen</button>
                <button class="btn btn-outline-danger" data-admin-score-zero="${escapeHtml(u.userKey)}">= 0</button>
              </div>

              <div class="row" style="gap:6px;">
                <input class="text-input grow" type="password" data-admin-pass-inp="${escapeHtml(u.userKey)}" value="${escapeHtml(passVal)}" placeholder="Neues Passwort (min. 6)">
                <button class="btn btn-outline" data-admin-pass-save="${escapeHtml(u.userKey)}">Passwort ändern</button>
              </div>

              <div class="admin-actions-row">
                <button class="btn btn-outline-cyan" data-admin-gen-code="${escapeHtml(u.userKey)}">🔑 Reset-Code erzeugen</button>
                ${(genCode && u.email) ? `
                  <a class="btn btn-orange" style="text-decoration:none;" href="mailto:${encodeURIComponent(u.email)}?subject=${encodeURIComponent('ThermoHelper Passwort-Reset-Code')}&body=${encodeURIComponent(`Hallo ${u.username},\n\ndein 6-stelliger Reset-Code lautet: ${genCode}\n(15 Minuten gültig).\n\nViele Grüße\nProf. Dr.-Ing. Frank Rückert`)}">✉️ E-Mail öffnen (${escapeHtml(genCode)})</a>
                ` : genCode ? `<span class="badge-warn">Code: <b>${escapeHtml(genCode)}</b></span>` : ''}
              </div>
            </article>
          `;
        }).join('')}
      </main>
    `;
  }

  // ==================== MASTER RENDER & EVENT BINDING ====================
  function render() {
    if (!DATA) return;
    applyTheme();
    const root = document.getElementById('app');

    if (state.showSuperAdmin && ProgressStore.accountIsSuperAdmin(state.account)) {
      root.innerHTML = renderSuperUserAdminScreen();
    } else if (state.passAndPlay && state.passAndPlay.awaitingHandoff) {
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
          state.quiz.questionShownAtMillis = Date.now();
          state.quiz.selectedDisplayIdx = null;
          state.quiz.showHint = false;
          state.quiz.lastEarnedXp = 0;
          state.quiz.lastMasteryUpdate = null;
          window.scrollTo(0, 0);
          render();
        } else {
          const correctTotal = state.quiz.attempts.filter((a) => a.isCorrect).length;
          if (AntiCheatEngine.requiresEndOfRoundCheck(state.quiz.speedTracker, correctTotal, state.quiz.questions.length)) {
            state.quiz.speedTracker.triggersCount += 1;
            openHumanVerificationModal({
              title: 'Mensch-oder-Maschine-Prüfung',
              reason: 'Auffällig schnelle Gesamtrunde – bitte kurz bestätigen, dass ein Mensch spielt.',
              onVerified: () => {
                if (state.quiz && state.quiz.speedTracker) {
                  state.quiz.speedTracker.verificationsPassed += 1;
                }
                finishCurrentQuiz();
              },
              onFailed: () => {
                if (state.quiz && state.quiz.speedTracker) {
                  state.quiz.speedTracker.blockedByAntiCheat = true;
                }
                finishCurrentQuiz();
              }
            });
          } else {
            finishCurrentQuiz();
          }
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
    // Super-User Admin Console Events
    const adminBack = root.querySelector('#admin-back');
    if (adminBack) adminBack.onclick = () => { state.showSuperAdmin = false; render(); };
    const adminRefresh = root.querySelector('#admin-refresh');
    if (adminRefresh) adminRefresh.onclick = () => loadAdminData(false);
    const adminWebhookInp = root.querySelector('#admin-webhook-url');
    if (adminWebhookInp) adminWebhookInp.oninput = () => { state.adminUi.webhookUrl = adminWebhookInp.value.trim(); };
    const adminWebhookSave = root.querySelector('#admin-webhook-save');
    if (adminWebhookSave) {
      adminWebhookSave.onclick = async () => {
        const st = await HighscoreServerClient.saveResetWebhookUrl(state.adminUi.webhookUrl, SERVER_URL);
        state.adminUi.webhookSavedMsg = st === 'ONLINE' ? '✓ Webhook gespeichert' : '⚠️ Speichern fehlgeschlagen';
        render();
      };
    }
    const adminSearch = root.querySelector('#admin-search');
    if (adminSearch) {
      adminSearch.oninput = () => {
        const pos = adminSearch.selectionStart;
        state.adminUi.search = adminSearch.value;
        render();
        const fresh = document.getElementById('admin-search');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(pos, pos); }
      };
    }
    root.querySelectorAll('[data-admin-score-inp]').forEach((inp) => {
      inp.oninput = () => { state.adminUi.scoreInputs[inp.getAttribute('data-admin-score-inp')] = inp.value; };
    });
    root.querySelectorAll('[data-admin-pass-inp]').forEach((inp) => {
      inp.oninput = () => { state.adminUi.passInputs[inp.getAttribute('data-admin-pass-inp')] = inp.value; };
    });
    root.querySelectorAll('[data-admin-score-save]').forEach((btn) => {
      btn.onclick = async () => {
        const key = btn.getAttribute('data-admin-score-save');
        const val = parseInt(state.adminUi.scoreInputs[key] || '0', 10);
        if (isNaN(val) || val < 0) { showToast('Bitte gültige Punkte >= 0 eingeben.'); return; }
        const res = await HighscoreServerClient.adminSetUserScore(key, val, SERVER_URL);
        if (res.status === 'SUCCESS' && res.account) {
          if (res.account.userKey === state.account.userKey) setSavedAccount(res.account);
          showToast(`Punkte für ${res.account.username} auf ${val} gesetzt.`);
          loadAdminData(true);
        } else {
          showToast('Fehler beim Aktualisieren der Punkte.');
        }
      };
    });
    root.querySelectorAll('[data-admin-score-zero]').forEach((btn) => {
      btn.onclick = async () => {
        const key = btn.getAttribute('data-admin-score-zero');
        const res = await HighscoreServerClient.adminSetUserScore(key, 0, SERVER_URL);
        if (res.status === 'SUCCESS' && res.account) {
          state.adminUi.scoreInputs[key] = '0';
          if (res.account.userKey === state.account.userKey) setSavedAccount(res.account);
          showToast(`Punkte für ${res.account.username} auf 0 zurückgesetzt.`);
          loadAdminData(true);
        } else {
          showToast('Fehler beim Zurücksetzen.');
        }
      };
    });
    root.querySelectorAll('[data-admin-pass-save]').forEach((btn) => {
      btn.onclick = async () => {
        const key = btn.getAttribute('data-admin-pass-save');
        const np = state.adminUi.passInputs[key] || '';
        if (!ChallengeEngine.isValidPassword(np)) { showToast('Passwort muss min. 6 Zeichen haben.'); return; }
        const res = await HighscoreServerClient.adminChangeUserPassword(key, np, SERVER_URL);
        if (res.status === 'SUCCESS' && res.account) {
          state.adminUi.passInputs[key] = '';
          if (res.account.userKey === state.account.userKey) setSavedAccount(res.account);
          showToast(`Passwort für ${res.account.username} geändert.`);
          loadAdminData(true);
        } else {
          showToast('Fehler beim Passwort-Ändern.');
        }
      };
    });
    root.querySelectorAll('[data-admin-gen-code]').forEach((btn) => {
      btn.onclick = async () => {
        const key = btn.getAttribute('data-admin-gen-code');
        const res = await HighscoreServerClient.adminGenerateResetCode(key, SERVER_URL);
        if (res.status === 'SUCCESS' && res.generatedResetCode) {
          state.adminUi.generatedCodes[key] = res.generatedResetCode;
          showToast(res.emailSent
            ? `Code ${res.generatedResetCode} erstellt & per E-Mail gesendet!`
            : `Code ${res.generatedResetCode} erstellt – E-Mail-Button verfügbar.`);
          loadAdminData(true);
        } else {
          showToast('Fehler beim Erzeugen des Reset-Codes.');
        }
      };
    });

    // Auth / Account Card events (shared across Challenge, Result & Profile)
    root.querySelectorAll('[data-auth-screen]').forEach((btn) => {
      btn.onclick = () => {
        state.authUi.mode = btn.getAttribute('data-auth-screen');
        state.authUi.error = null;
        state.authUi.info = null;
        render();
      };
    });
    const authLoginInp = root.querySelector('#auth-login-input');
    if (authLoginInp) authLoginInp.oninput = () => { state.authUi.loginInput = authLoginInp.value; state.authUi.error = null; };
    const authLoginPass = root.querySelector('#auth-login-pass');
    if (authLoginPass) authLoginPass.oninput = () => { state.authUi.loginPassword = authLoginPass.value; state.authUi.error = null; };

    const authFirst = root.querySelector('#auth-first');
    if (authFirst) {
      authFirst.oninput = () => { state.authUi.firstName = authFirst.value.slice(0, 24); state.authUi.error = null; };
    }
    const authLast = root.querySelector('#auth-last');
    if (authLast) {
      authLast.oninput = () => { state.authUi.lastName = authLast.value.slice(0, 24); state.authUi.error = null; };
    }
    const authEmail = root.querySelector('#auth-email');
    if (authEmail) authEmail.oninput = () => { state.authUi.email = authEmail.value.slice(0, 80); state.authUi.error = null; };
    const authMatrikel = root.querySelector('#auth-matrikel');
    if (authMatrikel) authMatrikel.oninput = () => { state.authUi.matriculationNumber = authMatrikel.value.slice(0, 20); state.authUi.error = null; };
    const authRegPass = root.querySelector('#auth-reg-pass');
    if (authRegPass) authRegPass.oninput = () => { state.authUi.password = authRegPass.value.slice(0, 64); state.authUi.error = null; };

    const authAvatarFile = root.querySelector('#auth-avatar-file');
    if (authAvatarFile) {
      authAvatarFile.onchange = async () => {
        const file = authAvatarFile.files && authAvatarFile.files[0];
        if (!file) return;
        try {
          state.authUi.avatarBase64 = await compressAvatarFile(file);
          render();
        } catch (err) {
          state.authUi.error = err.message || 'Bild konnte nicht verarbeitet werden.';
          render();
        }
      };
    }
    const authAvatarRemove = root.querySelector('#auth-avatar-remove');
    if (authAvatarRemove) {
      authAvatarRemove.onclick = () => { state.authUi.avatarBase64 = ''; render(); };
    }

    const authResetLogin = root.querySelector('#auth-reset-login');
    if (authResetLogin) authResetLogin.oninput = () => { state.authUi.resetLoginInput = authResetLogin.value; state.authUi.error = null; };
    const authResetEmail = root.querySelector('#auth-reset-email');
    if (authResetEmail) authResetEmail.oninput = () => { state.authUi.resetEmail = authResetEmail.value; state.authUi.error = null; };
    const authResetCode = root.querySelector('#auth-reset-code');
    if (authResetCode) authResetCode.oninput = () => { state.authUi.resetCode = authResetCode.value.slice(0, 6); state.authUi.error = null; };
    const authResetNewPass = root.querySelector('#auth-reset-newpass');
    if (authResetNewPass) authResetNewPass.oninput = () => { state.authUi.resetNewPassword = authResetNewPass.value.slice(0, 64); state.authUi.error = null; };
    const authResetHaveCode = root.querySelector('#auth-reset-have-code');
    if (authResetHaveCode) authResetHaveCode.onclick = () => { state.authUi.resetStep = 'CODE'; state.authUi.error = null; render(); };
    const authResetBackReq = root.querySelector('#auth-reset-back-req');
    if (authResetBackReq) authResetBackReq.onclick = () => { state.authUi.resetStep = 'REQUEST'; state.authUi.error = null; render(); };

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
      authTeamName.oninput = () => { state.authUi.teamName = authTeamName.value.slice(0, 28); state.authUi.error = null; };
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
      authRollKey.onclick = () => { state.authUi.teamKey = ChallengeEngine.generateTeamKey(); state.authUi.error = null; render(); };
    }
    const authEdit = root.querySelector('#auth-edit');
    if (authEdit) {
      authEdit.onclick = () => { syncAuthUiFromAccount(true); loadRegisteredTeams(); render(); };
    }
    const authJoinTeamBtn = root.querySelector('#auth-join-team-btn');
    if (authJoinTeamBtn) {
      authJoinTeamBtn.onclick = () => {
        syncAuthUiFromAccount(true, 'JOIN');
        state.authUi.teamName = '';
        state.authUi.teamKey = '';
        loadRegisteredTeams(true);
        render();
      };
    }
    const authLeaveTeam = root.querySelector('#auth-leave-team');
    if (authLeaveTeam) {
      authLeaveTeam.onclick = () => {
        openInfoModal(
          'Team wirklich verlassen?',
          `<div class="text-sm">Möchtest du das Team <b>${escapeHtml(state.account.teamName || '')}</b> verlassen? Deine persönlichen Account-Punkte (<b>${state.account.totalScore || 0} Pkt.</b>) bleiben vollständig erhalten.</div>`,
          `<button class="btn btn-outline" id="cancel-leave-team">Abbrechen</button>
           <button class="btn btn-outline-danger" id="confirm-leave-team">Team verlassen</button>`
        );
        document.getElementById('cancel-leave-team').onclick = closeInfoModal;
        document.getElementById('confirm-leave-team').onclick = async () => {
          closeInfoModal();
          const next = {
            ...state.account,
            teamName: '',
            teamKey: '',
            teamScore: 0,
            teamCorrect: 0,
            teamQuestions: 0,
            teamGamesPlayed: 0
          };
          const res = await HighscoreServerClient.updateUserAccount(next, SERVER_URL);
          if (res.status === 'ONLINE' && res.account) {
            setSavedAccount(res.account);
            showToast('Du hast das Team verlassen.');
            render();
          } else {
            showToast('Server nicht erreichbar – bitte Internet prüfen.');
          }
        };
      };
    }
    const authOpenAdmin = root.querySelector('#auth-open-admin');
    if (authOpenAdmin) {
      authOpenAdmin.onclick = () => {
        state.showSuperAdmin = true;
        render();
        loadAdminData(false);
      };
    }
    const authResetScore = root.querySelector('#auth-reset-score');
    if (authResetScore) {
      authResetScore.onclick = () => {
        openInfoModal(
          'Highscore-Punkte auf 0 zurücksetzen?',
          '<div class="text-sm">Deine gespeicherten Account-Punkte (Einzel- und Team-Punkte dieses Accounts) werden dauerhaft auf 0 zurückgesetzt. Deine Lern-XP und Abzeichen bleiben erhalten.</div>',
          `<button class="btn btn-outline" id="cancel-score-zero">Abbrechen</button>
           <button class="btn btn-outline-danger" id="confirm-score-zero">Auf 0 zurücksetzen</button>`
        );
        document.getElementById('cancel-score-zero').onclick = closeInfoModal;
        document.getElementById('confirm-score-zero').onclick = async () => {
          closeInfoModal();
          const res = await HighscoreServerClient.resetUserScore(state.account.userKey, SERVER_URL);
          if (res.status === 'ONLINE' && res.account) {
            setSavedAccount(res.account);
            showToast('Deine Punkte wurden auf 0 zurückgesetzt.');
          } else {
            const localZero = {
              ...state.account,
              totalScore: 0, totalCorrect: 0, totalQuestions: 0, gamesPlayed: 0,
              teamScore: 0, teamCorrect: 0, teamQuestions: 0, teamGamesPlayed: 0
            };
            setSavedAccount(localZero);
            showToast('Offline: Punkte lokal auf 0 gesetzt.');
          }
          render();
        };
      };
    }
    const authLogout = root.querySelector('#auth-logout');
    if (authLogout) {
      authLogout.onclick = () => {
        state.showSuperAdmin = false;
        state.account = ProgressStore.clearUserAccount();
        state.authUi.mode = 'LOGIN';
        state.authUi.loginPassword = '';
        syncAuthUiFromAccount(false, 'NONE');
        showToast('Abgemeldet.');
        render();
      };
    }
    const authCancel = root.querySelector('#auth-cancel');
    if (authCancel) authCancel.onclick = () => { syncAuthUiFromAccount(false); render(); };
    const authCancelBtn = root.querySelector('#auth-cancel-btn');
    if (authCancelBtn) authCancelBtn.onclick = () => { syncAuthUiFromAccount(false); render(); };

    async function resolveTeamFromForm(requireTeam, fullName) {
      const effectiveMode = (requireTeam && state.authUi.teamMode === 'NONE') ? 'JOIN' : state.authUi.teamMode;
      if (effectiveMode === 'NONE') return { ok: true, teamName: '', teamKey: '' };
      const cleanTeam = ChallengeEngine.normalizeTeamName(state.authUi.teamName);
      const cleanKey = ChallengeEngine.normalizeTeamKey(state.authUi.teamKey);
      const slug = ChallengeEngine.teamSlug(cleanTeam);
      if (cleanTeam.length < 2 || !slug) {
        return { ok: false, error: 'Bitte gib einen gültigen Teamnamen ein.' };
      }
      if (!ChallengeEngine.isValidTeamKey(cleanKey)) {
        return { ok: false, error: 'Der Team-Schlüssel muss mindestens 4 Zeichen (Buchstaben/Ziffern) lang sein.' };
      }
      const authRes = effectiveMode === 'CREATE'
        ? await HighscoreServerClient.createTeam(cleanTeam, cleanKey, fullName, SERVER_URL)
        : await HighscoreServerClient.verifyAndJoinTeam(cleanTeam, cleanKey, SERVER_URL);
      if (authRes.status === 'SUCCESS' && authRes.team) {
        ProgressStore.saveVerifiedTeam(authRes.team);
        if (!state.registeredTeams.some((t) => t.slug === authRes.team.slug)) {
          state.registeredTeams = [...state.registeredTeams, authRes.team]
            .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
        }
        return { ok: true, teamName: authRes.team.name, teamKey: cleanKey };
      }
      if (authRes.status === 'INVALID_KEY') return { ok: false, error: `Falscher Team-Schlüssel für „${cleanTeam}“!` };
      if (authRes.status === 'NOT_FOUND') return { ok: false, error: `Team „${cleanTeam}“ existiert noch nicht. Wähle „Neues Team gründen“.` };
      if (authRes.status === 'ALREADY_EXISTS') return { ok: false, error: `Team „${cleanTeam}“ existiert bereits. Wähle „Team beitreten“.` };
      const cached = effectiveMode === 'JOIN' ? ProgressStore.loadVerifiedTeam(slug) : null;
      if (cached && ChallengeEngine.hashTeamKey(slug, cleanKey) === cached.keyHash) {
        return { ok: true, teamName: cached.name, teamKey: cleanKey };
      }
      return { ok: false, error: 'Team konnte nicht geprüft werden (Internet nötig).' };
    }

    async function handlePostLoginSuccess(loggedInAccount) {
      setSavedAccount(loggedInAccount);
      if (state.result && !state.result.autoSubmitted && state.result.correctAnswers > 0 && state.result.roundScore > 0) {
        const r = state.result;
        const grade = r.universityGrade || GamificationEngine.calculateUniversityGrade(r.correctAnswers, r.totalQuestions);
        const cleanTeam = ProgressStore.accountHasTeam(state.account)
          ? ChallengeEngine.normalizeTeamName(state.account.teamName)
          : '';
        const entryId = ChallengeEngine.generateEntryId();
        const globalEntry = {
          playerName: ProgressStore.accountFullName(state.account),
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
          gameMode: r.mode,
          userKey: state.account.userKey || '',
          avatarBase64: state.account.avatarBase64 || ''
        };
        ProgressStore.saveLocalChallengeEntry(globalEntry);
        r.autoSubmitted = true;
        r.entryId = entryId;
        r.syncStatus = 'LOADING';
        render();
        const [creditRes, legacySt] = await Promise.all([
          HighscoreServerClient.creditUserScore(state.account.userKey, r.roundScore, r.correctAnswers, r.totalQuestions, SERVER_URL),
          HighscoreServerClient.postChallengeScore(globalEntry, SERVER_URL)
        ]);
        if (creditRes.account) setSavedAccount(creditRes.account);
        if (state.result && state.result.entryId === entryId) {
          state.result.syncStatus = creditRes.status === 'ONLINE' ? 'ONLINE' : legacySt;
          render();
        }
        showToast(creditRes.status === 'ONLINE' ? `+${r.roundScore} Punkte auf ${state.account.username} gutgeschrieben! 🏆` : `+${r.roundScore} Punkte lokal gespeichert!`);
      } else {
        showToast(`Angemeldet als ${state.account.username}!`);
        render();
      }
    }

    const authLoginSubmit = root.querySelector('#auth-login-submit');
    if (authLoginSubmit) {
      authLoginSubmit.onclick = async () => {
        if (!String(state.authUi.loginInput || '').trim() || !state.authUi.loginPassword) {
          state.authUi.error = 'Bitte Benutzername (Vorname.Nachname) oder E-Mail und Passwort eingeben.';
          render();
          return;
        }
        state.authUi.busy = true;
        state.authUi.error = null;
        render();
        const res = await HighscoreServerClient.loginUser(state.authUi.loginInput, state.authUi.loginPassword, SERVER_URL);
        state.authUi.busy = false;
        if (res.status === 'SUCCESS' && res.account) {
          state.authUi.loginPassword = '';
          await handlePostLoginSuccess(res.account);
        } else if (res.status === 'USER_NOT_FOUND') {
          state.authUi.error = 'Kein Account mit diesem Benutzernamen / E-Mail gefunden. Bitte zuerst registrieren.';
          render();
        } else if (res.status === 'INVALID_PASSWORD') {
          state.authUi.error = 'Falsches Passwort! Bei Bedarf „Passwort?“ nutzen.';
          render();
        } else {
          state.authUi.error = 'Anmeldung fehlgeschlagen (Internetverbindung prüfen).';
          render();
        }
      };
    }

    const authRegHumanBtn = root.querySelector('#auth-reg-human-btn');
    if (authRegHumanBtn) {
      authRegHumanBtn.onclick = () => {
        openHumanVerificationModal({
          title: 'Mensch-Überprüfung',
          reason: 'Zum Schutz gegen KI-Bots und Spam: Gib den Sicherheitscode ein und ziehe den Regler in den grünen Bereich.',
          onVerified: () => {
            state.authUi.regHumanVerified = true;
            state.authUi.error = null;
            render();
          },
          onFailed: () => {
            state.authUi.regHumanVerified = false;
            state.authUi.error = 'Mensch-Überprüfung nicht bestanden. Bitte erneut versuchen.';
            render();
          }
        });
      };
    }

    const authRegisterSubmit = root.querySelector('#auth-register-submit');
    if (authRegisterSubmit) {
      authRegisterSubmit.onclick = async () => {
        const requireTeam = authRegisterSubmit.getAttribute('data-require-team') === '1';
        const cleanFirst = ChallengeEngine.normalizeNamePart(state.authUi.firstName);
        const cleanLast = ChallengeEngine.normalizeNamePart(state.authUi.lastName);
        if (!ChallengeEngine.isValidFullName(cleanFirst, cleanLast)) {
          state.authUi.error = 'Bitte Vor- und Nachnamen angeben (je mindestens 2 Buchstaben).';
          render();
          return;
        }
        if (!ChallengeEngine.isValidEmail(state.authUi.email)) {
          state.authUi.error = 'Bitte eine gültige E-Mail-Adresse für den Passwort-Reset eingeben.';
          render();
          return;
        }
        if (!ChallengeEngine.isValidMatriculationNumber(state.authUi.matriculationNumber)) {
          state.authUi.error = 'Bitte Matrikelnummer eingeben (min. 4 Zeichen).';
          render();
          return;
        }
        if (!ChallengeEngine.isValidPassword(state.authUi.password)) {
          state.authUi.error = 'Das Passwort muss mindestens 6 Zeichen lang sein.';
          render();
          return;
        }
        if (!state.authUi.regHumanVerified) {
          state.authUi.error = 'Bitte bestätige zuerst „Ich bin ein Mensch“.';
          render();
          return;
        }
        state.authUi.busy = true;
        state.authUi.error = null;
        render();

        const teamRes = await resolveTeamFromForm(requireTeam, ChallengeEngine.buildFullName(cleanFirst, cleanLast));
        if (!teamRes.ok) {
          state.authUi.busy = false;
          state.authUi.error = teamRes.error;
          render();
          return;
        }

        const regRes = await HighscoreServerClient.registerUser({
          firstName: cleanFirst,
          lastName: cleanLast,
          email: state.authUi.email,
          matriculationNumber: state.authUi.matriculationNumber,
          rawPassword: state.authUi.password,
          avatarBase64: state.authUi.avatarBase64,
          teamName: teamRes.teamName,
          teamKey: teamRes.teamKey
        }, SERVER_URL);
        state.authUi.busy = false;

        if (regRes.status === 'SUCCESS' && regRes.account) {
          state.authUi.password = '';
          await handlePostLoginSuccess(regRes.account);
        } else if (regRes.status === 'USER_EXISTS') {
          state.authUi.error = `Der Account „${ChallengeEngine.buildUsername(cleanFirst, cleanLast)}“ existiert bereits! Bitte im Tab „Anmelden“ einloggen.`;
          render();
        } else {
          state.authUi.error = 'Registrierung fehlgeschlagen (Internetverbindung prüfen).';
          render();
        }
      };
    }

    const authSaveProfile = root.querySelector('#auth-save-profile');
    if (authSaveProfile) {
      authSaveProfile.onclick = async () => {
        const requireTeam = authSaveProfile.getAttribute('data-require-team') === '1';
        if (!ChallengeEngine.isValidEmail(state.authUi.email)) {
          state.authUi.error = 'Bitte eine gültige E-Mail-Adresse eingeben.';
          render();
          return;
        }
        if (!ChallengeEngine.isValidMatriculationNumber(state.authUi.matriculationNumber)) {
          state.authUi.error = 'Bitte eine gültige Matrikelnummer eingeben.';
          render();
          return;
        }
        state.authUi.busy = true;
        state.authUi.error = null;
        render();

        const teamRes = await resolveTeamFromForm(requireTeam, ProgressStore.accountFullName(state.account));
        if (!teamRes.ok) {
          state.authUi.busy = false;
          state.authUi.error = teamRes.error;
          render();
          return;
        }

        const teamChanged = ChallengeEngine.teamSlug(teamRes.teamName) !== ChallengeEngine.teamSlug(state.account.teamName);
        const updatedLocal = {
          ...state.account,
          email: ChallengeEngine.normalizeEmail(state.authUi.email),
          matriculationNumber: ChallengeEngine.normalizeMatriculationNumber(state.authUi.matriculationNumber),
          avatarBase64: state.authUi.avatarBase64,
          teamName: teamRes.teamName,
          teamKey: teamRes.teamKey,
          teamScore: teamChanged ? 0 : (state.account.teamScore || 0),
          teamCorrect: teamChanged ? 0 : (state.account.teamCorrect || 0),
          teamQuestions: teamChanged ? 0 : (state.account.teamQuestions || 0),
          teamGamesPlayed: teamChanged ? 0 : (state.account.teamGamesPlayed || 0)
        };
        const res = await HighscoreServerClient.updateUserAccount(updatedLocal, SERVER_URL);
        state.authUi.busy = false;
        if (res.status === 'ONLINE' && res.account) {
          setSavedAccount(res.account);
          showToast('Account-Änderungen gespeichert!');
          render();
        } else {
          state.authUi.error = 'Änderungen konnten nicht auf dem Server gespeichert werden.';
          render();
        }
      };
    }

    const authResetRequest = root.querySelector('#auth-reset-request');
    if (authResetRequest) {
      authResetRequest.onclick = async () => {
        state.authUi.busy = true;
        state.authUi.error = null;
        state.authUi.info = null;
        render();
        const res = await HighscoreServerClient.requestPasswordReset(
          state.authUi.resetLoginInput,
          state.authUi.resetEmail,
          SERVER_URL
        );
        state.authUi.busy = false;
        if (res.status === 'SUCCESS') {
          state.authUi.resetStep = 'CODE';
          state.authUi.info = res.emailSent
            ? 'Ein 6-stelliger Reset-Code wurde an deine E-Mail-Adresse gesendet (15 Min. gültig).'
            : 'Anfrage gespeichert! Prüfe deinen Posteingang oder wende dich an Prof. Frank Rückert (Super-User Konsole) für den Reset-Code.';
          render();
        } else if (res.status === 'USER_NOT_FOUND') {
          state.authUi.error = 'Account nicht gefunden.';
          render();
        } else if (res.status === 'EMAIL_MISMATCH') {
          state.authUi.error = 'Die eingegebene E-Mail stimmt nicht mit dem hinterlegten Account überein.';
          render();
        } else {
          state.authUi.error = 'Bitte Benutzername und hinterlegte E-Mail prüfen (Internet erforderlich).';
          render();
        }
      };
    }

    const authResetComplete = root.querySelector('#auth-reset-complete');
    if (authResetComplete) {
      authResetComplete.onclick = async () => {
        state.authUi.busy = true;
        state.authUi.error = null;
        render();
        const res = await HighscoreServerClient.completePasswordReset(
          state.authUi.resetLoginInput,
          state.authUi.resetCode,
          state.authUi.resetNewPassword,
          SERVER_URL
        );
        state.authUi.busy = false;
        if (res.status === 'SUCCESS' && res.account) {
          state.authUi.resetCode = '';
          state.authUi.resetNewPassword = '';
          state.authUi.resetStep = 'REQUEST';
          state.authUi.mode = 'LOGIN';
          await handlePostLoginSuccess(res.account);
        } else if (res.status === 'RESET_CODE_EXPIRED') {
          state.authUi.error = 'Der Reset-Code ist abgelaufen (15 Min.) – bitte neuen Code anfordern.';
          render();
        } else if (res.status === 'INVALID_RESET_CODE') {
          state.authUi.error = 'Falscher Reset-Code.';
          render();
        } else {
          state.authUi.error = 'Bitte gültigen 6-stelligen Code und neues Passwort (min. 6 Zeichen) eingeben.';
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
          e ? e.playerName : (ProgressStore.accountFullName(state.account) || 'Dein Lernteam-Buddy'),
          e ? e.teamName : (ProgressStore.accountHasTeam(state.account) ? state.account.teamName : ''),
          e ? e.correctCount : null,
          e ? e.totalQuestions : null,
          ProgressStore.accountHasTeam(state.account) ? state.account.teamKey : ''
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
        if (state.challengeSubTab === 'PASS_AND_PLAY' && state.allUsersStatus === 'IDLE') loadAllUsersForDuel(true);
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
          ProgressStore.accountFullName(state.account) || 'Dein Lernteam-Buddy',
          ProgressStore.accountHasTeam(state.account) ? state.account.teamName : '',
          null,
          null,
          ProgressStore.accountHasTeam(state.account) ? state.account.teamKey : ''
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
          ProgressStore.accountFullName(state.account) || 'Dein Lernteam-Buddy',
          ProgressStore.accountHasTeam(state.account) ? state.account.teamName : ''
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
          if (cr.isOpenTeamChallenge) {
            const usersRes = await HighscoreServerClient.fetchAllUsers(SERVER_URL);
            if (usersRes.status === 'ONLINE') {
              cr.rankedEntries = ChallengeEngine.buildLeaderboardFromUsers(usersRes.users);
              cr.teamStandingsOverride = ChallengeEngine.buildTeamStandingsFromUsers(usersRes.users);
              cr.syncStatus = 'ONLINE';
              cr.syncMessage = null;
              render();
              return;
            }
          }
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

    // 1:1 Handy-Duell setup events
    const duelRefresh = root.querySelector('#btn-duel-refresh');
    if (duelRefresh) duelRefresh.onclick = () => loadAllUsersForDuel(false);
    root.querySelectorAll('[data-duel-mode]').forEach((btn) => {
      btn.onclick = () => {
        state.useManualOpponent = btn.getAttribute('data-duel-mode') === 'MANUAL';
        render();
      };
    });
    const duelSearch = root.querySelector('#duel-search');
    if (duelSearch) {
      duelSearch.oninput = () => {
        const pos = duelSearch.selectionStart;
        state.duelSearch = duelSearch.value;
        render();
        const fresh = document.getElementById('duel-search');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(pos, pos); }
      };
    }
    root.querySelectorAll('[data-pick-opponent]').forEach((row) => {
      row.onclick = () => {
        state.selectedOpponentKey = row.getAttribute('data-pick-opponent') || '';
        render();
      };
    });
    const duelManualOpp = root.querySelector('#duel-manual-opp');
    if (duelManualOpp) {
      duelManualOpp.oninput = () => {
        state.manualOpponentName = duelManualOpp.value.slice(0, 36);
        const startBtn = root.querySelector('#btn-pnp-start');
        if (startBtn) {
          const clean = ChallengeEngine.normalizePlayerName(state.manualOpponentName);
          startBtn.disabled = !clean;
          startBtn.textContent = clean ? `▶ 1:1 Duell gegen ${clean} starten` : 'Zuerst Gegner aus Liste wählen';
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
      const m = document.getElementById('info-modal');
      if (e.target.id === 'info-modal' && m.dataset.locked !== '1') closeInfoModal();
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

      if (ProgressStore.isAccountRegistered(state.account) && state.account.userKey) {
        HighscoreServerClient.fetchUserByKey(state.account.userKey, SERVER_URL).then((res) => {
          if (res.status === 'ONLINE' && res.account) {
            setSavedAccount(res.account);
            render();
          }
        }).catch(() => {});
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
