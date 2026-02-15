const SESSION_KEY = 'quiz-session';

let allQuestions = [];
let questions = [];
let currentIndex = 0;
let correctCount = 0;
let wrongCount = 0;
let answered = [];

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// --- Session persistence ---

function saveSession() {
  const session = {
    questionIds: questions.map(q => q.id),
    currentIndex,
    correctCount,
    wrongCount,
    answered: answered.map(a => ({
      questionId: a.question.id,
      selected: a.selected,
      isCorrect: a.isCorrect
    }))
  };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (e) {
    // localStorage full or unavailable -- silently ignore
  }
}

function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch (e) {
    // ignore
  }
}

function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function restoreSession(session) {
  // Rebuild question order from saved IDs
  const idMap = {};
  allQuestions.forEach(q => { idMap[q.id] = q; });
  questions = session.questionIds.map(id => idMap[id]).filter(Boolean);

  // If the saved session references questions we no longer have, bail
  if (questions.length !== session.questionIds.length) {
    clearSession();
    return false;
  }

  currentIndex = session.currentIndex;
  correctCount = session.correctCount;
  wrongCount = session.wrongCount;
  answered = session.answered.map(a => ({
    question: idMap[a.questionId],
    selected: a.selected,
    isCorrect: a.isCorrect
  }));

  return true;
}

// --- Questions loading ---

async function loadQuestions() {
  try {
    const res = await fetch('questions.json');
    if (!res.ok) throw new Error('Failed to load questions.json');
    allQuestions = await res.json();
  } catch (e) {
    document.getElementById('start-screen').innerHTML =
      '<h1>Error</h1><p>Could not load questions.json. Make sure the file is in the same directory and you are serving the page via HTTP (not file://).</p>';
    return;
  }

  // Check for an existing session
  const session = loadSession();
  if (session && session.currentIndex < session.questionIds.length) {
    // Show resume option on start screen
    showResumeOption(session);
  }
}

function showResumeOption(session) {
  const startScreen = document.getElementById('start-screen');
  const answeredCount = session.answered.length;
  const total = session.questionIds.length;
  const pct = answeredCount > 0
    ? Math.round((session.correctCount / answeredCount) * 100)
    : 0;

  // Add resume info and button
  const resumeDiv = document.createElement('div');
  resumeDiv.id = 'resume-section';
  resumeDiv.innerHTML =
    '<div style="margin-bottom: 24px; padding: 16px 20px; background: rgba(99,102,241,0.08); border: 1px solid rgba(99,102,241,0.2); border-radius: 10px; text-align: center;">' +
      '<p style="margin-bottom: 8px; color: var(--text-muted); font-size: 14px;">Session in progress</p>' +
      '<p style="margin-bottom: 0; color: var(--text); font-size: 16px; font-weight: 600;">' +
        'Question ' + (session.currentIndex + 1) + ' / ' + total +
        ' &middot; ' + pct + '% pass rate' +
      '</p>' +
    '</div>' +
    '<button class="start-btn" onclick="resumeQuiz()" style="margin-bottom: 12px;">Resume Exam</button>' +
    '<br>';

  // Insert before the existing start button
  const existingBtn = startScreen.querySelector('.start-btn');
  startScreen.insertBefore(resumeDiv, existingBtn);

  // Change the existing start button to "New Exam" with secondary style
  existingBtn.textContent = 'Start New Exam';
  existingBtn.style.background = 'transparent';
  existingBtn.style.border = '1px solid var(--border)';
  existingBtn.style.color = 'var(--text-muted)';
}

function resumeQuiz() {
  const session = loadSession();
  if (!session || !restoreSession(session)) {
    // Fallback: start fresh
    startQuiz();
    return;
  }

  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('results-screen').classList.add('hidden');
  document.getElementById('quiz-screen').classList.remove('hidden');
  document.getElementById('q-total').textContent = questions.length;
  updateStats();
  renderQuestion();
}

// --- Quiz flow ---

function startQuiz() {
  clearSession();
  currentIndex = 0;
  correctCount = 0;
  wrongCount = 0;
  answered = [];
  questions = shuffle(allQuestions);
  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('results-screen').classList.add('hidden');
  document.getElementById('quiz-screen').classList.remove('hidden');
  document.getElementById('q-total').textContent = questions.length;
  saveSession();
  renderQuestion();
}

function renderQuestion() {
  const q = questions[currentIndex];
  document.getElementById('q-current').textContent = currentIndex + 1;

  // Badge
  const badge = document.getElementById('q-badge');
  badge.textContent = q.topic === 'kyverno' ? 'Kyverno' : 'Backstage';
  badge.className = 'badge ' + (q.topic === 'kyverno' ? 'badge-kyverno' : 'badge-backstage');

  // Domain
  document.getElementById('q-domain').textContent = q.domain;

  // Question
  document.getElementById('q-text').textContent = q.question;

  // Choices
  const choicesEl = document.getElementById('q-choices');
  choicesEl.innerHTML = '';
  q.choices.forEach((choice, i) => {
    const btn = document.createElement('button');
    btn.className = 'choice-btn';
    btn.textContent = choice;
    btn.onclick = () => selectAnswer(btn, choice.charAt(0), q.answer);
    choicesEl.appendChild(btn);
  });

  // Hide explanation and next
  document.getElementById('q-explanation').classList.remove('show');
  document.getElementById('next-btn').classList.remove('show');

  // Progress bar
  const pct = ((currentIndex) / questions.length) * 100;
  document.getElementById('progress-fill').style.width = pct + '%';
}

function selectAnswer(btn, selected, correct) {
  const buttons = document.querySelectorAll('.choice-btn');
  buttons.forEach(b => b.disabled = true);

  const isCorrect = selected === correct;

  if (isCorrect) {
    btn.classList.add('correct');
    correctCount++;
  } else {
    btn.classList.add('incorrect');
    buttons.forEach(b => {
      if (b.textContent.charAt(0) === correct) {
        b.classList.add('reveal-correct');
      }
    });
    wrongCount++;
  }

  answered.push({
    question: questions[currentIndex],
    selected,
    isCorrect
  });

  updateStats();

  const expEl = document.getElementById('q-explanation');
  expEl.innerHTML = '<strong>' + (isCorrect ? 'Correct!' : 'Incorrect.') + '</strong> ' + questions[currentIndex].explanation;
  expEl.classList.add('show');

  const nextBtn = document.getElementById('next-btn');
  if (currentIndex === questions.length - 1) {
    nextBtn.textContent = 'View Results';
  } else {
    nextBtn.textContent = 'Next Question';
  }
  nextBtn.classList.add('show');

  // Advance index for next question and persist
  currentIndex++;
  saveSession();
}

function updateStats() {
  document.getElementById('stat-correct').textContent = correctCount;
  document.getElementById('stat-wrong').textContent = wrongCount;
  const total = correctCount + wrongCount;
  const rate = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  document.getElementById('stat-rate').textContent = rate + '%';
}

function nextQuestion() {
  if (currentIndex >= questions.length) {
    showResults();
    return;
  }
  renderQuestion();
}

function showResults() {
  clearSession();
  document.getElementById('quiz-screen').classList.add('hidden');
  document.getElementById('results-screen').classList.remove('hidden');

  const total = correctCount + wrongCount;
  const pct = Math.round((correctCount / total) * 100);
  const passed = pct >= 66;

  document.getElementById('result-score').textContent = pct + '%';
  document.getElementById('result-score').className = 'result-score ' + (passed ? 'result-pass' : 'result-fail');
  document.getElementById('result-label').textContent = passed
    ? 'PASSED (' + correctCount + '/' + total + ' correct)'
    : 'FAILED (' + correctCount + '/' + total + ' correct, 66% required)';
  document.getElementById('result-label').style.color = passed ? 'var(--green)' : 'var(--red)';

  const kyvernoAnswers = answered.filter(a => a.question.topic === 'kyverno');
  const backstageAnswers = answered.filter(a => a.question.topic === 'backstage');

  const kyvernoCorrect = kyvernoAnswers.filter(a => a.isCorrect).length;
  const backstageCorrect = backstageAnswers.filter(a => a.isCorrect).length;

  const kyvernoPct = kyvernoAnswers.length > 0 ? Math.round((kyvernoCorrect / kyvernoAnswers.length) * 100) : 0;
  const backstagePct = backstageAnswers.length > 0 ? Math.round((backstageCorrect / backstageAnswers.length) * 100) : 0;

  document.getElementById('kyverno-score').textContent = kyvernoPct + '%';
  document.getElementById('kyverno-score').style.color = kyvernoPct >= 66 ? 'var(--green)' : 'var(--red)';
  document.getElementById('kyverno-detail').textContent = kyvernoCorrect + '/' + kyvernoAnswers.length + ' correct';

  document.getElementById('backstage-score').textContent = backstagePct + '%';
  document.getElementById('backstage-score').style.color = backstagePct >= 66 ? 'var(--green)' : 'var(--red)';
  document.getElementById('backstage-detail').textContent = backstageCorrect + '/' + backstageAnswers.length + ' correct';

  const domains = {};
  answered.forEach(a => {
    const key = a.question.topic + ' - ' + a.question.domain;
    if (!domains[key]) domains[key] = { correct: 0, total: 0 };
    domains[key].total++;
    if (a.isCorrect) domains[key].correct++;
  });

  const domainContainer = document.getElementById('domain-breakdown');
  domainContainer.innerHTML = '<h3>Breakdown by Domain</h3>';

  Object.keys(domains).sort().forEach(key => {
    const d = domains[key];
    const domainPct = Math.round((d.correct / d.total) * 100);
    const row = document.createElement('div');
    row.className = 'domain-row';
    row.innerHTML = '<span class="domain-name">' + key + '</span><span class="domain-score" style="color:' + (domainPct >= 66 ? 'var(--green)' : 'var(--red)') + '">' + domainPct + '% (' + d.correct + '/' + d.total + ')</span>';
    domainContainer.appendChild(row);
  });
}

function restartSession() {
  if (!confirm('This will discard your current progress. Are you sure?')) return;
  clearSession();
  // Reset UI back to start screen
  document.getElementById('quiz-screen').classList.add('hidden');
  document.getElementById('results-screen').classList.add('hidden');
  document.getElementById('start-screen').classList.remove('hidden');
  // Remove resume section if it exists
  const resumeEl = document.getElementById('resume-section');
  if (resumeEl) resumeEl.remove();
  // Reset start button style
  const startBtn = document.getElementById('start-screen').querySelector('.start-btn');
  if (startBtn) {
    startBtn.textContent = 'Start Exam';
    startBtn.style.background = '';
    startBtn.style.border = '';
    startBtn.style.color = '';
  }
}

function restartQuiz() {
  clearSession();
  questions = shuffle(allQuestions);
  document.getElementById('results-screen').classList.add('hidden');
  startQuiz();
}

// Load on page load
loadQuestions();
