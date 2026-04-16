// QuizVerse Shared Quiz Engine
// Usage: include this script, define window.QUIZ_DATA and window.QUIZ_CONFIG, then call QuizEngine.init()

const QuizEngine = (() => {
  // ── Sound effects via Web Audio API ──
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let actx = null;
  function getACtx() { if (!actx) { try { actx = new AudioCtx(); } catch(e){} } return actx; }

  function playTone(freq, type, dur, vol=0.3) {
    const ctx = getACtx(); if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = type; osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.start(); osc.stop(ctx.currentTime + dur);
    } catch(e) {}
  }

  function playCorrect() { playTone(880,'sine',0.18,0.25); setTimeout(()=>playTone(1100,'sine',0.18,0.2),120); }
  function playWrong() { playTone(220,'sawtooth',0.3,0.25); }
  function playTick() { playTone(440,'square',0.07,0.05); }
  function playTimeup() { playTone(180,'sawtooth',0.5,0.25); }

  // ── State ──
  let state = {
    questions: [], config: {}, currentIndex: 0, score: 0,
    answers: [], timerInterval: null, timeLeft: 0,
    startTime: null, answered: false, soundOn: true
  };

  // ── DOM refs (populated on init) ──
  let D = {};

  function $(id) { return document.getElementById(id); }

  function init() {
    state.questions = [...window.QUIZ_DATA];
    state.config = window.QUIZ_CONFIG;
    state.currentIndex = 0; state.score = 0; state.answers = [];
    state.soundOn = localStorage.getItem('qv_sound') !== 'false';

    D = {
      quizContainer: $('quizContainer'), resultContainer: $('resultContainer'),
      instructionModal: $('instructionModal'), startBtn: $('startBtn'),
      questionText: $('questionText'), optionsGrid: $('optionsGrid'),
      questionNum: $('questionNum'), progressBar: $('progressBar'),
      timerDisplay: $('timerDisplay'), timerRing: $('timerRing'),
      currentScore: $('currentScore'), feedbackBanner: $('feedbackBanner'),
      soundToggle: $('soundToggle'),
    };

    if (D.startBtn) D.startBtn.addEventListener('click', startQuiz);
    if (D.soundToggle) {
      D.soundToggle.textContent = state.soundOn ? '🔊' : '🔇';
      D.soundToggle.addEventListener('click', () => {
        state.soundOn = !state.soundOn;
        localStorage.setItem('qv_sound', state.soundOn);
        D.soundToggle.textContent = state.soundOn ? '🔊' : '🔇';
      });
    }

    // Apply theme
    const theme = localStorage.getItem('qv_theme') || 'light';
    document.documentElement.setAttribute('data-theme', theme);
    const dmIcon = $('dmIcon');
    if (dmIcon) dmIcon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';

    // Dark mode toggle
    const dmToggle = $('dmToggle');
    if (dmToggle) dmToggle.addEventListener('click', () => {
      const t = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', t);
      localStorage.setItem('qv_theme', t);
      if (dmIcon) dmIcon.className = t === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
    });
  }

  function startQuiz() {
    if ($('instructionModal')) $('instructionModal').style.display = 'none';
    if (D.quizContainer) D.quizContainer.style.display = 'block';
    state.startTime = Date.now();
    showQuestion();
  }

  function showQuestion() {
    state.answered = false;
    const q = state.questions[state.currentIndex];
    const total = state.questions.length;

    // Update header
    if (D.questionNum) D.questionNum.textContent = `${state.currentIndex + 1} / ${total}`;
    if (D.progressBar) D.progressBar.style.width = `${((state.currentIndex) / total) * 100}%`;
    if (D.currentScore) D.currentScore.textContent = state.score;

    // Question text with animation
    if (D.questionText) {
      D.questionText.style.opacity = '0'; D.questionText.style.transform = 'translateY(12px)';
      setTimeout(() => {
        D.questionText.textContent = `Q${state.currentIndex+1}. ${q.question}`;
        D.questionText.style.transition = 'opacity 0.35s, transform 0.35s';
        D.questionText.style.opacity = '1'; D.questionText.style.transform = 'translateY(0)';
      }, 80);
    }

    // Options
    if (D.optionsGrid) {
      D.optionsGrid.innerHTML = '';
      q.options.forEach((opt, i) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.innerHTML = `<span class="opt-letter">${['A','B','C','D'][i]}</span><span class="opt-text">${opt}</span>`;
        btn.style.animationDelay = `${i * 80}ms`;
        btn.classList.add('option-enter');
        btn.addEventListener('click', () => selectAnswer(i, btn));
        D.optionsGrid.appendChild(btn);
        setTimeout(() => btn.classList.remove('option-enter'), 600);
      });
    }

    // Hide feedback
    if (D.feedbackBanner) { D.feedbackBanner.className = 'feedback-banner'; D.feedbackBanner.style.display = 'none'; }

    // Start timer
    startTimer();
  }

  function startTimer() {
    clearInterval(state.timerInterval);
    state.timeLeft = state.config.timePerQuestion;
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
      state.timeLeft--;
      updateTimerDisplay();
      if (state.timeLeft <= 5 && state.soundOn) playTick();
      if (state.timeLeft <= 0) {
        clearInterval(state.timerInterval);
        if (state.soundOn) playTimeup();
        handleTimeout();
      }
    }, 1000);
  }

  function updateTimerDisplay() {
    if (D.timerDisplay) D.timerDisplay.textContent = state.timeLeft;
    const pct = state.timeLeft / state.config.timePerQuestion;
    if (D.timerRing) {
      const circumference = 2 * Math.PI * 20;
      D.timerRing.style.strokeDasharray = circumference;
      D.timerRing.style.strokeDashoffset = circumference * (1 - pct);
      D.timerRing.style.stroke = pct > 0.5 ? '#e8b84b' : pct > 0.25 ? '#f0a500' : '#e05252';
    }
    if (D.timerDisplay) {
      D.timerDisplay.style.color = pct > 0.5 ? 'var(--text)' : pct > 0.25 ? '#f0a500' : '#e05252';
    }
  }

  function handleTimeout() {
    if (state.answered) return;
    state.answered = true;
    const q = state.questions[state.currentIndex];
    // Highlight correct
    const buttons = D.optionsGrid ? D.optionsGrid.querySelectorAll('.option-btn') : [];
    buttons.forEach((btn, i) => {
      btn.disabled = true;
      if (i === q.correctIndex) btn.classList.add('correct');
    });
    state.answers.push({ question: q.question, selected: -1, correct: q.correctIndex, isCorrect: false, explanation: q.explanation });
    showFeedback(false, q.options[q.correctIndex], q.explanation, true);
    setTimeout(nextQuestion, 2500);
  }

  function selectAnswer(selectedIndex, btn) {
    if (state.answered) return;
    state.answered = true;
    clearInterval(state.timerInterval);

    const q = state.questions[state.currentIndex];
    const isCorrect = selectedIndex === q.correctIndex;
    if (isCorrect) { state.score += state.config.pointsPerQuestion; if (state.soundOn) playCorrect(); }
    else { if (state.soundOn) playWrong(); }

    // Style buttons
    const buttons = D.optionsGrid.querySelectorAll('.option-btn');
    buttons.forEach((b, i) => {
      b.disabled = true;
      if (i === q.correctIndex) b.classList.add('correct');
      else if (i === selectedIndex && !isCorrect) b.classList.add('wrong');
    });

    if (D.currentScore) D.currentScore.textContent = state.score;
    state.answers.push({ question: q.question, selected: selectedIndex, correct: q.correctIndex, isCorrect, explanation: q.explanation });
    showFeedback(isCorrect, q.options[q.correctIndex], q.explanation, false);
    setTimeout(nextQuestion, 2500);
  }

  function showFeedback(correct, correctAnswer, explanation, timeout) {
    if (!D.feedbackBanner) return;
    D.feedbackBanner.style.display = 'flex';
    D.feedbackBanner.className = 'feedback-banner ' + (timeout ? 'timeout' : correct ? 'correct' : 'wrong');
    let msg = timeout ? `⏰ Time's up! Correct: <strong>${correctAnswer}</strong>`
                     : correct ? `✅ Correct!`
                                : `❌ Wrong. Correct: <strong>${correctAnswer}</strong>`;
    if (explanation) msg += ` <span class="exp-text">— ${explanation}</span>`;
    D.feedbackBanner.innerHTML = msg;
    D.feedbackBanner.style.opacity = '0'; D.feedbackBanner.style.transform = 'translateY(8px)';
    requestAnimationFrame(() => {
      D.feedbackBanner.style.transition = 'opacity 0.3s, transform 0.3s';
      D.feedbackBanner.style.opacity = '1'; D.feedbackBanner.style.transform = 'translateY(0)';
    });
  }

  function nextQuestion() {
    state.currentIndex++;
    if (state.currentIndex < state.questions.length) {
      if (D.progressBar) D.progressBar.style.width = `${(state.currentIndex / state.questions.length) * 100}%`;
      showQuestion();
    } else {
      endQuiz();
    }
  }

  function endQuiz() {
    clearInterval(state.timerInterval);
    if (D.progressBar) D.progressBar.style.width = '100%';
    const totalTime = Math.round((Date.now() - state.startTime) / 1000);
    const total = state.questions.length;
    const pct = Math.round((state.score / (total * state.config.pointsPerQuestion)) * 100);
    const correct = state.answers.filter(a => a.isCorrect).length;
    const wrong = state.answers.filter(a => !a.isCorrect && a.selected !== -1).length;
    const skipped = state.answers.filter(a => a.selected === -1).length;

    // Save score
    const scores = JSON.parse(localStorage.getItem('qv_scores') || '[]');
    const session = JSON.parse(localStorage.getItem('qv_session') || 'null');
    scores.push({
      category: state.config.category, score: state.score, maxScore: total * state.config.pointsPerQuestion,
      pct, correct, wrong, skipped, totalTime,
      user: session ? session.firstName : 'Guest',
      date: new Date().toLocaleDateString()
    });
    localStorage.setItem('qv_scores', JSON.stringify(scores));

    if (D.quizContainer) D.quizContainer.style.display = 'none';
    if (D.resultContainer) {
      D.resultContainer.style.display = 'block';
      renderResult(state.score, total * state.config.pointsPerQuestion, pct, correct, wrong, skipped, totalTime);
    }
  }

  function renderResult(score, maxScore, pct, correct, wrong, skipped, totalTime) {
    const rc = D.resultContainer; if (!rc) return;
    const grade = pct >= 90 ? { label:'Outstanding! 🏆', color:'#e8b84b' }
                : pct >= 75 ? { label:'Excellent! 🌟', color:'#4caf85' }
                : pct >= 60 ? { label:'Good Job! 👍', color:'#4c82ff' }
                : pct >= 40 ? { label:'Keep Practicing 📚', color:'#f0a500' }
                : { label:'Better Luck Next Time 💪', color:'#e05252' };

    const reviewHTML = state.answers.map((a, i) => {
      const q = state.questions[i];
      const icon = a.isCorrect ? '✅' : a.selected === -1 ? '⏰' : '❌';
      return `<div class="review-item ${a.isCorrect?'correct':a.selected===-1?'timeout':'wrong'}">
        <div class="rev-head">${icon} Q${i+1}: ${a.question}</div>
        <div class="rev-ans">Your answer: <strong>${a.selected===-1 ? 'Not answered (timeout)' : q.options[a.selected]}</strong></div>
        ${!a.isCorrect ? `<div class="rev-correct">Correct: <strong>${q.options[a.correct]}</strong></div>` : ''}
        ${a.explanation ? `<div class="rev-exp">${a.explanation}</div>` : ''}
      </div>`;
    }).join('');

    rc.innerHTML = `
      <div class="result-card">
        <div class="result-badge" style="color:${grade.color}">${grade.label}</div>
        <div class="result-ring-wrap">
          <svg width="140" height="140" viewBox="0 0 140 140">
            <circle cx="70" cy="70" r="58" fill="none" stroke="var(--border)" stroke-width="10"/>
            <circle cx="70" cy="70" r="58" fill="none" stroke="${grade.color}" stroke-width="10"
              stroke-dasharray="${2*Math.PI*58}" stroke-dashoffset="${2*Math.PI*58*(1-pct/100)}"
              stroke-linecap="round" transform="rotate(-90 70 70)"
              style="transition:stroke-dashoffset 1.2s cubic-bezier(0.22,1,0.36,1)"/>
          </svg>
          <div class="result-pct-overlay">
            <span class="rpct">${pct}%</span>
            <span class="rscore">${score}/${maxScore} pts</span>
          </div>
        </div>
        <div class="result-stats-row">
          <div class="rst"><span class="rst-num correct-c">${correct}</span><span class="rst-l">Correct</span></div>
          <div class="rst"><span class="rst-num wrong-c">${wrong}</span><span class="rst-l">Wrong</span></div>
          <div class="rst"><span class="rst-num skip-c">${skipped}</span><span class="rst-l">Skipped</span></div>
          <div class="rst"><span class="rst-num">${totalTime}s</span><span class="rst-l">Time Taken</span></div>
        </div>
        <div class="result-actions">
          <button class="btn-restart" onclick="location.reload()">🔄 Retake Quiz</button>
          <a href="index.html" class="btn-home">🏠 Back to Home</a>
        </div>
        <div class="review-section">
          <h4>📋 Answer Review</h4>
          <div class="review-list">${reviewHTML}</div>
        </div>
      </div>`;
  }

  return { init };
})();
