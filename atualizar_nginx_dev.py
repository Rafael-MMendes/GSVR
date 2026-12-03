import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234')

sftp = ssh.open_sftp()
sftp.put('frontend/nginx.conf', '/home/vps_9bpm/projetos/GSVR - dev/frontend/nginx.conf')
sftp.put('frontend/Dockerfile.prod', '/home/vps_9bpm/projetos/GSVR - dev/frontend/Dockerfile.prod')
sftp.close()

cmd = "cd '/home/vps_9bpm/projetos/GSVR - dev' && docker compose build frontend-dev && docker compose up -d frontend-dev"
stdin, stdout, stderr = ssh.exec_command(cmd)
print('STDOUT:\n', stdout.read().decode())
print('STDERR:\n', stderr.read().decode())

ssh.close()
