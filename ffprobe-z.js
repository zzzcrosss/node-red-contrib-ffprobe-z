module.exports = function (RED) {
    function FFprobeZNode(config) {
        RED.nodes.createNode(this, config);
        const node = this;
        const { spawn } = require("child_process");
        const path = require("path");
        const fs = require("fs");

        // Percorso ffprobe
        let ffprobePath = config.ffprobePath && config.ffprobePath.trim();
        if (!ffprobePath) {
            // Prova prima nella cartella bin del nodo, poi quello di sistema
            const localPath = path.join(__dirname, "bin", process.platform === "win32" ? "ffprobe.exe" : "ffprobe");
            ffprobePath = fs.existsSync(localPath) ? localPath : "ffprobe";
        }

        const defaultTimeout = parseInt(config.timeout) || 10000;

        function nowTime() {
            return new Date().toLocaleTimeString('it-IT', { hour12: false });
        }

        function normalizePath(inputPath) {
            if (!inputPath) return "";
            let p = String(inputPath).trim();

            // Converti slash in backslash solo su Windows
            if (process.platform === "win32") {
                p = p.replace(/\//g, "\\").replace(/\\+/g, "\\");
            }
            return p;
        }

        node.on("input", function (msg) {
            if (!msg.payload) msg.payload = {};

            msg.payload.status = 1;
            msg.payload.processingSuccess = false;
            msg.payload.fileOpened = false;
            msg.payload.error = null;

            // Supporto per msg.payload come stringa diretta
            let inputPath = msg.payload.path || msg.payload.filePath || msg.payload;

            if (typeof inputPath !== "string" || !inputPath.trim()) {
                node.status({ fill: "red", shape: "ring", text: "Path mancante" });
                msg.payload.error = "File path is missing or invalid";
                return node.send(msg);
            }

            const filePath = normalizePath(inputPath);

            // Verifica esistenza file
            try {
                fs.accessSync(filePath, fs.constants.R_OK);
            } catch (e) {
                node.status({ fill: "red", shape: "ring", text: "File non trovato" });
                msg.payload.error = "File not found or inaccessible";
                return node.send(msg);
            }

            node.status({
                fill: "yellow",
                shape: "dot",
                text: `Analisi in corso... (${nowTime()})`
            });

            // Argomenti di default
            let args = [
                "-v", "quiet",
                "-print_format", "json",
                "-show_format",
                "-show_streams",
                "-show_chapters",
                filePath
            ];

            // Override completo se l'utente fornisce args
            if (Array.isArray(msg.payload.args)) {
                args = msg.payload.args;
            }

            const child = spawn(ffprobePath, args, {
                windowsHide: true,
                stdio: ["ignore", "pipe", "pipe"]
            });

            let stdout = [];
            let stderr = [];

            const timeout = setTimeout(() => {
                child.kill();
                node.status({ fill: "red", shape: "ring", text: "Timeout" });
                msg.payload.error = "FFprobe timeout exceeded";
                node.send(msg);
            }, defaultTimeout);

            child.stdout.on("data", chunk => stdout.push(chunk));
            child.stderr.on("data", chunk => stderr.push(chunk));

            child.on("error", err => {
                clearTimeout(timeout);
                node.status({ fill: "red", shape: "ring", text: "Errore avvio" });
                msg.payload.error = `Failed to start ffprobe: ${err.message}`;
                node.send(msg);
            });

            child.on("close", code => {
                clearTimeout(timeout);

                const output = Buffer.concat(stdout).toString("utf8").trim();
                const errorOutput = Buffer.concat(stderr).toString("utf8").trim();

                if (code !== 0) {
                    node.status({ fill: "red", shape: "ring", text: `Exit ${code}` });
                    msg.payload.error = `ffprobe exited with code ${code}`;
                    if (errorOutput) msg.payload.stderr = errorOutput;
                    return node.send(msg);
                }

                try {
                    if (!output) throw new Error("No output from ffprobe");

                    const json = JSON.parse(output);
                    msg.ffprobe = json;

                    msg.payload.fileOpened = true;
                    msg.payload.processingSuccess = true;
                    msg.payload.status = 0;
                    msg.payload.error = null;

                    node.status({
                        fill: "green",
                        shape: "dot",
                        text: `Completato (${nowTime()})`
                    });

                    node.send(msg);

                } catch (e) {
                    node.status({ fill: "red", shape: "ring", text: "Parse error" });
                    msg.payload.error = `JSON parse error: ${e.message}`;
                    msg.payload.rawOutput = output.substring(0, 1000);
                    node.send(msg);
                }
            });
        });
    }

    RED.nodes.registerType("ffprobe-z", FFprobeZNode);
};