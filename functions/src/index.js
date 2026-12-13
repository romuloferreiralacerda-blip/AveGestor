const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp, getApps } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");

if (!getApps().length) initializeApp();
const db = getFirestore();

const KNOWN_PERMISSIONS = new Set([
  "visualizar_aves", "cadastrar_aves", "editar_aves", "excluir_aves",
  "visualizar_especies", "gerenciar_especies", "visualizar_reproducao",
  "gerenciar_reproducao", "visualizar_documentos", "gerenciar_documentos",
  "visualizar_financeiro", "gerenciar_financeiro", "visualizar_relatorios",
  "gerenciar_relatorios", "gerenciar_usuarios", "aprovar_criadouros",
  "bloquear_criadouros", "gerenciar_permissoes", "acessar_painel_administrativo"
]);

function requireAuth(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Autenticação obrigatória.");
  return request.auth.uid;
}

async function isGlobalAdmin(uid) {
  const snap = await db.collection("administradores_gerais").doc(uid).get();
  return snap.exists && snap.data().ativo !== false;
}

async function getProfile(profileId) {
  if (!profileId || typeof profileId !== "string") throw new HttpsError("invalid-argument", "Perfil inválido.");
  const snap = await db.collection("niveis_acesso").doc(profileId).get();
  if (!snap.exists) throw new HttpsError("not-found", "Perfil não encontrado.");
  return { id: snap.id, ...snap.data() };
}

async function getActiveAssociation(uid, criadouroId) {
  const snap = await db.collection("associacoes_usuarios").doc(`${uid}_${criadouroId}`).get();
  if (!snap.exists) return null;
  const data = snap.data();
  if (data.ativo !== true || data.uid !== uid || data.criadouroId !== criadouroId) return null;
  const criadouro = await db.collection("criadouros").doc(criadouroId).get();
  if (!criadouro.exists || criadouro.data().ativo !== true || criadouro.data().bloqueado === true) return null;
  const profile = await getProfile(data.perfilId);
  return profile.ativo === true ? { association: data, profile } : null;
}

async function requireCriadouroPermission(uid, criadouroId, permission) {
  if (await isGlobalAdmin(uid)) {
    const criadouro = await db.collection("criadouros").doc(criadouroId).get();
    if (!criadouro.exists || criadouro.data().ativo !== true || criadouro.data().bloqueado === true) {
      throw new HttpsError("failed-precondition", "Criadouro bloqueado ou indisponível.");
    }
    return;
  }
  const current = await getActiveAssociation(uid, criadouroId);
  if (!current || current.profile.permissoes?.[permission] !== true) {
    throw new HttpsError("permission-denied", "Permissão negada.");
  }
}

function validatePermissions(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpsError("invalid-argument", "permissoes deve ser um objeto.");
  }
  const clean = {};
  for (const [key, value] of Object.entries(input)) {
    if (!KNOWN_PERMISSIONS.has(key)) throw new HttpsError("invalid-argument", `Permissão desconhecida: ${key}`);
    if (typeof value !== "boolean") throw new HttpsError("invalid-argument", `Permissão ${key} deve ser booleana.`);
    clean[key] = value;
  }
  return clean;
}

exports.atualizarNivelAcesso = onCall({ enforceAppCheck: false }, async (request) => {
  const uid = requireAuth(request);
  if (!(await isGlobalAdmin(uid))) throw new HttpsError("permission-denied", "Somente administrador geral pode alterar níveis.");

  const { profileId, nome, nivel, descricao, ativo, permissoes } = request.data || {};
  if (!profileId || typeof profileId !== "string") throw new HttpsError("invalid-argument", "profileId obrigatório.");
  if (typeof nome !== "string" || typeof descricao !== "string") throw new HttpsError("invalid-argument", "nome e descricao são obrigatórios.");
  if (!Number.isInteger(nivel) || nivel < 0) throw new HttpsError("invalid-argument", "nivel deve ser inteiro não negativo.");
  if (typeof ativo !== "boolean") throw new HttpsError("invalid-argument", "ativo deve ser booleano.");

  const cleanPermissions = validatePermissions(permissoes);
  await db.collection("niveis_acesso").doc(profileId).set({
    id: profileId,
    nome,
    nivel,
    descricao,
    ativo,
    permissoes: cleanPermissions,
    atualizadoEm: FieldValue.serverTimestamp(),
    atualizadoPor: uid
  }, { merge: true });

  return { ok: true, profileId };
});

exports.alterarAssociacaoUsuario = onCall({ enforceAppCheck: false }, async (request) => {
  const actorUid = requireAuth(request);
  const { uid, criadouroId, perfilId, ativo, remover } = request.data || {};
  if (!uid || typeof uid !== "string" || !criadouroId || typeof criadouroId !== "string") {
    throw new HttpsError("invalid-argument", "uid e criadouroId são obrigatórios.");
  }
  if (uid === actorUid) {
    throw new HttpsError("failed-precondition", "Usuários não podem conceder, alterar ou remover o próprio perfil.");
  }

  const globalAdmin = await isGlobalAdmin(actorUid);
  if (!globalAdmin) await requireCriadouroPermission(actorUid, criadouroId, "gerenciar_permissoes");
  if (remover === true) {
    await db.collection("associacoes_usuarios").doc(`${uid}_${criadouroId}`).delete();
    return { ok: true, removida: true };
  }

  const criadouro = await db.collection("criadouros").doc(criadouroId).get();
  if (!criadouro.exists || criadouro.data().bloqueado === true) {
    throw new HttpsError("failed-precondition", "Criadouro bloqueado.");
  }
  const profile = await getProfile(perfilId);
  if (!profile.ativo) throw new HttpsError("failed-precondition", "Perfil inativo.");

  if (!globalAdmin && (profile.nivel === 5 || profile.permissoes?.acessar_painel_administrativo === true)) {
    throw new HttpsError("permission-denied", "Administrador de criadouro não pode conceder privilégios gerais.");
  }

  await db.collection("associacoes_usuarios").doc(`${uid}_${criadouroId}`).set({
    uid,
    criadouroId,
    perfilId,
    ativo: ativo === true,
    dataEntrada: FieldValue.serverTimestamp(),
    atualizadoPor: actorUid,
    atualizadoEm: FieldValue.serverTimestamp()
  }, { merge: true });
  return { ok: true, criadouroId, uid, perfilId };
});

exports.bloquearCriadouro = onCall({ enforceAppCheck: false }, async (request) => {
  const uid = requireAuth(request);
  const { criadouroId, bloqueado } = request.data || {};
  if (!criadouroId || typeof bloqueado !== "boolean") throw new HttpsError("invalid-argument", "Dados inválidos.");
  if (!(await isGlobalAdmin(uid))) await requireCriadouroPermission(uid, criadouroId, "bloquear_criadouros");

  await db.collection("criadouros").doc(criadouroId).set({
    bloqueado,
    bloqueadoPor: uid,
    bloqueadoEm: FieldValue.serverTimestamp()
  }, { merge: true });
  return { ok: true, criadouroId, bloqueado };
});
