(function () {
  "use strict";

  // State aplikasi
  var automaton = null;
  var inputIsRegex = false;
  var simulationStarted = false;
  var inputString = "";
  var nextSymbolIndex = 0;
  var currentStates = [];
  var zoomScale = 1;

  // Contoh DFA default: menerima string atas {a, b} yang berakhiran "ab"
  var DEFAULT_FSM = [
    "#states",
    "q0",
    "q1",
    "q2",
    "#initial",
    "q0",
    "#accepting",
    "q2",
    "#alphabet",
    "a",
    "b",
    "#transitions",
    "q0:a>q1",
    "q0:b>q0",
    "q1:a>q1",
    "q1:b>q2",
    "q2:a>q1",
    "q2:b>q0"
  ].join("\n");

  // Elemen DOM
  var el = {
    tabBtnFsm: document.getElementById("tabBtnFsm"),
    tabBtnRegex: document.getElementById("tabBtnRegex"),
    tabPanelFsm: document.getElementById("tabPanelFsm"),
    tabPanelRegex: document.getElementById("tabPanelRegex"),

    fsmInput: document.getElementById("fsmInput"),
    regexInput: document.getElementById("regexInput"),
    automatonType: document.getElementById("automatonType"),
    fsmError: document.getElementById("fsmError"),
    createAutomaton: document.getElementById("createAutomaton"),

    generateDFA: document.getElementById("generateDFA"),
    generateNFA: document.getElementById("generateNFA"),
    generateENFA: document.getElementById("generateENFA"),
    generateRegex: document.getElementById("generateRegex"),

    machineTypeBadge: document.getElementById("machineTypeBadge"),
    simStatusBadge: document.getElementById("simStatusBadge"),
    resultBadgeContainer: document.getElementById("resultBadgeContainer"),

    inputString: document.getElementById("inputString"),
    inputError: document.getElementById("inputError"),
    generateRandomString: document.getElementById("generateRandomString"),
    generateAcceptableString: document.getElementById("generateAcceptableString"),
    generateUnacceptableString: document.getElementById("generateUnacceptableString"),

    inputTape: document.getElementById("inputTape"),
    stepCounter: document.getElementById("stepCounter"),
    activeStatesText: document.getElementById("activeStatesText"),

    btnStartReset: document.getElementById("btnStartReset"),
    btnStepBack: document.getElementById("btnStepBack"),
    btnStepForward: document.getElementById("btnStepForward"),
    btnRunAll: document.getElementById("btnRunAll"),

    automatonGraph: document.getElementById("automatonGraph"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    zoomResetBtn: document.getElementById("zoomResetBtn"),
    zoomLevelText: document.getElementById("zoomLevelText")
  };

  // --- Helper SVG & Pewarnaan ---

  function getStateElements(states) {
    var result = [];
    if (!states || !states.length) return result;

    var titles = el.automatonGraph.querySelectorAll("g.node > title");
    for (var i = 0; i < states.length; i++) {
      var targetName = states[i].toString();
      for (var j = 0; j < titles.length; j++) {
        if (titles[j].textContent === targetName) {
          result.push(titles[j].parentNode);
        }
      }
    }
    return result;
  }

  function reorderCirclesInAcceptingStates(states) {
    var stateNodes = getStateElements(states);
    for (var i = 0; i < stateNodes.length; i++) {
      var ellipses = stateNodes[i].querySelectorAll("ellipse");
      if (ellipses.length >= 2) {
        stateNodes[i].insertBefore(ellipses[1], ellipses[0]);
      }
    }
  }

  function colorStates(states, cssClass) {
    var stateNodes = getStateElements(states);
    for (var i = 0; i < stateNodes.length; i++) {
      var ellipses = stateNodes[i].querySelectorAll("ellipse");
      for (var j = 0; j < ellipses.length; j++) {
        ellipses[j].setAttribute("class", cssClass);
      }
    }
  }

  function colorizeDiagram() {
    if (!automaton) return;
    colorStates(automaton.states, "inactiveState");
    colorStates(currentStates, "currentState");
  }

  function drawGraph() {
    if (!automaton) return;
    var dotString = noam.fsm.printDotFormat(automaton);
    var svgXml = Viz(dotString, { format: "svg", totalMemory: 100 * 1024 * 1024 });
    el.automatonGraph.innerHTML = svgXml;
    reorderCirclesInAcceptingStates(automaton.acceptingStates);
    applyZoom();
  }

  // --- Zoom Controls ---

  function applyZoom() {
    el.automatonGraph.style.transform = "scale(" + zoomScale + ")";
    el.zoomLevelText.textContent = Math.round(zoomScale * 100) + "%";
  }

  el.zoomInBtn.addEventListener("click", function () {
    zoomScale = Math.min(2.2, +(zoomScale + 0.15).toFixed(2));
    applyZoom();
  });

  el.zoomOutBtn.addEventListener("click", function () {
    zoomScale = Math.max(0.4, +(zoomScale - 0.15).toFixed(2));
    applyZoom();
  });

  el.zoomResetBtn.addEventListener("click", function () {
    zoomScale = 1;
    applyZoom();
  });

  // --- Tab Switching ---

  function switchTab(isRegex) {
    inputIsRegex = isRegex;
    el.tabBtnFsm.classList.toggle("active", !isRegex);
    el.tabBtnRegex.classList.toggle("active", isRegex);
    el.tabBtnFsm.setAttribute("aria-selected", (!isRegex).toString());
    el.tabBtnRegex.setAttribute("aria-selected", isRegex.toString());

    el.tabPanelFsm.classList.toggle("active", !isRegex);
    el.tabPanelRegex.classList.toggle("active", isRegex);
    validateMachineInput();
  }

  el.tabBtnFsm.addEventListener("click", function () {
    switchTab(false);
  });

  el.tabBtnRegex.addEventListener("click", function () {
    switchTab(true);
  });

  // --- Validasi Input Mesin ---

  function showFsmError(msg) {
    el.fsmError.textContent = msg;
    el.fsmError.classList.remove("hidden");
  }

  function hideFsmError() {
    el.fsmError.textContent = "";
    el.fsmError.classList.add("hidden");
  }

  function validateMachineInput() {
    if (inputIsRegex) {
      var regexVal = el.regexInput.value.trim();
      el.regexInput.classList.remove("is-valid", "is-invalid");
      if (!regexVal) {
        hideFsmError();
        el.createAutomaton.disabled = true;
        return;
      }
      try {
        noam.re.string.toTree(regexVal);
        el.regexInput.classList.add("is-valid");
        hideFsmError();
        el.createAutomaton.disabled = false;
      } catch (e) {
        el.regexInput.classList.add("is-invalid");
        showFsmError("Kesalahan Regex: " + e.message);
        el.createAutomaton.disabled = true;
      }
    } else {
      var fsmVal = el.fsmInput.value.trim();
      el.fsmInput.classList.remove("is-valid", "is-invalid");
      if (!fsmVal) {
        hideFsmError();
        el.createAutomaton.disabled = true;
        return;
      }
      try {
        noam.fsm.parseFsmFromString(fsmVal);
        el.fsmInput.classList.add("is-valid");
        hideFsmError();
        el.createAutomaton.disabled = false;
      } catch (e) {
        el.fsmInput.classList.add("is-invalid");
        showFsmError("Kesalahan Definisi FSM: " + e.message);
        el.createAutomaton.disabled = true;
      }
    }
  }

  el.fsmInput.addEventListener("input", validateMachineInput);
  el.regexInput.addEventListener("input", validateMachineInput);

  // --- Generator Otomata & Regex ---

  function generateRandomFsm(fsmType) {
    var generated = noam.fsm.createRandomFsm(fsmType, 4, 3, 3);
    el.fsmInput.value = noam.fsm.serializeFsmToString(generated);
    el.fsmInput.scrollTop = 0;
    switchTab(false);
    buildAndRenderAutomaton();
  }

  el.generateDFA.addEventListener("click", function () {
    generateRandomFsm(noam.fsm.dfaType);
  });

  el.generateNFA.addEventListener("click", function () {
    generateRandomFsm(noam.fsm.nfaType);
  });

  el.generateENFA.addEventListener("click", function () {
    generateRandomFsm(noam.fsm.enfaType);
  });

  el.generateRegex.addEventListener("click", function () {
    var r = noam.re.string.random(5, "abcd", {});
    r = noam.re.string.simplify(r);
    el.regexInput.value = r;
    switchTab(true);
    buildAndRenderAutomaton();
  });

  // --- Bangun Otomata ---

  function updateMachineTypeBadge() {
    if (!automaton) {
      el.machineTypeBadge.textContent = "Belum Dimuat";
      el.machineTypeBadge.className = "badge badge-neutral";
      return;
    }
    var type = noam.fsm.determineType(automaton);
    var label = type === noam.fsm.enfaType ? "ε-NFA" : type;
    el.machineTypeBadge.textContent = "Tipe: " + label;
    el.machineTypeBadge.className = "badge badge-info";
  }

  function buildAndRenderAutomaton() {
    try {
      if (inputIsRegex) {
        var regexStr = el.regexInput.value.trim();
        var targetType = el.automatonType.value;
        var built = noam.re.string.toAutomaton(regexStr);

        if (targetType === noam.fsm.nfaType) {
          built = noam.fsm.convertEnfaToNfa(built);
        } else if (targetType === noam.fsm.dfaType) {
          built = noam.fsm.convertEnfaToNfa(built);
          built = noam.fsm.convertNfaToDfa(built);
          built = noam.fsm.minimize(built);
          built = noam.fsm.convertStatesToNumbers(built);
        }
        automaton = built;
      } else {
        automaton = noam.fsm.parseFsmFromString(el.fsmInput.value.trim());
      }

      updateMachineTypeBadge();
      drawGraph();
      enableSimulatorInputs();
      resetSimulationState(false);
    } catch (e) {
      showFsmError("Gagal membangun otomata: " + e.message);
    }
  }

  el.createAutomaton.addEventListener("click", buildAndRenderAutomaton);

  // --- Validasi & Generator String Uji ---

  function enableSimulatorInputs() {
    el.inputString.disabled = false;
    el.generateRandomString.disabled = false;
    el.generateAcceptableString.disabled = false;
    el.generateUnacceptableString.disabled = false;
    validateTestString();
  }

  function validateTestString() {
    if (!automaton) return false;

    var val = el.inputString.value;
    var chars = val.split("");
    var invalidPos = -1;

    for (var i = 0; i < chars.length; i++) {
      if (!noam.util.contains(automaton.alphabet, chars[i])) {
        invalidPos = i;
        break;
      }
    }

    el.inputString.classList.remove("is-valid", "is-invalid");

    if (invalidPos === -1) {
      el.inputString.classList.add("is-valid");
      el.inputError.classList.add("hidden");
      el.btnStartReset.disabled = false;
      return true;
    } else {
      el.inputString.classList.add("is-invalid");
      el.inputError.textContent =
        "Karakter '" + chars[invalidPos] + "' pada posisi " + (invalidPos + 1) +
        " tidak ada dalam alfabet {" + automaton.alphabet.join(", ") + "}.";
      el.inputError.classList.remove("hidden");
      el.btnStartReset.disabled = true;
      el.btnStepBack.disabled = true;
      el.btnStepForward.disabled = true;
      el.btnRunAll.disabled = true;
      return false;
    }
  }

  el.inputString.addEventListener("input", function () {
    if (simulationStarted) {
      resetSimulationState(false);
    }
    validateTestString();
  });

  el.generateRandomString.addEventListener("click", function () {
    if (!automaton) return;
    var s = Math.random() >= 0.5
      ? noam.fsm.randomStringInLanguage(automaton).join("")
      : noam.fsm.randomStringNotInLanguage(automaton).join("");
    el.inputString.value = s;
    validateTestString();
    startOrResetSimulation();
  });

  el.generateAcceptableString.addEventListener("click", function () {
    if (!automaton) return;
    el.inputString.value = noam.fsm.randomStringInLanguage(automaton).join("");
    validateTestString();
    startOrResetSimulation();
  });

  el.generateUnacceptableString.addEventListener("click", function () {
    if (!automaton) return;
    el.inputString.value = noam.fsm.randomStringNotInLanguage(automaton).join("");
    validateTestString();
    startOrResetSimulation();
  });

  // --- Logika Simulasi ---

  function renderTape() {
    el.inputTape.innerHTML = "";
    if (!simulationStarted) {
      el.inputTape.innerHTML = '<span class="tape-empty">Klik "Start / Reset" untuk memulai simulasi</span>';
      el.stepCounter.textContent = "Langkah: 0 / 0";
      return;
    }

    el.stepCounter.textContent = "Langkah: " + nextSymbolIndex + " / " + inputString.length;

    if (inputString.length === 0) {
      el.inputTape.innerHTML = '<span class="tape-empty">String kosong (ε)</span>';
      return;
    }

    for (var i = 0; i < inputString.length; i++) {
      var cell = document.createElement("span");
      cell.className = "tape-cell";
      if (i < nextSymbolIndex) {
        cell.classList.add("read");
      } else if (i === nextSymbolIndex) {
        cell.classList.add("current");
      }
      cell.textContent = inputString[i];
      el.inputTape.appendChild(cell);
    }
  }

  function updateStatusBadges() {
    el.resultBadgeContainer.innerHTML = "";

    if (!simulationStarted) {
      el.simStatusBadge.className = "status-badge status-idle";
      el.simStatusBadge.textContent = "SIAP";
      return;
    }

    if (nextSymbolIndex < inputString.length) {
      el.simStatusBadge.className = "status-badge status-running";
      el.simStatusBadge.textContent = "BERJALAN";
    } else {
      var isAccepted = noam.util.containsAny(automaton.acceptingStates, currentStates);
      if (isAccepted) {
        el.simStatusBadge.className = "status-badge status-accepted";
        el.simStatusBadge.textContent = "ACCEPTED";
        el.resultBadgeContainer.innerHTML = '<span class="status-badge status-accepted">ACCEPTED (Diterima)</span>';
      } else {
        el.simStatusBadge.className = "status-badge status-rejected";
        el.simStatusBadge.textContent = "REJECTED";
        el.resultBadgeContainer.innerHTML = '<span class="status-badge status-rejected">REJECTED (Ditolak)</span>';
      }
    }
  }

  function updateSimulationUI() {
    colorizeDiagram();
    renderTape();
    updateStatusBadges();

    if (!simulationStarted) {
      el.activeStatesText.textContent = currentStates.length ? "{" + currentStates.join(", ") + "}" : "-";
      el.btnStepBack.disabled = true;
      el.btnStepForward.disabled = true;
      el.btnRunAll.disabled = true;
      return;
    }

    el.activeStatesText.textContent = currentStates.length
      ? "{" + currentStates.join(", ") + "}"
      : "∅ (Tidak ada state aktif)";

    el.btnStepBack.disabled = nextSymbolIndex <= 0;
    el.btnStepForward.disabled = nextSymbolIndex >= inputString.length;
    el.btnRunAll.disabled = nextSymbolIndex >= inputString.length;
  }

  function resetSimulationState(started) {
    if (!automaton) return;
    simulationStarted = started;
    inputString = el.inputString.value;
    nextSymbolIndex = 0;
    currentStates = noam.fsm.computeEpsilonClosure(automaton, [automaton.initialState]);
    updateSimulationUI();
  }

  function startOrResetSimulation() {
    if (!validateTestString()) return;
    resetSimulationState(true);
  }

  el.btnStartReset.addEventListener("click", startOrResetSimulation);

  el.btnStepForward.addEventListener("click", function () {
    if (!simulationStarted || nextSymbolIndex >= inputString.length) return;
    currentStates = noam.fsm.makeTransition(automaton, currentStates, inputString[nextSymbolIndex]);
    nextSymbolIndex += 1;
    updateSimulationUI();
  });

  el.btnStepBack.addEventListener("click", function () {
    if (!simulationStarted || nextSymbolIndex <= 0) return;
    nextSymbolIndex -= 1;
    currentStates = noam.fsm.readString(automaton, inputString.substring(0, nextSymbolIndex).split(""));
    updateSimulationUI();
  });

  el.btnRunAll.addEventListener("click", function () {
    if (!simulationStarted) return;
    while (nextSymbolIndex < inputString.length) {
      currentStates = noam.fsm.makeTransition(automaton, currentStates, inputString[nextSymbolIndex]);
      nextSymbolIndex += 1;
    }
    updateSimulationUI();
  });

  // --- Inisialisasi Awal ---

  function init() {
    el.fsmInput.value = DEFAULT_FSM;
    el.inputString.value = "aab";
    validateMachineInput();
    buildAndRenderAutomaton();
    startOrResetSimulation();
  }

  init();
})();
