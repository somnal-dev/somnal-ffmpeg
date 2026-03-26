import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { MergeAudioVideoRequestBody, SubtitleStyle } from "../lib/types";
import { TEMP_DIR, FONT_DIR, download, runFFmpeg, notifyError } from "../lib/utils";

const COLOR_NAMES: Record<string, string> = {
  white: "#FFFFFF", black: "#000000", red: "#FF0000", green: "#00FF00",
  blue: "#0000FF", yellow: "#FFFF00", cyan: "#00FFFF", magenta: "#FF00FF",
  orange: "#FFA500", pink: "#FFC0CB", gray: "#808080", grey: "#808080",
  purple: "#800080", brown: "#A52A2A",
};

/** "#RRGGBB" → ASS "&H00BBGGRR" */
function toAssBgr(hex: string): string {
  const h = hex.replace("#", "");
  const r = h.slice(0, 2);
  const g = h.slice(2, 4);
  const b = h.slice(4, 6);
  return `&H00${b}${g}${r}`;
}

function resolveColor(value: string | undefined, fallback: string): string {
  if (!value) return toAssBgr(fallback);
  const lower = value.trim().toLowerCase();
  if (COLOR_NAMES[lower]) return toAssBgr(COLOR_NAMES[lower]);
  if (/^#?[0-9a-f]{6}$/i.test(lower)) return toAssBgr(lower.startsWith("#") ? lower : `#${lower}`);
  return toAssBgr(fallback);
}

/** SRT 타임코드 "HH:MM:SS,mmm" → ASS 타임코드 "H:MM:SS.cc" */
function srtTimeToAss(t: string): string {
  const [h, m, rest] = t.trim().split(":");
  const [s, ms] = rest.split(",");
  const cs = Math.round(parseInt(ms, 10) / 10).toString().padStart(2, "0");
  return `${parseInt(h, 10)}:${m}:${s}.${cs}`;
}

/** SRT 텍스트를 ASS 파일로 변환 */
function srtToAss(raw: string, style: SubtitleStyle): string {
  const fontSize = style.fontSize || 20;
  const fontColor = resolveColor(style.fontColor, "#FFFFFF");
  const outline = style.outline ?? 0;
  const shadow = style.shadow ?? 1;
  const outlineColor = resolveColor(style.outlineColor, "#000000");
  const alignment = style.position === "top" ? 8 : style.position === "center" ? 5 : 2;
  const marginV = style.position === "center" ? 0 : 30;
  const fontName = style.fontName || "NanumGothicBold";

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${fontName},${fontSize},${fontColor},${fontColor},${outlineColor},&H00000000,0,0,0,0,100,100,0,0,1,${outline},${shadow},${alignment},20,20,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text`;

  const blocks = raw.trim().split(/\n\n+/);
  const dialogues: string[] = [];

  for (const block of blocks) {
    const lines = block.trim().split("\n");
    // 시퀀스 번호가 있으면 건너뛰기
    let idx = 0;
    if (/^\d+$/.test(lines[0])) idx = 1;
    // 타임코드 라인 찾기
    const timeMatch = lines[idx]?.match(/(\d{2}:\d{2}:\d{2},\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2},\d{3})/);
    if (!timeMatch) continue;
    const start = srtTimeToAss(timeMatch[1]);
    const end = srtTimeToAss(timeMatch[2]);
    const text = lines.slice(idx + 1).join("\\N");
    dialogues.push(`Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`);
  }

  return header + "\n" + dialogues.join("\n") + "\n";
}

const router = Router();

router.post(
  "/",
  async (req: Request<{}, any, MergeAudioVideoRequestBody>, res: Response) => {
    req.setTimeout(0);
    res.setTimeout(0);
    const { video_url, audio_url, srt, subtitle_style } = req.body;

    if (!video_url || !audio_url) {
      const msg = "video_url(string)과 audio_url(string)을 제공해주세요.";
      notifyError(msg);
      res.status(400).json({ error: msg });
      return;
    }

    const jobId = crypto.randomUUID();
    const jobDir = path.join(TEMP_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    try {
      const videoExt = path.extname(new URL(video_url).pathname) || ".mp4";
      const audioExt = path.extname(new URL(audio_url).pathname) || ".mp3";
      const videoPath = path.join(jobDir, `video${videoExt}`);
      const audioPath = path.join(jobDir, `audio${audioExt}`);
      await Promise.all([
        download(video_url, videoPath),
        download(audio_url, audioPath),
      ]);

      const outputPath = path.join(jobDir, "output.mp4");

      if (srt) {
        // SRT → ASS 변환
        const assPath = path.join(jobDir, "subtitle.ass");
        const style = subtitle_style || {};
        fs.writeFileSync(assPath, srtToAss(srt, style), "utf-8");

        // ffmpeg subtitles 필터에서 경로의 특수문자 이스케이프
        const escapedAssPath = assPath.replace(/\\/g, "\\\\").replace(/:/g, "\\:");
        const escapedFontDir = FONT_DIR.replace(/\\/g, "\\\\").replace(/:/g, "\\:");

        await runFFmpeg([
          "-y", "-i", videoPath, "-i", audioPath,
          "-vf", `subtitles='${escapedAssPath}':fontsdir='${escapedFontDir}'`,
          "-c:v", "libx264", "-c:a", "aac", "-b:a", "192k",
          "-map", "0:v:0", "-map", "1:a:0",
          "-shortest", outputPath,
        ]);
      } else {
        // 자막 없이 기존 방식
        await runFFmpeg([
          "-y", "-i", videoPath, "-i", audioPath,
          "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
          "-map", "0:v:0", "-map", "1:a:0",
          "-shortest", outputPath,
        ]);
      }

      res.download(outputPath, "output.mp4", (err) => {
        fs.rm(jobDir, { recursive: true, force: true }, () => {});
        if (err && !res.headersSent) {
          notifyError(`파일 전송 오류: ${err.message}`);
          res.status(500).json({ error: "파일 전송 중 오류가 발생했습니다." });
        }
      });
    } catch (err) {
      fs.rm(jobDir, { recursive: true, force: true }, () => {});
      const message = err instanceof Error ? err.message : String(err);
      console.error("Merge-audio-video error:", message);
      notifyError(message);
      res.status(500).json({ error: message });
    }
  },
);

export default router;
