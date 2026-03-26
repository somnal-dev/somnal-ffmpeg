export interface Watermark {
  text: string;
  position?: string;
  alpha?: string;
  fontSize?: number;
}

export interface Equalizer {
  width?: number;
  height?: number;
  opacity?: string;
  colors?: string;
}

export interface MergeRequestBody {
  cover_image: string;
  mp3_list: string[];
  watermark?: Watermark;
  equalizer?: boolean | Equalizer;
  test?: boolean;
}

export interface SubtitleStyle {
  fontSize?: number;
  fontColor?: string;
  outline?: number;
  outlineColor?: string;
  position?: "bottom" | "top" | "center";
  fontName?: string;
  shadow?: number;
}

export interface MergeAudioVideoRequestBody {
  video_url: string;
  audio_url: string;
  srt?: string;
  subtitle_style?: SubtitleStyle;
}
