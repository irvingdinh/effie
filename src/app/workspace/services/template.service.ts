import { Injectable } from "@nestjs/common";
import Handlebars from "handlebars";

@Injectable()
export class TemplateService {
  // WHY: cache compiled delegates by source string. Vite's `?raw` import
  // returns the same string reference for the lifetime of the process, so
  // map lookups stay O(1) and we avoid recompiling on every render.
  // Constraint: only pass build-time-static template sources (i.e. things
  // imported via `?raw`). User-supplied template strings would accumulate
  // here unbounded — if that case ever lands, swap to a name-keyed
  // registry or cap this map FIFO like `MessageStorageService.tombstones`.
  private readonly cache = new Map<string, HandlebarsTemplateDelegate>();

  render(source: string, data: object = {}): string {
    let compiled = this.cache.get(source);
    if (!compiled) {
      // WHY: `noEscape` because outputs target the claude CLI as plain
      // text, not HTML. Default Handlebars escapes `<>&"'` which would
      // corrupt prompts that mention shell pipes, JSX, ampersands, etc.
      // Note: this is *escaping* policy, not *injection* policy — if a
      // future template interpolates user-supplied values, prompt
      // injection (e.g. "ignore previous instructions...") is the
      // caller's concern at the data layer, not solvable here.
      compiled = Handlebars.compile(source, { noEscape: true });
      this.cache.set(source, compiled);
    }
    return compiled(data);
  }
}
