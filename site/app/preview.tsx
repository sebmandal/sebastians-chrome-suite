"use client";

import { useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { useActions } from "./actions";
import { asset } from "./content";

export function FullscreenPreview() {
  const [expanded, setExpanded] = useState(false);
  const { active } = useActions();
  useHotkeys("escape", () => setExpanded(false), {
    enabled: expanded && !active,
  });
  return (
    <button
      id="expand"
      className="preview"
      aria-pressed={expanded}
      aria-label="Try in-window fullscreen"
      onClick={() => setExpanded(!expanded)}
    >
      <span className="screen">
        <img
          src={asset("desktop.webp")}
          width={2560}
          height={900}
          alt="YouTube open in Chrome"
          hidden={expanded}
        />
        <img
          id="fullscreen-preview"
          src={asset("fullscreen.webp")}
          width={1280}
          height={720}
          alt="The video fills the same window"
          hidden={!expanded}
        />
      </span>
      <span className="hint" aria-hidden="true">
        <span>{expanded ? "Exit fullscreen" : "Try fullscreen"}</span>
        <svg className="stroke" viewBox="0 0 90 54">
          <path d="M85 4Q80 48 5 43M18 32 4 43l16 8" />
        </svg>
      </span>
    </button>
  );
}
