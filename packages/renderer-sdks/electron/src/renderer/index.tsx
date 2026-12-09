import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { MrpRenderer } from "./mrp-renderer.js";
import type { MrpConsumerState } from "../types/mrp-consumer-types.js";
import "./styles.css";

function MrpRendererRoot({ initialState }: { initialState: MrpConsumerState }) {
  const [state, setState] = useState(initialState);
  useEffect(() => window.mrp.subscribeState(setState), []);
  return <MrpRenderer {...state} />;
}

async function bootstrap() {
  const state = await window.mrp.getInitialState();
  const container = document.getElementById("root");
  if (!container) {
    throw new Error("renderer root element (#root) not found");
  }
  createRoot(container).render(<MrpRendererRoot initialState={state} />);
}

void bootstrap();
