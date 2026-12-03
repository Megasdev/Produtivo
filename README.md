# Produtivo

**Olhe em volta. Fale o que vê.** O Produtivo transforma o que você fala, solto e sem formatação, num checklist do que arrumar.

Você entra no cômodo, aperta o microfone e vai falando: *"porra, roupa, estojo, vela, caderno, não, livro, diploma, fone fora do lugar, relógio sem estar no carregador…"*. O app separa o que é **item** do que é **conversa** e monta a lista:

| Você fala | Vira |
|---|---|
| roupa | 👕 Dobrar e guardar roupa |
| fone fora do lugar | 🎧 Guardar fone no lugar · *fora do lugar* |
| relógio sem estar no carregador | ⌚ Colocar relógio no carregador · *sem carregar* |
| camisa suja jogada no chão | 👕 Colocar camisa pra lavar · *suja, jogada, no chão* |
| copo em cima da mesa | 🍽️ Levar copo pra cozinha · *em cima da mesa* |
| caderno, não, livro | 📚 Guardar livro na estante (o caderno é descartado) |
| tirar o lixo | 🗑️ Tirar o lixo |
| "eu acho que isso é muito importante" | *(ignorado: é conversa)* |

## Como funciona a "pré-programação"

Não é IA, são regras em português ([`js/parser.js`](js/parser.js)):

- **Dicionário de quase 200 objetos** (roupas, livros, eletrônicos, louça, lixo…), cada um com a ação certa.
- **Estados** depois do objeto: *no chão, fora do lugar, sujo, sem carregar, em cima da mesa…*. "Sujo" muda a ação pra "Colocar pra lavar".
- **Verbos** (*arrumar, tirar, lavar, guardar…*) viram tarefas como você falou.
- **Muletas ignoradas**: porra, tipo, né, cara, sei lá, eu tô vendo, isso isso…
- **Correções**: "não", "quer dizer", "ou melhor", "esquece isso".
- Palavras desconhecidas curtas entram como **"talvez"** (toque pra tirar). Frases longas sem objeto são descartadas.
- Repetiu? Junta num item só.

## Usar no celular

É um PWA: abre no navegador e instala na tela inicial, sem loja.

1. Publique a pasta (ex: GitHub Pages: *Settings → Pages → Deploy from branch → main / root*).
2. Abra o link no **Chrome (Android)** ou **Safari (iPhone)**.
3. Android: menu ⋮ → *Adicionar à tela inicial*. iPhone: compartilhar → *Adicionar à Tela de Início*.

A voz usa o reconhecimento do próprio navegador (pt-BR) e precisa de internet e HTTPS. Sem isso, o botão de teclado funciona igual, e dá pra usar o microfone do teclado do celular pra ditar.

Os dados ficam só no aparelho (localStorage).

## Gestos

- **Microfone**: começa a varredura por voz. Os itens aparecem enquanto você fala; toque num item pra desmarcar antes de adicionar.
- **Teclado**: mesma coisa, digitando.
- **↻ Nova varredura**: arquiva os feitos e abre o microfone.
- Toque no círculo (ou no emoji) pra marcar como feito. Deslize pra esquerda pra apagar. Toque no texto pra editar.

## Rodar localmente

```bash
python3 -m http.server 8080
# abra http://localhost:8080
```

Testar o parser: `node -e "console.log(require('./js/parser.js').parse('roupa no chão, fone fora do lugar'))"`
