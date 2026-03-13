batch_lines = [
    '@echo off',
    'cd /d "%~dp0"',
    'title ConstruData v16',
    'cls',
    'start "Backend" cmd /k "cd /d ""%~dp0backend"" && python main.py"',
    'timeout /t 5 /nobreak >nul',
    'start "" "%~dp0ConstruData_v16_COMPLETO.html"',
    'exit',
]

with open('INICIAR.bat', 'w', encoding='utf-8') as f:
    f.write('\n'.join(batch_lines) + '\n')

print('INICIAR.bat criado com sucesso.')
