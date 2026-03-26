export const swaggerDocument = {
  openapi: "3.0.0",
  info: {
    title: "FFmpeg API",
    version: "1.0.0",
    description: "영상/오디오 처리 서버",
  },
  paths: {
    "/merge": {
      post: {
        summary: "커버 이미지 + MP3 → MP4 영상 생성",
        description: "커버 이미지와 MP3 파일들을 합쳐 하나의 MP4 영상을 만듭니다. 워터마크, 이퀄라이저 옵션 지원.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["cover_image", "mp3_list"],
                properties: {
                  cover_image: { type: "string", example: "https://example.com/cover.jpg" },
                  mp3_list: {
                    type: "array",
                    items: { type: "string" },
                    example: ["https://example.com/track1.mp3", "https://example.com/track2.mp3"],
                  },
                  watermark: {
                    type: "object",
                    properties: {
                      text: { type: "string", example: "My Channel" },
                      position: { type: "string", enum: ["top-left", "top", "top-right", "left", "center", "right", "bottom-left", "bottom", "bottom-right"], example: "center" },
                      alpha: { type: "string", example: "0.4" },
                      fontSize: { type: "number", example: 150 },
                    },
                  },
                  equalizer: {
                    oneOf: [
                      { type: "boolean", example: true },
                      {
                        type: "object",
                        properties: {
                          width: { type: "number", example: 200 },
                          height: { type: "number", example: 160 },
                          opacity: { type: "string", example: "0.7" },
                          colors: { type: "string", example: "white" },
                        },
                      },
                    ],
                  },
                  test: { type: "boolean", example: false },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "MP4 파일 반환", content: { "video/mp4": {} } },
          "400": { description: "잘못된 요청" },
          "500": { description: "서버 오류" },
        },
      },
    },
    "/merge-videos": {
      post: {
        summary: "여러 영상을 하나로 이어붙이기",
        description: "여러 영상 URL을 받아 순서대로 이어붙인 하나의 MP4를 반환합니다.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["video_urls"],
                properties: {
                  video_urls: {
                    type: "array",
                    items: { type: "string" },
                    example: [
                      "https://example.com/scene1.mp4",
                      "https://example.com/scene2.mp4",
                      "https://example.com/scene3.mp4",
                    ],
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "합쳐진 MP4 파일 반환", content: { "video/mp4": {} } },
          "400": { description: "잘못된 요청" },
          "500": { description: "서버 오류" },
        },
      },
    },
    "/merge-audio-video": {
      post: {
        summary: "영상 + 오디오 합성 (자막 옵션)",
        description: "영상 URL과 오디오 URL을 받아 오디오가 합성된 MP4를 반환합니다. srt를 전달하면 자막이 burn-in 됩니다.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["video_url", "audio_url"],
                properties: {
                  video_url: { type: "string", example: "https://example.com/video.mp4" },
                  audio_url: { type: "string", example: "https://example.com/audio.mp3" },
                  srt: {
                    type: "string",
                    description: "SRT 형식 자막 텍스트 (옵션). 전달 시 영상에 자막이 burn-in 됩니다.",
                    example: "1\n00:00:00,000 --> 00:00:03,670\n50대, 60대. 이제 문화 생활이 다시 뜨겁습니다.\n\n2\n00:00:04,300 --> 00:00:08,460\n50대 낭만족은 문화예술 교육 경험이 가장 높은 세대예요.",
                  },
                  subtitle_style: {
                    type: "object",
                    description: "자막 스타일 설정 (옵션)",
                    properties: {
                      fontSize: { type: "number", description: "폰트 크기 (기본: 20)", example: 20 },
                      fontColor: { type: "string", description: "폰트 색상 hex (기본: #FFFFFF)", example: "#FFFFFF" },
                      outline: { type: "number", description: "외곽선 두께 (기본: 2)", example: 2 },
                      outlineColor: { type: "string", description: "외곽선 색상 hex (기본: #000000)", example: "#000000" },
                      position: { type: "string", enum: ["bottom", "top", "center"], description: "자막 위치 (기본: bottom)", example: "bottom" },
                      fontName: { type: "string", description: "fonts/ 폴더 내 폰트 파일명 (확장자 제외, 기본: NanumGothicBold)", example: "NanumGothicBold" },
                    },
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "합성된 MP4 파일 반환", content: { "video/mp4": {} } },
          "400": { description: "잘못된 요청" },
          "500": { description: "서버 오류" },
        },
      },
    },
  },
};
