
"use client";

import Image from "next/image";
import { useState } from "react";
import {
  motion,
  useReducedMotion,
  type TargetAndTransition,
} from "framer-motion";

export type MediPose =
  | "idle"
  | "welcome"
  | "thinking"
  | "celebration"
  | "sleeping"
  | "caring";

interface MediPetProps {
  pose?: MediPose;
  size?: number;
  paused?: boolean;
  onInteract?: () => void;
  labels?: {
    alt: string;
    unavailable: string;
    loading: string;
    interact: string;
  };
}

const POSES: MediPose[] = [
  "idle",
  "welcome",
  "thinking",
  "celebration",
  "sleeping",
  "caring",
];

const ASSETS: Record<MediPose, string> = {
  idle: "/images/medi/idle.png",
  welcome: "/images/medi/welcome.png",
  thinking: "/images/medi/thinking.png",
  celebration: "/images/medi/celebration.png",
  sleeping: "/images/medi/sleeping.png",
  caring: "/images/medi/caring.png",
};

const ANIMATIONS: Record<
  MediPose,
  TargetAndTransition
> = {
  idle: {
    y: [0, -3, 0],
    scale: [1, 1.015, 1],
    rotate: 0,
  },

  welcome: {
    y: [0, -7, 0],
    rotate: [0, -2, 2, 0],
    scale: [1, 1.02, 1],
  },

  thinking: {
    y: [0, -2, 0],
    rotate: [0, -2, 0, 2, 0],
    scale: 1,
  },

  celebration: {
    y: [0, -14, 0, -7, 0],
    scale: [1, 1.03, 0.99, 1.02, 1],
    rotate: 0,
  },

  sleeping: {
    y: [0, -1, 0],
    scale: [1, 1.012, 1],
    rotate: 0,
  },

  caring: {
    y: [0, -2, 0],
    scale: [1, 1.02, 1],
    rotate: 0,
  },
};

const DURATIONS: Record<MediPose, number> = {
  idle: 4.5,
  welcome: 1.8,
  thinking: 3.5,
  celebration: 1.4,
  sleeping: 5.5,
  caring: 3.5,
};

const STATIC_POSE = {
  y: 0,
  scale: 1,
  rotate: 0,
};

export default function MediPet({
  pose = "idle",
  size = 240,
  paused = false,
  onInteract,
  labels,
}: MediPetProps) {
  const prefersReducedMotion = useReducedMotion();

  const motionDisabled =
    paused || Boolean(prefersReducedMotion);

  const [loaded, setLoaded] = useState<
    Partial<Record<MediPose, boolean>>
  >({});

  const [failed, setFailed] = useState<
    Partial<Record<MediPose, boolean>>
  >({});

  // Keep displaying the idle image while another
  // expression is still loading.
  const activePose: MediPose | null =
    loaded[pose] && !failed[pose]
      ? pose
      : loaded.idle && !failed.idle
        ? "idle"
        : POSES.find(
            (item) => loaded[item] && !failed[item]
          ) ?? null;

  const animationPose = activePose ?? "idle";

  const repeat =
    animationPose === "welcome" ||
    animationPose === "celebration"
      ? 0
      : Infinity;

  const imageUnavailable =
    !activePose &&
    Boolean(failed[pose]) &&
    Boolean(failed.idle);

  const mascot = (
    <span
      style={{
        display: "block",
        position: "relative",
        width: size,
        maxWidth: "100%",
        aspectRatio: "1 / 1",
        margin: "0 auto",
        isolation: "isolate",
      }}
    >
      {/* Soft contact shadow */}
      <motion.span
        aria-hidden="true"
        animate={
          motionDisabled
            ? { scale: 1, opacity: 0.12 }
            : {
                scale: [1, 0.94, 1],
                opacity: [0.12, 0.09, 0.12],
              }
        }
        transition={{
          duration: motionDisabled ? 0 : 4.5,
          repeat: motionDisabled ? 0 : Infinity,
          ease: "easeInOut",
        }}
        style={{
          display: "block",
          position: "absolute",
          width: "58%",
          height: "5%",
          left: "21%",
          bottom: "3%",
          background: "#284C3C",
          borderRadius: "50%",
          filter: "blur(7px)",
          pointerEvents: "none",
        }}
      />

      {/* Animated character container */}
      <motion.span
        initial={false}
        animate={
          motionDisabled
            ? STATIC_POSE
            : ANIMATIONS[animationPose]
        }
        transition={{
          duration: motionDisabled
            ? 0
            : DURATIONS[animationPose],
          repeat: motionDisabled ? 0 : repeat,
          ease: "easeInOut",
        }}
        style={{
          display: "block",
          position: "absolute",
          inset: 0,
          transformOrigin: "50% 92%",
          willChange: motionDisabled
            ? "auto"
            : "transform",
          pointerEvents: "none",
        }}
      >
        {/* Keep all six images mounted so switching
            expressions does not require loading
            a new image every time. */}
        {POSES.map((item) => (
          <motion.span
            key={item}
            initial={false}
            animate={{
              opacity: activePose === item ? 1 : 0,
            }}
            transition={{
              duration: motionDisabled ? 0 : 0.18,
              ease: "easeInOut",
            }}
            aria-hidden={activePose !== item}
            style={{
              display: "block",
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              zIndex: activePose === item ? 1 : 0,
            }}
          >
            <Image
              src={ASSETS[item]}
              alt={
                activePose === item
                  ? labels?.alt ?? "Medi, your health companion"
                  : ""
              }
              fill
              unoptimized
              loading="eager"
              draggable={false}
              onLoad={() => {
                setLoaded((previous) =>
                  previous[item]
                    ? previous
                    : { ...previous, [item]: true }
                );
              }}
              onError={() => {
                setFailed((previous) =>
                  previous[item]
                    ? previous
                    : { ...previous, [item]: true }
                );
              }}
              style={{
                objectFit: "contain",
                objectPosition: "center bottom",
                userSelect: "none",
                pointerEvents: "none",
              }}
            />
          </motion.span>
        ))}
      </motion.span>

      {/* Loading or unavailable state */}
      {!activePose && (
        <span
          role="status"
          style={{
            position: "absolute",
            inset: 0,
            display: "grid",
            placeItems: "center",
            color: "#667C70",
            fontSize: 13,
          }}
        >
          {imageUnavailable
            ? labels?.unavailable ?? "Medi is unavailable"
            : labels?.loading ?? "Loading Medi..."}
        </span>
      )}
    </span>
  );

  if (!onInteract) {
    return mascot;
  }

  return (
    
<button
  type="button"
  onClick={onInteract}
  aria-label={labels?.interact ?? "Say hello to Medi"}
  title={labels?.interact ?? "Say hello to Medi"}
  className="medi-pet-button"
  style={{
    display: "block",
    background: "transparent",
    border: "none",
    borderRadius: 24,
    padding: 0,
    cursor: "pointer",
    width: "100%",
    touchAction: "manipulation",
    WebkitTapHighlightColor: "transparent",
  }}
>
  {mascot}
</button>

  );
}
