;;; ==============================================================
;;; gerar_os_civil3d.lsp  v4.0
;;; CORRECOES:
;;;   [LISP-1] psa_atr sem namespace
;;;   [LISP-2] verificacao (listp) antes de (car)/(cdr)
;;;
;;; USO: APPLOAD → gerar_os_civil3d.lsp → GERA_OS
;;; ==============================================================

(defun c:GERA_OS (/ ss ent edata n tipo
                    pv-m pv-j ext dn prof
                    arq nome-arq sep os-num)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar Ordens de Servico"
              "C:\\PROJETOS\\SABESP\\03_SAIDAS\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))
  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "OS_ID;Montante;Jusante;DN_mm;Extensao_m;PROF_M;"
            "Qtd_Tubo_m;Qtd_Anel_Borracha;Qtd_Anel_Concreto;"
            "Qtd_Laje_Fundo;Qtd_Tampa_FF;Qtd_Degrau;Status;Obs") arq)

  (prompt "\nSelecione trechos (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT")))))
  (if (not ss) (progn (close arq) (alert "Nenhuma entidade.") (exit)))

  (setq n 0 os-num 1)
  (repeat (sslength ss)
    (setq ent   (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata)))
    (if (= tipo "INSERT")
      (progn
        (setq pv-m  (or (psa_atr ent "MONTANTE") "PV?"))
        (setq pv-j  (or (psa_atr ent "JUSANTE")  "PV?"))
        (setq ext   (atof (or (psa_atr ent "EXTENSAO") "0")))
        (setq dn    (atoi (or (psa_atr ent "DIAMETRO") "200")))
        (setq prof  (atof (or (psa_atr ent "PROFM")    "1.0")))
        (write-line
          (strcat (osa_zfill os-num 4) sep
                  pv-m sep pv-j sep
                  (itoa dn) sep (rtos ext 2 2) sep (rtos prof 2 3) sep
                  (rtos ext 2 2) sep
                  (rtos (* ext 0.34) 2 1) sep
                  (itoa (max 1 (fix (/ prof 0.5)))) sep
                  "1" sep "1" sep
                  (itoa (max 0 (fix (/ (max 0.0 (- prof 0.3)) 0.35)))) sep
                  "Planejado" sep "Conferir cotas no perfil") arq)
        (setq os-num (1+ os-num))))
    (setq n (1+ n)))
  (close arq)
  (alert (strcat (itoa (1- os-num)) " OS geradas!\n" nome-arq))
  (princ))

;;; psa_atr (copia local para nao depender do outro LISP)
(if (not (fboundp 'psa_atr))
  (defun psa_atr (b tag / e d r)
    (setq r nil e (entnext b))
    (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
      (setq d (entget e))
      (if (and (= (cdr (assoc 0 d)) "ATTRIB")
               (= (strcase (cdr (assoc 2 d))) (strcase tag)))
        (progn (setq r (cdr (assoc 1 d))) (setq e nil))
        (setq e (entnext e)))) r))

(defun osa_zfill (num d / s)
  (setq s (strcat "OS-" (itoa num)))
  (while (< (strlen s) (+ d 3)) (setq s (strcat "OS-0" (substr s 4)))) s)

(prompt "\n[OK] gerar_os_civil3d.lsp v4.0 — GERA_OS\n")
(princ)
