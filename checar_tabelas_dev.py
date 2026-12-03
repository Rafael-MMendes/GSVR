import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234')

# Consultar tabelas e contagem de registros no banco dev
sql = """
SELECT 
    schemaname, 
    relname as tabela, 
    n_live_tup as estimativa_registros 
FROM pg_stat_user_tables 
ORDER BY n_live_tup DESC;
"""

cmd = f"docker exec -i ft-postgres-dev psql -U postgres -d escala_ft_dev -c \"{sql}\""
stdin, stdout, stderr = ssh.exec_command(cmd)
print(stdout.read().decode())
print(stderr.read().decode())

ssh.close()
