import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234')

# 1. Terminar conexoes
ssh.exec_command("docker exec -i ft-postgres-dev psql -U postgres -d postgres -c \"SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'escala_ft_dev' AND pid <> pg_backend_pid();\"")

# 2. Drop e Create
stdin, stdout, stderr = ssh.exec_command("docker exec -i ft-postgres-dev dropdb -U postgres --if-exists escala_ft_dev")
print("DROPDB:", stdout.read().decode(), stderr.read().decode())

stdin, stdout, stderr = ssh.exec_command("docker exec -i ft-postgres-dev createdb -U postgres escala_ft_dev")
print("CREATEDB:", stdout.read().decode(), stderr.read().decode())

# 3. Dump de prod para dev
print("Iniciando pipe de pg_dump para dev...")
cmd_pipe = "docker exec ft-postgres pg_dump -U postgres escala_ft | docker exec -i ft-postgres-dev psql -U postgres -d escala_ft_dev"
stdin, stdout, stderr = ssh.exec_command(cmd_pipe)
out = stdout.read().decode()
err = stderr.read().decode()
print("RESTORE CONCLUIDO!")
if err:
    print("Avisos/Erros do restore:\n", err[:500])

# 4. Reiniciar backend-dev
ssh.exec_command("docker restart ft-backend-dev")

ssh.close()
