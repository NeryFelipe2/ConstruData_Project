;;; ==============================================================
;;; gerar_os_civil3d.lsp  v1.0
;;; Gera Ordens de Servico e Lista de Materiais a partir da rede
;;; de esgoto no Civil 3D / ProSaneamento.
;;; Saida: CSV compativel com processar_sabesp_v3.py
;;;
;;; USO: APPLOAD -> gerar_os_civil3d.lsp -> GERA_OS
;;; ==============================================================

(defun c:GERA_OS (/ ss ent edata n tipo
                    pv-m pv-j ext dn prof
                    arq nome-arq sep os-num
                    n-tubos n-anel-b n-aneis n-degraus)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar Ordens de Servico CSV"
              "C:\\PROJETOS\\SABESP\\03_SAIDAS\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))

  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "OS_ID" sep "Montante" sep "Jusante" sep
            "DN_mm" sep "Extensao_m" sep "PROF_M" sep
            "Qtd_Tubo_m" sep "Qtd_Anel_Borracha" sep
            "Qtd_Anel_Concreto" sep "Qtd_Laje_Fundo" sep
            "Qtd_Tampa_FF" sep "Qtd_Degrau" sep "Obs") arq)

  (prompt "\nSelecione trechos para OS (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT")))))
  (if (not ss) (progn (close arq) (alert "Sem entidades.") (exit)))

  (setq n 0 os-num 1)
  (repeat (sslength ss)
    (setq ent  (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata)))
    (if (= tipo "INSERT")
      (progn
        (setq pv-m  (or (ps:atr ent "MONTANTE") "PV?"))
        (setq pv-j  (or (ps:atr ent "JUSANTE")  "PV?"))
        (setq ext   (atof (or (ps:atr ent "EXTENSAO") "0")))
        (setq dn    (atoi (or (ps:atr ent "DIAMETRO") "200")))
        (setq prof  (atof (or (ps:atr ent "PROFM")    "1.0")))
        ;; Quantitativos basicos
        (setq n-tubos   (rtos ext 2 2))
        (setq n-anel-b  (rtos (max 1 (* ext 0.34)) 2 1))
        (setq n-aneis   (itoa (max 1 (fix (/ prof 0.5)))))
        (setq n-degraus (itoa (max 0 (fix (/ (max 0 (- prof 0.3)) 0.35)))))
        (write-line
          (strcat (strcat "OS-" (os:zfill os-num 4)) sep
                  pv-m sep pv-j sep
                  (itoa dn) sep n-tubos sep (rtos prof 2 3) sep
                  n-tubos sep n-anel-b sep
                  n-aneis sep "1" sep "1" sep n-degraus sep
                  "Conferir cotas no perfil longitudinal") arq)
        (setq os-num (1+ os-num))
      ))
    (setq n (1+ n)))

  (close arq)
  (prompt (strcat "\n[OK] " (itoa (1- os-num)) " OS geradas -> " nome-arq "\n"))
  (alert (strcat (itoa (1- os-num)) " OS geradas!\n" nome-arq))
  (princ))

(defun os:zfill (num d / s)
  (setq s (itoa num))
  (while (< (strlen s) d) (setq s (strcat "0" s))) s)

;;; Reutiliza ps:atr de extrair_prosaneamento.lsp se carregado
(if (not (fboundp 'ps:atr))
  (defun ps:atr (b t / e d r)
    (setq r nil e (entnext b))
    (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
      (setq d (entget e))
      (if (and (= (cdr (assoc 0 d)) "ATTRIB")
               (= (strcase (cdr (assoc 2 d))) (strcase t)))
        (progn (setq r (cdr (assoc 1 d))) (setq e nil))
        (setq e (entnext e)))) r))

(prompt "\n[OK] gerar_os_civil3d.lsp v1.0 carregado -> GERA_OS\n")
(princ)
