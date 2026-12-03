"""
Script de Deploy Automatizado para o Ambiente de DESENVOLVIMENTO (Dev / Staging) no Servidor
Destino: /home/vps_9bpm/projetos/GSVR - dev
Totalmente isolado do ambiente de producao (/home/vps_9bpm/projetos/GSVR - prod).
"""
import os
import sys
import time
import paramiko

def executar_comando_ssh(ssh, comando, descricao=""):
    if descricao:
        print(f"\n>>> {descricao}...")
    stdin, stdout, stderr = ssh.exec_command(comando)
    saida = stdout.read().decode('utf-8', errors='replace').strip()
    erro = stderr.read().decode('utf-8', errors='replace').strip()
    if saida:
        print(saida)
    if erro:
        print(f"[AVISO/ERRO]: {erro}")
    return saida, erro

def deploy_dev():
    hostname = os.getenv('GSVR_SSH_HOST', '192.168.1.89')
    porta = int(os.getenv('GSVR_SSH_PORT', '22'))
    username = os.getenv('GSVR_SSH_USER', 'vps_9bpm')
    password = os.getenv('GSVR_SSH_PASS', 'asdf1234')
    caminho_remoto_dev = '/home/vps_9bpm/projetos/GSVR - dev'

    print("=" * 70)
    print("INICIANDO DEPLOY NO AMBIENTE DE DESENVOLVIMENTO ISOLADO (DEV)")
    print(f"Servidor: {hostname}:{porta} | Diretorio Remoto: {caminho_remoto_dev}")
    print("=" * 70)

    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())

    try:
        ssh.connect(hostname, port=porta, username=username, password=password, timeout=12)
        print("[OK] Conectado via SSH com sucesso!")

        # 1. Garantir que a pasta remota de dev existe
        executar_comando_ssh(ssh, f"mkdir -p '{caminho_remoto_dev}'", "Criando diretorio dev no servidor se nao existir")

        # 2. Sincronizar arquivos para o ambiente de dev via SFTP
        print("\n--- SINCRONIZANDO ARQUIVOS (SFTP) PARA O AMBIENTE DEV ---")
        sftp = ssh.open_sftp()

        def criar_diretorio_recursivo(diretorio_remoto):
            partes = diretorio_remoto.strip('/').split('/')
            atual = ''
            for p in partes:
                atual += '/' + p
                try:
                    sftp.stat(atual)
                except IOError:
                    try:
                        sftp.mkdir(atual)
                    except Exception:
                        pass

        arquivos_para_sincronizar = [
            ('docker-compose.dev-server.yml', f'{caminho_remoto_dev}/docker-compose.yml'),
            ('backend/Dockerfile', f'{caminho_remoto_dev}/backend/Dockerfile'),
            ('backend/package.json', f'{caminho_remoto_dev}/backend/package.json'),
            ('backend/server.js', f'{caminho_remoto_dev}/backend/server.js'),
            ('backend/db.js', f'{caminho_remoto_dev}/backend/db.js'),
            ('backend/test_modular_routes.js', f'{caminho_remoto_dev}/backend/test_modular_routes.js'),
            ('backend/types/domain.d.ts', f'{caminho_remoto_dev}/backend/types/domain.d.ts'),
            ('backend/scripts/migrate.js', f'{caminho_remoto_dev}/backend/scripts/migrate.js'),
            ('backend/scripts/provision_superuser.js', f'{caminho_remoto_dev}/backend/scripts/provision_superuser.js'),
            ('frontend/Dockerfile.prod', f'{caminho_remoto_dev}/frontend/Dockerfile.prod'),
            ('frontend/nginx.conf', f'{caminho_remoto_dev}/frontend/nginx.conf'),
            ('frontend/package.json', f'{caminho_remoto_dev}/frontend/package.json'),
            ('frontend/package-lock.json', f'{caminho_remoto_dev}/frontend/package-lock.json'),
            ('frontend/index.html', f'{caminho_remoto_dev}/frontend/index.html'),
            ('frontend/vite.config.js', f'{caminho_remoto_dev}/frontend/vite.config.js'),
            ('frontend/eslint.config.js', f'{caminho_remoto_dev}/frontend/eslint.config.js'),
            ('frontend/tsconfig.json', f'{caminho_remoto_dev}/frontend/tsconfig.json'),
            ('frontend/src/App.jsx', f'{caminho_remoto_dev}/frontend/src/App.jsx'),
            ('frontend/src/main.jsx', f'{caminho_remoto_dev}/frontend/src/main.jsx'),
            ('frontend/src/index.css', f'{caminho_remoto_dev}/frontend/src/index.css'),
            ('frontend/src/services/api.js', f'{caminho_remoto_dev}/frontend/src/services/api.js'),
            ('frontend/src/types/gsvr.types.ts', f'{caminho_remoto_dev}/frontend/src/types/gsvr.types.ts'),
            ('VERSION.md', f'{caminho_remoto_dev}/VERSION.md'),
        ]

        # Incluir pastas inteiras
        diretorios_locais = [
            'backend/utils',
            'backend/middleware',
            'backend/services',
            'backend/controllers',
            'backend/routes',
            'backend/migrations',
            'backend/tests',
            'backend/docs',
            'frontend/src',
            'frontend/public',
        ]

        for pasta in diretorios_locais:
            if os.path.exists(pasta):
                for raiz, _, arquivos in os.walk(pasta):
                    for arq in arquivos:
                        caminho_local = os.path.join(raiz, arq)
                        relativo = os.path.relpath(caminho_local, '.')
                        caminho_remoto = f"{caminho_remoto_dev}/{relativo.replace(os.sep, '/')}"
                        arquivos_para_sincronizar.append((relativo, caminho_remoto))

        for arq_local, arq_remoto in arquivos_para_sincronizar:
            caminho_abs = os.path.abspath(arq_local)
            if os.path.exists(caminho_abs):
                criar_diretorio_recursivo(os.path.dirname(arq_remoto))
                sftp.put(caminho_abs, arq_remoto)
        sftp.close()
        print("[OK] Sincronizacao de arquivos concluida com sucesso!")

        # 3. Subir ou Atualizar Containers do Ambiente de Desenvolvimento
        cmd_docker = f"cd '{caminho_remoto_dev}' && docker compose -f docker-compose.yml up -d --build"
        executar_comando_ssh(ssh, cmd_docker, "Iniciando/Compilando containers de DEV (docker compose up -d --build)")

        # 4. Aguardar inicializacao e executar migracoes no banco dev
        print("\nAguardando 5 segundos para estabilizacao do banco dev...")
        time.sleep(5)
        executar_comando_ssh(ssh, "docker exec ft-backend-dev node scripts/migrate.js", "Executando migracoes no banco de dados isolado de DEV")

        # 5. Executar testes automatizados no container dev
        executar_comando_ssh(ssh, "docker exec ft-backend-dev npm test", "Executando testes automatizados no backend de DEV")

        # 6. Status final dos containers
        executar_comando_ssh(ssh, 'docker ps --filter "name=ft-" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"', "Status de todos os containers (Prod + Dev)")

        print("\n" + "=" * 70)
        print("DEPLOY DE DESENVOLVIMENTO FINALIZADO COM SUCESSO!")
        print("Ambiente DEV: http://192.168.1.89:5174 ou https://dev-gsvr.192.168.1.89.nip.io")
        print("Ambiente PROD: http://192.168.1.89:5173 ou https://gsvr.192.168.1.89.nip.io")
        print("=" * 70)

    except Exception as e:
        print(f"\n[ERRO NO DEPLOY DE DEV]: {e}")
        sys.exit(1)
    finally:
        ssh.close()

if __name__ == '__main__':
    deploy_dev()
