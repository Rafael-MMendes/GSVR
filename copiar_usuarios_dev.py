import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234')

# Clonar usuarios de producao para dev preservando senhas e dados
cmd_copy = 'docker exec ft-postgres pg_dump -U postgres -d escala_ft -t users -t user_roles -t user_profiles --data-only | docker exec -i ft-postgres-dev psql -U postgres -d escala_ft_dev'
stdin, stdout, stderr = ssh.exec_command(cmd_copy)
print('COPY USERS OUTPUT:', stdout.read().decode(), stderr.read().decode())

ssh.close()
