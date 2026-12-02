import test from "node:test";
import assert from "node:assert/strict";
import { cleanClientName, clientNameError } from "../src/utils/clientName.js";

test("el nombre del cliente es solo texto", () => {
  for (const nombre of ["11585495k", "Ana 2", "12.345.678-5", "A", "@@@", ""]) {
    assert.notEqual(clientNameError(nombre), "", nombre);
  }
  assert.match(clientNameError("11585495k"), /RUT/);
  for (const nombre of ["María José O'Higgins-Pérez", "Ñuñoa Sr.", "  camila   rojas  "]) {
    assert.equal(clientNameError(nombre), "", nombre);
  }
  assert.equal(cleanClientName("  camila   rojas  "), "camila rojas");
});

test("el nombre y apellido tiene un máximo de 60 caracteres", () => {
  const largo = `${"Ana".padEnd(30, "a")} ${"Pérez".padEnd(30, "z")}`; // 61 caracteres
  assert.match(clientNameError(largo), /hasta 60 caracteres/);
  assert.equal(clientNameError(largo.slice(0, 60)), "");
  assert.equal(clientNameError(`  ${"Ana".padEnd(28, "a")}    ${"Rojas".padEnd(28, "s")}  `), "", "los espacios repetidos no cuentan");
});
