# Simuladores Guia Cash

Publicados em https://guiacash-app.visioncapacita.com.br/simuladores/. O GitHub Pages ignora esta pasta (`_dev`).

- `../assets/simuladores.js`: textos, campos e resultados
- `../assets/calc.js`: fórmulas
- `../assets/dados-salario.js`: IBGE, pisos e subsídios (revisar uma vez por ano)
- `../assets/cidades/`: Censo 2022 (tabela SIDRA 10292), % acumulada de trabalhadores por faixa de renda em cada cidade
- `../assets/config.js`: Supabase onde os leads são gravados. URL vazia = modo de teste, nada é enviado
- `build.mjs`: gera o HTML. Não edite os `index.html` dos simuladores à mão

Nesta pasta: `npm test`, `npm run build` (depois de mudar textos ou campos) e `npm run dev` (abra /simuladores/).

## Leads

O site grava na tabela `leads_simuladores` do Supabase do Guia Cash. **Antes de publicar**, rode `leads.sql` uma vez no SQL Editor do projeto.
Para ver ou exportar em CSV: Supabase > Table Editor > `leads_simuladores`.
Se o envio falhar, a pessoa vê o resultado e o site tenta reenviar na próxima visita. Só use para marketing quem tem `aceita_contato = true`.
