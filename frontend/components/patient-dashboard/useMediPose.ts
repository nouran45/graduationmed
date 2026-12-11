"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import type { MediPose } from "./MediPet";

interface MediPoseOptions {
  loading?: boolean;
  needsReview?: boolean;
  completionId?: string | null;
}

const WELCOME_DURATION = 2500;
const CELEBRATION_DURATION = 2000;
const INACTIVITY_DURATION = 60000;

export function useMediPose({
  loading = false,
  needsReview = false,
  completionId = null,
}: MediPoseOptions = {}) {
  const [welcoming, setWelcoming] = useState(true);
  const [inactive, setInactive] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [greetingId, setGreetingId] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setWelcoming(false);
    }, WELCOME_DURATION);

    return () => window.clearTimeout(timer);
  }, [greetingId]);

  useEffect(() => {
    let timer: number;

    const reset = () => {
      setInactive(false);

      window.clearTimeout(timer);

      timer = window.setTimeout(() => {
        setInactive(true);
      }, INACTIVITY_DURATION);
    };

    const events = [
      "pointermove",
      "pointerdown",
      "keydown",
      "scroll",
    ] as const;

    events.forEach((event) => {
      window.addEventListener(event, reset, {
        passive: true,
        capture: true,
      });
    });

    reset();

    return () => {
      window.clearTimeout(timer);

      events.forEach((event) => {
        window.removeEventListener(event, reset, true);
      });
    };
  }, []);

  useEffect(() => {
    if (!completionId) {
      setCelebrating(false);
      return;
    }

    setCelebrating(true);

    const timer = window.setTimeout(() => {
      setCelebrating(false);
    }, CELEBRATION_DURATION);

    return () => window.clearTimeout(timer);
  }, [completionId]);

  const greet = useCallback(() => {
    setInactive(false);
    setWelcoming(true);
    setGreetingId((previous) => previous + 1);
  }, []);

  let pose: MediPose = "idle";

  if (loading) {
    pose = "thinking";
  } else if (needsReview) {
    pose = "caring";
  } else if (celebrating) {
    pose = "celebration";
  } else if (welcoming) {
    pose = "welcome";
  } else if (inactive) {
    pose = "sleeping";
  }

  return {
    pose,
    greet,
  };
}