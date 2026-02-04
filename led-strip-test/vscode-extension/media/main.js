const vscode = acquireVsCodeApi();

const elements = {
  statusText: document.getElementById("statusText"),
  connectButton: document.getElementById("connectButton"),
  powerToggle: document.getElementById("powerToggle"),
  colorPicker: document.getElementById("colorPicker"),
  brightness: document.getElementById("brightness"),
  brightnessValue: document.getElementById("brightnessValue"),
  patternSelect: document.getElementById("patternSelect"),
  speed: document.getElementById("speed"),
  speedValue: document.getElementById("speedValue"),
  segmentStart: document.getElementById("segmentStart"),
  segmentStartValue: document.getElementById("segmentStartValue"),
  segmentLength: document.getElementById("segmentLength"),
  segmentLengthValue: document.getElementById("segmentLengthValue"),
};

let sendTimer;

function buildPayload() {
  return {
    power: elements.powerToggle.checked,
    color: elements.colorPicker.value,
    brightness: Number(elements.brightness.value),
    pattern: elements.patternSelect.value,
    speed: Number(elements.speed.value),
    segmentStart: Number(elements.segmentStart.value),
    segmentLength: Number(elements.segmentLength.value),
    timestamp: Date.now(),
  };
}

function scheduleSend() {
  if (sendTimer) {
    clearTimeout(sendTimer);
  }
  sendTimer = setTimeout(() => {
    vscode.postMessage({ type: "update", data: buildPayload() });
  }, 80);
}

function updateRanges() {
  elements.brightnessValue.textContent = elements.brightness.value;
  elements.speedValue.textContent = elements.speed.value;
  elements.segmentStartValue.textContent = elements.segmentStart.value;
  elements.segmentLengthValue.textContent = elements.segmentLength.value;
}

elements.connectButton.addEventListener("click", () => {
  vscode.postMessage({ type: "connect" });
});

[
  elements.powerToggle,
  elements.colorPicker,
  elements.brightness,
  elements.patternSelect,
  elements.speed,
  elements.segmentStart,
  elements.segmentLength,
].forEach((input) => {
  input.addEventListener("input", () => {
    updateRanges();
    scheduleSend();
  });
});

window.addEventListener("message", (event) => {
  const message = event.data;
  if (message?.type === "status") {
    elements.statusText.textContent = message.status;
  }
});

updateRanges();
scheduleSend();
