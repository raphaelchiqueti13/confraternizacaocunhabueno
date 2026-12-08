# Confraternização – Escola Antonio Sylvio da Cunha Bueno

Site de confirmação de participação. O formulário e o painel administrativo usam Node.js, Express e um banco remoto Turso (compatível com SQLite), para que os registros não dependam do disco temporário do Render Free.

## Páginas
- `/` – formulário público. Uma resposta posterior com o mesmo nome atualiza a anterior.
- `/admin` – lista, busca, filtros, controle de Pix pago, exclusão individual e exportação CSV.

## Executar localmente
Requer Node.js 20.6 ou superior.

```bash
npm install
cp .env.example .env
# preencha as variáveis do Turso, a senha administrativa e o segredo da sessão
npm run dev
```

## Variáveis de ambiente
| Nome | Uso |
|---|---|
| `TURSO_DATABASE_URL` | URL do banco remoto Turso (começa com `libsql://`). |
| `TURSO_AUTH_TOKEN` | Token de acesso ao banco Turso. Mantenha secreto. |
| `ADMIN_PASSWORD` | Senha do painel `/admin`. |
| `SESSION_SECRET` | Segredo longo para assinar a sessão administrativa. |
| `PORT` | Porta fornecida pela hospedagem. |
| `NODE_ENV` | `production` na hospedagem. |

## Deploy no Render Free
1. Crie um banco no Turso e gere um token de autenticação.
2. No serviço Render existente, adicione `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` em Environment, sem publicar os valores no GitHub.
3. Faça commit dos arquivos atualizados e aguarde o deploy.
4. O servidor cria a tabela automaticamente no banco remoto na inicialização.

O banco Turso é externo ao Render; redeploys, reinicializações e suspensão do serviço web não apagam as respostas armazenadas nele. O plano gratuito tem limites de uso e condições próprias; mantenha exportações CSV periódicas como backup.

## Segurança e backup
- Senha do admin comparada em tempo constante e sessão assinada em cookie `HttpOnly`.
- Limites de tentativas por IP no login e no envio de respostas.
- Consultas SQL parametrizadas e exportação CSV protegida contra fórmulas.
- Faça exportações CSV periódicas pela área administrativa e guarde uma cópia fora do servidor. Para restaurar um CSV exportado anteriormente, configure as variáveis do Turso em `.env` e execute `npm run importar:csv -- caminho/para/arquivo.csv`.
