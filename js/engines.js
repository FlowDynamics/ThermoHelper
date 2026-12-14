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

  // --- Synchronous Pure-JS SHA-256 (UTF-8 -> lowercase hex, identical to Java MessageDigest("SHA-256")) ---
  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str));
    }
    const encoded = unescape(encodeURIComponent(String(str)));
    const out = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) out[i] = encoded.charCodeAt(i);
    return out;
  }

  function sha256Hex(str) {
    const bytes = utf8Bytes(str);
    const bitLen = bytes.length * 8;
    const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
    const msg = new Uint8Array(padLen);
    msg.set(bytes);
    msg[bytes.length] = 0x80;
    const dv = new DataView(msg.buffer);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    const rotr = (x, n) => (x >>> n) | (x << (32 - n));

    for (let offset = 0; offset < padLen; offset += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(offset + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map((v) => (v >>> 0).toString(16).padStart(8, '0'))
      .join('');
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
    SUPER_USER_KEY: 'frank_rueckert',
    SUPER_USER_USERNAME: 'Frank.Rueckert',
    RESET_CODE_VALIDITY_MS: 15 * 60 * 1000,
    PASSWORD_HASH_ITERATIONS: 1000,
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

    normalizeNamePart(raw) {
      return String(raw || '').trim().replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').slice(0, 24);
    },

    isValidNamePart(raw) {
      const norm = this.normalizeNamePart(raw);
      if (norm.length < 2) return false;
      const letters = norm.match(/\p{L}/gu);
      return !!letters && letters.length >= 2;
    },

    buildFullName(firstName, lastName) {
      const first = this.normalizeNamePart(firstName);
      const last = this.normalizeNamePart(lastName);
      return (first && last) ? `${first} ${last}` : '';
    },

    isValidFullName(firstName, lastName) {
      return this.isValidNamePart(firstName) && this.isValidNamePart(lastName);
    },

    buildUsername(firstName, lastName) {
      const f = this.normalizeNamePart(firstName).replace(/ /g, '-');
      const l = this.normalizeNamePart(lastName).replace(/ /g, '-');
      return (f && l) ? `${f}.${l}` : '';
    },

    slugSegment(raw) {
      return this.normalizeNamePart(raw)
        .toLowerCase()
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24)
        .replace(/^-+|-+$/g, '');
    },

    userKeyFromNames(firstName, lastName) {
      const f = this.slugSegment(firstName);
      const l = this.slugSegment(lastName);
      return (f && l) ? `${f}_${l}` : '';
    },

    userKeyFromUsername(rawInput) {
      const trimmed = String(rawInput || '').trim();
      if (!trimmed) return '';
      if (trimmed.includes('_') && !trimmed.includes('.') && !trimmed.includes(' ')) {
        const idx = trimmed.indexOf('_');
        return this.userKeyFromNames(trimmed.slice(0, idx), trimmed.slice(idx + 1));
      }
      const dotParts = trimmed.split('.').map((p) => p.trim()).filter(Boolean);
      if (dotParts.length >= 2) {
        return this.userKeyFromNames(dotParts[0], dotParts.slice(1).join('-'));
      }
      const spaceParts = trimmed.split(/\s+/).filter(Boolean);
      if (spaceParts.length >= 2) {
        return this.userKeyFromNames(spaceParts[0], spaceParts.slice(1).join('-'));
      }
      return '';
    },

    isSuperUser(userKeyOrUsername) {
      const direct = String(userKeyOrUsername || '').trim().toLowerCase();
      if (direct === this.SUPER_USER_KEY || direct === this.SUPER_USER_USERNAME.toLowerCase()) return true;
      return this.userKeyFromUsername(userKeyOrUsername) === this.SUPER_USER_KEY;
    },

    normalizeEmail(raw) {
      return String(raw || '').trim().toLowerCase().slice(0, 80);
    },

    isValidEmail(raw) {
      const clean = this.normalizeEmail(raw);
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
    },

    normalizeMatriculationNumber(raw) {
      return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
    },

    isValidMatriculationNumber(raw) {
      return this.normalizeMatriculationNumber(raw).length >= 4;
    },

    isValidPassword(raw) {
      const str = String(raw || '');
      return str.length >= 6 && str.length <= 64;
    },

    sha256Hex(input) {
      return sha256Hex(String(input || ''));
    },

    generateSalt() {
      const bytes = new Uint8Array(16);
      if (typeof global !== 'undefined' && global.crypto && typeof global.crypto.getRandomValues === 'function') {
        global.crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
      }
      return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
    },

    hashPassword(userKey, rawPassword, salt) {
      const key = String(userKey || '').trim().toLowerCase();
      let h = sha256Hex(`thermo_v1:${key}:${salt}:${rawPassword}`);
      for (let i = 0; i < this.PASSWORD_HASH_ITERATIONS; i++) {
        h = sha256Hex(`${h}:${salt}`);
      }
      return h;
    },

    verifyPassword(userKey, rawPassword, salt, expectedHash) {
      if (!String(salt || '').trim() || !String(expectedHash || '').trim() || !rawPassword) return false;
      return this.hashPassword(userKey, rawPassword, salt) === expectedHash;
    },

    generateResetCode() {
      return String(100000 + Math.floor(Math.random() * 900000));
    },

    hashResetCode(userKey, code) {
      const key = String(userKey || '').trim().toLowerCase();
      return sha256Hex(`reset:${key}:${String(code || '').trim()}`);
    },

    normalizePlayerName(raw) {
      return String(raw || '').trim().replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').slice(0, 50);
    },

    normalizeTeamName(raw) {
      return String(raw || '').trim().replace(/[|\r\n]/g, ' ').replace(/\s+/g, ' ').slice(0, 28);
    },

    normalizeTeamKey(raw) {
      return String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
    },

    isValidTeamKey(raw) {
      return this.normalizeTeamKey(raw).length >= 4;
    },

    generateTeamKey() {
      const num = 1000 + Math.floor(Math.random() * 9000);
      return `WIB-${num}`;
    },

    teamSlug(teamName) {
      return this.normalizeTeamName(teamName)
        .toLowerCase()
        .replace(/ä/g, 'ae')
        .replace(/ö/g, 'oe')
        .replace(/ü/g, 'ue')
        .replace(/ß/g, 'ss')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40)
        .replace(/^-+|-+$/g, '');
    },

    hashTeamKey(teamSlug, rawTeamKey) {
      const payload = `${String(teamSlug || '').trim().toLowerCase()}:${this.normalizeTeamKey(rawTeamKey)}`;
      return sha256Hex(payload);
    },

    generateEntryId() {
      const rand = 100000 + Math.floor(Math.random() * 900000);
      return `${Date.now()}_${rand}`;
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

    calculateChallengeScore(correctCount, totalQuestions, maxCombo, _durationSeconds = 0) {
      if (correctCount <= 0 || totalQuestions <= 0) return 0;
      const base = correctCount * 100;
      const ratio = correctCount / totalQuestions;
      const accuracyBonus = correctCount === totalQuestions ? 150 : (ratio >= 0.8 ? 75 : 0);
      const comboBonus = maxCombo * 15;
      return base + accuracyBonus + comboBonus;
    },

    entryAccuracyPercent(entry) {
      if (!entry.totalQuestions || entry.totalQuestions <= 0) return 0;
      return Math.floor((entry.correctCount / entry.totalQuestions) * 100);
    },

    deduplicateRawEntries(entries) {
      const seen = new Set();
      return (entries || []).filter((e) => {
        if (!e) return false;
        const eid = String(e.entryId || '').trim();
        const key = eid
          ? `id:${eid}`
          : `sig:${String(e.playerName || '').trim().toLowerCase()}|${e.timestampMillis || 0}|${e.score || 0}|${e.correctCount || 0}|${e.totalQuestions || 0}|${this.normalizeTeamName(e.teamName).toLowerCase()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },

    aggregatePlayerStandings(entries) {
      const uniqueRaw = this.deduplicateRawEntries(entries)
        .map((e) => ({
          ...e,
          playerName: this.normalizePlayerName(e.playerName),
          teamName: this.normalizeTeamName(e.teamName)
        }))
        .filter((e) => e.playerName.length > 0);

      const groups = new Map();
      for (const e of uniqueRaw) {
        const key = e.playerName.toLowerCase();
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e);
      }

      const aggregated = [];
      for (const group of groups.values()) {
        const sortedByTime = group.slice().sort((a, b) => (b.timestampMillis || 0) - (a.timestampMillis || 0));
        const latest = sortedByTime[0];
        const displayName = latest.playerName;
        const latestTeamEntry = sortedByTime.find((x) => x.teamName.length > 0);
        const latestTeam = latestTeamEntry ? latestTeamEntry.teamName : '';
        const totalScore = group.reduce((s, x) => s + (Number(x.score) || 0), 0);
        const totalCorrect = group.reduce((s, x) => s + (Number(x.correctCount) || 0), 0);
        const totalQuestions = group.reduce((s, x) => s + Math.max(1, Number(x.totalQuestions) || 1), 0);
        const gamesPlayed = group.reduce((s, x) => s + Math.max(1, Number(x.gamesPlayed) || 1), 0);
        const gradeText = GamificationEngine.calculateUniversityGrade(totalCorrect, totalQuestions).grade;

        const avatarEntry = sortedByTime.find((x) => String(x.avatarBase64 || '').trim().length > 0);
        const keyEntry = sortedByTime.find((x) => String(x.userKey || '').trim().length > 0);

        aggregated.push({
          playerName: displayName,
          correctCount: totalCorrect,
          totalQuestions,
          score: totalScore,
          gradeText,
          durationSeconds: 0,
          timestampMillis: latest.timestampMillis || 0,
          roomCode: latest.roomCode || 'GLOBAL',
          teamName: latestTeam,
          entryId: '',
          gamesPlayed,
          gameMode: '',
          userKey: keyEntry ? keyEntry.userKey : '',
          avatarBase64: avatarEntry ? avatarEntry.avatarBase64 : ''
        });
      }

      aggregated.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
        const accA = this.entryAccuracyPercent(a);
        const accB = this.entryAccuracyPercent(b);
        if (accB !== accA) return accB - accA;
        if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
        return a.playerName.toLowerCase().localeCompare(b.playerName.toLowerCase());
      });

      return aggregated;
    },

    rankEntries(entries, deduplicateByName = true) {
      const sorted = (entries || []).slice().sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
        const accDiff = this.entryAccuracyPercent(b) - this.entryAccuracyPercent(a);
        if (accDiff !== 0) return accDiff;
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

    aggregateTeamStandings(entries, _mode = 'TOTAL_SCORE') {
      const groups = new Map();
      for (const raw of this.deduplicateRawEntries(entries)) {
        const cleanTeam = this.normalizeTeamName(raw.teamName);
        const slug = this.teamSlug(cleanTeam);
        if (!cleanTeam || !slug) continue;
        if (!groups.has(slug)) groups.set(slug, []);
        groups.get(slug).push({ ...raw, teamName: cleanTeam });
      }

      const standings = [];
      for (const teamRaw of groups.values()) {
        const membersAggregated = this.aggregatePlayerStandings(teamRaw);
        if (membersAggregated.length === 0) continue;

        const counts = new Map();
        for (const e of teamRaw) {
          counts.set(e.teamName, (counts.get(e.teamName) || 0) + 1);
        }
        let displayTeamName = teamRaw[0].teamName;
        let maxCnt = -1;
        for (const [name, cnt] of counts.entries()) {
          if (cnt > maxCnt || (cnt === maxCnt && name > displayTeamName)) {
            maxCnt = cnt;
            displayTeamName = name;
          }
        }

        const totalScore = membersAggregated.reduce((s, e) => s + e.score, 0);
        const totalGamesPlayed = membersAggregated.reduce((s, e) => s + (e.gamesPlayed || 1), 0);
        const sumCorrect = membersAggregated.reduce((s, e) => s + e.correctCount, 0);
        const sumTotal = membersAggregated.reduce((s, e) => s + e.totalQuestions, 0);
        const averageAccuracyPercent = sumTotal > 0 ? Math.round((sumCorrect / sumTotal) * 100) : 0;
        const top = membersAggregated[0];

        standings.push({
          teamName: displayTeamName,
          memberCount: membersAggregated.length,
          totalScore,
          averageAccuracyPercent,
          bestMemberName: top.playerName,
          bestMemberScore: top.score,
          members: membersAggregated,
          totalGamesPlayed
        });
      }

      standings.sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (b.averageAccuracyPercent !== a.averageAccuracyPercent) return b.averageAccuracyPercent - a.averageAccuracyPercent;
        if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
        return a.teamName.toLowerCase().localeCompare(b.teamName.toLowerCase());
      });

      return standings;
    },

    buildLeaderboardFromUsers(users) {
      const list = (users || [])
        .filter((u) => u && ((Number(u.gamesPlayed) || 0) > 0 || (Number(u.totalScore) || 0) > 0))
        .map((u) => {
          const totalCorrect = Number(u.totalCorrect) || 0;
          const safeTotalQ = Math.max(Number(u.totalQuestions) || 0, totalCorrect > 0 ? totalCorrect : 1);
          const grade = GamificationEngine.calculateUniversityGrade(totalCorrect, safeTotalQ).grade;
          const hasTeam = !!(this.normalizeTeamName(u.teamName) && this.isValidTeamKey(u.teamKey));
          const fullName = this.buildFullName(u.firstName, u.lastName) || u.username || u.userKey;
          return {
            playerName: fullName,
            correctCount: totalCorrect,
            totalQuestions: safeTotalQ,
            score: Number(u.totalScore) || 0,
            gradeText: grade,
            durationSeconds: 0,
            timestampMillis: Number(u.updatedAt) || 0,
            roomCode: 'GLOBAL',
            teamName: hasTeam ? this.normalizeTeamName(u.teamName) : '',
            entryId: u.userKey || '',
            gamesPlayed: Math.max(1, Number(u.gamesPlayed) || 1),
            gameMode: '',
            userKey: u.userKey || '',
            avatarBase64: u.avatarBase64 || ''
          };
        });

      list.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
        const accA = this.entryAccuracyPercent(a);
        const accB = this.entryAccuracyPercent(b);
        if (accB !== accA) return accB - accA;
        if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
        return a.playerName.toLowerCase().localeCompare(b.playerName.toLowerCase());
      });
      return list;
    },

    buildTeamStandingsFromUsers(users) {
      const groups = new Map();
      for (const u of (users || [])) {
        if (!u) continue;
        const cleanTeam = this.normalizeTeamName(u.teamName);
        const hasTeam = !!(cleanTeam && this.isValidTeamKey(u.teamKey));
        if (!hasTeam) continue;
        if ((Number(u.teamScore) || 0) <= 0 && (Number(u.teamGamesPlayed) || 0) <= 0) continue;
        const slug = this.teamSlug(cleanTeam);
        if (!slug) continue;
        if (!groups.has(slug)) groups.set(slug, []);
        groups.get(slug).push(u);
      }

      const standings = [];
      for (const membersRaw of groups.values()) {
        const memberEntries = membersRaw.map((u) => {
          const teamCorrect = Number(u.teamCorrect) || 0;
          const safeQ = Math.max(Number(u.teamQuestions) || 0, teamCorrect > 0 ? teamCorrect : 1);
          const grade = GamificationEngine.calculateUniversityGrade(teamCorrect, safeQ).grade;
          const fullName = this.buildFullName(u.firstName, u.lastName) || u.username || u.userKey;
          return {
            playerName: fullName,
            correctCount: teamCorrect,
            totalQuestions: safeQ,
            score: Number(u.teamScore) || 0,
            gradeText: grade,
            durationSeconds: 0,
            timestampMillis: Number(u.updatedAt) || 0,
            roomCode: this.OPEN_TEAM_CHALLENGE_CODE,
            teamName: this.normalizeTeamName(u.teamName),
            entryId: u.userKey || '',
            gamesPlayed: Math.max(1, Number(u.teamGamesPlayed) || 1),
            gameMode: '',
            userKey: u.userKey || '',
            avatarBase64: u.avatarBase64 || ''
          };
        });

        memberEntries.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
          const accDiff = this.entryAccuracyPercent(b) - this.entryAccuracyPercent(a);
          if (accDiff !== 0) return accDiff;
          return a.playerName.toLowerCase().localeCompare(b.playerName.toLowerCase());
        });

        if (memberEntries.length === 0) continue;

        const counts = new Map();
        for (const u of membersRaw) {
          const tn = this.normalizeTeamName(u.teamName);
          counts.set(tn, (counts.get(tn) || 0) + 1);
        }
        let displayTeamName = this.normalizeTeamName(membersRaw[0].teamName);
        let maxCnt = -1;
        for (const [tn, cnt] of counts.entries()) {
          if (cnt > maxCnt || (cnt === maxCnt && tn > displayTeamName)) {
            maxCnt = cnt;
            displayTeamName = tn;
          }
        }

        const totalScore = memberEntries.reduce((s, e) => s + e.score, 0);
        const totalGamesPlayed = memberEntries.reduce((s, e) => s + e.gamesPlayed, 0);
        const sumCorrect = memberEntries.reduce((s, e) => s + e.correctCount, 0);
        const sumTotal = memberEntries.reduce((s, e) => s + e.totalQuestions, 0);
        const averageAccuracyPercent = sumTotal > 0 ? Math.round((sumCorrect / sumTotal) * 100) : 0;
        const top = memberEntries[0];

        standings.push({
          teamName: displayTeamName,
          memberCount: memberEntries.length,
          totalScore,
          averageAccuracyPercent,
          bestMemberName: top.playerName,
          bestMemberScore: top.score,
          members: memberEntries,
          totalGamesPlayed
        });
      }

      standings.sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        if (b.averageAccuracyPercent !== a.averageAccuracyPercent) return b.averageAccuracyPercent - a.averageAccuracyPercent;
        if (b.memberCount !== a.memberCount) return b.memberCount - a.memberCount;
        return a.teamName.toLowerCase().localeCompare(b.teamName.toLowerCase());
      });

      return standings;
    },

    buildShareInviteText(roomCode, topicFilterId, questionCount, playerName, teamName = '', correctCount = null, totalQuestions = null, teamKey = '') {
      const tf = this.TOPIC_FILTERS.find((t) => t.id === topicFilterId) || this.TOPIC_FILTERS[0];
      const teamSuffix = teamName ? ` (${teamName})` : '';
      const cleanKey = this.normalizeTeamKey(teamKey);
      const scoreLine = (correctCount != null && totalQuestions != null)
        ? `Ich habe ${correctCount}/${totalQuestions} Aufgaben richtig gelöst – schaffst du mehr? 🔥⚙️\n`
        : 'Tritt unserer Thermodynamik-Challenge (htw saar WIB21-360) bei! 🔥⚙️\n';
      let out = `ThermoHelper Team-Challenge von ${playerName}${teamSuffix}!\n${scoreLine}`;
      if (roomCode === this.OPEN_TEAM_CHALLENGE_CODE) {
        out += 'Modus: Offene Team-Challenge für alle Teilnehmer\n';
        if (teamName) out += `Mein Team: ${teamName}\n`;
        if (teamName && cleanKey) out += `Team-Schlüssel: ${cleanKey}\n`;
      } else {
        out += `Challenge-Code: ${roomCode}\n`;
      }
      out += `Bereich: ${tf.shortLabel} (${questionCount} Aufgaben)\n`;
      const appUrl = (typeof location !== 'undefined' && location.href.startsWith('http')) ? location.href.split('#')[0] : '';
      out += appUrl ? `Jetzt mitspielen (Android & iPhone): ${appUrl}` : 'Öffne in der ThermoHelper-App den Tab „Challenge“!';
      return out;
    }
  };

  // --- 5. Shared Firebase Highscore Server Client (v2 — identical to Android!) ---
  const HighscoreServerClient = {
    DEFAULT_BASE_URL: 'https://grill-simulator-52911987-default-rtdb.europe-west1.firebasedatabase.app/thermohelper',
    TIMEOUT_MS: 6500,

    _v2Endpoint(baseUrl, path) {
      const trimmed = (baseUrl || this.DEFAULT_BASE_URL).replace(/\/+$/, '');
      const base = trimmed.endsWith('/v2') ? trimmed : `${trimmed}/v2`;
      return `${base}/${path}`;
    },

    _endpointFor(roomCode, baseUrl) {
      if (roomCode === 'GLOBAL' || roomCode === ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE) {
        return this._v2Endpoint(baseUrl, 'leaderboard.json');
      }
      const safeRoom = ChallengeEngine.normalizeRoomCode(roomCode) || 'OPEN';
      return this._v2Endpoint(baseUrl, `challenges/${safeRoom}.json`);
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
        timestamp: entry.timestampMillis,
        roomCode: entry.roomCode,
        entryId: entry.entryId || '',
        gameMode: entry.gameMode || '',
        userKey: entry.userKey || '',
        avatarBase64: entry.avatarBase64 || ''
      };
      return this._sendJson('POST', endpoint, payload);
    },

    _userAccountToJson(u) {
      return {
        userKey: u.userKey,
        username: u.username,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        matriculationNumber: u.matriculationNumber || '',
        avatarBase64: u.avatarBase64 || '',
        passwordHash: u.passwordHash,
        passwordSalt: u.passwordSalt,
        role: u.role || 'user',
        teamName: u.teamName || '',
        teamKey: u.teamKey || '',
        totalScore: Number(u.totalScore) || 0,
        totalCorrect: Number(u.totalCorrect) || 0,
        totalQuestions: Number(u.totalQuestions) || 0,
        gamesPlayed: Number(u.gamesPlayed) || 0,
        teamScore: Number(u.teamScore) || 0,
        teamCorrect: Number(u.teamCorrect) || 0,
        teamQuestions: Number(u.teamQuestions) || 0,
        teamGamesPlayed: Number(u.teamGamesPlayed) || 0,
        createdAt: Number(u.createdAt) || 0,
        updatedAt: Number(u.updatedAt) || 0,
        resetCodeHash: u.resetCodeHash || '',
        resetCodeExpiresAt: Number(u.resetCodeExpiresAt) || 0,
        resetRequestedAt: Number(u.resetRequestedAt) || 0,
        antiCheatFlags: Number(u.antiCheatFlags) || 0,
        humanVerifiedAt: Number(u.humanVerifiedAt) || 0
      };
    },

    _parseUserAccount(obj, fallbackKey = '') {
      if (!obj || typeof obj !== 'object') return null;
      const userKey = String(obj.userKey || fallbackKey || '').trim() || fallbackKey;
      const username = String(obj.username || '').trim();
      const passwordHash = String(obj.passwordHash || '').trim();
      if (!userKey || !username || !passwordHash) return null;
      return {
        userKey,
        username,
        firstName: String(obj.firstName || '').trim(),
        lastName: String(obj.lastName || '').trim(),
        email: String(obj.email || '').trim(),
        matriculationNumber: String(obj.matriculationNumber || '').trim(),
        avatarBase64: String(obj.avatarBase64 || ''),
        passwordHash,
        passwordSalt: String(obj.passwordSalt || '').trim(),
        role: String(obj.role || 'user').trim() || 'user',
        teamName: String(obj.teamName || '').trim(),
        teamKey: String(obj.teamKey || '').trim(),
        totalScore: Number(obj.totalScore) || 0,
        totalCorrect: Number(obj.totalCorrect) || 0,
        totalQuestions: Number(obj.totalQuestions) || 0,
        gamesPlayed: Number(obj.gamesPlayed) || 0,
        teamScore: Number(obj.teamScore) || 0,
        teamCorrect: Number(obj.teamCorrect) || 0,
        teamQuestions: Number(obj.teamQuestions) || 0,
        teamGamesPlayed: Number(obj.teamGamesPlayed) || 0,
        createdAt: Number(obj.createdAt) || 0,
        updatedAt: Number(obj.updatedAt) || 0,
        resetCodeHash: String(obj.resetCodeHash || '').trim(),
        resetCodeExpiresAt: Number(obj.resetCodeExpiresAt) || 0,
        resetRequestedAt: Number(obj.resetRequestedAt) || 0,
        antiCheatFlags: Number(obj.antiCheatFlags) || 0,
        humanVerifiedAt: Number(obj.humanVerifiedAt) || 0
      };
    },

    async fetchAllUsers(baseUrl = this.DEFAULT_BASE_URL) {
      const { data, status } = await this._getJson(this._v2Endpoint(baseUrl, 'users.json'));
      if (status !== 'ONLINE' || !data || typeof data !== 'object') {
        return { users: [], status };
      }
      const list = [];
      for (const key of Object.keys(data)) {
        const parsed = this._parseUserAccount(data[key], key);
        if (parsed) list.push(parsed);
      }
      return { users: list, status: 'ONLINE' };
    },

    async fetchUserByKey(userKey, baseUrl = this.DEFAULT_BASE_URL) {
      const cleanKey = String(userKey || '').trim().toLowerCase();
      if (!cleanKey) return { account: null, status: 'ONLINE' };
      const { data, status } = await this._getJson(this._v2Endpoint(baseUrl, `users/${cleanKey}.json`));
      if (status !== 'ONLINE' || !data || typeof data !== 'object') {
        return { account: null, status };
      }
      return { account: this._parseUserAccount(data, cleanKey), status: 'ONLINE' };
    },

    async _resolveUserByLoginInput(loginInput, baseUrl = this.DEFAULT_BASE_URL) {
      const clean = String(loginInput || '').trim();
      if (!clean) return { account: null, status: 'ONLINE' };
      if (clean.includes('@')) {
        const targetEmail = ChallengeEngine.normalizeEmail(clean);
        const { users, status } = await this.fetchAllUsers(baseUrl);
        if (status !== 'ONLINE') return { account: null, status };
        const found = users.find((u) => ChallengeEngine.normalizeEmail(u.email) === targetEmail) || null;
        return { account: found, status: 'ONLINE' };
      }
      const userKey = ChallengeEngine.userKeyFromUsername(clean);
      if (!userKey) return { account: null, status: 'ONLINE' };
      return this.fetchUserByKey(userKey, baseUrl);
    },

    async registerUser({ firstName, lastName, email, matriculationNumber, rawPassword, avatarBase64 = '', teamName = '', teamKey = '' }, baseUrl = this.DEFAULT_BASE_URL) {
      const cleanFirst = ChallengeEngine.normalizeNamePart(firstName);
      const cleanLast = ChallengeEngine.normalizeNamePart(lastName);
      const cleanEmail = ChallengeEngine.normalizeEmail(email);
      const cleanMatrikel = ChallengeEngine.normalizeMatriculationNumber(matriculationNumber);
      const cleanTeam = ChallengeEngine.normalizeTeamName(teamName);
      const cleanTeamKey = ChallengeEngine.normalizeTeamKey(teamKey);

      if (!ChallengeEngine.isValidFullName(cleanFirst, cleanLast) ||
          !ChallengeEngine.isValidEmail(cleanEmail) ||
          !ChallengeEngine.isValidMatriculationNumber(cleanMatrikel) ||
          !ChallengeEngine.isValidPassword(rawPassword)) {
        return { status: 'INVALID_INPUT', account: null };
      }

      const userKey = ChallengeEngine.userKeyFromNames(cleanFirst, cleanLast);
      const username = ChallengeEngine.buildUsername(cleanFirst, cleanLast);
      if (!userKey || !username) return { status: 'INVALID_INPUT', account: null };

      const { account: existing, status: getStatus } = await this.fetchUserByKey(userKey, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', account: null };
      if (existing) return { status: 'USER_EXISTS', account: existing };

      const now = Date.now();
      const salt = ChallengeEngine.generateSalt();
      const passHash = ChallengeEngine.hashPassword(userKey, rawPassword, salt);
      const role = ChallengeEngine.isSuperUser(userKey) ? 'superadmin' : 'user';

      const account = {
        userKey,
        username,
        firstName: cleanFirst,
        lastName: cleanLast,
        email: cleanEmail,
        matriculationNumber: cleanMatrikel,
        avatarBase64: avatarBase64 || '',
        passwordHash: passHash,
        passwordSalt: salt,
        role,
        teamName: cleanTeam,
        teamKey: cleanTeamKey,
        totalScore: 0,
        totalCorrect: 0,
        totalQuestions: 0,
        gamesPlayed: 0,
        teamScore: 0,
        teamCorrect: 0,
        teamQuestions: 0,
        teamGamesPlayed: 0,
        createdAt: now,
        updatedAt: now,
        resetCodeHash: '',
        resetCodeExpiresAt: 0,
        resetRequestedAt: 0,
        antiCheatFlags: 0,
        humanVerifiedAt: now
      };

      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${userKey}.json`), this._userAccountToJson(account));
      if (putStatus === 'ONLINE') return { status: 'SUCCESS', account };
      if (putStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      return { status: 'OFFLINE', account: null };
    },

    async loginUser(loginInput, rawPassword, baseUrl = this.DEFAULT_BASE_URL) {
      if (!String(loginInput || '').trim() || !rawPassword) {
        return { status: 'INVALID_INPUT', account: null };
      }
      const { account, status: getStatus } = await this._resolveUserByLoginInput(loginInput, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', account: null };
      if (!account) return { status: 'USER_NOT_FOUND', account: null };

      if (ChallengeEngine.verifyPassword(account.userKey, rawPassword, account.passwordSalt, account.passwordHash)) {
        return { status: 'SUCCESS', account };
      }
      return { status: 'INVALID_PASSWORD', account: null };
    },

    async updateUserAccount(account, baseUrl = this.DEFAULT_BASE_URL) {
      const cleanKey = String(account && account.userKey || '').trim().toLowerCase();
      if (!cleanKey) return { account: null, status: 'OFFLINE_LOCAL' };
      const updated = { ...account, updatedAt: Date.now() };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${cleanKey}.json`), this._userAccountToJson(updated));
      return { account: putStatus === 'ONLINE' ? updated : null, status: putStatus };
    },

    async creditUserScore(userKey, roundScore, correctCount, totalQuestions, baseUrl = this.DEFAULT_BASE_URL) {
      const { account: fresh, status: getStatus } = await this.fetchUserByKey(userKey, baseUrl);
      if (getStatus !== 'ONLINE' || !fresh) {
        return { account: null, status: getStatus };
      }
      const now = Date.now();
      const addPts = Math.max(0, Number(roundScore) || 0);
      const addCorrect = Math.max(0, Number(correctCount) || 0);
      const addTotal = Math.max(0, Number(totalQuestions) || 0);
      const hasTeam = ProgressStore.accountHasTeam(fresh);
      const updated = {
        ...fresh,
        totalScore: Math.max(0, (Number(fresh.totalScore) || 0) + addPts),
        totalCorrect: Math.max(0, (Number(fresh.totalCorrect) || 0) + addCorrect),
        totalQuestions: Math.max(0, (Number(fresh.totalQuestions) || 0) + addTotal),
        gamesPlayed: (Number(fresh.gamesPlayed) || 0) + 1,
        teamScore: hasTeam ? Math.max(0, (Number(fresh.teamScore) || 0) + addPts) : (Number(fresh.teamScore) || 0),
        teamCorrect: hasTeam ? Math.max(0, (Number(fresh.teamCorrect) || 0) + addCorrect) : (Number(fresh.teamCorrect) || 0),
        teamQuestions: hasTeam ? Math.max(0, (Number(fresh.teamQuestions) || 0) + addTotal) : (Number(fresh.teamQuestions) || 0),
        teamGamesPlayed: hasTeam ? (Number(fresh.teamGamesPlayed) || 0) + 1 : (Number(fresh.teamGamesPlayed) || 0),
        updatedAt: now
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${fresh.userKey}.json`), this._userAccountToJson(updated));
      return { account: putStatus === 'ONLINE' ? updated : null, status: putStatus };
    },

    async recordAntiCheatEvent(userKey, incrementFlag = false, verifiedAtMillis = 0, baseUrl = this.DEFAULT_BASE_URL) {
      const { account: fresh, status: getStatus } = await this.fetchUserByKey(userKey, baseUrl);
      if (getStatus !== 'ONLINE' || !fresh) {
        return { account: null, status: getStatus };
      }
      const updated = {
        ...fresh,
        antiCheatFlags: incrementFlag ? ((Number(fresh.antiCheatFlags) || 0) + 1) : (Number(fresh.antiCheatFlags) || 0),
        humanVerifiedAt: verifiedAtMillis > 0 ? verifiedAtMillis : (Number(fresh.humanVerifiedAt) || 0),
        updatedAt: Date.now()
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${fresh.userKey}.json`), this._userAccountToJson(updated));
      return { account: putStatus === 'ONLINE' ? updated : null, status: putStatus };
    },

    async resetUserScore(userKey, baseUrl = this.DEFAULT_BASE_URL) {
      const { account: fresh, status: getStatus } = await this.fetchUserByKey(userKey, baseUrl);
      if (getStatus !== 'ONLINE' || !fresh) {
        return { account: null, status: getStatus };
      }
      const updated = {
        ...fresh,
        totalScore: 0,
        totalCorrect: 0,
        totalQuestions: 0,
        gamesPlayed: 0,
        teamScore: 0,
        teamCorrect: 0,
        teamQuestions: 0,
        teamGamesPlayed: 0,
        updatedAt: Date.now()
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${fresh.userKey}.json`), this._userAccountToJson(updated));
      return { account: putStatus === 'ONLINE' ? updated : null, status: putStatus };
    },

    async recordAntiCheatEvent(userKey, incrementFlag = false, verifiedAtMillis = 0, baseUrl = this.DEFAULT_BASE_URL) {
      const { account: fresh, status: getStatus } = await this.fetchUserByKey(userKey, baseUrl);
      if (getStatus !== 'ONLINE' || !fresh) {
        return { account: null, status: getStatus };
      }
      const updated = {
        ...fresh,
        antiCheatFlags: incrementFlag ? ((Number(fresh.antiCheatFlags) || 0) + 1) : (Number(fresh.antiCheatFlags) || 0),
        humanVerifiedAt: verifiedAtMillis > 0 ? verifiedAtMillis : (Number(fresh.humanVerifiedAt) || 0),
        updatedAt: Date.now()
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${fresh.userKey}.json`), this._userAccountToJson(updated));
      return { account: putStatus === 'ONLINE' ? updated : null, status: putStatus };
    },

    async fetchResetWebhookUrl(baseUrl = this.DEFAULT_BASE_URL) {
      const { data, status } = await this._getJson(this._v2Endpoint(baseUrl, 'config.json'));
      if (status !== 'ONLINE' || !data || typeof data !== 'object') return '';
      return String(data.resetWebhookUrl || '').trim();
    },

    async saveResetWebhookUrl(webhookUrl, baseUrl = this.DEFAULT_BASE_URL) {
      return this._sendJson('PUT', this._v2Endpoint(baseUrl, 'config.json'), {
        resetWebhookUrl: String(webhookUrl || '').trim(),
        updatedAt: Date.now()
      });
    },

    async _sendResetEmailViaWebhook(webhookUrl, toEmail, username, resetCode) {
      const cleanUrl = String(webhookUrl || '').trim();
      if (!cleanUrl.startsWith('http')) return false;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
      try {
        const res = await fetch(cleanUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
          body: JSON.stringify({
            to: toEmail,
            username,
            code: resetCode,
            appName: 'ThermoHelper (WIB21-360)'
          }),
          signal: ctrl.signal
        });
        return res.ok;
      } catch (_err) {
        return false;
      } finally {
        clearTimeout(timer);
      }
    },

    async requestPasswordReset(loginOrEmail, emailInput, baseUrl = this.DEFAULT_BASE_URL) {
      const cleanEmail = ChallengeEngine.normalizeEmail(emailInput);
      if (!String(loginOrEmail || '').trim() || !ChallengeEngine.isValidEmail(cleanEmail)) {
        return { status: 'INVALID_INPUT', account: null, emailSent: false };
      }
      const { account: user, status: getStatus } = await this._resolveUserByLoginInput(loginOrEmail, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null, emailSent: false };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', account: null, emailSent: false };
      if (!user) return { status: 'USER_NOT_FOUND', account: null, emailSent: false };

      if (ChallengeEngine.normalizeEmail(user.email) !== cleanEmail) {
        return { status: 'EMAIL_MISMATCH', account: null, emailSent: false };
      }

      const code = ChallengeEngine.generateResetCode();
      const now = Date.now();
      const updated = {
        ...user,
        resetCodeHash: ChallengeEngine.hashResetCode(user.userKey, code),
        resetCodeExpiresAt: now + ChallengeEngine.RESET_CODE_VALIDITY_MS,
        resetRequestedAt: now,
        updatedAt: now
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${user.userKey}.json`), this._userAccountToJson(updated));
      if (putStatus !== 'ONLINE') {
        return { status: putStatus === 'AUTH_REQUIRED' ? 'AUTH_REQUIRED' : 'OFFLINE', account: null, emailSent: false };
      }

      const webhookUrl = await this.fetchResetWebhookUrl(baseUrl);
      const emailSent = webhookUrl
        ? await this._sendResetEmailViaWebhook(webhookUrl, updated.email, updated.username, code)
        : false;
      return { status: 'SUCCESS', account: updated, emailSent };
    },

    async completePasswordReset(loginOrEmail, resetCode, newPassword, baseUrl = this.DEFAULT_BASE_URL) {
      if (!String(loginOrEmail || '').trim() || String(resetCode || '').trim().length < 6 || !ChallengeEngine.isValidPassword(newPassword)) {
        return { status: 'INVALID_INPUT', account: null };
      }
      const { account: user, status: getStatus } = await this._resolveUserByLoginInput(loginOrEmail, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', account: null };
      if (!user) return { status: 'USER_NOT_FOUND', account: null };

      const now = Date.now();
      if (!user.resetCodeHash || !user.resetCodeExpiresAt || now > user.resetCodeExpiresAt) {
        return { status: 'RESET_CODE_EXPIRED', account: null };
      }
      if (ChallengeEngine.hashResetCode(user.userKey, resetCode) !== user.resetCodeHash) {
        return { status: 'INVALID_RESET_CODE', account: null };
      }

      const newSalt = ChallengeEngine.generateSalt();
      const newHash = ChallengeEngine.hashPassword(user.userKey, newPassword, newSalt);
      const updated = {
        ...user,
        passwordSalt: newSalt,
        passwordHash: newHash,
        resetCodeHash: '',
        resetCodeExpiresAt: 0,
        resetRequestedAt: 0,
        updatedAt: now
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${user.userKey}.json`), this._userAccountToJson(updated));
      if (putStatus === 'ONLINE') return { status: 'SUCCESS', account: updated };
      if (putStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      return { status: 'OFFLINE', account: null };
    },

    async adminChangeUserPassword(targetUserKey, newPassword, baseUrl = this.DEFAULT_BASE_URL) {
      if (!ChallengeEngine.isValidPassword(newPassword)) {
        return { status: 'INVALID_INPUT', account: null };
      }
      const { account: user, status: getStatus } = await this.fetchUserByKey(targetUserKey, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', account: null };
      if (!user) return { status: 'USER_NOT_FOUND', account: null };

      const newSalt = ChallengeEngine.generateSalt();
      const newHash = ChallengeEngine.hashPassword(user.userKey, newPassword, newSalt);
      const updated = {
        ...user,
        passwordSalt: newSalt,
        passwordHash: newHash,
        resetCodeHash: '',
        resetCodeExpiresAt: 0,
        resetRequestedAt: 0,
        updatedAt: Date.now()
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${user.userKey}.json`), this._userAccountToJson(updated));
      if (putStatus === 'ONLINE') return { status: 'SUCCESS', account: updated };
      if (putStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      return { status: 'OFFLINE', account: null };
    },

    async adminGenerateResetCode(targetUserKey, baseUrl = this.DEFAULT_BASE_URL) {
      const { account: user, status: getStatus } = await this.fetchUserByKey(targetUserKey, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null, emailSent: false, generatedResetCode: '' };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', account: null, emailSent: false, generatedResetCode: '' };
      if (!user) return { status: 'USER_NOT_FOUND', account: null, emailSent: false, generatedResetCode: '' };

      const code = ChallengeEngine.generateResetCode();
      const now = Date.now();
      const updated = {
        ...user,
        resetCodeHash: ChallengeEngine.hashResetCode(user.userKey, code),
        resetCodeExpiresAt: now + ChallengeEngine.RESET_CODE_VALIDITY_MS,
        resetRequestedAt: now,
        updatedAt: now
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${user.userKey}.json`), this._userAccountToJson(updated));
      if (putStatus !== 'ONLINE') {
        return {
          status: putStatus === 'AUTH_REQUIRED' ? 'AUTH_REQUIRED' : 'OFFLINE',
          account: null,
          emailSent: false,
          generatedResetCode: ''
        };
      }
      const webhookUrl = await this.fetchResetWebhookUrl(baseUrl);
      const emailSent = (webhookUrl && ChallengeEngine.isValidEmail(updated.email))
        ? await this._sendResetEmailViaWebhook(webhookUrl, updated.email, updated.username, code)
        : false;
      return { status: 'SUCCESS', account: updated, emailSent, generatedResetCode: code };
    },

    async adminSetUserScore(targetUserKey, newTotalScore, baseUrl = this.DEFAULT_BASE_URL) {
      const safeScore = Math.max(0, Number(newTotalScore) || 0);
      const { account: user, status: getStatus } = await this.fetchUserByKey(targetUserKey, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', account: null };
      if (!user) return { status: 'USER_NOT_FOUND', account: null };

      const delta = safeScore - (Number(user.totalScore) || 0);
      const hasTeam = ProgressStore.accountHasTeam(user);
      const updated = safeScore === 0
        ? {
            ...user,
            totalScore: 0,
            totalCorrect: 0,
            totalQuestions: 0,
            gamesPlayed: 0,
            teamScore: 0,
            teamCorrect: 0,
            teamQuestions: 0,
            teamGamesPlayed: 0,
            updatedAt: Date.now()
          }
        : {
            ...user,
            totalScore: safeScore,
            teamScore: hasTeam ? Math.max(0, (Number(user.teamScore) || 0) + delta) : (Number(user.teamScore) || 0),
            updatedAt: Date.now()
          };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `users/${user.userKey}.json`), this._userAccountToJson(updated));
      if (putStatus === 'ONLINE') return { status: 'SUCCESS', account: updated };
      if (putStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', account: null };
      return { status: 'OFFLINE', account: null };
    },

    async _sendJson(method, endpoint, payload) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
      try {
        const res = await fetch(endpoint, {
          method,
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

    async _getJson(endpoint) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
      try {
        const res = await fetch(endpoint, { method: 'GET', cache: 'no-store', signal: ctrl.signal });
        if (res.status === 401 || res.status === 403) return { data: null, status: 'AUTH_REQUIRED' };
        if (!res.ok) return { data: null, status: 'OFFLINE_LOCAL' };
        const data = await res.json();
        return { data, status: 'ONLINE' };
      } catch (_err) {
        return { data: null, status: 'OFFLINE_LOCAL' };
      } finally {
        clearTimeout(timer);
      }
    },

    async fetchGlobalLeaderboard(baseUrl = this.DEFAULT_BASE_URL) {
      return this._fetchEntries(this._v2Endpoint(baseUrl, 'leaderboard.json'), 'GLOBAL');
    },

    async fetchTeamChallengeEntries(baseUrl = this.DEFAULT_BASE_URL) {
      return this._fetchEntries(this._v2Endpoint(baseUrl, 'leaderboard.json'), 'GLOBAL');
    },

    async fetchChallengeRoom(roomCode, baseUrl = this.DEFAULT_BASE_URL) {
      if (roomCode === ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE) {
        return this.fetchTeamChallengeEntries(baseUrl);
      }
      const safeRoom = ChallengeEngine.normalizeRoomCode(roomCode) || 'OPEN';
      return this._fetchEntries(this._v2Endpoint(baseUrl, `challenges/${safeRoom}.json`), safeRoom);
    },

    _parseRegisteredTeam(obj, fallbackSlug) {
      if (!obj || typeof obj !== 'object') return null;
      const name = String(obj.name || '').trim();
      const keyHash = String(obj.keyHash || '').trim();
      if (!name || !keyHash) return null;
      return {
        slug: String(obj.slug || fallbackSlug).trim() || fallbackSlug,
        name,
        keyHash,
        createdBy: String(obj.createdBy || '').trim(),
        createdAt: Number(obj.createdAt) || 0
      };
    },

    async fetchRegisteredTeams(baseUrl = this.DEFAULT_BASE_URL) {
      const { data, status } = await this._getJson(this._v2Endpoint(baseUrl, 'teams.json'));
      if (status !== 'ONLINE' || !data || typeof data !== 'object') {
        return { teams: [], status };
      }
      const list = [];
      for (const slug of Object.keys(data)) {
        const parsed = this._parseRegisteredTeam(data[slug], slug);
        if (parsed) list.push(parsed);
      }
      list.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      return { teams: list, status: 'ONLINE' };
    },

    async fetchTeamBySlug(slug, baseUrl = this.DEFAULT_BASE_URL) {
      const cleanSlug = String(slug || '').trim().toLowerCase();
      if (!cleanSlug) return { team: null, status: 'ONLINE' };
      const { data, status } = await this._getJson(this._v2Endpoint(baseUrl, `teams/${cleanSlug}.json`));
      if (status !== 'ONLINE' || !data || typeof data !== 'object') {
        return { team: null, status };
      }
      return { team: this._parseRegisteredTeam(data, cleanSlug), status: 'ONLINE' };
    },

    async createTeam(teamName, rawTeamKey, creatorName, baseUrl = this.DEFAULT_BASE_URL) {
      const cleanName = ChallengeEngine.normalizeTeamName(teamName);
      const slug = ChallengeEngine.teamSlug(cleanName);
      const cleanKey = ChallengeEngine.normalizeTeamKey(rawTeamKey);
      if (cleanName.length < 2 || !slug || !ChallengeEngine.isValidTeamKey(cleanKey)) {
        return { status: 'INVALID_INPUT', team: null };
      }

      const { team: existing, status: getStatus } = await this.fetchTeamBySlug(slug, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', team: null };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', team: null };
      if (existing) return { status: 'ALREADY_EXISTS', team: existing };

      const newTeam = {
        slug,
        name: cleanName,
        keyHash: ChallengeEngine.hashTeamKey(slug, cleanKey),
        createdBy: ChallengeEngine.normalizePlayerName(creatorName),
        createdAt: Date.now()
      };
      const putStatus = await this._sendJson('PUT', this._v2Endpoint(baseUrl, `teams/${slug}.json`), newTeam);
      if (putStatus === 'ONLINE') return { status: 'SUCCESS', team: newTeam };
      if (putStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', team: null };
      return { status: 'OFFLINE', team: null };
    },

    async verifyAndJoinTeam(teamName, rawTeamKey, baseUrl = this.DEFAULT_BASE_URL) {
      const cleanName = ChallengeEngine.normalizeTeamName(teamName);
      const slug = ChallengeEngine.teamSlug(cleanName);
      const cleanKey = ChallengeEngine.normalizeTeamKey(rawTeamKey);
      if (cleanName.length < 2 || !slug || !ChallengeEngine.isValidTeamKey(cleanKey)) {
        return { status: 'INVALID_INPUT', team: null };
      }

      const { team, status: getStatus } = await this.fetchTeamBySlug(slug, baseUrl);
      if (getStatus === 'AUTH_REQUIRED') return { status: 'AUTH_REQUIRED', team: null };
      if (getStatus === 'OFFLINE_LOCAL') return { status: 'OFFLINE', team: null };
      if (!team) return { status: 'NOT_FOUND', team: null };

      const expectedHash = ChallengeEngine.hashTeamKey(slug, cleanKey);
      if (expectedHash === team.keyHash) {
        return { status: 'SUCCESS', team };
      }
      return { status: 'INVALID_KEY', team: null };
    },

    async _fetchEntries(endpoint, fallbackRoom) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), this.TIMEOUT_MS);
      try {
        const res = await fetch(endpoint, { method: 'GET', cache: 'no-store', signal: ctrl.signal });
        if (res.status === 401 || res.status === 403) {
          return {
            entries: [],
            status: 'AUTH_REQUIRED',
            message: 'Firebase-Pfad /thermohelper/v2 noch nicht freigegeben (lokale Speicherung aktiv).'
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
        const list = ChallengeEngine.deduplicateRawEntries(this.parseFirebaseEntries(data, fallbackRoom));
        return {
          entries: list,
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
          durationSeconds: Number(item.durationSec) || 0,
          timestampMillis: Number(item.timestamp) || 0,
          roomCode: String(item.roomCode || fallbackRoom),
          teamName: String(item.team || '').trim(),
          entryId: String(item.entryId || '').trim(),
          gamesPlayed: Math.max(1, Number(item.gamesPlayed) || 1),
          gameMode: String(item.gameMode || '').trim(),
          userKey: String(item.userKey || '').trim(),
          avatarBase64: String(item.avatarBase64 || '')
        });
      }
      return result;
    }
  };

  // --- 6. Local Progress Store (localStorage) ---
  const STORAGE_KEYS = {
    PROGRESS: 'thermohelper_progress_v1',
    PROFILE: 'thermohelper_profile_v2',
    ACCOUNT: 'thermohelper_account_v3',
    TEAMS_CACHE: 'thermohelper_teams_cache_v2',
    ROOMS: 'thermohelper_recent_rooms_v1',
    ENTRIES_V2: 'thermohelper_local_entries_v2',
    INSTALL_DISMISSED: 'thermohelper_ios_tip_dismissed_v1'
  };

  function defaultUserAccount() {
    return {
      userKey: '',
      username: '',
      firstName: '',
      lastName: '',
      email: '',
      matriculationNumber: '',
      avatarBase64: '',
      passwordHash: '',
      passwordSalt: '',
      role: 'user',
      teamName: '',
      teamKey: '',
      totalScore: 0,
      totalCorrect: 0,
      totalQuestions: 0,
      gamesPlayed: 0,
      teamScore: 0,
      teamCorrect: 0,
      teamQuestions: 0,
      teamGamesPlayed: 0,
      createdAt: 0,
      updatedAt: 0,
      resetCodeHash: '',
      resetCodeExpiresAt: 0,
      resetRequestedAt: 0,
      antiCheatFlags: 0,
      humanVerifiedAt: 0
    };
  }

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

    loadHighscoreProfile() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
        if (!raw) return { firstName: '', lastName: '', teamName: '', teamKey: '' };
        const parsed = JSON.parse(raw);
        return {
          firstName: ChallengeEngine.normalizeNamePart(parsed.firstName || ''),
          lastName: ChallengeEngine.normalizeNamePart(parsed.lastName || ''),
          teamName: ChallengeEngine.normalizeTeamName(parsed.teamName || ''),
          teamKey: ChallengeEngine.normalizeTeamKey(parsed.teamKey || '')
        };
      } catch (_) {
        return { firstName: '', lastName: '', teamName: '', teamKey: '' };
      }
    },

    saveHighscoreProfile(profile) {
      const clean = {
        firstName: ChallengeEngine.normalizeNamePart(profile.firstName || ''),
        lastName: ChallengeEngine.normalizeNamePart(profile.lastName || ''),
        teamName: ChallengeEngine.normalizeTeamName(profile.teamName || ''),
        teamKey: ChallengeEngine.normalizeTeamKey(profile.teamKey || '')
      };
      try { localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(clean)); } catch (_) {}
      return clean;
    },

    clearHighscoreProfile() {
      try { localStorage.removeItem(STORAGE_KEYS.PROFILE); } catch (_) {}
      return { firstName: '', lastName: '', teamName: '', teamKey: '' };
    },

    isProfileRegistered(profile) {
      return !!profile && ChallengeEngine.isValidFullName(profile.firstName, profile.lastName);
    },

    profileHasTeam(profile) {
      return !!profile &&
        ChallengeEngine.normalizeTeamName(profile.teamName).length > 0 &&
        ChallengeEngine.isValidTeamKey(profile.teamKey);
    },

    profileFullName(profile) {
      return profile ? ChallengeEngine.buildFullName(profile.firstName, profile.lastName) : '';
    },

    defaultUserAccount() {
      return defaultUserAccount();
    },

    loadUserAccount() {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.ACCOUNT);
        if (!raw) return defaultUserAccount();
        const parsed = JSON.parse(raw);
        return { ...defaultUserAccount(), ...parsed };
      } catch (_) {
        return defaultUserAccount();
      }
    },

    saveUserAccount(account) {
      const clean = { ...defaultUserAccount(), ...(account || {}) };
      try { localStorage.setItem(STORAGE_KEYS.ACCOUNT, JSON.stringify(clean)); } catch (_) {}
      return clean;
    },

    clearUserAccount() {
      try { localStorage.removeItem(STORAGE_KEYS.ACCOUNT); } catch (_) {}
      return defaultUserAccount();
    },

    isAccountRegistered(account) {
      return !!account &&
        String(account.userKey || '').trim().length > 0 &&
        ChallengeEngine.isValidFullName(account.firstName, account.lastName) &&
        String(account.passwordHash || '').trim().length > 0;
    },

    accountHasTeam(account) {
      return !!account &&
        ChallengeEngine.normalizeTeamName(account.teamName).length > 0 &&
        ChallengeEngine.isValidTeamKey(account.teamKey);
    },

    accountIsSuperAdmin(account) {
      return !!account &&
        (account.role === 'superadmin' || ChallengeEngine.isSuperUser(account.userKey));
    },

    accountFullName(account) {
      if (!account) return '';
      return ChallengeEngine.buildFullName(account.firstName, account.lastName) || account.username || '';
    },

    saveVerifiedTeam(team) {
      if (!team || !team.slug) return;
      try {
        const cache = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEAMS_CACHE) || '{}');
        cache[team.slug.toLowerCase()] = team;
        localStorage.setItem(STORAGE_KEYS.TEAMS_CACHE, JSON.stringify(cache));
      } catch (_) {}
    },

    loadVerifiedTeam(slug) {
      try {
        const cache = JSON.parse(localStorage.getItem(STORAGE_KEYS.TEAMS_CACHE) || '{}');
        return cache[String(slug || '').trim().toLowerCase()] || null;
      } catch (_) {
        return null;
      }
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

    loadRawLocalEntriesForRoom(roomCode) {
      try {
        const all = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENTRIES_V2) || '[]');
        if (!Array.isArray(all)) return [];
        if (roomCode === 'GLOBAL' || roomCode === ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE) {
          return ChallengeEngine.deduplicateRawEntries(
            all.filter((e) => e && (e.roomCode === 'GLOBAL' || e.roomCode === ChallengeEngine.OPEN_TEAM_CHALLENGE_CODE))
          );
        }
        const norm = ChallengeEngine.normalizeRoomCode(roomCode);
        return ChallengeEngine.deduplicateRawEntries(all.filter((e) => e && e.roomCode === norm));
      } catch (_) {
        return [];
      }
    },

    saveLocalChallengeEntry(entry) {
      try {
        const all = JSON.parse(localStorage.getItem(STORAGE_KEYS.ENTRIES_V2) || '[]');
        const list = Array.isArray(all) ? all : [];
        const eid = String(entry.entryId || '').trim();
        const exists = eid && list.some((x) => x && x.entryId === eid && x.roomCode === entry.roomCode);
        if (!exists) {
          list.push(entry);
        }
        localStorage.setItem(STORAGE_KEYS.ENTRIES_V2, JSON.stringify(list.slice(-300)));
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

  // --- 7. Anti-Cheat & Human Verification Engine ---
  const AntiCheatEngine = {
    FAST_ANSWER_THRESHOLD_MS: 2000,
    ULTRA_FAST_CORRECT_MS: 1100,
    FAST_STREAK_TRIGGER: 2,
    TOTAL_FAST_TRIGGER: 3,
    ROUND_AVG_THRESHOLD_MS: 2500,
    MIN_SLIDER_DRAG_DURATION_MS: 350,
    MIN_SLIDER_STEPS: 4,
    MAX_ATTEMPTS: 3,
    CODE_ALPHABET: '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',

    generateChallenge(rngFn = Math.random) {
      let code = '';
      for (let i = 0; i < 5; i++) {
        code += this.CODE_ALPHABET[Math.floor(rngFn() * this.CODE_ALPHABET.length)];
      }
      const targetMin = 22 + Math.floor(rngFn() * 47); // 22..68
      const targetMax = targetMin + 14;
      const seed = 100000 + Math.floor(rngFn() * 899999);
      return { code, sliderTargetMin: targetMin, sliderTargetMax: targetMax, seed };
    },

    verifyCodeInput(expectedCode, userInput) {
      const cleanExpected = String(expectedCode || '').trim().toUpperCase();
      const cleanUser = String(userInput || '').trim().toUpperCase();
      return cleanExpected.length === 5 && cleanExpected === cleanUser;
    },

    verifySliderGesture(valuePercent, targetMin, targetMax, dragDurationMs, moveSteps) {
      const pct = Number(valuePercent);
      return pct >= targetMin &&
        pct <= targetMax &&
        Number(dragDurationMs) >= this.MIN_SLIDER_DRAG_DURATION_MS &&
        Number(moveSteps) >= this.MIN_SLIDER_STEPS;
    },

    createSpeedTracker() {
      return {
        responseTimesMs: [],
        consecutiveFastCount: 0,
        totalFastCount: 0,
        triggersCount: 0,
        verificationsPassed: 0,
        blockedByAntiCheat: false
      };
    },

    recordAnswerTiming(tracker, responseTimeMs, isCorrect, questionIndex) {
      const base = tracker || this.createSpeedTracker();
      const safeMs = Math.max(0, Number(responseTimeMs) || 0);
      const times = [...base.responseTimesMs, safeMs];
      const isFast = safeMs < this.FAST_ANSWER_THRESHOLD_MS;
      const newStreak = isFast ? base.consecutiveFastCount + 1 : 0;
      const newTotalFast = isFast ? base.totalFastCount + 1 : base.totalFastCount;

      if (base.blockedByAntiCheat) {
        return {
          updatedTracker: {
            ...base,
            responseTimesMs: times,
            consecutiveFastCount: newStreak,
            totalFastCount: newTotalFast
          },
          shouldTriggerCheck: false,
          reason: ''
        };
      }

      const ultraFastCorrect = questionIndex >= 1 && !!isCorrect && safeMs < this.ULTRA_FAST_CORRECT_MS;
      const fastStreak = newStreak >= this.FAST_STREAK_TRIGGER;
      const fastTotalMultiple = isFast && newTotalFast >= this.TOTAL_FAST_TRIGGER && (newTotalFast % this.TOTAL_FAST_TRIGGER === 0);

      if (!ultraFastCorrect && !fastStreak && !fastTotalMultiple) {
        return {
          updatedTracker: {
            ...base,
            responseTimesMs: times,
            consecutiveFastCount: newStreak,
            totalFastCount: newTotalFast
          },
          shouldTriggerCheck: false,
          reason: ''
        };
      }

      const reason = ultraFastCorrect
        ? 'Ungewöhnlich schnelle richtige Antwort (< 1,1 s). Bitte bestätige kurz, dass ein Mensch antwortet.'
        : fastStreak
          ? 'Mehrere Antworten in Folge unter 2 Sekunden erkannt – kurze Mensch-oder-Maschine-Prüfung.'
          : 'Viele sehr schnelle Antworten erkannt – kurze Mensch-oder-Maschine-Prüfung.';

      return {
        updatedTracker: {
          ...base,
          responseTimesMs: times,
          consecutiveFastCount: 0,
          totalFastCount: newTotalFast,
          triggersCount: base.triggersCount + 1
        },
        shouldTriggerCheck: true,
        reason
      };
    },

    requiresEndOfRoundCheck(tracker, correctCount, totalQuestions) {
      if (!tracker || tracker.blockedByAntiCheat || tracker.verificationsPassed > 0) return false;
      if (totalQuestions < 4 || correctCount * 2 < totalQuestions) return false;
      if (!tracker.responseTimesMs || tracker.responseTimesMs.length === 0) return false;
      const sum = tracker.responseTimesMs.reduce((a, b) => a + b, 0);
      const avgMs = sum / tracker.responseTimesMs.length;
      return avgMs < this.ROUND_AVG_THRESHOLD_MS;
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
    AntiCheatEngine,
    HighscoreServerClient,
    ProgressStore
  };
})(window);
