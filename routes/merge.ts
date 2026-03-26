import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { MergeRequestBody, Equalizer } from "../lib/types";
import { TEMP_DIR, FONT_DIR, download, runFFmpeg, notifyError } from "../lib/utils";
import { buildDrawtextPosition, buildEqualizerFilter } from "../lib/filters";

const router = Router();

router.post(
  "/",
  async (req: Request<{}, any, MergeRequestBody>, res: Response) => {
    req.setTimeout(0);
    res.setTimeout(0);
    const { cover_image, mp3_list, watermark, equalizer, test } = req.body;

    if (!cover_image || !Array.isArray(mp3_list) || mp3_list.length === 0) {
      const msg = "cover_image(string)과 mp3_list(string[])를 제공해주세요.";
      notifyError(msg);
      res.status(400).json({ error: msg });
      return;
    }

    const jobId = crypto.randomUUID();
    const jobDir = path.join(TEMP_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    try {
      const coverExt = path.extname(new URL(cover_image).pathname) || ".jpg";
      const coverPath = path.join(jobDir, `cover${coverExt}`);
      await download(cover_image, coverPath);

      const mp3Paths: string[] = [];
      await Promise.all(
        mp3_list.map(async (url, i) => {
          const mp3Path = path.join(jobDir, `track_${String(i).padStart(3, "0")}.mp3`);
          await download(url, mp3Path);
          mp3Paths[i] = mp3Path;
        }),
      );

      const listPath = path.join(jobDir, "filelist.txt");
      const listContent = mp3Paths.map((p) => `file '${p}'`).join("\n");
      fs.writeFileSync(listPath, listContent);

      const mergedPath = path.join(jobDir, "merged.mp3");
      await runFFmpeg(["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", mergedPath]);

      const outputPath = path.join(jobDir, "output.mp4");
      const eqConfig: Equalizer | null = equalizer
        ? (typeof equalizer === "object" ? equalizer : {})
        : null;

      if (watermark) {
        const fontPath = path.join(FONT_DIR, "Galada-Regular.ttf");
        const alpha = watermark.alpha || "0.4";
        const fontSize = watermark.fontSize || 150;
        const pos = buildDrawtextPosition(watermark.position || "center");
        const escapedText = watermark.text.replace(/'/g, "'\\''").replace(/:/g, "\\:");
        const drawtext = `drawtext=text='${escapedText}':fontfile='${fontPath}':fontsize=${fontSize}:fontcolor=white@${alpha}:${pos}`;
        const debugLine = test ? ",drawbox=x=(iw-1)/2:y=0:w=1:h=ih:color=red@0.8" : "";

        let filterComplex: string;
        if (eqConfig) {
          const eqFilter = buildEqualizerFilter("[1:a]", eqConfig);
          filterComplex = [
            `[0]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2${debugLine},${drawtext}[bg]`,
            eqFilter,
            `[bg][eq]overlay=(W-w)/2:H-h-30:format=auto,format=yuv420p[v]`,
          ].join(";");
        } else {
          filterComplex = `[0]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2${debugLine},${drawtext},format=yuv420p[v]`;
        }

        await runFFmpeg([
          "-y", "-loop", "1", "-i", coverPath, "-i", mergedPath,
          "-filter_complex", filterComplex,
          "-map", "[v]", "-map", "1:a",
          "-c:v", "libx264", "-tune", "stillimage",
          "-c:a", "aac", "-b:a", "192k", "-pix_fmt", "yuv420p",
          "-shortest", outputPath,
        ]);
      } else if (eqConfig) {
        const debugLine = test ? ",drawbox=x=(iw-1)/2:y=0:w=1:h=ih:color=red@0.8" : "";
        const eqFilter = buildEqualizerFilter("[1:a]", eqConfig);
        const filterComplex = [
          `[0]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2${debugLine}[bg]`,
          eqFilter,
          `[bg][eq]overlay=(W-w)/2:H-h-30:format=auto,format=yuv420p[v]`,
        ].join(";");

        await runFFmpeg([
          "-y", "-loop", "1", "-i", coverPath, "-i", mergedPath,
          "-filter_complex", filterComplex,
          "-map", "[v]", "-map", "1:a",
          "-c:v", "libx264", "-tune", "stillimage",
          "-c:a", "aac", "-b:a", "192k", "-pix_fmt", "yuv420p",
          "-shortest", outputPath,
        ]);
      } else {
        await runFFmpeg([
          "-y", "-loop", "1", "-i", coverPath, "-i", mergedPath,
          "-c:v", "libx264", "-tune", "stillimage",
          "-c:a", "aac", "-b:a", "192k", "-pix_fmt", "yuv420p",
          "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2",
          "-shortest", outputPath,
        ]);
      }

      res.download(outputPath, "playlist.mp4", (err) => {
        fs.rm(jobDir, { recursive: true, force: true }, () => {});
        if (err && !res.headersSent) {
          notifyError(`파일 전송 오류: ${err.message}`);
          res.status(500).json({ error: "파일 전송 중 오류가 발생했습니다." });
        }
      });
    } catch (err) {
      fs.rm(jobDir, { recursive: true, force: true }, () => {});
      const message = err instanceof Error ? err.message : String(err);
      console.error("Merge error:", err);
      notifyError(message);
      res.status(500).json({ error: message });
    }
  },
);

export default router;
