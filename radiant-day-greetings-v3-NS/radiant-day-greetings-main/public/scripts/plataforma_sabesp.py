#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
╔══════════════════════════════════════════════════════════════════════════════╗
║  PLATAFORMA SABESP v5 — Interface Gráfica com Autocorreção de Erros         ║
║  Execute: python3 plataforma_sabesp.py                                      ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import tkinter as tk
from tkinter import ttk, filedialog, messagebox, scrolledtext
import threading, subprocess, sys, os, re, json, datetime
from pathlib import Path
import importlib.util

# ─────────────────────────────────────────────────────────────────────────────
#  CORES E ESTILOS
# ─────────────────────────────────────────────────────────────────────────────
AZUL      = "#1B3A6B"
AZUL_LT   = "#D6E4F0"
AZUL_MED  = "#2E75B6"
LARANJA   = "#D94F00"
VERDE     = "#00695C"
AMARELO   = "#F9A825"
VERMELHO  = "#C0392B"
CINZA     = "#F5F5F5"
CINZA_ESC = "#666666"
BRANCO    = "#FFFFFF"

# ─────────────────────────────────────────────────────────────────────────────
#  BANCO DE ERROS CONHECIDOS + AUTOCORREÇÕES
# ─────────────────────────────────────────────────────────────────────────────
ERROS_CONHECIDOS = [
    {
        "id": "LISP-1",
        "regex": r"no function definition: (\w+:\w+)",
        "descricao": "AutoLISP: namespace ':' proibido em defun",
        "causa": "AutoLISP não aceita ':' no nome de função (ex: PS:ATR)",
        "solucao": "Renomear para psa_atr (underscore, sem namespace)",
        "tipo": "lisp",
        "correcao_auto": True,
        "fn_correcao": "corrigir_namespace_lisp",
    },
    {
        "id": "LISP-2",
        "regex": r"bad argument type: consp (T|nil|\w+)",
        "descricao": "AutoLISP: (car)/(cdr) aplicado em valor não-lista",
        "causa": "Falta verificação (listp pts) antes de (car)(cdr)",
        "solucao": "Adicionar (if (listp pts) ...) antes de acessar elementos",
        "tipo": "lisp",
        "correcao_auto": True,
        "fn_correcao": "corrigir_listp_lisp",
    },
    {
        "id": "LISP-3",
        "regex": r"bad argument type: stringp (\w+)",
        "descricao": "AutoLISP: valor não-string passado como string",
        "causa": "Variável retorna nil/int em vez de string",
        "solucao": "Adicionar (vl-catch-all-apply) e checar tipo antes de strcat/write-line",
        "tipo": "lisp",
        "correcao_auto": True,
        "fn_correcao": "corrigir_stringp_lisp",
    },
    {
        "id": "GM-1",
        "regex": r"Unknown parameter <DATUM> ignored for DEFINE_PROJ",
        "descricao": "Global Mapper: parâmetro DATUM inválido em DEFINE_PROJ",
        "causa": "DEFINE_PROJ com DATUM não suportado na sintaxe v25+",
        "solucao": "Substituir por SET_PROJ EPSG:31983",
        "tipo": "gms",
        "correcao_auto": True,
        "fn_correcao": "corrigir_datum_gms",
    },
    {
        "id": "GM-2",
        "regex": r"PROJ_NAME did not have an END_DEFINE_PROJ line",
        "descricao": "Global Mapper: DEFINE_PROJ sem END_DEFINE_PROJ",
        "causa": "Bloco DEFINE_PROJ não fechado",
        "solucao": "Remover DEFINE_PROJ e usar SET_PROJ EPSG:31983",
        "tipo": "gms",
        "correcao_auto": True,
        "fn_correcao": "corrigir_define_proj_gms",
    },
    {
        "id": "GM-3",
        "regex": r"IMPORT.*TYPE.*not specified",
        "descricao": "Global Mapper: IMPORT sem TYPE definido",
        "causa": "Falta TYPE=SHAPEFILE ou TYPE=ASCII no comando IMPORT",
        "solucao": "Adicionar TYPE=SHAPEFILE ao comando IMPORT",
        "tipo": "gms",
        "correcao_auto": True,
        "fn_correcao": "corrigir_import_type_gms",
    },
    {
        "id": "PY-1",
        "regex": r"ModuleNotFoundError: No module named '(\w+)'",
        "descricao": "Python: módulo não encontrado",
        "causa": "Biblioteca não instalada",
        "solucao": "pip install {modulo}",
        "tipo": "python",
        "correcao_auto": False,
    },
    {
        "id": "PY-2",
        "regex": r"FileNotFoundError: .* '(.+)'",
        "descricao": "Python: arquivo não encontrado",
        "causa": "Caminho incorreto ou arquivo não existe",
        "solucao": "Verificar caminho do arquivo de entrada",
        "tipo": "python",
        "correcao_auto": False,
    },
    {
        "id": "XLS-1",
        "regex": r"#REF!|#DIV/0!|#VALUE!|#NAME\?|#N/A",
        "descricao": "Excel: erro de fórmula",
        "causa": "Referência inválida, divisão por zero ou tipo errado",
        "solucao": "Verificar fórmulas na célula indicada",
        "tipo": "excel",
        "correcao_auto": False,
    },
]


# ─────────────────────────────────────────────────────────────────────────────
#  FUNÇÕES DE AUTOCORREÇÃO
# ─────────────────────────────────────────────────────────────────────────────
def corrigir_namespace_lisp(conteudo: str, match=None) -> str:
    """Remove namespaces ':' de funções AutoLISP."""
    # PS:ATR -> psa_atr, etc.
    conteudo = re.sub(r'\b([A-Za-z]+):([A-Za-z_]+)\b', r'\1_\2', conteudo)
    return conteudo

def corrigir_listp_lisp(conteudo: str, match=None) -> str:
    """Envolve (car pts) e (cdr pts) com verificação (listp pts)."""
    # Padrão: (car pts) sem verificação
    conteudo = re.sub(
        r'\(car pts\)',
        r'(if (listp pts) (car pts) nil)',
        conteudo
    )
    conteudo = re.sub(
        r'\(cdr pts\)',
        r'(if (listp pts) (cdr pts) nil)',
        conteudo
    )
    return conteudo

def corrigir_stringp_lisp(conteudo: str, match=None) -> str:
    """Envolve variáveis de atributo com conversão segura para string."""
    # Substitui (psa_atr ent N) por versão segura
    conteudo = re.sub(
        r'\(psa_atr ent (\d+)\)',
        r'(let ((v (psa_atr ent \1))) (if v (if (= (type v) \'STR) v (rtos v 2 4)) "0"))',
        conteudo
    )
    return conteudo

def corrigir_datum_gms(conteudo: str, match=None) -> str:
    """Substitui DEFINE_PROJ com DATUM por SET_PROJ EPSG."""
    # Remove bloco DEFINE_PROJ completo
    conteudo = re.sub(
        r'DEFINE_PROJ.*?END_DEFINE_PROJ',
        'SET_PROJ EPSG:31983',
        conteudo, flags=re.DOTALL
    )
    return conteudo

def corrigir_define_proj_gms(conteudo: str, match=None) -> str:
    """Remove bloco DEFINE_PROJ não fechado."""
    conteudo = re.sub(
        r'DEFINE_PROJ.*?(?=IMPORT|SET_PROJ|EXPORT|$)',
        'SET_PROJ EPSG:31983\n',
        conteudo, flags=re.DOTALL
    )
    return conteudo

def corrigir_import_type_gms(conteudo: str, match=None) -> str:
    """Adiciona TYPE=SHAPEFILE ao IMPORT sem TYPE."""
    conteudo = re.sub(
        r'(IMPORT FILENAME=[^\n]+)(?!\n.*TYPE=)',
        r'\1\\\n       TYPE=SHAPEFILE',
        conteudo
    )
    return conteudo

FUNCOES_CORRECAO = {
    "corrigir_namespace_lisp":     corrigir_namespace_lisp,
    "corrigir_listp_lisp":         corrigir_listp_lisp,
    "corrigir_stringp_lisp":       corrigir_stringp_lisp,
    "corrigir_datum_gms":          corrigir_datum_gms,
    "corrigir_define_proj_gms":    corrigir_define_proj_gms,
    "corrigir_import_type_gms":    corrigir_import_type_gms,
}


# ─────────────────────────────────────────────────────────────────────────────
#  DETECTOR DE ERROS
# ─────────────────────────────────────────────────────────────────────────────
def detectar_erros(texto: str) -> list:
    """Detecta erros conhecidos no texto de log/output."""
    encontrados = []
    for erro in ERROS_CONHECIDOS:
        matches = re.findall(erro["regex"], texto, re.IGNORECASE)
        if matches:
            encontrados.append({
                **erro,
                "matches": matches,
                "ocorrencias": len(matches),
            })
    return encontrados


# ─────────────────────────────────────────────────────────────────────────────
#  APLICAR CORREÇÕES AUTOMÁTICAS EM ARQUIVO
# ─────────────────────────────────────────────────────────────────────────────
def aplicar_correcoes_arquivo(caminho: str, erros: list) -> tuple:
    """Aplica todas as correções automáticas em um arquivo."""
    try:
        with open(caminho, "r", encoding="utf-8", errors="ignore") as f:
            conteudo = f.read()
    except Exception as e:
        return False, f"Erro ao ler arquivo: {e}"

    correcoes_aplicadas = []
    for erro in erros:
        if erro.get("correcao_auto") and erro.get("fn_correcao"):
            fn = FUNCOES_CORRECAO.get(erro["fn_correcao"])
            if fn:
                conteudo_novo = fn(conteudo)
                if conteudo_novo != conteudo:
                    conteudo = conteudo_novo
                    correcoes_aplicadas.append(f"[{erro['id']}] {erro['descricao']}")

    if correcoes_aplicadas:
        backup = caminho + ".bak"
        try:
            with open(backup, "w", encoding="utf-8") as f:
                with open(caminho, "r", encoding="utf-8", errors="ignore") as orig:
                    f.write(orig.read())
        except: pass

        with open(caminho, "w", encoding="utf-8") as f:
            f.write(conteudo)
        return True, "\n".join(correcoes_aplicadas)
    return False, "Nenhuma correção automática aplicada"


# ─────────────────────────────────────────────────────────────────────────────
#  JANELA PRINCIPAL
# ─────────────────────────────────────────────────────────────────────────────
class PlataformaSabesp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("PLATAFORMA SABESP v5 — Sistema de Planejamento de Obra")
        self.geometry("1280x820")
        self.minsize(900, 600)
        self.configure(bg=AZUL)

        # Estado
        self.processo_rodando = False
        self.config_atual = self._carregar_config_padrao()
        self.arquivos_gerados = []
        self.log_text_buffer = []

        self._criar_ui()
        self._atualizar_status("Pronto. Configure os parâmetros e clique em ▶ EXECUTAR SISTEMA.")

    # ─── Config padrão ────────────────────────────────────────────────────
    def _carregar_config_padrao(self):
        # Tentar carregar do JSON salvo
        json_path = "/mnt/user-data/outputs/configuracao_v5.json"
        if os.path.exists(json_path):
            try:
                with open(json_path) as f:
                    return json.load(f)
            except: pass

        # Config padrão inline
        return {
            "projeto": "SABESP — Rede de Esgoto Sanitário — Santos/SP",
            "contrato": "CT-XXXX/2025",
            "engenheiro": "Felipe Nery",
            "dir_entrada": "/mnt/user-data/uploads",
            "dir_saidas": "/mnt/user-data/outputs",
            "arquivo_entrada_xlsx": "quantitativos_obra_v4.xlsx",
            "bdi_percentual": 25.0,
            "n_equipes_assentamento": 1,
            "prod_assentamento_md": 80.0,
            "eficiencia_campo": 0.85,
            "data_inicio_obra": "2025-03-01",
            "data_fim_contratual": "2026-06-30",
            "custo_escavacao_m3": 50.0,
            "custo_reaterro_m3": 35.0,
            "custo_asfalto_m2": 85.0,
            "custo_pv_un": 3000.0,
            "custo_tubo_200_m": 1888.49,
            "largura_minima_m": 0.80,
            "lastro_areia_m": 0.10,
            "envoltorio_areia_m": 0.30,
            "fator_empolamento": 1.30,
        }

    # ─── Layout principal ─────────────────────────────────────────────────
    def _criar_ui(self):
        # Cabeçalho
        self._criar_cabecalho()
        # Notebook com abas
        self._criar_notebook()
        # Rodapé com status
        self._criar_rodape()

    def _criar_cabecalho(self):
        frame_cab = tk.Frame(self, bg=AZUL, pady=8)
        frame_cab.pack(fill="x")

        tk.Label(frame_cab, text="⚙  PLATAFORMA SABESP v5",
                 font=("Calibri", 18, "bold"), bg=AZUL, fg=BRANCO
                 ).pack(side="left", padx=20)
        tk.Label(frame_cab, text="Sistema Integrado de Planejamento de Obra",
                 font=("Calibri", 11), bg=AZUL, fg=AZUL_LT
                 ).pack(side="left", padx=4)

        # Botões principais no cabeçalho
        btn_frame = tk.Frame(frame_cab, bg=AZUL)
        btn_frame.pack(side="right", padx=16)

        self.btn_executar = tk.Button(
            btn_frame, text="▶  EXECUTAR SISTEMA",
            font=("Calibri", 12, "bold"), bg=VERDE, fg=BRANCO,
            relief="flat", padx=18, pady=6, cursor="hand2",
            command=self._executar_sistema
        )
        self.btn_executar.pack(side="left", padx=4)

        tk.Button(
            btn_frame, text="⏹  PARAR",
            font=("Calibri", 11), bg=VERMELHO, fg=BRANCO,
            relief="flat", padx=12, pady=6, cursor="hand2",
            command=self._parar_sistema
        ).pack(side="left", padx=4)

        tk.Button(
            btn_frame, text="🔧  AUTOCORRIGIR",
            font=("Calibri", 11), bg=AMARELO, fg=AZUL,
            relief="flat", padx=12, pady=6, cursor="hand2",
            command=self._abrir_painel_correcao
        ).pack(side="left", padx=4)

    def _criar_notebook(self):
        style = ttk.Style()
        style.theme_use("default")
        style.configure("TNotebook", background=CINZA, borderwidth=0)
        style.configure("TNotebook.Tab", background=AZUL_LT, foreground=AZUL,
                        font=("Calibri", 10, "bold"), padding=[12, 5])
        style.map("TNotebook.Tab",
                  background=[("selected", AZUL_MED)],
                  foreground=[("selected", BRANCO)])

        self.nb = ttk.Notebook(self)
        self.nb.pack(fill="both", expand=True, padx=0, pady=0)

        # Aba 1: Configurações
        self.aba_config = tk.Frame(self.nb, bg=CINZA)
        self.nb.add(self.aba_config, text="⚙  CONFIGURAÇÕES")
        self._criar_aba_configuracoes()

        # Aba 2: Execução / Log
        self.aba_exec = tk.Frame(self.nb, bg=CINZA)
        self.nb.add(self.aba_exec, text="▶  EXECUÇÃO / LOG")
        self._criar_aba_execucao()

        # Aba 3: Diagnóstico e Correção
        self.aba_diag = tk.Frame(self.nb, bg=CINZA)
        self.nb.add(self.aba_diag, text="🔧  DIAGNÓSTICO E CORREÇÃO")
        self._criar_aba_diagnostico()

        # Aba 4: Arquivos Gerados
        self.aba_arquivos = tk.Frame(self.nb, bg=CINZA)
        self.nb.add(self.aba_arquivos, text="📁  ARQUIVOS GERADOS")
        self._criar_aba_arquivos()

        # Aba 5: Editor de Scripts
        self.aba_editor = tk.Frame(self.nb, bg=CINZA)
        self.nb.add(self.aba_editor, text="📝  EDITOR DE SCRIPTS")
        self._criar_aba_editor()

        # Aba 6: Banco de Erros
        self.aba_erros = tk.Frame(self.nb, bg=CINZA)
        self.nb.add(self.aba_erros, text="📚  BANCO DE ERROS")
        self._criar_aba_banco_erros()

    def _criar_rodape(self):
        frame_rod = tk.Frame(self, bg=AZUL, pady=4)
        frame_rod.pack(fill="x", side="bottom")

        self.lbl_status = tk.Label(
            frame_rod, text="Inicializando...",
            font=("Calibri", 10), bg=AZUL, fg=BRANCO
        )
        self.lbl_status.pack(side="left", padx=16)

        self.lbl_progresso = tk.Label(
            frame_rod, text="",
            font=("Calibri", 10, "bold"), bg=AZUL, fg=AMARELO
        )
        self.lbl_progresso.pack(side="right", padx=16)

        self.progressbar = ttk.Progressbar(
            frame_rod, mode="indeterminate", length=200
        )
        self.progressbar.pack(side="right", padx=8)

    # ─── ABA CONFIGURAÇÕES ────────────────────────────────────────────────
    def _criar_aba_configuracoes(self):
        # Canvas com scroll
        canvas = tk.Canvas(self.aba_config, bg=CINZA, highlightthickness=0)
        scrollbar = ttk.Scrollbar(self.aba_config, orient="vertical", command=canvas.yview)
        frame_scroll = tk.Frame(canvas, bg=CINZA)

        frame_scroll.bind("<Configure>", lambda e: canvas.configure(
            scrollregion=canvas.bbox("all")))
        canvas.create_window((0, 0), window=frame_scroll, anchor="nw")
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.pack(side="left", fill="both", expand=True)
        scrollbar.pack(side="right", fill="y")

        self.config_vars = {}
        grupos = [
            ("IDENTIFICAÇÃO DO PROJETO", [
                ("Projeto", "projeto", "string"),
                ("Contrato", "contrato", "string"),
                ("Engenheiro Responsável", "engenheiro", "string"),
            ]),
            ("ARQUIVOS DE ENTRADA/SAÍDA", [
                ("Diretório de Entrada", "dir_entrada", "path"),
                ("Diretório de Saídas", "dir_saidas", "path"),
                ("Arquivo xlsx de entrada", "arquivo_entrada_xlsx", "string"),
            ]),
            ("DATAS E PRAZO", [
                ("Data de Início (AAAA-MM-DD)", "data_inicio_obra", "string"),
                ("Data Fim Contratual (AAAA-MM-DD)", "data_fim_contratual", "string"),
            ]),
            ("PRODUTIVIDADES", [
                ("N° equipes assentamento", "n_equipes_assentamento", "int"),
                ("Prod. assentamento (m/dia)", "prod_assentamento_md", "float"),
                ("Eficiência de campo (0-1)", "eficiencia_campo", "float"),
            ]),
            ("CUSTOS UNITÁRIOS (R$)", [
                ("BDI (%)", "bdi_percentual", "float"),
                ("Escavação (R$/m³)", "custo_escavacao_m3", "float"),
                ("Reaterro (R$/m³)", "custo_reaterro_m3", "float"),
                ("Asfalto (R$/m²)", "custo_asfalto_m2", "float"),
                ("Poço de Visita (R$/un)", "custo_pv_un", "float"),
                ("Tubo DN200 (R$/m)", "custo_tubo_200_m", "float"),
            ]),
            ("PARÂMETROS DE VALA (ABNT)", [
                ("Largura mínima (m)", "largura_minima_m", "float"),
                ("Lastro de areia (m)", "lastro_areia_m", "float"),
                ("Envoltório de areia (m)", "envoltorio_areia_m", "float"),
                ("Fator de empolamento", "fator_empolamento", "float"),
            ]),
        ]

        for grupo, params in grupos:
            # Frame do grupo
            fg = tk.LabelFrame(frame_scroll, text=f"  {grupo}",
                               font=("Calibri", 10, "bold"),
                               bg=CINZA, fg=AZUL, padx=12, pady=8,
                               relief="groove", bd=2)
            fg.pack(fill="x", padx=16, pady=8)

            for label, chave, tipo in params:
                row_f = tk.Frame(fg, bg=CINZA)
                row_f.pack(fill="x", pady=2)

                tk.Label(row_f, text=label, width=32, anchor="w",
                         font=("Calibri", 10), bg=CINZA, fg=CINZA_ESC
                         ).pack(side="left")

                var = tk.StringVar(value=str(self.config_atual.get(chave, "")))
                self.config_vars[chave] = (var, tipo)

                if tipo == "path":
                    entry_f = tk.Frame(row_f, bg=CINZA)
                    entry_f.pack(side="left", fill="x", expand=True)
                    entry = tk.Entry(entry_f, textvariable=var, width=40,
                                     font=("Calibri", 10), bg=AMARELO+"33",
                                     relief="flat", bd=1,
                                     highlightbackground=AZUL_MED, highlightthickness=1)
                    entry.pack(side="left", fill="x", expand=True)
                    tk.Button(entry_f, text="📂",
                              command=lambda c=chave: self._browse_dir(c),
                              bg=AZUL_MED, fg=BRANCO, relief="flat",
                              font=("Calibri", 10), cursor="hand2"
                              ).pack(side="left", padx=2)
                else:
                    entry = tk.Entry(row_f, textvariable=var, width=40,
                                     font=("Calibri", 10),
                                     bg="#FFFDE7" if tipo == "float" else BRANCO,
                                     relief="flat", bd=1,
                                     highlightbackground=AZUL_MED, highlightthickness=1)
                    entry.pack(side="left", fill="x", expand=True)

        # Botões
        btn_f = tk.Frame(frame_scroll, bg=CINZA)
        btn_f.pack(fill="x", padx=16, pady=12)

        tk.Button(btn_f, text="💾  Salvar Configuração",
                  command=self._salvar_config,
                  font=("Calibri", 11, "bold"), bg=AZUL_MED, fg=BRANCO,
                  relief="flat", padx=16, pady=6, cursor="hand2"
                  ).pack(side="left", padx=4)

        tk.Button(btn_f, text="🔄  Restaurar Padrão",
                  command=self._restaurar_config,
                  font=("Calibri", 11), bg=CINZA_ESC, fg=BRANCO,
                  relief="flat", padx=16, pady=6, cursor="hand2"
                  ).pack(side="left", padx=4)

        tk.Button(btn_f, text="📤  Exportar JSON",
                  command=self._exportar_config_json,
                  font=("Calibri", 11), bg=VERDE, fg=BRANCO,
                  relief="flat", padx=16, pady=6, cursor="hand2"
                  ).pack(side="left", padx=4)

    def _browse_dir(self, chave):
        d = filedialog.askdirectory()
        if d:
            self.config_vars[chave][0].set(d)

    def _salvar_config(self):
        for chave, (var, tipo) in self.config_vars.items():
            val = var.get()
            try:
                if tipo == "int":   self.config_atual[chave] = int(val)
                elif tipo == "float": self.config_atual[chave] = float(val)
                else:               self.config_atual[chave] = val
            except: pass
        self._atualizar_status("✓ Configuração salva.")
        messagebox.showinfo("Configuração", "Configuração salva com sucesso!")

    def _restaurar_config(self):
        self.config_atual = self._carregar_config_padrao()
        for chave, (var, tipo) in self.config_vars.items():
            var.set(str(self.config_atual.get(chave, "")))
        self._atualizar_status("Configuração restaurada para padrão.")

    def _exportar_config_json(self):
        p = filedialog.asksaveasfilename(defaultextension=".json",
                                          filetypes=[("JSON", "*.json")],
                                          initialfile="config_sabesp_v5.json")
        if p:
            self._salvar_config()
            with open(p, "w", encoding="utf-8") as f:
                json.dump(self.config_atual, f, ensure_ascii=False, indent=2, default=str)
            self._atualizar_status(f"✓ Config exportada: {p}")

    # ─── ABA EXECUÇÃO ─────────────────────────────────────────────────────
    def _criar_aba_execucao(self):
        # Painel de controle
        ctrl = tk.Frame(self.aba_exec, bg=AZUL_LT, padx=12, pady=8)
        ctrl.pack(fill="x")

        tk.Label(ctrl, text="CONTROLE DE EXECUÇÃO",
                 font=("Calibri", 11, "bold"), bg=AZUL_LT, fg=AZUL
                 ).pack(side="left")

        self.btn_exec2 = tk.Button(
            ctrl, text="▶  EXECUTAR",
            font=("Calibri", 11, "bold"), bg=VERDE, fg=BRANCO,
            relief="flat", padx=14, pady=4, cursor="hand2",
            command=self._executar_sistema
        )
        self.btn_exec2.pack(side="right", padx=4)

        tk.Button(ctrl, text="🗑  Limpar Log",
                  font=("Calibri", 10), bg=CINZA_ESC, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=self._limpar_log
                  ).pack(side="right", padx=4)

        tk.Button(ctrl, text="💾  Salvar Log",
                  font=("Calibri", 10), bg=AZUL_MED, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=self._salvar_log
                  ).pack(side="right", padx=4)

        tk.Button(ctrl, text="🔍  Detectar Erros",
                  font=("Calibri", 10), bg=LARANJA, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=self._detectar_e_mostrar_erros
                  ).pack(side="right", padx=4)

        # Área de log
        log_frame = tk.Frame(self.aba_exec, bg=CINZA)
        log_frame.pack(fill="both", expand=True, padx=8, pady=8)

        self.log_text = scrolledtext.ScrolledText(
            log_frame, wrap=tk.WORD, state="disabled",
            font=("Courier New", 9), bg="#0D1B2A", fg="#A8D8EA",
            insertbackground=BRANCO, relief="flat",
            selectbackground=AZUL_MED
        )
        self.log_text.pack(fill="both", expand=True)

        # Tags de cor
        self.log_text.tag_configure("INFO",  foreground="#A8D8EA")
        self.log_text.tag_configure("WARN",  foreground="#F9A825", font=("Courier New", 9, "bold"))
        self.log_text.tag_configure("ERROR", foreground="#FF6B6B", font=("Courier New", 9, "bold"))
        self.log_text.tag_configure("STEP",  foreground="#70D7B4", font=("Courier New", 10, "bold"))
        self.log_text.tag_configure("OK",    foreground="#A5D6A7")
        self.log_text.tag_configure("DATA",  foreground="#FFF176")

    def _limpar_log(self):
        self.log_text.configure(state="normal")
        self.log_text.delete("1.0", tk.END)
        self.log_text.configure(state="disabled")

    def _salvar_log(self):
        p = filedialog.asksaveasfilename(
            defaultextension=".log",
            filetypes=[("Log", "*.log"), ("Texto", "*.txt")],
            initialfile=f"sabesp_log_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.log"
        )
        if p:
            with open(p, "w", encoding="utf-8") as f:
                f.write(self.log_text.get("1.0", tk.END))
            self._atualizar_status(f"✓ Log salvo: {p}")

    def _adicionar_log(self, texto, tag="INFO"):
        def _add():
            self.log_text.configure(state="normal")
            self.log_text.insert(tk.END, texto + "\n", tag)
            self.log_text.see(tk.END)
            self.log_text.configure(state="disabled")
        self.after(0, _add)

    # ─── EXECUÇÃO ─────────────────────────────────────────────────────────
    def _executar_sistema(self):
        if self.processo_rodando:
            messagebox.showwarning("Aviso", "Sistema já está em execução!")
            return
        self._salvar_config()
        self.nb.select(1)  # Ir para aba execução
        self.processo_rodando = True
        self.btn_executar.configure(state="disabled", bg=CINZA_ESC)
        self.btn_exec2.configure(state="disabled", bg=CINZA_ESC)
        self.progressbar.start(12)
        self._atualizar_status("⏳ Executando sistema...")
        self._adicionar_log("═" * 70, "STEP")
        self._adicionar_log(f"  INICIANDO SISTEMA SABESP v5 — {datetime.datetime.now().strftime('%d/%m/%Y %H:%M:%S')}", "STEP")
        self._adicionar_log("═" * 70, "STEP")

        threading.Thread(target=self._thread_execucao, daemon=True).start()

    def _thread_execucao(self):
        try:
            # Importar e executar o sistema
            spec = importlib.util.spec_from_file_location(
                "sistema_sabesp_v5",
                os.path.join(os.path.dirname(os.path.abspath(__file__)), "sistema_sabesp_v5.py")
            )
            if spec is None:
                raise FileNotFoundError("sistema_sabesp_v5.py não encontrado!")

            mod = importlib.util.module_from_spec(spec)

            # Redirecionar logging para a GUI
            import logging
            class GUIHandler(logging.Handler):
                def __init__(self, app):
                    super().__init__()
                    self.app = app
                def emit(self, record):
                    msg = self.format(record)
                    tag = "WARN" if record.levelno >= logging.WARNING else \
                          "ERROR" if record.levelno >= logging.ERROR else "INFO"
                    if "PASSO" in msg or "═" in msg: tag = "STEP"
                    if "OK" in msg or "salvo" in msg.lower(): tag = "OK"
                    if any(x in msg for x in ["R$", "m³", "m²", "dias", "trechos"]): tag = "DATA"
                    self.app._adicionar_log(msg, tag)

            spec.loader.exec_module(mod)
            mod.CONFIG.update(self.config_atual)

            # Patch logger para GUI
            logger_sys = logging.getLogger("SABESP_V5")
            logger_sys.handlers = []
            logger_sys.addHandler(GUIHandler(self))

            resultado = mod.main(mod.CONFIG)

            self.arquivos_gerados = [
                resultado.get("path_xlsx", ""),
                resultado.get("path_cron", ""),
                resultado.get("log", ""),
            ]

            resumo = resultado.get("resumo", {})
            self._adicionar_log("\n" + "═"*70, "STEP")
            self._adicionar_log("  ✓  SISTEMA CONCLUÍDO COM SUCESSO!", "OK")
            self._adicionar_log("═"*70, "STEP")
            for k, v in resumo.items():
                self._adicionar_log(f"  {k:<40} {v}", "DATA")

            self.after(0, lambda: self._pos_execucao(True, resumo))

        except Exception as e:
            import traceback
            tb = traceback.format_exc()
            self._adicionar_log(f"\n✗ ERRO CRÍTICO: {e}", "ERROR")
            self._adicionar_log(tb, "ERROR")
            erros = detectar_erros(str(e) + "\n" + tb)
            self.after(0, lambda: self._pos_execucao(False, {}, erros, str(e)))

    def _pos_execucao(self, sucesso, resumo, erros=None, msg_erro=""):
        self.processo_rodando = False
        self.progressbar.stop()
        self.btn_executar.configure(state="normal", bg=VERDE)
        self.btn_exec2.configure(state="normal", bg=VERDE)

        if sucesso:
            self._atualizar_status(f"✓ Concluído às {datetime.datetime.now().strftime('%H:%M:%S')}")
            self._atualizar_lista_arquivos()
            messagebox.showinfo("✓ Sucesso",
                f"Sistema executado com sucesso!\n\n"
                f"Trechos: {resumo.get('Trechos processados','')}\n"
                f"Extensão: {resumo.get('Extensão total (m)','')}\n"
                f"Orçamento: {resumo.get('Orçamento total c/ BDI (R$)','')}\n"
                f"Status: {resumo.get('Status prazo','')}\n\n"
                f"Arquivos gerados na aba 📁 ARQUIVOS GERADOS"
            )
        else:
            self._atualizar_status(f"✗ ERRO: {msg_erro[:80]}")
            if erros:
                self.after(100, lambda: self._mostrar_erros_detectados(erros))

    def _parar_sistema(self):
        self.processo_rodando = False
        self.progressbar.stop()
        self.btn_executar.configure(state="normal", bg=VERDE)
        self._atualizar_status("⏹ Execução interrompida pelo usuário.")
        self._adicionar_log("⏹ Execução interrompida pelo usuário.", "WARN")

    # ─── ABA DIAGNÓSTICO ──────────────────────────────────────────────────
    def _criar_aba_diagnostico(self):
        # Toolbar
        tb = tk.Frame(self.aba_diag, bg=AZUL_LT, padx=12, pady=8)
        tb.pack(fill="x")

        tk.Label(tb, text="DIAGNÓSTICO E AUTOCORREÇÃO DE ERROS",
                 font=("Calibri", 11, "bold"), bg=AZUL_LT, fg=AZUL
                 ).pack(side="left")

        tk.Button(tb, text="🔍  Analisar Log Atual",
                  font=("Calibri", 10), bg=AZUL_MED, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=self._detectar_e_mostrar_erros
                  ).pack(side="right", padx=4)

        tk.Button(tb, text="📂  Analisar Arquivo...",
                  font=("Calibri", 10), bg=AZUL_MED, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=self._analisar_arquivo_externo
                  ).pack(side="right", padx=4)

        tk.Button(tb, text="🔧  Corrigir TUDO Automaticamente",
                  font=("Calibri", 10, "bold"), bg=LARANJA, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=self._corrigir_todos_scripts
                  ).pack(side="right", padx=4)

        # Painel dividido
        paned = ttk.PanedWindow(self.aba_diag, orient="horizontal")
        paned.pack(fill="both", expand=True, padx=8, pady=8)

        # Lista de erros
        frame_lista = tk.Frame(paned, bg=CINZA)
        paned.add(frame_lista, weight=1)

        tk.Label(frame_lista, text="Erros Detectados",
                 font=("Calibri", 10, "bold"), bg=CINZA, fg=AZUL
                 ).pack(anchor="w", padx=4, pady=2)

        self.tree_erros = ttk.Treeview(
            frame_lista,
            columns=("id", "tipo", "desc", "auto"),
            show="headings", height=20,
            selectmode="browse"
        )
        self.tree_erros.heading("id", text="ID")
        self.tree_erros.heading("tipo", text="Tipo")
        self.tree_erros.heading("desc", text="Descrição")
        self.tree_erros.heading("auto", text="Auto?")
        self.tree_erros.column("id", width=70)
        self.tree_erros.column("tipo", width=60)
        self.tree_erros.column("desc", width=280)
        self.tree_erros.column("auto", width=50)
        self.tree_erros.pack(fill="both", expand=True, padx=4)

        self.tree_erros.tag_configure("auto_sim", background="#E8F5E9")
        self.tree_erros.tag_configure("auto_nao", background="#FFEBEE")

        self.tree_erros.bind("<<TreeviewSelect>>", self._ao_selecionar_erro)

        # Detalhes do erro
        frame_det = tk.Frame(paned, bg=CINZA)
        paned.add(frame_det, weight=2)

        tk.Label(frame_det, text="Detalhes e Solução",
                 font=("Calibri", 10, "bold"), bg=CINZA, fg=AZUL
                 ).pack(anchor="w", padx=4, pady=2)

        self.txt_detalhe = scrolledtext.ScrolledText(
            frame_det, wrap=tk.WORD,
            font=("Calibri", 10), bg=BRANCO, relief="flat",
            height=12, state="disabled"
        )
        self.txt_detalhe.pack(fill="both", expand=True, padx=4)

        # Botões de ação
        btn_f = tk.Frame(frame_det, bg=CINZA)
        btn_f.pack(fill="x", padx=4, pady=4)

        self.btn_corrigir = tk.Button(
            btn_f, text="🔧  Aplicar Correção Automática",
            font=("Calibri", 11, "bold"), bg=VERDE, fg=BRANCO,
            relief="flat", padx=14, pady=6, cursor="hand2",
            command=self._corrigir_erro_selecionado,
            state="disabled"
        )
        self.btn_corrigir.pack(side="left", padx=4)

        tk.Button(
            btn_f, text="📋  Copiar Solução",
            font=("Calibri", 10), bg=AZUL_MED, fg=BRANCO,
            relief="flat", padx=10, pady=6, cursor="hand2",
            command=self._copiar_solucao
        ).pack(side="left", padx=4)

        tk.Button(
            btn_f, text="📖  Ver Documentação",
            font=("Calibri", 10), bg=CINZA_ESC, fg=BRANCO,
            relief="flat", padx=10, pady=6, cursor="hand2",
            command=self._ver_documentacao
        ).pack(side="left", padx=4)

        # Painel de texto para input de log manual
        tk.Label(frame_det, text="Cole um trecho de log/erro aqui para diagnosticar:",
                 font=("Calibri", 9), bg=CINZA, fg=CINZA_ESC
                 ).pack(anchor="w", padx=4, pady=2)

        self.txt_log_manual = scrolledtext.ScrolledText(
            frame_det, wrap=tk.WORD,
            font=("Courier New", 9), bg="#1A1A2E", fg="#E0E0E0",
            relief="flat", height=6,
        )
        self.txt_log_manual.pack(fill="both", padx=4, pady=2)

        tk.Button(
            frame_det, text="🔍  Diagnosticar este texto",
            font=("Calibri", 10), bg=LARANJA, fg=BRANCO,
            relief="flat", padx=10, pady=4, cursor="hand2",
            command=self._diagnosticar_texto_manual
        ).pack(anchor="w", padx=4, pady=2)

        self._erro_selecionado = None

    def _detectar_e_mostrar_erros(self):
        texto_log = self.log_text.get("1.0", tk.END)
        erros = detectar_erros(texto_log)
        self._mostrar_erros_detectados(erros)
        if not erros:
            self._atualizar_status("✓ Nenhum erro conhecido detectado no log.")
        else:
            self.nb.select(2)  # Ir para aba diagnóstico

    def _mostrar_erros_detectados(self, erros):
        self.tree_erros.delete(*self.tree_erros.get_children())
        for e in erros:
            tag = "auto_sim" if e.get("correcao_auto") else "auto_nao"
            auto = "✓ Sim" if e.get("correcao_auto") else "✗ Não"
            self.tree_erros.insert("", "end",
                values=(e["id"], e["tipo"], e["descricao"][:55], auto),
                iid=e["id"], tags=(tag,))

        if erros:
            self._atualizar_status(f"⚠ {len(erros)} tipo(s) de erro detectados. Clique para ver detalhes.")
        self.nb.select(2)

    def _ao_selecionar_erro(self, event):
        sel = self.tree_erros.selection()
        if not sel: return
        erro_id = sel[0]
        erro = next((e for e in ERROS_CONHECIDOS if e["id"] == erro_id), None)
        if not erro: return
        self._erro_selecionado = erro

        txt = (
            f"ID:          {erro['id']}\n"
            f"Tipo:        {erro['tipo'].upper()}\n"
            f"Descrição:   {erro['descricao']}\n\n"
            f"CAUSA:\n  {erro['causa']}\n\n"
            f"SOLUÇÃO:\n  {erro['solucao']}\n\n"
            f"Regex:       {erro['regex']}\n"
            f"Correção automática disponível: {'✓ SIM' if erro.get('correcao_auto') else '✗ NÃO'}\n"
        )
        self.txt_detalhe.configure(state="normal")
        self.txt_detalhe.delete("1.0", tk.END)
        self.txt_detalhe.insert("1.0", txt)
        self.txt_detalhe.configure(state="disabled")

        if erro.get("correcao_auto"):
            self.btn_corrigir.configure(state="normal", bg=VERDE)
        else:
            self.btn_corrigir.configure(state="disabled", bg=CINZA_ESC)

    def _corrigir_erro_selecionado(self):
        if not self._erro_selecionado: return
        e = self._erro_selecionado
        # Selecionar arquivo para corrigir
        ext_map = {"lisp": [("LISP", "*.lsp")], "gms": [("GMS", "*.gms")],
                   "python": [("Python", "*.py")], "excel": [("Excel", "*.xlsx")]}
        ftypes = ext_map.get(e["tipo"], [("Todos", "*.*")])
        caminho = filedialog.askopenfilename(
            title=f"Selecionar arquivo para corrigir [{e['id']}]",
            filetypes=ftypes
        )
        if not caminho: return

        ok, msg = aplicar_correcoes_arquivo(caminho, [e])
        if ok:
            messagebox.showinfo("✓ Correção Aplicada",
                f"Correção [{e['id']}] aplicada com sucesso!\n\n{msg}\n\nBackup: {caminho}.bak")
            self._adicionar_log(f"[{e['id']}] CORREÇÃO AUTOMÁTICA: {msg}", "OK")
        else:
            messagebox.showwarning("Correção", f"Nenhuma alteração necessária:\n{msg}")

    def _corrigir_todos_scripts(self):
        """Corrige todos os scripts gerados automaticamente."""
        dir_saidas = self.config_atual.get("dir_saidas", "/mnt/user-data/outputs")
        scripts = []
        for ext in ["*.lsp", "*.gms"]:
            import glob
            scripts.extend(glob.glob(os.path.join(dir_saidas, ext)))

        if not scripts:
            messagebox.showinfo("Scripts", "Nenhum script .lsp ou .gms encontrado na pasta de saídas.")
            return

        total_correcoes = 0
        log_correcoes = []
        for script in scripts:
            with open(script, "r", encoding="utf-8", errors="ignore") as f:
                conteudo = f.read()
            erros = detectar_erros(conteudo)
            if erros:
                ok, msg = aplicar_correcoes_arquivo(script, erros)
                if ok:
                    total_correcoes += 1
                    log_correcoes.append(f"✓ {os.path.basename(script)}: {msg}")

        if total_correcoes > 0:
            resumo = "\n".join(log_correcoes)
            messagebox.showinfo("✓ Correção em Lote",
                f"{total_correcoes} arquivo(s) corrigido(s):\n\n{resumo}")
            for linha in log_correcoes:
                self._adicionar_log(linha, "OK")
        else:
            messagebox.showinfo("Scripts", "Todos os scripts já estão corretos!")

    def _analisar_arquivo_externo(self):
        p = filedialog.askopenfilename(
            filetypes=[("Todos", "*.*"), ("Log", "*.log"), ("LISP", "*.lsp"), ("GMS", "*.gms")]
        )
        if not p: return
        with open(p, "r", encoding="utf-8", errors="ignore") as f:
            conteudo = f.read()
        erros = detectar_erros(conteudo)
        self._mostrar_erros_detectados(erros)
        self._atualizar_status(f"Analisado: {os.path.basename(p)} — {len(erros)} tipo(s) de erro")

    def _diagnosticar_texto_manual(self):
        texto = self.txt_log_manual.get("1.0", tk.END)
        erros = detectar_erros(texto)
        self._mostrar_erros_detectados(erros)
        if not erros:
            messagebox.showinfo("Diagnóstico", "Nenhum erro conhecido encontrado neste texto.")

    def _copiar_solucao(self):
        if self._erro_selecionado:
            self.clipboard_clear()
            self.clipboard_append(self._erro_selecionado.get("solucao", ""))
            self._atualizar_status("✓ Solução copiada para a área de transferência.")

    def _ver_documentacao(self):
        if not self._erro_selecionado: return
        e = self._erro_selecionado
        doc_win = tk.Toplevel(self)
        doc_win.title(f"Documentação — Erro {e['id']}")
        doc_win.geometry("600x400")
        doc_win.configure(bg=CINZA)
        tk.Label(doc_win, text=f"Erro {e['id']} — {e['descricao']}",
                 font=("Calibri", 12, "bold"), bg=AZUL, fg=BRANCO,
                 padx=16, pady=8).pack(fill="x")
        txt = scrolledtext.ScrolledText(doc_win, wrap=tk.WORD, font=("Calibri", 10))
        txt.pack(fill="both", expand=True, padx=12, pady=12)
        docs = {
            "LISP-1": "DOCUMENTAÇÃO AutoLISP — Namespace em defun\n\n"
                      "AutoLISP não suporta ':' no nome de funções definidas com defun.\n"
                      "Pacotes de terceiros como ProSaneamento usam PS:ATR, PS:EXTRAI, etc.\n\n"
                      "SOLUÇÃO: Renomear todas as funções removendo o namespace:\n"
                      "  PS:ATR  →  psa_atr\n  PS:EXTRAI  →  psa_extrai\n\n"
                      "PREVENÇÃO: Ao criar funções LISP, sempre usar letras e underscores.",
            "LISP-2": "DOCUMENTAÇÃO AutoLISP — bad argument type: consp\n\n"
                      "Quando (ssget) não encontra entidades, retorna nil.\n"
                      "Tentar (car pts) em nil causa o erro 'bad argument type: consp'.\n\n"
                      "SOLUÇÃO: Sempre verificar antes de acessar:\n"
                      "  (if (and pts (listp pts)) (car pts) nil)\n\n"
                      "PREVENÇÃO: Use (if (listp x)) antes de (car)(cdr)(mapcar) etc.",
            "GM-1":   "DOCUMENTAÇÃO Global Mapper — DATUM inválido\n\n"
                      "Global Mapper v25+ mudou a sintaxe de projeção.\n"
                      "DEFINE_PROJ com DATUM= não é mais suportado.\n\n"
                      "SOLUÇÃO: Use SET_PROJ com código EPSG:\n"
                      "  SET_PROJ EPSG:31983  (UTM Zona 23S / SIRGAS 2000)\n"
                      "  SET_PROJ EPSG:31984  (UTM Zona 24S / SIRGAS 2000)\n\n"
                      "Código EPSG do Brasil: https://spatialreference.org",
        }
        txt.insert("1.0", docs.get(e["id"], f"Documentação para {e['id']} em desenvolvimento.\n\nConsulte o suporte técnico."))
        txt.configure(state="disabled")

    # ─── ABA ARQUIVOS GERADOS ─────────────────────────────────────────────
    def _criar_aba_arquivos(self):
        tb = tk.Frame(self.aba_arquivos, bg=AZUL_LT, padx=12, pady=8)
        tb.pack(fill="x")
        tk.Label(tb, text="ARQUIVOS GERADOS",
                 font=("Calibri", 11, "bold"), bg=AZUL_LT, fg=AZUL
                 ).pack(side="left")

        tk.Button(tb, text="🔄  Atualizar",
                  font=("Calibri", 10), bg=AZUL_MED, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=self._atualizar_lista_arquivos
                  ).pack(side="right", padx=4)

        tk.Button(tb, text="📂  Abrir Pasta",
                  font=("Calibri", 10), bg=VERDE, fg=BRANCO,
                  relief="flat", padx=10, pady=4, cursor="hand2",
                  command=lambda: os.startfile(self.config_atual.get("dir_saidas", ".")) if sys.platform == "win32" else subprocess.run(["xdg-open", self.config_atual.get("dir_saidas", ".")])
                  ).pack(side="right", padx=4)

        self.tree_arqs = ttk.Treeview(
            self.aba_arquivos,
            columns=("nome", "tamanho", "data", "tipo"),
            show="headings"
        )
        self.tree_arqs.heading("nome", text="Arquivo")
        self.tree_arqs.heading("tamanho", text="Tamanho")
        self.tree_arqs.heading("data", text="Data/Hora")
        self.tree_arqs.heading("tipo", text="Tipo")
        self.tree_arqs.column("nome", width=400)
        self.tree_arqs.column("tamanho", width=100)
        self.tree_arqs.column("data", width=140)
        self.tree_arqs.column("tipo", width=80)
        self.tree_arqs.pack(fill="both", expand=True, padx=8, pady=8)

        self.tree_arqs.tag_configure("xlsx", background="#E8F5E9")
        self.tree_arqs.tag_configure("log",  background="#FFF3E0")
        self.tree_arqs.tag_configure("lsp",  background="#E3F2FD")
        self.tree_arqs.tag_configure("gms",  background="#F3E5F5")
        self.tree_arqs.tag_configure("csv",  background="#FAFAFA")

        self._atualizar_lista_arquivos()

    def _atualizar_lista_arquivos(self):
        self.tree_arqs.delete(*self.tree_arqs.get_children())
        dir_out = self.config_atual.get("dir_saidas", "/mnt/user-data/outputs")
        if not os.path.exists(dir_out): return

        ext_tipo = {".xlsx": "Excel", ".log": "Log", ".lsp": "AutoLISP",
                    ".gms": "Global Mapper", ".csv": "CSV", ".shp": "Shapefile",
                    ".json": "JSON", ".py": "Python"}

        try:
            arquivos = sorted(
                [f for f in os.listdir(dir_out) if os.path.isfile(os.path.join(dir_out, f))],
                key=lambda x: os.path.getmtime(os.path.join(dir_out, x)),
                reverse=True
            )
            for arq in arquivos:
                caminho = os.path.join(dir_out, arq)
                try:
                    stat = os.stat(caminho)
                    tam = f"{stat.st_size/1024:.1f} KB" if stat.st_size < 1e6 else f"{stat.st_size/1e6:.1f} MB"
                    data = datetime.datetime.fromtimestamp(stat.st_mtime).strftime("%d/%m/%Y %H:%M")
                    ext = Path(arq).suffix.lower()
                    tipo = ext_tipo.get(ext, "Outros")
                    tag = ext.lstrip(".")
                    self.tree_arqs.insert("", "end",
                        values=(arq, tam, data, tipo),
                        iid=caminho, tags=(tag,))
                except: pass
        except: pass

    # ─── ABA EDITOR DE SCRIPTS ────────────────────────────────────────────
    def _criar_aba_editor(self):
        # Toolbar
        tb = tk.Frame(self.aba_editor, bg=AZUL_LT, padx=12, pady=8)
        tb.pack(fill="x")
        tk.Label(tb, text="EDITOR DE SCRIPTS (LISP / GMS / Python)",
                 font=("Calibri", 11, "bold"), bg=AZUL_LT, fg=AZUL
                 ).pack(side="left")

        for txt, fn in [("📂 Abrir", self._editor_abrir),
                        ("💾 Salvar", self._editor_salvar),
                        ("🔍 Analisar", self._editor_analisar),
                        ("🔧 Corrigir Auto", self._editor_corrigir)]:
            tk.Button(tb, text=txt, font=("Calibri", 10), bg=AZUL_MED, fg=BRANCO,
                      relief="flat", padx=10, pady=4, cursor="hand2",
                      command=fn).pack(side="right", padx=2)

        self.lbl_editor_arquivo = tk.Label(self.aba_editor,
            text="Nenhum arquivo aberto", font=("Calibri", 9, "italic"),
            bg=CINZA, fg=CINZA_ESC)
        self.lbl_editor_arquivo.pack(anchor="w", padx=12)

        self.editor_arquivo_atual = None
        self.txt_editor = scrolledtext.ScrolledText(
            self.aba_editor, wrap=tk.NONE,
            font=("Courier New", 10), bg="#1E2438", fg="#E8E8D3",
            insertbackground=BRANCO, relief="flat",
            selectbackground=AZUL_MED, tabs="    "
        )
        self.txt_editor.pack(fill="both", expand=True, padx=8, pady=8)

        # Syntax highlight básico para LISP
        self.txt_editor.bind("<KeyRelease>", self._highlight_editor)

    def _editor_abrir(self):
        p = filedialog.askopenfilename(
            filetypes=[("Scripts", "*.lsp *.gms *.py"), ("Todos", "*.*")]
        )
        if not p: return
        with open(p, "r", encoding="utf-8", errors="ignore") as f:
            conteudo = f.read()
        self.txt_editor.delete("1.0", tk.END)
        self.txt_editor.insert("1.0", conteudo)
        self.editor_arquivo_atual = p
        self.lbl_editor_arquivo.configure(text=f"Arquivo: {p}")
        self._highlight_editor()

    def _editor_salvar(self):
        if not self.editor_arquivo_atual:
            p = filedialog.asksaveasfilename(
                filetypes=[("LISP", "*.lsp"), ("GMS", "*.gms"), ("Python", "*.py")]
            )
            if not p: return
            self.editor_arquivo_atual = p
        conteudo = self.txt_editor.get("1.0", tk.END)
        with open(self.editor_arquivo_atual, "w", encoding="utf-8") as f:
            f.write(conteudo)
        self._atualizar_status(f"✓ Salvo: {os.path.basename(self.editor_arquivo_atual)}")

    def _editor_analisar(self):
        conteudo = self.txt_editor.get("1.0", tk.END)
        erros = detectar_erros(conteudo)
        self._mostrar_erros_detectados(erros)
        self._atualizar_status(f"Análise: {len(erros)} tipo(s) de erro encontrados")

    def _editor_corrigir(self):
        if not self.editor_arquivo_atual:
            messagebox.showwarning("Editor", "Salve o arquivo primeiro!")
            return
        self._editor_salvar()
        conteudo = self.txt_editor.get("1.0", tk.END)
        erros = detectar_erros(conteudo)
        ok, msg = aplicar_correcoes_arquivo(self.editor_arquivo_atual, erros)
        if ok:
            with open(self.editor_arquivo_atual, "r", encoding="utf-8") as f:
                novo = f.read()
            self.txt_editor.delete("1.0", tk.END)
            self.txt_editor.insert("1.0", novo)
            self._highlight_editor()
            messagebox.showinfo("✓ Corrigido", f"Correções aplicadas:\n{msg}")
        else:
            messagebox.showinfo("Editor", "Nenhuma correção necessária.")

    def _highlight_editor(self, event=None):
        """Syntax highlighting básico."""
        txt = self.txt_editor
        # Limpar tags
        for tag in ["kw_lisp", "kw_gms", "comment", "string_lit", "number"]:
            txt.tag_remove(tag, "1.0", tk.END)

        txt.tag_configure("kw_lisp",   foreground="#79B8FF")
        txt.tag_configure("kw_gms",    foreground="#85E89D")
        txt.tag_configure("comment",   foreground="#6A9955", font=("Courier New", 10, "italic"))
        txt.tag_configure("string_lit",foreground="#F97583")
        txt.tag_configure("number",    foreground="#B392F0")

        conteudo = txt.get("1.0", tk.END)
        # Keywords LISP
        for kw in ["defun","setq","if","cond","let","progn","while","foreach",
                   "lambda","append","car","cdr","cons","list","mapcar","apply",
                   "vl-load-com","entget","ssget","entmake","write-line","open","close"]:
            start = "1.0"
            while True:
                pos = txt.search(r'\b' + kw + r'\b', start, tk.END, regexp=True)
                if not pos: break
                end = f"{pos}+{len(kw)}c"
                txt.tag_add("kw_lisp", pos, end)
                start = end
        # Keywords GMS
        for kw in ["IMPORT","EXPORT","SET_PROJ","SHOW_MESSAGE","DEFINE_PROJ","END_DEFINE_PROJ"]:
            start = "1.0"
            while True:
                pos = txt.search(kw, start, tk.END)
                if not pos: break
                end = f"{pos}+{len(kw)}c"
                txt.tag_add("kw_gms", pos, end)
                start = end
        # Comentários
        for prefix in [";;", "//"]:
            start = "1.0"
            while True:
                pos = txt.search(prefix, start, tk.END)
                if not pos: break
                line_end = txt.index(f"{pos} lineend")
                txt.tag_add("comment", pos, line_end)
                start = line_end

    # ─── ABA BANCO DE ERROS ───────────────────────────────────────────────
    def _criar_aba_banco_erros(self):
        tk.Label(self.aba_erros,
                 text="  BANCO DE ERROS CONHECIDOS — Autocorreções Disponíveis",
                 font=("Calibri", 12, "bold"), bg=AZUL, fg=BRANCO,
                 pady=10).pack(fill="x")

        tree = ttk.Treeview(
            self.aba_erros,
            columns=("id", "tipo", "desc", "causa", "solucao", "auto"),
            show="headings"
        )
        for col, label, width in [
            ("id", "ID", 70), ("tipo", "Tipo", 70), ("desc", "Descrição", 200),
            ("causa", "Causa", 200), ("solucao", "Solução", 250), ("auto", "Auto?", 60)
        ]:
            tree.heading(col, text=label)
            tree.column(col, width=width)

        tree.tag_configure("auto", background="#E8F5E9")
        tree.tag_configure("manual", background="#FFEBEE")

        for e in ERROS_CONHECIDOS:
            tag = "auto" if e.get("correcao_auto") else "manual"
            auto = "✓" if e.get("correcao_auto") else "✗"
            tree.insert("", "end",
                values=(e["id"], e["tipo"], e["descricao"],
                        e["causa"][:60], e["solucao"][:60], auto),
                tags=(tag,))

        sb_y = ttk.Scrollbar(self.aba_erros, orient="vertical", command=tree.yview)
        sb_x = ttk.Scrollbar(self.aba_erros, orient="horizontal", command=tree.xview)
        tree.configure(yscrollcommand=sb_y.set, xscrollcommand=sb_x.set)
        sb_y.pack(side="right", fill="y")
        sb_x.pack(side="bottom", fill="x")
        tree.pack(fill="both", expand=True, padx=8, pady=8)

        # Legenda
        leg = tk.Frame(self.aba_erros, bg=CINZA)
        leg.pack(fill="x", padx=8)
        tk.Label(leg, text="✓ Verde = Correção automática disponível   ✗ Vermelho = Correção manual necessária",
                 font=("Calibri", 9), bg=CINZA, fg=CINZA_ESC).pack(side="left", padx=4, pady=4)

    # ─── PAINEL FLUTUANTE DE CORREÇÃO ─────────────────────────────────────
    def _abrir_painel_correcao(self):
        """Abre janela de correção rápida."""
        win = tk.Toplevel(self)
        win.title("🔧 Autocorreção de Scripts")
        win.geometry("700x500")
        win.configure(bg=CINZA)

        tk.Label(win, text="AUTOCORREÇÃO DE SCRIPTS",
                 font=("Calibri", 14, "bold"), bg=AZUL, fg=BRANCO,
                 pady=12, padx=16).pack(fill="x")

        tk.Label(win, text="Cole o conteúdo do script com erro abaixo:",
                 font=("Calibri", 10), bg=CINZA, fg=CINZA_ESC
                 ).pack(anchor="w", padx=12, pady=4)

        txt_in = scrolledtext.ScrolledText(win, wrap=tk.WORD, height=12,
                                            font=("Courier New", 9),
                                            bg="#1A1A2E", fg="#E0E0E0")
        txt_in.pack(fill="both", expand=True, padx=12, pady=4)

        lbl_resultado = tk.Label(win, text="", font=("Calibri", 10),
                                  bg=CINZA, fg=VERDE, wraplength=660)
        lbl_resultado.pack(padx=12, pady=4)

        txt_out = scrolledtext.ScrolledText(win, wrap=tk.WORD, height=6,
                                             font=("Courier New", 9),
                                             bg="#0D2B0D", fg="#A5D6A7",
                                             state="disabled")
        txt_out.pack(fill="both", padx=12, pady=4)

        def corrigir_conteudo():
            conteudo = txt_in.get("1.0", tk.END)
            erros = detectar_erros(conteudo)
            if not erros:
                lbl_resultado.configure(text="✓ Nenhum erro encontrado!", fg=VERDE)
                return
            conteudo_corr = conteudo
            aplicadas = []
            for e in erros:
                if e.get("correcao_auto") and e.get("fn_correcao"):
                    fn = FUNCOES_CORRECAO.get(e["fn_correcao"])
                    if fn:
                        novo = fn(conteudo_corr)
                        if novo != conteudo_corr:
                            conteudo_corr = novo
                            aplicadas.append(f"[{e['id']}]")
            if aplicadas:
                txt_out.configure(state="normal")
                txt_out.delete("1.0", tk.END)
                txt_out.insert("1.0", conteudo_corr)
                txt_out.configure(state="disabled")
                lbl_resultado.configure(
                    text=f"✓ {len(aplicadas)} correção(ões) aplicada(s): {', '.join(aplicadas)}\n"
                         f"Copie o conteúdo corrigido abaixo.", fg=VERDE)
            else:
                lbl_resultado.configure(
                    text=f"⚠ {len(erros)} erro(s) detectados mas sem correção automática disponível.\n"
                         f"Verifique o Banco de Erros para soluções manuais.", fg=LARANJA)

        tk.Button(win, text="🔧  CORRIGIR AUTOMATICAMENTE",
                  font=("Calibri", 11, "bold"), bg=VERDE, fg=BRANCO,
                  relief="flat", padx=20, pady=8, cursor="hand2",
                  command=corrigir_conteudo
                  ).pack(pady=8)

    # ─── Utilitários ──────────────────────────────────────────────────────
    def _atualizar_status(self, msg):
        self.lbl_status.configure(text=f"  {msg}")

    def _detectar_erros_log(self):
        texto = self.log_text.get("1.0", tk.END)
        return detectar_erros(texto)


# ─────────────────────────────────────────────────────────────────────────────
#  MAIN
# ─────────────────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    app = PlataformaSabesp()
    app.mainloop()
