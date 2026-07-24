# Procedimentos de Backup e Restauração

Este guia descreve como fazer backup e restaurar os dados do PostgreSQL do **Chumer Jukebox**.

## Backup Automatizado

Foi criado um script em `infra/scripts/backup.sh`.
Este script gera um `.sql.gz` de backup do banco e mantém os últimos 7 dias.

### Como agendar o backup (Crontab na VPS Host):

1. Torne o script executável:
```bash
chmod +x infra/scripts/backup.sh
```

2. Adicione no cron (executando no host, não no container):
Execute `crontab -e` e insira:
```text
0 3 * * * docker exec musicbot-postgres-1 /bin/bash -c "pg_dump -U musicbot musicbot | gzip > /var/lib/postgresql/data/backup_$(date +\%F).sql.gz"
```
*(O script `backup.sh` pode ser montado dentro do container do postgres para execuções mais complexas)*

## Restauração (Restore)

Para restaurar um backup `.sql.gz` em caso de falhas ou migrações:

1. Pare as aplicações dependentes para não gravar no meio da restauração:
```bash
docker stop musicbot-api-1 musicbot-worker-1
```

2. Execute o restore de dentro do container PostgreSQL:
```bash
docker exec -i musicbot-postgres-1 /bin/bash -c "zcat /var/lib/postgresql/data/NOME_DO_BACKUP.sql.gz | psql -U musicbot -d musicbot"
```

3. Reinicie todos os containers:
```bash
docker start musicbot-api-1 musicbot-worker-1
```

> [!CAUTION]
> A restauração irá sobrescrever o banco de dados atual pelas definições contidas no backup. Tenha muito cuidado em produção.
