# Elgélio Barber Shop

Sistema de agendamento para barbearia criado com TypeScript, Next.js, React, Supabase/PostgreSQL, Mercado Pago e WhatsApp Business API.

## O que já está incluído

- Página pública responsiva com serviços e profissionais.
- Agendamento rápido em quatro etapas.
- Prevenção de choque de horários no servidor.
- Login da equipe com Supabase Auth.
- Painel individual com agenda ao vivo e gráfico de faturamento.
- Confirmação, conclusão e cancelamento de horários.
- Área do gestor para criar contas de novos barbeiros.
- Remoção segura de barbeiros, preservando o histórico de agendamentos.
- Painel individual: cada barbeiro vê somente sua própria agenda e resultados.
- Galeria pública alimentada somente pelos barbeiros autenticados.
- Upload de imagens pelo Supabase Storage com limite de 5 MB.
- Checkout do Mercado Pago cobrando um sinal fixo de R$ 10,00 por agendamento, definido só no servidor (o valor não pode ser alterado pelo navegador do cliente).
- Webhook de pagamento com verificação de assinatura do Mercado Pago e conferência do valor pago antes de confirmar o horário.
- Confirmação de agendamento por template do WhatsApp.
- Banco PostgreSQL com políticas de segurança por função.
- Modo demonstração quando as variáveis externas ainda não foram configuradas.

## Como executar

Requisitos: Node.js 22 ou mais recente.

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`.

No Windows/PowerShell, execute os comandos dentro da pasta que contém `package.json`. O script usa `cross-env` e funciona tanto no Windows quanto no Linux.

Para conectar os serviços externos, copie `.env.example` para `.env.local` e preencha as chaves. Sem essas chaves, o projeto abre normalmente em modo de demonstração.

## Configurar o Supabase

1. Crie um projeto no Supabase.
2. Abra **SQL Editor**, cole o conteúdo de `supabase/schema-corrigido.sql` e execute.
3. Copie as três chaves do Supabase para `.env.local`.
4. Em **Authentication > Users**, crie o primeiro usuário gestor.
5. No SQL Editor, transforme esse usuário em gestor:

```sql
update public.profiles
set role = 'owner'
where id = 'UUID_DO_USUARIO';
```

6. Entre em `/login` e use **Equipe > Adicionar barbeiro**. Cada novo barbeiro recebe conta e painel próprios.
7. Use **Minha galeria** no painel para publicar fotos. O SQL cria o bucket `gallery` e impede uploads de visitantes ou clientes.

## Regras de acesso

- Cliente: visualiza apenas os próprios agendamentos quando estiver logado.
- Barbeiro: visualiza e atualiza somente os horários atribuídos a ele.
- Barbeiro: publica e remove somente as próprias fotos da galeria.
- Gestor: gerencia toda a agenda, serviços, galeria e equipe.
- Ao remover um barbeiro, a conta e a agenda são desativadas, mas o histórico é mantido.
- Visitante: pode consultar profissionais/serviços e criar um agendamento pelo endpoint validado do servidor.

## Sinal de pagamento (Mercado Pago)

O site cobra apenas um **sinal fixo de R$ 10,00** para confirmar o agendamento — nunca o valor total do serviço. Esse valor está definido em `lib/payment-constants.ts` (constante `DEPOSIT_AMOUNT_BRL`) e é sempre decidido pelo servidor: o navegador do cliente só informa qual agendamento está pagando, nunca quanto. Para mudar o valor do sinal no futuro, altere só essa constante.

Para que o webhook confirme os pagamentos com segurança, configure também:

1. No painel do Mercado Pago, em **Suas integrações > (sua aplicação) > Webhooks**, copie a **chave secreta (signature secret)**.
2. Cole essa chave em `MERCADO_PAGO_WEBHOOK_SECRET` no `.env.local` (e nas variáveis de ambiente da Vercel).

Sem essa chave configurada, o servidor ainda funciona, mas não consegue verificar se uma notificação de pagamento realmente veio do Mercado Pago — isso é aceitável só durante testes locais, nunca em produção.

## Publicação

O projeto pode ser publicado na Vercel. O arquivo `vercel.json` já direciona a plataforma para o build nativo do Next.js. Cadastre todas as variáveis de `.env.example` nas configurações do projeto e altere `NEXT_PUBLIC_APP_URL` para o domínio definitivo.

O código pode ficar normalmente em um repositório do GitHub. Porém, o **GitHub Pages não executa o sistema completo**, porque ele não roda Route Handlers, webhooks do Mercado Pago nem as funções seguras do servidor. Para apresentar o projeto completo ao proprietário, conecte o repositório do GitHub à Vercel. O GitHub armazena o código e a Vercel coloca o sistema no ar.

Para usar a Hostinger, o plano precisa oferecer execução de aplicações Node.js. Hospedagem compartilhada somente para PHP não executará este projeto Next.js completo.
