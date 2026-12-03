import paramiko
ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234')
stdin, stdout, stderr = ssh.exec_command('docker ps -a --filter "name=ft-frontend-dev"')
print('STATUS FRONTEND-DEV:\n', stdout.read().decode())
stdin, stdout, stderr = ssh.exec_command('docker logs ft-frontend-dev --tail 25')
print('LOGS FRONTEND-DEV:\n', stdout.read().decode(), stderr.read().decode())
ssh.close()
