
"use client";

import { useEffect, useState } from "react";
import { Hand, Pause, Play } from "lucide-react";
import { useReducedMotion } from "framer-motion";

import MediPet, { type MediPose } from "./MediPet";

import type { CompanionState } from "@/lib/patient-dashboard/health";

import s from "@/app/dashboard/studio.module.css";

// Map existing dashboard states to Medi poses.
function getMediPose(state: CompanionState): MediPose {
  switch (state) {
    case "gentle":
      return "caring";

    case "encouraging":
      return "idle";

    case "neutral":
    default:
      return "idle";
  }
}

export default function Companion({
  state,
  loading,
  checkedIn,
}: {
  state: CompanionState;
  loading: boolean;
  checkedIn: boolean;
}) {
  const reducedMotion = useReducedMotion();

  const [paused, setPaused] = useState(false);
  const [welcoming, setWelcoming] = useState(true);
  const [helloCount, setHelloCount] = useState(0);
  const [inactive, setInactive] = useState(false);
  const [greeting, setGreeting] = useState("");

  const motionDisabled =
    paused || Boolean(reducedMotion);

  const basePose = getMediPose(state);

  // End the temporary welcome pose.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setWelcoming(false);
      setGreeting("");
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [helloCount]);

  // Detect inactivity.
  useEffect(() => {
    let timer: number;

    const resetInactivity = () => {
      setInactive(false);
      window.clearTimeout(timer);

      timer = window.setTimeout(() => {
        setInactive(true);
      }, 60000);
    };

    const events = [
      "pointermove",
      "pointerdown",
      "keydown",
      "scroll",
    ] as const;

    events.forEach((event) => {
      window.addEventListener(
        event,
        resetInactivity,
        { passive: true }
      );
    });

    resetInactivity();

    return () => {
      window.clearTimeout(timer);

      events.forEach((event) => {
        window.removeEventListener(
          event,
          resetInactivity
        );
      });
    };
  }, []);

  // Dashboard-specific states take priority.
  const pose: MediPose =
    loading ? "thinking" : basePose !== "idle"
      ? basePose
      : welcoming
        ? "welcome"
        : checkedIn && !inactive ? "celebration"
          : inactive
            ? "sleeping"
            : "idle";

  function handleHello() {
    setInactive(false);
    setWelcoming(true);
    setHelloCount((count) => count + 1);

    setGreeting(
      basePose === "caring"
        ? "Medi is here with you."
        : "Hello! I'm happy to see you."
    );
  }

  return (
    <div className={s.figure}>
      <div
        className={s.stage}
        style={{
          display: "grid",
          placeItems: "center",
          minHeight: 260,
        }}
      >
        <MediPet
          pose={pose}
          size={240}
          paused={motionDisabled}
          onInteract={handleHello}
        />
      </div>

      <div className={s.tools}>
        <button
          type="button"
          onClick={handleHello}
        >
          <Hand />
          Say hello
        </button>

        <button
          type="button"
          disabled={Boolean(reducedMotion)}
          onClick={() => {
            setPaused((value) => !value);
          }}
          aria-label={
            motionDisabled
              ? "Play animation"
              : "Pause animation"
          }
          title={
            reducedMotion
              ? "Reduced motion is enabled"
              : motionDisabled
                ? "Play animation"
                : "Pause animation"
          }
        >
          {motionDisabled ? <Play /> : <Pause />}
        </button>
      </div>

      <span
        role="status"
        className={s.greeting}
      >
        {greeting}
      </span>
    </div>
  );
}