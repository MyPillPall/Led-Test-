"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const serialport_1 = require("serialport");
let activePort;
let activePath;
function activate(context) {
    const command = vscode.commands.registerCommand("ledStripControl.openPanel", () => {
        const panel = vscode.window.createWebviewPanel("ledStripControl", "LED Strip Control", vscode.ViewColumn.One, {
            enableScripts: true,
            localResourceRoots: [
                vscode.Uri.joinPath(context.extensionUri, "media"),
            ],
        });
        panel.webview.html = getWebviewContent(panel.webview, context.extensionUri);
        panel.webview.onDidReceiveMessage(async (message) => {
            if (message?.type === "connect") {
                await tryConnect(panel);
                return;
            }
            if (message?.type === "update") {
                await sendPayload(message.data, panel);
            }
        });
        const status = activePort?.isOpen
            ? `connected (${activePath ?? "unknown"})`
            : "disconnected";
        postStatus(panel, status);
    });
    context.subscriptions.push(command);
}
async function deactivate() {
    if (activePort?.isOpen) {
        await closePort(activePort);
    }
}
function getConfig() {
    const config = vscode.workspace.getConfiguration("ledStripControl");
    return {
        port: config.get("port", ""),
        baudRate: config.get("baudRate", 115200),
        newline: config.get("newline", "\n"),
        autoConnect: config.get("autoConnect", true),
    };
}
async function tryConnect(panel) {
    try {
        await connectSerial(panel);
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "Unknown connection error";
        vscode.window.showErrorMessage(`LED Strip: ${message}`);
        postStatus(panel, `error: ${message}`);
    }
}
async function sendPayload(payload, panel) {
    try {
        const config = getConfig();
        if (!config.autoConnect && !activePort?.isOpen) {
            throw new Error("Serial port is not connected.");
        }
        const port = await connectSerial(panel);
        const line = JSON.stringify(payload) + config.newline;
        await new Promise((resolve, reject) => {
            port.write(line, (error) => {
                if (error) {
                    reject(error);
                    return;
                }
                resolve();
            });
        });
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "Failed to send message";
        vscode.window.showErrorMessage(`LED Strip: ${message}`);
        postStatus(panel, `error: ${message}`);
    }
}
async function connectSerial(panel) {
    const config = getConfig();
    if (!config.port) {
        throw new Error("Serial port not set. Configure ledStripControl.port in settings.");
    }
    if (activePort?.isOpen && activePath === config.port) {
        return activePort;
    }
    if (activePort?.isOpen) {
        await closePort(activePort);
    }
    const port = new serialport_1.SerialPort({
        path: config.port,
        baudRate: config.baudRate,
        autoOpen: false,
    });
    await new Promise((resolve, reject) => {
        port.open((error) => {
            if (error) {
                reject(error);
                return;
            }
            resolve();
        });
    });
    port.on("error", (error) => {
        activePort = undefined;
        activePath = undefined;
        postStatus(panel, `error: ${error.message}`);
    });
    port.on("close", () => {
        activePort = undefined;
        activePath = undefined;
        postStatus(panel, "disconnected");
    });
    activePort = port;
    activePath = config.port;
    postStatus(panel, `connected (${config.port})`);
    return port;
}
async function closePort(port) {
    await new Promise((resolve) => {
        port.close(() => resolve());
    });
}
function postStatus(panel, status) {
    if (!panel) {
        return;
    }
    panel.webview.postMessage({ type: "status", status });
}
function getWebviewContent(webview, extensionUri) {
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, "media", "main.js"));
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, "media", "main.css"));
    const nonce = getNonce();
    return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}';" />
    <link href="${styleUri}" rel="stylesheet" />
    <title>LED Strip Control</title>
  </head>
  <body>
    <div class="container">
      <header class="header">
        <div>
          <h1>LED Strip Control</h1>
          <p class="subtle">Send updates over serial in JSON format.</p>
        </div>
        <div class="status">
          <span id="statusText">disconnected</span>
          <button id="connectButton" type="button">Connect</button>
        </div>
      </header>

      <section class="card">
        <label class="row">
          <span>Power</span>
          <input id="powerToggle" type="checkbox" checked />
        </label>

        <label class="row">
          <span>Color</span>
          <input id="colorPicker" type="color" value="#ff3366" />
        </label>

        <div class="row range">
          <label for="brightness">
            Brightness <span id="brightnessValue">128</span>
          </label>
          <input id="brightness" type="range" min="0" max="255" value="128" />
        </div>
      </section>

      <section class="card">
        <label class="row">
          <span>Pattern</span>
          <select id="patternSelect">
            <option value="solid">Solid</option>
            <option value="rainbow">Rainbow</option>
            <option value="chase">Chase</option>
            <option value="pulse">Pulse</option>
            <option value="twinkle">Twinkle</option>
          </select>
        </label>

        <div class="row range">
          <label for="speed">
            Speed <span id="speedValue">50</span>
          </label>
          <input id="speed" type="range" min="1" max="100" value="50" />
        </div>
      </section>

      <section class="card">
        <div class="row range">
          <label for="segmentStart">
            Segment Start <span id="segmentStartValue">0</span>
          </label>
          <input id="segmentStart" type="range" min="0" max="59" value="0" />
        </div>

        <div class="row range">
          <label for="segmentLength">
            Segment Length <span id="segmentLengthValue">60</span>
          </label>
          <input id="segmentLength" type="range" min="1" max="60" value="60" />
        </div>
      </section>
    </div>

    <script nonce="${nonce}" src="${scriptUri}"></script>
  </body>
</html>`;
}
function getNonce() {
    let text = "";
    const possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    for (let i = 0; i < 32; i += 1) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}
//# sourceMappingURL=extension.js.map