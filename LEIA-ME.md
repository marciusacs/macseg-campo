# MACSEG Campo — Válvulas de Segurança (versão 5)

App de campo (PWA) para emitir o Certificado de Ensaio, Inspeção e Manutenção em Válvula de Segurança e/ou Alívio.

- Funciona **sem internet**. Os dados ficam no aparelho.
- O PDF é gerado no próprio celular ou tablet assim que você toca em **Finalizar e gerar PDF**.
- Quando houver internet, o PDF é enviado para a pasta do cliente no Google Drive.

## 1. Publicar o app (uma vez, gratuito — GitHub Pages)
O app precisa de um endereço HTTPS. Sem isso, o Android não instala o app nem libera o login do Google.

1. Crie uma conta em github.com.
2. Clique em **New repository** e dê o nome `macseg-campo`. Marque **Public** e crie.
3. Clique em **Add file > Upload files** e envie **todo o conteúdo desta pasta**: arquivos, pasta `fonts` e pasta `icons`. Depois clique em **Commit**.
4. Vá em **Settings > Pages**. Em Source, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`, e salve.
5. Em 1 a 2 minutos o app fica disponível em `https://SEU-USUARIO.github.io/macseg-campo/`.

O repositório público expõe apenas o código. Clientes, válvulas e certificados ficam só no aparelho e no seu Drive.

## 2. Liberar o acesso ao Google Drive (uma vez — Google Cloud)
1. Acesse console.cloud.google.com com a conta Google do Drive da MACSEG e crie um projeto (ex.: `MACSEG Campo`).
2. Em **APIs e serviços > Biblioteca**, ative a **Google Drive API**.
3. Em **APIs e serviços > Tela de consentimento OAuth** (ou "Google Auth Platform"):
   - Tipo **Externo**.
   - Nome do app: `MACSEG Campo`.
   - Seu e-mail.
   - Em **Usuários de teste**, adicione o seu e-mail.
4. Em **Credenciais > Criar credenciais > ID do cliente OAuth**:
   - Tipo **Aplicativo da Web**.
   - Em **Origens JavaScript autorizadas**, adicione `https://SEU-USUARIO.github.io`.
   - Se o projeto foi criado numa conta pessoal e o Drive está em outra conta (ex.: `macsegengenharia@gmail.com`), cadastre a conta do Drive em **Público-alvo > Usuários de teste**. O dono do projeto não precisa ser a mesma conta do Drive.
   - No app, em **Config. > Conta Google do Drive da empresa**, informe essa conta.
5. Copie o **Client ID** (termina em `.apps.googleusercontent.com`) e cole no app, em **Config. > Google Drive**.

O app pede a permissão completa do Drive. Ela é necessária para gravar dentro das pastas que você já criou. Como o app fica em modo "teste", só os e-mails cadastrados como usuários de teste conseguem entrar.

## 3. Instalar no Android
1. Abra o endereço do app no Chrome do celular ou tablet.
2. Toque no menu ⋮ e depois em **Instalar app** (ou **Adicionar à tela inicial**).
3. Abra o app pelo ícone uma vez com internet. A partir daí ele funciona offline.

## 4. Primeiro uso
1. **Padrões:** o Zurich 0–25 já está cadastrado. Cadastre o segundo manômetro com faixa, nº do certificado e validade.
   - O app escolhe sozinho o padrão de **menor escala** que cobre a pressão de ajuste e está dentro da validade.
   - Padrões fora da escala ou vencidos ficam bloqueados.
2. **Clientes:** confira o Boi Brasil e cole o **link da pasta da empresa** (a pasta dela dentro de `EMPRESAS`). Se quiser, envie o logotipo do cliente.
   - O app salva o PDF em `EMPRESAS/<empresa>/<ano da calibração>/CCV`.
   - Se a pasta do ano ou a `CCV` não existir, o app cria.
   - O caminho das subpastas pode ser alterado em **Config. > Google Drive**.
3. **Config.:**
   - Confira os dados do responsável técnico e a numeração (próximo: `CMT-VS-2026-001`).
   - Se quiser, envie a assinatura digitalizada.
   - Informe uma pasta de backup no Drive.
4. **Início > cliente > Novo serviço** (ART e período) **> Nova válvula:** preencha e toque em **Finalizar e gerar PDF**.

## Organização das telas
- **Início:** para abrir a pasta de trabalho de um cliente, busque pela lupa (nome, cidade ou CNPJ, completo ou em parte) ou escolha na lista. Por aqui também se cadastra um **Novo cliente**.
- **Pasta do cliente:** mostra os **serviços** do cliente. Cada serviço tem o nº da ART (opcional) e a data ou o período de execução.
  - Use **Novo serviço** a cada nova demanda: uma ART por ano ou uma ART por chamado.
  - Pelo botão **Buscar em todos os certificados do cliente** dá para procurar em todos os serviços de uma vez.
- **Serviço:** reúne as válvulas daquela ART ou período.
  - Busca por equipamento, TAG do equipamento, TAG da válvula, fluido ou setor.
  - Filtros por data da calibração e por situação.
  - Botão **Nova válvula**.
  - Cada card tem uma bolinha no canto: verde = aprovada, vermelha = reprovada.
  - Marque as caixas para agir em vários certificados de uma vez:
    - **Emitir** os rascunhos;
    - **Salvar no Drive**;
    - **Compartilhar**;
    - **Exportar PDFs** (.zip);
    - **Lista Excel**, no layout da planilha "I";
    - **Excluir**.
  - A ART impressa no certificado é a do serviço. Sem ART, o campo não aparece no certificado.
- **Clientes:** lista completa, com busca por nome, cidade, CNPJ, endereço ou ART, e edição de cada cliente.

## Como funciona em campo
- **Rascunhos:** são salvos automaticamente a cada campo preenchido.
- **Número do certificado:** só é atribuído ao finalizar, então rascunhos descartados não deixam buracos na sequência.
- **Preenchimento automático:** ao digitar uma TAG ou nº de série já usado antes, os dados da válvula são preenchidos a partir do último certificado.
- **Pressão do teste de vedação:** calculada automaticamente como 90% do ajuste. O percentual pode ser alterado em Config. Se você digitar outro valor, ele prevalece.
- **Duplicar:** copia os dados do equipamento para a próxima válvula do mesmo vaso.
- **Envio ao Drive:** com internet, toque em **Enviar agora**.
  - Na primeira vez em cada uso do app, o Google pede para confirmar a conta.
  - Se já existir um arquivo com o mesmo nome na pasta, ele é substituído.
- **Corrigir (gera revisão):** reabre um certificado emitido. O número é mantido, o PDF é refeito com "Revisão N" no rodapé e o arquivo no Drive é atualizado.
- **Exportar relação (CSV):** gera a lista de válvulas, como a aba "I" da planilha.

## Atualizar o app
Para atualizar, envie os arquivos novos para o mesmo repositório do GitHub, substituindo os antigos. No celular, feche e abra o app duas vezes: a nova versão é baixada sozinha.

## Cuidados
- **Os dados ficam no aparelho.** Use a pasta de backup no Drive (atualizada a cada envio) ou **Config. > Exportar dados**.
- **Não limpe os dados do site** no Chrome. Isso apaga os rascunhos não enviados.
- **Assinatura ICP-Brasil:** o PDF gerado não tem assinatura digital. Se precisar de validade jurídica com certificado digital, assine o PDF depois, com seu e-CPF.

## Arquivos
`index.html`, `app.js` (telas e dados), `pdf.js` (layout do certificado), `sw.js` (funcionamento offline), `jspdf.umd.min.js` (biblioteca de PDF, licença MIT), `fonts/` (Liberation Sans, licença OFL), `icons/`, `logo-macseg.png`.
