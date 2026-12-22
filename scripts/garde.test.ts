import { describe, expect, it } from "vitest";
// @ts-expect-error un script sans types
import { juger } from "../.claude/hooks/garde.mjs";
import permis from "./paquets-permis.json";

const o = { permis: () => permis, branche: () => "claude/essai", dossier: "/tmp" };
const sql = (query: string, project_id = "echo") => juger("mcp__Supabase__execute_sql", { project_id, query }, o)?.[0];
const bash = (command: string, branche = "claude/essai") => juger("Bash", { command }, { ...o, branche: () => branche })?.[0];
const tous = (f: (x: string) => string | undefined, l: string[]) => Object.fromEntries(l.map((x) => [x, f(x)]));
const attendu = (v: string | undefined, l: string[]) => Object.fromEntries(l.map((x) => [x, v]));

describe("les interdits des agents", () => {
  it("korahome : jamais, même pour lire, ni depuis le terminal", () => {
    expect(sql("select 1", "ffnmyfrzqvhvafnxvyxx")).toBe("deny");
    expect(bash("supabase db push --project-ref ffnmyfrzqvhvafnxvyxx")).toBe("deny");
  });
  it("effacer une table, ou toucher toutes ses lignes : seulement avec un oui", () => {
    const l = ["drop table public.elements", "truncate public.elements", "delete from public.elements", "update public.membres set prenom = 'where'", "select 1; delete from public.elements",
      "update public.elements e set data = null", "update only public.elements set data = null", 'update "public"."elements" set data = null', "with a as (select 1 where true) delete from public.elements",
      "update public.elements set data = (select 1 where true)", "select '--'; delete from public.elements", "update public.elements set data = 'a -- b' where cle = 'x'; delete from public.elements"];
    expect(tous(sql, l)).toEqual(attendu("ask", l));
  });
  it("le travail courant passe", () => {
    const l = ["select * from public.elements", "delete from public.elements where cle = 'x'", "update public.elements e set data = null where e.cle = 'x'", "alter table public.elements drop constraint c",
      "revoke truncate on public.elements from authenticated", "-- drop table x\nselect 1", "create policy p on public.x for update to authenticated using (true)",
      "insert into public.x values (1) on conflict (id) do update set a = 1", "create trigger t before insert or update on public.x for each row execute function f()", "with v as (delete from public.x where a = 1 returning *) select * from v"];
    expect(tous(sql, l)).toEqual(attendu(undefined, l));
  });
  it("on ne pousse jamais droit sur la branche en ligne", () => {
    const l = ["git push origin base-app-aujourdhui", "git add . && git push -f origin HEAD:main", "git -C echo push origin HEAD:refs/heads/main", "git push origin +main", "git push origin 'main'", 'git push origin "HEAD:main"',
      "git push --all origin", "(git push origin main)", "timeout 60 git push origin main 2>&1 | tail -1"];
    expect(tous(bash, l)).toEqual(attendu("deny", l));
    const ici = ["git push", "git push origin HEAD", "git push -u origin"];
    expect(tous((c) => bash(c, "base-app-aujourdhui"), ici)).toEqual(attendu("deny", ici));
    const ok = ["git push", "git push -u origin claude/main-menu 2>&1 | tail -3", "git fetch origin main", "git merge origin/main", 'git commit -m "push main"', "git push origin main:claude/copie"];
    expect(tous(bash, ok)).toEqual(attendu(undefined, ok));
  });
  it("un paquet inconnu est arrêté avant de s'installer, un paquet de la liste passe", () => {
    const l = ["npm install react-codeshift", "cd x && npm i -D @types/nimporte@1.0.0", "npm add react faux-paquet", "npm i react@npm:faux-paquet", "npm --save install faux", "npm in faux", "sudo npm install faux", "npx -y faux", "npm exec faux", "npm install constructor", "npm i github:moi/faux", "npm exec -- faux", "npm --prefix x i faux", "npm create faux", "npm init @faux", "pnpm add faux", "yarn add faux", "pnpm dlx faux"];
    expect(tous(bash, l)).toEqual(attendu("deny", l));
    const ok = ["npm install", "npm ci", "npm install react@19.3.1 @types/node 2>&1 | tail -3", "npm i -g npm", "npm init -y", "npm exec -- vitest run", "npm run paquets -- --hors-ligne", "npm run build", "npx vitest run", "npx -y modern-web-guidance@1.0.4 search \"view transitions\"", "npx playwright install chromium"];
    expect(tous(bash, ok)).toEqual(attendu(undefined, ok));
  });
  it("la liste des paquets cassée n'éteint pas les autres interdits", () => {
    const casse = { ...o, permis: () => { throw new Error("cassé"); } };
    expect(juger("mcp__Supabase__execute_sql", { project_id: "ffnmyfrzqvhvafnxvyxx", query: "" }, casse)?.[0]).toBe("deny");
    expect(() => juger("Bash", { command: "npm i faux" }, casse)).toThrow(); // le hook demande alors l'avis de la personne
  });
});
