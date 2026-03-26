import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import https from "https";
import http from "http";

export const TEMP_DIR = path.join(__dirname, "..", "tmp");
export const FONT_DIR = path.join(__dirname, "..", "fonts");

fs.mkdirSync(TEMP_DIR, { recursive: true });

const NOTIFY_URL = process.env.NOTIFY_URL || "https://somnal-bot-server.vercel.app/api/bot/send";

export function notifyError(message: string): void {
  if (!NOTIFY_URL || NOTIFY_URL === "none") {
    console.error("[notify]", message);
    return;
  }
  const payload = JSON.stringify({
    CHANNEL_INFO: "공지",
    TYPE: "INFO",
    SERVICE_NAME: "ffmpeg",
    MESSAGE: message,
  });
  const req = https.request(NOTIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) },
  });
  req.on("error", (e) => console.error("Notify failed:", e.message));
  req.end(payload);
}

export function download(url: string, dest: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    const client = url.startsWith("https") ? https : http;
    client
      .get(url, (res) => {
        if (
          res.statusCode! >= 300 &&
          res.statusCode! < 400 &&
          res.headers.location
        ) {
          file.close();
          fs.unlinkSync(dest);
          return download(res.headers.location, dest).then(resolve, reject);
        }
        if (res.statusCode !== 200) {
          file.close();
          fs.unlinkSync(dest);
          return reject(
            new Error(`Download failed: ${res.statusCode} for ${url}`),
          );
        }
        res.pipe(file);
        file.on("finish", () => file.close(() => resolve()));
      })
      .on("error", (err) => {
        fs.unlink(dest, () => {});
        reject(err);
      });
  });
}

export function runFFmpeg(
  args: string[],
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile("ffmpeg", args, { timeout: 1_800_000, maxBuffer: 50 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err)
        return reject(new Error(`ffmpeg error: ${err.message}\n${stderr}`));
      resolve({ stdout, stderr });
    });
  });
}
