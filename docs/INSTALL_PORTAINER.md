# Implantação no Portainer

Siga os passos abaixo para implantar a plataforma **Chumer Jukebox** usando o Portainer.

## 1. Preparação da Stack

1. Acesse o painel do seu Portainer.
2. Vá em **Stacks** e clique em **Add stack**.
3. Defina o nome como `musicbot`.
4. Escolha a opção **Repository** (caso o código esteja no GitHub/GitLab) ou **Web editor** e cole o conteúdo do `docker-compose.yml` que geramos.

## 2. Variáveis de Ambiente

No Portainer, na seção **Environment variables**, adicione (ou clique em "Load variables from .env" se estiver usando repositório):

```env
APP_NAME=Chumer Jukebox
APP_ENV=production
APP_PUBLIC_URL=https://play.chumer.online

POSTGRES_DB=musicbot
POSTGRES_USER=musicbot
POSTGRES_PASSWORD=SUA_SENHA_FORTE_DO_BANCO

REDIS_URL=redis://redis:6379/0
DATABASE_URL=postgresql://musicbot:SUA_SENHA_FORTE_DO_BANCO@postgres:5432/musicbot

SESSION_SECRET=SEGREDO_ALEATORIO_PARA_SESSAO
JWT_SECRET=SEGREDO_ALEATORIO_PARA_JWT
PLAYER_SIGNING_SECRET=SEGREDO_PARA_PLAYER
ADMIN_SETUP_TOKEN=TOKEN_PARA_CRIAR_PRIMEIRO_ADMIN

YOUTUBE_API_KEY=CHAVE_API_DO_YOUTUBE
```

> [!WARNING]
> Nunca versione senhas. Gere strings aleatórias longas para os SECRETS.

## 3. Deploy

1. Clique em **Deploy the stack**.
2. O Portainer fará o build localmente e subirá os containers.
3. Verifique nos logs se todos os serviços (`api`, `web`, `gateway`) iniciaram corretamente sem erros (Status = running/healthy).
4. O Gateway interno publicará apenas a porta `127.0.0.1:18080`.

## 4. Configuração do Nginx da VPS

No host da sua VPS (não no container), configure o Nginx utilizando o arquivo `infra/nginx/musicbot.conf.example` como base.

Em seguida, gere o certificado:
```bash
sudo certbot --nginx -d play.chumer.online
```

## 5. Primeiro Acesso

1. Acesse: `https://play.chumer.online/api/admin/setup` (via Postman, curl ou a UI caso implementada).
2. Utilize o `ADMIN_SETUP_TOKEN` que você definiu para criar o administrador.
3. Acesse `https://play.chumer.online/admin` para logar.
