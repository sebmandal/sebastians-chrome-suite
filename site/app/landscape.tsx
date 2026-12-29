"use client";
import { ReactLenis } from "lenis/react";
import dynamic from "next/dynamic";
import { useState, useEffect } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { Pause, Play } from "lucide-react";
import { useActions } from "./actions";

const World = dynamic(() => import("../scene/world"), { ssr: false });

export function Landscape() {
  const { active } = useActions();
  const [paused, setPaused] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPaused(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  return (
    <>
      {!active && !paused && <ReactLenis root options={{ lerp: 0.115 }} />}
      <div
        className="outdoors"
        id="world"
        aria-hidden="true"
        data-ready={ready}
      >
        <ErrorBoundary fallback={null} onError={() => setReady(false)}>
          <World paused={paused || active} onReady={setReady} />
        </ErrorBoundary>
      </div>
      {ready && (
        <button
          id="motion"
          aria-label={paused ? "Play animation" : "Pause animation"}
          aria-pressed={paused}
          onClick={() => setPaused(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      )}
    </>
  );
}
