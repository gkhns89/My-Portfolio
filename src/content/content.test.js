import { existsSync } from "node:fs";
import { resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import schema from "./content.schema.json";
import site from "./site.json";

// Yönetim panelinin yazacağı içerik her zaman bu kontrollerden geçmeli
test("site.json şemaya uygun", () => {
  const ajv = addFormats(new Ajv2020({ allErrors: true }));
  const validate = ajv.compile(schema);
  const valid = validate(site);
  expect(validate.errors ?? []).toEqual([]);
  expect(valid).toBe(true);
});

test("liste öğelerinin id'leri benzersiz", () => {
  for (const list of [site.skills.items, site.profile.facts, site.projects.items]) {
    const ids = list.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  }
});

test("yerel görseller public/ altında mevcut", () => {
  const local = site.projects.items.map((p) => p.image).filter((src) => src.startsWith("/"));
  for (const src of local) {
    expect(existsSync(resolve("public", "." + src)), src).toBe(true);
  }
});
