# Património da casa

App web para duas pessoas: gastos, faturas do Gmail, consumos e património. Funciona no computador e no telemóvel.

Este repositório tem só o programa. Os dados ficam no vosso Dropbox e as faturas na vossa Drive, nunca aqui.

## 1. Pôr a app online (GitHub Pages)

1. No GitHub, criem um repositório novo, por exemplo `casa`. Na conta gratuita tem de ser público.
2. **Add file > Upload files**: arrastem todo o conteúdo desta pasta, incluindo as pastas `lib`, `gmail` e `icones`. **Commit changes**.
3. **Settings > Pages**: em **Branch** escolham `main` e `/ (root)`. **Save**.
4. Passados um ou dois minutos, a app abre em `https://UTILIZADOR.github.io/casa/`.

## 2. Ligar o Dropbox

Abram a app e escolham **Ligar ao Dropbox**. Os passos aparecem no ecrã. Criem uma app nova no Dropbox, separada de outras que já tenham, para os dados não se misturarem.

No segundo dispositivo não é preciso repetir: no primeiro, **Definições > Copiar código de ligação**; no segundo, **Tenho um código do outro dispositivo**.

No iPhone, juntem primeiro a app ao ecrã principal (Partilhar > Adicionar ao ecrã principal) e usem o código já dentro da app instalada.

O código dá acesso à pasta da app no Dropbox. Não o partilhem com mais ninguém nem o ponham neste repositório. Para o anular, desliguem a app nas definições da conta Dropbox.

## 3. Ligar contas Gmail

**Uma vez só, no computador:** em **Definições > Ligar uma conta Gmail**, a app mostra os passos para montar o programa no Google. No fim, colem na app o URL que o Google dá.

**Em cada conta:** primeiro, se não for a conta que montou o programa, partilhem com ela o projeto do Google como Leitor (sem isso, a procura automática falha). Quem o lê vê o código de ligação ao Dropbox, por isso só com contas vossas. Depois abram o link que a app mostra, autorizem e carreguem em **Ligar**. Funciona também no telemóvel. Na mesma página escolhe-se se as faturas ficam na Drive dessa conta; muda-se depois em **Definições**.

A mesma compra vista na fatura e no aviso do banco conta uma só vez. Em cada fatura, "Não é nossa" passa a ignorar as seguintes do mesmo cliente.

De 15 em 15 minutos, o programa procura faturas, e avisos do BPI de pagamentos com cartão, e entrega-os à app. Só lê emails, e na Drive só mexe no que ele próprio cria. O link é só para vocês.

Para retirar uma conta: nas [ligações da Conta Google](https://myaccount.google.com/connections), removam o acesso do projeto.

## Onde fica cada coisa

**Na Drive da conta escolhida**
- `Faturas / 2026 / 12 Dezembro`: anexos das faturas anotadas

**No Dropbox**
- `dados.json`: gastos, contas, bens e definições
- `entrada`: faturas por anotar, com o anexo à espera, e ignoradas durante 30 dias
- `arquivar` e `arquivadas`: recados entre a app e o programa
- `contas` e `drive.json`: contas ligadas e conta da Drive

O Dropbox guarda versões anteriores, úteis se for preciso recuperar o `dados.json`.

## Ficheiros

- `app.js`: ecrãs e ações
- `dados.js`: dados e sincronização
- `leitura.js` e `leitor.js`: leitura das faturas, em segundo plano
- `versao.js`: número da versão, a subir em cada alteração
- `estilo.css`: aspeto
- `gmail/`: programa para o Google Apps Script

Bibliotecas incluídas em `lib`: PDF.js 3.11.174 e jsQR 1.4.0 (Apache 2.0), Fredoka e Nunito (SIL OFL).
