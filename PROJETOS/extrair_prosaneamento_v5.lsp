;;; ============================================================
;;; extrair_prosaneamento_v5.lsp — SABESP Engineering Hub v5
;;; Extração robusta de rede de esgoto do Civil 3D / ProSaneamento
;;; Corrige: stringp T, atof nil, safe-str
;;; Comando: EXTRAI_REDE
;;; ============================================================

;; ── Funções seguras (corrigem erro "stringp T") ──────────────────────
(defun safe-str (v)
  (cond ((null v) "")
        ((eq v T)  "")
        ((numberp v) (rtos v 2 6))
        ((stringp v) (vl-string-trim " " v))
        (t "")))

(defun safe-atof (v / s)
  (setq s (safe-str v))
  (if (or (= s "") (= s " ")) 0.0 (atof s)))

(defun safe-atoi (v / s)
  (setq s (safe-str v))
  (if (or (= s "") (= s " ")) 0 (atoi s)))

(defun psa_atr (bloco tag / ent dados result)
  "Retorna valor de atributo — sempre string ou nil"
  (setq ent (entnext bloco))
  (setq result nil)
  (while (and ent
              (not (equal (cdr (assoc 0 (entget ent))) "SEQEND")))
    (setq dados (entget ent))
    (if (and (= (cdr (assoc 0 dados)) "ATTRIB")
             (= (strcase (cdr (assoc 2 dados))) (strcase tag)))
      (progn
        (setq result (cdr (assoc 1 dados)))
        (if (not (stringp result)) (setq result nil))
        (setq ent nil))
      (setq ent (entnext ent))))
  result)

(defun ph_comprimento (ent / dados pts soma p1 p2 i)
  (setq dados (entget ent) pts '() soma 0.0)
  (foreach par dados
    (if (= (car par) 10)
      (setq pts (append pts (list (cdr par))))))
  (setq i 0)
  (while (< i (- (length pts) 1))
    (setq p1 (nth i pts) p2 (nth (1+ i) pts))
    (setq soma (+ soma (distance p1 p2)))
    (setq i (1+ i)))
  soma)

;; ── Comando principal ────────────────────────────────────────────────
(defun c:EXTRAI_REDE ( / ss ent-list arq nome-arq n ent ent-data tipo
                         pvm pvj ext dn decl ctm ctj ccm ccj pm pj
                         pt xm ym sep linha)
  (setq sep ";")
  (setq nome-arq (getfiled "Salvar CSV da rede"
                            "C:\\PROJETOS\\SABESP\\01_ENTRADA\\"
                            "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))
  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "Montante" sep "Jusante" sep "Extensao" sep "Diametro" sep
            "Declividade" sep "Cota_Ter_Montante" sep "Cota_Ter_Jusante" sep
            "Cota_Col_Montante" sep "Cota_Col_Jusante" sep
            "Prof_Montante" sep "Prof_Jusante" sep "X_Montante" sep "Y_Montante")
    arq)
  (prompt "\nSelecione trechos (ENTER = todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" '((0 . "INSERT,LWPOLYLINE,LINE")))))
  (setq n 0)
  (if ss
    (repeat (sslength ss)
      (setq ent (ssname ss n))
      (setq ent-data (entget ent))
      (setq tipo (cdr (assoc 0 ent-data)))
      (cond
        ((= tipo "INSERT")
         (setq pvm  (safe-str (psa_atr ent "MONTANTE"))
               pvj  (safe-str (psa_atr ent "JUSANTE"))
               ext  (safe-str (psa_atr ent "EXTENSAO"))
               dn   (safe-str (psa_atr ent "DIAMETRO"))
               decl (safe-str (psa_atr ent "DECLIV"))
               ctm  (safe-str (psa_atr ent "COTATERRM"))
               ctj  (safe-str (psa_atr ent "COTATERRJ"))
               ccm  (safe-str (psa_atr ent "COTACOLM"))
               ccj  (safe-str (psa_atr ent "COTACOLJ"))
               pm   (safe-str (psa_atr ent "PROFM"))
               pj   (safe-str (psa_atr ent "PROFJ"))
               pt   (cdr (assoc 10 ent-data))
               xm   (if (listp pt) (rtos (car  pt) 2 3) "0")
               ym   (if (listp pt) (rtos (cadr pt) 2 3) "0")))
        ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
         (setq pvm  (cdr (assoc 8 ent-data))
               pvj  ""
               ext  (rtos (ph_comprimento ent) 2 3)
               dn   "200"
               decl "0.005"
               ctm "0" ctj "0" ccm "0" ccj "0"
               pm  "1.0" pj "1.0"
               pt  (cdr (assoc 10 ent-data))
               xm  (if (listp pt) (rtos (car  pt) 2 3) "0")
               ym  (if (listp pt) (rtos (cadr pt) 2 3) "0")))
        (T (setq pvm nil)))
      (if (and pvm (not (= (safe-str pvm) "")))
        (progn
          (setq linha
            (strcat (safe-str pvm) sep (safe-str pvj) sep
                    (safe-str ext) sep (safe-str dn)  sep
                    (safe-str decl) sep
                    (safe-str ctm) sep (safe-str ctj) sep
                    (safe-str ccm) sep (safe-str ccj) sep
                    (safe-str pm)  sep (safe-str pj)  sep
                    (safe-str xm)  sep (safe-str ym)))
          (write-line linha arq)))
      (setq n (1+ n))))
  (close arq)
  (prompt (strcat "\n✓ " (itoa n) " trechos → " nome-arq))
  (alert  (strcat "Concluído!\n" (itoa n) " trechos → " nome-arq))
  (princ))

(prompt "\n✓ extrair_prosaneamento_v5.lsp carregado. Comando: EXTRAI_REDE\n")
(princ)
