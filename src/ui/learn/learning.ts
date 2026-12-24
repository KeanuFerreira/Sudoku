import { useSyncExternalStore } from "react";
import { Learning } from "../../game/learning";
import { safeStorage } from "../store";

export const learning = new Learning(safeStorage());

window.addEventListener("storage", learning.refresh);
window.addEventListener("pageshow", learning.refresh);

export const useLearning = () => useSyncExternalStore(learning.subscribe, learning.getState);
