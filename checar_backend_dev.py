import paramiko
ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234')
stdin, stdout, stderr = ssh.exec_command('docker ps -a --filter "name=ft-backend-dev"')
print('PS BACKEND-DEV:\n', stdout.read().decode())
stdin, stdout, stderr = ssh.exec_command('docker logs ft-backend-dev --tail 30')
print('LOGS BACKEND-DEV:\n', stdout.read().decode(), stderr.read().decode())
ssh.close()
