/**
 * Product reel: hook line on top, problem -> one system -> process -> N product screens tilted in 3D
 * -> plain facts -> CTA. Everything (copy, products, brand, voiceover) comes from ../plan.json,
 * scene timing from ../timing.json (written by scripts/retime.mjs). Edit those, not this file.
 */
import React from "react";
import {AbsoluteFill, Audio, Composition, Easing, Img, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from "remotion";
import {loadFont as loadHanken} from "@remotion/google-fonts/HankenGrotesk";
import {loadFont as loadInter} from "@remotion/google-fonts/Inter";
import {loadFont as loadDmSans} from "@remotion/google-fonts/DMSans";
import {loadFont as loadGeistMono} from "@remotion/google-fonts/GeistMono";
import {loadFont as loadJetBrains} from "@remotion/google-fonts/JetBrainsMono";
import rawPlan from "../plan.json";
import rawTiming from "./timing.json";

type Build = {tag: string; name: string; screen?: string; mobile?: string; phones?: string[]};
type Plan = {
  fps: number;
  width: number;
  height: number;
  brand: {sans: string; mono: string; ink: string; ink2?: string; surface?: string; divider: string; muted: string; mutedOnDark: string; accent: string};
  hook: string;
  problem?: {title: string; items: {label: string}[]};
  system?: {badge: string; title: string; tiles: string[]};
  process?: {title: string; tags: string[]};
  builds?: Build[];
  facts?: {title: string; tiles: {v: string; l: string}[]};
  cta?: {title: string; sub?: string; chipLabel: string; phone: string; site: string; footer?: string};
};
type SceneName = "problem" | "system" | "process" | "builds" | "facts" | "cta";
type Timing = {total: number; scenes: Partial<Record<SceneName, {from: number; dur: number; per?: number}>>; vo: {from: number; file: string}[]};

const plan = rawPlan as unknown as Plan;
const timing = rawTiming as unknown as Timing;
const B = plan.brand;
const INK = B.ink;
const INK_2 = B.ink2 ?? "#1F2937";
const DIVIDER = B.divider;
const MUTED = B.muted;
const MUTED_ON_DARK = B.mutedOnDark;
const ACCENT = B.accent;
const WHITE = "#FFFFFF";
const HARD_SHADOW = `10px 10px 0 ${INK}14`;
const W = plan.width;

const SANS: Record<string, () => string> = {
  HankenGrotesk: () => loadHanken("normal", {weights: ["500", "700", "800"], subsets: ["latin"]}).fontFamily,
  Inter: () => loadInter("normal", {weights: ["500", "700", "800"], subsets: ["latin"]}).fontFamily,
  DMSans: () => loadDmSans("normal", {weights: ["500", "700"], subsets: ["latin"]}).fontFamily,
};
const MONO: Record<string, () => string> = {
  GeistMono: () => loadGeistMono("normal", {weights: ["500", "600"], subsets: ["latin"]}).fontFamily,
  JetBrainsMono: () => loadJetBrains("normal", {weights: ["500", "600"], subsets: ["latin"]}).fontFamily,
};
const sans = (SANS[B.sans] ?? SANS.HankenGrotesk)();
const mono = (MONO[B.mono] ?? MONO.GeistMono)();

const S = timing.scenes;
const ctaFrom = S.cta?.from ?? Number.POSITIVE_INFINITY;
export const TOTAL = timing.total;

const useSpring = (delay = 0) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, config: {damping: 200}});
};

const Eyebrow: React.FC<{children: React.ReactNode; color?: string; size?: number}> = ({children, color = MUTED, size = 22}) => (
  <div style={{fontFamily: sans, fontWeight: 800, fontSize: size, letterSpacing: "0.1em", textTransform: "uppercase", color}}>{children}</div>
);

const Kinetic: React.FC<{text: string; top: number; size: number; color?: string; delay?: number}> = ({text, top, size, color = INK, delay = 0}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <div style={{position: "absolute", left: 80, right: 80, top, textAlign: "center", fontFamily: sans, fontWeight: 800, fontSize: size, lineHeight: 1.06, letterSpacing: "-0.02em", color}}>
      {text.split(" ").map((w, i) => {
        const p = spring({frame: frame - delay - i * 4, fps, config: {damping: 200}});
        return (
          <span key={i} style={{display: "inline-block", opacity: p, transform: `translateY(${(1 - p) * 44}px)`, marginRight: "0.26em"}}>
            {w}
          </span>
        );
      })}
    </div>
  );
};

const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const dark = frame >= ctaFrom;
  const line = dark ? INK_2 : DIVIDER;
  const drift = (frame * 0.35) % 120;
  return (
    <AbsoluteFill style={{background: dark ? INK : "linear-gradient(180deg,#FFFFFF 0%,#F3F4F6 100%)"}}>
      <AbsoluteFill
        style={{
          backgroundImage: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`,
          backgroundSize: "120px 120px",
          backgroundPosition: `${-drift}px ${-drift}px`,
          opacity: 0.6,
        }}
      />
    </AbsoluteFill>
  );
};

const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const dark = frame >= ctaFrom;
  const p = spring({frame, fps, config: {damping: 200}});
  return (
    <div style={{position: "absolute", left: 0, right: 0, top: 270, display: "flex", justifyContent: "center", opacity: p}}>
      <div style={{background: dark ? WHITE : INK, color: dark ? INK : WHITE, fontFamily: sans, fontWeight: 700, fontSize: 46, lineHeight: 1.15, letterSpacing: "-0.01em", textAlign: "center", padding: "22px 34px", maxWidth: 900, textWrap: "balance"}}>
        {plan.hook}
      </div>
    </div>
  );
};

const BARS = [[0.92, 0.6, 0.78, 0.45], [0.7, 0.85, 0.5, 0.66], [0.88, 0.55, 0.72, 0.4], [0.6, 0.8, 0.45, 0.7]];
const Problem: React.FC<{d: NonNullable<Plan["problem"]>}> = ({d}) => (
  <AbsoluteFill>
    {d.items.slice(0, 4).map((it, i) => {
      const p = useSpring(i * 12);
      const rot = [-4, 3, -2, 2][i];
      return (
        <div key={it.label} style={{position: "absolute", left: 150 + [-60, 50, -20, 40][i], top: 500 + i * 150, width: 780, height: 270, background: WHITE, border: `2px solid ${INK}`, boxShadow: HARD_SHADOW, padding: "30px 36px", transform: `translateX(${(1 - p) * 1000}px) rotate(${rot * p}deg)`}}>
          <Eyebrow color={INK}>{it.label}</Eyebrow>
          <div style={{marginTop: 26, display: "flex", flexDirection: "column", gap: 16}}>
            {BARS[i].map((b, j) => (
              <div key={j} style={{height: 14, width: `${b * 100}%`, background: DIVIDER}} />
            ))}
          </div>
        </div>
      );
    })}
    <Kinetic text={d.title} top={1150 + Math.max(0, d.items.length - 3) * 150} size={78} delay={36} />
  </AbsoluteFill>
);

const System: React.FC<{d: NonNullable<Plan["system"]>}> = ({d}) => {
  const frame = useCurrentFrame();
  const p = useSpring(0);
  return (
    <AbsoluteFill>
      <div style={{position: "absolute", left: 90, top: 500, width: 900, height: 640, background: INK, padding: 36, clipPath: `inset(0 ${(1 - p) * 100}% 0 0)`}}>
        <div style={{display: "flex", alignItems: "center", gap: 14, marginBottom: 28}}>
          <div style={{width: 16, height: 16, borderRadius: 999, background: ACCENT}} />
          <Eyebrow color={WHITE}>{d.badge}</Eyebrow>
        </div>
        <div style={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, background: INK_2}}>
          {d.tiles.slice(0, 4).map((t, i) => {
            const g = interpolate(frame, [18 + i * 8, 58 + i * 8], [0.1, 1], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic)});
            return (
              <div key={t} style={{background: INK, padding: "26px 24px", height: 230}}>
                <Eyebrow color={MUTED_ON_DARK} size={20}>{t}</Eyebrow>
                <div style={{marginTop: 34, display: "flex", alignItems: "flex-end", gap: 10, height: 110}}>
                  {[0.4, 0.65, 0.5, 0.85, 0.7].map((h, j) => (
                    <div key={j} style={{flex: 1, height: `${h * g * 100}%`, background: j === 3 ? ACCENT : "#374151"}} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <Kinetic text={d.title} top={1180} size={84} delay={30} />
    </AbsoluteFill>
  );
};

const Process: React.FC<{d: NonNullable<Plan["process"]>}> = ({d}) => (
  <AbsoluteFill>
    <Kinetic text={d.title} top={540} size={96} />
    <div style={{position: "absolute", left: 90, right: 90, top: 1060, display: "flex", justifyContent: "center", gap: 18, flexWrap: "wrap"}}>
      {d.tags.map((t, i) => {
        const p = useSpring(40 + i * 8);
        return (
          <div key={t} style={{border: `2px solid ${INK}`, background: i === 0 ? INK : WHITE, color: i === 0 ? WHITE : INK, fontFamily: mono, fontWeight: 600, fontSize: 34, padding: "16px 26px", opacity: p, transform: `translateY(${(1 - p) * 30}px)`}}>
            {t}
          </div>
        );
      })}
    </div>
  </AbsoluteFill>
);

const Frame: React.FC<{src: string; w: number; h: number; bar?: boolean}> = ({src, w, h, bar = true}) => (
  <div style={{width: w, height: h, background: WHITE, border: `2px solid ${INK}`, boxShadow: `18px 18px 0 ${INK}1A`, overflow: "hidden"}}>
    {bar ? (
      <div style={{height: 30, background: INK, display: "flex", alignItems: "center", gap: 8, padding: "0 12px"}}>
        {[0, 1, 2].map((k) => (
          <div key={k} style={{width: 10, height: 10, background: "#4B5563"}} />
        ))}
      </div>
    ) : null}
    <Img src={staticFile(src)} style={{width: "100%", height: bar ? h - 30 : h, objectFit: "cover", objectPosition: "top"}} />
  </div>
);

const Builds: React.FC<{items: Build[]; per: number}> = ({items, per}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return (
    <AbsoluteFill>
      {items.map((b, i) => {
        const lf = frame - i * per;
        if (lf < -2 || lf > per + 2) return null;
        const last = i === items.length - 1;
        const p = spring({frame: lf, fps, config: {damping: 200}, durationInFrames: 20});
        const exit = last ? 0 : interpolate(lf, [per - 9, per], [0, -1300], {extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.in(Easing.cubic)});
        const ry = interpolate(p, [0, 1], [-58, -17]) + Math.sin(lf / 16) * 3;
        const rx = interpolate(p, [0, 1], [18, 7]);
        const tz = (1 - p) * -700;
        return (
          <AbsoluteFill key={b.name} style={{transform: `translateX(${exit}px)`}}>
            <div style={{position: "absolute", left: 90, right: 90, top: 462, opacity: p}}>
              <div style={{display: "flex", justifyContent: "space-between", alignItems: "center"}}>
                <Eyebrow>{b.tag}</Eyebrow>
                <div style={{fontFamily: mono, fontWeight: 500, fontSize: 24, color: MUTED}}>{`${String(i + 1).padStart(2, "0")} / ${items.length}`}</div>
              </div>
              <div style={{fontFamily: sans, fontWeight: 800, fontSize: 88, letterSpacing: "-0.02em", color: INK, marginTop: 14, lineHeight: 1}}>{b.name}</div>
            </div>
            <div style={{position: "absolute", left: 0, top: 660, width: W, height: 620, perspective: 2600, opacity: p}}>
              <div style={{position: "absolute", left: 60, top: 40, transformStyle: "preserve-3d", transform: `translateZ(${tz}px) rotateY(${ry}deg) rotateX(${rx}deg) rotateZ(-2deg)`}}>
                {b.screen ? <Frame src={b.screen} w={940} h={590} /> : null}
                {b.mobile ? (
                  <div style={{position: "absolute", right: -50, top: 210, transform: "translateZ(140px)"}}>
                    <Frame src={b.mobile} w={240} h={520} bar={false} />
                  </div>
                ) : null}
                {b.phones
                  ? b.phones.slice(0, 3).map((s, k) => (
                      <div key={s} style={{position: "absolute", left: 70 + k * 300, top: k === 1 ? -10 : 30, transform: `translateZ(${k === 1 ? 130 : 40}px)`}}>
                        <Frame src={s} w={250} h={540} bar={false} />
                      </div>
                    ))
                  : null}
              </div>
            </div>
          </AbsoluteFill>
        );
      })}
    </AbsoluteFill>
  );
};

const Facts: React.FC<{d: NonNullable<Plan["facts"]>}> = ({d}) => (
  <AbsoluteFill>
    <Kinetic text={d.title} top={470} size={72} />
    <div style={{position: "absolute", left: 90, top: 650, width: 900, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2, background: INK, border: `2px solid ${INK}`}}>
      {d.tiles.slice(0, 4).map((t, i) => {
        const p = useSpring(18 + i * 10);
        return (
          <div key={t.v} style={{background: WHITE, height: 270, padding: "34px 30px", display: "flex", flexDirection: "column", justifyContent: "space-between"}}>
            <div style={{fontFamily: mono, fontWeight: 600, fontSize: 52, color: INK, letterSpacing: "-0.02em", opacity: p, transform: `translateY(${(1 - p) * 30}px)`}}>{t.v}</div>
            <div style={{fontFamily: sans, fontWeight: 500, fontSize: 28, color: MUTED, lineHeight: 1.25}}>{t.l}</div>
          </div>
        );
      })}
    </div>
  </AbsoluteFill>
);

const Cta: React.FC<{d: NonNullable<Plan["cta"]>}> = ({d}) => {
  const p = useSpring(34);
  const q = useSpring(52);
  return (
    <AbsoluteFill>
      <Kinetic text={d.title} top={520} size={104} color={WHITE} />
      {d.sub ? <div style={{position: "absolute", left: 90, right: 90, top: 800, textAlign: "center", fontFamily: sans, fontWeight: 500, fontSize: 34, color: "#D1D5DB", opacity: p}}>{d.sub}</div> : null}
      <div style={{position: "absolute", left: 90, top: 930, width: 900, background: WHITE, padding: "34px 40px", opacity: q, transform: `translateY(${(1 - q) * 40}px)`}}>
        <div style={{display: "flex", alignItems: "center", gap: 14}}>
          <div style={{width: 16, height: 16, borderRadius: 999, background: ACCENT}} />
          <Eyebrow color={MUTED}>{d.chipLabel}</Eyebrow>
        </div>
        <div style={{fontFamily: mono, fontWeight: 600, fontSize: 70, color: INK, letterSpacing: "-0.03em", marginTop: 16}}>{d.phone}</div>
      </div>
      <div style={{position: "absolute", left: 90, right: 90, top: 1200, textAlign: "center", opacity: q}}>
        <div style={{fontFamily: mono, fontWeight: 500, fontSize: 38, color: WHITE}}>{d.site}</div>
        {d.footer ? (
          <div style={{marginTop: 14}}>
            <Eyebrow color={MUTED_ON_DARK} size={20}>{d.footer}</Eyebrow>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};

export const ProductReel: React.FC = () => (
  <AbsoluteFill style={{fontFamily: sans}}>
    <Backdrop />
    {timing.vo.map((v, i) => (
      <Sequence key={i} from={v.from}>
        <Audio src={staticFile(v.file)} />
      </Sequence>
    ))}
    {plan.problem && S.problem ? <Sequence from={S.problem.from} durationInFrames={S.problem.dur}><Problem d={plan.problem} /></Sequence> : null}
    {plan.system && S.system ? <Sequence from={S.system.from} durationInFrames={S.system.dur}><System d={plan.system} /></Sequence> : null}
    {plan.process && S.process ? <Sequence from={S.process.from} durationInFrames={S.process.dur}><Process d={plan.process} /></Sequence> : null}
    {plan.builds && S.builds ? <Sequence from={S.builds.from} durationInFrames={S.builds.dur}><Builds items={plan.builds} per={S.builds.per ?? 42} /></Sequence> : null}
    {plan.facts && S.facts ? <Sequence from={S.facts.from} durationInFrames={S.facts.dur}><Facts d={plan.facts} /></Sequence> : null}
    {plan.cta && S.cta ? <Sequence from={S.cta.from} durationInFrames={S.cta.dur}><Cta d={plan.cta} /></Sequence> : null}
    <Hook />
  </AbsoluteFill>
);

export const RemotionRoot: React.FC = () => (
  <Composition id="ProductReel" component={ProductReel} width={plan.width} height={plan.height} fps={plan.fps} durationInFrames={TOTAL} />
);
