import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { VoiceTuner } from "./VoiceTuner.tsx";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("#root not found");

// #tune opens the voice tuning screen used to pick NARRATOR_VOICE.
createRoot(root).render(<StrictMode>{location.hash === "#tune" ? <VoiceTuner /> : <App />}</StrictMode>);
