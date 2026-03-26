import { Router, Request, Response } from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { TEMP_DIR, download, runFFmpeg, notifyError } from "../lib/utils";

const router = Router();

router.post(
  "/",
  async (req: Request<{}, any, { video_urls: string[] }>, res: Response) => {
    req.setTimeout(0);
    res.setTimeout(0);
    const { video_urls } = req.body;

    if (!Array.isArray(video_urls) || video_urls.length === 0) {
      const msg = "video_urls(string[])를 제공해주세요.";
      notifyError(msg);
      res.status(400).json({ error: msg });
      return;
    }

    const jobId = crypto.randomUUID();
    const jobDir = path.join(TEMP_DIR, jobId);
    fs.mkdirSync(jobDir, { recursive: true });

    try {
      const videoPaths: string[] = [];
      await Promise.all(
        video_urls.map(async (url, i) => {
          const ext = path.extname(new URL(url).pathname) || ".mp4";
          const filePath = path.join(jobDir, `video_${String(i).padStart(3, "0")}${ext}`);
          await download(url, filePath);
          videoPaths[i] = filePath;
        }),
      );

      const normalizedPaths: string[] = [];
      for (let i = 0; i < videoPaths.length; i++) {
        const normPath = path.join(jobDir, `norm_${String(i).padStart(3, "0")}.ts`);
        await runFFmpeg([
          "-y", "-i", videoPaths[i],
          "-c:v", "libx264", "-c:a", "aac", "-b:a", "192k",
          "-pix_fmt", "yuv420p", "-f", "mpegts", normPath,
        ]);
        normalizedPaths.push(normPath);
      }

      const outputPath = path.join(jobDir, "merged.mp4");
      const concatInput = normalizedPaths.join("|");
      await runFFmpeg([
        "-y", "-i", `concat:${concatInput}`,
        "-c:v", "libx264", "-c:a", "aac", "-b:a", "192k",
        "-pix_fmt", "yuv420p", outputPath,
      ]);

      res.download(outputPath, "merged.mp4", (err) => {
        fs.rm(jobDir, { recursive: true, force: true }, () => {});
        if (err && !res.headersSent) {
          notifyError(`파일 전송 오류: ${err.message}`);
          res.status(500).json({ error: "파일 전송 중 오류가 발생했습니다." });
        }
      });
    } catch (err) {
      fs.rm(jobDir, { recursive: true, force: true }, () => {});
      const message = err instanceof Error ? err.message : String(err);
      console.error("Merge-videos error:", message);
      notifyError(message);
      res.status(500).json({ error: message });
    }
  },
);

export default router;
