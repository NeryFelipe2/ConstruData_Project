;;; ============================================================
;;; lst_materiais_obra.lsp  — v1.0
;;; Gera lista de materiais e OS diretamente no Civil 3D
;;; a partir dos dados da rede (ProSaneamento / GER_PERF)
;;;
;;; USO: APPLOAD -> lst_materiais_obra.lsp -> comando: GERA_OS
;;; ============================================================

(defun c:GERA_OS (/ ss ent ent-data n tipo
                    pv-m pv-j ext dn prof
                    arq nome-arq sep
                    n-tubos n-aneis n-degraus)

  (setq sep ";")

  (setq nome-arq
    (getfiled "Salvar Ordens de Servico e Lista de Materiais"
              "C:\\PROJETOS\\SABESP\\03_SAIDAS\\"
              "csv" 1))
  (if (not nome-arq)
    (progn (alert "Cancelado.") (exit)))

  (setq arq (open nome-arq "w"))

  ;; Cabecalho
  (write-line
    (strcat
      "OS" sep "Montante" sep "Jusante" sep
      "DN_mm" sep "Extensao_m" sep "Prof_M" sep
      "Tubo_PVC_m" sep "Anel_borracha_un" sep
      "Anel_conc_un" sep "Laje_fundo_un" sep
      "Tampa_FF_un" sep "Degrau_un" sep
      "Obs")
    arq)

  (prompt "\nSelecione os trechos para gerar OS: ")
  (setq ss (ssget))
  (if (not ss) (setq ss (ssget "X" (list (cons 0 "INSERT")))))
  (if (not ss) (progn (close arq) (alert "Sem entidades.") (exit)))

  (setq n 0 os-num 1)
  (repeat (sslength ss)
    (setq ent  (ssname ss n)
          ent-data (entget ent)
          tipo (cdr (assoc 0 ent-data)))

    (if (= tipo "INSERT")
      (progn
        (setq pv-m  (or (ps:attr ent "MONTANTE") "PV_?"))
        (setq pv-j  (or (ps:attr ent "JUSANTE")  "PV_?"))
        (setq ext   (atof (or (ps:attr ent "EXTENSAO") "0")))
        (setq dn    (atoi (or (ps:attr ent "DIAMETRO") "200")))
        (setq prof  (atof (or (ps:attr ent "PROFM")    "1.0")))

        ;; Quantitativos basicos
        (setq n-tubos  (rtos ext 2 2))
        (setq n-anel-b (rtos (* ext 0.5) 2 1))  ; 1 anel / 2m
        (setq n-aneis  (itoa (max 1 (fix (/ prof 0.5)))))
        (setq n-degraus(itoa (max 2 (fix (/ (- prof 0.3) 0.35)))))

        (write-line
          (strcat
            (strcat "OS-" (ps:zfill os-num 4)) sep
            pv-m sep pv-j sep
            (itoa dn) sep n-tubos sep (rtos prof 2 3) sep
            n-tubos sep n-anel-b sep
            n-aneis sep "1" sep "1" sep n-degraus sep
            "Conferir cotas no perfil")
          arq)

        (setq os-num (1+ os-num))
      )
    )
    (setq n (1+ n))
  )

  (close arq)
  (prompt (strcat "\n[OK] " (itoa (1- os-num)) " OS geradas -> " nome-arq "\n"))
  (alert (strcat (itoa (1- os-num)) " OS geradas!\n" nome-arq))
  (princ)
)

(defun ps:zfill (num digits / s)
  "Zero-padding em numero inteiro"
  (setq s (itoa num))
  (while (< (strlen s) digits) (setq s (strcat "0" s)))
  s)

;;; Reusar funcoes de extrair_prosaneamento.lsp (carregue antes)
(if (not (fboundp 'ps:attr))
  (defun ps:attr (b t / e d r)
    (setq r nil e (entnext b))
    (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
      (setq d (entget e))
      (if (and (= (cdr (assoc 0 d)) "ATTRIB")
               (= (strcase (cdr (assoc 2 d))) (strcase t)))
        (progn (setq r (cdr (assoc 1 d))) (setq e nil))
        (setq e (entnext e)))) r))

(prompt "\n[OK] lst_materiais_obra.lsp carregado. Comando: GERA_OS\n")
(princ)
