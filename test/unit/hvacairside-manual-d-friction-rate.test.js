// ACCA Manual D friction rate: value-pin (calc-hvacairside.js).
//
// computeManualDFrictionRate: available static ASP = blower ESP - sum of component drops; design
//   friction rate FR = ASP x 100 / total effective length (in wg per 100 ft). Authored from ACCA
//   Manual D, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeManualDFrictionRate as compute } from "../../calc-hvacairside.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("0.5 ESP, 0.25 component drops, 250 ft TEL -> 0.10 in wg/100 ft", () => {
  const r = compute({ blower_esp_inwg: 0.5, component_drop_inwg: 0.25, tel_ft: 250 });
  assert.ok(near(r.asp_inwg, 0.25), "0.5 - 0.25");
  assert.ok(near(r.fr_inwg_100ft, 0.25 * 100 / 250), "0.10 target band");
});

test("Guards: drops exceed blower static, nonpositive TEL", () => {
  assert.ok(compute({ blower_esp_inwg: 0.3, component_drop_inwg: 0.3, tel_ft: 250 }).error, "ASP must be positive");
  assert.ok(compute({ blower_esp_inwg: 0.5, component_drop_inwg: 0.25, tel_ft: 0 }).error, "TEL > 0");
});
