import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234', timeout=10)

migrations = [
    '005_requerimento_mensal.sql',
    '006_requerimento_exclusao.sql',
    '007_autenticacao_acl.sql',
    '008_liberacao_individual_requerimento.sql',
]

for mig in migrations:
    cmd = f"docker exec -i ft-postgres-dev psql -U postgres -d escala_ft_dev < '/home/vps_9bpm/projetos/GSVR - dev/backend/migrations/{mig}'"
    _, out, err = ssh.exec_command(cmd)
    print(f"=== {mig} ===")
    o = out.read().decode().strip()
    e = err.read().decode().strip()
    if o:
        print("OUT:", o)
    if e:
        print("ERR:", e)

# Validar coluna mes_referencia na tabela requerimentos
_, out, _ = ssh.exec_command("docker exec -i ft-postgres-dev psql -U postgres -d escala_ft_dev -c \"SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'requerimentos' AND column_name IN ('mes_referencia', 'tipo_requerimento');\"")
print("=== COLUNAS REQUERIMENTOS ===")
print(out.read().decode().strip())

ssh.close()
