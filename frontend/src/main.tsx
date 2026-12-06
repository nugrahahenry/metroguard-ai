import { MotionProvider } from "./motion";
import "./motion.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme.css";
import "./index.css";
import "./productPolish.css";
import App from "./App";
import { ExperienceProvider } from "./experience";
import { ThemeProvider } from "./theme";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <ExperienceProvider>
        <MotionProvider><App /></MotionProvider>
      </ExperienceProvider>
    </ThemeProvider>
  </StrictMode>,
);
