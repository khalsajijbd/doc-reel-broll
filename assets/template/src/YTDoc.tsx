/**
 * YTDoc — documentary-style reel template (v1, rebuilt from the style rules).
 *
 * Layers, bottom to top:
 *   1. A-roll (the talking head). Its audio is the ONLY audio in the render.
 *   2. Overlay scenes: B-roll, Claude-app mockup, CTA chip.
 *   3. Captions: one line, Inter SemiBold 600, no box / border / outline / animation.
 *
 * All times in plan.json are SECONDS on the A-roll timeline.
 * Media paths are relative to ./public (e.g. "aroll.mp4", "broll/01.mp4").
 */
import React from "react";
import {
  AbsoluteFill,
  Composition,
  Img,
  Loop,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {loadFont} from "@remotion/google-fonts/Inter";

const {fontFamily} = loadFont("normal", {weights: ["400", "600"], subsets: ["latin"]});

// ---------------------------------------------------------------- palette
const INK = "#26241F"; // dark text on light screens
const BEIGE = "#F5F1EA"; // Claude-mockup background
const MUTED = "#8A8478";
const CORAL = "#D97757";
const SOFT_SHADOW = "0 10px 30px rgba(38,36,31,0.14)";
const CHIP_SHADOW = "0 6px 22px rgba(38,36,31,0.16)";
const RADIUS = 30;
const BORDER = "5px solid #FFFFFF";

// ---------------------------------------------------------------- types
export type Pos = "low" | "mid" | "top";

export type Caption = {
  text: string; // one line, max 4-5 words, Hinglish in Roman script
  start: number; // seconds. The caption stays until the NEXT caption starts.
  pos?: Pos; // default "low"; use "top"/"mid" when low covers important B-roll
  tone?: "light" | "dark"; // default auto: dark on Claude-mockup screens, else light
};

export type GridCell = {src: string; label?: string};

export type Step =
  | {kind: "script"; at: number; text: string}
  | {kind: "grid"; at: number; scenes: GridCell[]; cols?: number; aspect?: number}
  | {kind: "voiceover"; at: number; label?: string; text?: string}
  | {kind: "video"; at: number; src?: string; label?: string};

export type BrollScene = {
  type: "broll";
  start: number;
  end: number;
  src: string; // image or video in ./public
  layout?: "full" | "card-top" | "split";
  clipSeconds?: number; // length of the source clip; loops if the scene is longer
};
export type ClaudeScene = {type: "claude"; start: number; end: number; steps: Step[]};
export type CtaScene = {type: "cta"; start: number; end: number; keyword?: string; text?: string}; // text replaces the Comment chip
export type Scene = BrollScene | ClaudeScene | CtaScene;

export type Plan = {
  fps: number;
  width: number;
  height: number;
  duration: number; // seconds, = A-roll duration
  aroll: string;
  captions: Caption[];
  scenes: Scene[];
};

// ---------------------------------------------------------------- helpers
const isVideo = (src: string) => /\.(mp4|mov|webm|m4v)$/i.test(src);

const useFadeIn = (frames = 5) => {
  const frame = useCurrentFrame();
  return interpolate(frame, [0, frames], [0, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
};

const Media: React.FC<{src: string; clipSeconds?: number; zoom?: boolean}> = ({src, clipSeconds, zoom = true}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();
  const fill: React.CSSProperties = {width: "100%", height: "100%", objectFit: "cover"};
  if (isVideo(src)) {
    const video = <OffthreadVideo src={staticFile(src)} muted style={fill} />;
    return clipSeconds ? <Loop durationInFrames={Math.max(1, Math.round(clipSeconds * fps))}>{video}</Loop> : video;
  }
  // stills get a very slow push-in so they never feel frozen
  const scale = zoom ? interpolate(frame, [0, durationInFrames], [1, 1.06], {extrapolateRight: "clamp"}) : 1;
  return <Img src={staticFile(src)} style={{...fill, transform: `scale(${scale})`}} />;
};

const Card: React.FC<{style?: React.CSSProperties; children?: React.ReactNode}> = ({style, children}) => (
  <div
    style={{
      borderRadius: RADIUS,
      border: BORDER,
      boxShadow: SOFT_SHADOW,
      overflow: "hidden",
      background: "#FFFFFF",
      ...style,
    }}
  >
    {children}
  </div>
);

const Chip: React.FC<{children: React.ReactNode; style?: React.CSSProperties}> = ({children, style}) => (
  <div
    style={{
      display: "inline-block",
      background: "#FFFFFF",
      color: INK,
      borderRadius: 999,
      boxShadow: CHIP_SHADOW,
      fontWeight: 600,
      ...style,
    }}
  >
    {children}
  </div>
);

// ---------------------------------------------------------------- B-roll
const Broll: React.FC<{scene: BrollScene; width: number; height: number}> = ({scene, width, height}) => {
  const opacity = useFadeIn(4);
  const layout = scene.layout ?? "full";
  if (layout === "full") {
    return (
      <AbsoluteFill style={{opacity}}>
        <Media src={scene.src} clipSeconds={scene.clipSeconds} />
      </AbsoluteFill>
    );
  }
  const box: React.CSSProperties =
    layout === "card-top"
      ? {left: 60, top: 110, width: width - 120, height: Math.round(height * 0.53)}
      : {left: 40, top: 40, width: width - 80, height: Math.round(height / 2) - 60}; // split
  return (
    <AbsoluteFill style={{opacity}}>
      <Card style={{position: "absolute", ...box}}>
        <Media src={scene.src} clipSeconds={scene.clipSeconds} />
      </Card>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- Claude-app mockup
const Waveform: React.FC<{progress: number}> = ({progress}) => {
  const bars = 46;
  return (
    <div style={{display: "flex", alignItems: "center", gap: 6, height: 70, flex: 1}}>
      {Array.from({length: bars}).map((_, i) => {
        const h = 14 + Math.abs(Math.sin(i * 1.7) + Math.sin(i * 0.63 + 1)) * 22;
        const played = i / bars <= progress;
        return <div key={i} style={{width: 6, height: h, borderRadius: 3, background: played ? INK : "#D8D2C6"}} />;
      })}
    </div>
  );
};

const StepView: React.FC<{step: Step; appearFrame: number; endFrame: number; width: number}> = ({
  step,
  appearFrame,
  endFrame,
  width,
}) => {
  const frame = useCurrentFrame();
  const local = frame - appearFrame;
  if (local < 0) return null;
  const opacity = interpolate(local, [0, 7], [0, 1], {extrapolateRight: "clamp"});
  const lift = interpolate(local, [0, 7], [14, 0], {extrapolateRight: "clamp"});
  const wrap: React.CSSProperties = {opacity, transform: `translateY(${lift}px)`};
  const label = (t: string) => (
    <div style={{fontSize: 26, fontWeight: 600, color: MUTED, marginBottom: 12, letterSpacing: 0.3}}>{t}</div>
  );

  if (step.kind === "script") {
    return (
      <div style={wrap}>
        {label("You")}
        <Card style={{padding: "34px 38px"}}>
          <div
            style={{
              fontSize: 33,
              lineHeight: 1.5,
              color: INK,
              fontWeight: 400,
              whiteSpace: "pre-wrap",
              display: "-webkit-box",
              WebkitLineClamp: 14,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {step.text}
          </div>
        </Card>
      </div>
    );
  }

  if (step.kind === "grid") {
    const cols = step.cols ?? 3;
    const gap = 20;
    const cell = (width - 120 - gap * (cols - 1)) / cols;
    const aspect = step.aspect ?? 1;
    return (
      <div style={wrap}>
        {label("Claude · scenes")}
        <div style={{display: "grid", gridTemplateColumns: `repeat(${cols}, ${cell}px)`, gap}}>
          {step.scenes.map((s, i) => (
            <Card key={i} style={{width: cell, height: cell / aspect, position: "relative"}}>
              <Media src={s.src} zoom={false} />
              {s.label ? (
                <Chip style={{position: "absolute", left: 12, bottom: 12, fontSize: 22, padding: "6px 16px"}}>
                  {s.label}
                </Chip>
              ) : null}
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (step.kind === "voiceover") {
    const progress = interpolate(frame, [appearFrame, endFrame], [0, 1], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    return (
      <div style={wrap}>
        {label("Claude · voiceover")}
        <Card style={{padding: "28px 34px"}}>
          <div style={{display: "flex", alignItems: "center", gap: 26}}>
            <div
              style={{
                width: 70,
                height: 70,
                borderRadius: 20,
                background: INK,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: 0,
                  height: 0,
                  marginLeft: 6,
                  borderTop: "13px solid transparent",
                  borderBottom: "13px solid transparent",
                  borderLeft: "22px solid #FFFFFF",
                }}
              />
            </div>
            <Waveform progress={progress} />
          </div>
          <div style={{fontSize: 28, color: INK, marginTop: 18, fontWeight: 600}}>
            {step.label ?? "Voiceover ready"}
          </div>
          {step.text ? (
            <div style={{fontSize: 26, color: MUTED, marginTop: 6, lineHeight: 1.4}}>{step.text}</div>
          ) : null}
        </Card>
      </div>
    );
  }

  // step.kind === "video"
  return (
    <div style={wrap}>
      {label("Claude")}
      <Card style={{padding: 26}}>
        <div style={{display: "flex", alignItems: "center", gap: 30}}>
          <div
            style={{
              width: 150,
              height: 266,
              borderRadius: 20,
              overflow: "hidden",
              background: "#E7E1D5",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {step.src ? (
              <Media src={step.src} zoom={false} />
            ) : (
              <div
                style={{
                  width: 0,
                  height: 0,
                  borderTop: "18px solid transparent",
                  borderBottom: "18px solid transparent",
                  borderLeft: "30px solid " + INK,
                }}
              />
            )}
          </div>
          <div style={{flex: 1}}>
            <div style={{fontSize: 38, fontWeight: 600, color: INK, lineHeight: 1.25}}>
              {step.label ?? "Your video is ready"}
            </div>
            <Chip style={{marginTop: 22, fontSize: 26, padding: "10px 26px", border: "2px solid #E7E1D5"}}>
              Download
            </Chip>
          </div>
        </div>
      </Card>
    </div>
  );
};

const ClaudeScreen: React.FC<{scene: ClaudeScene; fps: number; width: number}> = ({scene, fps, width}) => {
  const sceneFrames = Math.round((scene.end - scene.start) * fps);
  const steps = scene.steps;
  return (
    <AbsoluteFill style={{background: BEIGE}}>
      <div style={{position: "absolute", left: 60, top: 78, display: "flex", alignItems: "center", gap: 16}}>
        <div style={{fontSize: 56, color: CORAL, lineHeight: 1}}>✻</div>
        <div style={{fontSize: 44, fontWeight: 600, color: INK}}>Claude</div>
      </div>
      {/* Steps stack top-to-bottom, each new one BELOW the previous. Bottom 400px stays clear for captions. */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 160,
          bottom: 400,
          boxSizing: "border-box",
          padding: "40px 60px", // room so card shadows are not clipped by overflow:hidden
          display: "flex",
          flexDirection: "column",
          gap: 26,
          overflow: "hidden",
        }}
      >
        {steps.map((s, i) => {
          const appearFrame = Math.max(0, Math.round((s.at - scene.start) * fps));
          const next = steps[i + 1];
          const endFrame = next ? Math.round((next.at - scene.start) * fps) : sceneFrames;
          return <StepView key={i} step={s} appearFrame={appearFrame} endFrame={Math.max(appearFrame + 1, endFrame)} width={width} />;
        })}
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- CTA
const Cta: React.FC<{scene: CtaScene; height: number}> = ({scene, height}) => {
  const opacity = useFadeIn(6);
  return (
    <AbsoluteFill style={{opacity, alignItems: "center"}}>
      <div style={{position: "absolute", top: Math.round(height * 0.64)}}>
        <Chip style={{fontSize: 46, padding: "26px 52px"}}>{scene.text ?? `Comment “${scene.keyword}”`}</Chip>
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- captions
const Captions: React.FC<{captions: Caption[]; scenes: Scene[]; fps: number; height: number}> = ({
  captions,
  scenes,
  fps,
  height,
}) => {
  const frame = useCurrentFrame();
  const t = frame / fps;
  const sorted = React.useMemo(() => [...captions].sort((a, b) => a.start - b.start), [captions]);
  let active: Caption | undefined;
  for (const c of sorted) {
    if (c.start <= t + 1e-6) active = c;
    else break;
  }
  if (!active) return null;

  const onLightScreen = scenes.some((s) => s.type === "claude" && t >= s.start && t < s.end);
  const tone = active.tone ?? (onLightScreen ? "dark" : "light");
  const y = {low: 0.8, mid: 0.5, top: 0.12}[active.pos ?? "low"];

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: Math.round(height * y),
        transform: "translateY(-50%)",
        textAlign: "center",
        whiteSpace: "nowrap",
        fontFamily,
        fontWeight: 600,
        fontSize: 60,
        color: tone === "dark" ? INK : "#FFFFFF",
        textShadow: tone === "dark" ? "none" : "0 2px 14px rgba(0,0,0,0.45), 0 1px 3px rgba(0,0,0,0.35)",
      }}
    >
      {active.text}
    </div>
  );
};

// ---------------------------------------------------------------- composition
export const YTDoc: React.FC<Plan> = (plan) => {
  const {fps, width, height} = useVideoConfig();
  const toFrames = (s: number) => Math.round(s * fps);
  return (
    <AbsoluteFill style={{background: "#000", fontFamily}}>
      {/* A-roll plays start to finish: its audio is the only sound in the video. */}
      <OffthreadVideo src={staticFile(plan.aroll)} style={{width: "100%", height: "100%", objectFit: "cover"}} />
      {plan.scenes.map((s, i) => {
        const from = toFrames(s.start);
        const dur = Math.max(1, toFrames(s.end) - from);
        return (
          <Sequence key={i} from={from} durationInFrames={dur}>
            {s.type === "broll" ? <Broll scene={s} width={width} height={height} /> : null}
            {s.type === "claude" ? <ClaudeScreen scene={s} fps={fps} width={width} /> : null}
            {s.type === "cta" ? <Cta scene={s} height={height} /> : null}
          </Sequence>
        );
      })}
      <Captions captions={plan.captions} scenes={plan.scenes} fps={fps} height={height} />
    </AbsoluteFill>
  );
};

const defaultPlan: Plan = {
  fps: 24,
  width: 1080,
  height: 1920,
  duration: 10,
  aroll: "aroll.mp4",
  captions: [{text: "Pehle script likho", start: 0}],
  scenes: [],
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="YTDoc"
    component={YTDoc}
    width={1080}
    height={1920}
    fps={24}
    durationInFrames={240}
    defaultProps={defaultPlan}
    calculateMetadata={({props}) => ({
      durationInFrames: Math.max(1, Math.round(props.duration * props.fps)),
      fps: props.fps,
      width: props.width,
      height: props.height,
    })}
  />
);
