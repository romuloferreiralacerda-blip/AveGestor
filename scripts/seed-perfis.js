const admin = require("firebase-admin");

admin.initializeApp();
const db = admin.firestore();

const permissions = {
  visualizar_aves: false,
  cadastrar_aves: false,
  editar_aves: false,
  excluir_aves: false,
  visualizar_especies: false,
  gerenciar_especies: false,
  visualizar_reproducao: false,
  gerenciar_reproducao: false,
  visualizar_documentos: false,
  gerenciar_documentos: false,
  visualizar_financeiro: false,
  gerenciar_financeiro: false,
  visualizar_relatorios: false,
  gerenciar_relatorios: false,
  gerenciar_usuarios: false,
  aprovar_criadouros: false,
  bloquear_criadouros: false,
  gerenciar_permissoes: false,
  acessar_painel_administrativo: false
};

const profiles = [
  { id: "nivel_0_visitante", nome: "Visitante", nivel: 0, descricao: "Acesso apenas ao conteúdo público disponível.", ativo: true, permissoes: { ...permissions, visualizar_aves: true, visualizar_especies: true } },
  { id: "nivel_1_colaborador", nome: "Colaborador", nivel: 1, descricao: "Apoio operacional com permissões limitadas.", ativo: true, permissoes: { ...permissions, visualizar_aves: true, cadastrar_aves: true, visualizar_especies: true, visualizar_reproducao: true, visualizar_documentos: true } },
  { id: "nivel_2_funcionario", nome: "Funcionário", nivel: 2, descricao: "Operação cotidiana do criadouro.", ativo: true, permissoes: { ...permissions, visualizar_aves: true, cadastrar_aves: true, editar_aves: true, visualizar_especies: true, gerenciar_especies: true, visualizar_reproducao: true, gerenciar_reproducao: true, visualizar_documentos: true, gerenciar_documentos: true, visualizar_financeiro: true, visualizar_relatorios: true } },
  { id: "nivel_3_gerente", nome: "Gerente", nivel: 3, descricao: "Gerencia operações e usuários dentro do próprio criadouro.", ativo: true, permissoes: { ...permissions, visualizar_aves: true, cadastrar_aves: true, editar_aves: true, excluir_aves: true, visualizar_especies: true, gerenciar_especies: true, visualizar_reproducao: true, gerenciar_reproducao: true, visualizar_documentos: true, gerenciar_documentos: true, visualizar_financeiro: true, gerenciar_financeiro: true, visualizar_relatorios: true, gerenciar_usuarios: true, bloquear_criadouros: true, gerenciar_permissoes: true, acessar_painel_administrativo: true } },
  { id: "nivel_4_proprietario", nome: "Proprietário", nivel: 4, descricao: "Controle administrativo exclusivo do próprio criadouro.", ativo: true, permissoes: { ...permissions, visualizar_aves: true, cadastrar_aves: true, editar_aves: true, excluir_aves: true, visualizar_especies: true, gerenciar_especies: true, visualizar_reproducao: true, gerenciar_reproducao: true, visualizar_documentos: true, gerenciar_documentos: true, visualizar_financeiro: true, gerenciar_financeiro: true, visualizar_relatorios: true, gerenciar_usuarios: true, bloquear_criadouros: true, gerenciar_permissoes: true, acessar_painel_administrativo: true } },
  { id: "nivel_5_administrador_geral", nome: "Administrador geral", nivel: 5, descricao: "Privilégio total sobre toda a plataforma.", ativo: true, permissoes: Object.fromEntries(Object.keys(permissions).map((key) => [key, true])) }
];

async function main() {
  const batch = db.batch();
  for (const profile of profiles) {
    batch.set(db.collection("niveis_acesso").doc(profile.id), {
      ...profile,
      atualizadoEm: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  }
  await batch.commit();
  console.log(`Perfis iniciais criados/atualizados: ${profiles.length}`);
}

main().catch((error) => { console.error(error); process.exit(1); });
