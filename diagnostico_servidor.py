import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('192.168.1.89', username='vps_9bpm', password='asdf1234', timeout=10)

cmds = [
    ('CONTAINERS', 'docker ps -a --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"'),
    ('UPTIME_MEM_DISK', 'uptime && free -h && df -h /'),
    ('HEALTH_CHECKS', 'curl -s -o /dev/null -w "PROD_BACK:%{http_code} " http://127.0.0.1:3001/api/health; curl -s -o /dev/null -w "PROD_FRONT:%{http_code} " http://127.0.0.1:5173; curl -s -o /dev/null -w "DEV_BACK:%{http_code} " http://127.0.0.1:3002/api/health; curl -s -o /dev/null -w "DEV_FRONT:%{http_code} " http://127.0.0.1:5174; echo ""')
]

for title, cmd in cmds:
    print(f'=== {title} ===')
    _, out, err = ssh.exec_command(cmd)
    print(out.read().decode().strip())
    e = err.read().decode().strip()
    if e:
        print('ERR:', e)

ssh.close()
