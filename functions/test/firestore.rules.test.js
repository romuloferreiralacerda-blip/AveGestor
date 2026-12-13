const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} = require("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc } = require("firebase/firestore");

let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "avegestor-test",
    firestore: { rules: require("node:fs").readFileSync("../firestore.rules", "utf8") }
  });
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "criadouros/cr1"), { ativo: true, bloqueado: false });
    await setDoc(doc(db, "niveis_acesso/nivel_funcionario"), {
      ativo: true, nivel: 2,
      permissoes: { visualizar_aves: true, cadastrar_aves: true, gerenciar_financeiro: false }
    });
    await setDoc(doc(db, "niveis_acesso/nivel_inativo"), {
      ativo: false, nivel: 1, permissoes: { visualizar_aves: true }
    });
    await setDoc(doc(db, "associacoes_usuarios/user1_cr1"), {
      uid: "user1", criadouroId: "cr1", perfilId: "nivel_funcionario", ativo: true
    });
    await setDoc(doc(db, "associacoes_usuarios/user2_cr1"), {
      uid: "user2", criadouroId: "cr1", perfilId: "nivel_inativo", ativo: true
    });
  });
});

after(async () => testEnv.cleanup());

test("permitir visualizar aves com associação ativa e perfil ativo", async () => {
  const db = testEnv.authenticatedContext("user1").firestore();
  await assertSucceeds(getDoc(doc(db, "criadouros/cr1/aves/a1")));
});

test("negar permissão não concedida pelo perfil", async () => {
  const db = testEnv.authenticatedContext("user1").firestore();
  await assertFails(setDoc(doc(db, "criadouros/cr1/financeiro/f1"), { valor: 10 }));
});

test("negar operações de perfil inativo", async () => {
  const db = testEnv.authenticatedContext("user2").firestore();
  await assertFails(getDoc(doc(db, "criadouros/cr1/aves/a1")));
});

test("usuario comum não pode alterar niveis_acesso", async () => {
  const db = testEnv.authenticatedContext("user1").firestore();
  await assertFails(setDoc(doc(db, "niveis_acesso/nivel_funcionario"), { ativo: false }));
});

test("usuario comum não pode alterar propria associação", async () => {
  const db = testEnv.authenticatedContext("user1").firestore();
  await assertFails(setDoc(doc(db, "associacoes_usuarios/user1_cr1"), {
    uid: "user1", criadouroId: "cr1", perfilId: "nivel_admin", ativo: true
  }));
});

test("bloqueio prevalece sobre permissao individual", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "criadouros/cr1"), { ativo: true, bloqueado: true });
  });
  const db = testEnv.authenticatedContext("user1").firestore();
  await assertFails(getDoc(doc(db, "criadouros/cr1/aves/a1")));
});
