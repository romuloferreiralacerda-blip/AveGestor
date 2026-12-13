# AveGestor — níveis de acesso dinâmicos

Este repositório recebeu uma implementação completa de níveis e permissões baseada no Firebase. Como a versão inicial não continha uma aplicação existente, a implementação foi integrada aos arquivos vazios disponíveis, sem alterar funcionalidades já implementadas inexistentes.

## Arquivos principais

- `firestore.rules`: autorização real no backend para associações, perfis ativos, bloqueios e permissões específicas.
- `functions/src/index.js`: Cloud Functions para alterar perfis e associações sem permitir auto-privilégio ou concessão de administrador geral.
- `scripts/seed-perfis.js`: cria os seis perfis iniciais.
- `js/firebase.js`: inicialização do Firebase e emuladores.
- `js/auth.js`: integração com Firebase Authentication já separada da UI.
- `js/main.js`: associação ativa, assinatura em tempo real dos perfis e cache curto do frontend.
- `functions/test/firestore.rules.test.js`: testes positivos e negativos das regras.
- `firebase.json` e `firestore.indexes.json`: emuladores, Functions e Firestore.

## Estrutura da coleção `niveis_acesso`

```text
niveis_acesso/{profileId}
  id: string
  nome: string
  nivel: integer
  descricao: string
  ativo: boolean
  permissoes: {
    visualizar_aves: boolean
    cadastrar_aves: boolean
    editar_aves: boolean
    excluir_aves: boolean
    visualizar_especies: boolean
    gerenciar_especies: boolean
    visualizar_reproducao: boolean
    gerenciar_reproducao: boolean
    visualizar_documentos: boolean
    gerenciar_documentos: boolean
    visualizar_financeiro: boolean
    gerenciar_financeiro: boolean
    visualizar_relatorios: boolean
    gerenciar_relatorios: boolean
    gerenciar_usuarios: boolean
    aprovar_criadouros: boolean
    bloquear_criadouros: boolean
    gerenciar_permissoes: boolean
    acessar_painel_administrativo: boolean
  }
```

Novas permissões devem ser adicionadas ao objeto seed, ao whitelist da Cloud Function, às regras e à documentação do recurso protegido. O frontend consulta chaves por nome: `permissoes.nova_permissao`.

## Exemplos completos dos perfis

Os documentos completos são criados por `scripts/seed-perfis.js`. ID sugerido:

- `nivel_0_visitante`
- `nivel_1_colaborador`
- `nivel_2_funcionario`
- `nivel_3_gerente`
- `nivel_4_proprietario`
- `nivel_5_administrador_geral`

Exemplo:

```json
{
  "id": "nivel_4_proprietario",
  "nome": "Proprietário",
  "nivel": 4,
  "descricao": "Controle administrativo exclusivo do próprio criadouro.",
  "ativo": true,
  "permissoes": {
    "visualizar_aves": true,
    "cadastrar_aves": true,
    "editar_aves": true,
    "excluir_aves": true,
    "visualizar_especies": true,
    "gerenciar_especies": true,
    "visualizar_reproducao": true,
    "gerenciar_reproducao": true,
    "visualizar_documentos": true,
    "gerenciar_documentos": true,
    "visualizar_financeiro": true,
    "gerenciar_financeiro": true,
    "visualizar_relatorios": true,
    "gerenciar_relatorios": true,
    "gerenciar_usuarios": true,
    "aprovar_criadouros": false,
    "bloquear_criadouros": true,
    "gerenciar_permissoes": true,
    "acessar_painel_administrativo": true
  }
}
```

Exemplo mínimo editável diretamente no Console: alterar `gerenciar_financeiro` de `false` para `true` atualiza o perfil em tempo real.

## Configuração no Firebase Console

1. Crie o projeto Firebase e habilite Authentication e Cloud Firestore.
2. Preencha `window.AVEGESTOR_FIREBASE_CONFIG` em `index.html` e `login.html` com a configuração do projeto.
3. Implante as regras: `firebase deploy --only firestore:rules,functions`.
4. Configure uma conta para executar o seed usando credenciais ADC: `npm run seed`.
5. Abra **Firestore Database > Iniciar coleção > `niveis_acesso`**.
6. Crie ou edite documentos pelo ID acima e mantenha `ativo: true` para perfis habilitados.
7. Edite apenas os booleanos dentro de `permissoes`; não altere o tipo dos campos.

Para tornar um usuário administrador geral, crie manualmente `administradores_gerais/{uid}` contendo `ativo: true`. Essa coleção não é editável pelo cliente. Somente administradores podem conferir isso pelo Console/SDK administrativo.

Cada associação deve ficar em:

```text
associacoes_usuarios/{uid}_{criadouroId}
{
  uid,
  criadouroId,
  perfilId,
  ativo,
  dataEntrada
}
```

Associações também podem ser alteradas pelas Functions `alterarAssociacaoUsuario` e `bloquearCriadouro`. Essas Functions recusam alteração do próprio perfil e impedem administradores de criadouro de conceder perfil nível 5 ou permissões gerais.

## Segurança

- Regras verificam `associacoes_usuarios` pelo UID autenticado e pelo criadouro.
- Perfil e criadouro precisam estar ativos.
- Criadouros bloqueados impedem operações; o bloqueio prevalece sobre toda permissão.
- `niveis_acesso` e associações não aceitam escrita direta do cliente.
- O backend valida permissões conhecidas e usa Firebase Admin apenas nas chamadas administrativas.
- Permissões recebidas do navegador são ignoradas pelo backend.
- O administrador geral é separado da associação de criadouro e controlado pela coleção `administradores_gerais`.

Regras principais estão em `firestore.rules`. Recursos protegidos devem chamar `hasPermission(criadouroId, "permissao")`.

## Atualização sem reconstruir o site

`DynamicPermissionManager` usa quatro mecanismos:

1. `onSnapshot` da associação do usuário.
2. `onSnapshot` do perfil no documento correspondente.
3. `onSnapshot` do criadouro para aplicar bloqueios.
4. Cache local de fallback válido por 5 minutos para uso offline.

A alteração no Console é entregue em tempo real aos clientes conectados, sem rebuild ou redeploy do frontend. Para garantir revogação imediata, alterar `ativo: false` no perfil ou `ativo/bloqueado` no criadouro; as regras continuam a fonte da verdade.

## Instalação e testes

```bash
npm install
cd functions && npm install
firebase login
firebase use SEU_PROJECT_ID
npm run seed
firebase deploy --only firestore:rules,functions
```

Emuladores:

```bash
npm run emulators
```

Com `window.AVEGESTOR_USE_EMULATORS = true`, o frontend se conecta às portas configuradas em `firebase.json`.

Testes das regras:

```bash
cd functions
npm install
firebase emulators:exec --only firestore "npm test"
```

Os testes cobrem concessão por associação/perfil, permissão negada, perfil inativo, bloqueio prevalente, tentativa de editar perfil e tentativa de alterar a própria associação.
