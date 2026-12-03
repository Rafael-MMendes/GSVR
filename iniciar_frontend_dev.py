import paramiko
ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234')
stdin, stdout, stderr = ssh.exec_command('docker start ft-frontend-dev')
print('START OUTPUT:\n', stdout.read().decode(), stderr.read().decode())
stdin, stdout, stderr = ssh.exec_command('docker ps --filter "name=ft-frontend-dev"')
print('PS OUTPUT:\n', stdout.read().decode())
ssh.close()
