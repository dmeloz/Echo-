import { describe, expect, it } from "vitest";
// @ts-expect-error un script sans types
import { juger } from "../.claude/hooks/garde.mjs";
import permis from "./paquets-permis.json";

const sql = (query: string, project_id = "echo") => juger("mcp__Supabase__execute_sql", { project_id, query }, permis)?.[0];
const bash = (command: string) => juger("Bash", { command }, permis)?.[0];

describe("les interdits des agents", () => {
  it("korahome : jamais, même pour lire", () => {
    expect(sql("select 1", "ffnmyfrzqvhvafnxvyxx")).toBe("deny");
  });
  it("effacer une table, ou toucher toutes ses lignes : seulement avec un oui", () => {
    expect(["drop table public.elements", "truncate public.elements", "delete from public.elements", "update public.membres set prenom = 'where'", "select 1; delete from public.elements"].map((q) => sql(q))).toEqual(["ask", "ask", "ask", "ask", "ask"]);
  });
  it("le travail courant passe", () => {
    expect(["select * from public.elements", "delete from public.elements where cle = 'x'", "alter table public.elements drop constraint c", "revoke truncate on public.elements from authenticated", "-- drop table x\nselect 1", "create policy p on public.x for update to authenticated using (true)"].map((q) => sql(q))).toEqual(Array(6).fill(undefined));
  });
  it("on ne pousse jamais droit sur la branche en ligne", () => {
    expect(["git push origin base-app-aujourdhui", "git add . && git push -f origin HEAD:main", "git -C echo push origin HEAD:refs/heads/main"].map(bash)).toEqual(["deny", "deny", "deny"]);
    expect(["git push -u origin claude/main-menu", "git fetch origin main"].map(bash)).toEqual([undefined, undefined]);
  });
  it("un paquet inconnu est arrêté avant de s'installer, un paquet de la liste passe", () => {
    expect(["npm install react-codeshift", "cd x && npm i -D @types/nimporte@1.0.0", "npm add react faux-paquet"].map(bash)).toEqual(["deny", "deny", "deny"]);
    expect(["npm install", "npm ci", "npm install react@19.3.1 @types/node 2>&1 | tail -3", "npm i -g npm"].map(bash)).toEqual([undefined, undefined, undefined, undefined]);
  });
});
