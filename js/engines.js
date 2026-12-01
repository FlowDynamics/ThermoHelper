/**
 * ThermoHelper PWA Core Engines
 * 1:1 Port von GamificationEngine.kt, SpacedRepetitionEngine.kt,
 * ChallengeEngine.kt, HighscoreServerClient.kt & ProgressStore.kt.
 * Inklusive exaktem Kotlin XorWowRandom für 100 % identische Raum-Code-
 * & Tages-Challenge-Aufgaben zwischen iPhone und Android!
 */
(function (global) {
  'use strict';

  // --- 1. Exact Java String.hashCode() & Kotlin XorWowRandom ---
  function javaStringHashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
    }
    return h;
  }

  class KotlinXorWowRandom {
    constructor(seed) {
      const seed1 = seed | 0;
      const seed2 = seed1 >> 31;
      this.x = seed1;
      this.y = seed2;
      this.z = 0;
      this.w = 0;
      this.v = ~seed1;
      this.addend = ((seed1 << 10) ^ (seed2 >>> 4)) | 0;
      for (let i = 0; i < 64; i++) {
        this.nextInt();
      }
    }

    nextInt() {
      let t = this.x;
      t = t ^ (t >>> 2);
      this.x = this.y;
      this.y = this.z;
      this.z = this.w;
      const v0 = this.v;
      this.w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4);
      this.v = t | 0;
      this.addend = (this.addend + 362437) | 0;
      return (t + this.addend) | 0;
    }

    nextIntUntil(until) {
      if (until <= 1) return 0;
      if ((until & -until) === until) {
        const bitCount = 31 - Math.clz32(until);
        return bitCount === 0 ? 0 : (this.nextInt() >>> (32 - bitCount));
      }
      let bits, val;
      do {
        bits = this.nextInt() >>> 1;
        val = bits % until;
      } while (((bits - val + (until - 1)) | 0) < 0);
      return val;
    }
  }

  function kotlinShuffle(arr, rng) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i >= 1; i--) {
      const j = rng ? rng.nextIntUntil(i + 1) : Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  // --- Date helpers ---
  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getTodayEpochDay() {
    const now = new Date();
    const utc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.floor(utc / 86400000);
  }

  function getYesterdayKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  // --- 2. Gamification Engine ---
  const DIFFICULTY_XP = { BASIS: 20, ANWENDUNG: 30, TRANSFER: 40 };

  const GamificationEngine = {
    rankForXp(xp, ranks) {
      let best = ranks[0];
      for (const r of ranks) {
        if (xp >= r.minXp) best = r;
      }
      return best;
    },

    levelProgressFraction(xp, ranks) {
      const rank = this.rankForXp(xp, ranks);
      if (rank.nextLevelXp == null) return 1;
      const span = Math.max(1, rank.nextLevelXp - rank.minXp);
      return Math.max(0, Math.min(1, (xp - rank.minXp) / span));
    },

    comboMultiplier(consecutiveCorrect) {
      if (consecutiveCorrect >= 6) return 3.0;
      if (consecutiveCorrect >= 4) return 2.0;
      if (consecutiveCorrect >= 2) return 1.5;
      return 1.0;
    },

    calculateQuestionXp(difficultyId, isCorrect, consecutiveCorrect, usedHint, mode) {
      if (!isCorrect) return 0;
      const base = DIFFICULTY_XP[difficultyId] || 20;
      const mult = this.comboMultiplier(consecutiveCorrect);
      let modeFactor = 1.0;
      if (mode === 'DAILY') modeFactor = 2.0;
      else if (mode === 'EXAM') modeFactor = 1.25;
      else if (mode === 'SMART_REVIEW') modeFactor = 1.2;
      const hintFactor = usedHint ? 0.75 : 1.0;
      return Math.max(10, Math.round(base * mult * modeFactor * hintFactor));
    },

    calculateUniversityGrade(correct, total) {
      const percent = total <= 0 ? 0 : Math.round((correct / total) * 100);
      if (percent >= 95) return { grade: '1,0', gradeText: 'Sehr gut', percentPoints: percent, passed: true, comment: 'Herausragend! Absolut klausurfit auf Bestnoten-Niveau (WIB21-360).' };
      if (percent >= 90) return { grade: '1,3', gradeText: 'Sehr gut', percentPoints: percent, passed: true, comment: 'Exzellentes Verständnis von Energiebilanzen, Kreisprozessen & Entropie!' };
      if (percent >= 85) return { grade: '1,7', gradeText: 'Gut', percentPoints: percent, passed: true, comment: 'Sehr starke Ingenieurleistung – nur kleinste Details fehlen noch.' };
      if (percent >= 80) return { grade: '2,0', gradeText: 'Gut', percentPoints: percent, passed: true, comment: 'Starke Klausurleistung! Du beherrschst die Kernmethoden sicher.' };
      if (percent >= 75) return { grade: '2,3', gradeText: 'Gut', percentPoints: percent, passed: true, comment: 'Solides Fundament in Thermodynamik für Wirtschaftsingenieure.' };
      if (percent >= 70) return { grade: '2,7', gradeText: 'Befriedigend', percentPoints: percent, passed: true, comment: 'Gute Basis – trainiere gezielt Rechen- und Diagrammaufgaben.' };
      if (percent >= 65) return { grade: '3,0', gradeText: 'Befriedigend', percentPoints: percent, passed: true, comment: 'Ordentlich! Vertiefe Kreisprozesse, Wärmeübertrager & Nassdampf.' };
      if (percent >= 60) return { grade: '3,3', gradeText: 'Befriedigend', percentPoints: percent, passed: true, comment: 'Sicher bestanden – nutze das Fehler-Labor für den nächsten Sprung.' };
      if (percent >= 55) return { grade: '3,7', gradeText: 'Ausreichend', percentPoints: percent, passed: true, comment: 'Bestanden – schau dir die „Einfach erklärt“-Karten & Grafiken an.' };
      if (percent >= 50) return { grade: '4,0', gradeText: 'Ausreichend', percentPoints: percent, passed: true, comment: 'Knapp bestanden – wiederhole die schwächeren Kapitel gezielt.' };
      return { grade: '5,0', gradeText: 'Nicht bestanden', percentPoints: percent, passed: false, comment: 'Kein Stress – starte im Lernmodus „Einfach erklärt“ und nutze den Grafik-Atlas!' };
    },

    chapterStars(bestAccuracyPercent) {
      if (bestAccuracyPercent >= 90) return 3;
      if (bestAccuracyPercent >= 75) return 2;
      if (bestAccuracyPercent >= 50) return 1;
      return 0;
    },

    selectDailyChallengeQuestions(allQuestions, daySeed, count = 5) {
      if (allQuestions.length <= count) return allQuestions.slice();
      const rng = new KotlinXorWowRandom(javaStringHashCode(daySeed));
      const d1 = kotlinShuffle(allQuestions.filter((q) => q.domain === 'GRUNDLAGEN_STOFFE'), rng);
      const d2 = kotlinShuffle(allQuestions.filter((q) => q.domain === 'PROZESSE_MASCHINEN'), rng);
      const d3 = kotlinShuffle(allQuestions.filter((q) => q.domain === 'WAERME_ENTROPIE_DAMPF'), rng);
      return kotlinShuffle([...d1.slice(0, 2), ...d2.slice(0, 1), ...d3.slice(0, 2)], rng).slice(0, count);
    },

    selectExamQuestions(allQuestions, count = 15) {
      if (allQuestions.length <= count) return kotlinShuffle(allQuestions, null);
      const d1 = kotlinShuffle(allQuestions.filter((q) => q.domain === 'GRUNDLAGEN_STOFFE'), null);
      const d2 = kotlinShuffle(allQuestions.filter((q) => q.domain === 'PROZESSE_MASCHINEN'), null);
      const d3 = kotlinShuffle(allQuestions.filter((q) => q.domain === 'WAERME_ENTROPIE_DAMPF'), null);
      return kotlinShuffle([...d1.slice(0, 5), ...d2.slice(0, 4), ...d3.slice(0, 6)], null).slice(0, count);
    },

    evaluateNewBadges(progress, chapters, badges) {
      const unlockedNow = [];
      const existing = new Set(progress.unlockedBadgeIds || []);
      const check = (id, cond) => {
        if (cond && !existing.has(id)) {
          const found = badges.find((b) => b.id === id);
          if (found) unlockedNow.push(found);
        }
      };

      const chProg = progress.chapterProgress || {};
      const byDomain = (dom) => chapters.filter((c) => c.domain === dom).map((c) => c.id);
      const gIds = byDomain('GRUNDLAGEN_STOFFE');
      const pIds = byDomain('PROZESSE_MASCHINEN');
      const wIds = byDomain('WAERME_ENTROPIE_DAMPF');
      const highBoxCount = Object.values(progress.questionMastery || {}).filter((m) => (m.box || 0) >= 3).length;

      check('first_spark', progress.totalCorrect >= 1);
      check('chain_5', progress.bestCombo >= 5);
      check('overdrive_10', progress.bestCombo >= 10);
      check('grundlagen_pro', gIds.every((id) => ((chProg[id] && chProg[id].completions) || 0) >= 1));
      check('prozesse_pro', pIds.every((id) => ((chProg[id] && chProg[id].completions) || 0) >= 1));
      check('waerme_dampf_pro', wIds.every((id) => ((chProg[id] && chProg[id].completions) || 0) >= 1));
      check('top_grade', progress.bestExamPercent >= 90);
      check('xp_1000', progress.totalXp >= 1000);
      check('klausur_ready', chapters.every((c) => this.chapterStars((chProg[c.id] && chProg[c.id].bestAccuracyPercent) || 0) >= 2));
      check('mistake_crusher', progress.fixedMistakesCount >= 3);
      check('study_explorer', (progress.studiedLessonIds || []).length >= 8);
      check('spaced_master', highBoxCount >= 12 || progress.smartReviewsCompleted >= 3);

      return unlockedNow;
    }
  };

  // --- 3. Spaced Repetition Engine (5-Box Leitner) ---
  const SpacedRepetitionEngine = {
    MAX_BOX: 4,

    boxLabel(box) {
      if (box === 0) return 'Neu';
      if (box === 1) return 'Stufe 1 · Geübt';
      if (box === 2) return 'Stufe 2 · Gefestigt';
      if (box === 3) return 'Stufe 3 · Sicher';
      return 'Klausur-Meister';
    },

    intervalDaysForBox(box) {
      if (box <= 1) return 1;
      if (box === 2) return 3;
      if (box === 3) return 7;
      return 14;
    },

    updateMastery(current, attempt, todayEpochDay) {
      const prev = current || {
        questionId: attempt.questionId,
        box: 0,
        attempts: 0,
        correctCount: 0,
        nextReviewEpochDay: 0,
        lastAnsweredEpochDay: 0
      };
      const oldBox = prev.box || 0;
      let newBox, nextReviewDays;
      if (attempt.isCorrect) {
        if (attempt.usedHint) {
          newBox = oldBox === 0 ? 1 : oldBox;
          nextReviewDays = 1;
        } else {
          newBox = Math.min(this.MAX_BOX, oldBox + 1);
          nextReviewDays = this.intervalDaysForBox(newBox);
        }
      } else {
        newBox = 1;
        nextReviewDays = 0;
      }

      const updated = {
        questionId: attempt.questionId,
        box: newBox,
        attempts: (prev.attempts || 0) + 1,
        correctCount: (prev.correctCount || 0) + (attempt.isCorrect ? 1 : 0),
        nextReviewEpochDay: todayEpochDay + nextReviewDays,
        lastAnsweredEpochDay: todayEpochDay
      };

      return {
        mastery: updated,
        summary: { questionId: attempt.questionId, oldBox, newBox, nextReviewDays }
      };
    },

    isDueForReview(mastery, todayEpochDay) {
      if (!mastery || !mastery.box) return false;
      return (mastery.nextReviewEpochDay || 0) <= todayEpochDay;
    },

    countDueQuestions(allQuestions, masteryMap, todayEpochDay) {
      let c = 0;
      for (const q of allQuestions) {
        if (this.isDueForReview(masteryMap[q.id], todayEpochDay)) c++;
      }
      return c;
    },

    selectSmartReviewQuestions(allQuestions, masteryMap, wrongIds, todayEpochDay, maxCount = 8) {
      const byId = new Map(allQuestions.map((q) => [q.id, q]));
      const picked = [];
      const pickedIds = new Set();

      // 1. Wrong questions first
      const wrongList = (wrongIds || [])
        .map((id) => byId.get(id))
        .filter(Boolean)
        .sort((a, b) => ((masteryMap[a.id]?.box || 0) - (masteryMap[b.id]?.box || 0)));
      for (const q of wrongList) {
        if (picked.length < maxCount && !pickedIds.has(q.id)) {
          picked.push(q);
          pickedIds.add(q.id);
        }
      }

      // 2. Due Leitner questions
      const dueList = allQuestions
        .filter((q) => !pickedIds.has(q.id) && this.isDueForReview(masteryMap[q.id], todayEpochDay))
        .sort((a, b) => {
          const ma = masteryMap[a.id];
          const mb = masteryMap[b.id];
          return (ma?.box || 0) - (mb?.box || 0) || (ma?.nextReviewEpochDay || 0) - (mb?.nextReviewEpochDay || 0);
        });
      for (const q of dueList) {
        if (picked.length < maxCount) {
          picked.push(q);
          pickedIds.add(q.id);
        }
      }

      // 3. Low-mastery practiced questions (Box 1..3)
      const lowList = allQuestions
        .filter((q) => {
          const box = masteryMap[q.id]?.box || 0;
          return !pickedIds.has(q.id) && box >= 1 && box <= 3;
        })
        .sort((a, b) => {
          const ma = masteryMap[a.id];
          const mb = masteryMap[b.id];
          return (ma?.box || 0) - (mb?.box || 0) || (ma?.lastAnsweredEpochDay || 0) - (mb?.lastAnsweredEpochDay || 0);
        });
      for (const q of lowList) {
        if (picked.length < maxCount) {
          picked.push(q);
          pickedIds.add(q.id);
        }
      }

      return picked;
    },

    computeExamReadinessPercent(questions, masteryMap) {
      if (!questions || questions.length === 0) return 0;
      let sum = 0;
      for (const q of questions) {
        const b = Math.max(0, Math.min(this.MAX_BOX, (masteryMap[q.id]?.box || 0)));
        sum += b;
      }
      return Math.round((sum / (questions.length * this.MAX_BOX)) * 100);
    },

    buildAnalytics(allQuestions, chapters, domains, difficulties, progress, todayEpochDay) {
      const mastery = progress.questionMastery || {};
      const wrongSet = new Set(progress.wrongQuestionIds || []);
      const readiness = this.computeExamReadinessPercent(allQuestions, mastery);
      const dueCount = this.countDueQuestions(allQuestions, mastery, todayEpochDay);

      const boxCounts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 };
      for (const q of allQuestions) {
        const b = Math.max(0, Math.min(4, mastery[q.id]?.box || 0));
        boxCounts[b]++;
      }

      const domainStats = domains.map((d) => {
        const domQs = allQuestions.filter((q) => q.domain === d.id);
        const attempts = domQs.reduce((s, q) => s + (mastery[q.id]?.attempts || 0), 0);
        const correct = domQs.reduce((s, q) => s + (mastery[q.id]?.correctCount || 0), 0);
        return {
          domain: d,
          attempts,
          correct,
          accuracyPercent: attempts > 0 ? Math.floor((correct / attempts) * 100) : 0,
          masteryPercent: this.computeExamReadinessPercent(domQs, mastery)
        };
      });

      const difficultyStats = difficulties.map((diff) => {
        const diffQs = allQuestions.filter((q) => q.difficulty === diff.id);
        const attempts = diffQs.reduce((s, q) => s + (mastery[q.id]?.attempts || 0), 0);
        const correct = diffQs.reduce((s, q) => s + (mastery[q.id]?.correctCount || 0), 0);
        return {
          difficulty: diff,
          attempts,
          correct,
          accuracyPercent: attempts > 0 ? Math.floor((correct / attempts) * 100) : 0
        };
      });

      const history = progress.sessionHistory || [];
      let trendDeltaPercent = null;
      if (history.length >= 2) {
        const mid = Math.floor(history.length / 2);
        const olderAvg = history.slice(0, mid).reduce((s, h) => s + h.accuracyPercent, 0) / mid;
        const recent = history.slice(mid);
        const recentAvg = recent.reduce((s, h) => s + h.accuracyPercent, 0) / recent.length;
        trendDeltaPercent = Math.round(recentAvg - olderAvg);
      }

      let weakestChapter = null;
      let weakestScore = Infinity;
      for (const ch of chapters) {
        const chQs = allQuestions.filter((q) => q.chapterId === ch.id);
        const chMastery = this.computeExamReadinessPercent(chQs, mastery);
        const wrongInCh = chQs.filter((q) => wrongSet.has(q.id)).length;
        const score = chMastery - wrongInCh * 12;
        if (score < weakestScore) {
          weakestScore = score;
          weakestChapter = ch;
        }
      }

      let recommendationText;
      if (progress.totalAnswered === 0) {
        recommendationText = 'Starte mit Kapitel 0 oder 1 im Lernmodus „Einfach erklärt“ oder erkunde den Grafik-Atlas – nach jeder Runde baut sich dein Lernverlauf auf!';
      } else if (wrongSet.size > 0) {
        recommendationText = `Du hast ${wrongSet.size} offene Fehler. Starte die Smart-Wiederholung, um sie direkt im Langzeitgedächtnis zu festigen!`;
      } else if (dueCount > 0) {
        recommendationText = `${dueCount} Aufgaben sind laut Leitner-Plan heute fällig – eine kurze Wiederholung sichert sie für die Klausur!`;
      } else if (weakestChapter && this.computeExamReadinessPercent(allQuestions.filter((q) => q.chapterId === weakestChapter.id), mastery) < 75) {
        recommendationText = `Größtes Wachstumspotenzial: Kapitel ${weakestChapter.chapterNumber} („${weakestChapter.title}“). Schau dir zuerst die Lernkarten an!`;
      } else {
        recommendationText = 'Top Lernstand! Teste dich regelmäßig im WIB21-360 Klausur-Simulator auf eine stabile 1,0 bis 1,7.';
      }

      return {
        examReadinessPercent: readiness,
        dueReviewCount: dueCount,
        boxCounts,
        domainStats,
        difficultyStats,
        trendDeltaPercent,
        weakestChapter,
        recommendationText
      };
    }
  };

  // --- 4. Challenge Engine ---
  const ChallengeEngine = {
    OPEN_TEAM_CHALLENGE_CODE: 'WIB21-TEAM',
    CODE_PREFIXES: ['THERM', 'CARN', 'OTTO', 'WIB21', 'DAMPF', 'EXERG'],
    TOPIC_FILTERS: [
      { id: 'ALL', label: 'Alle Kapitel (K0–K8)', shortLabel: 'Alle (K0–K8)' },
      { id: 'GRUNDLAGEN', label: 'Grundlagen & Stoffe (K0–K2)', shortLabel: 'K0–K2' },
      { id: 'PROZESSE', label: 'Prozesse & Maschinen (K3–K4)', shortLabel: 'K3–K4' },
      { id: 'WAERME_DAMPF', label: 'Wärme, Entropie & Dampf (K5–K8)', shortLabel: 'K5–K8' }
    ],

    normalizeRoomCode(raw) {
      return String(raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 14);
    },

    normalizePlayerName(raw) {
      return String(raw || '').trim().replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').slice(0, 20);
    },

    normalizeTeamName(raw) {
      return String(raw || '').trim().replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').slice(0, 22);
    },

    generateRoomCode() {
      const prefix = this.CODE_PREFIXES[Math.floor(Math.random() * this.CODE_PREFIXES.length)];
      const num = 100 + Math.floor(Math.random() * 899);
      return `${prefix}-${num}`;
    },

    selectChallengeQuestions(allQuestions, roomCode, topicFilterId, count) {
      const normalizedCode = this.normalizeRoomCode(roomCode) || 'THERM-100';
      const seed = javaStringHashCode(`${normalizedCode}|${topicFilterId}|${count}`);
      const rng = new KotlinXorWowRandom(seed);

      let pool;
      if (topicFilterId === 'GRUNDLAGEN') pool = allQuestions.filter((q) => q.domain === 'GRUNDLAGEN_STOFFE');
      else if (topicFilterId === 'PROZESSE') pool = allQuestions.filter((q) => q.domain === 'PROZESSE_MASCHINEN');
      else if (topicFilterId === 'WAERME_DAMPF') pool = allQuestions.filter((q) => q.domain === 'WAERME_ENTROPIE_DAMPF');
      else pool = allQuestions;

      if (pool.length <= count) return kotlinShuffle(pool, rng);

      if (topicFilterId === 'ALL') {
        const d1 = kotlinShuffle(pool.filter((q) => q.domain === 'GRUNDLAGEN_STOFFE'), rng);
        const d2 = kotlinShuffle(pool.filter((q) => q.domain === 'PROZESSE_MASCHINEN'), rng);
        const d3 = kotlinShuffle(pool.filter((q) => q.domain === 'WAERME_ENTROPIE_DAMPF'), rng);
        const third = Math.floor(count / 3);
        const rem = count - third * 3;
        return kotlinShuffle([...d1.slice(0, third), ...d2.slice(0, third), ...d3.slice(0, third + rem)], rng);
      }
      return kotlinShuffle(pool, rng).slice(0, count);
    },

    calculateChallengeScore(correctCount, totalQuestions, maxCombo, durationSeconds) {
      if (correctCount <= 0 || totalQuestions <= 0) return 0;
      const base = correctCount * 100;
      const ratio = correctCount / totalQuestions;
      const accuracyBonus = correctCount === totalQuestions ? 150 : (ratio >= 0.8 ? 75 : 0);
      const comboBonus = maxCombo * 15;
      const clampedDur = Math.max(1, durationSeconds);
      const rawSpeed = Math.max(0, Math.min(120, 120 - Math.floor(clampedDur / 3)));
      const speedBonus = Math.round(rawSpeed * ratio);
      return base + accuracyBonus + comboBonus + speedBonus;
    },

    entryAccuracyPercent(entry) {
      if (!entry.totalQuestions || entry.totalQuestions <= 0) return 0;
      return Math.floor((entry.correctCount / entry.totalQuestions) * 100);
    },

    rankEntries(entries, deduplicateByName = true) {
      const sorted = entries.slice().sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
        if (a.durationSeconds !== b.durationSeconds) return a.durationSeconds - b.durationSeconds;
        return (a.timestampMillis || 0) - (b.timestampMillis || 0);
      });
      if (!deduplicateByName) return sorted;

      const seen = new Set();
      return sorted.filter((e) => {
        const key = String(e.playerName || '').trim().toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },

    aggregateTeamStandings(entries, mode = 'TOTAL_SCORE') {
      const groups = new Map();
      for (const raw of entries) {
        const cleanTeam = this.normalizeTeamName(raw.teamName);
        if (!cleanTeam) continue;
        const key = cleanTeam.toLowerCase();
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push({ ...raw, teamName: cleanTeam });
      }

      const standings = [];
      for (const teamRaw of groups.values()) {
        const bestPerMember = this.rankEntries(teamRaw, true);
        if (bestPerMember.length === 0) continue;

        const counts = new Map();
        for (const e of teamRaw) {
          counts.set(e.teamName, (counts.get(e.teamName) || 0) + 1);
        }
        let displayTeamName = bestPerMember[0].teamName;
        let maxCnt = -1;
        for (const [name, cnt] of counts.entries()) {
          if (cnt > maxCnt) { maxCnt = cnt; displayTeamName = name; }
        }

        const totalScore = bestPerMember.reduce((s, e) => s + e.score, 0);
        const averageScore = Math.round(totalScore / bestPerMember.length);
        const averageAccuracyPercent = Math.round(
          bestPerMember.reduce((s, e) => s + this.entryAccuracyPercent(e), 0) / bestPerMember.length
        );
        const top = bestPerMember[0];

        standings.push({
          teamName: displayTeamName,
          memberCount: bestPerMember.length,
          totalScore,
          averageScore,
          averageAccuracyPercent,
          bestMemberName: top.playerName,
          bestMemberScore: top.score,
          members: bestPerMember
        });
      }

      standings.sort((a, b) => {
        if (mode === 'AVERAGE_SCORE') {
          if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
          if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
          if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
          return a.teamName.localeCompare(b.teamName);
        }
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (b.averageScore !== a.averageScore) return b.averageScore - a.averageScore;
        if (b.averageAccuracyPercent !== a.averageAccuracyPercent) return b.averageAccuracyPercent - a.averageAccuracyPercent;
        return a.teamName.localeCompare(b.teamName);
      });

      return standings;
    },

    buildShareInviteText(roomCode, topicFilterId, questionCount, playerName, teamName = '', correctCount = null, totalQuestions = null) {
      const tf = this.TOPIC_FILTERS.find((t) => t.id === topicFilterId) || this.TOPIC_FILTERS[0];
      const teamSuffix = teamName ? ` (${teamName})` : '';
      const scoreLine = (correctCount != null && totalQuestions != null)
        ? `Ich habe ${correctCount}/${totalQuestions} Aufgaben richtig gelöst – schaffst du mehr? 🔥⚙️\n`
        : 'Tritt unserer Thermodynamik-Challenge (htw saar WIB21-360) bei! 🔥⚙️\n';
      let out = `ThermoHelper Team-Challenge von ${playerName}${teamSuffix}!\n${scoreLine}`;
      if (roomCode === this.OPEN_TEAM_CHALLENGE_CODE) {
        out += 'Modus: Offene Team-Challenge für alle Teilnehmer\n';
        if (teamName) out += `Mein Team: ${teamName}\n`;
      } else {
        out += `Challenge-Code: ${roomCode}\n`;
      }
      out += `Bereich: ${tf.shortLabel} (${questionCount} Aufgaben)\n`;
      const appUrl = (typeof location !== 'undefined' && location.href.startsWith('http')) ? location.href.split('#')[0] : '';
      out += appUrl ? `Jetzt mitspielen (Android & iPhone): ${appUrl}` : 'Öffne in der ThermoHelper-App den Tab „Challenge“!';
      return out;
    }
  };

  // --- 5. Shared Firebase Highscore Server Client (EXACT Android Backend!) ---
  const HighscoreServerClient = {
    DEFAULT_BASE_URL: 'https://grill-simulator-52911987-default-rtdb.europe-west1.firebasedatabase.app/thermohelper',
    TIMEOUT_MS: 6500,

    _endpointFor(roomCode, baseUrl) {
      const cleanBase = (baseUrl || this.DEFAULT_BASE_URL).replace(/\/+$/, '');
      if (roomCode === 'GLOBAL') return `${cleanBase}/leaderboard.json`;
      if (roomCode === ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE) return `${cleanBase}/team_challenge.json`;
      const safeRoom = ChallengeEngine.normalizeRoomCode(roomCode) || 'OPEN';
      return `${cleanBase}/challenges/${safeRoom}.json`;
    },

    async postChallengeScore(entry, baseUrl = this.DEFAULT_BASE_URL) {
      const endpoint = this._endpointFor(entry.roomCode, baseUrl);
      const payload = {
        name: entry.playerName,
        team: entry.teamName || '',
        correct: entry.correctCount,
        total: entry.totalQuestions,
        points: entry.score,
        grade: entry.gradeText || '–',
        durationSec: entry.durationSeconds,
        timestamp: entry.timestampMillis,
        roomCode: entry.roomCode
      };

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=UTF-8' },
          body: JSON.stringify(payload),
          signal: ctrl.signal
        });
        if (res.ok) return 'ONLINE';
        if (res.status === 401 || res.status === 403) return 'AUTH_REQUIRED';
        return 'OFFLINE_LOCAL';
      } catch (_err) {
        return 'OFFLINE_LOCAL';
      } finally {
        clearTimeout(timer);
      }
    },

    async fetchGlobalLeaderboard(baseUrl = this.DEFAULT_BASE_URL) {
      return this._fetchEntries(this._endpointFor('GLOBAL', baseUrl), 'GLOBAL', true);
    },

    async fetchTeamChallengeEntries(baseUrl = this.DEFAULT_BASE_URL) {
      return this._fetchEntries(
        this._endpointFor(ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE, baseUrl),
        ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE,
        false
      );
    },

    async fetchChallengeRoom(roomCode, baseUrl = this.DEFAULT_BASE_URL) {
      if (roomCode === ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE) {
        return this.fetchTeamChallengeEntries(baseUrl);
      }
      const safeRoom = ChallengeEngine.normalizeRoomCode(roomCode) || 'OPEN';
      return this._fetchEntries(this._endpointFor(safeRoom, baseUrl), safeRoom, true);
    },

    async _fetchEntries(endpoint, fallbackRoom, deduplicateByName) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
      try {
        const res = await fetch(endpoint, { method: 'GET', cache: 'no-store', signal: ctrl.signal });
        if (res.status === 401 || res.status === 403) {
          return {
            entries: [],
            status: 'AUTH_REQUIRED',
            message: 'Firebase-Pfad /thermohelper noch nicht freigegeben (lokale Speicherung aktiv).'
          };
        }
        if (!res.ok) {
          return {
            entries: [],
            status: 'OFFLINE_LOCAL',
            message: `Server antwortet mit HTTP ${res.status} (lokale Daten werden angezeigt).`
          };
        }
        const data = await res.json();
        const list = this.parseFirebaseEntries(data, fallbackRoom);
        return {
          entries: ChallengeEngine.rankEntries(list, deduplicateByName),
          status: 'ONLINE',
          message: null
        };
      } catch (_err) {
        return {
          entries: [],
          status: 'OFFLINE_LOCAL',
          message: 'Offline-Modus aktiv – lokale Challenge-Ergebnisse werden angezeigt.'
        };
      } finally {
        clearTimeout(timer);
      }
    },

    parseFirebaseEntries(root, fallbackRoom) {
      if (!root || typeof root !== 'object') return [];
      const result = [];
      for (const key of Object.keys(root)) {
        const item = root[key];
        if (!item || typeof item !== 'object') continue;
        const name = String(item.name || '').trim();
        if (!name) continue;
        result.push({
          playerName: name,
          correctCount: Number(item.correct) || 0,
          totalQuestions: Math.max(1, Number(item.total) || 10),
          score: Number(item.points) || 0,
          gradeText: String(item.grade || '–'),
          durationSeconds: Number(item.durationSec) || 60,
          timestampMillis: Number(item.timestamp) || 0,
          roomCode: String(item.roomCode || fallbackRoom),
          teamName: String(item.team || '').trim()
        });
      }
      return result;
    }
  };

  // --- 6. Local Progress Store (localStorage) ---
  const STORAGE_KEYS = {
    PROGRESS: 'thermohelper_progress_v1',
    PLAYER: 'thermohelper_player_v1',
    TEAM: 'thermohelper_team_v1',
    ROOMS: 'thermohelper_recent_rooms_v1',
    ENTRIES: 'thermohelper_local_entries_v1',
    INSTALL_DISMISSED: 'thermohelper_ios_tip_dismissed_v1'
  };

  function defaultProgress() {
    return {
      totalXp: 0,
      streakDays: 0,
      lastPracticeDay: '',
      bestCombo: 0,
      totalAnswered: 0,
      totalCorrect: 0,
      bestExamPercent: -1,
      dailyCompletedDay: '',
      chapterProgress: {},
      studiedLessonIds: [],
      questionMastery: {},
      sessionHistory: [],
      wrongQuestionIds: [],
      fixedMistakesCount: 0,
      smartReviewsCompleted: 0,
      unlockedBadgeIds: [],
      darkModeEnabled: false,
      simpleModePreferred: true
    };
  }

  const ProgressStore = {
    loadProgress() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
        if (!raw) return defaultProgress();
        return { ...defaultProgress(), ...JSON.parse(raw) };
      } catch (_) {
        return defaultProgress();
      }
    },

    saveProgress(progress) {
      try {
        localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
      } catch (_) {}
      return progress;
    },

    resetProgress() {
      const fresh = defaultProgress();
      this.saveProgress(fresh);
      return fresh;
    },

    loadPlayerName() {
      return localStorage.getItem(STORAGE_KEYS.PLAYER) || '';
    },
    savePlayerName(name) {
      localStorage.setItem(STORAGE_KEYS.PLAYER, ChallengeEngine.normalizePlayerName(name));
    },

    loadTeamName(fallback = 'Team Carnot') {
      return localStorage.getItem(STORAGE_KEYS.TEAM) || fallback;
    },
    saveTeamName(team) {
      localStorage.setItem(STORAGE_KEYS.TEAM, ChallengeEngine.normalizeTeamName(team));
    },

    loadRecentRoomCodes() {
      try {
        return JSON.parse(localStorage.getItem(STORAGE_KEYS.ROOMS) || '[]');
      } catch (_) {
        return [];
      }
    },

    saveRecentRoomCode(code) {
      const norm = ChallengeEngine.normalizeRoomCode(code);
      if (!norm || norm === ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE) return;
      const list = [norm, ...this.loadRecentRoomCodes().filter((c) => c !== norm)].slice(0, 6);
      try { localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(list)); } catch (_) {}
    },

    loadLocalEntriesForRoom(roomCode) {
      try {
        const all = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENTRIES) || '{}');
        return Array.isArray(all[roomCode]) ? all[roomCode] : [];
      } catch (_) {
        return [];
      }
    },

    saveLocalChallengeEntry(entry) {
      try {
        const all = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENTRIES) || '{}');
        const list = Array.isArray(all[entry.roomCode]) ? all[entry.roomCode] : [];
        list.push(entry);
        all[entry.roomCode] = list.slice(-50);
        localStorage.setItem(STORAGE_KEYS.ENTRIES, JSON.stringify(all));
      } catch (_) {}
    },

    isIosTipDismissed() {
      return localStorage.getItem(STORAGE_KEYS.INSTALL_DISMISSED) === '1';
    },

    dismissIosTip() {
      localStorage.setItem(STORAGE_KEYS.INSTALL_DISMISSED, '1');
    },

    markLessonStudied(current, lessonId, chapters, badges) {
      const studied = new Set(current.studiedLessonIds || []);
      if (studied.has(lessonId)) return current;
      studied.add(lessonId);
      const next = {
        ...current,
        studiedLessonIds: Array.from(studied),
        totalXp: (current.totalXp || 0) + 15
      };
      const newBadges = GamificationEngine.evaluateNewBadges(next, chapters, badges);
      if (newBadges.length > 0) {
        next.unlockedBadgeIds = Array.from(new Set([...(next.unlockedBadgeIds || []), ...newBadges.map((b) => b.id)]));
      }
      return this.saveProgress(next);
    },

    recordSessionResult(current, opts, allQuestions, chapters, badges) {
      const { mode, chapterId, attempts, xpEarned, maxComboInSession, examPercent } = opts;
      const todayKey = getTodayKey();
      const todayEpochDay = getTodayEpochDay();

      const oldReadinessPercent = SpacedRepetitionEngine.computeExamReadinessPercent(allQuestions, current.questionMastery || {});

      // Streak
      let streakDays = current.streakDays || 0;
      if (current.lastPracticeDay !== todayKey) {
        streakDays = current.lastPracticeDay === getYesterdayKey() ? streakDays + 1 : 1;
      }

      const mastery = { ...(current.questionMastery || {}) };
      const wrongSet = new Set(current.wrongQuestionIds || []);
      let fixedMistakesCount = current.fixedMistakesCount || 0;
      let leveledUpCount = 0;

      for (const att of attempts) {
        const prev = mastery[att.questionId];
        const { mastery: updated, summary } = SpacedRepetitionEngine.updateMastery(prev, att, todayEpochDay);
        mastery[att.questionId] = updated;
        if (summary.newBox > summary.oldBox) leveledUpCount++;
        if (att.isCorrect) {
          if (wrongSet.has(att.questionId)) {
            wrongSet.delete(att.questionId);
            fixedMistakesCount++;
          }
        } else {
          wrongSet.add(att.questionId);
        }
      }

      const correctCount = attempts.filter((a) => a.isCorrect).length;
      const totalCount = attempts.length;
      const accuracyPercent = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

      // Chapter progress
      const chapterProgress = { ...(current.chapterProgress || {}) };
      if (chapterId) {
        const prevCh = chapterProgress[chapterId] || { bestAccuracyPercent: 0, solvedQuestionIds: [], completions: 0 };
        const solvedSet = new Set(prevCh.solvedQuestionIds || []);
        for (const a of attempts) {
          if (a.isCorrect) solvedSet.add(a.questionId);
        }
        chapterProgress[chapterId] = {
          bestAccuracyPercent: Math.max(prevCh.bestAccuracyPercent || 0, accuracyPercent),
          solvedQuestionIds: Array.from(solvedSet),
          completions: (prevCh.completions || 0) + 1
        };
      }

      // Session history (last 30)
      const sessionHistory = [
        ...(current.sessionHistory || []),
        {
          epochDay: todayEpochDay,
          mode,
          accuracyPercent,
          correctCount,
          totalCount,
          examPercent: examPercent != null ? examPercent : null
        }
      ].slice(-30);

      const next = {
        ...current,
        totalXp: (current.totalXp || 0) + xpEarned,
        streakDays,
        lastPracticeDay: todayKey,
        bestCombo: Math.max(current.bestCombo || 0, maxComboInSession),
        totalAnswered: (current.totalAnswered || 0) + totalCount,
        totalCorrect: (current.totalCorrect || 0) + correctCount,
        bestExamPercent: examPercent != null ? Math.max(current.bestExamPercent ?? -1, examPercent) : (current.bestExamPercent ?? -1),
        dailyCompletedDay: mode === 'DAILY' ? todayKey : current.dailyCompletedDay,
        chapterProgress,
        questionMastery: mastery,
        sessionHistory,
        wrongQuestionIds: Array.from(wrongSet),
        fixedMistakesCount,
        smartReviewsCompleted: (current.smartReviewsCompleted || 0) + (mode === 'SMART_REVIEW' ? 1 : 0)
      };

      const newBadges = GamificationEngine.evaluateNewBadges(next, chapters, badges);
      if (newBadges.length > 0) {
        next.unlockedBadgeIds = Array.from(new Set([...(next.unlockedBadgeIds || []), ...newBadges.map((b) => b.id)]));
      }

      const newReadinessPercent = SpacedRepetitionEngine.computeExamReadinessPercent(allQuestions, mastery);
      this.saveProgress(next);

      return {
        updatedProgress: next,
        newBadges,
        leveledUpCount,
        oldReadinessPercent,
        newReadinessPercent
      };
    }
  };

  global.ThermoEngines = {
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
  };
})(window);
