import { semer } from "./graines";
import "./labo.css";

// Le bandeau « Maquette » : toujours visible, pour ne jamais la confondre avec la vraie app.
export async function preparer() {
  await semer().catch((e) => console.error("[Labo]", e));
  const b = document.createElement("div");
  b.className = "labo-bandeau";
  b.setAttribute("role", "note");
  const t = document.createElement("span");
  t.textContent = "Maquette · tout est inventé";
  const r = document.createElement("button");
  r.type = "button";
  r.textContent = "Remettre à zéro";
  r.addEventListener("click", async () => {
    if (r.dataset.sur !== "1") { r.dataset.sur = "1"; r.textContent = "Toucher encore"; setTimeout(() => { r.dataset.sur = ""; r.textContent = "Remettre à zéro"; }, 3000); return; }
    await semer(true);
    location.hash = "#cuisine";
    location.reload();
  });
  b.append(t, r);
  document.body.append(b);
}
