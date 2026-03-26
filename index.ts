import express from "express";
import swaggerUi from "swagger-ui-express";
import { swaggerDocument } from "./lib/swagger";
import mergeRoute from "./routes/merge";
import mergeVideosRoute from "./routes/merge-videos";
import mergeAudioVideoRoute from "./routes/merge-audio-video";

const app = express();
app.use(express.json());

app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));
app.use("/merge", mergeRoute);
app.use("/merge-videos", mergeVideosRoute);
app.use("/merge-audio-video", mergeAudioVideoRoute);

const PORT = process.env.PORT || 41001;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Swagger docs: http://localhost:${PORT}/docs`);
});
