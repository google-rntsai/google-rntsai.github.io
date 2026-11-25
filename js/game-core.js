// 三個角色共用同一套鍵盤控制、計時、判定與結算邏輯。
const recordsStorageKey = "whiteHairGameRecords";

function startHairGame(difficulty) {
  const gameArea = document.querySelector("#gameArea");
  const gameMessage = document.querySelector("#gameMessage");
  const scoreText = document.querySelector("#score");
  const timerText = document.querySelector("#timer");
  const resultScreen = document.querySelector("#resultScreen");
  const finalScore = document.querySelector("#finalScore");
  const penaltyNote = document.querySelector("#penaltyNote");
  const joystickImage = document.querySelector("#joystickImage");
  const confirmImage = document.querySelector("#confirmImage");
  const characterImage = document.querySelector(".character-window img");
  const petHand = document.querySelector("#petHand");
  const petCountText = document.querySelector("#petCount");
  const scoreTargetText = document.querySelector("#scoreTarget");
  const petWinScreen = document.querySelector("#petWinScreen");
  const initialBackgroundMusic = document.body.dataset.backgroundMusic;
  const purrAudio = difficulty.purrAudio ? new Audio(difficulty.purrAudio) : null;
  if (purrAudio) purrAudio.preload = "auto";
  const wrongHairAudio = difficulty.wrongHairAudio ? new Audio(difficulty.wrongHairAudio) : null;
  if (wrongHairAudio) wrongHairAudio.preload = "auto";
  const whiteHairAudio = difficulty.wrongHairAudio ? new Audio(difficulty.wrongHairAudio) : null;
  let whiteHairAudioContext = null;
  let whiteHairEchoWet = null;
  let whiteHairEchoFeedback = null;
  if (whiteHairAudio) {
    whiteHairAudio.preload = "auto";
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      whiteHairAudioContext = new AudioContextClass();
      const source = whiteHairAudioContext.createMediaElementSource(whiteHairAudio);
      const dry = whiteHairAudioContext.createGain();
      const delay = whiteHairAudioContext.createDelay(1);
      const wet = whiteHairAudioContext.createGain();
      const feedback = whiteHairAudioContext.createGain();
      delay.delayTime.value = 0.32;
      dry.gain.value = 1;
      wet.gain.value = 0.62;
      feedback.gain.value = 0.34;
      source.connect(dry).connect(whiteHairAudioContext.destination);
      source.connect(delay);
      delay.connect(wet).connect(whiteHairAudioContext.destination);
      delay.connect(feedback).connect(delay);
      whiteHairEchoWet = wet.gain;
      whiteHairEchoFeedback = feedback.gain;
    }
  }
  const gameFeedback = document.querySelector("#gameFeedback");
  const gameLayout = document.querySelector(".game-layout");
  const recordForm = document.querySelector("#recordForm");
  const playerNameInput = document.querySelector("#playerName");
  const saveRecordButton = document.querySelector("#saveRecordButton");
  const recordStatus = document.querySelector("#recordStatus");
  const leaderboard = document.querySelector("#leaderboard");
  const leaderboardList = document.querySelector("#leaderboardList");
  const selector = document.createElement("div");
  selector.className = "grab-hand";
  selector.hidden = true;
  selector.innerHTML = '<img class="grab-hand-image" src="./img/手.png" alt="" draggable="false" />';
  gameArea.append(selector);

  let hairs = [];
  let score = 0;
  let penaltySeconds = 0;
  let elapsedSeconds = 0;
  let startTime = 0;
  let timer = null;
  let characterFeedbackTimer = null;
  let petAnimationTimer = null;
  let petCount = 0;
  let petChallengeComplete = false;
  let petKeyDown = false;
  let petHoldTimer = null;
  let playing = false;
  let clawBusy = false;
  let selectorX = 0;
  let selectorY = 0;
  let fieldWidth = 0;
  let fieldHeight = 0;
  let movementFrame = null;
  let hairDriftFrame = null;
  let lastHairDriftTime = 0;
  let lastMoveTime = 0;
  let activeDirection = null;
  let cheatBuffer = "";
  let hasPluckedHair = false;
  let isClawMoving = false;
  let contactHair = null;
  const hairWaveTimers = new Map();
  const pressedDirections = new Set();
  const targetHairCount = difficulty.whiteHairCount ?? 5;

  // 按住 P 讓手停在貓咪頭頂；每次按下計為一次撫摸。
  function petCat() {
    if (!playing || !difficulty.petEnabled || !petHand || petChallengeComplete || petCount >= difficulty.petGoal || petKeyDown) return;
    petKeyDown = true;
    petCount += 1;
    if (petCountText) petCountText.textContent = petCount;
    gameFeedback.textContent = `撫摸貓咪 ${petCount} / ${difficulty.petGoal} 次`;
    window.clearTimeout(petAnimationTimer);
    gameLayout.classList.remove("is-retracting");
    petHand.hidden = false;
    void gameLayout.offsetWidth;
    gameLayout.classList.add("is-petting");
    characterImage.src = difficulty.correctImage;
    characterImage.alt = `${difficulty.characterName}拔對頭髮`;
    if (purrAudio) {
      purrAudio.pause();
      purrAudio.currentTime = 0;
      purrAudio.loop = true;
      purrAudio.play().catch(() => {});
    }
  }

  function stopPetting() {
    if (!petKeyDown) return;
    window.clearTimeout(petHoldTimer);
    petHoldTimer = null;
    petKeyDown = false;
    gameLayout.classList.remove("is-petting");
    characterImage.src = difficulty.baseImage;
    characterImage.alt = difficulty.characterName;
    if (purrAudio) {
      purrAudio.pause();
      purrAudio.currentTime = 0;
    }
    gameLayout.classList.add("is-retracting");
    petAnimationTimer = window.setTimeout(() => {
      gameLayout.classList.remove("is-retracting");
      petHand.hidden = true;
      if (petCount >= difficulty.petGoal) completePetChallenge();
    }, 350);
  }

  function completePetChallenge() {
    if (petChallengeComplete) return;
    petChallengeComplete = true;
    playing = false;
    petKeyDown = false;
    window.clearTimeout(petHoldTimer);
    petHoldTimer = null;
    if (purrAudio) {
      purrAudio.pause();
      purrAudio.currentTime = 0;
    }
    if (petHand) petHand.hidden = true;
    window.setBackgroundMusic?.("./mp3/cat1a.mp3", { loop: false });
    stopClawMovement();
    window.clearInterval(timer);
    gameArea.classList.remove("is-playing", "is-clawing");
    gameLayout.classList.remove("is-playing");
    gameLayout.classList.remove("is-petting", "is-retracting");
    if (petWinScreen) petWinScreen.hidden = false;
  }

  // 從瀏覽器本機讀取已儲存的跨角色遊玩紀錄。
  function readRecords() {
    try {
      const storedRecords = JSON.parse(localStorage.getItem(recordsStorageKey) || "[]");
      if (!Array.isArray(storedRecords)) return [];
      return storedRecords
        .filter((record) => record && typeof record.name === "string" &&
          Number.isFinite(Number(record.seconds)) && typeof record.character === "string" &&
          typeof record.createdAt === "number")
        .map((record) => ({ ...record, seconds: Number(record.seconds) }))
        .sort((first, second) => first.seconds - second.seconds || first.createdAt - second.createdAt);
    } catch {
      return [];
    }
  }

  // 依秒數由少到多顯示前十名；紀錄滿三筆才開啟排行榜。
  function renderLeaderboard(records) {
    if (!leaderboard || !leaderboardList) return;
    leaderboardList.replaceChildren();
    leaderboard.hidden = records.length < 3;
    if (records.length < 3) return;
    records.slice(0, 10).forEach((record, index) => {
      const row = document.createElement("li");
      const rank = document.createElement("span");
      const name = document.createElement("span");
      const role = document.createElement("span");
      const time = document.createElement("strong");
      rank.className = "leaderboard-rank";
      name.className = "leaderboard-name";
      role.className = "leaderboard-role";
      time.className = "leaderboard-time";
      rank.textContent = `${index + 1}.`;
      name.textContent = record.name;
      role.textContent = record.character.replace("角色", "");
      time.textContent = `${record.seconds} 秒`;
      row.append(rank, name, role, time);
      leaderboardList.append(row);
    });
  }

  // 儲存玩家姓名與本局秒數，並回報這筆紀錄的排名。
  recordForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = playerNameInput.value.trim();
    if (!name) {
      playerNameInput.focus();
      recordStatus.textContent = "請輸入姓名後再儲存。";
      return;
    }
    const records = readRecords();
    const newRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      name,
      seconds: Number(finalScore.textContent),
      character: difficulty.characterName,
      createdAt: Date.now(),
    };
    records.push(newRecord);
    records.sort((first, second) => first.seconds - second.seconds || first.createdAt - second.createdAt);
    const roleRecords = records.filter((record) => record.character === difficulty.characterName);
    try {
      localStorage.setItem(recordsStorageKey, JSON.stringify(records));
    } catch {
      recordStatus.textContent = "無法儲存紀錄，請檢查瀏覽器的本機儲存設定。";
      return;
    }
    saveRecordButton.disabled = true;
    playerNameInput.disabled = true;
    renderLeaderboard(roleRecords);
    const rank = roleRecords.findIndex((record) => record.id === newRecord.id) + 1;
    recordStatus.textContent = roleRecords.length >= 3
      ? `紀錄已儲存，你目前排名第 ${rank} 名。`
      : `紀錄已儲存，再累積 ${3 - roleRecords.length} 筆本角色紀錄即可開啟排名。`;
  });

  // 依照按鍵持續時間平滑移動夾爪，避免鍵盤重複觸發造成跳動。
  function moveClaw(timestamp) {
    if (!playing || clawBusy || pressedDirections.size === 0) {
      movementFrame = null;
      lastMoveTime = 0;
      return;
    }
    if (!lastMoveTime) lastMoveTime = timestamp;
    const delta = Math.min((timestamp - lastMoveTime) / 1000, 0.04);
    lastMoveTime = timestamp;
    const dx = Number(pressedDirections.has("d")) - Number(pressedDirections.has("a"));
    const dy = Number(pressedDirections.has("s")) - Number(pressedDirections.has("w"));
    const distance = Math.hypot(dx, dy);
    if (distance > 0) {
      const bounds = gameArea.getBoundingClientRect();
      const speed = 300;
      selectorX += (dx / distance) * speed * delta;
      selectorY += (dy / distance) * speed * delta;
      selectorX = Math.max(14, Math.min(bounds.width - 14, selectorX));
      selectorY = Math.max(14, Math.min(bounds.height - 14, selectorY));
      positionSelector();
    }
    movementFrame = window.requestAnimationFrame(moveClaw);
  }

  function startClawMovement() {
    if (movementFrame === null) movementFrame = window.requestAnimationFrame(moveClaw);
  }

  function stopClawMovement() {
    pressedDirections.clear();
    activeDirection = null;
    if (movementFrame !== null) window.cancelAnimationFrame(movementFrame);
    movementFrame = null;
    lastMoveTime = 0;
  }

  function stopWhiteHairDrift() {
    if (hairDriftFrame !== null) window.cancelAnimationFrame(hairDriftFrame);
    hairDriftFrame = null;
    lastHairDriftTime = 0;
  }

  // 流浪漢關卡的白髮持續左右漂移，並在遊戲視窗邊緣折返。
  function driftWhiteHairs(timestamp) {
    if (!playing || !difficulty.whiteHairDrift) {
      hairDriftFrame = null;
      lastHairDriftTime = 0;
      return;
    }
    const delta = lastHairDriftTime ? Math.min((timestamp - lastHairDriftTime) / 1000, 0.04) : 0;
    lastHairDriftTime = timestamp;
    const bounds = gameArea.getBoundingClientRect();
    fieldWidth = bounds.width;
    hairs.forEach((hair) => {
      if (hair.type !== "white" || hair.caught) return;
      const halfSpan = (Math.abs(Math.cos(hair.angle * Math.PI / 180)) * hair.length
        + Math.abs(Math.sin(hair.angle * Math.PI / 180)) * hair.thickness) / 2 + 2;
      const minX = halfSpan;
      const maxX = Math.max(minX, fieldWidth - halfSpan);
      hair.x += hair.direction * hair.speed * delta;
      if (hair.x <= minX) {
        hair.x = minX;
        hair.direction = 1;
      } else if (hair.x >= maxX) {
        hair.x = maxX;
        hair.direction = -1;
      }
      hair.element.style.left = `${hair.x - hair.length / 2}px`;
    });
    hairDriftFrame = window.requestAnimationFrame(driftWhiteHairs);
  }

  function updateJoystickImage() {
    const directions = { w: "北", a: "西", s: "南", d: "東" };
    const direction = activeDirection || [...pressedDirections].slice(-1)[0];
    joystickImage.src = direction ? `./img/搖桿${directions[direction]}.png` : "./img/搖桿.png";
  }

  // 接觸一根頭髮時，按距離延遲附近髮絲的晃動，形成傳遞波浪。
  function triggerHairWave(centerHair) {
    const radius = 190;
    hairs.forEach((hair) => {
      const distance = Math.hypot(hair.x - centerHair.x, hair.y - centerHair.y);
      if (distance > radius) return;
      const previousTimer = hairWaveTimers.get(hair.element);
      if (previousTimer) window.clearTimeout(previousTimer);
      hair.element.classList.remove("is-wave");
      void hair.element.offsetWidth;
      const delay = distance / 1200;
      hair.element.style.setProperty("--wave-delay", `${delay}s`);
      hair.element.classList.add("is-wave");
      const cleanupTimer = window.setTimeout(() => {
        hair.element.classList.remove("is-wave");
        hair.element.style.removeProperty("--wave-delay");
        hairWaveTimers.delete(hair.element);
      }, delay * 1000 + 550);
      hairWaveTimers.set(hair.element, cleanupTimer);
    });
  }

  // 流浪漢關卡的白髮被夾爪碰到時，隨機滑向一側並留在新位置。
  function dodgeWhiteHair(hair) {
    if (!difficulty.whiteHairDodgeOnContact || hair.type !== "white") return;
    const margin = hair.length / 2 + 8;
    const leftRoom = hair.x - margin;
    const rightRoom = fieldWidth - margin - hair.x;
    if (leftRoom < 12 && rightRoom < 12) return;
    let direction = Math.random() < 0.5 ? -1 : 1;
    if ((direction < 0 && leftRoom < 12) || (direction > 0 && rightRoom < 12)) direction *= -1;
    hair.direction = direction;
    hair.speed = Math.max(hair.speed, 70 + Math.random() * 35);
  }

  // 移動夾爪並標記夾爪附近的髮絲。
  function positionSelector() {
    selector.style.left = `${selectorX}px`;
    // 手臂逆時針轉向後，將手指尖端對準游標座標。
    selector.style.top = `${selectorY - selector.clientWidth * 0.4}px`;
    let closestHair = null;
    let closestDistance = Infinity;
    const nearbyHairs = [];
    hairs.forEach((hair) => {
      const distance = Math.hypot(hair.x - selectorX, hair.y - selectorY);
      const selectionRadius = hair.type === "white"
        ? (difficulty.whiteHairSelectionRadius ?? 28)
        : (difficulty.blackHairSelectionRadius ?? 16);
      if (distance < selectionRadius) {
        nearbyHairs.push({ hair, distance });
      }
    });
    const whiteHairCandidates = difficulty.prioritizeWhiteHairWhenOverlapped !== false
      ? nearbyHairs.filter(({ hair }) => hair.type === "white")
      : [];
    const selectionCandidates = whiteHairCandidates.length ? whiteHairCandidates : nearbyHairs;
    selectionCandidates.forEach(({ hair, distance }) => {
      if (distance < closestDistance) {
        closestDistance = distance;
        closestHair = hair;
      }
    });
    hairs.forEach((hair) => hair.element.classList.toggle("is-near", hair === closestHair));
    hairs.forEach((hair) => {
      hair.element.classList.toggle("is-resting", hair === closestHair && !isClawMoving && !clawBusy);
    });
    if (closestHair !== contactHair && closestHair) {
      triggerHairWave(closestHair);
      dodgeWhiteHair(closestHair);
    }
    contactHair = closestHair;
    return closestHair;
  }

  // 頭髮從視窗底部向上生長，形成草叢側面的髮絲區。
  function createHair(type, width, height) {
    const element = document.createElement("span");
    element.className = `hair-strand ${type}-hair`;
    if (Math.random() < 0.24) {
      element.classList.add("is-curly");
      element.innerHTML = '<svg class="curly-strand" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0 12 C5 -4 15 -4 20 12 C25 28 35 28 40 12 C45 -4 55 -4 60 12 C65 28 75 28 80 12 C85 -4 95 -4 100 12" /></svg>';
    }
    const minLength = difficulty.hairLengthMin ?? 0.58;
    const maxLength = difficulty.hairLengthMax ?? 0.92;
    const length = height * (minLength + Math.random() * (maxLength - minLength));
    const thickness = 2 + Math.random() * 2;
    const x = 18 + Math.random() * Math.max(1, width - 36);
    const y = height - 12 - length / 2 + Math.random() * 10;
    element.style.left = `${x - length / 2}px`;
    element.style.top = `${y - thickness / 2}px`;
    element.style.setProperty("--strand-length", `${length}px`);
    element.style.setProperty("--strand-thickness", `${thickness}px`);
    const angle = 74 + Math.random() * 32;
    element.style.setProperty("--strand-angle", `${angle}deg`);
    if (type === "white") element.style.opacity = difficulty.whiteHairOpacity;
    gameArea.append(element);
    hairs.push({
      element, type, x, y, length, thickness, angle,
      direction: Math.random() < 0.5 ? -1 : 1,
      speed: 18 + Math.random() * 30,
    });
  }

  function buildHairField() {
    gameArea.querySelectorAll(".hair-strand").forEach((hair) => hair.remove());
    hairs = [];
    const bounds = gameArea.getBoundingClientRect();
    fieldWidth = bounds.width;
    fieldHeight = bounds.height;
    for (let index = 0; index < targetHairCount; index += 1) createHair("white", fieldWidth, fieldHeight);
    for (let index = 0; index < difficulty.blackHairs; index += 1) createHair("black", fieldWidth, fieldHeight);
    hairWaveTimers.forEach((waveTimer) => window.clearTimeout(waveTimer));
    hairWaveTimers.clear();
    contactHair = null;
    selectorX = fieldWidth / 2;
    selectorY = fieldHeight / 2;
    positionSelector();
  }

  function finishGame() {
    if (!playing) return;
    playing = false;
    stopClawMovement();
    stopWhiteHairDrift();
    window.setBackgroundMusic?.("./mp3/排行榜音樂.mp3");
    window.clearInterval(timer);
    elapsedSeconds = Math.ceil((Date.now() - startTime) / 1000);
    gameArea.classList.remove("is-playing");
    gameLayout.classList.remove("is-playing");
    timerText.textContent = elapsedSeconds + penaltySeconds;
    if (finalScore) finalScore.textContent = elapsedSeconds + penaltySeconds;
    if (penaltyNote) penaltyNote.hidden = penaltySeconds === 0;
    renderLeaderboard(readRecords().filter((record) => record.character === difficulty.characterName));
    resultScreen?.classList.add("is-visible");
  }

  function playWhiteHairAudioWithEcho() {
    if (!whiteHairAudio) return;
    whiteHairAudio.pause();
    whiteHairAudio.currentTime = 0;
    if (whiteHairAudioContext && whiteHairEchoWet && whiteHairEchoFeedback) {
      const now = whiteHairAudioContext.currentTime;
      whiteHairEchoWet.cancelScheduledValues(now);
      whiteHairEchoFeedback.cancelScheduledValues(now);
      whiteHairEchoWet.setValueAtTime(0.62, now);
      whiteHairEchoFeedback.setValueAtTime(0.34, now);
      whiteHairEchoWet.setValueAtTime(0.62, now + 2.6);
      whiteHairEchoFeedback.setValueAtTime(0.34, now + 2.6);
      whiteHairEchoWet.linearRampToValueAtTime(0, now + 3);
      whiteHairEchoFeedback.linearRampToValueAtTime(0, now + 3);
      whiteHairAudioContext.resume().catch(() => {});
    }
    whiteHairAudio.play().catch(() => {});
  }

  function startGame() {
    score = 0;
    petCount = 0;
    petKeyDown = false;
    window.clearTimeout(petHoldTimer);
    petHoldTimer = null;
    petChallengeComplete = false;
    penaltySeconds = 0;
    elapsedSeconds = 0;
    cheatBuffer = "";
    hasPluckedHair = false;
    if (penaltyNote) penaltyNote.hidden = true;
    window.clearTimeout(characterFeedbackTimer);
    window.clearTimeout(petAnimationTimer);
    gameLayout.classList.remove("is-petting", "is-retracting");
    if (petHand) petHand.hidden = true;
    recordForm?.reset();
    if (saveRecordButton) saveRecordButton.disabled = false;
    if (playerNameInput) playerNameInput.disabled = false;
    if (recordStatus) recordStatus.textContent = "";
    if (leaderboard) leaderboard.hidden = true;
    leaderboardList?.replaceChildren();
    playing = true;
    window.setBackgroundMusic?.(initialBackgroundMusic);
    stopWhiteHairDrift();
    stopClawMovement();
    isClawMoving = false;
    scoreText.textContent = score;
    if (petCountText) petCountText.textContent = petCount;
    if (scoreTargetText) scoreTargetText.textContent = targetHairCount;
    timerText.textContent = elapsedSeconds;
    resultScreen?.classList.remove("is-visible");
    if (petWinScreen) petWinScreen.hidden = true;
    gameMessage.hidden = true;
    gameArea.classList.add("is-playing");
    gameLayout.classList.add("is-playing");
    selector.hidden = false;
    gameArea.classList.remove("is-clawing");
    clawBusy = false;
    joystickImage.src = "./img/搖桿.png";
    confirmImage.src = "./img/按鈕.png";
    characterImage.src = difficulty.baseImage;
    characterImage.alt = difficulty.characterName;
    gameFeedback.textContent = "W A S D 移動夾爪，對準髮絲後按空白鍵夾取";
    startTime = Date.now();
    buildHairField();
    if (difficulty.whiteHairDrift) {
      hairDriftFrame = window.requestAnimationFrame(driftWhiteHairs);
    }
    timer = window.setInterval(() => {
      elapsedSeconds = Math.floor((Date.now() - startTime) / 1000);
      timerText.textContent = elapsedSeconds + penaltySeconds;
    }, 200);
  }

  function returnToStartScreen() {
    playing = false;
    window.setBackgroundMusic?.(initialBackgroundMusic);
    stopWhiteHairDrift();
    window.clearInterval(timer);
    window.clearTimeout(characterFeedbackTimer);
    window.clearTimeout(petAnimationTimer);
    stopClawMovement();
    isClawMoving = false;
    clawBusy = false;
    petKeyDown = false;
    window.clearTimeout(petHoldTimer);
    petHoldTimer = null;
    hairWaveTimers.forEach((waveTimer) => window.clearTimeout(waveTimer));
    hairWaveTimers.clear();
    hairs.forEach((hair) => hair.element.remove());
    hairs = [];
    if (petHand) petHand.hidden = true;
    gameArea.classList.remove("is-playing", "is-clawing");
    gameLayout.classList.remove("is-playing", "is-petting", "is-retracting");
    selector.hidden = true;
    resultScreen?.classList.remove("is-visible");
    if (petWinScreen) petWinScreen.hidden = true;
    gameMessage.hidden = false;
    gameFeedback.textContent = "";
    score = 0;
    penaltySeconds = 0;
    elapsedSeconds = 0;
    scoreText.textContent = "0";
    timerText.textContent = "0";
    characterImage.src = difficulty.baseImage;
    characterImage.alt = difficulty.characterName;
    joystickImage.src = "./img/搖桿.png";
    confirmImage.src = "./img/按鈕.png";
    positionSelector();
  }

  // 空白鍵讓夾爪落下；夾到黑髮會加三秒懲罰。
  function pluckHair() {
    if (clawBusy) return;
    const hair = positionSelector();
    if (!hair) {
      gameArea.classList.add("is-clawing");
      window.setTimeout(() => gameArea.classList.remove("is-clawing"), 420);
      gameFeedback.textContent = "把夾爪移到髮絲上方再按空白鍵";
      return;
    }
    clawBusy = true;
    hasPluckedHair = true;
    hair.caught = true;
    isClawMoving = false;
    positionSelector();
    gameArea.classList.add("is-clawing");
    hair.element.classList.add("is-caught");
    gameFeedback.textContent = "夾爪正在夾取…";
    window.setTimeout(() => {
      hair.element.remove();
      hairs = hairs.filter((item) => item !== hair);
      if (contactHair === hair) contactHair = null;
      gameArea.classList.remove("is-clawing");
      clawBusy = false;
      isClawMoving = pressedDirections.size > 0;
      positionSelector();
      startClawMovement();
      if (hair.type === "white") {
        playWhiteHairAudioWithEcho();
        const pluckFeedbackImage = difficulty.pluckImage ?? difficulty.correctImage;
        characterImage.src = pluckFeedbackImage;
        characterImage.alt = `${difficulty.characterName}${difficulty.pluckImage ? "拔錯毛" : "拔對頭髮"}`;
        window.clearTimeout(characterFeedbackTimer);
        characterFeedbackTimer = window.setTimeout(() => {
          characterImage.src = difficulty.baseImage;
          characterImage.alt = difficulty.characterName;
        }, 3000);
        score += 1;
        scoreText.textContent = score;
        const foundAllTargetHairs = score >= targetHairCount;
        gameFeedback.textContent = foundAllTargetHairs
          ? (difficulty.keepRunningAfterGoal ? "全部白髮都找到了！計時繼續，按 P 撫摸貓咪。" : `五根白髮已夾出！`)
          : `夾到白髮了，還差 ${targetHairCount - score} 根`;
        if (foundAllTargetHairs && !difficulty.keepRunningAfterGoal) finishGame();
      } else {
        window.clearTimeout(characterFeedbackTimer);
        characterImage.src = difficulty.wrongImage;
        characterImage.alt = `${difficulty.characterName}拔錯頭髮`;
        if (wrongHairAudio) {
          wrongHairAudio.pause();
          wrongHairAudio.currentTime = 0;
          wrongHairAudio.play().catch(() => {});
        }
        penaltySeconds += 3;
        gameFeedback.textContent = "夾到黑髮，增加 3 秒！";
        timerText.textContent = elapsedSeconds + penaltySeconds;
      }
    }, 380);
  }

  // 尚未夾取髮絲前輸入隱藏指令，可直接完成五根白髮。
  function trySecretCode(event, key) {
    if (difficulty.secretCodeEnabled === false) return false;
    if (hasPluckedHair) return false;
    if (!/^[a-z]$/.test(key)) {
      cheatBuffer = "";
      return false;
    }
    const secretCode = "nowhitehairs";
    if (!event.repeat) cheatBuffer += key;
    if (secretCode.startsWith(cheatBuffer)) {
      event.preventDefault();
      if (cheatBuffer === secretCode) {
        cheatBuffer = "";
        score = 5;
        scoreText.textContent = score;
        characterImage.src = difficulty.correctImage;
        characterImage.alt = `${difficulty.characterName}拔對頭髮`;
        window.clearTimeout(characterFeedbackTimer);
        characterFeedbackTimer = window.setTimeout(() => {
          characterImage.src = difficulty.baseImage;
          characterImage.alt = difficulty.characterName;
        }, 3000);
        gameFeedback.textContent = "五根白髮已夾出！";
        finishGame();
      }
      return true;
    }
    for (let index = 1; index < cheatBuffer.length; index += 1) {
      const suffix = cheatBuffer.slice(index);
      if (secretCode.startsWith(suffix)) {
        cheatBuffer = suffix;
        event.preventDefault();
        return true;
      }
    }
    cheatBuffer = "";
    return false;
  }

  // 按住 WASD 平滑移動夾爪，空白鍵控制夾爪下壓。
  document.addEventListener("keydown", (event) => {
    if (!playing) return;
    const key = event.key.toLowerCase();
    if (trySecretCode(event, key)) return;
    const directions = { w: "北", s: "南", a: "西", d: "東" };
    if (key === "p" && difficulty.petEnabled) {
      event.preventDefault();
      if (!event.repeat) {
        petCat();
        if (petKeyDown) {
          window.clearTimeout(petHoldTimer);
          petHoldTimer = window.setTimeout(completePetChallenge, 5000);
        }
      }
      return;
    }
    if (directions[key]) {
      event.preventDefault();
      if (clawBusy) return;
      if (!isClawMoving && contactHair) triggerHairWave(contactHair);
      isClawMoving = true;
      pressedDirections.add(key);
      activeDirection = key;
      joystickImage.src = `./img/搖桿${directions[key]}.png`;
      startClawMovement();
    } else if (event.code === "Space") {
      event.preventDefault();
      confirmImage.src = "./img/按鈕下壓.png";
      if (!event.repeat) pluckHair();
    }
  });

  document.addEventListener("keyup", (event) => {
    const key = event.key.toLowerCase();
    if (key === "p" && difficulty.petEnabled) stopPetting();
    if (["w", "a", "s", "d"].includes(key)) {
      pressedDirections.delete(key);
      if (activeDirection === key) activeDirection = null;
      isClawMoving = pressedDirections.size > 0;
      positionSelector();
      updateJoystickImage();
    }
    if (event.code === "Space") confirmImage.src = "./img/按鈕.png";
  });

  window.addEventListener("blur", () => {
    stopPetting();
    stopClawMovement();
    isClawMoving = false;
    positionSelector();
    joystickImage.src = "./img/搖桿.png";
    confirmImage.src = "./img/按鈕.png";
  });

  // 視窗尺寸改變時依比例保留頭髮和搖桿位置。
  window.addEventListener("resize", () => {
    if (!playing) return;
    const bounds = gameArea.getBoundingClientRect();
    const scaleX = bounds.width / fieldWidth;
    const scaleY = bounds.height / fieldHeight;
    hairs.forEach((hair) => {
      hair.x *= scaleX;
      hair.y *= scaleY;
      hair.element.style.left = `${hair.x - hair.length / 2}px`;
      hair.element.style.top = `${hair.y - hair.thickness / 2}px`;
    });
    selectorX *= scaleX;
    selectorY *= scaleY;
    fieldWidth = bounds.width;
    fieldHeight = bounds.height;
    positionSelector();
  });

  document.querySelector("#startButton").addEventListener("click", startGame);
  document.querySelector("#restartButton")?.addEventListener("click", returnToStartScreen);
}
