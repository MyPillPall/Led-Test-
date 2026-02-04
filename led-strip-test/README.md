# WS2811 LED Strip Test

Simple chase test for a 5V WS2811 strip using an ESP32-S3 and FastLED.

## Wiring Notes
- **5V** strip power to a stable 5V supply (do not power from the ESP32).
- **GND** from the power supply must connect to ESP32 **GND**.
- **DATA** from ESP32 `GPIO21` to strip data input (DIN).
- For long runs/high-density strips, consider a **level shifter** and **power injection**.

## Settings
- LED count: 60
- Brightness: capped to reduce current draw

## VS Code Control Panel
This repo now includes a VS Code extension that opens a webview control panel
with color, toggles, sliders, and pattern controls. It sends JSON over serial.

Setup:
- Open `vscode-extension` in VS Code.
- Run `npm install` inside `vscode-extension`.
- Press `F5` to launch the Extension Development Host.
- Run the command `LED Strip: Open Control Panel`.

Configure serial settings in VS Code:
- `ledStripControl.port` (e.g. `COM6`)
- `ledStripControl.baudRate` (default `115200`)

Example JSON message sent per update:
`{"power":true,"color":"#ff3366","brightness":128,"pattern":"solid","speed":50,"segmentStart":0,"segmentLength":60,"timestamp":1738700000000}`
