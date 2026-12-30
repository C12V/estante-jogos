# estante-jogos

[![CI](https://github.com/C12V/estante-jogos/actions/workflows/ci.yml/badge.svg)](https://github.com/C12V/estante-jogos/actions/workflows/ci.yml)

Estante digital para organização de backlog de jogos (Steam, Epic e GOG) por ritmo de jogo, estantes exclusivas, sagas, lista de desejos, roleta de escolha e consultor com modo offline local ou Gemini BYOK opcional. Aplicação web modular em português do Brasil, sem CDNs externas, sem etapas de build e com cabeçalhos estritos de segurança em `vercel.json`.

## Funcionalidades

- **Estante física em nogueira escura e latão** (com tema alternativo **Pergaminho claro**): lombadas proporcionais à duração estimada e destaque, fita de marcação para jogos em andamento, barra de inspeção ao passar o cursor e prateleiras agrupadas em 6 categorias de ritmo.
- **Manual do Jogador** (`<dialog>`): capa editorial SVG gerada offline (ou capa oficial opcional via CDN Steam), controle de status, avaliação de 1 a 5 estrelas, fila prioritária, associação a estantes exclusivas, anotações pessoais e navegação por setas do teclado (`Anterior` / `Próximo`).
- **Estantes exclusivas, Futuros (Wishlist), Sagas e Lista tabular**: criação/remoção de coleções próprias, promoção direta de itens da lista de desejos para a estante, progresso consolidado por saga com `<progress>` e tabela ordenável.
- **Roleta do Backlog**: filtros por ritmo, loja, status, compatibilidade Linux/Proton, limite de horas e fila prioritária, com efeitos WebAudio sutis (silenciáveis).
- **Consultor da Estante**:
  - **Local Offline (padrão):** pontuação determinística baseada em clima, tempo disponível, sagas já iniciadas, jogos pausados e fila prioritária.
  - **Gemini (BYOK opcional):** o usuário informa sua própria chave do Google AI Studio; a chave fica apenas em `sessionStorage` por padrão (com opção para `localStorage` e botão de exclusão imediata) e é enviada exclusivamente no cabeçalho `x-goog-api-key` (nunca na query string).
- **Backup e privacidade**: armazenamento local (`localStorage` + espelho em `IndexedDB`), exportação e importação JSON validada (limite de 512 KB), exportação CSV com neutralização de fórmulas, opção **Começar do Zero** e restauração do catálogo demonstrativo público (26 títulos universais e 4 desejos).

## Estrutura modular

```text
estante-jogos/
  index.html
  vercel.json
  css/shelf.css
  js/catalog-demo.js
  js/storage.js
  js/audio-fx.js
  js/covers.js
  js/shelf-render.js
  js/roulette.js
  js/advisor.js
  js/modal.js
  js/app.js
  tests/verify.py
  LICENSE
  README.md
```

## Segurança e CSP

- `vercel.json` configura os 8 cabeçalhos HTTP de segurança (`Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy`).
- Sem `<script>` inline, sem `<style>` inline, sem atributos `style=""`, sem handlers `on*=`, sem CDNs/fontes externas e sem `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` ou `new Function`.
- Construção de DOM e SVG feita integralmente via `createElement`, `createElementNS`, `textContent`, `replaceChildren` e `addEventListener`.

## Execução local e verificação

```bash
python3 -m http.server 8080
```

Para executar a suíte de integridade, segurança e sintaxe:

```bash
python3 -B tests/verify.py
```

## Licença

MIT License — Copyright (c) 2026 Carlos.
